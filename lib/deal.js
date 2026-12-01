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
import { earnedIn, wholeMonthsOf as wholeMonths } from "./checks.js";

const c = (usd) => Math.round(Number(usd ?? 0) * 100);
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
 * d: { price, deposit_percent?, parts, parts_day?, labor, job_days?, terms_days? }
 * Days count from the day the job is agreed (day 0). Parts are paid on parts_day (default 0), labor on the
 * last day of the job, the deposit on day 0, the rest job_days + terms_days later.
 */
export function daysToCash(d) {
  const price = c(need(d.price, "price")), parts = c(need(d.parts, "parts")), labor = c(need(d.labor, "labor"));
  const depositPct = Number(d.deposit_percent ?? 0);
  if (!(depositPct >= 0 && depositPct <= 100)) throw new DealError("Give deposit_percent from 0 to 100.");
  const partsDay = Math.max(0, Math.round(Number(d.parts_day ?? 0)));
  const jobDays = Math.max(0, Math.round(Number(d.job_days ?? 1)));
  const terms = Math.max(0, Math.round(Number(d.terms_days ?? 0)));
  const deposit = Math.round((price * depositPct) / 100);
  const events = [
    { day: 0, cents: deposit, what: `deposit (${depositPct}%)` },
    { day: partsDay, cents: -parts, what: "parts paid" },
    { day: jobDays, cents: -labor, what: "labor paid" },
    { day: jobDays + terms, cents: price - deposit, what: `the rest paid${terms ? ` (${terms}-day terms)` : ""}` },
  ].filter((e) => e.cents !== 0).sort((a, b) => a.day - b.day || b.cents - a.cents);
  let run = 0, low = 0, lowDay = 0, firstOut = null;
  const timeline = events.map((e) => {
    run += e.cents;
    if (run < 0 && firstOut == null) firstOut = e.day;
    if (run < low) { low = run; lowDay = e.day; }
    return { day: e.day, what: e.what, usd: e.cents / 100, running_usd: run / 100 };
  });
  // the deposit that covers every dollar out before the rest is paid (a payment that lands the same day comes first)
  const finalDay = jobDays + terms;
  const before = events.filter((e) => e.cents < 0 && e.day < finalDay).reduce((sum, e) => sum - e.cents, 0);
  const coverPct = price ? Math.min(100, Math.ceil((before / price) * 100)) : 0;
  const positiveDay = run >= 0 ? finalDay : null;
  return {
    timeline, lowest_usd: low / 100, lowest_on_day: low < 0 ? lowDay : null, out_of_pocket_from_day: firstOut, back_above_zero_on_day: low < 0 ? positiveDay : null,
    deposit_that_never_goes_below_zero_percent: coverPct, keeps_usd: (price - parts - labor) / 100,
    verdict: low < 0
      ? `This job has you out of pocket from day ${firstOut} until day ${finalDay}, as much as ${money(-low)} on day ${lowDay}. A deposit of ${coverPct}% (${money(Math.round((price * coverPct) / 100))}) covers everything it puts out before the rest is paid, so it never takes cash from the rest of the business.`
      : `This job never has you out of pocket: the deposit covers what it puts out before the rest is paid.`,
  };
}

/**
 * What one month did to the account: money earned in (not moves from the owner's other accounts, not loan draws)
 * against every dollar that left it, owner draws and moves to savings included, since they leave this account.
 */
