/**
 * Attack (docs/history/SPEC.md sections 7.4 and 7.6): the accounts slipping, the accounts lost, the
 * ones won back, and what similar accounts buy that this one does not; and how a win is credited,
 * against the account's own history, never against nothing. Pure: contract rows in, finds out.
 *
 *   attack({ rows, setup, asOf, file })   -> { finds, states }
 *       states: { [account]: "healthy" | "slipping" | "lost" | "won back" }, what the tree draws
 *   quietComeBackRate(rows, quietDays, asOf) -> the share of past spells this quiet that ended in an
 *       order with no reminder, from the client's own files
 *   cautiousRate({ spells, back })        -> that rate at the cautious end: the top of its 90% range
 *   creditWins(wins, rate)                -> the dollars credited: only what is above that rate,
 *       at the cautious end
 *   itemComeBackRate(rows, quietDays, asOf) -> the same for one item: the share of past spells this long
 *       without an item, by accounts that bought it again and again, that ended in it bought with no note
 *   firstBuyRate(rows, asOf)              -> the same for a cross-sell: how often an account started
 *       buying, with no note, a product most of the client's accounts buy
 *   seriesShare(series, ratio, asOf)      -> what an account (or an item) that far past its own usual gap orders
 *       in the next 30 days with no note, as a share of its usual 30 days: the cohort grade's baseline (lib/agent.js
 *       cohortResult, since 2026-12-13; quietComeBackRate and creditWins no longer grade a call)
 *   cautiousShare(stats), shareNoise(stats) -> that share at the cautious end, safe on few spells, and how much one
 *       account's 30 days swing on their own
 */
import { RULES } from "./rules.js";
import { firstRun, ordersOf } from "./firstrun.js";
import { productSaid } from "./notes.js";

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const floorTo = (c, step) => Math.floor(c / step) * step;
const usd = (c) => `$${Math.floor(c / 100).toLocaleString("en-US")}`;
const said = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Kinds of business that buy alike: a diner, a grill and a restaurant are compared with each other. */
export const KIND_GROUPS = {
  restaurant: ["restaurant", "restaurant group", "diner", "grill", "taqueria", "café", "cafe", "deli", "snack bar"],
  catering: ["caterer", "catering"],
  institution: ["school cafeteria", "school", "hospital", "office"],
  metalwork: ["fabricator", "fabrication group", "welding shop"],
  builders: ["home builder", "remodeler", "framing crew"],
  cleaners: ["janitorial company", "cleaning contractor", "building services"],
  shippers: ["warehouse", "fulfillment center", "distribution center"],
  electricians: ["electrical contractor", "electrician", "electrical service company"],
  clinics: ["family practice", "urgent care", "clinic"],
  fleets: ["trucking company", "fleet", "hauler"],
  installers: ["network installer", "security installer", "low-voltage installer"],
  realtors: ["real estate office", "realty group", "title company"],
  wellsite: ["oilfield service company", "pump company", "well servicing company"],
  midstream: ["pipeline company", "saltwater disposal company", "pressure pumping company"],
  machine_builders: ["equipment builder", "machine builder", "skid builder"],
  garages: ["auto repair shop", "brake shop", "transmission shop"],
  tackle: ["bait shop", "tackle shop", "marina store"],
  washes: ["car wash", "truck wash", "fleet wash"],
  apartments: ["apartment community", "property manager", "student housing"],
  oems: ["pump manufacturer", "valve manufacturer", "compressor manufacturer"],
  jewelers: ["jewelry store", "pawn shop", "watch repair shop"],
  signmakers: ["sign maker", "graphics shop", "exhibit builder"],
  florists: ["florist", "flower shop", "floral designer"],
  boatyards: ["boatyard", "boat repair shop", "marine mechanic"],
  dirtwork: ["excavation contractor", "site prep contractor", "utility contractor"],
  boutiques: ["boutique", "clothing store", "dress shop"],
  pitmasters: ["barbecue joint", "smokehouse", "meat market"],
  practices: ["law firm", "accounting firm", "insurance agency"],
  taverns: ["bar", "icehouse", "dance hall"],
  fencers: ["fence company", "gate installer", "ranch supply store"],
  labs: ["environmental lab", "water lab", "testing lab"],
  toystores: ["toy store", "hobby shop", "game store"],
};
const groupOf = (kind) => Object.entries(KIND_GROUPS).find(([, ks]) => ks.includes(String(kind ?? "").toLowerCase()))?.[0] ?? String(kind ?? "other");

