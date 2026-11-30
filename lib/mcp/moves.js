/**
 * The money moves: what the owner's own files say is worth doing, in dollars, biggest first, each
 * ready to send to the referee.
 *
 *   moneyOnTableAnswer   who owes the owner, past due, and which regulars stopped coming (lib/money.js,
 *                        the same rules as hubricon.com/money), each with a text in the owner's voice
 *                        for him to send from his own phone. Hubricon sends nothing.
 *   priceSteps           the owner's own price changes, read from his invoices: a job billed at one
 *                        price at least twice, then a higher price at least twice that held, with the
 *                        jobs done in the same span before and after. His own test of a raise.
 *   moneyMoves           every move his files support, ranked by dollars a year, each with a proposal
 *                        already checked by lib/mcp/move.js against the referee's rules and by
 *                        lib/mcp/check.js against his own lines, so his AI can send it with one yes.
 *
 * Every figure names its file and lines. An estimate says so. Nothing here writes or sends.
 */
import * as bank from "../bank.js";
import * as start from "../start.js";
import { readCustomers, moneyOnTable, RULES, textFor } from "../money.js";
import { cleanName } from "../reading.js";
import { ToolError } from "./protocol.js";
import { check } from "./move.js";
import { onFile, verifyRests } from "./check.js";
import { day, join, lines, table } from "./report.js";

const money = start.money;
const DAY_MS = 86400000;
const isoPlus = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
const MONTH_DAYS = 365.25 / 12;

// =========================================================== money on the table --
/** The invoicing export with customers, read; a sentence the owner can act on when it is not one. */
function customersOf(csv) {
  try {
    return readCustomers(csv);
  } catch (err) {
    throw new ToolError(`This file cannot show who owes you: ${err.message} It needs your invoicing software's export of invoices with the customer's name on each (Jobber, Housecall Pro, QuickBooks, Square and the like), as CSV.`);
  }
}

export function moneyOnTableAnswer(args, ctx) {
  const today = (ctx.now?.() ?? new Date());
  const read = customersOf(args.csv);
  const t = moneyOnTable(read, { today });
  const me = { name: args.owner_name ?? "", business: args.business ?? "", payLink: args.pay_link ?? "" };
  const owed = t.owed.map((o) => ({ ...o, text: textFor("owed", o, me) }));
  const quiet = t.quiet.map((q) => ({ ...q, text: textFor("quiet", q, me) }));
  const head = [
    t.owedCents ? `**${money(t.owedCents)} is past due**, from ${owed.length} customer${owed.length === 1 ? "" : "s"}.` : "Nothing in this file is past due.",
    t.notDueCents ? `${money(t.notDueCents)} more is billed and not due yet.` : "",
    quiet.length ? `**${quiet.length} regular${quiet.length === 1 ? "" : "s"} stopped coming**: ${money(t.quietCents)} a year at their own pace.` : "",
  ].filter(Boolean).join(" ");
  const text = join(
    "## Money on the table",
    `From ${args.file_name ?? "your invoices"}: ${read.rows.length} invoices, ${day(read.first)} to ${day(read.last)}. Read in memory; nothing was stored, and Hubricon sends nothing.`,
    head,
    owed.length ? ["### Who owes you, largest first", table(["Customer", "Owed", "Past due by", "Invoices", "Rows"],
      owed.map((o) => [o.customer, money(o.cents), `${o.days} days`, o.invoices.map((i) => `${i.job ?? "invoice"} ${day(i.date)}`).join("; "), lines(o.invoices.map((i) => i.line), 4)]), 20)].join("\n\n") : "",
    owed.length ? ["### A text for each, in your voice", "Drafts for you to send from your own phone; change any word. Never a late fee, never a threat.",
      owed.slice(0, 10).map((o) => `- **${o.customer}:** "${o.text}"`).join("\n")].join("\n\n") : "",
    quiet.length ? ["### Regulars who stopped coming", table(["Customer", "Visits", "Came every", "Last seen", "Gone", "A year at their pace", "Rows"],
      quiet.map((q) => [q.customer, String(q.visits), `${q.every} days`, day(q.last), `${q.since} days`, money(q.yearCents), lines(q.lines, 4)]), 20),
      quiet.slice(0, 10).map((q) => `- **${q.customer}:** "${q.text}"`).join("\n")].join("\n\n") : "",
    t.underAYear && quiet.length ? "Your file covers under a year, so a customer who only comes in one season can look gone." : "",
    `The rules: ${RULES.owed} ${RULES.quiet}`,
    "Proposing a reminder round to the referee: money_moves puts it in a proposal ready to send with propose_move.",
  );
  return {
    text,
    data: {
      file: { name: args.file_name ?? null, invoices: read.rows.length, first: read.first, last: read.last },
      owed_usd: t.owedCents / 100, not_due_usd: t.notDueCents / 100, quiet_usd_a_year: t.quietCents / 100,
      owed: owed.map((o) => ({ customer: o.customer, usd: o.cents / 100, days_past_due: o.days, invoices: o.invoices.map((i) => ({ line: i.line, date: i.date, due: i.due, job: i.job, usd: i.cents / 100 })), text: o.text })),
      quiet: quiet.map((q) => ({ customer: q.customer, visits: q.visits, every_days: q.every, last: q.last, gone_days: q.since, usd_a_year: q.yearCents / 100, lines: q.lines, text: q.text })),
      rules: t.rules, sent: false,
    },
  };
}

