/**
 * What to order this week (docs/build/DOCUMENTS.md, "This week's orders"): every supplier's order worked out from what
 * sells, what is on hand, what is on order and how long each supplier takes, with only the odd lines pointed at. The
 * quantities are lib/stock.js's, read for an owner who orders once a week (THIS_WEEK); the rows, prices and what is
 * already on its way are lib/paperwork.js's, and making the orders stays there. Drawn by lib/buying_card.js on Today and
 * lib/owner_paperwork.js where they are looked over.
 *
 *   buyingOf(inputs, { ont, whole, today })   ->
 *     { state, asOf, counted, daysOld, suppliers, lines, odd, none, noLead, uncounted, made }
 *       state      "orders" something to order; "none" nothing this week; "count" no stock count yet, so the rows say what
 *                  is known without one: what each item sold since it was last bought
 *       suppliers  orderRows' own, each row with odd: [{ id, says }], the rows to look at first
 *       noLead     suppliers of counted items whose days to arrive nobody has said: nothing can be worked out for them
 *       uncounted  items sold in the last 4 weeks that a count leaves out
 *       late       items not ordered only because an order that never came is still counted: [{ item, key, supplier, po, qty, day }].
 *                  A row ordered this week that counts one carries its own, as late
 *       made       the orders made here in the last week: { run, many, day }, or null
 *   weekOf(read, { asOf, today })             the stock reading for an owner who orders today and next in a week
 *   oddOf(p, qty, ctx)                        -> why one line is worth a look, the gravest first; [] for most
 *
 * ont is the map as this person may see it and whole the business's own: a price is spoken of only where they see costs.
 * Pure: no clock, no storage, no network.
 */
import { dayNo } from "./firstrun.js";
import { dayShort } from "./rule_book.js";
import { madeOrders } from "./made_orders.js";
import { orderRows } from "./paperwork.js";
import { RULES, stockOf } from "./stock.js";

/**
 * What makes a line odd, each a fixed rule set before any bench was run on it: a line nobody needs to look at says
 * nothing. A change is logged in docs/history/DECISIONS.md.
 */
