/**
 * What the upload page remembers, and the line that says what happens next.
 *
 * Until 2026-10-01 the page said "All set — N files received" once and forgot:
 * reopening the link showed nothing already sent, a file that failed to parse
 * was reported only to the founder, and nobody could see what came after the
 * upload. `intakeView` is everything GET /api/intake returns beyond the company
 * and platform: each upload in plain words, a summary per card, and a status
 * line whose every date is one the code actually keeps.
 *
 * Pure apart from the database reads in `intakeView` and the store reads in
 * `settleByHand`, so the page's promises are tested here (lib/intake.test.mjs)
 * rather than discovered by a client.
 */
import { REWRITE_HEADER, holdsLongNumber, looksAccount, parseCents, parseCsv, parseDate } from "./bank.js";
import { MAX_JOBS, PRICE_LIST_HEADER } from "./start.js";

// The core set: what Issue 001 (the first full read) waits for before it
// publishes, unless 24 hours pass after the last upload first. Kept in step
// with the engine's rule for Issue 001 (operator.teardowns).
export const CORE = {
  amazon: ["business_report", "sku_economics"],
  shopify: ["shopify_orders", "shopify_products"],
};

export function coreSet(platform) {
  const p = String(platform || "amazon").toLowerCase();
  if (p === "both") return [...CORE.amazon, ...CORE.shopify];
  return CORE[p] ? [...CORE[p]] : [...CORE.amazon];
}

// The card each report type is sent on. The advertising card takes either of
// two Amazon reports.
export const cardOf = (reportType) => (String(reportType).startsWith("ppc_") ? "ppc" : String(reportType));

export const CARD_NAME = {
  business_report: "Sales & traffic by product", sku_economics: "SKU economics", ppc: "Advertising",
  fba_inventory: "FBA inventory snapshot", cogs: "Your costs", fba_reimbursements: "Reimbursements",
  fba_returns: "Customer returns", inventory_ledger: "Inventory ledger", inventory_health: "Inventory age",
  transactions: "Payments transactions", shopify_orders: "Orders", shopify_products: "Products & costs",
  shopify_inventory: "Inventory", shopify_payouts: "Payouts", meta_ads: "Meta ads",
  google_ads_campaign: "Google ads — campaigns", google_ads_search_terms: "Google ads — search terms",
  bank_statement: "Bank statement", price_list: "Your prices", invoices: "Invoices",
};

// ------------------------------------------------------ the owner-operator --
/**
 * The referee offer (29 Nov 2026): an owner-operator pays on /start with a bank
 * statement, their invoices or the prices they typed, and no store. Their client
 * row's platform is 'any' (lib/checkout.js; migration 20261129000001). No engine
 * parser reads these files: the server reads every row the moment it lands
 * (settleByHand), and the first call is prepared by hand through the inner loop
 * (docs/agents/INNER_LOOP.md). Any one file is enough to start it.
 *
 * Invoices (any invoicing software's export, rewritten in the browser by
 * lib/bank.js readInvoices and rewrite to Date,Description,Amount) are what a
 * price call is graded on: the price customers paid and how many jobs were done,
 * before the raise and after it.
 */
export const BY_HAND = { platform: "any", kinds: ["bank_statement", "price_list", "invoices"] };
export const isByHand = (reportType) => BY_HAND.kinds.includes(String(reportType));
export const isByHandPlatform = (platform) => String(platform ?? "").toLowerCase() === BY_HAND.platform;

// A statement is a small file: twelve months of a busy account's activity is a
// few hundred kilobytes once rewritten, and a year of a shop's invoices the same.
// A price list is five lines.
export const BY_HAND_MAX_BYTES = { bank_statement: 10 * 1048576, price_list: 16384, invoices: 10 * 1048576 };
export const BANK_MAX_ROWS = 100000;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const firstLine = (text) => String(text ?? "").replace(/^﻿/, "").split(/\r?\n/, 1)[0];
const refuse = (problem) => ({ ok: false, problem });

