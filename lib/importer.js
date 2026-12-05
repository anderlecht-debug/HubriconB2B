/**
 * The importer: every invoice export, from any software, to the one data contract Hubris is built
 * around (docs/build/SPEC.md section 6). Nothing after this file knows which software the client
 * uses. Pure: no DOM, no storage, no network, so it runs in a prospect's own browser (their file is
 * never uploaded) and in Node for the tests.
 *
 * The contract, one row per invoice line:
 *   who    the buying account          when   the invoice date (YYYY-MM-DD)
 *   what   the product                 cents  the line's amount, in cents
 * and line, the file's own line number; and, where the file has them: whoNo (the account's own number), invoice, code (the product's
 * code), qty, unitCents, due, paid. A file that lacks one of the four is not guessed at: the importer
 * says which column it needs, in one sentence, by name.
 *
 *   importInvoices(text)           -> { rows, columns, ask, notes }
 *   importPhotoCopy(text, printed) -> the same, from an invoice report copied out of a photo, used
 *                                     only when its lines add up to the report's printed total
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";

const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** The names each column goes by, in QuickBooks, Xero, NetSuite, Sage and plain spreadsheets. */
export const COLUMN_NAMES = {
  who: ["customer", "customername", "customerfullname", "client", "clientname", "account", "accountname", "billto", "soldto", "shipto", "buyer", "name", "company"],
  whoNo: ["customerno", "customernumber", "customerid", "customercode", "accountno", "accountnumber", "accountid", "custno", "custid"],
  when: ["invoicedate", "date", "txndate", "transactiondate", "orderdate", "docdate", "documentdate", "issueddate", "postingdate"],
  what: ["product", "productname", "item", "itemname", "productservice", "itemdescription", "description", "memo", "memodescription", "sku", "productcode", "itemcode"],
  code: ["productcode", "itemcode", "sku", "itemno", "productno", "productid", "itemid", "partno"],
  cents: ["lineamount", "linetotal", "amount", "extendedprice", "extprice", "netamount", "sales", "salesamount", "total", "linenet", "value"],
  qty: ["qty", "quantity", "units", "qtyshipped", "qtyordered"],
  unitCents: ["unitprice", "price", "rate", "salesprice", "priceeach", "unitcost"],
  invoice: ["invoiceno", "invoicenumber", "invoice", "invoicenum", "num", "no", "docnumber", "refnumber", "transactionno"],
  due: ["duedate", "due"],
  paid: ["paiddate", "datepaid", "paymentdate", "paidon", "datelastpaid"],
};
export const NEEDED = { who: "the customer", when: "the invoice date", what: "the product", cents: "the amount" };

/** The one sentence a file without the four columns gets, naming what it needs. */
export function askFor(missing) {
  const names = missing.map((k) => NEEDED[k]);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `I can't read this file yet. I need ${list} on each line.`;
}

/** Find each contract column in a header row; a column is taken once. */
function columnsOf(header) {
  const h = header.map(norm);
  const taken = new Set();
  const out = {};
  // the code and the number before the names they share with what and who (an "Item Code" is a code)
  for (const key of ["whoNo", "code", "invoice", "due", "paid", "qty", "unitCents", "who", "when", "what", "cents"]) {
    for (const name of COLUMN_NAMES[key]) {
      const i = h.findIndex((x, j) => x === name && !taken.has(j));
      if (i >= 0) { out[key] = i; taken.add(i); break; }
    }
  }
  // a product named only by its code is still a product
  if (out.what == null && out.code != null) out.what = out.code;
  return out;
}

/** The header row: the first of the first 15 rows that names a date and an amount. */
function headerAt(records) {
  for (let r = 0; r < Math.min(records.length, 15); r++) {
    const c = columnsOf(records[r].cells);
    if (c.when != null && c.cents != null) return { row: r, cols: c };
  }
  return null;
}

