/**
 * Lines in the owner's files that are odd for the customer, item or supplier they belong to (docs/build/ONTOLOGY.md, "Worth
 * a look"): a price with a slipped decimal, a quantity with a zero too many, a bill entered twice, a line whose
 * quantity times its price is not its amount. Read each time from the files, shown on the map and on the thing's page.
 *
 *   oddOf(ont, { thing, key })    the odd lines of the last 4 weeks, the most money first; for one thing, or all
 *   oddSaid(r)                    one of them in plain sentences: what is on the line, and what it is set against
 *   oddRows(ont, of, { href, right })          each still to look at, as a row: Today's card (lib/owner_first.js) and the one below
 *   oddCard(ont, of, { href, right, may })    the card, or "" when there is nothing odd
 *   oddPrices(ont, { right })                 the lines whose price is not one to go by, by line: { [line's key]: odd line }
 *   repeatsIn(rows, thing, { since, until, right })   the lines of invoices or bills there a second time, for what is counted (lib/came.js)
 *   rightAnswer(ont, setup, asked)            the owner's "this is right" on one of them, kept in setup.right, or taken back
 *
 * A line is set only against lines dated before it: the same customer (or supplier) and item where there are three or
 * more, else what others paid for that item. A price is odd when it is a quarter or more off and well past how much that
 * price moves; a quantity when it is five times or a fifth. A price that others moved to as well, a rise that moved
 * several prices by one ratio, a quantity price, a discount of a whole percent and a standing order are how a business
 * runs, not slips. Free lines and credits are left alone. It never says a line is wrong: it says what it is set against, and the
 * owner looks. The rules are measured on planted mistakes by scripts/trial/odd_bench.mjs.
 *
 * One the owner says is right is not shown again. It is known by what is on it, so a line changed since is a new one.
 *
 * Pure: no clock, no storage, no network.
 */
import { dayShort } from "./day_said.js";
import { fold } from "./trade_words.js";
import { sha256 } from "./sha256.js";

export const T = { days: 28, own: 3, all: 6, recent: 12, price: Math.log(1.25), priceAll: Math.log(1.6), qty: Math.log(5), units: Math.log(3), spreads: 4, level: 0.05, movers: 2, loose: 0.35, slip: Math.log(3), adds: 0.9, back: 10, sooner: 0.5, restock: 0.9, gaps: 3, standing: 3, often: 2 };

const DAY = 86400000;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const middle = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
/**
 * How far a value sits from the middle of those before it, on a log scale, and how far they usually sit from it. The
 * farthest one is left out of that, so an earlier slip never makes the next one look ordinary.
 */
function off(x, before) {
  const logs = before.map(Math.log), m = middle(logs), far = logs.map((l) => Math.abs(l - m)).sort((a, b) => a - b).slice(0, logs.length > 4 ? -Math.max(1, Math.floor(logs.length / 10)) : undefined);
  return { by: Math.log(x) - m, usual: Math.sqrt(far.reduce((s, d) => s + d * d, 0) / far.length), mid: Math.exp(m) };
}
const same = (a, b) => Math.abs(Math.log(a / b)) <= T.level;

const FILES = {
  order_line: { who: "customer", by: (l) => l.account, link: "line_item", unit: (l) => l.unit_price_usd, no: (l) => l.order },
  supplier_bill: { who: "supplier", by: (l) => l.supplier, link: "bill_item", unit: (l) => l.unit_cost_usd, no: (l) => l.bill },
};

const kept = new WeakMap();
function all(ont) {
  if (kept.has(ont)) return kept.get(ont);
  const out = Object.keys(FILES).flatMap((kind) => ofFile(ont, kind));
  out.sort((a, b) => Math.abs(b.worth ?? 0) - Math.abs(a.worth ?? 0) || (a.date < b.date ? 1 : a.date > b.date ? -1 : a.key < b.key ? -1 : 1));
  kept.set(ont, out);
  return out;
}

