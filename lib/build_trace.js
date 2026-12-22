/**
 * One row of a build, followed back to the owner's own file lines (docs/build/BUILD.md). It is the proof under the drawing, so it
 * holds one rule: a figure is shown only where it is the very figure in the sentence under it, worked out here from the
 * lines and set against that sentence as written. What does not come to the same is left out, and a row nothing comes
 * out for has no trace: an owner who checks one figure and finds another trusts none of them.
 *
 *   traceOf(own, row, { inputs, ont, tool, cite })   -> { on: { kind, key, title }, lines, says } or null
 *        row    one of lib/own.js ownResult's, asked for with { files: true }, so it says which thing it is
 *        tool   the list as this person may see it, where that is not the whole of it (lib/access_lists.js)
 *        lines  { kind, day, to, who, figure, file, line, of, how }: one line of a file; or of > 1 of them, how "each" (all the same),
 *               "avg", "median", "sum" or "count"; part: one of the lines the total after it is made of. figure is a string,
 *               written as the sentence writes it, or null for a line that is there for its day alone
 *   factsIn(says)                   the figures a sentence says: { money: [..], counts: [[n, word], ..], days: [..] }
 *
 * Pure: no clock, no storage, no network.
 */
import { dayValue } from "./model.js";
import { productSaid } from "./notes.js";
import { toolOf } from "./own.js";
import { fold } from "./ontology.js";

/** The value a line stands for, and the day it is of. */
const VALUE = { supplier_bill: "unit_cost_usd", order_line: "unit_price_usd", order: "total_usd", payment: "amount_usd", price: "unit_price_usd", purchase_order: "qty", stock: "on_hand", quote: "total_usd" };
const DAY = { supplier_bill: "date", order_line: "date", order: "date", payment: "paid", price: "from", purchase_order: "ordered", stock: "counted", quote: "date" };
/** Shown one by one up to here, an order's own lines further; past it they are said together. */
const EACH = 4, OWN_LINES = 8, MOST = 9;

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const whole = (n) => `$${Math.round(n).toLocaleString("en-US")}`, cents = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function factsIn(says) {
  const s = String(says ?? "");
  return { money: s.match(/\$\d+(?:,\d{3})*(?:\.\d+)?/g) ?? [], days: s.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(?:, \d{4})?/g) ?? [],
    counts: [...s.matchAll(/(?<![\d$.,])(\d+(?:,\d{3})*(?:\.\d+)?) ([a-z]+)/g)].map((m) => [m[1], m[2]]) };
}
/** A value as the sentence writes it, or null when the sentence does not say it. */
function figureOf(value, unit, facts) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  // to the cent, to the dollar, or with its cents left off, as lib/attack.js says a year of one item
  if (unit === "$") return [cents(value), whole(value), whole(Math.floor(value))].find((x) => facts.money.includes(x)) ?? null;
  const n = value.toLocaleString("en-US"), hit = facts.counts.find(([x, word]) => x === n && (unit === "count" ? !/^(days?|units?|percent)$/.test(word) : /^units?$/.test(word)));
  return hit ? hit.join(" ") : null;
}
/** A day the sentence says, or how many days ago it was. One said with no year is this year's, or the last one there was. */
const saysDay = (iso, facts, asOf) => Boolean(iso) && (facts.days.some((d) => { const [md, y] = d.split(", "); return md === `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}` && (y ? y === iso.slice(0, 4) : iso.slice(0, 4) === asOf.slice(0, 4) || (iso < asOf && Date.parse(asOf) - Date.parse(iso) < 365 * 86400000)); })
  || facts.counts.some(([n, word]) => /^days?$/.test(word) && Number(n.replace(/,/g, "")) === Math.round((Date.parse(asOf) - Date.parse(iso)) / 86400000)));

const HOLDS = { "=": (a, b) => fold(a) === fold(b), "!=": (a, b) => fold(a) !== fold(b), ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, "<=": (a, b) => a <= b, contains: (a, b) => fold(a).includes(fold(b)) };
/** Whether a line meets every condition; one this does not know how to read holds for nothing, so nothing is claimed from it. */
const meets = (x, where, thing, asOf) => (where ?? []).every((w) => {
  const v = w.value && typeof w.value === "object" ? thing[w.value.outer] : typeof w.value === "string" ? dayValue(w.value, asOf) : w.value, a = x[w.property];
  if (w.op === "is_empty") return a == null || a === "";
  if (w.op === "not_empty") return a != null && a !== "";
  if (a == null || v == null) return false;
  return typeof a === "boolean" ? HOLDS[w.op]?.(String(a), String(v)) ?? false : HOLDS[w.op]?.(a, v) ?? false;
});

