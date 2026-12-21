/**
 * Whether two names are one item: "Hex cap screws, 3/8-16 x 1-1/2, grade 8, box of 100" on the invoices and "HX CAP SCR
 * 3/8-16X1-1/2 GR8 100/BX" on the supplier's bill (docs/build/ONTOLOGY.md, "One item under two names"). Nothing here
 * joins anything: lib/resolve.js offers the pair and the owner says yes or no.
 *
 *   readName(name)        { name, words, nums, letters, holds }: its words, its numbers (sizes, counts, grades) as
 *                         values, its lone letters, and the trade's phrases it says
 *   likeness(a, b)        0 to 1 for two read names: how much of what each says the other says too, whether in the
 *                         same word, a short form ("SCR", "HYD"), another trade word (lib/trade_book.js) or a slip.
 *                         0 when each has a number the other lacks: 3/8 is not 1/2, and grade 5 is not grade 8
 *   certain(a, b)         the same words and numbers in another order: the only pair lib/resolve.js joins by itself
 *   closest(names, pool, idOf, may)   for each read name, the pool's nearest: { best, score, next }, next being the
 *                         score of the nearest other item (idOf tells items apart; may(name, x) leaves some out)
 *
 * Pure.
 */
import { COVERED, fold, SAME_THING, slips, stem } from "./trade_words.js";

/** How it is packed or measured says little about what it is; its number is what counts. */
const PACK = new Set(["box", "bx", "case", "cs", "pack", "pk", "pkg", "ct", "count", "pc", "pcs", "piece", "ea", "each", "bag", "bg", "bdl", "bundle", "roll", "rl", "lot", "set", "of", "a", "the", "and", "x", "with", "w", "for", "in", "inch", "ft", "foot", "feet", "gal", "gallon", "gl", "lb", "pound", "oz", "qt", "quart", "pail", "pl", "sht", "dozen", "dz", "per", "by", "ga", "gauge", "awg", "no", "to", "size", "pair", "pr", "bale", "bl", "spool", "gr", "grade", "g", "l", "m", "d", "t", "h", "s", "case"]);
const COUNTED = { half: 0.5, one: 1, two: 2, pair: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, dozen: 12, dz: 12, twenty: 20 };
const SPELT = { ss: "stainless", stl: "steel", brz: "bronze", alum: "aluminum", aluminium: "aluminum", blk: "black", wht: "white", gry: "grey", gray: "grey", whl: "wheel", sch: "schedule", tubing: "tube", dye: "die" };

export function readName(name) {
  let s = ` ${fold(name)} `.replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\bhalf (inch|in)\b/g, "1/2");
  const nums = new Map(), add = (v) => { const k = String(Math.round(v * 1000) / 1000); nums.set(k, (nums.get(k) ?? 0) + 1); };
  // "1-1/2", "4 1/2" and "1/2", then what is left
  s = s.replace(/(?:(?<![\d.\/])(\d{1,2})[- ])?(\d+)\/(\d+)(?!\d)/g, (all, whole, a, b) => {
    // "2/50" and "10/12" are two numbers, "3/16" is one; a number of three figures or more before one ("7018 1/8") stands alone
    if (Number(b) === 0) return all;
    if (Number(a) >= Number(b) || Number(b) > 64) { if (whole) add(Number(whole)); add(Number(a)); add(Number(b)); return " "; }
    add(Number(whole ?? 0) + Number(a) / Number(b));
    return " ";
  });
  s = s.replace(/\d*\.\d+|\d+/g, (v) => { add(Number(v)); return " "; });
  const words = [], letters = new Set();
  for (const w of s.split(/[^a-z]+/).filter(Boolean)) {
    if (COUNTED[w] && !nums.has(String(COUNTED[w]))) add(COUNTED[w]);
    // the letter in "B48" or "gloves, M": it says which one
    if (w.length === 1 && w !== "x") letters.add(w);
    if (PACK.has(w)) continue;
    const x = SPELT[w] ?? stem(w);
    if (x.length > 1 && !words.includes(x)) words.push(x);
  }
  return { name, words, nums, letters, holds: phrasesIn(words) };
}

/** The book's phrases, each found by its first word, as [list, group, place in the group]. */
const BY_FIRST = new Map();
const LISTS = [SAME_THING, COVERED.map(([wide, things]) => [wide, ...things])];
LISTS.forEach((list, l) => list.forEach((g, i) => g.forEach((p, j) => (BY_FIRST.get(p[0]) ?? BY_FIRST.set(p[0], []).get(p[0])).push([l, i, j]))));
/** Which of them a name says: { "list:group": [place, ...] }. */
function phrasesIn(words) {
  const out = new Map();
  for (const w of words) for (const [l, i, j] of BY_FIRST.get(w) ?? []) if (LISTS[l][i][j].every((x) => words.includes(x))) (out.get(`${l}:${i}`) ?? out.set(`${l}:${i}`, []).get(`${l}:${i}`)).push(j);
  return out;
}

