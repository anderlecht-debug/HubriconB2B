/**
 * One unit for each item (docs/build/DOCUMENTS.md, "Boxes and eaches"). A supplier bills 2 boxes at $95 and the shop sells
 * them one by one at $2: read as they stand, 2 came in where 200 did. Every bill, order, count and sale of an item is put
 * into the unit it is sold in here, once, before anything is added up or any cost is read. What can't be settled is asked.
 *
 *   inOneUnit({ rows, bills, sheet, pos, told, counts, used })   -> { rows, bills, sheet, pos, asks, kept, per, open }
 *       told    Map of item to { n, sure }: what the owner said one of theirs holds (1: it is the same), sure once it was
 *               said again after the files were shown to say otherwise
 *       used    what a maker's sales use up of each material, as lines (lib/made_of.js). A material has no selling price: what was
 *               bought beside what was used is all there is to tell its unit by
 *       asks    Map of item to { by, word, cost, price, pack, sold, why, told, order, used }, what is asked: how many come in one
 *       kept    the same of an item whose answer the owner gave twice: it stands, and the files still say otherwise
 *       per     Map of item to { n, word, by }, where one the way it is bought is n the way it is sold
 *       open    Set of the bill lines whose unit is not known, so their price is the price of nobody knows what
 *       loose   Set of the bill and order lines left as they stand, since nobody can say how many are in one. asks' least: the
 *               fewest one of them can hold, by what it costs beside what one sells for, what their words can mean, and what sold beside what came
 *       A line put into the sold unit carries per, how many of them one of its own was.
 *   countedBy(line)   -> { unit, each, by, holds }, what the line's own quantity, price and amount say between them
 *
 * Each line is read by itself, since a supplier changes from singles to cases between one bill and the next:
 *   1. Quantity times price is the amount, or it is not. 1,000 at $14 that come to $140 are 1,000 single ones priced by the
 *      hundred, whatever the unit column says. 2 at $0.95 that come to $190 are 2 boxes of 100.
 *   2. The two files name their units, or the unit or the name says how many are in one, and the price and the quantities
 *      do not say otherwise. A pack counts in what the item is sold by: 15 to a case is 15 dozen or 15 eggs, whichever comes
 *      out whole, costs less than it sells for and fits what sold. Where both do or neither, it is asked.
 *   3. What one costs, beside what it sells for and beside the item's other bills; what came in beside what was sold.
 *   4. An order has no price: it is read beside the bills it was billed on, then beside how many are usually bought.
 *   5. What the owner said. Where the files say otherwise it is asked once more, and then it stands.
 * Pure: no clock, no storage, no network.
 */
import { centsEach } from "./unit_cost.js";
import { inOne, measure, packIn, packsIn, unitOf } from "./unit_words.js";

/** A quantity as its supplier counts it: "2 boxes of 100", "18 hundred", or "in ones" where it is no whole number of them. */
export function boxesSaid(qty, box) {
  const n = (x) => Number(x).toLocaleString("en-US"), k = qty / box.n, whole = Math.abs(k - Math.round(k)) < 1e-9;
  if (NUMBERS.has(box.word)) return whole ? boxesOf(Math.round(k), box.word) : n(qty);
  return whole ? `${boxesOf(Math.round(k), box.word)} of ${n(box.n)}` : `${n(qty)} single ones, ${n(box.n)} to a ${box.word}`;
}
/** So many boxes, and nothing of what is in one: "5 boxes", "1 case", "3 hundred". */
export function boxesOf(k, word) {
  const many = NUMBERS.has(word) || k === 1 ? word : /(x|s|ch|sh)$/.test(word) ? `${word}es` : `${word}s`;
  return `${Number(k).toLocaleString("en-US", { maximumFractionDigits: 1 })} ${many}`;
}
/** Words for a number of things and not for something they come in. */
const NUMBERS = new Set(["hundred", "thousand"]);
/** What several of a thing come in, and no measure or number of them. */
const COMES_IN = new Set(["bx", "cs", "ct", "pk", "bg", "bdl", "plt", "tray", "set", "rm", "sl"]);
/** A day is read again for every order beside every bill, so each is worked out once. */
export function kept(work, most = 20000) { const m = new Map(); return (x) => { let y = m.get(x); if (y === undefined) { if (m.size >= most) m.clear(); m.set(x, (y = work(x))); } return y; }; }
const middle = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; }, sum = (xs) => xs.reduce((t, x) => t + x, 0);
const under = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
const times = (a, b) => Math.abs(Math.log(a / b)), dayOf = kept((d) => Date.parse(d) / 864e5);

/** Of what an item sells for, what it costs at most shops: between these, the two are priced for the same thing. */
const USUAL = { low: 0.12, high: 1 };
/** A cost over this many times the price is of something bigger, and under this share of it of something smaller. */
const DEAR = 3, CHEAP = 0.02;
/** What sold beside what came in over as many orders as this: between the two shares it is one unit, past the third it is not. */
const FLOW = { orders: 4, same: [0.6, 1.67], other: 3 };
/** An order that lasts under this share of the days to the next, of an item sold at least so often, was not for single ones. */
const SCANT = { share: 3, sales: 5 };
/** One item's prices this many times apart are for two units; two readings no further apart than near are the same. */
const APART = 2.5, NEAR = 1.6;
/** Beside how many are usually bought, an order may be this many times more or less; past far it is counted another way. */
const USUALLY = { near: 3, far: 4, lately: 8 };
/** Goods are bought for about this many days at a time, and one reading has to be this many times nearer to it than the other. */
const MONTH = 30, PLAIN = 3;
/** An order placed before this share of the last one of the usual size was used up, by what was sold or else bought, tops it up. */
const TOPS_UP = 0.6;
/** The newest this many purchases say how it is bought now. A bill belongs to an order placed no more days than this before it. */
const LATELY = 3, BILLED = 60;
/** A count or an order that would last longer than this many days, where the smaller reading would not, is of single ones. */
const YEARS = 540;
/** Prices are quoted by these many. */
const QUOTED = [100, 1000];
const ONE = { word: "ea", per: 1 };
/**
 * What came in, sold and is left agree on a size where no other likely one could be right: what was there can't have been under
 * none, so one bought holds at most what was left and sold since it came, over how many came. TWO: under this many times the
 * size it is read at, twice as many is not possible. OVER: nor is it proven where this many times what came was gone, two orders on the shelf at the start allowed for.
 * GONE_BY: a bill this few days before the count may be of goods still to come.
 */
