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
import { cleanName, wholeMonths } from "../reading.js";
import { holderOf, isLead, peoplePaid, toHolder } from "../checks.js";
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
function readAs(want, name, csv, known = null) {
  if (!csv.trim()) throw new ToolError("The csv is empty. Pass the file's whole text.");
  // a file from the upload page is already known to be what it is: its three columns read as either kind
  if (known === want) {
    try {
      return start.FILE_KINDS[want].parse(csv);
    } catch (err) {
      throw new ToolError(`The ${start.FILE_KINDS[want].name} on file could not be read: ${err.message}`);
    }
  }
  const r = start.readExport(name, csv);
  if (r.error) {
    if (r.error === start.UNRECOGNISED) throw new ToolError(NOT_A_STATEMENT);
    throw new ToolError(r.detail && r.detail !== r.error ? `${r.error} (${r.detail})` : r.error);
  }
  if (r.kind === want) return r.parsed;
  if (r.kind === "invoices") throw new ToolError("This file reads as invoices, not a bank statement. Call read_invoices with the same text.");
  if (r.kind === "bank_statement") throw new ToolError("This file reads as a bank statement, not invoices. Call read_bank_statement with the same text.");
  if (r.kind === "invoice_lines") throw new ToolError("This file reads as an invoice export, one row per invoice line. These tools read a bank statement and invoices; an invoice export is read at hubricon.com/start.");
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
// /start says "Card fees" over what a processor deposited when its fees are not on the statement; here a
// deposits figure is never shown under a fees label
// two relabels so one answer never reads as three different "recurring" totals: this line counts every
// payment that repeats, payroll and loans included; the yearly figure counts fixed charges only
const factLines = (facts) => facts.map((f) => (f.k === "Card fees" && /deposited/.test(f.v) ? { ...f, k: "Card processors" }
  : f.k === "Recurring charges" ? { ...f, k: "Every payment that repeats, payroll and loans included", sub: `${f.sub} The yearly figure on repeat counts fixed charges only.` } : f))
  .map((f) => `- **${f.k}:** ${f.v}. ${f.sub}`).join("\n");

/** "Graded on your next statement." -> "If Hubricon calls it, it is graded on your next statement." */
const ifCalled = (grade) => `If Hubricon calls it, it is ${grade.charAt(0).toLowerCase()}${grade.slice(1)}`;
const SIZE_IT = "A raise, sized with a range: size it with size_a_raise (up to five jobs, each with its price and jobs a month), or read the invoices with read_invoices.";

/**
 * /start's first calls, as candidates: a candidate is not a call until Hubricon writes it on the
 * Record, so "The call:" becomes "The move:", and how it would be graded says "if Hubricon calls it".
 */
/** Cover a shop has to keep: a rise here is a quote to get, never a policy to drop. */
const KEEP_COVER = /\b(?:INS|INSUR\w*|ASSUR\w*|MUTUAL|INDEMNITY|PROGRESSIVE|GEICO|STATE ?FARM|ALLSTATE|NATIONWIDE|TRAVELERS|HISCOX|NEXT INS|LIBERTY|HARTFORD|WORKERS ?COMP)\b/i;
/** The place the work is done: rent, a lease or a mortgage is never on a list to cut. */
const KEEP_PLACE = /\b(?:RENT|RENTAL|LEASE|LEASING|MORTGAGE|MTG|LANDLORD|PROPERTIES|PROPERTY MGMT|PROPERTY MANAGEMENT|REALTY)\b/i;

/**
 * The move for a charge that rose, in the reading's words (lib/reading.js): ask, then quote. Never
 * "cancel": insurance a shop with trucks must carry, a lease, a licence are kept, and the question is
 * the price.
 */
export function roseMove(r) {
  const who = cleanName(r.payee);
  return KEEP_COVER.test(`${r.payee} ${r.key ?? ""}`)
    ? `Call ${who}. Ask what changed: the rate, or what the policy covers. Then get one other quote for the same cover; keep the cover you need.`
    : `Call ${who}. Ask what changed: the price, or what the bill covers. If it's the price, ask to go back to ${money(r.fromCents)}, then get one other quote.`;
}

/**
 * /start's first calls, as candidates: a candidate is not a call until Hubricon writes it on the
 * Record, so "The call:" becomes "The move:", and how it would be graded says "if Hubricon calls it".
 * Two moves are said better here than on the page: a charge that rose is asked about, never
 * cancelled (roseMove); and "the other recurring charges" are named one by one with their dollars,
 * biggest first, so a rent in the total is seen to be a rent.
 */
function candidates(moves, a = null, read = null) {
  return moves.map((m) => {
    const base = {
      what: m.what, worth: m.worth, graded_if_called: ifCalled(m.grade), lines: m.lines ? [...m.lines].sort((x, y) => x - y) : [],
    };
    if (m.worth == null) return { ...base, move: SIZE_IT, text: `Your prices. The move: ${SIZE_IT}` };
    const rose = a?.rose.find((r) => m.lines?.length && r.lines.some((l) => m.lines.includes(l)) && m.what.startsWith(r.payee));
    if (rose) {
      const move = roseMove(rose);
      return { ...base, worth: `${m.worth} (${money(rose.perMonthCents * 12)} a year, if it stays there)`, move, text: `${rose.payee} rose from ${money(rose.fromCents)} to ${money(rose.toCents)}. The move: ${move}` };
    }
    if (a && /other recurring charge/.test(m.what)) {
      // never on a list to cut: a person paid every week or two (wages), a supplier bought as needed, a truck note or a loan
      const notToCut = (s) => (/^(?:ZELLE|VENMO|CASH ?APP)\b/.test(s.key) && /weekly|biweekly/.test(String(s.cadence)))
        || /\b(?:SUPPLY|SUPPLIES|SUPP|DIST\w*|WHOLESALE|FERGUSON|JOHNSTONE|WINSUPPLY|GRAINGER|HOME DEPOT|LOWES|GRAYBAR|CED|REXEL|SITEONE|SHERWIN\w*|CARRIER ENTERPRISE|FORD CREDIT|FORD MOTOR CREDIT|ALLY|GM FINANCIAL|TOYOTA|KUBOTA|DEERE|ONDECK|BLUEVINE|LOAN|AUTOPAY AUTO)\b/.test(s.key);
      // a charge last paid over one and a half of its own gaps before the file ends has stopped: nothing to cut
      const fileEnd = read ? bank.dayOf(read.last) : null;
      const stopped = (s) => { const ds = (s.amounts ?? []).map((x) => bank.dayOf(x.date)); const gap = ds.length > 1 ? (ds[ds.length - 1] - ds[0]) / (ds.length - 1) : 30; return fileEnd != null && fileEnd - bank.dayOf(s.lastDate) > gap * 1.5 + 3; };
      const all = a.recurring.filter((s) => !s.payroll && !s.financing && !s.usage && !s.rose && !s.processor && !notToCut(s) && !stopped(s)).sort((x, y) => y.perMonthCents - x.perMonthCents);
      // rent, a lease or a mortgage is where the work is done: never on a list to cut, and never in its total
      const words = (s) => [s.payee, s.key ?? "", ...(read ? (s.lines ?? []).slice(0, 3).map((n) => read.rows.find((r) => r.line === n)?.description ?? "") : [])].join(" ");
      const keep = all.filter((s) => KEEP_PLACE.test(words(s)));
      const others = all.filter((s) => !keep.includes(s));
      const list = others.slice(0, 8).map((s) => `${s.payee} ${money(s.perMonthCents)} a month`).join(", ");
      const kept = keep.length ? ` Not on the list: ${keep.map((s) => `${s.payee} ${money(s.perMonthCents)} a month`).join(", ")}, rent or a lease, where the work is done.` : "";
      const move = others.length
        ? `Go down the list and cut what you no longer use: ${list}${others.length > 8 ? `, and ${others.length - 8} more` : ""}. A plan your work runs on is among them; it is not one to cut.${kept}`
        : `Every other recurring charge is rent or a lease.${kept}`;
      // said from the charges listed: a card processor's own plan is how card money comes in, so it is never on the list
      const sum = others.reduce((s, x) => s + x.perMonthCents, 0);
      const what = `${others.length} other recurring charge${others.length === 1 ? "" : "s"}`;
      return { ...base, what, worth: `${money(sum)} a month`, move, text: `${what}, ${money(sum)} a month. The move: ${move}` };
    }
    return { ...base, move: m.move, text: m.text.replace(/The call: /g, "The move: ") };
  });
}

/**
 * The balance a statement prints, when it has a Balance column (the copy Hubricon keeps does not): the
 * latest one, on the file's last date, with its line. Whether the file runs newest first or oldest first
 * is read from its dates. null when there is none.
 */
export function balanceOf(csv) {
  if (typeof csv !== "string") return null;
  const recs = bank.parseCsv(csv);
  const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  for (let h = 0; h < Math.min(recs.length, 40); h++) {
    const heads = recs[h].cells.map(norm);
    const b = heads.findIndex((x) => /^(?:runningbalance|balance|runningbal|bal|availablebalance|ledgerbalance)$/.test(x));
    if (b < 0) continue;
    const dateCols = heads.map((x, i) => (/date/.test(x) ? i : -1)).filter((i) => i >= 0);
    const rows = [];
    for (const r of recs.slice(h + 1)) {
      const d = dateCols.map((i) => bank.parseDate(r.cells[i])).find(Boolean);
      const c = bank.parseCents(r.cells[b]);
      if (d && c != null) rows.push({ date: d, cents: c, line: r.line });
    }
    if (rows.length < 2) return null;
    const newestFirst = rows[0].date > rows[rows.length - 1].date;
    const last = newestFirst ? rows[0] : rows[rows.length - 1];
    return { ...last, column: recs[h].cells[b] };
  }
  return null;
}

/**
 * The money going out from `today` for `days`, payroll and loans included (the /start list leaves
 * them out, as it counts what goes out on repeat): each fixed charge, payroll run and loan payment at
 * its last amount, counted forward from its last date, and what is bought as needed (supplies, fuel)
 * at the pace of the file's last 13 weeks; and the money in at that pace over the same days. Both
 * paces are estimates. Taxes and card bills are in neither.
 */
export function cashAhead(a, read, today, days) {
  const until = (iso) => iso <= new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) + days * 86400000).toISOString().slice(0, 10);
  // a lead plan billed the same each month comes like a bill, but it is what winning work costs: called leads
  const leadPayees = new Set(read.rows.filter((r) => r.cents < 0 && isLead(r)).map((r) => r.payee));
  const fixed = start.repeatModel(a, { today, fileEnd: read.last }).upcoming.map((u) => ({ ...u, what: leadPayees.has(u.payee) ? "leads" : "fixed" }));
  // payroll and loans counted forward the same way, by the same code
  const own = a.recurring.filter((s) => s.payroll || s.financing);
  const kind = new Map(own.map((s) => [s.payee, s.payroll ? "payroll" : "loan"]));
  const more = start.repeatModel({ ...a, recurring: own.map((s) => ({ ...s, payroll: false, financing: false })), cardFees: { perMonthCents: 0 } }, { today, fileEnd: read.last })
    .upcoming.map((u) => ({ ...u, what: kind.get(u.payee) ?? "loan" }));
  // payroll runs, from the runs themselves: every payroll line on one day (net, tax, 401(k)) is one run, a service's
  // own fee is not a run, and the next runs come at the runs' own gap at the last run's size. A run's amount changes
  // every time, so it is never found as a fixed charge of one amount
  const runDays = new Map();
  const fee = (r) => /\bFEES?\b/.test(r.key) || /\bFEES?\b|DES:\s*FEE/.test(String(r.description ?? "").toUpperCase());
  for (const r of read.rows) if (r.payroll && r.cents < 0 && !r.transfer && !fee(r)) runDays.set(r.date, (runDays.get(r.date) ?? 0) - r.cents);
  // a day whose payroll lines come to under a fifth of a usual run is a service's charge, not a run
  const sizes = [...runDays.values()].sort((x, y) => x - y);
  const usualRun = sizes.length ? sizes[Math.floor((sizes.length - 1) / 2)] : 0;
  for (const [d, c] of runDays) if (c < usualRun * 0.2) runDays.delete(d);
  const dates = [...runDays.keys()].sort();
  const byRuns = [];
  if (dates.length >= 3) {
    const gaps = dates.slice(1).map((d, i) => bank.dayOf(d) - bank.dayOf(dates[i])).sort((x, y) => x - y);
    const gap = gaps[Math.floor((gaps.length - 1) / 2)];
    const lastDate = dates[dates.length - 1], lastCents = runDays.get(lastDate);
    const payee = (read.rows.find((r) => r.payroll && r.date === lastDate && !fee(r)) ?? {}).payee ?? "Payroll";
    // a steady gap only (most within 3 days of it): payroll on the 1st and 15th is counted by its days below, and
    // payroll on no schedule is named, never projected
    const steady = gaps.filter((g) => Math.abs(g - gap) <= 3).length >= gaps.length * 0.8 && gaps.every((g) => g % 7 === 0 || Math.abs(g - gap) <= 1);
    const semi = semimonthly(read, own.filter((s) => s.payroll).map((s) => s.key), today, days).rows.length > 0;
    if (gap >= 5 && gap <= 35 && steady && !semi) for (let d = bank.dayOf(lastDate) + gap; byRuns.length < 12; d += gap) {
      const iso = new Date(d * 86400000).toISOString().slice(0, 10);
      if (!until(iso)) break;
      if (d > bank.dayOf(new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())).toISOString().slice(0, 10)) - 1) byRuns.push({ payee: payee.replace(/\s+(?:Net|Tax|Pay|Payroll)\b.*$/i, ""), date: iso, cents: lastCents, every: `every ${gap} days`, rose: false, what: "payroll" });
    }
  }
  // payroll paid twice a month (the 1st and 15th, the 15th and last day) is not one of the file's even cadences: counted here by day of month
  const twice = byRuns.length ? { rows: [] } : semimonthly(read, own.filter((s) => s.payroll).map((s) => s.key), today, days);
  const rows = [...fixed, ...(byRuns.length ? more.filter((u) => u.what !== "payroll") : more), ...byRuns, ...twice.rows].filter((u) => until(u.date)).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : y.cents - x.cents));
  const sum = (w) => rows.filter((u) => !w || u.what === w).reduce((s, u) => s + u.cents, 0);
  // payroll seen in the last 45 days that could not be counted forward is named, never left out in silence
  const seen = read.rows.filter((r) => r.payroll && r.cents < 0 && bank.dayOf(read.last) - bank.dayOf(r.date) <= 45);
  const unprojected = seen.length && !rows.some((u) => u.what === "payroll") && !twice.rows.length && !more.some((u) => u.what === "payroll")
    ? { payee: seen[seen.length - 1].payee, cents: -seen[seen.length - 1].cents, date: seen[seen.length - 1].date } : null;
  const from = bank.dayOf(read.last) - 91;
  // money in from the work: a loan or a credit line drawn is never the pace of the work
  const fromWork = (r) => r.cents > 0 && !r.transfer && !r.financing && !/\b(?:LOAN|ADVANCE|LOC|LINE OF CREDIT|CREDIT LINE|DRAW|EIDL|SBA)\b/.test(`${r.key} ${String(r.description ?? "").toUpperCase()}`);
  const inRows = read.rows.filter((r) => fromWork(r) && bank.dayOf(r.date) > from);
  const spanDays = Math.min(91, Math.max(1, bank.dayOf(read.last) - bank.dayOf(read.first) + 1));
  const recentPerDay = inRows.reduce((s, r) => s + r.cents, 0) / spanDays;
  const recent = Math.round(recentPerDay * days);
  // a seasonal business: when the file holds the same days a year ago, the lower of the two, both named
  const todayNo = Math.floor(today.getTime() / 86400000), y0 = todayNo - 365, y1 = y0 + days;
  const yearAgo = bank.dayOf(read.first) <= y0 && bank.dayOf(read.last) >= y1
    ? read.rows.filter((r) => fromWork(r) && bank.dayOf(r.date) >= y0 && bank.dayOf(r.date) < y1).reduce((s, r) => s + r.cents, 0) : null;
  const inPace = yearAgo != null ? Math.min(recent, yearAgo) : recent;
  const inPerDay = inPace / days;
  // bought as needed: every payment out that is not a fixed charge, payroll, a loan, a tax, a card bill or a transfer
  const fixedKeys = new Set(a.recurring.filter((s) => !s.usage).map((s) => s.key));
  const asNeeded = read.rows.filter((r) => r.cents < 0 && !r.transfer && !r.cardBill && !r.payroll && !r.financing && !fixedKeys.has(r.key)
    && !/\b(IRS|EFTPS|TAX(ES)?|COMPTROLLER|TREAS)/i.test(`${r.payee ?? ""} ${r.description}`) && bank.dayOf(r.date) > from);
  // of those, people paid by Zelle or cheque every week or two (wages, as every_check reads them) and the owner's
  // family's draws: still money out, named apart from what is bought
  const paidKeys = new Set(peoplePaid(read).map((p) => p.key)), holder = holderOf(read);
  const wageOf = (r) => paidKeys.has(r.key) && !toHolder(r.key, holder), drawOf = (r) => toHolder(r.key, holder);
  const perDay = (f) => -asNeeded.filter(f).reduce((s, r) => s + r.cents, 0) / spanDays;
  const wagesCents = Math.round(perDay(wageOf) * days), drawsCents = Math.round(perDay(drawOf) * days);
  const neededPerDay = perDay((r) => !wageOf(r) && !drawOf(r));
  const needed = Math.round(neededPerDay * days);
  return { rows, days, outCents: sum() + needed + wagesCents + drawsCents, fixedCents: sum("fixed"), leadsCents: sum("leads"), payrollCents: sum("payroll"), loanCents: sum("loan"), neededCents: needed, wagesCents, drawsCents,
    inPaceCents: inPace, recentCents: recent, yearAgoCents: yearAgo, paceDays: spanDays, inPerDay, neededPerDay, fileEnd: read.last, payrollUnprojected: unprojected };
}