export const ODD = {
  paceShare: 0.5,       // the recent pace would change the order by this share of it or more
  oneSaleShare: 0.5,    // one sale is this share or more of all it sold in the weeks the pace is read from
  minimumDays: 90,      // their pack or smallest order makes it last this long, and is at least twice what is needed
  mostEver: 2,          // times the most ever ordered at once
  pastOrders: 3,        // with at least this many past orders to say so
  rose: 0.05,           // the last bill's price over the one before
  roseWithin: 60,       // when that bill is no older than this many days
};
/** An order made on a Tuesday is last week's by the Monday after. */
const RECENT = 28, SAME_WEEK = 6;
/** Files older than this are said to be old before anything is ordered on them, and no more days than this are made up for. */
export const OLD_DAYS = 14;
/** Days past the supplier's usual before an order on its way is said to have never come: the gap on Today's own (lib/map_gaps.js, not_arrived). */
const NEVER = 7;
const n = (x) => Math.round(x).toLocaleString("en-US");
const plus = (day, d) => new Date(Date.parse(`${day}T00:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
const weeks = (days) => { const w = Math.round(days / 7); return `${n(w)} week${w === 1 ? "" : "s"}`; };
/** A supplier as people write it, the way the gaps on Today name them (lib/map_gaps.js named): bills print them in capitals. */
export const supplierSaid = (s) => (/[a-z]/.test(s) ? s : String(s).toLowerCase().replace(/(^|[\s&/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()));
const word = (x) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const usd = (cents) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * The files end some days before the day the orders are looked over, and what sold since is not in them. So the order has
 * to last from the files' last day, through today and the week to the next look, until what is ordered then arrives.
 * A supplier ordered from in the last few days has had its order for the week: until the next one, only what cannot wait
 * for it is said, or the same items would come back every morning a few at a time.
 */
export function weekOf(read, { asOf, today = null }) {
  const now = today ?? asOf, old = Math.max(0, dayNo(now) - dayNo(asOf)), behind = Math.min(old, OLD_DAYS);
  const had = new Set((read.pos ?? []).filter((p) => p.ordered <= now && dayNo(now) - dayNo(p.ordered) < SAME_WEEK).map((p) => p.supplier));
  return { ...stockOf(read, { asOf, behind, countsTo: now, lookDays: (supplier) => (had.has(supplier) ? 0 : RULES.THIS_WEEK.lookDays) }), daysOld: old };
}

/** p: the product as lib/stock.js reads it; qty: how many it says to order; sales, bills: this item's lines, oldest first. */
export function oddOf(p, qty, { asOf, today = asOf, sales = [], bills = [], ordered = [], costs = true }) {
  const out = [], say = (id, says) => out.push({ id, says }), arrives = plus(today, Math.ceil(p.leadDays));
  if (p.onHand < 0) say("count", `${n(-p.onHand)} more went out than the count and the bills put in. Count it first.`);
  else if (p.runsOut < arrives && !(p.onOrder > 0)) {
    say("late", p.onHand < 1 ? `None left. An order today arrives around ${dayShort(arrives)}.` : `Out around ${dayShort(p.runsOut)}. An order today arrives around ${dayShort(arrives)}.`);
  }
  if (p.trend === "stopped") say("stopped", `Not sold since ${dayShort(p.lastSold)}, and it sold most weeks before.`);
  else if (p.trend !== "steady" && Math.abs((p.recentPerWeek - p.perWeek) / 7) * (p.leadDays + p.reviewDays) >= ODD.paceShare * qty) {
    say("pace", `Selling ${p.trend}: ${n(p.recentPerWeek)} a week over the last 4 weeks, ${n(p.beforePerWeek)} before. You may want ${p.trend === "faster" ? "more" : "fewer"}.`);
  }
  const span = (RULES.PRODUCT_TREND.recentWeeks + RULES.PRODUCT_TREND.beforeWeeks) * 7, from = plus(asOf, 1 - span), by = new Map();
  for (const r of sales) if (r.when >= from && r.when <= asOf && r.qty > 0) { const k = r.invoice ?? r.line, x = by.get(k) ?? { qty: 0, who: r.who, when: r.when, used: r.used }; x.qty += r.qty; by.set(k, x); }
  const all = [...by.values()], total = all.reduce((t, x) => t + x.qty, 0), big = all.reduce((m, x) => (x.qty > (m?.qty ?? 0) ? x : m), null);
  if (all.length > 1 && big.qty >= ODD.oneSaleShare * total) {
    say("one_sale", big.used ? `One sale to ${big.who} on ${dayShort(big.when)} used ${n(big.qty)}, most of what went out.` : `One sale of ${n(big.qty)} to ${big.who} on ${dayShort(big.when)} is most of what it sold.`);
  }
  if (p.need > 0 && qty >= 2 * p.need && qty / p.perDay >= ODD.minimumDays) say("minimum", `${n(p.need)} would do. ${p.minOrder >= qty ? "Their smallest order" : "Their pack"} makes it ${n(qty)}, about ${weeks(qty / p.perDay)} of it.`);
  const most = Math.max(0, ...ordered);
  if (ordered.length >= ODD.pastOrders && qty > ODD.mostEver * most) say("most", `The most you ever bought at once is ${n(most)}.`);
  const priced = bills.filter((b) => !b.credit && b.unitCents > 0), last = priced.at(-1), was = priced.findLast((b) => b.when < last?.when);
  if (costs && last && was && last.when >= plus(asOf, -ODD.roseWithin) && last.unitCents >= was.unitCents * (1 + ODD.rose)) {
    say("price", `Their price rose ${Math.round((last.unitCents / was.unitCents - 1) * 100)}% on the last bill, from ${usd(was.unitCents)} to ${usd(last.unitCents)}.`);
  }
  return out;
}

const grouped = (rows, key) => { const by = new Map(); for (const r of rows) { const k = key(r); if (k) (by.get(k) ?? by.set(k, []).get(k)).push(r); } return by; };
const oldestFirst = (xs) => [...xs].sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));

/** The orders made here for this week that still stand. */
function madeLately(setup, today) {
  const os = madeOrders(setup).filter((o) => !o.back && today && o.day <= today && dayNo(today) - dayNo(o.day) < SAME_WEEK), run = os.at(-1)?.run;
  const same = os.filter((o) => o.run === run);
  return same.length ? { run, many: same.length, day: same[0].day } : null;
}

/**
 * Orders of one item that should have come by now and are still counted as on their way, so a number that rests on one
 * says so: Today calls the same order one that never came. What is ordered does not change; the owner is told.
 */
function neverCame(s, whole, asOf) {
  const by = new Map();
  for (const t of s.suppliers) for (const o of t.open) {
    const usual = whole.get("supplier", o.supplier)?.lead_days;
    if (usual == null || !(o.qty > 0) || dayNo(asOf) - dayNo(o.ordered) - usual <= NEVER) continue;
    const k = word(o.code ?? o.what);
    (by.get(k) ?? by.set(k, []).get(k)).push({ supplier: o.supplier, po: o.po ?? null, qty: o.qty, day: o.ordered, made: Boolean(o.made) });
  }
  return (p) => (by.get(word(p.code)) ?? []).filter((o) => o.made || o.supplier === p.supplier);
}

export function buyingOf(inputs, { ont, whole = ont, today = null }) {
  const read = whole.read ?? inputs, asOf = whole.asOf;
  if (!asOf || !read.rows?.length) return null;
  const s = weekOf(read, { asOf, today }), key = (p) => ont.get("item", p.code)?._key ?? ont.get("item", p.what)?._key ?? null;
  const base = { asOf, counted: s.products.map((p) => p.countDay).filter(Boolean).sort().at(-1) ?? null, daysOld: s.daysOld, made: madeLately(inputs.setup, today) };
  const recent = s.products.filter((p) => p.unit === "units" && p.lastSold > plus(asOf, -RECENT));
  if (!base.counted) return known(inputs, read, ont, recent, base, key);
  const want = new Map();
  for (const p of s.products) if (p.orderQty > 0) { const k = key(p); if (k) want.set(k, p); }
  const r = orderRows(inputs, ont, { kind: "item", keys: [...want.keys()], qty: new Map([...want].map(([k, p]) => [k, p.orderQty])) });
  const bills = grouped(read.bills ?? [], (b) => word(b.code)), ordered = grouped(read.pos ?? [], (p) => word(p.code)), sold = grouped(s.rows, (x) => word(x.code ?? x.what));
  const never = neverCame(s, whole, asOf);
  let lines = 0, odd = 0;
  const suppliers = r.suppliers.map((g) => {
    const rows = g.rows.map((row) => {
      const p = want.get(row.key), k = word(p.code), past = ordered.get(k) ?? bills.get(k)?.filter((b) => !b.credit) ?? [];
      const why = oddOf(p, row.order_qty, { asOf, today: today ?? asOf, sales: sold.get(k), bills: oldestFirst(bills.get(k) ?? []), ordered: past.map((x) => x.qty).filter((q) => q > 0), costs: Boolean(ont.seat?.costs ?? true) });
      lines++; if (why.length) odd++;
      return { ...row, days_left: row.days_left ?? Math.round(p.coverDays), odd: why, late: never(p).filter((o) => !o.made) };
    });
    // the ones to look at first, then as orderRows had them: what runs out soonest
    return { ...g, arrives: plus(today ?? asOf, Math.ceil(want.get(g.rows[0].key).leadDays)), odd: rows.filter((x) => x.odd.length).length, rows: [...rows.filter((x) => x.odd.length), ...rows.filter((x) => !x.odd.length)] };
  });
  const late = s.products.filter((p) => p.reorder != null && !(p.orderQty > 0)).flatMap((p) => {
    const os = never(p), k = os.length ? key(p) : null;
    return k && p.onHand + p.onOrder - os.reduce((t, o) => t + o.qty, 0) <= p.reorder ? os.map(({ made: _m, ...o }) => ({ item: ont.get("item", k).item, key: k, ...o })) : [];
  });
  const waits = s.products.filter((p) => p.countDay && p.unit === "units" && p.perDay > 0 && p.reorder == null), noLead = new Map();
  for (const p of waits) if (p.supplier) noLead.set(p.supplier, (noLead.get(p.supplier) ?? 0) + 1);
  return { ...base, state: lines ? "orders" : "none", suppliers, lines, odd, none: r.none, noLead: [...noLead].map(([supplier, items]) => ({ supplier, items, key: ont.get("supplier", supplier)?._key ?? null })), uncounted: recent.filter((p) => !p.countDay).map((p) => p.what), late };
}

/** With no count: what each item sold since it was last bought, which is what most owners order from. */
function known(inputs, read, ont, recent, base, key) {
  const bills = grouped((read.bills ?? []).filter((b) => !b.credit && b.qty > 0), (b) => word(b.code)), at = new Map();
  for (const p of recent) {
    const last = oldestFirst(bills.get(word(p.code)) ?? []).at(-1), k = key(p);
    if (!last || !k) continue;
    const since = p.lastSold > last.when ? soldSince(read, p, last.when) : 0;
    if (since > 0) at.set(k, { last: last.when, last_qty: last.qty, since, a_week: p.perWeek });
  }
  const r = orderRows(inputs, ont, { kind: "item", keys: [...at.keys()] });
  const suppliers = r.suppliers.map((g) => ({ ...g, odd: 0, rows: g.rows.map((row) => ({ ...row, ...at.get(row.key), odd: [] })).sort((a, b) => b.since / b.a_week - a.since / a.a_week || a.item.localeCompare(b.item)) }));
  return { ...base, state: "count", suppliers, lines: suppliers.reduce((t, g) => t + g.rows.length, 0), odd: 0, none: r.none, noLead: [], uncounted: [], late: [] };
}
const soldSince = (read, p, day) => { const lines = new Set(p.lines); return read.rows.reduce((t, r) => t + (lines.has(r.line) && (r.code ?? r.what) === p.code && r.when > day ? r.qty ?? 0 : 0), 0); };
