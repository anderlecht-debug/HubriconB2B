/**
 * How the figures an owner's own AI made up are worked out, in our words (docs/build/TOGETHER.md). The AI names a figure as it
 * likes; what the figure is comes from the sum itself, followed down to what the map holds, and never from the AI. "Still owed"
 * that is money open times orders says so wherever it stands, and the owner sees what it is.
 *
 *   ofAi(own, was)           what their AI made of a list, for it to be kept with it: { sums, words, values }, each [mark]. A mark is
 *                            short for one sum, whatever it is called, for one name, label or sentence, or for one value it compares with.
 *                            was: the owner's list this is a new version of. What is the owner's in that one stays the owner's
 *   aiOf(own)                what of a list is the AI's: { sums, words, values }, or null where none of it is
 *   aiWordsOf(own)           (is, words) => is this one of the list's words (lib/ai_words.js wordsIn) the AI's?
 *   aiValue(tool, v)         a value the AI compared with, marked as its own (lib/ai_words.js aiText); any other as it is
 *   withAi(own, from)        a list made from others (copied, changed, put back): it carries the marks of theirs it still holds,
 *                            so a sum or a word stays the AI's until the owner changes that one
 *   nameIn(own)              the list's name in a sentence of ours: quoted, and said to be the AI's, where it is
 *   quoted(own)              the name as it is, in quotes where it is the AI's
 *   namedIn(lists, name)     the same where only its name is at hand
 *   aiSaid(own, words)       are these words of the list (its name, what it says was asked) the AI's?
 *   readBack(own, clean)     a list as it is kept, its AI's words through clean (lib/ai_read_back.js), and still known as the AI's
 *   marked(tool, own)        a list's tool with those marks on it, for workings
 *   workings(tool, map)      [{ name, words, says, typed }], each figure the AI made that this tool shows: words, the AI's own name for
 *                            it; name, the calculation; says, what it is; typed, a number that rests on nothing; mine, the owner gave it
 *                            the name it has now. One the map names the same is left out
 *   workedSaid(xs)           those in one line, or ""
 *   aiSum(tool, name)        did their AI make this sum up? What it comes to is shown, and never added to what the business has
 *   aiLabel(tool, w)         a label over a figure, marked where it is the AI's
 *   calledBy(worked, p, w)   the heading of a column, marked where the sum in it goes by the name their AI gave it
 *   aiColumn(tool, p, w)     the same from the tool, where its workings are not at hand
 *   aiWords(tool)            { name, heading }: which of the two over a tool are the AI's
 *   measuresSaid(measure, where, tool, map)   a headline figure the same way
 *
 * Pure.
 */
import { aiText, bare, wordsIn } from "./ai_words.js";
import { condSaid, propSaid } from "./tool.js";
import { typedIn } from "./typed_in.js";

const AGG = { sum: "the total", avg: "the average", median: "the middle", max: "the highest", min: "the lowest", first: "the first" };
const OP = { "+": "plus", "-": "less", "*": "times", "/": "divided by" };
const STRONG = new Set(["*", "/"]);
/** The map's names that say too little on their own. */
const NAMED = { open_usd: "money open", left_usd: "money left to pay" };
/** Past this a sum that stands on others is said a step at a time. */
const LONG = 240;
const AI = Symbol("ai");
const num = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 20 }), up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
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
// a sum is known two ways: with all it stands on put in its place, however it is cut up, and as it is written, whatever has
// become of a step under it. So the owner changing one step makes that step theirs, and the sums on it keep their working
const marksOf = (c, calcs) => [mark(whole(c.formula ?? c.rank, calcs, [c])), mark({ as: c.formula ?? c.rank })];
const figureMarks = (f, calcs) => [mark({ measure: whole(f.measure, calcs), where: whole(f.where ?? [], calcs) }), mark({ as: f.measure, where: f.where ?? [] })];
const sumsOf = (tool) => { const calcs = calcsOf(tool); return [...calcs.flatMap((c) => marksOf(c, calcs)), ...figuresOf(tool).flatMap((f) => figureMarks(f, calcs))]; };
const saysOf = (own, value = false) => wordsIn(own).filter((w) => (w.is === "value") === value).map((w) => mark(w.words));

