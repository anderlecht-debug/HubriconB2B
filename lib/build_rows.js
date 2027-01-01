/**
 * One piece of the owner's software as it works: its rows as a table with a picture in it (docs/build/BUILD.md, "Working on it"). A row's name first
 * with who it is with under it, up to four figures in plain words, a bar on the one that matters, and what each line an
 * owner can move is held against, so the rows go and come while the thumb moves and the server says the same after it.
 *
 *   tableRows(own, { inputs, asOf, ont, knobs, max })  -> { columns: [{ by, label, unit, type, bar }], rows: [{ on, who, sub, kind, href, cells, k, in }],
 *                                                          total, whole, needs, held, worked }
 *        k: { [knob id]: the row's own value }; in: whether it is on the list as it is set now
 *        worked: how the figures their AI made up are worked out, one line for the list (lib/worked_out.js)
 *        whole: every row the lines can bring back is here, so a page may move them by itself
 *   passes(value, op, line)   the one comparison, the same in the page (assets/build.js imports it)
 *
 * Pure: no clock, no storage, no network.
 */
import { turned, columnsOf, labelOf, tableOf } from "./knobs.js";
import { nameSaid } from "./notes.js";
import { HELD, MEASURES, ownResult } from "./own.js";
import { TooMuch, runTool } from "./tool.js";
import { passes } from "./build_stage.js";
import { aiColumn } from "./worked_out.js";

export { passes };
/** The most rows a page is sent: past it a line moved is worked out on the server alone. */
export const MOST = 150;
const COLS = 4;
/** What a row is called by, and what goes under it, by the kind of thing it is. */
const CALLED = { customer: ["account"], item: ["item", "supplier"], stock: ["item"], order: ["account", "order"], price: ["account", "item"], purchase_order: ["item", "supplier", "po"], supplier_bill: ["supplier", "item", "bill"], quote: ["account", "quote"], order_line: ["account", "item"], job: ["account", "job"], supplier: ["supplier"], payment: ["account"] };
/** Lists that are news to act on draw their bar in the colour of a warning; a report in the plain one. */
const PLAIN = new Set(["biggest", "opened", "quotes", "month_by_month", "never_bought"]);

/** The lines a page can move by itself, each as loose as it goes. */
const loosened = (knobs) => Object.fromEntries(knobs.filter((k) => k.kind === "slide" && k.on && k.id !== "value" && k.id !== "line").map((k) => [k.id, k.on.op.startsWith("<") && !k.id.startsWith("pct") ? k.max : k.min]));

export function tableRows(own, { inputs, asOf, ont, knobs = [], max = MOST }) {
  const none = { columns: [], rows: [], total: 0, whole: true, needs: null };
  const now = ownResult(own, inputs, asOf, { files: true, max, whole: Boolean(own.query) });
  if (now.needs) return { ...none, needs: now.needs };
  const t = tableOf(own, inputs);
  if (!t) return plainRows(own, now, inputs, knobs, ont);
  try {
    const slides = knobs.filter((k) => k.kind === "slide" && k.on), wide = slides.length ? turned(own, loosened(knobs), { inputs }) : { own };
    let at = wide.say ? t : tableOf(wide.own, inputs) ?? t, r = null;
    const columns = pick(own, t, inputs, slides), names = CALLED[t.tool.of] ?? [];
    const run = (x, limit) => runTool({ ...x.tool, filters: [], blocks: [...x.tool.blocks.filter((b) => b.block === "calculation"), { ...x.table, fill: undefined, show: [...new Set([...x.table.show, ...slides.map((s) => s.on.by)])], limit }] }, ont).blocks.at(-1);
    r = run(at, max);
    let whole = r.total <= max;
    if (!whole) { at = t; r = run(at, max); }
    const place = new Map(r.columns.map((c, i) => [c.property, i])), get = (x, p) => (place.has(p) ? x.values[place.get(p)] : null);
    let rows = r.rows.map((x) => {
      const said = names.filter((p) => place.has(p)).map((p) => (["account", "supplier"].includes(p) && get(x, p) ? nameSaid(get(x, p)) : get(x, p))).filter((v) => v != null && v !== ""), k = Object.fromEntries(slides.map((s) => [s.id, get(x, s.on.by)]));
      return { on: { kind: t.tool.of, key: x.key }, kind: t.tool.of === "stock" ? "item" : t.tool.of, who: String(said[0] ?? x.title), sub: said.slice(1).map((v, i) => (names[names.indexOf("bill")] && i === said.length - 2 && t.tool.of === "supplier_bill" ? `Bill ${v}` : v)).join(" · "), cells: columns.map((c) => get(x, c.by)), k,
        in: slides.every((s) => passes(k[s.id], s.on.op, lineOf(s), s.id)) };
    });
    // a bill in the books twice is one row, not the same row again for each time
    if (own.recipe === "billed_twice") rows = rows.filter((x, i) => rows.findIndex((y) => y.who === x.who && y.sub === x.sub && y.cells.join("|") === x.cells.join("|")) === i);
    return { columns: columns.map((c) => ({ ...c, label: aiColumn(t.tool, c.by, c.label) })), rows, total: whole ? rows.filter((x) => x.in).length : now.total, whole, needs: null, ...(now.worked ? { worked: now.worked } : {}) };
  } catch (e) { if (e instanceof TooMuch) return { ...none, held: HELD }; throw e; }
}
/** Where a slider's line is on the column itself: a fall is said as a number and kept as a minus. */
export const lineOf = (k) => (k.flip ? -k.value : k.value);

