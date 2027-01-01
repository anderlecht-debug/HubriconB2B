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
 *   rewrite(read)             -> the CSV that may be uploaded
 *   payeeOf(description)      -> { key, name }: a payee from a bank's description
 *
 * Amounts are whole cents internally; money out is below zero.
 */

// ------------------------------------------------------------------------- CSV --
const DELIMS = [",", "\t", ";", "|"];

/** Count a delimiter outside quotes on one line. A quote opens a quoted part only as the first thing in a cell: 6" is six inches. */
function countOutside(line, d) {
  let q = false, first = true, n = 0;
  for (const ch of line) { if (ch === '"' && (q || first)) { q = !q; first = false; } else if (ch === d && !q) { n++; first = true; } else if (ch !== " ") first = false; }
  return n;
}

function detectDelimiter(text) {
  const sample = [];
  for (let at = 0; at <= text.length && sample.length < 30;) { const to = text.indexOf("\n", at), l = text.slice(at, to < 0 ? text.length : to); if (l.trim()) sample.push(l); at = to < 0 ? text.length + 1 : to + 1; }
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
 * quote or a line break; a quote anywhere else is a mark like any other, an inch or a ditto), CRLF, LF or CR, a byte-order mark, cells trimmed. `line` is the
 * 1-based line of the file the record starts on. `delimiter` fixes the separator (the server
 * reads its own rewrite with ","); by default it is found from the file.
 */
export function parseCsv(text, delimiter = null) {
  const said = String(text ?? "");
  // each importer in turn asks for the rows of the same file: they are worked out once and forgotten as soon as this
  // turn's work is done, so no business's file is ever kept
  if (last && last.delimiter === delimiter && last.text === said) return [...last.rows];
  const rows = csvRows(said, delimiter);
  if (said.length > 100_000) { if (!last) queueMicrotask(() => { last = null; }); last = { text: said, delimiter, rows }; }
  return last ? [...rows] : rows;
}
let last = null;

const QUOTE = 34, LF = 10, TAB = 9, CELL_MOST = 40_000;   // Excel's own most in one cell is 32,767
/**
 * The quoted part that opens at i, the first thing in its cell: { said, end } or null, where the quote is only a mark. It is one where a closing quote
 * ends the cell. Lines copied out of a spreadsheet hold inches, dittos and "Blue" as they stand, and none of those may take the lines after it along.
 */
function quotedAt(text, i, d) {
  const next = text.charCodeAt(i + 1);
  if (d === TAB && (next === TAB || next === LF || i + 1 >= text.length)) return null;   // a ditto
  let said = "", from = i + 1, at;
  for (;;) {
    at = text.indexOf('"', from);
    if (at < 0 || at - i > CELL_MOST) return null;   // never closed
    said += text.slice(from, at);
    if (text.charCodeAt(at + 1) !== QUOTE) break;
    said += '"'; from = at + 2;
  }
  let to = at + 1; while (text.charCodeAt(to) === 32) to++;
  const ends = to >= text.length || text.charCodeAt(to) === d || text.charCodeAt(to) === LF, lines = said.includes("\n"), parts = said.includes(String.fromCharCode(d));
  if (ends ? d === TAB && lines && parts : lines || !parts) return null;
  return { said, end: at + 1 };
}
/** The rows, found by jumping from one separator to the next: a cell is cut out whole, never built a letter at a time. */
function csvRows(text, delimiter) {
  const clean = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n"), size = clean.length;
  const d = (delimiter ?? detectDelimiter(clean)).charCodeAt(0);
  const out = [];
  let row = [], cur = "", from = 0, line = 1, start = 1, holds = false, looked = false;   // looked: this cell's one chance to be a quoted one is past
  const push = (to) => { looked = false; const c = (cur ? cur + clean.slice(from, to) : clean.slice(from, to)).trim(); cur = ""; if (c) holds = true; row.push(c); };
  const end = () => { if (holds) out.push({ line: start, cells: row }); row = []; holds = false; };
  for (let i = 0; i < size; i++) {
    const ch = clean.charCodeAt(i);
    if (ch === QUOTE) {
      if (looked || (looked = Boolean(clean.slice(from, i).trim()))) continue;
      looked = true;
      const q = quotedAt(clean, i, d); if (!q) continue;
      for (let n = q.said.indexOf("\n"); n >= 0; n = q.said.indexOf("\n", n + 1)) line++;
      cur = q.said; from = q.end; i = q.end - 1;
    } else if (ch === d) { push(i); from = i + 1; }
    else if (ch === LF) { push(i); end(); from = i + 1; line++; start = line; }
  }
  push(size);
  end();
  return out;
}

// ---------------------------------------------------------------- values --
/** '1,234.56', '$1,234.56', '-$45.20', '$-45.20', '(45.20)', '45.20-', '45.20 DR', '45.20 CR' -> cents; else null. */
export function parseCents(value) {
  const n = parseDollars(value);
  return n == null || !Number.isFinite(Math.round(n * 100)) ? null : n < 0 ? -Math.round(-n * 100) : Math.round(n * 100);
}

/** The same reading, as dollars and with nothing rounded off, for a price under a cent (0.0425). */
export function parseDollars(value) {
  // the plain figure most exports write
  if (typeof value === "string" && /^\d{1,15}(?:\.\d{1,6})?$/.test(value)) return Number(value);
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
  const n = Number(s.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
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
  if (s.length > 12) return dateOf(s);
  let d = DAYS_READ.get(s);
  if (d === undefined) { if (DAYS_READ.size >= 5000) DAYS_READ.clear(); DAYS_READ.set(s, d = dateOf(s)); }
  return d;
}
/** The days read lately, by how they were written: a file of 120,000 lines says a thousand of them over and over. */
const DAYS_READ = new Map();
function dateOf(s) {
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

/** Whether a text is a day, in either order: what tells a column of dates from the rest before its order is known. */
export const isDay = (value) => parseDate(value) != null || parseDate(String(value ?? "").trim().replace(/^(\d\d?)([/-])(\d\d?)(?=\2\d)/, "$3$2$1")) != null;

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
/** The names a bank statement's columns go by. */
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

// ------------------------------------------------------- what may be uploaded --
const csvCell = (v) => (/[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const dollars = (c) => `${c < 0 ? "-" : ""}${(Math.abs(c) / 100).toFixed(2)}`;

/** The header of the one form a statement is uploaded in, word for word. */
export const REWRITE_HEADER = ["Date", "Description", "Amount"];

/**
 * The only form of a bank statement that is uploaded: exactly three columns, Date,Description,Amount.
 * The date as YYYY-MM-DD, the description with every long number masked to its last 4 (maskDigits),
 * and the amount in dollars and cents, money out below zero. A file that came with debit and credit
 * columns is written the same way (credit less debit, which is what each row already holds). No other
 * column, account numbers included.
 */
export function rewrite(read) {
  const lines = [REWRITE_HEADER.join(",")];
  for (const r of read.rows) lines.push([r.date, maskDigits(r.description), dollars(r.cents)].map(csvCell).join(","));
  return `${lines.join("\n")}\n`;
}
