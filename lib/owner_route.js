/**
 * /api/owner: the owner app's one door (docs/build/SPEC.md section 10, task 7a). The owner signs in
 * with the magic link (Supabase Auth) and the app sends that session's token. /portal, the client
 * page it replaced, leads here (vercel.json; the old page is archive/portal-2026-12-04.html).
 *
 *   GET                                   Authorization: Bearer <the owner's session token>
 *     200 { view }   Home for the owner's own business (lib/owner.js ownerView)
 *   GET ?account=<name>                   the same, with view.account: that account's page (task 7d)
 *   GET ?record=download                  The Verdict's "Download my Record" (task 7e): a .zip of the
 *     200 application/zip                  owner's own Record, the checker and how to run it
 *   GET ?plan=1                           The Wiring's YOUR PLAN (task 7f): 200 { plan } (null: no card on file)
 *   GET ?push=1                           The Wiring's ALERTS (task 7g-2): 200 { key }, the VAPID public key
 *                                         a device subscribes with (null: push is not switched on)
 *   GET ?rosette=<fingerprint>[&landed=1] a call's rosette as a PNG, for the push that carries it; drawn
 *                                         from the fingerprint alone, so it needs no sign-in and shows nothing else
 *   POST { push: { subscription, device } }   this device's alerts on: 200 { push: { on: true } }
 *   POST { push: { off: <endpoint> } }        this device's alerts off: 200 { push: { on: false } }
 *   POST { plan: { do: "card" } }         200 { url }: Stripe's page for a new card, back to /app#wiring
 *   POST { plan: { do: "pause" } }        200 { plan }: billing stops for a month, the tree stays
 *   POST { plan: { do: "cancel", why } }  200 { plan, said }: the one exit question's answer is kept for Hagen
 *   POST { takeover: <tool> }             "Take this over": kept in the log for Hagen to set up; 200 { ok, said }
 *   POST { booking: { do: "add", account, type, date, time, note } }   The Audience (task 7f-2)
 *   POST { booking: { do: "move", id, date, time } }   POST { booking: { do: "cancel", id } }
 *     200 { view, said }   422 { say } a day, time or type it cannot take   404 not this owner's booking
 *   POST { bookingTypes: [<type>, ...] }  what buyers can book (setup.booking_types); 200 { view }
 *   POST { ask: <question> }              Ask Hubris (task 7g): 200 { ask: { question, said, sources } },
 *                                         from the owner's own files only; 429 { say } past the day's cap
 *   POST { file: { name, text } }         the same header
 *     200 { view, read: { kind, lines } }  the file is kept and the agent runs on it at once
 *     422 { say }                          a file it cannot read, in Hubris's words
 *   POST { bank: { tools, minutes_per_order, hourly_usd } }   setup's second panel (task 7b)
 *   POST { rules: { <rule>: n, ... } }    setup's third panel: the house rules, as the owner left them
 *   POST { skip: "bank" | "rules" }       a panel left for later
 *   POST { open: true }                   "Open Today": setup is over once one sales file is in
 *     200 { view }                         422 { say } for a number out of range, or opening too early
 *   POST { answer: { call, do } }         The Calls' Coming up (task 7c): do is "stop", "yes" or "no";
 *     200 { view }                         a yes runs the agent at once, so the move goes out now
 *     409 { say }                          a move that has already gone ahead or been stopped
 *   POST { mcp: { do: "key" } }           Connect your LLM (task 13b): 200 { mcp: { link, url, lines, setup, said } }, a
 *                                         new key for the owner's own AI, shown once; any key made before stops
 *   POST { mcp: { do: "off" } }           every key turned off: 200 { mcp: { said } }
 *   POST { shared: <account> }           the share button was used: kept in the log (section 8)
 *     200 { ok }
 *   POST { tap: "attack" | "defense" | "infrastructure" }   "See what it made you" was pressed: kept
 *     200 { ok }                           in the log, so Hagen can see whether owners go straight to it
 *   401 { say }  no session, or one that has expired      403 { say }  a session with no business
 *
 * A setup sitting (lib/sitting.js), 2026-12-04: for the first hours after a distributor's card is saved, the
 * card-saved page hands the owner straight into setup, so nobody leaves the Meet for their inbox.
 *   Authorization: Sitting <token>      setup and looking only: GET (Home, ?account=, ?plan=1, ?push=1) and
 *                                         POST file, bank, rules, skip, open, ask, tap, shared
 *     403 { say, signin: true }           anything else (a key, alerts, the plan, a download, a buyer's link, a
 *                                         booking, a move's yes): it waits for the owner's own sign-in
 *     401 { say }                         a sitting that has ended, or whose business is no longer waiting
 *   503 { say }  not configured                            500 { say }  anything else
 *
 * The token names a user; the user's row in client_users names the business. A request never
 * names its own client, so nobody can ask for another's tree.
 */
