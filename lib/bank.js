/**
 * A bank statement, read in the owner's own browser (or in Node for the tests): any US bank's
 * CSV export, whatever its columns are called and in whatever order, with or without a header.
 *
 * No dependencies, no DOM, no storage, no network. /start reads the file with File.text() and
 * hands the text here; nothing is sent anywhere. After payment the page uploads only what
 * `rewrite()` returns: exactly three columns, Date,Description,Amount (a file that came with
 * debit and credit columns is written as one signed amount), with every long number inside a
 * description (a run of 6 or more digits, or a card number written in groups) masked to its last
 * 4, before it is shown and before it is sent. A column that looks like an account or card number
 * is never read and never kept. The server reads the upload back with this file and refuses any
 * other shape (lib/photo_statement.js verifyBankStatement).
 *
 *   readStatement(text)       -> the rows: { line, date, description, cents, payee, key, ... }
 *   analyseStatement(read)    -> recurring charges, the ones that rose (ROSE_RULE), card fees (a
 *                                processor's own fee lines; its payroll, loans and equipment named
 *                                apart), the largest payees, money in and out by month; each item
 *                                carries `lines`, the file's own line numbers it came from
 *   rewrite(read)             -> the CSV that may be uploaded after payment
 *   payeeOf(description)      -> { key, name }: a payee from a bank's description
 *
 * An invoicing export (any invoicing software's CSV of invoices or jobs) is read the same way, by
 * the same column finding, and leaves the browser in the same three columns:
 *
 *   readInvoices(text)        -> { rows: [{ line, date, description, cents }], descriptionKind, ... }
 *   analyseInvoices(read)     -> how many invoices, what they came to, each job's count and the
 *                                middle price paid, by month
 *   looksLikeInvoices(text)   -> whether a CSV's header names invoices, customers, clients or jobs
 *
 * Amounts are whole cents internally; money out is below zero.
 */

// ------------------------------------------------------------------------- CSV --
const DELIMS = [",", "\t", ";", "|"];

/** Count a delimiter outside quotes on one line. */
function countOutside(line, d) {
  let q = false, n = 0;
  for (const ch of line) { if (ch === '"') q = !q; else if (ch === d && !q) n++; }
  return n;
}

function detectDelimiter(lines) {
  const sample = lines.filter((l) => l.trim()).slice(0, 30);
  let best = ",", score = -1;
  for (const d of DELIMS) {
    const counts = sample.map((l) => countOutside(l, d)).filter((c) => c > 0);
    if (!counts.length) continue;
    // the delimiter most lines agree on, weighted by how many fields it makes
    const modal = mode(counts);
    const agree = counts.filter((c) => c === modal).length;
    const s = agree * 10 + modal;
    if (s > score) { score = s; best = d; }
  }
  return best;
}

function mode(xs) {
  const m = new Map();
  for (const x of xs) m.set(x, (m.get(x) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
}

/**
 * Text -> [{ line, cells }]: quote-aware (a quoted field may hold the delimiter, a doubled
 * quote or a line break), CRLF, LF or CR, a byte-order mark, cells trimmed. `line` is the
 * 1-based line of the file the record starts on. `delimiter` fixes the separator (the server
 * reads its own rewrite with ","); by default it is found from the file.
 */
export function parseCsv(text, delimiter = null) {
  const clean = String(text ?? "").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const d = delimiter ?? detectDelimiter(clean.split("\n"));
  const out = [];
  let row = [], cur = "", q = false, line = 1, start = 1;
  const push = () => { row.push(cur.trim()); cur = ""; };
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (q) {
      if (ch === '"') { if (clean[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else { if (ch === "\n") line++; cur += ch; }
    } else if (ch === '"') q = true;
    else if (ch === d) push();
    else if (ch === "\n") {
      push();
      if (row.some((c) => c !== "")) out.push({ line: start, cells: row });
      row = []; line++; start = line;
    } else cur += ch;
  }
  push();
  if (row.some((c) => c !== "")) out.push({ line: start, cells: row });
  return out;
}

// ---------------------------------------------------------------- values --
/** '1,234.56', '$1,234.56', '-$45.20', '$-45.20', '(45.20)', '45.20-', '45.20 DR', '45.20 CR' -> cents; else null. */
export function parseCents(value) {
  let s = String(value ?? "").trim().replace(/−/g, "-");
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = !neg; s = s.slice(1, -1).trim(); }
  const tail = s.match(/\s*(CR|DR)\.?$/i);
  if (tail) { if (tail[1].toUpperCase() === "DR") neg = !neg; s = s.slice(0, tail.index).trim(); }
  if (s.endsWith("-")) { neg = !neg; s = s.slice(0, -1).trim(); }
  if (s.startsWith("+")) s = s.slice(1).trim();
  if (s.startsWith("-")) { neg = !neg; s = s.slice(1).trim(); }
  s = s.replace(/^(?:US\$|USD|\$)\s*/i, "").replace(/\s*(?:USD)$/i, "");
  if (s.startsWith("-")) { neg = !neg; s = s.slice(1).trim(); }
  if (s.startsWith("(") && s.endsWith(")")) { neg = !neg; s = s.slice(1, -1).trim(); }
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$|^\.\d+$/.test(s)) return null;
  const cents = Math.round(Number(s.replace(/,/g, "")) * 100);
  if (!Number.isFinite(cents)) return null;
  return neg ? -cents : cents;
}

const DAYS_IN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function isoOf(y, m, d) {
  if (!(y >= 1990 && y <= 2100 && m >= 1 && m <= 12)) return null;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  if (!(d >= 1 && d <= (m === 2 && leap ? 29 : DAYS_IN[m - 1]))) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const MONTH_ABBR = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthNo = (w) => MONTH_ABBR.indexOf(String(w).slice(0, 3).toLowerCase()) + 1;

/**
 * 'MM/DD/YYYY', 'M/D/YY', 'MM-DD-YYYY', 'YYYY-MM-DD', 'YYYY/MM/DD', 'Nov 3, 2026', 'November 03 2026',
 * '3 Nov 2026', '03-Nov-2026', with or without a time -> 'YYYY-MM-DD'; else null.
 */
export function parseDate(value) {
  const s = String(value ?? "").trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (m) return isoOf(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?:\s.*)?$/);
  if (m) return isoOf(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]);
  // dots between day, month and year are the European way, day first: 31.01.2026
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?:\s.*)?$/);
  if (m) return isoOf(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = s.match(/^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})(?:[\s,T].*)?$/);
  if (m && monthNo(m[1])) return isoOf(+m[3], monthNo(m[1]), +m[2]);
  m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3,9})\.?[ -](\d{4}|\d{2})(?:\s.*)?$/);
  if (m && monthNo(m[2])) return isoOf(m[3].length === 2 ? 2000 + +m[3] : +m[3], monthNo(m[2]), +m[1]);
  return null;
}

/** Days since 1970-01-01 for an ISO date. */
export const dayOf = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;

/**
 * A long number, masked to its last 4 before it is shown or sent: a card number written in groups
 * (4111 1111 1111 1111, 4111-1111-1111-1111, 4111 - 1111 - 1111 - 1111, 3782 822463 10005), that
 * is 12 or more digits joined only by spaces or dashes, and any run of 6 or more digits:
 * "4111 1111 1111 1111" -> "****1111", "1800948598" -> "****8598".
 */
const GROUPED = /\d(?:[ -]{0,3}\d){11,}/g;
export const maskDigits = (s) => String(s ?? "")
  .replace(GROUPED, (m) => `****${m.replace(/\D/g, "").slice(-4)}`)
  .replace(/\d{6,}/g, (run) => `****${run.slice(-4)}`);
/** True while a text still holds a number maskDigits masks: what the server refuses. */
export const holdsLongNumber = (s) => /\d(?:[ -]{0,3}\d){11,}|\d{6,}/.test(String(s ?? ""));

// --------------------------------------------------------------- the columns --
const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** A header that names an account, a card or a routing number: never read. */
const ACCOUNTISH = /account|acct|cardno|cardnum|cardmember|cardholder|cardending|routing|iban|swift|membernumber|memberno|^last4|lastfour|^card$/;

const DATE_NAMES = ["transactiondate", "transdate", "date", "postingdate", "posteddate", "postdate", "dateposted",
  "effectivedate", "valuedate", "bookingdate", "processeddate"];
const DESC_NAMES = ["description", "transactiondescription", "originaldescription", "desc", "descr", "payee", "payeename",
  "merchant", "merchantname", "name", "narrative", "transactiondetails", "details", "memo", "extendeddescription", "notes"];
const AMOUNT_NAMES = ["amount", "transactionamount", "amt", "amountusd", "netamount", "transactionamt"];
const DEBIT_NAMES = ["debit", "debits", "debitamount", "amountdebit", "withdrawal", "withdrawals", "withdrawalamount",
  "withdrawalsdebits", "moneyout", "paidout", "outflow", "charges", "charge"];
const CREDIT_NAMES = ["credit", "credits", "creditamount", "amountcredit", "deposit", "deposits", "depositamount",
  "depositscredits", "moneyin", "paidin", "inflow"];
const INDICATOR_NAMES = ["creditdebitindicator", "debitcreditindicator", "transactiontype", "type", "drcr", "crdr",
  "debitcredit", "creditdebit", "details", "indicator", "dc", "cd"];
const OUT_WORDS = new Set(["debit", "dr", "d", "withdrawal", "dbit"]);
const IN_WORDS = new Set(["credit", "cr", "c", "deposit"]);
const BALANCE_WORDS = /balance|runningbal|^bal$/;
/** The names a bank statement's columns go by. An invoicing export has its own (INVOICE_NAMES). */
const BANK_NAMES = { date: DATE_NAMES, description: DESC_NAMES, amount: AMOUNT_NAMES, debit: DEBIT_NAMES, credit: CREDIT_NAMES,
  indicator: INDICATOR_NAMES, anyText: true };

const first = (names, headers, taken) => {
  for (const want of names) {
    const i = headers.findIndex((h, j) => !taken.has(j) && norm(h) === want);
    if (i >= 0) return i;
  }
  return -1;
};

/** Share of a column's non-blank values that fit a test. */
function share(records, i, test) {
  let n = 0, ok = 0;
  for (const r of records) { const v = r.cells[i]; if (v == null || v === "") continue; n++; if (test(v)) ok++; }
  return n ? ok / n : 0;
}

