/**
 * Money on the table: the quotes he gave that never closed, who owes him, and which regulars stopped
 * coming, from the invoicing and estimates exports he already has (or names and amounts typed on the
 * call), each with a text already written that he sends from his own phone with one tap.
 *
 * The founder, 30 Nov 2026: "they click a button, see instant value... And not data value. Like it ties
 * into their business value." The agent council (docs/offer/MONEY.md) put money arriving late first and
 * regulars who drift away beside it. Value is money that moves, so every line ends in a tap that sends.
 *
 * Runs in his browser (assets/money.js) and in Node for the tests. Pure: no DOM, no storage, no
 * network. Customer names never leave his device: nothing here is uploaded.
 *
 *   readCustomers(text, opts)           -> { rows, quotes, columns, first, last, notes, owedKnown, dueKnown, quotesOnly }
 *   readTyped(text, today, opts)        -> the same, from lines typed on the call: "Johnson 450", "Garcia 7200 quote"; unread lines in `unread`
 *   mergeReads(reads)                   -> one read from several files (his invoices and his quotes)
 *   moneyOnTable(read, { today })       -> { owed, owedCents, notDue, notDueCents, quiet, quietCents, quotes, quotesCents, quotesLeft, fileEnd, rules }
 *   textFor(kind, item, me)             -> the message in his voice; smsLink(text, phone) and mailLink(text) send it
 *
 * The red team (30 Nov 2026) set most of the rules below: one job billed in parts is one visit; a
 * customer's balance is netted (credits and unapplied payments count); a line-item export counts each
 * invoice once; only an invoice past its due date gets a reminder; "gone quiet" is counted to the file's
 * last date, never to today, and never for a gap he has gone before.
 *
 * Quotes (docs/offer/WORTH_1000.md, feature 1) are their own list and never reach money owed: a quote
 * is not a debt. A quote is a line whose status reads Estimate or Quote, a line whose Type reads
 * Estimate, Quote or Proposal, every line of an estimates export (known by its headers, or because he
 * says the file is his quotes), and a typed line with "quote", "quoted", "estimate" or "bid" on it.
 * The callers that ask for invoices alone (the connector, lib/mcp) are told a quotes file is not one.
 */
import { parseCents, parseCsv, parseDate, dayOf } from "./bank.js";

const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const CUSTOMER = ["clientname", "customername", "customer", "client", "name", "customerfullname", "billto", "billingname", "displayname", "contact", "company"];
const DATE = ["issueddate", "invoicedate", "dateissued", "issuedate", "date", "transactiondate", "servicedate", "jobdate", "completeddate", "completed", "createddate", "created", "estimatedate", "quotedate"];
const DUE = ["duedate", "paymentdue", "dueon", "datedue"];
const JOB = ["subject", "jobtype", "job", "service", "servicename", "item", "itemname", "description", "memodescription", "memo", "title", "invoicetitle", "worktype", "productservice"];
const TOTAL = ["total", "invoicetotal", "totalamount", "amount", "amountrequested", "jobtotal", "grandtotal", "invoiceamount", "estimatetotal", "quotetotal", "estimateamount", "quoteamount"];
const OWED = ["balance", "balancedue", "openbalance", "amountdue", "outstandingbalance", "outstanding", "amountoutstanding", "balanceremaining", "remaining", "openamount", "unpaidamount", "unpaid", "due"];
const PAID = ["amountpaid", "paid", "paidamount", "totalpaid", "payments"];
const STATUS = ["status", "invoicestatus", "paymentstatus", "jobstatus", "state", "estimatestatus", "quotestatus"];
const TYPE = ["transactiontype", "type", "txntype"];
const NUMBER = ["invoice", "invoicenumber", "invoiceno", "invoicenum", "num", "number", "invoiceid", "no", "estimate", "estimatenumber", "estimateno", "estimatenum", "estimateid", "quote", "quotenumber", "quoteno", "quotenum", "quoteid"];
/** Headers only an estimates export carries: with no balance, paid or due column beside them, the file is his quotes. */
const QUOTE_HEADER = new Set(["estimate", "estimatenumber", "estimateno", "estimatenum", "estimateid", "quote", "quotenumber", "quoteno", "quotenum", "quoteid",
  "estimatetotal", "quotetotal", "estimateamount", "quoteamount", "estimatestatus", "quotestatus", "estimatedate", "quotedate",
  "expires", "expiry", "expirydate", "expirationdate", "validuntil"]);
