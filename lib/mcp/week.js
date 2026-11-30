/**
 * The tools that make the connector worth opening each week: what is on file, the owner's reading,
 * one month against the one before, any line of a file, and everything due this week in one answer.
 *
 * Every figure is computed by the code /start and the reading page already run (lib/bank.js,
 * lib/start.js, lib/reading.js) and says where it came from. Nothing here writes, sends or charges.
 */
import * as bank from "../bank.js";
import * as start from "../start.js";
import { audit, wholeMonths } from "../reading.js";
import { fingerprint } from "../reading_api.js";
import { ToolError } from "./protocol.js";
import { describe, KINDS, source } from "./files.js";
import { balanceOf, cashAhead, cashLine, ownersToday, payrollLine, staleness } from "./maths.js";
import { crossCheck, onFile, payeeName } from "./check.js";
import { moneyMoves } from "./moves.js";
import { day, dollars, join, lines, masked, table, usd } from "./report.js";

const money = start.money;
/** How old a statement may be before this_week leads with sending a new one. */
export const FRESH_DAYS = 35;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (ym) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysBetween = (a, b) => Math.round((bank.dayOf(b) - bank.dayOf(a)));
const signed = (cents) => `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${money(Math.abs(cents))}`;
const pctChange = (from, to) => (from ? `${to >= from ? "+" : "−"}${Math.round(Math.abs(to - from) / from * 100)}%` : "new");

// ===================================================================== my_files --
export async function myFiles(ctx) {
  const { files } = await ctx.uploads();
  const latest = Object.keys(KINDS).map((k) => files.find((f) => f.report_type === k)).filter(Boolean);
  if (!files.length) {
    return {
      text: join("## Your files with Hubricon", "Nothing has been sent through your upload link yet. A bank statement, invoices or your prices sent there can be read here with from_upload, without passing the file again."),
      data: { files: [] },
    };
  }
  // the newest statement and invoices are read, so what they cover is said even when the upload page did not record it
  const span = {};
  for (const k of ["bank_statement", "invoices"]) {
    const f = latest.find((x) => x.report_type === k);
    if (f && !(f.period_start && f.period_end)) {
      try { const got = await onFile(ctx, k); if (got?.read) span[f.id] = { first: got.read.first, last: got.read.last }; } catch { /* the table says what the row holds */ }
    }
  }
  const rows = files.slice(0, 20).map((f) => {
    const d = describe(f);
    const first = d.first ?? span[f.id]?.first, last = d.last ?? span[f.id]?.last;
    return [d.kind, d.file ?? "", d.rows ?? "", first && last ? `${day(first)} to ${day(last)}` : "", d.sent_on ? day(d.sent_on) : ""];
  });
  return {
    text: join(
      "## Your files with Hubricon",
      latest.length
        ? `The newest of each kind is what from_upload reads: ${latest.map((f) => `the ${KINDS[f.report_type]} sent ${f.uploaded_at ? day(f.uploaded_at) : "earlier"}`).join("; ")}.`
        : "from_upload reads a bank statement, invoices or prices; none of those has been sent yet. The files below feed the calls on your Record.",
      table(["Kind", "File", "Rows", "Covers", "Sent"], rows, 20),
    ),
    data: { files: files.map(describe) },
  };
}

// =================================================================== my_reading --
const findingText = (f, lead = false) => [
  `${lead ? "**" : ""}${f.title}${lead ? "**" : ""}${f.worth?.text ? ` ${f.worth.text}${f.worth.note ? `, ${f.worth.note}` : ""}.` : ""}`,
  f.body ?? "", f.ahead ?? "",
  f.move ? `The move: ${f.move}` : "", f.ask ? `${f.ask}.` : "",
].filter(Boolean).join(" ");

/**
 * The reading's "what comes next" and "not said yet" lists are written about the owner, for Hagen's
 * view ("the prices he charges"); the connector speaks to the owner, so they are said to him.
 */
const IRREGULAR = { has: "have", is: "are", was: "were", does: "do", goes: "go" };
export function toYou(s) {
  return String(s ?? "")
    // "he needs" -> "you need", "he charges" -> "you charge", "he has" -> "you have"
    .replace(/\b([Hh])e (\w+)\b/g, (m, h, v) => {
      const you = h === "H" ? "You" : "you";
      if (IRREGULAR[v]) return `${you} ${IRREGULAR[v]}`;
      if (/[^s]s$/.test(v)) return `${you} ${v.slice(0, -1)}`;
      return `${you} ${v}`;
    })
    .replace(/\bhimself\b/g, "yourself").replace(/\bhim\b/g, "you").replace(/\bHis\b/g, "Your").replace(/\bhis\b/g, "your")
    .replace(/\bHe\b/g, "You").replace(/\bhe\b/g, "you");
}

