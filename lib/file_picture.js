/**
 * An export with no invoice numbers is a picture of its days (docs/build/ONTOLOGY.md, "A file with no numbers"). Nothing in it
 * says which line is which, so lines are not set against each other one by one: the owner is asked once, of that kind of file,
 * whether it holds every sale of its days, and what they say is remembered for files laid out alike.
 *
 *   yes     it takes the place of what those days held. A line it has at another figure or on another day stands corrected, one it
 *           hasn't got goes, and what went and what came is said by customer
 *   no      its lines are added, one that is just the same counted once, and those that may be counted twice are said by name
 *
 * No line outside the file's own days ever goes. Where one there looks like the same sale on another day, both count and it is said.
 *
 *   swapsOf(had, has) -> { pairs: [[j, i]], gone: [i] }      had: [{ i, who, words, code, day, cents }], the lines those days held that
 *                        the file hasn't got; has: [{ j, ... }], the file's own that weren't there
 *   doubtful(gone, days, held) -> true where a yes remembered from another file would take out more than a correction does
 *   twiceOf(news, others) -> [{ who, now: [line], was: [line] }]      new lines and ones already here that may be one sale
 *   wholeAsk(whole, kind, again) -> { say, from, to }        the question
 *   layoutOf(headings) -> the mark of files laid out alike
 *   wentSaid(went), twiceSaid(twice) -> a sentence each, "" where there is nothing to say
 * Pure.
 */
import { norm } from "./importer.js";
import { daysApart } from "./number_said.js";

/** Two sales of one customer farther apart than this are two sales. */
const APART = 31;
/** A remembered yes that would take out this share of what those days held, or this many lines, is asked again. */
const SHARE = 0.25, FEW = 2;
const NAMED = 3;
/** Of how many earlier days one new one may be the same sale, at most, they are all named. */
const OF = 6;
const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const off = (a, b) => daysApart(a.day, b.day);
const alike = (a, b) => (a.words && a.words === b.words) || (a.code && a.code === b.code);
const signed = (a, b) => (a.cents < 0) === (b.cents < 0);

export function swapsOf(had, has) {
  const by = Map.groupBy(had, (x) => x.who), all = [];
  for (const x of has) for (const o of by.get(x.who) ?? []) if (alike(x, o) && signed(x, o)) all.push([x, o, off(x, o), Math.abs(x.cents - o.cents)]);
  all.sort((a, b) => a[2] - b[2] || a[3] - b[3] || a[0].j - b[0].j || a[1].i - b[1].i);
  const js = new Set(), is = new Set(), pairs = [];
  for (const [x, o] of all) if (!js.has(x.j) && !is.has(o.i)) { js.add(x.j); is.add(o.i); pairs.push([x.j, o.i]); }
  return { pairs, gone: had.filter((o) => !is.has(o.i)).map((o) => o.i) };
}
export const doubtful = (gone, [from, to], held) => gone.length > Math.max(FEW, held * SHARE) || gone.some((o) => o.day === from || o.day === to);

const groups = (xs) => Map.groupBy(xs, (x) => `${x.who}|${x.day}`);
/** How many lines two days of one customer share: of the same item, and of those how many at the same figure. */
function shared(a, b) {
  const left = [...b]; let same = 0, just = 0;
  for (const x of [...a].sort((p, q) => p.cents - q.cents)) {
    let k = left.findIndex((o) => alike(x, o) && o.cents === x.cents);
    if (k >= 0) just += 1; else k = left.findIndex((o) => alike(x, o) && signed(x, o));
    if (k >= 0) { left.splice(k, 1); same += 1; }
  }
  return { same, just };
}
/** Paid on the same day: the likeliest of them to be the same sale. */
const paidAlike = (a, b) => Number(a.some((x) => x.paid && b.some((o) => o.paid === x.paid)));
export function twiceOf(news, others) {
  const by = Map.groupBy([...groups(others).values()], (g) => g[0].who), out = [];
  for (const now of groups(news).values()) {
    const near = (by.get(now[0].who) ?? []).map((was) => ({ was, off: off(now[0], was[0]), ...shared(now, was) }))
      .filter((g) => g.off <= APART && g.same && (g.off === 0 || Math.min(now.length, g.was.length) === 1 || (g.same > 1 && g.just)))
      .sort((a, b) => paidAlike(now, b.was) - paidAlike(now, a.was) || b.same - a.same || a.off - b.off).slice(0, OF);
    for (const g of near) out.push({ who: now[0].who, now, was: g.was });
  }
  return out;
}

export const layoutOf = (headings) => [...new Set((headings ?? []).map(([, h]) => norm(h)).filter(Boolean))].sort().join("|").slice(0, 400);
export function wholeAsk({ from, to, lines }, kind) {
  const one = kind === "bills" ? "bill" : "sale", span = from === to ? `on ${dayOf(from)}` : `from ${dayOf(from)} to ${dayOf(to)}`;
  return { from, to, say: `Does this file hold every ${one} ${span}? It has no ${kind === "bills" ? "bill" : "invoice"} numbers, and ${lines === 1 ? "a line" : `${lines.toLocaleString("en-US")} lines`} you sent before for those days ${lines === 1 ? "is" : "are"} not in it. If it does, it takes the place of what you sent for those days. If it doesn't, its lines are added to them. Nothing is kept yet. I'll remember your answer for files like this one.` };
}

const total = (xs) => usd(xs.reduce((t, x) => t + x.cents, 0));
const listed = (xs, say) => `${xs.slice(0, NAMED).map(say).join("; ")}${xs.length > NAMED ? `; and ${(xs.length - NAMED).toLocaleString("en-US")} more, listed on the file's page` : ""}`;
export const wentSaid = (went) => (went?.length ? `Not in this file, so out of your totals: ${listed(went, (x) => `${x.who}, ${x.what}, ${usd(x.cents)} on ${dayOf(x.day)}`)}.` : "");
export const twiceSaid = (twice) => (twice?.length ? `Your total may be too high. These may be one sale, and both count: ${listed(twice, (x) => `${x.who}, ${total(x.was)} on ${dayOf(x.was[0].day)} and ${total(x.now)} on ${dayOf(x.now[0].day)}`)}.` : "");
