/**
 * How often a customer orders and where they stand, worked out once (docs/build/ONTOLOGY.md, "How often somebody orders"). Every
 * screen, the search, the lists and the connector read it from here, so no two can say it differently (scripts/trial/agree.mjs).
 *
 *   rhythmsOf(orders, asOf) -> Map(name -> { usual, since, past, pct, quiet, stands, back })
 *     orders: Map(name -> orders, oldest first), as lib/orders.js gives them; asOf: the files' last day. An order that isn't in the
 *             files can't be known to have come or not, so a silence is counted to that day and never to today.
 *     usual   the middle of its last 8 gaps between days it ordered on, in whole days; null under 4 such days, which is too few to
 *             say. Two invoices on one day are one day it ordered, so a shop that splits its invoices never reads as every 0 days
 *     since   days from its last order to asOf; past: how many of those are over its usual
 *     pct     how often a gap of its runs as long as this silence, on its own rhythm
 *     quiet   over a week past its usual, and longer than all but 1 in 20 of its gaps run
 *     stands  "new" (too few orders to say), "on time", "late" (quiet), "stopped" (quiet for three times its usual, 60 days or more, and longer than ever
 *             before) or "back" (on time, and ordering again after a real break that ended in the last 60 days)
 *     back    { last, on }: the last order before that break and the first after it, or null
 *
 * Which reading is the truer was measured on the invented companies (scripts/trial/rhythm_bench.mjs), and the doc gives the figures.
 * Pure: no clock, no storage, no network.
 */
export const LAST = 8, SPREAD = 12, LEAST = 4, PAST = 7, RARE = 5;
export const STOPPED = { times: 3, days: 60 }, BREAK = { times: 2.5, days: 30, within: 60 };

/** Where they stand, as every screen says it. */
export const STANDS = { new: null, "on time": "On time", late: "Gone quiet", stopped: "Stopped ordering", back: "Came back" };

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
/** A silence of so many days, after these gaps. */
function silence(gaps, days, pooled) {
  const usual = gaps.length >= LEAST - 1 ? Math.round(median(gaps.slice(-LAST))) : null, past = usual == null ? null : days - usual, pct = rarity(gaps, days, pooled);
  return { usual, past, pct, quiet: usual != null && past > PAST && pct < RARE };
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
    const since = days.length ? Math.max(0, end - days.at(-1)) : null, now = since == null ? { usual: null, past: null, pct: null, quiet: false } : silence(gaps, since, pooled);
    let stands = now.usual == null ? "new" : "on time", back = null;
    if (now.quiet) stands = since >= STOPPED.times * now.usual && since >= STOPPED.days && since > gaps.reduce((m, g) => Math.max(m, g), 0) ? "stopped" : "late";
    else for (let i = gaps.length - 1; i >= LEAST - 1 && end - days[i + 1] <= BREAK.within; i--) {
      const was = gaps[i] >= BREAK.days ? silence(gaps.slice(0, i), gaps[i], pooled) : null;
      if (was?.quiet && gaps[i] >= BREAK.times * was.usual) { stands = "back"; back = { last: when[i], on: when[i + 1] }; break; }
    }
    out.set(who, { ...now, since, stands, back });
  }
  kept.set(orders, { asOf, size: orders.size, out });
  return out;
}
