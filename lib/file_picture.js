/**
 * An export with no invoice numbers is a picture of its days (docs/build/ONTOLOGY.md, "A file with no numbers"). Nothing in it
 * says which line is which, so lines are not set against each other one by one: the owner is asked once, of that kind of file,
 * whether it holds every sale of its days, and what they say is remembered for files laid out alike.
 *
 *   yes     it takes the place of what those days held. A line it has at another figure or on another day stands corrected, one it
 *           hasn't got goes, and what went and what came is said by customer
 *   no      its lines are added, one that is just the same counted once, and of each new sale the one they had that it most likely
 *           is, if any, is asked about with one press (lib/one_sale.js)
 *
 * No line outside the file's own days ever goes. Where one there looks like the same sale on another day, both count until they say.
 * A sale is set beside a sale, not a line beside a line: one customer's lines of one day, the best fit of the whole file first.
 *
 *   swapsOf(had, has) -> { pairs: [[j, i]], gone: [i] }      had: [{ i, who, words, code, day, cents }], the lines those days held that
 *                        the file hasn't got; has: [{ j, ... }], the file's own that weren't there
 *   doubtful(swap, had, has) -> true where a yes remembered from another file would take a line out, or move one a week or more
 *   twiceOf(news, others, { last, known, left, here }) -> [{ who, lines: [[new line, old line]] }]      of each new sale the one they had that it
 *                        most likely is, each used once. last: the last day they had; known(who, day, wasDay): two days they are
 *                        already asked about, or said are one. left(day, who): the file has the sales on both
 *                        sides of where this one stood, and not this one. here(day, who): it has another line of that sale
 *   mayBeOf(news, others, asked) -> the same, quiet: true, for each new sale left: the one it could be, never asked, only named
 *   wholeAsk(whole, kind, again) -> { say, help, from, to }        the question
 *   layoutOf(headings) -> the mark of files laid out alike
 *   wentSaid(went) -> a sentence, "" where there is nothing to say
 * Pure.
 */
import { norm } from "./importer.js";
import { daysApart } from "./number_said.js";

/** Two sales of one customer farther apart than this are two sales. */
const APART = 31;
/** A remembered yes that would move a line this many days is asked again: a weekly order is as likely the next one. */
const WEEK = 7;
/** Some of the same items again this soon: more likely the same sale than the next one. */
const SOON = 2;
/** The same item again within this many days, at any figure: the next order as likely, so asked about only in a file that has a likelier pair. */
const MAYBE = 13;
/** Named quietly up to this many days apart, and this many times the size. */
const QUIET = 31, QUIET_TIMES = 20;
const NAMED = 3;
/** Where one line is more than this many times the other, it is not the other put right: $1.35 and $127.35 are two sales. */
const TIMES = 12;
/** This share of a file's new sales, or one of them, may be dated among days they had already in a file that goes on from there. */
const FEW = 0.34;
const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const off = (a, b) => daysApart(a.day, b.day);
const alike = (a, b) => (a.words && a.words === b.words) || (a.code && a.code === b.code);
const signed = (a, b) => (a.cents < 0) === (b.cents < 0);

const near = (a, b, times = TIMES) => (a < 0) === (b < 0) && Math.max(Math.abs(a), Math.abs(b)) <= times * Math.min(Math.abs(a), Math.abs(b));
/** May one line be the other put right? */
export const couldBe = (a, b) => alike(a, b) && near(a.cents, b.cents);
const sum = (xs) => xs.reduce((t, x) => t + x.cents, 0);
/** One customer's lines of one day, told apart by the day they were paid: a sale is paid as a whole. */
const sales = (xs) => [...Map.groupBy(xs, (x) => `${x.who}|${x.day}|${x.paid ?? ""}`).values()];

