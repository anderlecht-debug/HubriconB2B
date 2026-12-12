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
 *   5. act     a "coming up" call whose stop window has passed, or one the owner said yes to, is called and goes out: its message is
 *              queued in the outbox, never sent from here (the owner app delivers the outbox)
 *   6. grade   a call out for MEASURE_AFTER_DAYS is measured on the client's files after it (measure),
 *              graded by the rules in lib/calls.js and sealed; one whose files do not yet reach the end
 *              of its thirty days is marked due and waits for them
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
import { attack, creditWins, itemComeBackRate, quietComeBackRate } from "./attack.js";
import { costsFrom, defense, toolsOnStatement } from "./defense.js";
import { ordersOf } from "./firstrun.js";
import { WORTH } from "./rules.js";
import { advance, callFromFind, emptyRecord, grade, sealCalled, sealMeasured } from "./calls.js";
import { allows, DEFAULT_RULES } from "./house_rules.js";
import { messageFor } from "./outreach.js";
import { nameSaid, productSaid } from "./notes.js";

/** How long a planned move waits under "Coming up" for the owner's "Stop this" before it is called. */
export const STOP_WINDOW_HOURS = 24;
/** A call is measured this many days after it went out (a call promises its first thirty days). */
export const MEASURE_AFTER_DAYS = 30;
/** A find already called is not called again for the same account and kind inside this many days. */
export const RECALL_AFTER_DAYS = 30;
/** What starts a run: a file or an order arriving, the owner's yes, the hourly catch-up, or the daily check. */
export const TRIGGERS = ["file", "order", "answer", "catch_up", "daily"];
export const DONE = ["landed", "missed", "stopped"];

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
  if (words) return `Sent to ${c.evidence?.account}: "${words}"`;
  return OWNER_DOES.includes(c.kind) ? `Yours to send: ${c.action_text}` : `On it: ${c.action_text}`;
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
 * What a call made in its first MEASURE_AFTER_DAYS, measured on the client's own files after it went
 * out, in cents, with one sentence saying what was seen. null means not yet: the files the measurement
 * reads do not reach the end of those days, so the call stays due and is measured on a later run.
 *
 *   tool              the charge stopped on the statement: in full (lib/defense.js toolsOnStatement)
 *   slipping, lapsed  the account's orders since, above the share of quiet spells in the client's own
 *                     history that ended with no reminder (lib/attack.js creditWins)
 *   cross_sell        what the account bought of the offered product since
 *   item_stopped      what the account bought of the item it had stopped buying since, above the share of
 *                     spells that long without an item, in the client's own files, that ended with no note
 *   stale_price       the price realised: on the account's lines since, the new price less the price it
 *                     paid for that product before the call, times the quantity
 *   small_drop,       the account's margin less its delivery cost over the days since, against its usual
 *   cost_to_serve     days over the half year before (a delivery or small-order fee line counts as margin)
 *   rebate            the supplier's credits since, on the bills or deposited on the statement
 *   price_creep       on the bills since, the raised price less the price paid, times the quantity
 *   slow_payer        the days the account's payments since came in faster than its last six before,
 *                     as cash freed, at the cautious yearly rate its call was worth (rules.js WORTH)
 */
