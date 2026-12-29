/**
 * What a person means by the words they type, for the search box (lib/ontology_search.js; docs/build/ONTOLOGY.md,
 * "Search by meaning"). An owner asks for "bolts"; the invoice says "Hex cap screws, 1/2-13 x 2". Three things join the
 * two, with no outside service and no cost:
 *
 *   the trade's words    lib/trade_book.js: words for one thing, and the things a wider word covers
 *   how it is written    a plural, a unit ("5 gallon", "5 gal", "20a", "20 amp"), a hyphen, one word or two
 *   a slip               one letter out in a word of five or more, two in eight or more ("hydrolic"), and only when
 *                        nothing in the business and nothing in the book is spelled the way it was typed
 *
 *   nameWords(name)              a name as the words it is matched by
 *   reader(names)                (words) => meant | null: what was typed, read against every name in the business
 *   meets(meant, name words)     null, or { said, as, slipped }: the first word read another way ({} when none was)
 *   names(meets' answer, title)  whether that word is what the thing is ("Steel pail, 5 gal"), not how it comes
 *                                ("Epoxy primer, 5 gal pail"): what comes before the first comma
 *
 * Every part of what was typed must be met, so "1/2 bolts" is the half-inch ones only. Pure.
 */
import { COVERS, SAME_WORDS } from "./trade_book.js";

/** A file writes the same few thousand names on every line, so each is folded once: at most FOLDED of them, none of them long. */
const FOLDED = 50_000, folded = new Map(), PLAIN = /^[!-~]+(?: [!-~]+)*$/;
export function fold(s) {
  const text = String(s ?? ""), had = folded.get(text);
  if (had !== undefined) return had;
  // plain letters with one space between words, as nearly every name is, have only their capitals to lose
  const out = PLAIN.test(text) ? text.toLowerCase() : text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\uFDD0-\uFDD3]/g, "").replace(/\s+/g, " ").trim();
  if (text.length <= 200) { if (folded.size >= FOLDED) folded.clear(); folded.set(text, out); }
  return out;
}
/** How a product's name is said in words, whoever wrote it: "bx" is "box", "pk" is "pack", "gr" is "grade"; "of" and commas say nothing. */
export const SAME = { bx: "box", bxs: "box", pk: "pack", pkg: "pack", gr: "grade", ea: "each", ct: "count", pc: "piece", pcs: "piece", ft: "foot", in: "inch", gal: "gallon", lb: "pound", lbs: "pound" };
export const QUIET = new Set(["of", "a", "the", "and", "x", "with"]);
const UNIT = { a: "amp", amps: "amp", v: "volt", volts: "volt", w: "watt", in: "inch", ft: "foot", feet: "foot", gal: "gallon", lb: "pound", lbs: "pound", oz: "ounce", awg: "gauge", ga: "gauge" };
const HALVES = { half: "1/2", quarter: "1/4", "three quarter": "3/4" };
/** One word spelled two ways. */
const SPELT = { aluminium: "aluminum", gray: "grey", colour: "color", mould: "mold", fibre: "fiber", guage: "gauge", tubing: "tube", tyre: "tire", barbeque: "barbecue", bbq: "barbecue" };
// "inch" too: "1/2 inch plywood" is "Plywood, 1/2 CDX"
const ASIDE = new Set(["inch", "any", "all", "our", "my", "some", "for", "to", "who", "what", "buy", "stuff"]);
const LONGEST = 5;

