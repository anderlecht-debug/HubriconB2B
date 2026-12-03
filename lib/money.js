/**
 * Money on the table: who owes him, and which regulars stopped coming, from the invoicing export he
 * already has (or names and amounts typed on the call), each with a text already written that he sends
 * from his own phone with one tap.
 *
 * The founder, 30 Nov 2026: "they click a button, see instant value... And not data value. Like it ties
 * into their business value." The agent council (docs/offer/MONEY.md) put money arriving late first and
 * regulars who drift away beside it. Value is money that moves, so every line ends in a tap that sends.
 *
 * Runs in his browser (assets/money.js) and in Node for the tests. Pure: no DOM, no storage, no
 * network. Customer names never leave his device: nothing here is uploaded.
 *
 *   readCustomers(text)                 -> { rows, columns, first, last, notes, owedKnown, dueKnown }
 *   readTyped(text, today)              -> the same, from lines typed on the call: "Johnson 450"; unread lines in `unread`
 *   moneyOnTable(read, { today })       -> { owed, owedCents, notDue, notDueCents, quiet, quietCents, fileEnd, rules }
 *   textFor(kind, item, me)             -> the message in his voice; smsLink(text, phone) and mailLink(text) send it
 *
 * The red team (30 Nov 2026) set most of the rules below: one job billed in parts is one visit; a
 * customer's balance is netted (credits and unapplied payments count); a line-item export counts each
 * invoice once; only an invoice past its due date gets a reminder; "gone quiet" is counted to the file's
 * last date, never to today, and never for a gap he has gone before.
 */
import { parseCents, parseCsv, parseDate, dayOf, jobKey } from "./bank.js";

const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const CUSTOMER = ["clientname", "customername", "customer", "client", "name", "customerfullname", "billto", "billingname", "displayname", "contact", "company"];
const DATE = ["issueddate", "invoicedate", "dateissued", "issuedate", "date", "transactiondate", "servicedate", "jobdate", "completeddate", "completed", "createddate", "created"];
const DUE = ["duedate", "paymentdue", "dueon", "datedue"];
const JOB = ["subject", "jobtype", "job", "service", "servicename", "item", "itemname", "description", "memodescription", "memo", "title", "invoicetitle", "worktype", "productservice"];
const TOTAL = ["total", "invoicetotal", "totalamount", "amount", "amountrequested", "requestedamount", "jobtotal", "grandtotal", "invoiceamount",
  "grosssales", "netsales", "nettotal", "totalcollected", "collected", "netcollected"];
