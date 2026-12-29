/**
 * A tool the owner builds or changes by hand (docs/build/FDE.md, "Built by the owner"): who is in it, what it shows and
 * in what order, the columns it works out, its charts and totals, its filters and the days it shows on Today. Every
 * change is drawn on their own numbers before anything is kept. No AI is asked and nothing is sent.
 *
 * What is kept is what Hubris itself builds: a spec lib/tool.js checkTool accepts, in the owner's own lists
 * (lib/own.js). The form is that spec in plain boxes, read both ways: formOf(spec) fills the boxes, specOf(form) makes
 * the spec. A part the boxes have no words for (a formula three deep, a table of its own) is never lost: it is shown as
 * a sentence, kept as it was, and can be taken off. A list that is one measure or reading rather than a tool on the map
 * has the few boxes it can take: its name, its question, its days and its line.
 *
 *   shapeParams(sp)                              { shape: name | true, on: kind } of an address
 *   shapeScreen(inputs, { shape, on }, { href }) the screen: a kept tool to change, a new one, or what to build it on
 *                                                (from: a kept tool to copy, a recipe or one only ready, startOf)
 *   shapeAnswer(inputs, asked, { at, seat })     do "look": { form, preview } or { form, say }, nothing kept;
 *                                                do "keep": { list, log, name, said } to save, or { say }
 *
 * A change keeps the version before it (lib/argo.js keepVersion), so "Put back the earlier version" undoes it. It is
 * kept only on the version it was opened from (its seal). Pure: no clock, no storage, no network.
 */
import { aiColumn, aiOf, marked, namedIn, quoted, withAi, workedSaid, workings } from "./worked_out.js";
import { isDeepStrictEqual } from "node:util";
import { NOT_YOURS } from "./access.js";
import { keepVersion } from "./argo.js";
import { kindTile } from "./icons.js";
import { SHEETS, fold, mapShape } from "./ontology.js";
import { nameFollows } from "./list_name.js";
import { MAX_OWN, MEASURES, WEEKDAYS, mapOf, misfit, namedLists, ownResult, readOwn, toolOf } from "./own.js";
import { keptKey } from "./own_propose.js";
import { sealOf } from "./own_sheet.js";
import { examplesOf, firstForm } from "./shape_first.js";
import { TooMuch, calledIn, checkTool, propSaid, runTool, toolSaid } from "./tool.js";
import { heldStill } from "./board_page.js";
import { toolScreen } from "./tool_page.js";
import { RECIPES } from "./tool_recipes.js";
import { lastDay } from "./last_day.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const n = (x) => Number(x).toLocaleString("en-US");
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const str = (v, max = 120) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, max) : "");
const list = (v, max) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(0, max) : []);
const label = (p) => cap(propSaid(p));

/** The most of each part, as lib/tool.js takes them. */
const MOST = { show: 8, where: 6, any: 6, calcs: 8, charts: 5, filters: 8 };
/** The two lists of conditions a tool has: every one of these, and at least one of these. */
const CONDS = ["where", "any"];
const ROWS_SHOWN = 12, VALUES = 40;
const FALLBACK = "Your new tool";

export class Say extends Error {}
const say = (m) => { throw new Say(m); };

// ── the words of the boxes ──
export const OPS = {
  number: [[">", "is over"], [">=", "is at least"], ["<", "is under"], ["<=", "is at most"], ["=", "is"], ["!=", "is not"], ["is_empty", "has no value"], ["not_empty", "has a value"]],
  text: [["=", "is"], ["!=", "is not"], ["contains", "contains"], ["is_empty", "has no value"], ["not_empty", "has a value"]],
  date: [["<", "is before"], ["<=", "is on or before"], [">", "is after"], [">=", "is on or after"], ["=", "is"], ["is_empty", "has no value"], ["not_empty", "has a value"]],
  "yes/no": [["yes", "is yes"], ["no", "is no"], ["is_empty", "has no value"], ["not_empty", "has a value"]],
};
export const WHEN = [["ago", "days ago"], ["ahead", "days from now"], ["day", "a day"]];
const MATH = [["+", "plus"], ["-", "minus"], ["*", "times"], ["/", "divided by"], ["pct", "how far above, in %"], ["share", "as a % of"]];
const HOW = [["math", "From two numbers"], ["since", "Days since a day"], ["linked", "From what it's linked to"], ["rank", "Its place in line"]];
const AGG = [["count", "How many"], ["sum", "Total"], ["avg", "Average"], ["max", "Most"], ["min", "Least"]];
const KINDS = [["figure", "One big number"], ["bar", "Bar chart"], ["pie", "Pie chart"], ["pivot", "Grid with totals"]];
let every_ = null;
// read on first use: own.js and this file load each other through the screens, so its weekdays are not there while this loads
const EVERY = () => (every_ ??= [["day", "Every morning"], ...[1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), `Every ${WEEKDAYS[d]}`]), ["0", "Only when I open it"]]);
/** The days, inside a sentence: "every Monday". */
const dayOf = (every) => EVERY().find(([k]) => k === String(every))[1].replace(/^E/, "e");
export const NO_VALUE = new Set(["is_empty", "not_empty", "yes", "no"]);
const typeOf = (props, p) => props[p]?.type ?? null;
const pick = (pairs, v) => (pairs.some(([k]) => k === v) ? v : pairs[0][0]);

// ── a condition, both ways ──
const AGO = /^(?:today|(\d{1,4}) days? ago|in (\d{1,4}) days?)$/, ISO = /^\d{4}-\d{2}-\d{2}$/;
/** A condition as the boxes hold it, or null where they have no words for it. */
export function condForm(w, props) {
  const t = typeOf(props, w.property);
  if (!t || (w.value && typeof w.value === "object")) return null;
  if (t === "yes/no" && w.op === "=" && typeof w.value === "boolean") return { p: w.property, op: w.value ? "yes" : "no", v: "", when: "" };
  if (!OPS[t].some(([k]) => k === w.op)) return null;
  if (NO_VALUE.has(w.op)) return { p: w.property, op: w.op, v: "", when: "" };
  if (t !== "date") return typeof w.value === (t === "number" ? "number" : "string") ? { p: w.property, op: w.op, v: String(w.value), when: "" } : null;
  const m = AGO.exec(String(w.value));
  if (m) return { p: w.property, op: w.op, v: String(m[2] ?? m[1] ?? 0), when: m[2] ? "ahead" : "ago" };
  return ISO.test(w.value) ? { p: w.property, op: w.op, v: w.value, when: "day" } : null;
}
/** The boxes of a condition, whatever was sent: its choices held to what the property can take. */
export function condTidy(c, props) {
  const p = Object.hasOwn(props, str(c.p)) ? str(c.p) : "", t = typeOf(props, p);
  if (!p) return { p: "", op: "", v: "", when: "" };
  return { p, op: pick(OPS[t], str(c.op)), v: str(c.v), when: t === "date" ? pick(WHEN, str(c.when)) : "" };
}
function numberIn(v, what) {
  const x = str(v).replace(/^\$|[,\s]|%$/g, "");
  return x !== "" && Number.isFinite(Number(x)) ? Number(x) : say(`${what} needs a number.`);
}
export function condSpec(c, props) {
  if (!c.p) say("Choose what each condition reads, or take the empty one off.");
  const t = typeOf(props, c.p), what = `“${label(c.p)} ${OPS[t].find(([k]) => k === c.op)[1]}”`;
  if (c.op === "yes" || c.op === "no") return { property: c.p, op: "=", value: c.op === "yes" };
  if (NO_VALUE.has(c.op)) return { property: c.p, op: c.op };
  if (t === "number") return { property: c.p, op: c.op, value: numberIn(c.v, what) };
  if (t === "text") return { property: c.p, op: c.op, value: c.v || say(`${what} needs a word to look for.`) };
  if (c.when === "day") return { property: c.p, op: c.op, value: ISO.test(c.v) ? c.v : say(`${what} needs a day.`) };
  const days = numberIn(c.v, what);
  if (!Number.isInteger(days) || days < 0 || days > 9999) say(`${what} needs a whole number of days.`);
  return { property: c.p, op: c.op, value: days === 0 ? "today" : c.when === "ahead" ? `in ${days} days` : `${days} days ago` };
}

