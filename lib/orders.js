/**
 * What each line of an invoice is, and so what an order is, in one place (docs/build/ONTOLOGY.md, "What an order is").
 * Everything that counts orders, says the last one's day, a usual gap, who went quiet, who bought an item, what came back
 * or what is owed reads it from here.
 *
 *   A line is one of these, decided once for the whole file:
 *     bought   an item or work they sell, with an amount above zero
 *     back     a quantity below zero of something they sell: goods sent back
 *     off      money off: a discount, a coupon, a credit for no goods. Never "returned"
 *     charge   what rides on an invoice: freight, a fee, a deposit, a finance charge, a late fee, tax
 *     none     a free sample, a voided line, a quantity of 0 at no charge
 *   The evidence, in this order: the sign of the quantity and of the money; whether they sell, buy or count the item; its
 *   name; and how it rides. A shop that sells freight sells it by itself on most of the invoices it is on, so there it is
 *   bought. Where the files can't tell, it is read as a charge and `unsure` says so, for its page to say it.
 *
 *   An order is an invoice with something bought on it, on the day it was bought. With no invoice numbers, it is a
 *   customer's day with something bought on it.
 *   A credit is a paper with nothing bought on it that comes to less than nothing, or to nothing with goods back on it.
 *   A bill of charges alone is owed like any invoice, and is no order: nobody bought anything that day.
 *
 * The hard ones:
 *   bought and returned on one invoice    one order. It comes to what the invoice does, and `returned` says how much came back
 *   an invoice that comes to 0 or less    still an order when something was bought on it: they did order that day
 *   billed again                          two invoices are two orders: no file says that one stands in for the other. Sent
 *                                         again under its own number, it is one
 *   a credit with no invoice number       a credit on its own day, never taken off an order that nothing ties it to
 *   written later on an order's number    a credit (or a charge) of its own, on the day it was written, so every month's
 *                                         money is the same wherever it is added up
 *
 *   markLines(inputs)       writes what each line is on it, read from every line, bill and count of a business, so a part of
 *                           the lines read alone gives the same answer. Lines nobody marked are read from each other
 *   isBought(r), isBack(r), isCharge(what)
 *   papersOf(rows, asOf?)   { orders, credits, fees, apart, kindOf, paperOf, bought, others, unsure }: by customer, oldest
 *                           first. apart: the credits and the bills of charges together, for a sum; others: every line that
 *                           is not bought; unsure: [{ what, code, alone, of }], charges they may be selling
 *   asksReturns(words)      whether a sentence asks for what customers sent back
 *   returnsSaid(words)      the sentence with those words made one, "sentback"
 *   backIn(papers)          what came off on them: { returned, credited } in cents
 *   offSaid(returned, credited)   "after $52 returned and $20 credited", for a figure that looks odd without it
 *
 * Pure: no clock, no storage, no network.
 */
import { owedOf } from "./owed.js";