const TWO = 1.9, GONE_BY = 7, OVER = 1.35;
/** A bill of more than this many times the usual lot is one of a kind, or a slip: it counts as one lot, so it can't prove a size by itself. */
const LOTS = 3;
/** Two ways of buying one item whose price for one is no further apart than this are of the same thing. */
const KIN = 1.3;

/**
 * What a line's own three numbers say. each: the price of one of what it counts, in cents. by: how many the price is for,
 * where it is not one. holds: how many single ones are in one of what it counts, where the price is for a single one.
 */
export function countedBy(r) {
  const unit = unitOf(r.unit), price = centsEach(r), qty = Math.abs(r.qty ?? 0), all = r.veiled ? 0 : Math.abs(r.cents ?? 0);
  if (!(qty > 0) || !(all > 0) || !(price > 0) || r.worked) return { unit, each: price > 0 ? price : qty > 0 && all > 0 ? all / qty : null, by: 1, holds: null };
  // a price kept to the cent is off by up to half of one on each
  const comes = (to) => Math.abs(to - all) <= 1 + 0.002 * all + (r.unitExact == null && price < 1000 ? (0.5 * to) / price : 0);
  if (comes(qty * price)) return { unit, each: price, by: 1, holds: null };
  const by = [unit?.per, ...QUOTED].find((n) => n > 1 && comes((qty * price) / n));
  if (by) return { unit: ONE, each: price / by, by, holds: null };
  const holds = Math.round(all / qty / price);
  if (holds >= 2 && comes(qty * price * holds)) return { unit, each: all / qty, by: 1, holds };
  return { unit, each: price, by: 1, holds: null };
}

export function inOneUnit({ rows, bills, sheet, pos, told = new Map(), counts = new Map(), used = [] }) {
  const none = { rows, bills, sheet, pos, asks: new Map(), kept: new Map(), per: new Map(), open: new Set(), loose: new Set(), unproven: new Map() }, loose = none.loose;
  const bought = new Map();
  for (const b of bills ?? []) if (b.item && !(b.qty === 0)) under(bought, b.item, { at: b.when, who: b.by, row: b, bill: true, back: b.credit || b.qty < 0, ...countedBy(b) });
  for (const p of pos ?? []) if (p.item && !p.made) under(bought, p.item, { at: p.ordered, who: p.by, row: p, bill: false, unit: unitOf(p.unit), each: null, by: 1, holds: null });
  if (!bought.size && !(sheet ?? []).some((s) => s.unit)) return none;
  const sold = soldAs(rows, bought, used), counted = new Map();
  for (const s of sheet ?? []) if (s.unit && (s.item ?? s.code)) under(counted, s.item ?? s.code, s);
  const usual = usualShare(bought, sold), every = orderedEvery(pos), shelf_ = new Map(), end = [...rows, ...used].reduce((m, r) => (r.when > m ? r.when : m), "");
  for (const c of sheet ?? []) if ((c.item ?? c.code) && c.counted === counts.get(c.item ?? c.code)) under(shelf_, c.item ?? c.code, c);

  const asks = new Map(), kept = new Map(), small = new Map(), per = new Map(), open = new Set(), unproven = new Map(), factor = new Map(), saleLine = new Map(), quoted = new Map();
  for (const [item, lines] of bought) {
    const s = sold.get(item) ?? null, own = told.get(item) ?? null;
    // what the count is in says it only where the sales say nothing, and is no word on what they are in
    // and a shelf counted by the case says nothing of how it is sold: that is for the bills, the prices and what sold to say
    const firm = Boolean(s?.units.size), shelfIn = unitOf(counted.get(item)?.[0]?.unit) ?? null, base = firm ? [...s.units.values()].sort((a, b) => b.n - a.n)[0] : shelfIn && COMES_IN.has(shelfIn.word) ? null : shelfIn, day = counts.get(item) ?? null;
    const it = { s, base, firm, day, end, left: day ? sum((shelf_.get(item) ?? []).map((x) => x.onHand)) : null, inOwn: middle((s ? [...s.names] : []).map((x) => packIn(x)).filter(Boolean)), usual, own, price: s?.price ?? null, pace: s?.pace ?? null, used: Boolean(s?.used && !(s.price > 0)), every };
    const ways = readBills(lines.filter((l) => l.bill), it);
    readOrders(lines.filter((l) => !l.bill), ways, it, every);
    // a unit on the sales that is not the usual one
    const other = s ? otherSales(s, base, own?.n ?? null, it.price, ways) : null;
    for (const l of s?.quoted ?? []) saleLine.set(l, 1);
    for (const [l, f] of other?.lines ?? []) saleLine.set(l, f);
    const shelf = readCount(counted.get(item) ?? [], lines, it);
    for (const [x, f] of shelf.known) factor.set(x, f);
    // what is left is in the unit it is sold in from here on, and not known where the count's isn't
    if (shelf.open) it.left = NaN; else if (shelf.known.length && it.left != null) it.left = sum((shelf_.get(item) ?? []).map((x) => x.onHand * (factor.get(x) ?? 1)));

    // only how it is bought now, and what the count and the shelf rest on, has to be known
    const recent = new Set(lines.filter((l) => l.at && !l.back).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, LATELY)), after = counts.get(item) ?? "";
    const matters = (l) => recent.has(l) || (l.bill ? l.at > after : !l.row.received || l.row.received > after);
    const unknown = lines.filter((l) => l.f == null && matters(l)), says = own ? otherwise(lines.filter(matters), it) : null, against = own?.sure ? null : says;
    if (own?.sure && says) kept.set(item, { told: own.n, by: says.line.who, word: says.line.unit?.word ?? null, one: says.one ?? null, against: says.says ?? null, came: says.came ?? null, sales: says.sales ?? null, price: it.price, used: it.used });
    if (unknown.length || shelf.open || other?.ask || against) {
      const l = against?.line ?? unknown.find((x) => x.bill) ?? unknown[0] ?? null, way = l?.way ?? null;
      asks.set(item, { billed: l ? l.bill : null, by: l?.who ?? null, word: l?.unit?.word ?? (shelf.open?.word === "ea" ? base?.word : shelf.open?.word) ?? other?.word ?? null, sold: base?.word ?? null, says: way?.says ?? [], cost: l?.each ?? null, price: it.price, less: way?.is === "less", used: it.used, least: against || other?.ask || shelf.open || !l?.bill || way?.is === "less" ? 1 : fewest(way, lines, it),
        pack: (sheet ?? []).findLast?.((x) => (x.item ?? x.code) === item && x.casePack > 1)?.casePack ?? null, told: against ? own.n : null, one: against?.one ?? null, against: against?.says ?? null, came: against?.came ?? way?.flow?.came ?? null, sales: against?.sales ?? way?.flow?.out ?? null, order: l && !l.bill ? { qty: l.row.qty, day: l.at, usual: l.usual ?? null } : null,
        why: against ? "told" : !l ? (shelf.open ? "count" : "sales") : l.unit && l.unit.word !== "ea" ? "unit" : !l.bill ? "order" : way?.dear >= DEAR ? "price" : way?.apart ? "changed" : "flow" });
    }
    // one of the usual size placed since says the small one was only small, and one placed just before that it topped it up
    const full = lines.filter((x) => !x.bill && !x.small && x.at && x.f > 0 && x.row.qty > 0), ds = full.map((x) => dayOf(x.at)), aDay = it.pace ?? sum(full.map((x) => x.row.qty * x.f)) / Math.max(1, Math.max(...ds) - Math.min(...ds));
    const topped = (l) => full.some((x) => x.at > l.at || (dayOf(l.at) - dayOf(x.at)) * aDay < TOPS_UP * x.row.qty * x.f);
    const few = asks.has(item) ? null : lines.filter((l) => l.small && l.f != null && matters(l) && !topped(l)).at(-1);
    if (few) small.set(item, { qty: few.row.qty, now: few.row.qty * few.f, day: few.at, usual: few.usual });
    for (const l of lines) { if (l.f == null) { loose.add(l.row); if (l.bill) open.add(l.row); } else if (l.f !== 1 || l.by !== 1 || l.holds) factor.set(l.row, l.f); if (l.row.worked && l.by > 1) quoted.set(l.row, l.by); }
    // a bill of now that nobody can read: until it is, nothing says what one of the item costs
    if (against?.line.bill || unknown.some((l) => l.bill)) for (const l of lines) if (l.bill) open.add(l.row);
    if (!asks.has(item)) {
      // one never sold or used is counted in nothing its bills could differ from
      const box = boughtBy(lines), w = s ? unsettled(lines.filter((l) => l.f != null && !l.back && matters(l)), lines, it, shelf.known) : null;
      if (box) per.set(item, box);
      if (w) unproven.set(item, { billed: w.line.bill, by: w.line.who ?? null, word: w.line.unit?.word ?? null, sold: base?.word ?? null, cost: w.line.each ?? null, price: it.price, used: it.used, says: w.says, ...(w.came != null ? { came: w.came, sales: w.sales } : {}),
        pack: (sheet ?? []).findLast?.((x) => (x.item ?? x.code) === item && x.casePack > 1)?.casePack ?? null, told: null, one: null, order: null, why: w.says.length > 1 ? "either" : "unproven" });
    }
  }
  if (!factor.size && !saleLine.size) return { ...none, asks, kept, small, per, open, unproven };
  const put = (xs, as) => (xs ? xs.map((x) => { const f = factor.get(x); return f == null ? x : as(x, f); }) : xs), of = (x, n) => (x == null ? x : round(x * n));
  const billed = (x, f) => { const y = f === 1 ? { ...x } : { ...x, qty: of(x.qty, f), per: f }, c = countedBy(x); if (c.each > 0 && (f !== 1 || c.by !== 1)) Object.assign(y, priceOf(c.each / f)); const by = quoted.get(x); if (by) Object.assign(y, priceOf(c.each / by), { cents: Math.round(x.cents / by) }); if (open.has(x)) open.add(y); return y; };
  return { rows: saleLine.size ? rows.map((r) => { const f = saleLine.get(r); if (f == null) return r; const c = countedBy(r), y = f === 1 ? { ...r } : { ...r, qty: of(r.qty, f), per: f }; return Object.assign(y, c.each != null && (f !== 1 || c.by !== 1) ? priceOf(c.each / f) : {}); }) : rows,
    bills: put(bills, billed), pos: put(pos, (x, f) => ({ ...x, qty: of(x.qty, f), per: f, ...(x.got != null ? { got: of(x.got, f) } : {}) })), sheet: put(sheet, (x, f) => ({ ...x, onHand: of(x.onHand, f), per: f })), asks, kept, small, per, open, loose, unproven };
}
const round = (x) => Math.round(x * 1e6) / 1e6;
const priceOf = (cents) => ({ unitCents: Math.round(cents), unitExact: Math.round(cents * 1e4) / 1e6 });