// ── a worked-out column, both ways ──
/** The kind of thing one or two links lead to from another, or null where they lead nowhere. */
const endOf = (map, kind, path) => path.reduce((here, name) => (here && map.linksOf(here).find((l) => l.link === name)?.to) || null, kind);
/**
 * What a thing is linked to, and what those are linked to in turn: { path, to, says }. The second step leaves out the way
 * back, and any kind this business has none of. Each thing reached counts once, however many ways lead to it
 * (lib/tool.js reach).
 */
function reachedFrom(kind, map, ont) {
  const some = (k) => !ont || ont.things(k).length > 0, named = (k) => map.kinds[k].plural;
  const near = map.linksOf(kind).map((l) => ({ path: l.link, to: l.to, says: `${named(l.to)} (${l.says})` }));
  const far = map.linksOf(kind).filter((l) => some(l.to)).flatMap((l) => map.linksOf(l.to).filter((x) => x.link !== l.link && x.to !== kind && some(x.to)).map((x) => ({ path: `${l.link}.${x.link}`, to: x.to, says: `${named(x.to)}, through its ${named(l.to).toLowerCase()}`, more: x.says })));
  for (const x of far) if (far.some((y) => y !== x && y.says === x.says)) x.full = `${x.says} (${x.more})`;
  return { near, far: far.map(({ more: _m, full, ...x }) => ({ ...x, says: full ?? x.says })) };
}
const side = (o) => (o && "property" in o ? { x: `p:${o.property}`, n: "" } : o && "number" in o ? { x: "n", n: String(o.number) } : o?.days_since?.property ? { x: `d:${o.days_since.property}`, n: "" } : null);
function calcForm(c, map) {
  const base = { from: c.name, was: c.name, name: label(c.name), how: "math", a: "", an: "", op: "-", b: "", bn: "", agg: "count", over: "", by: "", dir: "desc", cp: "", cop: "", cv: "", cwhen: "" };
  if (c.rank) return { ...base, how: "rank", by: c.rank.by, dir: c.rank.dir };
  const f = c.formula;
  if (f.days_since?.property) return { ...base, how: "since", by: f.days_since.property };
  for (const [agg] of AGG) if (f[agg]) {
    const x = f[agg], end = x.path.length <= 2 && endOf(map, c.of, x.path);
    if (!end || (x.where?.length ?? 0) > 1 || (x.property && typeOf(map.propertiesOf(end), x.property) !== "number")) return null;
    const w = x.where?.length ? condForm(x.where[0], map.propertiesOf(end)) : { p: "", op: "", v: "", when: "" };
    return w && { ...base, how: "linked", agg, over: `${x.path.join(".")}|${x.property ?? ""}`, cp: w.p, cop: w.op, cv: w.v, cwhen: w.when };
  }
  const share = f.op === "*" && f.a?.op === "/" && f.b?.number === 100;
  const a = side(share ? f.a.a : f.a), b = side(share ? f.a.b : f.b);
  if (!a || !b || !(share || MATH.some(([k]) => k === f.op))) return null;
  return { ...base, op: share ? "share" : f.op, a: a.x, an: a.n, b: b.x, bn: b.n };
}
/** A column's name as the spec keeps it: "Margin per hour" is margin_per_hour. */
export function slugOf(name) {
  const s = fold(name).replace(/%/g, " pct ").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30).replace(/_+$/, "");
  return s && !/^[a-z]/.test(s) ? `n_${s}`.slice(0, 30) : s;
}
const overOf = (c) => { const [path = "", property = ""] = str(c.over).split("|"); return { path, steps: path ? path.split(".") : [], property }; };
function calcTidy(c, kind, props, map) {
  const out = { from: str(c.from, 31), was: str(c.was, 31), name: str(c.name, 40), how: pick(HOW, str(c.how)), a: "", an: str(c.an, 20), op: pick(MATH, str(c.op)), b: "", bn: str(c.bn, 20), agg: pick(AGG, str(c.agg)), over: "", by: "", dir: c.dir === "asc" ? "asc" : "desc", cp: "", cop: "", cv: "", cwhen: "" };
  const okSide = (x) => (x === "n" || (x.startsWith("p:") && typeOf(props, x.slice(2)) === "number") || (x.startsWith("d:") && typeOf(props, x.slice(2)) === "date") ? x : "");
  out.a = okSide(str(c.a)); out.b = okSide(str(c.b));
  const want = out.how === "since" ? ["date"] : ["number", "date"];
  if (want.includes(typeOf(props, str(c.by)))) out.by = str(c.by);
  const { path, steps, property } = overOf(c), end = steps.length && steps.length <= 2 ? endOf(map, kind, steps) : null;
  if (end) {
    const theirs = map.propertiesOf(end);
    out.over = `${path}|${out.agg !== "count" && typeOf(theirs, property) === "number" ? property : ""}`;
    const w = condTidy({ p: c.cp, op: c.cop, v: c.cv, when: c.cwhen }, theirs);
    Object.assign(out, { cp: w.p, cop: w.op, cv: w.v, cwhen: w.when });
  }
  return out;
}
function calcSpec(c, kind, props, map) {
  const name = c.was || say("Name the column you want worked out."), what = `“${label(name)}”`;
  const block = (rest) => ({ id: `c_${name}`.slice(0, 31), block: "calculation", name, ...rest });
  const unitOf = (x) => (x === "n" ? null : x.startsWith("d:") ? "days" : props[x.slice(2)]?.unit ?? null);
  if (c.how === "rank") return block({ rank: { by: c.by || say(`${what}: choose what puts them in line.`), dir: c.dir } });
  if (c.how === "since") return block({ unit: "days", formula: { days_since: { property: c.by || say(`${what}: choose the day to count from.`) } } });
  if (c.how === "linked") {
    const { steps, property } = overOf(c), end = (steps.length ? endOf(map, kind, steps) : null) ?? say(`${what}: choose what it is worked out from.`);
    const theirs = map.propertiesOf(end), where = c.cp ? [condSpec({ p: c.cp, op: c.cop, v: c.cv, when: c.cwhen }, theirs)] : [];
    if (c.agg === "count") return block({ unit: "count", formula: { count: { path: steps, where } } });
    return block({ unit: theirs[property]?.unit ?? null, formula: { [c.agg]: { path: steps, property: property || say(`${what}: choose which number to use.`), where } } });
  }
  const read = (x, v) => (x === "n" ? { number: numberIn(v, what) } : x.startsWith("d:") ? { days_since: { property: x.slice(2) } } : x ? { property: x.slice(2) } : say(`${what}: choose both numbers.`));
  const a = read(c.a, c.an), b = read(c.b, c.bn), ua = unitOf(c.a), ub = unitOf(c.b);
  if (c.op === "share") return block({ unit: "%", formula: { op: "*", a: { op: "/", a, b }, b: { number: 100 } } });
  const unit = c.op === "pct" ? "%" : c.op === "/" ? (ua === ub || ub === "%" ? null : ua) : c.op === "*" ? [ua, ub].find((u) => u === "$") ?? ua ?? ub : ua ?? ub;
  return block({ unit, formula: { op: c.op, a, b } });
}

