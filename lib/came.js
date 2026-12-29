/**
 * What came in, what is still to come, and what the files can't tell (docs/build/DOCUMENTS.md, "What came and what is still
 * to come"). Every screen that says what is on hand or on order reads it here, so nothing stands both on the shelf and on
 * the way, and an order the owner placed and one made in Hubris are read by one rule.
 *
 *   cameOf(inputs, asOf)   -> { rows, bills, sheet, pos, in, unmatched, near, ahead, repeats, now }, worked out once for one reading
 *       rows       the sales, one there twice counted once and a credit with a quantity as goods back
 *       bills      the supplier bills that count, each with item (the code the sales use) and by (the supplier's one spelling)
 *       sheet      the stock count, its codes spelled as the sales spell them
 *       pos        the purchase orders, each with item, by, billed (how many of it a bill covers), billed_on and to_come;
 *                  one made in Hubris that came in part is two lines, what came and what is still to come
 *       in         Map of item -> [{ day, qty, order?, bill?, marked? }] what came in, each delivery once
 *       doubts     Map of item -> [{ id, says, look, less, sold, day, quiet }] what the files can't tell about it: less, how many fewer there
 *                  would be if it went the other way (under 0 more, NaN no telling), sold, how many more were sold, look, what to do,
 *                  twice, the words for the goods billed since the count that may have been on the shelf when it was made
 *       unmatched  order lines still to come that name nothing the business sells, counts or is billed for
 *       ahead      lines dated after today, which count for nothing until then: [{ file, line, when, what }]
 *   nowOf(inputs, asOf)    the day everything but the sales is read to: the real day, or the day asked about where it is an
 *                          earlier one. Sales are known only to the files' last day
 *   creditIs(line, cost)   "goods", "money", or a guess: "unsure" counted as goods, "price" as money
 *
 * The rules, each a choice the owner can see on the line and put right in their own files:
 *   - A bill says the goods came. An order that a bill from that supplier for that item covers, on or after the day it was
 *     placed, counts only for what is left. Where a bill comes sooner than they usually take, the goods are counted as here
 *     and the line is marked Check (lib/stock.js).
 *   - An order marked in has come on the day it was marked, billed or not yet. Its bill is not a second delivery, however
 *     late it comes: it is found by the item and how many, and one bill for the month's deliveries is for all of them.
 *   - An invoice or a bill whose number is there twice is one, unless the owner has said it is not a repeat. Two numbers are
 *     two sales, or two deliveries: both count, and it is said where that is not how they order.
 *   - A supplier's credit at about what the item cost is goods sent back. One for a small part of it is a price put right.
 *     Between them the likelier is counted, and said to be a guess.
 *     A customer's credit with a quantity is always goods back, since what they pay may be hidden from who reads the shelf;
 *     far under their price, the line is marked Check.
 *   - The orders marked in take their bills first, then the open ones, one for the same quantity before any other and the
 *     oldest open one before the newer. One open far longer than they take waits behind the newer ones.
 *
 * Pure: no clock, no storage, no network.
 */
import { businessKey, onceEach } from "./importer.js";
import { lastDay } from "./last_day.js";
import { repeatsIn } from "./odd.js";
import { areMarked, markLines } from "./orders.js";
import { onceFor, refusals } from "./resolve.js";
import { exactly, nearest, OFFER, readName } from "./same_item.js";
import { fold } from "./trade_words.js";
import { centsEach, priceSaid } from "./unit_cost.js";
import { usedRows } from "./made_of.js";
import { comingSaid, countSaid } from "./made_orders.js";
import { countedBy, inOneUnit, kept, soldInBoxes } from "./units.js";
import { measure, unitOf, unitSaid } from "./unit_words.js";

/** Of what an item costs, what a credit for each one comes to: about all of it for goods sent back, under money for a price put right. Between them it is a guess, goods from half up, and said. */
export const CREDIT = { goods: 0.95, half: 0.5, money: 0.3 };
/** A bill within two weeks of the day goods were marked in may be for part of them. Past one week it is said, unless they always bill late. An order may be typed some days after it was placed. */
const BILLED_WITHIN = 14, LATE_BILL = 7, TYPED_LATE = 3;
/** One bill is for several deliveries where it is over this many times the last, and a late one is for an order of about this share as many. */
const TOGETHER = 1.2, ABOUT = 0.9;
/** Up to this many times what was asked for over it came with the order; past that the bill is for something else too. */
const MORE = 1;
/** More on a bill than this share over what its order asked for is said. */
const OVER = 0.25;
/** The same again after as many days, this many times more, is how a customer orders. */
const OFTEN = 2;
/** A quantity worked out from an amount that fits no price on file may be this share off. */
const UNSURE = 0.2;
/** This share of a supplier's bills at a month's end, over more months than OFTEN in a year, and it bills by the month. */
const MOSTLY = 0.8, YEAR = 365;
/** Bills in this many months, one day a month, no more than this many days either side of the same day: by the month too, whatever day it is. */
const SAME_DAY = { months: 4, off: 2 };
/** Days after which a bill is taken for a newer order first. */
const STALE = 60;
/** Two codes read alike are one item where the names agree and their middle prices are no further apart than this. */
const ONE_PRICE = 1.25;
/** A price this many days from a sale with no quantity is that day's, where nothing nearer says otherwise. */
const PRICE_NEAR = 45;
/** Suppliers are known to bill up to this many days after the goods come. */
const LATEST_BILL = 31;
/** Files this many days old may be only quiet, and past this many times the usual days between their lines they are old. */
const QUIET_FILE = 14, OLD_FILE = 1.75;
/** Longer than this with no order on file is no quiet spell, however much was bought before it. */
const SOLD_DOWN = 45;
/** Billed this many days apart, half the wait is enough for goods to have come. */
const MONTHLY = 25;
/** A count this many days old may have missed what came since, where the bills stopped before it. */
const DAYS_OLD = 1;
/** An order short by this share or less, with a later one in, is closed. */
const CLOSED_SHORT = 0.1;
/** The days of sales a pace is read from (lib/stock.js RULES.PRODUCT_TREND). */
const SOLD = 112;
const DAY = 864e5;
const at = kept((day) => Date.parse(`${day}T00:00:00Z`) / DAY), isoAt = kept((n) => new Date(n * DAY).toISOString().slice(0, 10)), plus = (day, n) => isoAt(at(day) + n);
const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }), said = (iso) => SHORT.format(new Date(`${iso}T00:00:00Z`));
const tight = (s) => fold(s).replace(/\s+/g, ""), letters = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, "");
const num = (x) => Number(x).toLocaleString("en-US");
const usd = (cents) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, word = (x) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const middle = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; }, between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const under = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };

export function nowOf(inputs, asOf = null) {
  const last = lastDay(inputs?.rows ?? [], inputs?.today), end = asOf ?? last, today = inputs?.today ?? null;
  return today && today > end && end >= last ? today : end;
}

export function creditIs(line, cost) {
  const qty = Math.abs(line.qty ?? 0), all = Math.abs(line.cents ?? 0);
  // money with no quantity: goods only where it comes to a whole number of them
  if (!qty) { const k = cost > 0 ? all / cost : 0; return k >= 1 - 0.005 && Math.abs(k - Math.round(k)) < 0.005 * Math.max(1, k) ? "unsure" : "money"; }
  if (!(cost > 0)) return "unsure";
  const share = all / qty / cost;
  return share >= CREDIT.goods ? "goods" : share >= CREDIT.half ? "unsure" : share >= CREDIT.money ? "price" : "money";
}

// ── names ──
/**
 * Every line's item under the code the sales use, and every supplier under one spelling. A code matches whatever its
 * capitals and spaces. A line with no code is matched by its name, where the name reads the same and one item has it.
 * loose: matched by name although it carries a code the sales never use (a supplier's own part number).
 */
/** The line as it was given, kept beside the one its names were read on. */
const RAW = Symbol("raw");
function named({ rows, bills, sheet, pos, setup }) {
  const spelt = new Map(), close = new Map(), refused = refusals(setup);
  const learn = (code) => { const f = fold(code); if (!f || spelt.has(f)) return; spelt.set(f, code); const t = tight(code); close.set(t, close.has(t) && close.get(t) !== code ? null : code); };
  for (const r of rows) if (r.code) learn(r.code);
  const twins = spelledTwice({ rows, sheet, spelt, refused });
  for (const [t, c] of close) if (c && spelt.get(fold(c)) !== c) close.set(t, spelt.get(fold(c)));
  // a sale typed with no code is of the item whose name it says, where one item has that name; else its name is what it is known by
  const coded = new Map(), bare = new Map();
  for (const r of rows) if (r.code && r.what) { const f = fold(r.what), id = spelt.get(fold(r.code)); coded.set(f, coded.has(f) && coded.get(f) !== id ? null : id); }
  const plain = (r) => { const f = fold(r.what), id = coded.get(f); if (id && !refused("item", r.what, id)) return { code: id }; const w = bare.get(f) ?? bare.set(f, r.what).get(f); return w === r.what ? null : { what: w }; };
  const as = (r) => { if (!r.code) return r.what ? plain(r) : null; const c = spelt.get(fold(r.code)); return !c || c === r.code ? null : { code: c }; };
  const out = rows.some(as) ? rows.map((r) => { const x = as(r); return x ? { ...r, ...x, [RAW]: r } : r; }) : rows;
  const sold = new Set(spelt.values()), names = new Map(), reads = new Map(), seen = new Set(), pool = [];
  for (const r of out) {
    const id = r.code ?? r.what;
    if (!id || !r.what) continue;
    const k = `${id}\u0000${r.what}`;
    if (seen.has(k)) continue;
    seen.add(k); sold.add(id); pool.push([id, r.what]);
    (names.get(fold(r.what)) ?? names.set(fold(r.what), new Set()).get(fold(r.what))).add(id);
  }
  // "HX10B" is "HX-10B" where the name says so too, and only one code is spelled like it
  const dashed = new Map();
  for (const id of new Set(spelt.values())) { const k = letters(id); dashed.set(k, dashed.has(k) ? null : id); }
  const undashed = (x) => { const id = dashed.get(letters(x.code)); return id && (!x.what || x.what === x.code || names.get(fold(x.what))?.has(id)) && !refused("item", x.what ?? x.code, id) ? id : null; };
  // what a maker buys is on its bills and its count and never on an invoice: of its spellings, the one most lines have
  const theirs = new Map();
  for (const x of [...(bills ?? []), ...(sheet ?? []), ...(pos ?? [])]) if (x.code && x.what && x.code !== x.what && !spelt.has(fold(x.code)) && !close.get(tight(x.code)) && !undashed(x) && !refused("item", x.what, x.code)) { const k = `${letters(x.code)}\u0000${fold(x.what)}`, m = theirs.get(k) ?? theirs.set(k, new Map()).get(k); m.set(x.code, (m.get(x.code) ?? 0) + 1); }
  for (const m of theirs.values()) if (m.size > 1) { const [id] = [...m].reduce((a, b) => (b[1] > a[1] ? b : a)); for (const c of m.keys()) spelt.set(fold(c), id), close.has(tight(c)) || close.set(tight(c), id); }
  for (const x of [...(bills ?? []), ...(sheet ?? []), ...(pos ?? [])]) if (x.code && !spelt.has(fold(x.code))) { const t = tight(x.code); const id = close.get(t) ?? undashed(x) ?? x.code; spelt.set(fold(x.code), id); if (!close.has(t)) close.set(t, id); }
  for (const x of [...(bills ?? []), ...(sheet ?? [])]) if (x.code && x.what) { const id = spelt.get(fold(x.code)); if (!sold.has(id)) { const n = fold(x.what); if (!names.has(n)) names.set(n, new Set([id])); else if (![...names.get(n)].some((c) => sold.has(c))) names.get(n).add(id); } }
  const readOf = onceEach(exactly);
  const byName = (what) => { const hit = names.get(fold(what)); if (hit) return hit; if (!reads.size) for (const [n, ids] of names) for (const id of ids) (reads.get(readOf(n)) ?? reads.set(readOf(n), new Set()).get(readOf(n))).add(id); return reads.get(readOf(what)); };
  const one = (what, no) => { const all = what ? [...(byName(what) ?? [])].filter((c) => !refused("item", what, c)) : []; return all.length === 1 && !no?.has(all[0]) ? all[0] : null; };
  const spell = new Map();
  for (const x of [...(bills ?? []), ...(pos ?? []), ...(sheet ?? [])]) if (x.supplier) { const k = businessKey(x.supplier); if (!spell.has(k)) spell.set(k, x.supplier); }
  const by = onceEach((s) => spell.get(businessKey(s)) ?? s);
  const match = (list) => {
    if (!list) return null;
    const used = new Set(list.map((x) => (x.code ? spelt.get(fold(x.code)) : null)));
    return list.map((x) => {
      const bare = !x.code || (x.what && x.code === x.what), c = x.code || x.what, f = c ? spelt.get(fold(c)) ?? close.get(tight(c)) : null;
      let item = f && (!bare || sold.has(f)) ? f : null, loose = false;
      if (!item || !sold.has(item)) { const id = one(x.what, bare ? null : used); if (id && id !== item && (bare || sold.has(id))) { loose = !bare; item = id; } }
      return { ...x, [RAW]: x, item, ...(loose ? { loose: true } : {}), ...(x.supplier ? { by: by(x.supplier) } : { by: null }) };
    });
  };
  const itemOf = (x) => (x.code ? spelt.get(fold(x.code)) ?? close.get(tight(x.code)) : null) ?? one(x.what);
  return { itemOf, twins, rows: out, bills: match(bills), sheet: match(sheet), pos: match(pos), pool, sold, refused, supplier: by };
}

