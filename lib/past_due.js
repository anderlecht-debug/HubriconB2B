/**
 * What a customer owes that is past its day, and what is only still to come: read once here, so the row on Today, its
 * note, the Past due list and the press that keeps an answer never count two different things.
 *
 *   owedBy(ont, key)   { late, later, credits, used, owes }: the invoices past due and the ones still to come, the oldest first,
 *                      the credits they have not used, and what they owe in all, credits off, in dollars. Those credits come
 *                      off what is late too, the oldest due first, so what is past due is never more than what they owe: an
 *                      invoice they cover is not late at all, and one covered in part has only the rest left on it. used is
 *                      how much of them came off what is late. Late is an open
 *                      invoice whose due day had gone by on the last day the files say it was unpaid (heldTo). A customer none of whose invoices carries a
 *                      due day is late once one has waited longer than they usually take; one undated among dated ones is
 *                      not called late. A bill for a fee or freight alone is owed like any other (lib/orders.js).
 *                      later holds one dated ahead of the last invoice day too: owed like any other, and not late.
 *
 *   invoicesOf(ont)    every invoice sent: the orders, and those bills
 *   openPapers(ont, c) a customer's unpaid invoices and unused credits, all of them
 *
 *   creditsOff(late, spare)   the amounts of the late ones, the oldest due first, once spare is taken off them
 *
 *   heldTo(o, ont)     the day an open invoice's due day is held to: the last day the file that says it is unpaid speaks for, and never today. An
 *                      invoice that fell due since may have been paid since, and nobody can know. That is the files' last day (ont.asOf), or
 *                      where a list of open invoices said it, that list's own day, later or earlier (lib/receivables_import.js). ont.dueTo is
 *                      that list's day where there is one, and an order held to another day carries its own
 *   dueDay(rows, asOf, today)   ont.dueTo: the latest day a list of open invoices speaks for, never past today, or asOf where there is none
 *   dueSaid(ont, day)         that, in a sentence; day: how the screen writes a day
 *
 *   lateSaid(ont, spec, day)  the same, only where a list says days late and they stop at another day than the files do
 *   unpaidAt(o, ont, day)     the same day for one open invoice, inside a sentence
 *   owedFile(ont, open)       the list of open invoices these amounts were read from, or null where the invoices' own file says them
 *
 *   dated(orders)      whether each has a due day of its own: without one, "past due" is not a word to use of it
 *
 * Pure: no clock, no storage, no network.
 */
const DAY = 86400000, daysTo = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** With neither a due day nor a usual to go by. */
const TERMS = 30;
export const leftOf = (o) => o.left_usd ?? o.total_usd ?? 0;
const upTo = (d, today) => (today && d > today ? today : d);
export const dueDay = (rows, asOf, today = null) => { let to = null; for (const r of rows ?? []) if (r.told && r.told !== to && !(to > r.told)) to = r.told; return to ? upTo(to, today) : asOf; };
/** An order as lib/orders.js reads it: the day it is held to. */
export const toldTo = (o, asOf, today = null) => (o.open === true && o.told ? upTo(o.told, today) : asOf);
export const heldTo = (o, ont) => o._to ?? ont.dueTo;
export const dueSaid = (ont, day) => (ont.dueTo !== ont.asOf ? `Days late are counted to ${day(ont.dueTo)}, the last day your list of open invoices covers.` : `Counted to ${day(ont.asOf)}, the last invoice in your files.`);
/** For a list, a table or an answer that says days late or money past due (its spec, however it is written), where they stop at another day than the files do: that day. Else null. */
export const lateSaid = (ont, spec, day) => (ont?.dueTo && ont.dueTo !== ont.asOf && /past_due/.test(JSON.stringify(spec ?? "")) ? dueSaid(ont, day) : null);
/** The day an open invoice was still unpaid, as a sentence says it: "as of Dec 23, the last day your list of open invoices covers". */
export const unpaidAt = (o, ont, day) => { const to = heldTo(o, ont); return `as of ${day(to)}, ${to === ont.asOf ? "the last invoice in your files" : "the last day your list of open invoices covers"}`; };
/** The file what is owed comes from, once a list of open invoices said so for every one of these: its name, without its tab where that says the same. Else null. */
export function owedFile(ont, open) {
  const name = open.length && open.every((o) => o._told) ? ont.files?.owed : null, [, file, tab] = /^(.*\.\w{2,5}), (.*)$/.exec(name ?? "") ?? [];
  return tab && file.toLowerCase().startsWith(tab.toLowerCase()) ? file : name ?? null;
}
const sent = (o) => o._is !== "credit";
export const invoicesOf = (ont) => [...ont.things("order"), ...ont.back("order").filter((o) => o._is === "fee")];
export const openPapers = (ont, c) => ont.linked(c, "places", { back: true }).filter((o) => o.open === true);
export const addLeft = (orders) => Math.round(orders.reduce((t, o) => t + leftOf(o), 0) * 100) / 100;
/** late: [{ due, date, left }], in any one unit; spare: the unused credits, above zero. -> Map(late one -> what is left of it). */
export function creditsOff(late, spare) {
  const out = new Map();
  for (const x of [...late].sort((a, b) => ((a.due ?? a.date) < (b.due ?? b.date) ? -1 : (a.due ?? a.date) > (b.due ?? b.date) ? 1 : 0))) { const took = Math.min(spare, x.left); spare -= took; out.set(x, x.left - took); }
  return out;
}
/** The same order with part of it covered: its key and kind go with it, for they are kept out of sight on it. */
const lessOff = (o, left, off) => Object.defineProperties(Object.create(Object.getPrototypeOf(o)), { ...Object.getOwnPropertyDescriptors(o), left_usd: { value: left, enumerable: true }, _off: { value: off } });
/** Past its day, with credits the customer has not used covering all that is left on it. */
export const isCovered = (o, ont) => o.open === true && leftOf(o) > 0 && Boolean(o.due) && o.due < heldTo(o, ont) && o.days_past_due === 0;
export const dated = (orders) => orders.every((o) => o.due);
export function owedBy(ont, key) {
  const c = ont.get("customer", key);
  if (!c) return { late: [], later: [], credits: [], used: 0, owes: 0 };
  const usual = c.days_to_pay ?? c.terms_days ?? TERMS, all = ont.linked(c, "places", { back: true }).filter(sent), dates = all.some((o) => o.due);
  const late = (o) => !(o.date > ont.asOf) && (dates ? Boolean(o.due) && o.due < heldTo(o, ont) : daysTo(o.date, heldTo(o, ont)) > usual);
  const papers = openPapers(ont, c), open = papers.filter((o) => leftOf(o) > 0).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const credits = papers.filter((o) => leftOf(o) < 0), past = open.filter(late).map((o) => ({ o, due: o.due, date: o.date, left: Math.round(leftOf(o) * 100) })), left = creditsOff(past, Math.round(-addLeft(credits) * 100));
  const still = past.filter((x) => left.get(x) > 0).map((x) => (left.get(x) === x.left ? x.o : lessOff(x.o, left.get(x) / 100, (x.left - left.get(x)) / 100)));
  return { late: still, later: open.filter((o) => !late(o)), credits, used: past.reduce((t, x) => t + x.left - left.get(x), 0) / 100, owes: addLeft(papers) };
}