/** In an invoices export: a line whose status or type says it is a quote. */
const QUOTE_STATUS = /^(?:estimate|quote)$/i;
const QUOTE_TYPE = /^(?:estimate|quote|proposal)$/i;
/** A quote's own status. Never given to the customer: */
const QUOTE_NOT_GIVEN = /^(?:draft|void(?:ed)?|deleted|cancell?ed)$/i;
/** It became a job: */
const QUOTE_CLOSED = /^(?:approved|accepted|converted|won|sold|closed|signed|invoiced|scheduled|booked|completed|job created|converted to (?:a )?(?:job|invoice))$/i;
/** He was told no, or put it away himself: left off, and counted, so he can see the rule at work. */
const QUOTE_REFUSED = /^(?:declined|lost|rejected|dismissed|archived)$/i;
/** Status words only an invoice carries. */
const INVOICE_ONLY_STATUS = /^(?:overdue|past due|partial(?:ly paid)?|awaiting payment|unpaid|outstanding|due)$/i;
/** Status words a quote carries and an invoice does not. */
const QUOTE_ONLY_STATUS = /^(?:approved|accepted|converted|won|lost|rejected|changes requested|awaiting response|awaiting approval)$/i;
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

/** What a caller that needs invoices is told about a file of quotes alone. */
export const QUOTES_ONLY = "This file is a list of quotes (estimates), not invoices, so it shows nobody who owes you.";

/**
 * An invoicing export, read for what money he is owed and by whom, with any quotes in it kept apart in
 * `quotes`. Throws a sentence for the owner. `asQuotes`: he says the file is his quotes. `needInvoices`
 * (the default): a file of quotes alone throws QUOTES_ONLY; /money passes false and shows the quotes.
 */
