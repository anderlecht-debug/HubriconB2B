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
 *   canIAfford(d, read)   a big payment against the owner's own worst month on the statement (Cunningham, The
 *                         Road Less Stupid, 2017): the balance after it, after a month like the worst and after
 *                         a month like the middle one, and the most that can be paid while keeping the floor the owner names.
 *
 * Pure: no DOM, no storage, no network. Dollars in, dollars out, every step shown.
 */
import * as bank from "./bank.js";
import { money } from "./start.js";
import { wholeMonthsOf as wholeMonths } from "./checks.js";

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
  else verdict = `It keeps ${money(keeps)} in cash, ${money(keepsPerHour)} an hour. Fixed costs are not counted: give overhead_per_hour, or billable_hours_a_month with a statement on file, to see whether it also carries them.`;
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
 * d: { balance, amount, keep_at_least? }  read: lib/bank.js readStatement(...) or null.
 * The owner's worst and middle whole months on the statement, by money earned in less money out (moves between
 * the owner's own accounts left out), applied once after the payment.
 */
export function canIAfford(d, read = null) {
  if (d.balance == null || !Number.isFinite(Number(d.balance))) throw new DealError("Give balance: what is in the account today.");
  const balance = c(d.balance), amount = c(need(d.amount, "amount")), floor = c(need(d.keep_at_least ?? 0, "keep_at_least"));
  const after = balance - amount;
  const steps = [`${money(balance)} today − ${money(amount)} = ${money(after)}.`];
  let worst = null, middle = null;
  if (read) {
    const whole = new Set(wholeMonths(read));
    const months = bank.analyseStatement(read).byMonth.filter((m) => whole.has(m.month));
    if (months.length) {
      const sorted = [...months].sort((a, b) => a.netCents - b.netCents);
      worst = sorted[0];
      middle = sorted[Math.floor((sorted.length - 1) / 2)];
    }
  } else if (d.worst_month_in != null && d.worst_month_out != null) {
    worst = { month: null, inCents: c(d.worst_month_in), outCents: c(d.worst_month_out) };
    worst.netCents = worst.inCents - worst.outCents;
  }
  const afterWorst = worst ? after + worst.netCents : null;
  const afterMiddle = middle ? after + middle.netCents : null;
  // the payment leaves today; a month's net comes after it. A month that nets money in never counts as cash today
  const worstOut = worst ? Math.min(0, worst.netCents) : 0;
  if (worst) steps.push(`After a month like ${worst.month ? `your worst, ${monthName(worst.month)}` : "the worst month given"} (in ${money(worst.inCents)}, out ${money(worst.outCents)}): ${money(afterWorst)}.`);
  if (middle && middle !== worst) steps.push(`After a month like your middle one, ${monthName(middle.month)} (in ${money(middle.inCents)}, out ${money(middle.outCents)}): ${money(afterMiddle)}.`);
  const most = balance + worstOut - floor;
  const low = after + worstOut;
  const verdict = after < floor
    ? `Not all at once: on the day it is paid, ${money(after)} would be left, ${money(floor - after)} under the ${money(floor)} you want to keep. The most you can pay now and stay above it is ${money(Math.max(0, most))}; split the rest into a later payment, or ask for terms.`
    : low >= floor
      ? `Yes: ${money(after)} is left on the day it is paid${worst && worstOut < 0 ? `, and ${money(low)} after a month like your worst` : worst ? `, and your worst month still brought in more than went out` : ""}, above the ${money(floor)} you want to keep.`
      : `Not all at once: ${money(after)} is left on the day it is paid, but after a month like your worst ${money(low)} would be left, ${money(floor - low)} under the ${money(floor)} you want to keep. The most you can pay now and stay above it is ${money(Math.max(0, most))}; split the rest into a later payment, or ask for terms.`;
  return {
    after_usd: after / 100, after_worst_month_usd: afterWorst != null ? afterWorst / 100 : null, after_middle_month_usd: afterMiddle != null ? afterMiddle / 100 : null,
    worst_month: worst?.month ?? null, middle_month: middle?.month ?? null, most_you_can_pay_usd: Math.max(0, most) / 100, steps, verdict,
    lines: worst?.lines ?? [],
  };
}