export function measure(call, inputs, credits) {
  const start = call.out_at ?? call.issued_at;
  const from = dayOf(start), until = dayOf(Date.parse(start) + MEASURE_AFTER_DAYS * DAY);
  const since = (d) => d > from && d <= until;
  const who = call.evidence?.account, f = call.find ?? {};
  const rows = inputs.rows ?? [], bills = inputs.bills ?? [], statement = inputs.statement ?? [];
  const invoicesReach = latest(rows, "when") >= until, billsReach = latest(bills, "when") >= until;
  const mine = rows.filter((r) => r.who === who);
  const quiet = { cents: 0, says: `${who} has not ordered since the call.` };

  switch (call.kind) {
    case "tool": {
      const c = (credits ?? []).find((x) => x.who === who);
      return c ? { cents: c.cents, says: c.detail } : { cents: 0, says: `${who} is still charging.` };
    }
    case "slipping":
    case "lapsed": {
      if (!invoicesReach) return null;
      const os = ordersOf(rows.filter((r) => r.when <= until)).get(who) ?? [];
      const before = os.filter((o) => o.when <= from), after = os.filter((o) => since(o.when));
      if (!before.length) return null;
      const gap = Math.max(1, dayNo(from) - dayNo(before[before.length - 1].when));
      const won = creditWins(after.map((o) => ({ cents: o.cents })), quietComeBackRate(rows.filter((r) => r.when <= from), gap, from));
      return after.length ? { cents: won.cents, says: won.says } : quiet;
    }
    case "cross_sell": {
      if (!invoicesReach || f.item == null) return null;
      const bought = mine.filter((r) => since(r.when) && (r.code ?? r.what) === f.item);
      const cents = bought.reduce((s, r) => s + r.cents, 0);
      return { cents, says: bought.length ? `${who} bought ${usd(cents)} of ${productSaid(f.product)} since the call.` : `${who} has not bought ${productSaid(f.product)} since the call.` };
    }
    case "item_stopped": {
      if (!invoicesReach || f.item == null) return null;
      const bought = mine.filter((r) => since(r.when) && r.cents > 0 && (r.code ?? r.what) === f.item);
      if (!bought.length) return { cents: 0, says: `${who} has not bought ${productSaid(f.product)} since the call.` };
      const quietFor = f.lastBought ? Math.max(1, dayNo(from) - dayNo(f.lastBought)) : (f.gap ?? 30) * 2;
      const won = creditWins([{ cents: bought.reduce((s, r) => s + r.cents, 0) }], itemComeBackRate(rows.filter((r) => r.when <= from), quietFor, from));
      return { cents: won.cents, says: `${who} bought ${productSaid(f.product)} again since the call. ${won.says}` };
    }
    case "stale_price": {
      if (!invoicesReach) return null;
      const was = new Map();
      for (const r of mine) if (r.when <= from && r.code && r.unitCents != null && (was.get(r.code)?.when ?? "") <= r.when) was.set(r.code, r);
      const after = mine.filter((r) => since(r.when) && r.qty && r.unitCents != null && was.has(r.code));
      if (!after.length) return quiet;
      const cents = Math.max(0, after.reduce((s, r) => s + (r.unitCents - was.get(r.code).unitCents) * r.qty, 0));
      return { cents, says: cents ? `${who} paid ${usd(cents)} more at the new prices since the call.` : `${who} still pays the old prices.` };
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
      return { cents: now - usual, says: `After its deliveries, ${who} ${word(now)} in the ${MEASURE_AFTER_DAYS} days since the call, against ${word(usual).replace(/^cost you/, "costing you").replace(/^earned/, "earning")} in a usual ${MEASURE_AFTER_DAYS} days.` };
    }
    case "rebate": {
      if (!billsReach && latest(statement, "date") < until) return null;
      const name = String(who).toUpperCase();
      const onBills = bills.filter((b) => b.credit && b.supplier === name && since(b.when)).reduce((s, b) => s - b.cents, 0);
      const inBank = statement.filter((x) => x.cents > 0 && since(x.date) && String(x.description ?? "").toUpperCase().includes(name)).reduce((s, x) => s + x.cents, 0);
      const cents = Math.max(onBills, inBank);
      return { cents, says: cents ? `${nameSaid(who)} credited ${usd(cents)} since the call.` : `No credit from ${nameSaid(who)} since the call.` };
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
      const freed = Math.max(0, (yearCents / 365) * (was - now));
      return { cents: Math.round((freed * WORTH.slow_payer.low) / 12),
        says: now < was ? `${who} paid in ${now} days since the call, against ${was} before. That frees about ${usd(freed)}.` : `${who} pays no faster since the call: ${now} days, against ${was} before.` };
    }
    default:
      return null;
  }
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

  // 5. act: a planned move nobody stopped is called and goes out, its message queued, signed with the owner's first
  // name from the client's row (the setup holds none unless the owner typed one)
  const signer = setup.owner ?? (await store.contact?.(clientId))?.name ?? null;
  for (const c of calls) {
    // a move inside the rules goes once its stop window has passed; one outside them, once the owner said yes
    const due = c.state === "coming_up" ? Date.parse(at) - Date.parse(c.issued_at) >= STOP_WINDOW_HOURS * 3600000 : c.state === "needs_yes" && Boolean(c.approved_at);
    if (!due) continue;
    c.state = advance(advance(c.state, "called"), "out");
    c.out_at = at; c.updated_at = at; changed.push(c); out.called.push(c.id);
    const words = moveOf(c.find).kind === "internal" ? null : messageFor(c.find, { business: setup.business, owner: signer });
    if (words) await emit("send", { call: c.id, to: c.evidence?.account, words });
    await log("called", { call: c.id, message_queued: Boolean(words) });
    await emit("feed", { call: c.id, line: feedLineOut(c, words) });
  }

  // 6. grade what is due, and what was due and waiting for its files
  for (const c of calls) {
    const newlyDue = c.state === "out" && Date.parse(at) - Date.parse(c.out_at ?? c.issued_at) >= MEASURE_AFTER_DAYS * DAY;
    if (!newlyDue && c.state !== "due") continue;
    if (newlyDue) { c.state = advance(c.state, "due"); c.updated_at = at; changed.push(c); }
    const m = measure(c, inputs, credits);
    if (!m) {
      out.waiting.push(c.id);
      if (newlyDue) await log("due", { call: c.id, why: `waiting for files that reach ${dayOf(Date.parse(c.out_at ?? c.issued_at) + MEASURE_AFTER_DAYS * DAY)}` });
      continue;
    }
    if (!newlyDue) { c.updated_at = at; changed.push(c); }
    const g = grade(c, m.cents);
    record = sealMeasured(record, c, { measuredUsd: g.creditedCents / 100, grade: c.grade, status: g.landed ? "landed" : "missed" }, at);
    c.state = advance(c.state, g.landed ? "landed" : "missed");
    // kept on the call so the Verdict's certificate can say how the dollars are known (task 7e)
    c.credited_cents = g.creditedCents; c.measured = { says: m.says, at }; out.graded.push(c.id);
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
