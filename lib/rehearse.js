/**
 * A demo to rehearse (/demo?practice=1): the demo itself, for an owner who is made up or typed in, with nothing saved. What
 * a real one brings (their file's counts, what they said) is made up here, and only on a page that says Practice.
 *
 *   rehearseLink({ business, first, city, trade, file })  its address; file: as if they had sent their invoices first
 *   practiceFile(now)     counts in the shape a call keeps of a real file (lib/book.js keptOf)
 *   EXAMPLE_ANSWERS       what an owner might say to each question, to fill the presenter in one tap
 */
export const rehearseLink = (p = {}) => `/demo?${new URLSearchParams([["practice", "1"], ["for", p.business], ["first", p.first], ["city", p.city], ["trade", p.trade], ["file", p.file ? "1" : ""]].filter(([, v]) => v))}`;

export function practiceFile(now = new Date()) {
  const day = (back) => new Date(now.getTime() - back * 86400e3).toISOString().slice(0, 10);
  return { accounts: 86, asOf: day(2), map: { customer: 86, item: 412, order: 1893, order_line: 5240, price: 967, payment: 1711, first: day(367), last: day(2) } };
}

export const EXAMPLE_ANSWERS = {
  tool: "QuickBooks and a whiteboard", toolMonthly: "400", gaps: "Chasing late payments every Friday", bend: "It won't show me when we're running low on material",
  ai: "That it makes things up", wish: "Tell me when a customer stops ordering",
};
