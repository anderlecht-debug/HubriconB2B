/**
 * Defense and infrastructure savings (docs/history/SPEC.md sections 7.2 and 7.3): calculations on the
 * data contract and its optional files. A module whose inputs are missing stays silent: it returns no
 * find and says what it needs, never a guess.
 *
 *   defense({ rows, bills, setup, asOf, file })         -> { finds, needs }
 *
 * Every find has the one shape lib/firstrun.js uses. Pure: no DOM, no storage, no network.
 */
import { RULES } from "./rules.js";
import { dayNo, findCopy, firstRun, ordersRead, remembered } from "./firstrun.js";
import { lastDay, linesTo } from "./last_day.js";
import { nameSaid, productSaid } from "./notes.js";
import { itemSaid } from "./attack.js";
import { isBack, papersOf } from "./orders.js";
import { joinedRows } from "./resolve.js";
import { fold } from "./trade_words.js";
import { inOnes } from "./came.js";
import { centsEach, priceSaid, roundedAway } from "./unit_cost.js";

const DAY = 86400000;
const iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const usd = (c) => `$${Math.floor(c / 100).toLocaleString("en-US")}`;
const SAYS_DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });   // made once: making it is most of the work
const said = (d) => { const t = new Date(`${d}T00:00:00Z`); return Number.isNaN(t.getTime()) ? "Invalid Date" : SAYS_DAY.format(t); };

/** The same with its year where that is not the year the files end in: "Nov 3" of last year reads as this November. */
const dated = (d, end) => `${said(d)}${d.slice(0, 4) === end.slice(0, 4) ? "" : `, ${d.slice(0, 4)}`}`;
const each = (c) => priceSaid(c / 100);

/** One more under its key, in the order they come. */
const add = (m, k, x) => { const xs = m.get(k); if (xs) xs.push(x); else m.set(k, [x]); };

/** A product's cost on a day, in cents: the latest supplier bill's unit cost on or before it (the first one if none). line(): that bill. */
export function costsFrom(bills) {
  const by = new Map();
  for (const b of bills ?? []) if (!b.credit && b.code && b.unitCents != null) add(by, b.code, b);
  const line = (code, when) => {
    const bs = by.get(code);
    if (!bs?.length) return null;
    let on = bs[0];
    for (const b of bs) { if (b.when > when) break; on = b; }
    return on;
  };
  return Object.assign((code, when) => centsEach(line(code, when)), { line });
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
  const end = asOf ?? lastDay(rows);
  const accounts = new Map((setup?.accounts ?? []).map((a) => [a.name, a]));
  const perMinute = setup?.delivery?.cost_per_drive_minute_usd;
  if (!bills || !perMinute || !accounts.size) return null;
  const cost = costsFrom(bills);
  const C = RULES.COST_TO_SERVE;
  // an order's margin is its own lines' margin: two invoices to one account on one day are two orders,
  // and neither is credited the other's lines
  const byLine = new Map(rows.map((r) => [r.line, r]));
  const marginOf = (o) => o.lines.map((n) => byLine.get(n)).filter(Boolean)
    .reduce((s, r) => s + (r.qty && r.unitCents != null && cost(r.code, r.when) != null ? r.qty * (centsEach(r) - cost(r.code, r.when)) : 0), 0);
  const out = [], { apart } = papersOf(rows);
  for (const [who, os] of ordersRead(rows)) {
    const a = accounts.get(who);
    if (!a?.drive_minutes) continue;
    const delivery = Math.round(a.drive_minutes * (setup.delivery.round_trip ? 2 : 1) * perMinute * 100);
    const orders = os.map((o) => ({ ...o, lines: [...o.lines], margin: marginOf(o) }));
    const recent = orders.filter((o) => dayNo(end) - dayNo(o.when) < C.months * 30.4);
    let six = null;
    if (recent.length >= 3) {
      // what was sent back comes off both, and is no delivery of its own
      const back = (apart.get(who) ?? []).filter((o) => dayNo(end) - dayNo(o.when) < C.months * 30.4);
      const margin = [...recent, ...back.map((o) => ({ margin: marginOf(o) }))].reduce((s, o) => s + o.margin, 0);
      const sales = [...recent, ...back].reduce((s, o) => s + o.cents, 0);
      const waitDays = median(recent.filter((o) => o.paid).map((o) => dayNo(o.paid) - dayNo(o.when)));
      const waitCost = sales * (waitDays / 365) * C.moneyRate;
      const deliveries = delivery * recent.length;
      six = { orders: recent, sales, margin, deliveries, waitDays, waitCost, net: margin - deliveries - waitCost };
    }
    out.push({ who, driveMinutes: a.drive_minutes, deliveryCents: delivery, orders, six });
  }
  return out;
}

