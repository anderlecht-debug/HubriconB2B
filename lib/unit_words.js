/**
 * The words a file uses for a unit, read (docs/build/DOCUMENTS.md, "Boxes and eaches"): what an importer needs of a unit
 * column, apart from lib/units.js so the first screen of /start loads only this. Pure.
 *
 *   unitOf(text)       "BX/100" -> { word: "bx", per: 100, n: 100 }; "EA" -> { word: "ea", per: 1 }; "50 LB BAG" -> { word: "bg",
 *                      n: 50, of: "lb" }; null where it says nothing. per: how many single ones, where that is said
 *   packsIn(text)      every way a name says what is in one: "54in x 150ft", "36/1 LB", "12/750ML", "10 DZ/CS", "50#", each as unitOf
 *   inOne(u, base, own)   how many of what an item is sold by are in one u, by what u itself says: every reading of it, [] where
 *                      it doesn't say. A dozen of what is sold by the pair is 12 pairs or 6
 *   packIn(text)       how many a name says are in one: "box of 100", "100/BX", "CS 24"; null where it doesn't
 *   qtyOf(text)        "2 BX" -> { qty: 2, unit: "BX" }, for a file that writes the unit beside the number
 *   unitColumn(header, rows, taken)   which column holds the unit, by its heading and its words; -1 where none does
 */
const WORDS = { ea: "ea each pc pcs pce piece pieces unit units un u single singles no nos item items", bx: "bx box boxes bxs", cs: "cs cse case cases ca", ct: "ctn ctns carton cartons crt", pk: "pk pkg pkgs pack packs package packet pks pkt", bg: "bg bag bags sack sacks sk", rm: "rm rms ream reams", sl: "sl slv sleeve sleeves",
  rl: "rl roll rolls rol", dz: "dz doz dozen dozens dzn", pr: "pr pair pairs prs", gr: "gr gro gross grs", c: "c hundred cpc", m: "m thousand mpc", plt: "plt pallet pallets skid", dr: "dr drum drums", lb: "lb lbs pound pounds #", kg: "kg kgs kilo kilos kilogram kilograms", g: "gm gms gram grams", oz: "oz ounce ounces", ton: "ton tons", cwt: "cwt", gal: "gal gallon gallons gl", qt: "qt qts quart quarts", pt: "pt pint pints", ml: "ml", floz: "floz",
  sf: "sf sqft", sy: "sy sqyd", pl: "pail pails bucket buckets pl", ft: "ft foot feet lf", in: "inch inches", yd: "yd yard yards", mt: "mtr meter meters metre metres", bdl: "bdl bundle bundles", set: "set sets kit kits", tray: "tray trays tr flat flats", jar: "jar jars", btl: "btl bottle bottles", can: "can cans", tub: "tub tubs", sh: "sht sheet sheets", keg: "keg kegs", reel: "reel reels spool spools", tube: "tube tubes tb", l: "ltr litre liter litres liters" };
const KNOWN = new Map(Object.entries(WORDS).flatMap(([k, ws]) => ws.split(" ").map((w) => [w, k])));
const HOLDS = { ea: 1, dz: 12, pr: 2, gr: 144, c: 100, m: 1000 };
/** Measures of one thing, each as how many of the first of its kind it is: a pound, a gallon, a foot, a square foot. */
const SIZE = { lb: ["lb", 1], oz: ["lb", 1 / 16], kg: ["lb", 2.20462], g: ["lb", 0.00220462], ton: ["lb", 2000], cwt: ["lb", 100], gal: ["gal", 1], qt: ["gal", 1 / 4], pt: ["gal", 1 / 8], floz: ["gal", 1 / 128], l: ["gal", 0.264172], ml: ["gal", 0.000264172],
  ft: ["ft", 1], in: ["ft", 1 / 12], yd: ["ft", 3], mt: ["ft", 3.28084], sf: ["sf", 1], sy: ["sf", 9] };