/** A line put right keeps its count or its price: the one that kept neither is the less likely of two. */
const kept = (x, o) => x.qty > 0 && o.qty > 0 && (x.qty === o.qty || Math.abs(x.cents / x.qty - o.cents / o.qty) < 1);
/** The lines of two sales that are the same item: those at the same figure first, then the nearest in size. */
function matched(now, was, here, times = TIMES) {
  const all = [], js = new Set(), is = new Set(), lines = []; let just = 0, paid = false;
  // of a sale whose other lines the file has just as they were, a line of the same item is that line, whatever it became
  const rest = here && off(now[0], was[0]) === 0;
  now.forEach((x, j) => was.forEach((o, i) => { if ((alike(x, o) && near(x.cents, o.cents, times)) || (rest && alike(x, o) && signed(x, o))) all.push([j, i, Math.abs(x.cents - o.cents), x.paid && x.paid === o.paid ? 0 : 1, kept(x, o) ? 0 : 1]); }));
  all.sort((a, b) => Number(a[2] > 0) - Number(b[2] > 0) || a[4] - b[4] || a[2] - b[2] || a[3] - b[3] || a[0] - b[0] || a[1] - b[1]);
  for (const [j, i, by, un] of all) if (!js.has(j) && !is.has(i)) { js.add(j); is.add(i); lines.push([now[j], was[i]]); if (!by) just += 1; if (!un) paid = true; }
  return { lines, just, paid };
}
/** The same count at another price, off the usual one: an order that comes again has the usual price, and another count. */
const each = (x) => x.cents / x.qty, close = (a, b, by) => Math.abs(a - b) <= Math.abs(b) * by;
const repriced = (usual) => ([x, o]) => { const u = usual(o); return x.qty > 1 && x.qty === o.qty && x.cents !== o.cents && close(x.cents, o.cents, 0.3) && (u == null || (close(each(o), u, 0.01) && !close(each(x), u, 0.01))); };
/** What an item is mostly sold at, of three sales or more. */
function usualOf(xs) {
  const by = Map.groupBy(xs.filter((x) => x.qty > 0 && x.cents > 0), (x) => x.code || x.words), known = new Map();
  return (o) => { const k = o.code || o.words; if (!known.has(k)) { const ps = (by.get(k) ?? []).map(each).sort((a, b) => a - b); known.set(k, ps.length > 2 ? ps[ps.length >> 1] : null); } return known.get(k); };
}
/** The days it took to be paid. */
const lasted = (x) => (x.paid ? daysApart(x.day, x.paid) : 0);
/** Paid before the day it is dated: its day was moved, and the other's is no later than the payment. */
const early = (xs, day) => xs.some((x) => x.paid && x.paid < x.day && day <= x.paid);
/**
 * How likely a new sale is one they had, 0 where it isn't. A regular buys the same things every week, so one item in common says
 * little: it takes the same day, the same day paid, the same figures, every item the same, or a day that was covered already.
 */
function fit(now, was, { lines, just, paid }, { amid, known, left, here, usual }) {
  const same = lines.length, days = off(now[0], was[0]), most = Math.max(now.length, was.length), all = same === most;
  if (!same || days > APART || !(here && days === 0) && !near(sum(lines.map(([x]) => x)), sum(lines.map(([, o]) => o)))) return 0;
  if (days === 0) return 100 + just * 10 + same;
  const less = days / 100;
  if (known) return 95 - less;
  if (paid) return 90 + same - less;
  if (early(now, was[0].day) || early(was, now[0].day)) return 85 + same - less;
  if (just >= 3 || (just === 2 && Math.min(now.length, was.length) <= 3)) return 80 + just - less;
  if (all && same > 1 && just && days <= 20) return 70 + same - less;
  if (all && same > 1 && days < WEEK) return 60 + same - less;
  if (lines.some(repriced(usual))) return 55 + same - less;
  if (all && days < WEEK && lasted(now[0]) > 0 && lasted(now[0]) === lasted(was[0])) return 52 + same - less;
  if (all && amid && days <= 20) return 50 + just - less;
  if (left) return 40 + (4 * same) / most - less;
  if (same > 1 && same === Math.min(now.length, was.length) && days <= SOON) return 30 + just - less;
  if (all && days <= (just ? WEEK - 1 : SOON) && now[0].cents > 0) return 20 + just - less;
  return all && days <= MAYBE && now[0].cents > 0 ? 1 - (days + 1) / 100 : 0;
}
function likeliest(news, others, { last = "", known = null, left = null, here = null } = {}) {
  const by = Map.groupBy(sales(others), (g) => g[0].who), mine = sales(news), usual = usualOf(others), all = [];
  const few = mine.filter((g) => g[0].day <= last).length <= Math.max(1, mine.length * FEW);
  mine.forEach((now, n) => (by.get(now[0].who) ?? []).forEach((was) => {
    const has = here?.(was[0].day, was[0].who), m = matched(now, was, has), score = fit(now, was, m, { amid: few && now[0].day <= last, known: known?.(now[0].who, now[0].day, was[0].day), left: left?.(was[0].day, was[0].who), here: has, usual });
    if (score) all.push({ n, now, was, score, lines: m.lines });
  }));
  all.sort((a, b) => b.score - a.score || a.n - b.n || (a.was[0].day < b.was[0].day ? 1 : -1));
  const used = new Set(), sure = all[0]?.score >= 1;
  return all.filter((p) => (sure || p.score >= 1) && !used.has(p.now) && !used.has(p.was) && used.add(p.now).add(p.was)).map((p) => ({ who: p.now[0].who, lines: p.lines, score: p.score }));
}
export const twiceOf = likeliest;