// ── a chart or a total, both ways ──
const measureForm = (m) => ({ agg: m.op, mp: m.property ?? "" });
const BUCKETS = { bar: ["week", "month"], pivot: ["week", "month", "quarter", "year"] };
const EMPTY_CHART = { id: "", kind: "figure", by: "", bucket: "", split: "", agg: "count", mp: "", label: "" };
/** The charts of one block, or null where the boxes have no words for it. */
function chartForm(b) {
  if (b.block === "figures") return b.figures.some((f) => f.where.length) ? null : b.figures.map((f) => ({ ...EMPTY_CHART, id: b.id, label: f.label, ...measureForm(f.measure) }));
  if (b.block === "pie") return [{ ...EMPTY_CHART, id: b.id, kind: "pie", by: b.by, ...measureForm(b.measure) }];
  if (b.block === "bar") return [{ ...EMPTY_CHART, id: b.id, kind: "bar", by: b.x, bucket: b.bucket ?? "", split: b.by ?? "", ...measureForm(b.measure) }];
  if (b.block !== "pivot" || b.rows.length > 1 || b.measures.length > 1) return null;
  const col = b.column ? `${b.column.property}${b.column.bucket ? `|${b.column.bucket}` : ""}` : "";
  return [{ ...EMPTY_CHART, id: b.id, kind: "pivot", by: b.rows[0].property, bucket: b.rows[0].bucket ?? "", split: col, ...measureForm(b.measures[0]) }];
}
const BY = { bar: ["text", "yes/no", "date", "number"], pie: ["text", "yes/no"], pivot: ["text", "yes/no", "date"] };
const splitOf = (c) => { const [p, bucket = ""] = str(c.split).split("|"); return { p, bucket }; };
function chartTidy(c, props) {
  const kind = pick(KINDS, str(c.kind)), by = (BY[kind] ?? []).includes(typeOf(props, str(c.by))) ? str(c.by) : "", s = splitOf(c), st = typeOf(props, s.p);
  const split = (kind === "bar" || kind === "pivot") && ["text", "yes/no"].includes(st) ? s.p : kind === "pivot" && st === "date" ? `${s.p}|${pick(BUCKETS.pivot.map((x) => [x]), s.bucket)}` : "";
  const agg = pick(AGG, str(c.agg));
  return { id: str(c.id, 31), kind, by, bucket: typeOf(props, by) === "date" ? (BUCKETS[kind].includes(str(c.bucket)) ? str(c.bucket) : "month") : "", split, agg, mp: agg !== "count" && typeOf(props, str(c.mp)) === "number" ? str(c.mp) : "", label: str(c.label, 40) };
}
function chartSpec(c, base) {
  const what = KINDS.find(([k]) => k === c.kind)[1].toLowerCase();
  const measure = c.agg === "count" ? { op: "count" } : { op: c.agg, property: c.mp || say(`Choose which number the ${what} adds up.`) };
  if (c.kind === "figure") return { label: c.label || (c.agg === "count" ? "How many" : `${AGG.find(([k]) => k === c.agg)[1]} ${propSaid(c.mp)}`), measure };
  const by = c.by || say(`Choose what the ${what} goes by.`);
  if (c.kind === "pie") return { block: "pie", by, measure };
  if (c.kind === "bar") return { block: "bar", x: by, ...(c.split ? { by: c.split } : {}), measure, ...(c.bucket ? { bucket: c.bucket } : {}) };
  const s = splitOf(c), group = (p, bucket) => ({ property: p, ...(bucket ? { bucket } : {}) });
  return { block: "pivot", rows: [group(by, c.bucket)], ...(s.p ? { column: group(s.p, s.bucket) } : {}), measures: [measure], ...(base?.block === "pivot" ? { limit: base.limit } : {}) };
}

// ── the whole form ──
const calcProps = (spec) => Object.fromEntries((spec?.blocks ?? []).filter((b) => b.block === "calculation" && b.of === spec.of).map((b) => [b.name, { type: "number", unit: b.unit }]));
/** The properties a form's boxes may name: the kind's own, and the columns it works out. */
function propsFor(form, base, map) {
  const kept = (base?.blocks ?? []).filter((b) => b.block === "calculation" && form.calcs.some((c) => c.as === b.id) && b.of === form.of);
  const units = Object.fromEntries((base?.blocks ?? []).filter((b) => b.block === "calculation").map((b) => [b.name, b.unit]));
  return { ...map.propertiesOf(form.of), ...Object.fromEntries([...kept.map((b) => [b.name, b.unit]), ...form.calcs.filter((c) => c.was && !c.as).map((c) => [c.was, units[c.was] ?? null])].map(([p, unit]) => [p, { type: "number", unit }])) };
}

/** A checked tool as its boxes. */
function formOf(spec, map) {
  const props = { ...map.propertiesOf(spec.of), ...calcProps(spec) }, of = spec.of;
  const table = spec.blocks.find((b) => b.block === "table");
  const charts = [], rest = [];
  for (const b of spec.blocks) {
    if (["calculation", "details", "check"].includes(b.block) || b === table) continue;
    const c = chartForm(b);
    if (c) charts.push(...c); else rest.push({ as: b.id });
  }
  return { of,
    show: (table?.show ?? []).map((p) => ({ p, fill: Boolean(table.fill?.includes(p)) })),
    sort: { p: table?.sort[0]?.by ?? "", dir: table?.sort[0]?.dir ?? "desc" },
    ...Object.fromEntries(CONDS.map((k) => [k, (spec[k] ?? []).map((w, i) => condForm(w, props) ?? { as: String(i) })])),
    calcs: spec.blocks.filter((b) => b.block === "calculation").map((b) => (b.of === of ? calcForm(b, map) : null) ?? { as: b.id }),
    charts, rest, filters: [...spec.filters] };
}

/** Whatever was sent, held to the shape of the form and to what this business's map has. */
function tidyForm(asked, base, map) {
  const of = base?.of ?? (typeof asked?.of === "string" && Object.hasOwn(map.kinds, asked.of) ? asked.of : null);
  if (!of) return null;
  const parts = new Set((base?.blocks ?? []).map((b) => b.id));
  const as = (x) => ({ as: str(x.as, 31) });
  const f = { name: str(asked.name, 60), asked: str(asked.asked, 300), every: pick(EVERY(), str(asked.every)), of,
    calcs: list(asked.calcs, MOST.calcs + 16).filter((c) => c.as == null || parts.has(str(c.as, 31))).map((c) => (c.as != null ? as(c) : { ...c, from: parts.size && base.blocks.some((b) => b.block === "calculation" && b.name === str(c.from, 31)) ? str(c.from, 31) : "", was: str(c.was, 31), name: str(c.name, 40) })) };
  // a column given a new name takes it everywhere the form says it
  const names = new Map(), taken = new Set([...Object.keys(map.propertiesOf(of)), ...f.calcs.filter((c) => c.as).map((c) => c.as)]);
  const problems = [];
  for (const c of f.calcs) {
    if (c.as != null) continue;
    if (c.was && label(c.was) === c.name) { taken.add(c.was); continue; }
    const id = slugOf(c.name);
    if (!id) { if (c.name) problems.push(`“${c.name}” needs a letter or a number in it.`); c.name = c.was ? label(c.was) : c.name; continue; }
    if (taken.has(id) || f.calcs.some((x) => x !== c && x.was === id)) { problems.push(`There is already a column called ${label(id).toLowerCase()}. Give yours another name.`); if (c.was) c.name = label(c.was); continue; }
    if (c.was) names.set(c.was, id);
    c.was = id; taken.add(id);
  }
  const now = (p) => names.get(str(p)) ?? str(p), nowIn = (x) => (/^[pd]:/.test(str(x)) ? `${str(x).slice(0, 2)}${now(str(x).slice(2))}` : str(x));
  for (const c of f.calcs) if (c.as == null) Object.assign(c, { a: nowIn(c.a), b: nowIn(c.b), by: now(c.by) });
  const props = propsFor(f, base, map);
  f.calcs = f.calcs.map((c) => (c.as != null ? c : calcTidy(c, of, props, map)));
  const sheet = Object.hasOwn(SHEETS, of) ? SHEETS[of] : [];
  const gone = (p) => { if (str(p)) problems.push(`${label(str(p))} isn't there any more, so it came off.`); return ""; };
  f.show = list(asked.show, 40).map((x) => ({ p: Object.hasOwn(props, now(x.p)) ? now(x.p) : gone(x.p), fill: x.fill === true && sheet.includes(now(x.p)) }));
  f.sort = { p: Object.hasOwn(props, now(asked.sort?.p)) ? now(asked.sort?.p) : "", dir: asked.sort?.dir === "asc" ? "asc" : "desc" };
  for (const k of CONDS) f[k] = list(asked[k], 40).map((c) => (c.as != null && base?.[k]?.[Number(c.as)] ? as(c) : condTidy({ ...c, p: now(c.p) }, props)));
  f.charts = list(asked.charts, 40).map((c) => chartTidy({ ...c, by: now(c.by), mp: now(c.mp), split: (() => { const s = splitOf(c); return s.p ? `${now(s.p)}${s.bucket ? `|${s.bucket}` : ""}` : ""; })() }, props));
  f.rest = list(asked.rest, 40).filter((x) => parts.has(str(x.as, 31))).map(as);
  f.filters = [...new Set((Array.isArray(asked.filters) ? asked.filters : []).map(now))].filter((p) => Object.hasOwn(props, p));
  // what a column of the kept tool is called now, for the parts of it the boxes don't hold
  const nowCalled = new Map(f.calcs.filter((c) => c.from && c.was && c.from !== c.was).map((c) => [c.from, c.was]));
  return { form: f, props, names: nowCalled, problem: problems[0] ?? null };
}

