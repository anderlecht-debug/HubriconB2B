/**
 * The three maths tools: the same reading /start gives a visitor, run on the text a client's AI
 * hands over. Every figure comes from lib/bank.js and lib/start.js, the code /start runs in the
 * browser, so the same file gives the same answer in both places (lib/mcp/maths.test.mjs holds
 * that). Nothing is stored: the text is read in memory, answered, and dropped. Account and card
 * numbers are cut to their last 4 before anything leaves (report.masked).
 */
import * as bank from "../bank.js";
import * as start from "../start.js";
import { ToolError } from "./protocol.js";
import { day, dollars, join, lines, masked, reworded, table } from "./report.js";

const money = start.money;
/** Up to 2 MB of CSV: twelve months of a busy account is a few hundred KB. */
export const MAX_CSV = 2_000_000;

const SEALED_ONLY = "These are candidates from your file, not sealed calls. A call is sealed only when Hubricon writes it on your Record, with its expected dollars and range, before you make the move.";
const NOT_A_STATEMENT = "This text has no date and amount columns Hubricon can read. Pass the whole CSV exactly as the bank or invoicing software exported it, header row included. A PDF, an Excel file or a screenshot will not read: download the CSV instead.";

/** The owner's today, as a Date whose local getters give that day (repeatModel reads them). */
export function ownersToday(iso, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ""));
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

const nameOf = (fileName, fallback) => {
  const s = String(fileName ?? "").trim().replace(/[\\/]+/g, "/").split("/").pop().replace(/[^\w .()-]+/g, "").slice(0, 80);
  return s || fallback;
};

/** The file read as one kind, or a ToolError naming what it is and which tool reads it. */
function readAs(want, name, csv) {
  if (!csv.trim()) throw new ToolError("The csv is empty. Pass the file's whole text.");
  const r = start.readExport(name, csv);
  if (r.error) {
    if (r.error === start.UNRECOGNISED) throw new ToolError(NOT_A_STATEMENT);
    throw new ToolError(r.detail && r.detail !== r.error ? `${r.error} (${r.detail})` : r.error);
  }
  if (r.kind === want) return r.parsed;
  if (r.kind === "invoices") throw new ToolError("This file reads as invoices, not a bank statement. Call read_invoices with the same text.");
  if (r.kind === "bank_statement") throw new ToolError("This file reads as a bank statement, not invoices. Call read_bank_statement with the same text.");
  throw new ToolError(`This is ${/^[AEIOU]/i.test(start.FILE_KINDS[r.kind].name) ? "an" : "a"} ${start.FILE_KINDS[r.kind].name}. These tools read a bank statement and invoices; a store's exports go up through the client's upload link, and the Record shows what they found.`);
}

/**
 * What arrived: an AI app passes the file as text it writes out, and a long file can be cut short on
 * the way. Saying how many lines arrived lets the owner see at once whether the whole file came.
 */
export function received(csv) {
  const lines = csv.replace(/\r?\n$/, "").split(/\r?\n/).length;
  const kb = Math.max(1, Math.round(Buffer.byteLength(csv, "utf8") / 1024));
  return {
    lines, kb,
    line: `Hubricon received ${lines.toLocaleString("en-US")} lines (${kb.toLocaleString("en-US")} KB). If the file has more lines than that, it did not arrive whole: the figures below would be short.`,
  };
}

/** Masks every number read from the file (report.masked), and leaves the file's own name as given. */
function finish(name, text, data) {
  const was = masked(name);
  const back = (v) => (typeof v === "string" ? v.split(was).join(name) : Array.isArray(v) ? v.map(back) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, back(x)])) : v);
  const out = { text: masked(reworded(text)), data: masked(reworded(data)) };
  return was === name ? out : { text: back(out.text), data: back(out.data) };
}

