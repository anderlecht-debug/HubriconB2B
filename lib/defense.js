/**
 * Defense and infrastructure savings (docs/history/SPEC.md sections 7.2 and 7.3): calculations on the
 * data contract and its optional files. A module whose inputs are missing stays silent: it returns no
 * find and says what it needs, never a guess.
 *
 *   defense({ rows, bills, setup, asOf, file })         -> { finds, needs }
 *   toolsOnStatement(statementRows, tools, asOf)        -> { finds, credits }   (section 7.2, 1)
 *   hoursSaved(ordersOnThePage, orderEntry)             -> { cents, says }      (section 7.2, 2)
 *
 * Every find has the one shape lib/firstrun.js uses. Pure: no DOM, no storage, no network.
 */
import { RULES, WORTH } from "./rules.js";
import { firstRun, ordersOf } from "./firstrun.js";
import { nameSaid, productSaid } from "./notes.js";

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const floorTo = (c, step) => Math.floor(c / step) * step;
const range = (atStake, w) => ({ low: floorTo(atStake * w.low, 100), high: floorTo(atStake * w.high, 100) });
const usd = (c) => `$${Math.floor(c / 100).toLocaleString("en-US")}`;
const said = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** A product's cost on a day: the latest supplier bill's unit cost on or before it (the first one if none). */
export function costsFrom(bills) {
  const by = new Map();
  for (const b of bills ?? []) if (!b.credit && b.code && b.unitCents != null) by.set(b.code, [...(by.get(b.code) ?? []), b]);
  return (code, when) => {
    const bs = by.get(code);
    if (!bs?.length) return null;
    let c = bs[0].unitCents;
    for (const b of bs) { if (b.when > when) break; c = b.unitCents; }
    return c;
  };
}

/**
 * Every account with a drive time, as the small-drop and cost-to-serve rules read it (RULES.SMALL_DROP,
 * RULES.COST_TO_SERVE): what one delivery to it costs, each of its orders with its margin at that day's cost,
 * and, when it ordered three or more times in the last six months, those months' margin, deliveries, cost of
 * waiting for its money and what is left. defense() decides both rules on these figures, so a page that shows
 * them shows what Hubris read. null when the drive times, the cost a minute or the bills are missing.
 *
 *   six: { orders, sales, margin, deliveries, waitDays, waitCost, net }   (cents; waitDays the median days to pay)
 */
export function serveLedger({ rows = [], bills = null, setup = null, asOf = null } = {}) {
  const end = asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const accounts = new Map((setup?.accounts ?? []).map((a) => [a.name, a]));
  const perMinute = setup?.delivery?.cost_per_drive_minute_usd;
  if (!bills || !perMinute || !accounts.size) return null;
  const cost = costsFrom(bills);
  const C = RULES.COST_TO_SERVE;
  // an order's margin is its own lines' margin: two invoices to one account on one day are two orders,
  // and neither is credited the other's lines
  const byLine = new Map(rows.map((r) => [r.line, r]));
  const marginOf = (o) => o.lines.map((n) => byLine.get(n)).filter(Boolean)
    .reduce((s, r) => s + (r.qty && r.unitCents != null && cost(r.code, r.when) != null ? r.qty * (r.unitCents - cost(r.code, r.when)) : 0), 0);
  const out = [];
  for (const [who, os] of ordersOf(rows)) {
    const a = accounts.get(who);
    if (!a?.drive_minutes) continue;
    const delivery = Math.round(a.drive_minutes * (setup.delivery.round_trip ? 2 : 1) * perMinute * 100);
    const orders = os.map((o) => ({ ...o, margin: marginOf(o) }));
    const recent = orders.filter((o) => dayNo(end) - dayNo(o.when) < C.months * 30.4);
    let six = null;
    if (recent.length >= 3) {
      const margin = recent.reduce((s, o) => s + o.margin, 0);
      const sales = recent.reduce((s, o) => s + o.cents, 0);
      const waitDays = median(recent.filter((o) => o.paid).map((o) => dayNo(o.paid) - dayNo(o.when)));
      const waitCost = sales * (waitDays / 365) * C.moneyRate;
      const deliveries = delivery * recent.length;
      six = { orders: recent, sales, margin, deliveries, waitDays, waitCost, net: margin - deliveries - waitCost };
    }
    out.push({ who, driveMinutes: a.drive_minutes, deliveryCents: delivery, orders, six });
  }
  return out;
}

