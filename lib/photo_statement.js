/**
 * A bank statement that arrived as a photo or a PDF, copied out line by line, and proven complete
 * without trusting whoever copied it.
 *
 * An owner who cannot find his bank's CSV download can still text or email a photo of the paper
 * statement (docs/offer/NO_FILE.md). Someone reads it, Claude Code under the founder's eye
 * (.claude/skills/statement-photo/SKILL.md), and writes each line out as Date,Description,Amount,
 * money out below zero. A misread digit, a line lost at a page break or a sign read the wrong way
 * would then sit under every call that rests on the file. So nothing copied from a photo is used
 * until it ties: every statement prints its opening and closing balance, and the lines must move
 * the one to the other to the cent, all of them inside the statement's own period.
 *
 *   tieOut(read, { opening, closing, from, to }) -> { ok, problems, checks, sumCents, wantCents }
 *
 * `read` is lib/bank.js readStatement's result, so a copied statement is read by the same code as
 * a bank's own CSV, and leaves by the same rewrite (masked, three columns) that the upload link
 * already accepts (verifyBankStatement, below). `problems` stop it; `checks` are things to
 * look at again on the photo and never stop it (two identical lines can both be real).
 *
 * Pure: no DOM, no storage, no network.
 */
import { REWRITE_HEADER, dayOf, holdsLongNumber, looksAccount, parseCents, parseCsv, parseDate } from "./bank.js";

const MINUS = "−";
export const dollars = (c) => `${c < 0 ? MINUS : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The four figures printed on the statement, read the way the bank's own CSV is read. */
export function readPrinted({ opening, closing, from, to }) {
  const problems = [];
  const o = parseCents(opening), c = parseCents(closing), f = parseDate(from), t = parseDate(to);
  if (o == null) problems.push(`The opening balance "${opening ?? ""}" is not an amount.`);
  if (c == null) problems.push(`The closing balance "${closing ?? ""}" is not an amount.`);
  if (!f) problems.push(`The period's first day "${from ?? ""}" is not a date.`);
  if (!t) problems.push(`The period's last day "${to ?? ""}" is not a date.`);
  if (f && t && dayOf(t) < dayOf(f)) problems.push(`The period ends (${t}) before it starts (${f}).`);
  return { opening: o, closing: c, from: f, to: t, problems };
}

export function tieOut(read, printed) {
  const p = readPrinted(printed);
  const problems = [...p.problems];
  const checks = [];
  const rows = read?.rows ?? [];
  if (!rows.length) problems.push("No lines were copied out.");
  const sumCents = rows.reduce((s, r) => s + r.cents, 0);
  const wantCents = p.opening != null && p.closing != null ? p.closing - p.opening : null;

  if (rows.length && wantCents != null && sumCents !== wantCents) {
    const off = wantCents - sumCents;
    problems.push(`The lines come to ${dollars(sumCents)}; the balances moved by ${dollars(wantCents)}. `
      + `${dollars(Math.abs(off))} is missing or misread`
      + (Math.abs(off) % 100 === 0 && Math.abs(off) >= 100 ? " (a whole-dollar gap: look for a misread digit or a lost line)." : ".")
      + (rows.some((r) => r.cents === off / 2 || r.cents === -off / 2) ? ` A line of ${dollars(Math.abs(off / 2))} may have its sign the wrong way.` : ""));
  }
  if (p.from && p.to) {
    for (const r of rows) {
      if (r.date < p.from || r.date > p.to) problems.push(`Line ${r.line} is dated ${r.date}, outside the statement's period (${p.from} to ${p.to}).`);
    }
  }
  const seen = new Map();
  for (const r of rows) {
    const k = `${r.date}${r.description}${r.cents}`;
    if (seen.has(k)) checks.push(`Lines ${seen.get(k)} and ${r.line} are the same date, description and amount: confirm both are on the statement.`);
    else seen.set(k, r.line);
  }
  return { ok: problems.length === 0, problems, checks, sumCents, wantCents, period: { from: p.from, to: p.to } };
}

/** One line for the founder: what tied, in the statement's own terms. */
export function summary(read, result) {
  const out = read.rows.filter((r) => r.cents < 0).reduce((s, r) => s + r.cents, 0);
  const inn = read.rows.filter((r) => r.cents > 0).reduce((s, r) => s + r.cents, 0);
  return `${read.rows.length} lines, ${result.period.from} to ${result.period.to}: ${dollars(inn)} in, ${dollars(out)} out, `
    + `${result.ok ? "tied to the balances to the cent" : "NOT tied"}.`;
}

// ------------------------------------------------------------- the server's check --
export const BANK_MAX_ROWS = 100000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const firstLine = (text) => String(text ?? "").replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0];
const refuse = (problem) => ({ ok: false, problem });

/**
 * A bank statement in the three columns lib/bank.js rewrites it to, read back: refused, with a sentence that says
 * what to do, unless the first line is exactly Date,Description,Amount and every row is a day, a description and
 * dollars and cents. A date or description holding a long number (a run of 6 or more digits, or a card number in
 * groups) is refused, and so is a Description column that is mostly account-like numbers.
 * { ok: true, rows, period_start, period_end } or { ok: false, problem }.
 */
export function verifyBankStatement(text) {
  if (firstLine(text) !== REWRITE_HEADER.join(",")) {
    return refuse("This file is not in the form Hubris takes: its first line must be Date,Description,Amount.");
  }
  const records = parseCsv(text, ",").slice(1);
  if (!records.length) return refuse("The statement has its headings and no rows. Export your account's activity for the last 12 months and send it again.");
  if (records.length > BANK_MAX_ROWS) return refuse(`The statement has more than ${BANK_MAX_ROWS.toLocaleString("en-US")} rows. Export the last 12 months only and send it again.`);
  let first = null, last = null, accountish = 0;
  for (const { line, cells } of records) {
    if (cells.length !== 3) return refuse(`Line ${line} has ${cells.length} columns. The statement has exactly three: Date, Description and Amount.`);
    const [date, description, amount] = cells;
    if (holdsLongNumber(date) || holdsLongNumber(description)) {
      return refuse(`Line ${line} holds a run of 6 or more digits, or a card number in groups, which can be an account or card number. Mask every such number to its last 4 and send it again.`);
    }
    if (!ISO_DAY.test(date) || parseDate(date) !== date) return refuse(`Line ${line} has a date that is not a calendar day written YYYY-MM-DD.`);
    if (!/^-?\d+\.\d{2}$/.test(amount) || parseCents(amount) == null) return refuse(`Line ${line} has an amount that is not dollars and cents.`);
    if (description && looksAccount(description)) accountish++;
    if (!first || date < first) first = date;
    if (!last || date > last) last = date;
  }
  if (accountish / records.length >= 0.8) return refuse("The Description column holds account numbers in place of descriptions.");
  return { ok: true, rows: records.length, period_start: first, period_end: last };
}
