/**
 * A bank statement, read in the owner's own browser (or in Node for the tests): any US bank's
 * CSV export, whatever its columns are called and in whatever order, with or without a header.
 *
 * No dependencies, no DOM, no storage, no network. /start reads the file with File.text() and
 * hands the text here; nothing is sent anywhere. After payment the page uploads only what
 * `rewrite()` returns: exactly three columns, Date,Description,Amount (a file that came with
 * debit and credit columns is written as one signed amount), with every run of 6 or more digits
 * inside a description masked to its last 4. A column that looks like an account or card number
 * is never read and never kept. The server reads the upload back with this file and refuses any
 * other shape (lib/intake.js verifyBankStatement).
 *
 *   readStatement(text)       -> the rows: { line, date, description, cents, payee, key, ... }
 *   analyseStatement(read)    -> recurring charges, the ones that rose, card-processing charges,
 *                                the largest payees, money in and out by month; each item carries
 *                                `lines`, the file's own line numbers it came from
 *   rewrite(read)             -> the CSV that may be uploaded after payment
 *   payeeOf(description)      -> { key, name }: a payee from a bank's description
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

/** 'MM/DD/YYYY', 'M/D/YY', 'MM-DD-YYYY', 'YYYY-MM-DD', 'YYYY/MM/DD', with or without a time -> 'YYYY-MM-DD'; else null. */
export function parseDate(value) {
  const s = String(value ?? "").trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (m) return isoOf(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?:\s.*)?$/);
  if (m) return isoOf(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]);
  return null;
}

/** Days since 1970-01-01 for an ISO date. */
export const dayOf = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;

/** Every run of 6 or more digits, masked to its last 4: "1800948598" -> "****8598". */
export const maskDigits = (s) => String(s ?? "").replace(/\d{6,}/g, (run) => `****${run.slice(-4)}`);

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

/**
 * Find the header row: the first record in the top 40 that names a date column and an amount
 * (or a debit or a credit) column, with a dated row under it. null when the file has none.
 */
function headerAt(records) {
  for (let r = 0; r < Math.min(records.length, 40); r++) {
    const headers = records[r].cells;
    if (headers.filter(Boolean).length < 2) continue;
    if (headers.some((h) => parseDate(h) || parseCents(h) != null)) continue;
    const cols = columnsFrom(headers, records.slice(r + 1, r + 41));
    if (cols && cols.date >= 0 && (cols.amount >= 0 || cols.debit >= 0 || cols.credit >= 0)) {
      const below = records.slice(r + 1, r + 6);
      if (below.some((b) => parseDate(b.cells[cols.date]))) return { row: r, cols };
    }
  }
  return null;
}

function columnsFrom(headers, sample) {
  const taken = new Set();
  const skip = new Set();
  headers.forEach((h, i) => { const n = norm(h); if (ACCOUNTISH.test(n) || BALANCE_WORDS.test(n)) { skip.add(i); taken.add(i); } });
  const pick = (names, test) => {
    for (const want of names) {
      const i = headers.findIndex((h, j) => !taken.has(j) && norm(h) === want && (!test || test(j)));
      if (i >= 0) { taken.add(i); return i; }
    }
    return -1;
  };
  const date = pick(DATE_NAMES, (j) => share(sample, j, parseDate) >= 0.8);
  const dateCol = date >= 0 ? date : (() => {
    const i = headers.findIndex((h, j) => !taken.has(j) && /date/.test(norm(h)) && share(sample, j, parseDate) >= 0.8);
    if (i >= 0) taken.add(i);
    return i;
  })();
  const blank = (j) => sample.every((s) => !s.cells[j]);
  const amount = pick(AMOUNT_NAMES, (j) => blank(j) || share(sample, j, (v) => parseCents(v) != null) >= 0.6);
  const debit = amount >= 0 ? -1 : pick(DEBIT_NAMES);
  const credit = amount >= 0 ? -1 : pick(CREDIT_NAMES);
  const indicator = pick(INDICATOR_NAMES, (j) => share(sample, j, isIndicator) >= 0.8);
  // the description: the named text column with the most different values, never one that
  // is all debit/credit words, and never a column of account-like numbers
  let description = -1, bestDistinct = -1;
  for (const want of DESC_NAMES) {
    headers.forEach((h, j) => {
      if (taken.has(j) || norm(h) !== want) return;
      if (share(sample, j, isIndicator) >= 0.8 || share(sample, j, looksAccount) >= 0.8) return;
      const distinct = new Set(sample.map((s) => s.cells[j]).filter(Boolean)).size;
      if (distinct > bestDistinct) { bestDistinct = distinct; description = j; }
    });
    if (description >= 0) break;
  }
  // no column by any of those names: the text column with the most different values
  if (description < 0) {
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
  // cut at the first store number, reference, URL or code after the first word
  const cut = tokens.findIndex((t, i) => i > 0 && ((t.match(/\d/g) || []).length >= 3 || t.startsWith("#") || /[/@]/.test(t)));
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
  /CREDIT (?:CRD|CARD) (?:BILL ?)?(?:PAYMENT|PMT|AUTO ?PAY|EPAY)|(?:CREDIT )?(?:CRD|CARD) AUTO ?PAY|CREDIT CRD/.source,
  /AUTOPAY (?:PYMT|PAYMENT)|MOBILE PYMT|PAYMENT THANK YOU|THANK YOU PAYMENT|VISA PAYMENT|MASTERCARD PAYMENT|AMEX EPAYMENT/.source,
].join("|"));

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
/** Words in a description that name the cost of taking cards. */
const FEE_WORDS = /\b(?:FEES?|DISC(?:OUNT)?|MTHLY|MONTHLY|INTERCHA?N?GE?|INTERCHG|CHARGEBACK|CHGBK|ADJ|BILLING|SUBSCR\w*|STATEMENT|PCI)\b/;
const MERCHANT_FEE = /\b(?:MERCH(?:ANT)? (?:FEE|SVC|SERVICES?|BANKCARD|DISC)|BANKCARD|DISCOUNT FEE|INTERCHANGE|INTERCHG|CARD PROCESSING)\b/;
const PAYROLL = /^(?:GUSTO|ADP|PAYCHEX|PAYLOCITY|PAYCOR|RIPPLING|ONPAY|SUREPAYROLL)\b|PAYROLL/;

