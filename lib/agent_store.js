/**
 * Where the agent (lib/agent.js) keeps a client's files, log and outbox, and the devices its owner
 * turned alerts on for (lib/owner_push.js). Two stores with one shape: memoryStore, for the tests and for Henderson
 * Supply, and supabaseStore, over the tables of supabase/migrations/20261203000001_hubris_agent.sql (with
 * 20261204000002_owner_push.sql for the devices). The tables the ordering page, its bookings and standing orders
 * wrote (owner_bookings, hubris_orders, hubris_standing_orders, hubris_buyer_contacts) are read by nothing since
 * 2026-12-19: Hagen, "We need to get rid of all the context that is going against us". Nor are hubris_calls and
 * hubris_records, the sealed calls and their Record, since 2026-12-21 (Hagen: "find the the old engine that's doing all
 * the math that we're not doing anymore. Get rid of all that crap."). Every read and write names
 * its client, so a run for one client never sees another's rows;
 * the one exception is pushSubs({ email }), which test mode uses to reach Hagen's own devices.
 */
import { createHash } from "node:crypto";
import { oneSupplier } from "./one_supplier.js";
import { cleanDraft, cleanInputs, cleanLine, cleanProposal } from "./ai_read_back.js";
import { listPeople } from "./people.js";
import { seatSignedIn, usersSignedIn } from "./seat.js";
import { lastDay } from "./last_day.js";
import { applyReceivables } from "./receivables_import.js";
import { hasRows, withPapers } from "./paper_rows.js";
import { withMade } from "./made_orders.js";
import { markLines } from "./orders.js";
import { withMarks } from "./order_marks.js";

const clone = (v) => (v == null ? v : structuredClone(v));
export const KINDS = ["setup", "invoices", "bills", "statement", "stock_count", "purchase_orders", "own", "receivables"];
/** Each kind's file, by its name. Two kinds out of files of one name ("Report1.csv") say which, so a citation has one meaning. */
const NAMED = { invoices: ["invoices", "sales"], bills: ["bills", "supplier bills"], statement: ["statement", "statement"], sheet: ["stock_count", "stock count"], pos: ["purchase_orders", "purchase orders"], receivables: ["receivables", "what customers owe"] };
function filesOf(byKind) {
  const names = Object.values(NAMED).map(([kind]) => byKind[kind]?.name);
  return Object.fromEntries(Object.entries(NAMED).map(([k, [kind, said]]) => { const name = byKind[kind]?.name; return [k, name && names.filter((x) => x === name).length > 1 ? `${name} (${said})` : name]; }));
}
/** The most of one client's that are read while others wait behind them. */
const EACH = 20;
/** Each client's first, then each one's second, and so on, with one client's own in their order. */
const inTurn = (events) => { const n = new Map(); return events.map((e) => { const turn = n.get(e.client_id) ?? 0; n.set(e.client_id, turn + 1); return [turn, e]; }).sort((a, b) => a[0] - b[0]).map(([, e]) => e); };
const papersOf = (setup) => (Array.isArray(setup?.papers) ? setup.papers : []);
/** A business whose only files so far are papers in use has something to read. */
const hasPaper = (setup) => papersOf(setup).some(hasRows);
/**
 * Every file as one set of inputs, the lines of the owner's papers (lib/paper_rows.js, setup.papers) and of the purchase
 * orders made in Hubris (lib/made_orders.js, setup.paperwork) beside the exports', and what the owner said became of an
 * order (lib/order_marks.js, setup.order_marks) laid over it.
 */
// what their AI wrote is read back as clean as it comes in (lib/ai_read_back.js)
export const assemble = (kept) => { const byKind = cleanInputs(kept); return markLines(withMarks(withMade(oneSupplier(withPapers(assembled(byKind), papersOf(byKind.setup?.rows)))))); };
/** One file came at least a day before another. */
const sentBefore = (one, other) => { const [a, b] = [one, other].map((x) => Date.parse(x?.at ?? x?.updated_at ?? "")); return b - a > 86400000; };
const assembled = (byKind) => ({
  setup: byKind.setup?.rows ?? null,
  // which save of the setup this is, for a save that must not overwrite another (swapInput)
  setupAt: byKind.setup?.updated_at ?? null,
  // and of the owner's own lists, for the same reason (lib/shape.js)
  ownAt: byKind.own?.updated_at ?? byKind.own?.at ?? null,
  // what the customers owe (lib/receivables_import.js): each invoice's due and paid dates onto its sales lines, by number
  // a list of open invoices speaks for its own days, and for the last day of the first sales file where the two came on one day; sent after them, it was marked
  // with their last day as it was kept (speaksTo). A sales file that came later says nothing of whether these are paid
  rows: [...applyReceivables(byKind.invoices?.rows ?? [], byKind.receivables?.rows, { since: sentBefore(byKind.receivables, byKind.invoices) ? null : lastDay((byKind.invoices?.rows ?? []).filter((r) => !r.from)) || null }).rows],
  // that file as it was sent, to set the next one beside (lib/owner_route.js rowsOf); what is owed is read off the rows above
  owed: byKind.receivables?.rows ?? null,
  bills: byKind.bills?.rows ?? null,
  statement: byKind.statement?.rows ?? null,
  // the stock count and the purchase orders (lib/stock.js, docs/build/STOCK.md): read for stock only, never by the agent
  sheet: byKind.stock_count?.rows ?? null,
  pos: byKind.purchase_orders?.rows ?? null,
  // what the owner asked Hubris to keep an eye on, saved through their own assistant (lib/own.js): shown on Today, never read by the agent
  own: Array.isArray(byKind.own?.rows) ? byKind.own.rows : [],
  files: filesOf(byKind),
  // when each file last arrived, for the owner app's stale and loading states
  received: Object.fromEntries(["invoices", "bills", "statement"].filter((k) => byKind[k]).map((k) => [k, byKind[k].at ?? byKind[k].updated_at ?? null])),
});

