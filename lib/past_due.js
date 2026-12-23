/**
 * What a customer owes that is past its day, and what is only still to come: read once here, so the row on Today, its
 * note, the Past due list and the press that keeps an answer never count two different things.
 *
 *   owedBy(ont, key)   { late: [order], later: [order] }, the oldest first. Late is an open invoice past its due day on
 *                      the last day in the files. A customer none of whose invoices carries a due day is late once one
 *                      has waited longer than they usually take; one undated among dated ones is not called late.
 *
 *   dated(orders)      whether each has a due day of its own: without one, "past due" is not a word to use of it
 *
 * Pure: no clock, no storage, no network.
 */
const DAY = 86400000, daysTo = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** With neither a due day nor a usual to go by. */
const TERMS = 30;
export const leftOf = (o) => o.left_usd ?? o.total_usd ?? 0;
export const dated = (orders) => orders.every((o) => o.due);
export function owedBy(ont, key) {
  const c = ont.get("customer", key);
  if (!c) return { late: [], later: [] };
  const usual = c.days_to_pay ?? c.terms_days ?? TERMS, all = ont.linked(c, "places"), dates = all.some((o) => o.due);
  const late = (o) => (dates ? Boolean(o.due) && o.due < ont.asOf : daysTo(o.date, ont.asOf) > usual);
  const open = all.filter((o) => o.open === true && leftOf(o) > 0 && o.date <= ont.asOf).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { late: open.filter(late), later: open.filter((o) => !late(o)) };
}