/** The words that name a charge or a discount, where a whole name is made of them: "Freight", "Less: 10% trade discount". */
const CHARGE = /\b(?:discount|disc|freight|shipping|delivery|postage|handling|restocking|re-stocking|surcharge|fees?|rebate|allowance|adjustment|coupon|promo|promotion|tax|charges?|interest|credit|deposit)\b/i;
const ONLY = /^(?:(?:less|early|prompt|cash|trade|volume|quantity|customer|sales|loyalty|promo|promotion|promotional|price|pricing|invoice|order|payment|pay|discount|disc|freight|shipping|delivery|postage|handling|restocking|re-stocking|restock|fuel|surcharge|fees?|charges?|allowance|rebate|adjustment|coupon|credit|deposit|tax|finance|service|interest|late|outbound|inbound|on|for|and|the|off|of|net|\d+(?:\.\d+)?)|[\s,.:;&%$()/#*+-])+$/i;
/** A name that ends in what it is: "Pallet fee", "Small order charge", "Core deposit". */
const ENDS = /\b(?:fees?|charges?|surcharges?|deposits?|freight|postage)[\s.)\d%$#-]*$/i;
/** What takes money off, whichever way its sign is written. */
const LESS = /\b(?:discount|disc|rebate|allowance|coupon|promo|promotion|credit)\b/i;
/** Never what a shop sells, however often it stands alone: what is added for paying late, for sending goods back, and tax. */
const NEVER = /\b(?:finance charges?|late (?:fee|charge|payment)s?|interest(?: charges?)?|re-?stocking(?: (?:fee|charge)s?)?|surcharges?|(?:sales |use )?tax)\b/i;
const charges = new Map();
/** Whether a line's name is a discount, freight or a fee, and not goods or work. */
export function isCharge(what) {
  const had = charges.get(what);
  if (had !== undefined) return had;
  const is = typeof what === "string" && what.length <= 80 && (ENDS.test(what) || (CHARGE.test(what) && what.trim().split(/\s+/).every((w) => ONLY.test(w))));
  if (charges.size >= 20_000) charges.clear();
  charges.set(what, is);
  return is;
}

const low = (s) => String(s ?? "").trim().toLowerCase();
const idOf = (r) => low(r.code ?? r.what);
const SOLD = { alone: 0.5, share: 0.1 }, MAYBE = { papers: 3, alone: 0.15, share: 0.03 }, RIDES = { papers: 5, items: 5, known: 0.8 };
const paperKey = (r) => `${r.who}|${r.invoice ?? r.when}`;

/**
 * What each of these lines is: { kindOf(row), unsure }. bills and sheet are what they buy and count, which says that an
 * item is goods, or that everything else is.
 */
function readLines(rows, bills = null, sheet = null) {
  const items = new Map(), papers = new Map(), counted = new Set(), billed = new Set();
  for (const s of sheet ?? []) for (const v of [s.code, s.what]) if (v) counted.add(low(v));
  for (const b of bills ?? []) if (!(b.cents < 0)) for (const v of [b.code, b.what]) if (v) billed.add(low(v));
  for (const r of rows) {
    if (!(r.cents > 0) || r.qty < 0) continue;
    const id = idOf(r), k = paperKey(r);
    const x = items.get(id) ?? items.set(id, { id, what: r.what, code: r.code ?? null, named: isCharge(r.what), one: true, papers: new Set(), counted: counted.has(id) || counted.has(low(r.what)), billed: billed.has(id) || billed.has(low(r.what)) }).get(id);
    x.papers.add(k);
    if (r.qty != null && r.qty !== 1) x.one = false;
    (papers.get(k) ?? papers.set(k, new Set()).get(k)).add(x);
  }
  const all = papers.size, plain = [...items.values()].filter((x) => !x.named), known = plain.filter((x) => x.counted || x.billed).length, charge = new Set(), unsure = [];
  for (const x of items.values()) {
    if (x.counted) continue;
    if (x.named) {
      if (NEVER.test(x.what) || LESS.test(x.what)) { charge.add(x.id); continue; }
      const alone = [...x.papers].filter((k) => [...papers.get(k)].every((y) => y.named)).length;
      if (alone >= x.papers.size * SOLD.alone && alone >= all * SOLD.share) continue;
      charge.add(x.id);
      if (alone >= MAYBE.papers && alone >= x.papers.size * MAYBE.alone && alone >= all * MAYBE.share) unsure.push({ what: x.what, code: x.code, alone, of: x.papers.size });
    } else if (x.one && !x.billed && x.papers.size >= RIDES.papers && plain.length > RIDES.items && known >= (plain.length - 1) * RIDES.known
      && [...x.papers].every((k) => [...papers.get(k)].some((y) => y !== x && !y.named))) charge.add(x.id);
  }
  const sells = (r) => { const id = idOf(r); return !charge.has(id) && (items.has(id) || counted.has(id) || billed.has(id) || counted.has(low(r.what)) || billed.has(low(r.what))); };
  const kindOf = (r) => {
    const c = r.cents ?? 0;
    if (r.qty < 0) return c > 0 ? "off" : !isCharge(r.what) && (sells(r) || r.qty < -1) ? "back" : c ? "off" : "none";
    if (c < 0) return "off";
    if (!c) return "none";
    return !charge.has(idOf(r)) ? "bought" : LESS.test(r.what) ? "off" : "charge";
  };
  return { kindOf, unsure };
}

/** A sentence about goods customers sent back, for the search box and the lists: never a customer who came back, a tax return or a return of theirs to a supplier. */
const RETURNS = /\b(?:(?:customer |our |any |recent )*returns(?= |$)|returned(?= |$)|(?:sends?|sent|sending|ships?|shipped|brings?|brought) (?:(?!we |us )\w+ ){0,3}back\b|(?:what|items?|products?|goods|stuff|things?|orders?|units|how (?:much|many)(?: \w+)?)(?: (?:that|we sold|has|have|is|are|keeps?|gets?|got))* (?:came|comes?|coming|come|sent) back\b|returning (?:goods|items|products?|stuff|things)|customers? (?:who |that )?returns? (?:goods|items|products?|stuff|things|the most|a lot))/;
const NO_RETURNS = /\b(?:tax(?:es)?|returns? (?:policy|on)|returned (?:calls?|to us|to (?:buy|order)\w*)|returning (?:customers?|accounts?)|(?:we|i) (?:\w+ )?(?:sent|send|return\w*|ship\w*)|to (?:the |our |my )?(?:suppliers?|vendors?))\b/;
export const asksReturns = (words) => { const w = String(words ?? "").toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim(); return RETURNS.test(w) && !NO_RETURNS.test(w) && !/\bwho(?:'s| has| have)? (?:came|come|comes|coming) back\b/.test(w); };
/** The same sentence with those words made one, "sentback", and what else it says kept. */
export const returnsSaid = (words) => (asksReturns(words) ? String(words).replace(RETURNS, (m) => ` ${(m.match(/\b(?:who|what|customers?|items?|products?|how many|how much|most|units)\b/g) ?? []).join(" ")} sentback `).replace(/\s+/g, " ").trim() : words);

/** What a line is, written on it: it goes with the line into every copy of it, and into nothing that is stored or sent. */
const IS = Symbol("what this line is");
const kept = new WeakMap(), marked = new WeakMap(), unsureOf = new WeakMap(), version = new WeakMap();
export function markLines(inputs) {
  const rows = inputs?.rows;
  if (!Array.isArray(rows) || !rows.length) return inputs;
  const had = marked.get(rows), from = [rows.length, inputs.bills, inputs.bills?.length, inputs.sheet, inputs.sheet?.length];
  if (had?.every((v, i) => v === from[i])) return inputs;
  const { kindOf, unsure } = readLines(rows, inputs.bills, inputs.sheet), is = rows.map(kindOf);
  let moved = false;
  rows.forEach((r, i) => { if (r[IS] !== is[i]) { r[IS] = is[i]; moved = true; } });
  marked.set(rows, from); unsureOf.set(rows, unsure);
  if (moved) { kept.delete(rows); version.set(rows, {}); }
  return inputs;
}
/** Changes when what a line is does: what was worked out from the lines before that is worked out again. */
export const marksOf = (rows) => version.get(rows);

/** Whether a line is something bought: never a credit, a return, a charge, a free sample or a quantity of 0 at no charge. */
export const isBought = (r) => (r[IS] ? r[IS] === "bought" : r.cents > 0 && !(r.qty < 0) && !isCharge(r.what));
/** Whether a line is goods sent back. */
export const isBack = (r) => (r[IS] ? r[IS] === "back" : r.qty < 0 && !(r.cents > 0) && !isCharge(r.what));

const NONE = { orders: new Map(), credits: new Map(), fees: new Map(), apart: new Map(), kindOf: () => null, paperOf: () => null, bought: [], others: [], unsure: [] };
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

const oldest = (x, y) => (x.when < y.when ? -1 : x.when > y.when ? 1 : 0);
const into = (m, k, v) => { const xs = m.get(k); if (xs) xs.push(v); else m.set(k, [v]); };
function papersMade(rows, asOf) {
  const read = rows.every((r) => r[IS]) ? null : readLines(rows), is = (r) => r[IS] ?? read.kindOf(r);
  const by = new Map(), kinds = new Map(), on = new Map(), bought = [], others = [], here = [], sold = new Set();
  for (const r of rows) {
    if (!r.who || !r.when || (asOf && r.when > asOf)) continue;
    const k = is(r);
    here.push(r); kinds.set(r, k);
    if (k === "bought") { bought.push(r); sold.add(idOf(r)); } else others.push(r);
  }
  for (const r of here) {
    // with no number nothing ties what was given back for an item to the order of that day, so it stands alone
    const k = kinds.get(r), key = r.invoice ? `i:${r.invoice}` : k === "back" || (k === "off" && sold.has(idOf(r))) ? `r:${r.when}` : `d:${r.when}`;
    into(by.get(r.who) ?? by.set(r.who, new Map()).get(r.who), key, r);
  }
  const orders = new Map(), credits = new Map(), fees = new Map(), apart = new Map();
  for (const [who, papers] of by) {
    const mine = [], beside = [], said = new Set();
    const add = (key, lines, order, later) => {
      const o = { who, key, number: lines[0].invoice ?? null, label: null, when: null, cents: 0, units: 0, hasUnits: false, lines: [], due: null, paid: null, open: null, left: null, items: new Set(), says: new Set(), returned: 0, credited: 0 };
      let gave = false;
      for (const r of lines) {
        const k = kinds.get(r), c = r.cents ?? 0;
        o.cents += c;
        // a credit for money often says "1" of itself, and freight is one of nothing: neither is a unit of goods
        if (r.qty != null && k !== "off" && k !== "charge") { o.units += r.qty; o.hasUnits = true; }
        o.lines.push(r.line);
        // the order's day is the day something was bought
        if (k === "bought" || !order) { if (!o.when || r.when < o.when) o.when = r.when; o.items.add(r.code ?? r.what); }
        // what a paper that is no order is for: "Freight", "Finance charge 1.5%"
        if (!order && c) o.says.add(r.what);
        if (k === "back") { o.returned -= c; gave = true; }
        if (k === "off" && !order) { o.credited -= c; gave = true; }
        if (r.due && !o.due) o.due = r.due;
      }
      // nothing bought, nothing owed and nothing given back (a voided invoice, a free sample alone) is no paper
      if (!order && !o.cents && !gave) return;
      Object.assign(o, owedOf(lines));
      // the balance their books give is the whole invoice's, and stands on the order: what was written on it later is in it
      if (later && lines.some((r) => r.open != null || r.left != null)) Object.assign(o, { paid: null, open: false, left: null, part: null });
      const fee = !order && o.cents > 0, name = o.number == null ? `${who}, ${o.when}` : o.number, tail = order || (o.number != null && !later) ? "" : fee ? ", charge" : ", credit";
      o.label = `${name}${tail}`;
      for (let i = 2; said.has(o.label); i++) o.label = `${name}${tail}${o.number == null ? "" : `, ${o.when}`}${i > 2 || o.number == null ? ` (${i})` : ""}`;
      said.add(o.label);
      for (const r of lines) on.set(r, o);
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
    if (mine.length) orders.set(who, mine.sort(oldest));
    if (beside.length) apart.set(who, beside.sort(oldest));
  }
  for (const m of [credits, fees]) for (const xs of m.values()) xs.sort(oldest);
  return { orders, credits, fees, apart, kindOf: (r) => kinds.get(r) ?? null, paperOf: (r) => on.get(r) ?? null, bought, others, unsure: unsureOf.get(rows) ?? read?.unsure ?? [] };
}

/** What came off on a run of papers, in cents: goods sent back, and money credited. */
export const backIn = (papers) => papers.reduce((t, o) => ({ returned: t.returned + o.returned, credited: t.credited + o.credited }), { returned: 0, credited: 0 });
const whole = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
/** What came off, as a row says it beside a figure: "after $52 returned", "after $20 credited", or both. In cents. */
export const offSaid = (returned, credited = 0) => {
  const said = [returned >= 50 ? `${whole(returned)} returned` : "", credited >= 50 ? `${whole(credited)} credited` : ""].filter(Boolean);
  return said.length ? `after ${said.join(" and ")}` : "";
};
