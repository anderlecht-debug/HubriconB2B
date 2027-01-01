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
 *               written as the sentence writes it, or null for a line that is there for its day alone. called: what the line is,
 *               where its kind alone does not say it ("Came in since")
 *   factsIn(says)                   the figures a sentence says: { money: [..], counts: [[n, word], ..], days: [..] }
 *
 * Pure: no clock, no storage, no network.
 */
import { dayValue } from "./model.js";
import { itemSaid } from "./attack.js";
import { toolOf } from "./own.js";
import { fold } from "./ontology.js";
import { joinedRows } from "./resolve.js";
import { onHandNow, stockOf } from "./stock.js";
import { priceSaid } from "./unit_cost.js";

/** The value a line stands for, and the day it is of. */
const VALUE = { supplier_bill: "unit_cost_usd", order_line: "unit_price_usd", order: "total_usd", payment: "amount_usd", price: "unit_price_usd", purchase_order: "qty", quote: "total_usd" };
const DAY = { supplier_bill: "date", order_line: "date", order: "date", payment: "paid", price: "from", purchase_order: "ordered", quote: "date" };
/** Shown one by one up to here, an order's own lines further; past it they are said together. */
const EACH = 4, OWN_LINES = 8, MOST = 9;

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const whole = (n) => `$${Math.round(n).toLocaleString("en-US")}`, cents = priceSaid;

export function factsIn(says) {
  const s = String(says ?? "");
  return { money: s.match(/\$\d+(?:,\d{3})*(?:\.\d+)?/g) ?? [], days: s.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(?:, \d{4})?/g) ?? [],
    counts: [...s.matchAll(/(?<![\d$.,])(-?\d+(?:,\d{3})*(?:\.\d+)?) ([a-z]+)/g)].map((m) => [m[1], m[2]]) };
}
/** What a sentence calls so many of a thing: "box of 50 since" counts nothing. */
const CALLED = { order: /^(orders?|invoices?|times)$/, order_line: /^(orders?|lines?|times)$/, supplier_bill: /^(bills?|lines?|times)$/, purchase_order: /^(orders?|lines?|times)$/, price: /^(prices?|times)$/ };
/** A value as the sentence writes it, or null when the sentence does not say it. */
function figureOf(value, unit, facts, kind = null) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  // as the file has it, to the cent, to the dollar, or with its cents left off, as lib/attack.js says a year of one item
  if (unit === "$") return [cents(value), cents(Math.round(value * 100) / 100), whole(value), whole(Math.floor(value))].find((x) => facts.money.includes(x)) ?? null;
  const n = value.toLocaleString("en-US"), hit = facts.counts.find(([x, word]) => x === n && (unit === "count" ? (CALLED[kind] ?? /^times$/).test(word) : /^units?$/.test(word)));
  return hit ? hit.join(" ") : null;
}
/** A day the sentence says, or how many days ago it was. One said with no year is this year's, or the last one there was. */
const saysDay = (iso, facts, asOf) => Boolean(iso) && (facts.days.some((d) => { const [md, y] = d.split(", "); return md === `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}` && (y ? y === iso.slice(0, 4) : iso.slice(0, 4) === asOf.slice(0, 4) || (iso < asOf && Date.parse(asOf) - Date.parse(iso) < 365 * 86400000)); })
  || facts.counts.some(([n, word]) => /^days?$/.test(word) && Number(n.replace(/,/g, "")) === Math.round((Date.parse(asOf) - Date.parse(iso)) / 86400000)));

const HOLDS = { "=": (a, b) => fold(a) === fold(b), "!=": (a, b) => fold(a) !== fold(b), ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, "<=": (a, b) => a <= b, contains: (a, b) => fold(a).includes(fold(b)) };
/**
 * What a list worked out about a thing before it set a line against it: how many days ago a bill was, the day the price
 * last was the old one. A calculation this does not know how to read is not known, so no line is claimed by it.
 */