export function readCustomers(text, { asQuotes = false, needInvoices = true } = {}) {
  const records = parseCsv(text);
  if (!records.length) throw new Error("The file is empty.");
  let at = -1, cols = null;
  for (let r = 0; r < Math.min(records.length, 40); r++) {
    const h = records[r].cells.map(norm);
    const taken = new Set();
    const c = { customer: find(CUSTOMER, h, taken), date: find(DATE, h, taken), due: find(DUE, h, taken), owed: find(OWED, h, taken),
      paid: find(PAID, h, taken), total: find(TOTAL, h, taken), status: find(STATUS, h, taken), type: find(TYPE, h, taken),
      number: find(NUMBER, h, taken), phone: find(PHONE, h, taken), job: find(JOB, h, taken) };
    if (c.customer >= 0 && c.date >= 0 && (c.total >= 0 || c.owed >= 0)) { at = r; cols = c; break; }
  }
  if (at < 0) throw new Error("This file needs a customer, a date and an amount on each line. Is it your app's list of invoices, as CSV? (A summary report has no dates: choose the detail version.)");
  const headers = records[at].cells;
  const body = records.slice(at + 1);
  const cellOf = (r, i) => (i >= 0 ? String(r.cells[i] ?? "").trim() : "");
  // an estimates export: a header only quotes carry, and nothing that says what is owed or due
  const heads = headers.map(norm);
  const nothingOwedColumn = cols.owed < 0 && cols.paid < 0;
  const quoteHead = heads.some((h) => QUOTE_HEADER.has(h));
  const statuses = cols.status >= 0 ? body.map((r) => cellOf(r, cols.status)).filter(Boolean) : [];
  // and nothing an invoice alone says: a due date, a paid, overdue or part-paid status (red team, round 2)
  const quoteWords = nothingOwedColumn && cols.due < 0 && statuses.some((x) => QUOTE_ONLY_STATUS.test(x))
    && !statuses.some((x) => PAID_STATUS.test(x) || INVOICE_ONLY_STATUS.test(x));
  const quotesOnly = asQuotes || quoteWords || (quoteHead && nothingOwedColumn && cols.due < 0 && !heads.some((h) => h.includes("invoice")));
  // a file with a quote's header and nothing owed beside it never takes "Sent" to mean owed (red team, 1 Dec 2026)
  const statusOwes = !(quoteHead && nothingOwedColumn);
  const quotes = [];
  const leftQuotes = { closed: 0, refused: 0, notGiven: 0 };
  // a "Type" column sorts sales from payments only when it holds those words; a job-kind column is left alone
  const typed = cols.type >= 0 && body.some((r) => SALE.test(cellOf(r, cols.type)));
  const typeCells = cols.type >= 0 ? body.map((r) => cellOf(r, cols.type)).filter(Boolean) : [];
  const typeQuotes = typed || (typeCells.length > 0 && typeCells.every((x) => QUOTE_TYPE.test(x)));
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
    if (quotesOnly || QUOTE_STATUS.test(status) || (typeQuotes && QUOTE_TYPE.test(cell(cols.type)))) {
      if (QUOTE_NOT_GIVEN.test(status)) { leftQuotes.notGiven++; continue; }
      if (QUOTE_CLOSED.test(status)) { leftQuotes.closed++; continue; }
      if (QUOTE_REFUSED.test(status)) { leftQuotes.refused++; continue; }
      const cents = cols.total >= 0 ? parseCents(cell(cols.total)) : cols.owed >= 0 ? parseCents(cell(cols.owed)) : null;
      if (cents == null || cents <= 0) continue;
      quotes.push({ line: r.line, date, customer, job: cell(cols.job).replace(/^#?\d[\w-]*$/, "") || null, cents,
        number: cell(cols.number) || null, phone: cell(cols.phone) || null, status: status || null });
      continue;
    }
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
      else if (statusOwes && UNPAID.test(status)) owed = total ?? 0;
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
      first.cents += row.cents; // the invoice's lines add up to its total...
      first.owedCents = Math.max(first.owedCents, row.owedCents); // ...and its balance, repeated on each line, counts once
      continue;
    }
    if (number) seen.set(`${customer}|${number}`, row);
    rows.push(row);
  }
  quotes.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));
  const quoteNote = [leftQuotes.closed ? `${leftQuotes.closed} that became a job` : "", leftQuotes.refused ? `${leftQuotes.refused} declined or archived` : "",
    leftQuotes.notGiven ? `${leftQuotes.notGiven} draft` : ""].filter(Boolean);
  const quoteNotes = quoteNote.length ? [`Quotes left off: ${quoteNote.join(", ")}.`] : [];
  const label = (i) => (i >= 0 ? headers[i] : null);
  if (!rows.some((r) => !r.credit)) {
    if (quotesOnly || quotes.length) {
      if (needInvoices) throw new Error(QUOTES_ONLY);
      if (!quotes.length) throw new Error("No quote in this file is still open: each was declined, archived, a draft, or became a job.");
      return { rows: [], quotes, quotesOnly: true, first: quotes[0].date, last: quotes[quotes.length - 1].date, owedKnown: false, dueKnown: false,
        columns: { customer: label(cols.customer), date: label(cols.date), total: label(cols.total), owed: null, status: label(cols.status), due: null, phone: label(cols.phone) },
        notes: quoteNotes };
    }
    throw new Error("No invoice in this file has a customer, a date and an amount.");
  }
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));
  const sales = rows.filter((r) => !r.credit);
  return {
    rows, quotes, quotesOnly: false, first: sales[0].date, last: rows[rows.length - 1].date,
    owedKnown: cols.owed >= 0 || cols.paid >= 0 || (statusOwes && cols.status >= 0 && body.some((r) => UNPAID.test(cellOf(r, cols.status)) || PAID_STATUS.test(cellOf(r, cols.status)))),
    dueKnown: cols.due >= 0,
    columns: { customer: label(cols.customer), date: label(cols.date), total: label(cols.total), owed: label(cols.owed) ?? label(cols.paid), status: label(cols.status), due: label(cols.due), phone: label(cols.phone) },
    notes: [...(left ? [`${left} void, draft or declined ${left === 1 ? "invoice is" : "invoices are"} left out.`] : []), ...quoteNotes],
  };
}