/** The words each three-column file is refused in. */
const THREE = {
  bank_statement: {
    form: "Drop your bank's CSV on this page or on the start page and it is rewritten to that form before it is sent.",
    empty: "The statement has its headings and no rows. Export your account's activity for the last 12 months and send it again.",
    many: "Export the last 12 months only and send it again.",
    again: "Drop your bank's CSV on this page again",
    what: "The statement",
  },
  invoices: {
    form: "Drop your invoicing software's CSV export on this page or on the start page and it is rewritten to that form before it is sent.",
    empty: "The invoices file has its headings and no rows. Export your invoices for the last 12 months and send it again.",
    many: "Export the last 12 months only and send it again.",
    again: "Drop your invoicing export on this page again",
    what: "The invoices file",
  },
};

/**
 * A three-column file as /start (and the upload page) send it: lib/bank.js's
 * rewrite of a bank statement or of an invoicing export, read back here.
 * Refused, with a sentence that says what to do, unless the first line is
 * exactly Date,Description,Amount and every row is a day, a description and
 * dollars and cents; a date or description holding a long number (a run of 6 or
 * more digits, or 12 or more in groups such as 4111 1111 1111 1111: an account
 * or card number not masked) is refused, and so is a Description column that
 * is mostly account-like numbers. The amount is a dollar figure, so its digits
 * are not read as a number to mask.
 * { ok: true, rows, period_start, period_end } or { ok: false, problem }.
 */
function verifyThreeColumns(text, kind) {
  const w = THREE[kind];
  if (firstLine(text) !== REWRITE_HEADER.join(",")) {
    return refuse(`This file is not in the form the upload takes: its first line must be Date,Description,Amount. ${w.form}`);
  }
  const records = parseCsv(text, ",").slice(1);
  if (!records.length) return refuse(w.empty);
  if (records.length > BANK_MAX_ROWS) return refuse(`${w.what} has more than ${BANK_MAX_ROWS.toLocaleString("en-US")} rows. ${w.many}`);
  let first = null, last = null, accountish = 0;
  for (const { line, cells } of records) {
    if (cells.length !== 3) return refuse(`Line ${line} has ${cells.length} columns. ${w.what} has exactly three: Date, Description and Amount.`);
    const [date, description, amount] = cells;
    if (holdsLongNumber(date) || holdsLongNumber(description)) {
      return refuse(`Line ${line} holds a run of 6 or more digits, or a card number in groups, which can be an account or card number. ${w.again}: every such number is masked to its last 4 before it is sent.`);
    }
    if (!ISO_DAY.test(date) || parseDate(date) !== date) return refuse(`Line ${line} has a date that is not a calendar day written YYYY-MM-DD.`);
    if (!/^-?\d+\.\d{2}$/.test(amount) || parseCents(amount) == null) return refuse(`Line ${line} has an amount that is not dollars and cents.`);
    if (description && looksAccount(description)) accountish++;
    if (!first || date < first) first = date;
    if (!last || date > last) last = date;
  }
  if (accountish / records.length >= 0.8) {
    return refuse(`The Description column holds account numbers in place of descriptions. ${w.again} and send it from there.`);
  }
  return { ok: true, rows: records.length, period_start: first, period_end: last };
}

/** A bank statement as lib/bank.js rewrites it (verifyThreeColumns). */
export const verifyBankStatement = (text) => verifyThreeColumns(text, "bank_statement");
/** An invoicing export as lib/bank.js rewrites it: the same three columns, read the same way. */
export const verifyInvoices = (text) => verifyThreeColumns(text, "invoices");

/**
 * The price list as /start sends it (lib/start.js PRICE_LIST_HEADER and
 * pricesCsv): the header word for word, 1 to MAX_JOBS rows of a job name, a
 * price in dollars and cents, jobs a month with at most one decimal, and a parts
 * and labor share that is blank or one percentage for the whole list.
 * { ok: true, rows } or { ok: false, problem }.
 */
