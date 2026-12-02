/**
 * The reading: what an owner sees on his own page (hubricon.com/r/<token>) once his statement is in.
 *
 * The founder, 30 Nov 2026: "They should have their own problems right in front of them... it needs to
 * give them that wow factor and tell them exactly what they've been missing." The agent council's spec
 * (designer, copy chief, engineer, statistician, physicist; scratchpad council/*.md) set the shape:
 *
 *   - one move at the top, for this week: what to do, what it is worth, and his own lines under it;
 *   - up to three things his statement shows that change a decision he is about to make;
 *   - what comes next and the one paper each needs;
 *   - everything read, at the bottom; every figure opens to the lines it came from.
 *
 * Code computes every number and writes every sentence from fixed shapes. Nothing else may add a
 * number: `checkWords` fails any wording (Hagen's, or a language model's) that holds a number or a
 * number word the code's own sentences do not, or a word the copy rules ban, and `applyWords` keeps
 * only wording that passes. Each finding carries the rule that let it show (`rule`, `shown`), and
 * every finding the data cannot yet carry is kept in `held` with why: Hagen's black box reads both.
 *
 * Thresholds are the statistician's and the copy chief's (council/stein.md, council/schwartz.md):
 * whole months only; a yearly figure only for a fixed charge, "if it stays there"; no season under
 * 13 months; no card rate without the processor's own statement; no benchmark of any kind.
 *
 * Pure: no DOM, no storage, no network. lib/reading_page.js draws it; scripts/reading.mjs makes it.
 */
import { dayOf, maskDigits, ROSE_RULE } from "./bank.js";

export const READING_VERSION = 1;

// ------------------------------------------------------------------ words --
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = MONTHS.map((m) => m.slice(0, 3));
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
  "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety", "dozen", "hundred", "thousand", "million",
  // a share or a multiple said in words is a number too: the code must have said it first
  "half", "halves", "halved", "third", "thirds", "quarter", "quarters", "fifth", "fifths", "tenth", "tenths", "percent",
  "twice", "double", "doubled", "triple", "tripled", "times"];
const NUMBER_WORD = new RegExp(`\\b(?:${NUMBER_WORDS.join("|")})\\b`, "gi");
/**
 * Words the copy rules keep off his page (council/schwartz.md, "Words that never appear"), and, from the
 * red team (30 Nov): a promise ("will", "save"), a charge of wrongdoing ("losing", "overcharge"), and
 * any claim about who or what read his statement, either way ("by hand", "himself", "a person", "not a
 * computer"). The page neither claims nor denies how it was made.
 */
export const BANNED = /\b(?:lost|loss|losses|losing|profit|profits|margin|overcharg\w*|hidden fees?|wasted?|bleeding|danger|trouble|mistakes?|should have|scam|without telling you|paying too much|industry average|most contractors|guarantee[ds]?|will|save[sd]?|saving|short|negative|rip\w*|without asking|AI|artificial intelligence|model|algorithm|generated|automated|Claude|LLM|by hand|himself|herself|a person|human|people at|staff|team|bots?|computer|program|robot|machine|software)\b/i;
const SEASON = /\b(?:season|seasonal|every summer|every winter|this summer|this winter|busy season|slow season)\b/i;

/** "$1,234" whole dollars; "$1,234.56" with cents. */
export const usd = (cents) => `${cents < 0 ? "−" : ""}$${Math.round(Math.abs(cents) / 100).toLocaleString("en-US")}`;
export const usdc = (cents) => `${cents < 0 ? "−" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const monthName = (ym) => MONTHS[+ym.slice(5, 7) - 1];
const monthYear = (ym) => `${monthName(ym)} ${ym.slice(0, 4)}`;
const shortDay = (iso) => `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const longDay = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const say = (k) => (k >= 0 && k <= 12 ? SMALL[k] : k.toLocaleString("en-US"));
/** "a month", "a week", "every 2 weeks": what one charge is, in the owner's words. */
const per = (every) => ({ "every month": "a month", "every week": "a week", "every year": "a year", "every quarter": "a quarter" }[every] ?? every);

