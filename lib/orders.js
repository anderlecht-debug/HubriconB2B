/**
 * What each line of an invoice is, and so what an order is, in one place (docs/build/ONTOLOGY.md, "What an order is").
 * Everything that counts orders, says the last one's day, a usual gap, who went quiet, who bought an item, what came back
 * or what is owed reads it from here.
 *
 *   A line is one of these, decided once for the whole file:
 *     bought   an item or work they sell, with an amount above zero
 *     back     a quantity below zero of something they sell: goods sent back
 *     off      money off: a discount, a coupon, a credit for no goods. Never "returned"
 *     charge   what rides on an invoice: freight, a fee, a finance charge, a late fee, tax
 *     deposit  money down: taken, it is no order; used or given back, it is no return and no credit
 *     none     a free sample, a voided line, a quantity of 0 at no charge
 *   What its name is comes from the owner where they have said, else from a first reading that says when it is in doubt
 *   (lib/line_kinds.js). The sign of the quantity and of the money says the rest. Somebody who only ever buys one delivery
 *   or one trip, time after time, has ordered it, whatever it is to the others.
 *
 *   An order is an invoice with something bought on it, on the day it was bought. With no invoice numbers, it is a
 *   customer's day with something bought on it.
 *   A credit is a paper with nothing bought on it that comes to less than nothing, or to nothing with goods back on it.
 *   A bill of charges alone is owed like any invoice, and is no order: nobody bought anything that day.
 *
 * The hard ones:
 *   bought and returned on one invoice    one order. It comes to what the invoice does, and `returned` says how much came back
 *   a number that starts again each year  more than half a year apart is another order, named by its first day too
 *   an invoice that comes to 0 or less    still an order when something was bought on it: they did order that day
 *   billed again                          two invoices are two orders: no file says that one stands in for the other. Sent
 *                                         again under its own number, it is one
 *   a credit with no invoice number       a credit on its own day, never taken off an order that nothing ties it to
 *   written later on an order's number    a credit (or a charge) of its own, on the day it was written, so every month's
 *                                         money is the same wherever it is added up
 *
 *   markLines(inputs)       writes what each line is on it, read from every line, bill and count of a business, so a part of
 *                           the lines read alone gives the same answer. Lines nobody marked are read from each other
 *                           The owner's own answers for a name (setup.line_names) decide over any reading (lib/line_kinds.js)
 *   isBought(r), isBack(r), isCharge(what)
 *   papersOf(rows, asOf?)   { orders, credits, fees, apart, kindOf, numberOf, paperOf, bought, others, names, rests }: by customer, oldest
 *                           first. apart: the credits and the bills of charges together, for a sum; others: every line that
 *                           is not bought; nameOf(r), names: what each name on them is (lib/line_kinds.js); rests: Map(who -> { orders, only, back, last, first }),
 *                           the names in doubt that somebody's order days, or what they sent back, rest on. only: a fee that is all they buy,
 *                           last: the names on a bill later than any sure order, each with the day of that sure one; first: the same, on a bill before any
 *   asksReturns(words)      whether a sentence asks for what customers sent back
 *   returnsSaid(words)      the sentence with those words made one, "sentback"
 *   backIn(papers)          what came off on them: { returned, credited } in cents
 *   offSaid(returned, credited)   "after $52 returned and $20 credited", for a figure that looks odd without it
 *
 * Pure: no clock, no storage, no network.
 */
import { isCharge, listedOn, readNames } from "./line_kinds.js";
import { owedOf } from "./owed.js";

export { isCharge } from "./line_kinds.js";

const low = (s) => String(s ?? "").trim().toLowerCase();
const idOf = (r) => low(r.code ?? r.what);
const paperKey = (r) => `${r.who}|${r.invoice ?? r.when}`;
/** Regularly: on this many bills of their own. */
const ONLY_THIS = 4;

/** What each of these lines is: { kindOf(row), names }, from what each name is (lib/line_kinds.js). */
function readLines(rows, how = {}) {
  const { names, of } = readNames(rows, how), theirs = new Map();
  const kind = (r, sold) => {
    const c = r.cents ?? 0, x = of(r);
    if (!sold && x.as === "deposit") return c ? "deposit" : "none";
    if (r.qty < 0) return c > 0 ? "off" : sold && !isFeeAlone(x) ? "back" : c ? "off" : "none";
    if (c < 0) return "off";
    if (!c) return "none";
    return sold ? "bought" : x.as === "off" ? "off" : "charge";
  };
  // somebody whose every bill is for one delivery or one trip, time after time, has ordered it, whatever it is to the others
  const isFeeAlone = (x) => x.as !== "sold", only = new Map();
  if ([...names.values()].some((x) => x.as === "fee" && !x.is.never)) {
    for (const r of rows) {
      const x = of(r), c = only.get(r.who) ?? only.set(r.who, { bought: false, by: new Map() }).get(r.who);
      if (!(r.cents > 0) || r.qty < 0) continue;
      if (x.as === "sold") c.bought = true;
      else if (x.as === "fee" && !x.is.never) (c.by.get(x) ?? c.by.set(x, new Set()).get(x)).add(paperKey(r));
    }
    for (const [who, c] of only) if (!c.bought) for (const [x, on] of c.by) if (on.size >= ONLY_THIS) (theirs.get(who) ?? theirs.set(who, new Set()).get(who)).add(x);
  }
  return { kindOf: (r) => { const x = of(r); return kind(r, x.as === "sold" || Boolean(theirs.get(r.who)?.has(x))); }, of };
}