/** A client who has sent nothing yet. The agent treats it as any other failure to read; the owner app draws a seedling. */
export class NoFiles extends Error {
  /** setup: what the owner has given so far without a file (setup on the call), or null. */
  constructor(id, setup = null) { super(`no files for client ${id}`); this.name = "NoFiles"; this.setup = setup; }
}

/** The save was worked out from a copy another save has replaced since. Nothing was written: read again and redo it. */
export class Stale extends Error {
  constructor(kind) { super(`the ${kind} changed since it was read`); this.name = "Stale"; }
}

/** Too small to matter, and changed after it is saved by the code that saved it: held as a copy, as the database would give it back. */
const SMALL = new Set(["setup", "own"]);
/** A business whose own spreadsheets came first (lib/pile_door.js): its lists are its map, with no sales in yet. */
const keepsOwn = (setup) => Object.keys(setup?.pile ?? {}).some((id) => Object.hasOwn(setup.kinds ?? {}, id));
/**
 * One client's files as one request read them, so three years of invoices come out of the database once and not once a
 * question. of(byKind): the inputs they make, the same object until something is saved. put: a save of this request's
 * own, seen by its next read.
 */
class Held {
  /** files: the kinds any one of which is something to read. */
  constructor(byKind, files) { this.byKind = byKind; this.files = files; this.made = null; }
  of(id) {
    const setup = this.byKind.setup?.rows ?? null;
    if (!this.files.some((k) => this.byKind[k]) && !hasPaper(setup) && !keepsOwn(setup)) throw new NoFiles(id, setup);
    return (this.made ??= assemble(this.byKind));
  }
  put(kind, file) {
    this.byKind = { ...this.byKind, [kind]: { ...file, rows: SMALL.has(kind) ? JSON.parse(JSON.stringify(file.rows)) : file.rows } };
    this.made = null;
  }
}

/**
 * A store for one request, whose saves never undo another's. Every kind is saved whole after it was read (a new file
 * joins the lines before it, lib/file_history.js), so it remembers which copy of each it read, and a save goes through
 * only while that copy is still the one kept; otherwise it throws Stale.
 *
 * Each kind is read once: what was read is held, with this request's own saves in it, and forgotten the moment a save
 * is refused or fails, so whatever is worked out again starts from a fresh read. readAgain(id) forgets it too, for work
 * that waited minutes on something else.
 */
export function carefulStore(store) {
  const seen = new Map(), held = new Map();
  const saving = async (id, save) => {
    let ok = false;
    try { const r = await save(); ok = r !== false; return r; } finally { if (!ok) held.delete(id); }
  };
  return { ...store, inputs: (id) => store.inputs(id, { seen, held }),
    // which save of every file this request read, as stamp() would say it; null before it has read any (lib/home_kept.js)
    stampRead: (id) => (store.stampOf && seen.has(`${id}:setup`) ? store.stampOf((k) => seen.get(`${id}:${k}`) ?? null) : null), readAgain: (id) => { held.delete(id); },
    putInput: (id, kind, file) => saving(id, () => store.putInput(id, kind, { ...file, seen, held })),
    swapInput: (id, kind, file) => saving(id, () => store.swapInput(id, kind, { ...file, seen, held })) };
}

/** Does one request's work on a careful store, again from the start when another save got there first. */
export async function redoIfStale(store, work, { tries = 8 } = {}) {
  for (let n = 1; ; n++) {
    try { return await work(carefulStore(store)); } catch (err) { if (!(err instanceof Stale) || n >= tries) throw err; }
  }
}

/**
 * The time a save is kept under: never the one it replaces, so two saves in one millisecond are told apart. A file taken
 * back out leaves the day the file before it came, which is earlier.
 */