/** The odd lines of one file's last `back` days, each judged by what stood within 4 weeks of it. */
function ofFile(ont, kind, back = T.days) {
  const f = FILES[kind], lines = [], credits = new Map();
  for (const l of [...ont.things(kind), ...ont.back(kind)]) {
    const day = dayNo(l.date), it = ont.linked(l, f.link)[0], who = ont.same(f.who, f.by(l)), amount = l.amount_usd;
    if (!Number.isFinite(day)) continue;
    if (l.credit || amount < 0) { const k = `${who}\u0000${f.no(l) ?? day}`, c = credits.get(k) ?? credits.set(k, { who, day, sum: 0 }).get(k); c.sum += Math.abs(amount ?? 0); }
    if (l.credit) continue;
    const qty = l.qty > 0 ? l.qty : null, unit = f.unit(l);
    // rides: freight, a fee or money off (lib/orders.js). It has no usual price, and can still be there twice
    lines.push({ l, day, who, rides: l._is != null, no: f.no(l) ?? null, item: it?._key ?? null, title: it?._title ?? l.item, qty, unit, amount,
      each: qty && amount > 0 ? amount / qty : null, sums: qty && amount > 0 && unit > 0 ? addsUp(qty, unit, amount) : null });
  }
  if (!lines.length) return [];
  // one day's lines in an order of their own, so the same file sent in another order says the same
  for (const x of lines) x.tie = `${x.no}\u0000${x.who}\u0000${x.item ?? x.title}\u0000${x.qty}\u0000${x.amount}`;
  lines.sort((a, b) => a.day - b.day || (a.tie < b.tie ? -1 : a.tie > b.tie ? 1 : 0));
  const end = lines.at(-1).day, since = end - T.days + 1, first = end - back + 1;
  // a file whose earlier lines often don't multiply out carries discounts or tax: that is how it is, not a slip. The same
  // goes for one customer or supplier whose earlier lines have done it
  let summed = 0, added = 0;
  const loose = new Set();
  const own = new Map(), any = new Map(), found = [];
  const push = (m, k, x) => { const a = m.get(k); if (a) a.push(x); else m.set(k, [x]); };
  const made = (x, what, more) => ({ what, thing: kind, key: x.l._key, date: x.l.date, who: x.who, name: f.by(x.l), of: f.who, item: x.item, title: x.title, qty: x.qty, each: x.each, unit: x.unit, amount: x.amount, no: x.no, ...more });
  const lately = new Map();
  for (const x of lines) if (x.day > first - T.days && x.item != null && x.each) push(lately, x.item, x);
  // the lines of one day are set against the days before it, never against each other
  for (let i = 0; i < lines.length;) {
    let j = i;
    while (j < lines.length && lines[j].day === lines[i].day) j += 1;
    if (lines[i].day >= first) for (const x of lines.slice(i, j)) { const r = x.item == null || x.rides ? null : look(x); if (r) found.push(r); }
    for (const x of lines.slice(i, j)) if (x.item != null && x.each) { push(own, `${x.who}\u0000${x.item}`, x); push(any, x.item, x); }
    if (lines[i].day < since) for (const x of lines.slice(i, j)) if (x.sums != null) { summed += 1; if (x.sums) added += 1; else loose.add(x.who); }
    i = j;
  }

  // the last 4 weeks are read together; an older line with the 4 weeks either side of it
  function near4(x, day) { return x.day >= since ? day >= since : Math.abs(day - x.day) < T.days; }
  function look(x) {
    if (x.sums === false && summed >= T.own && added >= T.adds * summed && !loose.has(x.who)) return made(x, "sum", { worth: x.amount - x.qty * x.unit });
    if (!x.each) return null;
    const mine = (own.get(`${x.who}\u0000${x.item}`) ?? []).slice(-T.recent), self = mine.length >= T.own;
    const theirs = (any.get(x.item) ?? []).slice(-T.recent * 4), set = self ? mine : theirs.filter((y) => y.who !== x.who);
    if (set.length < (self ? T.own : T.all)) return null;
    const p = off(x.each, set.map((y) => y.each)), q = off(x.qty, set.map((y) => y.qty)), was = self ? set.at(-1).each : p.mid;
    const price = Math.abs(p.by) >= Math.max(self ? T.price : T.priceAll, T.spreads * p.usual) && Math.abs(Math.log(x.each / was)) >= T.price
      // a price paid before, by anyone and twice or more, is one of its prices; and freight or a one-off job has none
      && theirs.filter((y) => same(y.each, x.each)).length < 2 && off(x.each, theirs.map((y) => y.each)).usual < T.loose
      // more at a lower price, or fewer at a higher one, is a quantity price
      && !(Math.abs(p.by) < Math.log(2) && p.by * q.by < 0 && Math.abs(q.by) >= Math.log(1.5))
      // others at the same price now: the price changed
      && lately.get(x.item).filter((y) => y.who !== x.who && near4(x, y.day) && same(y.each, x.each)).length < T.movers;
    const from = { self, times: new Set(set.map((y) => `${y.who}|${y.no ?? y.day}`)).size, low: Math.min(...set.map((y) => y.each)), high: Math.max(...set.map((y) => y.each)), was, usual_qty: q.mid };
    // a third as many or fewer at a price as many times higher, the total in line: counted another way
    if (self && price && Math.abs(p.by + q.by) < T.price && Math.abs(q.by) >= T.units) return made(x, "unit", { ...from, worth: null });
    if (price) return made(x, "price", { ...from, by: Math.log(x.each / was), ratio: Math.exp(p.by), worth: (x.each - was) * x.qty });
    // a small restock is how people buy; a large one, or an order far under or over what a customer takes, is worth a look
    if (self && set.length >= T.own + 2 && (kind === "supplier_bill" ? q.by : Math.abs(q.by)) >= Math.max(T.qty, T.spreads * q.usual)) return made(x, "qty", { ...from, ratio: Math.exp(q.by), worth: (x.qty - q.mid) * x.each });
    return null;
  }
  // several prices that moved by one ratio are a price rise (a supplier's own, or the owner's list), not as many slips
  const moves = found.filter((r) => r.what === "price" && Math.abs(r.by) < T.slip);
  const rise = (r) => moves.filter((o) => o !== r && Math.abs(dayNo(o.date) - dayNo(r.date)) < T.days && (r.of === "customer" || o.who === r.who) && (o.item !== r.item || o.who !== r.who) && Math.abs(o.by - r.by) <= T.level).length >= (r.of === "supplier" ? 1 : T.movers);
  const risen = new Set(moves.filter(rise));
  // the same new price on later lines is said once, on the latest
  const later = (r, i) => r.what === "price" && found.slice(i + 1).some((o) => o.what === "price" && o.who === r.who && o.item === r.item && same(o.each, r.each));
  // over 4 weeks on, a price that was paid again is what they pay: once more is enough, or twice where it reads like a slip
  const paidAgain = (r) => { const d = dayNo(r.date); return r.what === "price" && d < since && (any.get(r.item) ?? []).filter((y) => y.day > d && same(y.each, r.each)).length >= (slipped(r) ? 2 : 1); };
  if (back > T.days) return found.filter((r) => !risen.has(r) && !paidAgain(r));
  return [...found.filter((r, i) => !risen.has(r) && !later(r, i)), ...twice(lines, since, made, [...credits.values()])];
}

