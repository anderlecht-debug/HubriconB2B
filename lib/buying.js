/**
 * What to order this week (docs/build/DOCUMENTS.md, "This week's orders"): every supplier's order worked out from what
 * sells, what is on hand, what is on order and how long each supplier takes, with only the odd lines pointed at. The
 * quantities are lib/stock.js's, read for an owner who orders once a week (THIS_WEEK); the rows, prices and what is
 * already on its way are lib/paperwork.js's, and making the orders stays there. Drawn by lib/buying_card.js on Today and
 * lib/owner_paperwork.js where they are looked over.
 *
 *   buyingOf(inputs, { ont, whole, today })   ->
 *     { state, asOf, counted, daysOld, suppliers, lines, odd, none, noLead, unkept, uncounted, unread, ask, late, out, adrift, watch, unmatched, ahead, lagging, guessed, lasts, made }
 *       state      "orders" something to order; "none" nothing this week; "count" no stock count yet, so the rows say what
 *                  is known without one: what each item sold since it was last bought
 *       suppliers  orderRows' own, each row with check: { id, says, look } or null, the one thing that puts its number in
 *                  doubt, and facts: [{ id, says }], the rows to check first. odd counts the rows to check, and
 *                  short the rows that run out before an order made today arrives. unnamed: no bill or order names it
 *       noLead     suppliers of counted items whose days to arrive nobody has said: nothing can be worked out for them
 *       uncounted  items sold in the last 4 weeks that a count leaves out
 *       unread     counted items whose sales give no quantity: nothing can be worked out for them
 *                  A row whose amount rests on something nobody has said has order_qty null and missing: { id, says, look },
 *                  the one thing to say first: how many are in one of theirs ("unit"), what the count is in ("shelf_unit") or what
 *                  is on its way ("way"). It counts under waiting, never under lines, and nothing is ordered of it until it is said
 *       ask        the same rows on their own, by name, with those that can go on no order: [{ item, key, supplier, id, says }]
 *       unkept     suppliers no order is on file for; untold, those of them whose bills nobody has said come how late
 *       late       items not ordered only because an overdue order is still counted: [{ item, key, supplier, po, qty, day,
 *                  again }], again: how many to order without it. A row ordered this week that counts one carries its own, as late
 *       out        items not ordered that will be out before next week's order arrives: [{ item, key, on, left, due, unless, check }], on: the
 *                  day; due: when what is on its way arrives, or null
 *       adrift     counted and running low, or in doubt, and on no bill or invoice, so no order can name them: [{ item, says }]
 *       watch      items not ordered only as long as a guess holds (a doubt of lib/stock.js): [{ item, key, says }]
 *       unmatched  order lines still to come that name nothing sold, counted or billed: [{ supplier, po, what, qty, day }]
 *       ahead      lines dated after today, which count for nothing (lib/came.js)
 *       season     what the numbers leave out of the season: { from, items, ahead }. from: the first day of a file too short to
 *                  show one; items: [{ item, key, more }] that sold differently in these weeks last year and say so nowhere else;
 *                  ahead: [{ item, key, times, soon }] that sold several times more last year than now, in the days an order
 *                  lasts (soon) or the weeks after it
 *       other      true where something is made of a material bought in another unit than it is used in
 *       lagging    suppliers whose bills come nobody knows how long after the goods, with something here that turns on it
 *       guessed    suppliers no order is on file for, with too few bills to say how often they are ordered from: [{ supplier,
 *                  days }], days: when the next order to them is taken to be. Said once, above the orders
 *       lasts      true only where every counted item is known to last until next week's order would arrive, and the crude
 *                  sum of lib/crude.js, which shares nothing with the numbers here, says so too
 *       made       the orders made here in the last week: { run, many, day }, or null
 *       bare       true where no amounts are given (lib/order_amounts.js): every low item is a row with order_qty null
 *   workedFor(b)                              Map of item key to how many this week's orders say, to be set beside what was pressed
 *   weekOf(read, { asOf, today })             the stock reading for an owner who orders today and next in a week
 *   lineOf(p, qty, ctx)                       -> { check, facts } of one line; most have neither
 *
 * ont is the map as this person may see it and whole the business's own: a price is spoken of only where they see costs.
 * Pure: no clock, no storage, no network.
 */