/** What single ones are counted out of. A pack, a set or a sleeve is counted as the one thing it is. */
const CASED = new Set(["cs", "bx", "ct"]);
/** What is sold by the box, by the unit on most of its sales: Map of the item to { word, n }, n how many are in one where that unit says it. */
export function soldInBoxes(rows) {
  const by = new Map(), out = new Map();
  for (const r of rows ?? []) { const u = r.unit ? unitOf(r.unit) : null; if (u && r.qty > 0) under(by, r.code ?? r.what, u); }
  for (const [item, us] of by) { const boxes = us.filter((u) => CASED.has(u.word)), u = boxes.at(-1); if (boxes.length * 2 > us.length) out.set(item, { word: u.word, n: u.per > 1 ? u.per : null }); }
  return out;
}

/** What each item bought sells for, in what unit, and how many a day. */
function soldAs(rows, bought, used = []) {
  // what sells has a price to go by. Only what never does is read by what was used of it
  const fileFrom = [...rows, ...used].reduce((m, r) => (r.when < m ? r.when : m), "9"), sold = new Map(), marked = rows.some((r) => r.unit), sells = new Set(used.length ? rows.flatMap((r) => (r.cents > 0 ? [r.code ?? r.what] : [])) : []);
  for (const r of used.length ? [...rows, ...used.filter((u) => !sells.has(u.code ?? u.what))] : rows) {
    const id = r.code ?? r.what;
    if (!bought.has(id) || !(r.qty > 0)) continue;
    const x = sold.get(id) ?? sold.set(id, { lines: [], units: new Map(), names: new Set(), quoted: [], first: r.when, last: r.when, used: false }).get(id);
    if (r.used) x.used = true;
    x.lines.push(r); x.names.add(r.what);
    if (r.when < x.first) x.first = r.when;
    if (r.when > x.last) x.last = r.when;
    // priced by the hundred and sold by the one
    const c = countedBy(r);
    if (c.by !== 1) x.quoted.push(r);
    if (marked && r.unit) { const u = c.unit; if (u) { const k = `${u.word}/${u.per ?? ""}`, had = x.units.get(k); if (had) had.n++; else x.units.set(k, { ...u, n: 1 }); } }
  }
  for (const x of sold.values()) { x.fileFrom = fileFrom; x.price = middle(x.lines.flatMap((r) => (r.cents > 0 && !r.veiled ? [r.cents / r.qty] : []))); x.pace = x.lines.length >= SCANT.sales ? sum(x.lines.map((l) => l.qty)) / (dayOf(x.last) - dayOf(x.first) + 1) : null; }
  return sold;
}
/** What this shop's costs usually are of its prices, from the items nothing is odd about. */
function usualShare(bought, sold) {
  const xs = [];
  for (const [item, ls] of bought) { const c = middle(ls.flatMap((l) => (l.bill && !l.back && l.each > 0 ? [l.each] : []))), v = c / sold.get(item)?.price; if (v > USUAL.low && v < USUAL.high) xs.push(v); }
  return xs.length >= 5 ? middle(xs) : 0.6;
}
/** Days between the orders to each supplier. */
function orderedEvery(pos) {
  const days = new Map();
  for (const p of pos ?? []) if (!p.made && p.by && p.ordered) under(days, p.by, p.ordered);
  return (who) => { const ds = [...new Set(days.get(who) ?? [])].sort(), gs = ds.slice(1).map((d, i) => dayOf(d) - dayOf(ds[i])); return gs.length ? middle(gs) : 7; };
}