/**
 * Does the quantity times the unit price come to the amount? Within a dollar or 2%, within what a price of part of a cent
 * loses when a file rounds it, or less by a whole percent, which is a discount.
 */
function addsUp(qty, unit, amount) {
  const full = qty * unit, gap = Math.abs(full - amount);
  if (gap <= Math.max(1, amount * 0.02, qty * 0.00501)) return true;
  const whole = Math.round((1 - amount / full) * 100);
  return whole >= 1 && whole <= 60 && Math.abs(full * (1 - whole / 100) - amount) <= Math.max(0.02, qty * 0.00501);
}

/**
 * Whole invoices or bills that match an earlier one line for line, and came far sooner after it than this customer or
 * supplier usually does: people do order the same again, so a match alone says nothing, and one that has come three
 * times before is a standing order unless it is a day apart. The same number on both is the plainest sign. One already
 * credited back is settled. Two with no number, or one number, fall together on a day: there every line is present twice.
 * One who has had the same again after as many days twice more, before or since, orders that way, and nothing is said.
 */
function twice(lines, since, made, credits, whole = false) {
  const slips = new Map(), days = new Map(), out = [], printOf = (x) => `${x.item ?? x.title}|${x.qty}|${x.amount}`;
  for (const x of lines) {
    const k = `${x.who}\u0000${x.day}\u0000${x.no ?? ""}`, seen = days.get(x.who) ?? days.set(x.who, []).get(x.who);
    (slips.get(k) ?? slips.set(k, []).get(k)).push(x);
    if (seen.at(-1) !== x.day) seen.push(x.day);
  }
  const by = new Map();
  for (const s of slips.values()) {
    const total = s.reduce((t, x) => t + (x.amount ?? 0), 0), x = s[0];
    if (total <= 0) continue;
    const add = (part, sum) => {
      const print = `${x.who}\u0000${part.map(printOf).sort().join("\u0001")}`;
      (by.get(print) ?? by.set(print, []).get(print)).push({ s: part, total: sum, day: x.day });
    };
    const count = new Map();
    for (const y of s) count.set(printOf(y), (count.get(printOf(y)) ?? 0) + 1);
    if (count.size > 1 && [...count.values()].every((c) => c === 2)) {
      const first = new Set(), half = s.filter((y) => !first.has(printOf(y)) && first.add(printOf(y)));
      add(half, total / 2); add(s.filter((y) => !half.includes(y)), total / 2);
    } else add(s, total);
  }
  for (const alike of by.values()) for (let i = 1; i < alike.length; i++) {
    const last = alike[i], before = alike[i - 1], x = last.s[0], apart = last.day - before.day;
    // one number on two of them settles it: a number is used once
    const again = x.no != null && x.no === before.s[0].no;
    if (last.day < since || apart > (i >= T.standing && !again ? 1 : T.back)) continue;
    if (!again && alike.filter((y, k) => k && k !== i && y.day - alike[k - 1].day === apart).length >= T.often) continue;
    // its usual days between, before this pair
    const on = days.get(x.who).filter((d) => d <= before.day), gaps = on.slice(1).map((d, k) => d - on[k]).slice(-T.recent);
    // a restock of three items or more hardly ever comes to the same units twice; a customer's order often does
    const soon = x.l.supplier != null && last.s.length >= 3 && i === 1 ? T.restock : T.sooner;
    if (!again && (gaps.length < T.gaps || apart > soon * middle(gaps))) continue;
    const credit = credits.find((c) => c.who === x.who && c.day >= before.day && Math.abs(c.sum - last.total) < 0.01);
    if (credit && !whole) continue;
    const r = made(x, "twice", { count: last.s.length, total: last.total, before: before.s[0].l.date, before_no: before.s[0].no, items: [...new Set(last.s.map((y) => y.item).filter(Boolean))], worth: last.total });
    // whole: with the lines themselves, and the ones credited back
    out.push(whole ? { r, s: last.s, settled: credit ? (credit.goods ? "goods" : "money") : null } : r);
  }
  return out;
}

