/**
 * Attack (docs/history/SPEC.md sections 7.4 and 7.6): the accounts slipping, the accounts lost, the
 * ones won back, and what similar accounts buy that this one does not. Pure: contract rows in, finds out.
 *
 *   attack({ rows, setup, asOf, file })   -> { finds, states }
 *       states: { [account]: "healthy" | "slipping" | "lost" | "won back" }, what the tree draws
 */
import { RULES } from "./rules.js";
import { dayNo, findCopy, firstRun, ordersRead, remembered } from "./firstrun.js";
import { productSaid } from "./notes.js";

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const usd = (c) => `$${Math.floor(c / 100).toLocaleString("en-US")}`;
const SAYS_DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });   // made once: making it is most of the work
const said = (iso) => { const t = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`); return Number.isNaN(t.getTime()) ? "Invalid Date" : SAYS_DAY.format(t); };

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

const kept = remembered();
export function attack({ rows = [], setup = null, asOf = null, file = "your invoices" } = {}) {
  const end = asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const a = kept(rows, [end, setup?.accounts, setup?.accounts?.length], () => attackOn(rows, setup, end, file));
  return { finds: a.finds.map((f) => findCopy(f, file)), states: { ...a.states } };
}

function attackOn(rows, setup, end, file) {
  const endDay = dayNo(end);
  const first = firstRun(rows, { file, asOf: end });
  const finds = first.finds.filter((f) => f.kind === "slipping" || f.kind === "lapsed");
  const quiet = new Map(finds.map((f) => [f.who, f]));   // one an account at most (lib/firstrun.js)
  const orders = ordersRead(rows);
  // each account's lines, in the file's order: read once here, never again for every account
  const linesOf = new Map();
  for (const r of rows) { const mine = linesOf.get(r.who); if (mine) mine.push(r); else linesOf.set(r.who, [r]); }
  const states = {};
  const L = RULES.LAPSED;
  for (const [who, os] of orders) {
    const gaps = os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when));
    const gap = median(gaps);
    const lostOnce = gaps.some((g) => g >= L.timesGap * gap && g >= L.minDays);
    const f = quiet.get(who);
    states[who] = f?.kind === "lapsed" ? "lost" : f?.kind === "slipping" ? "slipping" : lostOnce ? "won back" : "healthy";
  }

  // cross-sell: what at least 60% of five or more similar accounts buy and this one never has
  const kindOf = new Map((setup?.accounts ?? []).map((a) => [a.name, groupOf(a.kind)]));
  if (kindOf.size) {
    const yearSpend = new Map(), buys = new Map(), spendOn = new Map();
    for (const r of rows) {
      if (endDay - dayNo(r.when) >= 365) continue;
      yearSpend.set(r.who, (yearSpend.get(r.who) ?? 0) + r.cents);
      const k = r.code ?? r.what;
      if (!buys.has(r.who)) buys.set(r.who, new Set());
      buys.get(r.who).add(k);
      spendOn.set(`${r.who}|${k}`, (spendOn.get(`${r.who}|${k}`) ?? 0) + r.cents);
    }
    const everBought = new Map();
    for (const r of rows) { if (!everBought.has(r.who)) everBought.set(r.who, new Set()); everBought.get(r.who).add(r.code ?? r.what); }
    const nameOf = new Map(rows.map((r) => [r.code ?? r.what, r.what]));
    const alike = new Map();
    for (const p of yearSpend.keys()) { const g = kindOf.get(p), ps = alike.get(g); if (ps) ps.push(p); else alike.set(g, [p]); }
    for (const [who, spend] of yearSpend) {
      if (states[who] === "lost") continue;
      const peers = (kindOf.get(who) ? alike.get(kindOf.get(who)) : []).filter((p) => p !== who
        && yearSpend.get(p) <= spend * CROSS_SELL.spendBand && yearSpend.get(p) >= spend / CROSS_SELL.spendBand);
      if (peers.length < CROSS_SELL.minSimilar) continue;
      const counts = new Map();
      for (const p of peers) for (const k of buys.get(p) ?? []) counts.set(k, (counts.get(k) ?? 0) + 1);
      for (const [k, n] of counts) {
        if (n / peers.length < CROSS_SELL.share || everBought.get(who)?.has(k)) continue;
        const peerSpend = median(peers.filter((p) => buys.get(p)?.has(k)).map((p) => spendOn.get(`${p}|${k}`) ?? 0));
        const scaled = peerSpend * (spend / median(peers.map((p) => yearSpend.get(p))));
        finds.push({ kind: "cross_sell", who, product: nameOf.get(k), item: k, evidence: { file, lines: linesOf.get(who).slice(-12).map((r) => r.line) },
          stakeCents: Math.round(scaled),
          move: `Offer ${who} ${productSaid(nameOf.get(k))}.`, rule: "CROSS_SELL", says: CROSS_SELL.says,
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
    const less = quiet.get(who)?.rule === "SLIPPING_LESS" ? quiet.get(who) : null;
    if (states[who] !== "healthy" && states[who] !== "won back" && !less) continue;
    const days = new Map();
    for (const r of linesOf.get(who) ?? []) {
      if (!(r.cents > 0) || dayNo(r.when) > endDay || endDay - dayNo(r.when) >= 365) continue;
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
      const last = ds.at(-1), since = endDay - dayNo(last);
      if (!gap || since <= I.timesGap * gap || since < I.minDays) continue;
      // still a customer: at least two orders since it last bought the item
      if (os.filter((o) => o.cents > 0 && String(o.when).slice(0, 10) > last && dayNo(o.when) <= endDay).length < 2) continue;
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
      stakeCents: Math.round(best.yearly),
      move: `Ask ${who} about ${productSaid(product)}, and offer its usual on the next order.`, rule: "ITEM_STOPPED", says: I.says,
      detail: `${who} still orders from you, but hasn't bought ${productSaid(product)} since ${said(best.last)}. It bought it about every ${best.gap} days, about ${usd(best.yearly)} a year.` });
  }

  finds.sort((a, b) => b.stakeCents - a.stakeCents);
  return { finds, states };
}
