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
import { averages, fixedCosts, fixedTooShort, givenFrom, loanNote, payrollPerMonth, runChecks, visitsIn, wagesOf } from "../checks.js";
import { DealError, canIAfford, daysToCash, dealFloor } from "../deal.js";
import { onFile, passedExport } from "./check.js";
import { ready } from "./moves.js";
import { source } from "./files.js";
import { balanceOf } from "./maths.js";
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
    // a month of the lift at the file's pace, from $0 (jobs lost to it take it all back) to every one below raised to the floor
    const u = f.call.usd ?? f.usd;
    const high = r2(u.high / 12);
    if (!(high > 0) || u.per !== "year") return null;
    return ready({
      kind: "price", move: `No ${j.name} under ${money(f.call.newCents)}: bill every one at ${money(f.call.newCents)} or more (it was billed from ${money(lo.cents)} to ${money(hi.cents)}), keep the higher prices for bigger work, and put extra work on its own line.`,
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
    // an export that cannot be read leaves the other checks running and says what the customer checks need
    try { customers = { read: readCustomers(args.invoices_csv), csv: args.invoices_csv }; ctx.passed = passedExport(args.invoices_csv); } catch (err) {
      customers = { error: err.message };
    }
  }
  const given = givenFrom(args);
  const r = runChecks({ statement: st?.read ?? null, invoices: inv?.read ?? null, customers, given });
  for (const f of r.found) {
    if (!f.call) continue;
    const got = await proposalFor(f, today, ctx, f.id === "double_paid" ? st?.read : inv?.read);
    if (got) Object.assign(f, got);
  }
  const monthTable = [...r.found, ...r.facts].find((f) => f.table)?.table ?? null;
  const head = r.found.length
    ? `${r.found.length} finding${r.found.length === 1 ? "" : "s"} read straight off your files, the firmest first (${[...new Set(r.found.map((f) => f.title.toLowerCase()))].join(", ")}). An estimate says so and is shown to the $10; each range starts at $0. Figures that rest on how your statement was read are under "Worth knowing", each saying what it rests on.`
    : "No check found money read straight off the files on hand; the numbers worth knowing, each saying what it rests on, and what each check needs are below.";
  const readingTable = r.reading?.length
    ? join("### How your statement was read",
      table(["Group", "A month", "Biggest payees", "What is in it"], r.reading.map((g) => [g.name, money(g.perMonthCents), g.payees.map((p) => cleanName(p.payee)).join(", "), g.rule]), 30),
      "Every figure built on the statement rests on this table. A payee in the wrong group is put right with reclassify: [{ payee, as }], as one of payroll, materials, fixed, loan, leads, owner (your own draw) or other, or, for money in, earned, loan or other; the checks run again on it.",
      r.unmatched?.length ? `**Not applied:** no line on the statement matches ${r.unmatched.map((u) => `"${u}"`).join(", ")}: give the payee as the table or the statement names it.` : "",
      r.cardOnly?.length ? `**Not applied:** ${r.cardOnly.map((u) => `"${u}"`).join(", ")} ${r.cardOnly.length === 1 ? "is a card bill or a move between your accounts" : "are card bills or moves between your accounts"}: one payment covers many purchases, so no part of it can be put in a group. The card's own statement, sent like this one, shows what was bought.` : "")
    : "";
  // the three to start with, by the most each could bring in the next 12 months, said once
  // three kinds, each said once: two payments made twice are one item with both figures
  const kinds = [];
  for (const f of r.found) { const k = kinds.find((x) => x.title === f.title); if (k) k.list.push(f); else if (kinds.length < 3) kinds.push({ title: f.title, list: [f] }); }
  const start = kinds.map((k) => `${k.title.toLowerCase()} (${k.list.map((f) => usdLine(f.usd, f.estimate)).join("; ")})`);
  const text = join(
    "## Every check",
    head,
    start.length ? `**Start here:** ${start.length === 1 ? start[0] : `${start.slice(0, -1).join(", ")} and ${start[start.length - 1]}`}.` : "",
    readingTable,
    r.found.length ? table(["Check", "What it found", "At stake", "From"], r.found.map((f) => [f.title, f.what, usdLine(f.usd, f.estimate), `${f.from}, ${lines(f.lines, 6)}`])) : "",
    ...r.found.map((f, i) => join(`**${i + 1}. ${f.title}.** ${f.ask}${f.note ? ` ${f.note}` : ""}${f.proposal ? ` A proposal${f.jobs ? ` for ${f.jobs[0].job}` : ""} is ready for propose_move once the owner agrees.` : ""}`,
      f.jobs ? table(["Job", "Done", "Prices", "Lowest", "Highest", "Floor", "Below it", "Raised to the floor"], f.jobs.map((j) => [j.job, j.done, j.prices, money(Math.round(j.lowest_usd * 100)), money(Math.round(j.highest_usd * 100)), money(Math.round(j.floor_usd * 100)), j.below_floor, j.adds])) : "",
      `_The idea: ${f.idea}._`)),
    r.facts.length ? ["### Worth knowing", ...r.facts.map((f) => `- **${f.title}.** ${f.what}${f.ask ? ` ${f.ask}` : ""} (${f.from}, ${lines(f.lines, 6)})`)].join("\n") : "",
    monthTable ? "Gross profit per payroll dollar, by whole month:" : "",
    monthTable ? table(["Month", "Money earned in", "Parts and materials", "Payroll earned", "Gross profit per payroll dollar", "Jobs", "Payroll per job"],
      monthTable.map((m) => [m.month, money(Math.round(m.in_usd * 100)), money(Math.round(m.materials_usd * 100)), money(Math.round(m.payroll_usd * 100)), money(Math.round(m.gross_profit_per_payroll_dollar * 100)), m.jobs ?? "—", m.payroll_per_job_usd != null ? money(Math.round(m.payroll_per_job_usd * 100)) : "—"]), 12) : "",
    r.quiet.length ? ["### Ran clean", ...r.quiet.map((q) => `- ${q.title}: ${q.looked_for}.`)].join("\n") : "",
    r.cannot.length ? ["### Needs a file or a number", ...r.cannot.map((q) => `- ${q.title}: needs ${q.needs}.`)].join("\n") : "",
    st ? "Bank line numbers are those of the copy Hubricon keeps, sorted oldest first: a bank that exports newest first numbers the same row differently, so each finding gives the date and amount, and get_lines finds any row by them." : "",
    "check_a_deal prices a job or a buyer's ask before the owner says yes; can_i_afford_this weighs a big payment against the owner's worst month. Every move is the owner's to make or leave. A proposal is not a call until Hagen calls it.",
  );
  const strip = ({ call, payee, cents, ...f }) => f;
  return {
    text: masked(text),
    data: masked({ found: r.found.map(strip), worth_knowing: r.facts, ran_clean: r.quiet, needs: r.cannot, statement_read_as: r.reading, trade: r.trade, at_stake_is: "what is at stake, read from the file or estimated, not a forecast" }),
  };
}

