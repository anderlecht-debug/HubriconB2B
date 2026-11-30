/**
 * Money on the table: who owes him, and which regulars stopped coming, from the invoicing export he
 * already has (or names and amounts typed on the call), each with a text already written that he sends
 * from his own phone with one tap.
 *
 * The founder, 30 Nov 2026: "they click a button, see instant value... And not data value. Like it ties
 * into their business value." The agent council (scratchpad council2/*.md) put money arriving late
 * first (59% of US small businesses have invoices 30+ days overdue, averaging $17.7K among those owed:
 * Intuit QuickBooks, 2026 Late Payments Report) and regulars who drift away beside it. Value is money
 * that moves, so every line here ends in a tap that sends something.
 *
 * Runs in his browser (assets/money.js) and in Node for the tests. Pure: no DOM, no storage, no
 * network. Customer names never leave his device: nothing here is uploaded.
 *
 *   readCustomers(text)            -> { rows: [{ line, date, customer, job, cents, owedCents, status }], columns, first, last, notes }
 *   readTyped(text)                -> the same rows from lines he or Hagen typed: "Johnson 450", "Linda Ortiz $640 tune-up"
 *   moneyOnTable(read, { today })  -> { owed, owedCents, quiet, quietCents, rules }
 *   textFor(kind, item, me)        -> the message, in his voice; smsLink(text) and mailLink(text) to send it
 */
import { parseCents, parseCsv, parseDate, dayOf } from "./bank.js";

const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const CUSTOMER = ["clientname", "customername", "customer", "client", "name", "customerfullname", "billto", "billingname", "displayname", "contact"];
const DATE = ["issueddate", "invoicedate", "dateissued", "issuedate", "date", "transactiondate", "servicedate", "jobdate", "completeddate", "completed", "createddate", "created"];
const JOB = ["subject", "jobtype", "job", "service", "servicename", "item", "itemname", "description", "memodescription", "memo", "title", "invoicetitle", "worktype", "productservice"];
const TOTAL = ["total", "invoicetotal", "totalamount", "amount", "amountrequested", "jobtotal", "grandtotal", "invoiceamount"];
const OWED = ["balance", "balancedue", "openbalance", "amountdue", "due", "outstanding", "remaining", "unpaid", "amountoutstanding"];
const STATUS = ["status", "invoicestatus", "paymentstatus", "jobstatus", "state"];
const TYPE = ["transactiontype", "type", "txntype"];
/** Never billed anyone: left out. */
const UNBILLED = /^(?:void(?:ed)?|draft|deleted|cancell?ed|archived|declined|estimate|quote|bad debt|written off)$/i;
/** Billed and not paid, when the file has no balance column. */
const UNPAID = /^(?:unpaid|open|awaiting(?: payment)?|past due|overdue|sent|viewed|partial(?:ly paid)?|due|outstanding|pending)$/i;
const SALE = /^(?:invoice|sales ?receipt)$/i;

function find(names, headers, taken) {
  for (const n of names) {
    const i = headers.findIndex((h, k) => !taken.has(k) && h === n);
    if (i >= 0) { taken.add(i); return i; }
  }
  return -1;
}

/** An invoicing export, read for what money he is owed and by whom. Throws a sentence for the owner. */
export function readCustomers(text) {
  const records = parseCsv(text);
  if (!records.length) throw new Error("The file is empty.");
  let at = -1, cols = null;
  for (let r = 0; r < Math.min(records.length, 40); r++) {
    const h = records[r].cells.map(norm);
    const taken = new Set();
    const c = { customer: find(CUSTOMER, h, taken), date: find(DATE, h, taken), total: find(TOTAL, h, taken), owed: find(OWED, h, taken),
      status: find(STATUS, h, taken), type: find(TYPE, h, taken), job: find(JOB, h, taken) };
    if (c.customer >= 0 && c.date >= 0 && (c.total >= 0 || c.owed >= 0)) { at = r; cols = c; break; }
  }
  if (at < 0) throw new Error("This file needs a customer, a date and an amount on each line. Is it your invoicing app's list of invoices, as CSV?");
  const headers = records[at].cells;
  const rows = [];
  let left = 0;
  for (const r of records.slice(at + 1)) {
    const cell = (i) => (i >= 0 ? String(r.cells[i] ?? "").trim() : "");
    const date = parseDate(cell(cols.date));
    const customer = cell(cols.customer).replace(/\s+/g, " ");
    if (!date || !customer) continue;
    const status = cell(cols.status);
    if (UNBILLED.test(status)) { left++; continue; }
    if (cols.type >= 0 && cell(cols.type) && !SALE.test(cell(cols.type))) continue; // a payment or a credit line
    const cents = cols.total >= 0 ? parseCents(cell(cols.total)) : null;
    let owedCents = cols.owed >= 0 ? parseCents(cell(cols.owed)) : null;
    if (owedCents == null) owedCents = UNPAID.test(status) ? cents ?? 0 : 0;
    if ((cents ?? 0) <= 0 && owedCents <= 0) continue;
    rows.push({ line: r.line, date, customer, job: cell(cols.job) || null, cents: cents ?? owedCents, owedCents: Math.max(0, owedCents), status: status || null });
  }
  if (!rows.length) throw new Error("No invoice in this file has a customer, a date and an amount.");
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));
  const label = (i) => (i >= 0 ? headers[i] : null);
  return {
    rows, first: rows[0].date, last: rows[rows.length - 1].date,
    columns: { customer: label(cols.customer), date: label(cols.date), total: label(cols.total), owed: label(cols.owed), status: label(cols.status) },
    notes: left ? [`${left} void, draft or declined ${left === 1 ? "invoice is" : "invoices are"} left out.`] : [],
  };
}