const once = (xs) => [...new Set(xs)];
const marksIn = (own) => ({ sums: once(sumsOf(own?.tool)), words: once(saysOf(own)), values: once(saysOf(own, true)) });
export function ofAi(own, was = null) {
  const all = marksIn(own);
  if (!was) return all;
  const had = marksIn(was), made = madeOf(was), theirs = (k) => new Set(had[k].filter((x) => !made?.[k].includes(x)));
  return Object.fromEntries(Object.entries(all).map(([k, xs]) => { const no = theirs(k); return [k, xs.filter((x) => !no.has(x))]; }));
}
/** What is kept with a list, or for one kept before any was, all of what their AI proposed. */
const madeOf = (own) => (Array.isArray(own?.ai?.sums) && Array.isArray(own.ai.words) ? { values: once(saysOf(own, true)), ...own.ai } : String(own?.proposed ?? "").startsWith("ai:") ? ofAi(own) : null);
export const aiOf = madeOf;
/** "Late payers copy" and "Late payers 2" are names nobody chose: made from the AI's, they stay the AI's until the owner types one. */
const copied = (own, theirs) => { let n = own.name ?? ""; const said = mark(n); for (const end of [/ \d+$/, / copy$/]) { n = n.replace(end, ""); if (n !== own.name && [...theirs].includes(mark(n))) return [said]; } return []; };
export function withAi(own, from = []) {
  const made = [own, ...from.flatMap((o) => [o, ...(Array.isArray(o?.versions) ? o.versions : [])])].map(madeOf).filter(Boolean);
  if (!own || !made.length) return own;
  const has = (k) => new Set(made.flatMap((m) => m[k])), mine = ofAi(own), keep = (k) => { const theirs = has(k); return mine[k].filter((x) => theirs.has(x)); };
  const ai = { sums: keep("sums"), words: [...new Set([...keep("words"), ...copied(own, has("words"))])], values: keep("values") };
  if (!ai.sums.length && !ai.words.length && !madeOf(own)) return own;
  return { ...own, ai };
}
export const aiSaid = (own, words = own?.name) => Boolean(words && madeOf(own)?.words.includes(mark(String(words))));
export function aiWordsOf(own) {
  const ai = madeOf(own);
  return (is, words) => Boolean(ai?.[is === "value" ? "values" : "words"].includes(mark(String(words))));
}
export const marked = (tool, own) => { const ai = tool && madeOf(own); return ai ? { ...tool, [AI]: ai } : tool; };

