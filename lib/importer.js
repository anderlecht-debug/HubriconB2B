/**
 * The importer: any invoice export to the one contract Hubris reads (docs/history/SPEC.md section 6). Pure, so it runs
 * in a prospect's browser (the file is never uploaded) and in Node. One row per invoice line: who, when (YYYY-MM-DD),
 * what, cents, line (the file's own), and where the file has them whoNo, invoice, code, qty, unitCents, due, paid
 * (and unitExact, the unit price in dollars, where it has a part of a cent).
 * A file without one of the four is asked for it by name, never guessed at.
 *   importInvoices(text, { names, picks }) -> { rows, columns, ask, notes, values, missing }
 *     values: dates or amounts unreadable. names: what the layout book has learned (lib/layouts.js namesOf), read
 *     after the names below. picks: the owner's own answer, { who: "Bill-to party" }, a column by its heading.
 *     missing: on an ask for columns, the ones not found, so the app can ask which column each is.
 */
import { parseCents, parseDollars, parseCsv, parseDate } from "./bank.js";

export const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** The names each column goes by, in QuickBooks, Xero, NetSuite, Sage and plain spreadsheets. */
export const COLUMN_NAMES = {
  who: ["customername", "customerfullname", "customer", "customerproject", "client", "clientname", "account", "accountname", "contactname", "contact", "billto", "soldto", "shipto", "buyer", "name", "company"],
  whoNo: ["customerno", "customernumber", "customerid", "customercode", "accountno", "accountnumber", "accountid", "custno", "custid"],
  when: ["invoicedate", "date", "txndate", "transactiondate", "orderdate", "docdate", "documentdate", "issueddate", "postingdate"],
  what: ["product", "productname", "item", "itemname", "productservice", "productservicefullname", "itemdescription", "description", "memo", "memodescription", "sku", "productcode", "itemcode"],
  code: ["productcode", "itemcode", "inventoryitemcode", "stockcode", "sku", "itemno", "productno", "productid", "itemid", "partno"],
  cents: ["lineamount", "linetotal", "amount", "extendedprice", "extprice", "netamount", "sales", "salesamount", "total", "linenet", "value"],
  qty: ["qty", "quantity", "units", "qtyshipped", "qtyordered"],
  unitCents: ["unitprice", "unitamount", "price", "rate", "salesprice", "priceeach", "unitcost"],
  invoice: ["invoiceno", "invoicenumber", "invoice", "invoicenum", "num", "no", "docnumber", "documentnumber", "refnumber", "transactionno"],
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

/** What a system writes where it has nothing: never a customer's name, nor a product's. */
const NOTHING = /^(?:n\/?a|#(?:n\/a|ref!|name\?|value!|div\/0!|null!|num!|spill!|calc!)|null|none|undefined|nil|-+|\?+|\(blank\))$/i;
/** An invoice's status that takes it off the books. */
const VOID = /^(void|voided|cancell?ed|deleted)$/i;
/** What an invoice says once for all its lines. */
const FROM_ABOVE = ["who", "whoNo", "when", "invoice", "due", "paid"];
/** A line that sums others up: "Subtotal", "Total for Acme", "Net sales". A product can start with the word ("Total Care cleaner"). */
const SUMMED = /^(?:(?:sub|grand|net|invoice|customer|page|report|order|running|sales|opening|closing|ending)[\s-]*)*(?:totals?|sum|balance)(?:\s*(?:due|for|of|forward|sales|amount|units?|qty|quantity|usd|net|gross|items?|lines?|cases|(?:19|20)\d\d|:|-).*)?\s*$|^all (?:customers|items|products|invoices)\b|^(?:net|gross|total) sales\b|\btax(?:es)? collected\b/i;
/** A count as people and systems write it: "1,200", "12 EA", "(3)", "3-", "+5", "1e3". null when it is not one. */
export function readQty(value) {
  const said = String(value ?? "").trim().replace(/^\+/, "").replace(/^(\d+)\.$/, "$1");
  if (/^\d+(\.\d+)?e\+?\d{1,2}$/i.test(said)) return Number(said);
  const m = said.match(/^(\(|-)?\s*(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*(\)|-)?(?:\s*[a-z]{1,10}\.?)?$/i);
  if (!m || (m[2] == null && m[3] == null)) return null;
  const n = Number(`${(m[2] ?? "0").replace(/,/g, "")}${m[3] ?? ""}`);
  return m[1] || m[4] === "-" ? -n || 0 : n;
}

// one date order a file: "13/01" day first, "01/13" month first, both refused
const SL = /^(\d\d?)[/-](\d\d?)([/-]\d.*)$/;
export const MIXED_DATES = "I can't read this file yet. Some dates are day first and some month first: send it with every date as 2026-01-31.";

/** A heading as a person sees it: two spaces, or a line break inside it, look like one space. */
const asSaid = (h) => String(h ?? "").replace(/\s+/g, " ").trim();
/** Find each contract column in a header row; a column is taken once. */
export function columnsOf(header, { names = {}, picks = null } = {}) {
  const h = header.map(norm);
  const taken = new Set();
  const out = {};
  // the owner's own answer first: a column named by its heading, exactly as the file has it
  for (const [key, heading] of Object.entries(picks ?? {})) {
    if (!COLUMN_NAMES[key]) continue;
    const i = header.findIndex((x, j) => asSaid(x) === asSaid(heading) && !taken.has(j));
    if (i >= 0) { out[key] = i; taken.add(i); }
  }
  // the code and the number before the names they share with what and who (an "Item Code" is a code)
  for (const key of ["whoNo", "code", "invoice", "due", "paid", "qty", "unitCents", "who", "when", "what", "cents"]) {
    if (out[key] != null) continue;
    for (const name of [...COLUMN_NAMES[key], ...(names[key] ?? [])]) {
      const i = h.findIndex((x, j) => x === name && !taken.has(j));
      if (i >= 0) { out[key] = i; taken.add(i); break; }
    }
  }
  // a product named only by its code is still a product
  if (out.what == null && out.code != null) out.what = out.code;
  // the product in words (QuickBooks' Memo/Description)
  const words = h.findIndex((x, j) => /^(memo)?(item)?description$|^memo$/.test(x) && !taken.has(j));
  if (words >= 0 && out.code == null) out.words = words;
  // whether the invoice still stands: a voided one keeps its amount in some systems' exports
  const status = h.findIndex((x, j) => /^(invoice|document|doc|txn|transaction)?status$/.test(x) && !taken.has(j));
  if (status >= 0) out.status = status;
  return out;
}

/** The header row: the first of the first 15 rows that names a date and an amount. */
function headerAt(records, how) {
  for (let r = 0; r < Math.min(records.length, 15); r++) {
    const c = columnsOf(records[r].cells, how);
    if (c.when != null && c.cents != null) return { row: r, cols: c };
  }
  return null;
}

export function importInvoices(text, how = {}) {
  const records = parseCsv(text);
  if (!records.length) return { rows: [], columns: {}, ask: "This file is empty.", notes: [] };
  const found = headerAt(records, how);
  const cols = found?.cols ?? columnsOf(records[0].cells, how);
  const missing = Object.keys(NEEDED).filter((k) => cols[k] == null);
  // a report with the customer as a heading row above its lines (QuickBooks "Sales by Customer
  // Detail"): the customer is the last heading seen
  const sectioned = missing.length === 1 && missing[0] === "who";
  if (missing.length && !sectioned) return { rows: [], columns: cols, ask: askFor(missing), notes: [], missing };
  const body = records.slice((found?.row ?? 0) + 1);
  let d = 0, m = 0;
  for (const rec of body) { const x = String(rec.cells[cols.when] ?? "").match(SL); if (x) { d |= x[1] > 12; m |= x[2] > 12; } }
  if (d && m) return { rows: [], columns: cols, ask: MIXED_DATES, notes: [], values: true };
  const readDate = (v) => parseDate(d ? String(v).trim().replace(SL, "$2/$1$3") : v);
  const rows = [];
  const notes = [];
  let heading = null, above = null, skipped = 0, unnamed = 0, bare = 0, uncounted = 0, filled = 0, dated = 0, priced = 0, voided = 0;
  for (const rec of body) {
    const own = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    // a report that writes an invoice's customer and day once, on its first line, leaves them blank under it: the very
    // next line, with a product and an amount, is that same invoice when it repeats its number or says how many were
    // sold. A sum at the foot of the report does neither, and is nobody's sale
    const line = !sectioned && own("what") && !SUMMED.test(own("what")) && parseCents(own("cents")) != null;
    const under = above && line && rec.line === above.line + 1
      && (own("invoice") ? own("invoice") === above.invoice : !own("when") && !own("who") && readQty(own("qty")) != null);
    const cell = (k) => own(k) || (under && FROM_ABOVE.includes(k) ? above[k] : "");
    if (under && (!own("when") || !own("who"))) filled++;
    const date = readDate(cell("when"));
    const cents = parseCents(cell("cents"));
    dated += !!date; priced += cents != null;
    if (!date || cents == null) {
      // a heading row names the customer; a total row ("Total for Acme Foods") ends its section
      const first = String(rec.cells.find((c) => String(c).trim()) ?? "").trim();
      if (sectioned && first && !/^total\b/i.test(first) && rec.cells.filter((c) => String(c).trim()).length === 1) heading = first;
      else if (line && !own("when")) bare++;
      else if (first) skipped++;
      above = null;
      continue;
    }
    const who = sectioned ? heading : cell("who");
    const what = cell("what");
    if (!who || !what || NOTHING.test(who) || NOTHING.test(what)) { unnamed++; above = null; continue; }
    if (/^(grand\s+)?totals?\b/i.test(who)) { skipped++; above = null; continue; }
    above = { ...Object.fromEntries(FROM_ABOVE.map((k) => [k, cell(k)])), line: rec.line };
    // line: the file's own line, so every find can name the lines it rests on
    const row = { line: rec.line, who: who.replace(/\s+/g, " "), when: date, what: what.replace(/\s+/g, " "), cents };
    if (cols.whoNo != null && cell("whoNo")) row.whoNo = cell("whoNo");
    if (cols.invoice != null && cell("invoice")) row.invoice = cell("invoice");
    if (cols.code != null && cols.code !== cols.what && cell("code")) row.code = cell("code");
    // "CODE words" beside "words": CODE is its code
    const said = cols.words != null && !row.code && cell("words").replace(/\s+/g, " "), c = said && row.what.endsWith(` ${said}`) && row.what.slice(0, -said.length - 1);
    if (c && !/\s/.test(c)) Object.assign(row, { code: c, what: said });
    if (cols.qty != null && cell("qty") !== "") { const q = readQty(cell("qty")); if (q != null) row.qty = q; else uncounted++; }
    if (cols.unitCents != null) { const u = parseCents(cell("unitCents")); if (u != null) row.unitCents = u;
      // a price with a part of a cent (0.0425) is kept as the file wrote it beside the cents, for a quote to use
      const whole = parseDollars(cell("unitCents")); if (u != null && Math.abs(whole * 100 - u) > 1e-6) row.unitExact = whole; }
    // a voided invoice is on the books at nothing, as a system that writes its amount as 0 says it
    if (cols.status != null && VOID.test(cell("status")) && cents) { voided++; row.cents = 0; row.qty = 0; }
    if (cols.due != null && readDate(cell("due"))) row.due = readDate(cell("due"));
    if (cols.paid != null && readDate(cell("paid"))) row.paid = readDate(cell("paid"));
    rows.push(row);
  }
  if (sectioned && !rows.length) return { rows: [], columns: cols, ask: askFor(["who"]), notes: [], missing: ["who"] };
  if (skipped) notes.push(`${skipped} line${skipped === 1 ? "" : "s"} with no date or amount (headings, totals, blanks) ${skipped === 1 ? "was" : "were"} left out.`);
  if (filled) notes.push(`${filled} line${filled === 1 ? "" : "s"} left the customer or the date blank under the first line of an invoice, and ${filled === 1 ? "was" : "were"} read as that invoice's.`);
  if (voided) notes.push(`${voided} line${voided === 1 ? " is" : "s are"} marked void or cancelled, and count${voided === 1 ? "s" : ""} for nothing.`);
  if (bare) notes.push(`${bare} line${bare === 1 ? "" : "s"} with an amount but no date ${bare === 1 ? "was" : "were"} left out.`);
  if (uncounted) notes.push(`${uncounted} line${uncounted === 1 ? " has a quantity" : "s have a quantity"} I can't read, and ${uncounted === 1 ? "was" : "were"} read without it.`);
  if (unnamed) notes.push(`${unnamed} line${unnamed === 1 ? "" : "s"} with an amount but no customer or no product ${unnamed === 1 ? "was" : "were"} left out.`);
  if (!rows.length) {
    const [w, k, eg] = !dated ? ["dates", "when", "2026-01-31"] : !priced ? ["amounts", "cents", "1234.56"] : [];
    return { rows, columns: cols, notes, values: !!w, ask: w ? `I can't read the ${w} in your "${records[found?.row ?? 0].cells[cols[k]]}" column: send them as ${eg}.` : askFor(["when", "cents"]) };
  }
  if (d) notes.push("Your dates were read day first (31/01/2026).");
  const again = repeatedInvoices(rows);
  if (again.size) {
    for (let i = rows.length - 1; i >= 0; i--) if (again.has(i)) rows.splice(i, 1);
    const one = again.size === 1;
    notes.push(`${again.size} line${one ? "" : "s"} came twice, the same invoice exported again, and ${one ? "was" : "were"} read once.`);
  }
  // one account under two spellings (or one number under two names): one account, its commonest spelling
  const merged = oneSpelling(rows);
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
      if (k === "unitCents" && Number.isFinite(r.unitExact)) return String(r.unitExact);
      if (k === "cents" || k === "unitCents") return Number.isInteger(v) ? dollars(v) : "";
      if (k === "qty") return Number.isFinite(v) ? String(v) : "";
      if (k === "when" || k === "due" || k === "paid") return ISO.test(v) ? v : "";
      return quoted(v);
    }).join(","));
  }
  return `${out.join("\n")}\n`;
}