// ----------------------------------------------------------- the statement --
/** Months the file covers from their first days to their last (3 days' slack each end): the only months compared. */
export function wholeMonths(read) {
  const out = [];
  let y = +read.first.slice(0, 4), m = +read.first.slice(5, 7);
  for (;;) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    if (ym > read.last.slice(0, 7)) break;
    const start = `${ym}-01`, end = isoDay(Date.UTC(y, m, 0));
    if (dayOf(read.first) - dayOf(start) <= 2 && dayOf(end) - dayOf(read.last) <= 2) out.push(ym);
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

/**
 * A payee as a person says it: the bank's billing words dropped from the end ("Lone Star Fleet Ins
 * Ins Prem" is Lone Star Fleet Ins), a word said twice in a row said once.
 */
const TAIL = /^(?:Ins Prem|Prem|Premium|Net|Subscr\w*|Pmt|Pymt|Payment|Ach|Autopay|Auto Pay|Bill|Debit|Web|Ppd|Ccd|Recurring|Des|Id)$/i;
export function cleanName(payee) {
  // "Zelle Payment To Hernandez Roofing Crew" is the crew, paid by Zelle: the person first, the way it was paid after
  const via = String(payee ?? "").match(/^(Zelle|Venmo|Cash ?App)(?:\s+Payment)?(?:\s+(?:To|From))?\s+(.+)$/i);
  if (via) return `${cleanName(via[2])} (by ${via[1].replace(/^cash ?app$/i, "Cash App").replace(/^\w/, (c) => c.toUpperCase())})`;
  let w = String(payee ?? "").split(/\s+/).filter(Boolean);
  for (let changed = true; changed && w.length > 1;) {
    changed = false;
    if (w.length > 2 && TAIL.test(w.slice(-2).join(" "))) { w = w.slice(0, -2); changed = true; continue; }
    if (TAIL.test(w[w.length - 1])) { w = w.slice(0, -1); changed = true; continue; }
  }
  return w.filter((x, i) => i === 0 || x.toLowerCase() !== w[i - 1].toLowerCase()).join(" ") || String(payee ?? "");
}

/** One statement line as his page shows it: date and amount first, the bank's own words (long numbers masked) behind them. */
function rowOf(r, mark = null) {
  return { line: r.line, date: r.date, day: shortDay(r.date), payee: cleanName(r.payee), words: maskDigits(r.description), cents: r.cents, amount: usdc(r.cents), ...(mark ? { mark } : {}) };
}

/** A payee that sells parts and equipment to the trade. The owner can name another (opts.supply). */
const SUPPLY = /\b(?:SUPPLY|SUPPLIES|JOHNSTONE|FERGUSON|WATSCO|CARRIER ENTERPRISE|GEMAIRE|BAKER DIST\w*|LENNOX|TRANE SUPPLY|GOODMAN|DAIKIN|SHEARER|WINSUPPLY|WINNELSON|UNITED REFRIGERATION|RE MICHEL|R E MICHEL|DIST(?:RIBUTOR|RIBUTING)?S?)\b/;

// ------------------------------------------------------------- the reading --
/**
 * opts: { read, analysis } from lib/bank.js; today (the day the reading is made, so "next" is from
 * then); owner (a first name, or null); file (what to call the statement); photo (true when it was
 * copied from photos and tied to its balances, lib/photo_statement.js); prices: [{ name, cents }]
 * from the five he told Hagen, or null; supply: extra payee keys he named as his supply house.
 */
export function buildReading({ read, analysis: a, today = new Date(), owner = null, file = "your bank statement", photo = false, prices = null, supply = [] }) {
  if (read.cardStatement) throw new Error("This is a card statement. A reading needs the business checking statement, where the money comes in.");
  const made = isoDay(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const rowsByLine = new Map(read.rows.map((r) => [r.line, r]));
  const rowsOf = (lines, mark) => lines.map((l) => rowsByLine.get(l)).filter(Boolean)
    .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.line - y.line)).map((r) => rowOf(r, mark?.(r)));
  const whole = wholeMonths(read);
  const months = a.byMonth.filter((m) => whole.includes(m.month));
  const inCents = a.byMonth.reduce((s, m) => s + m.inCents, 0); // money in, his own moves kept apart
  const held = [];
  const found = [];

  // 1. Bills that went up and stayed up (ROSE_RULE). The biggest yearly rise is a move he can make this week.
  for (const r of a.rose) {
    const s = a.recurring.find((x) => x.key === r.key);
    const yearCents = r.perMonthCents * 12;
    if (yearCents < 6000) { held.push({ kind: "rose", what: r.payee, why: `went up ${usd(yearCents)} a year, under the $60 a year a bill needs to be named` }); continue; }
    const before = s.amounts.filter((o) => o.date < r.since).map((o) => shortDay(o.date));
    const after = s.amounts.filter((o) => o.date >= r.since).map((o) => shortDay(o.date));
    const who = cleanName(r.payee);
    found.push({
      id: `rose-${r.key.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, kind: "rose", rank: yearCents,
      rule: ROSE_RULE, shown: "The same amount came at least twice, then a higher amount came and held at least twice; the yearly rise is at least $60.",
      title: `${who} went from ${usd(r.fromCents)} to ${usd(r.toCents)} ${per(r.every)} in ${monthName(r.since.slice(0, 7))}.`,
      worth: { cents: yearCents, text: `${usd(yearCents)} a year`, note: "if it stays there" },
      move: `Call ${who}. Ask what changed: the price, or what the bill covers. If it's the price, ask to go back to ${usd(r.fromCents)}, then get one other quote.`,
      why: [
        `Your statement shows ${usd(r.fromCents)} to ${who} on ${andList(before)}.`,
        `Then ${usd(r.toCents)} on ${andList(after)}.`,
        "Nothing on the line says why. Asking costs one phone call.",
        `Send Hagen your next statement and he'll check it: ${usd(r.fromCents)} or less means the move landed.`,
      ],
      lines: rowsOf(s.lines, (row) => (row.date === r.since ? "went up" : null)),
      math: [`${usdc(r.toCents)} − ${usdc(r.fromCents)} = ${usdc(r.toCents - r.fromCents)} ${per(r.every)}.`,
        ...(r.every === "every month" ? [`${usdc(r.perMonthCents)} × 12 = ${usd(yearCents)} a year, if it stays there.`]
          : [`${usdc(r.toCents - r.fromCents)} ${per(r.every)} is ${usdc(r.perMonthCents)} a month; × 12 = ${usd(yearCents)} a year, if it stays there.`])],
    });
  }

  // 2. The short month: the worst whole month where more went out than came in, and what was out of line in it.
  const payroll = a.recurring.find((s) => s.payroll && s.cadence === "biweekly") ?? null;
  const supplyKeys = new Set(supply.map((k) => k.toUpperCase()));
  const supplyPayees = a.payees.filter((p) => !p.payroll && (SUPPLY.test(p.key) || supplyKeys.has(p.key)));
  const short = months.filter((m) => m.netCents <= -50000 && -m.netCents >= 0.05 * m.inCents).sort((x, y) => x.netCents - y.netCents)[0];
  if (!short) held.push({ kind: "short", what: "a short month", why: whole.length ? "no whole month had $500 or more going out than came in" : "the file holds no whole month" });
  else {
    const causes = [], causeLines = [], math = [];
    const avgIn = months.reduce((s, m) => s + m.inCents, 0) / months.length;
    let extra = null;
    if (payroll) {
      const days = payroll.amounts.filter((o) => o.date.startsWith(short.month));
      if (days.length === 3) {
        causes.push(`three ${cleanName(payroll.payee)} paydays`);
        causeLines.push(...payroll.lines.filter((l) => rowsByLine.get(l)?.date.startsWith(short.month)));
        math.push(`${payroll.payee} paid on ${andList(days.map((o) => shortDay(o.date)))}: ${usdc(days.reduce((s, o) => s + o.cents, 0))}.`);
        extra = payroll;
      }
    }
    for (const p of supplyPayees.slice(0, 1)) {
      const rows = read.rows.filter((r) => r.key === p.key && r.cents < 0);
      const by = (ym) => -rows.filter((r) => r.date.startsWith(ym)).reduce((s, r) => s + r.cents, 0);
      const avg = months.reduce((s, m) => s + by(m.month), 0) / months.length;
      const that = by(short.month);
      if (that >= 1.25 * avg && that - avg >= 50000 && that === Math.max(...months.map((m) => by(m.month)))) {
        causes.push(`your biggest month at ${cleanName(p.payee)} (${usd(that)})`);
        causeLines.push(...rows.filter((r) => r.date.startsWith(short.month)).map((r) => r.line));
        math.push(`${p.payee} in ${monthName(short.month)}: ${usdc(that)}, against ${usdc(Math.round(avg))} in an average month here.`);
      }
    }
    if (short.inCents <= 0.85 * avgIn && short.inCents === Math.min(...months.map((m) => m.inCents))) {
      causes.push("your slowest deposits");
      math.push(`Money in, ${monthName(short.month)}: ${usdc(short.inCents)}, against ${usdc(Math.round(avgIn))} in an average month here.`);
    }
    // the next month with three paydays, from his own payday rhythm, after the reading's day
    let next = null;
    if (extra) {
      const counts = new Map();
      for (let d = dayOf(extra.lastDate) + 14; d < dayOf(made) + 400; d += 14) {
        const ym = isoDay(d * 86400000).slice(0, 7);
        counts.set(ym, (counts.get(ym) ?? 0) + 1);
      }
      // a month that starts after the reading's day: one already under way never counts as "next"
      next = [...counts.entries()].find(([ym, k]) => k === 3 && ym > made.slice(0, 7))?.[0] ?? null;
    }
    const payee = extra ? cleanName(extra.payee) : null;
    found.push({
      id: "short-month", kind: "short", rank: -short.netCents,
      rule: "A whole month where money out (moves to his own accounts left out) beat money in by $500 or more and by 5% of that month's deposits; the worst one. Spending more than came in, never a claim that the account ran short.",
      shown: `${monthYear(short.month)}: ${usdc(short.inCents)} in, ${usdc(short.outCents)} out.`,
      title: `In ${monthName(short.month)}, ${usd(-short.netCents)} more went out than came in.`,
      worth: null,
      body: causes.length ? `${monthName(short.month)} had ${andList(causes)}.` : null,
      ahead: next && extra ? `The next month with three paydays is ${monthYear(next)}, if ${payee} keeps paying every 2 weeks. That's ${usd(extra.lastCents)} more payroll than a month with two.` : null,
      move: next && extra ? `Put ${usd(extra.lastCents)} aside before ${monthName(next)}.` : null,
      why: [
        `${monthName(short.month)}: ${usd(short.inCents)} came in and ${usd(short.outCents)} went out.`,
        ...(a.byMonth.find((m) => m.month === short.month)?.movedCents ? ["Money you moved to your own accounts is left out: it's still yours."] : []),
        ...(next ? [`The paydays ahead are counted from your own ${payee} dates, every 2 weeks.`] : []),
      ],
      lines: rowsOf([...new Set(causeLines)]),
      math: [`${usdc(short.inCents)} in − ${usdc(short.outCents)} out = ${usdc(short.netCents)}.`, ...math],
    });
  }

  // 3. Money that comes in through a processor that pays out net: its per-sale fee is on its own statement.
  const net = a.cardFees.processors.filter((p) => p.inCents > 0 && a.cardFees.paysOutNet.includes(p.name));
  if (net.length && inCents > 0) {
    const cents = net.reduce((s, p) => s + p.inCents, 0);
    const of100 = Math.round((100 * cents) / inCents);
    const names = net.map((p) => p.name);
    found.push({
      id: "card-deposits", kind: "cards", rank: cents,
      rule: "Deposits from Square or Stripe, which pay out after taking their fee from each payment (lib/bank.js PAYS_OUT_NET).",
      shown: `${usdc(cents)} of ${usdc(inCents)} came in through ${andList(names)}.`,
      title: `${of100 >= 50 ? "Most of your money" : "Part of your money"} comes in through ${andList(names)}.`,
      worth: null,
      body: `${usd(cents)} came in through ${andList(names)}: ${usd(of100 * 100)} of every ${usd(10000)}. ${names.length === 1 ? `${names[0]} pays out after taking its fee from each payment, so that fee is on its own statement.` : `They pay out after taking their fee from each payment, so that fee is on their own statements.`}`,
      ask: `Text Hagen your ${names[0]} statement. He'll tell you where it is in your ${names[0]} account`,
      why: ["Your bank gets what's left after the fee. The fee itself is on the processor's statement, and that's where your card rate is."],
      lines: rowsOf(net.flatMap((p) => p.inLines)),
      math: [`${net.map((p) => `${p.name} ${usdc(p.inCents)}`).join(" + ")} = ${usdc(cents)}.`,
        `${usdc(cents)} ÷ ${usdc(inCents)} money in = ${(100 * cents / inCents).toFixed(1)}%.`],
    });
  } else held.push({ kind: "cards", what: "card deposits", why: "no deposits from Square or Stripe" });

  // 4. The supply house: of every $100 in, how much went there; with his prices, the same in his own jobs.
  const sp = supplyPayees[0];
  const spRows = sp ? read.rows.filter((r) => r.key === sp.key && r.cents < 0) : [];
  if (sp && spRows.length >= 3 && sp.cents >= 0.05 * inCents) {
    const of100 = Math.round((100 * sp.cents) / inCents);
    const perMonth = sp.cents / read.months;
    const job = prices?.slice().sort((x, y) => y.cents - x.cents).find((j) => j.cents > 0 && perMonth >= j.cents);
    const rank = a.payees.findIndex((p) => p.key === sp.key) + 1;
    const ahead = a.payees.slice(0, rank - 1).map((p) => cleanName(p.payee));
    const where = cleanName(sp.payee);
    found.push({
      id: "supply-house", kind: "supply", rank: sp.cents,
      rule: "A supply house (by name, or named by the owner) with 3 purchases or more and 5% of money in or more.",
      shown: `${spRows.length} purchases, ${usdc(sp.cents)}, against ${usdc(inCents)} in; number ${rank} of everyone paid.`,
      title: `Of every ${usd(10000)} that came in, ${usd(of100 * 100)} went to ${where}.`,
      worth: null,
      body: `${usd(sp.cents)} over ${spRows.length} purchases.${job ? ` That's about the price of ${say(Math.floor(perMonth / job.cents))} ${job.name.toLowerCase()}s every month.` : ""}`,
      why: [rank === 1 ? `Nobody you paid got more than ${where}.` : `Only ${andList(ahead)} got more of your money.`,
        "Your bank shows what you paid, not what each part cost. Your supply house bills show that."],
      lines: rowsOf(spRows.map((r) => r.line)),
      math: [`${usdc(sp.cents)} ÷ ${usdc(inCents)} money in = ${(100 * sp.cents / inCents).toFixed(1)}%.`,
        ...(job ? [`${usdc(Math.round(perMonth))} a month ÷ ${usdc(job.cents)} a ${job.name.toLowerCase()} = ${(perMonth / job.cents).toFixed(1)}.`] : [])],
    });
  } else held.push({ kind: "supply", what: "supply house", why: sp ? "under 3 purchases or under 5% of money in" : "no payee named as a supply house" });

  // 5. Payroll as a share of money in: a fact of the file, never too high or too low.
  if (payroll && payroll.count >= 3 && months.length >= 2 && inCents > 0) {
    const paid = -read.rows.filter((r) => r.key === payroll.key).reduce((s, r) => s + r.cents, 0);
    const of100 = Math.round((100 * paid) / inCents);
    const fixed = payroll.amounts.every((o) => o.cents === payroll.lastCents);
    found.push({
      id: "payroll", kind: "payroll", rank: paid,
      rule: "A payroll payee paid 3 times or more over 2 whole months or more.",
      shown: `${usdc(paid)} of ${usdc(inCents)} in.`,
      title: `Of every ${usd(10000)} that came in, ${usd(of100 * 100)} went to payroll through ${cleanName(payroll.payee)}.`,
      worth: null,
      body: fixed ? `${usd(payroll.lastCents)} ${payroll.every}, the same each payday.` : `${payroll.count} payments ${payroll.every}.`,
      why: fixed ? ["Each payday is the same in a slow month as a busy one."] : [`${payroll.count} payments ${payroll.every} over the statement.`],
      lines: rowsOf(payroll.lines),
      math: [`${usdc(paid)} ÷ ${usdc(inCents)} money in = ${(100 * paid / inCents).toFixed(1)}%.`],
    });
  } else held.push({ kind: "payroll", what: "payroll share", why: "no payroll paid 3 times over 2 whole months" });

  // 6. The swing between whole months: best against slowest. Never a season under 13 months.
  if (months.length >= 3) {
    const best = months.reduce((x, y) => (y.inCents > x.inCents ? y : x));
    const slow = months.reduce((x, y) => (y.inCents < x.inCents ? y : x));
    const avg = months.reduce((s, m) => s + m.inCents, 0) / months.length;
    const gap = best.inCents - slow.inCents;
    const outs = months.map((m) => m.outCents);
    if (gap >= 0.2 * avg) {
      found.push({
        id: "swing", kind: "swing", rank: gap,
        rule: "3 whole months or more, and the best month's deposits beat the slowest by 20% of an average month or more.",
        shown: `${monthYear(best.month)} ${usdc(best.inCents)}; ${monthYear(slow.month)} ${usdc(slow.inCents)}.`,
        title: `Your best month brought in ${usd(gap)} more than your slowest.`,
        worth: null,
        // in cents, so the two months subtract to the headline on his own calculator
        body: `${monthName(best.month)}: ${usdc(best.inCents)}. ${monthName(slow.month)}: ${usdc(slow.inCents)}.`,
        why: [`Over the same months, money out ran from ${usd(Math.min(...outs))} to ${usd(Math.max(...outs))} a month.`],
        lines: [],
        math: [`${usdc(best.inCents)} − ${usdc(slow.inCents)} = ${usdc(gap)}.`],
      });
    } else held.push({ kind: "swing", what: "the swing between months", why: "best and slowest month within 20% of an average month" });
  } else held.push({ kind: "swing", what: "the swing between months", why: `needs 3 whole months; the file has ${whole.length}` });

  // what the file cannot carry yet: said to Hagen, never to the owner as an absence
  const span = whole.length;
  if (span < 13) held.push({ kind: "season", what: "seasons", why: `needs 13 months and the same month twice; the file has ${span} whole months` });
  if (span < 12) held.push({ kind: "cushion", what: "a forecast of the cash he needs", why: `needs 12 months; the file has ${span}` });
  held.push({ kind: "card-rate", what: "his card rate", why: "needs the processor's own statement" });
  if (!prices?.length) held.push({ kind: "price", what: "a raise", why: "needs the prices he charges (the five he tells Hagen)" });

  // the one move this week: the biggest rise; else the short month's set-aside. One thing, never two.
  const rises = found.filter((f) => f.kind === "rose").sort((x, y) => y.rank - x.rank);
  const top = rises[0] ?? found.find((f) => f.kind === "short" && f.move) ?? null;
  const order = ["short", "cards", "supply", "rose", "payroll", "swing"];
  const rest = found.filter((f) => f !== top).sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind) || y.rank - x.rank);
  const shows = rest.slice(0, 3);
  const more = rest.slice(3);

  const next = [
    ...(net.length ? [{ what: "Your card rate", needs: `your ${net[0].name} statement` }] : []),
    ...(sp ? [{ what: `What ${cleanName(sp.payee)} charges you for each part`, needs: "a few of their bills" }] : []),
    ...(prices?.length ? [] : [{ what: "Your prices", needs: "the five you tell Hagen" }]),
  ];

  // everything read: the whole statement, in plain words, every row with its line
  const fixed = a.recurring.filter((s) => !s.payroll && !s.financing && !s.usage);
  // a charge that repeats at varying amounts says its range, never one amount as if fixed
  const each = (s) => {
    const c = s.amounts.map((o) => o.cents);
    const lo = Math.min(...c), hi = Math.max(...c);
    return `${lo === hi ? usdc(hi) : `${usdc(lo)} to ${usdc(hi)}`} ${s.every}`;
  };
  const everything = [
    { title: `Bills that repeat (${fixed.length})`, rows: fixed.map((s) => ({ what: cleanName(s.payee), amount: each(s), lines: s.lines })) },
    { title: "Payroll and loans", rows: a.recurring.filter((s) => s.payroll || s.financing).map((s) => ({ what: cleanName(s.payee), amount: each(s), lines: s.lines })) },
    { title: "Where the money went", rows: a.payees.map((p) => ({ what: cleanName(p.payee), amount: usdc(p.cents), lines: p.lines })) },
    { title: "Money in and out, by month", rows: a.byMonth.map((m) => ({ what: monthYear(m.month) + (whole.includes(m.month) ? "" : " (part)"), amount: `${usdc(m.inCents)} in · ${usdc(m.outCents)} out`, lines: [] })) },
    { title: "Kept apart", rows: [{ what: "Moves to your own accounts", amount: usdc(-a.byMonth.reduce((s, m) => s + m.movedCents, 0)), lines: read.rows.filter((r) => r.transfer && !r.cardBill).map((r) => r.line) }] },
  ];

  const snap = {
    v: READING_VERSION, made, owner,
    statement: { file, photo, lines: read.rows.length, first: read.first, last: read.last, from: longDay(read.first), to: longDay(read.last), months: whole.length },
    top, shows, more, next, everything, held,
  };
  return seal(snap);
}