const madeIt = (tool, marks) => marks.some((m) => tool[AI].sums.includes(m));
export const aiSum = (tool, name) => Boolean(tool?.[AI]) && calcsOf(tool).some((c) => c.of === tool.of && c.name === name && madeIt(tool, marksOf(c, calcsOf(tool))));
export const aiValue = (tool, v) => (typeof v === "string" && tool?.[AI]?.values.includes(mark(v)) ? aiText(v) : v);
/** A label over a figure, marked where it is the AI's; and a column by the name their AI gave the sum in it, by its working (workings). */
export const aiLabel = (tool, w) => (tool?.[AI]?.words.includes(mark(String(w ?? ""))) ? aiText(w) : w);
/** In a longer heading ("Total running low") only the name itself is theirs. */
const nameWithin = (label, property) => { if (bare(label) !== String(label)) return label; const own = property.replace(/_/g, " "), at = String(label).toLowerCase().indexOf(own.toLowerCase()); return at < 0 ? aiText(label) : label.slice(0, at) + aiText(label.slice(at, at + own.length)) + label.slice(at + own.length); };
export const calledBy = (worked, property, label) => ((worked ?? []).some((x) => x.name === property && !x.mine) ? nameWithin(label, property) : label);
export const aiColumn = (tool, property, label) => (calcsOf(tool).some((c) => c.name === property) && tool[AI]?.words.includes(mark(property.replace(/_/g, " "))) ? nameWithin(label, property) : label);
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
  const cond = (kind, outer) => (w) => condSaid(!(w.value && typeof w.value === "object") ? { ...w, property: apart(name(kind, w.property)) } : { ...w, property: apart(name(kind, w.property)), value: { outer: apart(name(outer, w.value.outer)) } }, tool);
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
    // read from left to right, as it is worked out: a row of plus and less, or of times and divided by, needs no brackets
    return `${OP[on?.op] && !STRONG.has(on.op) === !STRONG.has(o.op) ? a : apart(a, /^$/)}, ${OP[o.op]} ${b}`;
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
    if (c.of !== tool.of || !shown.has(c.name) || !madeIt(tool, marksOf(c, calcs))) continue;
    const words = up(propSaid(c.name).trim()), always = typed.get(c.name), says = always && !c.rank ? `the number ${num(always.value)}, typed in, the same for every ${map.kinds[c.of].name.toLowerCase()}` : sumSaid(c, tool, map);
    if (!same(words, says)) out.push({ name: c.name, words, says, ...(ai.words.includes(mark(c.name.replace(/_/g, " "))) ? {} : { mine: true }), ...(always ? { typed: true } : {}) });
  }
  for (const f of figuresOf(tool)) {
    if (!madeIt(tool, figureMarks(f, calcs))) continue;
    const says = measuresSaid(f.measure, f.where, tool, map), always = typed.get(f.measure.property);
    if (!same(f.label, says)) out.push({ words: f.label, says, ...(ai.words.includes(mark(f.label)) ? {} : { mine: true }), ...(always ? { typed: true } : {}) });
  }
  return out;
}
export function workedSaid(xs) {
  const one = (x) => `“${x.words}” is ${x.says}.`, theirs = (xs ?? []).filter((x) => !x.mine), mine = (xs ?? []).filter((x) => x.mine);
  return [theirs.length ? `What your AI calls ${theirs.map(one).join(" ")}` : "", mine.length ? `Worked out the way your AI set it up: ${mine.map(one).join(" ")}` : ""].filter(Boolean).join(" ");
}
/** A list's name where only the name is at hand: quoted where the list kept by that name got it from their AI. */
export const namedIn = (lists, name) => ((lists ?? []).some((o) => o?.name && same(o.name, String(name)) && aiSaid(o)) ? aiText(name) : name);
export const quoted = (own) => (aiSaid(own) ? aiText(own.name) : own.name);
/** Every word of the AI's in a list goes through clean; what is the owner's stays as they typed it. */
export function readBack(own, clean) {
  const made = aiWordsOf(own), turned = [];
  const put = (is, w) => { if (typeof w !== "string" || !w || !made(is, w)) return w; const to = clean(w, is); if (to !== w) turned.push([is, to]); return to || w.replace(/[^\p{L}\p{N} ]/gu, ""); };
  const values = (x) => (Array.isArray(x) ? x.map(values) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === "value" && typeof v === "string" ? put("value", v) : values(v)])) : x);
  const tool = own.tool && values({ ...own.tool, ...(own.tool.name ? { name: put("name", own.tool.name) } : {}), ...(own.tool.words ? { words: put("heading", own.tool.words) } : {}),
    blocks: (own.tool.blocks ?? []).map((b) => (Array.isArray(b?.figures) ? { ...b, figures: b.figures.map((f) => (f?.label ? { ...f, label: put("label", f.label) } : f)) } : b)) });
  const next = { ...own, name: put("name", own.name), ...(own.asked ? { asked: put("asked", own.asked) } : {}), ...(tool ? { tool } : {}), ...(own.query ? { query: values(own.query) } : {}),
    ...(own.inputs ? { inputs: Object.fromEntries(Object.entries(own.inputs).map(([k, v]) => [k, typeof v === "string" ? put("value", v) : v])) } : {}) };
  if (!turned.length) return own;
  const add = (k, value) => [...new Set([...(own.ai?.[k] ?? []), ...turned.filter(([is]) => (is === "value") === value).map(([, w]) => mark(w))])];
  return Array.isArray(own.ai?.words) ? { ...next, ai: { ...own.ai, words: add("words", false), values: add("values", true) } } : next;
}
export const nameIn = (own) => (aiSaid(own) ? `${quoted(own)} (your AI's name for it)` : own.name);