const OWED = ["balance", "balancedue", "openbalance", "amountdue", "outstandingbalance", "outstanding", "amountoutstanding", "balanceremaining", "remaining", "openamount", "unpaidamount", "unpaid", "due"];
const PAID = ["amountpaid", "paid", "paidamount", "totalpaid", "payments"];
const STATUS = ["status", "invoicestatus", "paymentstatus", "jobstatus", "state"];
const TYPE = ["transactiontype", "type", "txntype"];
const NUMBER = ["invoice", "invoicenumber", "invoiceno", "invoicenum", "num", "number", "invoiceid", "no"];
const PHONE = ["phone", "phonenumber", "mobile", "mobilephone", "cell", "cellphone", "customerphone", "clientphone"];
/** Never billed anyone: left out. */
const UNBILLED = /^(?:void(?:ed)?|draft|deleted|cancell?ed|archived|declined|estimate|quote|bad debt|written off)$/i;
/** Billed and not paid, when the file has no balance column. */
const UNPAID = /^(?:unpaid|open|awaiting(?: payment)?|past due|overdue|sent|viewed|partial(?:ly paid)?|due|outstanding|pending)$/i;
const PAID_STATUS = /^(?:paid|paid in full|closed)$/i; // "Completed" is a job finished, not a bill paid
const SALE = /^(?:invoice|sales ?receipt)$/i;
const CREDIT = /^(?:payment|credit(?: memo)?|refund|receive payment)$/i;
/** Days after it was billed that an invoice is treated as due, when the file has no due date. */
export const DEFAULT_TERMS_DAYS = 30;
/** Invoices to one customer within this many days are one visit (a deposit, a progress bill, a final). */
export const ONE_VISIT_DAYS = 21;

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
    const c = { customer: find(CUSTOMER, h, taken), date: find(DATE, h, taken), due: find(DUE, h, taken), owed: find(OWED, h, taken),
      paid: find(PAID, h, taken), total: find(TOTAL, h, taken), status: find(STATUS, h, taken), type: find(TYPE, h, taken),
      number: find(NUMBER, h, taken), phone: find(PHONE, h, taken), job: find(JOB, h, taken) };
    // no customer column by name: a description column of people's names ("Nguyen, Robert") is the customer
    if (c.customer < 0) {
      const body = records.slice(r + 1, r + 61);
      // the job reader may have taken the column first: names are the customer, never the job
      const i = h.findIndex((x, j) => /^(?:description|memo|name|title|job|item)$/.test(x) && (j === c.job || !Object.values(c).includes(j))
        // a name, or a name and the property ("Hill - 6147 Stacy Rd"): a customer at an address
        && body.filter((b) => /^(?:[A-Z][a-z'’-]+, [A-Z][a-z'’-]+|[A-Z][a-z'’-]+ [A-Z][a-z'’-]+|[A-Z][a-z'’-]+(?: [A-Z][a-z'’-]+)? [-–] \d+ .+)$/.test(String(b.cells[j] ?? "").trim())).length > body.length / 2);
      if (i >= 0) { c.customer = i; if (c.job === i) c.job = -1; }
    }
    // no date by any known name: the first column whose name says date, created or completed (not due, not paid)
    if (c.date < 0) { const i = h.findIndex((x, j) => /date|created|completed/.test(x) && !/due|paid|payment|modified|updated/.test(x) && !Object.values(c).includes(j)); if (i >= 0) c.date = i; }
    if (c.customer >= 0 && c.date >= 0 && (c.total >= 0 || c.owed >= 0)) { at = r; cols = c; break; }
  }
  if (at < 0) throw new Error("This file needs a customer, a date and an amount on each line. Is it your app's list of invoices, as CSV? (A summary report has no dates: choose the detail version.)");
  const headers = records[at].cells;
  const body = records.slice(at + 1);
  const cellOf = (r, i) => (i >= 0 ? String(r.cells[i] ?? "").trim() : "");
  // a "Type" column sorts sales from payments only when it holds those words; a job-kind column is left alone
  const typed = cols.type >= 0 && body.some((r) => SALE.test(cellOf(r, cols.type)));
  // a "Paid" column is read as money only when its cells are money; as paid or not when they are Yes/No;
  // a date, or anything else, says nothing and is left alone
  let paidYesNo = false;
  if (cols.paid >= 0) {
    const cells = body.map((r) => cellOf(r, cols.paid)).filter(Boolean);
    const yesNo = cells.filter((c) => /^(?:yes|no|y|n|true|false)$/i.test(c)).length;
    if (cells.length && yesNo >= 0.8 * cells.length) paidYesNo = true;
    else if (!cells.length || cells.filter((c) => /\d/.test(c) && parseCents(c) != null && !parseDate(c)).length < 0.8 * cells.length) cols.paid = -1;
  }
  const rows = [];
  let left = 0;
  const seen = new Map(); // invoice number -> the row that holds its balance (a line-item export repeats it)
  for (const r of body) {
    const cell = (i) => cellOf(r, i);
    const date = parseDate(cell(cols.date));
    const customer = cell(cols.customer).replace(/\s+/g, " ");
    if (!date || !customer) continue;
    const status = cell(cols.status);
    if (UNBILLED.test(status)) { left++; continue; }
    const kind = typed ? cell(cols.type) : "";
    const credit = typed && CREDIT.test(kind);
    if (typed && kind && !SALE.test(kind) && !credit) continue;
    const total = cols.total >= 0 ? parseCents(cell(cols.total)) : null;
    let owed = cols.owed >= 0 ? parseCents(cell(cols.owed)) : null;
    if (owed == null && cols.owed < 0) {
      if (PAID_STATUS.test(status)) owed = 0; // marked paid: nothing left, whatever else the line says
      else if (paidYesNo) owed = /^(?:no|n|false)$/i.test(cell(cols.paid)) ? total ?? 0 : 0;
      else if (cols.paid >= 0 && total != null) owed = total - (parseCents(cell(cols.paid)) ?? 0); // part paid: what is left
      else if (UNPAID.test(status)) owed = total ?? 0;
      else owed = 0;
    }
    owed = owed ?? 0;
    // a payment or a credit only nets what the customer owes; it is never a visit. With no Type column,
    // a line below zero is one too.
    const back = credit ? owed : (total ?? 0) < 0 ? (owed < 0 ? owed : total) : owed < 0 ? owed : 0;
    if (credit || back < 0) { if (back < 0) rows.push({ line: r.line, date, customer, job: null, cents: 0, owedCents: back, due: null, number: null, phone: null, credit: true }); continue; }
    if ((total ?? 0) <= 0 && owed <= 0) continue;
    const number = cell(cols.number) || null;
    // a job column that holds only a job number ("#1", "1042") names no job
    const job = cell(cols.job).replace(/^#?\d[\w-]*$/, "") || null;
    const row = { line: r.line, date, customer, job, cents: total ?? owed, owedCents: owed,
      due: cols.due >= 0 ? parseDate(cell(cols.due)) : null, number, phone: cell(cols.phone) || null, status: status || null };
    if (number && seen.has(`${customer}|${number}`)) {
      const first = seen.get(`${customer}|${number}`);
      first.parts.push(row.cents); // the invoice's lines: added up, or read once when each repeats the invoice's total
      first.owedCents = Math.max(first.owedCents, row.owedCents); // ...and its balance, repeated on each line, counts once
      continue;
    }
    if (number) { row.parts = [row.cents]; seen.set(`${customer}|${number}`, row); }
    rows.push(row);
  }
  // a total that repeats on every line of most invoices of several lines is the invoice's total: read once
  const multi = rows.filter((r) => r.parts?.length > 1);
  const repeats = multi.length > 0 && multi.filter((r) => r.parts.every((p) => p === r.parts[0])).length >= multi.length * 0.8;
  for (const r of rows) if (r.parts) { r.cents = repeats ? r.parts[0] : r.parts.reduce((s, p) => s + p, 0); delete r.parts; }
  if (!rows.some((r) => !r.credit)) throw new Error("No invoice in this file has a customer, a date and an amount.");
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));
  const label = (i) => (i >= 0 ? headers[i] : null);
  const sales = rows.filter((r) => !r.credit);
  return {
    rows, first: sales[0].date, last: rows[rows.length - 1].date,
    owedKnown: cols.owed >= 0 || cols.paid >= 0 || (cols.status >= 0 && body.some((r) => UNPAID.test(cellOf(r, cols.status)) || PAID_STATUS.test(cellOf(r, cols.status)))),
    dueKnown: cols.due >= 0,
    columns: { customer: label(cols.customer), date: label(cols.date), total: label(cols.total), owed: label(cols.owed) ?? label(cols.paid), status: label(cols.status), due: label(cols.due), phone: label(cols.phone) },
    notes: left ? [`${left} void, draft or declined ${left === 1 ? "invoice is" : "invoices are"} left out.`] : [],
  };
}