// ------------------------------------------------------------------ guard --
/** The fields wording may change, and every place a finding's sentences sit. */
const WORDABLE = ["title", "body", "ahead", "move", "ask"];
const findings = (snap) => [snap.top, ...snap.shows, ...snap.more].filter(Boolean);

/** Every sentence a snapshot will show, with where it sits. */
export function sentences(snap) {
  const out = [];
  const push = (where, id, t) => { if (t) out.push({ where, id, text: t }); };
  for (const f of findings(snap)) {
    for (const k of WORDABLE) push(`${f.id}.${k}`, f.id, f[k]);
    if (f.worth) push(`${f.id}.worth`, f.id, `${f.worth.text} ${f.worth.note ?? ""}`);
    f.why.forEach((t, i) => push(`${f.id}.why.${i}`, f.id, t));
    f.math.forEach((t, i) => push(`${f.id}.math.${i}`, f.id, t));
  }
  return out;
}

const MONTH_WORD = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
/** A date as a sentence says it: "Apr 5", "April 5, 2026", "October 2026", "May". */
const DATE = new RegExp(`\\b${MONTH_WORD}\\.?(?: \\d{1,2}(?![\\d%.]))?(?:,? \\d{4})?\\b`, "g");
const NUM = /[$−-]?\d[\d,]*(?:\.\d+)?%?/g;
const dates = (t) => (String(t).match(DATE) ?? []).map((d) => d.replace(/[.,]/g, ""));
const undated = (t) => String(t).replace(DATE, " ");
const numbers = (t) => (undated(t).match(NUM) ?? []).map((x) => x.replace(/^[−-]/, "")).filter((x) => /\d/.test(x));
const numberWords = (t) => (String(t).match(NUMBER_WORD) ?? []).map((w) => w.toLowerCase());

