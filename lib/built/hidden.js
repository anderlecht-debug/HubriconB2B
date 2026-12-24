/**
 * What is hidden from somebody stays hidden wherever it is copied (docs/build/BUILDER.md, section 7). The owner duplicates a job whose note holds a price,
 * or a second piece carries that note: on the server, every value a save puts anywhere is set beside the boxes of this business that are hidden from
 * somebody, and one that holds what stands in one of them takes the mark of money itself (manifest.js inBoxes).
 *
 *   hiddenOf({ entries, shape, seat })     what stands hidden, and this person can read: null where nothing does. Somebody who can't read a box can't have
 *                                          copied it, and is never told by what is hidden here that a guess of theirs was right
 *       .holds(def, p, v, near, told)      whether v, about to stand in that property, holds the words or the figure of one of them
 *       .twin(kind, row)                   the properties in which this new thing repeats a hidden box, being a copy of the whole thing that has it
 *       .named(v, near, told)              whether v says a hidden figure: as money, or bare where it is money of the thing itself, of what it is made from or of
 *                                          what its name names. For the name a thing goes by, which everybody reads
 *
 * near and told are what bridge.js veil found beside the value: the figures of every hidden box there, and the hidden money itself. Beside money a small
 * number the code wrote is a match too. This is the second net: what the code wrote beside hidden money is hidden by default, matching or not, until the
 * owner answers the one question about it (door.js beside), and a match stays hidden whatever they answered.
 *
 * A plain small number is no match by itself: 45 is a price here and a count there. It counts where it is said as money, or where the whole thing was copied.
 */
import { fold } from "../ontology.js";
import { isMoney } from "./manifest.js";
import { MEASURED, saysMoney } from "./figures.js";