function known(spec, thing, ont) {
  const had = new Map(), calc = (kind, name) => (spec?.blocks ?? []).find((b) => b.block === "calculation" && b.name === name && (b.of ?? spec.of) === kind)?.formula;
  const since = (x, kind, f) => { const day = x[f?.days_since?.property]; return day ? Math.round((Date.parse(ont.dayOf?.(kind) ?? ont.asOf) - Date.parse(day)) / 86400000) : null; };
  const of = (x, kind, name) => {
    if (name in x) return x[name];
    const f = calc(kind, name);
    if (!f) return null;
    if (x !== thing) return since(x, kind, f);
    if (had.has(name)) return had.get(name);
    had.set(name, null);   // one that leans on itself is not known
    const [how, y] = Object.entries(f)[0];
    let v = f.property ? of(x, kind, f.property) : since(x, kind, f);
    if (["max", "min"].includes(how) && Array.isArray(y?.path)) { const ns = linesAt(spec, thing, ont, y, of).map((l) => of(l.x, l.kind, y.property)).filter((n) => typeof n === "number"); v = ns.length ? Math[how](...ns) : null; }
    had.set(name, v);
    return v;
  };
  return of;
}
/** The lines a calculation goes over, each with its kind. */
function linesAt(spec, thing, ont, y, of) {
  let here = [thing], kind = spec.of;
  for (const link of y.path) {
    const l = ont.linksOf(kind).find((z) => z.link === link);
    if (!l) return [];
    kind = l.to; here = [...new Set(here.flatMap((z) => ont.linked(z, link)))];
  }
  return here.filter((z) => meets(z, y.where, ont.asOf, (name) => of(z, kind, name), (name) => of(thing, spec.of, name))).map((x) => ({ x, kind }));
}
/** Whether a line meets every condition; one this does not know how to read holds for nothing, so nothing is claimed from it. */
const meets = (x, where, asOf, mine, outer) => (where ?? []).every((w) => {
  const v = w.value && typeof w.value === "object" ? outer(w.value.outer) : typeof w.value === "string" ? dayValue(w.value, asOf) : w.value, a = mine(w.property);
  if (w.op === "is_empty") return a == null || a === "";
  if (w.op === "not_empty") return a != null && a !== "";
  if (a == null || v == null) return false;
  return typeof a === "boolean" ? HOLDS[w.op]?.(String(a), String(v)) ?? false : HOLDS[w.op]?.(a, v) ?? false;
});