/**
 * Payroll paid twice a month: a payroll payee (not already counted at an even cadence) paid exactly
 * twice in each of at least 3 whole months, on days of the month that hold (each within 3 days of its
 * middle). Counted forward on those days at the last run's amount; a day past a month's end is its last day.
 */
export function semimonthly(read, countedKeys, today, days) {
  const counted = new Set(countedKeys);
  const by = new Map();
  for (const r of read.rows) if (r.payroll && r.cents < 0 && !counted.has(r.key)) { if (!by.has(r.key)) by.set(r.key, []); by.get(r.key).push(r); }
  const whole = new Set(wholeMonths(read));
  const out = [];
  const from = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  for (const runs of by.values()) {
    const months = new Map();
    for (const r of runs) { const ym = r.date.slice(0, 7); if (whole.has(ym)) { if (!months.has(ym)) months.set(ym, []); months.get(ym).push(r); } }
    const pairs = [...months.values()].filter((xs) => xs.length === 2);
    if (pairs.length < 3 || pairs.length < months.size - 1) continue;
    const d1 = pairs.map((xs) => +xs[0].date.slice(8)).sort((x, y) => x - y), d2 = pairs.map((xs) => +xs[1].date.slice(8)).sort((x, y) => x - y);
    const mid = (xs) => xs[Math.floor(xs.length / 2)];
    const [a1, a2] = [mid(d1), mid(d2)];
    if (d1.some((d) => Math.abs(d - a1) > 3) || d2.some((d) => Math.abs(d - a2) > 3)) continue;
    const last = runs[runs.length - 1];
    for (let m = 0; m <= Math.ceil(days / 28) + 1; m++) {
      const y = today.getFullYear(), mo = today.getMonth() + m;
      const end = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
      for (const d of [a1, a2]) {
        const t = Date.UTC(y, mo, Math.min(d, end));
        if (t >= from) out.push({ payee: last.payee, date: new Date(t).toISOString().slice(0, 10), cents: -last.cents, every: "twice a month", rose: false, what: "payroll" });
      }
    }
  }
  return { rows: out };
}

