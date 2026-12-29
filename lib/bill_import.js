/**
 * Supplier bills (docs/build/ONTOLOGY.md, "The pipeline, measured"): any bill export to { line, supplier, when, code,
 * what, qty, unitCents, unitExact?, cents, credit, bill? } a line (unitExact: the unit cost in dollars, where it has a part
 * of a cent, lib/unit_cost.js; bill: its number, where the file has one; unit, pack: what it is counted in and how many one
 * holds, where the file says, lib/unit_words.js), one supplier however its name was typed. Apart from lib/importer.js so
 * /start's first screen, which reads only invoices, does not carry it. Pure.
 *   importBills(text, { picks, days }) -> { rows, ask, headings, saw, left, spelled, number?, notes, twoWays?, order? }   the order its
 *                    dates are in is settled as lib/importer.js settles it for sales; days: { bills: "day" }, the files' before it;   headings to spelled are what lib/passage.js
 *                    shows of the reading; number: [{ heading, why }], columns that may be the bill's number whose values are not like one
 *   billsFrom(bought) -> rows, from a purchases report lib/importer.js read
 */
import { parseCents, parseCsv, parseDollars } from "./bank.js";
import { numberIn, SURE, setAside, sureBill, WEAK, weakBill, weighed } from "./doc_number.js";
import { codesIn, dayOrder, dayRead, headingsRead, MIXED_DATES, norm, oneSpelling, orderSaid } from "./importer.js";
import { partOfCent } from "./unit_cost.js";
import { packColumn, packQty, qtyOf, unitColumn } from "./unit_words.js";

const tidy = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const BILL_NAMES = {
  supplier: ["supplier", "vendor", "vendorname", "suppliername", "payee", "from", "vendorfullname", "payeename", "suppliercompany", "vendorcompany", "purchasedfrom", "boughtfrom", "billfrom"],
  when: ["billdate", "date", "invoicedate", "txndate", "transactiondate", "docdate", "invdate", "vendorinvoicedate", "supplierinvoicedate", "invoicedt", "invdt", "billdt", "dateofbill", "dateofinvoice", "documentdate", "postingdate", "issuedate", "purchasedate", "trxdate", "transdate", "trandate"],
  due: ["duedate", "due", "billduedate", "invoiceduedate", "paymentduedate"],
  code: ["productcode", "itemcode", "sku", "itemno", "partno", "itemnumber", "partnumber", "productno", "productnumber", "itemid", "productid", "stockcode"],
  what: ["product", "item", "description", "itemdescription", "itemname", "productname", "productservice", "productdescription", "partdescription", "itemdesc", "memodescription", "purchasedescription", "memo"],
  qty: ["qty", "quantity", "units", "qtyreceived", "quantityreceived", "qtyinvoiced", "quantityinvoiced", "qtybilled", "quantitybilled", "qtyordered", "quantityordered"],
  unitCents: ["unitcost", "cost", "rate", "price", "unitprice", "costeach", "priceeach", "costprice", "purchaseprice", "purchasecost", "unitamount"],
  cents: ["amount", "lineamount", "total", "linetotal", "extendedcost", "extendedprice", "extendedamount", "extcost", "extprice", "extamount", "extamt", "lineamt", "linecost", "netamount", "totalcost", "totalamount", "amt"],
};
/** The bill's own number first, then the one its supplier gave it, by any name. What only suggests one is weighed (lib/doc_number.js). */
const SURE_BILL = [(h) => ["billno", "billnumber", "bill", "billnum"].includes(norm(h)), sureBill, (h) => SURE.includes(norm(h))];

/**
 * Whether a file with a customer's column by a loose name ("Ship To", "Company") is a supplier's bills all the same: it names the
 * supplier of each line in a column of its own, no column says customer, and that loose name is one name on every line (the
 * owner's own dock), or its lines carry a cost and no price. A sales export may name an item's supplier too, so neither alone will do.
 */