/**
 * The lines of invoices or bills that are there a second time, read off the rows as a file gives them: Map of a line's
 * number to { no, date, settled, sure }. sure: one number is on both, and a number is used once. Two numbers are two sales
 * or two deliveries until somebody says otherwise. The rule is twice() above, over every line since a day and not the last 4 weeks alone,
 * so a delivery is counted once (lib/came.js). One the owner said is not a repeat is left out; one credited back in money
 * alone is settled: it never came, and nobody need look.
 */
export function repeatsIn(rows, thing, { since, until, right = [] }) {
  const buy = thing === "supplier_bill", from = dayNo(since) - T.back, out = new Map();
  // most files hold none: two of one amount for one name within a few days is the least it takes
  const last = new Map(), who4 = (r) => fold(buy ? r.supplier : r.who), some = new Set();
  for (const r of rows) {
    if (r.when < since && dayNo(r.when) < from) continue;
    if (r.when > until || !(r.cents > 0)) continue;
    const k = `${buy ? r.supplier : r.who}\u0000${r.code ?? r.what}\u0000${r.qty}\u0000${r.cents}`, had = last.get(k);
    if (had != null && Math.abs(dayNo(r.when) - dayNo(had)) <= T.back) some.add(who4(r));
    last.set(k, r.when);
  }
  if (!some.size) return out;
  const lines = [], credits = new Map(), noOf = (r) => (buy ? r.bill : r.invoice) ?? null;
  for (const r of rows) {
    if (r.when > until) continue;
    const day = dayNo(r.when), who = who4(r);
    if (!some.has(who) || !Number.isFinite(day)) continue;
    if (r.cents < 0) { const k = `${who}\u0000${noOf(r) ?? day}`, c = credits.get(k) ?? credits.set(k, { who, day, sum: 0, goods: false }).get(k); c.sum += Math.abs(r.cents) / 100; c.goods ||= Boolean(r.qty); continue; }
    lines.push({ l: { _key: r.line, date: r.when, ...(buy ? { supplier: r.supplier } : {}) }, day, who, no: noOf(r), item: fold(r.code ?? r.what), title: r.what, qty: r.qty > 0 ? r.qty : null, amount: (r.cents ?? 0) / 100 });
  }
  lines.sort((a, b) => a.day - b.day || (String(a.no) < String(b.no) ? -1 : String(a.no) > String(b.no) ? 1 : a.l._key - b.l._key));
  const said = new Set(right.filter((m) => m?.thing === thing).map((m) => m.id));
  const made = (x, what, more) => ({ what, thing, who: x.who, date: x.l.date, no: x.no, ...more });
  // one settled by goods sent back is both there: the credit takes it off again
  for (const { r, s, settled } of twice(lines, dayNo(since), made, [...credits.values()], true)) if (settled !== "goods") {
    // the owner's own word that both are right is kept on the line, so nothing asks again
    const both = said.has(markOf(r).id);
    for (const x of s) out.set(x.l._key, { no: r.no, date: r.date, settled: !both && Boolean(settled), sure: !both && r.no != null && r.no === r.before_no, right: both });
  }
  return out;
}