/**
 * Names and amounts typed on the call, one per line: "Johnson 450", "Linda Ortiz $640 tune-up",
 * "Apt 12 Jones 300", "$450 Johnson". The amount is the one marked with "$"; else the number that ends
 * the line; else the only number on it. A phone number is never an amount. Anything else ("1.2k", two
 * unmarked numbers mid-line, no amount) is not guessed at: it comes back in `unread`.
 */
const PHONE_NUMBER = /\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b(?:\s*(?:x|ext\.?)\s*\d+)?/gi;
export function readTyped(text, today = new Date()) {
  const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())).toISOString().slice(0, 10);
  const rows = [], unread = [];
  String(text ?? "").split(/\r?\n/).forEach((raw, i) => {
    const full = raw.trim();
    if (!full) return;
    if (/\d\s?k\b/i.test(full)) { unread.push(full); return; }
    const line = full.replace(PHONE_NUMBER, (p) => " ".repeat(p.length)).replace(/\s+$/, "");
    const nums = [...line.matchAll(/\$?\s?\d[\d,]*(?:\.\d{1,2})?/g)];
    const marked = nums.filter((x) => x[0].includes("$"));
    const ends = nums.length && nums[nums.length - 1].index + nums[nums.length - 1][0].length === line.length ? nums[nums.length - 1] : null;
    const m = marked.length ? marked[marked.length - 1] : ends ?? (nums.length === 1 ? nums[0] : null);
    const cents = m ? parseCents(m[0].replace(/\s/g, "")) : null;
    if (!m || !cents || cents <= 0) { unread.push(full); return; }
    const before = line.slice(0, m.index).replace(/[,:;$-]+\s*$/, "").trim();
    const after = line.slice(m.index + m[0].length).replace(/^[,:;-]+\s*/, "").trim();
    const customer = before || after;
    if (!customer) { unread.push(line); return; }
    rows.push({ line: i + 1, date: day, customer, job: before ? after || null : null, cents, owedCents: cents, due: day, number: null, phone: null, status: "typed" });
  });
  if (!rows.length) throw new Error('Type one person a line: a name, then what they owe. For example: "Johnson 450".');
  return { rows, unread, first: day, last: day, owedKnown: true, dueKnown: true,
    columns: { customer: "typed", date: null, total: "typed", owed: "typed", status: null, due: null, phone: null }, notes: [] };
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const isoOf = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString().slice(0, 10);
const plus = (iso, n) => new Date((dayOf(iso) + n) * 86400000).toISOString().slice(0, 10);