// ── bills ──
/**
 * An item's bills, each with f, how many sold ones are in one of what it counts, or null where it has to be asked. Read first
 * as ways of buying it: one supplier, one unit, one price give or take. -> the ways
 */
function readBills(lines, it) {
  priced(lines, it);
  const by = new Map(), backs = lines.filter((l) => l.back), keyOf = (l) => `${l.who}|${l.unit ? `${l.unit.word}/${l.unit.per ?? ""}` : ""}|${l.holds ?? ""}`;
  for (const l of lines) if (!l.back) under(by, keyOf(l), l);
  const ways = [...by.values()].flatMap(byPrice);
  // where all of it costs about the same, all of it says how many came in beside what was sold
  const costs = ways.map((w) => w.each).filter(Boolean), alike = costs.length === ways.length && Math.max(...costs) < APART * Math.min(...costs) && new Set(ways.map((w) => w.unit?.word ?? "")).size === 1, flow = alike ? flowOf(lines, it.s?.lines) : null;
  it.unsaid = false;
  for (const w of ways) if (!saidOf(w, it).length) it.unsaid = true;
  for (const w of ways) { w.dear = w.each > 0 && it.price > 0 ? w.each / it.price : null; w.flow = flow; w.is = evidence(w, it); w.f = holds(w, it); }
  // one way beside another that is settled: what one costs there says how many are in one here
  const known = ways.filter((w) => w.f != null && w.each > 0 && (w.sure || w.is === "same" || (w.dear > USUAL.low && w.dear < USUAL.high * 1.5))), one = middle(known.map((w) => w.each / w.f));
  for (const w of ways) if (w.each > 0 && one > 0 && !w.sure) {
    const more = w.each / one, could = [1, it.own?.n, ...(w.says ?? []), w.unit?.per, packOf(w, it), 1 / (it.own?.n || 1)].filter((n) => n > 0), best = could.reduce((m, n) => (times(more, n) < times(more, m) ? n : m));
    if (known.includes(w) && known.length === 1) continue;
    if (times(more, best) <= Math.log(NEAR)) w.f = best;
    else if (more >= APART || more <= 1 / APART) w.f = it.own?.sure ? it.own.n : null, w.apart = true;
  }
  if (it.own?.sure && it.own.n === 1) for (const w of ways) w.f = 1;
  for (const w of ways) { if (w.lines.some((l) => l.unsaid)) w.f = null; for (const l of w.lines) { l.f = w.f; l.way = w; } }
  // a credit gives money back, so its price is not what one cost: it counts as the bills beside it do
  for (const l of backs) {
    const theirs = ways.filter((w) => keyOf(w.lines[0]) === keyOf(l)), like = theirs.filter((w) => l.each > 0 && w.each > 0 && times(l.each, w.each) < Math.log(NEAR)), from = like.length ? like : theirs.length ? theirs : ways.filter((w) => w.lines[0].who === l.who);
    const w = from.reduce((m, x) => (m && gapTo(m.lines, l) <= gapTo(x.lines, l) ? m : x), null);
    l.f = w ? w.f : l.unit?.per > 1 ? holds({ lines: [l], unit: l.unit, holds: l.holds, dear: null, flow: null, is: null }, it) : 1; l.way = w;
    w?.lines.push(l);
  }
  return ways;
}
/**
 * 1,000 C at $14 with no amount beside it: 1,000 of them at $14 a hundred, or 1,000 hundreds? What was sold beside what came
 * in says, else how long each would last, and where neither does it is asked (unsaid). As single ones each line's price is for
 * so many of them (by).
 */