export function verifyPriceList(text) {
  if (firstLine(text) !== PRICE_LIST_HEADER.join(",")) {
    return refuse(`This file is not the price list the upload takes: its first line must be ${PRICE_LIST_HEADER.join(",")}. Type your prices on this page and send them from here.`);
  }
  const records = parseCsv(text, ",").slice(1);
  if (!records.length) return refuse("The price list has no prices. Give at least one job its price and how many you do a month.");
  if (records.length > MAX_JOBS) return refuse(`The price list has ${records.length} jobs. It takes up to ${MAX_JOBS}.`);
  const shares = new Set();
  for (const { line, cells } of records) {
    if (cells.length !== 4) return refuse(`Line ${line} has ${cells.length} columns. The price list has exactly four.`);
    const [job, price, perMonth, share] = cells;
    if (!job || job.length > 60) return refuse(`Line ${line} needs a job name of 1 to 60 characters.`);
    if (holdsLongNumber(job)) return refuse(`Line ${line} has a job name holding a run of 6 or more digits. Type the job's name again.`);
    if (!/^\d+\.\d{2}$/.test(price) || !(Number(price) > 0 && Number(price) <= 1e6)) return refuse(`Line ${line} has a price that is not dollars and cents from $0.01 to $1,000,000.`);
    if (!/^\d+(?:\.\d)?$/.test(perMonth) || !(Number(perMonth) > 0 && Number(perMonth) <= 1e5)) return refuse(`Line ${line} has a jobs-a-month count that is not a number above 0 and up to 100,000.`);
    if (share !== "" && !(/^\d{1,3}\.\d$/.test(share) && Number(share) <= 100)) return refuse(`Line ${line} has a parts and labor share that is not a percentage from 0 to 100.`);
    shares.add(share);
  }
  if (shares.size > 1) return refuse("The parts and labor share differs from line to line. It is one percentage for the whole list.");
  return { ok: true, rows: records.length };
}

export function verifyByHand(reportType, text) {
  if (reportType === "bank_statement") return verifyBankStatement(text);
  if (reportType === "price_list") return verifyPriceList(text);
  if (reportType === "invoices") return verifyInvoices(text);
  return refuse("This kind of file is not one the upload reads on arrival.");
}

/** What a refused file's row keeps as its parse_error; plainProblem gives the sentence back. */
export const REFUSED = "refused: ";

/**
 * A bank statement or a price list, the moment it lands: downloaded from the
 * client's own store and read in full (verifyByHand). One that passes is marked
 * read ('parsed', with its rows and, for a statement, its own first and last
 * day): no engine parser reads these kinds, so this is the read the page
 * reports. One that fails is deleted from the store at once, so a statement
 * still holding an account number is not kept, and its row says what to fix
 * ('failed'); the sentence says the file was deleted only when the store
 * confirms it (a delete the store refuses is logged for the founder). A file
 * the store cannot hand back stays 'pending', and the page asks for it again.
 *   { ok: true, rows }                     read
 *   { ok: false, problem, deleted }        refused
 *   { ok: false, problem: null }           not read now; nothing changed
 */
export async function settleByHand(db, bucket, row, now = new Date()) {
  const store = db.storage.from(bucket);
  let text;
  try {
    const { data, error } = await store.download(row.storage_path);
    if (error || data == null) return { ok: false, problem: null };
    text = typeof data === "string" ? data : await data.text();
  } catch {
    return { ok: false, problem: null };
  }
  const at = now.toISOString();
  const got = verifyByHand(row.report_type, text);
  if (!got.ok) {
    // Deleted before anything else, and said to be deleted only once the store says so.
    let deleted = false;
    try {
      const { error } = await store.remove([row.storage_path]);
      deleted = !error;
      if (error) console.error(`intake: refused upload ${row.id} could not be deleted: ${error.message}`);
    } catch (err) {
      console.error(`intake: refused upload ${row.id} could not be deleted: ${err?.message ?? err}`);
    }
    const problem = deleted ? `${got.problem} The file was deleted from your store.` : got.problem;
    await db.from("uploads").update({ status: "failed", parse_error: `${REFUSED}${problem}`, uploaded_at: at }).eq("id", row.id);
    return { ok: false, problem, deleted };
  }
  const patch = { status: "parsed", row_count: got.rows, parse_error: null, parsed_at: at, uploaded_at: at };
  if (got.period_start) Object.assign(patch, { period_start: got.period_start, period_end: got.period_end });
  const { error } = await db.from("uploads").update(patch).eq("id", row.id);
  if (error) return { ok: false, problem: null };
  return { ok: true, rows: got.rows };
}

// ------------------------------------------------------------------ stages --
// A mirror of engine/src/hubricon_engine/lifecycle.py, which is the contract.
// A kickoff booking is a client's follow-up, never the application call
// (onboarding.KICKOFF_EVENT).
export const KICKOFF_EVENT = /kick\s*-?\s*off/i;

