/**
 * Papers set against each other (docs/build/PAPER.md): the order, the slip and the bill for the same goods, whoever
 * wrote each and in whatever codes and units.
 *
 *   itemIn(line, pool)       { hit, near }: the line of `pool` that is this item, by its code or by its words and sizes;
 *                            near when one might be and nothing settles it
 *   level(a, b)              two quantities in the same terms ("5 C" beside "500 EA" is [500, 500]), or null where the
 *                            papers count in units that can't be set side by side
 *   provenBy(paper, papers)  a paper with no prices proven by a checked one for the same order, line for line, or null
 *   matchPapers(papers)      the papers by purchase order: billed beside ordered and received, a price above the order's,
 *                            an item nobody ordered. Facts read off two papers, never a claim, and where two lines can't
 *                            be compared it says that and nothing else
 *
 * Only a paper in use is set beside another. Pure: no clock, no storage, no network.
 */
import { businessKey } from "./importer.js";
import { holds, idKey, isSame, KIND_SAID, NO_TOTAL, numberOf, packOf, perOf, usable, usd } from "./paper.js";
import { wordsOf } from "./resolve.js";

const q = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });

// ----------------------------------------------------------------------------------------- is it the same item --
const overlap = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n || 1); };
/** A line's words, its own code and the other's left out, and the ones that carry a number: 3/8-16, .045, 60. */
function saidOf(l, codes) {
  const words = [...wordsOf(String(l.what ?? "").replace(/(\d)\s*x\s*(?=[\d.])/gi, "$1 x "))].map((w) => (/\d/.test(w) ? w.replace(/^#/, "").replace(/(^|\D)0+(?=\.\d)/, "$1").replace(/(\d)(in|inch|mm|")$/, "$1") : w.replace(/(?<=\w{3})s$/, "")))
    .filter((w) => !codes.has(idKey(w)));
  return { words: new Set(words), sizes: new Set(words.filter((w) => /\d/.test(w))) };
}
const within = (a, b) => [...a].every((x) => b.has(x));
export function itemIn(l, pool) {
  const code = l.code ? idKey(l.code) : null, hit = code && pool.find((x) => x.code && idKey(x.code) === code);
  if (hit) return { hit, near: false };
  const scored = pool.map((x) => {
    const codes = new Set([l.code, x.code].filter(Boolean).map(idKey)), a = saidOf(l, codes), b = saidOf(x, codes), s = overlap(a.words, b.words);
    const same = within(a.sizes, b.sizes) && within(b.sizes, a.sizes), could = within(a.sizes, b.sizes) || within(b.sizes, a.sizes);
    // two codes that differ are the buyer's and the seller's, or two items: the words and every size have to agree
    return { x, s, sure: same && s >= (l.code && x.code ? 0.6 : 0.75), near: could && s >= 0.4 };
  }).sort((a, b) => b.s - a.s);
  const [best, next] = scored.filter((c) => c.sure);
  if (best && !(next?.s > best.s - 0.15)) return { hit: best.x, near: false };
  return { hit: null, near: scored.some((c) => c.near) };
}

// ---------------------------------------------------------------------------------------------- the same terms --
/** What a line is counted in: "ea", "" where nothing says, a pack of so many (packOf), or the unit as printed. */
const unitOf = (u) => { const s = String(u ?? "").trim().toLowerCase().replace(/\.$/, ""); return /^(ea|each|pc|pcs|piece|pieces|unit|units)$/.test(s) ? "ea" : { box: "bx", boxes: "bx", case: "cs", cases: "cs", feet: "ft", foot: "ft", roll: "rl", rolls: "rl", lbs: "lb" }[s] ?? s; };
/**
 * { qty, unit, pack, pieces, cents, rate }: pieces is how many single items, null where the line doesn't settle it.
 * "5 C" and "500 C" are both written for 500 pieces, and the line's own money says which. rate is cents for one piece, or
 * for one of the unit where pieces is not known.
 */
function measured(l) {
  const unit = unitOf(l.unit), pack = packOf(l.unit), cents = l.cents == null ? null : Math.abs(l.cents), price = numberOf(l.price);
  const per = pack > 1 ? pack : unit === "" ? perOf(l) : 1;
  let pieces = pack === 1 && (unit === "ea" || unit === "") ? l.qty : null;
  if (per > 1 && cents) { const one = holds(l, 1), many = holds(l, per); if (one !== many) pieces = one ? l.qty * per : l.qty; }
  const byPiece = pieces != null || pack > 1;
  const rate = pieces && cents ? cents / pieces : price != null ? Math.abs(price * 100) / (byPiece ? perOf(l) : 1) : cents && l.qty && !byPiece ? cents / l.qty : null;
  return { qty: l.qty, unit, pack, pieces, cents, rate, by: byPiece ? "piece" : unit };
}
export function level(a, b) {
  if (a.qty == null || b.qty == null) return null;
  const loose = (x, y) => x.unit === "" && y.pack > 1;
  if (a.pieces != null && b.pieces != null) {
    // a bare number beside one sold by the hundred may itself be hundreds
    if ((loose(a, b) || loose(b, a)) && (a.pieces > 2 * b.pieces || b.pieces > 2 * a.pieces)) return null;
    return [a.pieces, b.pieces];
  }
  if (a.unit === b.unit && (a.pack === 1 || (a.pieces == null && b.pieces == null))) return [a.qty, b.qty];
  if (a.qty === b.qty && (!a.unit || !b.unit)) return [a.qty, b.qty];
  const guess = (known, x) => [x.qty, x.qty * x.pack].find((n) => (x.pack === 12 ? n === known : n <= 2 * known && known <= 2 * n)) ?? null;
  if (a.pieces != null && b.pack > 1) { const n = guess(a.pieces, b); return n == null ? null : [a.pieces, n]; }
  if (b.pieces != null && a.pack > 1) { const n = guess(b.pieces, a); return n == null ? null : [n, b.pieces]; }
  return null;
}
/** Below the lines on most papers, among them on some: money for getting the goods there, which no slip lists. */
const isCharge = (l) => /^((inbound|outbound|fuel|ups|fedex) )?(freight|shipping|handling|s ?& ?h|delivery|postage|fuel|surcharge|sales tax|tax|hazmat|minimum order|small order|energy|tariff)( (and|&) (handling|insurance|freight))?( (in|out|charges?|fees?|costs?|surcharges?|adder))?$/i.test(String(l.what ?? "").trim());
const goods = (p) => p.lines.filter((l) => !isCharge(l));
/** Every line of several papers added up an item at a time: { code, what, ...measured, lines: [its own], from: [papers] }. */
export function totals(papers) {
  const out = [];
  for (const p of papers) for (const l of goods(p)) {
    const m = measured(l), { hit: x } = itemIn(l, out);
    if (!x) { out.push({ code: l.code, what: l.what, ...m, lines: [{ ...m, line: l }], from: [p] }); continue; }
    const same = x.unit === m.unit, add = (a, b) => (a == null || b == null ? null : a + b);
    Object.assign(x, { pieces: add(x.pieces, m.pieces), qty: same || (x.pieces != null && m.pieces != null) ? add(x.qty, m.qty) : null, ...(same ? {} : { unit: x.pieces != null && m.pieces != null ? "ea" : "?", pack: 1 }) });
    x.lines.push({ ...m, line: l }); x.from.push(p);
  }
  return out;
}

/** The number of the order a paper is for. */
export const orderOf = (p) => { const no = p.kind === "purchase_order" ? p.number ?? p.po : p.po; return no && idKey(no) ? no : null; };
const MATCHED = ["purchase_order", "supplier_bill", "packing_slip"];
/** Proven: every line the same item and the same quantity as on a checked paper for the same order, one line to one. */
export function provenBy(p, papers = []) {
  if (p.problems?.length !== 1 || p.problems[0] !== NO_TOTAL) return null;
  const no = orderOf(p);
  if (!no) return null;
  const proves = (x) => {
    const pool = goods(x), mine = goods(p);
    if (!mine.length || pool.length !== mine.length) return false;
    return mine.every((l) => {
      const { hit } = itemIn(l, pool), n = hit && level(measured(l), measured(hit));
      // two lines of one item: the one with this quantity, whichever comes first
      const twin = hit && !(n && n[0] === n[1]) ? pool.find((y) => { const m = itemIn(l, [y]).hit && level(measured(l), measured(y)); return m && m[0] === m[1]; }) : hit;
      if (!twin || (twin === hit && !(n && n[0] === n[1]))) return false;
      pool.splice(pool.indexOf(twin), 1);
      return true;
    });
  };
  return papers.find((x) => usable(x) && x.kind !== p.kind && MATCHED.includes(x.kind) && isSame(x.seller, p.seller) && idKey(orderOf(x) ?? "") === idKey(no) && proves(x)) ?? null;
}

const priceSaid = (x) => { const l = x.line; return l.price ? `${/^\$/.test(l.price) ? "" : "$"}${l.price}` : usd(Math.round(x.rate ?? 0)); };
const label = (p) => `${(KIND_SAID[p.kind] ?? "Paper").toLowerCase()}${p.number ? ` ${p.number}` : ""}`;
const names = (ps) => [...new Set(ps.map(label))].join(" and ");

/** What a bill's item was charged above its order's price: [{ x: the line, over: cents, n: how many }], each line on its own. */
function overOf(b, o) {
  const top = o.lines.filter((x) => x.rate != null).sort((x, y) => y.rate - x.rate)[0];
  if (!top || b.lines.some((x) => x.rate == null || x.by !== top.by || (x.pieces ?? x.qty) == null)) return null;
  return { top, all: b.lines.map((x) => ({ x, n: x.pieces ?? x.qty, over: Math.round((x.rate - top.rate) * (x.pieces ?? x.qty)) })) };
}

/**
 * [{ po, supplier, papers: [n], notes: [{ kind, what, says }], agree: [what was compared and matched] }], one for each
 * purchase order two or more used papers name. Several slips or bills on one order are added up first, so an order that
 * came in two trucks is not called short.
 */
export function matchPapers(papers = []) {
  const groups = new Map();
  for (const p of papers.filter(usable)) {
    const who = businessKey(p.seller), no = orderOf(p);
    if (!MATCHED.includes(p.kind) || !no || !who) continue;
    const k = `${who}|${idKey(no)}`;
    (groups.get(k) ?? groups.set(k, { po: no, supplier: p.seller, all: [] }).get(k)).all.push(p);
  }
  const out = [];
  for (const g of groups.values()) {
    const of = (kind) => g.all.filter((p) => p.kind === kind), po = of("purchase_order"), slips = of("packing_slip"), bills = of("supplier_bill");
    if ([po, slips, bills].filter((x) => x.length).length < 2) continue;
    const ordered = totals(po), received = totals(slips), billed = totals(bills), notes = [], agree = [];
    const note = (kind, what, says) => { if (!notes.some((n) => n.says === says)) notes.push({ kind, what, says }); };
    /** One item beside the same item on the other papers: { n: [here, there] } to compare, { none } not there at all, or null and it is said why. */
    const beside = (l, pool, there) => {
      const { hit, near } = itemIn(l, pool);
      if (!hit && near) { note("not_compared", l.what, `${l.what}: I can't tell which line of ${names(there)} it is, so I didn't compare it.`); return null; }
      if (!hit) return { none: true };
      const n = level(l, hit);
      if (!n) note("not_compared", l.what, `${l.what}: ${names(l.from)} and ${names(there)} count it in different units or leave the quantity out, so I didn't compare how many.`);
      return { hit, n };
    };
    let allIn = true, listed = true, count = true, price = true, under = false;
    for (const b of billed) {
      if (slips.length) {
        const r = beside(b, received, slips);
        if (!r || (!r.none && !r.n)) allIn = false;
        else { const [was, got] = r.none ? [b.pieces ?? b.qty, 0] : r.n; if (was == null) allIn = false; else if (got < was) { allIn = false; note("billed_over_received", b.what, `${b.what}: billed ${q(was)}, received ${q(got)} (${names(b.from)} beside ${names(slips)}).`); } }
      }
      if (po.length) {
        const o = beside(b, ordered, po);
        if (!o) { listed = false; continue; }
        if (o.none) { listed = false; note("not_ordered", b.what, `${b.what}: on ${names(b.from)} and not on ${names(po)}.`); continue; }
        if (!o.n || o.n[0] !== o.n[1]) count = false;
        if (o.n && o.n[0] > o.n[1]) { listed = false; note("billed_over_ordered", b.what, `${b.what}: billed ${q(o.n[0])}, ordered ${q(o.n[1])}.`); }
        const c = overOf(b, o.hit);
        if (!c) { price = false; continue; }
        // bolts by the hundred differ by a fraction of a cent each and by dollars a bill, so it is the money that counts
        const more = c.all.filter((x) => x.over > 0), over = more.reduce((s, x) => s + x.over, 0), dear = [...more].sort((x, y) => y.x.rate - x.x.rate)[0];
        if (over >= 100) { listed = false; note("price_over_order", b.what, `${b.what}: billed at ${new Set(more.map((x) => priceSaid(x.x))).size > 1 ? "up to " : ""}${priceSaid(dear.x)}, ordered at ${priceSaid(c.top)}. ${usd(over)} more on ${q(more.reduce((s, x) => s + x.n, 0))}.`); }
        if (c.all.reduce((s, x) => s + x.over, 0) <= -100) under = true;
      }
    }
    if (po.length && slips.length) {
      let full = true;
      for (const o of ordered) {
        const r = beside(o, received, slips), n = r && (r.none ? [o.pieces ?? o.qty, 0] : r.n);
        if (!n || n[0] == null || n[1] < n[0]) full = false;
        if (n && n[0] != null && n[1] < n[0]) note("short", o.what, `${o.what}: ordered ${q(n[0])}, received ${q(n[1])} so far.`);
      }
      if (full && ordered.length) agree.push("Everything ordered was received.");
    }
    if (bills.length && slips.length && allIn && billed.length) agree.unshift("Everything billed was received.");
    // only what was really set side by side is said to match
    if (bills.length && po.length && listed && billed.length) agree.push(!price ? (count ? "The bill matches the order's items and quantities. I had no two prices to compare." : "Everything billed was ordered. I had no two prices to compare.")
      : under ? "Everything billed was ordered, at the order's prices or less." : count ? "The bill matches the order's items, quantities and prices." : "Everything billed was ordered, at the order's prices.");
    out.push({ po: g.po, supplier: g.supplier, papers: g.all.map((p) => p.n), notes, agree });
  }
  return out.sort((a, b) => b.notes.length - a.notes.length);
}
