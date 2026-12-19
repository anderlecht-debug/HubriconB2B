/**
 * Where the agent (lib/agent.js) keeps a client's files, calls, Record, log and outbox, and the owner
 * app its bookings (The Audience, lib/owner_audience.js) and the devices its owner turned alerts on
 * for (lib/owner_push.js). Two stores with one shape: memoryStore, for the tests and for Henderson
 * Supply, and supabaseStore, over the tables of supabase/migrations/20261203000001_hubris_agent.sql
 * (with 20261204000001_owner_bookings.sql for the bookings and 20261204000002_owner_push.sql for the
 * devices, 20261204000009_buyer_orders.sql for the orders placed on the ordering page, and
 * 20261204000011_standing_orders.sql for the buyers' standing orders and the emails they left). Every read and write names its client, so a run for one client never sees another's rows;
 * the one exception is pushSubs({ email }), which test mode uses to reach Hagen's own devices.
 */
import { emptyRecord } from "./calls.js";
import { orderRows } from "./ordering.js";
import { seatSignedIn } from "./seat.js";
import { applyReceivables } from "./receivables_import.js";

const clone = (v) => (v == null ? v : structuredClone(v));
export const KINDS = ["setup", "invoices", "bills", "statement", "stock_count", "purchase_orders", "own", "receivables"];
// the orders placed on the ordering page join the invoice lines as rows (lib/ordering.js orderRows): each is
// one more order on its account's branch, and Hubris reads it like any other
export const assemble = (byKind, orders = []) => ({
  setup: byKind.setup?.rows ?? null,
  // what the customers owe (lib/receivables_import.js): each invoice's due and paid dates onto its sales lines, by number
  rows: [...applyReceivables(byKind.invoices?.rows ?? [], byKind.receivables?.rows).rows, ...orders.flatMap(orderRows)],
  bills: byKind.bills?.rows ?? null,
  statement: byKind.statement?.rows ?? null,
  // the stock count and the purchase orders (lib/stock.js, docs/build/STOCK.md): read for stock only, never by the agent
  sheet: byKind.stock_count?.rows ?? null,
  pos: byKind.purchase_orders?.rows ?? null,
  // what the owner asked Hubris to keep an eye on, saved through their own assistant (lib/own.js): shown on Today, never read by the agent
  own: Array.isArray(byKind.own?.rows) ? byKind.own.rows : [],
  files: { invoices: byKind.invoices?.name, bills: byKind.bills?.name, statement: byKind.statement?.name, sheet: byKind.stock_count?.name, pos: byKind.purchase_orders?.name, receivables: byKind.receivables?.name },
  // when each file last arrived, for the owner app's stale and loading states
  received: Object.fromEntries(["invoices", "bills", "statement"].filter((k) => byKind[k]).map((k) => [k, byKind[k].at ?? byKind[k].updated_at ?? null])),
});

/** A client who has sent nothing yet. The agent treats it as any other failure to read; the owner app draws a seedling. */
export class NoFiles extends Error {
  /** setup: what the owner has given so far without a file (setup on the call), or null. */
  constructor(id, setup = null) { super(`no files for client ${id}`); this.name = "NoFiles"; this.setup = setup; }
}

/**
 * clients: { [clientId]: { setup, invoices: { name, rows }, bills: { name, rows }, statement: { name, rows }, bookings: [...],
 *   contact: { email, business }, push: [{ endpoint, p256dh, auth, email }], signed_in: false, discovery: [...] } }.
 * signed_in: false is a business whose owner has never opened a sign-in link (the hours after a card is saved).
 * discovery: the demo's answers carried to this business when its card was saved (lib/discovery_carry.js).
 * failOn: { [clientId]: message } makes that client's inputs fail to read, as a broken connection would.
 */