const fileLine = (m) => [m.from + ".", m.read, ...(m.notes ?? [])].join(" ");
const factLines = (facts) => facts.map((f) => `- **${f.k}:** ${f.v}. ${f.sub}`).join("\n");

/** "Graded on your next statement." -> "If Hubricon calls it, it is graded on your next statement." */
const ifCalled = (grade) => `If Hubricon calls it, it is ${grade.charAt(0).toLowerCase()}${grade.slice(1)}`;
const SIZE_IT = "A raise, sized with a range: size it with size_a_raise (up to five jobs, each with its price and jobs a month), or read the invoices with read_invoices.";

/**
 * /start's first calls, as candidates: a candidate is not a call until Hubricon writes it on the
 * Record, so "The call:" becomes "The move:", and how it would be graded says "if Hubricon calls it".
 */
function candidates(moves) {
  return moves.map((m) => ({
    what: m.what,
    worth: m.worth,
    move: m.worth == null ? SIZE_IT : m.move,
    graded_if_called: ifCalled(m.grade),
    lines: m.lines ? [...m.lines].sort((a, b) => a - b) : [],
    text: m.worth == null ? `Your prices. The move: ${SIZE_IT}` : m.text.replace(/The call: /g, "The move: "),
  }));
}

const candidateBlock = (cs) => (cs.length ? [
  "### What Hubricon would look at first",
  SEALED_ONLY,
  cs.map((c, i) => `${i + 1}. **${c.what}**${c.worth ? `: ${c.worth}` : ""}. ${c.move} ${c.graded_if_called}${c.lines.length ? ` (${lines(c.lines)})` : ""}`).join("\n"),
].join("\n\n") : "");