function priced(lines, it) {
  const by = new Map();
  for (const l of lines) if (l.row.worked && l.unit?.per > 1 && QUOTED.includes(l.unit.per) && ["c", "m"].includes(l.unit.word) && l.row.qty > 0) under(by, `${l.who}|${l.unit.word}`, l);
  for (const g of by.values()) {
    const per = g[0].unit.per, own = it.own?.n ?? null, flow = flowOf(g, it.s?.lines), days = it.pace > 0 ? middle(g.map((l) => l.row.qty)) / it.pace : null, off = (n) => (flow ? times(flow.ratio, n) : times(days * n, MONTH)), nearer = off(1) - off(per);
    // too new to say: a hundred hundreds or more is asked, and 10 C is plain
    const blind = !flow && days == null;
    if (own == null && (blind ? g.some((l) => l.row.qty >= per) : Math.abs(nearer) < Math.log(PLAIN))) for (const l of g) l.unsaid = true;
    else if (own != null ? own === 1 : !blind && nearer < 0) for (const l of g) { l.unit = ONE; l.by = per; if (l.each > 0) l.each /= per; }
  }
}
/** Bills of one supplier in one unit, apart where their prices are too far apart to be of the same thing. */
function byPrice(lines) {
  const xs = lines.filter((l) => l.each > 0).sort((a, b) => a.each - b.each), out = [];
  for (const l of xs) if (out.length && l.each < APART * out.at(-1).at(-1).each) out.at(-1).push(l); else out.push([l]);
  if (!out.length) return [{ lines, unit: lines[0].unit, holds: lines[0].holds, each: null }];
  // a line with no price goes with the ones nearest in time
  for (const l of lines) if (!(l.each > 0)) out.reduce((m, g) => (gapTo(g, l) < gapTo(m, l) ? g : m)).push(l);
  return out.map((g) => ({ lines: g, unit: g[0].unit, holds: g[0].holds, each: middle(g.filter((l) => l.each > 0 && !l.back).map((l) => l.each)) ?? g.find((l) => l.each > 0).each }));
}
const gapTo = (g, l) => Math.min(...g.map((x) => (x.at && l.at ? Math.abs(dayOf(x.at) - dayOf(l.at)) : Infinity)));
/** One number a column or a name gives for what is in one, where the shop's own name for it doesn't say the same. */
function packOf(w, it) {
  const col = middle(w.lines.map((l) => l.row.pack).filter((n) => n > 1));
  if (col) return col;
  const n = middle(w.lines.map((l) => packIn(l.row.what)).filter(Boolean));
  return n && !(it.s ? [...it.s.names] : []).some((x) => packIn(x) === n) ? n : null;
}
/** Which of two readings the price and the quantities are nearer to, or null where neither says or they say it of neither. */
function nearer(w, it, a, b) {
  const off = (n) => (w.dear > 0 ? times(w.dear / n, it.usual) : 0) + (w.flow?.orders >= 2 ? times(w.flow.ratio, n) : 0);
  if (!(w.dear > 0) && !(w.flow?.orders >= 2)) return null;
  return Math.abs(off(a) - off(b)) > Math.log(2) ? (off(a) < off(b) ? a : b) : null;
}
/** Every size one of this way of buying it can have by its own words: its unit, a column, or what its name has and the shop's own doesn't. */
function saidOf(w, it) {
  const { base } = it, own = base?.word === "ea" ? null : it.inOwn, l = w.lines[0], u = w.unit, by = (x) => inOne(x, base, own);
  if (w.holds) return by({ word: u?.word ?? "bx", per: w.holds, n: w.holds });
  const mine = by(u), bare = u && u.word !== "ea" && u.n == null && !mine.length, col = middle(w.lines.map((x) => x.row.pack).filter((n) => n > 1));
  if (mine.length && u.word !== "ea") return mine;
  // billed one by one beside a case size: the size is only told
  if (col && u?.word !== "ea" && (!u || bare || !base)) return by({ word: u?.word ?? "bx", per: col, n: col });
  // a size in a name ("Steel pail, 5 gal") may only be what the thing is, and one never sold or used is counted in nothing else
  if (!it.s) return mine;
  const ours = new Set((it.s ? [...it.s.names] : []).flatMap((x) => packsIn(x).map((p) => `${p.n ?? p.word}/${p.of ?? ""}`))), named = [...new Set([...new Set(w.lines.map((x) => x.row.what ?? ""))].flatMap((x) => packsIn(x)).filter((p) => !ours.has(`${p.n ?? p.word}/${p.of ?? ""}`)).flatMap((p) => { const xs = by(bare && !p.word ? { ...p, word: u.word } : p); return !base && xs.length && measure(p.of) ? [...xs, 1] : xs; }))];
  // billed "each" with a pack in the name: one, or one pack
  return u?.word === "ea" && !l.bill ? mine : [...new Set([...mine, ...named])];
}
/** How many sold ones are in one of this way of buying it, or null where it has to be asked. sure: the files say it outright. */
function holds(w, it) {
  const { base, own } = it, u = w.unit, named = own?.n ?? null, says = (w.says = saidOf(w, it)), alike = u && base && u.word === base.word && says.length === 1 && says[0] === 1;
  if (alike) { w.sure = it.firm; w.stated = it.firm; return 1; }
  if (named && says.includes(named)) { w.told = true; return named; }
  if (says.length === 1) {
    const f = says[0];
    // the owner said another number, and nothing else is bought in a way that number could be for
    if (named && f !== 1 && !it.unsaid) { w.against = f; w.told = true; return named; }
    if (f === 1) { if (named && w.is === "more") { w.told = true; return named; } w.stated = Boolean(it.firm || !base); return w.is === "more" || w.is === "less" ? null : 1; }
    // a number beside a unit may only say how it is priced, or what the shop's own box holds
    const is = w.is === "same" && w.flow && !(u?.word && base && it.firm && base.word === "ea" && NUMBERED.has(u.word)) ? 1 : nearer(w, it, 1, f);
    if (is === 1 && !measured(u, base)) return 1;
    w.stated = true; w.sure = Boolean(w.holds) || is === f;
    return measured(u, base) ? f : paid(w, f, named);
  }
  if (says.length > 1) {
    const f = oneOf(w, it, says);
    if (f != null) w.stated = true;
    return f ?? named;
  }
  if (named) w.told = true;
  if (u && base) {
    if (named) return u.word === "ea" ? 1 / named : named;
    return w.is === "same" && w.flow && u.word !== "ea" && base.word !== "ea" ? 1 : null;
  }
  if (w.is === "same") return 1;
  // nothing but the balance speaks of a material, and the owner's word goes before a balance that says nothing
  if (named && it.used) return named;
  if (named) return named === 1 ? 1 : w.is === "less" ? 1 / named : w.is === "more" || (u && u.word !== "ea") || (w.dear != null && times(w.dear / named, it.usual) < times(w.dear, it.usual)) ? named : 1;
  if (w.is === "more" || w.is === "less") return null;
  return u && u.word !== "ea" && w.dear == null && !(w.flow && w.flow.ratio >= FLOW.same[0] && w.flow.ratio <= FLOW.same[1]) ? null : 1;
}
/** A pound beside a kilo: nothing has to be known of the item to put one into the other. */
const measured = (u, base) => Boolean(u && base) && measure(u.word) && measure(base.word);
/** Which of several sizes its own words allow, where the price and what sold leave one of them and rule the others out, or null. */
function oneOf(w, it, says) {
  const b = it.day && w.lines.every((l) => l.at) ? bounds(w.lines, [], it, () => 1) : null, paidFor = says.filter((x) => !(w.dear > 0) || (w.dear / x > USUAL.low / 2 && w.dear / x <= USUAL.high));
  // the price rules out all but one: it stands unless far more came than ever sold. Else what came beside what sold has to, over two orders or more
  if (paidFor.length === 1 && w.dear > 0) return !b || paidFor[0] <= b.most * FLOW.same[1] ? paidFor[0] : null;
  const fits = b?.orders >= 2 ? paidFor.filter((x) => x <= b.most * 1.1 && x >= b.least / 1.1) : [];
  // a size at which one costs all it sells for is no answer the balance can give by itself
  return fits.length === 1 && !(w.dear / fits[0] >= USUAL.high) ? fits[0] : null;
}
/**
 * The most and the least one of these lines can hold by what came in, sold and was left when it was counted, others being the
 * item's other purchases, each at the size it is read at. most: from any purchase to the count, what came is what sold and what
 * is left, less what was there before, which is never under none. A bill of the last days may be of goods still to come, so it
 * counts for nothing. least: the same over the whole stretch, with two orders' worth on the shelf when it began.
 */