/**
 * What the code itself wrote in one finding, fixed when the reading is built: its numbers, number
 * words and dates, and its rows' amounts. Wording on that finding may use these and nothing else; a
 * day number is a date, never a figure. A figure in cents may be said in whole dollars ($56.00 is $56).
 */
function figuresOf(f) {
  const set = new Set(), when = new Set();
  const texts = [...WORDABLE.map((k) => f[k]), f.worth ? `${f.worth.text} ${f.worth.note ?? ""}` : null, ...f.why, ...f.math].filter(Boolean);
  for (const t of texts) { for (const n of numbers(t)) set.add(n); for (const w of numberWords(t)) set.add(w); for (const d of dates(t)) when.add(d); }
  for (const r of f.lines) { set.add(r.amount.replace(/^[−-]/, "")); when.add(r.day); }
  for (const n of [...set]) {
    const m = n.match(/^\$([\d,]+)\.(\d\d)$/);
    if (m) set.add(`$${Math.round(Number(`${m[1].replace(/,/g, "")}.${m[2]}`)).toLocaleString("en-US")}`);
  }
  return { numbers: [...set], dates: [...when] };
}

/** Names the bank printed: never read as words the page bans ("Loss Prevention Inc" is a payee, not a claim). */
const namesOf = (f) => [...new Set(f.lines.map((r) => r.payee))].sort((x, y) => y.length - x.length);