function ts(v) {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v).replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** The time of the application call: the latest booking that is not a kickoff. */
export function callAt(bookings) {
  const rows = [...(bookings || [])].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  for (const b of rows) {
    if (!KICKOFF_EVENT.test(b.event_type || "") && b.starts_at) return ts(b.starts_at);
  }
  return null;
}

/** lifecycle.ALLOWED: what may be emailed, unasked, at each stage. */
export const ALLOWED = {
  booked: ["call_prep", "first_read"],
  called: ["first_read", "nudge", "files", "downsell"],
  agreed: ["agreed", "first_read", "nudge", "files", "moves", "brief", "weekly_note", "alerts"],
  declined: [],
  churned: [],
};
export const maySend = (stageName, kind) => (ALLOWED[stageName] || []).includes(kind);

/** lifecycle.stage: booked, called, agreed, declined or churned. */
export function stage(client, call, now = new Date()) {
  const status = String(client?.status || "pending").toLowerCase();
  if (status === "churned") return "churned";
  if (status === "declined") return "declined";
  if (client?.retainer_started_at || status === "active" || status === "past_due") return "agreed";
  const when = ts(call);
  if (when && when <= now) return "called";
  return "booked";
}

// -------------------------------------------------------------- the dates --
const isoDay = (d) => d.toISOString().slice(0, 10);

/** monthly.add_months: the same day n months on, clamped to the month's last day. */
export function addMonths(day, n) {
  const [y, m, d] = String(day).slice(0, 10).split("-").map(Number);
  const total = m - 1 + n;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return isoDay(new Date(Date.UTC(year, month, Math.min(d, last))));
}