export async function myReading(ctx) {
  const got = await ctx.reading();
  const row = got?.reading ?? null;
  if (!row) {
    return {
      text: join("## Your reading", "No reading has been published to you yet. read_bank_statement reads a statement now, and this_week puts what is due together."),
      data: { reading: null },
    };
  }
  const snap = row.snapshot;
  if (row.sha256 !== fingerprint(snap) || audit(snap).length) {
    return { text: join("## Your reading", "Your reading is being checked and is not shown until it is. Text Hagen and he will send it again."), data: { reading: null, held: true } };
  }
  const st = snap.statement ?? {};
  // a reading made before the prices arrived waits on them; once they are on file it says so instead
  const pricesOnFile = (await ctx.uploads()).files.some((f) => f.report_type === "price_list");
  const isPrice = (x) => x.kind === "price" || /\bprices?\b/i.test(`${x.what ?? ""} ${x.needs ?? ""}`);
  const next = (snap.next ?? []).filter((x) => !(pricesOnFile && isPrice(x)));
  const held = (snap.held ?? []).filter((x) => !(pricesOnFile && isPrice(x)));
  const rowsOf = (f) => (Array.isArray(f.lines) ? f.lines.map((l) => (typeof l === "object" ? l.line : l)).filter(Number.isInteger) : []);
  const text = join(
    `## Your reading, published ${day(row.approved_at)}`,
    `From ${st.file ?? "your statement"}: ${st.lines ?? "?"} lines, ${st.from} to ${st.to}${st.months != null ? `, ${st.months} whole month${st.months === 1 ? "" : "s"}` : ""}. Line numbers are those of the copy Hubricon keeps, sorted oldest first: the statement as your bank exported it can number the same row differently, so get_lines finds a row by its date and amount too.`,
    snap.top ? ["### This week", findingText(snap.top, true), ...(snap.top.why ?? []).map((w) => `- ${w}`), rowsOf(snap.top).length ? `(${lines(rowsOf(snap.top))})` : ""].filter(Boolean).join("\n") : "",
    snap.shows?.length ? ["### What else it shows", ...snap.shows.map((f) => `- ${findingText(f)}${rowsOf(f).length ? ` (${lines(rowsOf(f), 5)})` : ""}`)].join("\n") : "",
    next.length ? ["### What comes next", ...next.map((n) => `- ${n.what}: needs ${toYou(n.needs)}.`)].join("\n") : "",
    held.length ? ["### Not said yet, and why", ...held.map((h) => `- ${toYou(h.what)}: ${toYou(h.why)}.`)].join("\n") : "",
    pricesOnFile ? "Your prices are with Hubricon now: size_a_raise with from_upload sizes a raise on them, and check_my_files puts them against your invoices. Your next reading counts them." : "",
    "Every figure is from the statement it names. The move is yours to make or leave.",
  );
  return { text, data: { published: row.approved_at, statement: st, top: snap.top, shows: snap.shows, more: snap.more, next: snap.next, held: snap.held } };
}

// =============================================================== compare_months --
function lastTwo(read) {
  const whole = wholeMonths(read);
  if (whole.length < 2) throw new ToolError(`Comparing months needs two whole months in the file; it has ${whole.length} (${day(read.first)} to ${day(read.last)}). A longer export answers it.`);
  return { whole, a: whole[whole.length - 2], b: whole[whole.length - 1] };
}
const seasonNote = (whole) => (whole.length < 13
  ? `The file holds ${whole.length} whole months, so the same month a year earlier is not in it: a change here can be the time of year as much as anything you did.`
  : null);

