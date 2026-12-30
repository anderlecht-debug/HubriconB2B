/**
 * Attack (docs/history/SPEC.md sections 7.4 and 7.6): the accounts slipping, the accounts lost, the
 * ones won back, and what similar accounts buy that this one does not. Pure: contract rows in, finds out.
 *
 *   attack({ rows, setup, asOf, file })   -> { finds, states }
 *       states: { [account]: "healthy" | "slipping" | "lost" | "won back" }, what the tree draws, as lib/rhythm.js reads it
 */
import { RULES } from "./rules.js";
import { dayNo, findCopy, firstRun, ordersRead, remembered } from "./firstrun.js";
import { lastDay, linesTo } from "./last_day.js";
import { productSaid } from "./notes.js";
import { isBought } from "./orders.js";
import { itemHabit, rhythmsOf } from "./rhythm.js";
import { ontologyOf } from "./ontology.js";
import { stillOpen } from "./still_open.js";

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
const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
/**
 * Which item a line is for, over all the owner's lines: nut-1 and NUT-1 are one, and a line with no code is for the only
 * item of that name that has one. -> (row) => the code, or the name with none, as the latest line of that item writes it
 */
export function itemKeys(rows) {
  const folds = new Map(), of = (s) => folds.get(s) ?? folds.set(s, fold(s)).get(s), codes = new Map(), written = new Map();
  for (const r of rows) if (r.code != null && r.what) { const n = of(r.what); codes.set(n, codes.has(n) && codes.get(n) !== of(r.code) ? null : of(r.code)); }
  const keyOf = (r) => (r.code != null ? of(r.code) : codes.get(of(r.what)) ?? of(r.what));
  for (const r of rows) {
    const k = keyOf(r), w = written.get(k), coded = r.code != null;
    if (!w || (coded === w.coded ? r.when >= w.when : coded)) written.set(k, { as: r.code ?? r.what, coded, when: r.when });
  }
  return (r) => written.get(keyOf(r))?.as ?? r.code ?? r.what;
}
/**
 * What a sentence calls an item, over the lines of one file: its first words ("epoxy primer"), and its whole name where
 * another item there has the same first words, since a customer who stopped the pails may still buy the drums.
 * -> (what) => the name
 */
const names = new WeakMap();
export function itemSaid(rows) {
  if (!rows?.length) return productSaid;
  const had = names.get(rows);
  if (had?.n === rows.length) return had.say;
  const whats = new Map(), alike = new Map();
  for (const r of rows) if (r.what && !whats.has(r.what)) whats.set(r.what, r.code ?? r.what);
  for (const [what, id] of whats) { const s = productSaid(what), ids = alike.get(s); if (ids) ids.add(id); else alike.set(s, new Set([id])); }
  const say = (what) => { const s = productSaid(what); return (alike.get(s)?.size ?? 0) < 2 ? s : `${productSaid(String(what).split(/[\s,]/)[0])}${String(what).slice(String(what).split(/[\s,]/)[0].length)}`; };
  names.set(rows, { n: rows.length, say });
  return say;
}
/** Whether a line is something bought: never a credit, a return or a free sample (lib/orders.js). */
export const isPurchase = isBought;

/**
 * Each item one account bought in the last 365 days, and whether it has stopped buying it, by the one rule Today's finds
 * and the customer's page both read (RULES.ITEM_STOPPED): bought on enough days, gone past twice its usual gap, and at
 * least two orders placed since without it. rows and orders are that account's own; a credit is not a purchase.
 * itemOf says which item a line is for (itemKeys of all the owner's lines).
 *   -> [{ k (its code, or its name with none), times (days it was bought), gap (the middle one, for sums), usual (that, where its gaps are steady, else null), longest, first, last, since, spent (less what came
 *        back of it), lines, stopped }]
 * Whether the account itself is late or lost is the caller's to ask first: an account that has gone quiet has not
 * dropped one item.
 */
export function itemRhythms(rows, orders, end, itemOf = itemKeys(rows)) {
  const I = RULES.ITEM_STOPPED, days = new Map(), back = new Map();
  for (const r of rows) {
    if (dayNo(r.when) > dayNo(end) || dayNo(end) - dayNo(r.when) >= 365) continue;
    const k = itemOf(r);
    if (r.cents < 0) back.set(k, (back.get(k) ?? 0) + r.cents);
    if (!isPurchase(r)) continue;
    const x = days.get(k) ?? { when: new Set(), rows: [] };
    x.when.add(String(r.when).slice(0, 10)); x.rows.push(r);
    days.set(k, x);
  }
  return [...days].map(([k, x]) => {
    const ds = [...x.when].sort(), last = ds.at(-1), since = dayNo(end) - dayNo(last);
    const h = itemHabit(ds.slice(1).map((d, i) => dayNo(d) - dayNo(ds[i]))), gap = h.mid ?? 0;
    // one bought at no steady pace has stopped only once it has gone longer without than it ever did
    const stopped = ds.length >= I.minTimes && gap > 0 && since > I.timesGap * gap && since >= I.minDays && (h.usual != null || since > h.longest)
      // still a customer: at least two orders since it last bought the item
      && orders.filter((o) => String(o.when).slice(0, 10) > last && dayNo(o.when) <= dayNo(end)).length >= 2;
    return { k, times: ds.length, gap, usual: h.usual, longest: h.longest, first: ds[0], last, since, spent: x.rows.reduce((s, r) => s + r.cents, back.get(k) ?? 0), lines: x.rows.map((r) => r.line), stopped };
  });
}