/** Every total, average, middle, count or latest a list works out over linked lines: { how, kind, property, xs }, as the thing's own lines give it. */
function workedOut(spec, thing, ont) {
  const out = [], of = known(spec, thing, ont), dayIn = (name) => spec.blocks.find((b) => b.block === "calculation" && b.name === name)?.formula?.days_since?.property ?? null;
  const walk = (x) => {
    if (!x || typeof x !== "object") return;
    for (const [how, y] of Object.entries(x)) {
      if (["avg", "median", "sum", "count", "max", "min"].includes(how) && Array.isArray(y?.path) && y.path.length) {
        const lines = linesAt(spec, thing, ont, y, of), orders = y.per ? [...new Map(lines.flatMap((l) => ont.linked(l.x, y.per)).map((x) => [x._key, { kind: x._kind, x }])).values()] : lines;
        // several lines on one order are that order once, as the count is
        const on = orders.length < lines.length ? orders : lines, day = dayIn(y.property);
        // the fewest days ago is the last of them
        if (on.length) out.push({ how: day ? { max: "min", min: "max" }[how] ?? how : how, kind: on[0].kind, property: day ?? y.property ?? null, xs: on.map((l) => l.x) });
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
  customer: [["places", "sum", "total_usd"], ["places", "sum", "left_usd", (x) => x.open === true], ["places", "count", null], ["places", "last"], ["places", "first"]],
  item: [["line_item", "last"], ["bill_item", "last"], ["line_item", "sum", "amount_usd"]],
  supplier: [["sent", "sum", "amount_usd"], ["sent", "last"]],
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
    const vs = on.map((x) => x[property]), u = how === "count" ? "count" : unit(k, property), all = COMES[how](vs);
    // money is added in whole cents, as the map adds it: a sum of dollars and cents drifts, and $3,898.50 then reads a dollar short
    const figure = figureOf(how === "sum" && u === "$" ? vs.reduce((a, v) => a + Math.round(v * 100), 0) / 100 : all, u, facts, k);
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
    const x = xs.filter((y) => y[DAY[k]]).sort(byDay(k)).at(last ? -1 : 0);
    if (!x || lines.some((l) => l.key === x._key)) return;
    const figure = ownFigure(k, x);
    // a day is said once
    if (!figure && lines.some((l) => !l.how && l.day === x[DAY[k]])) return;
    if (figure || saysDay(x[DAY[k]], facts, ont.asOf)) if (!seen(k, [x], figure)) lines.push({ ...one(k, x, figure), key: x._key });
  };

  // what is on hand is on no line of a file: it is the count, what came in since and what went out, as lib/stock.js adds them up
  if (kind === "stock") return shelf();
  function shelf() {
    const s = stockOf(inputs, { asOf: ont.asOf }), p = s.products.find((x) => x.onHand != null && fold(x.code ?? x.what) === fold(thing.code ?? thing.item)), h = p && onHandNow({ sheet: s.came.sheet, rows: s.rows, asOf: s.asOf, now: s.now, came: s.came.in }).get(p.code);
    const total = h && Number.isInteger(h.onHand) ? figureOf(h.onHand, "units", facts) : null;
    if (!total) return null;
    const upTo = s.now > s.asOf ? s.now : s.asOf, came = (s.came.in.get(p.code) ?? []).filter((x) => x.day > h.countDay && x.day <= upTo && x.qty), went = s.rows.filter((r) => (r.code ?? r.what) === p.code && r.when > h.countDay && r.when <= s.asOf && r.qty);
    // the lines themselves, as this person may see them; a file is named only where every one of them is there
    const place = (raws, k) => { const ns = new Set(raws.map((r) => r?.line)), xs = raws.every(Boolean) ? ont.things(k).filter((t) => ns.has(t._cite?.lines?.[0])) : [], on = xs.length === ns.size ? many(k, xs, "sum", null) : { file: null, of: raws.length }; return { file: on.file, of: raws.length, line: xs.length === 1 && ns.size === 1 ? placeOf(xs[0]).line : null }; };
    const signed = (n) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${Math.abs(n).toLocaleString("en-US")}`, days = (ds) => { const d = [...ds].sort(); return { day: d[0], to: d.length > 1 ? d.at(-1) : null }; };
    const own = h.lines.length === 1 && !h.lines[0].paper && !h.lines[0].src ? h.lines[0].from?.line ?? h.lines[0].line : null, sheet = cite({ file: h.lines[0].from?.file ?? inputs.files?.sheet ?? "your stock count", line: own, of: h.lines.length });
    lines.push({ kind, called: "You counted", day: h.countDay, to: null, who: null, n: h.lines.length, figure: h.counted.toLocaleString("en-US"), file: sheet.file, line: sheet.line, of: h.lines.length, part: true });
    if (came.length) { const billed = came.every((x) => x.bill); lines.push({ kind: billed ? "supplier_bill" : "purchase_order", called: h.received < 0 ? "Went back since" : "Came in since", ...days(came.map((x) => x.day)), who: null, how: came.length > 1 ? "sum" : null, n: came.length, figure: signed(h.received), ...place(came.map((x) => (billed ? x.bill : x.order)), billed ? "supplier_bill" : "purchase_order"), part: true }); }
    // a material goes out in what is made of it: those sales say the made thing, so they are said apart
    for (const [called, rs] of [["Went out since", went.filter((r) => !r.used)], ["Used in what you made", went.filter((r) => r.used)]]) if (rs.length) lines.push({ kind: "order_line", called, ...days(rs.map((r) => r.when)), who: null, how: rs.length > 1 ? "sum" : null, n: rs.length, figure: signed(-rs.reduce((t, r) => t + r.qty, 0)), ...place(rs, "order_line"), part: true });
    if (lines.length === 1) { lines[0].figure = total; delete lines[0].part; }
    else lines.push({ kind, how: "sum", day: h.countDay, to: upTo, who: null, n: null, figure: total, file: null, line: null, of: 0 });
    return { on: { kind, key: thing._key, title: thing._title }, lines, says: row.says };
  }

  /** Invoices with some of what is left on them covered by credits not used yet: what the files say is left, less those credits, is the figure. */
  function lessCredits(some) {
    // a customer's bills for freight or a fee alone are owed too, though they are no orders
    const xs = kind === "customer" ? ont.linked(thing, "places", { back: true }).filter((o) => o.past_due_usd > 0).sort(byDay("order")) : some;
    const add2 = (ys, p) => ys.reduce((a, y) => a + Math.round(y[p] * 100), 0) / 100, due = add2(xs, "past_due_usd"), off = Math.round((add2(xs, "left_usd") - due) * 100) / 100, figure = figureOf(due, "$", facts);
    const spare = off > 0 && figure ? ont.linked(kind === "customer" ? thing : ont.linked(thing, "places")[0] ?? thing, "places", { back: true }).filter((o) => o._is === "credit" && o.open === true && o.left_usd < 0) : [];
    if (!spare.length || !xs.every((x) => x.left_usd === x.total_usd)) return false;
    const its = kind === "order" ? ont.linked(thing, "has_line", { back: true }) : [], keys = new Set(xs.map((x) => x._key));
    for (let i = lines.length - 1; i >= 0; i--) if (keys.has(lines[i].key)) lines.splice(i, 1);
    const each = its.length > 1 && its.length <= OWN_LINES ? its.map((x) => ({ ...one("order_line", x, cents(x.amount_usd)), key: x._key })) : xs.length <= EACH ? xs.map((x) => ({ ...one("order", x, cents(x.left_usd)), key: x._key })) : [many("order", xs, "sum", cents(add2(xs, "left_usd")))], c = many("order", spare, spare.length > 1 ? "sum" : null, `-${cents(off)}`);
    lines.push(...each.map((l) => ({ ...l, part: true })), { ...c, called: "Credits not used yet", line: spare.length === 1 ? placeOf(spare[0]).line : null, part: true }, { kind: "order", how: "sum", day: xs[0].date, to: ont.asOf, who: null, n: null, figure, file: null, line: null, of: 0 });
    return true;
  }

  // the row is itself a line of a file, or a few of them: an order with its lines
  if (kind === "order" && thing.past_due_usd > 0 && thing.past_due_usd < thing.left_usd) lessCredits([thing]);
  if (kind === "order" && !lines.length) { const its = ont.linked(thing, "has_line", { back: true }); if (its.length > 1) add("order_line", its, "sum", "amount_usd", OWN_LINES); }
  if (VALUE[kind] && !lines.length) {
    const figure = ownFigure(kind, thing);
    if (figure) { const x = one(kind, thing, figure); // a price on many lines is on each of them; an order's total is what its lines come to
      lines.push(x.of > 1 ? { ...x, how: kind === "order" ? "sum" : "each", to: thing.to ?? null, n: x.of } : { ...x, key: thing._key }); }
  }
  const work = spec ? workedOut(spec, thing, ont) : [];
  for (const w of work.filter((x) => COMES[x.how])) if (w.property !== "past_due_usd" || !lessCredits([...w.xs].sort(byDay("order")))) add(w.kind, w.xs, w.how, w.property);
  // the most or the least of a figure is one line of a file, the newest that says it
  for (const w of work.filter((x) => ["max", "min"].includes(x.how) && x.property === VALUE[x.kind])) { const v = Math[w.how](...w.xs.map((x) => x[w.property]).filter((n) => typeof n === "number")); edge(w.kind, w.xs.filter((x) => x[w.property] === v), true); }
  for (const w of work.filter((x) => ["max", "min"].includes(x.how) && x.property === DAY[x.kind])) edge(w.kind, w.xs, w.how === "max");
  // an item the sentence says a customer stopped buying: what a year of it came to, less what came back, and the last line of it. Named in words, it
  // is the one item those words and that day are both true of, or none
  if (kind === "customer" && facts.days.length) {
    const by = new Map(), called = itemSaid(joinedRows(inputs).rows), words = ` ${row.says.toLowerCase()} `, year = new Date(Date.parse(ont.asOf) - 365 * 86400000).toISOString().slice(0, 10);
    for (const l of ont.linked(thing, "places").flatMap((x) => ont.linked(x, "has_line"))) if (l.item && l.date) { const k = fold(l.code ?? l.item); by.set(k, [...(by.get(k) ?? []), l]); }
    const its = [...by.values()].map((xs) => xs.sort(byDay("order_line"))).filter((xs) => words.includes(` ${called(xs.at(-1).item).toLowerCase()} `) && saysDay(xs.at(-1).date, facts, ont.asOf));
    if (its.length === 1) {
      const k = fold(its[0][0].code ?? its[0][0].item), back = ont.linked(thing, "places", { back: true }).flatMap((x) => ont.linked(x, "has_line", { back: true })).filter((l) => l.amount_usd < 0 && l.item && fold(l.code ?? l.item) === k);
      add("order_line", [...its[0], ...back].sort(byDay("order_line")).filter((x) => x.date > year), "sum", "amount_usd", 1); edge("order_line", its[0], true); }
  }
  for (const [link, how, property, only] of OWN[kind] ?? []) {
    const l = ont.linksOf(kind).find((x) => x.link === link);
    if (!l) continue;
    // a sum takes in what came off beside the orders, and the bills for a charge alone (lib/orders.js); a count and a day don't
    const xs = ont.linked(thing, link, { back: how === "sum" }).filter((x) => x.credit !== true && (!only || only(x)));
    if (how === "last" || how === "first") edge(l.to, xs, how === "last"); else add(l.to, xs, how, property);
  }
  if (!lines.length || !lines.some((l) => l.figure || l.day)) return null;
  const shown = lines.length > MOST ? lines.filter((l) => !l.part) : lines;
  return { on: { kind, key: thing._key, title: thing._title }, lines: shown.slice(0, MOST).map(({ key: _k, ...l }) => l), says: row.says };
}