export const CROSS_SELL = {
  share: 0.6, minSimilar: 5, spendBand: 3,
  says: "I suggest a product when at least 60% of five or more similar accounts (the same kind of business, spending within three times as much or as little) buy it and this one never has.",
};
/** An account that still orders but has stopped buying one item it bought again and again (RULES.ITEM_STOPPED):
 *  only an item it spent at least this much on in the year, and only its largest such item. */
export const ITEM_STOPPED_MIN_CENTS = 50_000;
const ITEM_WORTH = { low: 0.25, high: 0.5, assumption: "if a quarter to half of what it spent on that item a year comes back" };
export const CROSS_WORTH = { low: 0.25, high: 0.5, assumption: "if it buys a quarter to half of what similar accounts spend on it" };

export function attack({ rows = [], setup = null, asOf = null, file = "your invoices" } = {}) {
  const end = asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const first = firstRun(rows, { file, asOf: end });
  const finds = first.finds.filter((f) => f.kind === "slipping" || f.kind === "lapsed");
  const orders = ordersOf(rows);
  const states = {};
  const L = RULES.LAPSED;
  for (const [who, os] of orders) {
    const gaps = os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when));
    const gap = median(gaps);
    const lostOnce = gaps.some((g) => g >= L.timesGap * gap && g >= L.minDays);
    const f = finds.find((x) => x.who === who);
    states[who] = f?.kind === "lapsed" ? "lost" : f?.kind === "slipping" ? "slipping" : lostOnce ? "won back" : "healthy";
  }

  // cross-sell: what at least 60% of five or more similar accounts buy and this one never has
  const kindOf = new Map((setup?.accounts ?? []).map((a) => [a.name, groupOf(a.kind)]));
  if (kindOf.size) {
    const yearSpend = new Map(), buys = new Map(), spendOn = new Map();
    for (const r of rows) {
      if (dayNo(end) - dayNo(r.when) >= 365) continue;
      yearSpend.set(r.who, (yearSpend.get(r.who) ?? 0) + r.cents);
      const k = r.code ?? r.what;
      if (!buys.has(r.who)) buys.set(r.who, new Set());
      buys.get(r.who).add(k);
      spendOn.set(`${r.who}|${k}`, (spendOn.get(`${r.who}|${k}`) ?? 0) + r.cents);
    }
    const everBought = new Map();
    for (const r of rows) { if (!everBought.has(r.who)) everBought.set(r.who, new Set()); everBought.get(r.who).add(r.code ?? r.what); }
    const nameOf = new Map(rows.map((r) => [r.code ?? r.what, r.what]));
    for (const [who, spend] of yearSpend) {
      if (states[who] === "lost") continue;
      const peers = [...yearSpend.keys()].filter((p) => p !== who && kindOf.get(p) === kindOf.get(who) && kindOf.get(who)
        && yearSpend.get(p) <= spend * CROSS_SELL.spendBand && yearSpend.get(p) >= spend / CROSS_SELL.spendBand);
      if (peers.length < CROSS_SELL.minSimilar) continue;
      const counts = new Map();
      for (const p of peers) for (const k of buys.get(p) ?? []) counts.set(k, (counts.get(k) ?? 0) + 1);
      for (const [k, n] of counts) {
        if (n / peers.length < CROSS_SELL.share || everBought.get(who)?.has(k)) continue;
        const peerSpend = median(peers.filter((p) => buys.get(p)?.has(k)).map((p) => spendOn.get(`${p}|${k}`) ?? 0));
        const scaled = peerSpend * (spend / median(peers.map((p) => yearSpend.get(p))));
        finds.push({ kind: "cross_sell", who, product: nameOf.get(k), item: k, evidence: { file, lines: rows.filter((r) => r.who === who).map((r) => r.line).slice(-12) },
          worth: { low: floorTo(scaled * CROSS_WORTH.low, 100), high: floorTo(scaled * CROSS_WORTH.high, 100) }, assumption: CROSS_WORTH.assumption,
          move: `Offer ${who} ${productSaid(nameOf.get(k))}.`, grade: "attributable", rule: "CROSS_SELL", says: CROSS_SELL.says,
          detail: `${n} of ${peers.length} places like ${who} buy ${productSaid(nameOf.get(k))}. ${who} never has.` });
      }
    }
  }
  // an item gone quiet: the account still orders other things, but stopped buying one it bought again and again
  const I = RULES.ITEM_STOPPED;
  const nameOfItem = new Map(rows.map((r) => [r.code ?? r.what, r.what]));
  for (const [who, os] of orders) {
    // an account ordering less (never one that is late or lost) may be ordering less because it dropped one item:
    // then the item is the find, and its note asks about that item, never "your usual order hasn't come in"
    const less = finds.find((x) => x.who === who && x.kind === "slipping" && x.rule === "SLIPPING_LESS");
    if (states[who] !== "healthy" && states[who] !== "won back" && !less) continue;
    const days = new Map();
    for (const r of rows) {
      if (r.who !== who || !(r.cents > 0) || dayNo(r.when) > dayNo(end) || dayNo(end) - dayNo(r.when) >= 365) continue;
      const k = r.code ?? r.what;
      const x = days.get(k) ?? { when: new Set(), rows: [] };
      x.when.add(String(r.when).slice(0, 10)); x.rows.push(r);
      days.set(k, x);
    }
    let best = null;
    for (const [k, x] of days) {
      const ds = [...x.when].sort();
      if (ds.length < I.minTimes) continue;
      const gap = Math.round(median(ds.slice(1).map((d, i) => dayNo(d) - dayNo(ds[i]))));
      const last = ds.at(-1), since = dayNo(end) - dayNo(last);
      if (!gap || since <= I.timesGap * gap || since < I.minDays) continue;
      // still a customer: at least two orders since it last bought the item
      if (os.filter((o) => o.cents > 0 && String(o.when).slice(0, 10) > last && dayNo(o.when) <= dayNo(end)).length < 2) continue;
      const spent = x.rows.reduce((s, r) => s + r.cents, 0);
      // what it spent a year while it bought the item: over the days from its first to its last, plus one usual gap
      const yearly = spent * (365 / Math.min(365, dayNo(last) - dayNo(ds[0]) + gap));
      if (spent < ITEM_STOPPED_MIN_CENTS || (best && best.yearly >= yearly)) continue;
      best = { k, gap, last, yearly, lines: x.rows.map((r) => r.line) };
    }
    if (!best) continue;
    if (less) finds.splice(finds.indexOf(less), 1);
    const product = nameOfItem.get(best.k);
    finds.push({ kind: "item_stopped", who, product, item: best.k, gap: best.gap, lastBought: best.last,
      evidence: { file, lines: best.lines.slice(-12) },
      worth: { low: floorTo(best.yearly * ITEM_WORTH.low, 100), high: floorTo(best.yearly * ITEM_WORTH.high, 100) }, assumption: ITEM_WORTH.assumption,
      move: `Ask ${who} about ${productSaid(product)}, and offer its usual on the next order.`, grade: "attributable", rule: "ITEM_STOPPED", says: I.says,
      detail: `${who} still orders from you, but hasn't bought ${productSaid(product)} since ${said(best.last)}. It bought it about every ${best.gap} days, about ${usd(best.yearly)} a year.` });
  }

  finds.sort((a, b) => b.worth.low + b.worth.high - (a.worth.low + a.worth.high));
  return { finds, states };
}

