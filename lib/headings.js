/**
 * What a column is called, where the readers would miss it (docs/build/TOGETHER.md). A number left unread is worse than a
 * column left out: an invoice corrected under "Inv #" is then counted twice. So the headings people do write are read, and a
 * column that looks like the number of the invoice, bill or order is asked about before a line is kept, never called unused.
 *
 *   readOrders(text, picks), readCount(text)   lib/stock.js's two readers, given the headings they know: "PO #" is the order's
 *                        number and "QOH" what is on hand. What they say of the file keeps its own headings
 *   numberAsked(text, kind, headings, { said, whys, back })   what to ask, or null: { missing: [], also: { invoice: "Ticket" }, headings,
 *                        examples, numbers, holds, not, does }. headings: what the reader said of each (lib/importer.js headingsRead).
 *                        whys: { ref: "KM stands on 6 different days" | null }, each such column judged over every file sent. One is
 *                        chosen for them only where it alone holds (holds). said: { ref: false }, headings they have answered for
 *                        before (lib/number_said.js), never asked about again unless back: the one in use turns out not to be one
 *   withColumns(text, kind, got) -> got    what stands under every column that may be the number, kept on each line read
 *                        (marked, lib/number_said.js), where no clear heading says it
 *   withBalance(text, got) -> got    what a Balance column says is left to pay, kept on each line of an invoice export (owing)
 *   numberLike(heading, values, kind)   does this column look like a number for the line, the bill or the order?
 * Pure.
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";
import { notNumbers, numberIn, WEAK, weakBill } from "./doc_number.js";
import { norm } from "./importer.js";
import { balances } from "./owed.js";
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
export function readOrders(text, picks = null, said = {}) {
  const r = renamed(text, { ...ORDER, ...howMany(text) }, PO_NAMES, picks), got = asWritten(importPurchaseOrders(r.text), r.was);
  // a heading that only suggests the order's number is weighed by what is under it, as an invoice's is
  const heading = got.headings?.find(([k]) => k === "po")?.[1], clear = !heading || /^(?:po|purchase|order)/.test(norm(heading)), own = said[norm(heading)];
  const rows = got.rows.map((x) => { const no = numberIn(x.po); return { ...x, po: /\d/.test(no) ? no : null, ...(no && !clear ? { marked: { under: heading, no } } : {}) }; });
  if (clear || picks?.po || own) return { ...got, rows };
  if (own === false) return { ...got, rows: rows.map((x) => ({ ...x, po: null })), headings: got.headings.map(([k, h]) => [k === "po" ? "" : k, h]) };
  const why = notNumbers(rows.map((x) => ({ no: x.marked?.no, who: x.supplier, day: x.ordered, code: x.code, what: x.what })), "suppliers");
  return why ? { ...got, rows: rows.map((x) => ({ ...x, po: null })), headings: got.headings.map(([k, h]) => [k === "po" ? "" : k, h]), number: [{ heading, why }] } : { ...got, rows };
}
export function readCount(text) { const r = renamed(text, COUNT, SHEET_NAMES); return asWritten(importStockSheet(r.text), r.was); }

/** Words of a number of something, in a heading: "Ticket #", "Doc ID", "Our ref". */
const SAYS = /#|(?:^|[^a-z])(?:no|nos|nbr|num|number|id|ref|reference|ticket|doc|document|inv|invoice|order|so|po|bill|trans|transaction|txn|voucher|slip|docket|confirmation)(?:$|[^a-z])/i;
/** And of what is another thing's number: who, what, where, or the books'. */
const OTHER = /(?:cust|client|account|acct|\bgl\b|ledger|vendor|supplier|phone|tel\b|fax|mobile|zip|post|tax|vat|ein|item|product|sku|part|upc|barcode|serial|lot|batch|bin|shelf|aisle|rep\b|salesperson|employee|store|branch|warehouse|class|dept|department|check|cheque|ship|track|route|days|qty|units?|weight|page|line\b)/i;
const CODE = /^[\w./#-]{1,24}$/;
/** On a file of bills "Supplier's invoice ref" is the bill's own number, not the supplier's. */
const THEIRS = /^\s*(?:vendor|supplier)(?:'?s)?\b\W*(?=.*(?:inv|bill|ref|doc))/i;
export function numberLike(heading, values, kind = null) {
  const said = values.map(tidy).filter(Boolean);
  if (!said.length || OTHER.test(kind === "bills" ? heading.replace(THEIRS, "") : heading)) return false;
  const codes = said.filter((v) => /\d/.test(v) && CODE.test(v) && !parseDate(v) && !/^\$|\.\d{2}$/.test(v));
  if (codes.length < said.length * 0.8) return false;
  if (SAYS.test(tidy(heading))) return true;
  // under a heading that says nothing: letters and figures together, or figures all as long, four or more of them
  const lengths = new Set(codes.map((v) => v.length)), plain = codes.every((v) => parseCents(v) != null);
  return new Set(codes).size > 1 && new Set(codes).size >= codes.length / 3 && (plain ? lengths.size === 1 && codes[0].length >= 4 : true);
}

const NUMBER = { invoices: "invoice", bills: "bill", purchase_orders: "po" };
/** The row of the file its headings stand on, by the headings a reader found: { records, at }, or null. */
function headsAt(text, headings) {
  const records = parseCsv(String(text ?? "")), all = headings.map(([, h]) => h), at = records.slice(0, 40).findIndex((r) => { const own = new Set(r.cells.map((c) => String(c ?? "").trim().slice(0, 60))); return all.every((h) => own.has(h)); });
  return at < 0 ? null : { records, at };
}
/** The columns of a file no reader took, with what is under each: [{ heading, values }]. */
export function untaken(text, headings) {
  const left = new Set(headings.filter(([k]) => !k).map(([, h]) => h));
  if (!left.size) return [];
  const found = headsAt(text, headings);
  if (!found) return [];
  const { records, at } = found;
  return records[at].cells.map((c, i) => ({ heading: String(c ?? "").trim(), at: i })).filter((c) => left.has(c.heading.slice(0, 60)))
    .map((c) => ({ heading: c.heading, values: records.slice(at + 1, at + 400).map((r) => String(r.cells[c.at] ?? "").trim()) }));
}
/** What a Balance column says is left on each line of an invoice export, where its figures can be that (lib/owed.js). */
const BALANCE = /^(?:open|unpaid|invoice|line|remaining|outstanding)?(?:balance|balancedue|amountdue|amountopen|openamount|outstanding|unpaidamount|amountoutstanding)$/;
export function withBalance(text, got) {
  const headings = got.read?.headings ?? got.headings, free = headings?.filter(([k, h]) => !k && BALANCE.test(norm(h))) ?? [];
  if (got.kind !== "invoices" || free.length !== 1) return got;
  const found = headsAt(text, headings), at = found ? found.records[found.at].cells.findIndex((c) => tidy(c) === tidy(free[0][1])) : -1;
  if (at < 0) return got;
  const by = new Map(found.records.slice(found.at + 1).map((r) => [r.line, parseCents(r.cells[at])])), left = balances(got.rows, Object.fromEntries(got.rows.map((r) => [r.line, by.get(r.line) ?? null])));
  if (!left) return got;
  const as = (hs) => hs?.map(([k, h]) => [!k && h === free[0][1] ? "owing" : k, h]);
  return { ...got, rows: got.rows.map((r, i) => (left[i] == null ? r : { ...r, owing: left[i] })), ...(got.read ? { read: { ...got.read, headings: as(got.read.headings) } } : { headings: as(got.headings) }) };
}
export function withColumns(text, kind, got, clear) {
  const key = NUMBER[kind], headings = got.read?.headings ?? got.headings, taken = headings?.find(([k]) => k === "invoice" || k === key)?.[1];
  if (!key || !headings?.length || (taken && clear(kind, taken))) return got;
  const may = untaken(text, headings).filter((c) => WEAK.includes(norm(c.heading)) || (kind === "bills" && weakBill(c.heading)) || numberLike(c.heading, c.values, kind)).map((c) => c.heading);
  const found = may.length ? headsAt(text, headings) : null;
  if (!found) return got;
  const cols = found.records[found.at].cells.map((c, i) => [tidy(c), i]).filter(([h]) => may.some((m) => tidy(m) === h)), by = new Map(found.records.slice(found.at + 1).map((r) => [r.line, r.cells]));
  const rows = got.rows.map((r) => {
    const cells = by.get(r.line), own = r.marked ? norm(r.marked.under) : null;
    const also = Object.fromEntries(cols.filter(([h]) => norm(h) !== own).map(([h, i]) => [h, numberIn(cells?.[i])]).filter(([, v]) => v));
    if (!Object.keys(also).length) return r;
    if (r.marked) return { ...r, marked: { ...r.marked, also } };
    const [[first]] = cols, { [first]: no = "", ...rest } = also;
    return { ...r, marked: { under: first, no, ...(Object.keys(rest).length ? { also: rest } : {}) } };
  });
  return { ...got, rows };
}
export function numberAsked(text, kind, headings, { said = {}, whys = {}, back = null } = {}) {
  const key = NUMBER[kind], own = headings?.find(([k]) => k === "invoice" || k === key)?.[1];
  if (!key || !headings?.length || (own && !back)) return null;
  // one that was read as the number, and is in doubt now, is asked about beside the others: said or not, all of them are offered
  const all = untaken(text, own ? headings.map(([k, h]) => [k === "invoice" || k === key ? "" : k, h]) : headings).filter((c) => (back || said[norm(c.heading)] === undefined) && (Object.hasOwn(whys, norm(c.heading)) || numberLike(c.heading, c.values, kind)));
  if (!all.length) return null;
  const why = (c) => whys[norm(c.heading)] ?? null, holds = all.filter((c) => !why(c)).map((c) => c.heading), not = all.filter(why).map((c) => ({ heading: tidy(c.heading), why: why(c) }));
  // none holds, and one says by its own name that it is the number: that one stands chosen, with what was seen beside it
  const named = all.map((c) => c.heading).filter((h) => NAMED[kind]?.test(norm(h)));
  return { missing: [], also: { [key]: holds.length === 1 ? holds[0] : !holds.length && named.length === 1 ? named[0] : "" }, headings: all.map((c) => c.heading), examples: Object.fromEntries(all.map((c) => [c.heading, [...new Set(c.values.filter(Boolean))].slice(0, 3)])), numbers: true, holds, ...(not.length ? { not } : {}), does: TAKES };
}
const NAMED = { invoices: /^inv(?:oice)?(?:no|num|number)?$/, bills: /^(?:bill|inv(?:oice)?)(?:no|num|number)?$/, purchase_orders: /^po(?:no|num|number)?$/ };
/** What choosing a column does, said beside the choice. */
const TAKES = "Lines with a number you already have take the old line's place.";
/** The question in words, saying what was seen under a column that was not taken. */
export function numberSay(kind, { headings, holds = [], not = [], also = {} }) {
  const what = { invoices: "invoice", bills: "bill", purchase_orders: "order" }[kind], seen = not.slice(0, 3).map((n) => `under ${n.heading}, ${n.why}`).join("; ");
  const left = not.length ? `I did not take ${not.length === 1 ? not[0].heading : not.length === 2 ? `${not[0].heading} or ${not[1].heading}` : "these columns"} for the ${what} number: ${seen}. ` : `I found no ${what} number by name. `;
  const chosen = Object.values(also)[0];
  if (!holds.length && chosen) return `${not.length === 1 ? `${tidy(chosen)} reads as the ${what} number, but ${not[0].why}` : `Under ${tidy(chosen)}, ${not.find((n) => n.heading === tidy(chosen))?.why ?? not[0].why}`}. It is chosen because of its name. If it is something else, choose None of them. Then read the file.`;
  if (!holds.length) return `${left}If ${headings.length === 1 ? "it" : "one of them"} is the ${what} number all the same, choose it. If not, leave it on None of them. Then read the file.`;
  return `${left}${holds.length === 1 ? `${tidy(holds[0])} looks like it could be one, so it is chosen. Check it` : "More than one column looks like it could be one. Choose it, or None of them"}, then read the file.`;
}
/** Which of the headings nothing was read from look like a number of something, for lib/passage.js to say so. */
export const numbersLeft = (text, headings, kind) => untaken(text, headings ?? []).filter((c) => numberLike(c.heading, c.values, kind)).map((c) => c.heading.slice(0, 60));