/** The rules each list is held to, said once, for the page and the tests. */
export const RULES = {
  owed: `Owed: what is left on each customer's invoices, credits and payments netted, void and draft invoices left out. A reminder only for an invoice past its due date (when the file has none, ${DEFAULT_TERMS_DAYS} days after it was billed).`,
  quiet: `Gone quiet: a customer seen on 3 separate visits or more (bills within ${ONE_VISIT_DAYS} days are one visit, except for a customer billed that often all year, 6 bills or more mostly that close, whose every bill is a visit), whose time from the last visit to the end of the file is at least one and a half times his usual gap, longer than any gap he has gone before, and at least 45 days. Read service by service: a customer with any service still on its own schedule, or out of season (barely billed in the same weeks a year ago), has not gone quiet, and a quiet service is valued at its own middle price and pace, never a one-off job's. A year at his pace is never more than he was billed for it in the year before his last visit.`,
};

/**
 * What is on the table. `owed`: each customer with a balance past due, largest first; `notDue`: billed
 * and not due yet (no reminder). `quiet`: each regular past his own usual return, counted to the file's
 * last date. Nothing is counted to today but whether an invoice is past due.
 */
export function moneyOnTable(read, { today = new Date() } = {}) {
  const now = isoOf(today);
  const by = new Map();
  for (const r of read.rows) {
    const k = r.customer.toUpperCase();
    if (!by.has(k)) by.set(k, { customer: r.customer, rows: [] });
    by.get(k).rows.push(r);
  }
  const owed = [], notDue = [], quiet = [];
  // a service out of season now: the file holds the same weeks a year ago and the service was barely billed in them
  // (mosquito service from April to October, read in December)
  const end = dayOf(read.last);
  const holdsYearAgo = dayOf(read.first) <= end - 364;
  const offSeason = new Set();
  if (holdsYearAgo) {
    const byJob = new Map();
    for (const r of read.rows) if (!r.credit && r.cents > 0 && r.job) { const k = jobKey(r.job); byJob.set(k, [...(byJob.get(k) ?? []), dayOf(r.date)]); }
    for (const [k, ds] of byJob) {
      const then = ds.filter((d) => d >= end - 365 && d <= end - 365 + 60).length;
      if (ds.length >= 12 && then < (ds.length / 12) * 0.25) offSeason.add(k);
    }
  }
  for (const c of by.values()) {
    const sales = c.rows.filter((r) => !r.credit);
    const phone = sales.map((r) => r.phone).find(Boolean) ?? null;
    // a regular's visits: an install, a replacement or a system is a one-off, never a visit that comes back
    const visitsOnly = sales.filter((r) => !/\b(?:INSTALL\w*|REPLACEMENT|REPLACE|SYSTEM|NEW CONSTRUCTION|REPIPE|REMODEL|RE ?ROOF|TANKLESS)\b/i.test(String(r.job ?? "")));
    // netted: a credit or an unapplied payment comes off what the customer owes, oldest invoice first
    let credit = -c.rows.filter((r) => r.credit).reduce((s, r) => s + r.owedCents, 0);
    const open = [];
    for (const r of sales.filter((x) => x.owedCents !== 0)) {
      let left = r.owedCents;
      if (left < 0) { credit += -left; continue; }
      const off = Math.min(left, credit); left -= off; credit -= off;
      if (left > 0) open.push({ ...r, owedCents: left, dueOn: r.due ?? plus(r.date, DEFAULT_TERMS_DAYS) });
    }
    // what he names on the call is owed now; an invoice is owed once its due date has passed
    const past = open.filter((r) => r.status === "typed" || r.dueOn < now), ahead = open.filter((r) => !past.includes(r));
    const item = (list) => ({ customer: c.customer, phone, cents: list.reduce((s, r) => s + r.owedCents, 0), oldest: list[0].date,
      due: list[0].dueOn, days: Math.max(0, dayOf(now) - dayOf(list[0].dueOn)),
      invoices: list.map((r) => ({ line: r.line, date: r.date, due: r.dueOn, job: r.job, cents: r.owedCents })) });
    if (past.length) owed.push(item(past));
    if (ahead.length) notDue.push(item(ahead));

    // visits: a job billed in parts (a deposit, a progress bill, a final, within ONE_VISIT_DAYS) is one
    // visit; a customer billed that often all year (6 bills or more, mostly that close) is a weekly or
    // biweekly regular, and each bill is a visit
    const raw = visitsOnly.map((r) => r.date);
    const close = raw.slice(1).filter((d, i) => dayOf(d) - dayOf(raw[i]) <= ONE_VISIT_DAYS).length;
    const frequent = raw.length >= 6 && close >= 0.7 * (raw.length - 1);
    const visits = [];
    for (const r of visitsOnly) {
      const v = visits[visits.length - 1];
      // one visit billed in parts is one job's bills (or bills with no job named): two different jobs ten days apart
      // are two visits
      const sameJob = !v?.job || !r.job || jobKey(v.job) === jobKey(r.job) || /\b(?:DEPOSIT|FINAL|PROGRESS|BALANCE|ROUGH|TRIM)\b/i.test(`${v.job} ${r.job}`);
      if (v && !frequent && sameJob && dayOf(r.date) - dayOf(v.date) <= ONE_VISIT_DAYS) { v.cents += r.cents; v.last = r.date; }
      else visits.push({ date: r.date, last: r.date, cents: r.cents, job: r.job });
    }
    // each service the customer has on a rhythm (3 visits or more of one job): one still on its own schedule, or out
    // of season, means the customer has not gone quiet. A quiet one is valued at its own price and pace
    const services = new Map();
    for (const v of visits) { const k = jobKey(v.job ?? ""); if (k) services.set(k, [...(services.get(k) ?? []), v]); }
    const rhythm = [...services].filter(([, vs]) => vs.length >= 3).map(([k, vs]) => {
      const gaps = vs.slice(1).map((v, i) => dayOf(v.date) - dayOf(vs[i].last));
      const every = Math.round(median(gaps)), since = end - dayOf(vs[vs.length - 1].last);
      const per = median(vs.map((v) => v.cents));
      return { k, vs, every, since, per, quiet: every > 0 && since >= 1.5 * every && since > Math.max(...gaps) && since >= 45, off: offSeason.has(k) };
    });
    const onSchedule = rhythm.some((s) => !s.quiet || s.off);
    const quietServices = rhythm.filter((s) => s.quiet && !s.off);
    if (onSchedule) continue;
    if (quietServices.length) {
      const last = quietServices.map((s) => s.vs[s.vs.length - 1]).sort((a, b) => (a.last < b.last ? 1 : -1))[0];
      const yearBefore = sales.filter((r) => dayOf(last.last) - dayOf(r.date) < 365 && quietServices.some((s) => s.k === jobKey(r.job ?? ""))).reduce((s, r) => s + r.cents, 0);
      const yearCents = Math.min(quietServices.reduce((t, s) => t + Math.round((s.per * 365) / s.every), 0), yearBefore);
      const top = quietServices.sort((a, b) => b.per * (365 / b.every) - a.per * (365 / a.every))[0];
      quiet.push({ customer: c.customer, phone, visits: top.vs.length, every: top.every, last: last.last, since: end - dayOf(last.last), perVisit: Math.round(top.per),
        yearCents, job: last.job, lines: sales.map((r) => r.line) });
      continue;
    }
    if (visits.length >= 3 && !rhythm.length) {
      const gaps = visits.slice(1).map((v, i) => dayOf(v.date) - dayOf(visits[i].last));
      const every = Math.round(median(gaps));
      const last = visits[visits.length - 1];
      const since = dayOf(read.last) - dayOf(last.last);
      // different one-off jobs a few days apart are no rhythm: a regular of mixed jobs comes a month apart or more
      const mixed = new Set(visits.map((v) => jobKey(v.job ?? "")).filter(Boolean)).size > 1;
      if (every > 0 && (!mixed || every >= 30) && since >= 1.5 * every && since > Math.max(...gaps) && since >= 45 && !offSeason.has(jobKey(last.job ?? ""))) {
        // the middle visit, so a one-off install never counts as what a regular brings a year
        const vs = visits.map((v) => v.cents).sort((x, y) => x - y);
        const perVisit = vs.length % 2 ? vs[(vs.length - 1) / 2] : Math.round((vs[vs.length / 2 - 1] + vs[vs.length / 2]) / 2);
        const yearBefore = sales.filter((r) => dayOf(last.last) - dayOf(r.date) < 365).reduce((s, r) => s + r.cents, 0);
        quiet.push({ customer: c.customer, phone, visits: visits.length, every, last: last.last, since, perVisit,
          yearCents: Math.min(Math.round((perVisit * 365) / every), yearBefore), job: last.job, lines: sales.map((r) => r.line) });
      }
    }
  }
  owed.sort((a, b) => b.cents - a.cents || a.oldest.localeCompare(b.oldest));
  notDue.sort((a, b) => b.cents - a.cents);
  quiet.sort((a, b) => b.yearCents - a.yearCents);
  return {
    owed, owedCents: owed.reduce((s, x) => s + x.cents, 0), notDue, notDueCents: notDue.reduce((s, x) => s + x.cents, 0),
    quiet, quietCents: quiet.reduce((s, x) => s + x.yearCents, 0), today: now, fileEnd: read.last, rules: RULES,
    // under a year of file, a customer who only comes in season can look gone: the page says so
    underAYear: dayOf(read.last) - dayOf(read.first) < 365,
  };
}

