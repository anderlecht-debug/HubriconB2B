/**
 * A tool Hubris builds: one working screen made of fixed building blocks on the ontology (lib/ontology.js,
 * docs/build/ONTOLOGY.md). Hagen, 2026-12-19: Hubris maps the owner's own words onto the ontology and combines solid
 * building blocks to build tools, laid out the way the Workshop screens of the field guide he chose are (charts across
 * the top, a table under them, a details panel with action buttons beside it, filters down the right).
 *
 * A tool is data, never code. Whoever writes the spec (the word rules, Hubris's AI builder, the owner's assistant),
 * checkTool refuses anything that names a kind, property, link or action the map does not have, so every business
 * runs the same parts (docs/foundation/COMPANY.md, "The one rule").
 *
 * One set drives the screen (the guide's "object set variable"): the tool names one kind of thing and a base filter,
 * the filter rail narrows it, and every chart, table and figure reads the same narrowed set, so no two of them can
 * disagree. A spec:
 *
 *   { name, words?, of: kind, where?: [condition], any?: [condition], filters?: [property], blocks: [block] }
 *
 * A thing is in the set when it passes every condition of where and, where any is given, at least one of any.
 *
 * Every block has an id (a-z, 0-9, _) and one of:
 *   calculation { of?, name, formula | rank, unit? }   a new property, worked out here; of defaults to the tool's kind.
 *                                               formula: { op: "+" | "-" | "*" | "/" | "pct" | "or", a, b }, an
 *                                               operand: { property }, { number }, { days_since: operand } (days from a
 *                                               date to the kind's day, below), or { sum | count | avg | median | max | min | first:
 *                                               { path, property, where? } } over the things a path of links reaches,
 *                                               only those passing where, whose values may name the starting thing's own
 *                                               property, { outer: property } (max and min also take a date). rank: { by,
 *                                               dir? } numbers every thing of the kind by a property, 1 the most (desc).
 *                                               count takes per: a link from what it counts, and then counts what that
 *                                               reaches, each once: lines per "has_line" are the orders they are on
 * An order is an invoice with something bought on it, and an order line something bought (lib/orders.js), so every count,
 * day, average and price reads only those. A sum over orders or order lines takes in the credit notes and the lines
 * returned that pass the same conditions (ont.back), so money and units sold are what is left once those are off.
 * A condition's value may be a day counted from the kind's day: "today", "90 days ago", "in 14 days". That is the files'
 * last day for what the files hold, and the real one for what the owner enters by hand (ont.dayOf).
 *   figures     { figures: [{ label, measure, where? }] }   a few headline figures
 *   pie         { by: property, measure? }      the set split by one property (a word, a yes/no)
 *   bar         { x: property, by?: property, measure?, bucket?: "week" | "month" }   the set by a number, a date
 *                                               (by week or month) or a word, stacked by a second property
 *   pivot       { rows: [group], column?: group, measures?: [measure], limit? }   the set in a grid: down by one or two
 *                                               groups, across by one more with one measure, or by one to four measures;
 *                                               a group: a property (a word, a yes/no, a date) or { property, bucket? },
 *                                               a date by "week", "month", "quarter" or "year". Every total is worked
 *                                               out from the things themselves, and what is past the limit is in one
 *                                               last row or column, so the grid always adds up to the set
 *   table       { show, sort?, limit?, fill? }  the set's things with the chosen properties, in that order; fill: which
 *                                               of show the owner types in there, saved for all of them together
 *                                               (lib/ontology.js SHEETS has what can be; lib/bulk_edit.js saves it)
 *   details     { show?, actions?: [action] }   one chosen thing: its properties, and buttons for its actions
 *   schedule    { date, days_ahead?, days_back? }   the set by day
 *   board       { by, show?, sort?, measure?, limit? }   the set as cards in columns, one a value of a word or a yes/no
 *                                               (a job's status, a machine's state); show: up to four properties on a
 *                                               card; measure: what each column adds up to. A card moved to another
 *                                               column is an action on its thing (lib/move.js), refused where a file
 *                                               says the value
 *   calendar    { date, show?, span? }          the set on a month or a week, by a date; a thing moved to another day has
 *                                               that date set the same way. What has no day yet is beside it
 *   check       { days?, when?: { op, value }, then?: action }   shows the tool on Today on its days when the set's
 *                                               count passes; then offers one action on each thing new to the set
 *                                               (offered, never done: lib/ontology_alerts.js)
 *   form        { action }                      a form for one of the ontology's actions on a thing of the set's kind
 *   connection  {}                              where the set's data comes from, and what would fill it
 * A measure: { op: "count" } or { op: "sum" | "avg" | "min" | "max", property }.
 *
 *   checkTool(raw, map)                { tool } or { say } (what to fix, in plain words); map: the shared map, or one
 *                                      business's own (lib/ontology.js mapShape), its own kinds included
 *   listOf(tool)                       what a kept tool's rows on Today are: { tool, block }, its table or pivot, or the
 *                                      things on its board or calendar as a table, less what is finished
 *   runTool(tool, ont, { filter, selected, view })   each block's result on one business's map; filter: { property: value
 *                                      | { min, max } }, selected: a thing's key for the details panel, view: where a
 *                                      calendar is turned to, { at: a day in it, span: "month" | "week", today }
 *   aboutSaid(tool, map)               what it is about, in one line as an owner would say it; dayWords(s): a day in a name, as people write it
 *   toolSaid(tool, map)                the tool in plain sentences, for the owner to read before they keep it
 *
 * Pure: no clock, no storage, no network. Nothing here sends, charges or changes an account; a button or a form only
 * names an action, which checkAction and applyAction (lib/ontology.js) take from there.
 */
import { CALENDAR, dayNo, dayValue } from "./model.js";
import { ACTIONS, SHARED, SHEETS, fold } from "./ontology.js";
import { closedBy, columnsOf, dueOf, lateOn, moverOf, movesTo, openOnly } from "./move.js";
import { spelled } from "./spelled.js";
import { partOfCent } from "./unit_cost.js";
import { isStamp, withTime } from "./day_time.js";
import { aiColumn, aiLabel, aiValue, aiWords, workings } from "./worked_out.js";

export const MAX_BLOCKS = 16;
export const MAX_WHERE = 6;
export const MAX_BYTES = 8192;
export const MAX_ROWS = 50;
export const MAX_SLICES = 8;
/** A pivot's most columns across (a year of months), and most second groups under one first group. */
export const MAX_ACROSS = 12;
export const MAX_UNDER = 10;
/** A board's most columns where they are not a list the owner set up, and the most properties on a card. */
export const MAX_COLUMNS = 12;
export const MAX_ON_CARD = 4;
export const SPANS = ["month", "week"];
export const BLOCKS = {
  calculation: "a new property worked out from others",
  figures: "a few headline figures",
  pie: "the set split by one property",
  bar: "the set by a number, a date or a word",
  pivot: "the set in a grid, one property down and another across, with totals",
  table: "the things, with chosen properties",
  details: "one thing's properties, and buttons for its actions",
  schedule: "the things by day",
  board: "the things as cards in columns, moved by hand from one stage to the next",
  calendar: "the things on a month or a week, moved by hand from one day to another",
  check: "shows on Today when anyone is in it",
  form: "lets you add or change something no file carries",
  connection: "where the data comes from",
};
const OPS = ["=", "!=", ">", ">=", "<", "<=", "contains", "is_empty", "not_empty"];
const MATH = ["+", "-", "*", "/", "pct", "or"];
const AGG = ["count", "sum", "avg", "min", "max"];
const LINK_AGG = ["sum", "count", "avg", "median", "max", "min", "first"];
/** A condition's value counted from another day (runTool dayFor): "today", "90 days ago", "in 14 days", "end of next month". */
const AGO = { test: (v) => /^(?:today|\d{1,4} days? ago|in \d{1,4} days?)$/.test(v) || CALENDAR.test(v) };
const UNITS = ["$", "%", "days", "units", "count"];
/** The most things a check carries for its alert to tell new from seen. */
export const MAX_WATCHED = 500;
const DAYS = ["every day", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** What names a thing in the first column of a table that is filled in (lib/ontology.js SHEETS). */
const NAMED_BY = { customer: ["account"], item: ["item", "code"], supplier: ["supplier"] };
const ID = /^[a-z][a-z0-9_]{0,30}$/;
const tidy = (s, max) => (typeof s === "string" ? s.replace(/[ \t\r\n]+/g, " ").trim().slice(0, max) : "");
const DAY = 86400000;
const sundayOf = (n) => n - new Date(n * DAY).getUTCDay();
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v) => typeof v === "string" && ISO_DAY.test(v) && Number.isFinite(dayNo(v)) && isoOf(dayNo(v)) === v;
const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const weekOf = (iso) => { const n = dayNo(iso); return isoOf(n - ((new Date(n * DAY).getUTCDay() + 6) % 7)); };
/** The periods a pivot groups a date by: the name of the one a day is in, and the one before it. */
const PERIODS = {
  week: { of: weekOf, before: (k) => isoOf(dayNo(k) - 7) },
  month: { of: (iso) => String(iso).slice(0, 7), before: (k) => isoOf(dayNo(`${k}-01`) - 1).slice(0, 7) },
  quarter: { of: (iso) => `${String(iso).slice(0, 4)}-Q${Math.ceil(+String(iso).slice(5, 7) / 3)}`, before: (k) => (k.endsWith("1") ? `${+k.slice(0, 4) - 1}-Q4` : `${k.slice(0, 6)}${+k.slice(6) - 1}`) },
  year: { of: (iso) => String(iso).slice(0, 4), before: (k) => String(+k - 1) },
};
const round2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