export function defense({ rows = [], bills = null, setup = null, asOf = null, file = "your invoices", billsFile = "your supplier bills" } = {}) {
  const end = asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const finds = [], needs = [];
  const cost = bills ? costsFrom(bills) : null;
  const ev = (f, lines) => ({ file: f, lines: lines.slice(-12) });

  // 1. prices left behind, against cost
  if (cost && rows.some((r) => r.unitCents != null && r.code)) {
    const T = RULES.STALE_PRICE_COST;
    const gap = new Map();
    const byPair = new Map();
    for (const r of rows) if (r.unitCents != null && r.code && r.qty) byPair.set(`${r.who}|${r.code}`, [...(byPair.get(`${r.who}|${r.code}`) ?? []), r]);
    // what each item sells for now: the middle of every account's latest price for it in the last 90 days. An account
    // already paying that is on today's price, however long its own has stood (the proving ground, 2026-12-19: 6 of 14
    // rows of "Prices behind cost" at the invented wholesaler were accounts already on today's prices; 4 of 11 with
    // this, over seeds 101, 202, 303. The newest price anyone was moved to, tried instead, left 4.7 of 12)
    const latest = new Map();
    for (const rs of byPair.values()) {
      const last = rs.reduce((a, r) => (r.when >= a.when ? r : a), rs[0]);
      if (dayNo(end) - dayNo(last.when) < 90) latest.set(last.code, [...(latest.get(last.code) ?? []), last.unitCents]);
    }
    const priceNow = new Map([...latest].map(([code, ps]) => [code, median(ps)]));
    // every rise in an account's own price for an item, by item: { who, when, to }
    const rises = new Map();
    for (const rs of byPair.values()) for (let i = 1; i < rs.length; i++) if (rs[i].unitCents > rs[i - 1].unitCents)
      rises.set(rs[i].code, [...(rises.get(rs[i].code) ?? []), { who: rs[i].who, when: rs[i].when, to: rs[i].unitCents }]);
    for (const [k, rs] of byPair) {
      const [who, code] = k.split("|");
      const lastChange = rs.reduce((d, r, i) => (i && r.unitCents !== rs[i - 1].unitCents ? r.when : d), rs[0].when);
      if (dayNo(end) - dayNo(lastChange) < T.months * 30.4) continue;
      const mine = rs.reduce((a, r) => (r.when >= a.when ? r : a), rs[0]).unitCents;
      if ((latest.get(code)?.length ?? 0) >= 3 && mine >= priceNow.get(code)) continue;
      // stuck on an old list, and not simply quiet since the others moved: where another account's price for the item
      // rose past this one's, this account must have bought it after that, still at its old price. One that has not
      // ordered since looks the same on its last invoice (the proving ground, 2026-12-19: rows already on today's prices
      // went from 4.0 of 11 a run to none of 6, seeds 101, 202, 303, with the same 4 rows acted on)
      const movedAt = (rises.get(code) ?? []).filter((m) => m.who !== who && m.when > lastChange && m.to > mine).reduce((d, m) => (!d || m.when < d ? m.when : d), null);
      if (movedAt && !rs.some((r) => r.when > movedAt)) continue;
      const then = cost(code, lastChange), now = cost(code, end);
      if (!then || !now || now < then * (1 + T.costRose)) continue;
      const recent = rs.filter((r) => dayNo(end) - dayNo(r.when) < 90);
      const g = recent.reduce((s, r) => s + Math.round(r.unitCents * (now / then - 1)) * r.qty, 0);
      const x = gap.get(who) ?? { cents: 0, lines: [], codes: [], rose: now / then - 1 };
      x.cents += g; x.lines.push(...recent.map((r) => r.line)); x.codes.push(code); gap.set(who, x);
    }
    for (const [who, x] of gap) {
      const perMonth = x.cents / 3;
      if (perMonth < 2500) continue;
      // codes: the products whose price fell behind, the only ones the call's grade reads (lib/agent.js measure)
      finds.push({ kind: "stale_price", who, raisePct: Math.round(x.rose * 100), codes: x.codes, evidence: ev(file, x.lines), worth: range(perMonth * 12, WORTH.stale_price), assumption: WORTH.stale_price.assumption,
        move: `Reprice ${who} to current cost.`, grade: "price_realised", rule: "STALE_PRICE_COST", says: T.says,
        detail: `${who}'s prices have not moved in over a year while your costs rose ${Math.round(x.rose * 100)}%. About ${usd(perMonth)} a month.` });
    }
  } else needs.push("prices left behind against cost: supplier bills with a product code and a unit cost, and invoices with a code and a unit price");

  // 2. small drops and 6. cost to serve: delivery cost against the order's margin
  const book = serveLedger({ rows, bills, setup, asOf: end });
  if (book) {
    const D = RULES.SMALL_DROP, C = RULES.COST_TO_SERVE;
    for (const x of book) {
      const { who, deliveryCents: delivery, orders: os } = x;
      const last6 = os.slice(-D.of);
      const margins = last6.map((o) => o.margin);
      const short = margins.filter((m) => m < delivery);
      const perYear = 365 / Math.max(1, median(os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when))));
      if (last6.length === D.of && short.length >= D.under) {
        const shortfall = short.reduce((s, m) => s + (delivery - m), 0) / short.length;
        finds.push({ kind: "small_drop", who, evidence: ev(file, last6.flatMap((o) => o.lines)), worth: range(shortfall * perYear * (short.length / D.of), WORTH.small_drop), assumption: WORTH.small_drop.assumption,
          move: `Set a minimum order or a delivery fee for ${who}.`, grade: "direct", rule: "SMALL_DROP", says: D.says,
          detail: `${who}'s orders earn about ${usd(median(margins))} and the drive costs about ${usd(delivery)}, ${short.length} of its last ${D.of} deliveries.` });
      }
      // cost to serve over six months: margin, less deliveries, less the cost of waiting for the money
      const six = x.six;
      if (six) {
        const { margin, net } = six;
        if (net < 0 && !finds.some((f) => f.kind === "small_drop" && f.who === who)) {
          finds.push({ kind: "cost_to_serve", who, evidence: ev(file, six.orders.flatMap((o) => o.lines)), worth: range(-net * 2, WORTH.cost_to_serve), assumption: WORTH.cost_to_serve.assumption,
            move: `Look at ${who}'s minimum order, delivery fee or price.`, grade: "direct", rule: "COST_TO_SERVE", says: C.says,
            detail: `Over six months ${who} earned ${usd(margin)} of margin and cost ${usd(six.deliveries + six.waitCost)} to deliver to and wait for.` });
        }
      }
    }
  } else needs.push("small drops and cost to serve: each account's drive time, the delivery cost a minute, and supplier bills for cost");

  // 3. slow payers: the first run's rule, on the paid dates
  if (rows.some((r) => r.paid)) finds.push(...firstRun(rows, { file, asOf: end }).finds.filter((f) => f.kind === "slow_payer"));
  else needs.push("slow payers: a paid date on each invoice");

  // 4. unclaimed rebates: a quarter over the tier whose credit never came, 60 days after its end
  if (bills && setup?.rebates?.length) {
    const R = RULES.REBATE;
    for (const t of setup.rebates) {
      for (const x of rebateLedger(bills, t, end)) {
        if (x.credit || dayNo(end) - dayNo(x.q1) < R.days) continue;
        finds.push({ kind: "rebate", once: true, who: t.supplier, quarter: x.quarter, evidence: ev(billsFile, x.lines), worth: range(x.owed, WORTH.rebate), assumption: WORTH.rebate.assumption,
          move: `Claim ${x.quarter}'s volume rebate from ${nameSaid(t.supplier)}.`, grade: "direct", rule: "REBATE", says: R.says,
          detail: `${x.quarter}: ${usd(x.spent)} bought from ${nameSaid(t.supplier)}, past its ${usd(t.quarter_threshold_usd * 100)} tier. The ${Math.round(t.rate * 100)}% credit, about ${usd(x.owed)}, never came.` });
      }
    }
  } else needs.push("unclaimed rebates: supplier bills and the tiers your suppliers set");

  // 5. a supplier's price creep: a unit cost up 3% or more in the last 90 days, and held
  if (bills) {
    const S = RULES.SUPPLIER_CREEP;
    const byCode = new Map();
    for (const b of bills) if (!b.credit && b.code && b.unitCents != null) byCode.set(b.code, [...(byCode.get(b.code) ?? []), b]);
    for (const [code, bs] of byCode) {
      for (let i = bs.length - 1; i > 0; i--) {
        if (dayNo(end) - dayNo(bs[i].when) > S.withinDays) break;
        const was = bs[i - 1].unitCents, now = bs[i].unitCents;
        if (now >= was * (1 + S.rose) && bs.slice(i).every((b) => b.unitCents >= now)) {
          const monthlyQty = bs.filter((b) => dayNo(end) - dayNo(b.when) < 90).reduce((s, b) => s + (b.qty ?? 0), 0) / 3;
          const pct = Math.round((now / was - 1) * 100);
          finds.push({ kind: "price_creep", who: bs[i].supplier, code, product: bs[i].what, wasCents: was, nowCents: now, evidence: ev(billsFile, bs.slice(i - 1).map((b) => b.line)), worth: range((now - was) * monthlyQty * 12, WORTH.price_creep), assumption: WORTH.price_creep.assumption,
            move: `Ask ${nameSaid(bs[i].supplier)} to hold the old price on ${productSaid(bs[i].what)}, or get one other quote.`, grade: "direct", rule: "SUPPLIER_CREEP", says: S.says,
            detail: `${nameSaid(bs[i].supplier)} raised ${productSaid(bs[i].what)} ${pct}% on ${said(bs[i].when)}.` });
          break;
        }
      }
    }
  } else needs.push("a supplier's price creep: supplier bills");

  finds.sort((a, b) => b.worth.low + b.worth.high - (a.worth.low + a.worth.high));
  return { finds, needs };
}

