/**
 * The checks, as the connector answers them (lib/checks.js runs them, lib/deal.js prices a deal):
 *
 *   everyCheckAnswer   every check on the files the owner sent Hubricon (and the invoicing export with names,
 *                      when the owner's AI passes it): what each found in dollars, with its lines; the numbers worth
 *                      knowing; what ran clean; what each check still needs. A finding that can be graded on
 *                      the owner's own later files carries a proposal, checked against the referee's rules and their
 *                      own lines, ready for propose_move once the owner says yes.
 *   dealAnswer         a job or a buyer's ask: what it keeps, its cash floor and its full-cost floor (fixed
 *                      costs by the hour, from the statement when billable hours are given), and, given
 *                      the deposit and terms, the days it leaves the owner out of pocket.
 *   affordAnswer       a big payment against the owner's own worst month on the statement.
 *
 * Nothing here writes, sends or stores, except what propose_move stores when the owner's AI sends a proposal.
 */
import * as bank from "../bank.js";
import { money } from "../start.js";
import { readCustomers } from "../money.js";
import { cleanName } from "../reading.js";
import { fixedCosts, runChecks } from "../checks.js";
import { DealError, canIAfford, daysToCash, dealFloor } from "../deal.js";
import { onFile, passedExport } from "./check.js";
import { ready } from "./moves.js";
import { source } from "./files.js";
import { ToolError } from "./protocol.js";
import { join, lines, masked, table } from "./report.js";

const DAY_MS = 86400000;
const isoPlus = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const r2 = (x) => Math.round(x * 100) / 100;

/** The proposal a gradable finding carries, or null when it does not pass a check. */
async function proposalFor(f, today, ctx, read) {
  const byLine = new Map((read?.rows ?? []).map((r) => [r.line, r]));
  if (f.id === "double_paid") {
    const who = cleanName(f.payee);
    return ready({
      kind: "cost", move: `Ask ${who} whether the two payments of ${money(f.cents)} paid one bill twice, and if so for ${money(f.cents)} back.`,
      expected_usd: r2(f.cents / 200), low_usd: 0, high_usd: f.cents / 100, per: "once",
      grade: { kind: "direct", on: `${f.call.on}. $0 if they were two real purchases. The expected figure is the middle of the range, not a rate`, by: isoPlus(today, 45) },
      rests_on: [{ file: "bank statement", lines: f.lines, says: `${who}, ${money(f.cents)} twice` }],
    }, today, ctx).catch(() => null);
  }
  if (f.id === "one_price") {
    const j = f.call.job;
    const rows = j.lines.map((n) => byLine.get(n)).filter(Boolean);
    if (!rows.length) return null;
    const lo = rows.reduce((a, b) => (b.cents < a.cents ? b : a)), hi = rows.reduce((a, b) => (b.cents > a.cents ? b : a));
    const cite = [...new Set([lo.line, hi.line, ...rows.map((r) => r.line).sort((a, b) => b - a)])].slice(0, 20);
    // a month of the lift at the file's pace, from $0 (jobs lost to it take it all back) to every one billed at the middle
    const high = r2(f.usd.high / 12);
    if (!(high > 0)) return null;
    return ready({
      kind: "price", move: `Bill ${j.name} at ${money(f.call.newCents)} every time (it was billed from ${money(lo.cents)} to ${money(hi.cents)}); extra work goes on its own line.`,
      expected_usd: r2(high / 2), low_usd: 0, high_usd: high, per: "month",
      grade: { kind: "price_realised", on: `${f.call.on}. The expected figure is the middle of the range, not a rate`, by: isoPlus(today, 63) },
      rests_on: [{ file: "invoices", lines: cite, says: `${j.name}, billed ${money(lo.cents)} to ${money(hi.cents)}` }],
    }, today, ctx).catch(() => null);
  }
  return null;
}

const usdLine = (u, est) => {
  if (!u) return "";
  const v = (x) => `${est ? "about " : ""}${money(Math.round(x * 100))}`;
  return u.per === "once" ? `up to ${v(u.high)}, once` : u.per === "span" ? `up to ${v(u.high)} ${u.span}` : `up to ${v(u.high)} a year`;
};