/** A word without its plural. */
export function stem(w) {
  if (w.length < 4 || /\d/.test(w) || /(ss|us|is)$/.test(w)) return w;
  // "ties" is "tie"; "batteries" is "battery", and "hoodies" and "hoodie" are one word
  if (/[^aeiou]ies?$/.test(w) && w.length > 4) return w.replace(/ies?$/, "y");
  if (/(s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (/oes$/.test(w)) return w.slice(0, -2);
  return w.endsWith("s") ? w.slice(0, -1) : w;
}
const reads = (w) => { const s = stem(UNIT[w] && w.length > 1 ? UNIT[w] : SAME[w] ?? w); return SPELT[s] ?? s; };
/** The words in the order written, each as [what it is read as, what was written]: "20a" is two, a hyphen between letters is a space. */
function lex(text) {
  return fold(text).replace(/\b(half|quarter|three quarter) inch\b/g, (_, w) => `${HALVES[w]} inch`).replace(/([a-z])-(?=[a-z])/g, "$1 ").replace(/(\d)\s*["\u201d]/g, "$1 inch ").replace(/[,;()"\u201c\u201d]/g, " ").split(/\s+/)
    .map((w) => w.replace(/^'|[.'?!]+$/g, "")).filter((w) => w && !QUIET.has(w))
    .flatMap((w) => { const m = /^([\d./-]*\d)([a-z]+)$/.exec(w); return m && UNIT[m[2]] ? [[m[1], m[1]], [UNIT[m[2]], m[2]]] : [[reads(w), w]]; });
}
const split = (text) => lex(text).map(([w]) => w);

export function nameWords(name) {
  const words = split(name), all = new Set(words);
  // "cut off" is also "cutoff"
  words.forEach((w, i) => { if (i && !/\d/.test(w + words[i - 1])) all.add(words[i - 1] + w); });
  return all;
}

const phrase = (p) => split(p).join(" ");
/** Every phrase of the book to the phrases that meet it, each a list of words. */
const MEANS = (() => {
  const m = new Map(), add = (k, v) => { if (k !== v) (m.get(k) ?? m.set(k, new Set()).get(k)).add(v); };
  const groups = SAME_WORDS.map((g) => g.map(phrase));
  for (const g of groups) for (const a of g) for (const b of g) add(a, b);
  // a wider word reaches what it covers, and the other words for each of those
  for (const [wide, things] of Object.entries(COVERS)) for (const t of things.map(phrase)) {
    add(phrase(wide), t);
    for (const g of groups) if (g.includes(t)) g.forEach((o) => add(phrase(wide), o));
  }
  return new Map([...m].map(([k, v]) => [k, [...v].map((p) => p.split(" "))]));
})();
/** Letters dropped, added, changed or swapped between two words, or Infinity past max. */
export function slips(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return Infinity;
  let two = [], one = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
    }
    two = one; one = row;
  }
  return one[b.length] <= max ? one[b.length] : Infinity;
}
/** The words for one thing only, as [[phrase, phrase]...] with each a list of words: what lib/same_item.js reads a second name by. */
export const SAME_THING = SAME_WORDS.map((g) => g.map((p) => split(p)));
/** What a wider word covers, the same way: "bolt" to "cap screw". */
export const COVERED = Object.entries(COVERS).map(([wide, things]) => [split(wide), things.map((t) => split(t))]);
const BOOK_WORDS = new Set([...MEANS.keys()].flatMap((k) => k.split(" ")));

/** A size is met by the same size at a word's start: "1/2" by "1/2-13", never by "1-1/2" or "1/20". */
const sized = (t, w) => w === t || (w.startsWith(t) && !/[\d./]/.test(w[t.length]));
const has = (words, t) => (/\d/.test(t) ? [...words].some((w) => sized(t, w)) : words.has(t));

/** What was typed, read against the business's own words, or null when a word is nowhere in it or in the book. */
export function reader(names) {
  const known = new Set();
  for (const n of names) for (const w of n) known.add(w);
  const near = new Map();
  const slip = (w) => {
    if (w.length < 4 || /\d/.test(w)) return null;
    if (!near.has(w)) {
      let best = null, least = Infinity;
      // the business's own words first: a tie goes to them
      for (const k of [...known, ...BOOK_WORDS]) {
        if (k.length < 4 || k[0] !== w[0] || /\d/.test(k)) continue;
        const d = slips(w, k, w.length >= 8 ? 2 : 1);
        // in a word of four, only two letters swapped ("frok") or one left out ("elbo"): one changed is as often another word ("tank", "tack")
        if (w.length < 5 && k.length !== w.length + 1 && [...w].sort().join("") !== [...k].sort().join("")) continue;
        if (d < least) { best = k; least = d; }
      }
      near.set(w, best);
    }
    return near.get(w);
  };
  const sure = (w) => ASIDE.has(w) || has(known, w) || BOOK_WORDS.has(w);
  return (typed) => {
    const all = lex(typed).slice(0, 12), words = [];
    // "dry wall" is "drywall" when the business has the one word and not the two
    for (const [w, raw] of all) {
      const last = words.at(-1);
      if (last && !(has(known, last.w) && has(known, w)) && (known.has(last.w + w) || BOOK_WORDS.has(last.w + w))) words[words.length - 1] = { w: last.w + w, raw: `${last.raw} ${raw}` };
      else words.push({ w, raw });
    }
    for (const x of words) if (!sure(x.w)) { const k = slip(x.w); if (k) { x.w = k; x.slipped = true; } }
    const meant = [];
    for (let i = 0; i < words.length;) {
      let n = Math.min(LONGEST, words.length - i);
      while (n > 1 && !MEANS.has(words.slice(i, i + n).map((x) => x.w).join(" "))) n--;
      const part = words.slice(i, i + n);
      // said beside what is wanted, not part of it; but "all thread" is a thing
      if (n === 1 && ASIDE.has(part[0].w)) { i++; continue; }
      const own = part.map((x) => x.w), any = MEANS.get(own.join(" ")) ?? [];
      if (!any.length && !has(known, own[0])) return null;
      meant.push({ said: part.map((x) => x.raw).join(" "), own, any, slipped: part.some((x) => x.slipped) });
      i += n;
    }
    return meant.length ? meant : null;
  };
}

export function meets(meant, words) {
  let first = {};
  for (const m of meant) {
    const own = m.own.every((w) => has(words, w)), as = own ? m.own : m.any.find((p) => p.every((w) => has(words, w)));
    if (!as) return null;
    if ((!own || m.slipped) && !first.said) first = { said: m.said, as, slipped: m.slipped };
  }
  return first;
}

export const names = (m, title) => { const head = nameWords(String(title).split(",")[0]); return !m.as || m.as.every((w) => has(head, w)); };
