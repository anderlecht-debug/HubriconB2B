/**
 * The agent (docs/history/SPEC.md section 7.8, task 5d): Hubris's job on each new file or order. One
 * run, for one client, in this order:
 *
 *   1. read    the client's own files (invoices, supplier bills, bank statement, setup)
 *   2. find    attack and defense (lib/attack.js, lib/defense.js), plus the tools on the statement
 *   3. rank    the finds, largest first, one per account and kind
 *   4. seal    each new find as a call on the Record before anything is done about it (lib/calls.js);
 *              the house rules (lib/house_rules.js) decide "coming up" or "needs your yes", and a
 *              move they forbid outright is not called at all. About one account in four of the kinds
 *              in HOLD_BACK is held back by a draw from the call's own fingerprint: sealed like any
 *              call, sent nothing for HOLD_BACK.days, and measured to show what came with no note
 *   5. act     a "coming up" call whose stop window has passed, or one the owner said yes to, is called and goes out: its message is
 *              queued in the outbox, never sent from here. Nothing delivers it to a buyer yet: the feed
 *              says it is the owner's to send, and the account's page holds the note and its share button
 *   6. grade   a call out for MEASURE_AFTER_DAYS is measured on the client's files after it (measure),
 *              graded by the rules in lib/calls.js and sealed; one whose files do not yet reach the end
 *              of its thirty days is marked due and waits for them
 *   6d. read   what the lists the owner keeps brought (lib/own_proof.js): a list's call for a month is read off the
 *              files once the month is over and the invoices reach READ_AFTER_DAYS past it, and sealed like any grade
 *   7. keep    what each kept list of costs or prices shows is sealed as a call of kind BUILT, one for a list and a
 *              month, with the rows and the first day of each: nothing is sent, and it is read in 6d. This is the
 *              only thing a run seals while OWN_MOVES is off
 *   8. tell    every step writes the log (the Forest's activity log) and emits what others show:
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
import { attack, CAUTIOUS_Z, CROSS_WORTH, cautiousRate, cautiousShare, firstBuyRate, itemSeries, orderSeries, seriesShare, shareNoise, shareStats, stateOf } from "./attack.js";
import { costsFrom, defense, rebateLedger, toolsOnStatement } from "./defense.js";
import { ordersOf } from "./firstrun.js";
import { COHORT_KINDS, NO_RANGE, WORTH } from "./rules.js";
import { GRADING, advance, callFromFind, emptyRecord, grade, sealCalled, sealMeasured } from "./calls.js";
import { monthOf } from "./owner_month.js";
import { MONTH_DECIDED_DAY } from "./checkout.js";
import { allows, DEFAULT_RULES } from "./house_rules.js";
import { messageFor } from "./outreach.js";
import { nameSaid, productSaid } from "./notes.js";
import { MAX_SHOWN } from "./own.js";
import { BUILT, builtCall, builtToSeal, readBuilt } from "./own_proof.js";

/**
 * Whether the agent makes moves of its own: false. Hagen, 2026-12-19, on a card ("Should the engineer keep making its
 * own win-back notes, reminders and price changes?"): "Only what owners name or keep". The engineer builds what the
 * owner names in their own words, and what it finds is offered as a list to keep (lib/own_propose.js, from "found"),
 * never sealed, sent or charged as a move of its own. A run still reads the files, measures and seals the grades of
 * calls made before, and logs; a call planned before and not yet gone out is stopped, and nothing new is sealed but
 * what the lists the owner keeps showed (step 7, kind BUILT: Hagen, 2026-12-19, "Every month it keeps paying off").
 * `setup.own_moves: true`, which no screen sets, keeps the old moves running for the tests of their machinery until that
 * code is taken out with the ordering page and the store code (Hagen, on a card: "After 275 and 276 merge").
 */
export const OWN_MOVES = false;
/** What the log and a stopped call say about it. */
export const NO_OWN_MOVES = "Hubris no longer makes moves of its own. What it finds is offered as a list for you to keep.";
/** How long a planned move waits under "Coming up" for the owner's "Stop this" before it is called. */
export const STOP_WINDOW_HOURS = 24;
/** A call is measured this many days after it went out (a call promises its first thirty days). */
export const MEASURE_AFTER_DAYS = 30;
/** A find already called is not called again for the same account and kind inside this many days. */
export const RECALL_AFTER_DAYS = 30;
/** A price call is graded on the 6 weeks after it went out against the 6 weeks before (terms.html, "Price
 *  realised"), and counted at 30 days' worth of that, since a call promises its first thirty days. */
export const PRICE_DAYS = 42;
/** What starts a run: a file or an order arriving, the owner's yes, the hourly catch-up, or the daily check. */
export const TRIGGERS = ["file", "order", "answer", "catch_up", "daily"];
export const DONE = ["landed", "missed", "stopped"];
/**
 * The held-back twin (Hagen, 2026-12-13: "Build it"). When a call of one of these kinds is sealed, a draw
 * from its own fingerprint holds about one account in four back: no note goes to it for `days`, and what it
 * does on its own is measured. A win is then credited above the share of held-back accounts that came back
 * anyway, once at least `minHeld` of that kind have been measured; until then, above the client's own past
 * files, as before. A house rule (`house_rules.hold_back: false`) turns it off for a client.
 */
export const HOLD_BACK = { share: 0.25, kinds: ["slipping", "lapsed", "item_stopped", "slow_payer"], days: 30, minHeld: 5 };
export const HELD = "held_back";
/** The kinds whose grade counts the client's invoice lines as sales: one line is credited to one call only
 *  (terms.html, "Once"), the oldest. */