// ------------------------------------------------------------------ the texts --
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dollars = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const BUSINESS = /\b(?:llc|inc|co|corp|corporation|company|ltd|lp|services?|properties|property|management|group|holdings|partners|association|hoa|church|school|apartments?|realty|trust|homes|builders?|construction|contractors?|plaza|district|mud|county|isd|living|storage|self storage|hotel|clinic|dental|medical|restaurant|store|shop|center|centre)\b\.?/i;

/** How he would greet them: "Linda", "John" (from "Smith, John"), "Mr. and Mrs. Garcia"; "there" for a business. */
export function greeting(name) {
  const n = String(name ?? "").trim();
  if (!n) return "there";
  if (/^made-up/i.test(n)) return n; // an invented example's name, said whole
  if (BUSINESS.test(n) || /:/.test(n)) return "there"; // a business, or a sub-customer ("Acme Props:12 Elm St")
  if (/^(?:mr|mrs|ms|miss|dr)\.?\s/i.test(n)) return n;
  const words = (/,/.test(n) ? n.split(",")[1] : n).trim().split(/\s+/);
  const w = words[0] ?? "";
  if (!w || /^(?:and|&|the)$/i.test(w)) return "there";
  if (words.length === 1 && /^[A-Z0-9&.]{2,5}$/.test(w)) return "there"; // "ABC": initials, likely a business
  // a name keeps its own capitals (McDonald, DeShawn, Mary-Jane); only one written all in capitals is softened
  return w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1);
}