const LOOSE = /^(?:shipto|billto)|^(?:name|company|companyname|contact|contactname|account|accountname)$/;
export function namesSuppliers(text) {
  const recs = parseCsv(text), at = recs.slice(0, 15).findIndex((r) => r.cells.some((c) => /^(?:vendor|supplier)(?:name|fullname)?$/.test(norm(c))) && r.cells.filter((c) => String(c).trim()).length >= 4);
  if (at < 0) return false;
  const h = recs[at].cells.map(norm), who = h.findIndex((x) => LOOSE.test(x));
  if (who < 0 || h.some((x) => /^(?:customer|client|soldto|buyer)/.test(x))) return false;
  const names = new Set(recs.slice(at + 1).map((r) => tidy(r.cells[who]).toLowerCase()).filter(Boolean));
  return names.size <= 1 || h.some((x) => /cost/.test(x)) && !h.some((x) => /price|^rate$/.test(x));
}

export function importBills(text, { picks = null, said = {}, days = null } = {}) {
  const { head, ...got } = linesOf(text, picks, null, days);
  if (!got.rows.length || head.bill != null) return got;
  const by = new Map(), at = (i) => by.get(i) ?? by.set(i, linesOf(text, picks, i, days)).get(i), taken = new Set(Object.values(head)), free = got.headings.length ? head.cells.map((h, i) => (taken.has(i) ? "" : h)) : [];
  const found = weighed(free, [...free.filter(weakBill).map(norm), ...WEAK], (i) => at(i).rows.map((r) => ({ no: r.marked?.no ?? r.bill, who: r.supplier, day: r.when, code: r.code, what: r.what })), "suppliers", said);
  if (found.at == null) {
    if (found.aside == null) return got;
    const kept = { ...got, rows: setAside(got.rows, at(found.aside).rows) };
    return found.not.length ? { ...kept, number: found.not.map(({ heading, why }) => ({ heading, why })) } : kept;
  }
  const { head: _, ...best } = at(found.at);
  return best;
}