export function memoryStore({ clients = {}, failOn = {} } = {}) {
  const inputs = structuredClone(clients);
  const calls = new Map(), records = new Map(), books = new Map(), subs = new Map(), contacts = new Map(), unsigned = new Set(), heard = new Map();
  for (const [id, c] of Object.entries(inputs)) {
    if (c.signed_in === false) unsigned.add(id);
    delete c.signed_in;
    for (const b of c.bookings ?? []) books.set(b.id, { ...b, client_id: id });
    for (const s of c.push ?? []) subs.set(s.endpoint, { ...s, client_id: id, email: s.email ? String(s.email).toLowerCase() : null });
    if (c.contact) contacts.set(id, c.contact);
    if (c.discovery) heard.set(id, c.discovery);
    delete c.bookings; delete c.push; delete c.contact; delete c.discovery;
  }
  // the outbox's events stay as the agent wrote them; each is known by its place, and when it was delivered is kept beside it
  const logs = [], outbox = [], delivered = new Map(), placed = [], mcpLog = [];
  for (const [id, c] of Object.entries(inputs)) { for (const m of c.mcp_log ?? []) mcpLog.push({ ...m, client_id: id }); delete c.mcp_log; }
  for (const [id, c] of Object.entries(inputs)) { for (const o of c.orders ?? []) placed.push({ ...o, client_id: id }); delete c.orders; }
  // the buyers' standing orders, and the email a buyer left for confirmations, by client and account (task 15b)
  const standing = new Map(), buyers = new Map();
  for (const [id, c] of Object.entries(inputs)) {
    for (const s of c.standing ?? []) standing.set(s.id, { ...s, client_id: id });
    for (const b of c.buyer_contacts ?? []) buyers.set(`${id}|${b.account}`, { ...b, client_id: id });
    delete c.standing; delete c.buyer_contacts;
  }
  let nextNumber = placed.reduce((m, o) => Math.max(m, o.number ?? 1000), 1000) + 1;
  return {
    logs, outbox, delivered, placed, mcpLog, callsById: calls, records, inputsOf: inputs, bookingsById: books, pushSubsByEndpoint: subs, standingById: standing, buyersByKey: buyers,
    async clients() { return Object.keys(inputs); },
    async inputs(id) {
      if (failOn[id]) throw new Error(failOn[id]);
      const c = inputs[id];
      if (!c || !(c.invoices || c.bills || c.statement)) throw new NoFiles(id, clone(c?.setup ?? null));
      const orders = placed.filter((o) => o.client_id === String(id)).sort((a, b) => (a.placed_at < b.placed_at ? -1 : 1));
      return clone(assemble({ setup: c.setup ? { rows: c.setup } : null, invoices: c.invoices, bills: c.bills, statement: c.statement, stock_count: c.stock_count, purchase_orders: c.purchase_orders, own: c.own, receivables: c.receivables }, orders));
    },
    /** A file the owner sent (kind: setup, invoices, bills or statement), replacing that kind's last one. */
    async putInput(id, kind, { name = null, rows, at }) {
      if (!KINDS.includes(kind)) throw new Error(`no kind of file "${kind}"`);
      const c = (inputs[id] ??= {});
      c[kind] = kind === "setup" ? clone(rows) : { name, rows: clone(rows), at };
    },
    /** The client's last n log lines, oldest first. */
    async recent(id, n = 50) { return logs.filter((l) => l.client_id === String(id)).slice(-n).map(clone); },
    async calls(id) { return [...calls.values()].filter((c) => c.client_id === String(id)).map(clone); },
    async putCall(c) { calls.set(c.id, clone(c)); },
    async record(id) { return clone(records.get(String(id)) ?? null); },
    async putRecord(id, record, prevHead) {
      const now = records.get(String(id))?.head ?? emptyRecord(id).head;
      if (now !== prevHead) return false;
      records.set(String(id), clone(record));
      return true;
    },
    /** The client's bookings, every state, in no order. */
    async bookings(id) { return [...books.values()].filter((b) => b.client_id === String(id)).map(clone); },
    async putBooking(b) { books.set(b.id, clone(b)); },
    /** When the owner's LLM first used the key the owner made in the app, or null: no key, or turned off. */
    async llmSince(id) {
      const turn = logs.filter((l) => l.client_id === String(id) && (l.what === "mcp_key" || l.what === "mcp_off")).at(-1);
      if (!turn || turn.what === "mcp_off") return null;
      return mcpLog.filter((m) => m.client_id === String(id) && m.method === "tools/call" && m.at >= turn.at).map((m) => m.at).sort()[0] ?? null;
    },
    /**
     * The owner's AI as Yours and Settings say it: null (no key ever made), { on: false } (turned off), or { on: true,
     * made, since, last: { at, tool } }: since is its first question with the key made in the app, last its newest. The
     * connector's log keeps the time and the tool's name, never what was asked.
     */
    async llmState(id) {
      const turn = logs.filter((l) => l.client_id === String(id) && (l.what === "mcp_key" || l.what === "mcp_off")).at(-1);
      if (!turn) return null;
      if (turn.what === "mcp_off") return { on: false };
      const used = mcpLog.filter((m) => m.client_id === String(id) && m.method === "tools/call" && m.at >= turn.at).sort((a, b) => (a.at < b.at ? -1 : 1));
      return { on: true, made: turn.at, since: used[0]?.at ?? null, last: used.length ? { at: used.at(-1).at, tool: used.at(-1).tool ?? null } : null };
    },
    async log(e) { logs.push(clone(e)); },
    async emit(e) { outbox.push(clone(e)); },
    /** Events of a type nobody has delivered yet, oldest first: every client's, or one client's. */
    async waiting(type, clientId = null) {
      return outbox.map((e, i) => ({ id: `ev_${i}`, ...clone(e) }))
        .filter((e, i) => e.type === type && !delivered.has(`ev_${i}`) && (clientId == null || e.client_id === String(clientId)));
    },
    /** Marks an event delivered; false when another pass got to it first. */
    async claim(id, at) { if (delivered.has(id)) return false; delivered.set(id, at); return true; },
    async unclaim(id) { delivered.delete(id); },
    /** The client's name, the owner's first name and email: for the email that stands in for a push, and the Forest. */
    async contact(id) { return clone(contacts.get(String(id)) ?? null); },
    /** What the owner told Hagen on the demo, carried to this business when its card was saved, or null. */
    async discovery(id) { return clone(heard.get(String(id)) ?? null); },
    /** Has this business's owner ever signed in? (lib/seat.js) */
    async signedIn(id) { return !unsigned.has(String(id)); },
    /** One client's devices, or (test mode) every device signed in with this email. */
    async pushSubs({ clientId = null, email = null }) {
      const e = email ? String(email).toLowerCase() : null;
      return [...subs.values()].filter((s) => (clientId != null ? s.client_id === String(clientId) : e != null && s.email === e)).map(clone);
    },
    async putPushSub(s) { subs.set(s.endpoint, clone({ ...s, email: s.email ? String(s.email).toLowerCase() : null })); },
    async dropPushSub(endpoint, clientId = null) {
      const s = subs.get(endpoint);
      if (s && (clientId == null || s.client_id === String(clientId))) subs.delete(endpoint);
    },
    /** The orders placed on the client's ordering page, oldest first; one account's when named. */
    async orders(id, account = null) {
      return placed.filter((o) => o.client_id === String(id) && (account == null || o.account === account))
        .sort((a, b) => (a.placed_at < b.placed_at ? -1 : 1)).map(clone);
    },
    /** A new order; it comes back with its number. A standing order's run for a delivery day already placed comes back null. */
    async putOrder(o) {
      if (o.standing && placed.some((x) => x.client_id === String(o.client_id) && x.standing === o.standing && x.delivery === o.delivery)) return null;
      const number = nextNumber++;
      const saved = { ...clone(o), id: o.id ?? `ord_${number}`, client_id: String(o.client_id), number };
      placed.push(saved);
      return clone(saved);
    },
    /** The client's standing orders, every state; one account's when named. */
    async standing(id, account = null) {
      return [...standing.values()].filter((s) => s.client_id === String(id) && (account == null || s.account === account))
        .sort((a, b) => (a.created_at < b.created_at ? -1 : 1)).map(clone);
    },
    async putStanding(s) { standing.set(s.id, clone({ ...s, client_id: String(s.client_id) })); },
    /** The email a buyer left on their page, and when they turned emails off, or null. */
    async buyerContact(id, account) { return clone(buyers.get(`${id}|${account}`) ?? null); },
    async putBuyerContact(c) { buyers.set(`${c.client_id}|${c.account}`, clone({ ...c, client_id: String(c.client_id) })); },
  };
}

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