/** Every total, average, middle, count or latest a list works out over linked lines: { how, kind, property, xs }, as the thing's own lines give it. */
function workedOut(spec, thing, ont) {
  const out = [];
  const walk = (x) => {
    if (!x || typeof x !== "object") return;
    for (const [how, y] of Object.entries(x)) {
      if (["avg", "median", "sum", "count", "max", "min"].includes(how) && Array.isArray(y?.path) && y.path.length) {
        let here = [thing], kind = spec.of;
        for (const link of y.path) { const l = ont.linksOf(kind).find((z) => z.link === link); if (!l) { here = []; break; } kind = l.to; here = [...new Set(here.flatMap((z) => ont.linked(z, link)))]; }
        out.push({ how, kind, property: y.property ?? null, xs: here.filter((z) => meets(z, y.where, thing, ont.asOf)) });
      }
      walk(y);
    }
  };
  // a figure of one of its parts (what a material costs) is not one of the thing's own
  for (const b of spec?.blocks ?? []) if (b.block === "calculation" && (!b.of || b.of === spec.of)) walk(b.formula);
  return out;
}
/** What the map itself works out from a thing's lines, so a list that shows one can be followed too. */
const OWN = {
  customer: [["places", "sum", "total_usd"], ["places", "sum", "total_usd", (x) => x.open === true], ["places", "count", null], ["places", "last"], ["places", "first"]],
  item: [["line_item", "last"], ["bill_item", "last"], ["line_item", "sum", "amount_usd"], ["stocked", "last"]],
  supplier: [["sent", "sum", "amount_usd"], ["sent", "last"]],
  stock: [["stocked", "last"]],
};
const middle = (vs) => { const s = [...vs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const COMES = { sum: (vs) => vs.reduce((a, b) => a + b, 0), avg: (vs) => vs.reduce((a, b) => a + b, 0) / vs.length, median: middle, count: (vs) => vs.length };

export function traceOf(own, row, { inputs, ont, tool = null, cite = (x) => x }) {
  const at = row?.on ?? row?.at, thing = at?.key ? ont.get(at.kind, at.key) : null;
  if (!thing) return null;
  const facts = factsIn(row.says), spec = tool ?? toolOf(own, inputs), lines = [], had = new Set(), kind = at.kind;
  const unit = (k, p) => ont.propertiesOf(k)[p]?.unit ?? null, byDay = (k) => (a, b) => String(a[DAY[k]] ?? "").localeCompare(String(b[DAY[k]] ?? ""));
  const title = fold(thing.account ?? thing.supplier ?? thing._title);
  const who = (x) => [x.account, x.supplier, x.item, x.what].find((w) => w && fold(w) !== title && fold(w) !== fold(thing._title)) ?? null;
  // where one thing is written: its line of the file it came from, or the day it was entered here
  const placeOf = (x) => { const src = ont.source(x, { max: 1 }), n = x._cite?.of ?? x._cite?.lines?.length ?? 1; return cite({ file: src.file, line: n > 1 ? null : src.lines.at(-1)?.line ?? null, of: n, from: src.lines.at(-1)?.file }); };
  /** What a line itself says that the sentence says too: what a bill came to, before what one of it cost. */
  const ownFigure = (k, x) => (k === "supplier_bill" ? figureOf(x.amount_usd, "$", facts) : null) ?? figureOf(x[VALUE[k]], unit(k, VALUE[k]), facts);
  const one = (k, x, figure) => { const p = placeOf(x); return { kind: k, day: x[DAY[k]] ?? null, who: who(x), figure, file: p.from ?? p.file, line: p.line, of: p.of }; };
  const many = (k, xs, how, figure) => { const p = xs.map(placeOf), n = p.reduce((a, y) => a + y.of, 0), files = [...new Set(p.map((y) => y.from ?? y.file))], days = xs.map((x) => x[DAY[k]]).filter(Boolean).sort();
    return { kind: k, how, day: days[0] ?? null, to: days.at(-1) ?? null, who: null, n: xs.length, figure, file: files.length === 1 ? files[0] : "More than one file", line: null, of: n }; };
  const seen = (k, xs, figure) => { const id = `${k}|${figure}|${xs.map((x) => x._key).sort().join("|")}`; if (had.has(id)) return true; had.add(id); return false; };

  /** These lines, for the one figure they come to: each of them where they are few, else all of them as one. */
  const add = (k, xs, how, property, few = EACH) => {
    const on = xs.filter((x) => how === "count" || typeof x[property] === "number").sort(byDay(k));
    if (!on.length || !DAY[k]) return;
    // the same thing written more than once is its lines, each saying the figure: "in your books twice"
    if (how === "count" && on.length > 1 && on.length <= EACH && on.every((x) => ownFigure(k, x))) return void on.forEach((x) => { if (!lines.some((l) => l.key === x._key)) lines.push({ ...one(k, x, ownFigure(k, x)), key: x._key }); });
    const vs = on.map((x) => x[property]), u = how === "count" ? "count" : unit(k, property), figure = figureOf(COMES[how](vs), u, facts);
    if (!figure || seen(k, on, how === "count" ? null : figure)) return;
    if (on.length === 1 && how === "count" && lines.some((l) => l.key === on[0]._key)) return;
    if (on.length === 1) return void lines.push({ ...one(k, on[0], how === "count" ? null : figure), key: on[0]._key });
    if (on.length <= EACH && how === "count") return void on.forEach((x) => { if (!lines.some((l) => l.key === x._key)) lines.push({ ...one(k, x, ownFigure(k, x)), key: x._key }); });
    // a total of a few says each of them, in the cents its lines are in, then what they come to
    if (on.length <= few && how === "sum") return void lines.push(...on.map((x) => ({ ...one(k, x, u === "$" ? cents(x[property]) : String(x[property])), part: true, key: x._key })), { ...many(k, on, how, figure) });
    lines.push(many(k, on, how, figure));
  };
  /** The newest or the first of them, for its own figure, or for its day where the sentence says that. */
  const edge = (k, xs, last) => {
    const x = xs.filter((y) => y[DAY[k]] || k === "stock").sort(byDay(k)).at(last ? -1 : 0);
    if (!x || lines.some((l) => l.key === x._key)) return;
    const figure = ownFigure(k, x);
    // a day is said once
    if (!figure && lines.some((l) => !l.how && l.day === x[DAY[k]])) return;
    if (figure || saysDay(x[DAY[k]], facts, ont.asOf)) if (!seen(k, [x], figure)) lines.push({ ...one(k, x, figure), key: x._key });
  };

  // the row is itself a line of a file, or a few of them: an order with its lines
  if (kind === "order") { const its = ont.linked(thing, "has_line"); if (its.length > 1) add("order_line", its, "sum", "amount_usd", OWN_LINES); }
  if (VALUE[kind] && !lines.length) {
    const figure = ownFigure(kind, thing);
    if (figure) { const x = one(kind, thing, figure); lines.push(x.of > 1 ? { ...x, how: "each", to: thing.to ?? null, n: x.of } : { ...x, key: thing._key }); }
  }
  const work = spec ? workedOut(spec, thing, ont) : [];
  for (const w of work.filter((x) => COMES[x.how])) add(w.kind, w.xs, w.how, w.property);
  for (const w of work.filter((x) => ["max", "min"].includes(x.how) && x.property === DAY[x.kind])) edge(w.kind, w.xs, w.how === "max");
  // an item the sentence says a customer stopped buying: what a year of it came to, and the last line of it. Named in words, it
  // is the one item those words and that day are both true of, or none
  if (kind === "customer" && facts.days.length) {
    const by = new Map(), words = ` ${row.says.toLowerCase()} `, year = new Date(Date.parse(ont.asOf) - 365 * 86400000).toISOString().slice(0, 10);
    for (const l of ont.linked(thing, "places").flatMap((x) => ont.linked(x, "has_line"))) if (l.item && l.date) { const k = fold(l.code ?? l.item); by.set(k, [...(by.get(k) ?? []), l]); }
    const its = [...by.values()].map((xs) => xs.sort(byDay("order_line"))).filter((xs) => words.includes(` ${productSaid(xs.at(-1).item).toLowerCase()} `) && saysDay(xs.at(-1).date, facts, ont.asOf));
    if (its.length === 1) { add("order_line", its[0].filter((x) => x.date > year), "sum", "amount_usd", 1); edge("order_line", its[0], true); }
  }
  for (const [link, how, property, only] of OWN[kind] ?? []) {
    const l = ont.linksOf(kind).find((x) => x.link === link);
    if (!l) continue;
    const xs = ont.linked(thing, link).filter((x) => x.credit !== true && (!only || only(x)));
    if (how === "last" || how === "first") edge(l.to, xs, how === "last"); else add(l.to, xs, how, property);
  }
  if (!lines.length || !lines.some((l) => l.figure || l.day)) return null;
  const shown = lines.length > MOST ? lines.filter((l) => !l.part) : lines;
  return { on: { kind, key: thing._key, title: thing._title }, lines: shown.slice(0, MOST).map(({ key: _k, ...l }) => l), says: row.says };
}
