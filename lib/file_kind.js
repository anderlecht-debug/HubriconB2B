/**
 * What a file is, when it is not a list of invoice lines (docs/build/FDE.md, "The first hour"). A first-time owner often
 * runs the report beside the right one: the summary, the customer list, the P&L. "I need the customer, the date, the
 * product and the amount" tells them nothing they can act on, and asking which column is the invoice date of a customer
 * list has no right answer. This names what they sent, what it lacks and the one report to run instead. It says nothing
 * where the file might be sales under names never seen before: then the columns are asked about (lib/layouts.js).
 *
 *   kindSaid(text)          -> one paragraph for the owner, or null
 *   stillNeeds(kind)        -> what a file of another kind leaves to send, before any sales are in
 * Pure.
 */
import { isDay, parseCents, parseCsv } from "./bank.js";
import { COLUMN_NAMES, norm } from "./importer.js";

export const RUN = "Run Sales by Customer Detail instead (in QuickBooks, under Reports; elsewhere, the sales report with a line for each item), set it to the last 12 months or more, export it to Excel and send that.";

const TITLES = [
  [/^(?:profit (?:and|&) loss|income statement|p ?& ?l\b|statement of (?:operations|activities))/i, "This is a profit and loss report. It holds totals for the whole business, not who bought what."],
  [/^(?:balance sheet|trial balance|statement of cash flows|cash flow|general ledger|chart of accounts|account list)/i, "This is a report from your books' own accounts. It doesn't say who bought what."],
  [/^(?:sales|income|revenue) by .*summary|^customer sales summary/i, "This is a summary: one total for each name, with no invoice lines, dates or items under it."],
  [/^(?:a\/?r|accounts receivable|customer) (?:aging|ageing|balance).*|^(?:aged receivables)/i, "This says what each customer owes. It doesn't say what they bought."],
  [/^(?:customer (?:contact )?list|contact list|customers)$/i, "This is a list of your customers, with no invoices on it."],
  [/^(?:product\/service list|item (?:price )?list(?:ing)?|price list|products and services|inventory valuation.*)$/i, "This is a list of your items, with no invoices on it."],
];
const MONTH = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s'.-]*(?:\d{2}|\d{4})?$|^q[1-4]\b|^(?:19|20)\d\d$/i;
const CONTACT = /^(?:phone|mainphone|telephone|mobile|email|emailaddress|mainemail|address|streetaddress|billingaddress|billto\d?|street|city|state|zip|zipcode|postalcode|creditlimit|terms|website|fax|county|country|contactname|firstname|lastname)$/;
// the headings the importer reads a customer, a product and an invoice's own day, count or number by, and who a bill is from
const NAMES = new Set([...COLUMN_NAMES.who, "customerfullname", "supplier", "suppliername", "vendor", "vendorname", "payee"]);
const ITEMS = new Set([...COLUMN_NAMES.what.filter((n) => n !== "memo"), ...COLUMN_NAMES.code]);
const LINE = new Set([...COLUMN_NAMES.qty, ...COLUMN_NAMES.when, ...COLUMN_NAMES.invoice.filter((n) => !["no", "number", "ref", "reference"].includes(n)), "invoice", "num"]);

export function kindSaid(text) {
  const records = parseCsv(String(text ?? "")).slice(0, 400).map((r) => r.cells.map((c) => String(c ?? "").trim()));
  if (!records.length) return null;
  const said = (what) => `${what} ${RUN}`;
  // its columns first: names in a row of three or more, none of them a value
  const at = records.slice(0, 15).findIndex((r) => r.filter(Boolean).length >= 3 && r.filter(Boolean).every((c) => MONTH.test(c) || (parseCents(c) == null && !isDay(c))));
  const heads = at < 0 ? [] : records[at], folded = heads.map(norm).filter(Boolean), body = records.slice(at + 1);
  const count = (is) => folded.filter((x) => (is.has ? is.has(x) : is.test(x))).length;
  // a column of days beside one of amounts may be sales by any name, whatever sits above it
  const share = (i, test) => { const v = body.map((r) => r[i] ?? "").filter(Boolean); return v.length ? v.filter(test).length / v.length : 0; };
  const width = Math.max(0, ...records.map((r) => r.length)), cols = [...Array(width).keys()];
  const days = cols.some((i) => share(i, isDay) >= 0.6);
  const many = count(CONTACT);
  if (many >= 2 && count(NAMES) && !count(ITEMS) && !count(LINE)) return said("This is a list of your customers, with no invoices on it.");
  if (days) return null;
  for (const r of records.slice(0, 6)) if (r.filter(Boolean).length <= 2) for (const c of r) { const t = TITLES.find(([rx]) => rx.test(c)); if (t) return said(t[1]); }
  if (heads.filter((h) => MONTH.test(h)).length >= 2) return said("This is a summary: a total for each month, with no invoice lines, dates or items under it.");
  // a name and one or two figures a row
  const words = cols.filter((i) => share(i, (v) => /[a-z]{2}/i.test(v) && parseCents(v) == null) >= 0.7).length, money = cols.filter((i) => share(i, (v) => parseCents(v.replace(/%$/, "")) != null) >= 0.7).length;
  if (count(ITEMS) && !count(NAMES) && money) return said("This is a list of your items, with no customers or dates on it.");
  if (words === 1 && money) return said("This is a summary: a total for each name, with no invoice lines, dates or items under it.");
  return null;
}

const OTHER = {
  bills: "These are what you bought. Hubris kept them.",
  statement: "This is your bank statement. Hubris kept it.",
  receivables: "These are invoices with what is owed on each and no items. Hubris kept them and joins them to your sales.",
  purchase_orders: "These are orders to your suppliers. Hubris kept them.",
  stock_count: "This is a stock count. Hubris kept it.",
};
/** What is still to send, for an owner whose first file was another kind: their setup starts from sales. */
export const stillNeeds = (kind) => (OTHER[kind] ? `${OTHER[kind]} To start, it still needs what you sold. ${RUN.replace(" instead", "")}` : null);