/** A business's name as one key: case, punctuation, "&", a leading "the" and a legal suffix make no difference. */
export function businessKey(name) {
  const w = String(name ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  while (w.length > 1 && SUFFIX.has(w.at(-1))) w.pop();
  if (w.length > 1 && w[0] === "the") w.shift();
  return w.join("");
}
const SUFFIX = new Set(["inc", "incorporated", "llc", "co", "corp", "corporation", "ltd", "limited", "company", "lp", "llp", "pllc"]);

/** Each business in rows under its commonest spelling (by its number where it has one), in place. How many spellings went. */
export function oneSpelling(rows, who = "who") {
  const key = (r) => (r.whoNo ? `#${r.whoNo}` : `=${businessKey(r[who])}`), by = new Map(), pick = new Map();
  for (const r of rows) { const n = by.get(key(r)) ?? by.set(key(r), new Map()).get(key(r)); n.set(r[who], (n.get(r[who]) ?? 0) + 1); }
  let merged = 0;
  for (const [k, n] of by) { pick.set(k, [...n].sort((a, b) => b[1] - a[1])[0][0]); merged += n.size - 1; }
  for (const r of rows) r[who] = pick.get(key(r));
  return merged;
}

/** The indexes of lines of an invoice exported again: a run of its lines that repeats an earlier run, line for line. */
function repeatedInvoices(rows) {
  const out = new Set(), runs = new Map(), sig = (a, b) => rows.slice(a, b).map((r) => [r.when, r.what, r.code, r.qty, r.cents].join("|")).join("\n");
  for (let i = 0, j; i < rows.length; i = j) {
    const no = rows[i].invoice;
    for (j = i + 1; no != null && rows[j]?.invoice === no;) j++;
    if (no == null) continue;
    // pasted right after itself: its halves match
    const h = (j - i) / 2, end = h >= 2 && h % 1 === 0 && sig(i, i + h) === sig(i + h, j) ? i + h : j, s = sig(i, end), seen = runs.get(no) ?? runs.set(no, new Set()).get(no);
    for (let k = seen.has(s) ? i : end; k < j; k++) out.add(k);
    seen.add(s);
  }
  return out;
}