export async function dealAnswer(args, ctx) {
  try {
    let overheadPerHour = args.overhead_per_hour ?? null;
    let overheadFrom = overheadPerHour != null ? "the figure given" : null, overheadWhyNot = null;
    // no crew cost given: the statement's payroll over the billable hours given, said as an estimate, or a plain ask
    let costFrom = null;
    if (args.cost_per_hour == null && args.labor != null) {
      // a crew paid by the job or the square: the job's labor as given, over its hours
      args = { ...args, cost_per_hour: r2(Number(args.labor) / Number(args.hours)) };
      costFrom = `Labor is the ${money(Math.round(Number(args.labor) * 100))} given for the job (a crew paid by the job or the square), ${money(Math.round(args.cost_per_hour * 100))} over its ${args.hours} hours.`;
    }
    if (args.cost_per_hour == null) {
      const st = args.billable_hours_a_month ? await onFile(ctx, "bank_statement") : null;
      const wages = st?.read ? wagesOf(st.read, givenFrom(args)) : null;
      const pm = wages ? payrollPerMonth(wages.read) : 0;
      if (!pm) throw new DealError("Give cost_per_hour: what an hour of the crew costs you, their hourly pay plus the payroll taxes and insurance you pay on it. Or give billable_hours_a_month with a statement on file whose payroll runs through a payroll service (or with the techs paid by Zelle or cheque named as payroll_payees), and it is estimated as payroll a month over those hours.");
      args = { ...args, cost_per_hour: r2(pm / 100 / Number(args.billable_hours_a_month)) };
      costFrom = `Crew cost an hour, ${money(Math.round(args.cost_per_hour * 100))}, is an estimate: your statement's payroll, about ${money(pm)} a month${wages.auto.length ? ` (people paid by Zelle or the like every week or two counted as wages: ${wages.auto.slice(0, 6).map((p) => cleanName(p.payee)).join(", ")}${wages.auto.length > 6 ? " and more" : ""}; name any that is not as not_payroll_payees)` : ""}, over the ${args.billable_hours_a_month} billable hours a month given, so idle hours are in it. Give cost_per_hour to use your own.`;
    }
    if (overheadPerHour == null && args.billable_hours_a_month) {
      const st = await onFile(ctx, "bank_statement");
      if (!st?.read) overheadWhyNot = "No bank statement is on file, so fixed costs are not counted: give overhead_per_hour.";
      else if (fixedTooShort(st.read)) overheadWhyNot = `Fixed costs are not counted: the statement on file is too short to read them. It needs ${fixedTooShort(st.read)}. Give overhead_per_hour, or send a longer statement.`;
      else {
        const g = givenFrom(args);
        const fx = fixedCosts(wagesOf(st.read, g).read, g);
        if (fx.cents) {
          overheadPerHour = r2(fx.cents / 100 / Number(args.billable_hours_a_month));
          overheadFrom = `your statement's fixed charges, ${money(fx.cents)} a month (${fx.series.slice(0, 6).map((x) => `${cleanName(x.payee)} ${money(x.perMonthCents)}`).join(", ")}${fx.series.length > 6 ? " and more" : ""}), over the ${args.billable_hours_a_month} billable hours a month given${fx.people.length ? `. Left out as likely wages, paid by Zelle or cheque every week or two: ${fx.people.slice(0, 4).map((x) => `${cleanName(x.payee)} ${money(x.perMonthCents)} a month`).join(", ")}; if one is a bill, give overhead_per_hour instead` : ""}.${loanNote(fx.loans, fx.stopped)}`.replace(/\.$/, "");
        }
      }
    }
    // a full week with no usual take given: what a billable hour kept on the statement's own months, an estimate
    let usualFrom = null;
    if (args.week_full && args.usual_per_hour == null && args.billable_hours_a_month) {
      const st = await onFile(ctx, "bank_statement");
      const av = st?.read && !fixedTooShort(st.read) ? averages(wagesOf(st.read, givenFrom(args)).read, givenFrom(args)) : null;
      if (av?.months && av.inCents > av.materialsCents + av.payrollCents) {
        args = { ...args, usual_per_hour: r2((av.inCents - av.materialsCents - av.payrollCents) / 100 / Number(args.billable_hours_a_month)) };
        usualFrom = `Your usual take an hour, ${money(Math.round(args.usual_per_hour * 100))}, is an estimate from your statement's ${av.months} whole months: money earned in less materials and payroll, about ${money(av.inCents - av.materialsCents - av.payrollCents)} a month, over the ${args.billable_hours_a_month} billable hours given. Parts paid by cheque or card are not taken out, and money in includes any sales tax you collect, so where they exist your true take is lower. Give usual_per_hour to use your own.`;
      }
    }
    // a job whose prices run over twice their lowest is priced by its size
    const spread = (j) => { const cs = (onFileInv?.read?.rows ?? []).filter((r) => r.cents > 0 && bank.jobKey(r.description) === j.key).map((r) => r.cents); if (cs.length < 3) return null; const lo = Math.min(...cs), hi = Math.max(...cs); return hi > lo * 2 ? { lo, hi } : null; };
    const onFileInv = args.job ? await onFile(ctx, "invoices") : null;
    // the same job on the owner's own invoices: what it usually brings
    let own = null;
    if (args.job) {
      const inv = await onFile(ctx, "invoices");
      const words = bank.jobKey(args.job).split(" ").filter(Boolean);
      // a lot, a unit or an address after the job's name is a place, not another job: set aside before matching
      // a lot, a unit or a street address is a place; "3 TON" or "2 ROOM" is the job's size and stays
      const base = (k) => k.replace(/\b(?:LOT|UNIT|BLDG|BUILDING|APT)\s*#?\s*[A-Z0-9-]+\b.*$/, "").replace(/\s+\d{2,6}\s+(?:[A-Z]+\s+){1,3}(?:ST|STREET|RD|ROAD|DR|DRIVE|AVE|AVENUE|LN|LANE|PKWY|PARKWAY|BLVD|CT|COURT|WAY|TRL|CIR|HWY|PL)\b.*$/, "").trim();
      const merged = new Map();
      for (const x of inv?.read && inv.read.descriptionKind === "job" ? bank.analyseInvoices(inv.read).jobs : []) {
        const k = base(x.key);
        const y = merged.get(k) || { key: k, name: x.name.replace(/\s*[-–]?\s*(?:Lot|Unit|Bldg|Building|Apt|House|Home|Plan)\s*#?\s*[\w-]+.*$/i, "").trim(), count: 0, cents: [], lines: [] };
        y.count += x.count; y.lines.push(...x.lines);
        if (x.sized) y.sized = x.sized;
        for (const r of inv.read.rows) if (r.cents > 0 && bank.jobKey(r.description) === x.key) y.cents.push(r.cents);
        merged.set(k, y);
      }
      const mid = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length % 2 ? s[h] : Math.round((s[h - 1] + s[h]) / 2); };
      const jobs = [...merged.values()].map((x) => ({ ...x, medianCents: mid(x.cents) })).filter((j) => words.every((w) => j.key.split(" ").includes(w)));
      const j = jobs.sort((a, b) => b.count - a.count)[0];
      // an invoice for "(4 visits)" is priced a visit; a job billed in parts (a deposit and a final) has no one price
      const parts = jobs.filter((x) => /\b(?:DEPOSIT|FINAL|PROGRESS|DRAW|BALANCE|ROUGH|TRIM|PHASE|STAGE)\b/.test(x.key));
      const visits = j ? visitsIn({ description: j.name }) : 1;
      const each = j ? Math.round(j.medianCents / visits) : 0;
      // one stage of each kind: a house's price is its stages' middles added (a rough-in and a trim, a deposit and a final)
      const stageOf = (k) => (k.match(/\b(DEPOSIT|FINAL|PROGRESS|DRAW|BALANCE|ROUGH|TRIM|PHASE|STAGE)\b/) ?? [])[1];
      // the job's other stages under the same name before the stage word ("New Construction" Rough-In and Trim-Out)
      const prefix = (k) => k.slice(0, k.search(/\b(?:DEPOSIT|FINAL|PROGRESS|DRAW|BALANCE|ROUGH|TRIM|PHASE|STAGE)\b/)).trim();
      const siblings = parts.length ? [...merged.values()].map((x) => ({ ...x, medianCents: mid(x.cents) })).filter((x) => stageOf(x.key) && parts.some((p) => prefix(p.key) && prefix(x.key) === prefix(p.key))) : [];
      const stages = new Map();
      for (const x of siblings) if (!stages.has(stageOf(x.key)) || x.count > stages.get(stageOf(x.key)).count) stages.set(stageOf(x.key), x);
      const whole = [...stages.values()].reduce((s, x) => s + x.medianCents, 0);
      const asked = parts.length === 1 ? parts[0] : null;
      // a job priced by its size (a roof by the square): compared by the unit, never against the middle job's size
      const unitWord = (u) => (/^SQ(?:S|UARES?)?$/.test(u) ? "square" : /^(?:SQ ?FT|SQFT|SF)$/.test(u) ? "square foot" : /^(?:LF|LIN|FT|FEET)/.test(u) ? "foot" : u.toLowerCase().replace(/s$/, ""));
      const dealSize = bank.sizeOf(args.job);
      const sizedText = j?.sized && !parts.length ? (() => {
        const per = j.sized.perUnitCents, w = unitWord(j.sized.unit);
        const head = `Your own invoices price ${j.name.replace(/\s*\(priced by size\)/, "")} by its size: ${j.count} done, middle ${money(per)} a ${w} (lines ${j.lines.slice(0, 4).join(", ")}${j.lines.length > 4 ? " and more" : ""}).`;
        if (dealSize?.n) {
          const dealPer = Math.round((args.price * 100) / dealSize.n);
          return `${head} This deal's ${money(Math.round(args.price * 100))} for ${dealSize.n} ${w}s is ${money(dealPer)} a ${w}, ${Math.abs(Math.round((dealPer / per - 1) * 100))}% ${dealPer < per ? "below" : "above"} your middle.`;
        }
        return `${head} Give the size in job ("${j.name.replace(/\s*\(priced by size\)/, "")} - 30 ${j.sized.unit.toLowerCase()}") to compare this deal by the ${w}; against the middle job alone (${money(j.medianCents)}) it would not be like for like.`;
      })() : null;
      own = sizedText ?? (parts.length
        ? `Your invoices bill this job in stages: ${[...stages.values()].map((x) => `${x.name}, middle ${money(x.medianCents)}`).join("; ")}. Added, one of each is ${money(whole)}; this deal's ${money(Math.round(args.price * 100))} is ${Math.abs(Math.round((args.price * 100 / whole - 1) * 100))}% ${args.price * 100 < whole ? "below" : "above"} it, if the deal covers every stage${asked && stages.size > 1 ? `; against ${asked.name} alone (${money(asked.medianCents)}) it is ${Math.abs(Math.round((args.price * 100 / asked.medianCents - 1) * 100))}% ${args.price * 100 < asked.medianCents ? "below" : "above"}` : ""}.`
        : j
        ? `Your own invoices: ${j.name}, ${j.count} done, middle price ${money(j.medianCents)}${visits > 1 ? ` for ${visits} visits, ${money(each)} a visit` : ""} (lines ${j.lines.slice(0, 4).join(", ")}${j.lines.length > 4 ? " and more" : ""}). This deal's ${money(Math.round(args.price * 100))}${visits > 1 ? " a visit" : ""} is ${Math.abs(Math.round((args.price * 100 / each - 1) * 100))}% ${args.price * 100 < each ? "below" : "above"} it.${jobs.length > 1 ? ` Other jobs matched too: ${jobs.slice(1, 4).map((x) => x.name).join(", ")}.` : ""}${spread(j) ? ` Its price ran from ${money(spread(j).lo)} to ${money(spread(j).hi)}: priced by its size (a roof by the square, a repipe by the fixture), so compare by the size of this job, not the middle.` : ""}`
        : inv?.read ? `No job on your invoices matches "${args.job}" by every word; job names on file include ${bank.analyseInvoices(inv.read).jobs.slice(0, 5).map((x) => x.name).join(", ") || "none"}.` : "No invoices are on file to compare the price with.");
    }
    const floor = dealFloor({ ...args, overhead_per_hour: overheadPerHour, no_fixed_because: overheadWhyNot ? "the statement cannot give them yet: see below" : null });
    const n = Math.max(1, Math.round(Number(args.quantity ?? 1)));
    const cash = args.deposit_percent != null || args.terms_days != null || args.per_month != null || args.rough_in_percent != null
      ? daysToCash({ price: args.price, parts: args.parts, labor: r2(args.hours * args.cost_per_hour), other: args.other ?? 0, deposit_percent: args.deposit_percent ?? 0, job_days: args.job_days ?? 1, terms_days: args.terms_days ?? 0, parts_day: args.parts_day ?? 0, quantity: n, per_month: args.per_month, rough_in_percent: args.rough_in_percent })
      : null;
    const whole = n > 1 ? {
      quantity: n, price_usd: r2(args.price * n), cash_out_usd: r2(floor.cash_floor_usd * n), keeps_usd: r2(floor.keeps_usd * n), hours: r2(args.hours * n),
      full_cost_floor_usd: floor.full_cost_floor_usd != null ? r2(floor.full_cost_floor_usd * n) : null,
    } : null;
    const usd = (x) => money(Math.round(x * 100));
    const text = join(
      "## The deal",
      `**${floor.verdict}**${n > 1 ? " Each figure above is one job's." : ""}`,
      cash ? `**${cash.verdict}**` : "",
      own ?? "",
      costFrom ?? "",
      usualFrom ?? "",
      floor.steps.map((s) => `- ${s}`).join("\n"),
      whole ? `**All ${n}:** ${usd(whole.price_usd)} in, ${usd(whole.cash_out_usd)} of cash out, ${usd(whole.keeps_usd)} kept over ${whole.hours} crew hours${whole.full_cost_floor_usd != null ? `; the full-cost floor for all ${n} is ${usd(whole.full_cost_floor_usd)}` : ""}.${(() => {
        const bh = Number(args.billable_hours_a_month);
        if (!bh) return "";
        // started per_month a month, the deal takes per_month jobs' hours a month, not all of them at once
        const aMonth = args.per_month ? Math.min(whole.hours, args.hours * Number(args.per_month)) : whole.hours;
        const share = Math.round((aMonth / bh) * 100);
        return share >= 50 ? ` That is ${share}% of a month's billable hours${args.per_month ? `, at ${args.per_month} started a month` : ""}: in a busy month most of them would come out of other paying work (set week_full and usual_per_hour to price that).` : args.per_month ? ` At ${args.per_month} started a month, it takes about ${share}% of a month's billable hours.` : "";
      })()}` : "",
      overheadFrom ? `Fixed costs an hour: ${money(Math.round(overheadPerHour * 100))}, from ${overheadFrom}.` : overheadWhyNot ?? "Give billable_hours_a_month (with a bank statement on file) or overhead_per_hour to see the price that also carries fixed costs.",
      "Two floors, two books: the cash floor (Goldratt, The Haystack Syndrome) is right for hours that would otherwise sit empty, because fixed costs are paid either way; the full-cost floor (Church; Kaplan and Anderson) is right for the usual price, because over a month every job together has to pay them.",
      cash ? join(`### Days to cash${n > 1 ? `, all ${n}${cash.staggered ? `, ${args.per_month} started a month` : ", started the same day"}` : ""}`, cash.timeline.length <= 16 ? table(["Day", "What", "Dollars", "Running"], cash.timeline.map((e) => [e.day, e.what, money(Math.round(e.usd * 100)), money(Math.round(e.running_usd * 100))])) : `${cash.timeline.length} days with money in or out; the lowest is ${money(Math.round(cash.lowest_usd * 100))} on day ${cash.lowest_on_day ?? 0}. The structured answer holds every day.`) : "",
      "Every figure is the arithmetic of the numbers given. The owner decides.",
    );
    return { text, data: { ...floor, own_price: own, whole_deal: whole, overhead_per_hour_usd: overheadPerHour, overhead_from: overheadFrom ?? overheadWhyNot, days_to_cash: cash } };
  } catch (err) {
    if (err instanceof DealError) throw new ToolError(err.message);
    throw err;
  }
}

export async function affordAnswer(args, ctx) {
  try {
    let read = null, origin = null, csv = null;
    if (args.csv || args.from_upload) {
      const src = await source(args, ctx, "bank_statement");
      read = bank.readStatement(src.csv);
      origin = src.origin; csv = src.csv;
    } else if (args.from_upload !== false && args.worst_month_in == null) {
      // the statement on file, unless the owner's AI said not to read it
      const st = await onFile(ctx, "bank_statement");
      if (st?.read) { read = st.read; origin = st.src.origin; }
    }
    const today = (ctx.now?.() ?? new Date()).toISOString().slice(0, 10);
    let balance = args.balance, balanceFrom = null;
    if (balance == null && csv) {
      const b = balanceOf(csv);
      if (b) { balance = b.cents / 100; balanceFrom = `The balance, ${money(b.cents)}, is read from the file's ${b.column} column on ${b.date} (line ${b.line}): if money has moved since, give balance.`; }
    }
    if (balance == null) throw new DealError(csv && args.csv ? "Give balance: what is in the account today (the file passed has no Balance column)." : read ? "Give balance: what is in the account today. The copy kept from the upload link has three columns and no balance; pass this week's statement whole as csv and its Balance column is read." : "Give balance: what is in the account today, or pass the statement as csv with its Balance column.");
    const a = canIAfford({ ...args, balance, today, given: givenFrom(args) }, read);
    const text = join(
      "## Can I afford this?",
      `**${a.verdict}**`,
      a.warnings.join(" "),
      a.steps.map((s) => `- ${s}`).join("\n"),
      read && a.whole_months_read < 6 ? `The most you can pay now is not said: ${a.whole_months_read} whole month${a.whole_months_read === 1 ? "" : "s"} on file are too few to know your worst stretch.` : read || args.worst_month_in != null ? `The most you can pay now and stay above ${money(Math.round(Number(args.keep_at_least ?? 0) * 100))} after the worst stretch tested: ${money(Math.round(a.most_you_can_pay_usd * 100))}.` : "",
      balanceFrom ?? "",
      read ? "Read from the statement, whole months only: money earned in (not moves from your other accounts, not loan draws) against every dollar that left the account, owner draws included, since they leave this account; moves to and from savings are left out both ways (savings is a reserve). A stretch like the worst one can come again; the statement cannot say when." : "Pass the statement (csv), or send it through the upload link, to test it against your own worst stretch.",
      origin ?? "",
    );
    return { text: masked(text), data: a };
  } catch (err) {
    if (err instanceof DealError) throw new ToolError(err.message);
    throw err;
  }
}
