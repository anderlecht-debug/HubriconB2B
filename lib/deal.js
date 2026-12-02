/**
 * A deal, checked before the owner says yes: the numbers the owner gives (and, when one was sent, the bank
 * statement) and nothing else.
 *
 *   dealFloor(d)          what a job or a buyer's ask keeps, the lowest price that pays its own cash
 *                         (Goldratt, The Haystack Syndrome, 1990: fixed costs are paid whether or not the job
 *                         is taken) and the price that also carries its share of fixed costs by the hour
 *                         (Church, 1908; Kaplan and Anderson, 2007), with which floor applies when.
 *   daysToCash(d)         day by day, the cash a job puts out and brings in: the lowest point, the day it turns
 *                         positive, and the deposit that keeps it from ever going below zero (Brodsky and
 *                         Burlingham, The Knack, 2008).
 *   canIAfford(d, read)   a big payment against the owner's own worst stretch on the statement (Cunningham, The
 *                         Road Less Stupid, 2017): the balance after it, after the worst run of one to three whole
 *                         months, after the coming months as they ran a year ago, and the most that can be paid while
 *                         keeping the floor the owner names.
 *
 * Pure: no DOM, no storage, no network. Dollars in, dollars out, every step shown.
 */
import * as bank from "./bank.js";
import { money } from "./start.js";
import { GOVERNMENT, PERSON_PAY, SUPPLIER, earnedIn, holderOf, isLead, prepare, toHolder, wholeMonthsOf as wholeMonths } from "./checks.js";