import { handleArrival } from "./agent.js";
import { answerCall } from "./owner_calls.js";
import { NoFiles } from "./agent_store.js";
import { importBills, importInvoices } from "./importer.js";
import { importPurchaseOrders, importStockSheet } from "./stock.js";
import { readStatement } from "./bank.js";
import { ownerView, readOrderEntry, readRules, readTools } from "./owner.js";
import { recordExport } from "./owner_verdict.js";
import { readPlan } from "./owner_wiring.js";
import { bookingAnswer, readTypes } from "./owner_audience.js";
import { ASKS_A_DAY, askHubris, polish } from "./owner_ask.js";
import { treeFrom } from "./tree_data.js";
import { Said, deliverQuietly, readSubscription } from "./owner_push.js";
import { vapidOf } from "./push.js";
import { rosettePng } from "./rosette_png.js";
import { cancelPlan, CANCEL_MONEY_BACK } from "./checkout_routes.js";
import { PLAN, siteBase } from "./checkout.js";
import { WAITING } from "./provision.js";
import { SITTING_SCHEME, mayInSitting, readSitting } from "./sitting.js";
import { seatSignedIn } from "./seat.js";
import { orderingAnswer, ordersCsv } from "./owner_ordering.js";
import { textOrderAnswer } from "./owner_text_order.js";
import { mcpAnswer } from "./owner_mcp.js";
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
  return { clientId, email: user.email ?? null, owner: { business: client.company_name ?? "", name: String(client.contact_name ?? "").trim().split(/\s+/)[0] || null } };
}

const SITTING = new RegExp(`^${SITTING_SCHEME}\\s+`, "i");
export const SITTING_OVER = "That sitting has ended. Sign in with your email and your tree is here.";
export const SIGN_IN_FIRST = "That one needs your sign-in. Enter your email and I'll send the link. Your tree stays as it is.";

/**
 * Which business a setup sitting may see (lib/sitting.js): the one its card page made, while the token is good,
 * the business is still a card client waiting for go-live, and its owner has not signed in. The owner's first
 * sign-in ends the sitting on every device (lib/seat.js): from there the emailed link is the way in, and whoever
 * saved the card has none. It names no user: { clientId, owner, sitting: true }.
 * A read that fails throws: the route answers 500, and the browser keeps a token that may still be good.
 */
export async function sitterOf(db, env, token, now = new Date()) {
  const sat = readSitting(env.CHECKOUT_TOKEN_SECRET, token, { now });
  if (!sat) return null;
  const { data: client, error } = await db.from("clients").select("id, plan, status, company_name, contact_name").eq("id", sat.clientId).maybeSingle();
  if (error) throw new Error(`reading a sitting's client: ${error.message}`);
  if (!client || client.plan !== PLAN || client.status !== WAITING) return null;
  if (await seatSignedIn(db, client.id)) return null;
  return { clientId: client.id, email: null, sitting: true, owner: { business: client.company_name ?? "", name: String(client.contact_name ?? "").trim().split(/\s+/)[0] || null } };
}

/**
 * A file as one of the kinds Hubris reads, or the one thing Hubris needs to read it: the three the agent reads, and
 * the stock count and the purchase orders the stock reading adds (lib/stock.js). A purchase order carries no amount
 * and a stock count no amount and no customer, so neither is ever taken for invoices or bills.
 */