// ── checking ──
class Say extends Error {}
const say = (m) => { throw new Say(m); };
const thingSaid = (map, k) => map.kinds[k].name.toLowerCase();
const aThing = (map, k) => `${/^[aeiou]/.test(thingSaid(map, k)) ? "an" : "a"} ${thingSaid(map, k)}`;
const kindOf = (map, k, where) => (typeof k === "string" && Object.hasOwn(map.kinds, k) ? k : say(`${where}: "${tidy(String(k ?? ""), 30)}" is not a kind of thing. The kinds: ${Object.keys(map.kinds).join(", ")}.`));

/** Every property of a kind, those listed to nobody now among them (lib/off_screen.js): a list kept from before may read one. */
const everyProp = (map, kind) => { const all = map.propertiesOf(kind); return Object.fromEntries(Object.getOwnPropertyNames(all).map((p) => [p, all[p]])); };
/** The properties a kind has in this tool: its own, and the calculations on it defined before. */
const propsIn = (map, calcs, kind) => ({ ...everyProp(map, kind), ...Object.fromEntries(calcs.filter((c) => c.of === kind).map((c) => [c.name, { type: "number", unit: c.unit ?? null, means: "worked out in this tool" }])) });
function propOf(map, calcs, kind, p, where, type) {
  const all = propsIn(map, calcs, kind);
  if (typeof p !== "string" || !Object.hasOwn(all, p)) say(`${where}: ${aThing(map, kind)} has no "${tidy(String(p ?? ""), 30)}". It has: ${Object.keys({ ...map.propertiesOf(kind), ...Object.fromEntries(calcs.filter((c) => c.of === kind).map((c) => [c.name, 1])) }).join(", ")}.`);
  if (type && ![].concat(type).includes(all[p].type)) say(`${where}: ${p} is not ${[].concat(type).map((t) => (t === "number" ? "a number" : t === "date" ? "a date" : t === "text" ? "a word" : t)).join(" or ")}.`);
  return p;
}
/** A path of links from a kind, each link read from whichever end it stands on; the kind it ends at. */
function pathFrom(map, kind, path, where) {
  if (!Array.isArray(path) || !path.length || path.length > 5) say(`${where}: a path is 1 to 5 links.`);
  let here = kind;
  for (const name of path) {
    const l = map.linksOf(here).find((x) => x.link === name);
    if (!l) say(`${where}: from ${aThing(map, here)} the links are ${map.linksOf(here).map((x) => x.link).join(", ")}; not "${tidy(String(name), 30)}".`);
    here = l.to;
  }
  return here;
}
function checkOperand(map, o, kind, calcs, where, depth = 0, { dates = false } = {}) {
  if (depth > 4) say(`${where}: a formula is at most 4 deep.`);
  const shape = `${where}: each side of a formula is { property }, { number }, a formula, or { sum | first | count: { path, property } }.`;
  if (o == null || typeof o !== "object") say(shape);
  if ("number" in o) return Number.isFinite(o.number) ? { number: o.number } : say(`${where}: number is a number.`);
  if ("property" in o) return { property: propOf(map, calcs, kind, o.property, where, dates ? ["number", "date"] : "number") };
  if ("days_since" in o) return { days_since: checkOperand(map, o.days_since, kind, calcs, where, depth + 1, { dates: true }) };
  for (const agg of LINK_AGG) if (agg in o) {
    const x = o[agg] ?? {};
    const end = pathFrom(map, kind, x.path, where);
    const cond = x.where == null ? [] : checkWhere(map, x.where, end, calcs, `${where}, ${agg} where`, kind);
    if (agg === "count") { if (x.per != null) pathFrom(map, end, [x.per], `${where}, per`); return { count: { path: [...x.path], where: cond, ...(x.per != null ? { per: x.per } : {}) } }; }
    const type = ["sum", "avg", "median"].includes(agg) ? "number" : agg === "max" || agg === "min" ? ["number", "date"] : undefined;
    return { [agg]: { path: [...x.path], property: propOf(map, calcs, end, x.property, where, type), where: cond } };
  }
  if ("op" in o) {
    if (!MATH.includes(o.op)) say(`${where}: op is one of ${MATH.join(" ")}.`);
    return { op: o.op, a: checkOperand(map, o.a, kind, calcs, where, depth + 1), b: checkOperand(map, o.b, kind, calcs, where, depth + 1) };
  }
  return say(shape);
}
function checkWhere(map, list, kind, calcs, where, outer = null) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > MAX_WHERE) say(`${where}: where is a list of at most ${MAX_WHERE} conditions.`);
  return list.map((w) => {
    const p = propOf(map, calcs, kind, w?.property, where);
    if (!OPS.includes(w.op)) say(`${where}: op is one of ${OPS.join(", ")}.`);
    if (w.op === "is_empty" || w.op === "not_empty") return { property: p, op: w.op };
    const v = w.value;
    // inside a total over linked things, a value may be the starting thing's own property: { outer: property }
    if (outer && v && typeof v === "object" && "outer" in v) return { property: p, op: w.op, value: { outer: propOf(map, calcs, outer, v.outer, where) } };
    if (!(typeof v === "number" && Number.isFinite(v)) && typeof v !== "string" && typeof v !== "boolean") say(`${where}: ${p} ${w.op} needs a value.`);
    return { property: p, op: w.op, value: typeof v === "string" ? tidy(v, v.includes(EACH) ? 400 : 120) : v };
  });
}
function checkMeasure(map, m, kind, calcs, where) {
  if (m == null) return { op: "count" };
  if (!AGG.includes(m.op)) say(`${where}: a measure's op is one of ${AGG.join(", ")}.`);
  return m.op === "count" ? { op: "count" } : { op: m.op, property: propOf(map, calcs, kind, m.property, where, "number") };
}

/** One group of a pivot: a property, and for a date the period it is grouped by. */
function checkGroup(map, g, kind, calcs, where) {
  const p = propOf(map, calcs, kind, typeof g === "string" ? g : g?.property, where, ["text", "yes/no", "date"]);
  if (propsIn(map, calcs, kind)[p].type !== "date") return { property: p };
  const bucket = g?.bucket ?? "month";
  return Object.hasOwn(PERIODS, bucket) ? { property: p, bucket } : say(`${where}: bucket is ${Object.keys(PERIODS).join(", ")}.`);
}

/**
 * A tool's spec, checked against the map: every business's (SHARED), or one business's own (lib/ontology.js mapShape),
 * whose kinds a tool may stand on too. { tool } or { say }.
 */