const kept = remembered();
export function defense({ rows = [], bills = null, setup = null, asOf = null, today = null, file = "your invoices", billsFile = "your supplier bills" } = {}) {
  const end = asOf ?? lastDay(rows);
  const d = kept(rows, [end, today, file, billsFile, bills, bills?.length, setup?.accounts, setup?.accounts?.length, setup?.delivery, setup?.rebates, setup?.rebates?.length, setup?.aliases?.supplier, setup?.aliases?.item, setup?.edits, setup?.edits?.length],
    () => { const ones = inOnes({ rows, bills, setup, today }, end); return defenseOn(linesTo(ones.rows, end), ones.bills, setup, end, today, file, billsFile); });
  return { finds: d.finds.map((f) => findCopy(f)), needs: [...d.needs] };
}

function defenseOn(rows, bills, setup, end, today, file, billsFile) {
  const endDay = dayNo(end);
  const finds = [], needs = [];
  const cost = bills ? costsFrom(bills) : null;
  const ev = (f, lines) => ({ file: f, lines: lines.slice(-12) });

  // 1. prices left behind, against cost
  if (cost && rows.some((r) => r.unitCents != null && r.code)) {
    const T = RULES.STALE_PRICE_COST;
    const gap = new Map();
    // each account's lines for each item, and the pairs in the order the file first shows them
    const byPair = new Map(), pairs = [];
    for (const r of papersOf(rows).bought) if (r.unitCents != null && r.code && r.qty) {
      let mine = byPair.get(r.who);
      if (!mine) byPair.set(r.who, mine = new Map());
      const rs = mine.get(r.code);
      if (rs) rs.push(r); else { const first = [r]; mine.set(r.code, first); pairs.push(first); }
    }
    const sentBack = new Map();
    for (const r of papersOf(rows).others) if (r.unitCents != null && r.code && isBack(r)) add(sentBack, `${r.who}|${r.code}`, r);
    // what each item sells for now: the middle of every account's latest price for it in the last 90 days. An account
    // already paying that is on today's price, however long its own has stood (the proving ground, 2026-12-19: 6 of 14
    // rows of "Prices behind cost" at the invented wholesaler were accounts already on today's prices; 4 of 11 with
    // this, over seeds 101, 202, 303. The newest price anyone was moved to, tried instead, left 4.7 of 12)
    const latest = new Map();
    for (const rs of pairs) {
      const last = rs.reduce((a, r) => (r.when >= a.when ? r : a), rs[0]);
      if (endDay - dayNo(last.when) < 90) add(latest, last.code, centsEach(last));
    }
    const priceNow = new Map([...latest].map(([code, ps]) => [code, median(ps)]));
    // every rise in an account's own price for an item, by item: { who, when, to }
    const rises = new Map();
    for (const rs of pairs) for (let i = 1; i < rs.length; i++) if (centsEach(rs[i]) > centsEach(rs[i - 1]))
      add(rises, rs[i].code, { who: rs[i].who, when: rs[i].when, to: centsEach(rs[i]) });
    for (const rs of pairs) {
      const [who, code] = `${rs[0].who}|${rs[0].code}`.split("|");
      const lastChange = rs.reduce((d, r, i) => (i && centsEach(r) !== centsEach(rs[i - 1]) ? r.when : d), rs[0].when);
      if (endDay - dayNo(lastChange) < T.months * 30.4) continue;
      const mine = centsEach(rs.reduce((a, r) => (r.when >= a.when ? r : a), rs[0]));
      if ((latest.get(code)?.length ?? 0) >= 3 && mine >= priceNow.get(code)) continue;
      // stuck on an old list, and not simply quiet since the others moved: where another account's price for the item
      // rose past this one's, this account must have bought it after that, still at its old price. One that has not
      // ordered since looks the same on its last invoice (the proving ground, 2026-12-19: rows already on today's prices
      // went from 4.0 of 11 a run to none of 6, seeds 101, 202, 303, with the same 4 rows acted on)
      const movedAt = (rises.get(code) ?? []).filter((m) => m.who !== who && m.when > lastChange && m.to > mine).reduce((d, m) => (!d || m.when < d ? m.when : d), null);
      if (movedAt && !rs.some((r) => r.when > movedAt)) continue;
      const then = cost(code, lastChange), now = cost(code, end);
      if (!then || !now || now < then * (1 + T.costRose)) continue;
      // how far a cost kept only to the cent has risen, nobody knows (lib/unit_cost.js)
      if (roundedAway(cost.line(code, lastChange)) || roundedAway(cost.line(code, end))) continue;
      // what they bought of it lately less what they sent back: no price would have been paid for goods returned
      const recent = [...rs, ...(sentBack.get(`${who}|${code}`) ?? [])].filter((r) => endDay - dayNo(r.when) < 90);
      const g = recent.reduce((s, r) => s + (r.unitExact != null ? centsEach(r) * (now / then - 1) : Math.round(r.unitCents * (now / then - 1))) * r.qty, 0);
      // what they'd have paid had their price moved with your cost day by day: a cost that rose last week counts from then
      const short = recent.reduce((s, r) => s + (centsEach(r) * cost(code, r.when) / then - centsEach(r)) * r.qty, 0);
      const x = gap.get(who) ?? { cents: 0, short: 0, lines: [], codes: [], best: null };
      x.cents += g; x.short += short; x.codes.push(code); gap.set(who, x);
      // the one it is said of: the item that comes to the most, with its own price, day and percent
      if (!x.best || g > x.best.cents) {
        if (x.best) x.lines.push(...x.best.lines);
        x.best = { cents: g, short, what: rs.at(-1).what, unit: mine, since: lastChange, rose: Math.round((now / then - 1) * 100), lines: recent.map((r) => r.line) };
      } else x.lines.push(...recent.map((r) => r.line));
    }
    for (const [who, x] of gap) {
      const perMonth = x.cents / 3;
      if (perMonth < 2500) continue;
      const b = x.best, more = x.codes.length - 1;
      // codes: the products whose price fell behind, the only ones the call's grade reads (lib/agent.js measure). The lines
      // of the one it names come last, so they are always among those it opens to
      finds.push({ kind: "stale_price", who, raisePct: b.rose, codes: x.codes, evidence: ev(file, [...x.lines, ...b.lines]), stakeCents: Math.round(perMonth * 12),
        move: `Reprice ${who} to current cost.`, rule: "STALE_PRICE_COST", says: T.says,
        // said of one item, by name, with the price, the day and the percent that are its own: the others may differ
        detail: `${who} has paid ${each(b.unit)} for ${itemSaid(rows)(b.what)} since ${dated(b.since, end)}, and your cost of it rose ${b.rose}% since then.${b.short >= 100 ? ` Had their price kept up, they'd have paid you ${usd(b.short)} more in the last 90 days${more && x.short - b.short >= 100 ? `, and ${usd(x.short)} with ${more} more ${more === 1 ? "item" : "items"} like it` : ""}.` : ""}` });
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
        finds.push({ kind: "small_drop", who, evidence: ev(file, last6.flatMap((o) => o.lines)), stakeCents: Math.round(shortfall * perYear * (short.length / D.of)),
          move: `Set a minimum order or a delivery fee for ${who}.`, rule: "SMALL_DROP", says: D.says,
          detail: `${who}'s orders earn about ${usd(median(margins))} and the drive costs about ${usd(delivery)}, ${short.length} of its last ${D.of} deliveries.` });
      }
      // cost to serve over six months: margin, less deliveries, less the cost of waiting for the money
      const six = x.six;
      if (six) {
        const { margin, net } = six;
        if (net < 0 && !finds.some((f) => f.kind === "small_drop" && f.who === who)) {
          finds.push({ kind: "cost_to_serve", who, evidence: ev(file, six.orders.flatMap((o) => o.lines)), stakeCents: Math.round(-net * 2),
            move: `Look at ${who}'s minimum order, delivery fee or price.`, rule: "COST_TO_SERVE", says: C.says,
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
        finds.push({ kind: "rebate", once: true, who: t.supplier, quarter: x.quarter, evidence: ev(billsFile, x.lines), stakeCents: Math.round(x.owed),
          move: `Claim ${x.quarter}'s volume rebate from ${nameSaid(t.supplier)}.`, rule: "REBATE", says: R.says,
          detail: `${x.quarter}: ${usd(x.spent)} bought from ${nameSaid(t.supplier)}, past its ${usd(t.quarter_threshold_usd * 100)} tier. The ${Math.round(t.rate * 100)}% credit, about ${usd(x.owed)}, never came.` });
      }
    }
  } else needs.push("unclaimed rebates: supplier bills and the tiers your suppliers set");

  // 5. a supplier's price creep: a unit cost up 3% or more in the last 90 days, and held. A supplier is set beside its
  // own bills only, and only while the last bill for the item is its own: what a dearer supplier charges is no rise of
  // anybody's (as the supplier_rises recipe reads it). Names the owner joined are one supplier
  if (bills) {
    const S = RULES.SUPPLIER_CREEP, { supplier, item } = setup?.aliases ?? {};
    const mine = supplier || item ? joinedRows({ bills, setup: { aliases: { supplier, item } } }).bills : bills, saidOf = itemSaid(mine);
    const byCode = new Map(), to = lastDay(mine, today);
    for (const b of mine) if (!b.credit && b.code && centsEach(b) > 0 && b.when <= to) add(byCode, fold(b.code), b);
    for (const all of byCode.values()) {
      const from = fold(all.reduce((m, b) => (b.when >= m.when ? b : m)).supplier), bs = all.filter((b) => fold(b.supplier) === from);
      for (let i = bs.length - 1; i > 0; i--) {
        if (endDay - dayNo(bs[i].when) > S.withinDays) break;
        const was = centsEach(bs[i - 1]), now = centsEach(bs[i]);
        if (bs[i - 1].when < bs[i].when && now >= was * (1 + S.rose) && bs.slice(i).every((b) => centsEach(b) >= now) && !bs.slice(i - 1).some(roundedAway)) {
          const monthlyQty = bs.filter((b) => endDay - dayNo(b.when) < 90).reduce((s, b) => s + (b.qty ?? 0), 0) / 3;
          const pct = Math.round((now / was - 1) * 100);
          finds.push({ kind: "price_creep", who: bs[i].supplier, code: bs[i].code, product: bs[i].what, wasCents: was, nowCents: now, evidence: ev(billsFile, bs.slice(i - 1).map((b) => b.line)), stakeCents: Math.round((now - was) * monthlyQty * 12),
            move: `Ask ${nameSaid(bs[i].supplier)} to hold the old price on ${productSaid(bs[i].what)}, or get one other quote.`, rule: "SUPPLIER_CREEP", says: S.says,
            detail: `${nameSaid(bs[i].supplier)} raised ${saidOf(bs[i].what)} ${pct}% on ${dated(bs[i].when, end)}.` });
          break;
        }
      }
    }
  } else needs.push("a supplier's price creep: supplier bills");

  finds.sort((a, b) => b.stakeCents - a.stakeCents);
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
  const end = asOf ?? lastDay(bills);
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

/** The note on an order Hubris typed from a buyer's message (lib/owner_text_order.js). The owner still took that order,
 *  so it saves no order entry. */
export const TYPED_NOTE = "Typed by Hubris from a message";

/** An order the buyer placed on the ordering page themselves: not one Hubris typed from a message, not a standing order's run. */
export const onThePage = (o) => !o?.standing && !o?.standing_id && (o?.note ?? "") !== TYPED_NOTE;