export function readAnyFile(text) {
  const inv = importInvoices(text);
  if (inv.rows.length) return { kind: "invoices", rows: inv.rows };
  const bills = importBills(text);
  if (bills.rows.length) return { kind: "bills", rows: bills.rows };
  const pos = importPurchaseOrders(text);
  if (pos.rows.length) return { kind: "purchase_orders", rows: pos.rows };
  const sheet = importStockSheet(text);
  if (sheet.rows.length) return { kind: "stock_count", rows: sheet.rows };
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

export async function viewFor(store, clientId, owner, now, account = null) {
  const { inputs, setup } = await filesOf(store, clientId);
  const [calls, log, record, bookings, llm, standing] = await Promise.all([store.calls(clientId), store.recent(clientId, 50), store.record(clientId), store.bookings(clientId), store.llmSince?.(clientId) ?? null,
    // the buyers' standing orders (task 15b); until their migration is applied there are none, and the app goes on without them
    store.standing ? store.standing(clientId).catch(() => []) : []]);
  // the YOUR LLM root grows from the first question the owner's LLM asks with the key made in the app (a key alone is not a
  // connection), and goes when the key is turned off; the invented Henderson file carries its own
  const connections = [...(setup.connections ?? [])];
  if (llm && !connections.some((c) => c.kind === "llm")) connections.push({ kind: "llm", since: llm.slice(0, 10) });
  const withLlm = { ...setup, connections };
  return ownerView({ inputs: inputs && { ...inputs, setup: inputs.setup && withLlm }, calls, record, log, owner: { ...owner, setup: withLlm }, now, account, bookings, standing });
}

/**
 * One of setup's answers (section 10.1), merged into what the owner gave before and kept as the
 * client's setup. Returns null when the body holds no setup answer, or { say } when it cannot be kept.
 */
async function setupAnswer(store, clientId, owner, body, at) {
  if (!body || !("bank" in body || "rules" in body || "skip" in body || "open" in body || "bookingTypes" in body)) return null;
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
  } else if ("bookingTypes" in body) {
    const t = readTypes(body.bookingTypes);
    if (t.say) return { say: t.say };
    next.booking_types = t.types;
  } else if (body.skip === "bank" || body.skip === "rules") {
    next.steps[`${body.skip}_skipped_at`] = stamp;
  } else if (body.open) {
    if (!inputs?.rows?.length) return { say: "Send your invoice export first, then Today opens." };
    next.steps.opened_at = stamp;
  } else {
    return { say: "Not here." };
  }
  await store.putInput(clientId, "setup", { rows: next, at: stamp });
  return { ok: true };
}

const PLAN_SAY = "Your plan can't be changed here right now. Nothing changed. Text Hagen and he'll do it today.";

/** YOUR PLAN's three links (section 5): a new card, a month's pause, and cancel. */
async function planAnswer({ db, makeStripe, env, clientId, body, at }) {
  if (!makeStripe) return { status: 503, body: { say: PLAN_SAY } };
  const stripe = makeStripe();
  const p = await readPlan({ db, stripe, clientId, now: at });
  if (!p) return { status: 404, body: { say: "There is no card on file for this business." } };
  const what = body.plan?.do;
  if (what === "card") {
    const back = `${siteBase(env)}/app#wiring`;
    for (const params of [{ customer: p.client.stripe_customer_id, return_url: back, flow_data: { type: "payment_method_update" } }, { customer: p.client.stripe_customer_id, return_url: back }]) {
      try {
        const s = await stripe.billingPortal.sessions.create(params);
        if (s?.url) return { status: 200, body: { url: s.url } };
      } catch (err) { console.error(`owner: card page refused: ${err?.message ?? err}`); }
    }
    return { status: 502, body: { say: PLAN_SAY } };
  }
  if (what === "pause") {
    if (!p.view.can.pause) return { status: 409, body: { say: "There is nothing being charged to pause." } };
    try {
      const resumes = Math.floor(at.getTime() / 1000) + 30 * 86400;
      await stripe.subscriptions.update(p.client.stripe_subscription_id, { pause_collection: { behavior: "void", resumes_at: resumes } });
      await db.from("funnel_events").insert({ kind: "self_serve_paused", client_id: clientId, note: p.client.stripe_subscription_id, payload: { via: "owner_app", resumes_at: new Date(resumes * 1000).toISOString() } });
    } catch (err) {
      console.error(`owner: pause refused: ${err?.message ?? err}`);
      return { status: 502, body: { say: PLAN_SAY } };
    }
    return { status: 200, body: { plan: (await readPlan({ db, stripe, clientId, now: at }))?.view ?? null } };
  }
  if (what === "cancel") {
    if (!p.view.can.cancel) return { status: 409, body: { say: "This plan is already ending." } };
    const why = typeof body.plan.why === "string" ? body.plan.why.trim().slice(0, 2000) : "";
    // the one question on the way out (section 5): kept for Hagen whatever the answer, even none
    try { await db.from("funnel_events").insert({ kind: "exit_answer", client_id: clientId, note: why || null, payload: { via: "owner_app", why } }); } catch { /* a log line never stops a cancel */ }
    const done = await cancelPlan({ db, stripe, client: p.client, via: "owner_app" });
    if (done.error || done.notValid) return { status: 502, body: { say: PLAN_SAY } };
    const said = done.atPeriodEnd
      ? `Cancelled. Nothing more is charged${done.endsAt ? `; the month already paid runs to ${done.endsAt.slice(0, 10)}` : ""}. Your Record is yours to download, today and after.`
      : done.beforeGoLive
      ? `Cancelled. Nothing more is charged. ${CANCEL_MONEY_BACK}${done.cardRemoved ? " The saved card is removed." : ""} Your Record is yours to download, today and after.`
      : `Cancelled. Your card was not charged, and it won't be. Your Record is yours to download, today and after.`;
    return { status: 200, body: { plan: (await readPlan({ db, stripe, clientId, now: at }))?.view ?? null, said } };
  }
  return { status: 400, body: { say: "Not here." } };
}