/** The odd lines, or those of one customer, item or supplier, or what is odd about one line. */
const hash = (v) => sha256(JSON.stringify(v)).slice(0, 16);
/**
 * An odd line as it is kept: known by what is on it, whatever its place in the file, so the same line in the next file is
 * the same one and a line put right is not. Whose it is and what it is for are kept beside that, and read by the names
 * the owner's joins give now, so joining two spellings brings nothing back.
 */
const cents = (x) => (x == null ? null : Math.round(x * 100));
const markOf = (r) => ({ who: r.who, items: r.items ?? [r.item], id: hash(r.what === "twice" ? [r.what, r.thing, [[r.no, r.date], [r.before_no, r.before]].map(String).sort(), r.count, cents(r.total)]
  : [r.what, r.thing, r.no, r.date, r.qty, cents(r.amount), r.each, r.unit]) });
const OF = { order_line: "customer", supplier_bill: "supplier" };
export const oddId = (ont, r, m = markOf(r), of = OF[r.thing]) => hash([m.id, ont.same(of, m.who), m.items.map((k) => ont.get("item", k)?._key ?? k).sort()]);
/** The lines the owner said are right, as the ids they have on today's map. */
const rightIds = (ont, right) => new Set((Array.isArray(right) ? right : []).filter((m) => m && OF[m.thing] && Array.isArray(m.items)).map((m) => oddId(ont, null, m, OF[m.thing])));