function moversOf(rows, a, b, keyOf, nameOf, centsOf) {
  const m = new Map();
  for (const r of rows) {
    const ym = r.date.slice(0, 7);
    if (ym !== a && ym !== b) continue;
    const k = keyOf(r);
    const x = m.get(k) ?? { name: nameOf(r), a: 0, b: 0, na: 0, nb: 0, lines: [] };
    if (ym === a) { x.a += centsOf(r); x.na++; } else { x.b += centsOf(r); x.nb++; }
    x.lines.push(r.line);
    m.set(k, x);
  }
  return [...m.values()].map((x) => ({ ...x, delta: x.b - x.a })).filter((x) => x.delta !== 0).sort((p, q) => Math.abs(q.delta) - Math.abs(p.delta));
}

export function compareMonths(kind, src, todayIso = new Date().toISOString().slice(0, 10)) {
  if (kind === "invoices") {
    const read = bank.readInvoices(src.csv);
    const an = bank.analyseInvoices(read);
    const { whole, a, b } = lastTwo(read);
    const mo = (ym) => an.byMonth.find((x) => x.month === ym) ?? { count: 0, cents: 0 };
    const A = mo(a), B = mo(b);
    const movers = moversOf(read.rows.filter((r) => r.cents > 0), a, b, (r) => bank.jobKey(r.description) || "NO DESCRIPTION", (r) => masked(r.description.slice(0, 60)), (r) => r.cents).slice(0, 8);
    const run = whole.map((ym, i) => { const x = mo(ym); const prev = i ? mo(whole[i - 1]) : null; return [monthName(ym), String(x.count), money(x.cents), prev ? pctChange(prev.cents, x.cents) : ""]; });
    const first = mo(whole[0]), last = B;
    const text = join(
      `## ${monthName(b)} against ${monthName(a)}: your invoices`,
      src.origin ?? "",
      `Invoiced: ${money(A.cents)} over ${A.count} invoices in ${monthName(a)}, ${money(B.cents)} over ${B.count} in ${monthName(b)} (${signed(B.cents - A.cents)}, ${pctChange(A.cents, B.cents)}). From your file.`,
      whole.length > 2 ? `Across the ${whole.length} whole months in the file, invoicing went from ${money(first.cents)} in ${monthName(whole[0])} to ${money(last.cents)} in ${monthName(b)} (${pctChange(first.cents, last.cents)}).` : "",
      movers.length ? ["### The jobs that moved most", table(["Job", monthName(a), monthName(b), "Change", "Rows"], movers.map((x) => [x.name, `${x.na} · ${money(x.a)}`, `${x.nb} · ${money(x.b)}`, signed(x.delta), lines(x.lines, 4)]))].join("\n\n") : "",
      ["### Every whole month", table(["Month", "Invoices", "Came to", "Against the month before"], run, 24)].join("\n\n"),
      seasonNote(whole),
    staleness(read.last, todayIso),
      "Whole months only: a month the file covers in part is left out. Credits are left out.",
    );
    return { text, data: { kind, months: { from: a, to: b }, a: { invoices: A.count, usd: dollars(A.cents) }, b: { invoices: B.count, usd: dollars(B.cents) },
      movers: movers.map((x) => ({ job: x.name, a_usd: dollars(x.a), b_usd: dollars(x.b), change_usd: dollars(x.delta), lines: x.lines })),
      whole_months: whole.map((ym) => ({ month: ym, invoices: mo(ym).count, usd: dollars(mo(ym).cents) })) } };
  }
  const read = bank.readStatement(src.csv);
  const an = bank.analyseStatement(read);
  const { whole, a, b } = lastTwo(read);
  const mo = (ym) => an.byMonth.find((x) => x.month === ym) ?? { inCents: 0, outCents: 0, netCents: 0 };
  const A = mo(a), B = mo(b);
  const movers = moversOf(read.rows.filter((r) => r.cents < 0 && !r.transfer), a, b, (r) => r.key, (r) => payeeName(r.payee), (r) => -r.cents).slice(0, 8);
  // a payroll paid every two weeks runs three times in some months and twice in others: that part of a
  // change is the calendar, and is said apart from spending
  const runs = new Map();
  for (const r of read.rows.filter((x) => x.payroll && x.cents < 0 && !x.transfer)) {
    const ym = r.date.slice(0, 7);
    if (ym !== a && ym !== b) continue;
    const x = runs.get(r.key) ?? { name: payeeName(r.payee), a: 0, b: 0, ca: 0, cb: 0 };
    if (ym === a) { x.a += 1; x.ca += -r.cents; } else { x.b += 1; x.cb += -r.cents; }
    runs.set(r.key, x);
  }
  const calendar = [...runs.values()].filter((x) => x.a !== x.b);
  const calendarCents = calendar.reduce((s, x) => s + (x.cb - x.ca), 0);
  const calendarLine = calendar.length
    ? `Payday count: ${calendar.map((x) => `${x.name} ran ${x.a} times in ${monthName(a).split(" ")[0]} and ${x.b} in ${monthName(b).split(" ")[0]}`).join("; ")}. ${signed(calendarCents)} of the change in money out is the number of paydays in the month, not spending; without it, money out changed ${signed(B.outCents - A.outCents - calendarCents)}.`
    : "";
  const text = join(
    `## ${monthName(b)} against ${monthName(a)}: your bank statement`,
    src.origin ?? "",
    [
      `- **In:** ${money(A.inCents)} → ${money(B.inCents)} (${signed(B.inCents - A.inCents)}, ${pctChange(A.inCents, B.inCents)})`,
      `- **Out:** ${money(A.outCents)} → ${money(B.outCents)} (${signed(B.outCents - A.outCents)}, ${pctChange(A.outCents, B.outCents)})`,
      `- **Net:** ${money(A.netCents)} → ${money(B.netCents)}`,
    ].join("\n"),
    calendarLine,
    movers.length ? ["### Where the money out moved most", table(["Payee", monthName(a), monthName(b), "Change", "Rows"], movers.map((x) => [x.name, money(x.a), money(x.b), signed(x.delta), lines(x.lines, 4)]))].join("\n\n") : "",
    seasonNote(whole),
    staleness(read.last, todayIso),
    "From your file. Whole months only. Moves between your own accounts and card bills are kept apart, as in read_bank_statement.",
  );
  return { text, data: { kind, months: { from: a, to: b },
    a: { in_usd: dollars(A.inCents), out_usd: dollars(A.outCents), net_usd: dollars(A.netCents) },
    b: { in_usd: dollars(B.inCents), out_usd: dollars(B.outCents), net_usd: dollars(B.netCents) },
    movers: movers.map((x) => ({ payee: x.name, a_usd: dollars(x.a), b_usd: dollars(x.b), change_usd: dollars(x.delta), lines: x.lines })) } };
}