function linesOf(text, picks, number, days = null) {
  const parsed = parseCsv(text);
  if (!parsed.length) return { rows: [], ask: "This file is empty." };
  const colsOf = (cells) => {
    const h = cells.map(norm), taken = new Set(), cols = {};
    // the owner's own answer first: the bill's number, by the heading it stands under
    const own = picks?.bill ? cells.findIndex((c) => tidy(c) === tidy(picks.bill)) : -1;
    if (own >= 0) { cols.bill = own; taken.add(own); }
    if (number != null) taken.add(cols.bill = number);
    for (const key of ["code", "supplier", "when", "what", "qty", "unitCents", "cents", "due"]) {
      if (cols[key] == null) for (const name of BILL_NAMES[key]) { const i = h.findIndex((x, j) => x === name && !taken.has(j)); if (i >= 0) { cols[key] = i; taken.add(i); break; } }
    }
    // a posting day beside a payee is a bank's or a card's own list, never a supplier's bill
    if (/^(?:posting|trans|tran|trx)date$/.test(h[cols.when]) && /^(?:payee|payeename|from)$/.test(h[cols.supplier])) delete cols.when;
    if (cols.bill == null) for (const is of SURE_BILL) { const i = cells.findIndex((c, j) => is(c) && !taken.has(j)); if (i >= 0) { cols.bill = i; break; } }
    return cols;
  };
  const lacks = (cols) => ["supplier", "when", "cents"].filter((k) => cols[k] == null);
  // a report's title and dates sit above its columns
  const at = Math.max(0, parsed.slice(0, 15).findIndex((r) => !lacks(colsOf(r.cells)).length));
  const cols = colsOf(parsed[at].cells), missing = lacks(cols);
  if (missing.length) {
    const names = { supplier: "the supplier", when: "the bill date", cents: "the amount" };
    const list = missing.map((k) => names[k]);
    return { rows: [], ask: `I can't read these bills yet. I need ${list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`} on each line.` };
  }
  const rows = [], spelled = [], named = cols.bill == null ? null : parsed[at].cells[cols.bill], doubtful = named != null && !SURE_BILL.some((is) => is(named)) ? tidy(named) : null;
  // "Item" beside "Description": the item may be its code and the description its name
  const words = cols.code == null && cols.what != null ? parsed[at].cells.findIndex((c, i) => /^(?:item|product)?description$/.test(norm(c)) && !Object.values(cols).includes(i)) : -1;
  const isCode = words < 0 ? () => false : codesIn(parsed.slice(at + 1).filter((r) => parseCents(r.cells[cols.cents]) != null).map((r) => [tidy(r.cells[cols.what]), tidy(r.cells[words])]));
  if (words >= 0 && parsed.slice(at + 1).some((r) => isCode(tidy(r.cells[cols.what])))) { cols.code = cols.what; cols.what = words; }
  const under = parsed.slice(at + 1).map((r) => r.cells), unitAt = unitColumn(parsed[at].cells, under, Object.values(cols)), packAt = packColumn(parsed[at].cells, [...Object.values(cols), unitAt]);
  const column = (k) => (cols[k] == null ? [] : parsed.slice(at + 1).map((r) => r.cells[cols[k]])), held = days?.bills ?? null, way = dayOrder(column("when"), { pick: picks?.dates, held, beside: column("due") });
  if (way.mixed) return { rows: [], ask: MIXED_DATES, values: true };
  for (const rec of parsed.slice(at + 1)) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const when = dayRead(cell("when"), way.order), { qty, unit: beside } = qtyOf(cell("qty")), unit = parseDollars(cell("unitCents"));
    // an amount left blank beside a quantity: the goods came all the same, at its price or at none
    const written = parseCents(cell("cents")), cents = written ?? (!cell("cents") && qty && (cell("code") || cell("what")) ? Math.round(qty * (unit ?? 0) * 100) : null);
    if (!when || cents == null || !cell("supplier")) continue;
    const no = numberIn(cell("bill")), said = (unitAt < 0 ? "" : String(rec.cells[unitAt] ?? "").trim()) || beside, pack = packAt < 0 ? null : packQty(rec.cells[packAt]);
    rows.push({ line: rec.line, supplier: cell("supplier").toUpperCase().replace(/\s+/g, " "), when, code: cell("code") || null, what: cell("what") || cell("code"),
      qty, unitCents: parseCents(cell("unitCents")), ...(partOfCent(unit) ? { unitExact: unit } : {}), cents, ...(written == null ? { worked: true } : {}), credit: cents < 0, ...(/\d/.test(no) ? { bill: no } : {}), ...(no && doubtful ? { marked: { under: doubtful, no } } : {}), ...(said ? { unit: said.slice(0, 30) } : {}), ...(pack ? { pack } : {}) });
  }
  oneSupplier(rows, spelled);
  const saw = parsed.length - at - 1;
  return { head: { cells: parsed[at].cells, ...cols }, rows, headings: headingsRead({ ...cols, ...(unitAt < 0 ? {} : { unit: unitAt }), ...(packAt < 0 ? {} : { pack: packAt }) }, parsed[at].cells), saw, left: saw - rows.length, spelled, notes: [orderSaid(way, held)].filter(Boolean), ...(way.ways ? { twoWays: way.ways } : {}), ...(way.sure ? { order: way.order } : {}), ask: rows.length ? null : "I found no bill line with a supplier, a date and an amount." };
}

/** A report of purchases, whose lines lib/importer.js read and would not take for sales (its bought), as supplier bills. */
export const billsFrom = (bought) => oneSupplier(bought.map((r) => ({ line: r.line, supplier: r.who.toUpperCase(), when: r.when, code: r.code ?? null, what: r.what,
  qty: r.qty ?? null, unitCents: r.unitCents ?? null, ...(r.unitExact != null ? { unitExact: r.unitExact } : {}), cents: r.cents, credit: r.cents < 0, ...(r.invoice ? { bill: r.invoice } : {}), ...(r.marked ? { marked: r.marked } : {}), ...(r.unit ? { unit: r.unit } : {}) })));

function oneSupplier(rows, spelled = null) {
  // one supplier under two spellings ("NORDEN FASTENER", "Norden Fastener Co."): one supplier, its commonest spelling
  oneSpelling(rows, "supplier", spelled);
  return rows.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
}
