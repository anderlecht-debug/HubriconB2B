/**
 * The agent: Hubris's job on each new file or order. One run, for one client, in this order:
 *
 *   1. read    the client's own files (invoices, supplier bills, bank statement, setup)
 *   2. find    what the readings show in them (lib/attack.js, lib/defense.js, the tools on the statement), ranked.
 *              Nothing found is sealed, sent or charged as a move of Hubris's own (Hagen, 2026-12-19: "Only what owners
 *              name or keep"): it is offered in Built as a list to keep (lib/own_propose.js, from "found")
 *   3. read    what the lists the owner keeps brought (lib/own_proof.js): a list's call for a month is read off the files
 *              once the month is over and the invoices reach READ_AFTER_DAYS past it, and sealed
 *   4. keep    what each kept list of costs or prices shows is sealed as a call of kind BUILT, one for a list and a
 *              month, with the rows and the first day of each: nothing is sent, and it is read in step 3
 *   5. tell    every step writes the log (the Forest's activity log) and emits what others show: the tree's account
 *              states, and anything broken
 *
 * It is triggered at once when a file or an order arrives (handleArrival, called by the function that received it),
 * and by the hourly catch-up pass (runAll), which runs every client on its own so one client's failure never stops
 * another's. It never sends a message, charges a card or touches another client's data: a run reads and writes only
 * its own client's rows through the store.
 *
 * The store (lib/agent_store.js) is the only thing that touches storage:
 *   clients() -> [clientId]          inputs(id) -> { setup, rows, bills, statement, files, own }
 *   calls(id) -> [call]              putCall(call)
 *   record(id) -> record | null      putRecord(id, record, prevHead) -> true, or false when another
 *                                    run sealed first (the run stops; the other carries it)
 *   contact(id) -> { started_at }    log(entry)        emit(event)
 */
import { createHash } from "node:crypto";
import { attack } from "./attack.js";
import { defense, toolsOnStatement } from "./defense.js";
import { GRADING, advance, emptyRecord, sealCalled, sealMeasured } from "./calls.js";
import { monthOf } from "./owner_month.js";
import { MAX_SHOWN } from "./own.js";
import { BUILT, builtCall, builtToSeal, readBuilt } from "./own_proof.js";

/** What starts a run: a file or an order arriving, the owner's yes, the hourly catch-up, or the daily check. */
export const TRIGGERS = ["file", "order", "answer", "catch_up", "daily"];

const iso = (t) => new Date(t).toISOString();
const dayOf = (t) => iso(t).slice(0, 10);

/** Every find, one per account and kind (the larger kept; a rebate, one per supplier and quarter), largest first. */
export function rank(finds) {
  const best = new Map();
  for (const f of finds) {
    const k = `${f.kind}:${f.who}${f.quarter ? `:${f.quarter}` : ""}`;
    const was = best.get(k);
    if (!was || f.worth.high + f.worth.low > was.worth.high + was.worth.low) best.set(k, f);
  }
  return [...best.values()].sort((a, b) => b.worth.low + b.worth.high - (a.worth.low + a.worth.high) || (a.who < b.who ? -1 : 1));
}

/** A call's id: the same client, find and day always make the same id, so a repeated run cannot call twice. */
export const callId = (clientId, dedupeKey, day) =>
  `h-${createHash("sha256").update(`${clientId}|${dedupeKey}|${day}`).digest("hex").slice(0, 16)}`;

/** Everything the modules find in the client's own files, ranked. */
export function findAll(inputs, asOf) {
  const { rows = [], bills = null, statement = null, setup = null, files = {} } = inputs;
  const file = files.invoices ?? "your invoices";
  const a = rows.length ? attack({ rows, setup, asOf, file }) : { finds: [], states: {} };
  const d = rows.length ? defense({ rows, bills, setup, asOf, file, billsFile: files.bills ?? "your supplier bills" }) : { finds: [] };
  // a tool is read to the statement's own last day: a charge that stopped shows only there
  const t = statement && setup?.tools?.length ? toolsOnStatement(statement, setup.tools) : { finds: [], credits: [] };
  return { finds: rank([...a.finds, ...d.finds, ...t.finds]), states: a.states, credits: t.credits };
}

/**
 * One run for one client. Returns { clientId, trigger, sealed, graded, waiting, built, stopped }: built lists the calls
 * sealed for what the owner's kept lists showed (they are in sealed too); stopped is set when another run sealed
 * first, and this one left everything to it.
 */