// ==================================================================== get_lines --
export function getLines(kind, src, wantedLines, find = {}) {
  const records = bank.parseCsv(src.csv);
  const byLine = new Map(records.map((r) => [r.line, r]));
  let read = null;
  try { read = kind === "invoices" ? bank.readInvoices(src.csv) : bank.readStatement(src.csv); } catch { /* the raw rows still show */ }
  const parsed = new Map((read?.rows ?? []).map((r) => [r.line, r]));
  // found by date and amount: the same row whatever the file's order, so the owner's own bank file and the kept copy agree
  let wanted = wantedLines ?? [];
  let foundBy = "";
  if (!wanted.length) {
    if (!find.date && find.amount == null) throw new ToolError("Give lines, or a date and an amount to find the row by.");
    const c = find.amount != null ? Math.round(Math.abs(find.amount) * 100) : null;
    wanted = (read?.rows ?? []).filter((r) => (!find.date || r.date === find.date) && (c == null || Math.abs(r.cents) === c)).map((r) => r.line).slice(0, 50);
    foundBy = `Found by ${[find.date ? day(find.date) : "", c != null ? money(c) : ""].filter(Boolean).join(" and ")}: ${wanted.length ? `${wanted.length} row${wanted.length === 1 ? "" : "s"}` : "no row of the file matches"}.`;
  }
  const header = records[0]?.cells ?? [];
  const out = [...new Set(wanted)].sort((x, y) => x - y).map((n) => {
    const raw = byLine.get(n);
    const r = parsed.get(n);
    const as = !raw ? "no such line in the file"
      : !r ? (n === records[0]?.line ? "the header row" : "not read as a transaction (a balance, a total or a blank amount)")
        : kind === "invoices" ? (r.cents > 0 ? "an invoice" : "a credit, kept apart")
          : r.transfer ? "a move between your own accounts or a card bill, kept apart"
            : r.cents < 0 ? `money out, to ${r.payee}` : `money in, from ${r.payee}`;
    return { line: n, cells: raw ? masked(raw.cells) : null, date: r?.date ?? null, description: r?.description != null ? masked(r.description) : null, usd: r ? dollars(r.cents) : null, read_as: masked(as) };
  });
  const text = join(
    `## Lines from your ${KINDS[kind]}`,
    src.origin ?? "",
    foundBy,
    table(["Line", "Date", "Description", "Amount", "Read as"], out.map((x) => [String(x.line), x.date ? day(x.date) : "", x.description ?? (x.cells ? x.cells.join(" · ") : ""), x.usd != null ? money(Math.round(x.usd * 100)) : "", x.read_as]), 50),
    header.length ? `The file's columns: ${masked(header).join(", ")}.` : "",
  );
  return { text, data: { kind, lines: out } };
}