/** Month 0 of monthly.billing_months: from the day of the yes to the day before the same date a month on. */
export function provingMonth(retainerStartedAt) {
  const start = ts(retainerStartedAt);
  if (!start) return null;
  const first = String(retainerStartedAt).slice(0, 10);
  const next = new Date(`${addMonths(first, 1)}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() - 1);
  return { start: first, end: isoDay(next) };
}

/** The next weekly pass: .github/workflows/sweep.yml runs Mondays 11:00 UTC. */
export function nextSweep(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 11));
  d.setUTCDate(d.getUTCDate() + ((1 - d.getUTCDay() + 7) % 7));
  if (d <= now) d.setUTCDate(d.getUTCDate() + 7);
  return isoDay(d);
}

// ------------------------------------------------------------- the uploads --
const STATUS = { uploaded: "received", parsed: "parsed", failed: "failed" };

/**
 * The parser's error, as a sentence that says what to do. The engine writes
 * `uploads.parse_error` for the founder (column lists, Python reprs); a client
 * gets the fix. Every pattern here is an error the readers or parsers raise
 * (engine/src/hubricon_engine/ingest/, cli._ingest_client).
 */
export function plainProblem(parseError, reportType) {
  const e = String(parseError || "");
  // A bank statement or price list refused on arrival already carries its sentence (settleByHand).
  if (e.startsWith(REFUSED)) return e.slice(REFUSED.length);
  const name = CARD_NAME[cardOf(reportType)] || "this";
  if (/not text in any supported encoding/i.test(e))
    return "This file isn't plain text: it may be an Excel file or a .zip. Download the export again as a CSV (unzip it first if it came zipped) and send the .csv.";
  if (/could not find a header row/i.test(e))
    return "We couldn't find the column headings near the top of the file. Send the export exactly as it downloaded, with nothing added above the headings.";
  if (/header but no data rows/i.test(e))
    return "The file has headings but no rows. Usually a filter was on or the date range was empty: clear any filters, check the dates, and export again.";
  if (/csv parse failed/i.test(e))
    return "The file is damaged or isn't a CSV. Download the export again and send it as it arrived, without opening and re-saving it.";
  if (/unrecognized (date|time of day)/i.test(e))
    return "A date in the file is in a format we don't read, which usually means it was opened and re-saved in a spreadsheet. Download the export again and send it untouched.";
  if (/no cost per item and no variant inventory qty/i.test(e))
    return "The products export has no Cost per item and no stock quantities. Fill in Cost per item in Shopify before you export; with more than one location, send the Inventory export as well.";
  if (/missing required column/i.test(e) && cardOf(reportType) === "cogs")
    return "This isn't the cost template, or one of its columns was renamed or removed. Download the template from the card, fill it in without changing its headings, and send it again.";
  if (/missing required column/i.test(e))
    return `This doesn't match the “${name}” card: a column that export always carries is missing. Check you picked the report the card names, with no columns hidden, and send it again.`;
  if (/no usable data rows/i.test(e))
    return "Nothing in the file could be used. It may cover dates outside the ones on its card, or be a different report. Check both and send it again.";
  return "We couldn't read this file. Send it again exactly as it downloaded; if it fails twice, reply to any email from us and we'll sort it out.";
}

/** One upload as the page shows it. A row still 'pending' never reached storage and is left out. */
export function presentUpload(row) {
  const status = STATUS[row.status];
  if (!status) return null;
  return {
    id: row.id,
    kind: row.report_type,
    card: cardOf(row.report_type),
    filename: row.original_filename || "upload.csv",
    status,
    rows: status === "parsed" && Number.isFinite(row.row_count) ? row.row_count : null,
    period_start: row.period_start || null,
    period_end: row.period_end || null,
    uploaded_at: row.uploaded_at || null,
    problem: status === "failed" ? plainProblem(row.parse_error, row.report_type) : null,
  };
}

/**
 * Per card: what is in, what we have read, and what still needs a fix. A
 * failed file stops needing a fix once a later file for the same card and the
 * same period has arrived, so re-sending a month clears it.
 */
export function summarizeCards(uploads) {
  const out = {};
  const byTime = [...uploads].sort((a, b) => String(a.uploaded_at ?? "").localeCompare(String(b.uploaded_at ?? "")));
  for (const u of byTime) {
    const c = (out[u.card] ??= { status: null, read: 0, received: 0, rows: 0, period_start: null, period_end: null, problems: [] });
    if (u.status === "parsed") {
      c.read += 1;
      c.rows += u.rows || 0;
      if (u.period_start && (!c.period_start || u.period_start < c.period_start)) c.period_start = u.period_start;
      const end = u.period_end || u.period_start;
      if (end && (!c.period_end || end > c.period_end)) c.period_end = end;
    } else if (u.status === "received") {
      c.received += 1;
    }
    if (u.status === "failed") {
      c.problems.push({ filename: u.filename, problem: u.problem, period_start: u.period_start, uploaded_at: u.uploaded_at });
    } else {
      c.problems = c.problems.filter((p) => (p.period_start || null) !== (u.period_start || null));
    }
  }
  for (const c of Object.values(out)) {
    c.status = c.problems.length ? "failed" : c.read ? "parsed" : c.received ? "received" : null;
  }
  return out;
}

// ------------------------------------------------------------ status line --
/**
 * The line across the top of the page: Call → Files → First full read →
 * Proving Month → First move notices. A stage the client has not reached is
 * left out, not shown greyed, and every date is one the code keeps: the call
 * from their booking, the Proving Month from the day of the yes, the move
 * notices from the weekly pass. The first read's timing is a rule, not a date.
 *
 * A client on the card plan (clients.plan = 'self_serve', lib/provision.js) paid
 * on the page with no call. They have no Proving Month, and no move of theirs
 * goes live on its own, so neither step is shown; `card_plan` tells the page
 * to say nothing about when the first read arrives (no time is promised).
 *
 * An owner-operator (platform 'any', BY_HAND) gets no first full read: no
 * engine read is written for a bank statement or a price list. Their line is
 * the files, where either one is enough (`either`), and the first sealed call,
 * prepared by hand. It shows as delivered once the client is active, which on
 * the card plan only go-live makes them (engine golive.py charges the card once
 * $1,000 is proven on the client's own files).
 */
export const CARD_PLAN = "self_serve";
export function statusLine({ client, bookings, uploads, firstReadAt, movesNotified, now = new Date() }) {
  const call = callAt(bookings);
  const s = stage(client, call, now);
  const card = client?.plan === CARD_PLAN;
  const byHand = isByHandPlatform(client?.platform);
  const core = byHand ? [...BY_HAND.kinds] : coreSet(client?.platform);
  const cards = summarizeCards(uploads || []);
  const inCore = core.filter((t) => cards[t] && (cards[t].read || cards[t].received));
  const last = (uploads || []).map((u) => u.uploaded_at).filter(Boolean).sort().pop() || null;
  const agreed = s === "agreed";
  const gone = s === "declined" || s === "churned";
  const status = String(client?.status || "").toLowerCase();
  return {
    stage: s,
    call: call ? { at: call.toISOString(), past: call <= now } : null,
    files: byHand
      ? { core, in: inCore, count: inCore.length ? 1 : 0, of: 1, either: true, last_upload_at: last }
      : { core, in: inCore, count: inCore.length, of: core.length, last_upload_at: last },
    first_read: byHand ? null
      : firstReadAt ? { published_at: ts(firstReadAt).toISOString() } : gone ? null : { published_at: null },
    first_call: byHand && !gone ? { delivered: card && (status === "active" || status === "past_due") } : null,
    proving_month: agreed && !card ? provingMonth(client.retainer_started_at) : null,
    move_notices: agreed && !card ? { first: !movesNotified, next_pass: nextSweep(now) } : null,
    card_plan: card,
  };
}

// ---------------------------------------------------------- the database --
async function settle(promise) {
  try {
    const { data, error } = await promise;
    return error ? null : data;
  } catch {
    return null;
  }
}

/**
 * Everything the page shows beyond the company name, read for one client.
 * Every read degrades to "nothing known" rather than failing the page: a
 * client must always be able to send files, whatever else is down.
 */
export async function intakeView(db, clientId, now = new Date()) {
  const [client, uploads, bookings, issue, notified] = await Promise.all([
    settle(db.from("clients").select("platform, status, retainer_started_at, plan").eq("id", clientId).maybeSingle()),
    settle(db.from("uploads")
      .select("id, report_type, original_filename, status, row_count, period_start, period_end, uploaded_at, parse_error")
      .eq("client_id", clientId).in("status", ["uploaded", "parsed", "failed"])
      .order("uploaded_at", { ascending: false }).limit(500)),
    settle(db.from("bookings").select("starts_at, event_type, created_at").eq("client_id", clientId)
      .order("created_at", { ascending: false }).limit(20)),
    settle(db.from("briefings").select("created_at").eq("client_id", clientId).eq("issue_number", 1).limit(1)),
    settle(db.from("directives").select("id").eq("client_id", clientId).not("notified_at", "is", null).limit(1)),
  ]);
  const row = client || {};
  const shown = (uploads || []).map(presentUpload).filter(Boolean);
  return {
    platform: row.platform ?? "amazon",
    uploads: shown,
    cards: summarizeCards(shown),
    status: statusLine({
      client: row, bookings: bookings || [], uploads: shown,
      firstReadAt: issue?.[0]?.created_at || null, movesNotified: Boolean(notified?.length), now,
    }),
  };
}

// ---------------------------------------------------------- the dispatch --
/**
 * Wake the operator when files land, instead of waiting for its hourly run
 * (which GitHub delays by hours). Only when GITHUB_DISPATCH_TOKEN and
 * GITHUB_DISPATCH_REPO ("owner/repo") are set; otherwise nothing happens and
 * the hourly run reads the files as before. Never throws: an upload is never
 * failed because GitHub was slow. The page promises no speed either way.
 */
export async function dispatchOperator(env = {}, fetchImpl = globalThis.fetch) {
  const token = env.GITHUB_DISPATCH_TOKEN;
  const repo = env.GITHUB_DISPATCH_REPO;
  if (!token || !repo) return { dispatched: false, reason: "not configured" };
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return { dispatched: false, reason: "GITHUB_DISPATCH_REPO must be owner/repo" };
  const url = `https://api.github.com/repos/${repo}/actions/workflows/operator.yml/dispatches`;
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
        "content-type": "application/json",
        "user-agent": "hubricon-intake",
      },
      body: JSON.stringify({ ref: env.GITHUB_DISPATCH_REF || "main" }),
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined,
    });
    return res.status === 204 ? { dispatched: true } : { dispatched: false, reason: `GitHub ${res.status}` };
  } catch (err) {
    return { dispatched: false, reason: String(err?.message || err) };
  }
}