/** Paid once each: a sale that was paid is not one that isn't yet, nor one paid another day, unless both took as long. */
export const twoPaid = (now, was, pays) => Boolean(was.paid) && (now.paid ? now.paid !== was.paid && lasted(now) !== lasted(was) : pays);
/**
 * And of each new sale with no likely one, the one it could be all the same: the same customer and every item the same, within a month. It is as
 * likely the next order, so it is never asked, only named on that customer's page. asked: the pairs twiceOf found.
 */
export function mayBeOf(news, others, asked, pays = false) {
  const taken = new Set(asked.flatMap((p) => p.lines.flat())), by = Map.groupBy(sales(others), (g) => g[0].who), out = [], had = new Set();
  const all = sales(news).filter((g) => !g.some((x) => taken.has(x))).flatMap((now) => (by.get(now[0].who) ?? []).filter((was) => off(now[0], was[0]) <= QUIET && !was.some((x) => taken.has(x)) && !twoPaid(now[0], was[0], pays)).flatMap((was) => {
    const { lines, just } = matched(now, was, false, QUIET_TIMES);
    const whole = lines.length === Math.max(now.length, was.length);
    return whole ? [{ now, was, lines, just, days: off(now[0], was[0]) }] : [];
  })).sort((a, b) => b.just - a.just || a.days - b.days);
  for (const p of all) if (!had.has(p.now) && !had.has(p.was)) { had.add(p.now).add(p.was); out.push({ who: p.now[0].who, lines: p.lines, quiet: true }); }
  return out;
}

export function swapsOf(had, has) {
  const js = new Set(), is = new Set(), pairs = [], take = (x, o) => { js.add(x.j); is.add(o.i); pairs.push([x.j, o.i]); };
  // the same sale first, whole; then what is left, line by line: the same figure before the same item, and the nearest day of each
  for (const p of likeliest(has, had)) for (const [x, o] of p.lines) take(x, o);
  const by = Map.groupBy(had, (x) => x.who), all = [];
  for (const x of has) for (const o of by.get(x.who) ?? []) if (alike(x, o) && signed(x, o)) all.push([x, o, off(x, o), Math.abs(x.cents - o.cents)]);
  all.sort((a, b) => Number(a[3] > 0) - Number(b[3] > 0) || a[2] - b[2] || a[3] - b[3] || a[0].j - b[0].j || a[1].i - b[1].i);
  for (const [x, o] of all) if (!js.has(x.j) && !is.has(o.i)) take(x, o);
  return { pairs, gone: had.filter((o) => !is.has(o.i)).map((o) => o.i) };
}
export const doubtful = ({ pairs, gone }, had, has) => gone.length > 0 || pairs.some(([j, i]) => off(has[j], had[i]) >= WEEK);

export const layoutOf = (headings) => [...new Set((headings ?? []).map(([, h]) => norm(h)).filter(Boolean))].sort().join("|").slice(0, 400);
export function wholeAsk({ from, to, lines }, kind) {
  const one = kind === "bills" ? "bill" : "sale", span = from === to ? `on ${dayOf(from)}` : `from ${dayOf(from)} to ${dayOf(to)}`;
  return { from, to, say: `Does this file hold every ${one} ${span}? It has no ${kind === "bills" ? "bill" : "invoice"} numbers, and ${lines === 1 ? "a line" : `${lines.toLocaleString("en-US")} lines`} you sent before for those days ${lines === 1 ? "is" : "are"} not in it. If it does, it takes the place of what you sent for those days. If it doesn't, its lines are added to them. Nothing is kept yet. I'll remember your answer for files like this one.`,
    help: `If it doesn't, the surest way is to export every ${one} for those days and drop that file in instead: it takes their place. Or turn on the ${kind === "bills" ? "bill" : "invoice"} number column in your export, and I can tell each ${one} apart.` };
}

const listed = (xs, say) => `${xs.slice(0, NAMED).map(say).join("; ")}${xs.length > NAMED ? `; and ${(xs.length - NAMED).toLocaleString("en-US")} more, listed on the file's page` : ""}`;
export const wentSaid = (went) => (went?.length ? `Not in this file, so out of your totals: ${listed(went, (x) => `${x.who}, ${x.what}, ${usd(x.cents)} on ${dayOf(x.day)}`)}.` : "");