/** cashAhead, said: the totals, and what is in neither side. */
export function cashLine(c) {
  const parts = [c.fixedCents ? `fixed charges ${money(c.fixedCents)}` : "", c.leadsCents ? `lead plans ${money(c.leadsCents)}` : "", c.payrollCents ? `payroll ${money(c.payrollCents)}` : "", c.loanCents ? `loan payments ${money(c.loanCents)}` : "",
    c.wagesCents ? `people paid by Zelle or cheque ${money(c.wagesCents)} at the file's pace` : "", c.drawsCents ? `your draws ${money(c.drawsCents)} at the file's pace` : "",
    c.neededCents ? `bought as needed, such as supplies and fuel, ${money(c.neededCents)} at the file's pace` : ""].filter(Boolean);
  return `**Out over these ${c.days} days: about ${money(c.outCents)}**${parts.length > 1 ? ` (${parts.join(", ")})` : ""}. In: about ${money(c.inPaceCents)}, ${c.yearAgoCents != null ? `the lower of the file's last ${Math.round(c.paceDays / 7)} weeks' pace (${money(c.recentCents)}) and the same days a year ago (${money(c.yearAgoCents)}), so a season is not read as the pace` : `at the pace of the file's last ${Math.round(c.paceDays / 7)} weeks`}; loan and credit-line draws are not counted in. Both are estimates from your file; taxes and card bills are in neither.`;
}