// ================================================================= price steps --
/**
 * The owner's own price changes, from his invoices: per job, the latest point where one price came at
 * least twice and then a higher price came at least twice and held (as ROSE_RULE reads a bill). The jobs
 * done in the same number of days before and after it (at most 90) are counted: what his customers did
 * the last time he raised. The season is not taken out.
 */
export function priceSteps(read) {
  const sold = read.rows.filter((r) => r.cents > 0);
  const by = new Map();
  for (const r of sold) {
    const k = bank.jobKey(r.description) || "";
    if (!k) continue;
    if (!by.has(k)) by.set(k, { name: r.description.slice(0, 60), rows: [] });
    by.get(k).rows.push(r);
  }
  const out = [];
  for (const j of by.values()) {
    const rows = j.rows.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));
    if (rows.length < 6) continue;
    let step = null;
    for (let i = 2; i <= rows.length - 2; i++) {
      const before = rows.slice(0, i), after = rows.slice(i);
      const p1 = before[before.length - 1].cents;
      if (before[before.length - 2].cents !== p1) continue;
      const p2 = after[0].cents;
      if (!(p2 > p1 * 1.02)) continue;
      // it held: every later bill at the new price or more, and the new price at least twice
      if (after.filter((r) => r.cents === p2).length < 2 || after.some((r) => r.cents < p2)) continue;
      step = { i, p1, p2, since: after[0].date };
    }
    if (!step) continue;
    const firstDay = rows[0].date, lastDay = rows[rows.length - 1].date;
    const span = Math.min(90, Math.floor(dayNo(step.since) - dayNo(firstDay)), Math.floor(dayNo(lastDay) - dayNo(step.since)) + 1);
    if (span < 28) continue;
    const from = isoPlus(step.since, -span), until = isoPlus(step.since, span);
    const beforeRows = rows.filter((r) => r.date >= from && r.date < step.since);
    const afterRows = rows.filter((r) => r.date >= step.since && r.date < until);
    const perMonth = (n) => Math.round((n / span) * MONTH_DAYS * 10) / 10;
    out.push({
      job: j.name, from_cents: step.p1, to_cents: step.p2, since: step.since, days: span,
      before: { jobs: beforeRows.length, per_month: perMonth(beforeRows.length), cents: beforeRows.reduce((a, r) => a + r.cents, 0) },
      after: { jobs: afterRows.length, per_month: perMonth(afterRows.length), cents: afterRows.reduce((a, r) => a + r.cents, 0) },
      lines: [...beforeRows, ...afterRows].map((r) => r.line),
    });
  }
  return out.sort((a, b) => b.after.cents - a.after.cents);
}

/** One price step, said: what happened the last time he raised. */
export function stepText(s) {
  const pct = Math.round(((s.to_cents - s.from_cents) / s.from_cents) * 100);
  const jobs = s.before.jobs ? Math.round(((s.after.jobs - s.before.jobs) / s.before.jobs) * 100) : null;
  const took = s.after.cents - s.before.cents;
  return `${s.job} went from ${money(s.from_cents)} to ${money(s.to_cents)} (+${pct}%) on ${day(s.since)}. In the ${s.days} days before: ${s.before.jobs} jobs, ${money(s.before.cents)}. In the ${s.days} days after: ${s.after.jobs} jobs (${jobs == null ? "n/a" : `${jobs >= 0 ? "+" : ""}${jobs}%`}), ${money(s.after.cents)} (${took >= 0 ? "+" : "−"}${money(Math.abs(took))}). The season is not taken out.`;
}

// ================================================================ money moves --
/** A proposal the referee would take: checked by its rules, and by the owner's own lines where a file is on hand. */
async function ready(move, today, ctx) {
  const checked = check(move, today);
  const cites = await verifyRests(checked, ctx);
  return cites.problems.length ? null : { proposal: checked, checked_against_files: cites.checked.length > 0 };
}