/**
 * How often an item this long unbought came back on its own: across every account and item in the client's own
 * files bought at least ITEM_STOPPED.minTimes times, each spell of at least quietDays between two days it was
 * bought, or still open. Those that ended within 30 more days, over all that ran that long.
 */
export function itemComeBackRate(rows, quietDays, asOf = null) {
  const end = asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const by = new Map();
  for (const r of rows) {
    if (!(r.cents > 0) || r.when > end) continue;
    const k = `${r.who}|${r.code ?? r.what}`;
    if (!by.has(k)) by.set(k, new Set());
    by.get(k).add(String(r.when).slice(0, 10));
  }
  let spells = 0, back = 0;
  for (const set of by.values()) {
    const ds = [...set].sort();
    if (ds.length < RULES.ITEM_STOPPED.minTimes) continue;
    for (let i = 1; i < ds.length; i++) {
      const g = dayNo(ds[i]) - dayNo(ds[i - 1]);
      if (g >= quietDays) { spells++; if (g <= quietDays + 30) back++; }
    }
    if (dayNo(end) - dayNo(ds.at(-1)) >= quietDays + 30) spells++;
  }
  return { rate: spells ? back / spells : 0, spells, back };
}

/**
 * How often an account this quiet came back on its own: every past spell, across the client's own
 * accounts, that ran at least quietDays and then ended in an order within 30 more days, over every
 * spell that ran that long. The rate a win is measured above.
 */