/**
 * Whether the next payroll is covered: the balance the statement prints, plus money in and less money out
 * at the file's pace, to the payroll's day. Said only from a balance at most 7 days old; an older one
 * is named with its date, and the answer waits on a current statement.
 */
export function payrollLine(cash, balance, todayIso, { kept = true } = {}) {
  // the next run, never a payroll service's own fee; a run's lines on one day (net pay and its taxes) are one run
  const runs = cash.rows.filter((u) => u.what === "payroll" && !/\bFEES?\b/i.test(u.payee ?? ""));
  const first = runs[0];
  const next = first ? { ...first, cents: runs.filter((u) => u.date === first.date).reduce((s, u) => s + u.cents, 0) } : null;
  if (!next) {
    const p = cash.payrollUnprojected;
    return p ? `**Payroll:** your file pays ${cleanName(p.payee)} (last ${money(p.cents)} on ${day(p.date)}), on a schedule Hubricon cannot count forward from this file: not weekly, every 2 weeks or monthly, nor twice a month on steady days. So this answer says nothing about whether the next one is covered; tell your AI the next payroll's date and amount, and compare them with the balance.` : null;
  }
  const run = `${cleanName(next.payee)}'s next payroll, about ${money(next.cents)}, is due ${day(next.date)}`;
  if (!balance) {
    return kept
      ? `**Payroll:** ${run}. Whether it is covered takes the balance: the copy of your statement Hubricon keeps has no balance column, so pass this week's statement, whole, to read_bank_statement as csv.`
      : `**Payroll:** ${run}. Whether it is covered takes the balance, and this file has no balance column: export one from your bank that does (most banks' CSV has a Balance column) and pass it whole.`;
  }
  const age = Math.round(bank.dayOf(todayIso) - bank.dayOf(balance.date));
  if (age > 7) return `**Payroll:** ${run}. Your statement's last balance, ${money(balance.cents)}, is from ${day(balance.date)}, ${age} days ago: too old to say whether it is covered. A statement through this week answers it.`;
  // first with nothing coming in: the balance, day by day, less every charge listed and the payroll itself.
  // Money that has not arrived is never what covers a payroll; the pace figure comes second, and says what it counts on
  const due = cash.rows.filter((u) => u.date <= next.date);
  let run$ = balance.cents, low = { cents: balance.cents, date: balance.date };
  for (const u of due) { run$ -= u.cents; if (run$ < low.cents) low = { cents: run$, date: u.date, payee: u.payee }; }
  const days = Math.max(0, Math.round(bank.dayOf(next.date) - bank.dayOf(balance.date)));
  const inBy = Math.round(cash.inPerDay * days), neededBy = Math.round(cash.neededPerDay * days);
  // nothing coming in still means supplies and fuel bought at the file's pace
  const dry = run$ - neededBy;
  const paced = Math.round(dry + inBy);
  const head = `**Payroll:** ${run}. Your balance was ${money(balance.cents)} on ${day(balance.date)} (line ${balance.line}).`;
  const supplies = neededBy > 0 ? `, about ${money(neededBy)} of supplies and fuel at the file's pace,` : "";
  const dryLine = dry >= 0
    ? `If nothing comes in before then, the charges listed below${supplies} and the payroll still leave ${money(dry)}: covered from the balance alone.`
    : `**If nothing comes in before then, it is short by ${money(-dry)}**: the charges listed below${supplies} and the payroll take the balance below zero${low.cents < 0 ? ` (the listed charges and the payroll, before any supplies, take it to ${money(low.cents)} by ${day(low.date)})` : ""}. It is covered only if at least ${money(-dry)} comes in by ${day(next.date)}.`;
  const paceLine = `At the file's pace (about ${money(inBy)} in${neededBy > 0 ? ` and ${money(neededBy)} of supplies and fuel out` : ""} by then), about ${money(paced)} is left after it. An estimate that counts on money not yet in, not a promise.`;
  return [head, dryLine, paceLine].join(" ");
}