/** A part kept as it was, with any column renamed since said by its new name. */
const renamed = (x, names) => (Array.isArray(x) ? x.map((y) => renamed(y, names)) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, ["id", "block", "label", "value"].includes(k) && typeof v === "string" ? v : renamed(v, names)])) : typeof x === "string" && names.has(x) ? names.get(x) : x);

/** A box's words with every column said by the name the kept tool has it under. */
const unnamed = (v, names) => { const was = [...names].find(([, now]) => v === now || v === `p:${now}` || v === `d:${now}`); return was ? v.replace(was[1], was[0]) : v; };

/** Worked-out columns in the order they can be worked out: one that reads another comes after it. */
function inTurn(calcs) {
  const names = new Set(calcs.map((c) => c.name)), out = [], done = new Set();
  const reads = (x) => (Array.isArray(x) ? x.flatMap(reads) : x && typeof x === "object" ? Object.values(x).flatMap(reads) : typeof x === "string" && names.has(x) ? [x] : []);
  const needs = new Map(calcs.map((c) => [c.name, reads([c.formula ?? null, c.rank ?? null])]));
  while (out.length < calcs.length) {
    const next = calcs.find((c) => !done.has(c.name) && needs.get(c.name).every((p) => done.has(p)));
    if (!next) say(`“${label(calcs.find((c) => !done.has(c.name)).name)}” is worked out from itself. Choose something else for it.`);
    done.add(next.name); out.push(next);
  }
  return out;
}

/** The form as a spec for checkTool, or a Say. */
function specOf(f, base, props, names, map) {
  const baseOf = (id) => renamed(base.blocks.find((b) => b.id === id), names);
  for (const [k, what] of [["show", "columns"], ["where", "conditions"], ["any", "conditions with “or” between them"], ["charts", "charts and totals"], ["filters", "filters"]]) if (f[k].length > MOST[k]) say(`A tool takes at most ${MOST[k]} ${what}.`);
  const calcs = inTurn(f.calcs.map((c) => {
    if (c.as != null) return baseOf(c.as);
    // one the owner left as it was stays exactly as it was; a changed one is read by the unit its new sum comes to
    const old = c.from ? base.blocks.find((b) => b.block === "calculation" && b.name === c.from) : null, now = calcSpec(c, f.of, props, map);
    const kept = old && !Object.entries(calcForm(old, map)).some(([k, v]) => !["was", "name"].includes(k) && v !== (names.size && typeof c[k] === "string" ? unnamed(c[k], names) : c[k]));
    const made = kept ? renamed(old, names) : old ? { ...now, id: old.id } : now;
    props[c.was] = { type: "number", unit: made.unit ?? null };
    return made;
  }));
  const [where, any] = CONDS.map((k) => f[k].map((c) => (c.as != null ? renamed(base[k][Number(c.as)], names) : condSpec(c, props))));
  const show = f.show.map((x) => x.p || say("Choose what each column shows, or take the empty one off."));
  if (new Set(show).size < show.length) say(`${label(show.find((p, i) => show.indexOf(p) !== i))} is a column twice. Take one off.`);
  const was = base?.blocks.find((b) => b.block === "table"), used = new Set();
  const idFor = (want) => { let id = want, i = 2; while (used.has(id)) id = `${want}_${i++}`; used.add(id); return id; };
  for (const c of calcs) used.add(c.id);
  for (const r of f.rest) used.add(r.as);
  const fill = f.show.filter((x) => x.fill).map((x) => x.p);
  if (fill.length && show[0] !== Object.keys(map.propertiesOf(f.of))[0] && !(f.of === "item" && ["item", "code"].includes(show[0]))) say(`To type into a column, ${label(Object.keys(map.propertiesOf(f.of))[0]).toLowerCase()} comes first, so each line says whose it is.`);
  const second = was?.sort[0]?.by === f.sort.p && was.sort[1] && Object.hasOwn(props, was.sort[1].by) ? [was.sort[1]] : [];
  const table = show.length ? { id: idFor(was?.id ?? "rows"), block: "table", show, sort: f.sort.p ? [{ by: f.sort.p, dir: f.sort.dir }, ...second] : [], limit: was?.limit ?? 20, ...(fill.length ? { fill } : {}) } : null;
  const figures = f.charts.filter((c) => c.kind === "figure"), charts = f.charts.filter((c) => c.kind !== "figure");
  if (figures.length > 6) say("At most six big numbers fit across the top.");
  const figs = figures.length ? [{ id: idFor(figures[0].id || "figs"), block: "figures", figures: figures.map((c) => chartSpec(c, null)) }] : [];
  const drawn = charts.map((c) => { const old = base?.blocks.find((b) => b.id === c.id); return { id: idFor((old?.block === c.kind && c.id) || c.kind), ...chartSpec(c, old) }; });
  const grids = drawn.filter((b) => b.block === "pivot"), rest = f.rest.map((r) => baseOf(r.as));
  if (!table && !grids.length && !rest.some((b) => ["table", "pivot", "board", "calendar"].includes(b.block))) say("Choose at least one column to show.");
  // the first of its table and its grids is what Today reads: a grid that led still leads, and a new one follows the table
  const led = base?.blocks.find((b) => b.block === "table" || b.block === "pivot")?.block === "pivot";
  const d = base?.blocks.find((b) => b.block === "details"), fresh = calcs.filter((c) => c.of == null && !base?.blocks.some((b) => b.block === "calculation" && (names.get(b.name) ?? b.name) === c.name)).map((c) => c.name);
  const all = Object.keys(props), seen = d ? [...fresh, ...renamed(d.show, names).filter((p) => all.includes(p))] : [...calcs.filter((c) => c.of == null || c.of === f.of).map((c) => c.name), ...Object.keys(map.propertiesOf(f.of))];
  const details = d || !base ? [{ ...(d ? renamed(d, names) : { block: "details" }), id: idFor(d?.id ?? "one"), show: [...new Set(seen)].slice(0, 16) }] : [];
  const c = base?.blocks.find((b) => b.block === "check"), day = f.every === "day" ? "every day" : WEEKDAYS[Number(f.every)];
  const check = day ? [{ ...(c ?? { block: "check" }), id: idFor(c?.id ?? "watch"), days: day }] : [];
  const lead = led ? [...grids, ...(table ? [table] : [])] : [...(table ? [table] : []), ...grids];
  return { name: f.name || FALLBACK, of: f.of, where, ...(any.length ? { any } : {}), filters: f.filters, blocks: [...calcs, ...figs, ...drawn.filter((b) => b.block !== "pivot"), ...lead, ...rest, ...details, ...check] };
}

// ── what is being changed ──
const asOfOf = (inputs) => lastDay(inputs?.rows, inputs?.today) || null;
const bareOf = ({ versions: _v, group: _g, ...o }) => o;   // the group goes with it by itself (lib/argo.js keepVersion)
/** The kept list a form was opened from: { o, seal, base } where base is its tool, or null for one that is not a tool. */
function opened(inputs, name) {
  const o = namedLists(inputs.own).find((x) => same(x.name, name));
  return o ? { o, seal: sealOf(bareOf(o)), base: toolOf(o, inputs) } : null;
}
// ── the screen ──
const options = (pairs, v, blank = null) => (blank == null ? "" : `<option value="">${esc(blank)}</option>`) + pairs.map(([k, s]) => `<option value="${esc(k)}"${String(k) === String(v) ? " selected" : ""}>${esc(s)}</option>`).join("");
const box = (l, inner, cls = "") => `<label class="ob-in ${cls}"><span class="ob-in-l">${l}</span>${inner}</label>`;
const select = (l, name, pairs, v, { blank = null, cls = "" } = {}) => box(l, `<select name="${name}">${options(pairs, v, blank)}</select>`, cls);
const input = (l, name, v, more = "", cls = "") => box(l, `<input name="${name}" value="${esc(v)}" autocomplete="off" ${more}>`, cls);
const off = (what) => `<button type="button" class="yr-gap-x" data-sh-less aria-label="Take off ${esc(what)}">Take off</button>`;
const add = (part, words) => `<button type="button" class="ws-btn sh-add" data-sh-more="${part}">${esc(words)}</button>`;
const row = (part, inner, as = null) => `<li class="sh-row" data-sh-row="${part}"${as == null ? "" : ` data-as="${esc(as)}"`}>${inner}</li>`;
const asRow = (part, id, words) => row(part, `<p class="sh-as">${esc(words)}</p><div class="sh-end">${off("this part")}</div>`, id);
const pairsOf = (props, types, said = label) => Object.entries(props).filter(([, f]) => !types || types.includes(f.type)).map(([p]) => [p, said(p)]);

