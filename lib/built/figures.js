/**
 * Money written into a piece's own files (docs/build/BUILDER.md, section 4). What a manifest reads is held back from whoever may not see it; a figure
 * typed into the code is on everybody's screen, so each is shown to the owner before it goes on, and one that is a cost or a price in their books counts
 * as that cost or price.
 *
 *   figuresIn(files, manifest, map)     [{ file, line, words, same: ["last cost"], of: ["costs:item.last_cost_usd"], like: "the last cost, in cents" }]
 *       words: what stands round it. same, of: which costs and prices in the books it is, where it is one. like: what it may be, said to the owner to look
 *       at, and closing nothing by itself
 *
 * A figure is money when a currency stands beside it, when its line speaks of money, when it is a cost or a price to the cent, or when the thing that
 * costs that is named beside it. One that is a cost counted in cents (4901), or a cost rounded beside the thing or a unit ("about 49 a bale"), may be
 * chance, so it is asked about. A bare 100 that multiplies or divides is a percentage, and a number followed by minutes, hours or days is a time.
 *
 * What can't be seen here, and nothing says it can: a figure put together while it runs, coded, or written out in words, and what an order or a color
 * tells about costs. Pure.
 */
import { needsOf } from "../access.js";
import { fold } from "../trade_words.js";