const c = (usd) => Math.round(Number(usd ?? 0) * 100);
const MONTH_DAYS = 365.25 / 12;
const dayName = (iso) => `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (ym) => `${MON[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;

export class DealError extends Error {}
const need = (v, name) => { if (v == null || !Number.isFinite(Number(v)) || Number(v) < 0) throw new DealError(`Give ${name} as a number of 0 or more.`); return Number(v); };

/**
 * d: { price, parts, hours, cost_per_hour, other?, usual_per_hour?, week_full?, overhead_per_hour? }
 * cost_per_hour is what an hour of the crew costs the owner (wages and payroll taxes), not what is billed.
 */
export function dealFloor(d) {
  const price = c(need(d.price, "price")), parts = c(need(d.parts, "parts")), hours = need(d.hours, "hours");
  const perHour = c(need(d.cost_per_hour, "cost_per_hour")), other = c(d.other ?? 0);
  if (!(hours > 0)) throw new DealError("Give hours above 0: the crew's hours on the job.");
  const labor = Math.round(perHour * hours);
  const cash = parts + labor + other;
  const keeps = price - cash;
  const keepsPerHour = Math.round(keeps / hours);
  const usual = d.usual_per_hour != null ? c(d.usual_per_hour) : null;
  const overheadHour = d.overhead_per_hour != null ? c(d.overhead_per_hour) : null;
  const fullFloor = overheadHour != null ? cash + Math.round(overheadHour * hours) : null;
  const slotFloor = usual != null ? cash + Math.round(usual * hours) : null;
  const steps = [
    `Parts ${money(parts)} + labor ${money(labor)} (${hours} h × ${money(perHour)})${other ? ` + other ${money(other)}` : ""} = ${money(cash)} of cash the job puts out.`,
    `${money(price)} − ${money(cash)} = ${money(keeps)} kept${keeps >= 0 ? `, ${money(keepsPerHour)} an hour` : ""}.`,
  ];
  if (fullFloor != null) steps.push(`With fixed costs at ${money(overheadHour)} an hour: ${money(cash)} + ${hours} h × ${money(overheadHour)} = ${money(fullFloor)}.`);
  if (slotFloor != null) steps.push(`At your usual ${money(usual)} kept an hour: ${money(cash)} + ${hours} h × ${money(usual)} = ${money(slotFloor)}.`);
  let verdict;
  if (keeps < 0) verdict = `At ${money(price)} the job puts out ${money(-keeps)} more cash than it brings. The lowest price that pays its own cash is ${money(cash)}.`;
  else if (d.week_full && slotFloor != null && price < slotFloor) verdict = `It keeps ${money(keeps)}, but the week is full: its ${hours} hours would keep ${money(usual * hours)} on your usual work. Counter at ${money(slotFloor)}, or take it only into hours that would otherwise sit empty.`;
  else if (fullFloor != null && price < fullFloor) verdict = `It keeps ${money(keeps)} in cash, so with hours that would otherwise sit empty it adds ${money(keeps)} to the month: your fixed costs are paid either way. It is below ${money(fullFloor)}, the price that also carries its share of fixed costs, so it cannot be the usual price: as a one-off into empty hours it pays; as every job's price it does not.`;
  else if (fullFloor != null) verdict = `It keeps ${money(keeps)}, and it carries its share of fixed costs (${money(fullFloor)}). It pays.`;
  else verdict = `It keeps ${money(keeps)} in cash, ${money(keepsPerHour)} an hour. Fixed costs are not counted${d.no_fixed_because ? ` (${d.no_fixed_because})` : ": give overhead_per_hour, or billable_hours_a_month with a statement on file, to see whether it also carries them"}.`;
  return {
    keeps_usd: keeps / 100, keeps_per_hour_usd: keepsPerHour / 100, cash_floor_usd: cash / 100,
    full_cost_floor_usd: fullFloor != null ? fullFloor / 100 : null, usual_rate_floor_usd: slotFloor != null ? slotFloor / 100 : null,
    steps, verdict,
  };
}

/**
 * d: { price, deposit_percent?, parts, parts_day?, labor, other?, job_days?, terms_days?, quantity?, per_month?, rough_in_percent? }
 * Each figure is one job's. Days count from the day the deal is agreed (day 0). For each job: the deposit on the day
 * it starts, parts and other costs (permits, rentals) on parts_day, labor every 14 days while it runs (a job of 14
 * days or less pays it on its last day), rough_in_percent of the price billed half way through and the rest at the
 * end, each paid terms_days after it is billed. quantity jobs start together, or per_month a month apart.
 */
export function daysToCash(d) {
  const price = c(need(d.price, "price")), parts = c(need(d.parts, "parts")), labor = c(need(d.labor, "labor")), other = c(d.other ?? 0);
  const depositPct = Number(d.deposit_percent ?? 0);
  if (!(depositPct >= 0 && depositPct <= 100)) throw new DealError("Give deposit_percent from 0 to 100.");
  const roughPct = Number(d.rough_in_percent ?? 0);
  if (!(roughPct >= 0 && roughPct + depositPct <= 100)) throw new DealError("Give rough_in_percent from 0 to 100, and no more than what the deposit leaves.");
  const partsDay = Math.max(0, Math.round(Number(d.parts_day ?? 0)));
  const jobDays = Math.max(0, Math.round(Number(d.job_days ?? 1)));
  const terms = Math.max(0, Math.round(Number(d.terms_days ?? 0)));
  const n = Math.max(1, Math.round(Number(d.quantity ?? 1)));
  const perMonth = d.per_month != null && Number(d.per_month) > 0 ? Number(d.per_month) : null;
  const starts = Array.from({ length: n }, (_, i) => (perMonth ? Math.round((i * 365.25) / 12 / perMonth) : 0));
  // the events of a deal at a deposit percent, by day
  const eventsAt = (pct) => {
    const out = [];
    for (const s of starts) {
      const deposit = Math.round((price * pct) / 100), rough = Math.round((price * roughPct) / 100);
      out.push({ day: s, cents: deposit, what: `deposit (${pct}%)` });
      out.push({ day: s + partsDay, cents: -parts, what: "parts paid" });
      if (other) out.push({ day: s + partsDay, cents: -other, what: "other costs paid" });
      const runs = jobDays > 14 ? Math.ceil(jobDays / 14) : 1;
      for (let k = 1; k <= runs; k++) out.push({ day: s + (runs === 1 ? jobDays : Math.min(14 * k, jobDays)), cents: -Math.round(labor / runs) + (k === runs ? Math.round(labor / runs) * runs - labor : 0), what: "labor paid" });
      if (rough) out.push({ day: s + Math.round(jobDays / 2) + terms, cents: rough, what: `rough-in billed (${roughPct}%) paid` });
      out.push({ day: s + jobDays + terms, cents: price - deposit - rough, what: `the rest paid${terms ? ` (${terms}-day terms)` : ""}` });
    }
    return out.filter((e) => e.cents !== 0);
  };
  // by day: what lands on a day is netted, money in before money out
  const byDay = (events) => {
    const m = new Map();
    for (const e of events) {
      const x = m.get(e.day) || { day: e.day, cents: 0, what: new Set() };
      x.cents += e.cents; x.what.add(e.what);
      m.set(e.day, x);
    }
    return [...m.values()].sort((a, b) => a.day - b.day);
  };
  const walk = (pct) => {
    let run = 0, low = 0, lowDay = 0, firstOut = null, lastNeg = -1;
    const timeline = byDay(eventsAt(pct)).map((e, i) => {
      run += e.cents;
      if (run < 0 && firstOut == null) firstOut = e.day;
      if (run < 0) lastNeg = i;
      if (run < low) { low = run; lowDay = e.day; }
      return { day: e.day, what: [...e.what].join(", "), usd: e.cents / 100, running_usd: run / 100 };
    });
    // the day it climbs back above zero for good: the first day after the last one below
    const backDay = lastNeg >= 0 && lastNeg + 1 < timeline.length ? timeline[lastNeg + 1].day : null;
    return { timeline, low, lowDay, firstOut, end: run, backDay };
  };
  const at = walk(depositPct);
  // the smallest whole deposit percent that never goes below zero
  let coverPct = 100;
  for (let p = 0; p <= 100; p++) if (walk(p).low >= 0) { coverPct = p; break; }
  const finalDay = Math.max(...starts) + jobDays + terms;
  const totalPrice = price * n;
  const words = n > 1 ? (perMonth ? `These ${n} jobs, ${perMonth} started a month,` : `These ${n} jobs, all started the same day,`) : "This job";
  // a staggered deal's deposit leans on the later jobs' deposits; one job alone needs its own
  const alone = n > 1 && perMonth ? daysToCash({ ...d, quantity: 1, per_month: null }).deposit_that_never_goes_below_zero_percent : null;
  // a deposit and a rough-in share can never add to more than the price; a builder rarely pays a deposit at all
  const fits = coverPct + roughPct <= 100;
  const deposit = !fits
    ? ` No deposit covers it with ${roughPct}% billed at rough-in: bill more at rough-in or shorten the terms (a builder rarely pays a deposit; those are the levers).`
    : ` A deposit of ${coverPct}% (${money(Math.round((price * coverPct) / 100))} a job) covers everything ${n > 1 ? "they put" : "it puts"} out before the rest is paid${alone != null && alone > coverPct ? `, because each later job's deposit funds the ones before it: one job alone needs ${alone}%${alone + roughPct > 100 ? `, more than a deposit and the ${roughPct}% at rough-in can add up to, so a job on its own needs more billed at rough-in or shorter terms` : ""}` : ""}.${roughPct ? "" : " A builder rarely pays a deposit: billing part at rough-in (rough_in_percent) and shorter terms are the levers that do the same."}`;
  return {
    timeline: at.timeline, lowest_usd: at.low / 100, lowest_on_day: at.low < 0 ? at.lowDay : null, out_of_pocket_from_day: at.firstOut,
    back_above_zero_on_day: at.low < 0 ? at.backDay : null, deposit_that_never_goes_below_zero_percent: coverPct,
    keeps_usd: (totalPrice - (parts + labor + other) * n) / 100, staggered: !!perMonth,
    verdict: at.low < 0
      ? `${words} ${n > 1 ? "have" : "has"} you out of pocket from day ${at.firstOut} ${at.backDay != null ? `until day ${at.backDay}` : "to the end"}, as much as ${money(-at.low)} on day ${at.lowDay}.${deposit}${n > 1 && !perMonth ? ` Started the same day is the most cash a deal like this can need: give per_month (jobs started a month) for a staggered schedule, and rough_in_percent if you bill at rough-in.` : ""}`
      : `${words} never ${n > 1 ? "have" : "has"} you out of pocket: what comes in covers what goes out before the rest is paid.`,
  };
}

/**
 * What one month did to the account: money earned in (not moves from the owner's other accounts, not loan draws)
 * against every dollar that left it, owner draws included, since they leave this account; moves to and from savings are left out both ways.
 */
export function accountMonths(read) {
  const whole = new Set(wholeMonths(read));
  const by = new Map([...whole].map((m) => [m, { month: m, inCents: 0, outCents: 0, movedOutCents: 0, lines: [] }]));
  for (const r of read.rows) {
    const m = by.get(r.date.slice(0, 7));
    if (!m) continue;
    if (r.savings) continue;
    if (r.cents < 0) { m.outCents -= r.cents; if ((r.transfer && !r.cardBill) || r.owner) m.movedOutCents -= r.cents; m.lines.push(r.line); }
    else if (earnedIn(r)) { m.inCents += r.cents; m.lines.push(r.line); }
    // money moved back in from the owner's own savings counts both ways, as the moves out do
    else if (r.transfer || r.asIn === "moved") { m.movedInCents = (m.movedInCents ?? 0) + r.cents; m.lines.push(r.line); }
  }
  return [...by.values()].sort((a, b) => (a.month < b.month ? -1 : 1)).map((m) => ({ ...m, netCents: m.inCents + (m.movedInCents ?? 0) - m.outCents }));
}
const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const nextMonth = (ym, k = 1) => { const t = +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1) + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };
const runName = (r) => (r.months.length === 1 ? monthName(r.months[0]) : `${monthName(r.months[0])} to ${monthName(r.months[r.months.length - 1])}`);

/**
 * d: { balance, amount, keep_at_least?, today?, worst_month_in?, worst_month_out? }  read: readStatement(...) or null.
 * The worst stretch is the lowest the account went over one, two or three whole months in a row on the statement;
 * a stretch that netted money in never counts as cash today. The coming months as they ran a year ago are tested
 * too when the statement holds them.
 */
export function canIAfford(d, read = null) {
  if (d.balance == null || !Number.isFinite(Number(d.balance))) throw new DealError("Give balance: what is in the account today.");
  if ((d.worst_month_in == null) !== (d.worst_month_out == null)) throw new DealError("Give worst_month_in and worst_month_out together: what came in and what went out in the worst month.");
  const balance = c(d.balance), amount = c(need(d.amount, "amount")), floor = c(need(d.keep_at_least ?? 0, "keep_at_least"));
  const after = balance - amount;
  const steps = [`${money(balance)} today − ${money(amount)} = ${money(after)}.`];
  const warn = [];
  let worst = null, middle = null, worstRun = null, coming = null, months = [];
  if (read) {
    read = prepare(read, d.given ?? {});
    const holder = holderOf(read);
    const named = (d.given?.owner ?? []).map((g) => String(g).toUpperCase());
    read = { ...read, rows: read.rows.map((r) => (r.cents < 0 && (toHolder(r.key, holder) || named.some((g) => r.key.includes(g) || String(r.description ?? "").toUpperCase().includes(g))) ? { ...r, owner: true } : r)) };
    months = accountMonths(read);
    // a charge that started after a month (a new loan's payments) was not in it, and will be in the months ahead: added
    const end = bank.dayOf(read.last);
    // only a debt or a bill with no line of its payee before it: never wages (a seasonal crew is hired again each spring,
    // and was not paid last winter), never a supplier or a lead service (they move with the work), never a payee
    // already charging under another amount
    const firstOf = new Map();
    for (const r of read.rows) if (r.cents < 0 && (!firstOf.has(r.key) || r.date < firstOf.get(r.key))) firstOf.set(r.key, r.date);
    const live = bank.analyseStatement(read).recurring.filter((s) => {
      const ds = (s.amounts ?? []).map((a) => bank.dayOf(a.date));
      const gap = ds.length > 1 ? ds.slice(1).map((x, i) => x - ds[i]).sort((a, b) => a - b)[Math.floor((ds.length - 2) / 2)] : 30;
      const row = read.rows.find((r) => r.key === s.key);
      // a loan whose payments since have already reached what it lent is paid off: never added to months before it
      const first = s.key.split(" ")[0];
      const lentCents = read.rows.filter((r) => r.cents > 0 && !earnedIn(r) && !r.transfer && (r.key.split(" ")[0] === first || String(r.description ?? "").toUpperCase().includes(first))).reduce((t, r) => t + r.cents, 0);
      const repaid = -read.rows.filter((r) => r.key === s.key && r.cents < 0).reduce((t, r) => t + r.cents, 0);
      // a city's permit fee is paid per job, never a charge that started
      return end - bank.dayOf(s.lastDate) <= gap * 1.5 + 3 && !s.payroll && !PERSON_PAY.test(s.key) && !SUPPLIER.test(s.key) && !(row && isLead(row)) && !GOVERNMENT.test(s.key)
        && firstOf.get(s.key) >= s.firstDate && !(lentCents && repaid >= lentCents);
    });
    const since = [];
    for (const m of months) {
      const last = `${m.month}-31`;
      const added = live.filter((s) => firstOf.get(s.key) > last);
      const cents = added.reduce((sum, s) => sum + s.perMonthCents, 0);
      if (cents) { m.netCents -= cents; m.outCents += cents; m.addedCents = cents; for (const s of added) if (!since.includes(s)) since.push(s); }
    }
    if (since.length) steps.push(`Charges that started since are added to every month from before them: ${and(since.slice(0, 4).map((s) => `${s.payee}, ${money(s.perMonthCents)} a month from ${monthName(s.firstDate.slice(0, 7))}`))}.`);
    // part of today's balance a lender paid in lately is money owed back
    // money the owner said was earned, or a consumer-finance company paying for a job, is never owed back
    const lent = read.rows.filter((r) => r.cents >= 100000 && !earnedIn(r) && !r.transfer && (r.financing || /\b(?:LOAN|ADVANCE|CAPITAL|FUNDING)\b/.test(r.key)) && end - bank.dayOf(r.date) <= 120);
    if (lent.length) warn.push(`Today's balance may still hold ${and(lent.map((r) => `${money(r.cents)} a lender paid in on ${r.date} (line ${r.line})`))}: money owed back, not earned.`);
    if (months.length) {
      const sorted = [...months].sort((a, b) => a.netCents - b.netCents);
      worst = sorted[0];
      middle = sorted[Math.floor((sorted.length - 1) / 2)];
    }
    // day by day, never only at month ends: a payroll run and a tax payment before the month's receipts come in can take
    // the account lower than any month end shows. Money earned in against every dollar out, and a charge that started
    // since added to every day before it
    const net = new Map();
    for (const r of read.rows) {
      // moves to and from the owner's own accounts count both ways: savings moved out and back nets to nothing
      const v = r.savings ? 0 : r.cents < 0 ? r.cents : earnedIn(r) || r.transfer || r.asIn === "moved" ? r.cents : 0;
      if (v) net.set(r.date, (net.get(r.date) ?? 0) + v);
    }
    const day0 = bank.dayOf(read.first), dayN = bank.dayOf(read.last);
    const addedOn = (day) => since.reduce((sum, s) => sum + (bank.dayOf(firstOf.get(s.key)) > day ? s.perMonthCents / MONTH_DAYS : 0), 0);
    const iso = (day) => new Date(day * 86400000).toISOString().slice(0, 10);
    const netOn = (day) => (net.get(iso(day)) ?? 0) - addedOn(day);
    if (dayN - day0 >= 28 && months.length >= 3) {
      // the deepest fall from any day to any later day: the worst stretch the statement holds
      let run = 0, peak = 0, peakDay = day0 - 1;
      for (let x = day0; x <= dayN; x++) {
        run += netOn(x);
        if (run > peak) { peak = run; peakDay = x; }
        if (run - peak < (worstRun?.netCents ?? 0)) worstRun = { from: iso(peakDay + 1), to: iso(x), netCents: Math.round(run - peak) };
      }
      if (worstRun) {
        worstRun.months = [...new Set([worstRun.from, worstRun.to].map((x) => x.slice(0, 7)))];
        // the same days without the owner's moves to their own accounts (draws, savings): what the business alone did
        // the owner's draws: moves to another account of theirs, a Zelle to themself, and payees they named as theirs
        const own = read.rows.filter((r) => !r.savings && r.cents < 0 && ((r.transfer && !r.cardBill) || r.owner) && r.date >= worstRun.from && r.date <= worstRun.to).reduce((t, r) => t + r.cents, 0);
        if (own < 0) worstRun.ownCents = own;
      }
      // the year ahead, from today's date a year ago, day by day: the lowest the running total went, and the day
      const today = String(d.today ?? new Date().toISOString().slice(0, 10)).slice(0, 10);
      const start = bank.dayOf(`${+today.slice(0, 4) - 1}${today.slice(4)}`);
      const end = Math.min(dayN, start + 364);
      if (start < day0) warn.push(`Your statement starts on ${read.first}, after this day a year ago, so the coming weeks are not tested against how they ran a year ago: send 12 months or more to test them.`);
      else if (end - start >= 28) {
        let r2 = 0, low = 0, lowAt = null;
        for (let x = start; x <= end; x++) { r2 += netOn(x); if (r2 < low) { low = Math.round(r2); lowAt = iso(x); } }
        coming = { from: iso(start), to: iso(end), netCents: Math.round(r2), lowCents: low, lowAt, months: [iso(start).slice(0, 7), iso(end).slice(0, 7)] };
      }
    }
    if (!months.length) warn.push("The statement holds no whole month, so only the day it is paid is tested: send 12 months to test it against your own worst stretch.");
    else if (months.length < 6) warn.push(`The statement holds ${months.length} whole month${months.length === 1 ? "" : "s"}, so your worst season may not be in it: send 12 months to test it against a full year.`);
  } else if (d.worst_month_in != null) {
    worst = { month: null, inCents: c(d.worst_month_in), outCents: c(d.worst_month_out), lines: [] };
    worst.netCents = worst.inCents - worst.outCents;
    worstRun = { months: [], netCents: worst.netCents };
  }
  const afterWorst = worst ? after + worst.netCents : null;
  const afterMiddle = middle ? after + middle.netCents : null;
  if (worst) steps.push(`After a month like ${worst.month ? `your worst, ${monthName(worst.month)}` : "the worst month given"} (in ${money(worst.inCents)}, out ${money(worst.outCents)}${worst.movedOutCents ? `, of which ${money(worst.movedOutCents)} moved to your other accounts` : ""}): ${money(afterWorst)}.`);
  if (worstRun?.from && worstRun.netCents < Math.min(0, worst?.netCents ?? 0)) steps.push(`After a stretch like your worst on the statement, from ${dayName(worstRun.from)} to ${dayName(worstRun.to)} (net ${money(worstRun.netCents)}, read day by day): ${money(after + worstRun.netCents)}.${worstRun.ownCents ? ` Of that, ${money(-worstRun.ownCents)} was your own draws (moves to your other accounts and payees you named as yours): without them the business itself went ${worstRun.netCents - worstRun.ownCents >= 0 ? "up" : "down"} ${money(Math.abs(worstRun.netCents - worstRun.ownCents))}, so drawing less is a lever too. Moves to and from savings are left out both ways: savings is a reserve.` : ""}`);
  if (false) steps.push(`After a stretch like your worst run of months, ${runName(worstRun)} (net ${money(worstRun.netCents)}): ${money(after + worstRun.netCents)}.`);
  if (coming) steps.push(`The year ahead as it ran a year ago, from ${dayName(coming.from)}: ${coming.lowCents < 0 ? `the running total fell as low as ${money(coming.lowCents)}, on ${dayName(coming.lowAt)}, which would leave ${money(after + coming.lowCents)}` : "it brought in more than went out all the way"}.`);
  if (middle && middle !== worst) steps.push(`After a month like your middle one, ${monthName(middle.month)} (in ${money(middle.inCents)}${middle.movedInCents ? `, plus ${money(middle.movedInCents)} you moved in` : ""}, out ${money(middle.outCents)}): ${money(afterMiddle)}.`);
  // the payment leaves today; the stretch comes after it. A stretch that nets money in never counts as cash today
  const dips = [worst?.netCents, worstRun?.netCents, coming?.lowCents].filter((x) => x != null);
  const worstOut = Math.min(0, ...dips);
  const by = worstOut === 0 ? null : worstRun?.from && worstOut === worstRun.netCents ? `a stretch like ${dayName(worstRun.from)} to ${dayName(worstRun.to)}` : worstOut === coming?.lowCents ? `the year ahead as it ran a year ago (lowest on ${dayName(coming.lowAt)})` : worst?.month ? `a month like your worst, ${monthName(worst.month)}` : "a month like the worst given";
  const most = balance + worstOut - floor;
  const low = after + worstOut;
  // under 6 whole months the worst stretch is not known, so no "most you can pay" is said anywhere
  const mostWords = (tail) => (read && months.length < 6 ? ` ${tail.replace(/^; /, "").replace(/^./, (x) => x.toUpperCase())}` : ` The most you can pay now and stay above it is ${money(Math.max(0, most))}${tail}`);
  const verdict = after < floor
    ? `Not all at once: on the day it is paid, ${money(after)} would be left, ${money(floor - after)} under the ${money(floor)} you want to keep.${mostWords("; split the rest into a later payment, or ask for terms.")}`
    : low >= floor && (read ? months.length < 3 : !worst)
      ? `On the day it is paid, yes: ${money(after)} is left, above the ${money(floor)} you want to keep. Whether a bad stretch after it leaves enough cannot be read ${read ? `from ${months.length ? `${months.length} whole month${months.length === 1 ? "" : "s"}` : "this statement"}` : "without a statement: send one through the upload link, pass it as csv, or give worst_month_in and worst_month_out"}.`
    : low >= floor
      ? `Yes${warn.length ? ", on the months on file" : ""}: ${money(after)} is left on the day it is paid${by ? `, and ${money(low)} after ${by}` : worst ? `, and every stretch on the statement brought in more than went out` : ""}, above the ${money(floor)} you want to keep.`
      : `Not all at once: ${money(after)} is left on the day it is paid, but after ${by} ${money(low)} would be left, ${money(floor - low)} under the ${money(floor)} you want to keep.${mostWords("; split the rest into a later payment, or ask for terms.")}`;
  return {
    after_usd: after / 100, after_worst_month_usd: afterWorst != null ? afterWorst / 100 : null, after_middle_month_usd: afterMiddle != null ? afterMiddle / 100 : null,
    worst_month: worst?.month ?? null, middle_month: middle?.month ?? null,
    worst_run: worstRun?.from ? { from: worstRun.from, to: worstRun.to, months: worstRun.months, net_usd: worstRun.netCents / 100 } : worstRun ? { months: [], net_usd: worstRun.netCents / 100 } : null,
    coming_months_a_year_ago: coming ? { from: coming.from, to: coming.to, months: coming.months, net_usd: coming.netCents / 100, lowest_usd: coming.lowCents / 100, lowest_by: coming.lowAt } : null,
    whole_months_read: months.length, most_you_can_pay_usd: Math.max(0, most) / 100, steps, warnings: warn, verdict,
    lines: worst?.lines ?? [],
  };
}
