/**
 * The agent (docs/build/SPEC.md section 7.8, task 5d): Hubris's job on each new file or order. One
 * run, for one client, in this order:
 *
 *   1. read    the client's own files (invoices, supplier bills, bank statement, setup)
 *   2. find    attack and defense (lib/attack.js, lib/defense.js), plus the tools on the statement
 *   3. rank    the finds, largest first, one per account and kind
 *   4. seal    each new find as a call on the Record before anything is done about it (lib/calls.js);
 *              the house rules (lib/house_rules.js) decide "coming up" or "needs your yes", and a
 *              move they forbid outright is not called at all
 *   5. act     a "coming up" call whose stop window has passed is called and goes out: its message is
 *              queued in the outbox, never sent from here (the owner app delivers the outbox)
 *   6. grade   a call out for MEASURE_AFTER_DAYS is measured where a measurement exists, graded by the
 *              rules in lib/calls.js and sealed; one with no measurement yet is marked due and waits
 *   7. tell    every step writes the log (the Forest's activity log) and emits what others show:
 *              feed lines, push notices for the owner, the tree's account states, and anything broken
 *
 * It is triggered at once when a file or an order arrives (handleArrival, called by the function that
 * received it), and by the hourly catch-up pass (runAll), which runs every client on its own so one
 * client's failure never stops another's. It never sends a message, charges a card or touches another
 * client's data: a run reads and writes only its own client's rows through the store.
 *
 * The store (lib/agent_store.js) is the only thing that touches storage:
 *   clients() -> [clientId]          inputs(id) -> { setup, rows, bills, statement, files }
 *   calls(id) -> [call]              putCall(call)
 *   record(id) -> record | null      putRecord(id, record, prevHead) -> true, or false when another
 *                                    run sealed first (the run stops; the other carries it)
 *   log(entry)                       emit(event)
 */
import { createHash } from "node:crypto";
import { attack, creditWins, quietComeBackRate } from "./attack.js";
import { defense, toolsOnStatement } from "./defense.js";
import { ordersOf } from "./firstrun.js";
import { advance, callFromFind, emptyRecord, grade, sealCalled, sealMeasured } from "./calls.js";
import { allows, DEFAULT_RULES } from "./house_rules.js";
import { messageFor } from "./outreach.js";