/** A code as its letters and its numbers, in order: "W-01", "W 1" and "w1" are [w, 1], and "A-11" and "A1-1" are not one another. */
const partsOf = (code) => (fold(code).match(/\p{L}+|\d+/gu) ?? []).map((x) => x.replace(/^0+(?=\d)/, "")).join("|");
/**
 * One item the sales spell two ways ("W-1" and "W1"): joined, under the spelling the count uses or most lines do, where the
 * name is the same and so is the price, and nothing counts the two apart. Where only some of that holds it is asked, and two
 * the owner has called two stay two. -> [[item, other, qty by day]] to ask about.
 */
function spelledTwice({ rows, sheet, spelt, refused }) {
  const groups = new Map(), names = new Map();
  for (const [f, code] of spelt) { under(groups, partsOf(code), f); const l = letters(code); if (l) under(names, l, f); }
  const pairs = [...groups.values(), ...names.values()].filter((g) => g.length > 1);
  // one name under two codes of which only one is counted: a code changed, or a second item
  const counted = new Set((sheet ?? []).map((s) => fold(s.code))), called = new Map();
  if (counted.size) for (const r of rows) if (r.code && r.what && r.what !== r.code) { const n = fold(r.what), had = called.get(n) ?? called.set(n, new Set()).get(n); had.add(fold(r.code)); }
  for (const g of called.values()) if (g.size === 2 && [...g].filter((f) => counted.has(f)).length === 1) pairs.push([...g]);
  if (!pairs.length) return [];
  const want = new Set(pairs.flat()), of = new Map();
  for (const r of rows) if (r.code && want.has(fold(r.code))) { const f = fold(r.code), x = of.get(f) ?? of.set(f, { n: 0, names: new Set(), prices: [], sales: [] }).get(f); x.n++; if (r.what && r.what !== r.code) x.names.add(exactly(r.what)); if (r.qty > 0 && r.cents > 0 && !r.veiled) x.prices.push(r.cents / r.qty); if (r.qty) x.sales.push([r.when, r.qty]); }
  const days = new Map();
  for (const s of sheet ?? []) if (want.has(fold(s.code))) under(days, fold(s.code), s.counted);
  const ask = [], done = new Set();
  for (const g of pairs) {
    const fs = [...new Set(g)].sort((a, b) => Number(days.has(b)) - Number(days.has(a)) || of.get(b).n - of.get(a).n), [first] = fs, a = of.get(first);
    for (const f of fs.slice(1)) {
      const b = of.get(f), k = [first, f].sort().join("|");
      if (done.has(k) || spelt.get(f) === spelt.get(first) || refused("item", spelt.get(first), spelt.get(f))) continue;
      done.add(k);
      const pa = middle(a.prices), pb = middle(b.prices), priced = !(pa > 0 && pb > 0) || Math.max(pa, pb) <= ONE_PRICE * Math.min(pa, pb), nameless = !a.names.size && !b.names.size, named = [...b.names].some((n) => a.names.has(n));
      if (!named && !nameless) continue;
      const apart = (days.get(first) ?? []).some((d) => (days.get(f) ?? []).includes(d)), alike = partsOf(first) === partsOf(f);
      if (alike && priced && !apart) spelt.set(f, spelt.get(first));
      // the same letters and numbers and the same name, at another price: a box of it, or another item
      else if (priced || alike) ask.push([spelt.get(first), spelt.get(f), b.sales]);
    }
  }
  return ask;
}

// ── a line that gives no quantity ──
/**
 * Lines with an amount and no quantity, with how many they were: exact where the item's price that day makes a whole number of
 * them, else the nearest it could be and how far off it may be. -> { rows, exact, guess: [{ row, qty, low, high }], none: [row] }
 */
function counted(rows, idOf) {
  const blank = (r) => !r.qty && r.cents > 0 && !r.veiled, want = new Set();
  for (const r of rows) if (blank(r) && idOf(r)) want.add(idOf(r));
  if (!want.size) return { rows, exact: 0, guess: [], none: [] };
  const at = new Map(), uses = new Set();
  for (const r of rows) { const id = idOf(r); if (!want.has(id) || !(r.qty > 0)) continue; uses.add(id); if (r.cents > 0) { const own = centsEach(r); under(at, id, { when: r.when, who: r.who ?? r.by, each: own > 0 && Math.abs(own * r.qty - r.cents) <= 1 ? own : r.cents / r.qty }); } }
  const guess = [], none = [];
  let exact = 0;
  const whole = (cents, each) => { const n = Math.round(cents / each); return n > 0 && Math.abs(n * each - cents) <= Math.max(0.5, n * 0.005) ? n : null; };
  const out = rows.map((r) => {
    const id = idOf(r);
    if (!blank(r) || !want.has(id)) return r;
    // sold in dollars alone, it has no units to be missing
    const own = centsEach(r), all = at.get(id) ?? [];
    if (!uses.has(id) && !(own > 0)) return r;
    if (own > 0 && whole(r.cents, own)) { exact++; return { ...r, qty: whole(r.cents, own) }; }
    const off = (p) => Math.abs(between(p.when, r.when)), close = all.filter((p) => off(p) <= PRICE_NEAR), who = r.who ?? r.by;
    if (!all.length) { none.push(r); return r; }
    // the prices of that day, else the last before it and the first after; the same customer's say most
    const nearest = (xs) => { const day = xs.filter((p) => p.when === r.when); if (day.length) return day; const was = xs.filter((p) => p.when < r.when).reduce((m, p) => (!m || p.when > m.when ? p : m), null), next = xs.filter((p) => p.when > r.when).reduce((m, p) => (!m || p.when < m.when ? p : m), null); return [was, next].filter(Boolean); };
    const same = (xs) => xs.length > 0 && xs.every((p) => Math.abs(p.each - xs[0].each) < 0.01), theirs = nearest(close.filter((p) => p.who === who)), any = nearest(close), sure = same(theirs) && theirs.length > 1 ? theirs[0] : same(any) && (!theirs.length || same([...theirs, ...any])) ? any[0] : null, n = sure && whole(r.cents, sure.each);
    if (n) { exact++; return { ...r, qty: n }; }
    const could = (close.length ? close : all).map((p) => r.cents / p.each), it = r.cents / (theirs[0] ?? any[0] ?? all.at(-1)).each, qty = Math.max(1, Math.round(it));
    // it fits no price of theirs, so the price itself is not known: at the least this far off either way
    guess.push({ row: r, qty, low: Math.min(qty * (1 - UNSURE), ...could), high: Math.max(qty * (1 + UNSURE), ...could) });
    return { ...r, qty };
  });
  return { rows: out, exact, guess, none };
}

// ── orders and the bills that cover them ──
/**
 * Which bill brought which order. orders: [{ who, item, ordered, received, qty, made }], bills: [{ who, item, when, qty }],
 * both to one day. Each order gets came (how many its bills cover) and on (the day of the last); each bill the quantity
 * left over, that no order explains.
 */