/** The most answers kept. Only the last 4 weeks are ever shown, so the oldest make room. */
export const MAX_RIGHT = 1000;
const ASKS = "odd|";
const pageOf = (of) => [of.thing ?? "", of.key ?? ""];
export const isOddKey = (key) => key.startsWith(ASKS);

/** asked is a button's own key: one line's id, or "again" for every one shown on that page to come back. */
/** What was said to be right, with some of it taken back. */
export const notRight = (kept, gone) => { const off = new Set((gone ?? []).map((m) => JSON.stringify(m))); return (Array.isArray(kept) ? kept : []).filter((m) => !off.has(JSON.stringify(m))); };
export function rightAnswer(ont, setup, asked) {
  let got = null;
  try { got = JSON.parse(String(asked).slice(ASKS.length)); } catch { /* a key nobody's button carries */ }
  if (!Array.isArray(got) || got.length !== 3 || got.some((x) => typeof x !== "string")) return { say: "Not here." };
  const [id, thing, key] = got, of = thing ? { thing, key } : {}, kept = Array.isArray(setup?.right) ? setup.right : [], list = oddOf(ont, of);
  if (id === "again") {
    const said = rightIds(ont, kept), back = new Set(list.map((r) => oddId(ont, r)).filter((x) => said.has(x))), n = back.size;
    if (!n) return { say: "There is nothing to show again." };
    return { setup: { ...setup, right: kept.filter((m) => ![...rightIds(ont, [m])].some((x) => back.has(x))) }, log: { what: "odd_again", detail: { of, lines: n } }, shown: of, said: n === 1 ? "It is back under Worth a look." : `${n} are back under Worth a look.` };
  }
  const r = list.find((x) => oddId(ont, x) === id);
  if (!r) return { say: "That line isn't there any more. Open Your business again to see what is." };
  const right = rightIds(ont, kept).has(id) ? kept : [...kept, { thing: r.thing, ...markOf(r) }].slice(-MAX_RIGHT);
  return { setup: { ...setup, right }, log: { what: "odd_right", detail: { what: r.what, of: r.of, who: r.who, no: r.no, date: r.date, item: r.item } }, shown: of, said: "Kept as right. Hubris won't show that one again." };
}

export function oddOf(ont, { thing = null, key = null } = {}) {
  const list = all(ont);
  if (!thing) return list;
  if (FILES[thing]) return list.filter((r) => r.thing === thing && r.key === key);
  if (thing === "item") return list.filter((r) => r.item === key || r.items?.includes(key));
  return list.filter((r) => r.of === thing && r.who === key);
}

/** The odd lines still open: the ones the owner has not said are right. */
export function oddLeft(ont, of = {}, right = []) {
  const list = oddOf(ont, of), said = list.length ? rightIds(ont, right) : new Set();
  return said.size ? list.filter((r) => !said.has(oddId(ont, r))) : list;
}

/**
 * The invoice lines whose price is not one to go by: far off, counted another way, or not adding up. A quantity with a zero
 * too many or an invoice there twice still says what they pay. One the owner said is right is not among them. Read over a
 * year, not the 4 weeks Worth a look shows: a slipped decimal is no truer for being a month old.
 */