/** His invoices and his quotes, chosen together: one read. Quotes from either file stay quotes. */
export function mergeReads(reads) {
  if (reads.length === 1) return reads[0];
  const withRows = reads.filter((r) => r.rows.length);
  const span = (withRows.length ? withRows : reads).flatMap((r) => [r.first, r.last]).sort();
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line);
  return {
    rows: withRows.flatMap((r) => r.rows).sort(byDate), quotes: reads.flatMap((r) => r.quotes ?? []).sort(byDate),
    quotesOnly: !withRows.length, first: span[0], last: span[span.length - 1],
    owedKnown: withRows.some((r) => r.owedKnown), dueKnown: withRows.some((r) => r.dueKnown),
    columns: (withRows[0] ?? reads[0]).columns, files: reads.length, notes: reads.flatMap((r) => r.notes ?? []),
  };
}

/**
 * Names and amounts typed on the call, one per line: "Johnson 450", "Linda Ortiz $640 tune-up",
 * "Apt 12 Jones 300", "$450 Johnson". The amount is the one marked with "$"; else the number that ends
 * the line; else the only number on it. A phone number is never an amount. Anything else ("1.2k", two
 * unmarked numbers mid-line, no amount) is not guessed at: it comes back in `unread`.
 *
 * A line with "quote", "quoted", "quotes", "estimate", "est" or "bid" on it is a quote he gave, never money owed:
 * "Garcia 7200 quote". The word rides on each line, so a list split across two texts keeps it.
 * `kind: "quote"` reads every line as a quote (the quotes box on /money). `needOwed` (the default): a
 * list of quotes alone throws, for the callers that ask who owes him; /money passes false.
 */
const PHONE_NUMBER = /\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b(?:\s*(?:x|ext\.?)\s*\d+)?/gi;
export const QUOTE_WORD = /\b(?:quot(?:e[sd]?)|estimates?|est|bids?)\b/i;
/** The words a typed quote is marked with, taken off the line before it is read. */
const QUOTE_WORDS = /[\s,:;.-]*\b(?:quot(?:e[sd]?)|estimates?|est|bids?)\b[\s,:;.-]*/gi;
export function readTyped(text, today = new Date(), { kind = "owed", needOwed = true } = {}) {
  const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())).toISOString().slice(0, 10);
  const rows = [], unread = [], quotes = [];
  String(text ?? "").split(/\r?\n/).forEach((raw, i) => {
    const full = raw.trim();
    if (!full) return;
    if (/\d\s?k\b/i.test(full)) { unread.push(full); return; }
    const quote = kind === "quote" || QUOTE_WORD.test(full);
    const unmarked = quote ? full.replace(QUOTE_WORDS, " ").trim() : full;
    const line = unmarked.replace(PHONE_NUMBER, (p) => " ".repeat(p.length)).replace(/\s+$/, "");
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
    const job = before ? after || null : null;
    if (quote) quotes.push({ line: i + 1, date: day, customer, job, cents, number: null, phone: null, status: "typed" });
    else rows.push({ line: i + 1, date: day, customer, job, cents, owedCents: cents, due: day, number: null, phone: null, status: "typed" });
  });
  if (!rows.length && !quotes.length) throw new Error('Type one person a line: a name, then what they owe. For example: "Johnson 450".');
  if (!rows.length && needOwed) throw new Error('Every line here is a quote, and a quote is not money owed. Type who owes, one a line: "Johnson 450".');
  return { rows, quotes, quotesOnly: !rows.length, unread, first: day, last: day, owedKnown: true, dueKnown: true,
    columns: { customer: "typed", date: null, total: "typed", owed: "typed", status: null, due: null, phone: null }, notes: [] };
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const isoOf = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString().slice(0, 10);
const plus = (iso, n) => new Date((dayOf(iso) + n) * 86400000).toISOString().slice(0, 10);

/** The rules each list is held to, said once, for the page and the tests. */
export const RULES = {
  owed: `Owed: what is left on each customer's invoices, credits and payments netted, void and draft invoices left out. A reminder only for an invoice past its due date (when the file has none, ${DEFAULT_TERMS_DAYS} days after it was billed).`,
  quiet: `Gone quiet: a customer seen on 3 separate visits or more (bills within ${ONE_VISIT_DAYS} days are one visit), whose time from the last visit to the end of the file is at least one and a half times his usual gap, longer than any gap he has gone before, and at least 45 days. A year at his pace is never more than he was billed in the year before his last visit.`,
};