export function importInvoices(text) {
  const records = parseCsv(text);
  if (!records.length) return { rows: [], columns: {}, ask: "This file is empty.", notes: [] };
  const found = headerAt(records);
  const cols = found?.cols ?? columnsOf(records[0].cells);
  const missing = Object.keys(NEEDED).filter((k) => cols[k] == null);
  // a report with the customer as a heading row above its lines (QuickBooks "Sales by Customer
  // Detail"): the customer is the last heading seen
  const sectioned = missing.length === 1 && missing[0] === "who";
  if (missing.length && !sectioned) return { rows: [], columns: cols, ask: askFor(missing), notes: [] };
  const body = records.slice((found?.row ?? 0) + 1);
  const rows = [];
  const notes = [];
  let heading = null, skipped = 0;
  for (const rec of body) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const date = parseDate(cell("when"));
    const cents = parseCents(cell("cents"));
    if (!date || cents == null) {
      // a heading row names the customer; a total row ("Total for Acme Foods") ends its section
      const first = String(rec.cells.find((c) => String(c).trim()) ?? "").trim();
      if (sectioned && first && !/^total\b/i.test(first) && rec.cells.filter((c) => String(c).trim()).length === 1) heading = first;
      else if (first) skipped++;
      continue;
    }
    const who = sectioned ? heading : cell("who");
    const what = cell("what");
    if (!who || !what) { skipped++; continue; }
    // line: the file's own line, so every find can name the lines it rests on
    const row = { line: rec.line, who: who.replace(/\s+/g, " "), when: date, what: what.replace(/\s+/g, " "), cents };
    if (cols.whoNo != null && cell("whoNo")) row.whoNo = cell("whoNo");
    if (cols.invoice != null && cell("invoice")) row.invoice = cell("invoice");
    if (cols.code != null && cols.code !== cols.what && cell("code")) row.code = cell("code");
    if (cols.qty != null && cell("qty") !== "") { const q = Number(cell("qty").replace(/,/g, "")); if (Number.isFinite(q)) row.qty = q; }
    if (cols.unitCents != null) { const u = parseCents(cell("unitCents")); if (u != null) row.unitCents = u; }
    if (cols.due != null && parseDate(cell("due"))) row.due = parseDate(cell("due"));
    if (cols.paid != null && parseDate(cell("paid"))) row.paid = parseDate(cell("paid"));
    rows.push(row);
  }
  if (sectioned && !rows.length) return { rows: [], columns: cols, ask: askFor(["who"]), notes: [] };
  if (skipped) notes.push(`${skipped} line${skipped === 1 ? "" : "s"} with no date or amount (headings, totals, blanks) ${skipped === 1 ? "was" : "were"} left out.`);
  if (!rows.length) return { rows, columns: cols, ask: askFor(["when", "cents"]), notes };
  rows.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
  return { rows, columns: cols, ask: null, notes };
}

// The contract's own names for its columns, each one the importer reads back as itself.
const OUT = [["who", "Customer"], ["whoNo", "Customer No"], ["invoice", "Invoice No"], ["when", "Invoice Date"], ["what", "Product"],
  ["code", "Product Code"], ["qty", "Qty"], ["unitCents", "Unit Price"], ["cents", "Amount"], ["due", "Due Date"], ["paid", "Paid Date"]];