function pick(own, t, inputs, slides) {
  const names = new Set(CALLED[t.tool.of] ?? []), all = columnsOf(own, inputs).filter((c) => !names.has(c.by)), must = new Set([t.table.sort[0]?.by, ...slides.map((s) => s.on.by)]);
  const some = [...all.filter((c) => must.has(c.by)), ...all.filter((c) => !must.has(c.by))].slice(0, COLS), shown = all.filter((c) => some.includes(c));
  const bar = shown.find((c) => slides[0]?.on.by === c.by && c.type === "number") ?? shown.find((c) => c.by === t.table.sort[0]?.by && c.type === "number") ?? shown.find((c) => c.unit === "%");
  return shown.map((c) => ({ ...c, ...(c === bar ? { bar: PLAIN.has(own.recipe) ? "plain" : "warn" } : {}) }));
}
/** A measure, a reading, a query or a grid: the name, what each says of itself, and the figure its line is on. */
const NAMED = new Set(["account", "supplier", "item", "code", "order", "po", "bill"]), QUERY_ROW = { orders: "order" };
function plainRows(own, r, inputs, knobs, ont) {
  // a row that is one of their customers, items or suppliers by name opens it, as a row of any other list does
  const kinds = own.measure ? [MEASURES[own.measure].of === "item" ? "item" : "customer"] : ["customer", "item", "supplier"], keys = new Map();
  if (r.rows.some((x) => !(x.on ?? x.at))) for (const kind of kinds) for (const t of ont.things(kind)) { const n = String(t._title).trim().toLowerCase(); if (!keys.has(n)) keys.set(n, { kind, key: t._key }); }
  const onOf = (x) => x.on ?? x.at ?? keys.get(String(x.who).trim().toLowerCase()) ?? null;
  // a question put to one of their tables has columns of its own: each under its name, the ones it is held to first
  if (own.query && r.rows[0]?.cells) {
    const kind = QUERY_ROW[own.query.table], named = r.columns.filter((c) => NAMED.has(c.property)), held = new Set((own.query.where ?? []).filter((w) => typeof w.value === "number").map((w) => w.field));
    const rest = r.columns.map((c, i) => ({ c, i })).filter(({ c }) => !NAMED.has(c.property) && c.type !== "yes/no").sort((a, z) => held.has(z.c.property) - held.has(a.c.property)).slice(0, COLS), bar = rest.find(({ c }) => held.has(c.property));
    const of = (x, p) => { const i = r.columns.findIndex((c) => c.property === p); return i < 0 ? null : x.cells[i]; };
    return { columns: rest.map((x) => ({ by: x.c.property, label: labelOf(x.c.property), unit: x.c.unit, type: x.c.type, ...(x === bar ? { bar: "warn" } : {}) })),
      rows: r.rows.slice(0, MOST).map((x) => { const on = kind === "order" && of(x, "account") && of(x, "order") ? { kind, key: `${String(of(x, "account")).toLowerCase()}|${String(of(x, "order")).toLowerCase()}` } : null, open = on && ont.get(on.kind, on.key) ? on : onOf(x);
        return { on: open, kind: open?.kind ?? "list", who: x.who, sub: named.filter((c) => String(of(x, c.property) ?? "") && nameSaid(of(x, c.property)) !== x.who && of(x, c.property) !== x.who).map((c) => of(x, c.property)).join(" · "), cells: rest.map(({ i }) => x.cells[i]), k: {}, in: true }; }), total: r.total, whole: false, needs: null };
  }
  const line = knobs.find((k) => k.id === "value" || k.id === "line"), unit = line?.unit ?? null;
  const figure = line && r.rows.some((x) => typeof x.value === "number");
  return { columns: [{ by: "says", label: "What it says", unit: null, type: "words" }, ...(figure ? [{ by: "value", label: own.line ? labelOf(own.line.field) : unit === "days" ? "Days" : "Now", unit, type: "number", bar: "warn" }] : [])],
    rows: r.rows.map((x) => ({ on: onOf(x), kind: onOf(x)?.kind ?? "list", who: x.who, sub: "", cells: [x.says, ...(figure ? [x.value] : [])], k: {}, in: true })), total: r.total, whole: false, needs: null, ...(r.worked ? { worked: r.worked } : {}) };
}