function bounds(lines, others, it, at) {
  const { s, day, end } = it;
  if (!s || !day || !(it.left >= 0)) return null;
  const seen = new Set(), once = (l) => { const k = l.row.no ?? l.row.bill ?? l.row.po; if (k == null) return true; const x = `${k}|${l.at}|${l.row.qty}|${l.row.cents ?? ""}`; return seen.has(x) ? false : Boolean(seen.add(x)); };
  const till = dayOf(day), ok = (l) => l.at && l.at >= s.fileFrom && l.row.qty && dayOf(l.at) <= till && once(l), mine = lines.filter(ok), rest = others.filter(ok), days = [...new Set(mine.filter((l) => l.row.qty > 0 && till - dayOf(l.at) >= GONE_BY).map((l) => l.at))].sort();
  if (!days.length) return null;
  const lot = middle(mine.filter((l) => l.row.qty > 0).map((l) => l.row.qty));
  // sales the files don't hold yet when it was counted, at its pace
  const lacking = Math.max(0, till - dayOf(end)) * (it.pace ?? 0), put = (xs, from, f) => sum(xs.filter((l) => l.at >= from && till - dayOf(l.at) >= GONE_BY).map((l) => (l.row.qty > LOTS * lot ? lot : l.row.qty) * f(l)));
  const all = days.map((from) => { const came = put(mine, from, at), out = it.left + lacking + sum(s.lines.filter((r) => r.when >= from && r.when <= day).map((r) => r.qty)) - sum(rest.filter((l) => l.at >= from).map((l) => l.row.qty * l.f)); return came > 0 ? { x: out / came, came, out } : null; });
  const some = all.filter(Boolean);
  return some.length ? { most: Math.min(...some.map((x) => x.x)), least: all[0] ? all[0].x / (1 + 2 / days.length) : 0, orders: days.length, ...all[0] } : null;
}
/**
 * The fewest one of a way of buying it can hold: nobody sells for less than it cost them, it is one of those their words can
 * mean, and what sold came from somewhere. That last is the weakest, since goods can be here and on no bill: on the random
 * shops it came out up to nearly twice what one held, so it counts by half, and only where there were several bills. Never under one.
 */
function fewest(w, lines, it) {
  const b = bounds(lines.filter((l) => l.way === w && l.bill && !l.back), lines.filter((l) => l.bill && l.way !== w && l.f != null), it, () => 1);
  return Math.max(1, w.dear > 0 ? w.dear : 0, b?.orders >= 3 ? b.least / 2 : 0, w.says?.length ? Math.min(...w.says) : 0);
}
/** The first way it is bought now whose size nothing proves: not its own words, not the owner's, and not what came beside what sold. */
function unsettled(now, lines, it) {
  const ways = new Map();
  for (const l of now) { const k = l.way ?? l; if (!ways.has(k)) ways.set(k, l); }
  const goods = lines.filter((l) => l.bill), from = goods.length ? goods : lines.filter((l) => l.row.received).map((l) => ({ ...l, at: l.row.received, src: l })), proven = [];
  let open = null;
  for (const [w, line] of ways) {
    // an order is read beside the bills it was billed on
    if (!line.bill && goods.length) continue;
    const mine = from.filter((l) => (l.src ?? l).way === w || (l.src ?? l) === line), b = bounds(mine, from.filter((l) => !mine.includes(l) && l.f != null), it, (l) => l.f), says = w.says ?? [];
    if (w.told || (w.stated && !(b && b.orders >= 3 && b.least > 2 * TWO)) || (b && b.most < TWO && b.least < OVER)) { proven.push(w); continue; }
    open ??= { w, line, says: w.stated ? [] : says, ...(b && b.least > TWO ? { came: b.came, sales: b.out - it.left } : {}) };
  }
  if (open && open.w.each > 0 && proven.some((p) => p.each > 0 && p.f && times(p.each / p.f, open.w.each / open.w.f) < Math.log(KIN))) return null;
  return open;
}
/** Units that are a number of single ones and no pack. */
const NUMBERED = new Set(["ea", "dz", "pr", "gr", "c", "m"]);
/** A pack that would have one cost more than it sells for is not known to hold that many: what the owner says of it, or a question. */
const paid = (w, f, named) => (f > 1 && f !== named && !NUMBERED.has(w.unit?.word) && w.dear / f > USUAL.high ? named : f);
/** What sold for each one that came in, from the first order to the last, the last left out since it is not sold yet: { ratio, orders }. */
function flowOf(lines, sales, many = (l) => l.row.qty) {
  const xs = lines.filter((l) => l.at && l.row.qty > 0 && !l.row.credit);
  if (!sales || xs.length < 2) return null;
  const from = xs.reduce((m, l) => (l.at < m ? l.at : m), xs[0].at), to = xs.reduce((m, l) => (l.at > m ? l.at : m), xs[0].at);
  // files that don't cover the same months say nothing of each other
  let first = "9", last = "", out = 0;
  for (const r of sales) { if (r.when < first) first = r.when; if (r.when > last) last = r.when; if (r.when >= from && r.when < to) out += r.qty; }
  // one bought since the last sale says nothing yet, and takes nothing from what the others say
  if (last < to) return flowOf(lines.filter((l) => l.at <= last), sales, many);
  if (first > from && xs.some((l) => l.at < first)) return flowOf(lines.filter((l) => l.at >= first), sales, many);
  const came = sum(xs.filter((l) => l.at < to).map(many)), orders = new Set(xs.map((l) => l.at)).size;
  return came > 0 ? { ratio: out / came, orders, came, out } : null;
}
/** "same", "more" (one of theirs is several of ours), "less", or null where nothing says. */
function evidence({ dear, flow, lines }, it) {
  // a material has only this to go by: used many times faster than it was bought, or each lot gone long before the next
  if (it.used && dear == null) {
    const r = flow?.ratio ?? null, q = middle(lines.map((l) => l.row.qty).filter((x) => x > 0));
    if (r != null && r >= FLOW.other || r == null && it.pace > 0 && q / it.pace < it.every(lines[0].who) / SCANT.share) return "more";
    if (r != null && flow.orders >= FLOW.orders && r <= 1 / FLOW.other) return "less";
    return r != null && flow.orders >= FLOW.orders && r >= FLOW.same[0] && r <= FLOW.same[1] ? "same" : null;
  }
  const f = flow && flow.orders >= FLOW.orders ? flow.ratio : null;
  if (f != null) {
    if (f >= FLOW.same[0] && f <= FLOW.same[1]) return "same";
    if (f >= FLOW.other && (dear == null || dear >= USUAL.high)) return "more";
    if (f > FLOW.same[1] && dear >= USUAL.high) return "more";
    if (f <= 1 / FLOW.other && (dear == null || dear <= USUAL.low)) return "less";
  }
  if (dear >= DEAR) return "more";
  if (dear != null && dear <= CHEAP) return "less";
  if (dear > 1.5 && flow?.ratio >= 1.5) return "more";
  return null;
}
/**
 * What the owner said, where the files say otherwise: one costs many times what it sells for, or hardly anything, or far more
 * came in than was sold or far less, and another number would put both right. -> { line, one, came, sales } or null
 */