export function accountMonths(read) {
  const whole = new Set(wholeMonths(read));
  const by = new Map([...whole].map((m) => [m, { month: m, inCents: 0, outCents: 0, movedOutCents: 0, lines: [] }]));
  for (const r of read.rows) {
    const m = by.get(r.date.slice(0, 7));
    if (!m) continue;
    if (r.cents < 0) { m.outCents -= r.cents; if (r.transfer && !r.cardBill) m.movedOutCents -= r.cents; m.lines.push(r.line); }
    else if (earnedIn(r)) { m.inCents += r.cents; m.lines.push(r.line); }
  }
  return [...by.values()].sort((a, b) => (a.month < b.month ? -1 : 1)).map((m) => ({ ...m, netCents: m.inCents - m.outCents }));
}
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
    months = accountMonths(read);
    if (months.length) {
      const sorted = [...months].sort((a, b) => a.netCents - b.netCents);
      worst = sorted[0];
      middle = sorted[Math.floor((sorted.length - 1) / 2)];
      // runs of 1 to 3 whole months in a row, by how low they took the account
      const at = new Map(months.map((m) => [m.month, m]));
      for (const m of months) {
        let run = 0;
        const list = [];
        for (let k = 0; k < 3; k++) {
          const x = at.get(nextMonth(m.month, k));
          if (!x) break;
          run += x.netCents; list.push(x.month);
          if (!worstRun || run < worstRun.netCents) worstRun = { months: [...list], netCents: run };
        }
      }
      // this month and the next two, as the same months ran a year ago
      const today = String(d.today ?? new Date().toISOString().slice(0, 10)).slice(0, 7);
      const ago = [0, 1, 2].map((k) => at.get(nextMonth(today, k - 12))).filter(Boolean);
      if (ago.length) {
        let run = 0, low = 0;
        for (const x of ago) { run += x.netCents; low = Math.min(low, run); }
        coming = { months: ago.map((x) => x.month), netCents: run, lowCents: low };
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
  if (worstRun && worstRun.months.length > 1 && worstRun.netCents < Math.min(0, worst.netCents)) steps.push(`After a stretch like your worst run of months, ${runName(worstRun)} (net ${money(worstRun.netCents)}): ${money(after + worstRun.netCents)}.`);
  if (coming) steps.push(`This month and the next two as they ran a year ago, ${runName(coming)}: net ${money(coming.netCents)}${coming.lowCents < Math.min(0, coming.netCents) ? `, at their lowest ${money(coming.lowCents)}` : ""}, which would leave ${money(after + Math.min(0, coming.lowCents))}${coming.lowCents < 0 ? "" : " (they brought in more than went out)"}.`);
  if (middle && middle !== worst) steps.push(`After a month like your middle one, ${monthName(middle.month)} (in ${money(middle.inCents)}, out ${money(middle.outCents)}): ${money(afterMiddle)}.`);
  // the payment leaves today; the stretch comes after it. A stretch that nets money in never counts as cash today
  const dips = [worst?.netCents, worstRun?.netCents, coming?.lowCents].filter((x) => x != null);
  const worstOut = Math.min(0, ...dips);
  const by = worstOut === 0 ? null : worstRun && worstOut === worstRun.netCents && worstRun.months.length > 1 ? `a stretch like ${runName(worstRun)}` : worstOut === coming?.lowCents ? `this month and the next two as they ran a year ago (${runName(coming)})` : worst?.month ? `a month like your worst, ${monthName(worst.month)}` : "a month like the worst given";
  const most = balance + worstOut - floor;
  const low = after + worstOut;
  const verdict = after < floor
    ? `Not all at once: on the day it is paid, ${money(after)} would be left, ${money(floor - after)} under the ${money(floor)} you want to keep. The most you can pay now and stay above it is ${money(Math.max(0, most))}; split the rest into a later payment, or ask for terms.`
    : low >= floor && (read ? months.length < 3 : !worst)
      ? `On the day it is paid, yes: ${money(after)} is left, above the ${money(floor)} you want to keep. Whether a bad stretch after it leaves enough cannot be read ${read ? `from ${months.length ? `${months.length} whole month${months.length === 1 ? "" : "s"}` : "this statement"}` : "without a statement: send one through the upload link, pass it as csv, or give worst_month_in and worst_month_out"}.`
    : low >= floor
      ? `Yes${warn.length ? ", on the months on file" : ""}: ${money(after)} is left on the day it is paid${by ? `, and ${money(low)} after ${by}` : worst ? `, and every stretch on the statement brought in more than went out` : ""}, above the ${money(floor)} you want to keep.`
      : `Not all at once: ${money(after)} is left on the day it is paid, but after ${by} ${money(low)} would be left, ${money(floor - low)} under the ${money(floor)} you want to keep. The most you can pay now and stay above it is ${money(Math.max(0, most))}; split the rest into a later payment, or ask for terms.`;
  return {
    after_usd: after / 100, after_worst_month_usd: afterWorst != null ? afterWorst / 100 : null, after_middle_month_usd: afterMiddle != null ? afterMiddle / 100 : null,
    worst_month: worst?.month ?? null, middle_month: middle?.month ?? null,
    worst_run: worstRun?.months.length ? { months: worstRun.months, net_usd: worstRun.netCents / 100 } : null,
    coming_months_a_year_ago: coming ? { months: coming.months, net_usd: coming.netCents / 100, lowest_usd: coming.lowCents / 100 } : null,
    whole_months_read: months.length, most_you_can_pay_usd: Math.max(0, most) / 100, steps, warnings: warn, verdict,
    lines: worst?.lines ?? [],
  };
}
