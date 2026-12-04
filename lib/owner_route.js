/**
 * /api/owner: the owner app's one door (docs/build/SPEC.md section 10, task 7a). The owner signs in
 * with the magic link (Supabase Auth, as the portal does) and the app sends that session's token.
 *
 *   GET                                   Authorization: Bearer <the owner's session token>
 *     200 { view }   Home for the owner's own business (lib/owner.js ownerView)
 *   GET ?account=<name>                   the same, with view.account: that account's page (task 7d)
 *   GET ?record=download                  The Verdict's "Download my Record" (task 7e): a .zip of the
 *     200 application/zip                  owner's own Record, the checker and how to run it
 *   POST { file: { name, text } }         the same header
 *     200 { view, read: { kind, lines } }  the file is kept and the agent runs on it at once
 *     422 { say }                          a file it cannot read, in Hubris's words
 *   POST { bank: { tools, minutes_per_order, hourly_usd } }   setup's second panel (task 7b)
 *   POST { rules: { <rule>: n, ... } }    setup's third panel: the house rules, as the owner left them
 *   POST { skip: "bank" | "rules" }       a panel left for later
 *   POST { open: true }                   "Open my tree": setup is over once one sales file is in
 *     200 { view }                         422 { say } for a number out of range, or opening too early
 *   POST { answer: { call, do } }         The Calls' Coming up (task 7c): do is "stop", "yes" or "no";
 *     200 { view }                         a yes runs the agent at once, so the move goes out now
 *     409 { say }                          a move that has already gone ahead or been stopped
 *   POST { shared: <account> }           the share button was used: kept in the log (section 8)
 *     200 { ok }
 *   POST { tap: "attack" | "defense" | "infrastructure" }   "See what it made you" was pressed: kept
 *     200 { ok }                           in the log, so Hagen can see whether owners go straight to it
 *   401 { say }  no session, or one that has expired      403 { say }  a session with no business
 *   503 { say }  not configured                            500 { say }  anything else
 *
 * The token names a user; the user's row in client_users names the business. A request never
 * names its own client, so nobody can ask for another's tree.
 */
import { handleArrival } from "./agent.js";
import { answerCall } from "./owner_calls.js";
import { NoFiles } from "./agent_store.js";
import { importBills, importInvoices } from "./importer.js";
import { readStatement } from "./bank.js";
import { ownerView, readOrderEntry, readRules, readTools } from "./owner.js";
import { recordExport } from "./owner_verdict.js";
import { readFileSync } from "node:fs";

// the checker the export carries: assets/verify-record.mjs, kept byte for byte the same as
// scripts/verify-record.mjs (lib/owner_verdict.test.mjs), since scripts/ is never deployed
const CHECKER = () => readFileSync(new URL("../assets/verify-record.mjs", import.meta.url), "utf8");

export const OWNER_ENV = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const MAX_FILE_CHARS = 4_000_000;   // under Vercel's 4.5 MB request limit

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/** Which business this session's owner may see: { clientId, owner } or null. */
export async function ownerOf(db, token) {
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  const user = data?.user;
  if (error || !user?.id) return null;
  const links = (await db.from("client_users").select("client_id").eq("user_id", user.id)).data ?? [];
  if (!links.length) return { clientId: null };
  const clientId = links[0].client_id;
  const client = (await db.from("clients").select("company_name, contact_name").eq("id", clientId).maybeSingle()).data ?? {};
  return { clientId, owner: { business: client.company_name ?? "", name: String(client.contact_name ?? "").trim().split(/\s+/)[0] || null } };
}

/** A file as one of the three kinds the agent reads, or the one thing Hubris needs to read it. */
export function readAnyFile(text) {
  const inv = importInvoices(text);
  if (inv.rows.length) return { kind: "invoices", rows: inv.rows };
  const bills = importBills(text);
  if (bills.rows.length) return { kind: "bills", rows: bills.rows };
  try {
    const st = readStatement(text);
    if (st.rows.length) return { kind: "statement", rows: st.rows };
  } catch { /* not a statement either */ }
  return { kind: null, ask: inv.ask ?? "I can't read this file yet. I need a date and an amount on each line." };
}

/** The client's files, or null with whatever setup they have given so far. */
async function filesOf(store, clientId) {
  try { const inputs = await store.inputs(clientId); return { inputs, setup: inputs.setup ?? {} }; } catch (err) {
    if (!(err instanceof NoFiles)) throw err;
    return { inputs: null, setup: err.setup ?? {} };
  }
}

async function viewFor(store, clientId, owner, now, account = null) {
  const { inputs, setup } = await filesOf(store, clientId);
  const [calls, log, record] = await Promise.all([store.calls(clientId), store.recent(clientId, 50), store.record(clientId)]);
  return ownerView({ inputs, calls, record, log, owner: { ...owner, setup }, now, account });
}

/**
 * One of setup's answers (section 10.1), merged into what the owner gave before and kept as the
 * client's setup. Returns null when the body holds no setup answer, or { say } when it cannot be kept.
 */