const after = (kind, at, was) => {
  const [a, w] = [at, was].map(Date.parse);
  return was != null && (kind === "setup" || kind === "own" ? !(a > w) : a === w) ? new Date(w + 1).toISOString() : at;
};

/**
 * Which app the owner's LLM is, by name, from how it signed in (lib/connect.js): only where every one that was ever given a way in says it is the same
 * one. A key copied by hand says nothing of who uses it, and neither does an app we have no name for, so then there is none. turns: the log's lines.
 */
const APPS = { "claude.ai": "Claude", "chatgpt.com": "ChatGPT" }, APP_TURNS = ["mcp_key", "mcp_app"], TURNS_READ = 200;
export function appOfTurns(turns) {
  const all = new Set(turns.map((l) => APPS[l.detail?.app] ?? null));
  return all.size === 1 && turns.length < TURNS_READ ? [...all][0] : null;
}

/**
 * clients: { [clientId]: { setup, invoices: { name, rows }, bills: { name, rows }, statement: { name, rows },
 *   contact: { email, business }, drafts: [{ id, kind, draft, created_at }], push: [{ endpoint, p256dh, auth, email }], signed_in: false, discovery: [...] } }.
 * people: [{ id, user_id, name, email, role, sees_costs, sees_prices, signed_in }]: who the owner added (lib/people.js).
 * signed_in: false is a business whose owner has never opened a sign-in link (the hours after a card is saved).
 * discovery: the demo's answers carried to this business when its card was saved (lib/discovery_carry.js).
 * failOn: { [clientId]: message } makes that client's inputs fail to read, as a broken connection would.
 */