export const CURRENCY = String.raw`\p{Sc}|¢|\b(?:usd|cad|aud|nzd|eur|gbp|mxn|inr|jpy|cny|rmb|chf|sek|nok|dkk|pln|czk|huf|brl|clp|zar|ngn|kes|aed|sar|ils|krw|twd|hkd|sgd|myr|thb|php|idr|vnd|pkr|bdt|dollars?|cents?|euros?|pesos?|rupees?|yen|yuan|francs?|krone[rn]?|kronor|kr|zloty|reais|rand|pounds? sterling|sterling|quid|bucks?)\b`;
const NUMBER = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+`;
/** Every number on a line that isn't part of a name, a colour or a size on the screen. */
const NUMBERS = new RegExp(String.raw`(?<![\w#.,\\-])(${NUMBER})(?![\w]*[a-z_#]|,\d|\.\d)(?!\s?(?:px|rem|em|vh|vw|ms|deg|fr|pt)\b)`, "giu");
const BESIDE = [new RegExp(String.raw`(?:${CURRENCY})\s?$`, "iu"), new RegExp(String.raw`^\s?(?:${CURRENCY})`, "iu")];
const BESIDES = new RegExp(String.raw`(?:${CURRENCY})[\s(+-]*\.?\d|\d\.?\s?(?:${CURRENCY})`, "iu");
/** Whether words have a figure with a currency beside it: "$73.19 an hour". */
export const saysMoney = (x) => typeof x === "string" && /\d/.test(x) && BESIDES.test(x);
/** Words that make the numbers on their line money, inside a name in the code too. margin alone is a gap on the screen as often as money. */
const SPEAKS = /cost|price|wage|salar|markup|profit|landed|revenue|(?<![a-z])(?:pay|paid|pays|rate|rates|fee|fees|spend|spent|budget|charge|charges|earns?)(?![a-z])|margin(?!s?\s*['"]?\s*[:=-]|-|(?:top|left|right|bottom))/i;
const PAINT = /\b(?:margin|padding|width|height|opacity|font|line-height|flex|grid|border|inset|gap|top|left|transform|transition|z-index)\b\s*['"]?\s*[:=]/i;

/** Words that are as often a percent, a form or a pace as they are money: "aim for a reject rate of 100". A round hundred beside them alone is asked about. */
const STRONG = /cost|price|wage|salar|markup|profit|landed|revenue/i;
const TIME = String.raw`(?:min(?:ute)?s?|h(?:ou)?rs?|sec(?:ond)?s?|days?|weeks?|months?|years?|shifts?)\b`;
/** "45 minutes", and in code "45; // minutes a battery takes". Not "31, hours: 8", which is two things. */
const TIMED = new RegExp(String.raw`^\s?${TIME}`, "i"), TIMED_BELOW = new RegExp(String.raw`^\s*[;,]?\s*(?:\/\/|\/\*)\s*${TIME}`, "i");
/** "49 a bale", "49 each": what one of something comes to. Not a time, a place on a page or a turn. */
const A_UNIT = new RegExp(String.raw`^\s(?:(?:a|an|per)\s(?!${TIME}|(?:time|row|page|screen|line|turn|column|go)\b)[a-z]|each\b|apiece\b)`, "i");
/** What is counted right after a number, "12 sq ft" or "24 bundles", or before it, "a box of 12": how many of something, and no money by itself. One that is a cost in the books is still asked about. */
const COUNTED = /^\s?(?:(?:sq(?:uare)?\.?|cu(?:bic)?\.?|linear|board)\s?(?:ft|feet|foot|in|inch(?:es)?|yds?|yards?|m|meters?)\b|(?:ft|feet|foot|inch(?:es)?|in\.|mm|cm|lbs?|oz|kg|gal|pcs|rows?|lines?|people|pieces?|units?)(?![\w])|(?!(?:is|was|has|this|its|as|plus|less|minus|gross|always|across|sales|costs|prices|charges|fees|wages|rates)\b)[a-z]{3,}s\b(?!\s*[:=(]))/i;
const PACKED = /\b(?:box|case|pack|pallet|carton|bag|roll|bundle|crate|stack|set)(?:e?s)? of\s*$|\bholds(?: up to)?\s*$/i;
/** A size turned into another, "w * h / 144", and how many a read brings back. */
const CONVERTS = new Set([7, 9, 12, 16, 24, 27, 36, 52, 60, 144, 365, 1000, 1728, 2000, 3600, 43560]), OVER = /[\w)\]]\s*\/\s*$/, LIMIT = /\blimit\s*:\s*$/;
/** A hint in a box of a form speaks of that box: "12" in the hint for pieces is no price because the next box asks for one. -> the words of its own { }, or null. */
function hinted(text, i) {
  const before = text.slice(0, i); if (!/\b(?:hint|placeholder)\s*:\s*(['"`])(?:(?!\1).)*$/.test(before)) return null;
  let from = i, deep = 0; while (from > 0) { from -= 1; if (text[from] === "}") deep += 1; else if (text[from] === "{" && !deep--) break; }
  const to = text.indexOf("}", i); return text[from] === "{" ? text.slice(from, to < 0 ? undefined : to) : null;
}
/** "Price: 38": the word for it stands right before it, in the same words. */
const NAMED = /['"`][^'"`]*\b(?:cost|price|wage|rate|fee|pay|charge)s?\b[^'"`\d]{0,20}$/i;
/** 100 that only turns a share into a percent. */
const PERCENT = { before: /[*/]\s*$/, after: /^\s*[*/](?![*/])/ };

/** What in the books is a cost or a price, by its value. Kept for a map, since it reads every line there is. */
const kept = new WeakMap();
function booksOf(map) {
  if (kept.has(map)) return kept.get(map);
  const at = new Map(); at.whole = new Map();
  for (const k of Object.keys(map.kinds)) {
    // a count or a percent on a bill is held back with the bill, but it is no cost: 49.01 gallons is not $49.01
    const props = Object.entries(map.propertiesOf(k)).filter(([p, f]) => /_usd$/.test(p) || (map.kinds[k].own && f.type === "number")).map(([p]) => [p, needsOf(k, p, map)]).filter(([, n]) => n.length); if (!props.length) continue;
    for (const x of map.things(k)) for (const [p, needs] of props) { const v = x[p]; if (typeof v !== "number" || !v) continue; const c = Math.round(Math.abs(v) * 100), all = at.get(c) ?? at.set(c, new Map()).get(c), id = `${k}.${p}`; const e = all.get(id) ?? all.set(id, { needs, names: new Set() }).get(id); if (e.names.size < 50) e.names.add(fold(String(x._title ?? ""))); if (c % 100) { const d = Math.round(c / 100), near = at.whole.get(d) ?? at.whole.set(d, new Map()).get(d); near.set(id, { names: new Set([...(near.get(id)?.names ?? []), ...e.names]) }); } }
  }
  kept.set(map, at); return at;
}
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}` : xs[0] ?? "");
const wordsOf = (p) => String(p).replace(/_usd$/, "").replace(/_pct$/, " percent").replace(/_/g, " ");
const round = (line, i, len) => { const a = Math.max(0, i - 40), b = Math.min(line.length, i + len + 40); return line.slice(a, b).replace(/<[^>]*>?|^[^<]*>/g, " ").replace(/\s+/g, " ").trim(); };

function manifestLines(m) {
  const out = [m.name, m.does, ...(m.not ?? []), ...(m.checks ?? []), ...(m.today ?? []).map((t) => t.title)];
  for (const k of m.adds ?? []) { out.push(k.name, k.plural, k.means, ...Object.values(k.signs ?? {}).map((s) => s.means)); for (const f of Object.values(k.properties ?? {})) out.push(f.means, ...(f.choices ?? [])); }
  return out.filter((x) => typeof x === "string");
}
export function figuresIn(files, manifest, map) {
  const out = [], lines = [];
  for (const file of ["index.html", "app.js", "style.css"]) (files[file] ?? "").split("\n").forEach((text, i) => { if (file !== "style.css" || /content\s*:/.test(text)) lines.push({ file, line: i + 1, text }); });
  for (const text of manifestLines(manifest)) lines.push({ file: "manifest.json", line: null, text, said: true });
  let books = null;
  for (const { file, line, text, said } of lines) {
    if (!/\d/.test(text)) continue;
    const speaks_ = SPEAKS.test(text), paint = PAINT.test(text), folded = {};
    for (const m of text.matchAll(NUMBERS)) {
      const raw = m[1], v = Number(raw.replace(/,/g, "")), i = m.index, cents = /\.\d\d/.test(raw), after = text.slice(i + raw.length), before = text.slice(0, i);
      // "$1" in a replacement is a place, not a dollar
      const beside = !(/\$$/.test(before) && /^[1-9]$/.test(raw) && /replace/.test(text)) && (BESIDE[0].test(before) || BESIDE[1].test(after));
      if (raw === "100" && !beside && (PERCENT.before.test(before) || PERCENT.after.test(after))) continue;
      if (!beside && file === "app.js" && Number.isInteger(v) && ((CONVERTS.has(v) && OVER.test(before)) || (v <= 2000 && LIMIT.test(before) && /\bkind\s*:|\bhub\.read\b/.test(text)))) continue;
      const own = hinted(text, i), speaks = own === null ? speaks_ : SPEAKS.test(own), strong = STRONG.test(own ?? text);
      const timed = !beside && (TIMED.test(after) || COUNTED.test(after) || PACKED.test(before) || (!strong && TIMED_BELOW.test(after)));
      let same = null, like = null; if (v && (beside || speaks || cents || !paint)) {
        books ??= booksOf(map); const near = () => (folded.text ??= fold(text)), named = (e) => [...e.names].some((n) => n.length > 2 && near().includes(n));
        const at = (c, clue) => [...(books.get(c) ?? [])].filter(([, e]) => clue || named(e)), whole = Math.round(v * 100);
        same = [...at(whole, beside || speaks || (cents && v >= 1 && !paint)), ...(Number.isInteger(v) && v >= 100 ? at(v, speaks) : [])];
        const said_ = (found) => list([...new Set(found.map(([id]) => wordsOf(id.split(".")[1])))].slice(0, 3));
        // a time that is a cost to the cent, or a round hundred beside a word that is as often a percent, is asked about and closes nothing
        if (same.length && (timed || (!beside && !strong && v % 100 === 0))) { like = `the ${said_(same)}`; same = []; }
        else if (!same.length && !timed) {
          const cents_ = Number.isInteger(v) && (v >= 1000 ? v % 10 !== 0 && !(v >= 1900 && v <= 2100) : v >= 100 && /cents?(?![a-z])/i.test(text)) ? [...(books.get(v) ?? [])] : [];
          const whole_ = Number.isInteger(v) && v >= 2 && !paint ? [...(books.whole.get(v) ?? [])].filter(([, e]) => A_UNIT.test(after) || named(e)) : [];
          if (cents_.length) like = `the ${said_(cents_)}, in cents`; else if (whole_.length) like = `about the ${said_(whole_)}`;
        }
      }
      // a small whole number on a line that speaks of money is mostly a count of something: with a currency, or with cents, it is a figure
      const money = beside || (speaks && !timed && !paint && v !== 0 && (cents || v >= 10) && (NAMED.test(before) || !/^\s*\)/.test(after.replace(/^['"\]]+/, ""))) && !/[<>=]=?\s*$/.test(before.replace(/[^=<>]=\s*$/, "")));
      if (!money && !same?.length && !like) continue;
      const names = [...new Set((same ?? []).map(([id]) => wordsOf(id.split(".")[1])))].slice(0, 4), start = beside && BESIDE[0].test(before) ? i - BESIDE[0].exec(before)[0].length : i;
      out.push({ file, line, words: round(text, start, raw.length + (i - start) + 8), same: names, of: [...new Set((same ?? []).flatMap(([id, e]) => e.needs.map((n) => `${n}:${id}`)))].sort(), ...(like ? { like } : {}) });
      if (said) break;
    }
  }
  // the same words on the same line are said once
  const seen = new Map(); for (const f of out) { const id = `${f.file}/${f.line}/${f.words}`, had = seen.get(id); if (!had) seen.set(id, f); else { had.same = [...new Set([...had.same, ...f.same])].slice(0, 4); had.of = [...new Set([...had.of, ...f.of])].sort(); } }
  return [...seen.values()];
}