const YEAR = 365, priced = new WeakMap();
export function oddPrices(ont, { right = [] } = {}) {
  const said = rightIds(ont, right);
  if (!priced.has(ont)) priced.set(ont, ofFile(ont, "order_line", YEAR));
  return new Map(priced.get(ont).filter((r) => ["price", "unit", "sum"].includes(r.what) && !(said.size && said.has(oddId(ont, r)))).map((r) => [r.key, r]));
}

// ── said and drawn ──
/** now: today where it is known, so a day in another year says which. */
const nowOf = (ont) => ont.day ?? ont.asOf;
const num = (x) => x.toLocaleString("en-US", { maximumFractionDigits: x < 0.1 ? 4 : 2 });
const about = (x) => x.toLocaleString("en-US", { maximumFractionDigits: x < 0.1 ? 4 : x < 1 ? 2 : x < 10 ? 1 : 0 });
const cash = (x) => `$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(x) < 1 ? 4 : 2 })}`;
const round = (x) => (Math.abs(x) < 100 ? cash(x) : `$${Math.round(Math.abs(x)).toLocaleString("en-US")}`);
const TITLE = { price: { customer: "Price", supplier: "Cost" }, qty: { customer: "Quantity", supplier: "Quantity" }, unit: { customer: "Counted another way", supplier: "Counted another way" }, sum: { customer: "Doesn't add up", supplier: "Doesn't add up" }, twice: { customer: "Invoiced twice?", supplier: "Billed twice?" } };
const near = (r, x) => Math.abs(Math.log(r / x)) < 0.1;
/** Ten or a hundred times what came before, or a tenth or a hundredth of it. */
export const slipped = (r) => [0.1, 10, 0.01, 100].some((x) => near(r.ratio, x));

export function oddSaid(r, now = null) {
  const buy = r.of === "supplier", paper = buy ? "bill" : "invoice", out = [];
  if (r.what === "sum") return [`${num(r.qty)} at ${cash(r.unit)} comes to ${cash(r.qty * r.unit)}. The line says ${cash(r.amount)}.`];
  if (r.what === "twice") {
    const lines = `${r.count === 1 ? "one line" : `${r.count} lines`}, ${round(r.total)}`, once = `If it is one ${buy ? "delivery" : "order"} entered twice, ${buy ? "you would pay" : "they are charged"} ${round(r.total)} too much.`;
    if (r.no != null && r.no === r.before_no) return [r.before === r.date ? `Every line of ${paper} ${r.no} of ${dayShort(r.date, now)} is there twice: ${lines}.` : `${paper === "bill" ? "Bill" : "Invoice"} ${r.no} is there twice, on ${dayShort(r.before, now)} and ${dayShort(r.date, now)}: ${lines}.`, once];
    if (r.before === r.date && r.no == null) return [`Two ${paper}s of ${dayShort(r.date, now)} match line for line: ${lines} each.`, once];
    return [`The ${paper}${r.no ? ` ${r.no}` : ""} of ${dayShort(r.date, now)} matches ${r.before_no ? `${r.before_no} of ` : "the one of "}${dayShort(r.before, now)} line for line: ${lines}.`, once];
  }
  const range = r.low === r.high || cash(r.low) === cash(r.high) ? cash(r.low) : `${cash(r.low)} to ${cash(r.high)}`;
  const who = r.self ? (buy ? `${r.name} charged` : `${r.name} paid`) : buy ? "your bills say" : "others paid";
  if (r.what === "unit") return [`${num(r.qty)} at ${cash(r.each)} each, against about ${about(r.usual_qty)} at ${cash(r.was)} before. The total is in line, so it may be counted another way, such as a box instead of one.`];
  if (r.what === "price") {
    out.push(`${num(r.qty)} at ${cash(r.each)} each. ${who.charAt(0).toUpperCase() + who.slice(1)} ${range} the last ${r.times} times.`);
    if (slipped(r)) out.push("It reads like a slipped decimal.");
    out.push(`At ${cash(r.was)} the line would come to ${round(Math.abs(r.worth))} ${r.worth > 0 ? "less" : "more"}.`);
    return out;
  }
  out.push(`${num(r.qty)} on one line. ${buy ? "You usually buy" : `${r.name} usually takes`} about ${about(r.usual_qty)}.`);
  if (Number.isInteger(r.qty) && (near(r.ratio, 10) || near(r.ratio, 100))) out.push("It reads like a zero too many.");
  if (Number.isInteger(r.qty) && (near(r.ratio, 0.1) || near(r.ratio, 0.01))) out.push("It reads like a zero left off.");
  out.push(`The difference is ${round(r.worth)} on the ${paper}.`);
  return out;
}

