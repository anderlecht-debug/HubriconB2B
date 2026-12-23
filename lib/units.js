/**
 * One unit for each item (docs/build/DOCUMENTS.md, "Boxes and eaches"). A supplier bills 2 boxes at $95 and the shop sells
 * them one by one at $2: read as they stand, 2 came in where 200 did. Every bill, order and count line of an item is put
 * into the unit it is sold in here, once, before anything is added up. What can't be settled is asked, never guessed.
 *
 *   inOneUnit({ rows, bills, sheet, pos, told, counts })   -> { rows, bills, sheet, pos, asks, per }
 *       told    Map of item to what the owner said one of theirs holds (1: it is the same)
 *       asks    Map of item to { by, word, cost, price, pack, sold, why }, what is asked: how many come in one of theirs
 *       per     Map of item to { n, word, by }, where one the way it is bought is n the way it is sold
 *       A line put into the sold unit carries per, how many of them one of its own was.
 *
 * How it is settled, the surest first: the two files name their units; the unit or the name says how many are in one; the
 * owner said so. Where no unit is named, what is bought is set beside what is sold: a cost far over the price, or many
 * times more sold than ever came in over the same months, is another unit. Where what sold and what came in agree, it is
 * the same one, whatever it costs. Pure: no clock, no storage, no network.
 */
import { centsEach } from "./unit_cost.js";
import { packIn, unitOf } from "./unit_words.js";

/** A quantity as its supplier counts it: "2 boxes of 100", or "in ones" where it is no whole number of them. */
export function boxesSaid(qty, box) {
  const n = (x) => Number(x).toLocaleString("en-US"), k = qty / box.n, whole = Math.abs(k - Math.round(k)) < 1e-9, many = /(x|s|ch|sh)$/.test(box.word) ? `${box.word}es` : `${box.word}s`;
  return whole ? `${n(Math.round(k))} ${Math.round(k) === 1 ? box.word : many} of ${n(box.n)}` : `${n(qty)} single ones, ${n(box.n)} to a ${box.word}`;
}

const sum = (xs) => xs.reduce((t, x) => t + x, 0), middle = (xs) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return !s.length ? null : s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const under = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };

/** Of what an item sells for, what it costs at most shops: between these, the two are priced for the same thing. */
const USUAL = { low: 0.12, high: 1 };
/** A cost over this many times the price is of something bigger, and under this share of it of something smaller. */
const DEAR = 3, CHEAP = 0.02;
/** What sold beside what came in over as many orders as this: between the two shares it is one unit, past the third it is not. */
const FLOW = { orders: 4, same: [0.6, 1.67], other: 3 };
/** With no bill to give a price: an order that lasts under this share of the days to the next, of an item sold at least so often. */
const SCANT = { share: 3, sales: 5 };
/** One supplier's prices this many times apart are for two units. */
const APART = 4;
/** The newest this many purchases say how it is bought now. */
const LATELY = 3;