// ============================================================== a bank statement --
export function readBankStatement(args, ctx = {}) {
  const name = nameOf(args.file_name, "statement.csv");
  const parsed = readAs("bank_statement", name, args.csv);
  const m = start.bankModel({ name, parsed });
  const a = m.analysis;
  const today = ownersToday(args.today, ctx.now?.() ?? new Date());
  const rep = start.repeatModel(a, { today, fileEnd: m.lastDate });
  const lead = start.yearLead(rep);
  const cs = candidates(start.firstMoves({ bank: m }));
  const got = received(args.csv);

  const repeatHead = lead
    ? `**${lead.figure} ${lead.unit}.** ${lead.sub}`
    : rep.monthCents ? `**${money(rep.monthCents)} a month goes out on repeat**, ${money(rep.yearCents)} a year. ${rep.rule} From your file.` : "";
  const roseRows = a.rose.map((r) => [r.payee, money(r.fromCents), money(r.toCents), day(r.since), money(r.perMonthCents), lines(r.lines, 4)]);
  const repeatRows = [...rep.charges].sort((x, y) => y.yearCents - x.yearCents)
    .map((c) => [c.payee, c.every, money(c.lastCents), money(c.perMonthCents), money(c.yearCents), c.rose ? "yes" : "", lines(c.lines, 4)]);
  const upcomingRows = rep.upcoming.map((u) => [day(u.date), u.payee, money(u.cents), u.every, u.rose ? "rose" : ""]);
  const monthRows = a.byMonth.map((x) => [x.month, money(x.inCents), money(x.outCents), money(x.netCents)]);

  const text = join(
    "## Your bank statement, read",
    fileLine(m),
    got.line,
    repeatHead,
    "### What the file shows",
    factLines(m.facts),
    candidateBlock(cs),
    roseRows.length ? ["### The charges that rose", `${bank.ROSE_RULE}`, table(["Payee", "Was", "Now", "Since", "A month more", "Rows"], roseRows)].join("\n\n") : "",
    repeatRows.length ? ["### What goes out on repeat", rep.rule, table(["Payee", "Every", "Last charge", "A month", "A year", "Rose", "Rows"], repeatRows)].join("\n\n") : "",
    upcomingRows.length ? [`### Expected from ${day(rep.from)} to ${day(rep.until)}`, "From your file's pattern: each charge's last amount, counted forward from its last date. Expected, not a bill.", table(["Date", "Payee", "Amount", "Every", ""], upcomingRows, 12)].join("\n\n") : "",
    monthRows.length ? ["### Money in and out, by month", table(["Month", "In", "Out", "Net"], monthRows, 13)].join("\n\n") : "",
    `Every figure is from ${name}. Row numbers are the file's own line numbers. Transfers between the owner's accounts and card bills (${money(a.transfers.cents)} over ${a.transfers.count} rows) are kept apart.`,
  );

  const data = {
    file: {
      name, received_lines: got.lines, received_kb: got.kb, transactions: parsed.rows.length, first: parsed.first, last: parsed.last, days: parsed.days,
      columns_read: m.read, notes: m.notes,
    },
    repeat: {
      year_usd: dollars(rep.yearCents), month_usd: dollars(rep.monthCents), card_fees_month_usd: dollars(rep.feesCents),
      leads_with_year: Boolean(lead), rule: rep.rule,
      charges: rep.charges.map((c) => ({ payee: c.payee, every: c.every, last_usd: dollars(c.lastCents), month_usd: dollars(c.perMonthCents), year_usd: dollars(c.yearCents), rose: Boolean(c.rose), lines: c.lines })),
    },
    rose: a.rose.map((r) => ({ payee: r.payee, every: r.every, from_usd: dollars(r.fromCents), to_usd: dollars(r.toCents), since: r.since, month_usd_more: dollars(r.perMonthCents), lines: r.lines })),
    rose_rule: bank.ROSE_RULE,
    recurring: a.recurring.map((s) => ({
      payee: s.payee, every: s.every, last_usd: dollars(s.lastCents), month_usd: dollars(s.perMonthCents), first: s.firstDate, last: s.lastDate,
      kind: s.payroll ? "payroll" : s.financing ? "loan" : s.usage ? "moves with use" : s.processor ? "card processor" : "fixed", lines: s.lines,
    })),
    card_fees: {
      month_usd: dollars(a.cardFees.perMonthCents || 0),
      processors: a.cardFees.processors.map((p) => ({ name: p.name, fees_usd: dollars(p.outCents), deposits_usd: dollars(p.inCents) })),
    },
    payees: a.payees.slice(0, 25).map((p) => ({ payee: p.payee, paid_usd: dollars(p.cents), share_of_money_out: Math.round(p.share * 1000) / 1000, charges: p.count })),
    months: a.byMonth.map((x) => ({ month: x.month, in_usd: dollars(x.inCents), out_usd: dollars(x.outCents), net_usd: dollars(x.netCents) })),
    expected_next_30_days: { from: rep.from, until: rep.until, charges: rep.upcoming.map((u) => ({ date: u.date, payee: u.payee, usd: dollars(u.cents), every: u.every, rose: u.rose })) },
    candidate_calls: cs,
    candidates_are: SEALED_ONLY,
    source: `From ${name}, read by Hubricon with the same code as hubricon.com/start. Nothing was stored.`,
  };
  return finish(name, text, data);
}