export const SALES_KINDS = ["slipping", "lapsed", "cross_sell", "item_stopped", "stale_price", "small_drop", "cost_to_serve"];

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString();
const dayOf = (t) => iso(t).slice(0, 10);
const usd = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`;
const dayNo = (d) => Date.parse(`${d}T00:00:00Z`) / DAY;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const latest = (xs, k) => xs.reduce((m, x) => (x[k] > m ? x[k] : m), "");
/** An invoice line that is a charge for the drop itself (delivery, freight, a small-order fee): all margin. */
const FEE_LINE = /deliver|freight|fuel surcharge|shipping|handling fee|small[- ]order|minimum order/i;
/** How far back an account's usual cost to serve is read, before a delivery call. */
const USUAL_DAYS = 182;

/** The house-rules move a find asks for: who it contacts, and how far a price moves. */
export function moveOf(find) {
  if (find.kind === "lapsed") return { kind: "win_back", who: find.who };
  if (find.kind === "slipping" || find.kind === "cross_sell" || find.kind === "item_stopped" || find.kind === "slow_payer") return { kind: "message", who: find.who };
  if (find.kind === "stale_price") return { kind: "price", who: find.who, raisePct: find.raisePct ?? null };
  if (find.kind === "small_drop" || find.kind === "cost_to_serve") return { kind: "price", who: find.who, raisePct: null };
  return { kind: "internal", who: find.who };   // a rebate, a supplier's creep, a tool: nobody's buyer is contacted
}

/** What the feed says once a call goes out. A rebate claim or a supplier's rise is the owner's to take
 *  to the supplier (Hubris writes to no supplier), so its line says so, never "On it". */
export const OWNER_DOES = ["rebate", "price_creep"];
export function feedLineOut(c, words) {
  // nothing delivers a note to a buyer yet (lib/outreach.js sendBuyerEmail has no caller; docs/build/PROVING.md,
  // round one), so the line never says "Sent": the note is the owner's to send, from the account's page
  if (words) return `Yours to send to ${c.evidence?.account}: "${words}"`;
  return OWNER_DOES.includes(c.kind) ? `Yours to send: ${c.action_text}` : `On it: ${c.action_text}`;
}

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

/** One invoice line, the same wherever it is read: its file and its line. */
export const lineKey = (r) => `${r.source ?? "invoices"}|${r.line ?? `${r.invoice}|${r.code ?? r.what}|${r.when}|${r.cents}`}`;

/** The days a call is measured over: after the day it went out, to the end of its thirty days (a price call's six weeks). */
export function windowOf(call) {
  const start = call.out_at ?? call.issued_at;
  const days = call.kind === "stale_price" ? PRICE_DAYS : MEASURE_AFTER_DAYS;
  return { start, from: dayOf(start), until: dayOf(Date.parse(start) + days * DAY), days };
}

/** The invoice lines a call's grade reads as its sales, before any line credited to another call is taken out. */
export function linesRead(call, rows = []) {
  if (!SALES_KINDS.includes(call.kind)) return [];
  const { from, until } = windowOf(call);
  const who = call.evidence?.account, f = call.find ?? {};
  const item = call.kind === "cross_sell" || call.kind === "item_stopped" ? f.item : undefined;
  const codes = call.kind === "stale_price" ? new Set(f.codes ?? []) : null;
  return rows.filter((r) => r.who === who && r.when > from && r.when <= until
    && (item !== undefined ? item != null && (r.code ?? r.what) === item : codes ? codes.has(r.code ?? r.what) : true));
}

/** The held-back accounts of one kind already measured: how many, and how many came back with no note. */
export function heldGroup(held = [], kind) {
  const xs = held.filter((c) => c.kind === kind && c.state === HELD && c.held_result && c.held_result.came_back != null);
  return { spells: xs.length, back: xs.filter((c) => c.held_result.came_back).length, ids: xs.map((c) => c.id) };
}

/**
 * The kinds credited as a cohort (the estimation scientist's finding, 2026-12-13): crediting (1 − rate) of each
 * returner's orders and nothing against the accounts that did not return pays a note that did nothing r(1 − r) of
 * an account's orders. So each call's grade is its orders less what an account in its state orders with no note,
 * which can be below zero, and a call is credited only from what its kind's calls have made above that, summed across
 * the client's calls of the kind so far, never below zero in total (lib/agent.js runAgent).
 */
export { COHORT_KINDS };
const pct = (x) => `${Math.round(x * 100)}%`;
const round4 = (x) => Math.round(x * 10000) / 10000;
/** Each cohort kind, as the feed and the Record name its calls. */
export const KIND_SAID = { slipping: "reminders to late accounts", lapsed: "win-back notes", item_stopped: "notes about an item gone quiet", cross_sell: "offers of a product" };
/** What a reminder to a late account says instead of a dollar range (lib/rules.js NO_RANGE). */
export { NO_RANGE };
/**
 * A call as it is sealed: a reminder to a late account (slipping) with no dollar range (lib/rules.js NO_RANGE) and, in
 * its evidence, the most it can count, the account's usual 30 days of orders as of `asOf`; every other call as
 * callFromFind made it. `hold` is the held-back draw, sealed in the evidence when there is one.
 */
export function sealedAs(f, d0, { rows = [], asOf, hold = null } = {}) {
  const ev = hold ? { ...d0.evidence, hold_back: hold } : d0.evidence;
  if (f.kind !== "slipping") return hold ? { ...d0, evidence: ev } : d0;
  const [s] = orderSeries(rows, asOf, f.who), st = s && stateOf(s, dayNo(asOf));
  const cap = st ? Math.floor(st.usual) : 0;
  return { ...d0, expected_impact_usd: null, band: null, cap_cents: cap, evidence: { ...ev, delta_p5: null, delta_p95: null, cap_cents: cap } };
}

/** The most one call of a cohort kind can add: its promise, or for a call with no range the cap sealed in its evidence. */
export const capOf = (c) => (Array.isArray(c.band) ? Math.round(c.band[1] * 100) : Math.max(0, Math.round(c.cap_cents ?? c.evidence?.cap_cents ?? 0)));

/**
 * The month's come-back calls of one kind, settled together (the estimation scientist's cohort, 2026-12-13): every
 * measured call's orders less what its state orders with no note, each at most its cap, summed, never below zero in
 * total; that total, less what was credited to the kind's calls of that month before, is shared among the calls
 * waiting, in proportion to what each made above what would have come anyway, rounded down to the cent. A month's
 * calls of a kind settle once the month has ended and none of them is still out or unmeasured, or on its
 * MONTH_DECIDED_DAY at the latest, as the charge decides a month (engine golive.py). Pure: returns
 * [{ call, credited, landed, total, n, sum, noise }], one for each call it settles. The sum is taken at the low end of its
 * 90% range: less 1.645 times the root of the calls' own outcome variances (noise_cents), so a cohort of notes that
 * did nothing is credited nothing nineteen times in twenty.
 */
export function settleCohorts(calls, { at, startedAt = null }) {
  const now = Date.parse(at), groups = new Map();
  for (const c of calls) {
    if (!COHORT_KINDS.includes(c.kind) || c.state === HELD || !c.issued_at) continue;
    const m = monthOf(new Date(c.issued_at), startedAt), k = `${c.kind}|${m.start}`;
    if (!groups.has(k)) groups.set(k, { m, cs: [] });
    groups.get(k).cs.push(c);
  }
  const out = [];
  for (const { m, cs } of groups.values()) {
    const waiting = cs.filter((c) => c.state === "due" && Number.isFinite(c.excess_cents));
    if (!waiting.length) continue;
    const open = cs.some((c) => ["coming_up", "needs_yes", "called", "out"].includes(c.state) || (c.state === "due" && !Number.isFinite(c.excess_cents)));
    if (now < m.end || (open && now < m.start + MONTH_DECIDED_DAY * DAY)) continue;
    const settled = cs.filter((c) => (c.state === "landed" || c.state === "missed") && Number.isFinite(c.excess_cents));
    const members = [...settled, ...waiting];
    const sum = members.reduce((s, c) => s + Math.min(c.excess_cents, capOf(c)), 0);
    // at the cautious end: the low end of the sum's 90% range, for what any one account orders swings on its own
    const noise = Math.round(CAUTIOUS_Z * Math.sqrt(members.reduce((s, c) => s + (c.noise_cents ?? 0) ** 2, 0)));
    const total = Math.max(0, sum - noise - settled.reduce((s, c) => s + (c.credited_cents ?? 0), 0));
    const pos = waiting.map((c) => Math.max(0, Math.min(c.excess_cents, capOf(c)))), P = pos.reduce((s, x) => s + x, 0);
    waiting.forEach((c, i) => {
      const share = P ? Math.floor((total * pos[i]) / P) : 0;
      const credited = share >= GRADING.floorCents ? share : 0;
      const landed = credited > 0 && (!Array.isArray(c.band) || credited >= Math.round(c.band[0] * 100));
      out.push({ call: c, credited, landed, total, n: members.length, sum, noise });
    });
  }
  return out;
}

/** One cohort call's grade: what it ordered, what its state orders with no note (the held-back accounts once five are
 *  measured, until then every such moment in the client's own files, at the top of its 90% range), and the difference. */
function cohortResult(call, { who, actual, usual = null, held = [], history = null, expected = null, noise = 0, basis = null, expectedSaid = null, did, lines }) {
  if (expected == null) {
    const xs = held.filter((c) => c.kind === call.kind && c.state === HELD && Number.isFinite(c.held_result?.share));
    let st, from;
    if (xs.length >= HOLD_BACK.minHeld) { st = shareStats(xs.map((c) => c.held_result.share)); from = "held_back"; }
    else { st = history(); from = "history"; }
    const top = cautiousShare(st);
    expected = Number.isFinite(top) ? Math.ceil(top * usual) : Infinity;
    noise = Math.round(shareNoise(st) * usual);
    basis = { basis: from, share: round4(st.share), cautious_share: Number.isFinite(top) ? round4(top) : null, spells: st.spells, back: st.back,
      usual_cents: Math.round(usual), ...(from === "held_back" ? { held_back: xs.map((c) => c.id) } : {}) };
    expectedSaid = st.spells ? `${from === "held_back" ? `The ${st.spells} accounts held back from this kind of note` : `Accounts in its state in your own files (${st.spells} times)`} ordered ${pct(st.share)} of their usual 30 days with no note; at the cautious end, ${pct(top)} of its usual ${usd(usual)} is ${usd(expected)} it might have ordered anyway.` : null;
  }
  if (!Number.isFinite(expected)) return { cents: 0, cohort: true, excess: 0, noise: 0, actual, lines, basis, says: `${did} Not enough history yet to tell a win from what would have come anyway, so it counts nothing.` };
  const excess = actual - expected;
  return { cents: excess, cohort: true, excess, noise, actual, expected, lines, basis: { ...basis, expected_cents: expected, excess_cents: excess, noise_cents: noise }, says: `${did} ${expectedSaid}` };
}

/**
 * What a call made in its first MEASURE_AFTER_DAYS, measured on the client's own files after it went
 * out, in cents, with one sentence saying what was seen. null means not yet: the files the measurement
 * reads do not reach the end of those days, so the call stays due and is measured on a later run. A win
 * is a sale or a saving the client can see in their own files, never a guess at profit.
 *
 *   tool              the charge stopped on the statement: in full (lib/defense.js toolsOnStatement)
 *   slipping, lapsed  a cohort grade (cohortResult, COHORT_KINDS): the account's orders in the 30 days since, less
 *                     what an account in its state orders in 30 days with no note, as a share of its usual 30
 *                     days: the accounts held back from the same kind of note once five are measured (HOLD_BACK),
 *                     until then every moment an account in the client's own files stood that far past its own
 *                     usual gap (lib/attack.js seriesShare); at the cautious end (cautiousShare). Below zero when
 *                     it ordered less; credited only with its month's calls of the kind (settleCohorts)
 *   cross_sell        a cohort grade: what the account bought of the offered product since, less the cautious
 *                     rate at which accounts in the client's own files started on such a product with no note
 *                     (firstBuyRate) times what accounts like it spend on it in a month
 *   item_stopped      a cohort grade, as slipping, on the account's buys of the one item
 *   stale_price       the price realised, on the products the call repriced only: over the 6 weeks after it,
 *                     the new price less the price paid before, times the quantity, less the orders that went
 *                     away against the 6 weeks before at the old price; counted at 30 days' worth
 *   small_drop,       the account's margin less its delivery cost over the days since, against its usual
 *   cost_to_serve     days over the half year before (a delivery or small-order fee line counts as margin)
 *   rebate            the credit that paid the call's own quarter, when it came since the call (lib/defense.js
 *                     rebateLedger); a call sealed before finds named their quarter: the supplier's credits since
 *   price_creep       on the bills since, the raised price less the price paid, times the quantity
 *   slow_payer        the days the account's payments since came in faster than its last six before (less
 *                     what the held-back slow payers sped up on their own, once there are enough), as cash
 *                     freed, at the cautious yearly rate its call was worth (rules.js WORTH)
 *
 * claimed: invoice lines already credited to an older call, or read by an older call still being measured
 * (lineKey); they count for nothing here ("Once"). held: the client's held-back calls. A result that reads
 * invoice lines says which (lines), and one credited above a rate says what the rate was read from (basis).
 */
export function measure(call, inputs, credits, { claimed = new Set(), held = [] } = {}) {
  const { start, from, until } = windowOf(call);
  const since = (d) => d > from && d <= until;
  const who = call.evidence?.account, f = call.find ?? {};
  const all = inputs.rows ?? [], bills = inputs.bills ?? [], statement = inputs.statement ?? [];
  const rows = claimed.size ? all.filter((r) => !(r.who === who && since(r.when) && claimed.has(lineKey(r)))) : all;
  const invoicesReach = latest(all, "when") >= until, billsReach = latest(bills, "when") >= until;
  const mine = rows.filter((r) => r.who === who);
  const quiet = { cents: 0, says: `${who} has not ordered since the call.` };
  const lines = (rs) => rs.map(lineKey);

  switch (call.kind) {
    case "tool": {
      const c = (credits ?? []).find((x) => x.who === who);
      return c ? { cents: c.cents, says: c.detail } : { cents: 0, says: `${who} is still charging.` };
    }
    case "slipping":
    case "lapsed": {
      if (!invoicesReach) return null;
      const [s] = orderSeries(all, from, who);
      const st = s && stateOf(s, dayNo(from));
      if (!st) return null;
      const after = (ordersOf(rows.filter((r) => r.when <= until)).get(who) ?? []).filter((o) => since(o.when));
      const actual = after.reduce((t, o) => t + o.cents, 0);
      return cohortResult(call, { who, actual, usual: st.usual, held, lines: lines(mine.filter((r) => since(r.when))),
        history: () => seriesShare(orderSeries(all, from), st.ratio, from),
        did: actual ? `${who} ordered ${usd(actual)} in the 30 days since the call.` : `${who} has not ordered since the call.` });
    }
    case "cross_sell": {
      if (!invoicesReach || f.item == null) return null;
      const bought = mine.filter((r) => since(r.when) && (r.code ?? r.what) === f.item);
      const actual = Math.max(0, bought.reduce((s, r) => s + r.cents, 0));
      // what it would buy of it in a month were it to start: what accounts like it spend on it (the find's own peer
      // figure, a twelfth of a year), times how often an account in these files started on such a product with no note
      const r = firstBuyRate(all.filter((x) => x.when <= from), from);
      const month = Math.floor(((f.worth?.high ?? 0) / CROSS_WORTH.high) / 12);
      const expected = r.spells ? Math.ceil(cautiousRate(r) * month) : Infinity;
      return cohortResult(call, { who, actual, expected, noise: r.spells ? Math.round(Math.sqrt(cautiousRate(r) * (1 - cautiousRate(r))) * month) : 0, lines: lines(bought),
        basis: { basis: "first_buy", rate: r.spells ? Math.round(cautiousRate(r) * 10000) / 10000 : null, spells: r.spells, back: r.back, month_cents: month },
        expectedSaid: r.spells ? `Accounts in your files started on a product most of your accounts buy, with no note, ${r.back} times in ${r.spells}; taken at the cautious end (${Math.round(cautiousRate(r) * 100)}%) of what accounts like it spend on it in a month, ${usd(month)}, that is ${usd(expected)} it might have bought anyway.` : null,
        did: actual ? `${who} bought ${usd(actual)} of ${productSaid(f.product)} since the call.` : `${who} has not bought ${productSaid(f.product)} since the call.` });
    }
    case "item_stopped": {
      if (!invoicesReach || f.item == null) return null;
      const key = `${who}\u0000${f.item}`;
      const [s] = itemSeries(all, from, key);
      const st = s && stateOf(s, dayNo(from));
      if (!st) return null;
      const bought = mine.filter((r) => since(r.when) && r.cents > 0 && (r.code ?? r.what) === f.item);
      const actual = bought.reduce((t, r) => t + r.cents, 0);
      return cohortResult(call, { who, actual, usual: st.usual, held, lines: lines(bought),
        history: () => seriesShare(itemSeries(all, from), st.ratio, from),
        did: actual ? `${who} bought ${productSaid(f.product)} again since the call, ${usd(actual)}.` : `${who} has not bought ${productSaid(f.product)} since the call.` });
    }
    case "stale_price": {
      if (!invoicesReach) return null;
      const codes = new Set(f.codes ?? []);
      if (!codes.size) return { cents: 0, says: "This call does not name the products it repriced, so nothing is counted." };
      const keyOf = (r) => r.code ?? r.what;
      const priced = (r) => codes.has(keyOf(r)) && r.qty && r.unitCents != null;
      const was = new Map();
      for (const r of mine) if (priced(r) && r.when <= from && (was.get(keyOf(r))?.when ?? "") <= r.when) was.set(keyOf(r), r);
      const before6 = dayOf(Date.parse(start) - PRICE_DAYS * DAY);
      let gain = 0, lost = 0;
      const read = [];
      for (const [k, w] of was) {
        const before = mine.filter((r) => priced(r) && keyOf(r) === k && r.when > before6 && r.when <= from);
        const after = mine.filter((r) => priced(r) && keyOf(r) === k && since(r.when));
        gain += after.reduce((s, r) => s + (r.unitCents - w.unitCents) * r.qty, 0);
        // orders that went away count against it, at the price they used to pay
        lost += Math.max(0, before.reduce((s, r) => s + r.qty, 0) - after.reduce((s, r) => s + r.qty, 0)) * w.unitCents;
        read.push(...after);
      }
      if (!read.length && !lost) return { cents: 0, says: `${who} has not bought the repriced products since the call.` };
      const cents = Math.round(((gain - lost) * MEASURE_AFTER_DAYS) / PRICE_DAYS);
      const away = lost ? `, and ${usd(lost)} of orders went away against the 6 weeks before` : "";
      const says = gain <= 0 && !lost ? `${who} still pays the old prices.`
        : `${who} paid ${usd(Math.max(0, gain))} more at the new prices in the 6 weeks since the call${away}: ${cents > 0 ? `${usd(cents)} for 30 days` : "it counts nothing"}.`;
      return { cents, says, lines: lines(read) };
    }
    case "small_drop":
    case "cost_to_serve": {
      const setup = inputs.setup ?? {};
      const a = (setup.accounts ?? []).find((x) => x.name === who);
      const perMinute = setup.delivery?.cost_per_drive_minute_usd;
      if (!invoicesReach || !a?.drive_minutes || !perMinute || !bills.length) return null;
      const cost = costsFrom(bills);
      const delivery = Math.round(a.drive_minutes * (setup.delivery.round_trip ? 2 : 1) * perMinute * 100);
      const net = (rs) => rs.reduce((s, r) => s + (FEE_LINE.test(`${r.code ?? ""} ${r.what ?? ""}`) ? r.cents
        : r.qty && r.unitCents != null && cost(r.code, r.when) != null ? r.qty * (r.unitCents - cost(r.code, r.when)) : 0), 0)
        - delivery * new Set(rs.map((r) => r.invoice ?? r.when)).size;
      const after = mine.filter((r) => since(r.when));
      if (!after.length) return quiet;
      const first = mine.reduce((m, r) => (r.when < m ? r.when : m), from);
      const days = Math.max(MEASURE_AFTER_DAYS, Math.min(USUAL_DAYS, dayNo(from) - dayNo(first)));
      const usual = Math.round((net(mine.filter((r) => r.when <= from && dayNo(from) - dayNo(r.when) < days)) / days) * MEASURE_AFTER_DAYS);
      const now = net(after);
      const word = (c) => `${c < 0 ? "cost you" : "earned"} ${usd(Math.abs(c))}`;
      return { cents: now - usual, says: `After its deliveries, ${who} ${word(now)} in the ${MEASURE_AFTER_DAYS} days since the call, against ${word(usual).replace(/^cost you/, "costing you").replace(/^earned/, "earning")} in a usual ${MEASURE_AFTER_DAYS} days.`, lines: lines(after) };
    }
    case "rebate": {
      if (!billsReach && latest(statement, "date") < until) return null;
      const name = String(who).toUpperCase();
      // the credit that pays this call's own quarter (lib/defense.js rebateLedger): the credit a supplier sends for
      // another quarter is not this claim's answer, and no credit is counted for two calls
      const tier = (inputs.setup?.rebates ?? []).find((t) => String(t.supplier ?? "").trim().toUpperCase() === name);
      const paid = f.quarter && tier ? rebateLedger(bills, tier).find((x) => x.quarter === f.quarter)?.credit ?? null : null;
      const keyOf = (b) => `credit|${name}|${b.when}|${b.cents}`;
      const mineOnly = paid && since(paid.when) && !claimed.has(keyOf({ when: paid.when, cents: -paid.cents })) ? [{ when: paid.when, cents: -paid.cents }] : [];
      // a call sealed before a find named its quarter reads every credit since, as it always did
      const credited = f.quarter && tier ? mineOnly : bills.filter((b) => b.credit && b.supplier === name && since(b.when) && !claimed.has(keyOf(b)));
      const onBills = credited.reduce((s, b) => s - b.cents, 0);
      const inBank = statement.filter((x) => x.cents > 0 && since(x.date) && String(x.description ?? "").toUpperCase().includes(name)).reduce((s, x) => s + x.cents, 0);
      const cents = Math.max(onBills, inBank);
      return { cents, says: cents ? `${nameSaid(who)} credited ${usd(cents)} since the call.` : `No credit from ${nameSaid(who)} since the call.`, lines: credited.map(keyOf) };
    }
    case "price_creep": {
      if (!billsReach || f.code == null || f.nowCents == null) return null;
      const bought = bills.filter((b) => !b.credit && b.code === f.code && b.unitCents != null && b.qty && since(b.when));
      // the product as a sentence says it, and capitalised where it opens one
      const said = productSaid(f.product), Said = said.charAt(0).toUpperCase() + said.slice(1);
      if (!bought.length) return { cents: 0, says: `No ${said} bought since the call.` };
      const cents = bought.reduce((s, b) => s + Math.max(0, f.nowCents - b.unitCents) * b.qty, 0);
      return { cents, says: cents ? `${Said} cost ${usd(cents)} less than the raised price on the bills since the call.` : `${Said} still costs the raised price.` };
    }
    case "slow_payer": {
      if (!invoicesReach) return null;
      const os = ordersOf(mine).get(who) ?? [];
      const took = (o) => dayNo(o.paid) - dayNo(o.when);
      const before = os.filter((o) => o.paid && o.paid <= from).sort((x, y) => (x.paid < y.paid ? -1 : 1)).slice(-6);
      const after = os.filter((o) => o.paid && since(o.paid));
      if (!before.length) return null;
      if (!after.length) return { cents: 0, says: `${who} has paid nothing since the call.` };
      const was = median(before.map(took)), now = median(after.map(took));
      const yearCents = os.filter((o) => o.when <= from && dayNo(from) - dayNo(o.when) < 365).reduce((s, o) => s + o.cents, 0);
      // what slow payers held back from a reminder sped up on their own: the top of its 90% range, once enough are measured
      const sped = held.filter((c) => c.kind === "slow_payer" && c.state === HELD && Number.isFinite(c.held_result?.days)).map((c) => c.held_result.days);
      const n = sped.length, mean = n ? sped.reduce((s, d) => s + d, 0) / n : 0;
      const sd = n > 1 ? Math.sqrt(sped.reduce((s, d) => s + (d - mean) ** 2, 0) / (n - 1)) : 0;
      const anyway = n >= HOLD_BACK.minHeld ? Math.max(0, mean + (CAUTIOUS_Z * sd) / Math.sqrt(n)) : 0;
      const freed = Math.max(0, (yearCents / 365) * (was - now - anyway));
      const against = n >= HOLD_BACK.minHeld ? ` The ${n} slow payers held back from a reminder paid up to ${Math.round(anyway * 10) / 10} days faster on their own, so only the rest counts.` : "";
      return { cents: Math.round((freed * WORTH.slow_payer.low) / 12),
        says: now < was ? `${who} paid in ${now} days since the call, against ${was} before.${against} That frees about ${usd(freed)}.` : `${who} pays no faster since the call: ${now} days, against ${was} before.`,
        ...(n >= HOLD_BACK.minHeld ? { basis: { basis: "held_back", days_anyway: Math.round(anyway * 100) / 100, spells: n, held_back: held.filter((c) => c.kind === "slow_payer" && Number.isFinite(c.held_result?.days)).map((c) => c.id) } } : {}) };
    }
    default:
      return null;
  }
}

/**
 * What a held-back account did on its own over the same days a call would have been measured over, or null
 * while the files do not reach their end: came_back (it ordered; for an item, it bought the item again; for
 * a slow payer, it paid faster), the dollars it ordered, and for a slow payer the days faster. None of it is
 * credited: it is what the accounts that got a note are measured against.
 */
export function measureHeld(call, inputs) {
  const { from, until } = windowOf(call);
  const since = (d) => d > from && d <= until;
  const who = call.evidence?.account, f = call.find ?? {};
  const rows = inputs.rows ?? [];
  if (latest(rows, "when") < until) return null;
  const mine = rows.filter((r) => r.who === who && r.when <= until);
  switch (call.kind) {
    case "slipping":
    case "lapsed": {
      const after = (ordersOf(mine).get(who) ?? []).filter((o) => since(o.when));
      const cents = after.reduce((s, o) => s + o.cents, 0);
      // share: what it ordered over its usual 30 days, the figure the calls beside it are measured against
      const [s] = orderSeries(rows, from, who), st = s && stateOf(s, dayNo(from));
      return { came_back: after.length > 0, cents, share: st ? cents / st.usual : null, says: after.length ? `${who} ordered ${usd(cents)} with no note.` : `${who} did not order, with no note.` };
    }
    case "item_stopped": {
      const bought = mine.filter((r) => since(r.when) && r.cents > 0 && (r.code ?? r.what) === f.item);
      const cents = bought.reduce((s, r) => s + r.cents, 0);
      const [s] = itemSeries(rows, from, `${who}\u0000${f.item}`), st = s && stateOf(s, dayNo(from));
      return { came_back: bought.length > 0, cents, share: st ? cents / st.usual : null, says: bought.length ? `${who} bought ${productSaid(f.product)} again with no note.` : `${who} did not buy ${productSaid(f.product)} again, with no note.` };
    }
    case "slow_payer": {
      const os = ordersOf(mine).get(who) ?? [];
      const took = (o) => dayNo(o.paid) - dayNo(o.when);
      const before = os.filter((o) => o.paid && o.paid <= from).sort((x, y) => (x.paid < y.paid ? -1 : 1)).slice(-6);
      const after = os.filter((o) => o.paid && since(o.paid));
      if (!before.length || !after.length) return { came_back: null, cents: 0, days: null, says: `${who} paid nothing to compare, with no reminder.` };
      const days = median(before.map(took)) - median(after.map(took));
      return { came_back: days > 0, cents: 0, days, says: `${who} paid ${Math.abs(days)} days ${days >= 0 ? "faster" : "slower"} with no reminder.` };
    }
    default:
      return null;
  }
}

/** The draw that decides whether an account is held back: a number from 0 to 1 read from the call's own
 *  fingerprint (its id, the SHA-256 of the client, the find and the day), so anyone holding the Record can
 *  redo it: SHA-256 of "hold-back|<id>", its first 13 hex digits over 16^13. */
export function holdBackDraw(id) {
  return parseInt(createHash("sha256").update(`hold-back|${id}`).digest("hex").slice(0, 13), 16) / 2 ** 52;
}

/**
 * One run for one client. Returns { clientId, trigger, sealed, held, heldBack, called, graded, compared, waiting,
 * built, stopped }: built lists the calls sealed for what the owner's kept lists showed (they are in sealed too); held lists the finds the house rules (or a held-back account's quiet days) kept from being called,
 * heldBack the calls sealed as held back by the draw, compared the held-back accounts measured; stopped is set
 * when another run sealed first, and this one left everything to it.
 */
export async function runAgent({ store, clientId, trigger = "catch_up", now = new Date() }) {
  if (!TRIGGERS.includes(trigger)) throw new Error(`unknown trigger: ${trigger}`);
  const at = iso(now), today = dayOf(now);
  const out = { clientId, trigger, sealed: [], held: [], heldBack: [], called: [], graded: [], compared: [], waiting: [], built: [], stopped: false };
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
  const holding = setup.house_rules?.hold_back !== false;
  const ownMoves = OWN_MOVES || setup.own_moves === true;
  const age = (t) => Date.parse(at) - Date.parse(t);
  const heldNow = (who) => calls.some((c) => c.state === HELD && c.evidence?.account === who && age(c.out_at ?? c.issued_at) < HOLD_BACK.days * DAY);
  // a clean comparison: an account with a note planned, waiting or sent in the last HOLD_BACK.days is not drawn
  const noteNear = (who) => calls.some((c) => c.evidence?.account === who && c.state !== HELD && moveOf(c.find ?? { kind: c.kind, who }).kind !== "internal"
    && (["coming_up", "needs_yes", "called"].includes(c.state) || (c.out_at && age(c.out_at) < HOLD_BACK.days * DAY)));

  // a reminder to a late account is called with no dollar range (NO_RANGE); it counts at most the account's usual 30
  // days of orders, sealed in its evidence. Every other call keeps the find's range.
  const unpriced = (f, d0, hold) => sealedAs(f, d0, { rows, asOf, hold });

  // 4. seal each new find, before anything is done about it: no longer (OWN_MOVES). What it found is offered in Yours as
  // a list to keep, worked out fresh on every file (lib/own_propose.js proposeLists, from "found").
  if (!ownMoves && finds.length) await log("offered", { finds: finds.length, why: NO_OWN_MOVES });
  for (const f of ownMoves ? finds : []) {
    const key = `${f.kind}:${f.who}`;
    const recent = calls.find((c) => c.dedupe_key === key && ((!DONE.includes(c.state) && c.state !== HELD) || age(c.issued_at) < RECALL_AFTER_DAYS * DAY));
    if (recent) continue;
    // a thing owed once (a quarter's rebate) is called once: the same quarter is never called again, landed or missed
    if (f.once && f.quarter && calls.some((c) => c.dedupe_key === key && c.find?.quarter === f.quarter)) continue;
    if (moveOf(f).kind !== "internal" && heldNow(f.who)) {
      out.held.push(key);
      await log("held", { dedupe_key: key, why: `${f.who} is held back from every note for ${HOLD_BACK.days} days, to compare.` });
      continue;
    }
    const verdict = allows(moveOf(f), { rules, topAccounts: top, sent: [], today });
    if (!verdict.go && !verdict.needsYes) {
      out.held.push(key);
      await log("held", { dedupe_key: key, why: verdict.why });
      continue;
    }
    const id = callId(clientId, key, today);
    const d0 = callFromFind(f, { clientId, directiveId: id, issuedAt: at });
    // the draw, sealed with the call's evidence: which accounts were held back, and the number that decided it
    let hold = null;
    if (holding && HOLD_BACK.kinds.includes(f.kind) && !noteNear(f.who)) {
      const draw = holdBackDraw(id);
      hold = { held: draw < HOLD_BACK.share, draw: Math.floor(draw * 1e6) / 1e6, share: HOLD_BACK.share, seed: `hold-back|${id}`, days: HOLD_BACK.days };
    }
    const d = hold?.held
      ? { ...d0, action_text: `Hold ${f.who} back on purpose: no note for ${HOLD_BACK.days} days, so the accounts that get one are measured against it.`,
        expected_impact_usd: 0, band: [0, 0], evidence: { ...d0.evidence, delta_p5: 0, delta_p95: 0, hold_back: hold } }
      : unpriced(f, d0, hold);
    record = sealCalled(record, d, at);
    if (hold?.held) {
      const call = { ...d, state: HELD, why: `Held back by the draw (${hold.draw} is under ${hold.share}).`, find: f, updated_at: at };
      calls.push(call); changed.push(call); out.sealed.push(d.id); out.heldBack.push(d.id);
      await log("sealed", { call: d.id, dedupe_key: key, state: HELD, draw: hold.draw });
      await emit("feed", { call: d.id, line: `Held back on purpose: no note to ${f.who} for ${HOLD_BACK.days} days, so you only pay for what beats the accounts left alone.` });
      continue;
    }
    const call = { ...d, state: verdict.needsYes ? "needs_yes" : "coming_up", why: verdict.why, find: f, updated_at: at };
    calls.push(call); changed.push(call); out.sealed.push(d.id);
    await log("sealed", { call: d.id, dedupe_key: key, state: call.state, band: d.band, ...(hold ? { draw: hold.draw } : {}) });
    await emit("feed", { call: d.id, line: d.band ? `I called it: ${f.move} Expected ${usd(Math.round(d.band[0] * 100))} to ${usd(Math.round(d.band[1] * 100))} in the next ${MEASURE_AFTER_DAYS} days.`
      : `I called it: ${f.move} ${NO_RANGE}` });
    if (call.state === "needs_yes") await emit("push", { call: d.id, title: "Needs your yes", body: `${f.move} ${verdict.why}` });
  }

  // 5. act: a planned move nobody stopped is called and goes out, its message queued, signed with the owner's first
  // name from the client's row (the setup holds none unless the owner typed one)
  const contact = await store.contact?.(clientId);
  const signer = setup.owner ?? contact?.name ?? null;
  // the charge at signing starts the client's months (lib/owner_month.js monthOf); unknown, they are calendar months
  const startedAt = contact?.started_at ?? null;
  for (const c of calls) {
    // a move planned before OWN_MOVES was turned off never goes out: it is stopped, and says why
    if (!ownMoves && (c.state === "coming_up" || c.state === "needs_yes")) {
      c.state = advance(c.state, "stopped"); c.why = NO_OWN_MOVES; c.updated_at = at; changed.push(c);
      await log("call_stopped", { call: c.id, why: NO_OWN_MOVES });
      continue;
    }
    // a held-back account's thirty days start when the moves sealed beside it would go out; nothing is sent
    if (c.state === HELD) {
      if (!c.out_at && age(c.issued_at) >= STOP_WINDOW_HOURS * 3600000) { c.out_at = at; c.updated_at = at; changed.push(c); }
      continue;
    }
    // a move inside the rules goes once its stop window has passed; one outside them, once the owner said yes
    const due = c.state === "coming_up" ? Date.parse(at) - Date.parse(c.issued_at) >= STOP_WINDOW_HOURS * 3600000 : c.state === "needs_yes" && Boolean(c.approved_at);
    if (!due) continue;
    // never a note to an account held back: it waits until its days are over
    if (moveOf(c.find ?? { kind: c.kind }).kind !== "internal" && heldNow(c.evidence?.account)) continue;
    c.state = advance(advance(c.state, "called"), "out");
    c.out_at = at; c.updated_at = at; changed.push(c); out.called.push(c.id);
    const words = moveOf(c.find).kind === "internal" ? null : messageFor(c.find, { business: setup.business, owner: signer });
    if (words) await emit("send", { call: c.id, to: c.evidence?.account, words });
    await log("called", { call: c.id, message_queued: Boolean(words) });
    await emit("feed", { call: c.id, line: feedLineOut(c, words) });
  }

  // 6a. measure the held-back accounts whose days are over, first, so the calls beside them are graded against them
  for (const c of calls) {
    if (c.state !== HELD || !c.out_at || c.held_result || age(c.out_at) < HOLD_BACK.days * DAY) continue;
    const m = measureHeld(c, inputs);
    if (!m) { out.waiting.push(c.id); continue; }
    c.held_result = { came_back: m.came_back, cents: m.cents ?? 0, days: m.days ?? null, share: m.share ?? null };
    c.measured = { says: m.says, at }; c.updated_at = at; changed.push(c);
    // sealed like any measurement, and credited nothing: what came with no note
    record = sealMeasured(record, c, { measuredUsd: (m.cents ?? 0) / 100, grade: HELD, status: HELD }, at);
    out.compared.push(c.id);
    await log("measured_held", { call: c.id, came_back: m.came_back });
  }

  // 6b. grade what is due, and what was due and waiting for its files, oldest first: an invoice line is credited
  // to one call only, the oldest ("Once"), whatever kind each call is
  const before = (a, b) => (a.issued_at === b.issued_at ? (a.id < b.id ? -1 : 1) : a.issued_at < b.issued_at ? -1 : 1);
  const claimed = new Set(calls.flatMap((c) => c.claimed_lines ?? []));
  const held = calls.filter((c) => c.state === HELD && c.held_result);
  for (const c of [...calls].sort(before)) {
    if (c.kind === BUILT) continue;   // a kept list's month has its own days and its own reading (6d)
    const newlyDue = c.state === "out" && age(c.out_at ?? c.issued_at) >= MEASURE_AFTER_DAYS * DAY;
    if (!newlyDue && c.state !== "due") continue;
    if (newlyDue) { c.state = advance(c.state, "due"); c.updated_at = at; changed.push(c); }
    // a come-back call measured already waits for its month's calls of the kind (6c)
    if (COHORT_KINDS.includes(c.kind) && Number.isFinite(c.excess_cents)) continue;
    // what an older call still being measured will read is kept for it
    const mineToo = SALES_KINDS.includes(c.kind) ? new Set([...claimed, ...calls.filter((o) => o !== c && SALES_KINDS.includes(o.kind)
      && (o.state === "out" || o.state === "due") && o.evidence?.account === c.evidence?.account && before(o, c) < 0)
      .flatMap((o) => linesRead(o, rows).map(lineKey))]) : c.kind === "rebate" ? claimed : new Set();
    const m = measure(c, inputs, credits, { claimed: mineToo, held });
    if (!m) {
      out.waiting.push(c.id);
      if (newlyDue) await log("due", { call: c.id, why: `waiting for files that reach ${windowOf(c).until}` });
      continue;
    }
    if (!newlyDue) { c.updated_at = at; changed.push(c); }
    // every line a grade read is that call's, credited or not: a later call never counts it again
    c.claimed_lines = m.lines ?? [];
    for (const k of c.claimed_lines) claimed.add(k);
    if (m.cohort) {
      // a come-back call is credited from its month's calls of the kind together (6c), never one by one
      c.excess_cents = m.excess; c.noise_cents = m.noise ?? 0; c.measured = { says: m.says, at, ...(m.basis ? { basis: m.basis } : {}), provisional: true };
      await log("measured", { call: c.id, excess_cents: m.excess });
      continue;
    }
    const g = grade(c, m.cents);
    record = sealMeasured(record, c, { measuredUsd: g.creditedCents / 100, grade: c.grade, status: g.landed ? "landed" : "missed", after: m.basis ?? null }, at);
    c.state = advance(c.state, g.landed ? "landed" : "missed");
    // kept on the call so the Verdict's certificate can say how the dollars are known (task 7e), and on what basis
    c.credited_cents = g.creditedCents; c.measured = { says: m.says, at, ...(m.basis ? { basis: m.basis } : {}) }; out.graded.push(c.id);
    await log("graded", { call: c.id, state: c.state, credited_cents: g.creditedCents, why: g.why });
    await emit("feed", { call: c.id, line: `${c.state === "landed" ? "Landed" : "Missed"}: ${c.action_text} ${m.says}` });
    if (c.state === "landed") await emit("push", { call: c.id, title: "A call landed", body: `${c.action_text} ${usd(g.creditedCents)} credited.` });
  }

  // 6c. settle each month's come-back calls of a kind together, once they are all in
  for (const { call: c, credited, landed, total, n, sum, noise } of settleCohorts(calls, { at, startedAt })) {
    const together = `This month's ${n === 1 ? "one of your" : n} ${KIND_SAID[c.kind]} made ${sum >= 0 ? `${usd(sum)} above` : `${usd(-sum)} less than`} what would have come anyway, counted together, never one by one: ${usd(credited)} of it counted for this one.`;
    const basis = { ...(c.measured?.basis ?? {}), cohort: { calls: n, sum_cents: sum, noise_cents: noise, total_cents: total } };
    record = sealMeasured(record, c, { measuredUsd: credited / 100, grade: c.grade, status: landed ? "landed" : "missed", after: basis }, at);
    c.state = advance(c.state, landed ? "landed" : "missed");
    c.credited_cents = credited; c.measured = { says: `${c.measured?.says ?? ""} ${together}`.trim(), at, basis };
    c.updated_at = at; if (!changed.includes(c)) changed.push(c); out.graded.push(c.id);
    await log("graded", { call: c.id, state: c.state, credited_cents: credited, why: "settled with its month's calls of the kind" });
    await emit("feed", { call: c.id, line: `${landed ? "Landed" : "Missed"}: ${c.action_text} ${c.measured.says}` });
    if (landed) await emit("push", { call: c.id, title: "A call landed", body: `${c.action_text} ${usd(credited)} credited.` });
  }

  // 6d. read what the lists the owner keeps brought (lib/own_proof.js), oldest first: a list's call for a month, once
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

  // 7. seal what the lists the owner keeps show today (lib/own_proof.js builtToSeal): for each list of costs or prices,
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
  await log("done", { sealed: out.sealed.length, held: out.held.length, called: out.called.length, graded: out.graded.length, waiting: out.waiting.length });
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
