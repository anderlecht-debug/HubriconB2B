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
 *   exactly(name)         the name as one line of text with only its spelling evened out ("GR 8 BX 100" and "grade 8, box
 *                         of 100"): every word, number, unit and sign, in order. The only pair lib/resolve.js joins by
 *                         itself is two names that read exactly the same this way
 *   differs(a, b)         what one of two read names says and the other does not, in words for the owner
 *   twoCodes(a, b)        whether both are written as codes, no words in either, and are not one code spelled two ways: "RPE-1" and "RPE-12"
 *   nearest(pool, idOf, may)   (read name) => { best, score, next }: the pool's nearest, next being the score of the
 *                         nearest other item (idOf tells items apart; may(name, x) leaves some out)
 *
 * Pure.
 */
import { COVERED, fold, SAME, SAME_THING, slips, stem } from "./trade_words.js";

/** How it is packed or measured says little about what it is; its number is what counts. */
const PACK = new Set(["box", "bx", "case", "cs", "pack", "pk", "pkg", "ct", "count", "pc", "pcs", "piece", "ea", "each", "bag", "bg", "bdl", "bundle", "roll", "rl", "lot", "set", "of", "a", "the", "and", "x", "with", "w", "for", "in", "inch", "ft", "foot", "feet", "gal", "gallon", "gl", "lb", "pound", "oz", "qt", "quart", "pail", "pl", "sht", "dozen", "dz", "per", "by", "ga", "gauge", "awg", "no", "to", "size", "pair", "pr", "bale", "bl", "spool", "gr", "grade", "g", "l", "m", "d", "t", "h", "s", "case"]);
const COUNTED = { half: 0.5, one: 1, two: 2, pair: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, dozen: 12, dz: 12, twenty: 20 };
const SPELT = { ss: "stainless", stl: "steel", brz: "bronze", alum: "aluminum", aluminium: "aluminum", blk: "black", wht: "white", gry: "grey", gray: "grey", whl: "wheel", sch: "schedule", tubing: "tube", dye: "die" };
/** What it is measured in, and how it is sold: a gallon is not a quart, a foot is not an inch, a box is not an each. */
const MEASURE = { gallon: "gallon", gal: "gallon", gl: "gallon", quart: "quart", qt: "quart", pint: "pint", pt: "pint", ounce: "ounce", oz: "ounce", pound: "pound", lb: "pound", lbs: "pound", inch: "inch", in: "inch", foot: "foot", ft: "foot", feet: "foot", yard: "yard", yd: "yard", mm: "mm", cm: "cm", kg: "kg", ml: "ml", liter: "liter", litre: "liter" };
const SOLD = { each: "each", ea: "each", box: "many", bx: "many", case: "many", cs: "many", pack: "many", pk: "many", bag: "many" };
const GARMENT = new Set(["s", "m", "l", "xs", "xl", "xxl", "small", "medium", "large"]);

export function readName(name) {
  let s = ` ${fold(name)} `.replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\bhalf (inch|in)\b/g, "1/2");
  const nums = new Map(), add = (v) => { const to = v < 0.1 ? 1e5 : 1000, k = String(Math.round(v * to) / to); nums.set(k, (nums.get(k) ?? 0) + 1); };
  // "1-1/2", "4 1/2" and "1/2", then what is left
  s = s.replace(/(?:(?<![\d.\/])(\d{1,2})[- ])?(\d+)\/(\d+)(?!\d)/g, (all, whole, a, b) => {
    // "2/50" and "10/12" are two numbers, "3/16" is one; a number of three figures or more before one ("7018 1/8") stands alone
    if (Number(b) === 0) return all;
    if (Number(a) >= Number(b) || Number(b) > 64) { if (whole) add(Number(whole)); add(Number(a)); add(Number(b)); return " "; }
    add(Number(whole ?? 0) + Number(a) / Number(b));
    return " ";
  });
  s = s.replace(/\d*\.\d+|\d+/g, (v) => { add(Number(v)); return " "; });
  const words = [], written = new Map(), letters = new Set(), units = new Set(), sold = new Set(), sizes = new Set();
  // any alphabet: a word it cannot read is still a word
  for (const w of s.split(/[^\p{L}]+/u).filter(Boolean)) {
    if (COUNTED[w] && !nums.has(String(COUNTED[w]))) add(COUNTED[w]);
    // the letter in "B48" or "gloves, M": it says which one
    if (w.length === 1 && w !== "x") letters.add(w);
    if (MEASURE[w]) units.add(MEASURE[w]);
    if (SOLD[w]) sold.add(SOLD[w]);
    if (GARMENT.has(w)) sizes.add(w[0] === "x" ? w : w[0]);
    if (PACK.has(w)) continue;
    const x = SPELT[w] ?? stem(w);
    if (x.length > 1 && !words.includes(x)) { words.push(x); written.set(x, w); }
  }
  return { name, words, written, nums, letters, units, sold, sizes, holds: phrasesIn(words) };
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
  const over = (x, y) => [...x.nums].reduce((n, [k, c]) => n + Math.max(0, c - (y.nums.get(k) ?? 0)), 0), other = (p, q) => [...p].some((l) => !q.has(l));
  const onlyA = over(a, b), onlyB = over(b, a);
  if (onlyA && onlyB) return 0;
  // the same number of another measure, another way it is sold, another size to wear
  if (["units", "sold", "sizes"].some((k) => other(a[k], b[k]) && other(b[k], a[k]))) return 0;
  if (!a.words.length || !b.words.length) return 0;
  const [A, B] = met(a, b);
  const share = (words, m) => words.reduce((s, w) => s + (m.get(w) ?? 0), 0) / words.length;
  const x = share(a.words, A), y = share(b.words, B);
  if (!x || !y) return 0;
  // what the shorter name says must be there; what only the longer one says costs less
  let words = 0.65 * Math.max(x, y) + 0.35 * Math.min(x, y);
  if ((a.words.some((w) => !A.get(w)) && b.words.some((w) => !B.get(w))) || (other(a.letters, b.letters) && other(b.letters, a.letters))) words *= INSTEAD;
  const all = [...a.nums.values()].reduce((s, c) => s + c, 0) + onlyB, shared = all - onlyA - onlyB;
  return all ? 0.7 * words + 0.3 * (shared / all) : 0.9 * words;
}