export function inOneUnit({ rows, bills, sheet, pos, told = new Map(), counts = new Map() }) {
  const none = { rows, bills, sheet, pos, asks: new Map(), per: new Map() };
  const bought = new Map();
  for (const b of bills ?? []) if (b.item && !(b.qty === 0)) under(bought, b.item, { at: b.when, who: b.by, row: b, bill: true });
  for (const p of pos ?? []) if (p.item && !p.made) under(bought, p.item, { at: p.ordered, who: p.by, row: p, bill: false });
  if (!bought.size && !(sheet ?? []).some((s) => s.unit)) return none;
  // what each sells for and in what unit, read once
  const sold = new Map(), marked = rows.some((r) => r.unit);
  for (const r of rows) {
    const id = r.code ?? r.what;
    if (!bought.has(id) || !(r.qty > 0)) continue;
    const x = sold.get(id) ?? sold.set(id, { lines: [], units: new Map(), names: new Set() }).get(id);
    x.lines.push(r); x.names.add(r.what);
    if (marked && r.unit) { const u = unitOf(r.unit); if (u) { const k = `${u.word}/${u.per ?? ""}`, had = x.units.get(k); if (had) had.n++; else x.units.set(k, { ...u, n: 1 }); } }
  }
  for (const x of sold.values()) x.price = middle(x.lines.flatMap((r) => (r.cents > 0 ? [r.cents / r.qty] : [])));
  const asks = new Map(), per = new Map(), onLine = new Map(), saleLine = new Map(), counted = new Map();
  for (const s of sheet ?? []) if (s.unit && (s.item ?? s.code)) under(counted, s.item ?? s.code, s);

  // what this shop's costs usually are of its prices, from the items nothing is odd about
  const share = new Map();
  for (const [item, xs] of bought) { const s = sold.get(item), c = middle(xs.flatMap((x) => (x.bill && centsEach(x.row) > 0 && !(x.row.qty < 0) ? [centsEach(x.row)] : []))); if (s?.price > 0 && c > 0) share.set(item, c / s.price); }
  const usual = (() => { const xs = [...share.values()].filter((v) => v > USUAL.low && v < USUAL.high); return xs.length >= 5 ? middle(xs) : 0.6; })();

  // how often each supplier is ordered from, and how many days one order of an item lasts it: where no bill gives a price, an
  // order that is gone long before the next one is made was for boxes
  const days = new Map();
  for (const p of pos ?? []) if (!p.made && p.by && p.ordered) under(days, p.by, p.ordered);
  const every = (who) => { const ds = [...new Set(days.get(who) ?? [])].sort(), gs = ds.slice(1).map((d, i) => (Date.parse(d) - Date.parse(ds[i])) / 864e5); return gs.length ? middle(gs) : null; };
  for (const [item, lines] of bought) {
    const s = sold.get(item) ?? null, base = s && s.units.size ? [...s.units.values()].sort((a, b) => b.n - a.n)[0] : unitOf(counted.get(item)?.[0]?.unit) ?? null, price = s?.price ?? null, own = told.get(item) ?? null;
    // the same supplier and the same unit, and the same price give or take, is one way of buying it
    const ways = new Map();
    for (const l of lines) { const u = unitOf(l.row.unit), k = `${l.bill ? "b" : "p"}|${l.who}|${u ? `${u.word}/${u.per ?? ""}` : ""}`; const w = ways.get(k) ?? ways.set(k, { bill: l.bill, who: l.who, unit: u, lines: [] }).get(k); w.lines.push(l); }
    const all = [...ways.values()].flatMap((w) => {
      const cs = w.bill ? w.lines.map((l) => centsEach(l.row)).filter((c) => c > 0) : [], lo = Math.min(...cs), hi = Math.max(...cs);
      if (w.unit || cs.length < 2 || hi < APART * lo) return [w];
      const mid = Math.sqrt(lo * hi), dear = (l) => (centsEach(l.row) ?? 0) > mid;
      return [{ ...w, lines: w.lines.filter((l) => !dear(l)) }, { ...w, lines: w.lines.filter(dear), split: true }];
    });
    const billed = all.filter((w) => w.bill), whole = billed.length === 1 ? billed[0] : null;
    for (const w of billed) {
      w.cost = middle(w.lines.map((l) => centsEach(l.row)).filter((c) => c > 0)); w.dear = w.cost > 0 && price > 0 ? w.cost / price : null;
      w.flow = w === whole ? flowOf(w.lines, s?.lines) : null;
    }
    const names = s ? [...s.names] : [], pack = (w) => { const col = middle(w.lines.map((l) => l.row.pack).filter((n) => n > 1)); if (col) return col; const n = middle(w.lines.map((l) => packIn(l.row.what)).filter(Boolean)); return n && !names.some((x) => packIn(x) === n) ? n : null; };
    const near = (f, dear) => Math.abs(Math.log(dear / f / usual));
    /** How many sold ones are in one of this way of buying it: a number, or null where it has to be asked. */
    const holds = (w) => {
      const u = w.unit, n = u?.per ?? pack(w), is = w.bill || w.flow ? evidence(w) : null;
      if (own === 1) return 1;
      if (u && base) {
        if (u.word === base.word && (u.per === base.per || u.per == null || base.per == null)) return 1;
        if (n && base.per) return inEach(w, n) ? 1 / base.per : n / base.per;
        if (own) return u.word === "ea" ? 1 / own : own;
        if (is === "same" && w.flow && u.word !== "ea" && base.word !== "ea") return 1;
        return null;
      }
      if (n > 1) {
        // "BX/100" beside a shop that sells by the box too: which of the two is what the prices and the quantities say
        if (inEach(w, n)) return 1;
        if (is === "same" && w.flow) return 1;
        if (w.dear == null) return is === "more" ? n : u ? n : null;
        const one = near(1, w.dear), many = near(n, w.dear);
        if (is === "more" && w.dear / n > USUAL.low / 2 && w.dear / n < 2 * USUAL.high) return n;
        if (Math.abs(one - many) > Math.log(2)) return one < many ? 1 : n;
        return own ?? null;
      }
      if (is === "same") return 1;
      if (own) return is === "less" ? 1 / own : is === "more" || (u && u.word !== "ea") || (w.dear != null && near(own, w.dear) < near(1, w.dear)) ? own : 1;
      if (is === "more" || is === "less") return null;
      return u && u.word !== "ea" && w.dear == null && !(w.flow && w.flow.ratio >= FLOW.same[0] && w.flow.ratio <= FLOW.same[1]) ? null : 1;
    };
    const scant = (w) => {
      const q = middle(w.lines.map((l) => l.row.qty).filter((x) => x > 0)), gap = every(w.who) ?? 7, ds = s ? s.lines.map((l) => l.when).sort() : [];
      if (!(q > 0) || !(gap > 0) || ds.length < SCANT.sales) return false;
      return q / (sum(s.lines.map((l) => l.qty)) / ((Date.parse(ds.at(-1)) - Date.parse(ds[0])) / 864e5 + 1)) < gap / SCANT.share;
    };
    for (const w of billed) w.f = holds(w);
    // an order carries no price: it is read beside the bills of the same supplier, by how many are on each
    for (const w of all) if (!w.bill) {
      const theirs = billed.filter((b) => b.who === w.who), at = theirs.find((b) => b.unit?.word === w.unit?.word) ?? theirs.at(-1);
      const typical = at ? middle(at.lines.map((l) => l.row.qty).filter((q) => q > 0)) : null, mine = middle(w.lines.map((l) => l.row.qty).filter((q) => q > 0));
      // with no bill of theirs, an order by the box says so only by its unit and by how many were ordered
      if (w.unit && (base || !at)) { if (!at) w.flow = flowOf(w.lines, s?.lines), w.dear = null; w.f = holds(w); continue; }
      if (!at || !(typical > 0) || !(mine > 0)) { w.flow = flowOf(w.lines, s?.lines); w.dear = null; const is = !at && scant(w) ? "more" : w.flow ? evidence(w) : null; w.f = own === 1 ? 1 : is === "more" ? own : is === "less" ? (own ? 1 / own : null) : 1; continue; }
      if (at.f == null) { w.f = null; continue; }
      const off = Math.log(mine / typical);
      if (at.f !== 1) { w.f = Math.abs(off) <= Math.abs(Math.log(mine / (typical * at.f))) ? at.f : 1; w.each = { typical: typical * at.f, n: at.f }; continue; }
      // ordered by the box and billed by the each: as many times fewer on every order as its bill has
      const k = pairs(w.lines, at.lines);
      w.f = k ?? (Math.abs(off) > Math.log(APART) && Math.min(w.lines.length, at.lines.length) >= 2 ? own ?? null : 1);
      if (w.f > 1) w.each = { typical, n: w.f };
    }
    // a unit on the sales that is not the usual one
    const other = s ? sales(s, base, own, price) : null;
    if (other) for (const [l, f] of other.lines) saleLine.set(l, f);
    // only how it is bought now, and what the count and the shelf rest on, has to be known
    const recent = new Set([...lines].filter((l) => l.at).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, LATELY)), after = counts.get(item) ?? "";
    const open = all.filter((w) => w.f == null && w.lines.some((l) => recent.has(l) || (l.bill ? l.at > after : !l.row.received || l.row.received > after)));
    const shelf = (counted.get(item) ?? []).filter((x) => { const u = unitOf(x.unit); return u && base && u.word !== base.word; });
    for (const x of shelf) { const u = unitOf(x.unit), f = own === 1 ? 1 : u.per && (base.per ?? null) ? u.per / base.per : own ? (u.word === "ea" ? 1 / own : own) : all.find((w) => w.unit?.word === u.word && w.f)?.f ?? null; if (f) onLine.set(x, f); else open.push({ who: null, unit: u, lines: [], shelf: true }); }
    if (open.length || other?.ask) {
      const w = open.find((x) => x.bill) ?? open[0] ?? null, sheetPack = (sheet ?? []).findLast?.((x) => (x.item ?? x.code) === item && x.casePack > 1)?.casePack ?? null;
      asks.set(item, { billed: w ? Boolean(w.bill) : null, by: w?.who ?? null, word: w?.unit?.word ?? other?.word ?? null, sold: base?.word ?? null, cost: w?.cost ?? null, price, pack: sheetPack, why: !w ? "sales" : w.shelf ? "count" : w.unit && w.unit.word !== "ea" ? "unit" : w.dear >= DEAR ? "price" : w.bill ? "flow" : "order", less: w ? evidence(w) === "less" : false });
    }
    for (const w of all) {
      const f = w.f ?? 1;
      for (const l of w.lines) { const q = l.row.qty, g = w.each && q > 0 ? (Math.abs(Math.log((q * w.each.n) / w.each.typical)) <= Math.abs(Math.log(q / w.each.typical)) ? w.each.n : 1) : f; if (g !== 1) onLine.set(l.row, g); }
    }
    // how it comes now: the newest purchase's
    const last = [...lines].sort((a, b) => (a.at < b.at ? 1 : -1))[0], ordered = all.find((w) => w.lines.includes(last)), at = last && !last.bill && (onLine.get(last.row) ?? 1) === 1 ? billed.find((w) => w.who === last.who && w.unit && w.f > 1) : null, way = at ?? ordered, n = at ? at.f : last && (onLine.get(last.row) ?? 1);
    // ordered by the one and billed by the box: they sell it by the box all the same
    if (n > 1 && !asks.has(item)) per.set(item, { n, word: way?.unit?.per === 1 ? null : way?.unit?.word ?? null, by: last.who });
  }
  if (!onLine.size && !saleLine.size) return { ...none, asks, per };
  const each = (x, f) => ({ ...x, qty: x.qty == null ? x.qty : round(x.qty * f), ...(x.unitExact != null || x.unitCents != null ? priceOf(x, f) : {}), per: f });
  const put = (xs, as) => (xs ? xs.map((x) => { const f = onLine.get(x); return f && f !== 1 ? as(x, f) : x; }) : xs);
  return { rows: saleLine.size ? rows.map((r) => { const f = saleLine.get(r); return f && f !== 1 ? each(r, f) : r; }) : rows, bills: put(bills, each), pos: put(pos, (x, f) => ({ ...each(x, f), ...(x.got != null ? { got: round(x.got * f) } : {}) })), sheet: put(sheet, (x, f) => ({ ...x, onHand: round(x.onHand * f), per: f })), asks, per };
}
const round = (x) => Math.round(x * 1e6) / 1e6;
const priceOf = (x, f) => { const one = centsEach(x) / f; return { unitCents: Math.round(one), unitExact: Math.round(one * 1e4) / 1e6 }; };

