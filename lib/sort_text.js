/**
 * Free text sorted into groups (docs/build/ONTOLOGY.md, "Sorted into groups"): an item's name into a product line, a
 * customer's name into the kind of business it is. The files carry neither, so nothing on the map could be asked by them.
 *
 *   sorter(kind)          (name) => { group, by } | null: the group whose words say the most about what the thing is, and
 *                         the words that said so. null is "none of these": nothing fits, or two groups fit as well
 *   sorter(kind, list)    the same, with the rest of the list settling what reads two ways: "Rose" is a wine at a beer
 *                         and wine house and a flower at a florist
 *   groupsOf(kind, things, setup)   the kind's things by group: { groups: [{ group, state, undo, things }], none }, state
 *                         being kept (on the map; undo when the owner kept the whole group), waiting, or left (left out)
 *   keptGroup(kind, setup, list)   (name) => group | null, for the groups the owner kept, so a new item sorts itself
 *
 * What a thing is comes before what it comes in: "Steel pail, 5 gal" is a pail and "Epoxy primer, 5 gal pail" a primer.
 * Nothing is put on the map until the owner keeps the group (setup.groups: { item: { yes: [group], no: [group], shares } }), and
 * what the owner sets on one thing by hand stands over its group. No outside service and no cost. Pure.
 */
import { CUSTOMER_KINDS, PRODUCT_LINES } from "./groups_book.js";
import { fold, SAME_THING, stem } from "./trade_words.js";

/** Each kind of thing that is sorted: its groups, the property a group fills, what the groups are called, and whether
 * the rest of the list says something of each (a seller of wine sells wine; a machine shop is not next to a machine shop). */
export const SORTED = {
  item: { groups: PRODUCT_LINES, property: "product_line", called: "product line", together: true },
  customer: { groups: CUSTOMER_KINDS, property: "kind", called: "kind of business" },
};

