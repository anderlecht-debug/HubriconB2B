/**
 * /api/owner: the owner app's one door (docs/build/SPEC.md section 10, task 7a). The owner signs in
 * with the magic link (Supabase Auth, as the portal does) and the app sends that session's token.
 *
 *   GET                                   Authorization: Bearer <the owner's session token>
 *     200 { view }   Home for the owner's own business (lib/owner.js ownerView)
 *   POST { file: { name, text } }         the same header
 *     200 { view, read: { kind, lines } }  the file is kept and the agent runs on it at once
 *     422 { say }                          a file it cannot read, in Hubris's words
 *   401 { say }  no session, or one that has expired      403 { say }  a session with no business
 *   503 { say }  not configured                            500 { say }  anything else
 *
 * The token names a user; the user's row in client_users names the business. A request never
 * names its own client, so nobody can ask for another's tree.
 */
import { handleArrival } from "./agent.js";
import { NoFiles } from "./agent_store.js";
import { importBills, importInvoices } from "./importer.js";
import { readStatement } from "./bank.js";
import { ownerView } from "./owner.js";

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

async function viewFor(store, clientId, owner, now) {
  let inputs = null;
  try { inputs = await store.inputs(clientId); } catch (err) { if (!(err instanceof NoFiles)) throw err; }
  const [calls, log] = await Promise.all([store.calls(clientId), store.recent(clientId, 50)]);
  return ownerView({ inputs, calls, log, owner, now });
}

export async function handleOwner(request, { env, db, makeStore, now = () => new Date() }) {
  if (OWNER_ENV.some((k) => !env[k])) return json({ say: "Your tree is not switched on here yet." }, 503);
  try {
    const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    const who = await ownerOf(db, token);
    if (!who) return json({ say: "Sign in with the link in your email." }, 401);
    if (!who.clientId) return json({ say: "This sign-in is not linked to a business yet. Hagen will link it." }, 403);
    const store = makeStore();
    if (request.method === "GET") return json({ view: await viewFor(store, who.clientId, who.owner, now()) });
    if (request.method !== "POST") return json({ say: "Not here." }, 405);

    let body;
    try { body = await request.json(); } catch { return json({ say: "I couldn't open that file. Try it again." }, 400); }
    const text = String(body?.file?.text ?? "");
    if (!text.trim()) return json({ say: "That file is empty." }, 422);
    if (text.length > MAX_FILE_CHARS) return json({ say: "That file is larger than I take in one go. Send it as two files, each covering part of the dates." }, 413);
    const got = readAnyFile(text);
    if (!got.kind) return json({ say: got.ask }, 422);
    const at = now();
    await store.putInput(who.clientId, got.kind, { name: String(body.file.name ?? `${got.kind}.csv`).slice(0, 200), rows: got.rows, at: at.toISOString() });
    // the agent reads it now, inside this request; a failure is in the client's log and shows on Home
    await handleArrival({ store, clientId: who.clientId, kind: "file", now: at });
    return json({ view: await viewFor(store, who.clientId, who.owner, now()), read: { kind: got.kind, lines: got.rows.length } });
  } catch (err) {
    console.error("owner:", err);
    return json({ say: "Something went wrong on my side. Try again in a minute." }, 500);
  }
}