/** "500 C": the amount says whether the quantity is hundreds or already pieces priced by the hundred. */
function inEach(w, n) {
  if (!w.bill) return false;
  const xs = w.lines.map((l) => l.row).filter((b) => b.qty > 0 && b.cents > 0 && centsEach(b) > 0);
  const by = (k) => xs.filter((b) => Math.abs((b.qty * centsEach(b)) / k - b.cents) <= 1 + 0.002 * b.cents).length;
  return xs.length > 0 && by(n) > by(1);
}
/** What sold for each one that came in, from the first order to the last, the last left out since it is not sold yet: { ratio, orders }. */
function flowOf(lines, sales) {
  const xs = lines.filter((l) => l.at && l.row.qty > 0 && !l.row.credit);
  if (!sales || xs.length < 2) return null;
  const from = xs.reduce((m, l) => (l.at < m ? l.at : m), xs[0].at), to = xs.reduce((m, l) => (l.at > m ? l.at : m), xs[0].at);
  // files that don't cover the same months say nothing of each other
  let first = "9", last = "", out = 0;
  for (const r of sales) { if (r.when < first) first = r.when; if (r.when > last) last = r.when; if (r.when >= from && r.when < to) out += r.qty; }
  if (first > from && xs.some((l) => l.at < first)) return flowOf(lines.filter((l) => l.at >= first), sales);
  const came = sum(xs.filter((l) => l.at < to).map((l) => l.row.qty)), orders = new Set(xs.map((l) => l.at)).size;
  return came > 0 && last >= to ? { ratio: out / came, orders } : null;
}
/** "same", "more" (one of theirs is several of ours), "less", or null where nothing says. */
function evidence({ dear, flow }) {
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
/** The one number of times more on every bill than on its order, or null. */
function pairs(orders, bills) {
  // each bill beside one order: a month's bill for three deliveries of 113 is not a box of three
  const used = new Set(), ks = orders.flatMap((o) => { if (!(o.row.qty > 0)) return []; const b = bills.filter((x) => x.at >= o.at && x.row.qty > 0).sort((a, c) => (a.at < c.at ? -1 : 1))[0]; return b && !used.has(b) ? [(used.add(b), b.row.qty / o.row.qty)] : []; });
  if (ks.length < 2) return null;
  // as many billed in all as were ordered by then: one unit, however the bills were split
  const till = bills.reduce((m, x) => (x.at > m ? x.at : m), ""), all = (xs) => sum(xs.filter((x) => x.row.qty > 0).map((x) => x.row.qty));
  if (all(bills) < 1.5 * all(orders.filter((o) => o.at <= till))) return null;
  const k = middle(ks);
  return k >= 2 && Math.abs(k - Math.round(k)) < 1e-9 && ks.filter((x) => x === k).length >= 0.6 * ks.length ? k : null;
}
/** Sales lines by another unit than the usual one: named so, or at many times the price. */
function sales(s, base, own, price) {
  const out = [];
  let ask = false, word = null;
  if (s.units.size > 1 && base) {
    for (const l of s.lines) {
      const u = unitOf(l.unit);
      if (!u || (u.word === base.word && u.per === base.per)) continue;
      const f = own === 1 ? 1 : u.per && base.per ? u.per / base.per : own ? (u.word === "ea" ? 1 / own : own) : null;
      if (f == null) { ask = true; word = u.word; } else out.push([l, f]);
    }
  } else if (price > 0 && s.lines.length >= 5) {
    const each = (l) => (l.cents > 0 ? l.cents / l.qty : null), usual = middle(s.lines.map(each).filter(Boolean)), far = s.lines.filter((l) => !l.unit && each(l) >= APART * usual);
    if (far.length && far.length * 4 <= s.lines.length) { if (own > 1) for (const l of far) out.push([l, own]); else if (own == null) ask = true; }
  }
  return out.length || ask ? { lines: out, ask, word } : null;
}