const quoted = (s) => `"${String(s).replace(/"/g, '""')}"`;
const dollars = (c) => `${c < 0 ? "-" : ""}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Contract rows back to a file importInvoices reads as the same rows, to the field: only the contract's columns
 * (whatever else the owner's export held is not in it), and each row on the line of the owner's own file it was
 * read from, so every find still names the lines it rests on. Used to carry the export a prospect dropped on
 * /start into setup's "01 Your sales" (assets/owner-app.js), so it is dropped once.
 * null when the rows cannot be written that way (a row without its line, or lines that do not run upward):
 * then nothing is carried, and the owner sends the file itself.
 */
export function invoicesCsv(rows) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const byLine = [...rows].sort((a, b) => a.line - b.line);
  const keys = OUT.filter(([k]) => ["who", "when", "what", "cents"].includes(k) || byLine.some((r) => r[k] != null));
  const out = [keys.map(([, name]) => name).join(",")];
  for (const r of byLine) {
    // line 1 is this file's header; a row goes on its own line of the owner's file, blank lines between
    if (!Number.isInteger(r.line) || r.line <= out.length) return null;
    if (typeof r.who !== "string" || !r.who || typeof r.what !== "string" || !r.what || !ISO.test(r.when) || !Number.isInteger(r.cents)) return null;
    while (out.length < r.line - 1) out.push("");
    out.push(keys.map(([k]) => {
      const v = r[k];
      if (v == null) return "";
      if (k === "cents" || k === "unitCents") return Number.isInteger(v) ? dollars(v) : "";
      if (k === "qty") return Number.isFinite(v) ? String(v) : "";
      if (k === "when" || k === "due" || k === "paid") return ISO.test(v) ? v : "";
      return quoted(v);
    }).join(","));
  }
  return `${out.join("\n")}\n`;
}

/**
 * An invoice report that arrived as a photo, copied out line by line, used only when it ties: its
 * lines must add up to the total printed on the report, to the cent. A misread digit or a line lost
 * at a page break would otherwise sit under every figure Hubris shows.
 */
export function importPhotoCopy(text, { printedTotal } = {}) {
  const got = importInvoices(text);
  if (got.ask) return got;
  const want = parseCents(printedTotal);
  if (want == null) return { ...got, rows: [], ask: "I need the total printed at the foot of the report, to check the copy against it." };
  const sum = got.rows.reduce((s, r) => s + r.cents, 0);
  if (sum !== want) {
    const off = (Math.abs(sum - want) / 100).toFixed(2);
    return { ...got, rows: [], ask: `The copied lines come to $${(sum / 100).toFixed(2)}, $${off} ${sum > want ? "over" : "short of"} the printed total of $${(want / 100).toFixed(2)}. A line is missing or misread: check the photo again.` };
  }
  return { ...got, notes: [...got.notes, `The copied lines tie to the printed total of $${(want / 100).toFixed(2)}.`] };
}

/**
 * Supplier bills, the optional file that unlocks costs, rebates and a supplier's price creep: one row
 * per bill line, { line, supplier, when, code, what, qty, unitCents, cents, credit }. A line below
 * zero is a credit (a rebate, a return). Without a supplier, a date and an amount it asks, by name.
 */
const BILL_NAMES = {
  supplier: ["supplier", "vendor", "vendorname", "suppliername", "payee", "from"],
  when: ["billdate", "date", "invoicedate", "txndate", "transactiondate", "docdate"],
  code: ["productcode", "itemcode", "sku", "itemno", "partno"],
  what: ["product", "item", "description", "itemdescription", "memo"],
  qty: ["qty", "quantity", "units"],
  unitCents: ["unitcost", "cost", "rate", "price", "unitprice"],
  cents: ["amount", "lineamount", "total", "linetotal", "extendedcost"],
};
export function importBills(text) {
  const records = parseCsv(text);
  if (!records.length) return { rows: [], ask: "This file is empty." };
  const h = records[0].cells.map(norm);
  const taken = new Set();
  const cols = {};
  for (const key of ["code", "supplier", "when", "what", "qty", "unitCents", "cents"]) {
    for (const name of BILL_NAMES[key]) { const i = h.findIndex((x, j) => x === name && !taken.has(j)); if (i >= 0) { cols[key] = i; taken.add(i); break; } }
  }
  const missing = ["supplier", "when", "cents"].filter((k) => cols[k] == null);
  if (missing.length) {
    const names = { supplier: "the supplier", when: "the bill date", cents: "the amount" };
    const list = missing.map((k) => names[k]);
    return { rows: [], ask: `I can't read these bills yet. I need ${list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`} on each line.` };
  }
  const rows = [];
  for (const rec of records.slice(1)) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const when = parseDate(cell("when")), cents = parseCents(cell("cents"));
    if (!when || cents == null || !cell("supplier")) continue;
    const q = Number(cell("qty").replace(/,/g, ""));
    rows.push({ line: rec.line, supplier: cell("supplier").toUpperCase().replace(/\s+/g, " "), when, code: cell("code") || null, what: cell("what") || cell("code"),
      qty: Number.isFinite(q) && cell("qty") !== "" ? q : null, unitCents: parseCents(cell("unitCents")), cents, credit: cents < 0 });
  }
  rows.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
  return { rows, ask: rows.length ? null : "I found no bill line with a supplier, a date and an amount." };
}