export async function everyCheckAnswer(args, ctx) {
  const today = (ctx.now?.() ?? new Date()).toISOString().slice(0, 10);
  const [st, inv] = await Promise.all([onFile(ctx, "bank_statement"), onFile(ctx, "invoices")]);
  let customers = null;
  if (typeof args.invoices_csv === "string" && args.invoices_csv.trim()) {
    try { customers = { read: readCustomers(args.invoices_csv), csv: args.invoices_csv }; } catch (err) {
      throw new ToolError(`The export passed as invoices_csv cannot be read for customers: ${err.message}`);
    }
    ctx.passed = passedExport(args.invoices_csv);
  }
  const given = {
    materials: (args.materials_payees ?? []).map(String).filter(Boolean),
    leadJobs: Object.fromEntries((args.lead_jobs ?? []).map((x) => [String(x.payee), Number(x.jobs_a_month)])),
  };
  const r = runChecks({ statement: st?.read ?? null, invoices: inv?.read ?? null, customers, given });
  for (const f of r.found) {
    if (!f.call) continue;
    const got = await proposalFor(f, today, ctx, f.id === "double_paid" ? st?.read : inv?.read);
    if (got) Object.assign(f, got);
  }
  const monthTable = [...r.found, ...r.facts].find((f) => f.table)?.table ?? null;
  const head = r.found.length
    ? `${r.found.length} check${r.found.length === 1 ? "" : "s"} found money in your files, biggest first. Each figure is read from the file named; an estimate says so and is shown to the $10. A figure is what is at stake, not a forecast: each range starts at $0.`
    : "No check found money in the files on hand; the numbers worth knowing and what each check needs are below.";
  const text = join(
    "## Every check",
    head,
    r.found.length ? table(["Check", "What it found", "At stake", "From"], r.found.map((f) => [f.title, f.what, usdLine(f.usd, f.estimate), `${f.from}, ${lines(f.lines, 6)}`])) : "",
    ...r.found.map((f, i) => `**${i + 1}. ${f.title}.** ${f.ask}${f.note ? ` ${f.note}` : ""}${f.proposal ? " A proposal is ready for propose_move once the owner agrees." : ""}\n\n_The idea: ${f.idea}._`),
    r.facts.length ? ["### Worth knowing", ...r.facts.map((f) => `- **${f.title}.** ${f.what}${f.ask ? ` ${f.ask}` : ""} (${f.from}, ${lines(f.lines, 6)})`)].join("\n") : "",
    monthTable ? "Gross profit per payroll dollar, by whole month:" : "",
    monthTable ? table(["Month", "Money earned in", "Parts and materials", "Payroll earned", "Gross profit per payroll dollar", "Jobs", "Payroll per job"],
      monthTable.map((m) => [m.month, money(Math.round(m.in_usd * 100)), money(Math.round(m.materials_usd * 100)), money(Math.round(m.payroll_usd * 100)), money(Math.round(m.gross_profit_per_payroll_dollar * 100)), m.jobs ?? "—", m.payroll_per_job_usd != null ? money(Math.round(m.payroll_per_job_usd * 100)) : "—"]), 12) : "",
    r.quiet.length ? ["### Ran clean", ...r.quiet.map((q) => `- ${q.title}: ${q.looked_for}.`)].join("\n") : "",
    r.cannot.length ? ["### Needs a file or a number", ...r.cannot.map((q) => `- ${q.title}: needs ${q.needs}.`)].join("\n") : "",
    "check_a_deal prices a job or a buyer's ask before the owner says yes; can_i_afford_this weighs a big payment against the owner's worst month. Every move is the owner's to make or leave. A proposal is not a call until Hagen calls it.",
  );
  const strip = ({ call, payee, cents, ...f }) => f;
  return {
    text: masked(text),
    data: masked({ found: r.found.map(strip), worth_knowing: r.facts, ran_clean: r.quiet, needs: r.cannot, at_stake_is: "what is at stake, read from the file or estimated, not a forecast" }),
  };
}

export async function dealAnswer(args, ctx) {
  try {
    let overheadPerHour = args.overhead_per_hour ?? null;
    let overheadFrom = overheadPerHour != null ? "as given" : null;
    if (overheadPerHour == null && args.billable_hours_a_month) {
      const st = await onFile(ctx, "bank_statement");
      if (st?.read) {
        const fixed = fixedCosts(st.read).cents;
        if (fixed) { overheadPerHour = r2(fixed / 100 / Number(args.billable_hours_a_month)); overheadFrom = `your statement's fixed charges, ${money(fixed)} a month, over the ${args.billable_hours_a_month} billable hours a month given`; }
      }
    }
    const floor = dealFloor({ ...args, overhead_per_hour: overheadPerHour });
    const cash = args.deposit_percent != null || args.terms_days != null
      ? daysToCash({ price: args.price, parts: args.parts, labor: r2(args.hours * args.cost_per_hour + (args.other ?? 0)), deposit_percent: args.deposit_percent ?? 0, job_days: args.job_days ?? 1, terms_days: args.terms_days ?? 0, parts_day: args.parts_day ?? 0 })
      : null;
    const text = join(
      "## The deal",
      `**${floor.verdict}**`,
      floor.steps.map((s) => `- ${s}`).join("\n"),
      overheadFrom ? `Fixed costs an hour: ${money(Math.round(overheadPerHour * 100))}, from ${overheadFrom}.` : "Give billable_hours_a_month (with a bank statement on file) or overhead_per_hour to see the price that also carries fixed costs.",
      "Two floors, two books: the cash floor (Goldratt, The Haystack Syndrome) is right for hours that would otherwise sit empty, because fixed costs are paid either way; the full-cost floor (Church; Kaplan and Anderson) is right for the usual price, because over a month every job together has to pay them.",
      cash ? join("### Days to cash", `**${cash.verdict}**`, table(["Day", "What", "Dollars", "Running"], cash.timeline.map((e) => [e.day, e.what, money(Math.round(e.usd * 100)), money(Math.round(e.running_usd * 100))]))) : "",
      "Every figure is the arithmetic of the numbers given. The owner decides.",
    );
    return { text, data: { ...floor, overhead_per_hour_usd: overheadPerHour, overhead_from: overheadFrom, days_to_cash: cash } };
  } catch (err) {
    if (err instanceof DealError) throw new ToolError(err.message);
    throw err;
  }
}

export async function affordAnswer(args, ctx) {
  try {
    let read = null, origin = null;
    if (args.csv || args.from_upload) {
      const src = await source(args, ctx, "bank_statement");
      read = bank.readStatement(src.csv);
      origin = src.origin;
    }
    const a = canIAfford(args, read);
    const text = join(
      "## Can I afford this?",
      `**${a.verdict}**`,
      a.steps.map((s) => `- ${s}`).join("\n"),
      read ? "Your worst and middle whole months are read from the statement: money earned in less money out, moves between your own accounts left out. A month like the worst one can come again; the statement cannot say when." : "Pass the statement (csv or from_upload) to test it against your own worst month.",
      origin ?? "",
    );
    return { text: masked(text), data: a };
  } catch (err) {
    if (err instanceof DealError) throw new ToolError(err.message);
    throw err;
  }
}