/**
 * A supplier's volume rebate, quarter by quarter: every quarter whose purchases passed the tier the owner gave, what
 * it owes, and the credit that paid it, if one did. Each credit pays one quarter and no credit pays two: in date
 * order, a credit goes to the quarter already ended whose amount owed is nearest its own, among those not yet paid.
 * So a credit claimed a year late closes its own quarter, and the credit a supplier sends on time for one quarter is
 * never read as the answer to a claim for another (the proving ground's finding, scripts/trial, 2026-12-19).
 *   -> [{ quarter: "2026 Q3", q0, q1, spent, owed, lines, credit: { when, cents, line } | null }], oldest first
 */
export function rebateLedger(bills, tier, asOf = null) {
  const iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const end = asOf ?? (bills ?? []).reduce((m, b) => (b.when > m ? b.when : m), "");
  // a supplier's name as the owner typed it matches the bills however it is cased or spaced
  const same = (a, b) => String(a ?? "").trim().toUpperCase() === String(b ?? "").trim().toUpperCase();
  const mine = (bills ?? []).filter((b) => same(b.supplier, tier.supplier));
  if (!mine.length || !end) return [];
  const start = new Date(`${tier.since ?? mine[0].when}T00:00:00Z`);
  const out = [];
  // step from the first day of each quarter: stepping a March 31 by three months lands on July 1 and skips Q2
  for (let q = new Date(Date.UTC(start.getUTCFullYear(), Math.floor(start.getUTCMonth() / 3) * 3, 1)); ; q.setUTCMonth(q.getUTCMonth() + 3)) {
    const q0 = iso(q.getTime() / DAY);
    const q1d = new Date(q.getTime()); q1d.setUTCMonth(q1d.getUTCMonth() + 3);
    const q1 = iso(q1d.getTime() / DAY - 1);
    if (q1 >= end) break;
    const bought = mine.filter((b) => !b.credit && b.when >= q0 && b.when <= q1);
    const spent = bought.reduce((s, b) => s + b.cents, 0);
    if (spent < tier.quarter_threshold_usd * 100) continue;
    out.push({ quarter: `${q0.slice(0, 4)} Q${Math.floor(+q0.slice(5, 7) / 3) + 1}`, q0, q1, spent, owed: Math.round(spent * tier.rate), lines: bought.map((b) => b.line), credit: null });
  }
  for (const c of mine.filter((b) => b.credit).sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0))) {
    const open = out.filter((x) => !x.credit && x.q1 < c.when);
    if (!open.length) continue;
    const x = open.reduce((best, y) => (Math.abs(y.owed + c.cents) < Math.abs(best.owed + c.cents) ? y : best));
    x.credit = { when: c.when, cents: -c.cents, line: c.line };
  }
  return out;
}