export function checkTool(raw, map = SHARED) {
  try {
    if (!raw || typeof raw !== "object") say("A tool is { name, of, blocks }.");
    if (JSON.stringify(raw).length > MAX_BYTES) say(`A tool is at most ${MAX_BYTES} characters.`);
    const name = tidy(raw.name, 60) || say("A tool needs a name.");
    const of = kindOf(map, raw.of, "of");
    const blocks = Array.isArray(raw.blocks) && raw.blocks.length && raw.blocks.length <= MAX_BLOCKS ? raw.blocks : say(`A tool has 1 to ${MAX_BLOCKS} blocks.`);
    const calcs = [], ids = new Set(), out = [];
    // calculations first, in order, so the set's filters, charts and table can use what they work out
    for (const [i, b] of blocks.entries()) {
      if (b?.block !== "calculation") continue;
      const where = `block ${i + 1}`;
      const k = kindOf(map, b.of ?? of, where);
      if (!ID.test(b.name ?? "") || propsIn(map, calcs, k)[b.name]) say(`${where}: name is a new property name in a-z, 0-9 and _.`);
      const unit = b.unit == null ? null : UNITS.includes(b.unit) ? b.unit : say(`${where}: unit is ${UNITS.join(", ")}.`);
      if (b.rank != null) {
        const by = propOf(map, calcs, k, b.rank?.by, where, ["number", "date"]);
        calcs.push({ of: k, name: b.name, unit: "count", rank: { by, dir: b.rank.dir === "asc" ? "asc" : "desc" } });
      } else calcs.push({ of: k, name: b.name, unit, formula: checkOperand(map, b.formula, k, calcs, where) });
    }
    const base = checkWhere(map, raw.where, of, calcs, "where");
    const any = checkWhere(map, raw.any, of, calcs, "any");
    const filters = (Array.isArray(raw.filters) ? raw.filters.slice(0, 8) : []).map((p) => propOf(map, calcs, of, p, "filters"));
    let ci = 0;
    for (const [i, b] of blocks.entries()) {
      const where = `block ${i + 1}`;
      if (!b || typeof b.block !== "string" || !Object.hasOwn(BLOCKS, b.block)) say(`${where}: block is one of ${Object.keys(BLOCKS).join(", ")}.`);
      if (!ID.test(b.id ?? "") || ids.has(b.id)) say(`${where}: id is a new short name in a-z, 0-9 and _.`);
      ids.add(b.id);
      const c = { id: b.id, block: b.block };
      if (b.block === "calculation") Object.assign(c, calcs[ci++]);
      else if (b.block === "figures") {
        const figs = Array.isArray(b.figures) && b.figures.length && b.figures.length <= 6 ? b.figures : say(`${where}: figures is a list of 1 to 6.`);
        c.figures = figs.map((f, j) => ({ label: tidy(f?.label, 40) || say(`${where}, figure ${j + 1}: a figure needs a label.`), measure: checkMeasure(map, f.measure, of, calcs, `${where}, figure ${j + 1}`), where: checkWhere(map, f.where, of, calcs, `${where}, figure ${j + 1}`) }));
      } else if (b.block === "pie") {
        c.by = propOf(map, calcs, of, b.by, where, ["text", "yes/no"]);
        c.measure = checkMeasure(map, b.measure, of, calcs, where);
      } else if (b.block === "bar") {
        c.x = propOf(map, calcs, of, b.x, where);
        c.by = b.by == null ? null : propOf(map, calcs, of, b.by, where, ["text", "yes/no"]);
        c.measure = checkMeasure(map, b.measure, of, calcs, where);
        c.bucket = propsIn(map, calcs, of)[c.x].type === "date" ? (b.bucket === "month" ? "month" : "week") : null;
      } else if (b.block === "pivot") {
        const rows = Array.isArray(b.rows) && b.rows.length >= 1 && b.rows.length <= 2 ? b.rows : say(`${where}: rows is a list of 1 or 2 properties to group by.`);
        c.rows = rows.map((g) => checkGroup(map, g, of, calcs, where));
        c.column = b.column == null ? null : checkGroup(map, b.column, of, calcs, where);
        const groups = [...c.rows, ...(c.column ? [c.column] : [])].map((g) => `${g.property} ${g.bucket ?? ""}`);
        if (new Set(groups).size < groups.length) say(`${where}: each group is a different property, or a different period of a date.`);
        const ms = b.measures == null ? [null] : Array.isArray(b.measures) && b.measures.length && b.measures.length <= 4 ? b.measures : say(`${where}: measures is a list of 1 to 4.`);
        if (c.column && ms.length > 1) say(`${where}: with a column, a pivot shows one measure.`);
        c.measures = ms.map((m) => checkMeasure(map, m, of, calcs, where));
        c.limit = Number.isInteger(b.limit) && b.limit > 0 ? Math.min(b.limit, MAX_ROWS) : 20;
      } else if (b.block === "table") {
        const show = Array.isArray(b.show) && b.show.length && b.show.length <= 8 ? b.show : say(`${where}: show is a list of 1 to 8 properties.`);
        c.show = show.map((p) => propOf(map, calcs, of, p, where));
        c.sort = (Array.isArray(b.sort) ? b.sort.slice(0, 2) : []).map((s) => ({ by: propOf(map, calcs, of, s?.by, where), dir: s?.dir === "desc" ? "desc" : "asc" }));
        c.limit = Number.isInteger(b.limit) && b.limit > 0 ? Math.min(b.limit, MAX_ROWS) : 20;
        if (b.fill != null) {
          const can = Object.hasOwn(SHEETS, of) ? SHEETS[of] : say(`${where}: fill is for ${Object.keys(SHEETS).map((k) => map.kinds[k].plural.toLowerCase()).join(", ")}; ${map.kinds[of].plural.toLowerCase()} have nothing to fill in here.`);
          if (!Array.isArray(b.fill) || !b.fill.length || new Set(b.fill).size < b.fill.length || b.fill.some((p) => !can.includes(p))) say(`${where}: fill is a list, each once, of what the files can't say about ${aThing(map, of)}: ${can.join(", ")}.`);
          // the first column says which one a row is, so whoever types in a box sees whose it is
          if (!NAMED_BY[of].includes(c.show[0])) say(`${where}: a table with fill shows ${NAMED_BY[of].join(" or ")} first, so each row says whose it is.`);
          if (b.fill.some((p) => c.show.filter((x) => x === p).length !== 1)) say(`${where}: what fill names is in show too, once.`);
          if (out.some((x) => x.fill)) say(`${where}: one table with fill is the most a tool has.`);
          c.fill = [...b.fill];
        }
      } else if (b.block === "details") {
        c.show = b.show == null ? Object.keys(propsIn(map, calcs, of)) : (Array.isArray(b.show) ? b.show.slice(0, 16) : say(`${where}: show is a list of properties.`)).map((p) => propOf(map, calcs, of, p, where));
        const allowed = map.actionsOf(of).map((a) => a.action);
        c.actions = (Array.isArray(b.actions) ? b.actions.slice(0, 4) : []).map((a) => (allowed.includes(a) ? a : say(`${where}: on ${aThing(map, of)} the actions are ${allowed.join(", ")}.`)));
      } else if (b.block === "schedule") {
        c.date = propOf(map, calcs, of, b.date, where, "date");
        c.days_ahead = Number.isInteger(b.days_ahead) ? Math.max(0, Math.min(b.days_ahead, 90)) : 14;
        c.days_back = Number.isInteger(b.days_back) ? Math.max(0, Math.min(b.days_back, 90)) : 0;
      } else if (b.block === "board" || b.block === "calendar") {
        if (b.block === "board") c.by = propOf(map, calcs, of, b.by, where, ["text", "yes/no"]);
        else c.date = propOf(map, calcs, of, b.date, where, "date");
        const show = b.show == null ? [] : Array.isArray(b.show) && b.show.length <= MAX_ON_CARD ? b.show : say(`${where}: show is a list of at most ${MAX_ON_CARD} properties for each card.`);
        c.show = show.map((p) => propOf(map, calcs, of, p, where));
        if (b.block === "board") {
          c.sort = (Array.isArray(b.sort) ? b.sort.slice(0, 2) : []).map((s) => ({ by: propOf(map, calcs, of, s?.by, where), dir: s?.dir === "desc" ? "desc" : "asc" }));
          if (b.measure != null) c.measure = checkMeasure(map, b.measure, of, calcs, where);
          c.limit = Number.isInteger(b.limit) && b.limit > 0 ? Math.min(b.limit, MAX_ROWS) : MAX_ROWS;
        } else c.span = b.span == null ? "month" : SPANS.includes(b.span) ? b.span : say(`${where}: span is ${SPANS.join(" or ")}.`);
      } else if (b.block === "check") {
        c.days = b.days == null ? "every day" : DAYS.includes(b.days) ? b.days : say(`${where}: days is ${DAYS.join(", ")}.`);
        const w = b.when ?? { op: ">", value: 0 };
        if (![">", ">=", "<", "<=", "="].includes(w.op) || !Number.isFinite(w.value)) say(`${where}: when is { op, value } on the set's count.`);
        c.when = { op: w.op, value: w.value };
        if (b.then != null) {
          const allowed = map.actionsOf(of).map((a) => a.action);
          c.then = allowed.includes(b.then) ? b.then : say(`${where}: then is one of the actions on ${aThing(map, of)}: ${allowed.join(", ")}.`);
        }
      } else if (b.block === "form") {
        const allowed = map.actionsOf(of).map((a) => a.action);
        c.action = allowed.includes(b.action) ? b.action : say(`${where}: on ${aThing(map, of)} the actions are ${allowed.join(", ")}.`);
      }
      out.push(c);
    }
    const words = tidy(raw.words, 300);
    return { tool: { name, ...(words ? { words } : {}), of, where: base, ...(any.length ? { any } : {}), filters, blocks: out } };
  } catch (e) {
    if (e instanceof Say) return { say: e.message };
    throw e;
  }
}

// ── running ──
/** Several codes kept as one: one name that more than one item goes by. */
export const EACH = " + ", codesOf = (code) => String(code ?? "").split(EACH);
function test(v, w) {
  if (w.op === "is_empty") return v == null || v === "";
  if (w.op === "not_empty") return !(v == null || v === "");
  if (v == null) return false;
  if (w.op === "contains") return fold(v).includes(fold(w.value));
  const words = typeof v === "string" && typeof w.value === "string";
  const a = words ? fold(v) : v, b = words ? fold(w.value) : w.value;
  if (w.op === "=" && words && w.value.includes(EACH)) return codesOf(w.value).some((x) => fold(x) === a);
  return w.op === "=" ? a === b : w.op === "!=" ? a !== b : w.op === ">" ? a > b : w.op === ">=" ? a >= b : w.op === "<" ? a < b : a <= b;
}
const bucketOf = (v, bucket) => (bucket === "month" ? String(v).slice(0, 7) : bucket === "week" ? weekOf(v) : v);
const label = (v) => (v == null || v === "" ? "No value" : v === true ? "Yes" : v === false ? "No" : String(v));

