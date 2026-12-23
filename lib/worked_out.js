/**
 * How the figures an owner's own AI made up are worked out, in our words (docs/build/TOGETHER.md). The AI names a figure as it
 * likes; what the figure is comes from the sum itself, followed down to what the map holds, and never from the AI. "Still owed"
 * that is money open times orders says so wherever it stands, and the owner sees what it is.
 *
 *   ofAi(own)                what their AI made of a list, for it to be kept with it: { sums: [mark], words: [mark] }. A mark is
 *                            short for one sum, whatever it is called, or for one name, label or sentence
 *   withAi(own, from)        a list made from others (copied, changed, put back): it carries the marks of theirs it still holds,
 *                            so a sum or a word stays the AI's until the owner changes that one
 *   nameIn(own)              the list's name in a sentence of ours: quoted, and said to be the AI's, where it is
 *   quoted(own)              the name as it is, in quotes where it is the AI's
 *   aiSaid(own, words)       are these words of the list (its name, what it says was asked) the AI's?
 *   marked(tool, own)        a list's tool with those marks on it, for workings
 *   workings(tool, map)      [{ name, words, says, typed }], each figure the AI made that this tool shows: words, the AI's own name for
 *                            it; name, the calculation; says, what it is; typed, a number that rests on nothing. One the map names the same is left out
 *   workedSaid(xs)           those in one line, or ""
 *   aiSum(tool, name)        did their AI make this sum up? What it comes to is shown, and never added to what the business has
 *   aiWords(tool)            { name, heading }: which of the two over a tool are the AI's
 *   measuresSaid(measure, where, tool, map)   a headline figure the same way
 *
 * Pure.
 */
import { wordsIn } from "./ai_words.js";
import { condSaid, propSaid } from "./tool.js";
import { typedIn } from "./typed_in.js";

const AGG = { sum: "the total", avg: "the average", median: "the middle", max: "the highest", min: "the lowest", first: "the first" };
const OP = { "+": "plus", "-": "less", "*": "times", "/": "divided by" };
/** The map's names that say too little on their own. */
const NAMED = { open_usd: "money open", left_usd: "money left to pay" };
/** Past this a sum that stands on others is said a step at a time. */
const LONG = 240;
const AI = Symbol("ai");
const num = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 6 }), up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const inOrder = (x) => (Array.isArray(x) ? x.map(inOrder) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, inOrder(x[k])])) : x);
/** Short for one thing, the same every time. It keeps nothing secret, and the browser loads this file, so it is no more than this. */
function mark(x) {
  const s = typeof x === "string" ? x.trim().toLowerCase() : JSON.stringify(inOrder(x));
  let a = 2166136261, b = 5381;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = (Math.imul(b, 33) + s.charCodeAt(i)) | 0; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const calcsOf = (tool) => (tool?.blocks ?? []).filter((b) => b?.block === "calculation");
const figuresOf = (tool) => (tool?.blocks ?? []).flatMap((b) => (b?.block === "figures" ? b.figures ?? [] : []));

/** One sum with every calculation it stands on in its place, so what it is called and how it is cut up make no difference. */
function whole(x, calcs, seen = []) {
  if (Array.isArray(x)) return x.map((y) => whole(y, calcs, seen));
  if (!x || typeof x !== "object") return x;
  const out = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, whole(v, calcs, seen)]));
  for (const k of ["property", "by", "outer"]) {
    const on = typeof x[k] === "string" ? calcs.filter((c) => c.name === x[k] && !seen.includes(c)) : [];
    if (on.length) out[k] = on.map((c) => whole(c.formula ?? c.rank, calcs, [...seen, c]));
  }
  return out;
}
const markOf = (c, calcs) => mark(whole(c.formula ?? c.rank, calcs, [c]));
const figureMark = (f, calcs) => mark({ measure: whole(f.measure, calcs), where: whole(f.where ?? [], calcs) });
const sumsOf = (tool) => { const calcs = calcsOf(tool); return [...calcs.map((c) => markOf(c, calcs)), ...figuresOf(tool).map((f) => figureMark(f, calcs))]; };
const saysOf = (own) => wordsIn(own).filter((w) => w.is !== "value").map((w) => mark(w.words));