/**
 * The message in his own voice. Polite, never a late fee, never "final notice", never a threat: it comes
 * from his phone, to someone he knows. `me`: { name, business, payLink }.
 */
export function textFor(kind, item, me = {}) {
  const who = [me.name, me.business ? `${me.name ? "from " : ""}${me.business}` : ""].filter(Boolean).join(" ");
  const hi = `Hi ${greeting(item.customer)}, it's ${who || "me"}.`;
  if (kind === "owed") {
    const one = item.invoices?.length === 1 ? item.invoices[0] : null;
    const what = one?.job ? ` for the ${one.job.toLowerCase()} on ${MON[+one.date.slice(5, 7) - 1]} ${+one.date.slice(8, 10)}` : "";
    const pay = me.payLink ? ` You can pay here: ${me.payLink}` : " Let me know the easiest way for you to pay.";
    return `${hi} Just a reminder about the ${dollars(item.cents)}${what}.${pay} Thank you!`;
  }
  const when = MON[+item.last.slice(5, 7) - 1];
  return item.job
    ? `${hi} It's been a while since your last ${item.job.toLowerCase()} in ${when}. Want me to get you on the schedule? Just reply here.`
    : `${hi} It's been a while since we last saw you in ${when}. Want me to get you on the schedule? Just reply here.`;
}