async function setupAnswer(store, clientId, owner, body, at) {
  if (!body || !("bank" in body || "rules" in body || "skip" in body || "open" in body)) return null;
  const { inputs, setup } = await filesOf(store, clientId);
  const next = { ...setup, business: setup.business ?? owner.business ?? "", steps: { ...(setup.steps ?? {}) } };
  const stamp = at.toISOString();
  if (body.bank) {
    const oe = readOrderEntry(body.bank);
    if (oe.say) return { say: oe.say };
    next.order_entry = { ...(setup.order_entry ?? {}), ...oe.order_entry };
    const tools = readTools(body.bank.tools ?? "");
    // a tool already taken over keeps its plaque date
    next.tools = tools.map((t) => ({ ...(setup.tools ?? []).find((x) => x.name.toLowerCase() === t.name.toLowerCase()), ...t }));
    next.steps.bank_at = stamp;
  } else if (body.rules) {
    const r = readRules(body.rules);
    if (r.say) return { say: r.say };
    next.house_rules = r.rules;
    next.steps.rules_at = stamp;
  } else if (body.skip === "bank" || body.skip === "rules") {
    next.steps[`${body.skip}_skipped_at`] = stamp;
  } else if (body.open) {
    if (!inputs?.rows?.length) return { say: "Send one sales file first, then your tree opens." };
    next.steps.opened_at = stamp;
  } else {
    return { say: "Not here." };
  }
  await store.putInput(clientId, "setup", { rows: next, at: stamp });
  return { ok: true };
}

export async function handleOwner(request, { env, db, makeStore, now = () => new Date() }) {
  if (OWNER_ENV.some((k) => !env[k])) return json({ say: "Your tree is not switched on here yet." }, 503);
  try {
    const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    const who = await ownerOf(db, token);
    if (!who) return json({ say: "Sign in with the link in your email." }, 401);
    if (!who.clientId) return json({ say: "This sign-in is not linked to a business yet. Hagen will link it." }, 403);
    const store = makeStore();
    if (request.method === "GET") {
      if (new URL(request.url).searchParams.get("record") === "download") {
        const at = now();
        const zip = recordExport(await store.record(who.clientId), { generatedAt: at.toISOString(), checker: CHECKER(), clientId: who.clientId });
        return new Response(zip, { status: 200, headers: {
          "content-type": "application/zip", "cache-control": "no-store",
          "content-disposition": `attachment; filename="hubricon-record-${at.toISOString().slice(0, 10)}.zip"`,
        } });
      }
      const account = new URL(request.url).searchParams.get("account");
      return json({ view: await viewFor(store, who.clientId, who.owner, now(), account ? account.slice(0, 200) : null) });
    }
    if (request.method !== "POST") return json({ say: "Not here." }, 405);

    let body;
    try { body = await request.json(); } catch { return json({ say: "I couldn't open that file. Try it again." }, 400); }
    if (typeof body?.shared === "string") {
      await store.log({ client_id: who.clientId, at: now().toISOString(), trigger: "owner", what: "shared", detail: { account: body.shared.slice(0, 200) } });
      return json({ ok: true });
    }
    if (body?.tap) {
      if (!["attack", "defense", "infrastructure"].includes(body.tap)) return json({ say: "Not here." }, 400);
      await store.log({ client_id: who.clientId, at: now().toISOString(), trigger: "owner", what: "tap", detail: { card: body.tap } });
      return json({ ok: true });
    }
    if (body?.answer) {
      const at = now();
      const call = (await store.calls(who.clientId)).find((c) => c.id === String(body.answer.call ?? ""));
      if (!call) return json({ say: "I can't find that move." }, 404);
      const next = answerCall(call, body.answer.do, at.toISOString());
      if (!next) return json({ say: "That move has already gone ahead or been stopped." }, 409);
      await store.putCall(next);
      await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: body.answer.do === "yes" ? "yes" : "stopped_by_owner", detail: { call: call.id } });
      if (body.answer.do === "yes") await handleArrival({ store, clientId: who.clientId, kind: "answer", now: at });
      return json({ view: await viewFor(store, who.clientId, who.owner, now(), typeof body.account === "string" ? body.account.slice(0, 200) : null) });
    }
    const answered = await setupAnswer(store, who.clientId, who.owner, body, now());
    if (answered?.say) return json({ say: answered.say }, 422);
    if (answered) return json({ view: await viewFor(store, who.clientId, who.owner, now()) });
    const text = String(body?.file?.text ?? "");
    if (!text.trim()) return json({ say: "That file is empty." }, 422);
    if (text.length > MAX_FILE_CHARS) return json({ say: "That file is larger than I take in one go. Send it as two files, each covering part of the dates." }, 413);
    const got = readAnyFile(text);
    if (!got.kind) return json({ say: got.ask }, 422);
    const at = now();
    // the first file of a business still in setup marks setup begun, so the screen stays until "Open my tree"
    const before = await filesOf(store, who.clientId);
    if (!before.inputs && !before.setup.steps) {
      await store.putInput(who.clientId, "setup", { rows: { ...before.setup, business: before.setup.business ?? who.owner.business ?? "", steps: {} }, at: at.toISOString() });
    }
    await store.putInput(who.clientId, got.kind, { name: String(body.file.name ?? `${got.kind}.csv`).slice(0, 200), rows: got.rows, at: at.toISOString() });
    // the agent reads it now, inside this request; a failure is in the client's log and shows on Home
    await handleArrival({ store, clientId: who.clientId, kind: "file", now: at });
    return json({ view: await viewFor(store, who.clientId, who.owner, now()), read: { kind: got.kind, lines: got.rows.length } });
  } catch (err) {
    console.error("owner:", err);
    return json({ say: "Something went wrong on my side. Try again in a minute." }, 500);
  }
}