export function settle(orders, bills, staleAfter = () => STALE) {
  const groups = new Map(), day = (a, b) => (a < b ? -1 : a > b ? 1 : 0), key = (x) => `${x.who}\u0000${x.item}`, far = (o, b) => Math.abs(Date.parse(b.when) - Date.parse(o.received));
  for (const o of orders) { o.came = 0; o.on = null; o.took = []; if (o.item) (groups.get(key(o)) ?? groups.set(key(o), { os: [], bs: [] }).get(key(o))).os.push(o); }
  for (const b of bills) { b.left = b.qty > 0 ? b.qty : 0; if (b.item && b.left) groups.get(key(b))?.bs.push(b); }
  for (const { os, bs } of groups.values()) {
    if (!bs.length) continue;
    bs.sort((a, b) => day(a.when, b.when)); os.sort((a, b) => day(a.ordered, b.ordered));
    const take = (o, b) => { const n = o.qty > 0 ? Math.min(o.qty - o.came, b.left) : b.left; if (!(n > 0)) return; b.left -= n; o.came += n; o.on = !o.on || b.when > o.on ? b.when : o.on; o.took.push({ b, n }); };
    const wants = (o) => (o.qty > 0 ? o.came < o.qty : !o.came), after = (o, b) => (o.made ? b.when > o.ordered : b.when >= o.ordered);
    const marked = os.filter((o) => o.received).sort((a, b) => day(a.received, b.received)), open = os.filter((o) => !o.received), fresh = (o, b) => b.when <= plus(o.ordered, staleAfter(o));
    const soon = (o, b) => b.left > 0 && b.when <= plus(o.received, BILLED_WITHIN), mine = (o, b) => soon(o, b) && b.when >= o.ordered, bare = (o) => !o.came && o.qty > 0;
    const nearestOf = (o, can) => bs.filter((b) => b.left > 0 && can(b)).sort((a, b) => far(o, a) - far(o, b))[0];
    const closest = (o, can) => bs.filter((b) => b.left === o.qty && can(b)).sort((a, b) => far(o, a) - far(o, b))[0];
    // the bill of an order marked in is the one for as many, or the two or three that make it up between them, the closest
    // to the day it came: of several orders alike, one that came in parts takes its parts and not the next one's bill
    const fits = marked.filter((o) => o.qty > 0).flatMap((o) => { const xs = bs.filter((b) => mine(o, b)); return [...xs.filter((b) => b.left === o.qty).map((b) => ({ o, set: [b] })), ...setsOf(xs, o.qty).map((set) => ({ o, set }))].map((f) => ({ ...f, far: far(o, f.set.at(-1)) })); }).sort((a, b) => a.far - b.far || a.set.length - b.set.length || day(a.o.received, b.o.received));
    for (const { o, set } of fits) if (!o.came && set.every((b) => b.left === b.qty)) for (const b of set) take(o, b);
    // two bills that make up the order between them, before any that only happen to fall near it
    const pair = (o, can) => { const xs = o.qty > 0 && !o.came ? bs.filter((b) => can(o, b) && b.left < o.qty).slice(0, 12) : []; for (const [i, a] of xs.entries()) { const b = xs.slice(i + 1).find((x) => a.left + x.left === o.qty); if (b) { take(o, a); take(o, b); return; } } };
    for (const o of marked) if (wants(o)) pair(o, mine);
    // one bill for several deliveries: the newest of them back to the one that makes it up. One for as many as a single order is that order's
    for (const b of bs) if (b.left > 0) {
      const xs = marked.filter((o) => bare(o) && o.received <= b.when && o.ordered <= b.when).reverse(), last = xs[0];
      if (xs.length < 2 || b.left <= TOGETHER * last.qty || xs.some((o) => o.qty === b.left)) continue;
      let t = 0; const upTo = xs.findIndex((o) => (t += o.qty) >= b.left), run = upTo < 0 ? xs.filter((o) => soon(o, b) || t <= b.left * TOGETHER) : xs.slice(0, upTo + 1);
      for (const o of run) { take(o, b); o.together = true; }
    }
    // however late, one for as many is that order's. An open order due by then has the better claim to it
    const due = (b) => open.some((o) => wants(o) && o.qty === b.left && after(o, b) && fresh(o, b) && Date.parse(b.when) - Date.parse(o.ordered) >= (o.days ?? 0) * DAY / 2);
    for (const o of marked) if (bare(o)) { const b = closest(o, (x) => x.when > o.received && !due(x)); if (b) take(o, b); }
    // one for a little less or more than one order asked for is that order's, before it is part of another
    const about = (o, b) => b.left >= o.qty * ABOUT && b.left <= o.qty / ABOUT;
    for (const o of marked) if (bare(o)) { const b = nearestOf(o, (x) => x.left === x.qty && x.when >= o.ordered && about(o, x) && !due(x) && !marked.some((y) => y !== o && bare(y) && y.ordered <= x.when && Math.abs(y.qty - x.left) < Math.abs(o.qty - x.left))); if (b) take(o, b); }
    for (const o of marked) for (const b of bs) if (wants(o) && mine(o, b)) take(o, b);
    // what a bill has over is for the one marked in before it that no bill is for yet: a month's bill for two deliveries
    const over = () => { for (const b of bs) if (b.left > 0 && b.left < b.qty) for (const o of marked.filter((x) => bare(x) && !x.spent && x.received <= b.when && b.when <= plus(x.received, LATEST_BILL)).reverse()) if (b.left > 0) { b.left = Math.max(0, b.left - o.qty); o.spent = true; } };
    over();
    // typed in some days after it was placed
    for (const o of marked) if (bare(o)) { const b = closest(o, (x) => soon(o, x) && x.when >= plus(o.ordered, -TYPED_LATE)); if (b) take(o, b); }
    // the same of the open ones, by the day each was due, where how long they take is known
    const waits = open.filter((o) => o.qty > 0 && o.days > 0).flatMap((o) => { const xs = bs.filter((b) => b.left > 0 && b.left === b.qty && after(o, b) && fresh(o, b)), due = Date.parse(o.ordered) + o.days * DAY; return setsOf(xs, o.qty).map((set) => ({ o, set, far: Math.abs(Date.parse(set.at(-1).when) - due) })); }).sort((a, b) => a.far - b.far);
    for (const { o, set, far: off } of waits) if (!o.came && set.every((b) => b.left === b.qty) && !bs.some((b) => b.left === o.qty && after(o, b) && fresh(o, b) && Math.abs(Date.parse(b.when) - Date.parse(o.ordered) - o.days * DAY) <= off)) for (const b of set) take(o, b);
    for (const o of open) { const b = bs.find((x) => x.left === o.qty && after(o, x) && fresh(o, x)); if (b) take(o, b); }
    for (const o of open) if (wants(o)) pair(o, (x, b) => b.left > 0 && after(x, b) && fresh(x, b));
    for (const b of bs) for (const o of [...open.filter((x) => fresh(x, b)), ...open.filter((x) => !fresh(x, b))]) if (b.left > 0 && wants(o) && after(o, b)) take(o, b);
    over();
    // a late one for a little less or more than one still without its bill, that no open order wants
    for (const o of marked) if (bare(o)) { const b = bs.find((x) => x.left > 0 && x.left === x.qty && x.when > o.received && x.left >= o.qty * ABOUT && x.left <= o.qty / ABOUT); if (b) take(o, b); }
  }
}

/**
 * The names read, every line made to count the same thing: a quantity left out filled in from the amount, and boxes and
 * eaches put into one unit (lib/units.js). What either leaves open is a doubt on its item. The owner's own answers, how many
 * are in one box and how many days after the goods a supplier bills, are read here, from setup.edits.
 */