/** An account that still orders but has stopped buying one item it bought again and again (RULES.ITEM_STOPPED):
 *  only an item it spent at least this much on in the year, and only its largest such item. */
export const ITEM_STOPPED_MIN_CENTS = 50_000;

const kept = remembered();
export function attack({ rows = [], setup = null, asOf = null, file = "your invoices", ont = null } = {}) {
  const end = asOf ?? lastDay(rows);
  const a = kept(rows, [end, setup?.accounts, setup?.accounts?.length, setup?.kinds, setup?.entered, setup?.aliases], () => attackOn(linesTo(rows, end), setup, end, file, ont));
  return { finds: a.finds.map((f) => findCopy(f, file)), states: { ...a.states } };
}

/** What is still open for a customer on the shop's own sheets (lib/still_open.js), by the names the invoices write: (who, item, last) => line or null. */
function openFor(rows, setup, end, given) {
  if (!given && !Object.keys(setup?.kinds ?? {}).length && !setup?.entered?.job?.length) return () => null;
  const ont = given ?? ontologyOf({ rows, setup }, end), open = stillOpen(ont);
  return (who, item, last) => (open.any ? open.of(ont.same("customer", who), item == null ? null : ont.itemByName(item) ?? fold(item), last) : null);
}

function attackOn(rows, setup, end, file, ont) {
  const endDay = dayNo(end);
  const first = firstRun(rows, { file, asOf: end });
  const onOrder = openFor(rows, setup, end, ont), orders = ordersRead(rows), lastOf = (who) => String(orders.get(who)?.at(-1)?.when ?? "").slice(0, 10);
  const finds = first.finds.filter((f) => f.kind === "slipping" || f.kind === "lapsed").filter((f) => f.rule === "SLIPPING_LESS" || !onOrder(f.who, null, lastOf(f.who)));
  const quiet = new Map(finds.map((f) => [f.who, f]));   // one an account at most (lib/firstrun.js)
  // each account's lines, in the file's order: read once here, never again for every account
  const linesOf = new Map();
  for (const r of rows) { const mine = linesOf.get(r.who); if (mine) mine.push(r); else linesOf.set(r.who, [r]); }
  const states = {}, itemOf = itemKeys(rows);
  // where each stands is lib/rhythm.js's. One that orders on time and buys less is on time: the find says it buys less
  for (const [who, r] of rhythmsOf(orders, end)) states[who] = { stopped: "lost", late: "slipping", back: "won back" }[r.stands] ?? "healthy";
  for (const [who, s] of Object.entries(states)) if ((s === "lost" || s === "slipping") && onOrder(who, null, lastOf(who))) states[who] = "healthy";

  // cross-sell: what at least 60% of five or more similar accounts buy and this one never has
  const kindOf = new Map((setup?.accounts ?? []).map((a) => [a.name, groupOf(a.kind)]));
  if (kindOf.size) {
    const yearSpend = new Map(), buys = new Map(), spendOn = new Map();
    for (const r of rows) {
      if (endDay - dayNo(r.when) >= 365) continue;
      yearSpend.set(r.who, (yearSpend.get(r.who) ?? 0) + r.cents);
      const k = itemOf(r);
      spendOn.set(`${r.who}|${k}`, (spendOn.get(`${r.who}|${k}`) ?? 0) + r.cents);
      if (!isBought(r)) continue;
      if (!buys.has(r.who)) buys.set(r.who, new Set());
      buys.get(r.who).add(k);
    }
    const everBought = new Map();
    for (const r of rows) if (isBought(r)) { if (!everBought.has(r.who)) everBought.set(r.who, new Set()); everBought.get(r.who).add(itemOf(r)); }
    const nameOf = new Map(rows.map((r) => [itemOf(r), r.what]));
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
  const nameOfItem = new Map(rows.map((r) => [itemOf(r), r.what]));
  for (const [who, os] of orders) {
    // an account ordering less (never one that is late or lost) may be ordering less because it dropped one item:
    // then the item is the find, and its note asks about that item, never "your usual order hasn't come in"
    const less = quiet.get(who)?.rule === "SLIPPING_LESS" ? quiet.get(who) : null;
    if (states[who] !== "healthy" && states[who] !== "won back" && !less) continue;
    let best = null;
    for (const x of itemRhythms(linesOf.get(who) ?? [], os, end, itemOf)) {
      // an order for it that is still open is no item stopped
      if (!x.stopped || onOrder(who, x.k, x.last)) continue;
      // what it really spent on the item in the last year: a burst of a few weeks is never stretched to a year
      const yearly = x.spent;
      if (x.spent < ITEM_STOPPED_MIN_CENTS || (best && best.yearly >= yearly)) continue;
      best = { ...x, yearly };
    }
    if (!best) continue;
    if (less) finds.splice(finds.indexOf(less), 1);
    const product = nameOfItem.get(best.k);
    finds.push({ kind: "item_stopped", who, product, item: best.k, gap: best.gap, lastBought: best.last,
      evidence: { file, lines: best.lines.slice(-12) },
      stakeCents: Math.round(best.yearly),
      move: `Ask ${who} about ${itemSaid(rows)(product)}, and offer its usual on the next order.`, rule: "ITEM_STOPPED", says: I.says,
      detail: `${who} still orders from you, but hasn't bought ${itemSaid(rows)(product)} since ${said(best.last)}. ${best.usual != null ? `It bought it about every ${best.usual} days, ${usd(best.yearly)} of it in the last year.` : `The longest it had gone without it before was ${best.longest} days. It bought ${usd(best.yearly)} of it in the last year.`}` });
  }

  finds.sort((a, b) => b.stakeCents - a.stakeCents);
  return { finds, states };
}