const fromOrderRow = (r) => ({ id: r.id, number: Number(r.number), client_id: r.client_id, account: r.account, date: r.day, delivery: r.delivery,
  lines: r.lines, total: Number(r.total_cents), note: r.note ?? "", placed_at: r.placed_at, standing: r.standing_id ?? null, dropped: r.dropped ?? [] });
const ORDER_COLS = "id, number, client_id, account, day, delivery, lines, total_cents, note, placed_at";
// until 20261204000011_standing_orders.sql is applied, hubris_orders has no standing_id or dropped: orders read and write without them
const NEW_COLS = /standing_id|dropped|42703|PGRST204/;
const fromStandingRow = (r) => ({ id: r.id, client_id: r.client_id, account: r.account, lines: r.lines, every: r.every, day: r.day ?? null, note: r.note ?? "",
  state: r.state, skip: r.skip ?? [], starts: r.starts, through: r.through ?? null, reminded: r.reminded ?? null, history: r.history ?? [],
  created_at: r.created_at, updated_at: r.updated_at });

/** The same store over Supabase (the service role's client). A read or write that fails throws. */
export function supabaseStore(db) {
  return {
    async clients() {
      const rows = must(await db.from("hubris_inputs").select("client_id"), "reading the clients") ?? [];
      return [...new Set(rows.map((r) => r.client_id))];
    },
    async inputs(id) {
      const rows = must(await db.from("hubris_inputs").select("kind, name, rows, updated_at").eq("client_id", id), "reading the files") ?? [];
      if (!rows.some((r) => r.kind !== "setup")) throw new NoFiles(id, rows.find((r) => r.kind === "setup")?.rows ?? null);
      return assemble(Object.fromEntries(rows.map((r) => [r.kind, r])), await this.orders(id).catch((err) => {
        // until 20261204000009_buyer_orders.sql is applied there are no orders to read, and the tree grows from the files alone
        if (/hubris_orders|42P01|PGRST205/.test(String(err?.message))) return [];
        throw err;
      }));
    },
    async putInput(id, kind, { name = null, rows, at }) {
      if (!KINDS.includes(kind)) throw new Error(`no kind of file "${kind}"`);
      must(await db.from("hubris_inputs").upsert({ client_id: id, kind, name, rows, updated_at: at }, { onConflict: "client_id,kind" }), "saving the file");
    },
    async recent(id, n = 50) {
      const rows = must(await db.from("hubris_log").select("at, trigger, what, detail").eq("client_id", id).order("at", { ascending: false }).limit(n), "reading the log") ?? [];
      return rows.reverse().map((r) => ({ client_id: id, ...r }));
    },
    async calls(id) {
      return (must(await db.from("hubris_calls").select("call").eq("client_id", id), "reading the calls") ?? []).map((r) => r.call);
    },
    async putCall(c) {
      must(await db.from("hubris_calls").upsert({ id: c.id, client_id: c.client_id, dedupe_key: c.dedupe_key, state: c.state,
        issued_at: c.issued_at, call: c, updated_at: c.updated_at }, { onConflict: "id" }), "saving a call");
    },
    async record(id) {
      const row = must(await db.from("hubris_records").select("record").eq("client_id", id).maybeSingle(), "reading the Record");
      return row?.record ?? null;
    },
    /** Saved only if nobody sealed since this run read it: the head it read must still be the head. */
    async putRecord(id, record, prevHead) {
      const moved = must(await db.from("hubris_records").update({ record, head: record.head, updated_at: new Date().toISOString() })
        .eq("client_id", id).eq("head", prevHead), "saving the Record") ?? [];
      if (moved.length === 1) return true;
      if (prevHead !== emptyRecord(id).head) return false;
      const { error } = await db.from("hubris_records").insert({ client_id: id, head: record.head, record });
      if (error?.code === "23505") return false;   // another run made the first Record a moment earlier
      if (error) throw new Error(`saving the Record: ${error.message}`);
      return true;
    },
    async bookings(id) {
      const rows = must(await db.from("owner_bookings").select("id, day, time_of_day, type, account, note, made_by, state, created_at, updated_at").eq("client_id", id), "reading the bookings") ?? [];
      return rows.map((r) => ({ id: r.id, client_id: id, date: r.day, time: String(r.time_of_day).slice(0, 5), type: r.type, account: r.account,
        note: r.note ?? "", by: r.made_by, state: r.state, made_at: r.created_at, updated_at: r.updated_at }));
    },
    async putBooking(b) {
      must(await db.from("owner_bookings").upsert({ id: b.id, client_id: b.client_id, day: b.date, time_of_day: b.time, type: b.type, account: b.account,
        note: b.note || null, made_by: b.by, state: b.state, created_at: b.made_at, updated_at: b.updated_at }, { onConflict: "id" }), "saving a booking");
    },
    async llmSince(id) {
      const turn = (must(await db.from("hubris_log").select("at, what").eq("client_id", id).in("what", ["mcp_key", "mcp_off"]).order("at", { ascending: false }).limit(1), "reading the log") ?? [])[0];
      if (!turn || turn.what === "mcp_off") return null;
      const first = must(await db.from("mcp_log").select("at").eq("client_id", id).eq("method", "tools/call").gte("at", turn.at).order("at", { ascending: true }).limit(1), "reading the MCP log") ?? [];
      return first[0]?.at ?? null;
    },
    async llmState(id) {
      const turn = (must(await db.from("hubris_log").select("at, what").eq("client_id", id).in("what", ["mcp_key", "mcp_off"]).order("at", { ascending: false }).limit(1), "reading the log") ?? [])[0];
      if (!turn) return null;
      if (turn.what === "mcp_off") return { on: false };
      const q = (asc) => db.from("mcp_log").select("at, tool").eq("client_id", id).eq("method", "tools/call").gte("at", turn.at).order("at", { ascending: asc }).limit(1);
      const [first, last] = await Promise.all([q(true), q(false)]).then((rs) => rs.map((r) => (must(r, "reading the MCP log") ?? [])[0] ?? null));
      return { on: true, made: turn.at, since: first?.at ?? null, last: last ? { at: last.at, tool: last.tool ?? null } : null };
    },
    async log(e) { must(await db.from("hubris_log").insert(e), "writing the log"); },
    async emit(e) { must(await db.from("hubris_outbox").insert(e), "writing the outbox"); },
    async waiting(type, clientId = null) {
      let q = db.from("hubris_outbox").select("id, client_id, at, type, body").eq("type", type).is("delivered_at", null);
      if (clientId != null) q = q.eq("client_id", clientId);
      return must(await q.order("at", { ascending: true }).limit(200), "reading the outbox") ?? [];
    },
    async claim(id, at) {
      const rows = must(await db.from("hubris_outbox").update({ delivered_at: at }).eq("id", id).is("delivered_at", null).select("id"), "marking a delivery") ?? [];
      return rows.length === 1;
    },
    async unclaim(id) { must(await db.from("hubris_outbox").update({ delivered_at: null }).eq("id", id), "unmarking a delivery"); },
    async contact(id) {
      const row = must(await db.from("clients").select("contact_email, company_name, contact_name, retainer_started_at").eq("id", id).maybeSingle(), "reading the client");
      return row ? { email: row.contact_email ?? null, business: row.company_name ?? "", name: String(row.contact_name ?? "").trim().split(/\s+/)[0] || null, started_at: row.retainer_started_at ?? null } : null;
    },
    /** The demo's answers carried to this business when its card was saved: the newest "demo_carried" event's (lib/discovery_carry.js). */
    async discovery(id) {
      const rows = must(await db.from("funnel_events").select("payload, occurred_at").eq("kind", "demo_carried").eq("client_id", id)
        .order("occurred_at", { ascending: false }).limit(1), "reading the demo's answers") ?? [];
      return Array.isArray(rows[0]?.payload?.answers) ? rows[0].payload.answers : null;
    },
    async signedIn(id) { return seatSignedIn(db, id); },
    async pushSubs({ clientId = null, email = null }) {
      if (clientId == null && !email) return [];
      const q = db.from("owner_push").select("endpoint, client_id, email, p256dh, auth, device, created_at");
      return must(await (clientId != null ? q.eq("client_id", clientId) : q.eq("email", String(email).toLowerCase())), "reading the devices") ?? [];
    },
    async putPushSub(s) {
      must(await db.from("owner_push").upsert({ endpoint: s.endpoint, client_id: s.client_id, email: s.email ? String(s.email).toLowerCase() : null,
        p256dh: s.p256dh, auth: s.auth, device: s.device ?? null, created_at: s.created_at }, { onConflict: "endpoint" }), "saving a device");
    },
    async dropPushSub(endpoint, clientId = null) {
      let q = db.from("owner_push").delete().eq("endpoint", endpoint);
      if (clientId != null) q = q.eq("client_id", clientId);
      must(await q, "forgetting a device");
    },
    async orders(id, account = null) {
      const read = (cols) => { let q = db.from("hubris_orders").select(cols).eq("client_id", id); if (account != null) q = q.eq("account", account); return q.order("placed_at", { ascending: true }).limit(5000); };
      let res = await read(`${ORDER_COLS}, standing_id, dropped`);
      if (res.error && NEW_COLS.test(`${res.error.message} ${res.error.code}`)) res = await read(ORDER_COLS);
      return (must(res, "reading the orders") ?? []).map(fromOrderRow);
    },
    /** A new order; a standing order's run for a delivery day already placed comes back null (the unique index refuses it). */
    async putOrder(o) {
      const extra = o.standing ? { standing_id: o.standing, dropped: o.dropped ?? [] } : o.dropped?.length ? { dropped: o.dropped } : {};
      const { data, error } = await db.from("hubris_orders").insert({ client_id: o.client_id, account: o.account, day: o.date, delivery: o.delivery,
        lines: o.lines, total_cents: o.total, note: o.note || null, placed_at: o.placed_at, ...extra }).select(ORDER_COLS).single();
      if (error?.code === "23505" && o.standing) return null;
      return fromOrderRow({ ...must({ data, error }, "saving the order"), standing_id: o.standing ?? null, dropped: o.dropped ?? [] });
    },
    async standing(id, account = null) {
      let q = db.from("hubris_standing_orders").select("*").eq("client_id", id);
      if (account != null) q = q.eq("account", account);
      return (must(await q.order("created_at", { ascending: true }), "reading the standing orders") ?? []).map(fromStandingRow);
    },
    async putStanding(s) {
      must(await db.from("hubris_standing_orders").upsert({ id: s.id, client_id: s.client_id, account: s.account, lines: s.lines, every: s.every, day: s.day ?? null,
        note: s.note || null, state: s.state, skip: s.skip ?? [], starts: s.starts, through: s.through ?? null, reminded: s.reminded ?? null, history: s.history ?? [],
        created_at: s.created_at, updated_at: s.updated_at }, { onConflict: "id" }), "saving a standing order");
    },
    async buyerContact(id, account) {
      const row = must(await db.from("hubris_buyer_contacts").select("account, email, off_at, updated_at").eq("client_id", id).eq("account", account).maybeSingle(), "reading a buyer's email");
      return row ? { client_id: id, ...row } : null;
    },
    async putBuyerContact(c) {
      must(await db.from("hubris_buyer_contacts").upsert({ client_id: c.client_id, account: c.account, email: c.email, off_at: c.off_at ?? null, updated_at: c.updated_at },
        { onConflict: "client_id,account" }), "saving a buyer's email");
    },
  };
}
