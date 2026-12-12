/**
 * Attack (docs/build/SPEC.md sections 7.4 and 7.6): the accounts slipping, the accounts lost, the
 * ones won back, and what similar accounts buy that this one does not; and how a win is credited,
 * against the account's own history, never against nothing. Pure: contract rows in, finds out.
 *
 *   attack({ rows, setup, asOf, file })   -> { finds, states }
 *       states: { [account]: "healthy" | "slipping" | "lost" | "won back" }, what the tree draws
 *   quietComeBackRate(rows, quietDays, asOf) -> the share of past spells this quiet that ended in an
 *       order with no reminder, from the client's own files
 *   creditWins(wins, rate)                -> the dollars credited: only what is above that rate,
 *       at the cautious end
 *   itemComeBackRate(rows, quietDays, asOf) -> the same for one item: the share of past spells this long
 *       without an item, by accounts that bought it again and again, that ended in it bought with no note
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
const CROSS_WORTH = { low: 0.25, high: 0.5, assumption: "if it buys a quarter to half of what similar accounts spend on it" };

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
 * A win is credited only above what would have come anyway: each won account's dollars times one
 * less the come-back rate, rounded down to the dollar. With no history to measure against, nothing
 * is credited rather than everything.
 */
export function creditWins(wins, { rate, spells }) {
  if (!spells) return { cents: 0, says: "Not enough history yet to tell a win from an account that would have come back anyway." };
  const cents = Math.floor(wins.reduce((s, w) => s + w.cents * (1 - rate), 0) / 100) * 100;
  return { cents, says: `Credited above the ${Math.round(rate * 100)}% of quiet spells in your own files that ended with no reminder: ${usd(cents)}.` };
}
