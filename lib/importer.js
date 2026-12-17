/**
 * The importer: any invoice export to the one contract Hubris reads (docs/history/SPEC.md section 6). Pure, so it runs
 * in a prospect's browser (the file is never uploaded) and in Node. One row per invoice line: who, when (YYYY-MM-DD),
 * what, cents, line (the file's own), and where the file has them whoNo, invoice, code, qty, unitCents, due, paid.
 * A file without one of the four is asked for it by name, never guessed at.
 *   importInvoices(text) -> { rows, columns, ask, notes, values } (values: dates or amounts unreadable)
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";

const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** The names each column goes by, in QuickBooks, Xero, NetSuite, Sage and plain spreadsheets. */
export const COLUMN_NAMES = {
  who: ["customername", "customerfullname", "customer", "customerproject", "client", "clientname", "account", "accountname", "billto", "soldto", "shipto", "buyer", "name", "company"],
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

// one date order a file: "13/01" day first, "01/13" month first, both refused
const SL = /^(\d\d?)[/-](\d\d?)([/-]\d.*)$/;
export const MIXED_DATES = "I can't read this file yet. Some dates are day first and some month first: send it with every date as 2026-01-31.";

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
  let d = 0, m = 0;
  for (const rec of body) { const x = String(rec.cells[cols.when] ?? "").match(SL); if (x) { d |= x[1] > 12; m |= x[2] > 12; } }
  if (d && m) return { rows: [], columns: cols, ask: MIXED_DATES, notes: [], values: true };
  const readDate = (v) => parseDate(d ? String(v).trim().replace(SL, "$2/$1$3") : v);
  const rows = [];
  const notes = [];
  let heading = null, skipped = 0, dated = 0, priced = 0;
  for (const rec of body) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const date = readDate(cell("when"));
    const cents = parseCents(cell("cents"));
    dated += !!date; priced += cents != null;
    if (!date || cents == null) {
      // a heading row names the customer; a total row ("Total for Acme Foods") ends its section
      const first = String(rec.cells.find((c) => String(c).trim()) ?? "").trim();
      if (sectioned && first && !/^total\b/i.test(first) && rec.cells.filter((c) => String(c).trim()).length === 1) heading = first;
      else if (first) skipped++;
      continue;
    }
    const who = sectioned ? heading : cell("who");
    const what = cell("what");
    if (!who || !what || /^(grand\s+)?totals?\b/i.test(who)) { skipped++; continue; }
    // line: the file's own line, so every find can name the lines it rests on
    const row = { line: rec.line, who: who.replace(/\s+/g, " "), when: date, what: what.replace(/\s+/g, " "), cents };
    if (cols.whoNo != null && cell("whoNo")) row.whoNo = cell("whoNo");
    if (cols.invoice != null && cell("invoice")) row.invoice = cell("invoice");
    if (cols.code != null && cols.code !== cols.what && cell("code")) row.code = cell("code");
    if (cols.qty != null && cell("qty") !== "") { const q = Number(cell("qty").replace(/,/g, "")); if (Number.isFinite(q)) row.qty = q; }
    if (cols.unitCents != null) { const u = parseCents(cell("unitCents")); if (u != null) row.unitCents = u; }
    if (cols.due != null && readDate(cell("due"))) row.due = readDate(cell("due"));
    if (cols.paid != null && readDate(cell("paid"))) row.paid = readDate(cell("paid"));
    rows.push(row);
  }
  if (sectioned && !rows.length) return { rows: [], columns: cols, ask: askFor(["who"]), notes: [] };
  if (skipped) notes.push(`${skipped} line${skipped === 1 ? "" : "s"} with no date or amount (headings, totals, blanks) ${skipped === 1 ? "was" : "were"} left out.`);
  if (!rows.length) {
    const [w, k, eg] = !dated ? ["dates", "when", "2026-01-31"] : !priced ? ["amounts", "cents", "1234.56"] : [];
    return { rows, columns: cols, notes, values: !!w, ask: w ? `I can't read the ${w} in your "${records[found?.row ?? 0].cells[cols[k]]}" column: send them as ${eg}.` : askFor(["when", "cents"]) };
  }
  if (d) notes.push("Your dates were read day first (31/01/2026).");
  // one account under two spellings (or one number under two names): one account, its commonest spelling
  const key = (r) => (r.whoNo ? `#${r.whoNo}` : `=${r.who.toLowerCase().replace(/[^a-z0-9]/g, "")}`), by = {}, pick = {};
  for (const r of rows) (by[key(r)] ??= {})[r.who] = (by[key(r)][r.who] ?? 0) + 1;
  let merged = 0;
  for (const k in by) { const n = Object.entries(by[k]).sort((a, b) => b[1] - a[1]); pick[k] = n[0][0]; merged += n.length - 1; }
  for (const r of rows) r.who = pick[key(r)];
  if (merged) notes.push(`${merged} account name${merged > 1 ? "s" : ""} spelled two ways, each read as one account.`);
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
 * Contract rows back to a file importInvoices reads as the same rows, each on its owner's line, so /start's export
 * reaches setup's "01 Your sales" (assets/owner-app.js) undropped. null when they can't be (no line, out of order).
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

/** An invoice report copied out of a photo, used only when its lines tie to its printed total, to the cent. */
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

/** Supplier bills (costs, rebates, price creep): { line, supplier, when, code, what, qty, unitCents, cents, credit } a line. */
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