function asOne(n, { counts, setup, doubt, now, sold }) {
  const told = new Map(), lag = new Map();
  for (const e of Array.isArray(setup?.edits) ? setup.edits : []) {
    if (!e || typeof e !== "object" || !(Number(e.value) >= 0) || e.value === "") continue;
    if (e.kind === "item" && e.property === "box_of" && Number(e.value) > 0) { const id = n.itemOf({ code: e.key, what: e.key }); const v = Number(e.value), had = told.get(id); if (id) told.set(id, { n: v, sure: Boolean(e.again) || had?.n === v }); }
    if (e.kind === "supplier" && e.property === "bill_days") lag.set(word(e.key), Number(e.value));
  }
  const idOf = (r) => r.code ?? r.what, late = (day, id) => day > (counts.get(id) ?? "");
  const s = counted(n.rows, idOf), b = n.bills ? counted(n.bills, (x) => x.item) : { rows: n.bills, exact: 0, guess: [], none: [] }, how = (k, one) => (k === 1 ? `${one} gives no quantity. It is` : `${num(k)} ${one === "A sale" ? "sales" : "of their bills"} give no quantity. They are`);
  const sorted = (xs, id) => { const m = new Map(); for (const x of xs) under(m, id(x), x); return m; };
  for (const [id, xs] of sorted(s.guess.filter((g) => g.row.when >= sold && g.row.when <= now), (g) => idOf(g.row))) {
    const off = (of) => { const up = of.reduce((t, g) => t + g.high - g.qty, 0), down = of.reduce((t, g) => t + g.qty - g.low, 0); return up >= down ? up : -down; }, all = off(xs), since = off(xs.filter((g) => late(g.row.when, id)));
    doubt(id, "blank", `${how(xs.length, "A sale")} taken as ${num(xs.reduce((t, g) => t + g.qty, 0))} by what the ${xs.length === 1 ? "line comes" : "lines come"} to.`, since, all, "Look up how many.");
  }
  for (const [id, xs] of sorted(s.none.filter((r) => r.when >= sold && r.when <= now), idOf)) doubt(id, "blank", `${xs.length === 1 ? "A sale gives" : `${num(xs.length)} sales give`} no quantity, and nothing in your files says how many.`, NaN, 0, "Send your sales with the quantity on each line.", null, false, { blank: true });
  for (const [id, xs] of sorted(b.guess.filter((g) => late(g.row.when, g.row.item)), (g) => g.row.item)) { const up = xs.reduce((t, g) => t + g.high - g.qty, 0), down = xs.reduce((t, g) => t + g.qty - g.low, 0); doubt(id, "blank", `${how(xs.length, "Their bill")} taken as ${num(xs.reduce((t, g) => t + g.qty, 0))} by what the ${xs.length === 1 ? "line comes" : "lines come"} to.`, down > up ? down : -up, 0, "Look up how many came."); }
  // with no price to go by either, what the bill brought is on no file
  for (const x of n.bills ? b.rows : []) if (x.item && x.qty == null && !x.credit && x.cents > 0 && late(x.when, x.item)) doubt(x.item, "blank", `Their bill of ${said(x.when)} gives no quantity, so what it brought is not counted.`, -Infinity, 0, "Look up how many came.", null, false, { blank: true });
  const recipes = Array.isArray(setup?.entered?.material) ? setup.entered.material : [], used = recipes.length ? usedRows(s.rows, recipes, (m) => n.itemOf({ code: m, what: m }) ?? m) : [];
  // a count that names no unit, of what is bought or sold by the box: in singles or in cases is the owner's to say (lib/stock.js
  // asks). What they say is of the counts made by then: a newer one is asked about again
  const shelf = countSaid(setup), byBox = n.sheet?.some((x) => !x.unit) ? soldInBoxes(s.rows) : new Map(), each = new Map((shelf?.items ?? []).map((x) => [n.itemOf({ code: x.code ?? x.item, what: x.item }), x.in]));
  // "in singles" of the whole sheet is in what is sold. One sold by the case is in single bottles only where that was said of it
  const saidIn = (x) => { const id = x.item ?? x.code; return !shelf || x.unit || shelf.day < x.counted ? null : each.get(id) ?? (shelf.in === "mixed" || (shelf.in === "singles" && byBox.has(id)) ? null : shelf.in); };
  // sold by the case: counted in cases it is as it stands, and in singles it is that many of what a case holds
  if (byBox.size) n.sheet = n.sheet.map((x) => { const is = byBox.has(x.item ?? x.code) ? saidIn(x) : null; return !is ? x : { ...x, counted_in: is, ...(is === "singles" ? { unit: "EA" } : {}) }; });
  const u = inOneUnit({ rows: s.rows, bills: b.rows, sheet: n.sheet, pos: n.pos, told, counts, used });
  for (const [id, a] of [...u.asks, ...u.unproven]) {
    const box = unitSaid(a.word) ?? "box", W = String(a.word ?? "").toUpperCase(), S = a.sold === "ea" ? " and you sell it one by one" : a.sold ? ` and you sell it by the ${unitSaid(a.sold) ?? a.sold.toUpperCase()}` : "", even = "one of theirs may be more than one of yours", gone = a.used ? "were used" : "sold", went = (x) => `${num(Math.round(x.came))} came in while ${num(Math.round(x.sales))} ${gone}`;
    const each = a.says?.length ? a.says.map((n) => num(Math.round(n * 1e3) / 1e3)) : null, by = `${a.billed === false ? "You order" : "They bill"} it by the ${unitSaid(a.word) ?? W}${S}`;
    const plain = { either: `${by}. One may be ${each?.join(" or ")}, and what came and what sold don't settle which.`, unproven: `${a.word && a.word !== "ea" ? `${by}, and nothing` : "Nothing"} in your files shows that one of theirs is one of yours.${a.came > 0 ? ` ${went(a)}.` : ""}`,
      unit: each ? `${by}. ${each.length > 1 ? `One may be ${each.join(" or ")}, and your prices don't settle which.` : `At ${each[0]} in one, the price is out of line with yours.`}` : `${a.billed === false ? "You order" : "They bill"} it by the ${unitSaid(a.word) ?? W}${S}, and your files don't say ${measure(a.word) && !a.sold ? "what you count it in" : "how many are in one"}.`, sales: "Some of your sales look like whole boxes and some like single ones, and your files don't say how many are in a box.", count: "Your count and your sales don't count it in the same unit.", order: a.order?.usual > 0 ? `Your order of ${said(a.order.day)} is for ${num(a.order.qty)}, and you usually buy about ${num(Math.round(a.order.usual))} at a time, so it may be in boxes.` : "Your orders and what you sell don't count it in the same unit.", changed: "Their price is far from what it was, so they may bill it another way now.", told: `You said ${num(a.told ?? 1)}, and your files say otherwise.`,
      price: `How they bill it and how you sell it don't look like the same unit: ${even}.`, flow: a.used && a.came > 0 ? `By their bills ${num(Math.round(a.came))} came in while what you made used ${num(Math.round(a.sales))}, so ${a.less ? "one of yours may be more than one of theirs, or more is made of it than your map says" : "one of theirs is likely more than one of yours"}.` : a.used ? `What they bill at a time would be used up in a day or two, so ${even}.` : a.less ? "Far more was billed than you ever sold: one of yours may be more than one of theirs." : `Far more was sold than their bills brought in: ${even}.` }[a.why];
    const says = a.why === "price" && a.cost > 0 && a.price > 0 ? `They bill it at ${usd(a.cost)} and you sell it at ${usd(a.price)}, so ${a.less ? "one of yours is likely more than one of theirs" : "one of theirs is likely more than one of yours"}.` : a.why === "told" && a.against > 0 ? `You said ${num(a.told)}, and their ${a.billed === false ? "order" : "bill"} says ${num(a.against)}.` : a.why === "told" && a.one > 0 && a.price > 0 ? `You said ${num(a.told)}. At that, one costs ${usd(a.one)} and you sell it at ${usd(a.price)}.` : a.why === "told" && a.came > 0 ? `You said ${num(a.told)}. At that, ${went(a)}.` : a.why === "told" && a.order ? `You said ${num(a.told)}, and your order of ${said(a.order.day)} for ${num(a.order.qty)} is far from the ${num(Math.round(a.order.usual))} you usually buy at a time.` : plain;
    // more in a box is more on the shelf, never less: only what is running low has to wait for it
    doubt(id, "unit", says, a.less || a.why === "sales" || a.why === "count" || (n.bills ?? []).some((x) => x.item === id && (x.credit || x.qty < 0) && x.qty && late(x.when, id)) ? NaN : -Infinity, 0, a.why === "told" ? `Say how many are in one ${box}. Type ${num(a.told)} again to keep it.` : `Say how ${a.used ? "much is" : "many are"} in one ${box}${each?.length > 1 && a.why !== "told" ? `: ${each.join(" or ")}` : a.pack ? ` (your count sheet has a pack of ${num(a.pack)})` : ""}${each?.length > 1 ? "." : measure(a.word) ? `, or 1 if you count it by the ${box} too.` : ", or 1 if both count it the same way."}`, null, false, { blank: true, least: a.least ?? 1, plain, plainLook: `The owner can say how ${a.used ? "much is" : "many are"} in one ${box}.`, first: true, ...(a.why === "told" ? { told: a.told } : {}) });
  }
  // the owner's answer, given twice, stands. The number still rests on it while the files say otherwise
  for (const [id, a] of u.kept ?? []) { const plain = `You said ${num(a.told)} in one, and your files still say otherwise.`; doubt(id, "said", a.against > 0 ? `You said ${num(a.told)} in one, and their bill says ${num(a.against)}.` : a.one > 0 && a.price > 0 ? `You said ${num(a.told)} in one. At that, one costs ${usd(a.one)} and you sell it at ${usd(a.price)}.` : a.came > 0 ? `You said ${num(a.told)} in one. At that, ${num(Math.round(a.came))} came in while ${num(Math.round(a.sales))} ${a.used ? "were used" : "sold"}.` : plain, 0, 0, "Look at one of their bills.", null, false, { plain, must: true }); }
  for (const [id, o] of u.small ?? []) doubt(id, "boxes", `Your order of ${said(o.day)} is for ${num(o.qty)}, and you usually buy about ${num(Math.round(o.usual))} at a time. It is counted as ${num(o.now)}.`, o.now - o.usual, 0, "If it is in boxes, say how many are in one.", null, false, { plainLook: "If it is in boxes, the owner can say how many are in one.", placed: { day: o.day, qty: o.now } });
  const ones = { rows: changed(s.rows, u.rows), bills: changed(b.rows ?? [], u.bills ?? [], u.open) };
  Object.assign(n, { rows: u.rows, bills: u.bills, sheet: u.sheet, pos: u.pos });
  if (shelf && n.sheet) n.sheet = n.sheet.map((x) => { const box = x.counted_in ? null : u.per.get(x.item ?? x.code), is = box ? saidIn(x) : null; return !is ? x : { ...x, counted_in: is, ...(is === "cases" ? { onHand: Math.round(x.onHand * box.n * 1e6) / 1e6, per: box.n } : {}) }; });
  for (const [id, other, sales] of n.twins ?? []) { const lately = sales.filter(([d]) => d >= sold && d <= now), many = lately.reduce((t, [, q]) => t + q, 0); if (many > 0) doubt(id, "twin", `${other} has the same name and sold ${num(many)} in the same weeks. It is not counted here.`, lately.reduce((t, [d, q]) => t + (late(d, id) ? q : 0), 0), many, "If they are one item, join them on your map."); }
  return { asks: u.asks, byBox, small: u.small, per: u.per, loose: u.loose, ones, filled: s.exact + b.exact + s.guess.length + b.guess.length, lag, used };
}

/**
 * The lines as they were given, with the quantity and the price of one put into the unit the item is sold in: Map of the
 * line given to the line in ones. as_billed: what the bill itself says. Where nobody can say what unit a bill is in, it
 * carries no price of one, so nothing is worked out from it.
 */
function changed(before, after, open = null) {
  const out = new Map();
  before.forEach((x, i) => {
    const y = after[i], shut = open?.has(y) || open?.has(x), raw = x[RAW] ?? x;
    if (x === y && !shut) return;
    const { unitCents: _c, unitExact: _e, ...rest } = raw, c = countedBy(x), at = c.each > 0 ? priceSaid((c.each * c.by) / 100) : null, word = c.by !== 1 ? QUOTED[c.by] ?? num(c.by) : null;
    const price = shut ? { unitCents: null, unit_open: true } : { unitCents: y.unitCents ?? null, ...(y.unitExact != null ? { unitExact: y.unitExact } : {}) }, f = y.per ?? 1;
    const as = !open || at == null ? null : `${num(Math.abs(raw.qty ?? 0))} at ${at}${word ? ` a ${word}` : ""}${shut ? ". How many are in one isn't known yet" : f > 1 ? `, ${num(f)} in one` : ""}`;
    out.set(raw, { ...rest, ...price, ...(raw.qty != null && f !== 1 ? { qty: Math.round(raw.qty * f * 1e6) / 1e6 } : {}), ...(as ? { as_billed: as } : {}) });
  });
  return out;
}
const QUOTED = { 100: "hundred", 1000: "thousand" };

/** The twos and threes of some bills that come to a quantity between them, in the order they came. */
function setsOf(xs, qty) {
  const small = xs.filter((b) => b.left < qty).slice(0, 16), out = [];
  small.forEach((a, i) => small.slice(i + 1).forEach((b, j) => {
    if (a.left + b.left === qty) out.push([a, b]);
    else if (a.left + b.left < qty) for (const c of small.slice(i + j + 2)) if (a.left + b.left + c.left === qty) out.push([a, b, c]);
  }));
  return out;
}

// ── all of it ──
const read = onceFor((inputs, now) => {
  // its copies of the lines keep what each line is (lib/orders.js), so that is read first where nobody has
  if (!areMarked(inputs.rows)) markLines(inputs);
  const { rows = [], bills = null, sheet = null, pos: sent = null, setup = null } = inputs, right = Array.isArray(setup?.right) ? setup.right : [];
  const last = lastDay(rows ?? [], inputs.today), today = inputs.today ?? (now > last ? now : null), end = lastDay(rows ?? [], today);
  const doubts = new Map(), ahead = [], off = [], doubt = (item, id, says, less = 0, sold = 0, look = "", day = null, quiet = false, more = null) => { if (item) under(doubts, item, { id, says, less, sold, look, day, quiet, ...more }); };
  // an order dated after today that is marked in on a day gone by: only its year is wrong, and it was placed before it came
  const typed = [], pos = !sent?.some((x) => x.ordered > now && x.received && x.received <= now && !x.since) ? sent : sent.map((x) => {
    if (!(x.ordered > now) || !x.received || x.received > now || x.since) return x;
    const y = Number(x.received.slice(0, 4)), day = [y, y - 1].map((k) => `${k}${x.ordered.slice(4)}`).find((d) => d <= x.received && between(d, x.received) <= SOLD), to = day ?? x.received;
    typed.push([x, to]);
    return { ...x, ordered: to };
  });
  const late = (file, xs, dayOf) => (xs ?? []).filter((x) => { const d = dayOf(x); if (!(d > now)) return true; if (today && now >= today) ahead.push({ file, line: x.paper ? null : x.from?.line ?? x.line, when: d, what: x.what ?? x.code ?? "", supplier: x.supplier ?? x.who ?? null, po: x.po ?? null, invoice: x.invoice ?? null, bill: x.bill ?? null, item: null }), off.push([file, x, d, ahead.at(-1)]); return false; });
  const keep = (xs, left) => (xs && left.length === xs.length ? xs : left);
  const n = named({ rows: rows ?? [], bills: bills && keep(bills, late("bills", bills, (b) => b.when)), sheet: sheet && late("sheet", sheet, (s) => s.counted), pos: pos && late("pos", pos, (p) => p.since ?? p.ordered), setup });
  // the sales stay whole: what reads them is given the day they run to. The line is still the owner's to put right
  if (rows?.length && now >= end) late("rows", rows, (r) => r.when);
  // what it would have changed is said on its item: a day typed wrong is mostly something that did happen
  const soldAs = (x) => { if (x.qty != null || !(x.cents > 0)) return x.qty ?? 0; if (x.veiled) return NaN; const id = n.itemOf(x), each = n.rows.findLast((r) => (r.code ?? r.what) === id && r.qty > 0 && r.cents > 0); return each ? Math.max(1, Math.round((x.cents * each.qty) / each.cents)) : NaN; };
  const wrongDay = { rows: (x, d) => { const many = soldAs(x); return [`A sale${many > 0 ? ` of ${x.qty == null ? "about " : ""}${num(many)}` : ""} is dated ${d}, so it is not counted.`, many]; }, bills: (x, d) => [`Their bill for ${num(x.qty ?? 0)} is dated ${d}, so it is not counted.`, -(x.qty ?? 0)], pos: (x, d) => [`${x.po ?? "An order"} for ${num(x.qty ?? 0)} is dated ${d}, so it is not counted.`, -(x.qty ?? 0)], sheet: (x, d) => [`A count of ${num(x.onHand)} is dated ${d}, so it is not used.`, NaN] };
  for (const [file, x, d, line] of off) if (!x.made) { const [says, less] = wrongDay[file](x, new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })); const item = n.itemOf(x);
    if (line) line.item = item ?? null;
    doubt(item, "ahead", says, less, file === "rows" ? less : 0, "Put that date right.", d, false, file === "pos" && x.supplier ? { other: n.supplier(x.supplier) } : null);
  }

  for (const [x, to] of typed) doubt(n.itemOf(x), "ahead", `${x.po ?? "An order"} is dated ${x.ordered.slice(0, 4)} and was marked in on ${said(x.received)}, so it is taken as placed on ${said(to)}.`, 0, 0, "Put that date right.", null, false, { sure: true });

  // what the last count says, and from when what came and went is added to it
  const counts = new Map();
  for (const s of n.sheet ?? []) { const k = s.item ?? s.code; if (!counts.has(k) || s.counted > counts.get(k)) counts.set(k, s.counted); }
  const since = [...counts.values()].sort()[0] ?? now;
  const { asks, byBox, per, loose: unsized, ones, filled, lag, used } = asOne(n, { counts, setup, doubt, now, sold: plus(now, -SOLD) });

  // an invoice or a bill there twice is one, a money credit for it or not
  const sold = plus(now, -SOLD) < since ? plus(now, -SOLD) : since, twiceSold = repeatsIn(n.rows, "order_line", { since: sold, right, until: now }), twiceBilled = repeatsIn(n.bills ?? [], "supplier_bill", { since: sold, right, until: now });
  const said2 = (r, one) => `${one}${r.no ? ` ${r.no}` : ""} of ${said(r.date)} looks entered twice, so it is counted once.`;
  const cost = new Map(), price = new Map();
  for (const b of n.bills ?? []) if (!b.credit && centsEach(b) > 0 && b.item) cost.set(b.item, centsEach(b));
  let salesOut = n.rows;
  const after2 = (r) => r.when > (counts.get(r.code ?? r.what) ?? ""), last2 = new Map(), pairs = new Map(), two = [];
  // the same again for one customer: on one invoice twice, on two of one day, or the day after. Two numbers are two sales and
  // both count. Where it is not how they order it is said, with what it would change
  for (const r of n.rows) if (r.qty > 0 && r.when >= sold && r.when <= now && !twiceSold.get(r.line)?.sure && !twiceSold.get(r.line)?.settled) {
    const id = r.code ?? r.what, who = `${r.who}\u0000${id}`, k = `${who}\u0000${r.qty}\u0000${r.cents}`, had = last2.get(k), day = last2.get(who), apart = day == null ? null : (Date.parse(r.when) - Date.parse(day)) / DAY;
    if (apart != null && apart <= 1) { const p = `${who}\u0000${apart}`; pairs.set(p, (pairs.get(p) ?? 0) + 1); }
    const again = twiceSold.get(r.line);
    if (again?.right) { last2.set(k, r); last2.set(who, r.when); continue; }
    if (had && r.invoice && had.invoice === r.invoice && had.when !== r.when) two.push([id, null, r, `${num(r.qty)} to ${r.who} is on invoice ${r.invoice} twice, on ${said(had.when)} and ${said(r.when)}. Both are counted.`]);
    else if (had && (had.when === r.when || plus(had.when, 1) === r.when)) two.push([id, `${who}\u0000${had.when === r.when ? 0 : 1}`, r, `${num(r.qty)} to ${r.who} on ${said(had.when)} ${had.when === r.when ? (r.invoice && had.invoice === r.invoice ? `is on invoice ${r.invoice} twice` : "is there twice") : "is there again the day after"}. Both are counted.`]);
    else if (again && !again.settled) two.push([id, null, r, `${num(r.qty)} to ${r.who} on ${said(r.when)} is the same as their order just before. Both are counted.`]);
    last2.set(k, r); last2.set(who, r.when);
  }
  // one who often orders on days running, and not as many both days, may still be there twice: said, and not asked
  const alikes = new Map();
  for (const [, p] of two) if (p) alikes.set(p, (alikes.get(p) ?? 0) + 1);
  for (const [id, p, r, says] of two) if (!(p && alikes.get(p) > OFTEN)) doubt(id, "twice", says, after2(r) ? -r.qty : 0, -r.qty, "Look for one order invoiced twice.", r.when, Boolean(p && (p.endsWith("\u00001") || pairs.get(p) > OFTEN)));
  if (twiceSold.size || n.rows.some((r) => r.cents < 0)) {
    // what each is sold by: a credit by another unit is for a loose one, or for the empties, and not for one of those
    const by = new Map(), odd = new Map(), word = (r) => (r.unit ? unitOf(r.unit)?.word ?? (String(r.unit).trim().toLowerCase() || null) : null);
    for (const r of n.rows) if (r.cents > 0 && centsEach(r) > 0) { price.set(r.code ?? r.what, centsEach(r)); if (word(r)) by.set(r.code ?? r.what, word(r)); }
    salesOut = n.rows.flatMap((r) => {
      const id = r.code ?? r.what, again = twiceSold.get(r.line);
      if (again?.sure || again?.settled) { if (!again.settled) doubt(id, "twice", said2(again, "Invoice"), after2(r) ? r.qty ?? 0 : 0, r.qty ?? 0, "Look at that invoice.", r.when, false, { sure: true }); return []; }
      if (r.cents < 0 && !r.qty && r.when >= sold && price.get(id) > 0) { const k = Math.abs(r.cents) / price.get(id); if (k >= 1 - 0.005 && Math.abs(k - Math.round(k)) < 0.005 * k) doubt(id, "credit", `A credit to ${r.who} on ${said(r.when)} gives no quantity. It may be ${num(Math.round(k))} sent back or only money. Nothing is counted as sent back.`, after2(r) ? -Math.round(k) : 0, -Math.round(k), "Ask if they sent any back.", r.when); }
      if (!(r.cents < 0) || !r.qty) return [r];
      // a customer's credit with a quantity is goods back. What they pay may be hidden from who reads the shelf, so it never
      // moves the count (lib/access_lists.test.mjs); where it says a price was put right, the line is marked
      const many = Math.abs(r.qty), other = word(r);
      if (other && by.has(id) && other !== by.get(id) && !(r.per > 0 && r.per !== 1)) { if (r.when >= sold) { const o = odd.get(id) ?? odd.set(id, { n: 0, many: 0, after: 0, last: "", unit: other }).get(id); o.n++; o.many += many; if (after2(r)) o.after += many; if (r.when > o.last) o.last = r.when; } }
      else if (r.when >= sold && ["money", "price"].includes(creditIs(r, price.get(id)))) doubt(id, "credit", `A credit to ${r.who} on ${said(r.when)} is for less than ${num(many)} cost them. ${many === 1 ? "It is" : "They are"} counted as sent back. If it was only money, that is ${num(many)} fewer.`, after2(r) ? many : 0, many, "Ask if they sent any back.", r.when);
      return [r.qty > 0 ? { ...r, qty: -r.qty } : r];
    });
    for (const [id, o] of odd) { const said3 = (w) => unitSaid(w) ?? (w === "ea" ? "each" : w); doubt(id, "credit", `${o.n === 1 ? `A credit of ${num(o.many)} is` : `${num(o.n)} credits, ${num(o.many)} in all, are`} by the ${said3(o.unit)}, and you sell it by the ${said3(by.get(id))}. ${o.many === 1 ? "It is" : "They are"} counted as ${num(o.many)} sent back. If it was only empties or loose ones, that is up to ${num(o.many)} fewer.`, o.after, o.many, "Look at what came back.", o.last); }
  }

  // on one bill twice over: two lines of it, or one typed twice. lib/odd.js can't say, so both count and the line is marked
  const alike = new Map();
  const back = [], goods = [], same = [], after = (b) => b.when > (counts.get(b.item) ?? "");
  for (const b of n.bills ?? []) {
    const again = twiceBilled.get(b.line);
    if (again?.sure || again?.settled) { if (!again.settled && after(b)) doubt(b.item, "twice", said2(again, "Bill"), -(b.qty ?? 0), 0, "Look at that bill."); continue; }
    if (!b.credit) {
      goods.push(b);
      const k = JSON.stringify([b.by, b.bill ?? b.when, b.item, b.qty, b.cents]), was = alike.get(k);
      if (b.qty > 0 && after(b) && (was || again) && !again?.right) same.push([b, again ? `${num(b.qty)} on their bill${b.bill ? ` ${b.bill}` : ""} of ${said(b.when)} is the same as the bill just before. Both are counted.` : `${num(b.qty)} is on their bill${b.bill ? ` ${b.bill}` : ""} ${was === b.when ? `of ${said(b.when)} twice` : `twice, on ${said(was)} and ${said(b.when)}`}. Both are counted.`]);
      alike.set(k, b.when);
      if (b.loose && after(b)) doubt(b.item, "name", `Their bill of ${said(b.when)} calls it ${b.code}. It is counted by its name.`, b.qty ?? 0, 0, "Look at that bill.");
      continue;
    }
    const each = cost.get(b.item), is = creditIs(b, each), many = b.qty ? Math.abs(b.qty) : each > 0 ? Math.round(Math.abs(b.cents) / each) : 0;
    if (is === "money" || !b.item) continue;
    // the likelier one is counted and the other said. With no quantity the goods are not taken off
    const gone = Boolean(b.qty) && is !== "price", part = each > 0 && b.qty ? Math.round(100 * Math.abs(b.cents) / many / each) : null;
    // whether it is marked says nothing of what they cost: any credit since the count is, and the share is said only to who sees costs
    if (after(b)) {
      const plain = `Their credit of ${said(b.when)} for ${num(many)} may be goods sent back or only money. ${gone ? `${num(many)} are counted as sent back.` : "Nothing is counted as sent back."}`;
      doubt(b.item, "credit", !b.qty ? `Their credit of ${said(b.when)} comes to what ${num(many)} cost, with no quantity on it. Nothing is counted as sent back.`
        : is === "goods" ? `Their credit of ${said(b.when)}, since your count, is taken as ${num(many)} sent back since. If they were gone when you counted, there are ${num(many)} more.`
        : part == null ? plain : plain.replace(" may be", ` is ${part}% of what they cost, so it may be`), gone ? -many : many, 0, is === "goods" ? "Look what day they went back." : "Ask if any went back.", null, false, { plain: b.qty ? plain : `Their credit of ${said(b.when)} has no quantity on it. Nothing is counted as sent back.`, plainLook: "Ask if any went back, and what day." });
    }
    if (gone) back.push({ ...b, many });
  }

  const leads = new Map(), took = new Map();
  for (const p of n.pos ?? []) if (p.received && !p.made && p.received >= p.ordered) under(leads, p.by, (Date.parse(p.received) - Date.parse(p.ordered)) / DAY);
  for (const [by, xs] of leads) { xs.sort((a, b) => a - b); took.set(by, xs[xs.length >> 1]); leads.set(by, Math.max(STALE, 3 * xs[xs.length >> 1])); }
  const usual = (o) => leads.get(o.row.by) ?? STALE;
  // a day it is promised for is not a day it came
  // got: how many the order itself says came. One marked in here since has come whole
  const orders = (n.pos ?? []).filter((row) => !row.canceled).map((row) => ({ row, who: row.by, item: row.item, ordered: row.ordered, received: row.received && row.received <= now && (!row.made || row.mark) ? row.received : null, qty: row.qty, made: row.made, got: row.mark === "came" || !(row.got >= 0) || row.got == null ? null : row.got }));
  const canceled = (n.pos ?? []).filter((row) => row.canceled).map((row) => ({ ...row, billed: null, billed_on: null, to_come: 0 }));
  const lines = goods.map((b) => ({ row: b, who: b.by, item: b.item, when: b.when, qty: b.qty }));
  for (const o of orders) o.days = took.get(o.who) ?? 0;
  // the days a supplier takes: by three orders marked in or more, else as quoted on the count sheet
  const quotes = new Map((n.sheet ?? []).filter((s) => s.by && s.quotedLead > 0).map((s) => [s.by, s.quotedLead])), manyIn = new Map();
  for (const o of orders) if (o.received && !o.made) (manyIn.get(o.who) ?? manyIn.set(o.who, new Set()).get(o.who)).add(o.ordered);
  const takes = (who) => (manyIn.get(who)?.size > OFTEN ? took.get(who) : quotes.get(who) ?? took.get(who)) ?? 0;
  settle(orders, lines, usual);
  // a bill no order explains, while one marked in before it still waits for a bill: it may be that order's, come late
  const owing = orders.filter((o) => o.received && !o.made && o.qty > 0 && o.came < o.qty * ABOUT);
  // so may one whose line calls the item something nothing here is called, for just as many
  const nameless = orders.filter((o) => !n.sold.has(o.item) && !counts.has(o.item) && !o.made && o.row.what && o.qty > 0);
  if (owing.length || nameless.length) for (const l of lines) if (l.left > 0 && l.left === l.qty && l.item && l.when > (counts.get(l.item) ?? "")) {
    const o = owing.findLast((x) => x.item === l.item && x.who === l.who && x.received < l.when && l.when <= plus(x.received, LATEST_BILL) && l.qty <= (x.qty - x.came) / ABOUT);
    if (o) doubt(l.item, "part", `Their bill of ${said(l.when)} for ${num(l.qty)} names no order, and is counted as more goods. ${o.row.po ?? `The order of ${said(o.ordered)}`}, marked in on ${said(o.received)}, is still short a bill for ${num(o.qty - o.came)}.`, l.qty, 0, "Look if it is that order's bill.");
    const x = o ? null : nameless.findLast((x) => x.who === l.who && x.qty === l.qty && x.ordered <= l.when && x.ordered <= (counts.get(l.item) ?? "") && (!x.received || x.received <= (counts.get(l.item) ?? "")));
    if (x) doubt(l.item, "part", `Their bill of ${said(l.when)} for ${num(l.qty)} is counted as more goods. ${x.row.po ?? `The order of ${said(x.ordered)}`} is for as many of "${x.row.what}", from before your count.`, l.qty, 0, "Look if it is that order's bill.");
  }
  // two alike that two orders asked for are two deliveries
  const spokenFor = new Set(orders.flatMap((o) => o.took.filter((t) => o.took.length === 1 && t.n === t.b.qty).map((t) => t.b.row)));
  for (const [b, says] of same) if (!spokenFor.has(b)) doubt(b.item, "twice", says, b.qty, 0, "Look for one delivery billed twice.");
  // a supplier who bills by the month bills late every time: that is no news
  const lateBy = new Map();
  for (const o of orders) if (o.received && o.took.length) under(lateBy, o.who, o.took.every((t) => t.b.when > plus(o.received, LATE_BILL)));
  const billsLate = (who) => (lateBy.get(who) ?? []).filter(Boolean).length > OFTEN;

  /** An order that says how many of it came. What it says goes before what was billed; true where that is all there is to do. */
  function partly(o) {
    const p = o.row, got = o.got, day = o.received ?? p.got_on ?? null, count = counts.get(p.item) ?? "", asked = o.qty > 0 ? o.qty : got;
    let left = Math.max(0, asked - got);
    // closed, or a little short with a later one in: nothing more is coming on it
    if (left > 0 && (p.shut || (left <= CLOSED_SHORT * asked && (got > 0 && newestIn.get(p.item) > p.ordered)))) left = 0;
    const name = p.po ?? `The order of ${said(p.ordered)}`, billedAll = o.took.reduce((t, x) => t + x.n, 0);
    if (got > 0) {
      // the days its bills give, up to as many as came; the rest on the day given, else around when it was due
      let to = got;
      for (const t of day ? [] : o.took) { const k = Math.min(to, t.n); if (k > 0) under(cameIn, p.item, { day: t.b.when, qty: k, order: p, bill: t.b.row, parts: true }); to -= k; }
      if (to > 0) {
        const due = plus(p.ordered, Math.round(took.get(o.who) ?? 0)), on = day ?? (due > now ? now : due);
        under(cameIn, p.item, { day: on, qty: to, order: p, marked: true, guessed: !day });
        // ordered before the count and in by now, on a day no file gives
        if (!day && p.item && count && p.ordered < count && count < now) doubt(p.item, "part", `${name} says ${num(to)} came, and not what day. ${on > count ? `They are added to your count of ${said(count)}.` : `They are taken to have been on the shelf when you counted.`}`, on > count ? to : -to, 0, on > count ? "Look if they were in when you counted." : "Look if they had come.");
      }
    }
    if (billedAll > got) doubt(p.item, "part", `${name} says ${num(got)} came and is billed for ${num(billedAll)}. ${num(got)} are counted.`, -(billedAll - got), 0, "Look how many came.");
    // none of it in yet is an order still open, like any other
    if (left > 0 && got > 0) doubt(p.item, "part", `${num(got)} of the ${num(asked)} on ${name} have come. The other ${num(left)} are counted as still to come.`, left, 0, "Ask if the rest is coming.");
    const more = { billed: o.came || null, billed_on: o.on, ...(unsized.has(p) ? { unsized: true } : {}) };
    if (got > 0) posOut.push({ ...p, qty: left > 0 ? got : p.qty, received: day ?? null, ...more, to_come: 0, ...(left > 0 ? { asked, left } : {}), ...(day ? {} : { undated: true }) });
    if (left > 0) posOut.push({ ...p, qty: left, received: null, ...more, to_come: left, rest: got > 0 });
    if (left > 0 && !(p.item && (stocked(p.item) || billedFor.has(p.item)))) unmatched.push({ ...p, to_come: left });
    // what its bills say past what came is that order's too, and brings nothing more
    for (const t of o.took) t.b.left = 0;
    return true;
  }
  const cameIn = new Map(), posOut = [], unmatched = [], counted = new Set((n.sheet ?? []).map((s) => s.item ?? s.code)), stocked = (id) => Boolean(id) && (n.sold.has(id) || counted.has(id)), billedFor = new Set(goods.map((b) => b.item));
  // the newest order of each item that is in, whole or in part: what an older one is still short of is not coming
  const newestIn = new Map();
  // one bill for two orders and no more: every one of them asked for just what it brought, so it is no mark (aside)
  const tookOf = new Map(); for (const o of orders) for (const t of o.took) under(tookOf, t.b, o);
  const madeUp = (o) => o.took.every((t) => t.b.left === 0 && tookOf.get(t.b).every((x) => x.came === x.qty));
  const forIt = (b) => { const xs = tookOf.get(b), names = xs.map((x) => x.row.po ?? `the order of ${said(x.row.ordered)}`); return `${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]} ${xs.length > 1 ? "together " : ""}for ${num(xs.reduce((t, x) => t + x.qty, 0))}`; };
  for (const o of orders) if (o.item && (o.received || o.got > 0) && !(newestIn.get(o.item) >= o.ordered)) newestIn.set(o.item, o.ordered);
  for (const o of orders) {
    if (o.got != null && partly(o)) continue;
    const p = o.row, whole = o.received || (o.qty > 0 ? o.came >= o.qty : o.came > 0), left = whole ? 0 : o.qty > 0 ? o.qty - o.came : null;
    // far more on one bill than was asked for: with the order, or something else of theirs that no order here is for
    for (const t of o.took) if (t.b.left > OVER * o.qty && o.qty > 0 && t.b.when > (counts.get(p.item) ?? "")) doubt(p.item, "part", `Their bill of ${said(t.b.when)} is for ${num(t.b.qty)}, and ${forIt(t.b)}. All ${num(t.b.qty)} are counted.`, t.b.left, 0, "Look how many came.");
    if (o.received) {
      // marked in: here that day, as many as were billed (more than was asked for too), or as were ordered where no bill has come for it yet
      for (const t of o.took) if (t.b.left <= o.qty * MORE || !(o.qty > 0)) { o.came += t.b.left; t.b.left = 0; }
      const count = counts.get(p.item) ?? "", since = o.took.filter((t) => t.b.when > count);
      if (o.received > count && o.took.length && o.took.every((t) => t.b.when > plus(o.received, LATE_BILL))) { if (!billsLate(o.who)) doubt(p.item, "part", `Their bill of ${said(o.on)} for ${num(o.came)} is taken as the one for ${p.po ?? "an order"}, marked in on ${said(o.received)}, and adds nothing more.`, -o.came, 0, "Ask if it was a second delivery."); }
      // counted as on the shelf already, so a bill long after is either that order's or goods the count never saw
      else if (o.received <= count && since.length && since[0].b.when > plus(o.received, LATE_BILL) && !billsLate(o.who)) doubt(p.item, "part", `Their bill of ${said(since[0].b.when)} for ${num(since[0].b.qty)} is taken as the one for ${p.po ?? "an order"}, marked in on ${said(o.received)}, before your count, and adds nothing.`, -since[0].n, 0, "Ask if it was a second delivery.");
      else if (o.received <= count && since.length && (o.came < o.qty || since.some((t) => t.b.qty > t.n))) doubt(p.item, "part", `${p.po ?? "An order"} was marked in on ${said(o.received)}, before your count, for ${num(o.qty)}. Their bill of ${said(since[0].b.when)} for ${num(since[0].b.qty)} is taken as part of it and adds nothing.`, -since[0].b.qty, 0, "Ask if it was a second delivery.");
      if (!o.came && !(o.qty > 0) && p.item && o.received > (counts.get(p.item) ?? "")) doubt(p.item, "open", `${p.po ?? "An order"} was marked in on ${said(o.received)} with no quantity on it, so it adds nothing.`, -Infinity, 0, "Look up how many came.");
      // billed in parts, all after it was marked in: the first of them may have been here when the shelf was counted
      if (o.received > count && p.ordered < count && o.took.length > 1 && o.took.every((t) => t.b.when > o.received)) doubt(p.item, "part", `${p.po ?? "An order"} is billed in ${o.took.length} parts and was marked in on ${said(o.received)}, after your count. All ${num(o.came)} are added to it.`, o.took[0].n, 0, "Look if some were in when you counted.");
      // marked in long after it was due, with the count in between and no bill of before it was: some may have come at its time
      else if (o.received > count && o.took.every((t) => t.b.when >= o.received) && takes(o.who) > 0 && plus(p.ordered, Math.round(takes(o.who))) <= count && o.received > plus(p.ordered, Math.round(takes(o.who)) + TYPED_LATE)) { const many = o.came || Math.max(0, o.qty ?? 0); doubt(p.item, "part", `${p.po ?? "An order"} was due around ${said(plus(p.ordered, Math.round(takes(o.who))))}, before your count, and marked in on ${said(o.received)}. All ${num(many)} are added to it.`, many, 0, "Look if some were in when you counted."); }
      // billed on more days than one it came in parts, the last of them on the day it was marked in
      const parts = o.took.filter((t) => t.b.when < o.on && t.b.when < o.received), early = parts.reduce((t, x) => t + x.n, 0);
      for (const t of parts) under(cameIn, p.item, { day: t.b.when, qty: t.n, order: p, bill: t.b.row, part: true });
      under(cameIn, p.item, { day: o.received, qty: (o.came || Math.max(0, o.qty ?? 0)) - early, order: p, marked: true, short: o.came > 0 && o.qty > o.came ? o.qty - o.came : 0, billed: o.on ?? null });
    } else {
      for (const t of o.took) under(cameIn, p.item, { day: t.b.when, qty: t.n, order: p, bill: t.b.row, parts: o.took.length > 1 });
      // nobody marked it in, it was due before the count and its bill is of after it: the goods may have been on the shelf by then
      const lead = takes(o.who), count = counts.get(p.item) ?? "", since = o.took.filter((t) => t.b.when > count), due = lead > 0 ? plus(p.ordered, Math.round(lead)) : null;
      if (count && due && since.length && due <= count && since[0].b.when > plus(due, TYPED_LATE) && !lag.has(word(o.who))) { const many = since.reduce((t, x) => t + x.n, 0); doubt(p.item, "part", `${p.po ?? "An order"} was due around ${said(due)}, before your count, and billed ${said(since[0].b.when)}. Its ${num(many)} are added to the count.`, many, 0, "Look if they were in when you counted."); }
      if (left > 0 && o.came > 0) {
        // far sooner than they take, and for fewer than was asked: it may be something else they sent, and all of this one still to come
        if (lead > 0 && !p.stands && o.on <= plus(p.ordered, Math.floor((2 * lead) / 3))) doubt(p.item, "part", `Their bill of ${said(o.on)} for ${num(o.came)} is taken as part of ${p.po ?? `the order of ${said(p.ordered)}`} for ${num(o.qty)}, though it came sooner than they usually take.`, -o.came, 0, "Look if it was for something else.");
        // a newer order open when that bill came may be the one it is for: then none of this one has come, and less of the newer is to come
        const newer = orders.find((x) => x !== o && x.item === o.item && x.who === o.who && x.ordered > o.ordered && x.ordered <= o.on && !x.received && x.got == null && !(x.came >= x.qty)), name = p.po ?? `the order of ${said(p.ordered)}`;
        doubt(p.item, "part", `${num(o.came)} of the ${num(o.qty)} on ${name} are billed${newer ? `, if that bill isn't for ${newer.row.po ?? `the order of ${said(newer.ordered)}`}` : ""}. The other ${num(left)} are counted as still to come.`, left + (newer ? o.came : 0), 0, "Ask if the rest is coming.");
      }
      if (left === 0 && o.took.some((t) => t.b.qty !== t.n)) doubt(p.item, "part", `${p.po ?? `The order of ${said(p.ordered)}`} for ${num(o.qty)} is taken to be all in, by ${o.took.length > 1 ? "bills" : "a bill"} for ${o.took.map((t) => num(t.b.qty)).join(" and ")}.`, -o.qty, 0, "Look at what came against it.", null, false, madeUp(o) ? { aside: true } : null);
      if (p.stands && p.stands.qty !== p.qty && left > 0) doubt(p.item, "open", `${p.stands.po} was made here for ${num(p.stands.qty)}, and ${p.po ?? "an order"} in your files is for ${num(p.qty)}. They are taken to be one order.`, -left, 0, "Look if there are two.");
    }
    const more = { billed: o.came || null, billed_on: o.on, to_come: left, ...(unsized.has(p) ? { unsized: true } : {}) };
    if (!p.made || o.received) posOut.push({ ...p, received: o.received ?? (today ? null : p.received), ...more });
    else {
      // part of it came: what came and what is still to come are two lines
      if (o.came > 0) posOut.push({ ...p, qty: o.came, received: o.on, billed: o.came, billed_on: o.on, to_come: 0 });
      if (left > 0) posOut.push({ ...p, line: o.came > 0 ? p.line + 1 : p.line, qty: left, received: null, billed: null, billed_on: null, to_come: left, ...(p.lapses < (end < now ? end : now) ? { lapsed: true } : {}) });
    }
    if (left !== 0 && !(p.item && (stocked(p.item) || billedFor.has(p.item)))) unmatched.push({ ...p, to_come: left });
    // marked in, not billed yet, and no telling what it was
    else if (o.received && !p.item && !o.came && o.received > since) unmatched.push({ ...p, to_come: p.qty });
  }
  posOut.push(...canceled);
  // what a bill brought that no order asked for; more than was ordered came with the order marked in
  // a supplier the owner says bills some days after the goods brought them that much sooner
  const lagOf = (who) => lag.get(word(who)) ?? null, cameOn = (l) => { const d = lagOf(l.who); return d > 0 ? plus(l.when, -d) : l.when; };
  for (const l of lines) if (l.left > 0 && l.item) under(cameIn, l.item, { day: cameOn(l), qty: l.left, bill: l.row });
  // a supplier who bills by the month, or puts several deliveries on one bill, says nothing of the day the goods came:
  // before the count as easily as after, and what came since their last bill is on no file
  // a supplier whose bills have no order beside them: the bill's day is all there is, and it may not be the day the goods came
  const covered = new Map(), from = plus(now, -SOLD);
  for (const l of lines) if (l.who && l.qty > 0 && l.when >= from) under(covered, l.who, l.left === l.qty ? 0 : 1);
  const ordering = new Set(orders.filter((o) => !o.made).map((o) => o.who)), madeSince = new Map();
  // orders made here are on file from the first of them on: what was counted before it may have had others
  for (const o of orders) if (o.made && !(madeSince.get(o.who) <= o.ordered)) madeSince.set(o.who, o.ordered);
  const keptFrom = (who, day) => !unkept.has(who) || madeSince.get(who) <= day,  unkept = new Set([...new Set([...(n.bills ?? []).map((b) => b.by), ...(n.sheet ?? []).map((s) => s.by)].filter(Boolean))].filter((who) => !ordering.has(who) || (covered.has(who) && covered.get(who).filter(Boolean).length * 2 < covered.get(who).length)));
  const billed = new Map(), asked = new Set([...ordering].filter((who) => !unkept.has(who))), monthEnd = (d) => plus(d, 2).slice(0, 7) !== d.slice(0, 7), month = (d) => d.slice(0, 7);
  for (const b of goods) if (b.when >= plus(now, -YEAR) && b.by) under(billed, b.by, b);
  // a bill typed in again under another day is still the one bill
  const firstDays = (bs) => [...Map.groupBy(bs, (b) => b.bill ?? b)].map(([, l]) => l.reduce((m, b) => (b.when < m ? b.when : m), l[0].when));
  const inLots = new Map(), maybeLots = new Set();
  for (const [who, bs] of billed) {
    const days = [...new Set(firstDays(bs))].sort(), ends = days.filter(monthEnd), months = new Set(days.map(month)), at = days.map((d) => Number(d.slice(8))).sort((x, y) => x - y), mid = at[at.length >> 1];
    // the same item on two lines of one bill, on bill after bill: each line is a delivery
    const on = new Map(), several = new Set();
    for (const b of bs) if (b.bill && b.item) under(on, `${b.bill}\u0000${b.item}`, b);
    for (const xs of on.values()) if (new Set(xs.map((x) => x.qty)).size > 1) several.add(xs[0].bill);
    if (new Set(ends.map(month)).size > OFTEN && ends.length >= MOSTLY * days.length) inLots.set(who, { how: "They bill at the end of the month", last: ends.at(-1), end: true });
    else if (months.size >= SAME_DAY.months && days.length === months.size && at.filter((d) => Math.abs(d - mid) <= SAME_DAY.off).length >= MOSTLY * at.length) inLots.set(who, { how: "They bill once a month", last: days.at(-1) });
    else if (several.size > OFTEN) inLots.set(who, { how: "They put several deliveries on one bill", last: days.at(-1) });
    // half of them at a month's end, and no more to be sure by: their days don't say how often they are ordered from
    else if (ends.length >= OFTEN && ends.length * 2 >= days.length) maybeLots.add(who);
  }
  /**
   * What is on its way from a supplier whose orders are on no file is the owner's to say, and it is so on the day they say
   * it: in the shops this was set by, an answer one day old already had 1 shop in 40 ordering what had been ordered since
   * (scripts/trial/ordinary_bench.mjs). After that day they are asked again, with what they said. wayOpen: who has to be
   * asked, and what they last said, or null.
   */
  const coming = new Map(), wayOpen = new Map(), answers = new Map(comingSaid(setup).filter((c) => c.day <= now).map((c) => [n.supplier(c.supplier), c]));
  // so is one of whom any bill lately was for no order on file, once the day they are usually ordered from has gone by with
  // none: some of what they are asked for is asked by phone, and that order may be one of them
  const partKept = [...covered].filter(([who, xs]) => {
    const none = xs.filter((x) => !x).length;
    if (unkept.has(who) || !none) return false;
    const days = [...new Set([...orders.filter((o) => o.who === who).map((o) => o.ordered), ...lines.filter((l) => l.who === who && l.qty > 0 && l.left === l.qty && l.when >= from).map((l) => plus(l.when, -Math.round(takes(who))))])].sort(), gap = middle(days.slice(1).map((d, i) => between(days[i], d)));
    return gap > 0 && between(days.at(-1), now) >= gap;
  }).map(([who]) => who);
  for (const who of [...unkept, ...partKept]) {
    const made = orders.filter((o) => o.made && o.who === who).map((o) => o.ordered).sort(), since = lines.filter((l) => l.who === who && l.qty > 0 && made.length && l.when > made[0]);
    // they order here now, and what is billed since is what was ordered here
    if (since.length && since.filter((l) => l.left !== l.qty).length * 2 >= since.length) continue;
    const c = answers.get(who), told = c && { day: c.day, lines: c.lines.map((l) => ({ item: n.itemOf({ code: l.code ?? l.item, what: l.item }), what: l.item, qty: l.qty })) };
    if (c?.day === now) coming.set(who, told); else wayOpen.set(who, told ?? null);
  }
  if (inLots.size) {
    const by = new Map();
    for (const l of lines) if (inLots.has(l.who) && l.item && counts.has(l.item)) by.set(l.item, l.who);
    for (const [item, who] of by) {
      const { how, last, end } = inLots.get(who), day = counts.get(item);
      // the bill after the count holds what came before it too
      const xs = (cameIn.get(item) ?? []).filter((x) => x.bill && x.bill.by === who && x.day > day && (end ? monthEnd(x.day) && month(x.day) === month(day) : x.day <= plus(day, 31))), many = xs.reduce((t, x) => t + x.qty, 0);
      if (many > 0) doubt(item, "billed", `${how}. ${num(many)} on their bill of ${said(xs[0].day)} are added to your count of ${said(day)}.`, many, 0, "Look if they were in when you counted.");
      // with no orders of theirs kept, what came since the last bill is on no file
      const from = day > last ? day : last;
      if (!asked.has(who) && !coming.has(who) && plus(from, LATE_BILL) < now) doubt(item, "unbilled", `${how}, so nothing that came since ${said(from)} is counted.`, -Infinity, 0, "Count it again, or send what came.");
    }
  }
  unbilled();
  /**
   * What came and is on no file. A supplier with no orders kept is known by its bills alone, so their last day is the last
   * day anything of theirs is known to have come: past the usual days between two, more may have, and no number holds. How
   * long after the goods they bill is asked once a supplier; until then what it could change is said.
   */
  function unbilled() {
    const gapOf = (days) => { const xs = [...new Set(days)].sort(), gs = xs.slice(1).map((d, i) => between(xs[i], d)); return gs.length >= 2 ? middle(gs) : null; };
    // no longer than they have gone before without an order is no sign that some are missing, where there are enough to say
    const longest = (days) => { const xs = [...new Set(days)].sort(), gs = xs.slice(1).map((d, i) => between(xs[i], d)); return gs.length >= 5 ? Math.max(...gs) : 0; };
    const recent = (xs, dayOf) => xs.filter((x) => dayOf(x) >= plus(now, -YEAR) && dayOf(x) <= now), all = recent(goods, (b) => b.when), end_ = all.reduce((m, b) => (b.when > m ? b.when : m), ""), every = gapOf(all.map((b) => b.when));
    const old = !end_ || between(end_, now) > Math.max(QUIET_FILE, OLD_FILE * (every ?? QUIET_FILE)), byItem = new Map(), sup = new Map();
    for (const b of all) if (b.item && b.qty > 0) under(byItem, b.item, b);
    for (const s of n.sheet ?? []) if (s.by) sup.set(s.item ?? s.code, s.by);
    const asks = orders.filter((o) => !o.made), lastAsk = asks.reduce((m, o) => (o.ordered > m ? o.ordered : m), ""), askGap = gapOf(asks.map((o) => o.ordered)), quietAsks = lastAsk && between(lastAsk, now) > Math.max(QUIET_FILE, OLD_FILE * (askGap ?? QUIET_FILE), longest(asks.map((o) => o.ordered)));
    // bought at least what has sold since they began to: a quiet spell is stock being sold down, not orders missing
    // from the file, where the shelf was counted at the end of it
    const uses = new Set(used.map((r) => r.code)), out = new Map(), sellsDown = (item, bs) => {
      if (!bs.length) return false;
      if (!out.size) for (const r of [...n.rows, ...used]) if (r.qty) under(out, r.code ?? r.what, r);
      return bs.reduce((t, b) => t + b.qty, 0) >= (out.get(item) ?? []).reduce((t, r) => t + (r.when >= bs[0].when && r.when <= now ? r.qty : 0), 0);
    };
    for (const [item, day] of counts) {
      const bs = byItem.get(item) ?? [], who = bs.at(-1)?.by ?? sup.get(item) ?? null, wait = between(day, now);
      if (!(n.sold.has(item) || uses.has(item)) || (!who && bs.length)) continue;
      const last = bs.at(-1)?.when ?? null, gap = gapOf(bs.map((b) => b.when)), many = middle(bs.map((b) => b.qty)) ?? 0;
      if (who && keptFrom(who, day)) { if (quietAsks && lastAsk > "" && (old || between(end_, now) > 2 * QUIET_FILE) && !(wait <= QUIET_FILE && between(lastAsk, now) <= SOLD_DOWN && sellsDown(item, bs))) doubt(item, "unbilled", `Your newest purchase order is of ${said(lastAsk)}${end_ ? ` and your newest bill of ${said(end_)}` : ""}. What was ordered or came since is not counted.`, -Math.max(many, 1) * Math.max(1, Math.floor(between(lastAsk, now) / Math.max(askGap ?? QUIET_FILE, 1)) - 1), 0, "Send your newer orders, or count it again.", null, false, { must: !bs.length && !orders.some((o) => o.item === item) }); continue; }
      const never = !bs.length && !orders.some((o) => o.item === item);
      // they keep orders, and stopped sending them: what is on its way of an item no paper names is on no file
      if (quietAsks && never) { doubt(item, "unbilled", `Your newest purchase order is of ${said(lastAsk)}, and no bill or order names this item. What was ordered or came since is not counted.`, -1, 0, "Send your newer orders and bills.", null, false, { must: true }); continue; }
      if (wait <= 0 || inLots.has(who)) continue;
      // what came and is on no bill yet is part of what the owner was asked, so once they have said it nothing of theirs is missing
      const told = coming.has(who);
      const lagged = lagOf(who), known = end_ && lagged > 0 ? plus(end_, -lagged) : end_, from = known > day ? known : day, open = between(from, now), due = gap ?? QUIET_FILE;
      if (!told && (old || lagged > 0) && open >= Math.min(due, QUIET_FILE)) { doubt(item, "unbilled", !end_ ? `No bill or purchase order says what came since your count of ${said(day)}.` : old ? `Your newest bill is of ${said(end_)}, so nothing that came since ${said(from)} is counted.` : `They bill about ${num(lagged)} days after the goods, so nothing that came since ${said(from)} is counted.`, -Infinity, 0, `${old ? "Send your newer bills" : "Send your purchase orders"}, or count it again.`, null, false, { blank: true }); continue; }
      // their bills stopped long ago and the count is days old: what came in those days is on no file
      if (!told && old && end_ && open > DAYS_OLD && bs.length) doubt(item, "unbilled", `Your newest bill is of ${said(end_)}, so nothing that came since ${said(from)} is counted.`, -many, 0, "Send your newer bills, or count it again.", null, true);
      // never on a bill of theirs, and no order either: whatever came since the count, no file says it
      if (!told && never && wait > DAYS_OLD && wait <= QUIET_FILE) { doubt(item, "unnamed", `No bill or purchase order names this item, so what came since your count of ${said(day)} is not counted.`, -1, 0, "Send their bills, or count it again."); continue; }
      if (!told && !bs.length && wait > QUIET_FILE) doubt(item, "unbilled", `No bill or purchase order says what came since your count of ${said(day)}.`, -Infinity, 0, "Send their bills, or count it again.", null, false, { blank: true });
      if (lagged != null || !bs.length) continue;
      const soon = bs.filter((b) => b.when > day && b.when <= plus(day, LATEST_BILL)), more = soon.reduce((t, b) => t + b.qty, 0), missing = Math.floor(Math.min(wait, LATEST_BILL) / (gap ?? QUIET_FILE / 2) + (gap >= MONTHLY ? 0.5 : 0)) * many;
      const ask = "Say how many days after the goods they bill.";
      if (more > 0) doubt(item, "bill_days", `You keep no orders with them, so ${num(more)} on ${soon.length === 1 ? `their bill of ${said(soon[0].when)}` : `their bills since ${said(soon[0].when)}`} are added to your count of ${said(day)}. If they bill late, some were on the shelf already.`, more, 0, ask, null, false, { supplier: who, twice: `${num(more)} billed ${soon.every((b) => b.when === soon[0].when) ? "" : "since "}${said(soon[0].when)}` });
      if (!told && missing > 0) doubt(item, "bill_days", `You keep no orders with them, so only what they have billed is counted. If they bill late, more came since your count of ${said(day)}.`, -missing, 0, ask, null, false, { supplier: who });
    }
  }
  for (const b of back) under(cameIn, b.item, { day: b.when, qty: -b.many, bill: b, back: true });

  // a name that is near one of the items and not surely it is said on that item, since what it brings is not counted
  const loose = [...unmatched.map((p) => ({ x: p, says: (y) => `${y.po ? `${y.po} has` : `An order of ${said(y.ordered)} has`} ${y.qty > 0 ? num(y.qty) : "some"} of "${y.what}", which may be this. It is not counted.`, less: -(p.qty ?? 0) })),
    ...goods.filter((b) => !stocked(b.item) && b.what && b.qty > 0 && b.when > since).map((b) => ({ x: b, says: (y) => `Their bill of ${said(y.when)} has ${num(y.qty)} of "${y.what}", which may be this. It is not counted.`, less: -b.qty })),
    ...(n.sheet ?? []).filter((s) => !n.sold.has(s.item ?? s.code) && s.what).map((s) => ({ x: s, says: (y) => `Your count has ${num(y.onHand)} of "${y.what}", which may be this. It is not counted.`, less: -s.onHand }))].filter((l) => l.x.what).slice(0, 300);
  if (loose.length) {
    const find = nearest(n.pool.map(([id, name]) => ({ ...readName(name), id })), (x) => x.id);
    for (const { x, says, less } of loose) { const hit = find({ ...readName(x.what), x }); if (hit.best && hit.score >= OFFER && !n.refused("item", x.what, hit.best.id)) doubt(hit.best.id, "name", says(x), less, 0, "Look if it is the same item."); }
  }
  for (const s of n.sheet ?? []) if (s.loose) doubt(s.item, "name", `Your count calls it ${s.code}. It is counted by its name.`, s.onHand, 0, "Look if it is the same item.");
  for (const p of posOut) if (p.loose && p.to_come !== 0) doubt(p.item, "name", `${p.po ?? `The order of ${said(p.ordered)}`} calls it ${p.code}. It is counted by its name.`, p.to_come ?? 0, 0, "Look if it is the same item.");
  return { rows: salesOut, asks, byBox, per, ones: { rows: ones.rows.size && rows ? rows.map((r) => ones.rows.get(r) ?? r) : rows, bills: ones.bills.size && bills ? bills.map((b) => ones.bills.get(b) ?? b) : bills }, filled, unkept, partly: new Set(partKept), coming, wayOpen, lots: new Set([...inLots.keys(), ...maybeLots]), lagOf, bills: goods, all: n.bills, sheet: n.sheet, pos: pos ? posOut : null, unsized, in: cameIn, doubts, unmatched, ahead, now, supplier: n.supplier };
}, 4);
/** now: the real day, where the caller knows it and the files don't carry it. Files read here once are not read again. */
export const cameOf = (inputs, asOf = null, now = null) => inputs?.came ?? read(inputs ?? {}, (now ?? nowOf(inputs, asOf)) || newest(inputs));
/**
 * The invoices and the bills with every line in the unit its item is sold in: { rows, bills }, the arrays given where nothing
 * had to change. Whatever reads what one costs or sells for reads these, so a box's price is never taken for the price of one.
 */
export const inOnes = (inputs, asOf = null, now = null) => (inputs?.bills?.length ? cameOf(inputs, asOf, now).ones ?? inputs : { rows: inputs?.rows, bills: inputs?.bills });
/** With no invoice and no day given, the newest day the other files have. */
const newest = (i) => [...(i?.sheet ?? []).map((s) => s.counted), ...(i?.pos ?? []).map((p) => p.received ?? p.ordered), ...(i?.bills ?? []).map((b) => b.when)].filter(Boolean).sort().at(-1) ?? "2000-01-01";