/** A word that is a size of something and nothing it comes in. */
export const measure = (word) => Object.hasOwn(SIZE, word ?? "");
/** Words for something more than one of a thing comes in. */
const PACKS = "bx|box(?:es)?|cs|case|cases|ctn|carton|cartons|pk|pkg|pack|packs|bg|bag|bags|bdl|bundle|tray|sleeve|sleeves|sl|ream|reams";
const SAID = { bx: "box", cs: "case", ct: "carton", pk: "pack", bg: "bag", rm: "ream", sl: "sleeve", rl: "roll", dz: "dozen", pr: "pair", gr: "gross", c: "hundred", m: "thousand", plt: "pallet", dr: "drum", pl: "pail", tub: "tub", jar: "jar", btl: "bottle", can: "can", tube: "tube", lb: "pound", kg: "kilo", oz: "ounce", gal: "gallon", qt: "quart", ft: "foot", yd: "yard", ton: "ton", sh: "sheet", sf: "square foot", bdl: "bundle", tray: "tray", keg: "keg", reel: "reel", set: "set" };
/** A unit as a sentence says it. */
export const unitSaid = (word) => SAID[word] ?? null;

const kept = new Map();
/** The pieces of a unit as it is typed: words and numbers, "50LB/BG" as 50, lb, bg. "sq ft" is one word. */
const pieces = (s) => s.replace(/\bsq\.?\s*f(?:ee)?t\b/g, "sqft").replace(/\bfl\.?\s*oz\b/g, "floz").match(/\d+(?:\.\d+)?|[a-z]+|#|["']|\//g) ?? [];
const COUNT_WORDS = new Set(["ct", "count", "cnt"]);
/**
 * One pack read off its pieces, or null: a word alone, a pack and how many of what, or how many of what and the pack. 36/1 LB is
 * 36 of 1 lb: n 36, of what is sold, each { n: 1, of: "lb" }.
 */
function packOf(xs) {
  const num = (x) => (/^\d/.test(x ?? "") ? Number(x) : null), word = (x) => (COUNT_WORDS.has(x) ? "ea" : KNOWN.get(x) ?? null), skip = new Set(["/", "of", "per", "x", "a", "to"]), t = xs.filter((x) => !skip.has(x)), slash = xs[1] === "/" && num(xs[0]) != null && num(xs[2]) != null;
  const one = (w, n = null, of = null, each = null) => ({ word: w, n, of, ...(each ? { each } : {}) });
  if (!t.length || t.some((x) => num(x) == null && !word(x))) return null;
  // "gr" is a gross, and fifty of them or more are grams
  const k = t.map((x, i) => num(x) ?? (x === "gr" && num(t[i - 1]) >= 50 ? "g" : word(x))), is = (...as) => k.length === as.length && as.every((a, i) => (a === 0 ? typeof k[i] === "number" && k[i] > 0 : typeof k[i] === "string"));
  // "carton" is ct too: after a number and at the end it counts, and "100 CTN" is a carton of them
  if (is(1)) return one(k[0]);
  if (is(1, 1)) return Object.hasOwn(HOLDS, k[0]) && k[0] !== "ea" ? one(k[0], HOLDS[k[0]], k[1]) : null;
  if (is(0, 1)) return Object.hasOwn(HOLDS, k[1]) || measure(k[1]) ? one(null, k[0], k[1]) : one(k[1], k[0]);
  if (is(1, 0)) return one(k[0], k[1]);
  if (is(1, 0, 1)) return one(k[0], k[1], k[2]);
  if (is(0, 1, 1)) return one(k[2], k[0], k[1]);
  if (slash && is(0, 0, 1)) return one(null, k[0], null, { n: k[1], of: k[2] });
  if (slash && is(0, 0, 1, 1)) return one(k[3], k[0], null, { n: k[1], of: k[2] });
  if (is(1, 0, 0, 1)) return one(k[0], k[1], null, { n: k[2], of: k[3] });
  return null;
}
export function unitOf(text) {
  const s = String(text ?? "").trim().toLowerCase();
  if (!s || s.length > 30) return null;
  if (kept.has(s)) return kept.get(s);
  // a word, a number, or both, whichever comes first: "BX/100", "100/bx", "case of 24", "PK-10", "bx100", "50 lb bag", "DZPR"
  const glued = s.match(/^(dz|doz|gr|c|m)(pr|prs|ea|pc|pcs)$/), u = /^[a-z0-9#\s./:()@,-]+$/.test(s) ? packOf(pieces(glued ? `${glued[1]} ${glued[2]}` : s.replace(/(\d),(?=\d{3})/g, "$1"))) : null;
  let out = null;
  if (u) {
    // "100 ea" and "24 ct" are a pack of them; "1 lb" is a pound
    const word = u.word ?? (u.n === 1 && u.of ? u.of : "pk"), n = u.word == null && u.n === 1 && u.of ? null : u.n, holds = HOLDS[word], ones = u.of ? HOLDS[u.of] : 1;
    // 24 to a dozen can't be, and 12 to a dozen is a dozen
    const per = n == null ? holds ?? null : u.each ? (u.each.of === "ea" ? n * u.each.n : n) : holds > 1 ? (n === holds && !(ones > 1) ? holds : u.of ? holds * ones : null) : word === "ea" ? n : ones ? n * ones : null;
    out = { word: word === "ea" && n > 1 ? "pk" : word, per, ...(n != null ? { n, ...(u.of ? { of: u.of } : {}), ...(u.each ? { each: u.each } : {}) } : {}) };
  }
  if (kept.size > 2000) kept.clear();
  kept.set(s, out);
  return out;
}
/** What a name's words may come in: "nails 100" says nothing of a pack, and "nails box of 100" does. */
const PACKED = new RegExp(`^(?:${PACKS}|roll|rl|drum|dr|pail|reel|sheet|sht|tub|jar|spool|bucket|keg)s?$`);
const feet = (n, u) => n * (u === "in" || u === '"' ? 1 / 12 : u === "yd" ? 3 : 1);
/** The words and numbers of a name with what stands between them. A number that is part of another, as in 4-1/2, 3/8-16 or 2-214, is none, and so is a number of a kind (#10). */
function tokens(s) {
  return [...s.replace(/\bsq\.?\s*f(?:ee)?t\b/g, "sqft").replace(/\bfl\.?\s*oz\b/g, "floz").matchAll(/\d*\.?\d+|[a-z]+|#|["']/g)].map((m, i, all) => {
    const from = m.index, to = from + m[0].length, num = /\d/.test(m[0]), before = s.slice(Math.max(0, from - 2), from), after = s.slice(to, to + 2), last = all[i - 1];
    return { t: m[0], num, bad: num && (m[0][0] === "." || /[\d]-$|[.\d]\.$|#$/.test(before) || /^[-.]\d/.test(after)), gap: last ? s.slice(last.index + last[0].length, from) : null };
  });
}
export function packsIn(text) {
  const s = String(text ?? "").toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").replace(/\bsq\.?\s*f(?:ee)?t\b/g, "sqft").replace(/\bfl\.?\s*oz\b/g, "floz"), out = [];
  // "Blank tee black DZ": the last word alone, where it is a number of them
  const last = s.trim().match(/\s(dz|doz|dozen|gross)\.?$/);
  if (last) out.push({ word: KNOWN.get(last[1]), per: HOLDS[KNOWN.get(last[1])], n: null });
  if (!/\d/.test(s)) return out;
  const ts = tokens(s), glue = /^\s*(?:[/(.-]\s*)?$/;
  for (let i = 0; i < ts.length; i++) {
    // a width and a length, or the two sides of a sheet, in feet where it gives no unit
    const side = (k) => (ts[k]?.num && !ts[k].bad ? { n: Number(ts[k].t), u: /^(?:ft|in|yd|["'])$/.test(ts[k + 1]?.t ?? "") ? ts[k + 1].t : null } : null), a = side(i), x = i + (a?.u ? 2 : 1), b = a && ts[x]?.t === "x" ? side(x + 1) : null;
    if (b) {
      out.push({ word: null, per: null, n: Math.round(feet(a.n, a.u) * feet(b.n, b.u) * 1e6) / 1e6, of: "sf", side: a.u || b.u ? { n: feet(b.n, b.u), of: "ft" } : null });
      i = x + (b.u ? 2 : 1);
      continue;
    }
    if (ts[i].bad || (!ts[i].num && !PACKED.test(ts[i].t))) continue;
    for (let n = 5; n > 1; n--) {
      const w = ts.slice(i, i + n);
      if (w.length < n || w.some((y, k) => y.bad || (k && !glue.test(y.gap))) || !w.some((y) => y.num)) continue;
      const xs = w.flatMap((y, k) => (k && /\//.test(y.gap) ? ["/", y.t] : [y.t])), u = packOf(xs), end = w.at(-1), next = ts[i + n];
      // the last word has to be something it comes in: in "12 oz cup" and "24 ct box" of nothing it is part of the name
      if (!u || u.n == null || !(u.n > 0) || (end.num ? next && (next.t === "x" || (/^(?:in|["'])$/.test(next.t) || measure(KNOWN.get(next.t))) && /^\s?$/.test(next.gap)) : u.word && !PACKED.test(end.t) && !PACKED.test(w[0].t) && !Object.hasOwn(HOLDS, u.word))) continue;
      const half = xs[1] === "/" && u.each && Number(xs[0]) < Number(xs[2]) && Number(xs[0]) % 2 === 1 && [2, 4, 8, 16, 32, 64].includes(Number(xs[2]));
      if (half || u.each?.of === "in") { i += n - 1; break; }
      out.push({ word: u.word, per: null, n: u.n, ...(u.of ? { of: u.of } : {}), ...(u.each ? { each: u.each } : {}) });
      i += n - 1;
      break;
    }
  }
  return out;
}
/**
 * How many of what an item is sold by (base, or null where no file says) are in one u: each way it can be read, [] where u
 * doesn't say. own: how many single ones the shop's own name says are in one of what it sells, as in a pack of 4.
 */
export function inOne(u, base, own = null) {
  if (!u) return [];
  const b = base?.word ?? null, whole = (xs) => [...new Set(xs.filter((x) => x > 0).map((x) => Math.round(x * 1e6) / 1e6))];
  if (u.word === "gr" && u.n == null && measure(b) && SIZE[b][0] === "lb") return inOne({ ...u, word: "g", per: null }, base, own);
  // the same unit on both, size and all: one of theirs is one of yours
  if (b && b === u.word && u.n > 0 && u.n === base.n && u.per === base.per && u.of === base.of) return [1];
  if (u.n == null && b === u.word) return base.n == null || u.per === base.per ? [1] : [];
  /** n of so many `of`, in what it is sold by. */
  const count = (n, of) => {
    if (of == null) return b && HOLDS[b] > 1 ? [n, ...(Number.isInteger(n / HOLDS[b]) ? [n / HOLDS[b]] : [])] : own > 1 && b !== "ea" && Number.isInteger(n / own) ? [n, n / own] : [n];
    if (measure(of)) return b == null ? [n] : measure(b) && SIZE[b][0] === SIZE[of][0] ? [(n * SIZE[of][1]) / SIZE[b][1]] : [];
    if (HOLDS[of]) {
      if (of === b) return [n];
      const ones = n * HOLDS[of];
      if (b == null) return own > 1 && Number.isInteger(ones / own) ? [ones, ones / own] : of === "ea" ? [n] : of === "pr" ? [n, ones] : [ones, n];
      // a dozen of what is sold by the pair: 12 pairs, or 6. A gross of what is sold by the dozen is 12 dozen
      if (HOLDS[b] > 1) return of === "ea" ? count(n, null) : HOLDS[of] > HOLDS[b] && b === "pr" ? [ones, ones / 2] : [ones / HOLDS[b]];
      return b === "ea" ? [ones] : own > 1 && Number.isInteger(ones / own) ? [ones / own, ...(of === "ea" ? [] : [ones])] : of === "ea" ? [] : [ones];
    }
    // so many packs, rolls or jars of it
    return b == null || b === "ea" || of === b ? [n] : [];
  };
  if (u.n == null) return whole(measure(u.word) ? (b == null ? [] : count(1, u.word)) : HOLDS[u.word] > 1 ? count(1, u.word) : u.word === "ea" && (b == null || b === "ea") ? [1] : u.word === "ea" && own > 1 ? [1 / own] : []);
  // 24 to a dozen: one of the two is not what it says
  if (HOLDS[u.word] > 1 && !(u.of && u.n === HOLDS[u.word])) return whole([...count(1, u.word), ...count(u.n, u.of ?? null)]);
  if (u.side && b !== "sf") return b == null ? whole([u.n, u.side.n]) : whole(count(u.side.n, "ft"));
  if (u.of === "sf" && u.side === null && b === "ft") return [];
  if (u.each) {
    const all = count(u.n * u.each.n, u.each.of);
    if (measure(u.each.of)) return measure(b) ? whole(all) : b == null ? whole([u.n, u.n * u.each.n]) : [u.n];
    return whole(b === "ea" ? all : b == null ? [u.n, ...all] : [u.n]);
  }
  return whole(count(u.n, u.of ?? null));
}
const IN_NAME = [new RegExp(`\\b(?:${PACKS})\\.?\\s*(?:of|\\/|-|\\()?\\s*(\\d{1,5})(?![\\d/."'x-])`, "i"), new RegExp(`(?<![\\d/.-])(\\d{1,5})\\s*(?:ea|each|pcs?|ct|count)?\\s*(?:\\/|per|\\s)\\s*(?:${PACKS})\\b`, "i"), /(?<![\d/.-])(\d{1,5})\s*(?:-\s*)?(?:pk|pack|ct|count)\b/i];
export function packIn(text) {
  const s = String(text ?? "");
  if (!/\d/.test(s)) return null;
  for (const rx of IN_NAME) { const n = Number(s.match(rx)?.[1]); if (n > 1) return n; }
  return null;
}
export function qtyOf(text) {
  const s = String(text ?? "").replace(/,/g, "").trim(), m = s.match(/^(-?\d+(?:\.\d+)?|-?\.\d+)\s*([a-z][a-z/0-9. ]{0,12})?$/i);
  if (!m) return { qty: null, unit: null };
  return { qty: Number(m[1]), unit: m[2] && unitOf(m[2]) ? m[2].trim() : null };
}
const NAMES = ["countunit", "countuom", "countum", "countedin", "unitcounted", "onhandunit", "onhanduom", "um", "uom", "unitofmeasure", "unitofmeas", "unitmeasure", "qtyunit", "qtyuom", "orderunit", "orderuom", "purchaseunit", "purchaseuom", "buyunit", "salesunit", "salesuom", "sellunit", "sellinguom", "stockunit", "stockuom", "unit", "units", "per", "measure", "packing"];
export function unitColumn(header, rows, taken = []) {
  const h = header.map((x) => String(x ?? "").toLowerCase().replace(/[^a-z0-9]/g, ""));
  for (const name of NAMES) {
    const i = h.findIndex((x, j) => x === name && !taken.includes(j));
    if (i < 0) continue;
    // "Unit" can hold a price and "Units" a quantity: a column of units holds words
    const said = rows.slice(0, 200).map((r) => String(r[i] ?? "").trim()).filter(Boolean);
    if (said.length && said.filter((x) => unitOf(x)).length * 2 > said.length) return i;
  }
  return -1;
}
/** How many are in one, in a column of its own beside the unit. The surer headings come first: "Pack" is as often the word for what it comes in. */
export const PACK_COLUMN = ["unitsperbox", "unitspercase", "unitsperpack", "qtyperbox", "qtypercase", "qtyperpack", "qtyperunit", "perbox", "percase", "perpack", "piecesperbox", "piecespercase", "eachesperbox", "eachespercase", "eachespercarton", "conversion", "conversionfactor", "unitsperuom", "packsize", "casepack", "casesize", "caseqty", "packqty", "boxqty", "ctnqty", "cartonqty", "pkqty", "csqty", "qtyper", "qtycase", "qtypack", "qtybox", "qtyctn", "unitscase", "unitspack", "eacase", "perctn", "percarton", "innerqty", "innerpack", "inner", "pack"];
/** Which column says how many are in one, -1 where none does. taken: columns that already mean something else. */
export function packColumn(header, taken = []) {
  const h = header.map((x) => String(x ?? "").toLowerCase().replace(/[^a-z0-9]/g, ""));
  for (const name of PACK_COLUMN) { const i = h.findIndex((x, j) => x === name && !taken.includes(j)); if (i >= 0) return i; }
  return -1;
}
/** What such a column holds: "24", "24/CS", "CS 24" or "24 EA". A size a thing comes in ("5 GAL") is no number of them. */
export function packQty(text) {
  const s = String(text ?? "").trim().replace(/,(?=\d{3})/g, ""), n = Number(s), u = s && !(n > 0) ? unitOf(s) : null;
  const k = n > 0 ? n : u?.n != null && !measure(u.of) ? u.per ?? u.n : 0;
  return k > 1 ? k : null;
}