const FIGURE = /(?<![\d.,])\d[\d,]*(?:\.\d+)?/g, flat = (v) => fold(String(v)).replace(/\s+/g, " ").trim();
/** What makes a number the name of something, a place or a size: "PO 7319", "#7319", "555-7319", "7319 Elm St", "7319 pcs". */
const NAMES = /(?:#|\p{L}[-/]?|\d[-/]|\b(?:p\.?o|no|nr|job|order|inv|invoice|so|wo|lot|batch|serial|sn|s\/n|part|pn|item|sku|ticket|tel|ph|phone|ext|zip|unit|suite|ste|heat|bin|bay|rack|dwg|drawing|rev|truck|route|model|tag|acct|account|box|room|gate|dock|year|since|in)\.?[\s:#]*)$/iu, AFTER = /^(?:[-/][\p{L}\d]|\p{L}|\s+(?:[NSEW]\.?\s+)?(?:\p{L}+\s+){1,2}(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|hwy|way|ct)\b)/iu;
/** 7 319 with a thin or fixed space, or 7'319, is 7,319. An ordinary space may stand between two numbers, so it is read as one figure only beside the very money it repeats. */
const THIN = /(\d)[\u00a0\u2007\u2009\u202f'\u2019](?=\d{3}(?!\d))/g, repeats = (v, told) => (told.size ? [...figuresOf(v), ...figuresOf(v.replace(/(\d) (?=\d{3}(?!\d))/g, "$1,"))].filter((x) => told.has(x.n)) : []);
/** The figures of a text: { n, said: with a sign or a word for money of its own, plain: nothing around it says it is something else, long: with a thousands mark or cents }. */
const figuresOf = (text) => [...text.replace(THIN, "$1,").matchAll(FIGURE)].map((m) => {
  const n = Number(m[0].replace(/,/g, "")), before = text.slice(0, m.index), after = text.slice(m.index + m[0].length), alone = (s) => s.replace(/\d/g, "x");
  return { n, end: m.index + m[0].length, said: saysMoney(alone(before) + m[0] + alone(after)), plain: !NAMES.test(before) && !AFTER.test(after) && !MEASURED.test(after), long: /,\d{3}|\.\d\d$/.test(m[0]) };
}).filter((x) => Number.isFinite(x.n) && x.n > 0);
const cents = (n) => Math.round(n * 100) / 100, isYear = (n) => Number.isInteger(n) && n >= 1900 && n < 2100, digits = (n) => String(Math.round(n * 100)).replace(/0+$/, "").length;
/** Told apart from any other number by itself, in words that say nothing of it: thousands, or to the cent. */
const byItself = (x) => (x.n >= 1000 && (x.long || !isYear(x.n))) || (x.long && !Number.isInteger(x.n) && digits(x.n) >= 4);
/** The same of a number in a box of its own, where nothing stands around it to say what it is: no round thousand, which is a count as often. */
const alone = (n) => (n >= 1000 && n % 500 !== 0 && !isYear(n)) || (!Number.isInteger(n) && digits(n) >= 4);

/** What follows a figure that is told by itself: "quoted 45 to Ana", "45 net". Before any other word it counts something: "4 stops". */
const GOES_ON = /^\s*(?:$|[^\s\p{L}]|(?:to|for|with|net|flat|each|ea|a|an|per|and|or|on|at|if|from|by|cash|total|now|then|less|plus|gross|even|firm|max|min|paid|due|is|was|but|until|till|as|in all)(?!\p{L}))/iu;
/** The figures a hidden box tells. */
const toldBy = (v) => {
  if (typeof v === "number") return [cents(Math.abs(v))];
  const all = figuresOf(v), said = all.filter((x) => x.said), mine = said.length ? said : all.filter((x) => (x.plain && byItself(x)) || flat(v).replace(/[^\d.]/g, "") === flat(v).replace(/,/g, ""));
  return mine.map((x) => x.n);
};
/** 7,319.42 told as 7,319 is the same figure. */
const withRound = (xs) => xs.flatMap((n) => (n >= 1000 && !Number.isInteger(n) ? [n, Math.round(n), Math.floor(n)] : [n]));

export function hiddenOf({ entries, shape, seat }) {
  const from = shape.hidesFromSome, fieldsOf = new Map(Object.entries(shape.kinds).filter(([, d]) => d.built).map(([k, d]) => [k, Object.keys(d.fields).filter((p) => !["yes/no"].includes(d.fields[p].type))])), kinds = new Map([...fieldsOf].map(([k, ps]) => [k, ps.filter((p) => ["cash", "cashc", "cashm"].some((at) => shape.kinds[k].fields[p][at]) || isMoney(shape.kinds[k].fields[p]))]));
  const figures = new Set(), words = new Set(), whole = new Map(), holders = new Map(), byName = new Map(), byLink = new Map();
  const index = (m, k, id) => { if (k) (m.get(k) ?? m.set(k, new Set()).get(k)).add(id); };
  /** One more thing that may hold something hidden. mine: this very save put it there, so who saves knows what it says. hides: what this save is about to hide beside what is marked, true, false, or null where the marks say. */
  function add(e, { mine = false, hides = null } = {}) {
    if (e.gone) return; const id = `${e.kind}/${e.key}`;
    for (const p of (mine ? fieldsOf : kinds).get(e.kind) ?? []) {
      const v = e.row[p], hid = v == null || typeof v === "boolean" ? false : hides?.(e, p) ?? from(e.kind, p, e); if (!hid || (!mine && shape.hides(seat, e.kind, p, e))) continue;
      const at = `${e.kind}\n${p}\n${flat(v)}`, it = holders.get(id) ?? holders.set(id, { e, figures: new Set(), told: new Set(), boxes: new Set() }).get(id), n_ = fold(e.name ?? ""), tells = withRound(toldBy(v)); it.e = e; it.said = null; it.boxes.add(p); index(byName, n_, id);
      for (const [q, to] of Object.entries(shape.kinds[e.kind].links ?? {})) if (e.row[q] != null) index(byLink, e.ties?.[q] ? `${to}/${e.ties[q]}` : `${to}\n${fold(String(e.row[q]))}`, id);
      // what its code wrote near a price may be one, and its words are nobody's secret by themselves
      if (hid === "made") { for (const n of tells) if (n >= 1000) { figures.add(n); it.figures.add(n); } continue; }
      whole.set(at, [...(whole.get(at) ?? []).filter((x) => x.key !== e.key), e]); for (const n of tells) { figures.add(n); it.figures.add(n); if (n > 0) it.told.add(n); }
      // told apart from what stands there now: any figure in a hidden line is one beside the thing it stands on
      if (typeof v === "string") for (const x of figuresOf(v)) if (x.plain) it.figures.add(x.n);
      if (typeof v === "string" && /\d/.test(v) && /\p{L}/u.test(v) && flat(v).length >= 6) words.add(flat(v));
    }
  }
  for (const e of entries) add(e);
  const inWords = (v) => { const f = flat(v); for (const w of words) for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + 1)) if (!/[\p{L}\d]$/u.test(f.slice(0, i)) && !/^[\p{L}\d]/u.test(f.slice(i + w.length))) return true; return false; };
  const beside = (v, near) => figuresOf(v).some((x) => near.has(x.n) && (x.said || (x.plain && (x.n >= 1000 || x.long || GOES_ON.test(v.slice(x.end))))));
  return {
    add, holders, get any() { return holders.size > 0; },
    /** Those of these names that hold something hidden. */
    called: (name) => byName.get(fold(String(name))) ?? NONE,
    /** Those whose name stands in this one, "J1" in "J1 7500". */
    within: (name) => { const f = ` ${fold(String(name)).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `, out = []; for (const [n, ids] of byName) { const x = n.replace(/[^\p{L}\p{N}]+/gu, " ").trim(); if (x.length > 1 && f.includes(` ${x} `)) out.push(...ids); } return out; },
    /** Those that name this one. */
    naming: (e) => [...(byLink.get(`${e.kind}/${e.key}`) ?? NONE), ...(byLink.get(`${e.kind}\n${fold(e.name)}`) ?? NONE)],
    /** Those that say two or more of these: what the code wrote may have been taken from one. */
    saying: (words) => (words.length < 2 ? [] : [...holders].filter(([, x]) => { const all = (x.said ??= new Set(Object.values(x.e.row).filter((v) => typeof v === "string").map(fold))); return words.filter((w) => all.has(w)).length > 1; }).map(([id]) => id)),
    /** told: of what the code wrote, the money itself that stands hidden beside it: of any size, as nobody typed it. */
    holds(def, p, v, near = NONE, told = NONE) {
      if (typeof v === "number") { const n = cents(Math.abs(v)); return (figures.has(n) && alone(n)) || (n >= 100 && near.has(n)) || told.has(n); }
      return typeof v === "string" && /\d/.test(v) && (figuresOf(v).some((x) => figures.has(x.n) && (x.said || (x.plain && byItself(x)))) || beside(v, near) || inWords(v) || repeats(v, told).some((x) => x.plain));
    },
    twin(kind, row, key = null) {
      const def = shape.kinds[kind], other = Object.keys(def.fields).filter((p) => p !== def.keyProp && !def.fields[p].numbered);
      return (fieldsOf.get(kind) ?? []).filter((p) => row[p] != null && (whole.get(`${kind}\n${p}\n${flat(row[p])}`) ?? []).some((e) => { if (e.key === key) return false; const rest = other.filter((q) => q !== p && e.row[q] != null), same = rest.filter((q) => row[q] != null && flat(row[q]) === flat(e.row[q])); return same.length > 0 && same.length >= rest.length - (rest.length > 2 ? 1 : 0); }));
    },
    /** near: the figures beside it, where its code gave it that name. told: the hidden money of the thing itself, of what it is made from and of what its name names, whoever gave it. */
    named: (v, near = NONE, told = NONE) => typeof v === "string" && (figuresOf(v).some((x) => x.said && figures.has(x.n)) || figuresOf(v).some((x) => (near.has(x.n) && x.n >= 100 && x.plain)) || repeats(v, told).some((x) => x.n >= 100 || x.plain)),
  };
}
const NONE = new Set();