export function quietComeBackRate(rows, quietDays, asOf = null) {
  const end = asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  let spells = 0, back = 0;
  for (const os of ordersOf(rows).values()) {
    for (let i = 1; i < os.length; i++) {
      const g = dayNo(os[i].when) - dayNo(os[i - 1].when);
      if (g >= quietDays) { spells++; if (g <= quietDays + 30) back++; }
    }
    const open = dayNo(end) - dayNo(os[os.length - 1].when);
    if (open >= quietDays + 30) spells++;
  }
  return { rate: spells ? back / spells : 0, spells, back };
}

/**
 * How often an account started buying, with no note, a product most of the client's accounts buy: for each
 * 30-day window in the year before asOf, every account that ordered in the 90 days before the window and had
 * never bought a product that at least CROSS_SELL.share of those accounts had; the share of those that bought
 * it for the first time inside the window. The rate a cross-sell is credited above (terms.html, "What counts
 * toward a month's $1,000"), as a win-back is credited above the quiet spells that ended on their own.
 */
export function firstBuyRate(rows, asOf = null, { windowDays = 30, windows = 12, recentDays = 90 } = {}) {
  const end = asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const first = new Map();   // account -> product -> the first day it bought it
  const days = new Map();    // account -> the days it ordered
  for (const r of rows) {
    const d = String(r.when).slice(0, 10);
    if (!(r.cents > 0) || d > end) continue;
    const k = r.code ?? r.what;
    if (!first.has(r.who)) { first.set(r.who, new Map()); days.set(r.who, new Set()); }
    const was = first.get(r.who).get(k);
    if (was == null || d < was) first.get(r.who).set(k, d);
    days.get(r.who).add(d);
  }
  let spells = 0, back = 0;
  for (let w = 1; w <= windows; w++) {
    const s = dayNo(end) - w * windowDays, e = s + windowDays;
    const active = [...days].filter(([, ds]) => [...ds].some((d) => dayNo(d) < s && dayNo(d) >= s - recentDays)).map(([who]) => who);
    if (active.length < CROSS_SELL.minSimilar) continue;
    const buyers = new Map();
    for (const who of active) for (const [k, d] of first.get(who)) if (dayNo(d) < s) buyers.set(k, (buyers.get(k) ?? 0) + 1);
    for (const [k, n] of buyers) {
      if (n / active.length < CROSS_SELL.share) continue;
      for (const who of active) {
        const d = first.get(who).get(k);
        if (d != null && dayNo(d) < s) continue;
        spells++;
        if (d != null && dayNo(d) < e) back++;
      }
    }
  }
  return { rate: spells ? back / spells : 0, spells, back };
}