function otherwise(lines, it) {
  const said = lines.find((l) => l.way?.against && l.f === it.own.n);
  if (said) return { line: said, says: said.way.against };
  const known = lines.filter((l) => l.f != null), mine = known.filter((l) => l.f === it.own.n || l.f === 1 / it.own.n || it.own.n === 1);
  // a material sells for nothing, so what it says is held beside what was used
  if (it.used) { const l = mine.find((x) => x.way?.flow && times(x.way.flow.ratio / x.f, 1) >= Math.log(FLOW.other)); if (l) return { line: l, came: l.way.flow.came * l.f, sales: l.way.flow.out }; }
  for (const l of mine) if (l.bill && l.each > 0 && it.price > 0) {
    const share = l.each / l.f / it.price;
    if (share >= DEAR || share <= CHEAP) return { line: l, one: l.each / l.f };
    const f = l.way.flow && l.way.flow.orders >= FLOW.orders ? l.way.flow.ratio / l.f : null;
    if (f != null && (f < FLOW.same[0] || f > FLOW.same[1]) && times(share / f, it.usual) < times(share, it.usual)) return { line: l, came: l.way.flow.came * l.f, sales: l.way.flow.out };
  }
  const o = mine.find((l) => !l.bill && l.usual > 0 && l.row.qty > 0 && times(l.row.qty * l.f, l.usual) > Math.log(USUALLY.far));
  return o ? { line: o } : null;
}

// ── orders ──
/** An item's orders, each with f. An order carries no price: what it was billed as says it, else how many are usually bought. */
function readOrders(orders, ways, it, every) {
  if (!orders.length) return;
  const bills = ways.flatMap((w) => w.lines).filter((l) => l.f != null && l.row.qty > 0 && !l.back), ones = (b) => b.row.qty * b.f;
  const found = [...new Set(ways.map((w) => w.f).filter(Boolean))], own = it.own?.n ?? null, byOne = new Map();
  if (it.own?.sure && own === 1) { for (const o of orders) o.f = 1; return; }
  for (const o of orders) under(byOne, o.who, o);
  for (const [who, os] of byOne) {
    const theirs = bills.filter((b) => b.who === who), asked = ways.some((w) => w.f == null && w.lines.some((l) => l.who === who)), pair = theirs.length ? pairs(os, theirs, ones) : null;
    if (!bills.length) { byItself(os, it, asked, ways, every(who)); continue; }
    for (const o of os) {
      const q = o.row.qty, u = o.unit, per = u && it.base?.per ? (u.per ?? 0) / it.base.per : u?.per ?? 0, could = [...new Set([1, ...found, own, pair, per].filter((n) => n > 0))];
      // how many were bought at a time around then: the same supplier's bills before any other's
      const near = (theirs.length ? theirs : bills).slice().sort((a, b) => Math.abs(dayOf(a.at) - dayOf(o.at)) - Math.abs(dayOf(b.at) - dayOf(o.at))).slice(0, USUALLY.lately);
      o.usual = middle(near.map(ones));
      if (!(q > 0)) { o.f = 1; continue; }
      const same = could.filter((n) => theirs.some((b) => b.at >= o.at && dayOf(b.at) - dayOf(o.at) <= BILLED && Math.abs(ones(b) - q * n) < 1e-6));
      if (same.length === 1) { o.f = same[0]; continue; }
      if (u && it.base && u.word === it.base.word && (u.per ?? null) === (it.base.per ?? null)) { o.f = 1; continue; }
      const ranked = (same.length ? same : could).map((n) => ({ n, off: times(q * n, o.usual) })).sort((a, b) => a.off - b.off), [best, next] = ranked;
      // a unit nobody has said the size of, and no bill of theirs in it that is settled
      const unsaid = u && u.word !== "ea" && !u.per && !theirs.some((b) => b.unit?.word === u.word) && it.base?.word !== u.word;
      if (best.off <= Math.log(USUALLY.near)) {
        const close = next && next.off <= Math.log(USUALLY.near) && next.off - best.off < Math.log(NEAR), boxed = could.find((n) => n > 1 && n === (own ?? found.find((x) => x > 1)));
        o.f = !close ? best.n : u ? (u.word === "ea" ? 1 : boxed ?? best.n) : best.n;
        continue;
      }
      // far fewer than are ever bought, and gone long before the next order: another unit, that nothing says the size of
      const few = q * Math.max(...could) * USUALLY.far <= o.usual && (it.pace == null || (q * best.n) / it.pace < every(who) / SCANT.share);
      // with no unit beside it a small order may as well be a small order, so it is counted as it stands, and said
      o.f = few && u && u.word !== "ea" || (unsaid && q * best.n * USUALLY.near < o.usual) ? (own === 1 ? 1 : null) : best.n;
      if (few && o.f != null && own !== 1 && q * best.n * USUALLY.far <= Math.min(...near.map(ones))) o.small = true;
    }
    // a bill of theirs in a unit nobody knows is an order of theirs in it too
    if (asked) for (const o of os) if (o.f === 1 && ways.some((w) => w.f == null && w.lines.some((b) => b.who === who && b.at >= o.at && dayOf(b.at) - dayOf(o.at) <= BILLED && b.row.qty === o.row.qty))) o.f = null;
  }
}
/** Orders with no bill to read them beside: by their unit, what sold beside what they brought, and how long one lasts. */
function byItself(os, it, asked, ways, gap) {
  const by = new Map(), own = it.own?.n ?? null;
  for (const o of os) under(by, o.unit ? `${o.unit.word}/${o.unit.per ?? ""}` : "", o);
  for (const g of by.values()) {
    const w = { lines: g, unit: g[0].unit, holds: null, dear: null, flow: flowOf(g, it.s?.lines) }, q = middle(g.map((o) => o.row.qty).filter((x) => x > 0));
    w.is = evidence(w, it);
    let f;
    if (asked && ways.some((x) => x.f == null)) f = null;
    else if (w.unit) f = holds(w, it);
    else if (it.pace > 0 && q / it.pace < gap / SCANT.share && w.is !== "same") f = own;
    else f = w.is === "more" ? own : w.is === "less" ? (own ? 1 / own : null) : 1;
    // 574 M of something sold 27 a day is 574 of them, priced by the thousand, and not enough for sixty years
    const lasts = (o, n) => (o.row.qty * n) / it.pace > YEARS;
    for (const o of g) { o.f = f > 1 && it.pace > 0 && o.row.qty > 0 && lasts(o, f) ? (lasts(o, 1) ? null : 1) : f; o.way = w; }
    // with no bill at all, one far under the others of its supplier is counted another way
    if (f != null && it.pace > 0) for (const o of g) if (o.row.qty > 0 && o.row.qty * USUALLY.far <= q && o.row.qty / it.pace < gap / SCANT.share) { o.usual = q * f; o.f = own && times(o.row.qty * own, q * f) <= Math.log(USUALLY.near) ? own : own === 1 || !o.unit ? 1 : null; if (o.f === 1 && own !== 1) o.small = true; }
  }
}
/** The one number of times more on every bill than on its order, or null. */
function pairs(orders, bills, ones) {
  // each bill beside one order: a month's bill for three deliveries of 113 is not a box of three
  const used = new Set(), ks = orders.flatMap((o) => { if (!(o.row.qty > 0)) return []; const b = bills.filter((x) => x.at >= o.at).sort((a, c) => (a.at < c.at ? -1 : 1))[0]; return b && !used.has(b) ? [(used.add(b), ones(b) / o.row.qty)] : []; });
  if (ks.length < 2) return null;
  // as many billed in all as were ordered by then: one unit, however the bills were split
  const till = bills.reduce((m, x) => (x.at > m ? x.at : m), "");
  if (sum(bills.map(ones)) < 1.5 * sum(orders.filter((o) => o.at <= till && o.row.qty > 0).map((o) => o.row.qty))) return null;
  const k = middle(ks);
  return k >= 2 && Math.abs(k - Math.round(k)) < 1e-9 && ks.filter((x) => x === k).length >= 0.6 * ks.length ? k : null;
}