const words = (s) => fold(s).replace(/['’]s?\b/g, "").replace(/&/g, " and ").split(/[^\p{L}\d]+/u).filter((w) => w && w !== "and" && w !== "of" && w !== "the").map(stem);
// what says nothing of the business at the end of its name, and what makes the word before it a place: "Church Street"
const LEGAL = new Set(["llc", "inc", "co", "corp", "company", "ltd", "lp", "llp", "pllc", "pc", "pa", "plc", "incorporated", "corporation", "limited", "group", "enterprise", "usa", "texa", "tx"].map(stem));
const PLACE = new Set(["street", "st", "road", "rd", "avenue", "ave", "lane", "ln", "drive", "blvd", "boulevard", "creek", "hill", "ridge", "valley", "park", "lake", "point", "square", "crossing", "partner", "brother", "bro", "associate", "holding", "capital"].map(stem));
const businessWords = (name) => {
  const w = words(name), out = w.filter((x, i) => !PLACE.has(w[i + 1]));
  while (out.length > 1 && (LEGAL.has(out.at(-1)) || PLACE.has(out.at(-1)) || /^\d+$/.test(out.at(-1)))) out.pop();
  return out;
};
const at = (said, phrase) => { for (let i = 0; i + phrase.length <= said.length; i++) if (phrase.every((w, j) => said[i + j] === w)) return i; return -1; };

const BOOK = Object.fromEntries(Object.entries(SORTED).map(([kind, { groups }]) => {
  // every phrase under its first word, to the groups it puts a name in
  const first = new Map(), add = (phrase, group, not) => { if (phrase.length) (first.get(phrase[0]) ?? first.set(phrase[0], []).get(phrase[0])).push({ phrase, group, not }); };
  for (const [group, list] of Object.entries(groups)) for (const p of list) {
    const not = p.startsWith("!"), phrase = words(not ? p.slice(1) : p);
    add(phrase, group, not);
    if (!not && kind === "item") for (const g of SAME_THING) if (g.some((o) => o.join(" ") === phrase.join(" "))) for (const o of g) add(o, group, false);
  }
  return [kind, first];
}));

/** How far a match says what the thing is: longer phrases first, then the end of the words before the first comma. */
function weigh(name, kind) {
  const read = kind === "customer" ? businessWords : words, head = read(String(name ?? "").split(",")[0]), all = read(name), out = new Map(), not = new Set();
  const seen = new Set();
  for (const w of all) for (const m of seen.has(w) ? [] : BOOK[kind].get(w) ?? []) {
    seen.add(w);
    const i = at(all, m.phrase);
    if (i < 0) continue;
    if (m.not) { not.add(m.group); continue; }
    const inHead = at(head, m.phrase), last = inHead >= 0 && inHead + m.phrase.length === head.length;
    const score = m.phrase.length * 2 + (inHead >= 0 ? 3 : 0) + (last ? 3 : 0);
    if (score > (out.get(m.group)?.score ?? 0)) out.set(m.group, { score, by: m.phrase.join(" ") });
  }
  return [...out].filter(([g]) => !not.has(g)).map(([group, x]) => ({ group, ...x })).sort((a, b) => b.score - a.score);
}

/** How near two groups must be for the rest of the list to settle it: "Rose" is a wine at a beer and wine house. */
const NEAR = 2.5;
/** How many of a list each group plainly holds: what settles a word that reads two ways. */
export function sharesOf(kind, list) {
  const out = {};
  for (const name of SORTED[kind].together ? list : []) { const [a, b] = weigh(name, kind); if (a && !(b && a.score - b.score <= NEAR)) out[a.group] = (out[a.group] ?? 0) + 1; }
  return out;
}
export function sorter(kind, list = [], shares = sharesOf(kind, list)) {
  const share = (g) => (Object.hasOwn(shares, g) ? Number(shares[g]) || 0 : 0);
  return (name) => {
    const found = weigh(name, kind), near = found.filter((x) => found[0].score - x.score <= NEAR);
    if (!near.length) return null;
    const [a, b] = near.sort((x, y) => share(y.group) - share(x.group) || y.score - x.score);
    return b && a.score === b.score && share(a.group) === share(b.group) ? null : { group: a.group, by: a.by };
  };
}

/** What the owner answered: { yes, no } groups of the book, and the shares as they stood at the first yes. */
export function answeredOf(kind, setup) {
  const g = setup?.groups?.[kind], list = (x) => (Array.isArray(x) ? x.filter((n) => Object.hasOwn(SORTED[kind].groups, n)) : []);
  const yes = list(g?.yes);
  return { yes, no: list(g?.no), shares: yes.length && g.shares && typeof g.shares === "object" ? g.shares : null };
}
/** Read by the shares of the first yes, so nothing kept moves to another group because the list grew. */
const sorterFor = (kind, setup, list) => sorter(kind, list, answeredOf(kind, setup).shares ?? undefined);

/** The groups the owner kept, applied: (name) => group | null. */
export function keptGroup(kind, setup, list = []) {
  const yes = new Set(answeredOf(kind, setup).yes);
  if (!yes.size) return null;
  const sort = sorterFor(kind, setup, list);
  return (name) => { const hit = sort(name); return hit && yes.has(hit.group) ? hit.group : null; };
}

/** things: the kind's rows on the map, each with its _title, its property filled where a group was kept or set by hand. */
export function groupsOf(kind, things, setup) {
  const { property } = SORTED[kind], sort = sorterFor(kind, setup, things.map((x) => x._title)), said = answeredOf(kind, setup), no = new Set(said.no), yes = new Set(said.yes);
  const by = new Map(), none = [];
  for (const x of things) {
    const has = x[property] || null, hit = has ? { group: has } : sort(x._title);
    if (!hit) { none.push(x); continue; }
    const state = has ? "kept" : no.has(hit.group) ? "left" : "waiting", k = `${hit.group}\u0000${state}`;
    (by.get(k) ?? by.set(k, { group: hit.group, state, undo: Boolean(has) && yes.has(hit.group), things: [] }).get(k)).things.push(x);
  }
  const order = ["kept", "waiting", "left"];
  return { groups: [...by.values()].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || b.things.length - a.things.length), none };
}
