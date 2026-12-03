/**
 * Where the agent (lib/agent.js) keeps a client's files, calls, Record, log and outbox. Two stores
 * with one shape: memoryStore, for the tests and for Henderson Supply, and supabaseStore, over the
 * tables of supabase/migrations/20261203000001_hubris_agent.sql. Every read and write names its
 * client, so a run for one client never sees another's rows.
 */
import { emptyRecord } from "./calls.js";

const clone = (v) => (v == null ? v : structuredClone(v));
const assemble = (byKind) => ({
  setup: byKind.setup?.rows ?? null,
  rows: byKind.invoices?.rows ?? [],
  bills: byKind.bills?.rows ?? null,
  statement: byKind.statement?.rows ?? null,
  files: { invoices: byKind.invoices?.name, bills: byKind.bills?.name, statement: byKind.statement?.name },
});

/**
 * clients: { [clientId]: { setup, invoices: { name, rows }, bills: { name, rows }, statement: { name, rows } } }.
 * failOn: { [clientId]: message } makes that client's inputs fail to read, as a broken connection would.
 */
export function memoryStore({ clients = {}, failOn = {} } = {}) {
  const inputs = structuredClone(clients);
  const calls = new Map(), records = new Map();
  const logs = [], outbox = [];
  return {
    logs, outbox, callsById: calls, records, inputsOf: inputs,
    async clients() { return Object.keys(inputs); },
    async inputs(id) {
      if (failOn[id]) throw new Error(failOn[id]);
      const c = inputs[id];
      if (!c) throw new Error(`no files for client ${id}`);
      return clone(assemble({ setup: c.setup ? { rows: c.setup } : null, invoices: c.invoices, bills: c.bills, statement: c.statement }));
    },
    async calls(id) { return [...calls.values()].filter((c) => c.client_id === String(id)).map(clone); },
    async putCall(c) { calls.set(c.id, clone(c)); },
    async record(id) { return clone(records.get(String(id)) ?? null); },
    async putRecord(id, record, prevHead) {
      const now = records.get(String(id))?.head ?? emptyRecord(id).head;
      if (now !== prevHead) return false;
      records.set(String(id), clone(record));
      return true;
    },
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
      const rows = must(await db.from("hubris_inputs").select("kind, name, rows").eq("client_id", id), "reading the files") ?? [];
      if (!rows.length) throw new Error(`no files for client ${id}`);
      return assemble(Object.fromEntries(rows.map((r) => [r.kind, r])));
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
    async log(e) { must(await db.from("hubris_log").insert(e), "writing the log"); },
    async emit(e) { must(await db.from("hubris_outbox").insert(e), "writing the outbox"); },
  };
}