const isIndicator = (v) => { const w = norm(v); return OUT_WORDS.has(w) || IN_WORDS.has(w); };
/** A value that looks like an account or card number: digits (masked or not), no decimal point. */
export const looksAccount = (v) => /^(?:[x*#•.]{2,}\s?)?\d{4,}$/i.test(String(v).replace(/[\s-]/g, "")) && !/\./.test(v);
/** A value that is a reference, not a description: "1042", "#1042", "INV-1042". */
const looksId = (v) => /^[#A-Z]{0,4}[-#]?\d[\d-]*$/i.test(String(v).trim());
/** Share of a column's rows that hold anything at all. */
const filled = (records, i) => (records.length ? records.filter((r) => String(r.cells[i] ?? "").trim()).length / records.length : 0);

/**
 * Find the header row: the first record in the top 40 that names a date column and an amount
 * (or a debit or a credit) column, with a dated row under it. null when the file has none.
 * `names` are the column names to look for: a bank statement's by default.
 */
function headerAt(records, names = BANK_NAMES) {
  for (let r = 0; r < Math.min(records.length, 40); r++) {
    const headers = records[r].cells;
    if (headers.filter(Boolean).length < 2) continue;
    if (headers.some((h) => parseDate(h) || parseCents(h) != null)) continue;
    const cols = columnsFrom(headers, records.slice(r + 1, r + 41), names);
    if (cols && cols.date >= 0 && (cols.amount >= 0 || cols.debit >= 0 || cols.credit >= 0)) {
      const below = records.slice(r + 1, r + 6);
      if (below.some((b) => parseDate(b.cells[cols.date]))) return { row: r, cols };
    }
  }
  return null;
}

function columnsFrom(headers, sample, names = BANK_NAMES) {
  const taken = new Set();
  const skip = new Set();
  headers.forEach((h, i) => { const n = norm(h); if (ACCOUNTISH.test(n) || BALANCE_WORDS.test(n)) { skip.add(i); taken.add(i); } });
  const pick = (list, test) => {
    for (const want of list) {
      const i = headers.findIndex((h, j) => !taken.has(j) && norm(h) === want && (!test || test(j)));
      if (i >= 0) { taken.add(i); return i; }
    }
    return -1;
  };
  const date = pick(names.date, (j) => share(sample, j, parseDate) >= 0.8);
  const dateCol = date >= 0 ? date : (() => {
    const i = headers.findIndex((h, j) => !taken.has(j) && /date/.test(norm(h)) && share(sample, j, parseDate) >= 0.8);
    if (i >= 0) taken.add(i);
    return i;
  })();
  const blank = (j) => sample.every((s) => !s.cells[j]);
  const amount = pick(names.amount, (j) => blank(j) || share(sample, j, (v) => parseCents(v) != null) >= 0.6);
  const debit = amount >= 0 ? -1 : pick(names.debit);
  const credit = amount >= 0 ? -1 : pick(names.credit);
  const indicator = pick(names.indicator, (j) => share(sample, j, isIndicator) >= 0.8);
  // the description: the named text column with the most different values, filled on at least
  // half the rows, never one that is all debit/credit words, and never a column of account-like
  // numbers or references; the names are tried in order, so the first name found wins
  let description = -1, bestDistinct = -1;
  for (const want of names.description) {
    headers.forEach((h, j) => {
      if (taken.has(j) || norm(h) !== want) return;
      if (filled(sample, j) < 0.5) return;
      if (share(sample, j, isIndicator) >= 0.8 || share(sample, j, looksAccount) >= 0.8 || share(sample, j, looksId) >= 0.8) return;
      const distinct = new Set(sample.map((s) => s.cells[j]).filter(Boolean)).size;
      if (distinct > bestDistinct) { bestDistinct = distinct; description = j; }
    });
    if (description >= 0) break;
  }
  // no column by any of those names: on a bank statement, the text column with the most different values
  if (description < 0 && names.anyText) {
    headers.forEach((h, j) => {
      if (taken.has(j) || !h) return;
      if (share(sample, j, (v) => parseCents(v) != null || parseDate(v) || isIndicator(v) || looksAccount(v)) >= 0.5) return;
      const distinct = new Set(sample.map((s) => s.cells[j]).filter(Boolean)).size;
      if (distinct > bestDistinct) { bestDistinct = distinct; description = j; }
    });
  }
  if (description >= 0) taken.add(description);
  return { date: dateCol, description, amount, debit, credit, indicator, skip };
}

/** A file with no header row (Wells Fargo's): which column is which, from the values alone. */
function columnsFromValues(records) {
  const width = mode(records.map((r) => r.cells.length));
  const rows = records.filter((r) => r.cells.length === width);
  const cols = { date: -1, description: -1, amount: -1, debit: -1, credit: -1, indicator: -1, skip: new Set() };
  // an account-like column is set aside first, and nothing else is learned from it
  for (let i = 0; i < width; i++) if (share(rows, i, looksAccount) >= 0.8) cols.skip.add(i);
  let best = 0;
  for (let i = 0; i < width; i++) {
    if (cols.skip.has(i)) continue;
    const s = share(rows, i, parseDate);
    if (s > best) { best = s; cols.date = i; }
  }
  if (best < 0.8) return null;
  for (let i = 0; i < width; i++) {
    if (cols.skip.has(i) || i === cols.date) continue;
    if (share(rows, i, (v) => parseCents(v) != null && /[.\-()]/.test(v)) >= 0.8) { cols.amount = i; break; }
  }
  let bestText = 0;
  for (let i = 0; i < width; i++) {
    if (cols.skip.has(i) || i === cols.date || i === cols.amount) continue;
    const vals = rows.map((r) => r.cells[i]).filter((v) => v && parseCents(v) == null && !parseDate(v));
    const distinct = new Set(vals).size;
    const avg = vals.reduce((a, v) => a + v.length, 0) / (vals.length || 1);
    const score = distinct * Math.min(avg, 40);
    if (score > bestText) { bestText = score; cols.description = i; }
  }
  if (cols.amount < 0 || cols.description < 0) return null;
  return cols;
}

// ----------------------------------------------------------------- the payee --
const STATES = new Set(("AL AK AZ AR CA CT DC DE FL GA HI ID IL IA KS KY LA MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND "
  + "OH OK PA RI SC SD TN TX UT VT VA WA WV WI WY").split(" "));          // CO, IN, ME and OR read as words
const CITY_FIRST = new Set(["FORT", "FT", "SAN", "LOS", "LAS", "NEW", "SAINT", "ST", "EL", "GRAND", "PALM", "NORTH",
  "SOUTH", "WEST", "EAST", "CEDAR", "COLLEGE", "ROUND", "SUGAR", "CORPUS", "LEAGUE", "LAKE", "FLOWER", "BALCH", "HALTOM",
  "UNIVERSITY", "HIGHLAND", "THE", "PRAIRIE", "ROYSE", "LITTLE", "BEDFORD"]);
/** Payment-processor prefixes a merchant is paid through: the payee is the merchant after the star. */
const THROUGH = new Set(["SQ", "SQU", "SQUARE", "TST", "PAYPAL", "PP", "SP", "CLV", "IN", "PY", "IC", "BT", "WPY", "FS", "EB", "DD", "STRIPE", "TOAST"]);
const SUFFIX = new Set(["INC", "LLC", "CO", "CORP", "CORPORATION", "LTD", "COMPANY", "LP", "LLP", "PLLC", "PC", "PA"]);
const ACRONYM = new Set(["HVAC", "LLC", "ADP", "IRS", "USPS", "UPS", "QT", "AT&T", "TXU", "BCBS", "ATT", "DFW", "AC", "USA", "EFTPS"]);
const LEAD = [
  /^(?:DEBIT |CHECK ?|VISA |RECURRING )?CARD (?:PURCHASE|PAYMENT|PMT)(?: WITH PIN| RETURN| RECURRING)?\s+/,
  /^(?:RECURRING )?(?:PURCHASE|PAYMENT) AUTHORI[ZS]ED ON\s+/,
  /^(?:POS|PIN|VISA|DBT|DEBIT) (?:PURCHASE|DEBIT|WITHDRAWAL|PUR|PMT|CRD)\s+/,
  /^CHECKCARD\s+(?:\d{4}\s+)?/,
  /^(?:PURCHASE|DEBIT|POS)\s+/,
  /^ACH (?:DEBIT|CREDIT|PMT|PAYMENT|DEP|DEPOSIT|WITHDRAWAL|WD|TRANSFER|TRANS)\s+/,
  /^(?:PRE-?AUTHORI[ZS]ED|PREAUTH) (?:DEBIT|CREDIT|ACH|PMT|PAYMENT)\s+/,
  /^(?:ELECTRONIC|EXTERNAL) (?:WITHDRAWAL|DEPOSIT|PAYMENT|PMT|DEBIT|CREDIT)\s+/,
  /^(?:WITHDRAWAL|DEPOSIT) (?:ACH|POS|DEBIT CARD)\s+/,
  /^BILL ?PAY(?:MENT)?(?: TO)?\s+/,
  /^ONLINE (?:PAYMENT|PMT)(?: \d+)?(?: TO)?\s+/,
  /^(?:WITHDRAWAL|DEPOSIT)\s+/,
];

function titleCase(tokens) {
  return tokens.map((t) => (ACRONYM.has(t) || /[&\d]/.test(t) || (t.length <= 3 && !/[AEIOUY]/.test(t))
    ? t : t.charAt(0) + t.slice(1).toLowerCase())).join(" ");
}

/**
 * A payee from a bank's description: the company of an ACH entry ("ORIG CO NAME:", "DES:"),
 * the merchant of a card purchase, without the card number, the dates, the store number, the
 * city and state, a payment processor's prefix or a company suffix.
 * { key: "SHELL OIL", name: "Shell Oil" }.
 */
export function payeeOf(description) {
  // a masked run ("****8598", from maskDigits) reads as the digits it stood for, so a statement
  // read back from rewrite() names the same payees
  let s = String(description ?? "").toUpperCase().replace(/\*{4}(\d{4})/g, "000000$1").replace(/\s+/g, " ").trim();
  // a person paid by Zelle or Venmo, named after a semicolon (Bank of America, some credit unions): the person
  const p2p = s.match(/^(ZELLE|VENMO)\b[^;]*;\s*([A-Z][A-Z .'-]{2,40})$/);
  if (p2p) return { key: `${p2p[1]} TO ${p2p[2].trim()}`.replace(/[^A-Z0-9& ]+/g, " ").replace(/\s+/g, " ").trim(), name: titleCase(`${p2p[1]} TO ${p2p[2].trim()}`.split(" ")) };
  const orig = s.match(/ORIG CO NAME:\s*(.+?)\s+(?:ORIG ID|CO ENTRY|DESC DATE|SEC:|IND ID|IND NAME|TRACE|EED)/);
  if (orig) s = orig[1];
  else {
    const des = s.match(/^(.+?)\s+DES:/);
    if (des) s = des[1];
  }
  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, " ").replace(/\s+/g, " ").trim();
    for (const rx of LEAD) s = s.replace(rx, "");
  }
  // a card number and everything after it
  s = s.replace(/\bCARD\s*(?:#|NO\.?|ENDING(?: IN)?)?\s*[X*]*\d{4}\b.*$/, "").trim();
  // a merchant paid through a processor ("SQ *JOES COFFEE"), or a biller's own code after a star
  const star = s.match(/^([A-Z0-9 .&']{1,24}?)\s?\*\s?(.*)$/);
  if (star) {
    const before = star[1].trim();
    const after = star[2].trim();
    if (THROUGH.has(before) && /^[A-Z]/.test(after)) s = after;
    else if (/^(GOOGLE|MSFT|MICROSOFT)$/.test(before) && /^[A-Z]/.test(after)) s = `${before} ${after.split(/[\s_]/)[0]}`;
    else s = before;
  }
  s = s.replace(/[X*•]{2,}\d+/g, " ").replace(/\s+/g, " ").trim();
  let tokens = s.split(" ").filter(Boolean);
  // a long number (a masked one reads as 000000 and its last 4) is never the payee's first word
  while (tokens.length > 1 && /^\d{6,}$/.test(tokens[0])) tokens.shift();
  // cut at the first store number, reference, URL or code after the first word: an ACH entry's class and id
  // (CCD, PPD, ID:), a confirmation or reference word, or a bank's reference code of letters and digits (JPM99DUU)
  const cut = tokens.findIndex((t, i) => i > 0 && ((t.match(/\d/g) || []).length >= 3 || t.startsWith("#") || /[/@]/.test(t)
    || /^(?:CCD|PPD|WEB|CTX|TEL|ID|ID:|CONF|CONF#|REF|REF#)$/.test(t) || /^ID:/.test(t)
    || (i > 1 && t.length >= 5 && /[A-Z]/.test(t) && /\d/.test(t))));
  if (cut > 0) tokens = tokens.slice(0, cut);
  tokens = tokens.filter((t, i) => i === 0 || !/^\d+$/.test(t));
  // a trailing city and state
  if (tokens.length >= 2 && STATES.has(tokens[tokens.length - 1])) {
    tokens.pop();
    if (tokens.length >= 2) {
      tokens.pop();
      if (tokens.length >= 2 && CITY_FIRST.has(tokens[tokens.length - 1])) tokens.pop();
    }
  }
  // a word left hanging once a date or reference is cut ("ZELLE TO DEVONTE PARKS ON 01/05 REF ...")
  while (tokens.length > 2 && /^(?:ON|AT|FOR|REF|TO|FROM|CONF|VIA)$/.test(tokens[tokens.length - 1])) tokens.pop();
  while (tokens.length > 1 && SUFFIX.has(tokens[tokens.length - 1].replace(/[.,]/g, ""))) tokens.pop();
  tokens = tokens.map((t) => t.replace(/[,;:]+$/g, "")).filter(Boolean);
  const key = tokens.join(" ").replace(/[^A-Z0-9&]+/g, " ").trim() || String(description ?? "").toUpperCase().trim() || "UNKNOWN";
  return { key, name: titleCase(key.split(" ")) };
}

// -------------------------------------------------------------- what a row is --
/** Money moved between the owner's own accounts, or a card statement paid off: kept apart from payees. */
const TRANSFER = new RegExp([
  /\b(?:ONLINE |INTERNET |MOBILE |BOOK |INTERNAL |ACCOUNT |ACCT |BANKING )?(?:TRANSFER|XFER|TRNSFR) (?:TO|FROM)\b/.source,
  /\bTRANSFER TO (?:SHARE|SAV|CHK)|ONLINE BANKING TRANSFER/.source,
  // "ONLINE TRANSFER REF #IB0X4K TO WAY2SAVE SAVINGS": a reference between the word and its direction
  /\b(?:ONLINE |INTERNET |MOBILE )?(?:TRANSFER|XFER) REF\b/.source,
  /CREDIT (?:CRD|CARD) (?:BILL ?)?(?:PAYMENT|PMT|AUTO ?PAY|EPAY)|(?:CREDIT )?(?:CRD|CARD) AUTO ?PAY|CREDIT CRD/.source,
  /AUTOPAY (?:PYMT|PAYMENT)|MOBILE PYMT|PAYMENT THANK YOU|THANK YOU PAYMENT|VISA PAYMENT|MASTERCARD PAYMENT|AMEX EPAYMENT/.source,
  // a card issuer paid from checking, however the bank words it ("CAPITAL ONE ONLINE PMT", "CHASE CREDIT CRD EPAY")
  /\bPAYMENT TO \w+ CARD\b|\bCARD ENDING IN \d{4}\b.*\bPAYMENT\b|\bPAYMENT\b.*\bCARD ENDING IN\b|\b(?:CAPITAL ONE|CAP ONE|CHASE CARD|CHASE CREDIT|CITI CARD|CITICARD|CITI AUTOPAY|AMERICAN EXPRESS|AMEX|DISCOVER|BARCLAYCARD|BARCLAYS|SYNCHRONY|BK OF AMER VISA|BANK OF AMERICA CARD|WF CREDIT CARD|WELLS FARGO CARD|US BANK CARD|BREX|ELAN)\b.*\b(?:PMT|PYMT|PAYMENT|EPAY|E PAYMENT|AUTOPAY|AUTO PAY|ONLINE|CRCARDPMT|CARDPMT|CRD PMT)\b/.source,
].join("|"));

/** Of those, a card statement paid off: real spending, made on the card, so a month counts it as money out. */
const CARD_BILL = new RegExp([
  /CREDIT (?:CRD|CARD) (?:BILL ?)?(?:PAYMENT|PMT|AUTO ?PAY|EPAY)|(?:CREDIT )?(?:CRD|CARD) AUTO ?PAY|CREDIT CRD/.source,
  /AUTOPAY (?:PYMT|PAYMENT)|MOBILE PYMT|PAYMENT THANK YOU|THANK YOU PAYMENT|VISA PAYMENT|MASTERCARD PAYMENT|AMEX EPAYMENT/.source,
  /\b(?:TRANSFER|XFER|TRNSFR) TO (?:VISA|MASTERCARD|MC|AMEX|DISCOVER|CREDIT CARD|CARD)\b/.source,
  // a card issuer paid from checking, however the bank words it ("CAPITAL ONE ONLINE PMT", "CHASE CREDIT CRD EPAY")
  /\bPAYMENT TO \w+ CARD\b|\bCARD ENDING IN \d{4}\b.*\bPAYMENT\b|\bPAYMENT\b.*\bCARD ENDING IN\b|\b(?:CAPITAL ONE|CAP ONE|CHASE CARD|CHASE CREDIT|CITI CARD|CITICARD|CITI AUTOPAY|AMERICAN EXPRESS|AMEX|DISCOVER|BARCLAYCARD|BARCLAYS|SYNCHRONY|BK OF AMER VISA|BANK OF AMERICA CARD|WF CREDIT CARD|WELLS FARGO CARD|US BANK CARD|BREX|ELAN)\b.*\b(?:PMT|PYMT|PAYMENT|EPAY|E PAYMENT|AUTOPAY|AUTO PAY|ONLINE|CRCARDPMT|CARDPMT|CRD PMT)\b/.source,
].join("|"));

/** One of the owner's own accounts, named in a transfer: savings, checking, a share or money market account. */
const OWN_ACCOUNT = /\b(?:SAV\w*|CHK|CHECKING|SHARE|MONEY MARKET|MARKET RATE|MMA)\b/;
/** Money sent to someone else, however the bank words it. */
const THIRD_PARTY = /\b(?:WIRE|ZELLE|VENMO|CASH ?APP|DOMESTIC WIRE|INTL WIRE)\b/;

/** Card processors, by the payee's first words. */
const PROCESSORS = [
  ["Square", /^SQUARE\b|^SQ\b/], ["Stripe", /^STRIPE\b/], ["Clover", /^CLOVER\b/], ["PayPal", /^PAYPAL\b/],
  ["Toast", /^TOAST\b/], ["Heartland", /^HEARTLAND\b|^HPS\b/], ["First Data", /^FIRST DATA\b|^FDMS\b|^FDGL\b/],
  ["Fiserv", /^FISERV\b/], ["Worldpay", /^WORLDPAY\b|^VANTIV\b/], ["Elavon", /^ELAVON\b/],
  ["Global Payments", /^GLOBAL PAYMENTS?\b|^GLOBAL PAYMNT/], ["TSYS", /^TSYS\b/], ["Authorize.net", /^AUTHNET\b|^AUTHORIZE NET\b/],
  ["Braintree", /^BRAINTREE\b/], ["Helcim", /^HELCIM\b/], ["SpotOn", /^SPOTON\b/], ["Paymentech", /PAYMENTECH\b/],
  ["QuickBooks Payments", /^INTUIT (?:PYMT|PAYMENT|PMT)|^QBOOKS (?:PMT|PAYMENT)|^QUICKBOOKS PAYMENTS?/],
  ["Merchant services", /^MERCHANT (?:BANKCD|BNKCD|SERVICES?|SVC|FEE)|^BANKCARD\b|^BNKCD\b|^MERCH SVC/],
];
/**
 * Words in a processor's own line that name the cost of taking cards: its fees, its discount,
 * interchange, chargebacks, its monthly plan. Only such a line is a card fee (FEE_LINE); a
 * processor is paid for other things too, and each is named for what it is.
 */
const FEE_WORDS = /\b(?:(?:CC|CARD|MERCH|SVC|TXN)?FEES?|DISC(?:OUNT)?|MTHLY|MONTHLY|INTERCHA?N?GE?|INTERCHG|CHARGEBACKS?|CHGBK|ADJ|BILLING|SUBSCR\w*|STATEMENT|PCI|SVC CHGS?|SERVICE CHARGES?)\b/;
/**
 * A processor's own plan, billed whatever is sold: a subscription, a monthly or statement fee, PCI.
 * It is a fee line, but not what taking a card costs per sale, so a page names it as the plan it is
 * and never proposes "a new rate" on it. Only the other fee lines (discount, interchange, per-sale
 * fees, chargebacks) are per-sale card fees.
 */
const PLAN_ONLY = /\b(?:SUBSCR\w*|PCI)\b/;
const PLAN_PERIOD = /\b(?:MTHLY|MONTHLY|STATEMENT|BILLING)\b/;
/** Words that make a fee line the cost of taking cards, whatever else it says ("MTHLY DISC" is a merchant account's discount). */
const SALE_FEE = /\b(?:DISC(?:OUNT)?|INTERCHA?N?GE?|INTERCHG|CHARGEBACKS?|CHGBK|(?:CC|CARD|MERCH|TXN)?FEES?|MERCHANT|PROCESSING)\b/;
/** A processor's fee line that is its plan: a subscription or PCI line, or a monthly/statement line naming no fee and no discount. */
export const isPlanLine = (words) => !/\b(?:DISC(?:OUNT)?|INTERCHA?N?GE?|INTERCHG|CHARGEBACKS?|CHGBK)\b/.test(words)
  && (PLAN_ONLY.test(words) || (PLAN_PERIOD.test(words) && !SALE_FEE.test(words)));
/**
 * Processors that pay out what is left after their fee: Square and Stripe. Their per-sale fee is
 * never a line on the bank statement; each transfer is already net of it. Square's help, "Learn about
 * Square fees" (squareup.com help article 5068): "Processing fees are charged per transaction and
 * deducted before each transfer"; Stripe's payout reconciliation report
 * (docs.stripe.com/reports/report-types/payout-reconciliation: "The net amount paid by Stripe
 * against the payout"); both read 30 Nov 2026. PayPal is left out: its money reaches the bank only
 * when the owner moves it, so a deposit from it says nothing about one sale's fee.
 */
export const PAYS_OUT_NET = new Set(["Square", "Stripe"]);
const MERCHANT_FEE = /\b(?:MERCH(?:ANT)? (?:FEE|SVC|SERVICES?|BANKCARD|DISC)|BANKCARD|DISCOUNT FEE|INTERCHANGE|INTERCHG|CARD PROCESSING)\b/;
/** Payroll, by the payee (a payroll company, or the word) or by the words of the entry. */
const PAYROLL = /^(?:GUSTO|ADP|PAYCHEX|PAYLOCITY|PAYCOR|RIPPLING|ONPAY|SUREPAYROLL)\b|PAYROLL/;
const PAYROLL_WORDS = /\b(?:PAYROLL|PAYRL|PYRL|WAGES?|SALAR(?:Y|IES))\b/;
/** A loan being paid: by the words of the entry, or a processor's own lending (Square Capital and the like). */
const FINANCING = /\b(?:LOANS?|LN PMT|LOANPMT|FINANCE|FINANCING|LENDING|LOANBUILDER|PPWC|WORKING CAPITAL)\b|\b(?:SQUARE|SQ|STRIPE|SHOPIFY|PAYPAL|TOAST|CLOVER|AMAZON) CAP(?:ITAL)?\b/;
const PROCESSOR_FINANCING = /\b(?:CAPITAL|CAP|ADVANCE|REPAY\w*)\b/;
/** Online lenders, by name: their debits repay a loan, their deposits are a loan landing. */
const LENDER_NAMES = /\b(?:ONDECK|ON DECK|BLUEVINE|KABBAGE|FUNDBOX|CREDIBLY|LENDIO|NATIONAL FUNDING|LIBERTAS|RAPID FINANCE|FORWARD FINANCING|CAN CAPITAL)\b/;
/** A company that finances the customer's job and pays the contractor for it: money earned, never a loan. */
export const CONSUMER_FINANCE = /\b(?:SERVICE FINANCE|SERVICE FIN|SYNCHRONY|WELLS FARGO HOME PROJ\w*|WF HOME PROJ\w*|FOUNDATION FINANCE|ENERBANK|REGIONS HOME|MOSAIC|SUNLIGHT FIN\w*|GREENSKY|HEARTH|WISETACK|SUNBIT|GOODLEAP|DIGITAL FEDERAL|FTL FINANCE|YGRENE|RENEW FINANCIAL|ONEMAIN HOME|SNAP FINANCE|ACIMA)\b/;
/** A processor's hardware: readers, terminals, a lease on them. */
const PROCESSOR_EQUIPMENT = /\b(?:HARDWARE|EQUIPMENT|EQUIP|TERMINALS?|READERS?|DEVICES?|LEASE|LEASING|FDGL)\b/;
/**
 * A bill that moves with use: power, gas, water, waste, and fuel bought at the pump. Its amount
 * changing is use, not a price that rose; fuel is bought, not billed, so it is never recurring.
 */
const UTILITY = /\b(?:ELECTRIC\w*|ENERGY|POWER|UTILIT\w*|WATER|SEWER|NATURAL GAS|ATMOS|TXU|ONCOR|RELIANT|CENTERPOINT|CONSTELLATION|GREEN MOUNTAIN|GEXA|TRASH|WASTE)\b/;
const FUEL = /\b(?:FUEL\w*|GASOLINE|DIESEL|SHELL|EXXON\w*|MOBIL|CHEVRON|VALERO|TEXACO|CITGO|SUNOCO|CONOCO|PHILLIPS 66|SPEEDWAY|RACETRAC|RACEWAY|QT|QUIKTRIP|MURPHY USA|PILOT|FLYING J|BUC EE|WAWA|SHEETZ|CIRCLE K|FUELMAN|WEX|FLEETCOR)\b/;
/** What a processor's charge is, in the words a page names it by. */
export const PROCESSOR_LINES = { fee: "fees", payroll: "payroll", financing: "loan", equipment: "equipment", other: "other" };
const LINE_KEY = { payroll: ["PAYROLL", /PAYROLL/], financing: ["LOAN", /LOAN|CAPITAL|FINANC|LENDING/], equipment: ["EQUIPMENT", /EQUIP|HARDWARE|LEASE/] };

export function processorOf(key) {
  for (const [name, rx] of PROCESSORS) if (rx.test(key)) return name;
  return null;
}

/** A description without the account holder's own name, which an ACH entry prints after IND NAME: or INDN:. */
const ownWords = (upper) => upper.replace(/\b(?:IND NAME|INDN):.*?(?=\s(?:CO ID|TRN|IND ID|PPD|CCD|WEB|TEL)\b|$)/g, " ");

/** A charge to a processor, by its own words: payroll, a loan, equipment, its fees, or other. */
function processorLine(words, payroll, financing) {
  if (payroll) return "payroll";
  if (financing || PROCESSOR_FINANCING.test(words)) return "financing";
  if (PROCESSOR_EQUIPMENT.test(words)) return "equipment";
  if (FEE_WORDS.test(words) || MERCHANT_FEE.test(words)) return "fee";
  return "other";
}

// ----------------------------------------------------------------- reading --
/**
 * One row as it is kept. Its description is masked before anything reads it, so the payee, the page
 * and the upload all see the same text. Then what it is: money between the owner's own accounts;
 * a processor's charge, and which kind (only its fee lines are card fees); payroll; a loan payment;
 * a bill that moves with use. Payroll, a loan or equipment that the payee's name does not already
 * say is keyed apart with its word, so "SQUARE INC DES:PAYROLL" is Square Payroll, never Square.
 */
function classify(x) {
  const description = maskDigits(x.desc);
  const upper = description.toUpperCase();
  const words = ownWords(upper);
  let { key, name } = payeeOf(description);
  // kept apart only when it is a card bill, or names one of his own accounts (savings, checking, a
  // share or money market account). A wire, Zelle or Venmo to anyone is money out, whatever its words.
  const moved = TRANSFER.test(upper);
  const cardBill = moved && CARD_BILL.test(upper);
  const transfer = cardBill || (moved && OWN_ACCOUNT.test(upper) && !THIRD_PARTY.test(upper));
  const processor = processorOf(key) || (MERCHANT_FEE.test(upper) ? "Merchant services" : null);
  const payroll = PAYROLL.test(key) || PAYROLL_WORDS.test(words);
  // a consumer-finance company paying in pays for the customer's job; an online lender is a loan either way
  const paysForWork = x.cents > 0 && CONSUMER_FINANCE.test(upper);
  const loanWords = !payroll && !paysForWork && (FINANCING.test(words) || LENDER_NAMES.test(upper));
  // a chargeback and its fee are a customer's dispute: never the processor's price, so never a card fee to cut
  const chargeback = /\b(?:CHARGEBACK|CHGBK|CHBK|CHG BK|DISPUTE|DISPUTED|REVERSAL)\b/.test(upper);
  const line = processor && x.cents < 0 && !transfer && !chargeback ? processorLine(words, payroll, loanWords) : null;
  const kind = payroll ? "payroll" : loanWords || line === "financing" ? "financing" : line === "equipment" ? "equipment" : null;
  if (kind && !transfer && !PAYROLL.test(key) && !LINE_KEY[kind][1].test(key)) {
    key = `${key} ${LINE_KEY[kind][0]}`;
    name = `${name} ${titleCase([LINE_KEY[kind][0]])}`;
  }
  // money moved to or from a savings account is a reserve, not spent; to another checking account, a draw
  const savings = transfer && !cardBill && /\b(?:SAV\w*|MONEY MARKET|MARKET RATE|MMA|SHARE)\b/.test(upper);
  return {
    line: x.line, date: x.date, description, cents: x.cents, key, payee: name, transfer, cardBill, processor, savings,
    processorLine: line, cardFee: line === "fee", cardPlan: line === "fee" && isPlanLine(words),
    payroll, financing: kind === "financing", equipment: kind === "equipment",
    usage: UTILITY.test(key) || UTILITY.test(words) || FUEL.test(key), fuel: FUEL.test(key),
  };
}

/**
 * Read a bank statement. Returns { rows, columns, skipped, notes, first, last, days, months }
 * or throws an Error whose message is a sentence for the owner.
 */
/**
 * One payee per company. A bank's trace code on the end of a line ("SCP DISTRIBUTORS PAYMENT KJSXAGE") belongs to that
 * line only: a key seen on one or two lines whose words, less the last, are another payee's key with three or more
 * lines is that payee. A name the bank cut short ("FERGUSON ENTERPR") is the longer name it starts ("FERGUSON
 * ENTERPRISES") when exactly one longer name does.
 */
function mergeKeys(rows) {
  const count = new Map();
  for (const r of rows) count.set(r.key, (count.get(r.key) ?? 0) + 1);
  const keys = [...count.keys()];
  const to = new Map();
  for (const k of keys) {
    const words = k.split(" ");
    if (words.length >= 3 && count.get(k) <= 2) {
      const parent = words.slice(0, -1).join(" ");
      if ((count.get(parent) ?? 0) >= 3) { to.set(k, parent); continue; }
    }
    if (words.length >= 2 && words[words.length - 1].length >= 4) {
      const longer = keys.filter((x) => x !== k && x.startsWith(k) && /^[A-Z]/.test(x.slice(k.length)) && x.split(" ").length === words.length);
      if (longer.length === 1) to.set(k, longer[0]);
    }
  }
  if (!to.size) return rows;
  const nameOf = new Map(rows.map((r) => [r.key, r.payee]));
  return rows.map((r) => (to.has(r.key) ? { ...r, key: to.get(r.key), payee: nameOf.get(to.get(r.key)) ?? r.payee } : r));
}

export function readStatement(text) {
  const records = parseCsv(text);
  if (!records.length) throw new Error("The file is empty.");
  const found = headerAt(records);
  let cols, body, names;
  if (found) {
    cols = found.cols;
    body = records.slice(found.row + 1);
    names = records[found.row].cells;
  } else {
    const dated = records.filter((r) => r.cells.length >= 3 && r.cells.some((c) => parseDate(c)) && r.cells.some((c) => parseCents(c) != null && /[.]/.test(c)));
    if (dated.length < 1) throw new Error("No date and amount columns were found. Is this the CSV download of your account's activity?");
    cols = columnsFromValues(dated);
    if (!cols) throw new Error("No date and amount columns were found. Is this the CSV download of your account's activity?");
    body = dated;
    names = null;
  }
  const label = (i) => (i < 0 ? null : names ? names[i] || `column ${i + 1}` : `column ${i + 1}`);
  const notes = [];
  const raw = [];
  for (const r of body) {
    const date = parseDate(r.cells[cols.date]);
    if (!date) continue;
    const desc = String(r.cells[cols.description] ?? "").trim();
    if (/^(?:beginning|ending|opening|closing|starting) balance\b/i.test(desc)) continue;
    let cents = null;
    let style = "amount";
    if (cols.amount >= 0) cents = parseCents(r.cells[cols.amount]);
    else {
      const d = cols.debit >= 0 ? parseCents(r.cells[cols.debit]) : null;
      const c = cols.credit >= 0 ? parseCents(r.cells[cols.credit]) : null;
      if (d == null && c == null) continue;
      cents = (c ? Math.abs(c) : 0) - (d ? Math.abs(d) : 0);
      style = "split";
    }
    if (cents == null || cents === 0) continue;
    const ind = cols.indicator >= 0 ? norm(r.cells[cols.indicator]) : "";
    raw.push({ line: r.line, date, desc, cents, ind, style });
  }
  if (!raw.length) throw new Error("The file has a date and an amount column, but no rows with both.");

  // which way the money went. A card statement lists charges above zero: it says what went on the
  // card, never what came into the business, so a reading takes money in only from a checking file.
  let cardStatement = false;
  let indicatorUsed = false;
  if (cols.amount >= 0) {
    const pos = raw.filter((x) => x.cents > 0).length;
    const neg = raw.length - pos;
    if (cols.indicator >= 0 && neg === 0) {
      for (const x of raw) if (OUT_WORDS.has(x.ind)) x.cents = -x.cents;
      indicatorUsed = true;
      notes.push(`Money in or out is read from the ${label(cols.indicator)} column.`);
    } else if (pos / raw.length >= 0.8 && raw.length >= 3
      && (neg === 0 || raw.some((x) => x.cents < 0 && /PAYMENT|THANK YOU|AUTOPAY|PYMT/i.test(x.desc)))) {
      for (const x of raw) x.cents = -x.cents;
      cardStatement = true;
      notes.push("Charges in this file are above zero, as a card statement lists them, so they are read as money out.");
    } else notes.push("Amounts below zero are read as money out.");
  } else notes.push(`Money out is read from the ${label(cols.debit) ?? "debit"} column, money in from the ${label(cols.credit) ?? "credit"} column.`);
  if (!indicatorUsed) cols.indicator = -1;
  // a card statement however it is laid out: its money in is almost all payments to the card, and none
  // of it is a deposit. A checking file always holds deposits (customers, Zelle, a processor's payout),
  // whatever its columns are called: a "Card Number" column on a checking export is the debit card.
  const ins = raw.filter((x) => x.cents > 0);
  const DEPOSIT = /\bDEP(?:OSIT)?S?\b|ZELLE|VENMO|SQUARE|\bSQ\b|STRIPE|PAYPAL|TRANSFER FROM|XFER FROM|ACH CREDIT|CREDIT MEMO|REMOTE|MOBILE CHECK|PAYROLL/i;
  if (ins.length >= 2 && !ins.some((x) => DEPOSIT.test(x.desc))
    && ins.filter((x) => /PAYMENT|THANK YOU|AUTOPAY|PYMT/i.test(x.desc)).length / ins.length >= 0.8) cardStatement = true;

  // what was read, and every other column by its name: skipped
  const used = new Set([cols.date, cols.description, cols.amount, cols.debit, cols.credit, cols.indicator].filter((i) => i >= 0));
  const width = Math.max(names ? names.length : 0, ...body.slice(0, 50).map((r) => r.cells.length));
  const skipped = [];
  for (let i = 0; i < width; i++) if (!used.has(i) && (!names || names[i])) skipped.push(label(i));

  const rows = mergeKeys(raw.map((x) => classify(x))).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));

  const firstDate = rows[0].date, lastDate = rows[rows.length - 1].date;
  const days = dayOf(lastDate) - dayOf(firstDate) + 1;
  return {
    rows,
    columns: {
      date: label(cols.date), description: label(cols.description), amount: label(cols.amount),
      debit: label(cols.debit), credit: label(cols.credit), indicator: label(cols.indicator),
    },
    style: cols.amount >= 0 ? "amount" : "split",
    header: Boolean(names),
    skipped, notes,
    first: firstDate, last: lastDate, days, months: days / MONTH_DAYS, cardStatement,
  };
}

export const MONTH_DAYS = 365.25 / 12;

// --------------------------------------------------------------- analysing --
export const CADENCES = [
  { id: "weekly", label: "every week", min: 5, max: 9, perMonth: 52 / 12, factor: "× 52 ÷ 12" },
  { id: "biweekly", label: "every 2 weeks", min: 12, max: 16, perMonth: 26 / 12, factor: "× 26 ÷ 12" },
  { id: "monthly", label: "every month", min: 25, max: 36, perMonth: 1, factor: "× 1" },
  { id: "quarterly", label: "every 3 months", min: 80, max: 100, perMonth: 1 / 3, factor: "÷ 3" },
  { id: "yearly", label: "every year", min: 350, max: 380, perMonth: 1 / 12, factor: "÷ 12" },
];

/** Same-day charges to one payee are one charge (two phone lines billed together). */
function occurrences(rows) {
  const byDay = new Map();
  for (const r of rows) {
    const o = byDay.get(r.date) || { date: r.date, cents: 0, lines: [] };
    o.cents += -r.cents;
    o.lines.push(r.line);
    byDay.set(r.date, o);
  }
  return [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** The cadence every gap between charges fits, allowing one missed charge in a series of 3 or more. */
export function cadenceOf(occ) {
  if (occ.length < 2) return null;
  const gaps = occ.slice(1).map((o, i) => dayOf(o.date) - dayOf(occ[i].date));
  for (const c of CADENCES) {
    let skips = 0, ok = true;
    for (const g of gaps) {
      if (g >= c.min && g <= c.max) continue;
      if (occ.length >= 3 && c.id !== "yearly" && g >= 2 * c.min && g <= 2 * c.max && skips === 0) { skips++; continue; }
      ok = false; break;
    }
    if (ok) return c;
  }
  return null;
}

/** Two charges are only a series when their amounts are near each other; three or more stand on their gaps. */
function closeEnough(occ, loose = false) {
  const c = occ.map((o) => o.cents);
  if (c.length < 3) return Math.abs(c[0] - c[1]) <= 0.25 * Math.max(c[0], c[1]);
  // three or more: a bill, not a run of purchases. Every amount within 25% of the middle one, so a
  // supply house bought from every week is never read as a weekly bill. Payroll and bills that move
  // with use (power, water) vary by nature and are held only to their timing. A fixed charge that
  // stepped up and held (steppedUp) is still one bill.
  if (loose) return true;
  const mid = [...c].sort((x, y) => x - y)[Math.floor(c.length / 2)];
  return c.every((x) => Math.abs(x - mid) <= 0.25 * mid) || Boolean(steppedUp(occ));
}

/**
 * When a charge rose, in one line: the rule below in words, for the page that shows the charges.
 * A charge that moves with use, payroll and a loan payment never "rose": a bigger electric bill is
 * a hotter month, not a price, and "back to the old plan" is no call on a payroll or a loan.
 */
export const ROSE_RULE = "A charge rose when the same amount came at least twice, then stepped up and held at least twice; bills that move with use (power, water, fuel), payroll and loans never count.";

/**
 * The rule ROSE_RULE says: a fixed recurring amount that stepped up and held. The charges fall into
 * runs of one exact amount; it rose only when there are two runs or more, each at least 2 charges
 * long, each higher than the one before. Any other shape (a bill that varies, one step that has
 * not repeated yet, a dip) is not a rise. The runs, or null.
 */
export function steppedUp(occ) {
  const runs = [];
  occ.forEach((o, i) => {
    const r = runs[runs.length - 1];
    if (r && r.cents === o.cents) r.n++;
    else runs.push({ cents: o.cents, n: 1, at: i });
  });
  if (runs.length < 2) return null;
  for (let i = 0; i < runs.length; i++) if (runs[i].n < 2 || (i && runs[i].cents <= runs[i - 1].cents)) return null;
  return runs;
}

function seriesFrom(payee, occ, cadence) {
  const last = occ[occ.length - 1];
  const firstO = occ[0];
  const perMonthCents = Math.round(last.cents * cadence.perMonth);
  const runs = payee.payroll || payee.financing || payee.usage ? null : steppedUp(occ);
  let rose = null;
  const up = last.cents - firstO.cents;
  if (runs && up >= 100 && up / firstO.cents >= 0.02) {
    const at = runs[runs.length - 1].at;
    rose = {
      fromCents: firstO.cents, toCents: last.cents, since: occ[at].date,
      byCents: up, pct: up / firstO.cents, perMonthCents: Math.round(up * cadence.perMonth),
      lines: occ.slice(at - 1).flatMap((o) => o.lines),
    };
  }
  return {
    payee: payee.payee, key: payee.key, cadence: cadence.id, every: cadence.label, factor: cadence.factor,
    count: occ.length, firstDate: firstO.date, lastDate: last.date, lastCents: last.cents, perMonthCents,
    amounts: occ.map((o) => ({ date: o.date, cents: o.cents })),
    payroll: payee.payroll, financing: payee.financing, usage: payee.usage, processor: payee.processor,
    lines: occ.flatMap((o) => o.lines), rose,
  };
}

const byPayee = (rows) => {
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.key)) {
      m.set(r.key, { key: r.key, payee: r.payee, payroll: r.payroll, financing: r.financing, usage: r.usage, fuel: r.fuel,
        processor: r.processor, rows: [] });
    }
    m.get(r.key).rows.push(r);
  }
  return [...m.values()];
};

/**
 * What the file shows: recurring charges and their monthly total, the ones whose amount rose,
 * charges from card processors (and their deposits), the largest payees, and money in and out
 * by month. Every item carries `lines`, the file's own line numbers it came from.
 */
export function analyseStatement(read) {
  const rows = read.rows;
  const out = rows.filter((r) => r.cents < 0 && !r.transfer);

  // recurring: one payee at a regular interval, 2 or more times; fuel is bought, not billed
  const recurring = [];
  for (const p of byPayee(out)) {
    if (p.rows.length < 2 || p.fuel) continue;
    // one charge billed twice (the same amount, five days apart or less) is one in the series: the second is the error, not a
    // break in the bill's cycle
    const once = p.rows.filter((r, i) => !p.rows.some((x, j) => j < i && x.cents === r.cents && Math.abs(dayOf(x.date) - dayOf(r.date)) <= 5 && x.date !== r.date));
    const occ = occurrences(once.length >= 2 ? once : p.rows);
    const whole = occ.length >= 2 && closeEnough(occ, p.payroll || p.usage) ? cadenceOf(occ) : null;
    if (whole) { recurring.push(seriesFrom(p, occ, whole)); continue; }
    // a subscription hiding among one payee's other charges: the same amount, to the cent band
    const groups = [];
    for (const r of [...p.rows].sort((a, b) => a.cents - b.cents)) {
      const g = groups[groups.length - 1];
      if (g && Math.abs(-r.cents - -g[0].cents) <= Math.max(50, Math.round(0.01 * -g[0].cents))) g.push(r);
      else groups.push([r]);
    }
    const got = [];
    // a payee bought from often at amounts that vary (a supply house, 50 orders a year) hides no bill in a few
    // near-equal orders: there, only the same amount to the cent, 4 times or more, is a subscription
    const busy = !p.payroll && !p.usage && p.rows.length >= 10 && groups.length >= p.rows.length / 3;
    for (const g of groups) {
      if (g.length < 3) continue;
      if (busy && (g.length < 4 || g.some((r) => r.cents !== g[0].cents))) continue;
      const o = occurrences(g);
      const c = o.length >= 3 ? cadenceOf(o) : null;
      if (c) got.push({ o, c });
    }
    // two or three amounts that take turns, one charge a month (workers' comp billed on payroll, a lead plan sized by
    // season), are one bill whose amount moves: one series at its last amount, never one that "stopped"
    // So is a premium that moves with the crew (six amounts in a year), as long as most of its amounts come again
    const all = occurrences(p.rows);
    const perMonth = new Set(all.map((o) => o.date.slice(0, 7))).size === all.length;
    const turns = groups.filter((g) => g.length >= 2);
    const shared = turns.reduce((s, g) => s + g.length, 0);
    const uc = perMonth && all.length >= 4 && turns.length >= 2 && shared >= p.rows.length * 0.6 ? cadenceOf(all) : null;
    if (uc) recurring.push(seriesFrom({ ...p, usage: true }, all, uc));
    else for (const x of got) recurring.push(seriesFrom(p, x.o, x.c));
  }
  recurring.sort((a, b) => b.perMonthCents - a.perMonthCents);
  const rose = recurring.filter((s) => s.rose).map((s) => ({ payee: s.payee, key: s.key, every: s.every, factor: s.factor, ...s.rose }))
    .sort((a, b) => b.perMonthCents - a.perMonthCents);

  // card processors: their fee lines (the card fees), what else was paid to them, each named
  // (payroll, a loan, equipment, other), and what they deposited
  const procs = new Map();
  for (const r of rows) {
    if (!r.processor || r.transfer) continue;
    const p = procs.get(r.processor) || { name: r.processor, outCents: 0, inCents: 0, outLines: [], inLines: [], others: {} };
    if (r.cardFee) {
      p.outCents += -r.cents; p.outLines.push(r.line);
      if (r.cardPlan) { p.planCents = (p.planCents ?? 0) - r.cents; (p.planLines ??= []).push(r.line); }
    }
    else if (r.cents < 0 && r.processorLine) {
      const o = (p.others[r.processorLine] ??= { cents: 0, lines: [] });
      o.cents += -r.cents;
      o.lines.push(r.line);
    } else if (r.cents > 0) { p.inCents += r.cents; p.inLines.push(r.line); }
    procs.set(r.processor, p);
  }
  const processors = [...procs.values()].filter((p) => p.outCents || p.inCents || Object.keys(p.others).length)
    .sort((a, b) => b.outCents - a.outCents || b.inCents - a.inCents);
  const feeOut = processors.reduce((a, p) => a + p.outCents, 0);
  const others = {};
  for (const p of processors) for (const [k, o] of Object.entries(p.others)) others[k] = (others[k] ?? 0) + o.cents;
  const cardFees = {
    processors, outCents: feeOut, inCents: processors.reduce((a, p) => a + p.inCents, 0),
    perMonthCents: Math.round(feeOut / read.months),
    lines: processors.flatMap((p) => p.outLines),
    // of the fee lines, a processor's plan (billed whatever is sold) and the per-sale fees
    planCents: processors.reduce((a, p) => a + (p.planCents ?? 0), 0),
    planLines: processors.flatMap((p) => p.planLines ?? []),
    saleCents: processors.reduce((a, p) => a + p.outCents - (p.planCents ?? 0), 0),
    salePerMonthCents: Math.round(processors.reduce((a, p) => a + p.outCents - (p.planCents ?? 0), 0) / read.months),
    saleLines: processors.flatMap((p) => p.outLines.filter((l) => !(p.planLines ?? []).includes(l))),
    // processors that deposited here and pay out net (PAYS_OUT_NET): their per-sale fee is real and
    // is on their own statement, never a line on this one
    paysOutNet: processors.filter((p) => p.inCents > 0 && PAYS_OUT_NET.has(p.name)).map((p) => p.name),
    // paid to a processor and not a fee: { payroll, financing, equipment, other } in cents
    others,
  };

  // the largest payees: money out, transfers between the owner's own accounts kept apart
  const allOut = out.reduce((a, r) => a - r.cents, 0);
  const payees = byPayee(out).map((p) => ({
    payee: p.payee, key: p.key, cents: p.rows.reduce((a, r) => a - r.cents, 0), count: p.rows.length,
    share: 0, lines: p.rows.map((r) => r.line), payroll: p.payroll,
  })).sort((a, b) => b.cents - a.cents);
  for (const p of payees) p.share = allOut ? p.cents / allOut : 0;
  const transfers = rows.filter((r) => r.transfer);

  // money in and out by month. Money moved between the owner's own accounts (to savings, a card bill
  // paid from checking) is neither: it is kept apart here as on every other figure, so a month never
  // looks short because he moved $1,000 to savings.
  const months = new Map();
  for (const r of rows) {
    const k = r.date.slice(0, 7);
    const m = months.get(k) || { month: k, inCents: 0, outCents: 0, count: 0, lines: [], movedCents: 0 };
    if (r.transfer && !r.cardBill) m.movedCents += r.cents;
    else if (r.cents > 0) m.inCents += r.cents; else m.outCents += -r.cents;
    m.count++;
    m.lines.push(r.line);
    months.set(k, m);
  }
  const byMonth = [...months.values()].sort((a, b) => (a.month < b.month ? -1 : 1)).map((m) => ({ ...m, netCents: m.inCents - m.outCents }));

  const recurringCents = recurring.reduce((a, s) => a + s.perMonthCents, 0);
  return {
    recurring, rose, cardFees, payees: payees.slice(0, 10), byMonth,
    transfers: { cents: transfers.reduce((a, r) => a + Math.abs(r.cents), 0), count: transfers.length, lines: transfers.map((r) => r.line) },
    totals: {
      rows: rows.length, inCents: rows.filter((r) => r.cents > 0).reduce((a, r) => a + r.cents, 0),
      outCents: rows.filter((r) => r.cents < 0).reduce((a, r) => a - r.cents, 0),
      payeeOutCents: allOut,
      recurringPerMonthCents: recurringCents,
      recurringPayrollPerMonthCents: recurring.filter((s) => s.payroll).reduce((a, s) => a + s.perMonthCents, 0),
      rosePerMonthCents: rose.reduce((a, s) => a + s.perMonthCents, 0),
    },
  };
}

// ---------------------------------------------------------- an invoicing export --
// Any invoicing software's CSV of invoices or jobs, found by what its columns mean, as a bank
// statement is: the day it was issued or done, what it was for, and what it came to. The job or
// service column is taken before the customer's, so a job's price can be read and a customer's name
// is left behind whenever the file names the job.
const INV_DATE = ["invoicedate", "dateissued", "issueddate", "issuedate", "issuedon", "issued", "date", "transactiondate", "txndate",
  "servicedate", "jobdate", "completeddate", "datecompleted", "completedon", "completedat", "completed", "closeddate",
  "createddate", "createdat", "created", "salesdate", "saledate", "scheduled", "scheduleddate", "scheduledstart", "scheduledfor",
  "startdate", "appointmentdate", "appointment", "visitdate", "workdate"];
const INV_JOB = ["jobtype", "job", "jobdescription", "jobname", "jobtitle", "service", "services", "servicename", "servicetype",
  "taskdescription", "workdescription", "tasks", "task", "workperformed", "worktype",
  "item", "items", "itemname", "productservice", "productorservice", "lineitem", "lineitems", "lineitemname", "description",
  "memodescription", "memo", "subject", "title", "invoicetitle", "summary", "worktype"];
const INV_CUSTOMER = ["customer", "customername", "customerfullname", "client", "clientname", "name", "billto", "billingname", "displayname"];
const INV_AMOUNT = ["total", "invoicetotal", "totalamount", "amount", "jobtotal", "totalprice", "grandtotal", "amountrequested", "requestedamount",
  "invoiceamount", "subtotal", "netamount", "lineitemtotal", "linetotal", "totalusd", "amountusd", "salesprice", "price",
  // a point-of-sale export (Square, Clover): what was sold, and what was collected
  "grosssales", "netsales", "nettotal", "totalcollected", "collected", "netcollected"];
const INV_STATUS = ["status", "invoicestatus", "jobstatus", "paymentstatus", "state"];
const INV_TYPE = ["transactiontype", "type", "txntype", "documenttype"];
const INVOICE_NAMES = { date: INV_DATE, description: [...INV_JOB, ...INV_CUSTOMER], amount: INV_AMOUNT, debit: [], credit: [], indicator: [], anyText: false };
/** A person's name, as invoicing software writes one: "Nguyen, Robert", "Robert Nguyen", "Robert J. Nguyen". */
const PERSONS = /^(?:[A-Z][a-z'’-]+, [A-Z][a-z'’-]+(?: [A-Z]\.?)?|[A-Z][a-z'’-]+(?: [A-Z]\.)? [A-Z][a-z'’-]+(?:-[A-Z][a-z'’-]+)?|[A-Z][a-z'’-]+(?: [A-Z][a-z'’-]+)? - \d+ .+)$/;
/** Text columns that can say what a row is when its job column is blank. */
const ALT_TEXT = /^(?:summary|jobsummary|memo|notes?|description|itemdescription|servicedescription|reason|title|lineitem|item|service|details)$/;
/** An invoice that never billed anyone: left out. */
const UNBILLED = /^(?:void(?:ed)?|draft|deleted|cancell?ed|canceled|archived|declined|estimate|quote)$/i;
/** An invoice billed and then written off: the work was done and never paid, so it is read as billed and given back. */
const WRITTEN_OFF_STATUS = /^(?:bad debt|written off|write ?off|uncollect[ai]ble)$/i;
/** The description of the line that gives a written-off invoice back, in the kept copy as in the read. */
export const WRITTEN_OFF = "Written off as bad debt: ";
/** The description of the line that gives a discount back. */
export const DISCOUNT = "Discount given: ";
/** In a file that mixes kinds of entry (QuickBooks's transaction lists), the ones that are sales. */
const SALE_TYPE = /^(?:invoice|sales ?receipt)$/i;
const NO_INVOICES = "No date, job or customer, and amount columns were found. Is this your invoicing software's export of invoices or jobs, as CSV?";

/** A header row that names invoices, customers, clients or jobs, and no bank's own columns. */
export function looksLikeInvoices(text) {
  const head = /^(?:invoice|customer|client|job|workorder|ticket)/;
  const bankOnly = /^(?:runningbal\w*|debits?|credits?|withdrawals?\w*|deposits?\w*|checkorslip\w*|postingdate|posteddate|accountnumber|cardno|membernumber|creditdebitindicator)$/;
  for (const r of parseCsv(text).slice(0, 40)) {
    const n = r.cells.map(norm);
    if (r.cells.some((c) => parseDate(c) || parseCents(c) != null)) continue;
    if (n.some((c) => head.test(c)) && !n.some((c) => bankOnly.test(c))) return true;
  }
  return false;
}

/**
 * Read an invoicing export. Returns { rows: [{ line, date, description, cents }], columns,
 * descriptionKind ("job" or "customer"), skipped, notes, left, first, last, days, months } or throws
 * an Error whose message is a sentence for the owner. Each row is one invoice (or one line of one),
 * its description masked as a bank statement's is. Void, draft and declined invoices are left out,
 * and in a file that mixes payments with invoices, only invoices and sales receipts are read.
 */
export function readInvoices(text) {
  const records = parseCsv(text);
  if (!records.length) throw new Error("The file is empty.");
  const found = headerAt(records, INVOICE_NAMES);
  if (!found || found.cols.description < 0 || found.cols.amount < 0) {
    // say which columns were found and which were not, in the header row that looks most like one
    const rows = records.slice(0, 40).map((r) => r.cells.map(norm));
    const best = rows.reduce((m, h) => { const n = h.filter((x) => INV_DATE.includes(x) || INV_JOB.includes(x) || INV_CUSTOMER.includes(x) || INV_AMOUNT.includes(x)).length; return n > m.n ? { n, h } : m; }, { n: 0, h: [] }).h;
    const has = { date: best.some((x) => INV_DATE.includes(x) || /date/.test(x)), job: best.some((x) => INV_JOB.includes(x) || INV_CUSTOMER.includes(x)), amount: best.some((x) => INV_AMOUNT.includes(x)) };
    const missing = Object.entries({ "a date": has.date, "a job or customer": has.job, "an amount": has.amount }).filter(([, v]) => !v).map(([k]) => k);
    throw new Error(missing.length && best.length ? `${NO_INVOICES} The header row found has no column for ${missing.join(" or ")}. A report grouped by customer (QuickBooks "Sales by Customer Detail") keeps the customer only on its group rows: export the invoice list, one row per invoice, instead.` : `${NO_INVOICES} A report grouped by customer (QuickBooks "Sales by Customer Detail") keeps the customer only on its group rows: export the invoice list, one row per invoice, instead.`);
  }
  const { cols } = found;
  const names = records[found.row].cells;
  const body = records.slice(found.row + 1);
  const used = new Set([cols.date, cols.description, cols.amount]);
  const status = first(INV_STATUS, names, used);
  if (status >= 0) used.add(status);
  const typeCol = first(INV_TYPE, names, used);
  const typed = typeCol >= 0 && body.some((r) => SALE_TYPE.test(String(r.cells[typeCol] ?? "").trim()));
  if (typed) used.add(typeCol);
  // a job column that differs on nearly every row ("Walker - 1655 Warren Pkwy") names the customer and the place,
  // not the work: another job column whose values repeat is the job
  const distinctShare = (j) => { const v = body.slice(0, 300).map((r) => String(r.cells[j] ?? "").trim()).filter(Boolean); return v.length ? new Set(v).size / v.length : 1; };
  if (body.length >= 20 && !INV_CUSTOMER.includes(norm(names[cols.description])) && distinctShare(cols.description) > 0.8) {
    const better = names.map((h, i) => i).filter((i) => i !== cols.description && !used.has(i) && INV_JOB.includes(norm(names[i])) && distinctShare(i) <= 0.5);
    if (better.length) { used.delete(cols.description); cols.description = better[0]; used.add(cols.description); }
  }
  // a row whose job column is blank (a credit given back) often says what it is in another text column
  const alt = names.map((h, i) => (i !== cols.description && !used.has(i) && (ALT_TEXT.test(norm(h)) || INV_JOB.includes(norm(h))) ? i : -1)).filter((i) => i >= 0);
  let descriptionKind = INV_CUSTOMER.includes(norm(names[cols.description])) ? "customer" : "job";
  const raw = [];
  let unbilled = 0, notSales = 0, writtenOff = 0, writtenOffCents = 0;
  // the invoice number, when the file has one: a file of invoice lines repeats it on every line of an invoice
  const numCol = names.findIndex((h, i) => !used.has(i) && /^(?:invoice|invoicenumber|invoiceno|invoicenum|invoiceid|invoice#|num|number|no|docnumber|refnumber)$/.test(norm(h)));
  // a file with a subtotal and a tax column: prices are what was charged before sales tax, as they are quoted
  const subCol = names.findIndex((h, i) => i !== cols.amount && /^(?:subtotal|subtotalamount|amountbeforetax|pretaxtotal|pretaxamount)$/.test(norm(h)));
  const taxCol = names.findIndex((h) => /^(?:tax|taxamount|salestax|totaltax|taxtotal)$/.test(norm(h)));
  // a discount column: what was given off the price, read beside the price as a line given back
  const discCol = names.findIndex((h, i) => i !== cols.amount && /^(?:discount|discounts|discountamount|discounttotal)$/.test(norm(h)));
  // the price is the subtotal before tax; with a discount, the subtotal before it and the discount given back
  const amountCol = subCol >= 0 && taxCol >= 0 ? subCol : cols.amount;
  // a total with the tax in it has the tax taken off; a column that is before tax already (gross or net sales) does not
  const lessTax = subCol < 0 && taxCol >= 0 && !/^(?:grosssales|netsales|subtotal|pretaxtotal|salesprice|price)$/.test(norm(names[cols.amount] ?? ""));
  for (const r of body) {
    const date = parseDate(r.cells[cols.date]);
    if (!date) continue;
    if (status >= 0 && UNBILLED.test(String(r.cells[status] ?? "").trim())) { unbilled++; continue; }
    if (typed && !SALE_TYPE.test(String(r.cells[typeCol] ?? "").trim())) { notSales++; continue; }
    let cents = parseCents(r.cells[amountCol]);
    if (cents == null || cents === 0) continue;
    // a total that carries its tax, with no subtotal column: the price is the total less the tax
    if (lessTax) cents -= Math.abs(parseCents(r.cells[taxCol]) ?? 0);
    const discount = discCol >= 0 ? Math.abs(parseCents(r.cells[discCol]) ?? 0) : 0;
    const text = (i) => String(r.cells[i] ?? "").replace(/\s+/g, " ").trim();
    const description = maskDigits(text(cols.description) || (alt.map(text).find(Boolean) ?? "")) || "No description";
    raw.push({ line: r.line, date, description, cents, num: numCol >= 0 ? String(r.cells[numCol] ?? "").trim() : "" });
    // with a subtotal, a discount is given back on its own line; a total is already net of it
    if (discount && cents > 0 && subCol >= 0) raw.push({ line: r.line, date, description: `${DISCOUNT}${description}`, cents: -discount, num: raw[raw.length - 1].num });
    if (status >= 0 && cents > 0 && WRITTEN_OFF_STATUS.test(String(r.cells[status] ?? "").trim())) {
      raw.push({ line: r.line, date, description: `${WRITTEN_OFF}${description}`, cents: -cents, writtenOff: true });
      writtenOff++; writtenOffCents += cents;
    }
  }
  if (!raw.length) throw new Error("The file has date and amount columns, but no invoice with both.");
  // lines of invoices, by the invoice number: one row per invoice, its job the biggest line's, its amount the lines'
  // sum, or the invoice total once when every line repeats it
  let grouped = null;
  const sales = raw.filter((r) => r.cents > 0 && !r.writtenOff && r.num);
  const seen = sales.reduce((m, r) => m.set(r.num, (m.get(r.num) ?? 0) + 1), new Map());
  // a tenth or more of the lines share their invoice number with another line: a file of invoice lines
  if (sales.length >= 10 && sales.filter((r) => seen.get(r.num) > 1).length >= sales.length * 0.1) {
    const by = new Map();
    for (const r of raw) {
      if (!r.num || r.writtenOff) { by.set(`line ${r.line}`, [r]); continue; }
      if (!by.has(r.num)) by.set(r.num, []);
      by.get(r.num).push(r);
    }
    const out = [];
    // a sales-tax line is the state's money, not the job's price: prices are read before tax, as quoted
    const TAX_LINE = /^(?:SALES TAX|TAX|STATE TAX|CITY TAX|COUNTY TAX)\b|\bSALES TAX\b/i;
    let taxLines = 0;
    for (const all of by.values()) {
      const rows = all.length > 1 && all.some((x) => !TAX_LINE.test(x.description)) ? all.filter((x) => !TAX_LINE.test(x.description)) : all;
      taxLines += all.length - rows.length;
      const same = rows.length > 1 && rows.every((x) => x.cents === rows[0].cents);
      const cents = same ? rows[0].cents : rows.reduce((s, x) => s + x.cents, 0);
      const main = rows.reduce((m, x) => (Math.abs(x.cents) > Math.abs(m.cents) ? x : m), rows[0]);
      out.push({ line: rows[0].line, date: rows[0].date, description: main.description, cents, lines: rows.map((x) => x.line) });
    }
    grouped = { lines: raw.length, invoices: out.length, taxLines, repeated: [...by.values()].filter((rows) => rows.length > 1 && rows.every((x) => x.cents === rows[0].cents)).length };
    raw.splice(0, raw.length, ...out.filter((r) => r.cents !== 0));
  }
  // the copy rewrite() keeps of a file whose only description was the customer's name: no name, and read so
  if (raw.every((r) => r.description === NAME_NOT_KEPT || r.description === `${WRITTEN_OFF}${NAME_NOT_KEPT}`)) descriptionKind = "customer";
  // a description column that holds people's names ("Nguyen, Robert", "Linda Torres") is a customer column, whatever
  // its header says: read so, and never kept
  if (descriptionKind === "job" && raw.length >= 10 && raw.filter((r) => PERSONS.test(r.description)).length / raw.length > 0.5) descriptionKind = "customer";
  for (const r of raw) if (r.description.startsWith(WRITTEN_OFF)) r.writtenOff = true;
  const rows = raw.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));
  const label = (i) => (i < 0 ? null : names[i] || `column ${i + 1}`);
  const width = Math.max(names.length, ...body.slice(0, 50).map((r) => r.cells.length));
  const skipped = [];
  for (let i = 0; i < width; i++) if (!used.has(i) && names[i]) skipped.push(label(i));
  const notes = [];
  if (unbilled) notes.push(`${unbilled} void, draft or declined ${unbilled === 1 ? "invoice is" : "invoices are"} left out.`);
  if (grouped) notes.push(`${grouped.lines} lines were grouped into ${grouped.invoices} invoices by the ${names[numCol]} column${grouped.repeated ? ", each invoice's total read once where every line repeats it" : ", each invoice's lines added up"}${grouped.taxLines ? `; ${grouped.taxLines} sales-tax lines are left out, so prices are before tax, as quoted (money in at the bank includes the tax)` : ""}.`);
  if (amountCol !== cols.amount) notes.push(`Amounts are before sales tax (the ${names[amountCol]} column), as prices are quoted; money in at the bank includes the tax.`);
  if (writtenOff) notes.push(`${writtenOff} ${writtenOff === 1 ? "invoice was" : "invoices were"} written off as bad debt (${(writtenOffCents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })}): each is read as billed, then given back.`);
  if (notSales) notes.push(`${notSales} ${notSales === 1 ? "entry that is" : "entries that are"} not an invoice or a sales receipt (a payment, a credit) ${notSales === 1 ? "is" : "are"} left out.`);
  const firstDate = rows[0].date, lastDate = rows[rows.length - 1].date;
  const days = dayOf(lastDate) - dayOf(firstDate) + 1;
  return {
    rows,
    columns: { date: label(cols.date), description: label(cols.description), amount: label(cols.amount), status: label(status), type: typed ? label(typeCol) : null },
    descriptionKind, skipped, notes, left: unbilled + notSales,
    first: firstDate, last: lastDate, days, months: days / MONTH_DAYS,
  };
}

/** A job's name as invoices group by it: case, spacing and masked numbers set aside. */
/** A size in a job's name ("38 sq", "120 lf", "6 pallets"): the job is priced by it, and the size is not the job. */
export const SIZE = /\b(\d+(?:\.\d+)?)\s*(SQ|SQS|SQUARES?|LF|LIN(?:EAR)?\s*FT|SQ\s*FT|SQFT|SF|FT|FEET|PALLETS?|YDS?|YARDS?|CU\s*YDS?|TONS?|GAL|GALLONS?|ACRES?|KW|AMPS?|PANELS?|ZONES?|HEADS?|WINDOWS?|ROOMS?|TONS?)\b/i;
export const sizeOf = (d) => { const m = String(d ?? "").match(SIZE); return m ? { n: Number(m[1]), unit: m[2].toUpperCase().replace(/\s+/g, " ") } : null; };
/**
 * A job with a usual price: its most common price on over a third of its bills, under half its prices one-offs, and
 * the highest no more than 2.5 times the lowest. Without one (quoted per house, priced by size) no raise is sized on it.
 */
export function usualPrice(prices) {
  if (new Set(prices).size < 3) return true;
  const counts = [...prices.reduce((m, p) => m.set(p, (m.get(p) ?? 0) + 1), new Map()).values()];
  return !(Math.max(...counts) / prices.length <= 1 / 3 || counts.filter((k) => k === 1).length / prices.length > 0.5 || Math.max(...prices) > 2.5 * Math.min(...prices));
}
/** The usual prices of some bills: each price on a tenth of them or more, lowest first. */
function usualPrices(rows) {
  const n = new Map();
  for (const r of rows) n.set(r.cents, (n.get(r.cents) ?? 0) + 1);
  return [...n].filter(([, k]) => k >= Math.max(2, rows.length * 0.1)).map(([c]) => c).sort((a, b) => a - b);
}
/**
 * A raise on one job's bills, sorted oldest first: the first month after which each usual price (minTiers or more)
 * is replaced by a higher one, with few later bills at an old price and few earlier ones at a new price. Or null.
 */
export function tierChange(rows, minTiers = 1) {
  const months = [...new Set(rows.map((r) => r.date.slice(0, 7)))].sort();
  // the cleanest split: the month with the fewest bills on the wrong side of it
  let best = null;
  for (const mo of months.slice(2, -1)) {
    const i = rows.findIndex((r) => r.date.slice(0, 7) >= mo);
    const before = rows.slice(0, i), after = rows.slice(i);
    if (before.length < 10 || after.length < 10) continue;
    const B = usualPrices(before), A = usualPrices(after);
    if (B.length < minTiers || A.length !== B.length) continue;
    if (!A.every((a, k) => a > B[k] * 1.02 && a < B[k] * 1.5)) continue;
    const old = after.filter((r) => B.includes(r.cents)).length, early = before.filter((r) => A.includes(r.cents)).length;
    if (old > after.length * 0.25 || early > before.length * 0.1) continue;
    const mid = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const cross = old / after.length + early / before.length;
    if (!best || cross < best.cross) best = { cross, i, B, A, p1: mid(before.map((r) => r.cents)), p2: mid(after.map((r) => r.cents)), since: after[0].date };
  }
  if (!best) return null;
  const { cross, ...step } = best;
  return step;
}
export const jobKey = (d) => String(d ?? "").toUpperCase().replace(new RegExp(SIZE.source, "gi"), " ").replace(/\*{4}\d{4}/g, " ").replace(/[^A-Z0-9&/+ ]+/g, " ")
  // "Weekly Pool Service - Nov 2025" is one job billed each month: the month and the year are the period, not the job
  .replace(/\b(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC|JANUARY|FEBRUARY|MARCH|APRIL|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\s+(?:19|20)\d{2}\b/g, " ")
  .replace(/\b(?:19|20)\d{2}\b(?=\s*$)/g, " ")
  .replace(/\s+/g, " ").trim();
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/**
 * What the invoices show: how many, what they came to, by month, and, when the file names the
 * job, each job's count, what it came to and the middle price paid (half paid more, half less).
 * Credits (amounts below zero) are kept apart. Every item carries the file's own line numbers.
 */
export function analyseInvoices(read) {
  const sold = read.rows.filter((r) => r.cents > 0);
  const credits = read.rows.filter((r) => r.cents < 0);
  const totalCents = sold.reduce((a, r) => a + r.cents, 0);
  const jobs = [];
  if (read.descriptionKind === "job") {
    const m = new Map();
    for (const r of sold) {
      const k = jobKey(r.description) || "NO DESCRIPTION";
      if (!m.has(k)) m.set(k, { key: k, name: r.description.slice(0, 60), rows: [] });
      m.get(k).rows.push(r);
    }
    for (const j of m.values()) {
      const cents = j.rows.reduce((a, r) => a + r.cents, 0);
      // priced by size when most of its names carry one; its name then drops the size, and its rate is per unit
      const sizes = j.rows.map((r) => sizeOf(r.description)).filter(Boolean);
      const sized = sizes.length >= j.rows.length / 2;
      const perUnit = sized ? median(j.rows.map((r) => { const s = sizeOf(r.description); return s && s.n ? r.cents / s.n : null; }).filter((x) => x != null)) : null;
      // the name drops the size only when the sizes differ ("Roof replacement - 38 sq" of 20 to 40 sq); one size names it
      const many = new Set(sizes.map((x) => x.n)).size > 1;
      const bare = j.name.replace(SIZE, " ").replace(/\s+/g, " ").replace(/\s*-\s*$/, "").replace(/^\s*-\s*/, "").trim();
      jobs.push({ key: j.key, name: sized && many ? `${bare} (priced by size)` : j.name, count: j.rows.length, cents, medianCents: median(j.rows.map((r) => r.cents)),
        perMonth: j.rows.length / read.months, lines: j.rows.map((r) => r.line),
        sized: sized ? { unit: sizes[0].unit, perUnitCents: Math.round(perUnit) } : null, usual: usualPrice(j.rows.map((r) => r.cents)) });
    }
    jobs.sort((a, b) => b.cents - a.cents || b.count - a.count);
  }
  const months = new Map();
  for (const r of sold) {
    const k = r.date.slice(0, 7);
    const x = months.get(k) || { month: k, count: 0, cents: 0, lines: [] };
    x.count++; x.cents += r.cents; x.lines.push(r.line);
    months.set(k, x);
  }
  return {
    count: sold.length, totalCents, perMonthCount: sold.length / read.months, perMonthCents: Math.round(totalCents / read.months),
    jobs, byMonth: [...months.values()].sort((a, b) => (a.month < b.month ? -1 : 1)),
    credits: { count: credits.length, cents: credits.reduce((a, r) => a - r.cents, 0), lines: credits.map((r) => r.line) },
  };
}

// ------------------------------------------------------- what may be uploaded --
const csvCell = (v) => (/[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const dollars = (c) => `${c < 0 ? "-" : ""}${(Math.abs(c) / 100).toFixed(2)}`;

/** What the kept copy says in place of a customer's name, when the customer column was the only description. */
export const NAME_NOT_KEPT = "Invoice (customer name not kept)";

/** The header of the one form a statement is uploaded in, word for word. */
export const REWRITE_HEADER = ["Date", "Description", "Amount"];

/**
 * The only form of a bank statement, or of an invoicing export (readInvoices), that leaves the
 * browser, and only after payment: exactly three columns, Date,Description,Amount. The date as
 * YYYY-MM-DD, the description with every long number masked to its last 4 (maskDigits), and the
 * amount in dollars and cents: on a statement money out below zero, on invoices what each came to.
 * A file that came with debit and credit columns is written the same way (credit less debit, which
 * is what each row already holds). No other column, account numbers and customer columns included: when the
 * invoices' only description was the customer column, each row says NAME_NOT_KEPT instead.
 */
export function rewrite(read) {
  const lines = [REWRITE_HEADER.join(",")];
  // invoices whose description was the customer column keep no name: the copy says so in its place
  const named = read.descriptionKind === "customer";
  for (const r of read.rows) lines.push([r.date, named ? `${r.writtenOff ? WRITTEN_OFF : ""}${NAME_NOT_KEPT}` : maskDigits(r.description), dollars(r.cents)].map(csvCell).join(","));
  return `${lines.join("\n")}\n`;
}
