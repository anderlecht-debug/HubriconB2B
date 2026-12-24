/**
 * What is hidden from somebody stays hidden wherever it is copied (docs/build/BUILDER.md, section 7). The owner duplicates a job whose note holds a price,
 * or a second piece carries that note: on the server, every value a save puts anywhere is set beside the boxes of this business that are hidden from
 * somebody, and one that holds what stands in one of them takes the mark of money itself (manifest.js inBoxes).
 *
 *   hiddenOf({ entries, shape, seat })     what stands hidden, and this person can read: null where nothing does. Somebody who can't read a box can't have
 *                                          copied it, and is never told by what is hidden here that a guess of theirs was right
 *       .holds(def, p, v)                  whether v, about to stand in that property, holds the words or the figure of one of them
 *       .twin(kind, row)                   the properties in which this new thing repeats a hidden box, being a copy of the whole thing that has it
 *       .named(v)                          whether v says a hidden figure as money: for the name a thing goes by, which everybody reads
 *
 * A plain small number is no match by itself: 45 is a price here and a count there. It counts where it is said as money, or where the whole thing was copied.
 */
import { fold } from "../ontology.js";
import { isMoney } from "./manifest.js";
import { MEASURED, saysMoney } from "./figures.js";

const FIGURE = /(?<![\d.,])\d[\d,]*(?:\.\d+)?/g, flat = (v) => fold(String(v)).replace(/\s+/g, " ").trim();
/** What makes a number the name of something, a place or a size: "PO 7319", "#7319", "555-7319", "7319 Elm St", "7319 pcs". */
const NAMES = /(?:#|\p{L}[-/]?|\d[-/]|\b(?:p\.?o|no|nr|job|order|inv|invoice|so|wo|lot|batch|serial|sn|s\/n|part|pn|item|sku|ticket|tel|ph|phone|ext|zip|unit|suite|ste|heat|bin|bay|rack|dwg|drawing|rev|truck|route|model|tag|acct|account|box|room|gate|dock|year|since|in)\.?[\s:#]*)$/iu, AFTER = /^(?:[-/][\p{L}\d]|\p{L}|\s+(?:[NSEW]\.?\s+)?(?:\p{L}+\s+){1,2}(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|hwy|way|ct)\b)/iu;
/** The figures of a text: { n, said: with a sign or a word for money of its own, plain: nothing around it says it is something else, long: with a thousands mark or cents }. */
const figuresOf = (text) => [...text.matchAll(FIGURE)].map((m) => {
  const n = Number(m[0].replace(/,/g, "")), before = text.slice(0, m.index), after = text.slice(m.index + m[0].length), alone = (s) => s.replace(/\d/g, "x");
  return { n, said: saysMoney(alone(before) + m[0] + alone(after)), plain: !NAMES.test(before) && !AFTER.test(after) && !MEASURED.test(after), long: /,\d{3}|\.\d\d$/.test(m[0]) };
}).filter((x) => Number.isFinite(x.n) && x.n > 0);
const isYear = (n) => Number.isInteger(n) && n >= 1900 && n < 2100, digits = (n) => String(Math.round(n * 100)).replace(/0+$/, "").length;
/** Told apart from any other number by itself, in words that say nothing of it: thousands, or to the cent. */
const byItself = (x) => (x.n >= 1000 && (x.long || !isYear(x.n))) || (x.long && !Number.isInteger(x.n) && digits(x.n) >= 4);
/** The same of a number in a box of its own, where nothing stands around it to say what it is: no round thousand, which is a count as often. */
const alone = (n) => (n >= 1000 && n % 500 !== 0 && !isYear(n)) || (!Number.isInteger(n) && digits(n) >= 4);

export function hiddenOf({ entries, shape, seat }) {
  const from = shape.hidesFromSome, kinds = new Map(Object.entries(shape.kinds).filter(([, d]) => d.built).map(([k, d]) => [k, Object.keys(d.fields).filter((p) => d.fields[p].cashc || d.fields[p].cash || isMoney(d.fields[p]))]).filter(([, ps]) => ps.length));
  if (!kinds.size) return null;
  const figures = new Set(), words = new Set(), whole = new Map();
  for (const e of entries) for (const p of e.gone ? [] : kinds.get(e.kind) ?? []) {
    const v = e.row[p]; if (v == null || typeof v === "boolean" || !from(e.kind, p, e) || shape.hides(seat, e.kind, p, e)) continue;
    const at = `${e.kind}\n${p}\n${flat(v)}`; whole.set(at, [...(whole.get(at) ?? []), e]);
    if (typeof v === "number") { figures.add(Math.abs(v)); continue; }
    const all = figuresOf(v), said = all.filter((x) => x.said), mine = said.length ? said : all.filter((x) => (x.plain && byItself(x)) || flat(v).replace(/[^\d.]/g, "") === flat(v).replace(/,/g, "")); for (const x of mine) figures.add(x.n);
    if (all.length && /\p{L}/u.test(v) && flat(v).length >= 6) words.add(flat(v));
  }
  if (!whole.size) return null;
  // 7,319.42 told as 7,319 is the same figure
  for (const n of [...figures]) if (n >= 1000 && !Number.isInteger(n)) { figures.add(Math.round(n)); figures.add(Math.floor(n)); }
  const inWords = (v) => { const f = flat(v); for (const w of words) for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + 1)) if (!/[\p{L}\d]$/u.test(f.slice(0, i)) && !/^[\p{L}\d]/u.test(f.slice(i + w.length))) return true; return false; };
  return {
    holds(def, p, v) {
      if (typeof v === "number") return figures.has(Math.abs(v)) && alone(Math.abs(v));
      return typeof v === "string" && /\d/.test(v) && (figuresOf(v).some((x) => figures.has(x.n) && (x.said || (x.plain && byItself(x)))) || inWords(v));
    },
    twin(kind, row) {
      const def = shape.kinds[kind], other = Object.keys(def.fields).filter((p) => p !== def.keyProp && !def.fields[p].numbered);
      return (kinds.get(kind) ?? []).filter((p) => row[p] != null && (whole.get(`${kind}\n${p}\n${flat(row[p])}`) ?? []).some((e) => { const rest = other.filter((q) => q !== p && e.row[q] != null), same = rest.filter((q) => row[q] != null && flat(row[q]) === flat(e.row[q])); return same.length > 0 && same.length >= rest.length - (rest.length > 2 ? 1 : 0); }));
    },
    named: (v) => typeof v === "string" && figuresOf(v).some((x) => x.said && figures.has(x.n)),
  };
}