export function processorOf(key) {
  for (const [name, rx] of PROCESSORS) if (rx.test(key)) return name;
  return null;
}

// ----------------------------------------------------------------- reading --
/**
 * Read a bank statement. Returns { rows, columns, skipped, notes, first, last, days, months }
 * or throws an Error whose message is a sentence for the owner.
 */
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

  // which way the money went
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
      notes.push("Charges in this file are above zero, as a card statement lists them, so they are read as money out.");
    } else notes.push("Amounts below zero are read as money out.");
  } else notes.push(`Money out is read from the ${label(cols.debit) ?? "debit"} column, money in from the ${label(cols.credit) ?? "credit"} column.`);
  if (!indicatorUsed) cols.indicator = -1;

  // what was read, and every other column by its name: skipped
  const used = new Set([cols.date, cols.description, cols.amount, cols.debit, cols.credit, cols.indicator].filter((i) => i >= 0));
  const width = Math.max(names ? names.length : 0, ...body.slice(0, 50).map((r) => r.cells.length));
  const skipped = [];
  for (let i = 0; i < width; i++) if (!used.has(i) && (!names || names[i])) skipped.push(label(i));

  const rows = raw.map((x) => {
    const { key, name } = payeeOf(x.desc);
    const upper = x.desc.toUpperCase();
    const transfer = TRANSFER.test(upper);
    const processor = processorOf(key) || (MERCHANT_FEE.test(upper) ? "Merchant services" : null);
    return {
      line: x.line, date: x.date, description: maskDigits(x.desc), cents: x.cents,
      key, payee: name, transfer, processor,
      // a charge from a processor: every one, except PayPal's, which are mostly purchases paid through it
      cardFee: x.cents < 0 && !!processor && (processor !== "PayPal" || FEE_WORDS.test(upper)),
      payroll: PAYROLL.test(key),
    };
  }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));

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
    first: firstDate, last: lastDate, days, months: days / MONTH_DAYS,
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
function closeEnough(occ) {
  if (occ.length >= 3) return true;
  const [a, b] = occ.map((o) => o.cents);
  return Math.abs(a - b) <= 0.25 * Math.max(a, b);
}

function seriesFrom(payee, occ, cadence) {
  const last = occ[occ.length - 1];
  const firstO = occ[0];
  const perMonthCents = Math.round(last.cents * cadence.perMonth);
  const distinct = new Set(occ.map((o) => o.cents)).size;
  const rising = occ.every((o, i) => i === 0 || o.cents >= occ[i - 1].cents);
  let rose = null;
  const up = last.cents - firstO.cents;
  if (rising && up >= 100 && up / firstO.cents >= 0.02 && distinct <= Math.max(2, Math.ceil(occ.length / 2))) {
    let at = occ.length - 1;
    while (at > 0 && occ[at - 1].cents === last.cents) at--;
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
    payroll: payee.payroll, processor: payee.processor,
    lines: occ.flatMap((o) => o.lines), rose,
  };
}