/** "scr" for "screw", "hyd" for "hydraulic": its letters in order, from the same first letter. */
function shortFor(a, b) {
  if (a.length < 2 || a.length >= b.length || a[0] !== b[0]) return false;
  if (b.startsWith(a)) return a.length > 2 || b.length < 6;
  let i = 0;
  for (const c of b) if (c === a[i]) i++;
  // a short form drops its vowels ("hx", "whl", "brz"), all but one just after the first letter ("corr")
  return i === a.length && !/[aeiou]/.test(a.slice(2));
}
const nearWord = (a, b) => (a === b ? 1 : shortFor(a, b) || shortFor(b, a) ? 0.85 : Math.min(a.length, b.length) >= 5 && a[0] === b[0] && slips(a, b, 1) <= 1 ? 0.85 : 0);

/** Which words of each side are met, and how well. */
function met({ words: a, holds: holdsA }, { words: b, holds: holdsB }) {
  const A = new Map(), B = new Map();
  const mark = (m, w, v) => { if ((m.get(w) ?? 0) < v) m.set(w, v); };
  for (const x of a) for (const y of b) { const v = nearWord(x, y); if (v) { mark(A, x, v); mark(B, y, v); } }
  // one word or two: "carwash", "wearplt"
  for (const [p, q, P, Q] of [[a, b, A, B], [b, a, B, A]]) for (let i = 1; i < p.length; i++) {
    const both = p[i - 1] + p[i];
    for (const y of q) if (y.length > 4 && !Q.get(y) && nearWord(both, y)) { mark(P, p[i - 1], 0.9); mark(P, p[i], 0.9); mark(Q, y, 0.9); }
  }
  for (const [k, inA] of holdsA) {
    const inB = holdsB.get(k);
    if (!inB) continue;
    const [l, i] = k.split(":").map(Number), g = LISTS[l][i];
    // in a list of wider words the first is the wide one: it meets each thing under it, and those do not meet each other
    for (const j of inA) for (const n of inB) if (j !== n && (l === 0 || j === 0 || n === 0)) { g[j].forEach((w) => mark(A, w, l ? 0.7 : 0.9)); g[n].forEach((w) => mark(B, w, l ? 0.7 : 0.9)); }
  }
  return [A, B];
}

/** Each says a word the other does not: "king" beside "queen", "wax" beside "soap". */
const INSTEAD = 0.75;

export function likeness(a, b) {
  const over = (x, y) => [...x.nums].reduce((n, [k, c]) => n + Math.max(0, c - (y.nums.get(k) ?? 0)), 0);
  const onlyA = over(a, b), onlyB = over(b, a);
  if (onlyA && onlyB) return 0;
  if (!a.words.length || !b.words.length) return 0;
  const [A, B] = met(a, b);
  const share = (words, m) => words.reduce((s, w) => s + (m.get(w) ?? 0), 0) / words.length;
  const x = share(a.words, A), y = share(b.words, B);
  if (!x || !y) return 0;
  // what the shorter name says must be there; what only the longer one says costs less
  let words = 0.65 * Math.max(x, y) + 0.35 * Math.min(x, y);
  const other = (p, q) => [...p].some((l) => !q.has(l));
  if ((a.words.some((w) => !A.get(w)) && b.words.some((w) => !B.get(w))) || (other(a.letters, b.letters) && other(b.letters, a.letters))) words *= INSTEAD;
  const all = [...a.nums.values()].reduce((s, c) => s + c, 0) + onlyB, shared = all - onlyA - onlyB;
  return all ? 0.7 * words + 0.3 * (shared / all) : 0.9 * words;
}

/** The same words and the same numbers, only ordered or packed in other words: safe to join without asking. */
export function certain(a, b) {
  const all = (x, y) => x.words.every((w) => y.words.includes(w)) && [...x.nums].every(([k, c]) => y.nums.get(k) === c) && [...x.letters].every((l) => y.letters.has(l));
  return a.words.length > 0 && all(a, b) && all(b, a);
}

/** Offered to the owner from this likeness, when it is this far clear of the next item. */
export const OFFER = 0.65, CLEAR = 0.05;
/** How many of the pool's names are weighed against each one. */
const KEYS = 40;
export function closest(names, pool, idOf = (x) => x, may = () => true) {
  // only names that share a word's first two letters or a number are set beside each other
  const at = new Map(), keysOf = (r) => [...r.words.map((w) => w.slice(0, 2)), ...[...r.nums.keys()].map((n) => `#${n}`)];
  pool.forEach((r, i) => new Set(keysOf(r)).forEach((k) => (at.get(k) ?? at.set(k, []).get(k)).push(i)));
  return names.map((r) => {
    const count = new Map();
    const reach = new Set(keysOf(r));
    for (const k of r.holds.keys()) { const [l, i] = k.split(":").map(Number); for (const p of LISTS[l][i]) for (const w of p) reach.add(w.slice(0, 2)); }
    for (const k of reach) { const l = at.get(k) ?? []; for (const i of l) count.set(i, (count.get(i) ?? 0) + 1 / Math.sqrt(l.length)); }
    const near = [...count].sort((x, y) => y[1] - x[1]).slice(0, KEYS).map(([i]) => pool[i]).filter((x) => may(r, x)).map((to) => ({ to, score: likeness(r, to) })).filter((x) => x.score).sort((x, y) => y.score - x.score);
    const next = near.find((x) => idOf(x.to) !== idOf(near[0].to));
    return { best: near[0]?.to ?? null, score: near[0]?.score ?? 0, next: next?.score ?? 0 };
  });
}