/**
 * Opens his own Messages app with the text written, to the customer's number when the file has one.
 * `sms:<number>?&body=` is the form widely used for both iPhone and Android; it is not yet checked on a
 * real device of each (docs/offer/MONEY.md).
 */
export function smsLink(text, phone = null) {
  // one US number or none: 10 digits, or 11 starting with 1. An extension, two numbers in one cell or
  // anything else leaves the number blank, so he picks the contact himself, never a wrong recipient.
  const digits = String(phone ?? "").replace(/\D/g, "");
  const to = digits.length === 10 ? digits : digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : "";
  return `sms:${to}?&body=${encodeURIComponent(text)}`;
}
export const mailLink = (text, subject = "A quick note") => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;

// ------------------------------------------------------------- a list sent on ---
/**
 * The list Hagen types on the call ("Johnson 450"), sent on to the owner's phone as a link. It rides
 * in the link's fragment (after "#"), which a browser never sends to any server: Hubricon's server never
 * sees it. Like any text, a copy stays in the sender's Messages and crosses the phone carrier.
 *
 * Only the typed list travels: never the sender's name, business or pay link, so an owner's customers
 * are never texted someone else's signature or someone else's pay link (red team, 30 Nov 2026). A list
 * too long for one text is refused, never cut: a cut can turn "Jo 4500" into "Jo 45".
 */
const b64 = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64 = (s) => {
  const bin = atob(String(s).replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};
/** Characters of typed list one link may carry: the whole text then stays near one long SMS. */
export const SHARE_MAX = 600;
export const SHARE_TOO_LONG = `That's too long for one text. Send the first few names, then the rest in a second text.`;
export function shareHash({ typed }) {
  const t = String(typed ?? "").trim();
  if (t.length > SHARE_MAX) throw new Error(SHARE_TOO_LONG);
  return `#s=${b64(JSON.stringify({ t }))}`;
}
/**
 * The list back from a link's fragment: { typed } when it reads; { broken: true } when it starts like
 * one of ours but won't read (a link cut short on the way); null when it is not ours at all.
 */
export function readShare(hash) {
  const h = String(hash ?? "");
  if (!h.startsWith("#s=")) return null;
  const m = h.match(/^#s=([A-Za-z0-9_-]+)$/);
  try {
    const o = m ? JSON.parse(unb64(m[1])) : null;
    if (typeof o?.t !== "string" || o.t.length > SHARE_MAX) return { broken: true };
    return { typed: o.t };
  } catch {
    return { broken: true };
  }
}
/** The text that carries the link to the owner's phone, sent from Hagen's own phone. */
export const shareText = (url, from = "Hagen at Hubricon") => `${from}: here's who owes you, with a text ready for each one. Tap a name to send it: ${url}`;