/** How long a planned move waits under "Coming up" for the owner's "Stop this" before it is called. */
export const STOP_WINDOW_HOURS = 24;
/** A call is measured this many days after it went out (a call promises its first thirty days). */
export const MEASURE_AFTER_DAYS = 30;
/** A find already called is not called again for the same account and kind inside this many days. */
export const RECALL_AFTER_DAYS = 30;
/** What starts a run: a file or an order arriving, the hourly catch-up, or the daily check. */
export const TRIGGERS = ["file", "order", "catch_up", "daily"];
export const DONE = ["landed", "missed", "stopped"];

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString();
const dayOf = (t) => iso(t).slice(0, 10);
const usd = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`;
const dayNo = (d) => Date.parse(`${d}T00:00:00Z`) / DAY;

/** The house-rules move a find asks for: who it contacts, and how far a price moves. */
export function moveOf(find) {
  if (find.kind === "lapsed") return { kind: "win_back", who: find.who };
  if (find.kind === "slipping" || find.kind === "cross_sell" || find.kind === "slow_payer") return { kind: "message", who: find.who };
  if (find.kind === "stale_price") return { kind: "price", who: find.who, raisePct: find.raisePct ?? null };
  if (find.kind === "small_drop" || find.kind === "cost_to_serve") return { kind: "price", who: find.who, raisePct: null };
  return { kind: "internal", who: find.who };   // a rebate, a supplier's creep, a tool: nobody's buyer is contacted
}

/** Every find, one per account and kind (the larger kept), largest first. */
export function rank(finds) {
  const best = new Map();
  for (const f of finds) {
    const k = `${f.kind}:${f.who}`;
    const was = best.get(k);
    if (!was || f.worth.high + f.worth.low > was.worth.high + was.worth.low) best.set(k, f);
  }
  return [...best.values()].sort((a, b) => b.worth.low + b.worth.high - (a.worth.low + a.worth.high) || (a.who < b.who ? -1 : 1));
}

/** The accounts with the most spend in the last year, largest first: who the heads-up rule protects. */
export function topAccounts(rows, asOf) {
  const spend = new Map();
  for (const r of rows) if (dayNo(asOf) - dayNo(r.when) < 365) spend.set(r.who, (spend.get(r.who) ?? 0) + r.cents);
  return [...spend.entries()].sort((a, b) => b[1] - a[1]).map(([who]) => who);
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
 * What a call made, measured on the client's own files, in cents, or null when this kind has no
 * measurement yet. A won-back or kept account is credited only above the share of quiet spells in
 * the client's own history that ended with no reminder (lib/attack.js creditWins); a tool is credited
 * in full once its charge has stopped (lib/defense.js toolsOnStatement).
 */
export function measure(call, inputs, credits) {
  const issued = dayOf(call.issued_at);
  const until = dayOf(Date.parse(call.issued_at) + MEASURE_AFTER_DAYS * DAY);
  const who = call.evidence?.account;
  if (call.kind === "tool") {
    const c = (credits ?? []).find((x) => x.who === who);
    return c ? { cents: c.cents, says: c.detail } : { cents: 0, says: `${who} is still charging.` };
  }
  if (call.kind === "slipping" || call.kind === "lapsed") {
    const rows = inputs.rows ?? [];
    const os = ordersOf(rows.filter((r) => r.when <= until)).get(who) ?? [];
    const before = os.filter((o) => o.when <= issued), after = os.filter((o) => o.when > issued && o.when <= until);
    if (!before.length) return null;
    const quiet = Math.max(1, dayNo(issued) - dayNo(before[before.length - 1].when));
    const won = creditWins(after.map((o) => ({ cents: o.cents })), quietComeBackRate(rows.filter((r) => r.when <= issued), quiet, issued));
    return { cents: won.cents, says: after.length ? won.says : `${who} has not ordered since the call.` };
  }
  return null;
}

/**
 * One run for one client. Returns { clientId, trigger, sealed, held, called, graded, waiting, stopped }:
 * stopped is set when another run sealed first, and this one left everything to it.
 */
export async function runAgent({ store, clientId, trigger = "catch_up", now = new Date() }) {
  if (!TRIGGERS.includes(trigger)) throw new Error(`unknown trigger: ${trigger}`);
  const at = iso(now), today = dayOf(now);
  const out = { clientId, trigger, sealed: [], held: [], called: [], graded: [], waiting: [], stopped: false };
  // held until the run's seals are stored, so a run that loses the race tells nobody about calls it never kept
  const logs = [], events = [];
  const log = async (what, detail = {}) => { logs.push({ client_id: clientId, at, trigger, what, detail }); };
  const emit = async (type, body) => { events.push({ client_id: clientId, at, type, body }); };

  const inputs = await store.inputs(clientId);
  const setup = inputs.setup ?? {};
  const rows = inputs.rows ?? [];
  const asOf = rows.reduce((m, r) => (r.when > m ? r.when : m), "") || today;
  await log("read", { invoice_lines: rows.length, bills: inputs.bills?.length ?? 0, statement_lines: inputs.statement?.length ?? 0 });

  const { finds, states, credits } = findAll(inputs, asOf);
  await log("found", { finds: finds.length, worth_high_cents: finds.reduce((s, f) => s + f.worth.high, 0) });
  if (Object.keys(states ?? {}).length) await emit("tree", { states });

  const calls = await store.calls(clientId);
  let record = (await store.record(clientId)) ?? emptyRecord(clientId);
  const head = record.head;
  const rules = { ...DEFAULT_RULES, ...(setup.house_rules ?? {}) };
  const top = topAccounts(rows, asOf);
  const changed = [];

  // 4. seal each new find, before anything is done about it
  for (const f of finds) {
    const key = `${f.kind}:${f.who}`;
    const recent = calls.find((c) => c.dedupe_key === key && (!DONE.includes(c.state) || Date.parse(at) - Date.parse(c.issued_at) < RECALL_AFTER_DAYS * DAY));
    if (recent) continue;
    const verdict = allows(moveOf(f), { rules, topAccounts: top, sent: [], today });
    if (!verdict.go && !verdict.needsYes) {
      out.held.push(key);
      await log("held", { dedupe_key: key, why: verdict.why });
      continue;
    }
    const d = callFromFind(f, { clientId, directiveId: callId(clientId, key, today), issuedAt: at });
    record = sealCalled(record, d, at);
    const call = { ...d, state: verdict.needsYes ? "needs_yes" : "coming_up", why: verdict.why, find: f, updated_at: at };
    calls.push(call); changed.push(call); out.sealed.push(d.id);
    await log("sealed", { call: d.id, dedupe_key: key, state: call.state, band: d.band });
    await emit("feed", { call: d.id, line: `I called it: ${f.move} Expected ${usd(Math.round(d.band[0] * 100))} to ${usd(Math.round(d.band[1] * 100))} in the next ${MEASURE_AFTER_DAYS} days.` });
    if (call.state === "needs_yes") await emit("push", { call: d.id, title: "Needs your yes", body: `${f.move} ${verdict.why}` });
  }

  // 5. act: a planned move nobody stopped is called and goes out, its message queued
  for (const c of calls) {
    if (c.state !== "coming_up" || Date.parse(at) - Date.parse(c.issued_at) < STOP_WINDOW_HOURS * 3600000) continue;
    c.state = advance(advance(c.state, "called"), "out");
    c.out_at = at; c.updated_at = at; changed.push(c); out.called.push(c.id);
    const words = moveOf(c.find).kind === "internal" ? null : messageFor(c.find, { business: setup.business, owner: setup.owner });
    if (words) await emit("send", { call: c.id, to: c.evidence?.account, words });
    await log("called", { call: c.id, message_queued: Boolean(words) });
    await emit("feed", { call: c.id, line: words ? `Sent to ${c.evidence?.account}: "${words}"` : `On it: ${c.action_text}` });
  }

  // 6. grade what is due
  for (const c of calls) {
    if (c.state !== "out" || Date.parse(at) - Date.parse(c.out_at ?? c.issued_at) < MEASURE_AFTER_DAYS * DAY) continue;
    c.state = advance(c.state, "due"); c.updated_at = at; changed.push(c);
    const m = measure(c, inputs, credits);
    if (!m) { out.waiting.push(c.id); await log("due", { call: c.id, why: "no measurement for this kind of call yet" }); continue; }
    const g = grade(c, m.cents);
    record = sealMeasured(record, c, { measuredUsd: g.creditedCents / 100, grade: c.grade, status: g.landed ? "landed" : "missed" }, at);
    c.state = advance(c.state, g.landed ? "landed" : "missed");
    c.credited_cents = g.creditedCents; out.graded.push(c.id);
    await log("graded", { call: c.id, state: c.state, credited_cents: g.creditedCents, why: g.why });
    await emit("feed", { call: c.id, line: `${c.state === "landed" ? "Landed" : "Missed"}: ${c.action_text} ${m.says}` });
    if (c.state === "landed") await emit("push", { call: c.id, title: "A call landed", body: `${c.action_text} ${usd(g.creditedCents)} credited.` });
  }

  if (record.head !== head) {
    if (!(await store.putRecord(clientId, record, head))) {
      out.stopped = true;
      await store.log({ client_id: clientId, at, trigger, what: "stopped", detail: { why: "another run sealed first; it carries this one's work" } });
      return out;
    }
  }
  for (const c of changed) await store.putCall(c);
  await log("done", { sealed: out.sealed.length, held: out.held.length, called: out.called.length, graded: out.graded.length, waiting: out.waiting.length });
  for (const e of logs) await store.log(e);
  for (const e of events) await store.emit(e);
  return out;
}

/** A file or an order arrived: run that client's agent at once. A failure is reported, never thrown. */
export async function handleArrival({ store, clientId, kind, now = new Date() }) {
  if (kind !== "file" && kind !== "order") return { ok: false, error: `unknown arrival: ${kind}` };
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
