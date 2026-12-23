/**
 * What a column is called, where the readers would miss it (docs/build/TOGETHER.md). A number left unread is worse than a
 * column left out: an invoice corrected under "Inv #" is then counted twice. So the headings people do write are read, and a
 * column that looks like the number of the invoice, bill or order is asked about before a line is kept, never called unused.
 *
 *   readOrders(text, picks), readCount(text)   lib/stock.js's two readers, given the headings they know: "PO #" is the order's
 *                        number and "QOH" what is on hand. What they say of the file keeps its own headings
 *   numberAsked(text, kind, headings)   what to ask, or null: { missing: [], also: { invoice: "Ticket" }, headings, examples, numbers }.
 *                        headings: what the reader said of each (lib/importer.js headingsRead)
 *   numberLike(heading, values)   does this column look like a number for the line, the bill or the order?
 * Pure.
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";
import { norm } from "./importer.js";
import { PO_NAMES, SHEET_NAMES, importPurchaseOrders, importStockSheet } from "./stock.js";

/** The names lib/stock.js knows are first; these come after, each read as the name it stands for. */
const ORDER = { po: ["PO Number", ["po", "ponum", "purchaseordernumber", "purchaseordernum", "poref", "poid", "orderref", "ordernum", "order", "docno", "docnum", "docnumber", "doc", "documentnumber", "refno", "ref", "reference", "referenceno", "referencenumber", "number"]] };
const COUNT = { onHand: ["On Hand", ["qoh", "qtyoh", "onhandqty", "onhandquantity", "qtyinstock", "stockonhand", "soh"]], what: ["Description", ["itemdescription", "productdescription"]], counted: ["Count Date", ["datecounted", "dateofcount", "counteddate", "inventorydate"]], code: ["Item Code", ["itemnumber", "partnumber", "productnumber", "itemid", "productid", "stockcode"]] };

