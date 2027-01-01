/**
 * How often a customer orders and where they stand, worked out once (docs/build/ONTOLOGY.md, "How often somebody orders"). Every
 * screen, the search, the lists and the connector read it from here, so no two can say it differently (scripts/trial/agree.mjs).
 *
 *   rhythmsOf(orders, asOf) -> Map(name -> { usual, longest, mid, lately, since, past, pct, quiet, stands, back })
 *     orders: Map(name -> orders, oldest first), as lib/orders.js gives them; asOf: the files' last day. An order that isn't in the
 *             files can't be known to have come or not, so a silence is counted to that day and never to today.
 *     usual   the middle of its last 8 gaps between days it ordered on, in whole days; null under 4 such days, which is too few to
 *             say, and null when those gaps are not steady (steady(), below): gaps of 37, 77, 1, 10 and 26 days have a middle and
 *             no habit, so no screen may say "about every N days" of them. Two invoices on one day are one day it ordered, so a
 *             shop that splits its invoices never reads as every 0 days
 *     longest the longest it went between orders before now, in days; null under 4 such days. It is what is said, and held to,
 *             where there is no usual. lately: it once went longer than this silence, long ago, so longest is of its last 8 gaps
 *     mid     the middle gap, steady or not: for a sum that needs a pace, and never said
 *     since   days from its last order to asOf; past: how many of those are over its usual, or over its longest where it has none
 *     pct     how often a gap of its runs as long as this silence, on its own rhythm
 *     quiet   over a week past its usual (past its longest, where it has none), and longer than all but 1 in 20 of
 *             its gaps run
 *     stands  "new" (too few orders to say), "on time", "unsteady" (not quiet, and no usual to be on time by), "late" (quiet), "stopped" (quiet for three times its middle gap, 60 days or more, and longer
 *             than ever before) or "back" (on time, and ordering again after a real break that ended in the last 60 days)
 *     back    { last, on }: the last order before that break and the first after it, or null
 *
 * Which reading is the truer was measured on the invented companies (scripts/trial/rhythm_bench.mjs), and the doc gives the figures.
 * Pure: no clock, no storage, no network.
 */
export const LAST = 8, SPREAD = 12, LEAST = 4, PAST = 7, RARE = 5;
/**
 * Steady: of the last 12 gaps, with the farthest from the middle left out (1 in 6), the rest spread no more than `sd` on a log scale; or
 * the last 8 do so far closer (`close`), for one who changed their pace and has kept the new one since.
 */
export const STEADY = { sd: 0.4, spare: 6, close: 0.25 };
export const STOPPED = { times: 3, days: 60 }, BREAK = { times: 2.5, days: 30, within: 60 };

/** Where they stand, as every screen says it. */
export const STANDS = { new: null, "on time": "On time", unsteady: "No steady pace", late: "Gone quiet", stopped: "Stopped ordering", back: "Came back" };
/** One whose invoices went quiet while the shop's own sheet has an order of theirs open (lib/still_open.js). */
export const ON_ORDER = "Has an open order";

const DAY = 86400000, no = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : null; };
/** The normal curve's tail beyond z (Abramowitz and Stegun 7.1.26, to about 1e-7). */
const tail = (z) => { const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), e = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-(z * z) / 2); return z >= 0 ? e / 2 : 1 - e / 2; };
/** Each gap on a log scale: one twice its usual is as far whether the usual is a week or a quarter. */
const logs = (gaps) => gaps.slice(-SPREAD).map((g) => Math.log(Math.max(1, g)));
const spread = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
/**
 * How often its gaps run as long as this one, in percent: its log gaps' mean, and a spread drawn toward every customer's
 * (as if 4 more gaps had the pooled spread), since a few gaps say little of their own.
 */
function rarity(gaps, days, pooled) {
  const xs = logs(gaps);
  if (xs.length < LEAST - 1) return null;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length, v = xs.reduce((a, b) => a + (b - m) ** 2, 0), k = 4;
  const sd = Math.max(0.05, Math.sqrt((v + k * pooled * pooled) / (xs.length - 1 + k)));
  return Math.round(tail((Math.log(Math.max(1, days)) - m) / sd) * 1000) / 10;
}
/** How far these gaps spread on a log scale, once 1 in 6 of them, the farthest from the middle, is left out. */
function evenly(gaps) {
  const xs = gaps.map((g) => Math.log(Math.max(1, g))), m = median(xs);
  return spread(xs.sort((a, b) => Math.abs(a - m) - Math.abs(b - m)).slice(0, xs.length - Math.floor(xs.length / STEADY.spare)));
}
/**
 * Are these gaps steady enough to say "about every N days"? One missed week, one holiday or the first slow weeks of a customer drifting
 * away doesn't cost them the habit they kept. The line was measured, not chosen by feel (the last lines scripts/trial/rhythm_bench.mjs prints).
 */