/**
 * Names and amounts typed on the call, one per line: "Johnson 450", "Linda Ortiz $640 tune-up",
 * "Mrs. Patel, 1,200.50, roof leak". Each is money owed today.
 */
export function readTyped(text, today = new Date()) {
  const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())).toISOString().slice(0, 10);
  const rows = [];
  String(text ?? "").split(/\r?\n/).forEach((raw, i) => {
    const m = raw.trim().match(/^(.+?)[,\s]+\$?\s?(\d[\d,]*(?:\.\d{1,2})?)\b[,\s]*(.*)$/);
    if (!m) return;
    const cents = parseCents(m[2]);
    if (!cents || cents <= 0) return;
    rows.push({ line: i + 1, date: day, customer: m[1].replace(/[,:-]+$/, "").trim(), job: m[3].trim() || null, cents, owedCents: cents, status: "typed" });
  });
  if (!rows.length) throw new Error('Type one person a line: a name, then what they owe. For example: "Johnson 450".');
  return { rows, first: day, last: day, columns: { customer: "typed", date: null, total: "typed", owed: "typed", status: null }, notes: [] };
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const isoOf = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString().slice(0, 10);

/** The rules each list is held to, said once, for the page and the tests. */
export const RULES = {
  owed: "Owed: every invoice with a balance left on it (or, when the file has no balance column, marked unpaid), void and draft invoices left out.",
  quiet: "Gone quiet: a customer billed 3 times or more, whose time since the last visit is at least one and a half times his usual gap and at least 45 days.",
};

/**
 * What is on the table. `owed`: each customer with money left on an invoice, largest first, with each
 * invoice. `quiet`: each regular past his own usual return, with what a year at his pace came to.
 */
export function moneyOnTable(read, { today = new Date() } = {}) {
  const now = isoOf(today);
  const by = new Map();
  for (const r of read.rows) {
    const k = r.customer.toUpperCase();
    if (!by.has(k)) by.set(k, { customer: r.customer, rows: [] });
    by.get(k).rows.push(r);
  }
  const owed = [], quiet = [];
  for (const c of by.values()) {
    const open = c.rows.filter((r) => r.owedCents > 0);
    if (open.length) {
      const oldest = open[0].date;
      owed.push({ customer: c.customer, cents: open.reduce((s, r) => s + r.owedCents, 0), oldest, days: Math.max(0, dayOf(now) - dayOf(oldest)),
        invoices: open.map((r) => ({ line: r.line, date: r.date, job: r.job, cents: r.owedCents })) });
    }
    const visits = [...new Set(c.rows.map((r) => r.date))];
    if (visits.length >= 3) {
      const gaps = visits.slice(1).map((d, i) => dayOf(d) - dayOf(visits[i]));
      const every = Math.round(median(gaps));
      const last = visits[visits.length - 1];
      const since = dayOf(now) - dayOf(last);
      if (every > 0 && since >= 1.5 * every && since >= 45) {
        const perVisit = Math.round(c.rows.reduce((s, r) => s + r.cents, 0) / visits.length);
        quiet.push({ customer: c.customer, visits: visits.length, every, last, since, perVisit,
          yearCents: Math.round((perVisit * 365) / every), job: c.rows[c.rows.length - 1].job,
          lines: c.rows.map((r) => r.line) });
      }
    }
  }
  owed.sort((a, b) => b.cents - a.cents || a.oldest.localeCompare(b.oldest));
  quiet.sort((a, b) => b.yearCents - a.yearCents);
  return { owed, owedCents: owed.reduce((s, x) => s + x.cents, 0), quiet, quietCents: quiet.reduce((s, x) => s + x.yearCents, 0), today: now, rules: RULES };
}

// ------------------------------------------------------------------ the texts --
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dollars = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const firstName = (n) => {
  const w = String(n).replace(/^(?:mr|mrs|ms|dr)\.?\s+/i, "").split(/\s+/)[0];
  return /^made-up$/i.test(w) ? String(n) : w;
};

/**
 * The message in his own voice. Polite, never a late fee, never "final notice", never a threat: it comes
 * from his phone, to someone he knows. `me`: { name, business, payLink }.
 */
export function textFor(kind, item, me = {}) {
  const who = [me.name, me.business ? `${me.name ? "from " : ""}${me.business}` : ""].filter(Boolean).join(" ");
  const hi = `Hi ${firstName(item.customer)}, it's ${who || "me"}.`;
  if (kind === "owed") {
    const one = item.invoices?.length === 1 ? item.invoices[0] : null;
    const what = one?.job ? ` for the ${one.job.toLowerCase()} on ${MON[+one.date.slice(5, 7) - 1]} ${+one.date.slice(8, 10)}` : "";
    const pay = me.payLink ? ` You can pay here: ${me.payLink}` : " Let me know the easiest way for you to pay.";
    return `${hi} Just a reminder about the ${dollars(item.cents)}${what}.${pay} Thank you!`;
  }
  const job = item.job ? ` ${item.job.toLowerCase()}` : "";
  return `${hi} It's been a while since your last${job} in ${MON[+item.last.slice(5, 7) - 1]}. Want me to get you on the schedule? Just reply here.`;
}

/** Opens his own Messages app with the text written; he picks the contact and sends. Works on iPhone and Android. */
export const smsLink = (text) => `sms:?&body=${encodeURIComponent(text)}`;
export const mailLink = (text, subject = "A quick note") => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