const ROWS = 8;
/** What is still to look at, each as the words and the button key a row is drawn from; what the owner said is right is left out. */
export function oddRows(ont, of = {}, { href = () => "#", right = [] } = {}) {
  const said = rightIds(ont, right);
  return oddOf(ont, of).map((r) => ({ r, id: oddId(ont, r) })).filter((x) => !said.has(x.id)).map(({ r, id }) => ({
    label: TITLE[r.what][r.of], title: r.what === "twice" ? r.name : of.thing === "item" ? r.name : of.thing ? r.title : `${r.title}, ${r.name}`, href: href({ thing: r.thing, key: r.key }),
    when: `${dayShort(r.date, nowOf(ont))}${r.no ? `, ${r.of === "supplier" ? "bill" : "invoice"} ${r.no}` : ""}`, says: oddSaid(r, nowOf(ont)).join(" "), worth: r.worth == null ? null : Math.abs(r.worth),
    key: ASKS + JSON.stringify([id, ...pageOf(of)]), yes: r.what === "twice" ? "Not a repeat" : "This is right" }));
}
export function oddCard(ont, of = {}, { href = () => "#", right = [], may = false } = {}) {
  if (of.thing && !["customer", "item", "supplier", ...Object.keys(FILES)].includes(of.thing)) return "";
  const every = oddOf(ont, of), said = rightIds(ont, right), list = oddRows(ont, of, { href, right });
  // the same line there twice over is one answer
  const settled = new Set(said.size ? every.map((r) => oddId(ont, r)).filter((x) => said.has(x)) : []).size;
  if (!list.length && !(may && settled)) return "";
  const button = (key, words) => `<button type="button" class="ws-btn" data-join="${esc(key)}" data-join-yes="1">${esc(words)}</button>`;
  const rows = list.slice(0, ROWS).map((x) => `<li><p class="ws-label">${esc(x.label)}</p><p class="ob-odd-t"><a href="${esc(x.href)}">${esc(x.title)}</a> <span>${esc(x.when)}</span></p><p>${esc(x.says)}</p>${may ? `<div class="ws-actions">${button(x.key, x.yes)}</div>` : ""}</li>`).join("");
  return `<section class="ws-card ob-odd"><header class="ws-card-h"><h2 class="ws-label">Worth a look${list.length ? ` <span class="om-count">${list.length}</span>` : ""}</h2>${list.length > ROWS ? `<p class="ws-label ws-count">The ${ROWS} with the most money in them</p>` : '<p class="ws-label ws-count">Last 4 weeks</p>'}</header>`
    + (list.length ? `<ul class="ob-odd-l">${rows}</ul><p class="ob-why">From the last 4 weeks of each file. Each one is far from what came before it for the same customer, item or supplier. It may be right: only you can say. Put a wrong one right where you keep your books, and it goes with your next file.</p>` : "")
    + (may && settled ? `<div class="ob-why ob-odd-r"><span>You said ${settled === 1 ? "1 line is" : `${settled} lines are`} right.</span> ${button(ASKS + JSON.stringify(["again", ...pageOf(of)]), settled === 1 ? "Show it again" : "Show them again")}</div>` : "")
    + (may ? '<p class="ow-note" role="status" aria-live="polite" data-join-said="odd"></p>' : "") + "</section>";
}