/**
 * The problems with one piece of wording on one finding, or [] when it may be shown: a number, a
 * number word (fractions and "percent" included) or a date that finding's code did not write; a word
 * the page never uses (a claim about who or what read it among them); a season on under 13 months.
 * The guard checks numbers and words, not meaning: Hagen reads every reworded sentence before it goes.
 */
export function checkWords(text, snap, id) {
  const f = findings(snap).find((x) => x.id === id);
  if (!f) return [`no finding "${id}" on this reading`];
  // figures are fixed when the code builds the finding (seal); a finding without them is never trusted
  if (!f.figures?.numbers || !f.figures?.dates) return [`finding "${id}" was not sealed when it was built`];
  const fig = f.figures;
  const okN = new Set(fig.numbers), okD = new Set(fig.dates);
  const problems = [];
  for (const n of numbers(text)) if (!okN.has(n)) problems.push(`"${n}" is not a number this finding computed`);
  for (const w of numberWords(text)) if (!okN.has(w)) problems.push(`"${w}" is not a number this finding computed`);
  for (const d of dates(text)) if (/\d/.test(d) && !okD.has(d)) problems.push(`"${d}" is not a date this finding shows`);
  let plain = String(text);
  for (const n of f.names ?? namesOf(f)) plain = plain.split(n).join(" ");
  const ban = plain.match(BANNED);
  if (ban) problems.push(`"${ban[0]}" is a word the page never uses`);
  if (snap.statement.months < 13 && SEASON.test(plain)) problems.push("a season, on under 13 months of statement");
  return problems;
}