import { dayNo } from "./firstrun.js";
import { dayShort } from "./rule_book.js";
import { nameSaid } from "./notes.js";
import { countSaid, madeOrders } from "./made_orders.js";
import { AMOUNTS } from "./order_amounts.js";
import { orderRows } from "./paperwork.js";
import { boxesSaid } from "./units.js";
import { MUCH, NEVER, OLD_DAYS, RULES, SEASON_DAYS, stockOf } from "./stock.js";
import { cameOf } from "./came.js";
import { centsEach, priceSaid, roundedAway } from "./unit_cost.js";

/**
 * What a line says beside its number, each a fixed rule set before any bench was run on it: a line nobody needs to look
 * at says nothing. What puts the number itself in doubt is lib/stock.js's. A change is logged in docs/history/DECISIONS.md.
 */
export const ODD = {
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
export { OLD_DAYS };
/** Fewer days than this between their bills say nothing of how often they are ordered from. */
const OFTEN = 3;
/** An order naming nothing here is worth saying for half a year. */
const LATELY = 183;
const n = (x) => Math.round(x).toLocaleString("en-US");
const plus = (day, d) => new Date(Date.parse(`${day}T00:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
const weeks = (days) => { const w = Math.round(days / 7); return `${n(w)} week${w === 1 ? "" : "s"}`; };
/** A supplier as a sentence says it, the way the gaps on Today name them. */
export const supplierSaid = nameSaid;
const word = (x) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const usd = (cents) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * The files end some days before the day the orders are looked over, and what sold since is not in them. So the order has
 * to last from the files' last day, through today and the week to the next look, until what is ordered then arrives.
 * A supplier ordered from in the last few days has had its order for the week: until the next one, only what cannot wait
 * for it is said, or the same items would come back every morning a few at a time.
 */
export function weekOf(read, { asOf, today = null }) {
  const now = today && today > asOf ? today : asOf, came = cameOf(read, asOf, now);
  const had = new Set((came.pos ?? []).filter((p) => !p.canceled && p.ordered <= now && dayNo(now) - dayNo(p.ordered) < SAME_WEEK).map((p) => p.by));
  return { ...stockOf(read, { asOf, now, lookDays: (supplier) => (had.has(supplier) ? 0 : RULES.THIS_WEEK.lookDays) }), daysOld: Math.max(0, dayNo(now) - dayNo(asOf)) };
}

/** A check as this person may read it: what costs and prices say of it only where they see both. */
export const checkFor = (d, costs = true) => (d ? { id: d.id, says: costs ? d.says : d.plain ?? d.says, look: costs ? d.look : d.plainLook ?? d.look, ...(d.box ? { box: true } : {}), ...(d.supplier ? { supplier: d.supplier } : {}) } : null);

/** What is on its way of an item, soonest first, one far overdue left out. */
const coming = (p) => (p.open ?? []).filter((o) => !o.late && o.qty > 0).map((o) => o.due).sort();
/** Goods billed sooner than the supplier usually brings them: the shelf may hold them, or still wait for them. */
const unlessHere = (u) => (u ? `, unless ${u.po ?? "the order"}, billed ${dayShort(u.day)}, is here already` : "");

/**
 * One line of the orders: { check, facts, working }. check: the one thing that puts its number in doubt, { id, says, look }, or
 * null for most; facts: [{ id, says }], what is worth knowing about it that leaves the number right; working: how the number
 * came about, a sentence each, which every line has. What the files leave open that could move it a little is the last of
 * them, and is no mark on the line (the row keeps it as open, { id, says, look }). p: the product as
 * lib/stock.js reads it; qty: how many it says to order; sales, bills: this item's lines, oldest first.
 */
export function lineOf(p, qty, { asOf, today = asOf, sales = [], bills = [], ordered = [], costs = true, words = costs, boxPrice = null }) {
  const facts = [], say = (id, says) => facts.push({ id, says }), arrives = plus(today, Math.ceil(p.leadDays)), dry = p.dry ?? p.runsOut;
  let check = checkFor(p.check, words);
  if (dry < arrives) {
    // what is already on its way counts only where it comes in time
    const next = coming(p)[0], after = !next || next >= arrives ? "" : next <= today ? ` What is on its way was due ${dayShort(next)}.` : next > dry ? ` What is on its way is due around ${dayShort(next)}.` : "", u = unlessHere(p.unless);
    say("late", `${p.onHand < 1 ? `None left${u}.` : dry <= today ? `Probably none left by now${u}.` : `Out around ${dayShort(dry)}${u}.`}${after} An order today arrives around ${dayShort(arrives)}.`);
  }
  const span = (RULES.PRODUCT_TREND.recentWeeks + RULES.PRODUCT_TREND.beforeWeeks) * 7, from = plus(asOf, 1 - span), by = new Map();
  for (const r of sales) if (r.when >= from && r.when <= asOf && r.qty > 0) { const k = r.invoice ?? r.line, x = by.get(k) ?? { qty: 0, who: r.who, when: r.when, used: r.used }; x.qty += r.qty; by.set(k, x); }
  const all = [...by.values()], total = all.reduce((t, x) => t + x.qty, 0), big = all.reduce((m, x) => (x.qty > (m?.qty ?? 0) ? x : m), null);
  // without that sale the order would be smaller by about its share of what it lasts for. Said where that is a quarter of it, and a case
  const fewer = () => { const need = (p.need ?? qty) - (big.qty / total) * (p.upTo ?? qty), pack = p.casePack > 1 ? p.casePack : 1; return qty - (need > 0 ? Math.max(Math.ceil(need / pack - 1e-9) * pack, p.minOrder ?? 0) : 0) >= Math.max(pack, MUCH * qty); };
  if (all.length > 1 && big.qty >= ODD.oneSaleShare * total && fewer() && !((p.moves ?? 0) > Math.min(qty, (big.qty / total) * p.upTo))) {
    check = { id: "one_sale", says: big.used ? `One sale to ${big.who} on ${dayShort(big.when)} used ${n(big.qty)}, most of what went out.` : `One sale of ${n(big.qty)} to ${big.who} on ${dayShort(big.when)} is most of what it sold.`, look: "Order fewer if it won't come again." };
  }
  for (const x of p.fixed ?? []) say("twice", x);
  if (p.box) say("box", `${boxesSaid(qty, p.box).replace(/^./, (m) => m.toUpperCase())}${costs && boxPrice > 0 ? ` at ${priceSaid(boxPrice)} a ${p.box.word}` : ""}.`);
  if (p.need > 0 && qty >= 2 * p.need && qty / p.perDay >= ODD.minimumDays) say("minimum", `${n(p.need)} would do. ${p.minOrder >= qty ? "Their smallest order" : "Their pack"} makes it ${n(qty)}, about ${weeks(qty / p.perDay)} of it.`);
  // the last guard, where another doubt has the line already
  if (p.over && check?.id !== "over") say("most", words ? p.over.says : p.over.plain);
  const most = Math.max(0, ...ordered);
  if (!p.over && ordered.length >= ODD.pastOrders && qty > ODD.mostEver * most) say("most", `The most you ever bought at once is ${n(most)}.`);
  const priced = bills.filter((b) => !b.credit && centsEach(b) > 0), last = priced.at(-1), was = priced.findLast((b) => b.when < last?.when);
  if (costs && last && was && last.when >= plus(asOf, -ODD.roseWithin) && !roundedAway(last) && !roundedAway(was) && centsEach(last) >= centsEach(was) * (1 + ODD.rose)) {
    say("price", `Their price rose ${Math.round((centsEach(last) / centsEach(was) - 1) * 100)}% on the last bill, from ${priceSaid(centsEach(was) / 100)} to ${priceSaid(centsEach(last) / 100)}.`);
  }
  return { check, facts, working: qty > 0 ? workingOf(p, qty, check ? null : checkFor(p.about, words)) : [] };
}
/** How a number was come to, in the order it is worked out. No cost and no price is in it. */
function workingOf(p, qty, about) {
  const week = p.perWeek < 10 ? Math.round(p.perWeek * 10) / 10 : Math.round(p.perWeek), one = (k) => (k === 1 ? "is" : "are"), on = Math.round(p.onOrder), adds = Math.round(p.onHand) + on + p.need;
  return [`Sells about ${week.toLocaleString("en-US")} a week.`, `${n(p.onHand)} ${one(Math.round(p.onHand))} on hand and ${n(on)} on order.`,
    `An order made today has to last about ${n(p.spanDays)} days, until the one after it comes. That takes ${n(p.need > 0 && Math.abs(adds - p.upTo) < 2 ? adds : p.upTo)}, with some to spare for a busy week or a late delivery.`,
    ...(p.need > 0 ? [`So ${n(p.need)} ${one(p.need)} needed${qty > p.need ? `, and whole boxes or their smallest order make it ${n(qty)}` : ""}.`] : []), ...(about ? [`${about.says} ${about.look}`] : [])];
}

/**
 * One line whose amount waits for something nobody has said (lib/stock.js FIRST): the box is empty, what is missing is said,
 * and nothing is said of the shelf, or of when it runs out, where the shelf itself is what is not known.
 */
function waitsFor(p, row, { asOf, today, words }) {
  const { id, says, look, ...rest } = checkFor(p.check, words), shelf = !["unit", "shelf_unit", "count", "blank", "unbilled"].includes(id);
  const { facts } = shelf ? lineOf({ ...p, check: null, about: null, fixed: [], over: null, box: null, need: null }, 0, { asOf, today, words }) : { facts: [] };
  // what one costs is not known either where how many come in one is not
  return { ...row, ...(id === "unit" ? { each: null } : {}), order_qty: null, missing: { id, says, look, ...rest }, on_hand: shelf ? Math.round(p.onHand) : null, on_order: p.unsaid || id === "open" ? null : Math.round(p.onOrder * 1e3) / 1e3, days_left: shelf ? Math.round(p.daysLeft ?? p.coverDays) : null, check: null, working: [], facts, runs: facts.some((f) => f.id === "late"), late: shelf ? never(p).filter((o) => !o.made) : [], given: [] };
}

/** One line where no amounts are given: when it is out, and what can't be told of it. */
function listedOf(p, { today, words }) {
  const { facts } = lineOf({ ...p, check: null, about: null, fixed: [], over: null, unsaid: null, box: null, need: null, perDay: p.perDay }, 0, { asOf: today, today, words }), c = p.check?.blank ? checkFor(p.check, words) : null;
  return { check: null, working: [], facts: c ? [...facts, { id: "unknown", says: `${c.says} ${c.look}` }] : facts };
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
 * says so. Today calls one never come only with enough orders marked in to judge it (lib/flow.js); this needs only the
 * supplier's usual, since the number rests on it either way. What is ordered does not change; the owner is told.
 */
const never = (p) => (p.open ?? []).filter((o) => o.late && o.qty > 0);

export function buyingOf(inputs, { ont, whole = ont, today = null }) {
  const read = ont.read ?? whole.read ?? inputs, asOf = whole.asOf;
  if (!asOf || !read.rows?.length) return null;
  const s = weekOf(read, { asOf, today }), key = (p) => ont.get("item", p.code)?._key ?? ont.get("item", p.what)?._key ?? null;
  // named by name: the products come by what they bring in, which may be hidden from who reads this
  const byName = (xs) => xs.sort((a, b) => (a.item < b.item ? -1 : a.item > b.item ? 1 : 0));
  const said = countSaid(inputs.setup), base = { asOf, ...(AMOUNTS.on ? {} : { bare: true }), ...(said ? { count_said: { day: said.day, in: said.in } } : {}), counted: s.products.map((p) => p.countDay).filter(Boolean).sort().at(-1) ?? null, daysOld: s.daysOld, made: madeLately(inputs.setup, today),
    // lines on the count, where none of them names anything sold
    sheet: s.came.sheet?.length ?? 0,
    unmatched: s.came.unmatched.filter((p) => dayNo(s.now) - dayNo(p.ordered) <= LATELY).map((p) => ({ supplier: p.supplier, by: p.by ?? p.supplier, po: p.po ?? null, what: p.what || p.code || "", qty: p.to_come ?? p.qty ?? null, day: p.ordered })), ahead: s.came.ahead };
  const recent = s.products.filter((p) => p.unit === "units" && p.lastSold > plus(asOf, -RECENT));
  if (!base.counted) return known(inputs, s, ont, recent, base, key);
  // the newest sales are too old to order from: what looked low stays in view, and no number stands beside it
  // and with no amounts given at all (lib/order_amounts.js) everything low stands there the same, but one whose unit nobody has said may not be low
  const stale = s.daysOld > OLD_DAYS, bare = !stale && !AMOUNTS.on, want = new Map();
  const lacks = (p) => !stale && !bare && p.low && p.check?.blank;
  for (const p of s.products) if (stale ? p.low : bare ? p.low && !p.check?.first : p.orderQty > 0 || lacks(p)) { const k = key(p); if (k) want.set(k, p); }
  const r = orderRows(inputs, ont, { kind: "item", keys: [...want.keys()], qty: new Map(stale || bare ? [] : [...want].map(([k, p]) => [k, p.orderQty ?? 0])) });
  const costs = Boolean(ont.seat?.costs ?? true), words = costs && Boolean(ont.seat?.prices ?? true), bills = grouped(s.came.bills ?? [], (b) => word(b.item ?? b.code)), ordered = grouped((s.came.pos ?? []).filter((p) => !p.rest && !p.canceled), (p) => word(p.item ?? p.code)), sold = grouped(s.rows, (x) => word(x.code ?? x.what));
  let lines = 0, waiting = 0, odd = 0, short = 0;
  const suppliers = r.suppliers.map((g) => {
    const rows = g.rows.map((row) => {
      if (stale) { const p = want.get(row.key), day = p.countDay > asOf ? p.countDay : asOf, then = p.onHand - (s.came.in.get(p.code) ?? []).reduce((t, a) => t + (a.day > day ? a.qty : 0), 0); lines++; return { ...row, on_hand: null, on_order: null, days_left: null, order_qty: null, had: then < 0 ? null : { qty: Math.round(then), day }, check: null, working: [], facts: [], runs: false, late: never(p).filter((o) => !o.made) }; }
      const p = want.get(row.key), k = word(p.code), past = ordered.get(k) ?? bills.get(k)?.filter((b) => !b.credit) ?? [];
      if (lacks(p)) { waiting++; const r = waitsFor(p, row, { asOf, today: today ?? asOf, words }); if (r.runs) short++; return r; }
      const { check, facts, working } = bare ? listedOf(p, { today: today ?? asOf, words }) : lineOf(p, row.order_qty, { asOf, today: today ?? asOf, sales: sold.get(k), bills: oldestFirst(bills.get(k) ?? []), ordered: past.map((x) => x.asked ?? x.qty).filter((q) => q > 0), costs, words, boxPrice: row.box?.each ?? null });
      const runs = facts.some((f) => f.id === "late");
      lines++; if (check) odd++; if (runs) short++;
      return { ...row, ...(p.unnamed ? { unnamed: true } : {}), ...(p.lag ? { lag: p.lag } : {}), ...(p.gaps < OFTEN && s.came.unkept?.has(p.supplier) ? { often: { supplier: p.supplier, days: Math.max(1, Math.round(p.reviewDays)) } } : {}), on_hand: Math.round(p.onHand), on_order: p.unsaid ? null : Math.round(p.onOrder * 1e3) / 1e3, days_left: Math.round(p.daysLeft ?? p.coverDays), check, facts, working, open: check ? null : checkFor(p.about, words), runs, late: check?.id === "overdue" ? [] : never(p).filter((o) => !o.made), given: (p.open ?? []).filter((o) => o.told && !o.late).map((o) => ({ po: o.po, qty: o.qty, day: o.due })) };
    });
    // the ones to look at first, then as orderRows had them: what runs out soonest
    const way = s.came.coming?.get(want.get(g.rows[0].key).supplier) ?? null;
    const open = rows.map((x) => want.get(x.key).unsaid).find(Boolean), wayOf = (w) => ({ day: w.day, lines: w.lines.map((l) => ({ item: l.what, qty: l.qty })) });
    return { ...g, ...(stale || bare && !way ? {} : { on_way: way ? wayOf(way) : open ? "ask" : null, ...((way || open) && s.came.partly?.has(want.get(g.rows[0].key).supplier) ? { partly: true } : {}), ...(!way && open?.was ? { was: wayOf(open.was) } : {}) }), arrives: plus(today ?? asOf, Math.ceil(want.get(g.rows[0].key).leadDays)), odd: rows.filter((x) => x.check).length, waiting: rows.filter((x) => x.missing).length, short: rows.filter((x) => x.runs).length, rows: [...rows.filter((x) => x.check), ...rows.filter((x) => !x.check && !x.missing), ...rows.filter((x) => x.missing)] };
  });
  // counted and used, and never bought or sold in the files: it runs out like anything else, and no order here can name it
  const adrift = byName((stale ? [] : s.products).filter((p) => p.countDay && p.unit === "units" && p.perDay > 0 && (p.reorder == null || p.low || p.check) && !key(p)).map((p) => ({ item: p.what, supplier: p.supplier ?? null,
    says: `${p.what}: ${p.onHand < 1 ? "none left" : `${n(p.onHand)} left`}, and no bill or invoice of yours names it, so it can't go on an order here.${p.check ? ` ${checkFor(p.check, words).says} ${checkFor(p.check, words).look}` : ""}${p.orderQty > 0 ? ` About ${n(p.orderQty)} would do${p.supplier ? `, from ${supplierSaid(p.supplier)}` : ""}.` : ""}${p.supplier ? "" : " No supplier is on file for it."} Send a bill for it and it is ordered with the rest.` })));
  const now = today && today > asOf ? today : asOf, left = s.products.filter((p) => p.reorder != null && !want.has(key(p))), named = (p) => { const k = key(p); return k ? { item: ont.get("item", k).item, key: k } : null; };
  const saidOf = (d) => { const c = checkFor(d, words); return { says: `${c.says} ${c.look}`, why: c.says, ...(c.supplier ? { by: c.supplier } : {}), ...(d.told ? { told: d.told } : {}), ...(d.id === "unit" ? { who: d.plainLook } : {}) }; };
  // low, and what the number needs is not in the files: no number is given, and what is missing is said
  const ask = s.products.filter((p) => p.reorder != null && p.check?.blank && (lacks(p) || !want.has(key(p)))).flatMap((p) => { const k = named(p); return k ? [{ ...k, supplier: p.supplier, id: p.check.id, ...(p.check.count ? { count: p.check.count } : {}), ...saidOf(p.check) }] : []; }), asked = new Set(ask.map((x) => x.key));
  const late = left.flatMap((p) => {
    const os = never(p), k = os.length ? named(p) : null;
    return k && !asked.has(k.key) && p.perDay > 0 && p.onHand + p.onOrder - os.reduce((t, o) => t + o.qty, 0) <= p.reorder ? os.map(({ made: _m, late: _l, due: _d, ...o }) => ({ ...k, ...o, again: p.again })) : [];
  });
  // an item is named once: an order to ask after says most, then running out, then a number in doubt
  byName(ask); byName(late);
  const told = new Set([...asked, ...late.map((x) => x.key)]);
  // not ordered, and still out before an order made at the next look would arrive
  const out = (stale ? [] : left).flatMap((p) => {
    const k = p.perDay > 0 && p.dry < plus(now, RULES.THIS_WEEK.lookDays + Math.ceil(p.leadDays)) ? named(p) : null, due = coming(p);
    return k && !told.has(k.key) ? [{ ...k, on: p.dry, left: p.dry > now, unless: p.unless, due: due.find((d) => d <= now || d >= p.dry) ?? null, today: now, check: checkFor(p.check, words) }] : [];
  });
  byName(out).sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0));
  for (const x of out) told.add(x.key);
  const watch = (stale ? [] : left).flatMap((p) => { const k = p.check ? named(p) : null; return k && !told.has(k.key) ? [{ ...k, supplier: p.supplier, id: p.check.id, ...saidOf(p.check) }] : []; });
  byName(watch);
  // a season the numbers leave out: too short a file to see one, or what last year's same weeks say where no line says it
  // nothing says what came from a supplier and is not billed yet, where no order to them is on file
  const kept = new Set((s.came.pos ?? []).map((p) => p.by)), unkept = [...new Set(s.products.filter((p) => p.reorder != null && p.perDay > 0 && p.supplier && (!kept.has(p.supplier) || s.came.unkept?.has(p.supplier))).map((p) => p.supplier))].sort();
  // whose bills may come late, asked once a supplier: what a line, an item left off or a question says of it
  const lagging = [...new Set([...suppliers.flatMap((g) => g.rows.flatMap((x) => (x.lag ? [{ id: "bill_days", by: x.lag }] : []))), ...(stale ? [] : left).flatMap((p) => (p.lag ? [{ id: "bill_days", by: p.lag }] : [])), ...ask, ...out.map((x) => x.check), ...watch].flatMap((x) => (x?.id === "bill_days" ? [x.by ?? x.supplier] : [])).filter(Boolean))].sort();
  const about = suppliers.reduce((t, g) => t + g.rows.filter((x) => x.open).length, 0);
  // no orders of theirs on file, and too few bills to say how often they are ordered from: what an order has to last is a guess
  const guessed = bare ? [] : [...new Map(suppliers.flatMap((g) => g.rows.flatMap((x) => (x.often ? [[x.often.supplier, x.often]] : [])))).values()].sort((a, b) => a.supplier.localeCompare(b.supplier));
  const start = read.rows.reduce((m, x) => (x.when && (!m || x.when < m) ? x.when : m), ""), seasonal = (p) => p.season?.matters || [p.check, p.about].some((d) => d?.id === "season");
  const ahead = stale ? [] : byName(s.products.filter((p) => p.coming && p.reorder != null && !seasonal(p)).flatMap((p) => { const k = named(p); return k ? [{ ...k, times: p.coming.times, soon: p.coming.soon }] : []; }));
  const season = dayNo(asOf) - dayNo(start) + 1 < SEASON_DAYS ? { from: start, items: [], ahead: [] }
    : { from: null, ahead, items: byName(s.products.filter((p) => p.season?.matters && p.reorder != null && p.check?.id !== "season").flatMap((p) => { const k = named(p); return k ? [{ ...k, more: p.season.more }] : []; })) };
  const waits = s.products.filter((p) => p.countDay && p.unit === "units" && p.perDay > 0 && p.reorder == null), noLead = new Map();
  for (const p of waits) if (p.supplier) noLead.set(p.supplier, (noLead.get(p.supplier) ?? 0) + 1);
  const none = [...r.none, ...waits.filter((p) => !p.supplier).map(named).filter((x) => x && !r.none.some((y) => y.key === x.key))], unread = s.products.filter((p) => p.countDay && p.unit !== "units").map((p) => p.what).sort();
  // an order that names nothing known can only make an order smaller, and a line dated wrong only touches its own item: each is said where it could
  const from = new Set(s.products.filter((p) => p.low).map((p) => p.supplier)), fine = new Set(s.products.filter((p) => p.reorder != null && !p.misdated).map((p) => p.code));
  base.unmatched = base.unmatched.filter((x) => from.has(x.by)); base.ahead = base.ahead.filter((x) => !fine.has(x.item));
  // what is not ordered only because more of it is on its way
  const used = new Set(s.rows.flatMap((r) => (r.used ? [r.code] : []))), relies = left.some((p) => p.onOrder > 0 && p.onHand <= p.reorder), lasts = !lines && !waiting && !none.length && !adrift.length && !noLead.size && !unread.length && !ask.length && !late.length && !out.length && !watch.length && !lagging.length && !base.unmatched.length && !season.items.length && !ahead.some((x) => x.soon) && s.daysOld <= OLD_DAYS && left.every((p) => p.agrees);
  const slight = [...want.values()].filter((p) => p.slight).length, unsaid = unkept.filter((who) => !s.came.coming?.has(who));
  if (bare) Object.assign(season, { from: null, items: [], ahead: [] });
  return { ...base, state: stale ? "old" : lines || waiting ? "orders" : "none", waiting, unkept, unsaid, slight, untold: unkept.filter((who) => s.came.lagOf?.(who) == null), lagging, guessed, on_way: stale ? [] : [...(s.came.coming ?? [])].filter(([who]) => !suppliers.some((g) => g.rows.some((x) => want.get(x.key).supplier === who))).map(([supplier, c]) => ({ supplier, ...(s.came.partly?.has(supplier) ? { partly: true } : {}), day: c.day, lines: c.lines.map((l) => ({ item: l.what, qty: l.qty })) })), about, worked: s.came.filled ?? 0, suppliers, lines, odd, short, none, noLead: [...noLead].map(([supplier, items]) => ({ supplier, items, key: ont.get("supplier", supplier)?._key ?? null })), uncounted: recent.filter((p) => !p.countDay).map((p) => p.what).sort(), unread, ask, late, out, adrift, watch, season, lasts, relies, other: s.products.some((p) => used.has(p.code) && (s.came.per?.has(p.code) || s.came.asks?.has(p.code) || (s.came.bills ?? []).some((b) => b.item === p.code && b.per > 0 && b.per !== 1))) };
}
/** How many of each item this week's orders say now. */
export const workedFor = (b) => new Map((b?.suppliers ?? []).flatMap((g) => g.rows.map((r) => [r.key, r.order_qty])));