const once = (xs) => [...new Set(xs)];
export const ofAi = (own) => ({ sums: once(sumsOf(own?.tool)), words: once(saysOf(own)) });
/** What is kept with a list, or for one kept before any was, all of what their AI proposed. */
const madeOf = (own) => (Array.isArray(own?.ai?.sums) && Array.isArray(own.ai.words) ? own.ai : String(own?.proposed ?? "").startsWith("ai:") ? ofAi(own) : null);
export function withAi(own, from = []) {
  const made = [own, ...from.flatMap((o) => [o, ...(Array.isArray(o?.versions) ? o.versions : [])])].map(madeOf).filter(Boolean);
  if (!own || !made.length) return own;
  const has = (k) => new Set(made.flatMap((m) => m[k])), mine = ofAi(own), sums = has("sums"), words = has("words");
  const ai = { sums: mine.sums.filter((x) => sums.has(x)), words: mine.words.filter((x) => words.has(x)) };
  if (!ai.sums.length && !ai.words.length && !madeOf(own)) return own;
  return { ...own, ai };
}
export const aiSaid = (own, words = own?.name) => Boolean(words && madeOf(own)?.words.includes(mark(String(words))));
export const marked = (tool, own) => { const ai = tool && madeOf(own); return ai ? { ...tool, [AI]: ai } : tool; };

export const aiSum = (tool, name) => Boolean(tool?.[AI]) && calcsOf(tool).some((c) => c.of === tool.of && c.name === name && tool[AI].sums.includes(markOf(c, calcsOf(tool))));
export const aiWords = (tool) => ({ name: Boolean(tool?.[AI]?.words.includes(mark(String(tool.name ?? "")))), heading: Boolean(tool?.words && tool[AI]?.words.includes(mark(tool.words))) });

/** A tool's sums in words, each followed down to what the map holds. steps: calculations said by their number, where the whole is too long. */
function teller(tool, map, steps = []) {
  const calcs = calcsOf(tool), calcOf = (kind, name) => calcs.find((c) => c.of === kind && c.name === name);
  const step = (c) => { const i = steps.indexOf(c); return i < 0 ? null : `step ${i + 1}`; };
  const ends = (kind, path) => path.reduce((k, l) => map.linksOf(k).find((x) => x.link === l)?.to ?? k, kind), many = (kind) => map.kinds[kind].plural.toLowerCase();
  /** The formula behind a name, where it is one to be said in its place. */
  const under = (o, kind) => { const c = o && "property" in o ? calcOf(kind, o.property) : null; return c?.formula && !step(c) ? under(c.formula, c.of) : [o, kind]; };
  const name = (kind, p) => { const c = calcOf(kind, p); return !c ? NAMED[p] ?? propSaid(p).trim() : step(c) ?? (c.rank ? rank(c) : say(...under({ property: p }, kind))); };
  const rank = (c) => `its place by ${name(c.of, c.rank.by)}, ${c.rank.dir === "asc" ? "least" : "most"} first`;
  const apart = (s, also = / where /) => (/, /.test(s) || also.test(s) ? `(${s})` : s);
  const cond = (kind, outer) => (w) => condSaid({ ...w, property: apart(name(kind, w.property)), ...(w.value && typeof w.value === "object" ? { value: { outer: apart(name(outer, w.value.outer)) } } : {}) });
  const where = (list, kind, outer = kind) => (list?.length ? ` where ${list.map(cond(kind, outer)).join(" and ")}` : "");
  function say(o, kind) {
    if ("number" in o) return num(o.number);
    if ("property" in o) return name(kind, o.property);
    if (o.days_since) return `the days since ${say(...under(o.days_since, kind))}`;
    if (o.count) { const end = ends(kind, o.count.path); return `how many ${many(end)} it has${where(o.count.where, end, kind)}`; }
    for (const k of Object.keys(AGG)) if (o[k]) {
      const end = ends(kind, o[k].path), of = name(end, o[k].property), put = apart(of);
      return `${AGG[k]} ${put === of ? of : `of ${put}`} on its ${many(end)}${where(o[k].where, end, kind)}`.replace(/^the total total on /, "the total of ");
    }
    const side = (x) => { const [f, k] = under(x, kind); return [say(f, k), f]; };
    const [a, on] = side(o.a), b = apart(side(o.b)[0]);
    if (o.op === "or") return `${apart(a)}, or ${b} where there is none`;
    if (o.op === "pct") return `how far ${apart(a)} is above or below ${b}, in %`;
    return `${OP[on?.op] ? a : apart(a, /^$/)}, ${OP[o.op]} ${b}`;   // read from left to right, as it is worked out
  }
  return { calcOf, name, say, rank, where, many, stands: (c) => (c.rank ? [c.rank.by] : names(c.formula)).flatMap((p) => calcs.filter((x) => x.name === p && x !== c)) };
}
const names = (x) => (!x || typeof x !== "object" ? [] : Object.entries(x).flatMap(([k, v]) => (typeof v === "string" ? (["property", "outer"].includes(k) ? [v] : []) : names(v))));