/**
 * The tools the owner pays for, on the bank statement: one still charging is a job Hubricon can take
 * over (worth its yearly charge); one whose charge stopped counts in full, every month since.
 * statementRows: lib/bank.js readStatement's rows ({ line, date, description, cents }).
 */
export function toolsOnStatement(statementRows, tools, asOf = null) {
  const end = asOf ?? statementRows.reduce((m, r) => (r.date > m ? r.date : m), "");
  const finds = [], credits = [];
  for (const t of tools ?? []) {
    const word = String(t.name).toUpperCase();
    const charges = statementRows.filter((r) => r.cents < 0 && String(r.description).toUpperCase().includes(word)).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!charges.length) continue;
    const cycle = charges.length > 1 ? median(charges.slice(1).map((c, i) => dayNo(c.date) - dayNo(charges[i].date))) : 30;
    const last = charges[charges.length - 1];
    // a charge every 26 to 33 days is monthly, and its charge is the month; another cycle is brought to a month
    const monthly = cycle >= 26 && cycle <= 33 ? Math.round(-median(charges.map((c) => c.cents))) : Math.round(-median(charges.map((c) => c.cents)) * (30.4 / cycle));
    if (dayNo(end) - dayNo(last.date) > RULES.TOOL_STOPPED.afterCycles * cycle) {
      const months = Math.floor((dayNo(end) - dayNo(last.date)) / cycle);
      credits.push({ kind: "tool", who: t.name, cents: months * monthly, grade: "direct", rule: "TOOL_STOPPED", says: RULES.TOOL_STOPPED.says, lastCharge: last.date, lines: charges.map((c) => c.line),
        detail: `${t.name} stopped charging after ${said(last.date)}: ${usd(monthly)} a month, ${months} month${months === 1 ? "" : "s"} so far.` });
    } else {
      finds.push({ kind: "tool", who: t.name, evidence: { file: "your bank statement", lines: charges.map((c) => c.line).slice(-12) }, worth: range(monthly * 12, WORTH.tool), assumption: WORTH.tool.assumption,
        move: `Take over what ${t.name} does, then cancel it.`, grade: "direct", rule: "TOOL_STOPPED", says: RULES.TOOL_STOPPED.says,
        detail: `${t.name} charges ${usd(monthly)} a month for ${t.does ?? "a job Hubricon does"}.` });
    }
  }
  return { finds, credits };
}