export const steady = (gaps, last = SPREAD, sd = STEADY.sd) => gaps.length >= LEAST - 1 && (evenly(gaps.slice(-last)) <= sd || (last === SPREAD && evenly(gaps.slice(-LAST)) <= Math.min(sd, STEADY.close)));
/**
 * What may be said of these gaps and a silence after them, in whole days: the middle of the last 8 where they are steady (else null),
 * and the longest it went before. One who went longer than this silence once, further back than its last 8 gaps, is held to the
 * longest of those 8, and `lately` says so.
 */
export function habitOf(gaps, days = 0) {
  if (gaps.length < LEAST - 1) return { mid: null, usual: null, longest: null, lately: false };
  const most = (xs) => xs.reduce((m, g) => Math.max(m, g), 0), mid = Math.round(median(gaps.slice(-LAST))), usual = steady(gaps) ? mid : null, ever = most(gaps), of = most(gaps.slice(-LAST));
  const lately = usual == null && days > of && days <= ever;
  return { mid, usual, longest: lately ? of : ever, lately };
}
/** How the longest is said, wherever it is: "the longest they had gone before was 77 days". `lately`: only of their last 9 orders. */
export const longestSaid = (lately) => (lately ? `the longest between their last ${LAST + 1} orders` : "the longest they had gone before");
/** Of one item, whose gaps are all read (a year of them at most): the same, from its first two gaps, which must lie twice as close. */
export function itemHabit(gaps) {
  const mid = gaps.length > 1 ? Math.max(1, Math.round(median(gaps))) : null;
  return { mid, usual: mid != null && (gaps.length > 2 ? steady(gaps, gaps.length) : evenly(gaps) <= STEADY.sd / 2) ? mid : null, longest: mid == null ? null : Math.max(...gaps) };
}
/** What a sentence of ours says of a habit, read back: the days in "about every 7 days", or in "the longest ... before was 77 days". */
export function habitIn(says) {
  const every = /every (\d+(?:\.\d+)?) days?/.exec(String(says)), longest = every ? null : /the longest [^.]*?was (\d+) days?/i.exec(String(says));
  return { usual: every ? +every[1] : null, longest: longest ? +longest[1] : null };
}
/** A silence of so many days, after these gaps. */
function silence(gaps, days, pooled) {
  const h = habitOf(gaps, days), pct = rarity(gaps, days, pooled), quiet = h.mid != null && days - (h.usual ?? h.longest) > PAST && pct < RARE;
  const lately = quiet && h.lately, longest = h.lately && !quiet ? gaps.reduce((m, g) => Math.max(m, g), 0) : h.longest;
  return { ...h, longest, lately, past: h.mid == null ? null : days - (h.usual ?? longest), pct, quiet };
}

const kept = new WeakMap();
export function rhythmsOf(orders, asOf) {
  const had = kept.get(orders);
  if (had?.asOf === asOf && had.size === orders.size) return had.out;
  const out = new Map(), end = no(asOf), read = [];
  for (const [who, all] of orders) {
    // one dated ahead of the files' last day has not happened yet, unless it is all there is
    const been = all.filter((o) => !(o.when > asOf)), when = [...new Set((been.length ? been : all).map((o) => String(o.when).slice(0, 10)))], days = when.map(no);
    read.push([who, when, days, days.slice(1).map((d, i) => d - days[i])]);
  }
  const pooled = median(read.map(([, , , gaps]) => logs(gaps)).filter((xs) => xs.length >= LEAST - 1).map(spread)) ?? 0.4;
  for (const [who, when, days, gaps] of read) {
    const since = days.length ? Math.max(0, end - days.at(-1)) : null, now = since == null ? { mid: null, usual: null, longest: null, lately: false, past: null, pct: null, quiet: false } : silence(gaps, since, pooled);
    let stands = now.mid == null ? "new" : now.usual == null ? "unsteady" : "on time", back = null;
    if (now.quiet) stands = since >= STOPPED.times * now.mid && since >= STOPPED.days && since > now.longest && !now.lately ? "stopped" : "late";
    else for (let i = gaps.length - 1; i >= LEAST - 1 && end - days[i + 1] <= BREAK.within; i--) {
      const was = gaps[i] >= BREAK.days ? silence(gaps.slice(0, i), gaps[i], pooled) : null;
      if (was?.quiet && gaps[i] >= BREAK.times * was.mid) { stands = "back"; back = { last: when[i], on: when[i + 1] }; break; }
    }
    out.set(who, { ...now, since, stands, back });
  }
  kept.set(orders, { asOf, size: orders.size, out });
  return out;
}