/**
 * The most links one tool may follow in one working out. A path out from every order line to every other line of the
 * same item is millions of steps on an ordinary file, and a list is worked out each time Today is drawn.
 */
export const MAX_FOLLOWED = 3e6;
export const MUCH_SAID = "It looks through too many linked things to work out on these files: use shorter paths, or start from customers or items.";
export class TooMuch extends Error {}

/**
 * The tool on one business's map. filter: the filter rail's choices ({ property: value } or { property: { min, max } });
 * selected: the key of the thing the details panel shows (the table's first thing when none is chosen). keys: also give
 * the key of every thing in the set, for a change tried on all of them (lib/what_if.js). whole: every row and every
 * group, for a file (lib/get_out.js), where a screen stops at what each block shows.
 */
export function runTool(tool, ont, { filter = {}, selected = null, cites = false, view = {}, keys = false, whole = false, credits = false } = {}) {
  const calcs = tool.blocks.filter((b) => b.block === "calculation");
  const cache = new Map(calcs.map((c) => [c, new Map()]));
  let followed = 0;
  // what one link reaches, each thing once: the map hands back the same list for every thing that stands on it
  const onces = new Map(), once = (to) => {
    if (to.length < 2) return to;
    const had = onces.get(to);
    if (had) return had;
    const seen = new Set(), xs = to.filter((x) => !seen.has(x._key) && seen.add(x._key));
    onces.set(to, xs);
    return xs;
  };
  // back: what came back too, for a sum
  const BACK = { back: true }, reach = (row, path, back = false) => {
    const with_ = back ? BACK : undefined;
    let here = [row];
    for (const l of path) {
      if (here.length === 1) {
        const to = ont.linked(here[0], l, with_);
        if ((followed += to.length + 1) > MAX_FOLLOWED) throw new TooMuch(MUCH_SAID);
        here = once(to);
        continue;
      }
      const seen = new Set(), next = [];
      for (const r of here) {
        const to = ont.linked(r, l, with_);
        if ((followed += to.length + 1) > MAX_FOLLOWED) throw new TooMuch(MUCH_SAID);
        for (const x of to) if (!seen.has(x._key)) { seen.add(x._key); next.push(x); }
      }
      here = next;
    }
    return here;
  };
  const valueOf = (row, p) => {
    if (Object.prototype.hasOwnProperty.call(row, p)) return row[p];
    const c = calcs.find((x) => x.of === row._kind && x.name === p);
    if (!c) return null;
    if (c.rank) return rankOf(c).get(row._key) ?? null;
    const mine = cache.get(c), had = mine.get(row._key);
    if (had !== undefined) return had;
    const v = evaluate(row, c.formula), kept = typeof v !== "number" ? null : partOfCent(v) && inParts(row, c.formula) ? Math.round(v * 1e6) / 1e6 : round2(v);
    mine.set(row._key, kept);
    return kept;
  };
  /** A price with a part of a cent ($0.0345), as it is, the middle one of several, or less another such price: kept whole, where any other figure is kept to the cent. */
  const inParts = (row, o) => {
    if (!o || typeof o !== "object") return false;
    if ("property" in o) return partOfCent(valueOf(row, o.property));
    const x = o.max ?? o.min ?? o.median;
    if (x) return numbers(row, x).some(partOfCent);
    return o.op === "-" && !partless(o.a) && !partless(o.b) && (inParts(row, o.a) || inParts(row, o.b));
  };
  const partless = (o) => o?.op ? o.op !== "-" : !(o && ("property" in o || o.max || o.min || o.median));
  // a day said from another ("90 days ago", "in 14 days"), as the day it is: from the files' last day for what the files
  // hold, from today for what is entered by hand (ont.dayOf)
  const dayFor = (kind) => ont.dayOf?.(kind) ?? ont.asOf;
  const at = (w, kind) => (typeof w.value === "string" && dayFor(kind) && AGO.test(w.value) ? { ...w, value: dayValue(w.value, dayFor(kind)) } : w);
  // "since 90 days ago", or since a day by its date, runs up to the files' last day: an invoice dated ahead of it (lib/last_day.js) is not in it yet
  const upToNow = (w, kind) => (w.property === "date" && (kind === "order" || kind === "order_line") && (w.op === ">" || w.op === ">=") && (/^\d+ days? ago$/.test(w.value) || (isDay(w.value) && w.value <= ont.asOf)) ? [{ property: "date", op: "<=", value: ont.asOf }] : []);
  // a list of conditions is asked of thousands of things of one kind, so its days are worked out once
  const lists = new Map(), dated = (list, kind) => { const had = lists.get(list) ?? lists.set(list, new Map()).get(list); return had.get(kind) ?? had.set(kind, list.flatMap((w) => [at(w, kind), ...upToNow(w, kind)])).get(kind); };
  // a line whose file gives no code goes by its name, as an item with none does (lib/own_propose.js regularsOf)
  const held = (x, w) => valueOf(x, w.property) ?? (w.property === "code" && w.op === "=" ? valueOf(x, "item") : null);
  const passes = (x, list) => list.every((w) => test(held(x, w), w));
  const endOf = (kind, path) => path.reduce((k, l) => ont.linksOf(k).find((x) => x.link === l).to, kind);
  const ranks = new Map();
  const rankOf = (c) => {
    if (!ranks.has(c.name + c.of)) {
      const vs = ont.things(c.of).map((x) => [x._key, valueOf(x, c.rank.by)]).filter(([, v]) => v != null && v !== "");
      vs.sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) * (c.rank.dir === "asc" ? 1 : -1));
      ranks.set(c.name + c.of, new Map(vs.map(([k], i) => [k, i + 1])));
    }
    return ranks.get(c.name + c.of);
  };
  // what is still open takes in a bill for a fee or freight alone, which is owed like any invoice and is no order (lib/orders.js)
  const owing = (list) => Boolean(list?.some((w) => w.property === "open" && w.op === "=" && w.value === true)), isFee = (r) => r._is === "fee" && r._kind === "order";
  const along = (row, x, back = false) => {
    const fees = !back && owing(x.where), all = reach(row, x.path, back || fees), rs = fees ? all.filter((r) => !r._is || isFee(r)) : all;
    if (!x.where?.length || !rs.length) return rs;
    const kind = rs[0]._kind;
    const list = x.where.some((w) => w.value && typeof w.value === "object") ? x.where.flatMap((w) => (w.value && typeof w.value === "object" ? [{ ...w, value: valueOf(row, w.value.outer) }] : [at(w, kind), ...upToNow(w, kind)])) : dated(x.where, kind);
    return rs.filter((r) => passes(r, list));
  };
  const numbers = (row, x, back = false) => along(row, x, back).map((r) => valueOf(r, x.property)).filter((v) => typeof v === "number");
  const evaluate = (row, o) => {
    if ("number" in o) return o.number;
    if ("property" in o) { const v = valueOf(row, o.property); return typeof v === "number" || ISO_DAY.test(v ?? "") ? v : null; }
    if (o.days_since) {
      const v = evaluate(row, o.days_since), x = LINK_AGG.map((k) => o.days_since[k]).find(Boolean), from = dayFor(x ? endOf(row._kind, x.path) : row._kind);
      return typeof v === "string" && from ? dayNo(from) - dayNo(v) : null;
    }
    if (o.count) { const xs = along(row, o.count), { per } = o.count; return per ? new Set(xs.flatMap((x) => { const to = ont.linked(x, per); if ((followed += to.length + 1) > MAX_FOLLOWED) throw new TooMuch(MUCH_SAID); return to.map((y) => y._key); })).size : xs.length; }
    if (o.sum) { const vs = numbers(row, o.sum, true); return vs.length ? vs.reduce((s, v) => s + v, 0) : null; }
    if (o.median) { const vs = numbers(row, o.median).sort((a, b) => a - b), h = vs.length >> 1; return vs.length ? (vs.length % 2 ? vs[h] : (vs[h - 1] + vs[h]) / 2) : null; }
    if (o.avg) { const vs = numbers(row, o.avg); return vs.length ? vs.reduce((s, v) => s + v, 0) / vs.length : null; }
    if (o.max || o.min) {
      const x = o.max ?? o.min, vs = along(row, x).map((r) => valueOf(r, x.property)).filter((v) => typeof v === "number" || ISO_DAY.test(v ?? ""));
      if (!vs.length) return null;
      return vs.reduce((m, v) => ((o.max ? v > m : v < m) ? v : m));
    }
    if (o.first) { for (const r of along(row, o.first)) { const v = valueOf(r, o.first.property); if (v != null) return v; } return null; }
    const a = evaluate(row, o.a);
    if (o.op === "or") return a ?? evaluate(row, o.b);
    const b = evaluate(row, o.b);
    if (typeof a !== "number" || typeof b !== "number") return null;
    return o.op === "+" ? a + b : o.op === "-" ? a - b : o.op === "*" ? a * b : o.op === "/" ? (b ? a / b : null) : b ? ((a - b) / b) * 100 : null;
  };
  // rows may hold what came back (setFor, below): a sum takes it off, and nothing else reads it
  const measure = (given, m) => {
    const rows = m.op === "sum" || !came.size ? given : given.filter((r) => !came.has(r));
    if (m.op === "count") return rows.length;
    const vs = rows.map((r) => valueOf(r, m.property)).filter((v) => typeof v === "number");
    if (!vs.length) return null;
    return round2(m.op === "sum" ? vs.reduce((s, v) => s + v, 0) : m.op === "avg" ? vs.reduce((s, v) => s + v, 0) / vs.length : vs.reduce((a, v) => ((m.op === "min" ? v < a : v > a) ? v : a)));
  };
  const props = propsIn(ont, calcs, tool.of);
  // how each figure the owner's own AI made up is worked out, so whoever draws it can say so (lib/worked_out.js)
  const worked = workings(tool, ont), ai = aiWords(tool);
  const unitOf = (m) => (m.op === "count" ? "count" : props[m.property]?.unit ?? null);

  // the one set: the base filter, then the rail's choices, on properties the tool lets the owner filter by
  const inTool = (r) => passes(r, dated(tool.where, tool.of)) && (!tool.any?.length || dated(tool.any, tool.of).some((w) => test(held(r, w), w)));
  const all = [...ont.things(tool.of), ...(tool.of === "order" && owing(tool.where) ? ont.back("order").filter(isFee) : [])].filter(inTool), inSet = new Set(all);
  const chosen = Object.entries(filter ?? {}).filter(([p, v]) => tool.filters.includes(p) && v != null && v !== "");
  const picked = (r) => chosen.every(([p, v]) => {
    const x = valueOf(r, p);
    if (typeof v === "object") return x != null && (v.min == null || x >= v.min) && (v.max == null || x <= v.max);
    // a yes/no comes back from the rail as the word it showed
    return typeof x === "string" ? fold(x) === fold(v) : x === v || (typeof x === "boolean" && fold(label(x)) === fold(v));
  });
  const set = all.filter(picked);
  // the credit notes and the lines returned that pass the same conditions: a sum takes them off, and they are never shown, counted or dated
  const sums = (ms) => ms.some((m) => m?.op === "sum"), wantsBack = credits || tool.blocks.some((b) => sums([b.measure, ...(b.measures ?? []), ...(b.figures ?? []).map((f) => f.measure)]));
  const came = new Set(wantsBack ? (ont.back?.(tool.of) ?? []).filter((r) => !inSet.has(r) && inTool(r) && picked(r)) : []), setFor = (...ms) => (came.size && sums(ms) ? [...set, ...came] : set);
  /** What a sum of dollars over these things has had taken off it: said beside the figure, which else looks odd beside its orders. */
  const offIn = (things, m) => {
    if (m.op !== "sum" || unitOf(m) !== "$") return null;
    const t = { returned: 0, credited: 0 };
    for (const x of things) {
      if (m.property === "total_usd") { t.returned += x.returned_usd ?? 0; t.credited += x.credited_usd ?? 0; }
      else if (came.has(x) && x._is === "back") t.returned -= valueOf(x, m.property) ?? 0;
      else if (came.has(x) && x._is === "off") t.credited -= valueOf(x, m.property) ?? 0;
    }
    return t.returned || t.credited ? { ...(t.returned ? { returned: round2(t.returned) } : {}), ...(t.credited ? { credited: round2(t.credited) } : {}) } : null;
  };
  // the rail: each filter's choices, counted on the whole set before the rail (a word), or its range (a number or a date)
  const rail = tool.filters.map((p) => {
    const t = props[p].type, vals = all.map((r) => valueOf(r, p)).filter((v) => v != null && v !== "");
    if (t === "number" || t === "date") { const s = [...vals].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); return { property: p, type: t, min: s[0] ?? null, max: s.at(-1) ?? null, chosen: filter?.[p] ?? null }; }
    const counts = new Map(); for (const v of vals) counts.set(label(v), (counts.get(label(v)) ?? 0) + 1);
    return { property: p, type: t, choices: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 50).map(([value, n]) => ({ value, n })), chosen: filter?.[p] ?? null };
  });

  /**
   * Things in the groups of one property: [{ at, things }], at null for no value. Words run from the most by the
   * measure; one name typed two ways ("Oak Chair", "oak chair") is one group, as it is on the filter rail. Periods
   * run in order up to the one the files end in, an empty one shown, so a customer who stopped reads as stopped. What
   * is past the most is one group, { rest: how many groups }: last for words, first for periods (the time before).
   */
  const endsIn = (g) => (g.bucket && ont.asOf ? PERIODS[g.bucket].of(ont.asOf) : null);
  const groupsOf = (things, g, m, most) => {
    const by = new Map();
    for (const x of things) {
      const v = valueOf(x, g.property), at = v == null || v === "" ? null : g.bucket ? PERIODS[g.bucket].of(v) : label(v);
      const k = at == null || g.bucket ? at : fold(at);
      (by.get(k) ?? by.set(k, { at, things: [] }).get(k)).things.push(x);
    }
    const none = by.has(null) ? [by.get(null)] : [];
    by.delete(null);
    let list = [...by.values()];
    const joined = (cut) => (cut.length ? [{ at: null, rest: cut.length, things: cut.flatMap((x) => x.things) }] : []);
    if (g.bucket) {
      list.sort((a, b) => (a.at < b.at ? -1 : 1));
      if (!list.length) return none;
      // a tool that leaves out some days itself has nothing to say about the periods after them
      const now = [...tool.where, ...(tool.any ?? [])].some((w) => w.property === g.property) ? null : endsIn(g), latest = now > list.at(-1).at ? now : list.at(-1).at;
      const run = [];
      for (let k = latest; run.length < most && k >= list[0].at; k = PERIODS[g.bucket].before(k)) run.unshift(by.get(k) ?? { at: k, things: [] });
      const kept = list.filter((x) => x.at >= run[0].at);
      // one day typed years ahead would push everything else into "earlier": then only periods holding something show
      if (kept.length * 2 >= Math.min(list.length, most)) return [...joined(list.filter((x) => x.at < run[0].at)), ...run, ...none];
      const cut = Math.max(0, list.length - most);
      return [...joined(list.slice(0, cut)), ...list.slice(cut), ...none];
    }
    const size = new Map(list.map((x) => [x, measure(x.things, m) ?? -Infinity]));
    list.sort((a, b) => size.get(b) - size.get(a) || (a.at < b.at ? -1 : 1));
    return [...list.slice(0, most), ...joined(list.slice(most)), ...none];
  };

  // a file carries every group: only periods stop, at 40 years of weeks, so one day typed in another century is not a million empty ones
  const most = (n, g) => (!whole ? n : g.bucket ? 2080 : Infinity);
  const sorted = (rows, sort) => {
    for (const s of [...sort].reverse()) rows = [...rows].sort((x, y) => { const a = valueOf(x, s.by), c = valueOf(y, s.by); if (a == null) return c == null ? 0 : 1; if (c == null) return -1; return (a < c ? -1 : a > c ? 1 : 0) * (s.dir === "desc" ? -1 : 1); });
    return rows;
  };
  const headOf = (list) => list.map((p) => ({ property: p, type: props[p].type, unit: props[p].unit ?? null }));
  const today = isDay(view.today) ? view.today : ont.asOf ?? null, dueSeen = dueOf(tool.of) != null && !ont.hides?.(tool.of, dueOf(tool.of)), late = (x) => dueSeen && lateOn(tool.of, x, today);
  // a day is counted and sorted as a day, and said with the time its box had (lib/day_time.js)
  const saidOf = (x, p) => { const at = withTime(x, p); return isStamp(at) ? at : valueOf(x, p); };
  const cardOf = (x, b) => ({ key: x._key, title: x._title, ...(late(x) ? { late: true } : {}), values: b.show.map((p) => saidOf(x, p)) });

  let firstShown = null;
  const blocks = tool.blocks.map((b) => {
    const r = { id: b.id, block: b.block };
    if (b.block === "calculation") {
      const rows = ont.things(b.of);
      return { ...r, of: b.of, name: b.name, unit: b.unit, worked_out: rows.filter((x) => valueOf(x, b.name) != null).length, of_total: rows.length };
    }
    if (b.block === "figures") return { ...r, figures: b.figures.map((f) => ({ label: aiLabel(tool, f.label), value: measure(setFor(f.measure).filter((x) => passes(x, dated(f.where, tool.of))), f.measure), unit: unitOf(f.measure) })) };
    if (b.block === "pie") {
      const by = new Map(); for (const x of setFor(b.measure)) { const k = label(valueOf(x, b.by)); (by.get(k) ?? by.set(k, []).get(k)).push(x); }
      let slices = [...by].map(([value, rows]) => ({ value, n: measure(rows, b.measure) ?? 0 })).sort((a, c) => c.n - a.n || (a.value < c.value ? -1 : 1));
      if (slices.length > MAX_SLICES) { const rest = slices.slice(MAX_SLICES - 1); slices = [...slices.slice(0, MAX_SLICES - 1), { value: "Other", n: round2(rest.reduce((s, x) => s + x.n, 0)) }]; }
      const total = slices.reduce((s, x) => s + x.n, 0);
      return { ...r, by: b.by, unit: unitOf(b.measure), total: round2(total), slices: slices.map((x) => ({ ...x, pct: total ? Math.round((x.n / total) * 100) : 0 })) };
    }
    if (b.block === "bar") {
      const t = props[b.x].type, groups = new Map(), segs = new Set();
      for (const x of setFor(b.measure)) {
        const v = valueOf(x, b.x); if (v == null || v === "") continue;
        const k = t === "date" ? bucketOf(v, b.bucket) : t === "number" ? Math.round(v) : label(v);
        const s = b.by ? label(valueOf(x, b.by)) : null; if (s != null) segs.add(s);
        const g = groups.get(k) ?? groups.set(k, new Map()).get(k); (g.get(s) ?? g.set(s, []).get(s)).push(x);
      }
      const segments = [...segs].sort();
      let keys = [...groups.keys()].sort((a, c) => (a < c ? -1 : a > c ? 1 : 0));
      if (t === "text" || t === "yes/no") {
        // words run from the most by what the chart measures, as a pivot's groups do
        const size = new Map(keys.map((k) => [k, measure([...groups.get(k).values()].flat(), b.measure) ?? -Infinity]));
        keys = keys.sort((a, c) => size.get(c) - size.get(a) || (a < c ? -1 : 1)).slice(0, 20);
      }
      else keys = keys.slice(-60);
      return { ...r, x: b.x, by: b.by, bucket: b.bucket, unit: unitOf(b.measure), segments, ...(keys.length < groups.size ? { of: groups.size } : {}),
        bars: keys.map((k) => { const g = groups.get(k); return { at: k, values: b.by ? segments.map((s) => measure(g.get(s) ?? [], b.measure) ?? 0) : [measure([...g.values()].flat(), b.measure) ?? 0] }; }) };
    }
    if (b.block === "pivot") {
      const m = b.measures[0], set = setFor(...b.measures), across = b.column ? groupsOf(set, b.column, m, whole ? 200 : MAX_ACROSS) : null;
      const at = new Map(); across?.forEach((c, i) => { for (const x of c.things) at.set(x, i); });
      // no things is no value, not a zero, so an empty cell never reads as a sum that came to nothing
      const worked = (things, one) => (things.length ? measure(things, one) : null);
      const line = (things) => {
        if (!across) return { values: b.measures.map((one) => worked(things, one)) };
        const cells = across.map(() => []); for (const x of things) cells[at.get(x)].push(x);
        return { values: cells.map((xs) => worked(xs, m)), total: worked(things, m) };
      };
      // the period the files end in, while it is still going, says so: it is not read as a fall
      const going = (g) => { const last = endsIn(g); return last && PERIODS[g.bucket].of(isoOf(dayNo(ont.asOf) + 1)) === last ? last : null; };
      const headed = ({ at: k, rest }, g) => ({ at: k, ...(rest ? { rest } : {}), ...(k != null && k === going(g) ? { so_far: true } : {}) });
      const theirs = (g) => { const said = g?.property ? calledIn(tool, g.property) : null; return said && said !== propSaid(g.property) ? { ...g, called: said } : g; };
      return { ...r, by: b.rows.map(theirs), column: theirs(b.column), measures: b.measures.map((one) => ({ ...theirs(one), unit: unitOf(one) })),
        across: across?.map((c) => headed(c, b.column)) ?? null,
        groups: groupsOf(set, b.rows[0], m, most(b.limit, b.rows[0])).map((g) => ({ ...headed(g, b.rows[0]), ...line(g.things), ...offIn(g.things, m), ...(cites ? { cite: { file: g.things.at(-1)?._cite?.file ?? null, lines: g.things.slice(-3).flatMap((x) => x._cite?.lines ?? []) } } : {}),
          ...(b.rows[1] && !g.rest ? { under: groupsOf(g.things, b.rows[1], m, most(MAX_UNDER, b.rows[1])).map((u) => ({ ...headed(u, b.rows[1]), ...line(u.things) })) } : {}) })),
        all: line(set) };
    }
    if (b.block === "table") {
      const rows = sorted(set, b.sort);
      firstShown ??= rows[0]?._key ?? null;
      return { ...r, columns: b.show.map((p) => ({ property: p, type: props[p].type, unit: props[p].unit ?? null, ...(b.fill?.includes(p) ? { fill: true } : {}) })), total: rows.length,
        rows: (whole ? rows : rows.slice(0, b.limit)).map((x) => ({ key: x._key, title: x._title, values: b.show.map((p) => saidOf(x, p)), ...(x.returned_usd > 0 ? { returned: x.returned_usd } : {}), ...(x.credited_usd > 0 ? { credited: x.credited_usd } : {}), cite: x._cite ?? null })) };
    }
    if (b.block === "details") {
      // a chosen thing may come by an address of any spelling the map opens it by
      const key = (selected == null ? null : ont.get(tool.of, selected)?._key ?? selected) ?? firstShown ?? set[0]?._key ?? null;
      const x = key == null ? null : set.find((y) => y._key === key) ?? null;
      return { ...r, of: tool.of, key: x?._key ?? null, title: x?._title ?? null,
        properties: x ? b.show.map((p) => ({ property: p, type: props[p].type, unit: props[p].unit ?? null, value: valueOf(x, p) })) : [],
        actions: b.actions.map((a) => ({ action: a, means: ACTIONS[a].means, writes: ACTIONS[a].writes, refused: x ? ACTIONS[a].guard?.(x) ?? null : "Choose one first." })) };
    }
    if (b.block === "schedule") {
      const end = dayNo(dayFor(tool.of)), from = end - b.days_back, to = end + b.days_ahead, by = new Map();
      for (const x of set) { const d = valueOf(x, b.date); if (!d) continue; const n = dayNo(d); if (n < from || n > to) continue; (by.get(d) ?? by.set(d, []).get(d)).push({ key: x._key, title: x._title }); }
      return { ...r, date: b.date, from: isoOf(from), to: isoOf(to), days: [...by].sort(([a], [c]) => (a < c ? -1 : 1)).map(([day, things]) => ({ day, things })) };
    }
    if (b.block === "board") {
      const listed = columnsOf(ont, tool.of, b.by), by = new Map();
      for (const x of set) { const v = valueOf(x, b.by), at = v == null || v === "" ? null : label(v), k = at == null ? null : fold(at); (by.get(k) ?? by.set(k, { at, things: [] }).get(k)).things.push(x); }
      const none = by.get(null);
      by.delete(null);
      // the columns the owner set up come in their order, empty ones too, since an empty stage is news; then any value they no longer list
      const ours = (listed ?? []).map((at) => { const g = by.get(fold(at)); by.delete(fold(at)); return { at, things: g?.things ?? [] }; });
      const rest = [...by.values()].sort((a, c) => c.things.length - a.things.length || (a.at < c.at ? -1 : 1)), room = Math.max(0, MAX_COLUMNS - ours.length), past = rest.slice(room);
      const stand = [...ours, ...rest.slice(0, room)], targets = (listed ? ours : stand).map((c) => c.at);
      const all = [...(none ? [none] : []), ...stand, ...(past.length ? [{ at: null, rest: past.length, things: past.flatMap((c) => c.things) }] : [])];
      return { ...r, by: b.by, move: moverOf(ont, tool.of, b.by), show: headOf(b.show), ...(b.measure ? { measure: { ...b.measure, unit: unitOf(b.measure) } } : {}),
        columns: all.map((c) => {
          // what is finished comes latest first, so the last week's is at the top however many years there are
          const day = closedBy(tool.of, b.by, c.at), rows = sorted(c.things, day ? [{ by: day, dir: "desc" }] : b.sort);
          return { at: c.at, ...(c.rest ? { rest: c.rest } : {}), n: rows.length, ...(rows.some(late) ? { late: rows.filter(late).length } : {}), ...(b.measure ? { value: measure(rows, b.measure) } : {}), to: movesTo(ont, tool.of, b.by, c.at, targets),
            cards: rows.slice(0, b.limit).map((x) => ({ ...cardOf(x, b), ...(c.rest ? { at: label(valueOf(x, b.by)) } : {}) })) };
        }) };
    }
    if (b.block === "calendar") {
      const by = new Map(), undated = [];
      for (const x of set) { const d = valueOf(x, b.date); if (isDay(d)) (by.get(d) ?? by.set(d, []).get(d)).push(x); else undated.push(x); }
      const span = SPANS.includes(view.span) ? view.span : b.span;
      const at = isDay(view.at) ? view.at : today ?? [...by.keys()].sort().at(-1) ?? "2026-01-01", n = dayNo(at);
      const first = span === "week" ? sundayOf(n) : dayNo(`${at.slice(0, 7)}-01`), after = span === "week" ? first + 7 : dayNo(`${isoOf(first + 31).slice(0, 7)}-01`);
      const days = [];
      for (let d = sundayOf(first); d < after || (d - sundayOf(first)) % 7; d++) { const day = isoOf(d), xs = by.get(day) ?? []; days.push({ day, ...(d < first || d >= after ? { outside: true } : {}), ...(day === today ? { today: true } : {}), n: xs.length, things: xs.slice(0, MAX_ROWS).map((x) => cardOf(x, b)) }); }
      const within = days.filter((d) => !d.outside), total = within.reduce((s, d) => s + d.n, 0);
      const gone = set.filter(late).map((x) => valueOf(x, b.date)).filter(isDay).sort();
      const near = total ? null : [...by.keys()].sort((x, y) => Math.abs(dayNo(x) - n) - Math.abs(dayNo(y) - n) || (x < y ? 1 : -1))[0] ?? null;
      return { ...r, date: b.date, span, at, today, from: isoOf(first), to: isoOf(after - 1), before: span === "week" ? isoOf(first - 7) : `${isoOf(first - 1).slice(0, 7)}-01`, next: isoOf(after),
        move: moverOf(ont, tool.of, b.date), show: headOf(b.show), total, ...(near ? { near } : {}), ...(gone.length ? { late: { n: gone.length, at: gone[0] } } : {}), days, undated: { n: undated.length, things: undated.slice(0, MAX_ROWS).map((x) => cardOf(x, b)) } };
    }
    if (b.block === "check") {
      const n = set.length, v = b.when.value, op = b.when.op;
      return { ...r, days: b.days, count: n, shows: op === ">" ? n > v : op === ">=" ? n >= v : op === "<" ? n < v : op === "<=" ? n <= v : n === v,
        ...(b.then ? { then: b.then } : {}), things: set.slice(0, MAX_WATCHED).map((x) => ({ key: x._key, title: x._title })) };
    }
    if (b.block === "form") {
      const a = ACTIONS[b.action];
      return { ...r, action: b.action, of: tool.of, means: a.means, writes: a.writes, ...(a.fills ? { fills: a.fills } : {}),
        inputs: Object.entries(a.inputs).map(([k, s]) => ({ input: k, type: s.type, means: s.means, required: !!s.required, ...(s.choices ? { choices: s.choices } : {}), ...(s.thing ? { thing: s.thing } : {}) })) };
    }
    const d = ont.describe().kinds.find((k) => k.kind === tool.of);
    return { ...r, of: tool.of, from: ont.kinds[tool.of].from, state: d.state, count: d.count, ...(d.needs ? { needs: d.needs } : {}) };
  });
  return { name: tool.name, ...(tool.words ? { words: tool.words } : {}), of: tool.of, thing: { name: ont.kinds[tool.of].name, plural: ont.kinds[tool.of].plural }, count: set.length, of_total: all.length, ...(worked.length ? { worked } : {}), ...(ai.name || ai.heading ? { ai } : {}), ...(credits ? { credits: [...came] } : {}), ...(keys ? { keys: set.map((x) => x._key) } : {}), rail, blocks };
}