export async function runAgent({ store, clientId, trigger = "catch_up", now = new Date() }) {
  if (!TRIGGERS.includes(trigger)) throw new Error(`unknown trigger: ${trigger}`);
  const at = iso(now), today = dayOf(now);
  const out = { clientId, trigger, sealed: [], graded: [], waiting: [], built: [], stopped: false };
  // held until the run's seals are stored, so a run that loses the race tells nobody about calls it never kept
  const logs = [], events = [];
  const log = async (what, detail = {}) => { logs.push({ client_id: clientId, at, trigger, what, detail }); };
  const emit = async (type, body) => { events.push({ client_id: clientId, at, type, body }); };

  const inputs = await store.inputs(clientId);
  const rows = inputs.rows ?? [];
  const asOf = rows.reduce((m, r) => (r.when > m ? r.when : m), "") || today;
  await log("read", { invoice_lines: rows.length, bills: inputs.bills?.length ?? 0, statement_lines: inputs.statement?.length ?? 0 });

  const { finds, states } = findAll(inputs, asOf);
  await log("found", { finds: finds.length, worth_high_cents: finds.reduce((s, f) => s + f.worth.high, 0) });
  if (Object.keys(states ?? {}).length) await emit("tree", { states });

  const calls = await store.calls(clientId);
  let record = (await store.record(clientId)) ?? emptyRecord(clientId);
  const head = record.head;
  const changed = [];
  // the charge at signing starts the client's months (lib/owner_month.js monthOf); unknown, they are calendar months
  const contact = await store.contact?.(clientId);
  const startedAt = contact?.started_at ?? null;
  const before = (a, b) => (a.issued_at === b.issued_at ? (a.id < b.id ? -1 : 1) : a.issued_at < b.issued_at ? -1 : 1);
  const claimed = new Set(calls.flatMap((c) => c.claimed_lines ?? []));

  // 3. read what the lists the owner keeps brought (lib/own_proof.js), oldest first: a list's call for a month, once
  // the month is over and the invoices reach a week past it. A line of a bill or an invoice counts once, here too
  for (const c of calls.filter((x) => x.kind === BUILT && (x.state === "out" || x.state === "due")).sort(before)) {
    if (today < c.evidence.window.to) continue;
    if (c.state === "out") { c.state = advance(c.state, "due"); c.updated_at = at; changed.push(c); }
    const m = readBuilt({ call: c, calls, inputs, claimed });
    if (!m) { out.waiting.push(c.id); continue; }
    // under $25 counts nothing, as for any call (GRADING); nothing is capped, because nothing was promised
    const credited = m.cents >= GRADING.floorCents ? m.cents : 0, landed = credited > 0;
    c.claimed_lines = m.lines;
    for (const k of m.lines) claimed.add(k);
    const basis = { basis: "kept_list", list: c.evidence.list, window: c.evidence.window, files_to: m.files_to, parts: m.parts };
    record = sealMeasured(record, c, { measuredUsd: credited / 100, grade: c.grade, status: landed ? "landed" : "missed", after: basis }, at);
    c.state = advance(c.state, landed ? "landed" : "missed");
    c.credited_cents = credited; c.measured = { says: m.says, at, basis }; c.updated_at = at;
    if (!changed.includes(c)) changed.push(c);
    out.graded.push(c.id);
    await log("graded", { call: c.id, state: c.state, credited_cents: credited, why: "read off what its list had shown" });
  }

  // 4. seal what the lists the owner keeps show today (lib/own_proof.js builtToSeal): for each list of costs or prices,
  // a call for the month, with the rows and the first day of each. Nothing is sent, and nothing is promised
  const month = monthOf(now, startedAt), window = { from: dayOf(month.start), to: dayOf(month.end) };
  for (const b of builtToSeal({ calls, own: inputs.own, inputs, today, window, max: MAX_SHOWN })) {
    const key = `${BUILT}:${b.reads}:${b.list}:${window.from}:${b.n}`;
    const d = builtCall(b, { clientId, id: callId(clientId, key, today), at, key, file: (b.reads === "spent_less" ? inputs.files?.bills : inputs.files?.invoices) ?? null });
    record = sealCalled(record, d, at);
    const call = { ...d, state: "out", out_at: at, why: "A list you keep. Nothing is sent.", updated_at: at };
    calls.push(call); changed.push(call); out.sealed.push(d.id); out.built.push(d.id);
    await log("sealed", { call: d.id, dedupe_key: key, state: call.state, list: b.list, rows: b.rows.length });
  }

  if (record.head !== head) {
    if (!(await store.putRecord(clientId, record, head))) {
      out.stopped = true;
      await store.log({ client_id: clientId, at, trigger, what: "stopped", detail: { why: "another run sealed first; it carries this one's work" } });
      return out;
    }
  }
  for (const c of changed) await store.putCall(c);
  await log("done", { sealed: out.sealed.length, graded: out.graded.length, waiting: out.waiting.length });
  for (const e of logs) await store.log(e);
  for (const e of events) await store.emit(e);
  return out;
}

/** A file or an order arrived: run that client's agent at once. A failure is reported, never thrown. */
export async function handleArrival({ store, clientId, kind, now = new Date() }) {
  if (kind !== "file" && kind !== "order" && kind !== "answer") return { ok: false, error: `unknown arrival: ${kind}` };
  return runOne(store, clientId, kind, now);
}

async function runOne(store, clientId, trigger, now) {
  try {
    return { ok: true, ...(await runAgent({ store, clientId, trigger, now })) };
  } catch (err) {
    const message = String(err?.message ?? err);
    // reported to the Forest; a store that cannot even log this leaves it in the returned result
    try {
      await store.log({ client_id: clientId, at: iso(now), trigger, what: "broken", detail: { error: message } });
      await store.emit({ client_id: clientId, at: iso(now), type: "forest", body: { broken: message } });
    } catch { /* the result below still says it */ }
    return { ok: false, clientId, trigger, error: message };
  }
}

/** The hourly catch-up (or the daily check): every client, each on its own, so one failure stops no other. */
export async function runAll({ store, trigger = "catch_up", now = new Date() }) {
  const results = [];
  for (const id of await store.clients()) results.push(await runOne(store, id, trigger, now));
  return { ran: results.length, failed: results.filter((r) => !r.ok).map((r) => ({ clientId: r.clientId, error: r.error })), results };
}
