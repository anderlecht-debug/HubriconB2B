/**
 * Checks across the owner's own files, so nothing the connector says or stores contradicts them.
 *
 *   verifyRests(move, ctx)  every line a proposed move cites, read from the owner's file on hand:
 *                           the line exists, and the payee and the dollars the move says it shows
 *                           are on it. A citation the file does not bear out is refused with the
 *                           line's real words.
 *   crossCheck(ctx)         the owner's files against each other: the jobs on the price list
 *                           against the jobs on the invoices, and what was invoiced against what
 *                           came into the bank over the same whole months. Each figure names its
 *                           file; a gap is shown, never explained away.
 *
 * Only the files the key's client sent through the upload page are read (lib/mcp/files.js).
 */
import * as bank from "../bank.js";
import * as start from "../start.js";
import { readCustomers } from "../money.js";
import { cleanName, wholeMonths } from "../reading.js";
import { earnedIn, prepare } from "../checks.js";
import { KINDS, priceListArgs, source } from "./files.js";
import { day, dollars, join, masked, table } from "./report.js";

const money = start.money;

/** A citation of the invoicing export the owner's AI passed (it is never stored, so it is checked only when passed again). */
export const PASSED = /export you passed|customer export/i;

/** The passed export, read once: each line's dollars, billed and still owed. */
export function passedExport(csv) {
  if (typeof csv !== "string" || !csv.trim()) return null;
  const byLine = new Map();
  try { for (const r of bank.readInvoices(csv).rows) byLine.set(r.line, [Math.abs(r.cents)]); } catch { /* not an invoices file */ }
  try { for (const r of readCustomers(csv).rows) byLine.set(r.line, [...(byLine.get(r.line) ?? []), Math.abs(r.cents), Math.abs(r.owedCents)]); } catch { /* no customer column */ }
  return byLine.size ? byLine : null;
}

/** Which of the owner's files a citation names. */
export function kindOfFile(name) {
  const s = String(name ?? "").toLowerCase();
  if (/invoice|job/.test(s)) return "invoices";
  if (/price/.test(s)) return "price_list";
  // whole words: "my accountant's notes" is not a bank account
  if (/bank|statement|checking|savings|\bcards?\b|\baccounts?\b/.test(s)) return "bank_statement";
  return null;
}

/** The newest uploaded file of a kind, read, or null when none is on file. Memoised per request. */
export async function onFile(ctx, kind) {
  ctx._files ??= {};
  if (kind in ctx._files) return ctx._files[kind];
  const { files } = await ctx.uploads();
  if (!files.some((f) => f.report_type === kind)) return (ctx._files[kind] = null);
  const src = await source({ from_upload: true }, ctx, kind);
  let read = null;
  if (kind === "bank_statement") read = bank.readStatement(src.csv);
  else if (kind === "invoices") read = bank.readInvoices(src.csv);
  return (ctx._files[kind] = { src, read, sent: src.file?.sent_on ?? null });
}