/** What a property reads on this business's own things, most first: offered while the owner types a word. */
export function valuesOf(ont, kind, p) {
  const counts = new Map();
  for (const x of ont.things(kind)) if (typeof x[p] === "string" && x[p]) counts.set(x[p], (counts.get(x[p]) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, VALUES).map(([v]) => v);
}

function screenParts(f, props, base, map, ont) {
  let reached = null;
  // a column that goes by the name their AI gave it says so in every menu, and on every button about it
  const called = (p) => aiColumn(base, p, label(p)), ofTypes = (from, types) => pairsOf(from, types, from === props ? called : label);
  const lists = new Map();   // the words offered for a condition's value, once a property
  const words = (kind, p) => { const id = `sh-v-${kind}-${p}`; if (!lists.has(id)) lists.set(id, `<datalist id="${id}">${(ont ? valuesOf(ont, kind, p) : []).map((v) => `<option value="${esc(v)}"></option>`).join("")}</datalist>`); return id; };
  const cond = (c, kind, kindProps, [np, nop, nv, nwhen], blank) => {
    const t = typeOf(kindProps, c.p), needs = t && !NO_VALUE.has(c.op);
    return select(blank === "All of them" ? "Only those where" : "What", np, ofTypes(kindProps), c.p, { blank })
      + (t ? select("How", nop, OPS[t], c.op) : "")
      + (needs && t === "date" ? select("Counted as", nwhen, WHEN, c.when) : "")
      + (needs ? input(t === "date" && c.when !== "day" ? "How many days" : t === "date" ? "The day" : "Value", nv, c.v, t === "date" && c.when === "day" ? 'type="date"' : t === "text" ? `list="${words(kind, c.p)}"` : 'inputmode="decimal"') : "");
  };
  const where = (c, k = "where") => (c.as != null ? asRow(k, c.as, cap(toolSaid({ ...base, any: [], where: [base[k][Number(c.as)]], filters: [], blocks: [] }, map)[0].replace(/^.*? where /, "").replace(/\.$/, "")))
    : row(k, cond(c, f.of, props, ["p", "op", "v", "when"], "Choose one") + `<div class="sh-end">${off("this condition")}</div>`));
  const sheet = Object.hasOwn(SHEETS, f.of) ? SHEETS[f.of] : [];
  const show = (x) => row("show", select("Column", "p", ofTypes(props), x.p, { blank: "Choose one" })
    + `<div class="sh-end"><button type="button" class="ws-btn sh-mv" data-sh-up aria-label="Move ${esc(x.p ? called(x.p) : "this column")} earlier">↑</button><button type="button" class="ws-btn sh-mv" data-sh-down aria-label="Move ${esc(x.p ? called(x.p) : "this column")} later">↓</button>`
    + (sheet.includes(x.p) ? `<label class="fs-tick"><input type="checkbox" name="fill"${x.fill ? " checked" : ""}> Type in it</label>` : "") + `${off(x.p ? called(x.p) : "this column")}</div>`);
  const sides = [...ofTypes(props, ["number"]).map(([p, s]) => [`p:${p}`, s]), ...ofTypes(props, ["date"]).map(([p, s]) => [`d:${p}`, `Days since ${calledIn(base, p)}`]), ["n", "A number I type"]];
  const calc = (c) => {
    if (c.as != null) { const b = base.blocks.find((x) => x.id === c.as); return asRow("calcs", c.as, `${called(b.name)}. ${toolSaid({ ...base, filters: [], where: [], blocks: [b] }, map)[1]}`); }
    const mine = sides.filter(([k]) => k !== `p:${c.was}`), num = (l, x, nx, v) => select(l, x, mine, c[x], { blank: "Choose one" }) + (c[x] === "n" ? input("The number", nx, v, 'inputmode="decimal"') : "");
    let rest = "";
    if (c.how === "math") rest = num("Take", "a", "an", c.an) + select("Then", "op", MATH, c.op) + num("This", "b", "bn", c.bn);
    if (c.how === "since") rest = select("Count from", "by", ofTypes(props, ["date"]), c.by, { blank: "Choose one" });
    if (c.how === "rank") rest = select("In line by", "by", ofTypes(props, ["number", "date"]).filter(([p]) => p !== c.was), c.by, { blank: "Choose one" }) + select("First is", "dir", [["desc", "The most, or the latest"], ["asc", "The least, or the earliest"]], c.dir);
    if (c.how === "linked") {
      const at = overOf(c), end = at.steps.length ? endOf(map, f.of, at.steps) : null, { near, far } = reached ??= reachedFrom(f.of, map, ont);
      const links = [...near, ...far];
      if (end && !links.some((x) => x.path === at.path)) links.push({ path: at.path, to: end, says: map.kinds[end].plural });
      const heads = [["What it's linked to", links.slice(0, near.length)], ["One step further", links.slice(near.length)]];
      const over = c.agg === "count" ? `<option value="">Choose one</option>${heads.map(([h, xs]) => (xs.length ? `<optgroup label="${h}">${options(xs.map((x) => [`${x.path}|`, x.says]), `${at.path}|`)}</optgroup>` : "")).join("")}`
        : `<option value="">Choose one</option>${links.map((x) => { const ps = ofTypes(map.propertiesOf(x.to), ["number"]); return ps.length ? `<optgroup label="${esc(x.says)}">${options(ps.map(([p, s]) => [`${x.path}|${p}`, `${map.kinds[x.to].plural}: ${s.toLowerCase()}`]), c.over)}</optgroup>` : ""; }).join("")}`;
      rest = select("Work out", "agg", AGG, c.agg) + box("Of its", `<select name="over">${over}</select>`)
        + (end ? cond({ p: c.cp, op: c.cop, v: c.cv, when: c.cwhen }, end, map.propertiesOf(end), ["cp", "cop", "cv", "cwhen"], "All of them") : "");
    }
    return row("calcs", `<input type="hidden" name="was" value="${esc(c.was)}"><input type="hidden" name="from" value="${esc(c.from)}">${input("Call it", "name", c.name, 'maxlength="40" placeholder="Money still open"')}${select("Worked out", "how", HOW, c.how)}${rest}<div class="sh-end">${off(c.was && label(c.was) === c.name ? called(c.was) : c.name || "this column")}</div>`);
  };
  const chart = (c) => {
    const t = typeOf(props, c.by), split = [...ofTypes(props, ["text", "yes/no"]).filter(([p]) => p !== c.by), ...(c.kind === "pivot" ? ofTypes(props, ["date"]).flatMap(([p, s]) => ["month", "quarter", "year"].map((b) => [`${p}|${b}`, `${s}, by ${b}`])) : [])];
    if (c.split && !split.some(([k]) => k === c.split)) split.push([c.split, `${called(splitOf(c).p)}, by ${splitOf(c).bucket}`]);
    return row("charts", `<input type="hidden" name="id" value="${esc(c.id)}">${select("Kind", "kind", KINDS, c.kind)}`
      + (c.kind === "figure" ? input("Call it", "label", c.label, 'maxlength="40" placeholder="Open with them"') : select(c.kind === "pivot" ? "Down the side" : "For each", "by", ofTypes(props, BY[c.kind]), c.by, { blank: "Choose one" }))
      + (t === "date" && c.kind !== "figure" ? select("By", "bucket", BUCKETS[c.kind].map((b) => [b, cap(b)]), c.bucket) : "")
      + (c.kind === "bar" || c.kind === "pivot" ? select(c.kind === "bar" ? "Split by" : "Across the top", "split", split, c.split, { blank: "Nothing" }) : "")
      + select("Show", "agg", AGG, c.agg) + (c.agg === "count" ? "" : select("Of", "mp", ofTypes(props, ["number"]), c.mp, { blank: "Choose one" }))
      + `<div class="sh-end">${off("this one")}</div>`);
  };
  const plural = map.kinds[f.of].plural.toLowerCase();
  const part = (key, title, line, items, more) => `<section class="ws-card sh-part"><header class="ws-card-h"><h2 class="ws-label">${esc(title)}</h2></header><div class="sh-b">${line ? `<p class="ob-why">${esc(line)}</p>` : ""}<ul class="sh-rows" data-sh-rows="${key}">${items}</ul>${more}</div></section>`;
  const canFilter = ofTypes(props).filter(([p]) => ["text", "yes/no"].includes(props[p].type) || f.filters.includes(p));
  const html = part("where", "Which ones are in it", f.where.length || f.any.length ? "" : `Every one of your ${plural}, until you add a condition.`, f.where.map((c) => where(c)).join(""), add("where", "Add a condition")
      + `<div class="sh-or"><p class="ob-why">${f.any.length ? (f.where.length ? "And any one of these:" : "Any one of these is enough:") : "Two things that are each enough by themselves go here: late, or over $5,000."}</p><ul class="sh-rows" data-sh-rows="any">${f.any.map((c) => where(c, "any")).join("")}</ul>${add("any", f.any.length ? "Or" : "Add an “or”")}</div>`)
    + part("show", "What it shows", "", f.show.map(show).join(""), `${add("show", "Add a column")}<div class="sh-two">${select("Put in order by", "sort_p", ofTypes(props), f.sort.p, { blank: "As they come" })}${select("Starting with", "sort_dir", [["desc", "The most, or the latest"], ["asc", "The least, or the earliest"]], f.sort.dir)}</div>`)
    + part("calcs", "Columns worked out for you", f.calcs.length ? "" : "Money still open, hours per job, orders this year: named by you, worked out on every line.", f.calcs.map(calc).join(""), add("calcs", "Work out a column"))
    + part("charts", "Charts and totals", "", f.charts.map(chart).join(""), add("charts", "Add a chart or a total"))
    + (f.rest.length ? part("rest", "Also in it", "", f.rest.map((r) => asRow("rest", r.as, toolSaid({ ...base, filters: [], where: [], blocks: [base.blocks.find((b) => b.id === r.as)] }, map)[1])).join(""), "") : "")
    + `<section class="ws-card sh-part"><header class="ws-card-h"><h2 class="ws-label">Filters beside it</h2></header><div class="sh-b sh-ticks">${canFilter.map(([p, s]) => `<label class="fs-tick"><input type="checkbox" data-sh-filter value="${esc(p)}"${f.filters.includes(p) ? " checked" : ""}> ${esc(s)}</label>`).join("")}</div></section>`;
  // an empty row of each part, for the browser to add without asking
  const blanks = [...CONDS.map((k) => [k, where(condTidy({}, props), k)]), ["show", show({ p: "", fill: false })], ["calcs", calc(calcTidy({}, f.of, props, map))], ["charts", chart({ ...EMPTY_CHART })]].map(([k, h]) => `<template data-sh-blank="${k}">${h}</template>`).join("");
  return html + blanks + [...lists.values()].join("");
}

const head = (f, simple = "") => `<section class="ws-card sh-part"><header class="ws-card-h"><h2 class="ws-label">What it is</h2></header><div class="sh-b sh-top">`
  + input("Call it", "name", f.name, 'maxlength="60" placeholder="Jobs behind schedule"') + input("The question it answers", "asked", f.asked, 'maxlength="300" placeholder="Which jobs are behind, and by how much?"')
  + select("On Today", "every", EVERY(), f.every) + simple + "</div></section>";
/** What is said about the boxes, and the buttons, always in reach at the foot of the form. */
const foot = (was, simple) => `<div class="sh-save"><p class="ow-note" role="status" aria-live="polite" data-sh-said></p><div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1" value="keep">${was ? "Keep these changes" : "Turn it on"}</button>${was && !simple ? '<button type="submit" class="ws-btn" value="copy">Keep as a new one</button>' : ""}<button type="button" class="ws-btn sh-see" data-sh-see>See it</button></div></div>`;

/** Over the boxes of one their AI set up: whose the words are, and how each figure it made up is worked out. */
function setUpBy(o, tool, ont) {
  const ai = aiOf(o);
  if (!ai?.words.length && !ai?.sums.length) return "";
  const said = tool ? workedSaid(workings(marked(tool, o), ont)) : "";
  return `<p class="ow-note" data-ai-boxes>Your AI set this up. What it wrote stays its own until you change it.${said ? ` ${esc(said)}` : ""}</p>`;
}
/** The boxes, drawn: the whole of the form's inside, which the browser puts back in place after each look. */
const formHtml = (f, ctx) => (ctx.simple ? head(f, f.value == null ? "" : input(ctx.lineSaid, "value", f.value, 'inputmode="decimal"')) : head(f) + screenParts(f, ctx.props, ctx.base, ctx.map, ctx.ont)) + foot(ctx.was, ctx.simple);

/** It as it would be kept, on today's files: what Today would say, then the tool itself. */
function previewOf(own, inputs, asOf, map, base) {
  const r = ownResult(own, inputs, asOf, { max: 3 });
  if (r.needs) return { say: r.much ?? `It needs ${r.needs} before it can show anything.` };
  const today = `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${own.every === 0 ? "In Build, when you open it" : `On Today, ${dayOf(own.every)}`}</h2><p class="ws-label ws-count">${n(r.total)}</p></header>`
    + (r.rows.length ? `<ul class="sh-today">${r.rows.map((x) => `<li><b>${esc(x.who)}</b> ${esc(x.says)}</li>`).join("")}</ul>` : `<p class="ws-empty">Nobody on your latest files.</p>`) + "</section>";
  const spec = own.recipe ? base : own.tool;
  if (!spec) return { html: today };
  const drawn = { ...spec, name: own.name, blocks: spec.blocks.filter((b) => !["details", "form", "check", "connection"].includes(b.block)).map((b) => (b.block === "table" ? { ...b, limit: ROWS_SHOWN } : b)) };
  return { html: today + toolScreen(heldStill(runTool(marked(drawn, own), mapOf(inputs, asOf)), "Once it is kept, cards are moved on the tool itself.")) };
}

/** An address's shape: a kept list by name, or a new one ("1"), and the kind it is built on. */
export function shapeParams(sp) {
  const s = (sp.get("shape") ?? "").slice(0, 60);
  return s ? { shape: s === "1" ? true : s, ...(sp.get("on") ? { on: sp.get("on").slice(0, 40) } : {}), ...(sp.get("from") ? { from: sp.get("from").slice(0, 200) } : {}), ...(sp.get("ex") ? { ex: sp.get("ex").slice(0, 40) } : {}) } : {};
}

/** The one number a query asks about ("over 30 days late"), which is a box like any other list's line; null where it asks about none, or several. */
const LINE_OPS = { ">": "over", ">=": "at least", "<": "under", "<=": "at most" };
const askedAbout = (o) => { const at = (o.measure || o.line ? [] : o.query?.where ?? []).flatMap((w, i) => (typeof w.value === "number" && Object.hasOwn(LINE_OPS, w.op) ? [i] : [])); return at.length === 1 ? { at: at[0], ...o.query.where[at[0]] } : null; };
const withLine = (o, value) => (o.measure ? { value } : o.line ? { line: { ...o.line, value } } : askedAbout(o) ? { query: { ...o.query, where: o.query.where.map((w, i) => (i === askedAbout(o).at ? { ...w, value } : w)) } } : {});
const simpleForm = (o) => ({ name: o.name, asked: o.asked ?? "", every: String(o.every ?? "day"), ...(o.measure ? { value: String(o.value) } : o.line ? { value: String(o.line.value) } : askedAbout(o) ? { value: String(askedAbout(o).value) } : {}) });
const simpleCtx = (o) => ({ simple: true, was: o.name, lineSaid: o.measure ? `Its line: ${o.op} how many${MEASURES[o.measure]?.unit === "days" ? " days" : MEASURES[o.measure]?.unit === "$" ? " dollars" : ""}` : o.line ? `Its line: ${propSaid(o.line.field.replace(/:/g, "_"))} ${o.line.op}` : askedAbout(o) ? `Its line: ${propSaid(askedAbout(o).field)} ${LINE_OPS[askedAbout(o).op]}` : "" });

// ── a new one started from what is there already ──
/** The book's recipes that ask for nothing first (one item, say): read on use, as this loads beside the book. */
const BOOK = () => Object.keys(RECIPES).filter((id) => !Object.values(RECIPES[id].inputs).some((s) => s.required));
/** A name nobody has yet: "Past due 2". */
function freeName(name, inputs) {
  const taken = (x) => namedLists(inputs.own).some((o) => same(o.name, x));
  let out = name.slice(0, 60);
  for (let i = 2; taken(out); i++) out = `${name.slice(0, 56)} ${i}`;
  return out;
}
/**
 * What a new tool starts from: "copy:<a kept tool's name>", "book:<a recipe>", "ready:<the key of one only ready>", or
 * the recipe itself as the form carries it ({ recipe, inputs, proposed } in JSON, so a look need not work out again what
 * is ready). { o, base, from } or null. It is kept as a new one, and what it started from stays as it is.
 */
function startOf(inputs, from, proposals, map) {
  const [how, ...rest] = String(from ?? "").split(":"), what = rest.join(":");
  let o = null, proposed = null, replaces = null, over = null;
  if (how === "copy") { const was = opened(inputs, what)?.o; if (was) { const { made_at: _m, changed_at: _c, put_back_at: _b, proposed: _p, ...own } = bareOf(was); o = { ...own, name: `${was.name.slice(0, 54)} copy`, ...(was.group ? { group: was.group } : {}) }; } }
  else if (how === "ready") { const p = proposals().find((x) => x.key === what); if (p) { o = p.own; proposed = keptKey(p.key); } }
  else {
    let raw = how === "book" && BOOK().includes(what) ? { recipe: what } : null;
    if (String(from).startsWith("{")) try { raw = JSON.parse(from); } catch { return null; }
    if (!raw || typeof raw.recipe !== "string") return null;
    const r = readOwn({ name: "x", asked: "x", recipe: raw.recipe, inputs: raw.inputs }, { rows: inputs.rows, map });
    if (r.own) o = { ...r.own, name: toolOf(r.own, inputs)?.name ?? "x", asked: "" };
    if (typeof raw.proposed === "string" && /^(?:[pg]|ai):/.test(raw.proposed)) proposed = raw.proposed.slice(0, 120);
  }
  // one their own AI built with them (lib/ai_draft.js): gone once it is answered, and one that changes a list they have goes on in its place
  if (proposed?.startsWith("ai:")) { const p = proposals().find((x) => x.key === proposed); if (!p) return null; replaces = p.replaces; over = p.over ?? ""; }
  const base = o && toolOf(o, inputs);
  if (!o || (!base && misfit(o, map))) return null;
  const carried = o.recipe ? JSON.stringify({ recipe: o.recipe, inputs: o.inputs ?? {}, ...(proposed ? { proposed } : {}) }) : String(from);
  return { o: { ...o, name: replaces ?? freeName(o.name, inputs) }, base, replaces, over, from: how === "copy" ? String(from) : carried, more: { ...(proposed ? { proposed } : {}), ...(o.group ? { group: o.group } : {}) } };
}
const formFor = (o, base, map) => (base ? { ...formOf(base, map), name: o.name, asked: o.asked ?? "", every: String(o.every ?? "day") } : simpleForm(o));
/** What is ready to start from, each with how many it shows today: the lists ready for the owner, then the book's. */
function startsHere(inputs, asOf, proposals, href) {
  const card = (from, name, why, total) => `<li><a class="ws-card" href="${esc(href({ shape: 1, from }))}"><b>${esc(name)}</b><span class="ws-num">${n(total)}</span><span class="ob-why">${esc(why)}</span></a></li>`;
  const ready = proposals().filter((p) => p.own), seen = new Set(ready.map((p) => p.own.recipe && JSON.stringify([p.own.recipe, p.own.inputs ?? {}])));
  const cards = ready.map((p) => ({ from: `ready:${p.key}`, name: p.name, why: p.own.asked, r: ownResult(p.own, inputs, asOf, { max: 1 }) }));
  for (const id of BOOK()) if (!seen.has(JSON.stringify([id, {}]))) { const o = { name: "x", recipe: id, inputs: {} }, tool = toolOf(o, inputs); if (tool) cards.push({ from: `book:${id}`, name: tool.name, why: `${cap(RECIPES[id].said({}))}.`, r: ownResult(o, inputs, asOf, { max: 1 }) }); }
  return cards.filter((c) => c.r.total && !c.r.needs).map((c) => card(c.from, c.name, c.why, c.r.total)).join("");
}

/** What a kept list's form opens with: { was, seal, form }, as the browser sends it back; or null. */
export function shapeOf(inputs, name) {
  const it = opened(inputs, name);
  return it && { was: it.o.name, seal: it.seal, form: formFor(it.o, it.base, mapShape(inputs.setup)) };
}

export function shapeScreen(inputs, { shape, on = null, from: started = null, ex = null }, { href = () => "#", proposals = () => [] } = {}) {
  const map = mapShape(inputs.setup), asOf = asOfOf(inputs), back = `<p class="om-back"><a href="#built">← Back to Build</a></p>`;
  const page = (body) => `<section class="ob ob-built sh" data-room-body="business">${back}${body}</section>`;
  if (!asOf) return page(`<h1 class="ow-greeting">Build a tool</h1><p class="ow-line">It needs invoices with a date on each before it can show anything.</p>`);
  const it = shape === true ? null : opened(inputs, shape);
  if (shape !== true && !it) return page(`<h1 class="ow-greeting">That one isn't in Build any more.</h1>`);
  const full = !it && namedLists(inputs.own).length >= MAX_OWN, start = !it && started && !full ? startOf(inputs, started, proposals, map) : null;
  if (!it && !start && (full || !(on && Object.hasOwn(map.kinds, on)))) {
    if (namedLists(inputs.own).length >= MAX_OWN) return page(`<h1 class="ow-greeting">Build a tool</h1><p class="ow-line">Build holds ${MAX_OWN} at most. Take one out, then build this one.</p>`);
    const ont = mapOf(inputs, asOf), kinds = Object.keys(map.kinds).map((k) => ({ k, t: map.kinds[k], c: ont.things(k).length })).filter((x) => x.c).sort((a, b) => Boolean(b.t.own) - Boolean(a.t.own));
    const starts = startsHere(inputs, asOf, proposals, href);
    return page(`<h1 class="ow-greeting">Build a tool</h1><p class="ow-line">${started ? "That one isn't there to start from any more. " : ""}What is it about? Each line of it will be one of these.</p><ul class="sh-kinds">${kinds.map(({ k, t, c }) => `<li><a class="ws-card" href="${esc(href({ shape: 1, on: k }))}"><b>${kindTile(k, "s")}${esc(t.plural)}</b><span class="ws-num">${n(c)}</span><span class="ob-why">${esc(t.means)}</span></a></li>`).join("")}</ul><p class="ow-note">Not here? <a href="${esc(href({ define: 1 }))}">Add a kind of your own</a>, then build on it.</p>${starts ? `<h2 class="ow-greeting sh-from-h">Or start from one of these</h2><p class="ow-line">Each shows something on your files today. Change what you like and keep it as your own.</p><ul class="sh-kinds">${starts}</ul>` : ""}`);
  }
  const ont = mapOf(inputs, asOf), examples = it || start ? [] : examplesOf(on, ont, map, condSpec), chosen = examples.find((x) => x.key === ex) ?? null;
  const first = () => { const f = firstForm(on, ont, map); return chosen ? { ...f, name: freeName(`${map.kinds[on].plural}: ${chosen.name.charAt(0).toLowerCase()}${chosen.name.slice(1)}`, inputs), where: chosen.where, show: chosen.show, sort: chosen.sort ?? f.sort } : f; };
  const from = it ? shapeOf(inputs, it.o.name) : start ? { from: start.from, form: formFor(start.o, start.base, map) } : { form: first() }, asked = from.form;
  const startedName = start && (started.startsWith("copy:") ? namedIn(inputs.own, started.slice(5)) : quoted(start.o));
  const r = shapeAnswer(inputs, { do: "look", ...from }, { proposals });
  return page(`<h1 class="ow-greeting">${it ? `Change ${esc(quoted(it.o))}` : start ? `Start from ${esc(startedName)}` : `Build a tool on your ${esc(map.kinds[on].plural.toLowerCase())}`}</h1><p class="ow-line">${it || start ? "Change anything here and see it on your own numbers." : "Put it together here and see it on your own numbers."} Nothing is kept until you say so.${it ? " The version you have now can be put back." : start ? (start.replaces ? ` It goes on in place of the ${esc(start.replaces)} you have, which can be put back.` : " It is kept as a new one.") : ""}</p>`
    + (examples.length ? `<nav class="sh-ex" aria-label="Examples to start from"><p class="ob-why">Start with one of these, or from everything:</p><ul>${[{ key: "", name: `All ${n(ont.things(on).length)}` }, ...examples].map((x) => `<li><a class="ws-btn" href="${esc(href({ shape: 1, on, ex: x.key }))}"${x.key === (chosen?.key ?? "") ? ' aria-current="true"' : ""}>${esc(x.name)}${x.count ? ` <span class="ws-num">${n(x.count)}</span>` : ""}</a></li>`).join("")}</ul></nav>` : "")
    + `<div class="sh-cols"><form class="sh-form" data-shape-form${it ? ` data-was="${esc(it.o.name)}" data-seal="${esc(it.seal)}"` : start ? ` data-from="${esc(start.from)}"${start.over == null ? "" : ` data-seal="${esc(start.over)}"`}` : ""}${it?.base || start?.base || (!it && !start) ? ` data-of="${esc(asked.of)}"` : ""}>${r.form ?? ""}</form><div class="sh-preview" data-shape-preview tabindex="-1">${r.preview ?? `<p class="ws-empty">${esc(r.say ?? "")}</p>`}</div></div>`);
}

/** The same thing asked: a tool the owner changed only the name or days of stays the recipe it was. */
const sameTool = (spec, base) => { const { name: _a, words: _w, ...a } = spec, { name: _b, words: _x, ...b } = base; const bare = (t) => ({ ...t, blocks: t.blocks.filter((x) => x.block !== "check").sort((x, y) => (x.id < y.id ? -1 : 1)).map(({ show, ...x }) => (x.block === "details" ? x : { ...x, ...(show ? { show } : {}) })) }); return isDeepStrictEqual(JSON.parse(JSON.stringify(bare(a))), JSON.parse(JSON.stringify(bare(b)))); };

export function shapeAnswer(inputs, asked, { at = null, seat = { full: true }, proposals = () => [] } = {}) {
  if (!seat.full) return { say: NOT_YOURS };
  const map = mapShape(inputs?.setup), asOf = asOfOf(inputs);
  if (!asOf) return { say: "Send your invoices first." };
  const given = asked?.form && typeof asked.form === "object" ? asked.form : {}, keeps = asked?.do === "keep" || asked?.do === "copy";
  const it = typeof asked?.was === "string" && asked.was ? opened(inputs, asked.was.slice(0, 60)) : null;
  if (asked?.was && !it) return { say: "That one isn't in Build any more." };
  if (it && it.seal !== asked.seal) return { say: `${quoted(it.o)} was changed since you opened this. Open it again to see it as it is now.` };
  const start = !it && typeof asked?.from === "string" && asked.from ? startOf(inputs, asked.from.slice(0, 2000), proposals, map) : null;
  if (!it && asked?.from && !start) return { say: "What this started from isn't there any more. Start again from Build a tool." };
  // one their AI built that takes the place of a list they have: only the one the form was opened beside (lib/ai_draft.js)
  if (keeps && start?.over && start.over !== asked.seal) return { say: `${start.replaces} was made or changed since you opened this. Open it again to see it as it is now.` };
  // what the form was opened on: the one being changed, or the one a new one starts from
  const src = it ?? start, base = src?.base ?? null, simple = Boolean(src && !base);
  if (it && simple && misfit(it.o, map)) return { say: "This one can't be worked out as it is, so it can't be changed here. Put back its earlier version first." };
  const by = src && !keeps ? setUpBy(src.o, base, mapOf(inputs, asOf)) : "";
  let f, own, ctx;
  try {
    if (simple) {
      f = { name: str(given.name, 60), asked: str(given.asked, 300), every: pick(EVERY(), str(given.every)), ...(src.o.measure || src.o.line || askedAbout(src.o) ? { value: str(given.value, 20) } : {}) };
      ctx = { ...simpleCtx(src.o), was: it?.o.name ?? null };
      const every = f.every === "day" ? "day" : Number(f.every), value = f.value == null ? null : numberIn(f.value, "Its line");
      own = { ...bareOf(src.o), name: f.name || src.o.name, asked: f.asked || f.name || src.o.asked, every, ...(value == null ? {} : withLine(src.o, value)) };
      const why = misfit(own, map);
      if (why) say(why.replace(/^its check refuses it: /, ""));
    } else {
      const t = tidyForm(given, base, map);
      if (!t) return { say: "Choose what it is about first." };
      f = t.form;
      ctx = { was: it?.o.name ?? null, props: t.props, base: base && marked(base, src.o), map, ont: mapOf(inputs, asOf) };
      if (t.problem) say(t.problem);
      const spec = specOf(f, base, t.props, t.names, map), c = checkTool(spec, map);
      if (c.say) say(plainly(c.say, base));
      const every = f.every === "day" ? "day" : Number(f.every), words = { name: f.name || (keeps ? "" : FALLBACK), asked: f.asked || f.name || FALLBACK, every };
      if (src?.o.recipe && asked.do !== "copy" && sameTool(c.tool, checkTool(base, map).tool)) own = { ...bareOf(src.o), ...words };
      else {
        const r = readOwn({ ...words, tool: { ...c.tool, name: words.name || FALLBACK } }, { rows: inputs.rows, map });
        if (r.say) say(words.name ? r.say.replace("A kept tool is at most 4 KB. Use fewer blocks.", "That is more than one tool can hold. Take a chart or a column off, or make it two tools.") : "Give it a name you'll know it by.");
        own = r.own;
      }
    }
    if (own && src) own = withAi(own, [src.o]);
    if (keeps && !f.name) say("Give it a name you'll know it by.");
    const preview = previewOf(own, inputs, asOf, map, base);
    if (preview.say) say(preview.say);
    if (!keeps) return { form: by + formHtml(f, ctx), preview: preview.html };
  } catch (e) {
    if (!(e instanceof Say) && !(e instanceof TooMuch)) throw e;
    if (keeps) return { say: e.message };
    return { ...(f && ctx ? { form: by + formHtml(f, ctx) } : {}), say: e.message };
  }
  return keepAnswer(inputs, it, own, { at, copy: asked.do === "copy", more: start?.more, replaces: start?.replaces });
}

/** checkTool's words are for whoever writes a spec: the owner is told what to do on the form. */
const plainly = (words, base) => (/ has no "/.test(words) ? `A part of it reads ${label(words.match(/has no "([^"]*)"/)[1]).toLowerCase()}, which isn't there any more. Take that part off, or put the column back.` : base ? `That doesn't fit the rest of this tool. ${words.replace(/^block \d+[^:]*: /, "")}` : words.replace(/^block \d+[^:]*: /, ""));

function keepAnswer(inputs, it, own, { at, copy, more = {}, replaces = null }) {
  const all = namedLists(inputs.own), change = it && !copy;
  const twin = all.find((o) => same(o.name, own.name) && !(change && o === it.o));
  if (twin && !(replaces && same(replaces, twin.name))) return { say: `You already have one called ${quoted(twin)}. Give this one another name.` };
  if (!change) {
    if (all.length >= MAX_OWN && !twin) return { say: `Build holds ${MAX_OWN} at most. Take one out, then turn this one on.` };
    const r = keepVersion(inputs.own ?? [], { ...own, ...(it?.o.group ? { group: it.o.group } : {}), ...more, ...(at ? { made_at: at } : {}) }, at);
    return { list: r.list, name: own.name, log: { what: "own_shaped", detail: { own: r.kept } }, said: `Turned on: ${quoted(r.kept)}.${own.every === 0 ? " It is in Build whenever you want it." : ` It shows on Today ${dayOf(own.every)}.`}` };
  }
  // kept under the name it had, so the version before is behind it, then given its new one. Its place among what was
  // proposed goes with it, so the list it started as is not offered again
  const r = keepVersion(inputs.own, { ...own, name: it.o.name, ...(it.o.proposed ? { proposed: it.o.proposed } : {}) }, at);
  if (r.same && own.name === it.o.name) return { say: "Nothing here is different yet." };
  // a name they typed is theirs; one left as it was follows what was moved where it was ours (lib/list_name.js)
  const typed = own.name !== it.o.name, n = typed ? null : nameFollows({ list: r.list, kept: r.kept, was: it.o, setup: inputs.setup, inputs }), kept = typed ? { ...r.kept, name: own.name } : n.kept;
  return { list: typed ? r.list.map((o) => (o === r.kept ? kept : o)) : n.list, name: kept.name, log: { what: "own_shaped", detail: { was: it.o.name, own: bareOf(kept) } }, said: `Kept: ${quoted(kept)}, as you changed it. The version before can be put back from Build.` };
}