/**
 * What a kept tool's rows on Today are: the block, and the tool to work it out with. A board's or a calendar's things are
 * read as a table, and a job done or a quote decided is left out: Today is for what is still to do. A grid whose groups have
 * no name to show gives way to the table under it (lib/own.js toolRows).
 */
export function listOf(tool) {
  const block = tool.blocks.find((b) => b.block === "table" || b.block === "pivot"), b = tool.blocks.find((x) => x.block === "board" || x.block === "calendar");
  if (block || !b) return { tool, block: block ?? null };
  const p = b.by ?? b.date, open = openOnly(tool.of, p, tool.where), same = open?.property === p;
  const table = { id: b.id, block: "table", show: [...new Set([...(same ? [] : [p]), ...b.show])], sort: b.sort ?? [{ by: p, dir: "asc" }], limit: 20 };
  if (!table.show.length) table.show = [p];
  return { tool: { ...tool, where: [...tool.where, ...(open ? [open] : [])], blocks: tool.blocks.map((x) => (x === b ? table : x)) }, block: table };
}

// ── saying ──
const plural = (map, k) => map.kinds[k].plural.toLowerCase();
export const propSaid = (p) => (p === "left_usd" ? "left to pay" : spelled(String(p).replace(/_usd$/, "").replace(/_pct$/, " %")));
/** The same, marked where the property is a calculation that goes by the name their AI gave it (lib/worked_out.js). */
export const calledIn = (tool, p) => (tool ? aiColumn(tool, p, propSaid(p)) : propSaid(p));
const OP_SAID = { "=": "is", "!=": "is not", ">": "over", ">=": "at least", "<": "under", "<=": "at most", contains: "contains", is_empty: "is blank", not_empty: "is filled in" };
const DAY_SAID = { "=": "is", "!=": "is not", ">": "after", ">=": "on or after", "<": "before", "<=": "on or before" };
const valueSaid = (v) => (v && typeof v === "object" ? `its own ${propSaid(v.outer).toLowerCase()}` : typeof v === "string" && /^in \d+ days?$/.test(v) ? `${v.slice(3)} from now` : typeof v === "string" && CALENDAR.test(v) ? `the ${v}` : v);
/** tool: the marked tool it is a condition of, where it is one: a value the owner's own AI put there is quoted (lib/worked_out.js). */
export const condSaid = (w, tool = null) => {
  const day = typeof w.value === "string" && (ISO_DAY.test(w.value) || AGO.test(w.value));
  return `${calledIn(tool, w.property)} ${(day ? DAY_SAID : OP_SAID)[w.op] ?? OP_SAID[w.op]}${"value" in w ? ` ${day || typeof w.value !== "string" ? valueSaid(w.value) : aiValue(tool, valueSaid(w.value))}` : ""}`;
};
const orSaid = (ws, said) => (ws.length > 1 ? `either ${ws.map(said).join(" or ")}` : ws.map(said).join(""));
const whereSaid = (ws, any = [], said = condSaid) => (ws.length || any.length ? ` where ${[...ws.map(said), ...(any.length ? [orSaid(any, said)] : [])].join(" and ")}` : "");
/**
 * A list's conditions as an owner would say them, for the sentence that says what a list is: "past due", "from the last 14 months",
 * "not sold in over 90 days". What has no such saying keeps condSaid's. Each follows the plural it is about.
 */