const STOP = new Set(["every", "month", "monthly", "week", "weekly", "year", "charge", "charges", "payment", "bill", "line", "lines", "the", "and", "for", "from", "with", "statement", "bank", "invoice", "invoices", "service", "services", "about", "since"]);
/** The dollar figures a sentence states, in cents: "$240", "$1,204.50". */
export const amountsIn = (s) => [...String(s ?? "").matchAll(/\$\s?(\d[\d,]*(?:\.\d{1,2})?)/g)].map((m) => Math.round(Number(m[1].replace(/,/g, "")) * 100));
/** The words of a sentence that could name a payee or a job: four letters or more, not filler. */
export const namesIn = (s) => String(s ?? "").toUpperCase().match(/[A-Z][A-Z'&]{3,}/g)?.filter((w) => !STOP.has(w.toLowerCase())) ?? [];

const lineText = (r) => `${day(r.date)} · ${masked(r.description)} · ${money(r.cents)}`;

export async function verifyRests(move, ctx) {
  const checked = [];
  const unchecked = [];
  const problems = [];
  for (const [i, row] of move.rests_on.entries()) {
    if (PASSED.test(row.file)) {
      const lines = ctx.passed;
      if (!lines) { unchecked.push({ row: i + 1, why: "the export your AI passed is read in memory and never stored; pass it again as invoices_csv to check it here", held: false }); continue; }
      const missing = (row.lines ?? []).filter((n) => !lines.has(n));
      const have = (row.lines ?? []).flatMap((n) => lines.get(n) ?? []);
      const wanted = amountsIn(row.says);
      const short = wanted.filter((c) => !have.some((h) => Math.abs(h - c) <= Math.max(100, Math.round(c * 0.01))));
      if (!row.lines?.length) unchecked.push({ row: i + 1, why: "it names no lines of the export", held: true });
      else if (missing.length || short.length) {
        problems.push(`rests_on[${i + 1}] says "${row.says}", but the export you passed does not show that: ${[missing.length ? `no invoice on line${missing.length === 1 ? "" : "s"} ${missing.join(", ")}` : "", short.length ? `${short.map((c) => money(c)).join(" and ")} not on the lines named` : ""].filter(Boolean).join("; ")}.`);
      } else checked.push({ row: i + 1, file: "the export you passed (read in memory, not stored)", lines: row.lines });
      continue;
    }
    const kind = kindOfFile(row.file);
    if (!kind) { unchecked.push({ row: i + 1, why: `Hubricon holds no copy of "${row.file}"`, held: false }); continue; }
    if (kind === "price_list") { unchecked.push({ row: i + 1, why: "a price list has no transaction lines to check", held: true }); continue; }
    const got = await onFile(ctx, kind);
    if (!got?.read) { unchecked.push({ row: i + 1, why: `no ${KINDS[kind]} on file with Hubricon`, held: false }); continue; }
    if (!row.lines?.length) {
      // no lines named: the whole file is searched for the payee and the dollars the move says it shows
      const names = namesIn(row.says), wanted = amountsIn(row.says);
      const hits = got.read.rows.filter((r) => {
        const words = `${r.description} ${r.payee ?? ""}`.toUpperCase();
        return (!names.length || names.some((w) => words.includes(w))) && (!wanted.length || wanted.some((c) => Math.abs(Math.abs(r.cents) - c) <= Math.max(100, Math.round(c * 0.01))));
      });
      if (!names.length && !wanted.length) { unchecked.push({ row: i + 1, why: "it names no payee and no dollars to look for", held: true }); continue; }
      if (hits.length) { checked.push({ row: i + 1, file: KINDS[kind], lines: hits.slice(0, 12).map((r) => r.line), searched: true }); continue; }
      const nearest = [...new Set(got.read.rows.filter((r) => r.cents < 0 && !r.transfer).map((r) => cleanName(r.payee ?? r.description)))].slice(0, 8);
      problems.push([
        `rests_on[${i + 1}] says "${row.says}", but no line of the ${KINDS[kind]} ${got.passed ? "passed with the move" : `you sent Hubricon${got.sent ? ` on ${day(got.sent)}` : ""}`} shows ${[names.length ? names.slice(0, 3).join(", ") : "", wanted.length ? wanted.map((c) => money(c)).join(" and ") : ""].filter(Boolean).join(" at ")}.`,
        kind === "bank_statement" && nearest.length ? `  Payees it does show include: ${nearest.join(", ")}.` : "",
      ].filter(Boolean).join("\n"));
      continue;
    }
    const byLine = new Map(got.read.rows.map((r) => [r.line, r]));
    const rows = row.lines.map((n) => byLine.get(n) ?? null);
    const missing = row.lines.filter((n, j) => !rows[j]);
    const real = rows.filter(Boolean);
    const words = real.map((r) => `${r.description} ${r.payee ?? ""}`.toUpperCase()).join(" ");
    const names = namesIn(row.says);
    const nameOk = !names.length || names.some((w) => words.includes(w));
    const wanted = amountsIn(row.says);
    const have = real.map((r) => Math.abs(r.cents));
    const amountOk = wanted.every((c) => have.some((h) => Math.abs(h - c) <= Math.max(100, Math.round(c * 0.01))));
    if (missing.length || !nameOk || !amountOk) {
      problems.push([
        `rests_on[${i + 1}] says "${row.says}", but the ${KINDS[kind]} ${got.passed ? "passed with the move" : `you sent Hubricon${got.sent ? ` on ${day(got.sent)}` : ""}`} does not show that on ${row.lines.length === 1 ? "line" : "lines"} ${row.lines.join(", ")}:`,
        ...missing.map((n) => `  line ${n}: there is no such transaction line`),
        ...real.map((r) => `  line ${r.line} reads: ${lineText(r)}`),
        `  ${[!nameOk ? `${names.slice(0, 3).join(", ")} ${names.length === 1 ? "does" : "do"} not appear there` : "", !amountOk ? `${wanted.map((c) => money(c)).join(" and ")} ${wanted.length === 1 ? "is" : "are"} not there` : ""].filter(Boolean).join("; ")}.`,
      ].join("\n"));
    } else checked.push({ row: i + 1, file: KINDS[kind], lines: row.lines });
  }
  return { checked, unchecked, problems };
}

// ================================================================= check_my_files --
const norm = (s) => bank.jobKey(s).toLowerCase();
function sameJob(a, b) {
  const x = norm(a), y = norm(b);
  return x === y || (x.length >= 4 && (y.includes(x) || x.includes(y)));
}

export async function crossCheck(ctx) {
  const [statement, invoices, prices] = await Promise.all([onFile(ctx, "bank_statement"), onFile(ctx, "invoices"), onFile(ctx, "price_list")]);
  const findings = [];
  const sections = [];

  if (prices && invoices) {
    const list = priceListArgs(prices.src.csv, bank.parseCsv);
    const inv = bank.analyseInvoices(invoices.read);
    const rows = [];
    for (const j of list.jobs) {
      const m = inv.jobs.find((x) => sameJob(j.name, x.name));
      if (!m) { rows.push([j.name, `${j.jobs_a_month} a month at ${money(Math.round(j.price * 100))}`, "not on the invoices", ""]); continue; }
      const ratio = m.perMonth ? j.jobs_a_month / m.perMonth : null;
      const off = ratio != null && (ratio > 1.25 || ratio < 0.8);
      const priceOff = Math.abs(j.price * 100 - m.medianCents) > Math.max(100, m.medianCents * 0.1);
      rows.push([j.name, `${j.jobs_a_month} a month at ${money(Math.round(j.price * 100))}`, `${m.perMonth.toFixed(1)} a month at ${money(m.medianCents)} (middle price)`, [off ? `count ${ratio.toFixed(1)}×` : "", priceOff ? "price differs" : ""].filter(Boolean).join(", ")]);
      if (off) findings.push({ kind: "count", job: j.name, price_list: j.jobs_a_month, invoices: Math.round(m.perMonth * 10) / 10, times: Math.round(ratio * 10) / 10,
        text: `Your price list says ${j.jobs_a_month} ${j.name} a month; your invoices show ${m.perMonth.toFixed(1)} a month (${day(invoices.read.first)} to ${day(invoices.read.last)}). A raise sized on one is ${ratio.toFixed(1)} times one sized on the other: size it on the count you trust, and say which.` });
      if (priceOff) findings.push({ kind: "price", job: j.name, price_list_usd: j.price, invoices_usd: dollars(m.medianCents),
        text: `Your price list says ${j.name} is ${money(Math.round(j.price * 100))}; half your invoices for it came to ${money(m.medianCents)} or more, half less.` });
    }
    sections.push(["### Your price list against your invoices", table(["Job", "Price list", "Invoices", "Differs"], rows)].join("\n\n"));
  }

  if (invoices && statement) {
    const months = wholeMonths(statement.read).filter((m) => wholeMonths(invoices.read).includes(m));
    if (months.length) {
      const inv = bank.analyseInvoices(invoices.read);
      const st = bank.analyseStatement(statement.read);
      const invoiced = months.reduce((a, m) => a + (inv.byMonth.find((x) => x.month === m)?.cents ?? 0), 0);
      // money earned in only: a loan landing, a refund from a supplier or a claim is not what the work brought
      const prepared = prepare(statement.read, {});
      // earned in, less a deposit that bounced, month by month
      const earnedOf = (m) => prepared.rows.filter((r) => r.date.slice(0, 7) === m && (earnedIn(r) || (r.returned && r.cents < 0))).reduce((a, r) => a + r.cents, 0);
      const cameIn = months.reduce((a, m) => a + earnedOf(m), 0);
      const lastDay = new Date(Date.UTC(+months.at(-1).slice(0, 4), +months.at(-1).slice(5, 7), 0)).toISOString().slice(0, 10);
      const span = `${day(`${months[0]}-01`)} to ${day(lastDay)}`;
      const ratio = invoiced ? cameIn / invoiced : null;
      const rows = months.map((m) => [m, money(inv.byMonth.find((x) => x.month === m)?.cents ?? 0), money(earnedOf(m))]);
      sections.push([`### What you invoiced against what came into the bank, ${span}`,
        `Invoiced: ${money(invoiced)}, from your invoices. Came in: ${money(cameIn)}, from your bank statement (moves between your own accounts, loans, refunds and claims left out; a card processor that keeps its fee before paying out makes this lower than what was invoiced). ${ratio != null ? `Money in is ${ratio.toFixed(2)} times what was invoiced.${ratio > 1 ? " Invoices are read before sales tax when the export has a tax column, and money in includes the sales tax collected, which is not yours: at a 6% to 9% rate, money in runs that much above what was invoiced on that alone." : ""}` : ""}`,
        table(["Month", "Invoiced", "Came into the bank"], rows, 13),
        "The two need not match: money in can carry card payouts for work not on these invoices, deposits and other income, and an invoice can be paid in a later month. A wide gap either way is worth one look: invoices missing from the export, or invoices raised and not yet paid."].join("\n\n"));
      if (ratio != null && (ratio > 1.5 || ratio < 0.67)) {
        findings.push({ kind: "money_in", invoiced_usd: dollars(invoiced), came_in_usd: dollars(cameIn), times: Math.round(ratio * 100) / 100,
          text: `From ${span}, your invoices come to ${money(invoiced)} and ${money(cameIn)} came into the bank: ${ratio.toFixed(1)} times as much. If your invoicing software holds all your work, check the export covers it all; if money came in from elsewhere, the readings of your invoices cover only part of your business.` });
      }
    }
  }

  const sent = [["bank statement", statement], ["invoices", invoices], ["price list", prices]].filter(([, f]) => f).map(([k]) => k);
  if (sent.length < 2) {
    return { text: join("## Your files, checked against each other", `Checking needs two of your files; Hubricon has ${sent.length ? `only your ${sent[0]}` : "none of them yet"}. Send your bank statement, invoices or prices through your upload link.`), data: { findings: [], files: sent } };
  }
  return {
    text: join(
      "## Your files, checked against each other",
      findings.length ? ["### Where they disagree", ...findings.map((f) => `- ${f.text}`)].join("\n") : "They agree where they overlap.",
      ...sections,
      `Read from the files you sent Hubricon: ${sent.join(", ")}.`,
    ),
    data: { findings, files: sent },
  };
}

/** What a payee's name is in a table: the reading's clean name, numbers masked. */
export const payeeName = (p) => masked(cleanName(p));

/** For size_a_raise from the uploaded prices: the counts the invoices show, said beside the price list's. */
/**
 * For size_a_raise from the uploaded prices: where the invoices count a job differently, the
 * invoices' count is used (what was done, measured) and the price list's is said beside it.
 * { jobs, note }: the jobs to size, and what changed and why; note is null when they agree.
 */
export async function measuredCounts(ctx, jobs) {
  const invoices = await onFile(ctx, "invoices");
  if (!invoices) return { jobs, note: null };
  const inv = bank.analyseInvoices(invoices.read);
  const swapped = [];
  const out = jobs.map((j) => {
    const m = inv.jobs.find((x) => sameJob(j.name, x.name));
    if (!m || !m.perMonth) return j;
    const ratio = j.jobs_a_month / m.perMonth;
    if (ratio <= 1.25 && ratio >= 0.8) return j;
    const counted = Math.round(m.perMonth * 10) / 10;
    swapped.push(`${j.name}: ${counted} a month from your invoices (${day(invoices.read.first)} to ${day(invoices.read.last)}); your price list says ${j.jobs_a_month}, ${ratio.toFixed(1)} times as many.`);
    return { ...j, jobs_a_month: counted };
  });
  return {
    jobs: out,
    note: swapped.length
      ? `### Counted from your invoices\n\nYour price list and your invoices disagree on how many, so this is sized on what the invoices show was done:\n${swapped.map((s) => `- ${s}`).join("\n")}\n\nIf the price list's counts are right for the months ahead, give size_a_raise those counts and it sizes on them.`
      : null,
  };
}