// ==================================================================== this_week --
export async function thisWeek(ctx, args = {}) {
  const today = ownersToday(args.today, ctx.now?.() ?? new Date());
  const t = isoOf(today);
  const soon = isoOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7));
  const [record, proposals, readingGot, uploads] = await Promise.all([ctx.record(), ctx.myProposals(), ctx.reading(), ctx.uploads()]);

  const open = record.calls.filter((c) => c.status === "open");
  const overdue = open.filter((c) => c.graded_how?.due_by && c.graded_how.due_by < t);
  const dueSoon = open.filter((c) => c.graded_how?.due_by && c.graded_how.due_by >= t && c.graded_how.due_by <= soon);
  const waiting = proposals.filter((p) => p.status === "waiting");
  const decided = proposals.filter((p) => p.status !== "waiting" && p.decided_at && daysBetween(String(p.decided_at).slice(0, 10), t) <= 14);

  let move = null;
  const row = readingGot?.reading;
  if (row && row.sha256 === fingerprint(row.snapshot) && !audit(row.snapshot).length && row.snapshot.top) move = { finding: row.snapshot.top, published: row.approved_at };

  let charges = null;
  let lead = null;
  const statement = uploads.files.find((f) => f.report_type === "bank_statement");
  if (statement) {
    const got = await onFile(ctx, "bank_statement");
    const read = got.read;
    const cash = cashAhead(bank.analyseStatement(read), read, today, 7);
    // the next payroll, within the month, and whether it is covered (the kept copy has no balance column, so it says how to get one)
    const payroll = payrollLine(cashAhead(bank.analyseStatement(read), read, today, 31), balanceOf(got.src?.csv), t);
    charges = { list: cash.rows, cash, payroll, stale: staleness(read.last, t), sent: statement.uploaded_at };
    const age = daysBetween(read.last, t);
    // an old statement is the first thing to fix: everything counted from it waits on a new one
    if (age > FRESH_DAYS) lead = `**Your statement ends ${day(read.last)}, ${age} days ago.** Send this month's through your upload link: the charges below are counted forward from the old one, and your next reading starts from the new one.`;
  }
  const disagree = (await crossCheck(ctx)).data.findings;
  // the biggest move the files on hand support, when it is not the reading's own move
  const moves = (await moneyMoves({}, ctx)).moves;
  const big = moves.find((m) => !(move && m.what && move.finding.title && move.finding.title.includes(m.what.split(":")[0]))) ?? null;

  const parts = [`## This week, ${day(t)} to ${day(soon)}`];
  if (lead) parts.push(lead);
  if (overdue.length || dueSoon.length) {
    parts.push(["### Grades due on your Record",
      ...overdue.map((c) => `- **Overdue:** ${c.move} (${c.ref}): its grade was due ${day(c.graded_how.due_by)}. Send Hagen ${c.graded_how.on ? `what it is graded on: ${c.graded_how.on}` : "your latest numbers"}.`),
      ...dueSoon.map((c) => `- ${c.move} (${c.ref}): graded by ${day(c.graded_how.due_by)}${c.graded_how.on ? `, on ${c.graded_how.on}` : ""}.`)].join("\n"));
  } else if (open.length) {
    parts.push(`### Grades due on your Record\n\nNone falls due this week. ${open.length} call${open.length === 1 ? " is" : "s are"} open; my_record lists ${open.length === 1 ? "it" : "them"}.`);
  }
  if (move) parts.push(["### The move for this week, from your reading", findingText(move.finding, true)].join("\n\n"));
  if (big) {
    const midOf = (m) => (m.estimate ? `about ${money(Math.round(m.year[1] / 10) * 1000)}` : money(Math.round(m.year[1] * 100)));
    const mid = midOf(big);
    const worth = `${mid} in the next 12 months at the middle of its range: a middle, not a forecast`;
    // the largest by the middle of its range, when the firmest-graded next one is not it: both are named
    const largest = moves.filter((m) => m !== big && !(move && move.finding.title && move.finding.title.includes(m.what.split(":")[0])))
      .sort((x, y) => y.year[1] - x.year[1])[0];
    const larger = largest && largest.year[1] > big.year[1] ? `The largest by the middle of its range is ${largest.what}: ${midOf(largest)}, graded on ${largest.how}.` : "";
    // why two moves: the reading's is the one Hagen picked and published; this one is next in money_moves' order
    const surer = move ? " The move above is the one Hagen picked for your reading; this is the next in money_moves' order, firmest grade first." : "";
    parts.push(["### The next money move in your files",
      `**${big.what}**: ${worth}, ${big.range}. From ${big.from}; graded on ${big.how}.${surer}${big.proposal ? " A proposal for it is ready: money_moves shows it, and propose_move sends it once you say yes." : ""}`,
      larger,
      moves.length > 1 ? `money_moves lists all ${moves.length}, firmest grade first.` : ""].filter(Boolean).join("\n\n"));
  }
  if (disagree.length) parts.push(["### Your files disagree", ...disagree.map((f) => `- ${f.text}`), "check_my_files shows both side by side."].join("\n"));
  if (charges) {
    parts.push([`### Charges expected by ${day(soon)}`,
      charges.list.length ? [cashLine(charges.cash), table(["Date", "Payee", "Amount", "Every", "What it is"], charges.list.map((u) => [day(u.date), payeeName(u.payee), money(u.cents), `${u.every}${u.rose ? " (went up)" : ""}`, u.what]), 20)].join("\n\n") : "None of the repeating charges, payroll runs or loan payments in your statement falls in these 7 days.",
      `Counted forward from the statement you sent Hubricon${charges.sent ? ` on ${day(charges.sent)}` : ""}: each charge, payroll run and loan payment at its last amount from its last date. Expected, not a bill.`,
      charges.payroll ?? "",
      charges.stale ?? ""].filter(Boolean).join("\n\n"));
  }
  if (waiting.length || decided.length) {
    parts.push(["### Moves you proposed",
      ...waiting.map((p) => `- Waiting for Hagen: ${p.move.move} (${String(p.id).slice(0, 8)}, sent ${day(p.created_at)}).`),
      ...decided.map((p) => `- ${p.status === "called" ? "Called" : p.status === "declined" ? "Not called" : "Withdrawn"}: ${p.move.move.replace(/[.!?]+$/, "")}${p.note ? `. Hagen: ${p.note.replace(/[.!?]+$/, "")}` : ""}.`)].join("\n"));
  }
  if (parts.length === 1) parts.push("Nothing on your Record falls due this week, and no statement is on file to count charges from. read_bank_statement reads one now.");
  parts.push("Every move is yours to make or leave. Hubricon changes nothing in your accounts.");
  return {
    text: join(...parts),
    data: {
      from: t, until: soon,
      grades_overdue: overdue.map((c) => ({ ref: c.ref, move: c.move, due_by: c.graded_how.due_by, on: c.graded_how.on })),
      grades_due: dueSoon.map((c) => ({ ref: c.ref, move: c.move, due_by: c.graded_how.due_by, on: c.graded_how.on })),
      biggest_move: big ? { what: big.what, usd_next_12_months: { low: big.year[0], middle: big.year[1], high: big.year[2] }, middle_is: "the middle of the range, not a forecast", estimate: big.estimate, proposal_ready: Boolean(big.proposal) } : null,
      reading_move: move ? { title: move.finding.title, worth: move.finding.worth?.text ?? null, move: move.finding.move ?? null } : null,
      charges: charges ? { stale: charges.stale, expected: charges.list.map((u) => ({ date: u.date, payee: payeeName(u.payee), usd: dollars(u.cents), every: u.every, is: u.what, rose: u.rose })), out_usd: dollars(charges.cash.outCents), bought_as_needed_usd: dollars(charges.cash.neededCents), in_at_file_pace_usd: dollars(charges.cash.inPaceCents), payroll: charges.payroll ?? null } : null,
      statement_stale: lead ? true : false,
      files_disagree: disagree,
      proposals_waiting: waiting.map((p) => ({ ref: String(p.id).slice(0, 8), move: p.move.move, sent: p.created_at })),
    },
  };
}