const span = (days) => (days >= 360 && days % 365 === 0 ? (days === 365 ? "year" : `${days / 365} years`) : days >= 100 ? `${Math.round(days / 30.4)} months` : `${days} ${days === 1 ? "day" : "days"}`);
/** A stretch gone past, on its own: "over a year", where "the last year" needs no "a". */
const aSpan = (days) => span(days).replace(/^year$/, "a year");
/** How long "since that day" is with the day itself in it: since 89 days ago is the last 90 days. */
const upTo = (op, n) => span(op === ">=" || op === "<=" ? n + 1 : n);
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayWords = (s) => String(s ?? "").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, y, m, d) => (SHORT[m - 1] ? `${SHORT[m - 1]} ${+d}, ${y}` : all));
const SINCE = { sold: ["not sold in over", "sold in the last"], order: ["with no order in over", "with an order in the last"], bought: ["not bought in over", "bought in the last"], paid: ["not paid in over", "paid in the last"] };
const BY_DAY = { date: ["from before", "since"], last_sold: ["not sold since", "sold since"], last_order: ["with no order since", "with an order since"], first_order: ["whose first order came before", "whose first order came since"] };
const FILLED = { lead_days: "with orders that have arrived", margin_pct: "with a cost on your supplier bills" };
export function lineOut({ property: p, op, value: v }) {
  if (op === "not_empty") return FILLED[p] ?? `with ${propSaid(p)} filled in`;
  if (op === "is_empty") return `with no ${propSaid(p)}`;
  if (p === "open_usd" && op === ">" && v === 0) return "who owe you money";
  if (p === "account" && typeof v === "string" && ["=", "contains"].includes(op)) return op === "=" ? `for ${v}` : `for customers with ${v} in their name`;
  if (p === "orders" && op === "=" && v === 1) return "with one order in all your invoices";
  if (p === "margin_pct" && typeof v === "number" && OP_SAID[op]) return `with a margin ${OP_SAID[op]} ${v}%`;
  const days = typeof v === "string" ? /^(in )?(\d+) days?( ago)?$/.exec(v) : null, back = days ? Number(days[2]) : null, more = op[0] === ">", since = /^days_since_(\w+)$/.exec(p)?.[1], name = propSaid(p).replace(/ %$/, "").trim();
  // a day by its date: "since Mar 1, 2026"
  if ((isDay(v) || /^start of (?:this|last) /.test(v)) && (op === ">=" || op === "<")) { const by = BY_DAY[p]?.[op === "<" ? 0 : 1]; if (by) return `${by} ${isDay(v) ? dayWords(v) : `the ${v}`}`; }
  // a day still to come: everything up to it is what has passed already too
  if (days?.[1] && (more || op[0] === "<")) return `with ${name} ${more ? `more than ${aSpan(back)} away` : `past or in the next ${span(back)}`}`;
  if (back != null && (more || op[0] === "<")) return p === "date" ? `from ${more ? `the last ${upTo(op, back)}` : `more than ${aSpan(back)} ago`}` : `with ${name} ${more ? `in the last ${upTo(op, back)}` : `more than ${aSpan(back)} ago`}`;
  if (p === "open" && typeof v === "boolean" && op === "=") return v ? "still open" : "closed";
  if (p === "days_past_due" && typeof v === "number") return more ? (v <= 0 ? "past due" : `over ${v} days past due`) : null;
  if (p === "gap_this_long_pct" && !more && typeof v === "number") return "quiet for longer than they almost ever are";
  if (SINCE[since] && typeof v === "number" && (more || op[0] === "<")) return more ? `${SINCE[since][0]} ${aSpan(v)}` : `${SINCE[since][1]} ${upTo(op, v)}`;
  return null;
}
const plainOne = (w, tool = null) => {
  const money = typeof w.value === "number" && /_usd$/.test(w.property), pct = typeof w.value === "number" && /_pct$/.test(w.property);
  return dayWords(money || pct ? `${calledIn(tool, w.property).replace(/ %$/, "").trim()} ${OP_SAID[w.op]} ${money ? `$${w.value.toLocaleString("en-US")}` : `${w.value}%`}` : condSaid(w, tool));
};
/** A figure the list works out for itself, held to a line, as an owner would say it: "with hex nuts on an invoice", "with no flat washers on any invoice", "sold in the last 90 days". */
function workedOut({ property: p, op, value: v }, tool) {
  if (p === "items" && op === "=" && v === 1) return "with only one item on every invoice";
  const f = tool.blocks.find((b) => b.block === "calculation" && b.name === p)?.formula, agg = f?.count ?? f?.sum, from = agg?.where?.find((w) => w.property === "date" && w.op === ">=" && AGO.test(w.value)), by = agg?.where?.find((w) => w.property === "date" && isDay(w.value)), back = from ? ` in the last ${upTo(">=", Number(String(from.value).match(/\d+/)[0]))}` : by ? ` ${by.op === "<" ? "before" : "since"} ${dayWords(by.value)}` : "";
  const thing = /^orders_with_(\w+?)(?:_since)?$/.exec(p)?.[1];
  if (thing && f?.count && v === 0) return op === ">" ? `with ${propSaid(thing)} on an invoice${back}` : op === "=" ? `with no ${propSaid(thing)} on any invoice${back}` : null;
  return /^s(?:old|pent)_(?:in_\d+_days|since)_usd$/.test(p) && op === ">" && v === 0 ? `${/^spent/.test(p) ? "who bought" : "sold"}${back}` : null;
}
/** What a tool is about, in one line: "your orders from the last 14 months where total over $5,000". */
export function aboutSaid(tool, map = SHARED) {
  const across = new Map([...tool.where, ...(tool.any ?? [])].map((w) => [w.property, acrossOf(tool, w, map)]).filter(([, x]) => x));
  const said = (w) => { const x = across.get(w.property); return x ? `their ${thingSaid(map, x.kind)}'s ${x.where.map((y) => plainOne(y, tool)).join(" and ")}` : plainOne(w, tool); };
  // still open and past due says one thing
  const late = tool.where.some((w) => w.property === "days_past_due" && w.op[0] === ">"), named = tool.where.map((w) => (late && w.property === "open" && w.value === true ? "" : lineOut(w) ?? workedOut(w, tool))), lead = named.filter(Boolean);
  return `your ${plural(map, tool.of)}${lead.length ? ` ${lead.join(", ")}` : ""}${whereSaid(tool.where.filter((_, i) => named[i] == null), tool.any, said)}${tool.filters.length ? `, filtered by ${tool.filters.map((p) => calledIn(tool, p)).join(", ")}` : ""}`;
}