export function memoryStore({ clients = {}, failOn = {} } = {}) {
  const inputs = structuredClone(clients);
  const subs = new Map(), contacts = new Map(), unsigned = new Set(), heard = new Map(), team = new Map();
  for (const [id, c] of Object.entries(inputs)) {
    if (c.signed_in === false) unsigned.add(id);
    delete c.signed_in;
    for (const s of c.push ?? []) subs.set(s.endpoint, { ...s, client_id: id, email: s.email ? String(s.email).toLowerCase() : null });
    if (c.contact) contacts.set(id, c.contact);
    if (c.discovery) heard.set(id, c.discovery);
    if (c.people) team.set(id, c.people);
    delete c.push; delete c.contact; delete c.discovery; delete c.people;
  }
  // the outbox's events stay as the agent wrote them; each is known by its place, and when it was delivered is kept beside it
  const logs = [], outbox = [], delivered = new Map(), mcpLog = [], homes = new Map(), onces = new Set();
  let layoutBook = null;
  // which save of each kind is kept, by client and kind (carefulStore)
  const saves = new Map(), nth = (id, kind) => (inputs[id]?.[kind] == null ? null : saves.get(`${id}:${kind}`) ?? 0);
  // the changes the owner's own assistant proposed: { id, client_id, change, status, created_at } (lib/mcp/proposals.js)
  const proposed = [];
  for (const [id, c] of Object.entries(inputs)) { for (const p of c.proposals ?? []) proposed.push({ status: "waiting", ...p, client_id: id }); delete c.proposals; }
  // the drafts the owner's own AI kept: { id, client_id, kind, draft, status, created_at }
  const kept = [];
  for (const [id, c] of Object.entries(inputs)) { for (const d of c.drafts ?? []) kept.push({ status: "waiting", ...d, client_id: id }); delete c.drafts; }
  for (const [id, c] of Object.entries(inputs)) { for (const m of c.mcp_log ?? []) mcpLog.push({ ...m, client_id: id }); delete c.mcp_log; }
  return {
    logs, outbox, delivered, mcpLog, draftsKept: kept, proposed, inputsOf: inputs, pushSubsByEndpoint: subs,
    async clients() { return Object.keys(inputs); },
    async inputs(id, { seen = null, held = null } = {}) {
      if (held?.has(id)) return held.get(id).of(id);
      for (const k of KINDS) seen?.set(`${id}:${k}`, nth(id, k));
      if (failOn[id]) throw new Error(failOn[id]);
      const c = inputs[id];
      const got = new Held(clone({ setup: c?.setup ? { rows: c.setup, updated_at: nth(id, "setup") } : null, invoices: c?.invoices, bills: c?.bills, statement: c?.statement, stock_count: c?.stock_count, purchase_orders: c?.purchase_orders, own: c?.own, receivables: c?.receivables }), ["invoices", "bills", "statement", "stock_count", "purchase_orders", "receivables"]);
      held?.set(id, got);
      return got.of(id);
    },
    /** One kind of file as it is kept: { name, rows, at }, or null (lib/live_run.js lays what a connection reads over it). */
    async input(id, kind) {
      const f = inputs[id]?.[kind];
      if (kind === "setup") return f ? { name: null, rows: clone(f), at: nth(id, kind) } : null;
      return f ? clone({ name: f.name ?? null, rows: f.rows, at: f.at ?? null }) : null;
    },
    /** A file the owner sent (kind: setup, invoices, bills or statement), as the route joined it to that kind's last one (lib/file_history.js). */
    async putInput(id, kind, { name = null, rows, at, seen = null, held = null }) {
      if (!KINDS.includes(kind)) throw new Error(`no kind of file "${kind}"`);
      const spot = `${id}:${kind}`;
      if (seen?.has(spot) && seen.get(spot) !== nth(id, kind)) throw new Stale(kind);
      const c = (inputs[id] ??= {});
      c[kind] = kind === "setup" ? clone(rows) : { name, rows: clone(rows), at };
      saves.set(spot, (saves.get(spot) ?? 0) + 1);
      if (seen?.has(spot)) seen.set(spot, nth(id, kind));
      held?.get(id)?.put(kind, kind === "setup" ? { rows, updated_at: nth(id, kind) } : { name, rows, at });
      return at;
    },
    /** The same, only while the file held is still the one read at `was` (null: none held): false when another came in. A setup is known by its setupAt. */
    async swapInput(id, kind, { was, seen = null, ...file }) {
      if ((kind === "setup" ? nth(id, kind) : inputs[id]?.[kind]?.at ?? null) !== was) return false;
      await this.putInput(id, kind, file);
      seen?.set(`${id}:${kind}`, nth(id, kind));
      return true;
    },
    /** Which save of every file this is, in one word: it changes when any of them does (an open board asks, assets/board.js). */
    async stamp(id) { return this.stampOf((k) => nth(id, k)); },
    stampOf: (at) => KINDS.map((k) => `${k} ${at(k)}`).join(","),
    /** Home as it was last worked out for one person (lib/home_kept.js): [{ key, basis, opened, view() }]. */
    async homes(id, who) { const h = homes.get(`${id} ${who}`); return h ? [{ key: h.key, basis: clone(h.basis), opened: h.opened, view: async () => h.view }] : []; },
    async keepHome(id, who, { key, basis, view, at, opened = at }) { homes.set(`${id} ${who}`, { client_id: String(id), who, key, basis: clone(basis), view, opened }); },
    async homeOpened(id, who, at) { const h = homes.get(`${id} ${who}`); if (h) h.opened = at; },
    async homesOpened(since) { return [...homes.values()].filter((h) => h.opened >= since).map((h) => clone({ client_id: h.client_id, who: h.who, basis: h.basis, opened: h.opened })); },
    /** The layout book every client's files teach (lib/layouts.js): column names and what they are, never a value. */
    async layouts() { return clone(layoutBook); },
    async putLayouts(book, at) { layoutBook = clone({ ...book, at }); },
    /** The client's last n log lines, oldest first. */
    async recent(id, n = 50) { return logs.filter((l) => l.client_id === String(id)).slice(-n).map(clone).map(cleanLine); },
    /** The lines of these kinds from `from` until `to`, oldest first; first: only the oldest so many. */
    async logged(id, { whats, from = "", to = null, first = null }) {
      return logs.filter((l) => l.client_id === String(id) && whats.includes(l.what) && l.at >= from && (!to || l.at < to)).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(0, first ?? Infinity).map(clone).map(cleanLine);
    },
    /** The last look at the owner's lists (lib/own_watch.js), or null before the first. */
    async watched(id) { return clone(logs.filter((l) => l.client_id === String(id) && l.what === "lists_watched").at(-1)?.detail ?? null); },
    /** When the owner's LLM first used the key the owner made in the app, or null: no key, or turned off. */
    async llmSince(id) {
      const turn = logs.filter((l) => l.client_id === String(id) && (l.what === "mcp_key" || l.what === "mcp_off")).at(-1);
      if (!turn || turn.what === "mcp_off") return null;
      return mcpLog.filter((m) => m.client_id === String(id) && m.method === "tools/call" && m.at >= turn.at).map((m) => m.at).sort()[0] ?? null;
    },
    /**
     * The owner's AI as Built and Settings say it: null (no key ever made), { on: false } (turned off), or { on: true,
     * made, since, last: { at, tool } }: since is its first question with the key made in the app, last its newest. The
     * connector's log keeps the time and the tool's name, never what was asked.
     */
    /** The name of the app every sign-in of this business was by (appOfTurns), or null. */
    async llmApp(id) { return appOfTurns(logs.filter((l) => l.client_id === String(id) && APP_TURNS.includes(l.what))); },
    async llmState(id) {
      const turn = logs.filter((l) => l.client_id === String(id) && (l.what === "mcp_key" || l.what === "mcp_off")).at(-1);
      if (!turn) return null;
      if (turn.what === "mcp_off") return { on: false };
      const used = mcpLog.filter((m) => m.client_id === String(id) && m.method === "tools/call" && m.at >= turn.at).sort((a, b) => (a.at < b.at ? -1 : 1));
      const seen = mcpLog.filter((m) => m.client_id === String(id) && m.at >= turn.at).map((m) => m.at).sort().at(-1) ?? null;
      return { on: true, made: turn.at, seen, since: used[0]?.at ?? null, last: used.length ? { at: used.at(-1).at, tool: used.at(-1).tool ?? null } : null };
    },
    async log(e) { logs.push(clone(e)); },
    /** The drafts the owner's own AI kept that still wait, newest first (lib/mcp/drafts.js). */
    async drafts(id) { return kept.filter((d) => d.client_id === String(id) && d.status === "waiting").map(clone).map(cleanDraft).reverse(); },
    /** Marks one of this client's waiting drafts sent (by the owner) or dropped; false when it no longer waits. */
    async moveDraft(id, clientId, { to, at }) {
      const d = kept.find((x) => x.id === id && x.client_id === String(clientId) && x.status === "waiting");
      if (!d) return false;
      d.status = to; d.decided_at = at;
      return true;
    },
    /** The changes waiting for the owner's yes, oldest first. */
    async proposals(id) { return proposed.filter((p) => p.client_id === String(id) && p.status === "waiting").map(clone).map(cleanProposal); },
    /** Marks one of this client's waiting proposals kept or refused; false when it was answered already. */
    async moveProposal(id, clientId, { to, at = null }) {
      const p = proposed.find((x) => x.id === id && x.client_id === String(clientId) && x.status === "waiting");
      if (!p) return false;
      p.status = to; p.decided_at = at;
      return true;
    },
    async emit(e) { outbox.push(clone(e)); },
    async emitOnce(e, key) { const k = `${e.client_id} ${key}`; if (onces.has(k)) return false; onces.add(k); outbox.push(clone(e)); return true; },
    /** Events of a type nobody has delivered yet, oldest first: every client's, or one client's. */
    async waiting(type, clientId = null) {
      return inTurn(outbox.map((e, i) => ({ id: `ev_${i}`, ...clone(e) }))
        .filter((e, i) => e.type === type && !delivered.has(`ev_${i}`) && (clientId == null || e.client_id === String(clientId))));
    },
    /** Marks an event delivered; false when another pass got to it first. */
    async claim(id, at) { if (delivered.has(id)) return false; delivered.set(id, at); return true; },
    async unclaim(id) { delivered.delete(id); },
    /** The client's name, the owner's first name and email: for the email that stands in for a push, and the private page. */
    async contact(id) { return clone(contacts.get(String(id)) ?? null); },
    /** What the owner told Hagen on the demo, carried to this business when its card was saved, or null. */
    async discovery(id) { return clone(heard.get(String(id)) ?? null); },
    /** Has this business's owner ever signed in? (lib/seat.js) */
    async signedIn(id) { return !unsigned.has(String(id)); },
    ...(team.size ? { async people(id) { return clone(team.get(String(id)) ?? []); }, async personSignedIn(userId) { return [...team.values()].flat().some((p) => p.user_id === userId && p.signed_in !== false); } } : {}),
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
  };
}

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