/** A sentence about goods customers sent back, for the search box and the lists: never a customer who came back, a tax return or a return of theirs to a supplier. */
const RETURNS = /\b(?:(?:customer |our |any |recent )*returns(?= |$)|returned(?= |$)|(?:sends?|sent|sending|ships?|shipped|brings?|brought) (?:(?!(?:we|us|sends?|sent|sending|ships?|shipped|brings?|brought) )\w+ ){0,3}back\b|(?:what|items?|products?|goods|stuff|things?|orders?|units|how (?:much|many)(?: \w+)?)(?: (?:that|we sold|has|have|is|are|keeps?|gets?|got))* (?:came|comes?|coming|come|sent) back\b|returning (?:goods|items|products?|stuff|things)|customers? (?:who |that )?returns? (?:goods|items|products?|stuff|things|the most|a lot))/;
const NO_RETURNS = /\b(?:tax(?:es)?|returns? (?:policy|on)|returned (?:calls?|to us|to (?:buy|order)\w*)|returning (?:customers?|accounts?)|(?:we|i) (?:\w+ )?(?:sent|send|return\w*|ship\w*)|to (?:the |our |my )?(?:suppliers?|vendors?))\b/;
export const asksReturns = (words) => { const w = String(words ?? "").toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim(); return RETURNS.test(w) && !NO_RETURNS.test(w) && !/\bwho(?:'s| has| have)? (?:came|come|comes|coming) back\b/.test(w); };
/** The same sentence with those words made one, "sentback", and what else it says kept. */
export const returnsSaid = (words) => (asksReturns(words) ? String(words).replace(RETURNS, (m) => ` ${(m.match(/\b(?:who|what|customers?|items?|products?|how many|how much|most|units)\b/g) ?? []).join(" ")} sentback `).replace(/\s+/g, " ").trim() : words);

/** What a line is, written on it: it goes with the line into every copy of it, and into nothing that is stored or sent. */
const IS = Symbol("what this line is"), OF = Symbol("what its name is");
const kept = new WeakMap(), marked = new WeakMap(), version = new WeakMap();
const saidOf = (inputs) => { const s = inputs?.setup?.line_names; return s ? JSON.stringify(Object.entries(s).map(([k, v]) => [k, v?.as])) : ""; };
export function markLines(inputs) {
  const rows = inputs?.rows;
  if (!Array.isArray(rows) || !rows.length) return inputs;
  const had = marked.get(rows), from = [rows.length, inputs.bills, inputs.bills?.length, inputs.sheet, inputs.sheet?.length, inputs.setup?.entered, saidOf(inputs)];
  if (had?.every((v, i) => v === from[i])) return inputs;
  const { kindOf, of } = readLines(rows, { bills: inputs.bills, sheet: inputs.sheet, listed: listedOn(inputs.setup), said: inputs.setup?.line_names }), is = rows.map(kindOf);
  let moved = false, asked = false;
  rows.forEach((r, i) => { const x = of(r); if (r[IS] !== is[i] || r[OF]?.as !== x.as) moved = true; if (r[OF]?.sure !== x.sure) asked = true; r[IS] = is[i]; r[OF] = x; });
  marked.set(rows, from);
  if (moved || asked) kept.delete(rows);
  // being surer of a name (a bill for it came in) changes no line, and nothing worked out from them
  if (moved) version.set(rows, {});
  return inputs;
}
/** Whether every one of these lines has been read already, here or before it was copied. */
export const areMarked = (rows) => !rows?.length || rows.every((r) => r[IS]);
/** Changes when what a line is does: what was worked out from the lines before that is worked out again. */
export const marksOf = (rows) => version.get(rows);

/** Whether a line is something bought: never a credit, a return, a charge, a free sample or a quantity of 0 at no charge. */
export const isBought = (r) => (r[IS] ? r[IS] === "bought" : r.cents > 0 && !(r.qty < 0) && !isCharge(r.what));
/** Whether a line is goods sent back. */
export const isBack = (r) => (r[IS] ? r[IS] === "back" : r.qty < 0 && !(r.cents > 0) && !isCharge(r.what));

const NONE = { orders: new Map(), credits: new Map(), fees: new Map(), apart: new Map(), kindOf: () => null, numberOf: (r) => r.invoice ?? null, paperOf: () => null, bought: [], others: [], nameOf: () => null, names: new Set(), rests: new Map() };
/** The papers in a business's invoice lines, up to a day where one is given. Read them, never change them. */
export function papersOf(rows, asOf = null) {
  if (!rows?.length) return NONE;
  let all = kept.get(rows);
  if (all?.n !== rows.length) kept.set(rows, (all = { n: rows.length, by: new Map() }));
  const k = asOf ?? "";
  if (!all.by.has(k)) {
    if (all.by.size >= 6) all.by.delete(all.by.keys().next().value);
    all.by.set(k, papersMade(rows, asOf));
  }
  return all.by.get(k);
}

/**
 * Numbers that start again each year: the same number for the same customer more than half a year apart is another order, not
 * the same one put right. The newest keeps the number, and one before it is called by its first day too: "101, 2025-01-04".
 * A credit on it is no order of its own. -> Map of a line to its order's name, for the few that need one.
 */
const APART = 183, dayNo = (iso) => Date.parse(iso) / 864e5;
function againOf(rows) {
  const of = new Map(), out = new Map();
  for (const r of rows) if (r.invoice && r.who && r.when) { const k = `${r.who}|${r.invoice}`, g = of.get(k); if (!g) of.set(k, { lo: r.when, hi: r.when, lines: [r] }); else { g.lines.push(r); if (r.when < g.lo) g.lo = r.when; if (r.when > g.hi) g.hi = r.when; } }
  for (const g of of.values()) {
    if (dayNo(g.hi) - dayNo(g.lo) <= APART) continue;
    const runs = [];
    let end = null;
    for (const r of g.lines.toSorted((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0))) { if (end && (r.cents < 0 || dayNo(r.when) - dayNo(end) <= APART)) runs.at(-1).push(r); else runs.push([r]); if (r.cents >= 0 || !end) end = r.when; }
    for (const run of runs.slice(0, -1)) for (const r of run) out.set(r, `${r.invoice}, ${run[0].when}`);
  }
  return out;
}

const oldest = (x, y) => (x.when < y.when ? -1 : x.when > y.when ? 1 : 0);
const into = (m, k, v) => { const xs = m.get(k); if (xs) xs.push(v); else m.set(k, [v]); };
function papersMade(rows, asOf) {
  const read = rows.every((r) => r[IS]) ? null : readLines(rows), is = (r) => r[IS] ?? read.kindOf(r), nameOf = (r) => r[OF] ?? read?.of(r) ?? null;
  const again = againOf(rows), numberOf = (r) => again.get(r) ?? r.invoice ?? null, by = new Map(), kinds = new Map(), on = new Map(), bought = [], others = [], here = [], sold = new Set(), names = new Set(), rests = new Map();
  const rest = (who, what, x) => { const o = rests.get(who) ?? rests.set(who, { orders: new Set(), only: new Set(), back: new Set(), last: new Map(), first: new Map() }).get(who); o[what].add(x); };
  for (const r of rows) {
    if (!r.who || !r.when || (asOf && r.when > asOf)) continue;
    const k = is(r);
    here.push(r); kinds.set(r, k); names.add(nameOf(r));
    if (k === "bought") { bought.push(r); sold.add(idOf(r)); } else others.push(r);
  }
  for (const r of here) {
    // with no number nothing ties what was given back for an item to the order of that day, so it stands alone
    const k = kinds.get(r), key = r.invoice ? `i:${numberOf(r)}` : k === "back" || (k === "off" && sold.has(idOf(r))) ? `r:${r.when}` : `d:${r.when}`;
    into(by.get(r.who) ?? by.set(r.who, new Map()).get(r.who), key, r);
  }
  const orders = new Map(), credits = new Map(), fees = new Map(), apart = new Map();
  for (const [who, papers] of by) {
    const mine = [], beside = [], said = new Set(), maybe = [];
    let surely = "", since = "";
    const add = (key, lines, order, later) => {
      const o = { who, key, number: numberOf(lines[0]), label: null, when: null, cents: 0, units: 0, hasUnits: false, lines: [], due: null, ahead: null, paid: null, open: null, left: null, items: new Set(), says: new Set(), returned: 0, credited: 0 };
      let gave = false;
      // a day that is an order, or is not, by a name nobody has said for sure; and what may be goods back, or may not
      const doubt = lines.filter((r) => r.cents && nameOf(r)?.sure === false);
      if (doubt.length) {
        const firm = lines.some((r) => kinds.get(r) === "bought" && nameOf(r)?.sure !== false);
        if (!firm) maybe.push(...doubt.filter((r) => r.cents > 0 && !(r.qty < 0)));
        for (const r of doubt) if (r.cents < 0 || r.qty < 0) { if (r.qty < 0) rest(who, "back", nameOf(r)); } else if (!firm) rest(who, kinds.get(r) === "bought" && nameOf(r).as !== "sold" ? "only" : "orders", nameOf(r));
      }
      for (const r of lines) {
        const k = kinds.get(r), c = r.cents ?? 0;
        o.cents += c;
        // a credit for money often says "1" of itself, and freight is one of nothing: neither is a unit of goods
        if (r.qty != null && k !== "off" && k !== "charge" && k !== "deposit") { o.units += r.qty; o.hasUnits = true; }
        o.lines.push(r.line);
        // the order's day is the day something was bought
        if (k === "bought" || !order) { if (!o.when || r.when < o.when) o.when = r.when; o.items.add(r.code ?? r.what); }
        // what a paper that is no order is for: "Freight", "Finance charge 1.5%"
        if (!order && c) o.says.add(r.what);
        if (k === "back") { o.returned -= c; gave = true; }
        if (k === "off" && !order) { o.credited -= c; gave = true; }
        if (r.due && !o.due) o.due = r.due;
        // a paid day still to come when the file was sent (lib/paid_day.js): not counted, and said by name
        if (r.paidAhead && !o.ahead) o.ahead = r.paidAhead;
      }
      // nothing bought, nothing owed and nothing given back (a voided invoice, a free sample alone) is no paper
      if (!order && !o.cents && !gave) return;
      Object.assign(o, owedOf(lines, (r) => kinds.get(r)));
      // the day a list of open invoices says it was still unpaid on (lib/receivables_import.js)
      if (o.open === true) for (const r of lines) if (r.told && !(o.told > r.told)) o.told = r.told;
      // the balance their books give is the whole invoice's, and stands on the order: what was written on it later is in it
      if (later && lines.some((r) => r.open != null || r.left != null)) Object.assign(o, { paid: null, open: false, left: null, part: null });
      const fee = !order && o.cents > 0, name = o.number == null ? `${who}, ${o.when}` : o.number, tail = order || (o.number != null && !later) ? "" : fee ? ", charge" : ", credit";
      o.label = `${name}${tail}`;
      for (let i = 2; said.has(o.label); i++) o.label = `${name}${tail}${o.number == null ? "" : `, ${o.when}`}${i > 2 || o.number == null ? ` (${i})` : ""}`;
      said.add(o.label);
      for (const r of lines) on.set(r, o);
      if (order && o.when > surely && lines.some((r) => kinds.get(r) === "bought" && nameOf(r)?.sure !== false)) surely = o.when;
      if (order && (!since || o.when < since) && lines.some((r) => kinds.get(r) === "bought" && nameOf(r)?.sure !== false)) since = o.when;
      (order ? mine : beside).push(o);
      if (!order) into(fee ? fees : credits, who, o);
    };
    const held = [];
    for (const [key, lines] of papers) {
      const buys = lines.filter((r) => kinds.get(r) === "bought");
      if (!buys.length) { held.push([key, lines]); continue; }
      const last = buys.reduce((d, r) => (r.when > d ? r.when : d), ""), later = lines.filter((r) => r.when > last);
      add(key, later.length ? lines.filter((r) => r.when <= last) : lines, true, false);
      for (const [when, ls] of Map.groupBy(later, (r) => r.when)) held.push([`${key}:${when}`, ls, true]);
    }
    for (const [key, lines, later = false] of held) add(key, lines, false, later);
    // a bill later than the last one that is surely an order: the day they last ordered rests on what its name is
    for (const r of maybe) { const at = rests.get(who); if (r.when > surely) at.last.set(nameOf(r), surely); if (!since || r.when < since) at.first.set(nameOf(r), since); }
    if (mine.length) orders.set(who, mine.sort(oldest));
    if (beside.length) apart.set(who, beside.sort(oldest));
  }
  for (const m of [credits, fees]) for (const xs of m.values()) xs.sort(oldest);
  return { orders, credits, fees, apart, kindOf: (r) => kinds.get(r) ?? null, numberOf, paperOf: (r) => on.get(r) ?? null, bought, others, nameOf, names, rests };
}

/** What came off on a run of papers, in cents: goods sent back, and money credited. */
export const backIn = (papers) => papers.reduce((t, o) => ({ returned: t.returned + o.returned, credited: t.credited + o.credited }), { returned: 0, credited: 0 });
const whole = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
/** What came off, as a row says it beside a figure: "after $52 returned", "after $20 credited", or both. In cents. */
export const offSaid = (returned, credited = 0) => {
  const said = [returned >= 50 ? `${whole(returned)} returned` : "", credited >= 50 ? `${whole(credited)} credited` : ""].filter(Boolean);
  return said.length ? `after ${said.join(" and ")}` : "";
};