/** When a payee bought as needed counts as having grown against the work: share of money in, whole months. */
export const CREEP_RULE = "A payee bought as needed (supplies, fuel, parts: not a fixed bill, payroll or a loan) grew against the work when, over the file's whole months split in two halves, its share of the money that came in rose by at least 3 points and by at least 15% of itself, and the rise is at least $1,000 a year at the later months' money in. It can be prices, waste, or stock bought ahead: the file shows the share, not the cause.";

/**
 * Spending bought as needed, against the money the work brought in: the first half of the file's whole
 * months against the second. A supplier whose share grew is a price worth asking about, whether or not
 * any one ticket stood out. Needs 4 whole months or more.
 */
export function costCreep(a, read) {
  const months = wholeMonths(read);
  if (months.length < 4) return [];
  const half = Math.floor(months.length / 2);
  const early = new Set(months.slice(0, half)), late = new Set(months.slice(months.length - half));
  const sum = (set, keep) => read.rows.filter((r) => set.has(r.date.slice(0, 7)) && keep(r)).reduce((s, r) => s + r.cents, 0);
  // money the work brought in: a loan or a credit line drawn is never it
  const work = (r) => r.cents > 0 && !r.transfer && !r.financing && !/\b(?:LOAN|ADVANCE|LOC|LINE OF CREDIT|CREDIT LINE|DRAW|EIDL|SBA)\b/.test(`${r.key} ${String(r.description ?? "").toUpperCase()}`);
  const inE = sum(early, work), inL = sum(late, work);
  if (inE <= 0 || inL <= 0) return [];
  const fixed = new Set(a.recurring.filter((s) => !s.usage).map((s) => s.key));
  const out = [];
  for (const p of a.payees) {
    if (p.payroll || fixed.has(p.key)) continue;
    const mine = (r) => r.key === p.key && r.cents < 0 && !r.transfer && !r.payroll && !r.financing && !r.cardBill;
    const e = -sum(early, mine), l = -sum(late, mine);
    if (!e || !l) continue;
    const s1 = e / inE, s2 = l / inL;
    const yearMore = Math.round((s2 - s1) * (inL / half) * 12);
    if (s2 - s1 >= 0.03 && s2 >= s1 * 1.15 && yearMore >= 100000) {
      const lines = read.rows.filter((r) => mine(r) && (early.has(r.date.slice(0, 7)) || late.has(r.date.slice(0, 7)))).map((r) => r.line);
      out.push({ payee: p.payee, key: p.key, early: [...early], late: [...late], earlyCents: e, lateCents: l, inEarly: inE, inLate: inL,
        shareEarly: s1, shareLate: s2, yearMoreCents: yearMore, lines });
    }
  }
  return out.sort((x, y) => y.yearMoreCents - x.yearMoreCents);
}