/** How the quotes list is made, said once, for the page and the tests (in words: "a year" is QUOTE_DAYS, "three weeks" ONE_VISIT_DAYS). */
export const QUOTE_DAYS = 365;
export const QUOTE_RULE = `Quotes that didn't close: each quote given in the last year that is still open: sent, awaiting an answer, viewed or expired. Left off: drafts, quotes approved or turned into a job, quotes declined or archived, and a quote whose customer was billed after it for at least a quarter of it, or for a system install or replacement. Quotes to one customer within three weeks of each other are one job with options: one line, counted in the total at its lowest option, since he would close one of them, not all. A quote is never money owed.`;
const SYSTEM_JOB = /\b(?:system|unit|condenser|furnace|heat pump|air handler|a\/?c|hvac)\b/i;
const INSTALL_JOB = /\b(?:install(?:ation|ed)?|replace(?:ment|d)?|new|change ?out)\b/i;

/**
 * Quotes that didn't close: per customer, largest first. A quote is left off when the same customer was
 * billed after it for a quarter of it or more, or for a system install or replacement (it likely closed);
 * or when it is older than QUOTE_DAYS. Options given within ONE_VISIT_DAYS are one line.
 */
function quotesList(read, now) {
  const sales = read.rows.filter((r) => !r.credit);
  const left = { closed: 0, old: 0 };
  const open = [];
  for (const q of read.quotes ?? []) {
    if (dayOf(now) - dayOf(q.date) > QUOTE_DAYS) { left.old++; continue; }
    const k = q.customer.toUpperCase();
    const after = sales.filter((r) => r.customer.toUpperCase() === k && r.date >= q.date);
    if (after.some((r) => r.cents >= 0.25 * q.cents || (r.job && SYSTEM_JOB.test(r.job) && INSTALL_JOB.test(r.job)))) { left.closed++; continue; }
    open.push(q);
  }
  const by = new Map();
  for (const q of open) {
    const k = q.customer.toUpperCase();
    const jobs = by.get(k) ?? [];
    const last = jobs[jobs.length - 1];
    if (last && dayOf(q.date) - dayOf(last.lastDate) <= ONE_VISIT_DAYS) { last.options.push(q); last.lastDate = q.date; }
    else jobs.push({ customer: q.customer, options: [q], lastDate: q.date });
    by.set(k, jobs);
  }
  const list = [...by.values()].flat().map((j) => {
    const cents = j.options.map((o) => o.cents);
    // options named apart ("good", "best") name no one job: the text then says "the options"
    const jobs = new Set(j.options.map((o) => o.job ?? ""));
    return { customer: j.customer, phone: j.options.map((o) => o.phone).find(Boolean) ?? null, cents: Math.min(...cents), top: Math.max(...cents),
      options: j.options.length, date: j.options[0].date, days: Math.max(0, dayOf(now) - dayOf(j.options[0].date)), job: jobs.size === 1 ? j.options[0].job : null,
      typed: j.options.every((o) => o.status === "typed"), lines: j.options.map((o) => o.line) };
  });
  list.sort((a, b) => b.top - a.top || a.date.localeCompare(b.date));
  return { quotes: list, quotesCents: list.reduce((s, q) => s + q.cents, 0), quotesLeft: left };
}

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
  for (const c of by.values()) {
    const sales = c.rows.filter((r) => !r.credit);
    const phone = sales.map((r) => r.phone).find(Boolean) ?? null;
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
    const raw = sales.map((r) => r.date);
    const close = raw.slice(1).filter((d, i) => dayOf(d) - dayOf(raw[i]) <= ONE_VISIT_DAYS).length;
    const frequent = raw.length >= 6 && close >= 0.7 * (raw.length - 1);
    const visits = [];
    for (const r of sales) {
      const v = visits[visits.length - 1];
      if (v && !frequent && dayOf(r.date) - dayOf(v.date) <= ONE_VISIT_DAYS) { v.cents += r.cents; v.last = r.date; }
      else visits.push({ date: r.date, last: r.date, cents: r.cents, job: r.job });
    }
    if (visits.length >= 3) {
      const gaps = visits.slice(1).map((v, i) => dayOf(v.date) - dayOf(visits[i].last));
      const every = Math.round(median(gaps));
      const last = visits[visits.length - 1];
      const since = dayOf(read.last) - dayOf(last.last);
      if (every > 0 && since >= 1.5 * every && since > Math.max(...gaps) && since >= 45) {
        const perVisit = Math.round(visits.reduce((s, v) => s + v.cents, 0) / visits.length);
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
    // quotes he gave that never closed: their own list, never money owed (QUOTE_RULE)
    ...quotesList(read, now),
    // under a year of file, a customer who only comes in season can look gone: the page says so
    underAYear: dayOf(read.last) - dayOf(read.first) < 365,
  };
}

// ------------------------------------------------------------------ the texts --
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dollars = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const BUSINESS = /\b(?:llc|inc|co|corp|corporation|company|ltd|services?|properties|property|management|group|holdings|partners|association|hoa|church|school|apartments?|realty|trust)\b\.?/i;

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
  if (kind === "quote") {
    // no price in the text: she has the written quote, the price is often why she waited, and an old
    // number would hold him to last season's price (schwartz-copy-chief, 30 Nov 2026). A job that is
    // only a reference ("Estimate #1042") is left out of the words.
    const job = item.job && !/estimate|quote|#|^\W*\d+\W*$/i.test(item.job) ? ` for the ${item.job.toLowerCase()}` : "";
    const month = MON[+item.date.slice(5, 7) - 1];
    const year = item.days > 300 ? ` ${item.date.slice(0, 4)}` : "";
    const when = item.typed ? "" : ` in ${month}${year}`;
    const what = item.options > 1 ? "the options I quoted you" : "the quote I gave you";
    return `${hi} I wanted to check in on ${what}${when}${job}. Any questions I can answer? Just reply here.`;
  }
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
 * Only the typed list travels: never the sender's business or pay link (his typed name rides along, shown as the link's signature), so an owner's customers
 * are never texted someone else's signature or someone else's pay link (red team, 30 Nov 2026). A list
 * too long for one text is refused, never cut: a cut can turn "Jo 4500" into "Jo 45".
 */