// ===================================================================== invoices --
export function readInvoices(args) {
  const name = nameOf(args.file_name, "invoices.csv");
  const parsed = readAs("invoices", name, args.csv);
  const m = start.invoicesModel({ name, parsed });
  const a = m.analysis;
  const cs = candidates(start.firstMoves({ invoices: m }));
  const got = received(args.csv);
  const s = m.sized;

  const jobRows = a.jobs.map((j) => [j.name, String(j.count), money(j.medianCents), j.perMonth.toFixed(1), lines(j.lines, 4)]);
  const monthRows = a.byMonth.map((x) => [x.month, String(x.count), money(x.cents)]);
  const text = join(
    "## Your invoices, read",
    fileLine(m),
    got.line,
    "### What the invoices show",
    factLines(m.facts),
    s ? ["### What a raise would keep", `${s.raiseLine} ${s.revenueLine}`, table(s.table.head, s.table.rows), s.note].join("\n\n") : "",
    candidateBlock(cs),
    jobRows.length ? ["### Every job", `The middle price is what half the invoices for that job came to or more, half less. A month is the invoices over the ${parsed.days} days the file covers.`, table(["Job", "Invoices", "Middle price", "A month", "Rows"], jobRows)].join("\n\n") : "",
    monthRows.length ? ["### Invoices, by month", table(["Month", "Invoices", "Came to"], monthRows, 13)].join("\n\n") : "",
    `Every figure is from ${name}. Row numbers are the file's own line numbers.${a.credits?.count ? ` Credits (${money(a.credits.cents)} over ${a.credits.count} lines) are kept apart.` : ""}`,
  );
  const data = {
    file: { name, received_lines: got.lines, received_kb: got.kb, invoices: parsed.rows.length, first: parsed.first, last: parsed.last, days: parsed.days, columns_read: m.read, notes: m.notes },
    totals: { invoices: a.count, total_usd: dollars(a.totalCents), per_month_invoices: Math.round(a.perMonthCount * 10) / 10, per_month_usd: dollars(a.perMonthCents) },
    jobs: a.jobs.map((j) => ({ job: j.name, invoices: j.count, middle_price_usd: dollars(j.medianCents), per_month: Math.round(j.perMonth * 10) / 10, lines: j.lines })),
    months: a.byMonth.map((x) => ({ month: x.month, invoices: x.count, usd: dollars(x.cents) })),
    raise: s ? raiseData(s) : null,
    candidate_calls: cs,
    candidates_are: SEALED_ONLY,
    source: `From ${name}, read by Hubricon with the same code as hubricon.com/start. Nothing was stored.`,
  };
  return finish(name, text, data);
}

// ============================================================ what a raise keeps --
function raiseData(s) {
  return {
    raise_low: start.RAISE.low, raise_high: start.RAISE.high,
    jobs: s.jobs.map((j) => ({ job: j.name, price_usd: j.price, per_month: j.perMonth, month_now_usd: Math.round(j.revenue * 100) / 100,
      month_more_low_usd: Math.round(j.low * 100) / 100, month_more_high_usd: Math.round(j.high * 100) / 100, arithmetic: j.arithmetic })),
    month_now_usd: Math.round(s.revenue * 100) / 100,
    month_more_low_usd: Math.round(s.low * 100) / 100,
    month_more_high_usd: Math.round(s.high * 100) / 100,
    break_even: { at_raise: s.breakEven.raise, jobs_you_can_lose_share: Math.round(s.breakEven.share * 10000) / 10000, fewer_than_one_in: s.breakEven.oneIn, arithmetic: s.breakEven.arithmetic },
    parts_and_labor_share: s.costShare,
    note: s.note,
  };
}

export function sizeRaise(args) {
  const input = {
    jobs: args.jobs.map((j) => ({ name: j.name, price: j.price, perMonth: j.jobs_a_month })),
    share: args.parts_and_labor_share ?? null,
  };
  const s = start.pricesModel(input);
  if (!s) throw new ToolError("No job had both a price above $0 and more than 0 jobs a month. Give each job its price in dollars and how many are done in a month.");
  const dropped = args.jobs.length - s.jobs.length;
  const text = join(
    "## What a raise would keep",
    `${s.revenueLine} ${s.raiseLine}`,
    factLines(s.facts),
    table(s.table.head, s.table.rows),
    s.note,
    dropped ? `${dropped} job${dropped === 1 ? " was" : "s were"} left out: a job needs a price above $0 and more than 0 jobs a month.` : "",
  );
  return reworded({ text, data: { ...raiseData(s), source: "From the numbers given, with the same code as hubricon.com/start. Every figure is an estimate." } });
}
