/**
 * Money written into a piece's own files (docs/build/BUILDER.md, section 4). What a manifest reads is held back from whoever may not see it; a figure
 * typed into the code is on everybody's screen, so each is shown to the owner before it goes on, and one that is a cost or a price in their books counts
 * as that cost or price.
 *
 *   figuresIn(files, manifest, map)     [{ file, line, words, same: ["last cost"], of: ["costs:item.last_cost_usd"] }]
 *       words: what stands round it. same, of: which costs and prices in the books it is, where it is one
 *
 * A figure is money when a currency stands beside it, when its line speaks of money, when it is a cost or a price to the cent, or when the thing that
 * costs that is named beside it. A figure put together from pieces while it runs can't be seen here, and nothing says it can. Pure.
 */
import { needsOf } from "../access.js";
import { fold } from "../trade_words.js";

export const CURRENCY = String.raw`\p{Sc}|¢|\b(?:usd|cad|aud|nzd|eur|gbp|mxn|inr|jpy|cny|rmb|chf|sek|nok|dkk|pln|czk|huf|brl|clp|zar|ngn|kes|aed|sar|ils|krw|twd|hkd|sgd|myr|thb|php|idr|vnd|pkr|bdt|dollars?|cents?|euros?|pesos?|rupees?|yen|yuan|francs?|krone[rn]?|kronor|kr|zloty|reais|rand|pounds? sterling|sterling|quid|bucks?)\b`;
const NUMBER = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+`;
/** Every number on a line that isn't part of a name, a colour or a size on the screen. */
const NUMBERS = new RegExp(String.raw`(?<![\w#.,\\-])(${NUMBER})(?![\w]*[a-z_#]|,\d|\.\d)(?!\s?(?:px|rem|em|vh|vw|ms|deg|fr|pt)\b)`, "giu");
const BESIDE = [new RegExp(String.raw`(?:${CURRENCY})\s?$`, "iu"), new RegExp(String.raw`^\s?(?:${CURRENCY})`, "iu")];
/** Words that make the numbers on their line money, inside a name in the code too. margin alone is a gap on the screen as often as money. */
const SPEAKS = /cost|price|wage|salar|markup|profit|landed|revenue|(?<![a-z])(?:pay|paid|pays|rate|rates|fee|fees|spend|spent|budget|charge|charges|earns?)(?![a-z])|margin(?!s?\s*['"]?\s*[:=-]|-|(?:top|left|right|bottom))/i;
const PAINT = /\b(?:margin|padding|width|height|opacity|font|line-height|flex|grid|border|inset|gap|top|left|transform|transition|z-index)\b\s*['"]?\s*[:=]/i;

/** What in the books is a cost or a price, by its value. Kept for a map, since it reads every line there is. */
const kept = new WeakMap();
function booksOf(map) {
  if (kept.has(map)) return kept.get(map);
  const at = new Map();
  for (const k of Object.keys(map.kinds)) {
    // a count or a percent on a bill is held back with the bill, but it is no cost: 49.01 gallons is not $49.01
    const props = Object.entries(map.propertiesOf(k)).filter(([p, f]) => /_usd$/.test(p) || (map.kinds[k].own && f.type === "number")).map(([p]) => [p, needsOf(k, p, map)]).filter(([, n]) => n.length); if (!props.length) continue;
    for (const x of map.things(k)) for (const [p, needs] of props) { const v = x[p]; if (typeof v !== "number" || !v) continue; const c = Math.round(Math.abs(v) * 100), all = at.get(c) ?? at.set(c, new Map()).get(c), id = `${k}.${p}`; const e = all.get(id) ?? all.set(id, { needs, names: new Set() }).get(id); if (e.names.size < 50) e.names.add(fold(String(x._title ?? ""))); }
  }
  kept.set(map, at); return at;
}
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
    const speaks = SPEAKS.test(text), paint = PAINT.test(text), folded = {};
    for (const m of text.matchAll(NUMBERS)) {
      const raw = m[1], v = Number(raw.replace(/,/g, "")), i = m.index, cents = /\.\d\d/.test(raw), after = text.slice(i + raw.length), before = text.slice(0, i);
      // "$1" in a replacement is a place, not a dollar
      const beside = !(/\$$/.test(before) && /^[1-9]$/.test(raw) && /replace/.test(text)) && (BESIDE[0].test(before) || BESIDE[1].test(after));
      let same = null; if (v && (beside || speaks || cents || !paint)) {
        books ??= booksOf(map); const near = () => (folded.text ??= fold(text)), named = (e) => [...e.names].some((n) => n.length > 2 && near().includes(n));
        const at = (c, clue) => [...(books.get(c) ?? [])].filter(([, e]) => clue || named(e)), whole = Math.round(v * 100);
        same = [...at(whole, beside || speaks || (cents && v >= 1 && !paint)), ...(Number.isInteger(v) && v >= 100 ? at(v, speaks) : [])];
      }
      // a small whole number on a line that speaks of money is mostly a count of something: with a currency, or with cents, it is a figure
      const money = beside || (speaks && !paint && v !== 0 && (cents || v >= 10) && !/^\s*\)/.test(after.replace(/^['"\]]+/, "")) && !/[<>=]=?\s*$/.test(before.replace(/[^=<>]=\s*$/, "")));
      if (!money && !same?.length) continue;
      const names = [...new Set((same ?? []).map(([id]) => wordsOf(id.split(".")[1])))].slice(0, 4), start = beside && BESIDE[0].test(before) ? i - BESIDE[0].exec(before)[0].length : i;
      out.push({ file, line, words: round(text, start, raw.length + (i - start) + 8), same: names, of: [...new Set((same ?? []).flatMap(([id, e]) => e.needs.map((n) => `${n}:${id}`)))].sort() });
      if (said) break;
    }
  }
  // the same words on the same line are said once
  const seen = new Map(); for (const f of out) { const id = `${f.file}/${f.line}/${f.words}`, had = seen.get(id); if (!had) seen.set(id, f); else { had.same = [...new Set([...had.same, ...f.same])].slice(0, 4); had.of = [...new Set([...had.of, ...f.of])].sort(); } }
  return [...seen.values()];
}