export const b64 = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const unb64 = (s) => {
  const bin = atob(String(s).replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};
/** Characters of typed list one link may carry: the whole text then stays near one long SMS. */
export const SHARE_MAX = 600;
export const SHARE_TOO_LONG = `That's too long for one text. Send the first few names, then the rest in a second text.`;
/** The sender's own typed name, shown to the owner: what he typed, trimmed, never a default. */
export const FROM_MAX = 40;
export const cleanFrom = (s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, FROM_MAX);
export function shareHash({ typed, from }) {
  const t = String(typed ?? "").trim();
  if (t.length > SHARE_MAX) throw new Error(SHARE_TOO_LONG);
  const f = cleanFrom(from);
  return `#s=${b64(JSON.stringify(f ? { t, f } : { t }))}`;
}
/**
 * The list back from a link's fragment: { typed, from } (from is "" when the sender gave no name) when it reads; { broken: true } when it starts like
 * one of ours but won't read (a link cut short on the way); null when it is not ours at all.
 */
export function readShare(hash) {
  const h = String(hash ?? "");
  if (!h.startsWith("#s=")) return null;
  const m = h.match(/^#s=([A-Za-z0-9_-]+)$/);
  try {
    const o = m ? JSON.parse(unb64(m[1])) : null;
    if (typeof o?.t !== "string" || o.t.length > SHARE_MAX) return { broken: true };
    return { typed: o.t, from: typeof o.f === "string" ? cleanFrom(o.f) : "" };
  } catch {
    return { broken: true };
  }
}
/** The text that carries the link to the owner's phone, signed with the name its sender typed: no default. */
export const shareText = (url, from, { quotes = false, owed = true } = {}) => {
  if (!cleanFrom(from)) throw new Error("Type your name first, so they know who sent it.");
  return `${cleanFrom(from)}: here's ${owed ? `who owes you${quotes ? " and the quotes to check in on" : ""}` : "the quotes to check in on"}, with a text ready for each one. Tap a name to send it: ${url}`;
};
