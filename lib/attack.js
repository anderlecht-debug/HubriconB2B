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
 */
import { RULES } from "./rules.js";
import { firstRun, ordersOf } from "./firstrun.js";
import { productSaid } from "./notes.js";

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const floorTo = (c, step) => Math.floor(c / step) * step;
const usd = (c) => `$${Math.floor(c / 100).toLocaleString("en-US")}`;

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
  finds.sort((a, b) => b.worth.low + b.worth.high - (a.worth.low + a.worth.high));
  return { finds, states };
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
