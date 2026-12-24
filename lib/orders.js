/**
 * What an order is, in one place (docs/build/ONTOLOGY.md, "What an order is"). Everything that counts orders, says the
 * last one's day, a usual gap, who went quiet, who bought an item or at what price reads it from here.
 *
 *   An order is an invoice with something bought on it. With no invoice numbers, it is a customer's day with something
 *   bought on it.
 *   Something bought is a line with an amount above zero. A free sample, a quantity of 0 and a voided line are not.
 *   A return or a credit is its own thing: never an order, linked to its customer and its item. It comes off what was
 *   sold, on its own day, and off the order it names where it carries that order's number.
 *
 * The hard ones:
 *   bought and returned on one invoice    one order, on the day something was bought. It comes to what the invoice does,
 *                                         and `returned` says how much of that came back
 *   an invoice that comes to 0 or less    still an order when something was bought on it: they did order that day
 *   billed again                          two invoices are two orders: no file says that one stands in for the other. Sent
 *                                         again under its own number, it is one
 *   a credit with no invoice number       a credit on its own day, never taken off an order that nothing ties it to
 *   a discount or freight below zero      comes off the invoice it is on, and is not a return. Alone, it is a credit
 *   freight or a restocking fee           on a credit, part of the credit; alone on an invoice, something bought.
 *                                         A finance charge or a late fee is never something bought
 *
 *   isBought(r)        whether a line is something bought, by the line alone
 *   papersOf(rows, asOf?)   { orders, credits, kindOf, bought, others }: orders and credits by customer, oldest first;
 *                      kindOf(row): "bought", "back" (returned or credited) or "beside" (free, void, a discount on an
 *                      order); bought: the lines of orders that are something bought; others: every other line
 *   backIn(papers)     what was given back on them: { cents, goods }
 *   offSaid(cents, goods)   "after $52 returned", for a figure that looks odd beside the orders without it
 *
 * Pure: no clock, no storage, no network.
 */

/** The words that name a charge or a discount, where a whole name is made of them: "Freight", "Less: 10% trade discount". */
const CHARGE = /\b(?:discount|disc|freight|shipping|delivery|postage|handling|restocking|re-stocking|surcharge|fees?|rebate|allowance|adjustment|coupon|promo|promotion|tax|charges?|interest|credit)\b/i;
const ONLY = /^(?:(?:less|early|prompt|cash|trade|volume|quantity|customer|sales|loyalty|promo|promotion|promotional|price|pricing|invoice|order|payment|pay|discount|disc|freight|shipping|delivery|postage|handling|restocking|re-stocking|restock|fuel|surcharge|fees?|charges?|allowance|rebate|adjustment|coupon|credit|tax|finance|service|interest|late|outbound|inbound|on|for|and|the|off|of|net|\d+(?:\.\d+)?)|[\s,.:;&%$()/#*+-])+$/i;
/** What is added for paying late: a customer who only gets these has bought nothing. */
const FINANCE = /\b(?:finance charges?|late (?:fee|charge|payment)s?|interest(?: charges?)?)\b/i;
const charges = new Map();
/** Whether a line's name is a discount, freight or a fee, and not goods or work. */
export function isCharge(what) {
  const had = charges.get(what);
  if (had !== undefined) return had;
  const is = typeof what === "string" && what.length <= 80 && CHARGE.test(what) && what.trim().split(/\s+/).every((w) => ONLY.test(w));
  if (charges.size >= 20_000) charges.clear();
  charges.set(what, is);
  return is;
}

/** Whether a line is something bought, by the line alone: never a credit, a return, a free sample or a quantity of 0 at no charge. */
export const isBought = (r) => r.cents > 0 && !(r.qty < 0) && !((r.unitExact ?? r.unitCents ?? 1) <= 0);
/** Whether a line gives something back: goods, or money. */
const isBack = (r) => r.cents < 0 || r.qty < 0;

const kept = new WeakMap();
const NONE = { orders: new Map(), credits: new Map(), kindOf: () => null, bought: [], others: [] };
/** The orders and the credits in a business's invoice lines, up to a day where one is given. Read it, never change it. */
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
function papersMade(rows, asOf) {
  const by = new Map(), kinds = new Map(), bought = [], others = [];
  for (const r of rows) {
    if (!r.who || !r.when || (asOf && r.when > asOf)) continue;
    const a = by.get(r.who) ?? by.set(r.who, new Map()).get(r.who);
    // with no number nothing ties a return to the order of that day, so it stands alone
    const key = r.invoice ? `i:${r.invoice}` : isBack(r) && !isCharge(r.what) ? `r:${r.when}` : `d:${r.when}`;
    (a.get(key) ?? a.set(key, []).get(key)).push(r);
  }
  const orders = new Map(), credits = new Map();
  for (const [who, papers] of by) {
    const mine = [], back = [];
    for (const [key, lines] of papers) {
      const order = lines.some((r) => isBought(r) && !isCharge(r.what)) || (lines.some((r) => isBought(r) && !FINANCE.test(r.what)) && !lines.some(isBack));
      const o = { who, key, number: lines[0].invoice ?? null, when: null, cents: 0, units: 0, hasUnits: false, lines: [], due: null, paid: null, open: null, items: new Set(), returned: 0, goods: false };
      for (const r of lines) {
        const kind = order && isBought(r) ? "bought" : isBack(r) && !(order && isCharge(r.what)) ? "back" : "beside";
        kinds.set(r, kind);
        o.cents += r.cents ?? 0;
        if (r.qty != null) { o.units += r.qty; o.hasUnits = true; }
        o.lines.push(r.line);
        if (r.left != null) o.left = r.left;
        // the order's day is the day something was bought: a credit written on its number later does not move it
        if (kind === "bought" || !order) { if (!o.when || r.when < o.when) o.when = r.when; o.items.add(r.code ?? r.what); }
        if (kind === "back") { o.returned -= r.cents ?? 0; o.goods ||= r.qty < 0 || !isCharge(r.what); }
        if (r.due && !o.due) o.due = r.due;
        if (r.paid && !o.paid) o.paid = r.paid;
        if (o.open == null && r.open != null) o.open = r.open;
      }
      // nothing bought and nothing given back (a voided invoice, a free sample alone) is neither
      if (order) mine.push(o); else if (o.cents !== 0 || lines.some(isBack)) back.push(o);
    }
    if (mine.length) orders.set(who, mine.sort(oldest));
    if (back.length) credits.set(who, back.sort(oldest));
  }
  for (const r of rows) { const k = kinds.get(r); if (k === "bought") bought.push(r); else if (k) others.push(r); }
  return { orders, credits, kindOf: (r) => kinds.get(r) ?? null, bought, others };
}

/** What was given back on a run of papers, in cents, and whether goods came back. */
export const backIn = (papers) => papers.reduce((t, o) => ({ cents: t.cents + o.returned, goods: t.goods || (o.returned > 0 && o.goods) }), { cents: 0, goods: false });
/** What came off, as a row says it beside a figure: "after $52 returned"; "credited" where nothing says goods came back. */
export const offSaid = (cents, goods = true) => (cents >= 50 ? `after $${Math.round(cents / 100).toLocaleString("en-US")} ${goods ? "returned" : "credited"}` : "");
