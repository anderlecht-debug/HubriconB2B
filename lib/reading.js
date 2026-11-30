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
  "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety", "dozen", "hundred", "thousand", "million", "half", "twice", "double", "triple"];
const NUMBER_WORD = new RegExp(`\\b(?:${NUMBER_WORDS.join("|")})\\b`, "gi");
/** Words the copy rules keep off his page (council/schwartz.md, "Words that never appear"). */
export const BANNED = /\b(?:lost|loss|losses|profit|profits|margin|overcharged|hidden fees?|wasted?|bleeding|danger|trouble|mistakes?|should have|scam|without telling you|paying too much|industry average|most contractors|guarantee[ds]?|AI|artificial intelligence|model|algorithm|generated|Claude|LLM)\b/i;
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

/** One statement line as his page shows it: the bank's words, long numbers masked. */
function rowOf(r, mark = null) {
  return { line: r.line, date: r.date, day: shortDay(r.date), payee: r.payee, words: maskDigits(r.description), cents: r.cents, amount: usdc(r.cents), ...(mark ? { mark } : {}) };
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
    found.push({
      id: `rose-${r.key.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, kind: "rose", rank: yearCents,
      rule: ROSE_RULE, shown: "The same amount came at least twice, then a higher amount came and held at least twice; the yearly rise is at least $60.",
      title: `${r.payee} went from ${usd(r.fromCents)} to ${usd(r.toCents)} ${per(r.every)} in ${monthName(r.since.slice(0, 7))}.`,
      worth: { cents: yearCents, text: `${usd(yearCents)} a year`, note: "if it stays there" },
      move: `Call ${r.payee}. Ask what changed: the price, or what the bill covers. If it's the price, ask to go back to ${usd(r.fromCents)}, then get one other quote.`,
      why: [
        `Your statement shows ${usd(r.fromCents)} to ${r.payee} on ${andList(before)}.`,
        `Then ${usd(r.toCents)} on ${andList(after)}.`,
        "Nothing on the line says why. Asking costs one phone call.",
        `Your next statement checks it: ${usd(r.fromCents)} or less means the move landed. If it's still ${usd(r.toCents)}, it missed, and that stays on your record too.`,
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
        causes.push(`three ${payroll.payee} paydays`);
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
        causes.push(`your biggest month at ${p.payee} (${usd(that)})`);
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
      next = [...counts.entries()].find(([ym, k]) => k === 3 && `${ym}-01` > made.slice(0, 8) + "00" && ym >= made.slice(0, 7))?.[0] ?? null;
    }
    found.push({
      id: "short-month", kind: "short", rank: -short.netCents,
      rule: "A whole month where money out (his own moves to savings left out) beat money in by $500 or more and by 5% of that month's deposits; the worst one.",
      shown: `${monthYear(short.month)}: ${usdc(short.inCents)} in, ${usdc(short.outCents)} out.`,
      title: `${monthName(short.month)} came up ${usd(-short.netCents)} short.`,
      worth: null,
      body: causes.length ? `${monthName(short.month)} had ${andList(causes)}.` : `In ${monthName(short.month)}, more went out than came in.`,
      ahead: next && extra ? `The next month with three paydays is ${monthYear(next)}, if ${extra.payee} keeps paying every 2 weeks. That's ${usd(extra.lastCents)} more going out than in a two-payday month.` : null,
      move: next && extra ? `Put ${usd(extra.lastCents)} aside before ${monthName(next)}.` : null,
      why: [
        `${monthName(short.month)}: ${usd(short.inCents)} came in and ${usd(short.outCents)} went out.`,
        ...(a.byMonth.find((m) => m.month === short.month)?.movedCents ? ["Money you moved to your own savings is left out: it's still yours."] : []),
        ...(next ? ["The paydays ahead are counted from your own payday dates. Expected, not a bill."] : []),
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
      rule: "Deposits from Square, Stripe or PayPal, which pay out after taking their fee (lib/bank.js PAYS_OUT_NET).",
      shown: `${usdc(cents)} of ${usdc(inCents)} came in through ${andList(names)}.`,
      title: `${of100 >= 50 ? "Most of your money" : "Part of your money"} comes in by card.`,
      worth: null,
      body: `${usd(cents)} came in through ${andList(names)}: ${usd(of100 * 100)} of every ${usd(10000)}. ${names.length === 1 ? `${names[0]} pays out after taking its fee from each payment, so that fee is on its own statement.` : `They pay out after taking their fee from each payment, so that fee is on their own statements.`}`,
      ask: `Text Hagen your ${names[0]} statement`,
      why: ["Your bank gets what's left after the fee. The fee itself is a line on the processor's statement, and that's where your card rate is."],
      lines: rowsOf(net.flatMap((p) => p.inLines)),
      math: [`${net.map((p) => `${p.name} ${usdc(p.inCents)}`).join(" + ")} = ${usdc(cents)}.`,
        `${usdc(cents)} ÷ ${usdc(inCents)} money in = ${(100 * cents / inCents).toFixed(1)}%.`],
    });
  } else held.push({ kind: "cards", what: "card deposits", why: "no deposits from Square, Stripe or PayPal" });

  // 4. The supply house: of every $100 in, how much went there; with his prices, the same in his own jobs.
  const sp = supplyPayees[0];
  const spRows = sp ? read.rows.filter((r) => r.key === sp.key && r.cents < 0) : [];
  if (sp && spRows.length >= 3 && sp.cents >= 0.05 * inCents) {
    const of100 = Math.round((100 * sp.cents) / inCents);
    const perMonth = sp.cents / read.months;
    const job = prices?.slice().sort((x, y) => y.cents - x.cents).find((j) => j.cents > 0 && perMonth >= j.cents);
    found.push({
      id: "supply-house", kind: "supply", rank: sp.cents,
      rule: "A supply house (by name, or named by the owner) with 3 purchases or more and 5% of money in or more.",
      shown: `${spRows.length} purchases, ${usdc(sp.cents)}, against ${usdc(inCents)} in.`,
      title: `Of every ${usd(10000)} that came in, ${usd(of100 * 100)} went to ${sp.payee}.`,
      worth: null,
      body: `${usd(sp.cents)} over ${spRows.length} purchases.${job ? ` That's about the price of ${say(Math.floor(perMonth / job.cents))} ${job.name.toLowerCase()}s every month.` : ""}`,
      why: ["This is your biggest bill after payroll that changes with the work. When it climbs and your prices don't, you keep less of each job.",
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
      title: `Of every ${usd(10000)} that came in, ${usd(of100 * 100)} went to payroll through ${payroll.payee}.`,
      worth: null,
      body: fixed ? `${usd(payroll.lastCents)} ${payroll.every}.` : `${payroll.count} payments ${payroll.every}.`,
      why: ["It's the same in a slow month as a busy one. That's why a slow month bites."],
      lines: rowsOf(payroll.lines),
      math: [`${usdc(paid)} ÷ ${usdc(inCents)} money in = ${(100 * paid / inCents).toFixed(1)}%.`],
    });
  } else held.push({ kind: "payroll", what: "payroll share", why: "no payroll paid 3 times over 2 whole months" });

  // 6. The swing between whole months: best against slowest. Never a season under 13 months.
  if (months.length >= 3) {
    const best = months.reduce((x, y) => (y.inCents > x.inCents ? y : x));
    const slow = months.reduce((x, y) => (y.inCents < x.inCents ? y : x));
    const avg = months.reduce((s, m) => s + m.inCents, 0) / months.length;
    const gap = Math.round(best.inCents / 100) * 100 - Math.round(slow.inCents / 100) * 100;
    if (best.inCents - slow.inCents >= 0.2 * avg) {
      found.push({
        id: "swing", kind: "swing", rank: best.inCents - slow.inCents,
        rule: "3 whole months or more, and the best month's deposits beat the slowest by 20% of an average month or more.",
        shown: `${monthYear(best.month)} ${usdc(best.inCents)}; ${monthYear(slow.month)} ${usdc(slow.inCents)}.`,
        title: `Your best month brought in ${usd(gap)} more than your slowest.`,
        worth: null,
        body: `${monthName(best.month)}: ${usd(best.inCents)}. ${monthName(slow.month)}: ${usd(slow.inCents)}.`,
        why: ["Your bills don't swing like that. The months in between are where the cushion goes."],
        lines: [],
        math: [`${usd(best.inCents)} − ${usd(slow.inCents)} = ${usd(gap)}.`],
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
    ...(sp ? [{ what: `What ${sp.payee} charges you for each part`, needs: "a few of their bills" }] : []),
    ...(prices?.length ? [] : [{ what: "Your prices", needs: "the five you tell Hagen" }]),
  ];

  // everything read: the whole statement, in plain words, every row with its line
  const fixed = a.recurring.filter((s) => !s.payroll && !s.financing && !s.usage);
  const everything = [
    { title: `Fixed bills (${fixed.length})`, rows: fixed.map((s) => ({ what: s.payee, amount: `${usdc(s.lastCents)} ${s.every}`, lines: s.lines })) },
    { title: "Payroll and loans", rows: a.recurring.filter((s) => s.payroll || s.financing).map((s) => ({ what: s.payee, amount: `${usdc(s.lastCents)} ${s.every}`, lines: s.lines })) },
    { title: "Where the money went", rows: a.payees.map((p) => ({ what: p.payee, amount: usdc(p.cents), lines: p.lines })) },
    { title: "Money in and out, by month", rows: a.byMonth.map((m) => ({ what: monthYear(m.month) + (whole.includes(m.month) ? "" : " (part)"), amount: `${usdc(m.inCents)} in · ${usdc(m.outCents)} out`, lines: [] })) },
    { title: "Kept apart", rows: [{ what: "Moves to your own accounts", amount: usdc(-a.byMonth.reduce((s, m) => s + m.movedCents, 0)), lines: read.rows.filter((r) => r.transfer && !r.cardBill).map((r) => r.line) }] },
  ];

  const snap = {
    v: READING_VERSION, made, owner,
    statement: { file, photo, lines: read.rows.length, first: read.first, last: read.last, from: longDay(read.first), to: longDay(read.last), months: whole.length },
    top, shows, more, next, everything, held,
  };
  snap.figures = [...allowed(snap)];
  return snap;
}

// ------------------------------------------------------------------ guard --
/** Every sentence a snapshot will show, with where it sits. */
export function sentences(snap) {
  const out = [];
  const push = (where, t) => { if (t) out.push({ where, text: t }); };
  for (const f of [snap.top, ...snap.shows, ...snap.more].filter(Boolean)) {
    for (const k of ["title", "body", "ahead", "move", "ask"]) push(`${f.id}.${k}`, f[k]);
    if (f.worth) push(`${f.id}.worth`, `${f.worth.text} ${f.worth.note ?? ""}`);
    f.why.forEach((t, i) => push(`${f.id}.why.${i}`, t));
    f.math.forEach((t, i) => push(`${f.id}.math.${i}`, t));
  }
  return out;
}

const NUM = /[$−-]?\d[\d,]*(?:\.\d+)?%?/g;
const numbers = (t) => (String(t).match(NUM) ?? []).map((x) => x.replace(/^[−-]/, ""));
const numberWords = (t) => (String(t).match(NUMBER_WORD) ?? []).map((w) => w.toLowerCase());

/** The numbers and number words the code itself wrote: all any wording may use. */
function allowed(snap) {
  const set = new Set();
  for (const { text } of sentences(snap)) { for (const n of numbers(text)) set.add(n); for (const w of numberWords(text)) set.add(w); }
  for (const f of [snap.top, ...snap.shows, ...snap.more].filter(Boolean)) for (const r of f.lines) { set.add(r.amount.replace(/^[−-]/, "")); for (const n of numbers(r.day)) set.add(n); }
  // a figure in cents may be said in whole dollars ($56.00 is $56; $8,547.28 is $8,547): the same figure, rounded
  for (const n of [...set]) {
    const m = n.match(/^\$([\d,]+)\.(\d\d)$/);
    if (m) set.add(`$${Math.round(Number(`${m[1].replace(/,/g, "")}.${m[2]}`)).toLocaleString("en-US")}`);
  }
  return set;
}

/**
 * The problems with one piece of wording, or [] when it may be shown: a number or a number word the
 * code did not write, a banned word, or a season said on under 13 months.
 */
export function checkWords(text, snap) {
  const ok = new Set(snap.figures);
  const problems = [];
  for (const n of numbers(text)) if (!ok.has(n)) problems.push(`"${n}" is not a number the reading computed`);
  for (const w of numberWords(text)) if (!ok.has(w)) problems.push(`"${w}" is not a number the reading computed`);
  const ban = String(text).match(BANNED);
  if (ban) problems.push(`"${ban[0]}" is a word the page never uses`);
  if (snap.statement.months < 13 && SEASON.test(text)) problems.push("a season, on under 13 months of statement");
  return problems;
}

/**
 * Wording from Hagen or a language model, { "<finding id>": { title, body, move, ... } }, laid over the
 * code's own. Each piece is kept only if checkWords passes; what was refused comes back with why, and
 * the code's sentence stays. Each kept piece is recorded in `worded` for the black box.
 */
export function applyWords(snap, words, by = "words") {
  const out = structuredClone(snap);
  const refused = [];
  out.worded = [...(snap.worded ?? [])];
  for (const f of [out.top, ...out.shows, ...out.more].filter(Boolean)) {
    for (const [k, text] of Object.entries(words?.[f.id] ?? {})) {
      if (!["title", "body", "ahead", "move", "ask"].includes(k)) { refused.push({ id: f.id, key: k, problems: ["not a field wording may change"] }); continue; }
      const problems = checkWords(text, snap);
      if (problems.length) refused.push({ id: f.id, key: k, text, problems });
      else { out.worded.push({ id: f.id, key: k, code: f[k] ?? null, text, by }); f[k] = text; }
    }
  }
  return { snap: out, refused };
}

/** Every problem in a snapshot's own sentences: [] for any snapshot the page may show. */
export function audit(snap) {
  return sentences(snap).flatMap(({ where, text }) => checkWords(text, snap).map((p) => `${where}: ${p}`));
}