/** Fix each finding's figures and names at build time, so wording laid over it can never widen them. */
export function seal(snap) {
  for (const f of findings(snap)) { f.figures = figuresOf(f); f.names = namesOf(f); }
  return snap;
}

/**
 * Wording from Hagen or a language model, { "<finding id>": { title, body, move, ... } }, laid over the
 * code's own. Each piece is kept only if checkWords passes on its own finding; what was refused comes
 * back with why, and the code's sentence stays. Each kept piece is recorded in `worded` for the black box.
 */
export function applyWords(snap, words, by = "words") {
  const out = structuredClone(snap);
  const refused = [];
  out.worded = [...(snap.worded ?? [])];
  for (const id of Object.keys(words ?? {})) if (!findings(out).some((f) => f.id === id)) refused.push({ id, key: "*", problems: [`no finding "${id}" on this reading`] });
  for (const f of findings(out)) {
    for (const [k, text] of Object.entries(words?.[f.id] ?? {})) {
      if (!WORDABLE.includes(k)) { refused.push({ id: f.id, key: k, problems: ["not a field wording may change"] }); continue; }
      const problems = checkWords(text, out, f.id);
      if (problems.length) refused.push({ id: f.id, key: k, text, problems });
      else { out.worded.push({ id: f.id, key: k, code: f[k] ?? null, text, by }); f[k] = text; }
    }
  }
  return { snap: out, refused };
}

/** JSON with its keys in order, so a fingerprint taken here matches one taken after the database stored it. */
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  return JSON.stringify(v);
}

/** Every problem in a snapshot's own sentences: [] for any snapshot the page may show. */
export function audit(snap) {
  return sentences(snap).flatMap(({ where, id, text }) => checkWords(text, snap, id).map((p) => `${where}: ${p}`));
}