/**
 * What an account (or an item) in a quiet state orders in the next `windowDays` with no note, from the client's own
 * files, as a share of what it usually orders over that many days. Every series is one account's orders, or one
 * account's buys of one item: [{ day, cents }] in day order. For every past moment a series reached `ratio` times its
 * own usual gap with nothing (its usual gap and usual order read from the 12 before that moment, with at least
 * `minEvents` behind it), and the window after it lies inside the files, what it ordered in that window over its
 * usual window. The rate and the spend are read over the same window a call is credited over: the estimation
 * scientist's finding (2026-12-13) was a come-back rate read over another window saying 24% where 48% came back.
 *   -> { spells, back, share (the mean), sd, shares }
 */
export function seriesShare(series, ratio, asOf, { windowDays = 30, minEvents = 3 } = {}) {
  const end = dayNo(asOf);
  const shares = [];
  let back = 0;
  for (const s of series) {
    for (let i = minEvents - 1; i < s.length; i++) {
      const past = s.slice(Math.max(0, i - 12), i + 1);
      const gap = median(past.slice(1).map((e, j) => e.day - past[j].day));
      if (!(gap > 0)) continue;
      const t = s[i].day + ratio * gap;
      if ((i + 1 < s.length && s[i + 1].day <= t) || t + windowDays > end) continue;
      const usual = (median(past.map((e) => e.cents)) * windowDays) / gap;
      if (!(usual > 0)) continue;
      let spend = 0;
      for (let j = i + 1; j < s.length && s[j].day <= t + windowDays; j++) spend += s[j].cents;
      shares.push(spend / usual);
      if (spend > 0) back++;
    }
  }
  return shareStats(shares);
}

/** A list of shares (what each spell ordered over its usual window) as the cautious end reads them: how many, how
 *  many ordered at all, their mean and spread, and the mean and spread of those that ordered. */
export function shareStats(shares) {
  const stat = (xs) => { const n = xs.length, m = n ? xs.reduce((a, b) => a + b, 0) / n : 0; return [m, n > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0]; };
  const back = shares.filter((x) => x > 0), [share, sd] = stat(shares), [backShare, backSd] = stat(back);
  return { spells: shares.length, back: back.length, share, sd, backShare, backSd, shares };
}

/** One account's orders as a series (orders with money in them), from the client's own rows up to a day. */
export function orderSeries(rows, upTo, who = null) {
  const out = [];
  for (const [w, os] of ordersOf(rows.filter((r) => String(r.when).slice(0, 10) <= upTo))) {
    if (who != null && w !== who) continue;
    out.push(os.filter((o) => o.cents > 0).map((o) => ({ day: dayNo(String(o.when).slice(0, 10)), cents: o.cents })));
  }
  return out;
}

/** One account's buys of one item as a series, one event a day (an item bought ITEM_STOPPED.minTimes times or more). */
export function itemSeries(rows, upTo, only = null) {
  const by = new Map();
  for (const r of rows) {
    const d = String(r.when).slice(0, 10);
    if (!(r.cents > 0) || d > upTo) continue;
    const k = `${r.who}\u0000${r.code ?? r.what}`;
    if (only && k !== only) continue;
    if (!by.has(k)) by.set(k, new Map());
    by.get(k).set(d, (by.get(k).get(d) ?? 0) + r.cents);
  }
  return [...by.values()].map((m) => [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, cents]) => ({ day: dayNo(d), cents })))
    .filter((s) => only || s.length >= RULES.ITEM_STOPPED.minTimes);
}

/** Where one series stands on a day: how many of its usual gaps it has gone quiet, and its usual window's spend. */
export function stateOf(s, day, { windowDays = 30 } = {}) {
  const past = s.filter((e) => e.day <= day).slice(-13);
  if (past.length < 3) return null;
  const gap = median(past.slice(1).map((e, j) => e.day - past[j].day));
  if (!(gap > 0)) return null;
  return { ratio: (day - past.at(-1).day) / gap, usual: (median(past.map((e) => e.cents)) * windowDays) / gap, gap };
}