/** A condition on the thing one link away ("at least 1 driver whose licence..."), as { kind, where }, or null. */
function acrossOf(tool, w, map) {
  const c = tool.blocks.find((b) => b.block === "calculation" && b.of === tool.of && b.name === w.property)?.formula?.count;
  if (c?.path.length !== 1 || !c.where.length || w.op !== ">=" || w.value !== 1) return null;
  const kind = map.linksOf(tool.of).find((x) => x.link === c.path[0])?.to;
  return kind && map.kinds[kind].own ? { kind, where: c.where } : null;
}
export const measureSaid = (m, tool = null) => (m.op === "count" ? "how many" : `the ${{ sum: "total", avg: "average", median: "median", min: "least", max: "most" }[m.op]} ${m.called ?? calledIn(tool, m.property)}`.replace(/^the total total$/, "the total"));
/** A pivot's group in words: a date is said by its period. */
export const groupSaid = (g, tool = null) => `${g.called ?? calledIn(tool, g.property)}${g.bucket ? ` (by ${g.bucket})` : ""}`;
const cardSaid = (b, tool) => (b.show.length ? `, each card with ${b.show.map((p) => calledIn(tool, p)).join(", ")}` : "");
const pathSaid = (map, path) => path.map((l) => map.links[l]?.says ?? l).join(", then ");