/** One calculation: what it is, whole, or a step at a time where that would run too long to be read. */
function sumSaid(c, tool, map) {
  const t = teller(tool, map), all = c.rank ? t.rank(c) : t.say(c.formula, c.of);
  if (all.length <= LONG) return all;
  const steps = [], add = (x) => { if (steps.includes(x) || x === c) return; for (const y of t.stands(x)) add(y); if (!steps.includes(x)) steps.push(x); };
  for (const x of t.stands(c)) add(x);
  if (!steps.length) return all;
  const one = (x) => { const s = teller(tool, map, steps.filter((y) => y !== x)), at = teller(tool, map, steps); return x.rank ? s.rank(x) : (x === c ? at : s).say(x.formula, x.of); };
  return `${steps.map((x, i) => `step ${i + 1}: ${one(x)}`).join("; ")}; then ${one(c)}`;
}
export function measuresSaid(m, where, tool, map) {
  const t = teller(tool, map), these = t.many(tool.of), of = m.property ? t.name(tool.of, m.property) : "";
  return (m.op === "count" ? `how many ${these} there are` : `${{ sum: "the total", avg: "the average", median: "the middle", min: "the least", max: "the most" }[m.op]} ${/, /.test(of) ? `of (${of})` : of} over these ${these}`.replace(/^the total total over /, "the total of ")) + t.where(where, tool.of);
}

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export function workings(tool, map) {
  const ai = tool?.[AI];
  if (!ai) return [];
  const calcs = calcsOf(tool), { blocks, name: _n, words: _w, ...rest } = tool, typed = typedIn(tool, map), out = [];
  const shown = new Set(), take = (x) => { if (typeof x === "string") shown.add(x); else if (x && typeof x === "object") Object.values(x).forEach(take); };
  take(rest); take(blocks.filter((b) => b.block !== "calculation"));
  for (const c of calcs) {
    if (c.of !== tool.of || !shown.has(c.name) || !ai.sums.includes(markOf(c, calcs))) continue;
    const words = up(propSaid(c.name).trim()), always = typed.get(c.name), says = always && !c.rank ? `the number ${num(always.value)}, typed in, the same for every ${map.kinds[c.of].name.toLowerCase()}` : sumSaid(c, tool, map);
    if (!same(words, says)) out.push({ name: c.name, words, says, ...(always ? { typed: true } : {}) });
  }
  for (const f of figuresOf(tool)) {
    if (!ai.sums.includes(figureMark(f, calcs))) continue;
    const says = measuresSaid(f.measure, f.where, tool, map), always = typed.get(f.measure.property);
    if (!same(f.label, says)) out.push({ words: f.label, says, ...(always ? { typed: true } : {}) });
  }
  return out;
}
export const workedSaid = (xs) => (xs?.length ? `What your AI calls ${xs.map((x) => `“${x.words}” is ${x.says}.`).join(" ")}` : "");
export const quoted = (own) => (aiSaid(own) ? `“${own.name}”` : own.name);
export const nameIn = (own) => (aiSaid(own) ? `${quoted(own)} (your AI's name for it)` : own.name);