/**
 * A share at the cautious end, safe on a few spells: the larger of the top of its 90% range (mean + 1.645 standard
 * errors) and the come-back rate at its cautious end (cautiousRate) times what those that came back ordered (the top
 * of its range), or a full usual window when none did. Two spells that both ordered nothing read 57% of a usual
 * month, not 0%. With no spells at all it is infinite: nothing is credited.
 */
export function cautiousShare(st = {}) {
  const { spells = 0, back = 0, share = 0, sd = 0 } = st;
  if (!spells) return Infinity;
  return Math.max(share + (CAUTIOUS_Z * sd) / Math.sqrt(spells), cautiousRate({ spells, back }) * givenBack(st));
}
const givenBack = ({ back = 0, backShare = 0, backSd = 0 }) => (back ? backShare + (CAUTIOUS_Z * backSd) / Math.sqrt(back) : 1);
/** How much one account's window swings on its own, as a share of its usual window: the spread read, or, on a few
 *  spells, the spread of ordering or not at the cautious come-back rate, whichever is larger. */
export function shareNoise(st = {}) {
  if (!st.spells) return 0;
  const p = cautiousRate(st);
  return Math.max(st.sd ?? 0, Math.sqrt(p * (1 - p)) * givenBack(st));
}

/**
 * A come-back rate at the cautious end: the top of its 90% range (the Wilson score bound, z = 1.645), so a
 * rate read from few spells is taken high and credits less, never more. One quiet spell that ended with no
 * order reads about 73%, not 0%; 18 of 20 reads about 97%. With no spells at all it is 1: nothing credited.
 */
export const CAUTIOUS_Z = 1.645;
export function cautiousRate({ spells = 0, back = null, rate = 0 } = {}) {
  if (!spells) return 1;
  const n = spells, p = (back ?? Math.round(rate * spells)) / n, z2 = CAUTIOUS_Z * CAUTIOUS_Z;
  return Math.min(1, (p + z2 / (2 * n) + CAUTIOUS_Z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n));
}

/** What a come-back rate was read from, for the sentence a credit says: the client's own past files, or the
 *  accounts held back from the same kind of move. */
const BASIS_SAID = {
  history: (n, b) => `of quiet spells in your own files that ended with no reminder (${b} of ${n}, taken at the cautious end)`,
  item: (n, b) => `of spells that long without an item, in your own files, that ended with it bought and no note (${b} of ${n}, taken at the cautious end)`,
  first_buy: (n, b) => `of times one of your accounts started buying a product most of your accounts buy, with no note (${b} of ${n}, taken at the cautious end)`,
  held_back: (n, b) => `of the accounts held back from this kind of note that came back anyway (${b} of ${n}, taken at the cautious end)`,
};

/**
 * A win is credited only above what would have come anyway: each won account's dollars times one
 * less the come-back rate at the cautious end (cautiousRate), rounded down to the dollar. With no
 * history to measure against, nothing is credited rather than everything. basis names what the rate
 * was read from (BASIS_SAID), and the result carries the rate it used, so the Record can say so.
 */
export function creditWins(wins, measured, { basis = "history" } = {}) {
  const { spells = 0 } = measured ?? {};
  if (!spells) return { cents: 0, basis, rate: null, says: "Not enough history yet to tell a win from an account that would have come back anyway." };
  const back = measured.back ?? Math.round((measured.rate ?? 0) * spells);
  const rate = cautiousRate({ spells, back });
  const cents = Math.floor(wins.reduce((s, w) => s + w.cents * (1 - rate), 0) / 100) * 100;
  return { cents, basis, rate, spells, back, says: `Credited above the ${Math.round(rate * 100)}% ${(BASIS_SAID[basis] ?? BASIS_SAID.history)(spells, back)}: ${usd(cents)}.` };
}