/** The tool in plain sentences: what it is built on, then one a block. */
export function toolSaid(tool, map = SHARED) {
  const called = (p) => calledIn(tool, p);
  const across = new Map([...tool.where, ...(tool.any ?? [])].map((w) => [w.property, acrossOf(tool, w, map)]).filter(([, x]) => x));
  const said = (w) => { const x = across.get(w.property); return x ? `their ${thingSaid(map, x.kind)}'s ${x.where.map((y) => condSaid(y, tool)).join(" and ")}` : condSaid(w, tool); };
  const head = `Built on your ${plural(map, tool.of)}${whereSaid(tool.where, tool.any, said)}${tool.filters.length ? `, filtered by ${tool.filters.map((p) => calledIn(tool, p)).join(", ")}` : ""}.`;
  return [head, ...tool.blocks.filter((b) => !(b.block === "calculation" && across.has(b.name))).map((b) => {
    if (b.block === "calculation" && b.rank) return `Numbers each ${thingSaid(map, b.of)} by ${called(b.rank.by)}, 1 the ${b.rank.dir === "asc" ? "least" : "most"}.`;
    if (b.block === "calculation") { const agg = LINK_AGG.map((k) => b.formula[k]).find(Boolean); return `Works out ${called(b.name)} for each ${thingSaid(map, b.of)}${agg ? `, from what it ${pathSaid(map, agg.path)}` : ""}.`; }
    if (b.block === "figures") return `Figures: ${b.figures.map((f) => aiLabel(tool, f.label)).join(", ")}.`;
    if (b.block === "pie") return `A pie of ${measureSaid(b.measure, tool)} by ${called(b.by)}.`;
    if (b.block === "bar") return `A bar chart of ${measureSaid(b.measure, tool)} by ${called(b.x)}${b.bucket ? ` (by ${b.bucket})` : ""}${b.by ? `, split by ${called(b.by)}` : ""}.`;
    if (b.block === "pivot") return `A grid of ${b.measures.map((m) => measureSaid(m, tool)).join(", ")} by ${b.rows.map((g) => groupSaid(g, tool)).join(", then ")}${b.column ? `, across by ${groupSaid(b.column, tool)}` : ""}.`;
    if (b.block === "table") return `A table: ${b.show.map(called).join(", ")}${b.fill ? `, where you fill in ${b.fill.map(called).join(" and ")} for many at once` : ""}.`;
    if (b.block === "details") return `A panel for the one you choose${b.actions.length ? `, with ${b.actions.map((a) => a.replace(/_/g, " ")).join(", ")}` : ""}.`;
    if (b.block === "schedule") return `By ${called(b.date)}, ${b.days_back ? `${b.days_back} days back and ` : ""}${b.days_ahead} days ahead.`;
    if (b.block === "board") return `A board by ${called(b.by)}${cardSaid(b, tool)}.${moverOf(map, tool.of, b.by).can ? " A card moved to another column changes it." : ""}`;
    if (b.block === "calendar") return `A calendar by ${called(b.date)}, a ${b.span} at a time${cardSaid(b, tool)}.${moverOf(map, tool.of, b.date).can ? " One moved to another day changes it." : ""}`;
    if (b.block === "check") return `On Today ${b.days === "every day" ? "every day" : `every ${b.days}`} when ${b.when.op === ">" && b.when.value === 0 ? "anyone is in it" : `the count is ${OP_SAID[b.when.op]} ${b.when.value}`}${b.then ? `, offering to ${b.then.replace(/_/g, " ")} each new one` : ""}.`;
    if (b.block === "form") return `A form to ${b.action.replace(/_/g, " ")}.`;
    return `Reads your ${plural(map, tool.of)} from ${map.kinds[tool.of].from === "entered" ? "what you enter" : `your ${map.kinds[tool.of].from}`}.`;
  })];
}