const monthWord = (ym) => new Date(`${ym}-15T00:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
export const span = (ms) => `${monthWord(ms[0])} to ${monthWord(ms[ms.length - 1])} ${ms[ms.length - 1].slice(0, 4)}`;
const pct1 = (x) => `${(Math.round(x * 1000) / 10).toFixed(1)}%`;

/** One payee that grew against the work, said. */
export function creepText(c) {
  return `${cleanName(c.payee)} took ${pct1(c.shareEarly)} of the money that came in from ${span(c.early)} (${money(c.earlyCents)} of ${money(c.inEarly)}) and ${pct1(c.shareLate)} from ${span(c.late)} (${money(c.lateCents)} of ${money(c.inLate)}). At the earlier share, the later months would have cost about ${money(Math.round(c.yearMoreCents / 1000) * 1000)} a year less (an estimate). The file shows the share, not why: prices, waste and stock bought ahead all look the same here${c.early.length + c.late.length < 24 ? `, and the two halves are different times of year, so the season alone could explain it (a year more of statements, the same months a year apart, can tell)` : ""}.`;
}

/** How stale a file is for "what's coming": a file that ends long before today says so. */
export function staleness(lastIso, todayIso) {
  const gap = Math.round(bank.dayOf(todayIso) - bank.dayOf(lastIso));
  return gap > 45 ? `The file ends ${day(lastIso)}, ${gap} days before today: anything counted forward from it assumes nothing changed since. A newer statement makes it exact.` : null;
}
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const candidateBlock = (cs) => (cs.length ? [
  "### What Hubricon would look at first",
  SEALED_ONLY,
  cs.map((c, i) => `${i + 1}. **${c.what}**${c.worth ? `: ${c.worth}` : ""}. ${c.move} ${c.graded_if_called}${c.lines.length ? ` (${lines(c.lines)})` : ""}`).join("\n"),
].join("\n\n") : "");

// ============================================================== a bank statement --
export function readBankStatement(args, ctx = {}) {
  const name = nameOf(args.file_name, "statement.csv");
  const parsed = readAs("bank_statement", name, args.csv, args.known ?? null);
  const m = start.bankModel({ name, parsed });
  const a = m.analysis;
  const today = ownersToday(args.today, ctx.now?.() ?? new Date());
  const rep = start.repeatModel(a, { today, fileEnd: m.lastDate });
  const lead = start.yearLead(rep);
  const cs = candidates(start.firstMoves({ bank: m }), a, parsed);
  const got = received(args.csv);
  const stale = staleness(parsed.last, isoOf(today));

  const repeatHead = lead
    ? `**${lead.figure} ${lead.unit}.** ${lead.sub}`
    : rep.monthCents ? `**${money(rep.monthCents)} a month goes out on repeat**, ${money(rep.yearCents)} a year. ${rep.rule} From your file.` : "";
  const roseRows = a.rose.map((r) => [cleanName(r.payee), money(r.fromCents), money(r.toCents), day(r.since), money(r.perMonthCents), money(r.perMonthCents * 12), lines(r.lines, 4)]);
  const repeatRows = [...rep.charges].sort((x, y) => y.yearCents - x.yearCents)
    .map((c) => [cleanName(c.payee), c.every, money(c.lastCents), money(c.perMonthCents), money(c.yearCents), c.rose ? "yes" : "", lines(c.lines, 4)]);
  // the card processors' own fee lines are in the yearly figure; a row of their own makes the table add up to it
  // its month is the fee lines over the file's months, so a $60 plan over a file a little under 6 months reads $60.54: said so
  const feeLines = (a.cardFees.lines ?? []).map((n) => parsed.rows.find((r) => r.line === n)).filter(Boolean);
  const feeAmounts = [...new Set(feeLines.map((r) => -r.cents))];
  const feeEvery = `${feeLines.length} fee line${feeLines.length === 1 ? "" : "s"}${feeAmounts.length === 1 ? ` of ${money(feeAmounts[0])}` : ""} over ${Math.round(parsed.months * 10) / 10} months`;
  if (rep.feesCents) repeatRows.push(["Card processor fees", feeEvery, feeAmounts.length === 1 ? money(feeAmounts[0]) : "", money(rep.feesCents), money(rep.feesCents * 12), "", lines(a.cardFees.lines ?? [], 4)]);
  const cash = cashAhead(a, parsed, today, 30);
  const balance = balanceOf(args.csv);
  const payroll = payrollLine(cash, balance, isoOf(today), { kept: Boolean(args.origin) });
  const creep = costCreep(a, parsed);
  const upcomingRows = cash.rows.map((u) => [day(u.date), cleanName(u.payee), money(u.cents), u.every, u.what, u.rose ? "rose" : ""]);
  const monthRows = a.byMonth.map((x) => [x.month, money(x.inCents), money(x.outCents), money(x.netCents)]);
  // where the money goes, by dollars: the biggest payees first, what each is, and a month of it at the file's pace
  const months = parsed.months || 1;
  // one reading with every_check: people paid by Zelle or cheque every week or two are payroll, the family's are draws
  const people = new Set(peoplePaid(parsed).map((p) => p.key)), holder = holderOf(parsed);
  const kindOf = (p) => (toHolder(p.key, holder) ? "your draws" : p.payroll || people.has(p.key) ? "payroll" : /\b(?:IRS|EFTPS|COMPTROLLER|TAX(?:ES)?|TREAS)\b/.test(p.key) ? "taxes" : a.recurring.find((s) => s.key === p.key)?.financing ? "loan" : a.recurring.some((s) => s.key === p.key && !s.usage) ? "repeats" : "bought as needed");
  const goesRows = a.payees.slice(0, 10).map((p) => [cleanName(p.payee), money(p.cents), `${Math.round(p.share * 100)}%`, money(Math.round(p.cents / months)), kindOf(p), lines(p.lines, 3)]);

  const text = join(
    "## Your bank statement, read",
    args.origin ?? "",
    fileLine(m),
    got.line,
    stale ?? "",
    repeatHead,
    "### What the file shows",
    factLines(m.facts),
    goesRows.length ? ["### Where the money goes, biggest first", `Every payee by what it was paid over the ${parsed.days} days the file covers, with its share of the money out (moves between your own accounts left out). The biggest lines are where a better price moves the most dollars, whether or not they rose.`, table(["Payee", "Paid", "Share of money out", "A month", "What it is", "Rows"], goesRows, 10)].join("\n\n") : "",
    creep.length ? ["### Bought as needed, against the money the work brought in", ...creep.map((c) => `- ${creepText(c)} (${lines(c.lines, 4)})`), CREEP_RULE].join("\n\n")
      : wholeMonths(parsed).length >= 4 ? `### Bought as needed, against the money the work brought in\n\nEvery payee bought as needed kept its share of the money that came in, by this rule: ${CREEP_RULE}` : "",
    candidateBlock(cs),
    roseRows.length ? ["### The charges that rose", `${bank.ROSE_RULE}`, table(["Payee", "Was", "Now", "Since", "A month more", "A year more", "Rows"], roseRows)].join("\n\n") : "",
    repeatRows.length ? ["### What goes out on repeat", rep.rule, table(["Payee", "Every", "Last charge", "A month", "A year", "Rose", "Rows"], repeatRows)].join("\n\n") : "",
    upcomingRows.length ? [`### Expected from ${day(rep.from)} to ${day(rep.until)}`, "From your file's pattern: each charge, payroll run and loan payment at its last amount, counted forward from its last date. Expected, not a bill.", cashLine(cash), payroll ?? "", table(["Date", "Payee", "Amount", "Every", "What it is", ""], upcomingRows, 16)].filter(Boolean).join("\n\n")
      : payroll ? [`### Expected from ${day(rep.from)} to ${day(rep.until)}`, payroll].join("\n\n") : "",
    monthRows.length ? ["### Money in and out, by month", table(["Month", "In", "Out", "Net"], monthRows, 13)].join("\n\n") : "",
    `Every figure is from ${name}. Row numbers are the file's own line numbers. Transfers between the owner's accounts and card bills (${money(a.transfers.cents)} over ${a.transfers.count} rows) are kept apart.`,
  );

  const data = {
    file: {
      name, received_lines: got.lines, received_kb: got.kb, transactions: parsed.rows.length, first: parsed.first, last: parsed.last, days: parsed.days,
      columns_read: m.read, notes: m.notes, stale, from_upload: Boolean(args.origin),
    },
    repeat: {
      year_usd: dollars(rep.yearCents), month_usd: dollars(rep.monthCents), card_fees_month_usd: dollars(rep.feesCents),
      leads_with_year: Boolean(lead), rule: rep.rule,
      charges: rep.charges.map((c) => ({ payee: c.payee, every: c.every, last_usd: dollars(c.lastCents), month_usd: dollars(c.perMonthCents), year_usd: dollars(c.yearCents), rose: Boolean(c.rose), lines: c.lines })),
    },
    rose: a.rose.map((r) => ({ payee: r.payee, every: r.every, from_usd: dollars(r.fromCents), to_usd: dollars(r.toCents), since: r.since, month_usd_more: dollars(r.perMonthCents), lines: r.lines })),
    rose_rule: bank.ROSE_RULE,
    grew_against_the_work: creep.map((c) => ({ payee: c.payee, early_months: c.early, late_months: c.late, early_usd: dollars(c.earlyCents), late_usd: dollars(c.lateCents),
      money_in_early_usd: dollars(c.inEarly), money_in_late_usd: dollars(c.inLate), share_early: Math.round(c.shareEarly * 1000) / 1000, share_late: Math.round(c.shareLate * 1000) / 1000,
      year_more_usd: dollars(c.yearMoreCents), lines: c.lines })),
    grew_rule: CREEP_RULE,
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
    expected_next_30_days: { from: rep.from, until: rep.until, charges: rep.upcoming.map((u) => ({ date: u.date, payee: u.payee, usd: dollars(u.cents), every: u.every, rose: u.rose })),
      payroll_and_loans: cash.rows.filter((u) => u.what !== "fixed").map((u) => ({ date: u.date, payee: u.payee, usd: dollars(u.cents), every: u.every, is: u.what })),
      out_usd: dollars(cash.outCents), bought_as_needed_usd: dollars(cash.neededCents), in_at_file_pace_usd: dollars(cash.inPaceCents),
      balance: balance ? { usd: dollars(balance.cents), on: balance.date, line: balance.line, column: balance.column } : null, payroll: payroll ?? null },
    candidate_calls: cs,
    candidates_are: SEALED_ONLY,
    source: `From ${name}, read by Hubricon with the same code as hubricon.com/start. Nothing was stored.`,
  };
  return finish(name, text, data);
}

