/**
 * What the customers owe and when they paid (docs/build/ONTOLOGY.md, "The pipeline, measured"). A sales report
 * (QuickBooks' Sales by Customer Detail) says what was sold and to whom, and nothing of due dates or payments, so the
 * late invoices and the slow payers had nothing to read. This reads the receivables export beside it and puts each
 * invoice's due date and paid date onto its sales lines, by invoice number.
 *
 * It reads, by their columns' names: an invoice list (a number, a due date, a paid date or an open balance), and a
 * report that lists each invoice with the payments under it (QuickBooks' Invoices and Received Payments, Open
 * Invoices: a Transaction Type column, an Invoice row, then its Payment rows). An invoice is paid on the day its
 * payments reach its amount; one with a balance still open is not paid; one whose payment the file does not show is
 * left as the sales file had it, never guessed. One with nothing left to pay and no day given is settled, its day unknown.
 *
 *   importReceivables(text) -> { rows: [{ line, invoice, due, paid, open, left? }], ask }   (open: true, false or null; left: cents still to pay on an open one)
 *   applyReceivables(rows, receivables) -> { rows (each with due, paid and open where its invoice was found), matched, of }
 *
 * Apart from lib/importer.js so /start's first screen does not carry it. Pure.
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";
import { norm } from "./importer.js";

const NAMES = {
  type: ["transactiontype", "type", "txntype"],
  invoice: ["num", "invoiceno", "invoicenumber", "invoice", "invoicenum", "no", "docnumber", "documentnumber", "refnumber"],
  when: ["date", "invoicedate", "txndate", "transactiondate"],
  due: ["duedate", "due"],
  paid: ["paiddate", "datepaid", "paymentdate", "lastpaymentdate", "fullypaidon", "fullypaidondate"],
  cents: ["amount", "total", "invoiceamount", "invoicetotal"],
  open: ["openbalance", "balancedue", "amountdue", "balance", "open"],
};

function columns(cells) {
  const h = cells.map(norm), taken = new Set(), out = {};
  for (const key of ["type", "invoice", "due", "paid", "open", "cents", "when"]) {
    for (const name of NAMES[key]) { const i = h.findIndex((x, j) => x === name && !taken.has(j)); if (i >= 0) { out[key] = i; taken.add(i); break; } }
  }
  return out;
}

export function importReceivables(text) {
  const parsed = parseCsv(text);
  let at = -1, cols = null;
  for (let r = 0; r < Math.min(parsed.length, 15) && at < 0; r++) {
    const c = columns(parsed[r].cells);
    // a number to join by, and something to say of it: a due date, a paid date, an open balance, or payments under it
    if (c.invoice != null && (c.due != null || c.paid != null || c.open != null || c.type != null)) { at = r; cols = c; }
  }
  if (at < 0) return { rows: [], ask: "I can't read what your customers owe from this file yet. I need the invoice number on each line, with its due date, its paid date or what is still open." };
  const byNo = new Map(), order = [];
  let current = null;
  for (const rec of parsed.slice(at + 1)) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const type = cell("type").toLowerCase();
    if (cols.type != null && /payment/.test(type)) {
      // a payment under the invoice it paid
      const day = parseDate(cell("when")), cents = parseCents(cell("cents"));
      if (current && day) current.pays.push({ day, cents: cents == null ? null : Math.abs(cents) });
      continue;
    }
    if (cols.type != null && type && !/invoice/.test(type)) { current = null; continue; }
    const no = cell("invoice");
    if (!no || (cols.type != null && !type)) { if (!no) current = null; continue; }
    const x = byNo.get(no) ?? { line: rec.line, invoice: no, due: null, paid: null, cents: null, openCents: null, pays: [] };
    if (!byNo.has(no)) { byNo.set(no, x); order.push(x); }
    x.due = parseDate(cell("due")) ?? x.due;
    x.paid = parseDate(cell("paid")) ?? x.paid;
    const c = parseCents(cell("cents")), o = parseCents(cell("open"));
    if (c != null) x.cents = c;
    if (o != null) x.openCents = o;
    current = x;
  }
  const rows = order.map((x) => {
    let paid = x.paid;
    if (!paid && x.pays.length && x.cents != null) {
      // paid on the day its payments reach its amount
      let sum = 0;
      for (const p of [...x.pays].sort((a, b) => (a.day < b.day ? -1 : 1))) { sum += p.cents ?? 0; if (sum >= x.cents - 1) { paid = p.day; break; } }
    }
    const open = paid ? false : x.openCents != null ? x.openCents > 0 : null;
    // what is left of one part paid: its open balance, or its amount less the payments under it
    const pays = x.pays.length && x.pays.every((p) => p.cents != null) ? x.pays.reduce((t, p) => t + p.cents, 0) : null;
    const left = paid ? null : x.openCents > 0 ? x.openCents : x.openCents == null && pays != null && x.cents > pays ? x.cents - pays : null;
    return { line: x.line, invoice: x.invoice, due: x.due, paid: open === true ? null : paid, open, ...(left != null ? { left } : {}) };
  });
  return { rows, ask: rows.length ? null : "I found no invoice numbers in this file." };
}

/** An invoice number as one key: "INV-1001", "1001" and "#1001" are the same invoice. */
const key = (no) => { const d = String(no ?? "").replace(/\D/g, ""); return d ? String(Number(d)) : String(no ?? "").trim().toLowerCase(); };

export function applyReceivables(rows = [], receivables = []) {
  if (!receivables?.length) return { rows, matched: 0, of: 0 };
  const by = new Map(receivables.map((r) => [key(r.invoice), r]));
  const seen = new Set(), hit = new Set();
  const out = rows.map((r) => {
    if (r.invoice == null) return r;
    seen.add(key(r.invoice));
    const x = by.get(key(r.invoice));
    if (!x) return r;
    hit.add(key(r.invoice));
    const paid = x.open === true ? undefined : (x.paid ?? r.paid ?? undefined);
    // what the file says is left to pay, where no paid day says it already
    return { ...r, due: x.due ?? r.due ?? undefined, paid, open: paid ? undefined : x.open ?? undefined, left: paid ? undefined : x.left };
  }).map((r) => { for (const k of ["due", "paid", "open", "left"]) if (r[k] === undefined) delete r[k]; return r; });
  return { rows: out, matched: hit.size, of: seen.size };
}
