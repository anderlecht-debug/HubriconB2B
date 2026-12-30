/**
 * What a field is called on a screen, in the words an owner would use for it. The same field reads the same on a thing's
 * own page, over a list's column, in its filters and in its side panel (BRAND.md v17); one not named here is said by its
 * own name. A page that prints says the same words. Files that are downloaded keep the field's name (lib/get_out.js), so
 * one taken before still lines up.
 *
 *   wordFor(kind, property)   the owner's word, or null
 *   percent(n)                a percent as a screen and a page that prints say it
 *
 * Pure: strings in, a string out.
 */
const OWNERS = {
  customer: { account: "Name", number: "Customer number", kind: "Kind of business", terms_days: "Payment terms", days_since_order: "Since their last order", usual_gap_days: "Usually orders every", longest_gap_days: "Longest between orders", days_past_usual: "Past their usual", gap_this_long_pct: "How often they go this long", stands: "How they are ordering", spend_usd: "Bought, all time", avg_order_usd: "Average order", last_order: "Last ordered", last_order_usd: "Last order came to", last_4_weeks_usd: "Last 4 weeks", usual_4_weeks_usd: "Usual 4 weeks", spend_change_pct: "Last 4 weeks against usual", items: "Different items bought", days_to_pay: "Usually pays in", open_usd: "Not paid yet" },
  item: { units: "Sold, all time", sales_usd: "Sales, all time", accounts: "Customers who bought it", lines: "Invoice lines", days_since_sold: "Since last sold", last_price_usd: "Usual price", list_price_usd: "Price", last_cost_usd: "Last cost", margin_pct: "Left after cost", sold: "Do you sell it", box_of: "How many in one box", cost_open: "Its cost isn't known yet" },
  supplier: { supplier: "Name", items: "Different items", bills: "Bill lines", spend_usd: "Billed, all time", lead_days: "Usually arrives in", open_orders: "Orders still to arrive", bill_days: "Days its bill comes after the goods" },
  supplier_bill: { as_billed: "As their bill has it", cost_rounded: "Cost kept only to the cent", ahead: "Dated past today" },
  order: { order: "Invoice", account: "Customer", days_to_pay: "Paid in", open: "Still to be paid", days_past_due: "Past due" },
};
/** What a list works out for itself, whichever kind it is about: only a word that is true on every one of them. */
const WORKED = { period_usd: "This period", before_usd: "The period before", change_pct: "Change", recent_usd: "Lately", down_usd: "Down by" };
const has = (o, k) => Boolean(o) && Object.hasOwn(o, k);

export const wordFor = (kind, p) => (has(OWNERS, kind) && has(OWNERS[kind], p) ? OWNERS[kind][p] : has(WORKED, p) ? WORKED[p] : null);

/** A percent to a tenth under 100, and whole above. What is short of 100% never reads as all of it. */
export const percent = (v) => `${(Math.abs(v) >= 100 ? Math.round(v) : Math.sign(v) * Math.min(99.9, Math.round(Math.abs(v) * 10) / 10) || 0).toLocaleString("en-US")}%`;
