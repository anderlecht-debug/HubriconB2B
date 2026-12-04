/**
 * Where the agent (lib/agent.js) keeps a client's files, calls, Record, log and outbox, and the owner
 * app its bookings (The Audience, lib/owner_audience.js). Two stores
 * with one shape: memoryStore, for the tests and for Henderson Supply, and supabaseStore, over the
 * tables of supabase/migrations/20261203000001_hubris_agent.sql (and 20261204000001_owner_bookings.sql
 * for the bookings). Every read and write names its
 * client, so a run for one client never sees another's rows.
 */
import { emptyRecord } from "./calls.js";

const clone = (v) => (v == null ? v : structuredClone(v));
export const KINDS = ["setup", "invoices", "bills", "statement"];
const assemble = (byKind) => ({
  setup: byKind.setup?.rows ?? null,
  rows: byKind.invoices?.rows ?? [],
  bills: byKind.bills?.rows ?? null,
  statement: byKind.statement?.rows ?? null,
  files: { invoices: byKind.invoices?.name, bills: byKind.bills?.name, statement: byKind.statement?.name },
  // when each file last arrived, for the owner app's stale and loading states
  received: Object.fromEntries(["invoices", "bills", "statement"].filter((k) => byKind[k]).map((k) => [k, byKind[k].at ?? byKind[k].updated_at ?? null])),
});

/** A client who has sent nothing yet. The agent treats it as any other failure to read; the owner app draws a seedling. */
export class NoFiles extends Error {
  /** setup: what the owner has given so far without a file (setup on the call), or null. */
  constructor(id, setup = null) { super(`no files for client ${id}`); this.name = "NoFiles"; this.setup = setup; }
}

/**
 * clients: { [clientId]: { setup, invoices: { name, rows }, bills: { name, rows }, statement: { name, rows }, bookings: [...] } }.
 * failOn: { [clientId]: message } makes that client's inputs fail to read, as a broken connection would.
 */
export function memoryStore({ clients = {}, failOn = {} } = {}) {
  const inputs = structuredClone(clients);
  const calls = new Map(), records = new Map(), books = new Map();
  for (const [id, c] of Object.entries(inputs)) {
    for (const b of c.bookings ?? []) books.set(b.id, { ...b, client_id: id });
    delete c.bookings;
  }
  const logs = [], outbox = [];
  return {
    logs, outbox, callsById: calls, records, inputsOf: inputs, bookingsById: books,
    async clients() { return Object.keys(inputs); },
    async inputs(id) {
      if (failOn[id]) throw new Error(failOn[id]);
      const c = inputs[id];
      if (!c || !(c.invoices || c.bills || c.statement)) throw new NoFiles(id, clone(c?.setup ?? null));
      return clone(assemble({ setup: c.setup ? { rows: c.setup } : null, invoices: c.invoices, bills: c.bills, statement: c.statement }));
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
    async log(e) { logs.push(clone(e)); },
    async emit(e) { outbox.push(clone(e)); },
  };
}

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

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
      return assemble(Object.fromEntries(rows.map((r) => [r.kind, r])));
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
    async log(e) { must(await db.from("hubris_log").insert(e), "writing the log"); },
    async emit(e) { must(await db.from("hubris_outbox").insert(e), "writing the outbox"); },
  };
}