export async function moneyMoves(args, ctx) {
  const today = (ctx.now?.() ?? new Date()).toISOString().slice(0, 10);
  const [statement, invoices] = await Promise.all([onFile(ctx, "bank_statement"), onFile(ctx, "invoices")]);
  const moves = [];
  const skipped = [];

  // a fixed charge that rose: ask to go back, then one other quote
  if (statement?.read) {
    const a = bank.analyseStatement(statement.read);
    for (const r of a.rose) {
      const s = a.recurring.find((x) => x.key === r.key);
      const afterLines = (s?.amounts ?? []).filter((o) => o.date >= r.since).map((o) => statement.read.rows.find((row) => row.date === o.date && row.cents === -o.cents && row.key === r.key)?.line).filter(Boolean);
      const who = cleanName(r.payee);
      const rise = r.perMonthCents / 100;
      const prop = await ready({
        kind: "cost", move: `Call ${who}: ask what changed, and ask to go back to ${money(r.fromCents)} a month; then get one other quote for the same cover.`,
        expected_usd: Math.round(rise * 100) / 100, low_usd: 0, high_usd: Math.round(rise * 100) / 100, per: "month",
        grade: { kind: "direct", on: `the next statement: what ${who} charges against ${money(r.toCents)} today`, by: isoPlus(today, 45) },
        rests_on: [{ file: "bank statement", lines: afterLines.slice(0, 20), says: `${who}, ${money(r.toCents)} every month` }],
      }, today, ctx).catch(() => null);
      moves.push({ kind: "a bill that rose", what: `${who}: ${money(r.fromCents)} → ${money(r.toCents)} since ${day(r.since)}`, usd_a_year: rise * 12, range: `$0 to ${money(r.perMonthCents * 12)} a year`,
        how: "if it goes back: the next statement shows it", from: "your bank statement", lines: afterLines, estimate: false, ...(prop ?? { proposal: null }) });
    }
  } else skipped.push("bills that rose: no bank statement on file");

  // a raise on the biggest job, sized on what the invoices show was done, with the owner's own last raise beside it
  // the full export, when passed, holds more than the copy on file (every invoice, and any earlier raise)
  const passed = typeof args.invoices_csv === "string" && args.invoices_csv.trim() ? (() => { try { return bank.readInvoices(args.invoices_csv); } catch { return null; } })() : null;
  const invRead = passed ?? invoices?.read ?? null;
  const invFrom = passed ? "the invoicing export you passed" : "your invoices";
  // a citation of the passed export is not checked against the copy on file, whose lines differ
  const invFile = passed ? "the export you passed" : "invoices";
  if (invRead) {
    const inv = bank.analyseInvoices(invRead);
    const steps = priceSteps(invRead);
    const top = inv.jobs.filter((j) => j.count >= 3).sort((x, y) => y.cents - x.cents)[0];
    if (top && invRead.days >= 28) {
      const step = steps.find((s) => bank.jobKey(s.job) === top.key) ?? null;
      const perMonth = Math.round(top.perMonth * 10) / 10;
      const price = top.medianCents / 100;
      const low = Math.round(price * 0.05 * perMonth * 100) / 100, high = Math.round(price * 0.10 * perMonth * 100) / 100;
      const lastLines = [...top.lines].sort((x, y) => y - x).slice(0, 12);
      const prop = await ready({
        kind: "price", move: `Raise ${top.name} from ${money(top.medianCents)} by 5% to 10%, and keep doing as many.`,
        expected_usd: Math.round(((low + high) / 2) * 100) / 100, low_usd: low, high_usd: high, per: "month",
        grade: { kind: "price_realised", on: `invoices: what customers paid for ${top.name} and how many were done, 6 weeks after against 6 weeks before`, by: isoPlus(today, 63) },
        rests_on: [{ file: invFile, lines: lastLines, says: `${top.name}, ${money(top.medianCents)}, ${perMonth} a month` }],
      }, today, ctx).catch(() => null);
      moves.push({ kind: "a raise", what: `${top.name} at ${money(top.medianCents)}, ${perMonth} a month on your invoices`, usd_a_year: ((low + high) / 2) * 12,
        range: `${money(low * 1200)} to ${money(high * 1200)} a year`, how: "your invoices: price paid and jobs done, 6 weeks after against 6 before", from: invFrom,
        lines: top.lines, estimate: true, evidence: step ? stepText(step) : "Your invoices show no earlier raise on this job, so there is no test of your own to read yet.", ...(prop ?? { proposal: null }) });
    }
  } else skipped.push("a raise: no invoices on file");

  // money owed and regulars gone quiet, from an export with customers on it
  if (typeof args.invoices_csv === "string" && args.invoices_csv.trim()) {
    const read = customersOf(args.invoices_csv);
    const t = moneyOnTable(read, { today: ctx.now?.() ?? new Date() });
    if (t.owed.length) {
      const all = t.owed.flatMap((o) => o.invoices.map((i) => i.line));
      const prop = await ready({
        kind: "other", move: `Send a reminder to the ${t.owed.length} customer${t.owed.length === 1 ? "" : "s"} past due, from your own phone, with the texts money_on_the_table wrote.`,
        expected_usd: t.owedCents / 100, low_usd: 0, high_usd: t.owedCents / 100, per: "once",
        grade: { kind: "direct", on: "the bank: payments from those customers arriving", by: isoPlus(today, 30) },
        rests_on: [{ file: "customer export you passed", lines: all.slice(0, 50), says: `${t.owed.length} customers past due, ${money(t.owedCents)} in all` }],
      }, today, ctx).catch(() => null);
      moves.push({ kind: "money owed", what: `${t.owed.length} customers past due`, usd_once: t.owedCents / 100, range: `$0 to ${money(t.owedCents)}, once`,
        how: "the bank: the payments arriving", from: "the customer export you passed", lines: all, estimate: false, ...(prop ?? { proposal: null }) });
    }
    if (t.quiet.length) {
      const all = t.quiet.flatMap((q) => q.lines);
      const month = Math.round(t.quietCents / 12) / 100;
      const prop = await ready({
        kind: "other", move: `Text the ${t.quiet.length} regular${t.quiet.length === 1 ? "" : "s"} who stopped coming, with the texts money_on_the_table wrote, and book the ones who answer.`,
        expected_usd: Math.round((month / 2) * 100) / 100, low_usd: 0, high_usd: month, per: "month",
        grade: { kind: "forecast_check", on: "your invoices: visits booked from those customers", by: isoPlus(today, 60) },
        rests_on: [{ file: "customer export you passed", lines: all.slice(0, 50), says: `${t.quiet.length} regulars gone quiet, ${money(t.quietCents)} a year at their pace` }],
      }, today, ctx).catch(() => null);
      moves.push({ kind: "regulars gone quiet", what: `${t.quiet.length} regulars past their own usual return`, usd_a_year: t.quietCents / 100, range: `$0 to ${money(t.quietCents)} a year, if all come back`,
        how: "your invoices: visits booked from them", from: "the customer export you passed", lines: all, estimate: true, ...(prop ?? { proposal: null }) });
    }
  } else skipped.push("money owed and regulars gone quiet: pass your invoicing export with customer names as invoices_csv (the copy on file keeps no names)");

  const worth = (m) => m.usd_once ?? m.usd_a_year ?? 0;
  moves.sort((x, y) => worth(y) - worth(x));
  const aYear = moves.filter((m) => m.usd_a_year).reduce((s, m) => s + m.usd_a_year, 0);
  const once = moves.filter((m) => m.usd_once).reduce((s, m) => s + m.usd_once, 0);
  const text = join(
    "## Money moves, biggest first",
    moves.length ? `Your files support ${moves.length} move${moves.length === 1 ? "" : "s"}: ${aYear ? `${money(Math.round(aYear * 100))} a year at the middle of their ranges` : ""}${aYear && once ? ", plus " : ""}${once ? `${money(Math.round(once * 100))} owed to you now` : ""}. Each figure is from the file named; a raise and a regular's return are estimates.` : "Your files on hand support no move yet.",
    moves.length ? table(["Move", "Worth", "Range", "Graded on", "From"], moves.map((m) => [m.what, m.usd_once != null ? `${money(Math.round(m.usd_once * 100))} once` : `${money(Math.round(m.usd_a_year * 100))} a year${m.estimate ? " (estimate)" : ""}`, m.range, m.how, m.from])) : "",
    ...moves.filter((m) => m.evidence).map((m) => `**Your own last raise:** ${m.evidence}`),
    moves.some((m) => m.proposal) ? `Each move with "ready" below carries a proposal that already passes the referee's rules${moves.some((m) => m.checked_against_files) ? " and your own lines" : ""}: agree it with the owner, then send it with propose_move as it stands, or change any figure first.\n\n${moves.map((m, i) => `${i + 1}. ${m.what}: ${m.proposal ? "ready" : "no proposal (it did not pass a check)"}`).join("\n")}` : "",
    skipped.length ? `Not looked at: ${skipped.join("; ")}.` : "",
    "Every move is yours to make or leave. A proposal is not a call until Hagen calls it.",
  );
  return { text, data: { moves, usd_a_year_middle: Math.round(aYear * 100) / 100, usd_owed_now: Math.round(once * 100) / 100, not_looked_at: skipped } };
}
