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
 *   importReceivables(text) -> { rows: [{ line, invoice, due, paid, open, left?, to? }], ask }   (open: true, false or null; left: cents still to pay on an open one;
 *                              to: the last day the list speaks for, on an open one: the day it says it is as of, else the latest invoice or payment on it)
 *   applyReceivables(rows, receivables, { since }) -> { rows (each with due, paid and open where its invoice was found), matched, of }
 *                              told on an open line: the day it is known to be unpaid on. That is the list's own day, or since where that is later: the last
 *                              day of the sales it came beside, where they were sent after it (lib/agent_store.js). No day late is counted past it (lib/past_due.js)
 *
 * Apart from lib/importer.js so /start's first screen does not carry it. Pure.
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";
import { headingsRead, norm, onceEach } from "./importer.js";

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
  const byNo = new Map(), order = [], stated = parsed.slice(0, at).map((r) => parseDate(/\bas (?:of|at)[:\s]+(.+?)\s*$/i.exec(r.cells.filter((c) => String(c ?? "").trim()).join(" "))?.[1] ?? "")).find(Boolean) ?? null;
  let latest = null;
  const seen = (d) => { if (d && (!latest || d > latest)) latest = d; };
  let current = null;
  for (const rec of parsed.slice(at + 1)) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const type = cell("type").toLowerCase();
    if (cols.type != null && /payment/.test(type)) {
      // a payment under the invoice it paid
      const day = parseDate(cell("when")), cents = parseCents(cell("cents"));
      seen(day);
      if (current && day) current.pays.push({ day, cents: cents == null ? null : Math.abs(cents) });
      continue;
    }
    if (cols.type != null && type && !/invoice|credit/.test(type)) { current = null; continue; }
    const no = cell("invoice");
    if (!no || (cols.type != null && !type)) { if (!no) current = null; continue; }
    // a credit is kept apart from an invoice of the same number
    const isCredit = /credit/.test(type) || parseCents(cell("cents")) < 0, id = `${isCredit}|${no}`;
    const x = byNo.get(id) ?? { line: rec.line, invoice: no, due: null, paid: null, cents: null, openCents: null, pays: [], ...(isCredit ? { credit: true } : {}) };
    if (!byNo.has(id)) { byNo.set(id, x); order.push(x); }
    x.due = parseDate(cell("due")) ?? x.due;
    x.paid = parseDate(cell("paid")) ?? x.paid;
    seen(parseDate(cell("when"))); seen(parseDate(cell("paid")));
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
    // a credit still to be used has a balance under zero
    const open = paid ? false : x.openCents != null ? x.openCents !== 0 : null;
    // what is left of one part paid: its open balance, or its amount less the payments under it
    const pays = x.pays.length && x.pays.every((p) => p.cents != null) ? x.pays.reduce((t, p) => t + p.cents, 0) : null;
    const left = paid ? null : x.openCents ? x.openCents : x.openCents == null && pays != null && x.cents > pays ? x.cents - pays : null;
    return { line: x.line, invoice: x.invoice, ...(x.credit ? { credit: true } : {}), due: x.due, paid: open === true ? null : paid, open, ...(open === true && (stated ?? latest) ? { to: stated ?? latest } : {}), ...(left != null ? { left, ...(x.cents != null ? { of: x.cents } : {}) } : {}) };
  });
  return { rows, headings: headingsRead(cols, parsed[at].cells), saw: parsed.length - at - 1, ask: rows.length ? null : "I found no invoice numbers in this file." };
}

/** The list, kept on a day the sales ran to `day`: what it calls open was open then too, however long ago its latest invoice. */
export const speaksTo = (rows, day) => (day ? rows.map((r) => (r.open === true && !(r.to > day) ? { ...r, to: day } : r)) : rows);

/** An invoice number as one key: "INV-1001", "1001" and "#1001" are the same invoice. */
const key = (no) => { const d = String(no ?? "").replace(/\D/g, ""); return d ? String(Number(d)) : String(no ?? "").trim().toLowerCase(); };

/** The number as written, for telling CM1001 from invoice 1001. */
const written = (no) => String(no ?? "").trim().toLowerCase();

/**
 * What the receivables file says of each invoice, laid over its lines. Matched by the number as written, else by its
 * digits. What is left to pay goes to one invoice only: where two customers' invoices share the number, to the one of
 * the same amount, and to neither when that does not tell them apart.
 */
export function applyReceivables(rows = [], receivables = [], { since = null } = {}) {
  if (!receivables?.length) return { rows, matched: 0, of: 0 };
  const keyed = onceEach(key);
  // a credit is matched to a credit, so CM1001 used up never reads as invoice 1001 paid
  const side = (credit, no) => `${Boolean(credit)}|${no}`, by = new Map(receivables.map((r) => [side(r.credit, keyed(r.invoice)), r])), exact = new Map(receivables.map((r) => [side(r.credit, written(r.invoice)), r]));
  const ours = new Map();   // each invoice of theirs: who, its number, its amount
  for (const r of rows) if (r.invoice != null) { const id = `${r.who}|${written(r.invoice)}`, o = ours.get(id) ?? ours.set(id, { no: written(r.invoice), key: keyed(r.invoice), cents: 0 }).get(id); o.cents += r.cents ?? 0; }
  const numbers = new Set([...ours.values()].map((o) => o.no)), matches = new Map();
  for (const o of ours.values()) {
    const loose = by.get(side(o.cents < 0, o.key));
    o.x = exact.get(side(o.cents < 0, o.no)) ?? (o.cents < 0 ? exact.get(side(false, o.no)) : null) ?? (loose && !numbers.has(written(loose.invoice)) ? loose : null);
    if (o.x) matches.set(o.x, [...(matches.get(o.x) ?? []), o]);
  }
  for (const [x, all] of matches) {
    const alike = all.length > 1 ? all.filter((o) => x.of != null && o.cents === x.of) : all;
    if (alike.length === 1) alike[0].left = x.left;
  }
  const seen = new Set(), hit = new Set();
  const out = rows.map((r) => {
    if (r.invoice == null) return r;
    seen.add(keyed(r.invoice));
    const o = ours.get(`${r.who}|${written(r.invoice)}`), x = o.x;
    if (!x) return r;
    hit.add(keyed(r.invoice));
    // an invoice overpaid is paid: only a credit has a balance under zero
    const over = x.left < 0 && o.cents >= 0, open = over ? false : x.open;
    const paid = open === true ? undefined : (x.paid ?? r.paid ?? undefined);
    // what the file says is left to pay, where no paid day says it already
    return { ...r, due: x.due ?? r.due ?? undefined, paid, open: paid ? undefined : open ?? undefined, told: open === true && !paid ? [x.to, since].filter(Boolean).sort().at(-1) : undefined, left: paid || over ? undefined : o.left };
  }).map((r) => { for (const k of ["due", "paid", "open", "told", "left"]) if (r[k] === undefined) delete r[k]; return r; });
  return { rows: out, matched: hit.size, of: seen.size };
}