const byPayee = (rows) => {
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.key)) m.set(r.key, { key: r.key, payee: r.payee, payroll: r.payroll, processor: r.processor, rows: [] });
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

  // recurring: one payee at a regular interval, 2 or more times
  const recurring = [];
  for (const p of byPayee(out)) {
    if (p.rows.length < 2) continue;
    const occ = occurrences(p.rows);
    const whole = occ.length >= 2 && closeEnough(occ) ? cadenceOf(occ) : null;
    if (whole) { recurring.push(seriesFrom(p, occ, whole)); continue; }
    // a subscription hiding among one payee's other charges: the same amount, to the cent band
    const groups = [];
    for (const r of [...p.rows].sort((a, b) => a.cents - b.cents)) {
      const g = groups[groups.length - 1];
      if (g && Math.abs(-r.cents - -g[0].cents) <= Math.max(50, Math.round(0.01 * -g[0].cents))) g.push(r);
      else groups.push([r]);
    }
    for (const g of groups) {
      if (g.length < 3) continue;
      const o = occurrences(g);
      const c = o.length >= 3 ? cadenceOf(o) : null;
      if (c) recurring.push(seriesFrom(p, o, c));
    }
  }
  recurring.sort((a, b) => b.perMonthCents - a.perMonthCents);
  const rose = recurring.filter((s) => s.rose).map((s) => ({ payee: s.payee, key: s.key, every: s.every, factor: s.factor, ...s.rose }))
    .sort((a, b) => b.perMonthCents - a.perMonthCents);

  // card processors: what was paid to them, and what they deposited
  const procs = new Map();
  for (const r of rows) {
    if (!r.processor || r.transfer) continue;
    const p = procs.get(r.processor) || { name: r.processor, outCents: 0, inCents: 0, outLines: [], inLines: [] };
    if (r.cardFee) { p.outCents += -r.cents; p.outLines.push(r.line); }
    else if (r.cents > 0) { p.inCents += r.cents; p.inLines.push(r.line); }
    procs.set(r.processor, p);
  }
  const processors = [...procs.values()].filter((p) => p.outCents || p.inCents).sort((a, b) => b.outCents - a.outCents || b.inCents - a.inCents);
  const feeOut = processors.reduce((a, p) => a + p.outCents, 0);
  const cardFees = {
    processors, outCents: feeOut, inCents: processors.reduce((a, p) => a + p.inCents, 0),
    perMonthCents: Math.round(feeOut / read.months),
    lines: processors.flatMap((p) => p.outLines),
  };

  // the largest payees: money out, transfers between the owner's own accounts kept apart
  const allOut = out.reduce((a, r) => a - r.cents, 0);
  const payees = byPayee(out).map((p) => ({
    payee: p.payee, key: p.key, cents: p.rows.reduce((a, r) => a - r.cents, 0), count: p.rows.length,
    share: 0, lines: p.rows.map((r) => r.line), payroll: p.payroll,
  })).sort((a, b) => b.cents - a.cents);
  for (const p of payees) p.share = allOut ? p.cents / allOut : 0;
  const transfers = rows.filter((r) => r.transfer);

  // money in and out by month
  const months = new Map();
  for (const r of rows) {
    const k = r.date.slice(0, 7);
    const m = months.get(k) || { month: k, inCents: 0, outCents: 0, count: 0, lines: [] };
    if (r.cents > 0) m.inCents += r.cents; else m.outCents += -r.cents;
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

// ------------------------------------------------------- what may be uploaded --
const csvCell = (v) => (/[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const dollars = (c) => `${c < 0 ? "-" : ""}${(Math.abs(c) / 100).toFixed(2)}`;

/** The header of the one form a statement is uploaded in, word for word. */
export const REWRITE_HEADER = ["Date", "Description", "Amount"];

/**
 * The only form of a bank statement that leaves the browser, and only after payment: exactly
 * three columns, Date,Description,Amount. The date as YYYY-MM-DD, the description with every run
 * of 6 or more digits masked to its last 4, and the amount in dollars and cents with money out
 * below zero. A file that came with debit and credit columns is written the same way (credit less
 * debit, which is what each row already holds). No other column, account numbers included.
 */
export function rewrite(read) {
  const lines = [REWRITE_HEADER.join(",")];
  for (const r of read.rows) lines.push([r.date, maskDigits(r.description), dollars(r.cents)].map(csvCell).join(","));
  return `${lines.join("\n")}\n`;
}