// ── the count, the sales, and how it is bought now ──
/** Count lines in another unit than it is sold in. -> { known: [[line, f]], open: the unit nobody can say the size of } */
function readCount(xs, lines, it) {
  const known = [];
  let open = null;
  for (const x of xs) {
    const u = unitOf(x.unit), base = it.base, own = it.own?.n ?? null;
    if (!u || u.word === base?.word || (!base && !COMES_IN.has(u.word))) continue;
    const f = own === 1 ? 1 : u.per && (base?.per || !base) ? u.per / (base?.per ?? 1) : own ? (u.word === "ea" ? 1 / own : own) : lines.find((l) => l.unit?.word === u.word && l.f)?.f ?? null;
    if (f == null) { open = u; continue; }
    // 300 "C" may be 300 pieces of what is priced by the hundred: the one that would last for years is not what was counted
    const days = (n) => (it.pace > 0 ? (x.onHand * n) / it.pace : null);
    known.push([x, f > 1 && days(f) > YEARS && days(1) <= YEARS ? 1 : f]);
  }
  return { known: known.filter(([, f]) => f !== 1), open };
}
/** Sales lines by another unit than the usual one: named so, or at many times the price. */
function otherSales(s, base, own, price, ways = []) {
  const out = [];
  let ask = false, word = null;
  if (s.units.size > 1 && base) {
    for (const l of s.lines) {
      const u = l.unit ? countedBy(l).unit : null;
      if (!u || (u.word === base.word && u.per === base.per)) continue;
      const f = own === 1 ? 1 : u.per && base.per ? u.per / base.per : own ? (u.word === "ea" ? 1 / own : own) : ways.find((w) => w.unit?.word === u.word && w.f > 1)?.f ?? null;
      if (f == null) { ask = true; word = u.word; } else out.push([l, f]);
    }
  } else if (price > 0 && s.lines.length >= 5) {
    const each = (l) => (l.cents > 0 && !l.veiled ? l.cents / l.qty : null), usual = middle(s.lines.map(each).filter(Boolean)), far = s.lines.filter((l) => !l.unit && each(l) >= 4 * usual);
    if (far.length && far.length * 4 <= s.lines.length) { if (own > 1) for (const l of far) out.push([l, own]); else if (own == null) ask = true; }
  }
  return out.length || ask ? { lines: out, ask, word } : null;
}
/** How it comes now, by the newest purchase: { n, word, by }, or null where it comes as it is sold. */
function boughtBy(lines) {
  const last = lines.filter((l) => !l.back).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
  if (!last) return null;
  // ordered by the one and billed by the box: they sell it by the box all the same
  const way = last.f === 1 && !last.bill ? lines.filter((l) => l.bill && l.who === last.who && l.unit && l.f > 1).sort((a, b) => (a.at < b.at ? 1 : -1))[0] ?? last : last;
  if (!(way.f > 1)) return null;
  const said = way.unit ?? lines.find((l) => l.unit && l.f === way.f)?.unit ?? null;
  // 3.45 hundred is priced by the hundred and sold by the one
  if (lines.some((l) => l.f === way.f && !l.back && l.row.qty % 1 !== 0)) return null;
  return { n: way.f, word: said?.per === 1 ? null : said?.word ?? null, by: last.who };
}