const tidy = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
/** The text with a heading or two of its first row renamed, and what each was: { text, was: { new: old } }. */
function renamed(text, book, known, picks = null) {
  const said = String(text ?? "").replace(/^\uFEFF/, ""), head = parseCsv(said)[0]?.cells ?? [], h = head.map(norm), was = new Map();
  let out = said;
  for (const [key, [name, others]] of Object.entries(book)) {
    const own = picks?.[key] ? head.findIndex((c) => tidy(c) === tidy(picks[key])) : -1;
    if (own < 0 && known[key].some((n) => h.includes(n))) continue;
    const at = own >= 0 ? own : others.map((n) => h.indexOf(n)).find((i) => i >= 0);
    if (at == null || at < 0) continue;
    // in the first row alone, as a whole cell
    const cell = head[at].replace(/"/g, '""').replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), next = out.replace(new RegExp(`(^|[\\n,;\\t|])(\\s*"?\\s*)${cell}(\\s*"?\\s*)(?=$|[\\r\\n,;\\t|])`), (_, a, b, c) => `${a}${b}${name}${c}`);
    if (next === out) continue;
    // one the reader knew under the name now taken would be read in its place: it keeps its own name with a mark
    out = next; was.set(name, tidy(head[at]));
  }
  return { text: out, was };
}
const asWritten = (got, was) => (was.size && got.headings ? { ...got, headings: got.headings.map(([k, h]) => [k, k && was.has(h) ? was.get(h) : h]) } : got);
/** "Ordered" over figures is how many, not the day, where another column holds the day. */
function howMany(text) {
  const all = parseCsv(String(text ?? "")).slice(0, 60), h = (all[0]?.cells ?? []).map(norm), at = h.indexOf("ordered");
  if (at < 0 || PO_NAMES.qty.some((n) => h.includes(n)) || !PO_NAMES.ordered.some((n) => n !== "ordered" && h.includes(n))) return {};
  const under = all.slice(1).map((r) => String(r.cells[at] ?? "").trim()).filter(Boolean);
  return under.length && under.every((v) => /^[\d,.]+$/.test(v)) ? { qty: ["Qty", ["ordered"]] } : {};
}
export function readOrders(text, picks = null) { const r = renamed(text, { ...ORDER, ...howMany(text) }, PO_NAMES, picks); return asWritten(importPurchaseOrders(r.text), r.was); }
export function readCount(text) { const r = renamed(text, COUNT, SHEET_NAMES); return asWritten(importStockSheet(r.text), r.was); }

/** Words of a number of something, in a heading: "Ticket #", "Doc ID", "Our ref". */
const SAYS = /#|(?:^|[^a-z])(?:no|nos|nbr|num|number|id|ref|reference|ticket|doc|document|inv|invoice|order|so|po|bill|trans|transaction|txn|voucher|slip|docket|confirmation)(?:$|[^a-z])/i;
/** And of what is another thing's number: who, what, where, or the books'. */
const OTHER = /(?:cust|client|account|acct|\bgl\b|ledger|vendor|supplier|phone|tel\b|fax|mobile|zip|post|tax|vat|ein|item|product|sku|part|upc|barcode|serial|lot|batch|bin|shelf|aisle|rep\b|salesperson|employee|store|branch|warehouse|class|dept|department|check|cheque|ship|track|route|days|qty|units?|weight|page|line\b)/i;
const CODE = /^[\w./#-]{1,24}$/;
export function numberLike(heading, values) {
  const said = values.map(tidy).filter(Boolean);
  if (!said.length || OTHER.test(heading)) return false;
  const codes = said.filter((v) => /\d/.test(v) && CODE.test(v) && !parseDate(v) && !/^\$|\.\d{2}$/.test(v));
  if (codes.length < said.length * 0.8) return false;
  if (SAYS.test(tidy(heading))) return true;
  // under a heading that says nothing: letters and figures together, or figures all as long, four or more of them
  const lengths = new Set(codes.map((v) => v.length)), plain = codes.every((v) => parseCents(v) != null);
  return new Set(codes).size > 1 && new Set(codes).size >= codes.length / 3 && (plain ? lengths.size === 1 && codes[0].length >= 4 : true);
}

const NUMBER = { invoices: "invoice", bills: "bill", purchase_orders: "po" };
/** The columns of a file no reader took, with what is under each: [{ heading, values }]. */
export function untaken(text, headings) {
  const left = new Set(headings.filter(([k]) => !k).map(([, h]) => h));
  if (!left.size) return [];
  const records = parseCsv(String(text ?? "")), all = headings.map(([, h]) => h), at = records.slice(0, 40).findIndex((r) => { const own = new Set(r.cells.map((c) => String(c ?? "").trim().slice(0, 60))); return all.every((h) => own.has(h)); });
  if (at < 0) return [];
  return records[at].cells.map((c, i) => ({ heading: String(c ?? "").trim(), at: i })).filter((c) => left.has(c.heading.slice(0, 60)))
    .map((c) => ({ heading: c.heading, values: records.slice(at + 1, at + 400).map((r) => String(r.cells[c.at] ?? "").trim()) }));
}
export function numberAsked(text, kind, headings) {
  const key = NUMBER[kind];
  if (!key || !headings?.length || headings.some(([k]) => k === key)) return null;
  const left = untaken(text, headings), like = left.filter((c) => numberLike(c.heading, c.values));
  if (!like.length) return null;
  const best = like.find((c) => SAYS.test(c.heading)) ?? like[0];
  return { missing: [], also: { [key]: best.heading }, headings: like.map((c) => c.heading), examples: Object.fromEntries(like.map((c) => [c.heading, [...new Set(c.values.filter(Boolean))].slice(0, 3)])), numbers: true };
}
/** Which of the headings nothing was read from look like a number of something, for lib/passage.js to say so. */
export const numbersLeft = (text, headings) => untaken(text, headings ?? []).filter((c) => numberLike(c.heading, c.values)).map((c) => c.heading.slice(0, 60));