/** With no count: what each item sold since it was last bought, which is what most owners order from. */
function known(inputs, s, ont, recent, base, key) {
  const bills = grouped((s.came.bills ?? []).filter((b) => !b.credit && b.qty > 0), (b) => word(b.item ?? b.code)), at = new Map();
  for (const p of recent) {
    const last = oldestFirst(bills.get(word(p.code)) ?? []).at(-1), k = key(p);
    if (!last || !k) continue;
    const since = p.lastSold > last.when ? soldSince(s.rows, p, last.when) : 0;
    if (since > 0) at.set(k, { last: last.when, last_qty: last.qty, since, a_week: p.perWeek });
  }
  const r = orderRows(inputs, ont, { kind: "item", keys: [...at.keys()] });
  const suppliers = r.suppliers.map((g) => ({ ...g, odd: 0, short: 0, rows: g.rows.map((row) => ({ ...row, ...at.get(row.key), check: null, facts: [] })).sort((a, b) => b.since / b.a_week - a.since / a.a_week || a.item.localeCompare(b.item)) }));
  return { ...base, state: "count", suppliers, lines: suppliers.reduce((t, g) => t + g.rows.length, 0), odd: 0, short: 0, none: r.none, noLead: [], uncounted: [], unread: [], ask: [], late: [], out: [], adrift: [], watch: [], guessed: [], lagging: [], season: { from: null, items: [], ahead: [] }, lasts: false };
}
const soldSince = (rows, p, day) => { const lines = new Set(p.lines); return rows.reduce((t, r) => t + (lines.has(r.line) && (r.code ?? r.what) === p.code && r.when > day ? r.qty ?? 0 : 0), 0); };
