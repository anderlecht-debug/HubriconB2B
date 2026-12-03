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
import { readCustomers, readTyped, moneyOnTable, RULES, textFor } from "../money.js";
import { cleanName } from "../reading.js";
import { ToolError } from "./protocol.js";
import { check } from "./move.js";
import { onFile, passedExport, verifyRests } from "./check.js";
import { costCreep, creepText, roseMove, span } from "./maths.js";
import { givenFrom, runChecks } from "../checks.js";
import { day, join, lines, table } from "./report.js";

const money = start.money;
const DAY_MS = 86400000;
const isoPlus = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
const MONTH_DAYS = 365.25 / 12;

// =========================================================== money on the table --
/** What an export without balances is told: which export carries them, by the software owners use. */
export const NO_BALANCE = "**This export has no balance, paid or status column, so it cannot show who owes you.** Your invoicing software's invoice list with what is still owed on each does: a column named Balance, Open balance, Amount due, Paid or Status.";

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
  // the same export every other tool takes as invoices_csv
  if (!args.csv && args.invoices_csv) args = { ...args, csv: args.invoices_csv };
  if (!args.csv && !args.typed) throw new ToolError("Give csv (the owner's invoicing export, with customer names) or typed (one person a line: \"Johnson 450\").");
  // names and amounts typed in (one a line) are read the way hubricon.com/money reads them: each is owed now
  let read;
  if (args.csv) read = customersOf(args.csv);
  else { try { read = readTyped(args.typed, today); } catch (err) { throw new ToolError(err.message); } }
  const t = moneyOnTable(read, { today });
  const typed = read.columns?.customer === "typed";
  // a pay link goes into a text only when it is an https link: the owner's own, never anything else
  const me = { name: args.owner_name ?? "", business: args.business ?? "", payLink: /^https:\/\/\S+$/.test(args.pay_link ?? "") ? args.pay_link : "" };
  const owed = t.owed.map((o) => ({ ...o, text: textFor("owed", o, me) }));
  const quiet = t.quiet.map((q) => ({ ...q, text: textFor("quiet", q, me) }));
  // an export with no balance, paid or status column cannot show payment: it says so, and names the export that does
  const blind = !read.owedKnown;
  const head = [
    blind ? NO_BALANCE : t.owedCents ? `**${money(t.owedCents)} is past due**, from ${owed.length} customer${owed.length === 1 ? "" : "s"}.` : "Nothing in this file is past due.",
    !blind && t.notDueCents ? `${money(t.notDueCents)} more is billed and not due yet.` : "",
    quiet.length ? `**${quiet.length} regular${quiet.length === 1 ? "" : "s"} stopped coming**: ${money(t.quietCents)} a year at their own pace.` : "",
  ].filter(Boolean).join(" ");
  // what is owed by age: the newest are listed apart, so the reminders that are easiest to answer go first
  const band = (lo, hi) => owed.filter((o) => o.days >= lo && o.days <= hi);
  const bands = [["up to 30 days past due", band(0, 30)], ["31 to 90 days", band(31, 90)], ["over 90 days", band(91, Infinity)]].filter(([, xs]) => xs.length);
  const ages = !blind && bands.length > 1 ? `By age: ${bands.map(([k, xs]) => `${k}, ${money(xs.reduce((s, o) => s + o.cents, 0))} from ${xs.length}`).join("; ")}.` : "";
  const text = join(
    "## Money on the table",
    typed
      ? `From the names typed in: ${read.rows.length} ${read.rows.length === 1 ? "person" : "people"}, each owed now. Read in memory; nothing was stored, and Hubricon sends nothing.${read.unread?.length ? ` Not read, so not on the list: ${read.unread.map((l) => `"${l}"`).join(", ")}.` : ""}`
      : `From ${args.file_name ?? "your invoices"}: ${read.rows.length} invoices, ${day(read.first)} to ${day(read.last)}. Read in memory; nothing was stored, and Hubricon sends nothing.`,
    head,
    ages,
    !blind && owed.length ? ["### Who owes you, largest first", table(["Customer", "Owed", "Past due by", "Invoices", "Rows"],
      owed.map((o) => [o.customer, money(o.cents), `${o.days} day${o.days === 1 ? "" : "s"}`, o.invoices.map((i) => `${i.job ?? "invoice"} ${day(i.date)}`).join("; "), lines(o.invoices.map((i) => i.line), 4)]), 20)].join("\n\n") : "",
    !blind && owed.length ? ["### A text for each, in your voice", "Drafts for you to send from your own phone; change any word. Never a late fee, never a threat.",
      owed.slice(0, 10).map((o) => `- **${o.customer}:** "${o.text}"`).join("\n")].join("\n\n") : "",
    quiet.length ? ["### Regulars who stopped coming", table(["Customer", "Visits", "Came every", "Last seen", "Gone", "A year at their pace", "Rows"],
      quiet.map((q) => [q.customer, String(q.visits), `${q.every} days`, day(q.last), `${q.since} days`, money(q.yearCents), lines(q.lines, 4)]), 20),
      quiet.slice(0, 10).map((q) => `- **${q.customer}:** "${q.text}"`).join("\n")].join("\n\n") : "",
    t.underAYear && quiet.length ? "Your file covers under a year, so a customer who only comes in one season can look gone." : "",
    // with no regular gone quiet, say what was looked at, so silence is never read as an answer
    !quiet.length && !typed ? (() => {
      const days = new Map();
      for (const r of read.rows) { const k = r.customer.toUpperCase(); if (!days.has(k)) days.set(k, new Set()); days.get(k).add(r.date); }
      const regulars = [...days.values()].filter((d) => d.size >= 3).length;
      return regulars
        ? `Regulars gone quiet: ${regulars} customer${regulars === 1 ? " came" : "s came"} on 3 separate days or more, and each is inside their own usual return, by the rule below.`
        : `Regulars gone quiet: every customer in this file came on fewer than 3 separate days, and the rule below needs 3 visits to know a customer's usual return.${t.underAYear ? " A 12-month export shows more of them." : ""}`;
    })() : "",
    `The rules: ${RULES.owed} ${RULES.quiet}`,
    "Proposing a reminder round to the referee: money_moves puts it in a proposal ready to send with propose_move.",
  );
  return {
    text,
    data: {
      file: { name: args.file_name ?? null, invoices: read.rows.length, first: read.first, last: read.last },
      owed_known: !blind, owed_usd: blind ? null : t.owedCents / 100, not_due_usd: blind ? null : t.notDueCents / 100, quiet_usd_a_year: t.quietCents / 100,
      owed: (blind ? [] : owed).map((o) => ({ customer: o.customer, usd: o.cents / 100, days_past_due: o.days, invoices: o.invoices.map((i) => ({ line: i.line, date: i.date, due: i.due, job: i.job, usd: i.cents / 100 })), text: o.text })),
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
/** A raise across price tiers (bank.tierChange, two tiers or more), said. */
function tierStep(rows) {
  const t = bank.tierChange(rows, 2);
  return t ? { ...t, tiers: `each of its usual prices rose: ${t.B.map((b, k) => `${money(b)} → ${money(t.A[k])}`).join(", ")}` } : null;
}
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
    // a job priced by its size moves with the size, never by a raise read off its bills
    if (rows.filter((r) => bank.sizeOf(r.description)).length >= rows.length / 2) continue;
    let step = null;
    for (let i = 2; i <= rows.length - 2; i++) {
      const before = rows.slice(0, i), after = rows.slice(i);
      const p1 = before[before.length - 1].cents;
      if (before[before.length - 2].cents !== p1) continue;
      const p2 = after[0].cents;
      if (!(p2 > p1 * 1.02)) continue;
      // it held: every later bill at the new price or more, and the new price at least twice
      // most of the later bills at the new price: a few customers kept at the old price never hide the raise
      if (after.filter((r) => r.cents === p2).length < 2 || after.filter((r) => r.cents < p2).length > after.length * 0.25) continue;
      // a usual price on each side: most invoices before at the old price, most after at the new, so a job priced by the
      // unit (refrigerant by the pound) or quoted each time never reads as a raise
      const near = (xs, p) => xs.filter((r) => Math.abs(r.cents - p) <= p * 0.02).length / xs.length;
      if (near(before, p1) < 0.6 || near(after, p2) < 0.6) continue;
      step = { i, p1, p2, since: after[0].date };
    }
    // one job at several customers' own prices (mowing at $225, $240 and $255 by lot size) raised together: every usual
    // price before has a higher usual price after, and few bills cross the line
    if (!step && rows.length >= 20) step = tierStep(rows);
    if (!step) continue;
    const firstDay = rows[0].date, lastDay = rows[rows.length - 1].date;
    const span = Math.min(90, Math.floor(dayNo(step.since) - dayNo(firstDay)), Math.floor(dayNo(lastDay) - dayNo(step.since)) + 1);
    if (span < 28) continue;
    const until = isoPlus(step.since, span);
    const afterRows = rows.filter((r) => r.date >= step.since && r.date < until);
    // a job off for the winter before the raise: the weeks just before hold almost nothing, so the before is the last
    // stretch it was billed in, said so
    let end = step.since, from = isoPlus(step.since, -span);
    let beforeRows = rows.filter((r) => r.date >= from && r.date < end);
    let offSeason = null;
    if (beforeRows.length < afterRows.length * 0.25 && step.i > 0) {
      const lastBilled = rows[step.i - 1].date;
      end = isoPlus(lastBilled, 1); from = isoPlus(end, -span);
      if (from < firstDay) from = firstDay;
      beforeRows = rows.filter((r) => r.date >= from && r.date < end);
      offSeason = lastBilled;
    }
    const perMonth = (n) => Math.round((n / span) * MONTH_DAYS * 10) / 10;
    // the other jobs in the same weeks, whose price did not move: what the time of year did to the work
    // as a whole, so the raise's own effect is read against them, not against nothing
    const key = bank.jobKey(j.name);
    const others = sold.filter((r) => (bank.jobKey(r.description) || "") !== key);
    const otherBefore = others.filter((r) => r.date >= from && r.date < end).length;
    const otherAfter = others.filter((r) => r.date >= step.since && r.date < until).length;
    const relative = otherBefore && otherAfter && beforeRows.length
      ? Math.round(((afterRows.length / beforeRows.length) / (otherAfter / otherBefore) - 1) * 1000) / 10 : null;
    out.push({
      job: j.name, from_cents: step.p1, to_cents: step.p2, since: step.since, days: span, tiers: step.tiers ?? null, off_season_until: offSeason,
      before: { jobs: beforeRows.length, per_month: perMonth(beforeRows.length), cents: beforeRows.reduce((a, r) => a + r.cents, 0) },
      after: { jobs: afterRows.length, per_month: perMonth(afterRows.length), cents: afterRows.reduce((a, r) => a + r.cents, 0) },
      other_jobs: { before: otherBefore, after: otherAfter }, against_other_jobs_pct: relative,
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
  const head = `${s.job} went from ${money(s.from_cents)} to ${money(s.to_cents)} (+${pct}%) on ${day(s.since)}${s.tiers ? ` (the middle bill; ${s.tiers})` : ""}. ${s.off_season_until ? `It was not billed in the weeks just before the raise, so the before is the last ${s.days} days it was billed, to ${day(s.off_season_until)} (a different season, so read the change with that in mind)` : `In the ${s.days} days before`}: ${s.before.jobs} jobs, ${money(s.before.cents)}. In the ${s.days} days after: ${s.after.jobs} jobs (${jobs == null ? "n/a" : `${jobs >= 0 ? "+" : ""}${jobs}%`}), ${money(s.after.cents)} (${took >= 0 ? "+" : "−"}${money(Math.abs(took))}).`;
  if (s.against_other_jobs_pct == null) return `${head} The season is not taken out: no other jobs fall in the same weeks to read it against.`;
  const o = s.other_jobs;
  const otherPct = Math.round(((o.after - o.before) / o.before) * 100);
  const rel = s.against_other_jobs_pct;
  // the other jobs are a weak control for a job that follows the weather more than they do: each read says what it cannot rule out
  const read = Math.abs(rel) < 5
    ? `about the same as the other jobs. That is what a raise that cost few jobs looks like`
    : rel < 0 ? `${Math.abs(rel)}% below what the other jobs' change would give. That is what a raise that cost jobs looks like, and also what a job less seasonal than the others looks like`
      : `${rel}% above what the other jobs' change would give. That is what a raise that cost few jobs looks like, and also what a job more seasonal than the others looks like`;
  return `${head} Your other jobs, whose price did not move, went from ${o.before} to ${o.after} in the same weeks (${otherPct >= 0 ? "+" : ""}${otherPct}%), so the time of year moved the work too. Against them, ${s.job} came out ${read}: these invoices cannot tell the two apart. A year more of invoices, the same weeks a year apart, can. A read from your own invoices, not a forecast.`;
}

// ================================================================ money moves --
// ============================================================ what my changes did --
const CYCLE = { weekly: 7, biweekly: 14, monthly: 30.44, quarterly: 91.31, yearly: 365.25 };
export const CHANGE_RULE = "A charge started when its first payment came more than one and a half of its own intervals after the statement begins; it stopped when its last came more than one and a half of its intervals before the statement ends. A price change on the invoices is a job billed at one price at least twice, then a higher one at least twice that held.";

/** The fixed charges the owner started or stopped inside the statement, with what each costs or saves a year. */
const SUPPLY_LIKE = /\b(?:SUPPLY|SUPPLIES|SUPP|DIST\w*|WHOLESALE|FERGUSON|JOHNSTONE|WINSUPPLY|GRAINGER|HOME DEPOT|LOWES|GRAYBAR|CED|REXEL|SITEONE|HAJOCA|SHERWIN\w*|ABC SUPPLY|CARRIER ENTERPRISE)\b/;
// a lead service billed by the lead varies; one billed the same each month is a plan, and a plan stopped is a change
const LEAD_LIKE = /\b(?:ANGI|THUMBTACK|YELP|GOOGLE|HOMEADVISOR|NEXTDOOR|PORCH|NETWORX|MODERNIZE|LEADS?)\b/;
// a loan or a credit line paid down is a debt paid off, never a charge stopped
const DEBT_LIKE = /\b(?:LOC|LOAN|LINE OF CREDIT|CREDIT LINE|EIDL|SBA|NOTE|FINANCIAL|FINANCE|CREDIT|CAPITAL|ONDECK|LENDING)\b/;
export function chargeChanges(a, read) {
  const out = [];
  for (const s of a.recurring) {
    const days = CYCLE[s.cadence];
    // a supplier bought as needed, a lead budget and a person paid by Zelle (a seasonal helper) are not fixed charges
    if (!days || s.payroll || s.financing || DEBT_LIKE.test(s.key) || SUPPLY_LIKE.test(s.key) || /^(?:ZELLE|VENMO|CASH ?APP|CHECK)\b/.test(s.key)) continue;
    if (LEAD_LIKE.test(s.key) && new Set((s.amounts ?? []).map((x) => x.cents)).size > 1) continue;
    // stopped only after three charges or more: two are too few to call a plan. A payee still paid near the file's
    // end, at any amount, has not stopped
    const lastAny = read.rows.filter((r) => r.key === s.key && r.cents < 0).reduce((d, r) => (r.date > d ? r.date : d), s.lastDate);
    const stopped = s.count >= 3 && bank.dayOf(read.last) - bank.dayOf(lastAny) > 1.5 * days;
    const started = bank.dayOf(s.firstDate) - bank.dayOf(read.first) > 1.5 * days;
    if (!stopped && !started) continue;
    // a charge that both started and stopped inside the file ran for part of the year (a season's ads, a trial): named
    // as that, never as a charge stopped worth a year
    if (stopped && started) {
      out.push({ payee: s.payee, every: s.every, cents: s.lastCents, perMonthCents: s.perMonthCents, part: { from: s.firstDate, to: s.lastDate, count: s.count }, lines: s.lines });
      continue;
    }
    // the money that has not gone out since it stopped, counted to the statement's end at its own pace
    // the charges that would have come and did not: whole cycles passed since the last one, at its last amount
    const since = stopped ? Math.floor((bank.dayOf(read.last) - bank.dayOf(s.lastDate)) / days) * s.lastCents : 0;
    out.push({ payee: s.payee, every: s.every, cents: s.lastCents, perMonthCents: s.perMonthCents, started: started ? s.firstDate : null, stopped: stopped ? s.lastDate : null,
      sinceCents: since, lines: s.lines });
  }
  return out.sort((x, y) => y.perMonthCents - x.perMonthCents);
}

/**
 * what_my_changes_did: every change the owner made that the files show, and what followed: each price
 * he raised (his jobs before and after, against his other jobs), each fixed charge he stopped (what has
 * not gone out since) or started (what it costs a year). Hindsight from his own files, not proof.
 */
export async function changesAnswer(args, ctx) {
  const [statement, invoices] = await Promise.all([onFile(ctx, "bank_statement"), onFile(ctx, "invoices")]);
  const passed = typeof args.invoices_csv === "string" && args.invoices_csv.trim() ? (() => {
    try { return bank.readInvoices(args.invoices_csv); } catch (err) { throw new ToolError(`invoices_csv does not read as invoices: ${err.message}`); }
  })() : null;
  const inv = passed ?? invoices?.read ?? null;
  const steps = inv ? priceSteps(inv) : [];
  const analysis = statement?.read ? bank.analyseStatement(statement.read) : null;
  const charges = analysis ? chargeChanges(analysis, statement.read) : [];
  const rose = analysis?.rose ?? [];
  const stopped = charges.filter((c) => c.stopped), started = charges.filter((c) => c.started && !c.stopped), part = charges.filter((c) => c.part);
  const invFrom = passed ? "the invoicing export you passed" : invoices ? `the invoices you sent Hubricon${invoices.sent ? ` on ${day(invoices.sent)}` : ""}` : null;
  const bankFrom = statement ? `the bank statement you sent Hubricon${statement.sent ? ` on ${day(statement.sent)}` : ""}` : null;
  const count = steps.length + stopped.length + started.length;
  const text = join(
    "## What your changes did",
    count ? `Your files show ${count} change${count === 1 ? "" : "s"} you made${[invFrom, bankFrom].filter(Boolean).length ? `, read from ${[invFrom, bankFrom].filter(Boolean).join(" and ")}` : ""}. Hindsight from your own files, not proof: they show what changed and what followed, not why.` : "",
    steps.length ? ["### Prices you raised", ...steps.map((s) => `- ${stepText(s)} (${lines(s.lines, 4)})`)].join("\n\n") : "",
    stopped.length ? ["### Charges you stopped", table(["Payee", "Was", "Every", "Last paid", "Not paid since, to the statement's end", "A year", "Rows"],
      stopped.map((c) => [cleanName(c.payee), money(c.cents), c.every, day(c.stopped), money(c.sinceCents), money(c.perMonthCents * 12), lines(c.lines, 4)]))].join("\n\n") : "",
    started.length ? ["### Charges you started", table(["Payee", "Amount", "Every", "First paid", "A year", "Rows"],
      started.map((c) => [cleanName(c.payee), money(c.cents), c.every, day(c.started), money(c.perMonthCents * 12), lines(c.lines, 4)]))].join("\n\n") : "",
    part.length ? `Ran for part of the file only (a season's plan or a trial; the file does not say which, so no saving is counted): ${part.map((c) => `${cleanName(c.payee)}, ${money(c.cents)} ${c.every}, ${day(c.part.from)} to ${day(c.part.to)} (${c.part.count} charges, ${lines(c.lines, 3)})`).join("; ")}.` : "",
    // with no change of the owner's own, say exactly what was looked for, and name the charges that rose on him, which are not his changes
    !count ? `Your files${[invFrom, bankFrom].filter(Boolean).length ? ` (${[invFrom, bankFrom].filter(Boolean).join(" and ")})` : ""} show no price you raised and no fixed charge you started or stopped, by the rules below. ${inv ? "" : "Invoices, sent through your upload link or passed as invoices_csv, add the prices you changed."}`.trim() : "",
    rose.length ? `Charges that rose on you, which are the payee's change, not yours: ${rose.map((r) => `${cleanName(r.payee)} ${money(r.fromCents)} → ${money(r.toCents)} since ${day(r.since)}`).join("; ")}. money_moves has a call ready for each.` : "",
    `The rules: ${CHANGE_RULE}`,
    count ? "A change you make from here on can be called before you make it: propose_move, and it is graded on your numbers instead of read back after." : "",
  );
  return {
    text,
    data: {
      price_changes: steps.map((s) => ({ job: s.job, from_usd: s.from_cents / 100, to_usd: s.to_cents / 100, since: s.since, days: s.days, before: s.before, after: s.after, other_jobs: s.other_jobs, against_other_jobs_pct: s.against_other_jobs_pct, lines: s.lines })),
      stopped: stopped.map((c) => ({ payee: c.payee, usd: c.cents / 100, every: c.every, last_paid: c.stopped, not_paid_since_usd: c.sinceCents / 100, usd_a_year: (c.perMonthCents * 12) / 100, lines: c.lines })),
      started: started.map((c) => ({ payee: c.payee, usd: c.cents / 100, every: c.every, first_paid: c.started, usd_a_year: (c.perMonthCents * 12) / 100, lines: c.lines })),
      rose_on_you: rose.map((r) => ({ payee: r.payee, from_usd: r.fromCents / 100, to_usd: r.toCents / 100, since: r.since })),
      rule: CHANGE_RULE, hindsight: true,
    },
  };
}

/** A proposal the referee would take: checked by its rules, and by the owner's own lines where a file is on hand. */
export async function ready(move, today, ctx) {
  const checked = check(move, today);
  const cites = await verifyRests(checked, ctx);
  return cites.problems.length ? null : { proposal: checked, checked_against_files: cites.checked.length > 0 };
}

export async function moneyMoves(args, ctx) {
  const today = (ctx.now?.() ?? new Date()).toISOString().slice(0, 10);
  const [statement, invoices] = await Promise.all([onFile(ctx, "bank_statement"), onFile(ctx, "invoices")]);
  const moves = [];
  const questions = [];
  const skipped = [];

  // a payment made twice, as every_check finds it: the firmest move a statement holds
  if (statement?.read) {
    // the owner's corrections from every_check hold here too: a crew put in payroll is never a payment made twice
    for (const f of runChecks({ statement: statement.read, given: givenFrom(args) }).found.filter((x) => x.id === "double_paid")) {
      const who = cleanName(f.payee);
      const prop = await ready({
        kind: "cost", move: `Ask ${who} whether the two payments of ${money(f.cents)} paid one bill twice, and if so for ${money(f.cents)} back.`,
        expected_usd: Math.round(f.cents / 2) / 100, low_usd: 0, high_usd: f.cents / 100, per: "once",
        grade: { kind: "direct", on: `${f.call.on}. $0 if they were two real purchases. The expected figure is the middle of the range, not a rate`, by: isoPlus(today, 45) },
        rests_on: [{ file: "bank statement", lines: f.lines, says: `${who}, ${money(f.cents)} twice` }],
      }, today, ctx).catch(() => null);
      moves.push({ kind: "a payment made twice", what: f.what, usd_once: f.cents / 100, year: [0, Math.round(f.cents / 2) / 100, f.cents / 100],
        range: `$0 if they were two real purchases, up to ${money(f.cents)} back, once`, how: "the next statement", from: "your bank statement", lines: f.lines, estimate: false, ...(prop ?? { proposal: null }) });
    }
  }
  // a fixed charge that rose: ask to go back, then one other quote
  if (statement?.read) {
    const a = bank.analyseStatement(statement.read);
    for (const r of a.rose) {
      const s = a.recurring.find((x) => x.key === r.key);
      const afterLines = (s?.amounts ?? []).filter((o) => o.date >= r.since).map((o) => statement.read.rows.find((row) => row.date === o.date && row.cents === -o.cents && row.key === r.key)?.line).filter(Boolean);
      const who = cleanName(r.payee);
      const rise = Math.round(r.perMonthCents) / 100;
      // the call is that it goes back: the whole rise, or a miss. A smaller cut lands below the range
      const prop = await ready({
        kind: "cost", move: `${roseMove(r)} The call: it goes back to ${money(r.fromCents)} a month.`,
        expected_usd: rise, low_usd: rise, high_usd: rise, per: "month",
        grade: { kind: "direct", on: `the next statement: ${who} at ${money(r.fromCents)} or less, against ${money(r.toCents)} today`, by: isoPlus(today, 45) },
        rests_on: [{ file: "bank statement", lines: afterLines.slice(0, 20), says: `${who}, ${money(r.toCents)} every month` }],
      }, today, ctx).catch(() => null);
      moves.push({ kind: "a bill that rose", what: `${who}: ${money(r.fromCents)} → ${money(r.toCents)} since ${day(r.since)}`, usd_a_year: rise * 12, year: [0, rise * 6, rise * 12],
        // the call is that it goes back; the owner's outcome can be $0 (they say no), so the range he sees starts there
        // said as the proposal carries it: one figure, landed or missed, so the range shown and the call drafted are one thing
        range: `The call: ${money(r.perMonthCents)} a month (${money(r.perMonthCents * 12)} a year), the bill back at ${money(r.fromCents)}, landed or missed. If they say no, it brings $0 and is a miss`,
        how: "the next statement", from: "your bank statement", lines: afterLines, estimate: false, ...(prop ?? { proposal: null }) });
    }
    // a supplier bought as needed whose share of the money in grew: a question worth asking, never a call yet. Its
    // grade would compare different months of the year, and stock bought ahead of the season would land it with no
    // move at all, so it is not ranked, totalled or proposed until a year of statements holds the same months twice
    for (const c of costCreep(a, statement.read)) {
      const who = cleanName(c.payee);
      const pct = (x) => `${(Math.round(x * 1000) / 10).toFixed(1)}%`;
      questions.push({ kind: "a supplier that grew against the work", what: `${who}: ${pct(c.shareEarly)} → ${pct(c.shareLate)} of the money in`,
        ask: `Ask ${who} for your contractor pricing on what you buy most from them, and get one other supplier's quote on the same list.`,
        evidence: creepText(c), lines: c.lines, gap_usd_a_year: Math.round(c.yearMoreCents / 1000) * 10,
        not_a_call_because: "its share of money in can only be compared across different months of the year, so the season alone could land it. A year of statements, the same months a year apart, makes it callable." });
    }
  } else skipped.push("bills that rose: no bank statement on file");

  // a raise on the biggest job, sized on what the invoices show was done, with the owner's own last raise beside it
  // the full export, when passed, holds more than the copy on file (every invoice, and any earlier raise)
  // the export the AI passed is read in memory: the proposals drafted from it are checked against its lines
  ctx.passed = passedExport(args.invoices_csv);
  const passed = typeof args.invoices_csv === "string" && args.invoices_csv.trim() ? (() => { try { return bank.readInvoices(args.invoices_csv); } catch { return null; } })() : null;
  const invRead = passed ?? invoices?.read ?? null;
  const invFrom = passed ? "the invoicing export you passed" : "your invoices";
  // a citation of the passed export is not checked against the copy on file, whose lines differ
  const invFile = passed ? "the export you passed" : "invoices";
  if (invRead) {
    const inv = bank.analyseInvoices(invRead);
    const steps = priceSteps(invRead);
    // never a raise on rows with no job named: they are mixed work under no name
    // nor on a job quoted per house or priced by its size (a roof by the square, sod by the pallet): no usual price to raise
    const usualTop = inv.jobs.filter((j) => j.count >= 3 && j.key !== "NO DESCRIPTION" && !j.sized && j.usual).sort((x, y) => y.cents - x.cents)[0];
    // a job priced by its size that brings in more is raised by the unit: its middle price a room (or a square), times
    // the units a month the invoices show
    const sizedTop = inv.jobs.filter((j) => j.count >= 6 && j.sized?.perUnitCents).sort((x, y) => y.cents - x.cents)[0];
    const unitWord = (u) => (/^SQ(?:S|UARES?)?$/.test(u) ? "square" : /^(?:SQ ?FT|SQFT|SF)$/.test(u) ? "square foot" : /^(?:LF|LIN|FT|FEET)/.test(u) ? "foot" : u.toLowerCase().replace(/s$/, ""));
    const byUnit = sizedTop && (!usualTop || sizedTop.cents > usualTop.cents) ? (() => {
      const units = invRead.rows.filter((r) => r.cents > 0 && bank.jobKey(r.description) === sizedTop.key).reduce((s, r) => s + (bank.sizeOf(r.description)?.n ?? 0), 0);
      const w = unitWord(sizedTop.sized.unit);
      return { ...sizedTop, name: `${sizedTop.name.replace(/\s*\(priced by size\)/, "")}, a ${w}`, medianCents: sizedTop.sized.perUnitCents, perMonth: units / invRead.months, unit: w };
    })() : null;
    const top = byUnit ?? usualTop;
    if (top && invRead.days >= 28) {
      const step = steps.find((s) => bank.jobKey(s.job) === top.key) ?? null;
      const perMonth = Math.round(top.perMonth * 10) / 10;
      const price = top.medianCents / 100;
      // one price, so it can be graded: the middle of a 5% to 10% raise, to the whole dollar
      const newPrice = Math.round(price * 1.075);
      const gain = Math.round((newPrice - price) * perMonth * 100) / 100;
      const lastLines = [...top.lines].sort((x, y) => y - x).slice(0, 12);
      // the range runs from $0, where the jobs lost take back everything the raise brought, to the gain
      // at today's count; a raise that loses more lands below it, and more jobs land above it
      // a seasonal job not billed in the coming weeks a year ago is graded in its season: from the day a year ago it was
      // next billed, a year on, plus 9 weeks
      const todayIso = isoPlus(today, 0), yearAgo = isoPlus(today, -365), yearAgoEnd = isoPlus(today, -365 + 63);
      const jobDates = invRead.rows.filter((r) => r.cents > 0 && bank.jobKey(r.description) === top.key).map((r) => r.date).sort();
      const offNow = invRead.first <= yearAgo && !jobDates.some((d) => d >= yearAgo && d <= yearAgoEnd);
      const resumes = offNow ? jobDates.find((d) => d > yearAgoEnd) : null;
      const gradeBy = resumes ? isoPlus(`${+resumes.slice(0, 4) + 1}${resumes.slice(4)}`, 63) : isoPlus(today, 63);
      const seasonNote = resumes ? `, counted in its season: a year ago it was not billed from ${day(yearAgo)} until ${day(resumes)}, so the 6 weeks after are its first 6 billed weeks` : "";
      const prop = await ready({
        kind: "price", move: `Raise ${top.name} from ${money(top.medianCents)} to ${money(newPrice * 100)}.`,
        expected_usd: Math.round(gain * 50) / 100, low_usd: 0, high_usd: gain, per: "month",
        grade: { kind: "price_realised", on: `invoices: what customers paid for ${top.name} and how many were done, 6 weeks after against 6 weeks before${seasonNote}`, by: gradeBy },
        // a price by the unit is no one line's figure: the lines are cited for the jobs and their sizes they show
        rests_on: [{ file: invFile, lines: lastLines, says: top.unit ? `${top.name.replace(/, a \w+( \w+)?$/, "")}: jobs billed by their size in ${top.unit}s` : `${top.name}, ${money(top.medianCents)}, ${perMonth} a month` }],
      }, today, ctx).catch(() => null);
      moves.push({ kind: "a raise", what: `${top.name}: ${money(top.medianCents)} → ${money(newPrice * 100)}, at ${perMonth} ${top.unit ? `${top.unit}s ` : ""}a month on your invoices`, usd_a_year: gain * 12, year: [0, Math.round(gain * 600) / 100, Math.round(gain * 1200) / 100],
        // break-even on what comes in: losing more than this share of these jobs leaves less than before. Said as a
        // percent, true at the threshold, with "about 1 in N" beside it
        range: `$0 (as many jobs lost as it pays for; below $0 if more than ${(Math.round(((newPrice - price) / newPrice) * 1000) / 10).toFixed(1)}% of these jobs go, about 1 in ${Math.round(newPrice / (newPrice - price))}, counting what comes in only: with parts and labor counted, size_a_raise gives the smaller share) to ${money(Math.round(gain * 1200))} a year (as many jobs kept)`, how: "your invoices: price paid and jobs done, 6 weeks after against 6 before", from: invFrom,
        lines: top.lines, estimate: true, evidence: step ? stepText(step) : "Your invoices show no earlier raise on this job, so there is no test of your own to read yet.", ...(prop ?? { proposal: null }) });
    }
  } else skipped.push("a raise: no invoices on file");

  // money owed and regulars gone quiet, from an export with customers on it
  if (typeof args.invoices_csv === "string" && args.invoices_csv.trim()) {
    const read = customersOf(args.invoices_csv);
    const t = moneyOnTable(read, { today: ctx.now?.() ?? new Date() });
    // the invoices under 30 days past due often pay with no reminder: they are left out of the call, so a
    // payment that would have come anyway is never counted as the move landing
    const older = read.owedKnown ? t.owed.filter((o) => o.days > 30) : [];
    const newer = read.owedKnown ? t.owed.filter((o) => o.days <= 30) : [];
    if (!read.owedKnown) skipped.push("money owed: the export you passed has no balance, paid or status column");
    if (older.length) {
      const inv = older.flatMap((o) => o.invoices);
      const total = older.reduce((s, o) => s + o.cents, 0);
      // nobody paying is as possible as everybody: the range starts at $0, and its middle is a middle, not a rate. A
      // balance over 90 days past due is in the high end only: the middle is half of what is 31 to 90 days late
      const stale = older.filter((o) => o.days > 90).reduce((s, o) => s + o.cents, 0);
      const mid = Math.round((total - stale) / 2);
      const n = older.length, s1 = n === 1 ? "" : "s";
      // customer names stay in the owner's file: the proposal Hubricon stores names each invoice by its line
      const says = `${n} balance${s1} over 30 days past due: ${inv.map((i) => `line ${i.line} ${money(i.cents)}`).join(", ")}`;
      const prop = await ready({
        kind: "other", move: `Text the ${n} customer${s1} more than 30 days past due, from your own phone, with the texts money_on_the_table wrote.`,
        expected_usd: mid / 100, low_usd: 0, high_usd: total / 100, per: "once",
        grade: { kind: "attributable", on: "your next invoicing export: the dollars paid on these invoices within 30 days of the texts, against the stated counterfactual that, already over 30 days past due and unpaid, they stay unpaid without a text. The expected figure is the middle of the range, not a rate", by: isoPlus(today, 30) },
        rests_on: [{ file: "the export you passed", lines: inv.map((i) => i.line).slice(0, 50), says: says.slice(0, 500) }],
      }, today, ctx).catch(() => null);
      const newCents = newer.reduce((s, o) => s + o.cents, 0);
      moves.push({ kind: "money owed", what: `${n} customer${s1} over 30 days past due`, year: [0, mid / 100, total / 100],
        range: `$0 (nobody pays) to ${money(total)} (all of them), within 30 days of the texts${stale ? `; the middle leaves out the ${money(stale)} over 90 days past due, which comes in least often` : ""}. Graded on the dollars that come in, against nothing without a text`, how: "your next invoicing export: the balances on these invoices", from: "the export you passed", lines: inv.map((i) => i.line), estimate: true,
        note: newer.length ? `${money(newCents)} from ${newer.length} customer${newer.length === 1 ? "" : "s"} under 30 days past due is left out of the call: those often pay with no reminder, and counting them would flatter it. money_on_the_table still writes their texts.` : "",
        ...(prop ?? { proposal: null }) });
    } else if (newer.length) skipped.push(`money owed: the ${newer.length} past due ${newer.length === 1 ? "is" : "are"} all under 30 days, which often pay with no reminder`);
    if (t.quiet.length) {
      const all = t.quiet.flatMap((q) => q.lines);
      // none of them coming back is as possible as all of them: from $0 to each once, the middle a middle, not a rate
      const everyOne = t.quiet.reduce((s, q) => s + q.perVisit, 0);
      const mid = Math.round(everyOne / 2);
      const n = t.quiet.length, s1 = n === 1 ? "" : "s";
      const prop = await ready({
        kind: "other", move: `Text the ${n} regular${s1} who stopped coming, with the texts money_on_the_table wrote, and book the ones who answer.`,
        expected_usd: mid / 100, low_usd: 0, high_usd: everyOne / 100, per: "once",
        grade: { kind: "attributable", on: "your next invoicing export: visits billed to these customers within 60 days of the texts, against the stated counterfactual that, already away longer than any gap they had gone before, they stay away without a text. The expected figure is the middle of the range, not a rate", by: isoPlus(today, 60) },
        rests_on: [{ file: "the export you passed", lines: all.slice(0, 50), says: t.quiet.map((q) => `a regular every ${q.every} days, last seen ${day(q.last)}`).join("; ").slice(0, 500) }],
      }, today, ctx).catch(() => null);
      moves.push({ kind: "regulars gone quiet", what: `${n} regular${s1} past their own usual return`, year: [0, mid / 100, everyOne / 100],
        range: `$0 (none comes back) to ${money(everyOne)} (each once) within 60 days; ${money(t.quietCents)} a year at their pace if all come back`,
        how: "your next invoicing export: visits billed to them", from: "the export you passed", lines: all, estimate: true, ...(prop ?? { proposal: null }) });
    }
  } else skipped.push("money owed and regulars gone quiet: pass your invoicing export with customer names as invoices_csv (the copy on file keeps no names)");

  // ranked first by how firmly the grade can tell (the bank's own record, then one line against itself, then the
  // invoices before and after, then a stated counterfactual), then by the middle of what each could bring in 12 months
  const FIRM = { direct: 0, isolated: 1, price_realised: 2, attributable: 3, forecast_check: 4 };
  const firm = (m) => FIRM[m.proposal?.grade?.kind] ?? 9;
  moves.sort((x, y) => firm(x) - firm(y) || y.year[1] - x.year[1]);
  // an estimate is shown to the $10, never to the cent; a figure read from the file keeps its cents
  const shown = (usd, est) => (est ? `about ${money(Math.round(usd / 10) * 1000)}` : money(Math.round(usd * 100)));
  const sum = (k) => Math.round(moves.reduce((s, m) => s + m.year[k], 0) * 100);
  const [low, mid, high] = [sum(0), sum(1), sum(2)];
  // the quickest to grade: the soonest a proposal's grade falls due, so the owner learns first whether the referee was right
  const quickest = moves.filter((m) => m.proposal).sort((x, y) => (x.proposal.grade.by < y.proposal.grade.by ? -1 : x.proposal.grade.by > y.proposal.grade.by ? 1 : 0))[0] ?? null;
  const allFromZero = moves.every((m) => m.year[0] === 0);
  const status = (m) => !m.proposal ? "no proposal (it did not pass a check)"
    : !m.checked_against_files ? "ready: it passes the referee's rules"
      : /export you passed/.test(m.from) ? "ready, checked against the export's own lines (send the export with it, as invoices_csv)" : "ready, checked against the lines it cites";
  const passedNote = moves.some((m) => m.from === "the export you passed") ? " Pass the same export to propose_move as invoices_csv: the lines a proposal cites are checked against it there, in memory, and it is not stored." : "";
  const text = join(
    "## Money moves, firmest grade first",
    moves.length ? `Your files support ${moves.length} move${moves.length === 1 ? "" : "s"}: up to ${shown(high / 100, true)} in the next 12 months if each lands at its high end, and ${shown(mid / 100, true)} at the middle of their ranges, which is a middle, not a forecast. ${allFromZero ? "Each can also bring nothing: every range starts at $0." : `At their low ends, ${shown(low / 100, true)}.`} Ranked first by how firmly each can be graded (the bank's own record first, a stated counterfactual last), then by the middle: a one-off once, a monthly move twelve times. Each figure is from the file named; a raise, money owed and a regular's return are estimates, shown to the $10.` : "Your files on hand support no move yet.",
    quickest ? `The quickest to grade is ${String(quickest.what).replace(/\.\s*$/, "")}: graded by ${day(quickest.proposal.grade.by)}, so you learn first whether the call was right.` : "",
    moves.length ? table(["Move", "In 12 months (middle)", "Range", "Graded on", "From"], moves.map((m) => [m.what, shown(m.year[1], m.estimate), m.range, m.how, m.from])) : "",
    ...moves.filter((m) => m.evidence).map((m) => `**${m.evidence_label ?? "Your own last raise"}:** ${m.evidence}`),
    questions.length ? ["### Worth asking about, not a call yet",
      ...questions.map((q) => `- **${q.what}.** ${q.evidence} ${q.ask} Not ranked, totalled or proposed: ${q.not_a_call_because}`)].join("\n\n") : "",
    ...moves.filter((m) => m.note).map((m) => m.note),
    moves.some((m) => m.proposal) ? `Each move marked ready carries a proposal: agree it with the owner, then send it with propose_move as it stands, or change any figure first.${passedNote}\n\n${moves.map((m, i) => `${i + 1}. ${m.what}: ${status(m)}`).join("\n")}` : "",
    skipped.length ? `Not looked at: ${skipped.join("; ")}.` : "",
    "Every move is yours to make or leave. A proposal is not a call until Hagen calls it.",
  );
  // the structured answer carries the range, never one end of it as "the" figure
  const cents2 = (x) => Math.round(x * 100) / 100;
  const out = moves.map(({ year, usd_a_year, usd_once, evidence_label, ...m }) => ({ ...m, usd_next_12_months: { low: cents2(year[0]), middle: cents2(year[1]), high: cents2(year[2]) } }));
  return {
    text,
    data: { moves: out, usd_12_months: { low: low / 100, middle: mid / 100, high: high / 100 }, middle_is: "the middle of each range, not a forecast",
      quickest_to_grade: quickest ? { what: quickest.what, graded_by: quickest.proposal.grade.by } : null, worth_asking_not_a_call: questions, not_looked_at: skipped },
    moves,
  };
}