/**
 * A name with only its spelling evened out: capitals, commas, plurals, "GR" for "grade" and "100BX" for "100 box". Order,
 * units, signs and every letter it cannot read stay, because each can make it another product: a gallon and a quart,
 * M8 x 20 and M20 x 8, 1/2 x 5 grade 8 and 1/2 x 8 grade 5, -20 and 20.
 */
export function exactly(name) {
  const s = fold(name).replace(/[×✕]/g, "x").replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/(\d)\s*(?:"|\u201d|'')/g, "$1 inch ").replace(/(\d)\s*['\u2019]/g, "$1 foot ");
  return (s.match(/\d*\.\d+|\d+|\p{L}+|[^\s\d\p{L}]/gu) ?? []).map((t, i, all) => {
    // "0.50" is ".5"; "00" is a wire size and "007" a part number, not 0 and 7
    if (/\d/.test(t)) return t.includes(".") ? String(Number(t)) : t;
    if (/\p{L}/u.test(t)) return t === "of" || t === "the" ? "" : SAME[t] ?? (t === "dye" ? t : SPELT[t]) ?? (/[^s]s$/.test(t) && t.length > 3 ? t.slice(0, -1) : t);
    // a dash says something beside a number ("3/8-16", "-20") and nothing between two words
    return ",;:()[].'\"\u201c\u201d\u2019*".includes(t) || (t === "-" && !/\d/.test(all[i + 1] ?? "")) ? "" : t;
  }).filter(Boolean).join(" ");
}

/** A code: one word with a figure and a letter in it ("RPE-12", "HK5"). */
const A_CODE = /^(?=\S*\d)(?=\S*[A-Za-z])[\w./#-]{2,24}$/, spelt = (code) => fold(code).replace(/[^a-z0-9]+/g, " ").replace(/(?<=\D|^)0+(?=\d)/g, "").replace(/ /g, "");
/** Codes that differ are two items, however near they look: nothing in "RPE-1" says it is short for "RPE-12". */
export const twoCodes = (a, b) => A_CODE.test(String(a ?? "").trim()) && A_CODE.test(String(b ?? "").trim()) && spelt(a) !== spelt(b);
const listed = (xs) => xs.slice(0, 3).map((x) => `“${x}”`).join(", ");
export function differs(a, b) {
  const [A, B] = met(a, b);
  const others = (x, y) => ["units", "letters", "sizes"].flatMap((k) => [...x[k]].filter((v) => !y[k].has(v)));
  const only = (x, m, y) => [...x.words.filter((w) => !m.get(w)).map((w) => x.written.get(w)), ...others(x, y), ...[...x.nums].filter(([k, c]) => c > (y.nums.get(k) ?? 0)).map(([k]) => k)];
  // "145s" is how many of them: that s is no word, and never stands in quotes as what one name says
  const once = (xs, x) => [...new Set(xs)].filter((w) => !(w === "s" && /\d['’]?s\b/i.test(x.name)));
  const says = [["first", once(only(a, A, b), a)], ["second", once(only(b, B, a), b)]].filter(([, xs]) => xs.length).map(([which, xs]) => `only the ${which} says ${listed(xs)}`);
  const sorted = (x) => exactly(x.name).split(" ").filter((t) => t !== "/").sort().join(" ");
  return says.join("; ") || (sorted(a) === sorted(b) ? "the same words and numbers, in another order" : "the same words and numbers, written another way: check the sizes and the units");
}

/** Offered to the owner from this likeness, when it is this far clear of the next item. */
export const OFFER = 0.65, CLEAR = 0.05;
/** How many of the pool's names are weighed against each one, and a start of a word so common it finds nothing. */
const KEYS = 40, COMMON = 1000;
export function nearest(pool, idOf = (x) => x, may = () => true) {
  // only names that share a word's first two letters or a number are set beside each other
  const at = new Map(), keysOf = (r) => [...r.words.map((w) => w.slice(0, 2)), ...[...r.nums.keys()].map((n) => `#${n}`)];
  pool.forEach((r, i) => new Set(keysOf(r)).forEach((k) => (at.get(k) ?? at.set(k, []).get(k)).push(i)));
  for (const [k, l] of at) at.set(k, Int32Array.from(l));
  const share = new Float64Array(pool.length), seen = new Int32Array(pool.length);
  return (r) => {
    const reach = new Set(keysOf(r));
    let n = 0;
    for (const k of r.holds.keys()) { const [l, i] = k.split(":").map(Number); for (const p of LISTS[l][i]) for (const w of p) reach.add(w.slice(0, 2)); }
    const lists = [...reach].map((k) => at.get(k)).filter(Boolean).sort((x, y) => x.length - y.length);
    for (const l of lists) { if (l.length > COMMON && n >= KEYS) break; const v = 1 / Math.sqrt(l.length); for (let j = 0; j < l.length; j++) { const i = l[j]; if (!share[i]) seen[n++] = i; share[i] += v; } }
    // the most shared first, and of two that share as much the first in the pool: the KEYS best so far, in order
    const top = [];
    for (let j = 0; j < n; j++) {
      const i = seen[j], s = share[i], full = top.length === KEYS, last = top[top.length - 1];
      if (full && (s < share[last] || (s === share[last] && i > last))) continue;
      let at = full ? KEYS - 1 : top.length;
      for (; at > 0 && (share[top[at - 1]] < s || (share[top[at - 1]] === s && top[at - 1] > i)); at--) top[at] = top[at - 1];
      top[at] = i;
    }
    for (let j = 0; j < n; j++) share[seen[j]] = 0;
    const near = top.map((i) => pool[i]).filter((x) => may(r, x)).map((to) => ({ to, score: likeness(r, to) })).filter((x) => x.score).sort((x, y) => y.score - x.score);
    const next = near.find((x) => idOf(x.to) !== idOf(near[0].to));
    return { best: near[0]?.to ?? null, score: near[0]?.score ?? 0, next: next?.score ?? 0 };
  };
}