/** What PostgREST and Postgres answer for a table that is not there. */
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);

/** The same words give the same id, in the form the database keeps. */
const idOf = (s) => { const h = createHash("sha256").update(s).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };

/** The Homes this server has made (lib/home_kept.js), the last few of them, for one database. */
const HOMES_HERE = 12, homesOf = new Map(), homesOn = new WeakMap();
/** By the database's address where the client carries it: a request makes a client of its own (api/owner.js), and the copies outlive it. */
const homesHere = (db) => { const [all, at] = typeof db.supabaseUrl === "string" ? [homesOf, db.supabaseUrl] : [homesOn, db]; return all.get(at) ?? all.set(at, new Map()).get(at); };

/** A plan that is over: nothing new is worked out for it and no alert goes out (terms.html, "After you leave"). A card that failed is not over. */
const ENDED = ["churned", "declined"];

/** The same store over Supabase (the service role's client). A read or write that fails throws. */
export function supabaseStore(db) {
  return {
    /** Who the owner added, for the rules that name one (lib/rule_book.js). */
    people: (id) => listPeople(db, id),
    async clients() {
      // page by page: one read stops at 1,000 lines, about 125 businesses, and the rest would never be looked at
      const every = async (ask, what) => { for (const out = []; ;) { const got = must(await ask().range(out.length, out.length + 999), what) ?? []; out.push(...got); if (got.length < 1000) return out; } };
      const gone = new Set((await every(() => db.from("clients").select("id").in("status", ENDED).order("id"), "reading whose plan has ended")).map((r) => r.id));
      return [...new Set((await every(() => db.from("hubris_inputs").select("client_id").order("client_id").order("kind"), "reading the clients")).map((r) => r.client_id))].filter((id) => !gone.has(id));
    },
    async inputs(id, { seen = null, held = null } = {}) {
      if (held?.has(id)) return held.get(id).of(id);
      const rows = must(await db.from("hubris_inputs").select("kind, name, rows, updated_at").eq("client_id", id), "reading the files") ?? [];
      for (const k of KINDS) seen?.set(`${id}:${k}`, rows.find((r) => r.kind === k)?.updated_at ?? null);
      const got = new Held(Object.fromEntries(rows.map((r) => [r.kind, r])), KINDS.filter((k) => k !== "setup"));
      held?.set(id, got);
      return got.of(id);
    },
    async input(id, kind) {
      const f = must(await db.from("hubris_inputs").select("name, rows, updated_at").eq("client_id", id).eq("kind", kind).maybeSingle(), "reading a file");
      return f ? { name: f.name ?? null, rows: f.rows, at: f.updated_at ?? null } : null;
    },
    async putInput(id, kind, { name = null, rows, at, seen = null, held = null }) {
      if (!KINDS.includes(kind)) throw new Error(`no kind of file "${kind}"`);
      const spot = `${id}:${kind}`;
      if (!seen?.has(spot)) {
        must(await db.from("hubris_inputs").upsert({ client_id: id, kind, name, rows, updated_at: at }, { onConflict: "client_id,kind" }), "saving the file");
        held?.delete(id);
        return at;
      }
      // the database compares and writes in one step, so of two saves worked out from one read only the first goes through
      const was = seen.get(spot), row = { name, rows, updated_at: after(kind, at, was) };
      const { data, error } = was == null ? await db.from("hubris_inputs").insert({ client_id: id, kind, ...row }).select("updated_at")
        : await db.from("hubris_inputs").update(row).eq("client_id", id).eq("kind", kind).eq("updated_at", was).select("updated_at");
      if (error?.code === "23505") throw new Stale(kind);
      const kept = must({ data, error }, "saving the file") ?? [];
      if (!kept.length) throw new Stale(kind);
      seen.set(spot, kept[0].updated_at);
      held?.get(id)?.put(kind, { name, rows, updated_at: kept[0].updated_at });
      return row.updated_at;
    },
    async stamp(id) { const at = new Map((must(await db.from("hubris_inputs").select("kind, updated_at").eq("client_id", id), "reading which save this is") ?? []).map((f) => [f.kind, f.updated_at])); return this.stampOf((k) => at.get(k) ?? null); },
    stampOf: (at) => KINDS.filter((k) => at(k) != null).map((k) => `${k} ${at(k)}`).sort().join(","),
    // Home as it was last worked out for one person (lib/home_kept.js): the copy this server made, then the one in the database
    // (supabase/migrations/20261223000001_kept_homes.sql). Until the migration is applied that table is missing: each server
    // keeps its own copies and nothing fails. A copy is only shown when its key still fits, so an old one is never seen.
    async homes(id, who) {
      const here = homesHere(db).get(`${id} ${who}`), out = here ? [{ ...here, view: async () => here.view }] : [];
      const { data, error } = await db.from("hubris_homes").select("key, basis, opened_at").eq("client_id", id).eq("who", who).maybeSingle();
      if (error && !MISSING_TABLE.has(error.code)) throw new Error(`reading the kept Home: ${error.message}`);
      // its screen is close to a megabyte, so it is read only once the key fits; the key is asked for again, so a newer one is never taken for it
      if (data && data.key !== here?.key) out.push({ key: data.key, basis: data.basis, opened: data.opened_at, view: async () => (await db.from("hubris_homes").select("view").eq("client_id", id).eq("who", who).eq("key", data.key).maybeSingle()).data?.view ?? null });
      return out;
    },
    async keepHome(id, who, { key, basis, view, at, opened = at }) {
      const here = homesHere(db);
      here.delete(`${id} ${who}`); here.set(`${id} ${who}`, { key, basis, view, opened });
      while (here.size > HOMES_HERE) here.delete(here.keys().next().value);
      const { error } = await db.from("hubris_homes").upsert({ client_id: id, who, key, basis, view, made_at: at, opened_at: opened }, { onConflict: "client_id,who" });
      if (error && !MISSING_TABLE.has(error.code)) throw new Error(`keeping Home: ${error.message}`);
    },
    async homeOpened(id, who, at) {
      const here = homesHere(db).get(`${id} ${who}`);
      if (here) here.opened = at;
      const { error } = await db.from("hubris_homes").update({ opened_at: at }).eq("client_id", id).eq("who", who);
      if (error && !MISSING_TABLE.has(error.code)) throw new Error(`marking Home as opened: ${error.message}`);
    },
    async homesOpened(since) {
      const { data, error } = await db.from("hubris_homes").select("client_id, who, basis, opened_at").gte("opened_at", since).order("opened_at", { ascending: true }).limit(1000);
      if (error && !MISSING_TABLE.has(error.code)) throw new Error(`reading the kept Homes: ${error.message}`);
      return (data ?? []).map((h) => ({ client_id: h.client_id, who: h.who, basis: h.basis, opened: h.opened_at }));
    },
    async swapInput(id, kind, { was, name = null, rows, at, seen = null, held = null }) {
      const row = { name, rows, updated_at: after(kind, at, was) };
      const { data, error } = was == null ? await db.from("hubris_inputs").insert({ client_id: id, kind, ...row }).select("updated_at")
        : await db.from("hubris_inputs").update(row).eq("client_id", id).eq("kind", kind).eq("updated_at", was).select("updated_at");
      if (was == null && error?.code === "23505") return false;
      const kept = must({ data, error }, "saving the file") ?? [];
      if (kept.length !== 1) return false;
      seen?.set(`${id}:${kind}`, kept[0].updated_at);
      held?.get(id)?.put(kind, { name, rows, updated_at: kept[0].updated_at });
      return true;
    },
    // the layout book (supabase/migrations/20261220000001_layout_book.sql): one row, shared by every client. Until the
    // migration is applied the table is missing; the book reads empty and a lesson is not kept, and no file fails for it.
    async layouts() {
      const { data, error } = await db.from("hubris_layouts").select("book").eq("id", 1).maybeSingle();
      return error ? null : data?.book ?? null;
    },
    async putLayouts(book, at) {
      const { error } = await db.from("hubris_layouts").upsert({ id: 1, book, updated_at: at }, { onConflict: "id" });
      if (error) console.error("layouts: not kept:", error.message);
    },
    async recent(id, n = 50) {
      const rows = must(await db.from("hubris_log").select("at, trigger, what, detail").eq("client_id", id).order("at", { ascending: false }).limit(n), "reading the log") ?? [];
      return rows.reverse().map((r) => cleanLine({ client_id: id, ...r }));
    },
    async logged(id, { whats, from = null, to = null, first = null }) {
      const out = [];
      for (;;) {
        let q = db.from("hubris_log").select("at, trigger, what, detail").eq("client_id", id).in("what", whats);
        if (from) q = q.gte("at", from);
        if (to) q = q.lt("at", to);
        // PostgREST hands back at most 1,000 at a time; the id settles two lines of one moment, so no page skips one
        const rows = must(await q.order("at", { ascending: true }).order("id", { ascending: true }).range(out.length, out.length + (first ?? 1000) - 1), "reading the log") ?? [];
        out.push(...rows.map((r) => cleanLine({ client_id: id, ...r })));
        if (first || rows.length < 1000) return out;
      }
    },
    async watched(id) {
      const rows = must(await db.from("hubris_log").select("detail").eq("client_id", id).eq("what", "lists_watched").order("at", { ascending: false }).limit(1), "reading the lists' last look") ?? [];
      return rows[0]?.detail ?? null;
    },
    async llmSince(id) {
      const turn = (must(await db.from("hubris_log").select("at, what").eq("client_id", id).in("what", ["mcp_key", "mcp_off"]).order("at", { ascending: false }).limit(1), "reading the log") ?? [])[0];
      if (!turn || turn.what === "mcp_off") return null;
      const first = must(await db.from("mcp_log").select("at").eq("client_id", id).eq("method", "tools/call").gte("at", turn.at).order("at", { ascending: true }).limit(1), "reading the MCP log") ?? [];
      return first[0]?.at ?? null;
    },
    async llmApp(id) {
      return appOfTurns(must(await db.from("hubris_log").select("what, detail").eq("client_id", id).in("what", APP_TURNS).order("at", { ascending: false }).limit(TURNS_READ), "reading the log") ?? []);
    },
    async llmState(id) {
      const turn = (must(await db.from("hubris_log").select("at, what").eq("client_id", id).in("what", ["mcp_key", "mcp_off"]).order("at", { ascending: false }).limit(1), "reading the log") ?? [])[0];
      if (!turn) return null;
      if (turn.what === "mcp_off") return { on: false };
      const q = (asc) => db.from("mcp_log").select("at, tool").eq("client_id", id).eq("method", "tools/call").gte("at", turn.at).order("at", { ascending: asc }).limit(1);
      // any call at all is the connection seen: an app says hello before it asks for anything
      const any = db.from("mcp_log").select("at").eq("client_id", id).gte("at", turn.at).order("at", { ascending: false }).limit(1);
      const [first, last, seen] = await Promise.all([q(true), q(false), any]).then((rs) => rs.map((r) => (must(r, "reading the MCP log") ?? [])[0] ?? null));
      return { on: true, made: turn.at, seen: seen?.at ?? null, since: first?.at ?? null, last: last ? { at: last.at, tool: last.tool ?? null } : null };
    },
    async log(e) { must(await db.from("hubris_log").insert(e), "writing the log"); },
    // the drafts the owner's own AI kept (supabase/migrations/20261212000002_connector_parts.sql mcp_drafts)
    async drafts(id) {
      return (must(await db.from("mcp_drafts").select("id, kind, draft, created_at").eq("client_id", id).eq("status", "waiting").order("created_at", { ascending: false }).limit(500), "reading the drafts") ?? []).map(cleanDraft);
    },
    async moveDraft(id, clientId, { to, at }) {
      const rows = must(await db.from("mcp_drafts").update({ status: to, decided_at: at }).eq("id", id).eq("client_id", clientId).eq("status", "waiting").select("id"), "marking a draft") ?? [];
      return rows.length === 1;
    },
    // the changes waiting for the owner's yes (supabase/migrations/20261221000002_connector_proposals.sql). Read with
    // every screen, so a read that fails (the table not there yet included) shows none waiting and stops nothing else.
    async proposals(id) {
      const { data, error } = await db.from("mcp_changes").select("id, change, created_at").eq("client_id", id).eq("status", "waiting").order("created_at", { ascending: true }).limit(20);
      if (error && !MISSING_TABLE.has(error.code)) console.error("proposals: not read:", error.message);
      return error ? [] : (data ?? []).map(cleanProposal);
    },
    async moveProposal(id, clientId, { to, at = null }) {
      const rows = must(await db.from("mcp_changes").update({ status: to, decided_at: at }).eq("id", id).eq("client_id", clientId).eq("status", "waiting").select("id"), "answering a proposal") ?? [];
      return rows.length === 1;
    },
    async emit(e) { must(await db.from("hubris_outbox").insert(e), "writing the outbox"); },
    /** One that goes out once however many passes run at that moment: its row's id is made from what it is, so a second is refused. */
    async emitOnce(e, key) {
      const r = await db.from("hubris_outbox").insert({ ...e, id: idOf(`${e.client_id} ${key}`) });
      if (r.error?.code === "23505") return false;
      must(r, "writing the outbox");
      return true;
    },
    async waiting(type, clientId = null) {
      const full = [], kept = [];   // a page that is mostly one client's is read again without them, so what can't go out for one holds nobody else's up
      for (;;) {
        let q = db.from("hubris_outbox").select("id, client_id, at, type, body").eq("type", type).is("delivered_at", null);
        if (clientId != null) q = q.eq("client_id", clientId);
        if (full.length) q = q.not("client_id", "in", `(${full.join(",")})`);
        const rows = must(await q.order("at", { ascending: true }).limit(200), "reading the outbox") ?? [], of = Map.groupBy(rows, (e) => e.client_id), many = [...of].filter(([, es]) => es.length >= EACH);
        if (clientId != null || rows.length < 200 || !many.length || full.length >= 100) return inTurn([...kept, ...rows]);
        for (const [id, es] of many) { full.push(id); kept.push(...es.slice(0, EACH)); }
      }
    },
    async claim(id, at) {
      const rows = must(await db.from("hubris_outbox").update({ delivered_at: at }).eq("id", id).is("delivered_at", null).select("id"), "marking a delivery") ?? [];
      return rows.length === 1;
    },
    async unclaim(id) { must(await db.from("hubris_outbox").update({ delivered_at: null }).eq("id", id), "unmarking a delivery"); },
    async contact(id) {
      const row = must(await db.from("clients").select("contact_email, company_name, contact_name, retainer_started_at, status").eq("id", id).maybeSingle(), "reading the client");
      return row ? { email: row.contact_email ?? null, business: row.company_name ?? "", name: String(row.contact_name ?? "").trim().split(/\s+/)[0] || null, started_at: row.retainer_started_at ?? null, ...(ENDED.includes(row.status) ? { ended: true } : {}) } : null;
    },
    /** The demo's answers carried to this business when its card was saved: the newest "demo_carried" event's (lib/discovery_carry.js). */
    async discovery(id) {
      const rows = must(await db.from("funnel_events").select("payload, occurred_at").eq("kind", "demo_carried").eq("client_id", id)
        .order("occurred_at", { ascending: false }).limit(1), "reading the demo's answers") ?? [];
      return Array.isArray(rows[0]?.payload?.answers) ? rows[0].payload.answers : null;
    },
    async signedIn(id) { return seatSignedIn(db, id); },
    /** Has this one person, whom the owner added, ever signed in? */
    async personSignedIn(userId) { return userId ? usersSignedIn(db, [userId]) : false; },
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
  };
}