export async function handleOwner(request, { env, db, makeStore, makeStripe = null, hagen = null, now = () => new Date() }) {
  // a rosette is drawn from the fingerprint in its address and nothing else, so it is open to the push service and the mail client
  const fingerprint = request.method === "GET" ? new URL(request.url).searchParams.get("rosette") : null;
  if (fingerprint !== null) {
    if (!/^[0-9a-f]{16,128}$/i.test(fingerprint)) return json({ say: "Not here." }, 404);
    return new Response(rosettePng(fingerprint.toLowerCase(), { landed: new URL(request.url).searchParams.get("landed") === "1" }), {
      status: 200, headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" },
    });
  }
  if (OWNER_ENV.some((k) => !env[k])) return json({ say: "Your tree is not switched on here yet." }, 503);
  try {
    const auth = (request.headers.get("authorization") ?? "").trim();
    // a setup sitting: the hours after the card is saved, straight from the card-saved page, for setup and looking only
    const sat = SITTING.test(auth);
    const who = sat ? await sitterOf(db, env, auth.replace(SITTING, "").trim(), now()) : await ownerOf(db, auth.replace(/^Bearer\s+/i, "").trim());
    if (!who) return json({ say: sat ? SITTING_OVER : "Sign in with the link in your email." }, 401);
    if (!who.clientId) return json({ say: "This sign-in is not linked to a business yet. Hagen will link it." }, 403);
    const store = makeStore();
    if (request.method === "GET") {
      if (who.sitting && !mayInSitting("GET", request.url)) return json({ say: SIGN_IN_FIRST, signin: true }, 403);
      if (new URL(request.url).searchParams.get("record") === "download") {
        const at = now();
        const zip = recordExport(await store.record(who.clientId), { generatedAt: at.toISOString(), checker: CHECKER(), clientId: who.clientId });
        return new Response(zip, { status: 200, headers: {
          "content-type": "application/zip", "cache-control": "no-store",
          "content-disposition": `attachment; filename="hubricon-record-${at.toISOString().slice(0, 10)}.zip"`,
        } });
      }
      if (new URL(request.url).searchParams.get("push")) return json({ key: vapidOf(env)?.publicKey ?? null });
      // the orders placed on the ordering page, as invoice lines an accounting system can import (task 11c)
      if (new URL(request.url).searchParams.get("orders") === "csv") {
        const { inputs } = await filesOf(store, who.clientId);
        return new Response(ordersCsv(inputs?.rows ?? []), { status: 200, headers: {
          "content-type": "text/csv; charset=utf-8", "cache-control": "no-store",
          "content-disposition": `attachment; filename="ordering-page-orders-${now().toISOString().slice(0, 10)}.csv"`,
        } });
      }
      if (new URL(request.url).searchParams.get("plan")) {
        if (!makeStripe) return json({ plan: null, say: PLAN_SAY });
        const p = await readPlan({ db, stripe: makeStripe(), clientId: who.clientId, now: now() });
        return json({ plan: p?.view ?? null });
      }
      const account = new URL(request.url).searchParams.get("account");
      return json({ view: await viewFor(store, who.clientId, who.owner, now(), account ? account.slice(0, 200) : null) });
    }
    if (request.method !== "POST") return json({ say: "Not here." }, 405);

    let body;
    try { body = await request.json(); } catch { return json({ say: "I couldn't open that file. Try it again." }, 400); }
    if (who.sitting && !mayInSitting("POST", request.url, body)) return json({ say: SIGN_IN_FIRST, signin: true }, 403);
    if (body?.plan && typeof body.plan === "object") {
      const r = await planAnswer({ db, makeStripe, env, clientId: who.clientId, body, at: now() });
      // a pause or a cancel reaches Hagen at once (lib/founder_push.js); the hourly pass catches what doesn't
      if (r.status === 200 && (body.plan.do === "pause" || body.plan.do === "cancel")) await hagen?.(now());
      return json(r.body, r.status);
    }
    if (body?.push && typeof body.push === "object") {
      const at = now().toISOString();
      if (typeof body.push.off === "string") {
        await store.dropPushSub(body.push.off.slice(0, 1000), who.clientId);
        await store.log({ client_id: who.clientId, at, trigger: "owner", what: "alerts_off", detail: {} });
        return json({ push: { on: false } });
      }
      if (!vapidOf(env)) return json({ say: "Alerts aren't switched on yet. Hagen will tell you when they are." }, 503);
      let sub;
      try { sub = readSubscription(body.push.subscription); } catch (err) { if (err instanceof Said) return json({ say: err.message }, 422); throw err; }
      await store.putPushSub({ ...sub, client_id: who.clientId, email: who.email, device: typeof body.push.device === "string" ? body.push.device.slice(0, 120) : null, created_at: at });
      await store.log({ client_id: who.clientId, at, trigger: "owner", what: "alerts_on", detail: { device: typeof body.push.device === "string" ? body.push.device.slice(0, 120) : null } });
      return json({ push: { on: true } });
    }
    // the ordering page (task 11c): turn it on or change it, a buyer's link, revoke it, out of stock
    if (body?.ordering && typeof body.ordering === "object") {
      const at = now();
      const { inputs, setup } = await filesOf(store, who.clientId);
      const r = await orderingAnswer({ store, clientId: who.clientId, body: body.ordering, setup: { ...setup, business: setup.business ?? who.owner.business ?? "" }, inputs, env, now: at });
      if (r.status !== 200) return json(r.body, r.status);
      return json({ ...r.body, view: await viewFor(store, who.clientId, who.owner, at) });
    }
    // an order that came as words (a text, an email, a voicemail): read into a draft, then placed on the owner's word
    if (body?.textOrder && typeof body.textOrder === "object") {
      const at = now();
      const { inputs, setup } = await filesOf(store, who.clientId);
      const r = await textOrderAnswer({ store, clientId: who.clientId, body: body.textOrder, setup: { ...setup, business: setup.business ?? who.owner.business ?? "" },
        inputs, owner: who.owner, env, now: at });
      if (r.status !== 200 || !r.body.placed) return json(r.body, r.status);
      return json({ ...r.body, view: await viewFor(store, who.clientId, who.owner, at) });
    }
    // Connect your LLM (task 13b): a key for the owner's own AI, or every key off
    if (body?.mcp && typeof body.mcp === "object") {
      const r = await mcpAnswer({ db, store, clientId: who.clientId, body: body.mcp, business: who.owner.business ?? "", env, now: now() });
      return json(r.body, r.status);
    }
    if (typeof body?.takeover === "string") {
      await store.log({ client_id: who.clientId, at: now().toISOString(), trigger: "owner", what: "takeover_asked", detail: { tool: body.takeover.slice(0, 200) } });
      return json({ ok: true, said: "Hagen sets it up with you this week, and tells you the day to cancel it." });
    }
    if (typeof body?.shared === "string") {
      await store.log({ client_id: who.clientId, at: now().toISOString(), trigger: "owner", what: "shared", detail: { account: body.shared.slice(0, 200) } });
      return json({ ok: true });
    }
    if (body?.tap) {
      if (!["attack", "defense", "infrastructure"].includes(body.tap)) return json({ say: "Not here." }, 400);
      await store.log({ client_id: who.clientId, at: now().toISOString(), trigger: "owner", what: "tap", detail: { card: body.tap } });
      return json({ ok: true });
    }
    if (typeof body?.ask === "string") {
      const at = now();
      const question = body.ask.trim().slice(0, 300);
      if (!question) return json({ say: "Ask me about your business." }, 422);
      // the cost cap (section 3): a business asks at most ASKS_A_DAY questions a day
      // counted as questions asked since midnight UTC, whatever else the log holds: a tap or a share never makes room
      const asked = await store.askedSince(who.clientId, `${at.toISOString().slice(0, 10)}T00:00:00.000Z`, ASKS_A_DAY);
      if (asked >= ASKS_A_DAY) return json({ say: `That's ${ASKS_A_DAY} questions today. Ask me again tomorrow.` }, 429);
      const { inputs, setup } = await filesOf(store, who.clientId);
      const calls = await store.calls(who.clientId);
      const tree = inputs ? treeFrom({ rows: inputs.rows, bills: inputs.bills, statement: inputs.statement, setup, files: inputs.files }) : null;
      const answer = inputs ? askHubris({ question, inputs, calls, tree, now: at })
        : { kind: "none", said: ["Send me your first file and I can answer from it."], sources: [] };
      const worded = await polish(answer, { question, env });
      await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "asked",
        detail: { question, kind: answer.kind, model: worded.model.used, tokens: worded.model.tokens } });
      return json({ ask: { question, said: worded.said, sources: answer.sources } });
    }
    if (body?.booking && typeof body.booking === "object") {
      const at = now();
      const { setup } = await filesOf(store, who.clientId);
      const r = await bookingAnswer({ store, clientId: who.clientId, body: body.booking, setup, now: at });
      if (r.say) return json({ say: r.say }, r.status);
      return json({ view: await viewFor(store, who.clientId, who.owner, at), said: r.said });
    }
    if (body?.answer) {
      const at = now();
      const call = (await store.calls(who.clientId)).find((c) => c.id === String(body.answer.call ?? ""));
      if (!call) return json({ say: "I can't find that move." }, 404);
      const next = answerCall(call, body.answer.do, at.toISOString());
      if (!next) return json({ say: "That move has already gone ahead or been stopped." }, 409);
      await store.putCall(next);
      await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: body.answer.do === "yes" ? "yes" : "stopped_by_owner", detail: { call: call.id } });
      if (body.answer.do === "yes") {
        await handleArrival({ store, clientId: who.clientId, kind: "answer", now: at });
        await deliverQuietly({ store, env, clientId: who.clientId, now: at });
      }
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
    // the first file of a business still in setup marks setup begun, so the screen stays until "Open Today"
    const before = await filesOf(store, who.clientId);
    if (!before.inputs && !before.setup.steps) {
      await store.putInput(who.clientId, "setup", { rows: { ...before.setup, business: before.setup.business ?? who.owner.business ?? "", steps: {} }, at: at.toISOString() });
    }
    await store.putInput(who.clientId, got.kind, { name: String(body.file.name ?? `${got.kind}.csv`).slice(0, 200), rows: got.rows, at: at.toISOString() });
    // the agent reads it now, inside this request; a failure is in the client's log and shows on Home
    await handleArrival({ store, clientId: who.clientId, kind: "file", now: at });
    // what the run has for the owner (a win, a move needing their yes) goes out now; what can't waits for the catch-up
    await deliverQuietly({ store, env, clientId: who.clientId, now: at });
    return json({ view: await viewFor(store, who.clientId, who.owner, now()), read: { kind: got.kind, lines: got.rows.length } });
  } catch (err) {
    console.error("owner:", err);
    return json({ say: "Something went wrong on my side. Try again in a minute." }, 500);
  }
}