/** The note on an order Hubris typed from a buyer's message (lib/owner_text_order.js). The owner still took that order,
 *  so it saves no order entry. */
export const TYPED_NOTE = "Typed by Hubris from a message";

/** An order the buyer placed on the ordering page themselves: not one Hubris typed from a message, not a standing order's run. */
export const onThePage = (o) => !o?.standing && !o?.standing_id && (o?.note ?? "") !== TYPED_NOTE;

/**
 * Hours saved on order entry, measured, never assumed: the orders that came in through the ordering
 * page, times the minutes an order the owner confirmed, times the hourly cost they gave. Since 2026-12-12
 * (Hagen: "Get rid of the whole ordering thing") it counts toward no month's fee: the terms list three kinds
 * of dollars, none of them an order, and the engine (golive.py) credits none.
 */
export function hoursSaved(ordersOnThePage, orderEntry) {
  const n = Math.max(0, Math.floor(ordersOnThePage ?? 0));
  const minutes = orderEntry?.minutes_per_order, hourly = orderEntry?.hourly_usd;
  if (!n || !minutes || !hourly) return { cents: 0, says: null };
  const cents = Math.floor(((n * minutes) / 60) * hourly * 100);
  const hours = Math.round((n * minutes) / 6) / 10;
  return { cents, grade: "attributable", says: `${n} order${n === 1 ? "" : "s"} came in through your ordering page: ${hours} hour${hours === 1 ? "" : "s"} your team didn't spend typing ${n === 1 ? "it" : "them"}, at your $${hourly} an hour.` };
}