// ===================================================================== invoices --
export function readInvoices(args) {
  const name = nameOf(args.file_name, "invoices.csv");
  const parsed = readAs("invoices", name, args.csv, args.known ?? null);
  const m = start.invoicesModel({ name, parsed });
  const a = m.analysis;
  const cs = candidates(start.firstMoves({ invoices: m }));
  const got = received(args.csv);
  const s = m.sized;

  const jobRows = a.jobs.map((j) => [j.name, String(j.count), money(j.medianCents), j.perMonth.toFixed(1), lines(j.lines, 4)]);
  const monthRows = a.byMonth.map((x) => [x.month, String(x.count), money(x.cents)]);
  const text = join(
    "## Your invoices, read",
    args.origin ?? "",
    fileLine(m),
    got.line,
    "### What the invoices show",
    factLines(m.facts),
    s ? ["### What a raise would keep", `${s.raiseLine} ${s.revenueLine}`, table(s.table.head, s.table.rows), s.note,
      `Two monthly figures, two counts: ${money(a.perMonthCents)} a month above is every invoice over the days the file covers; the jobs here are the ones the file names often enough to size, each at its middle price times how often it is done, so their total differs.`].join("\n\n") : "",
    candidateBlock(cs),
    jobRows.length ? ["### Every job", `The middle price is what half the invoices for that job came to or more, half less. A month is the invoices over the ${parsed.days} days the file covers.`, table(["Job", "Invoices", "Middle price", "A month", "Rows"], jobRows)].join("\n\n") : "",
    monthRows.length ? ["### Invoices, by month", table(["Month", "Invoices", "Came to"], monthRows, 13)].join("\n\n") : "",
    `Every figure is from ${name}. Row numbers are the file's own line numbers.${a.credits?.count ? ` Credits (${money(a.credits.cents)} over ${a.credits.count} lines) are kept apart.` : ""}`,
  );
  const data = {
    file: { name, received_lines: got.lines, received_kb: got.kb, invoices: parsed.rows.length, first: parsed.first, last: parsed.last, days: parsed.days, columns_read: m.read, notes: m.notes, from_upload: Boolean(args.origin) },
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

/**
 * Whether a job named by the owner's AI is a job on file: the whole names equal once "A/C" is "ac" and
 * "tune-up" is "tuneup", or every word given is a word of the job's name (a word of 4 letters or more may
 * be its start: "tune" for "tuneup"). "AC" is a word of "A/C tune-up" and of no word in "Capacitor".
 */
export function jobNameMatches(given, onFile) {
  const words = (s) => String(s ?? "").toLowerCase().replace(/(\w)[/'-](\w)/g, "$1$2").split(/[^a-z0-9]+/).filter(Boolean);
  const g = words(given), f = words(onFile);
  if (!g.length) return false;
  if (g.join("") === f.join("") || f.includes(g.join(""))) return true;
  return g.every((w) => f.some((x) => x === w || (w.length >= 4 && x.startsWith(w))));
}

export function sizeRaise(args) {
  const input = {
    jobs: args.jobs.map((j) => ({ name: j.name, price: j.price, perMonth: j.jobs_a_month })),
    share: args.parts_and_labor_share ?? null,
  };
  const s = start.pricesModel(input);
  if (!s) throw new ToolError("No job had both a price above $0 and more than 0 jobs a month. Give each job its price in dollars and how many are done in a month.");
  const dropped = args.jobs.length - s.jobs.length;
  const what = whatIf(args, s);
  // the /start figures rounded to the nearest dollar (start.usd cuts the cents), so this table and the what-if agree to the dollar
  const sum = (k) => s.jobs.reduce((a, j) => a + j[k], 0);
  const r = s.breakEven.raise;
  const atPct = `${Math.round(r * 100)}%`;
  const named = s.jobs.length === 1 ? s.jobs[0].name : "each of them";
  const asked = args.raise_percent != null && Math.abs(args.raise_percent / 100 - r) > 1e-9 ? ` Your what-if below is at +${Math.round(args.raise_percent * 10) / 10}%.` : "";
  const nWord = ["no", "one", "two", "three", "four", "five"][s.jobs.length] ?? String(s.jobs.length);
  const lead = `Your ${s.jobs.length === 1 ? "job brings" : `${nWord} jobs bring`} in ${usdWhole(sum("revenue"))} a month. Raise ${named} by ${atPct}: you ${s.costShare != null ? "keep" : "take in"} more as long as you lose fewer than 1 in ${s.breakEven.oneIn} of those jobs.${asked} From your numbers.`;
  const facts = s.facts.map((f, i) => (i === 0 ? { ...f, v: `${usdWhole(sum("revenue"))} a month` } : i === 1 ? { ...f, v: `${usdWhole(sum("low"))} to ${usdWhole(sum("high"))} a month` } : f));
  const rows = s.jobs.map((j) => [j.name, `$${j.price.toFixed(2)}`, String(j.perMonth), usdWhole(j.revenue), usdWhole(j.low), usdWhole(j.high)]);
  const text = join(
    "## What a raise would keep",
    args.origin ?? "",
    lead,
    factLines(facts),
    table(s.table.head, rows.length === s.table.rows.length ? rows : s.table.rows),
    // the note's arithmetic, each result rounded as the table is: every "= $N" in the order the jobs are listed
    (() => { const each = s.jobs.flatMap((j) => [j.low, j.high]); let k = 0; return String(s.note ?? "").replace(/= \$[\d,]+(?:\.\d+)?/g, (m) => (k < each.length ? `= ${usdWhole(each[k++])}` : m)); })(),
    what ? what.text : "",
    dropped ? `${dropped} job${dropped === 1 ? " was" : "s were"} left out: a job needs a price above $0 and more than 0 jobs a month.` : "",
  );
  return reworded({ text, data: { ...raiseData(s), what_if: what ? what.data : null, source: "From the numbers given, with the same code as hubricon.com/start. Every figure is an estimate." } });
}

/**
 * The owner's own what-if: a raise of any size (raise_percent) and, per job, how many a month go
 * away at the new price (jobs_lost). What comes in, and with a parts and labor share what is kept,
 * before and after, job by job. Parts and labor are counted per job done, at today's cost, so a job
 * that goes away takes its cost with it. Arithmetic on the numbers given; every figure an estimate.
 */
export function whatIf(args, s) {
  const r = args.raise_percent != null ? args.raise_percent / 100 : null;
  const anyLost = args.jobs.some((j) => j.jobs_lost);
  if (r == null && !anyLost) return null;
  const raise = r ?? start.RAISE.high;
  const share = s.costShare;
  const rows = s.jobs.map((j) => {
    const given = args.jobs.find((x) => String(x.name).trim().replace(/\s+/g, " ").slice(0, 60) === j.name) ?? {};
    const lost = Math.min(Number(given.jobs_lost ?? 0), j.perMonth);
    const after = j.perMonth - lost;
    const inNow = j.price * j.perMonth, inAfter = j.price * (1 + raise) * after;
    const keptNow = share != null ? inNow - j.price * share * j.perMonth : null;
    const keptAfter = share != null ? inAfter - j.price * share * after : null;
    return { job: j.name, price: j.price, per_month: j.perMonth, jobs_lost: lost, in_now: inNow, in_after: inAfter, kept_now: keptNow, kept_after: keptAfter };
  });
  const sum = (k) => rows.reduce((a, x) => a + (x[k] ?? 0), 0);
  const pct = `${Math.round(raise * 1000) / 10}%`;
  const head = share != null
    ? ["Job", "Jobs a month after", "Comes in now", `Comes in at +${pct}`, "Kept now", `Kept at +${pct}`]
    : ["Job", "Jobs a month after", "Comes in now", `Comes in at +${pct}`];
  const body = rows.map((x) => [x.job, `${x.per_month - x.jobs_lost} (${x.jobs_lost} fewer)`, usdWhole(x.in_now), usdWhole(x.in_after),
    ...(share != null ? [usdWhole(x.kept_now), usdWhole(x.kept_after)] : [])]);
  const diffIn = sum("in_after") - sum("in_now");
  const diffKept = share != null ? sum("kept_after") - sum("kept_now") : null;
  // the change said is the difference of the two whole-dollar figures printed beside it, so the sentence adds up as read
  const step = (a, b) => Math.round(sum(b)) - Math.round(sum(a));
  const verdict = share != null
    ? `At +${pct}${anyLost ? " with those jobs gone" : ""}, you keep ${usdWhole(Math.abs(step("kept_now", "kept_after")))} ${step("kept_now", "kept_after") >= 0 ? "more" : "less"} a month (${usdWhole(sum("kept_now"))} → ${usdWhole(sum("kept_after"))}).`
    : `At +${pct}${anyLost ? " with those jobs gone" : ""}, ${diffIn >= 0 ? usdWhole(step("in_now", "in_after")) + " more" : usdWhole(-step("in_now", "in_after")) + " less"} comes in a month (${usdWhole(sum("in_now"))} → ${usdWhole(sum("in_after"))}). Give parts_and_labor_share to count what you keep.`;
  // the break-even at the raise asked about, by the same rule as pricesModel's at 10%
  const lose = share != null ? raise / (1 - share + raise) : raise / (1 + raise);
  const oneIn = Math.ceil(1 / lose - 1e-9);
  const breakEven = `At +${pct} you ${share != null ? "keep" : "take in"} more as long as you lose fewer than 1 in ${oneIn} of those jobs: ${pct} ÷ (${share != null ? `1 − ${Math.round(share * 100)}% + ` : "1 + "}${pct}) = ${(lose * 100).toFixed(1)}%.`;
  return {
    text: ["### Your what-if", verdict, breakEven, table(head, body), "Parts and labor are counted per job done, at today's cost. Arithmetic on the numbers given: an estimate, not a forecast of how customers answer a raise."].join("\n\n"),
    data: { raise, parts_and_labor_share: share, rows: rows.map((x) => ({ ...x, in_now: round(x.in_now), in_after: round(x.in_after), kept_now: x.kept_now == null ? null : round(x.kept_now), kept_after: x.kept_after == null ? null : round(x.kept_after) })),
      change_in_usd_a_month: round(diffIn), change_kept_usd_a_month: diffKept == null ? null : round(diffKept),
      break_even: { at_raise: raise, jobs_you_can_lose_share: Math.round(lose * 10000) / 10000, fewer_than_one_in: oneIn } },
  };
}
const round = (x) => Math.round(x * 100) / 100;
// whole dollars, rounded to the nearest (lib/start.js usd cuts the cents off, which reads $2,306.88 as $2,306)
const usdWhole = (x) => start.usd(Math.round(x));
