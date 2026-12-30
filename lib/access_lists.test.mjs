// The owner's lists as each role sees them (lib/access_lists.js, lib/staff_today.js; docs/build/ACCESS.md). The proof is
// a twin: the same invented business with every figure a role may not see changed at random. Whatever that role is shown
// of the one it must be shown of the other, to the letter, or a hidden figure decided something on the page. Every kind
// of list is put to it: each recipe, measure, reading and table, and a few thousand tools and queries made up at random.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIST_NEEDS, listFor, saysFigure } from "./access_lists.js";
import { ROLES, seatOf, veil } from "./access.js";
import { fileOf, kindOut, listOut } from "./get_out.js";
import { TABLES } from "./model.js";
import { mapShape, ontologyOf, SHEETS } from "./ontology.js";
import { LIST_READINGS, MEASURES, ownResult, readOwn } from "./own.js";
import { businessScreen } from "./owner_business.js";
import { ownerPage } from "./owner_page.js";
import { staffView } from "./staff_today.js";
import { freshState, rowsOf, todayParts } from "./today_screen.js";
import { RECIPES } from "./tool_recipes.js";

const NOW = new Date("2026-11-30T18:00:00Z");
/** Seeded, so a tool that leaks today leaks on every run. */
const dice = (seed) => { let s = seed; const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.of = (xs) => xs[Math.floor(f() * xs.length)]; f.some = (xs, n) => [...xs].sort(() => f() - 0.5).slice(0, n); return f; };
const day = (n) => new Date(Date.UTC(2026, 10, 27) + n * 86400000).toISOString().slice(0, 10);

const WHO = ["Harlow Machine", "Zeller Tool", "Corbin Pumps", "Ostrow Fab", "Pell Bearings", "Quill Marine", "Tarn Conveyor", "Vesper Hydraulics", "Wick Foundry", "Yarrow Gear"];
const WHAT = [["Steel plate", "SP-2"], ["Hex bolt", "HB-8"], ["Shaft collar", "SC-4"], ["Pump housing", "PH-1"], ["Rubber seal", "RS-9"], ["Rod", "RD-3"]];
const SOLD_BY = ["Corvid Steel", "Merle Supply"];
/** An invented business. costs and prices: how far each line's figure is moved, so a twin differs in those alone. bare: some lines carry no quantity. out: nothing is left of anything. */
function business({ costs = null, prices = null, bare = false, out = false } = {}) {
  const r = dice(7), of = (d) => (d ? 0.3 + d() * 2.7 : 1), c$ = costs && dice(costs), p$ = prices && dice(prices), rows = [], bills = [];
  WHO.forEach((who, w) => { for (let d = -430 + w * 3, n = 0; d <= (w === 3 ? -70 : w === 7 ? -200 : 0); d += 12 + w * 2 + Math.floor(r() * 9), n++) for (const i of new Set([w % 6, Math.floor(r() * 6)])) {
    const [what, code] = WHAT[i], qty = n % 17 === 16 ? -1 : 2 + Math.floor(r() * 20), unitCents = Math.round((900 + i * 1700 + w * 31 + (n > 12 ? 140 : 0)) * of(p$)), cents = Math.round(qty * unitCents), none = bare && i === 1;
    rows.push({ line: rows.length + 2, who, invoice: `${w}-${n}`, when: day(d), what, code, qty: none ? null : qty, unitCents: none ? null : unitCents, cents, due: day(d + 30), paid: n % 5 < 4 && d < -45 ? day(d + 25 + w * 3 + (n > 12 ? 12 : 0)) : null });
  } });
  WHAT.forEach(([what, code], i) => { for (let d = -420 + i, n = 0; d <= 0; d += 23, n++) { const unitCents = Math.round((500 + i * 900) * (d > -80 ? 1.12 : 1) * of(c$)); bills.push({ line: bills.length + 2, supplier: SOLD_BY[i % 2], bill: `B${i}-${n}`, when: day(d), what, code, qty: 60, unitCents, cents: 60 * unitCents }); } });
  const sheet = WHAT.map(([what, code], i) => ({ line: i + 2, code, what, onHand: out ? 0 : 12 + i * 40, counted: day(-6), supplier: SOLD_BY[i % 2], quotedLead: 14 }));
  const pos = WHAT.map(([what, code], i) => ({ line: i + 2, supplier: SOLD_BY[i % 2], po: `P${i}`, what, code, qty: 60, ordered: day(-60 + i), received: i % 3 ? day(-40 + i) : null }));
  const at = (x, d) => Math.round(x * of(d) * 100) / 100;
  const setup = { business: "Marlow Fabrication", steps: { opened_at: "2026-10-01T00:00:00Z" },
    kinds: { machine: { name: "Machine", plural: "Machines", means: "each machine on the floor", keyProp: "name", titleProp: "name", fields: { name: { type: "text", unit: null, means: "its name" }, hours: { type: "number", unit: "hours", means: "hours run" } } } },
    entered: {
      agreed_price: WHO.slice(0, 5).map((account, i) => ({ id: `A-${i}`, account, item: WHAT[i][0], unit_price_usd: at(20 + i, p$), from: day(-300) })),
      quote: WHO.slice(0, 7).map((account, i) => ({ quote: `Q-${i}`, account, date: day(-40 + i * 5), what: `Run ${i}`, item: WHAT[i % 6][0], total_usd: at(900 + i * 77, p$), status: ["open", "won", "open", "lost"][i % 4] })),
      job: WHO.slice(0, 7).map((account, i) => ({ job: `J-${i}`, account, what: `Brackets ${i}`, due: day(-8 + i * 4), price_usd: at(500 + i * 40, p$), status: i % 4 === 3 ? "done" : "open" })),
      material: WHAT.slice(1).map(([what], i) => ({ id: `M-${i}`, made: "Steel plate", item: what, qty_per: 2 + i, unit_cost_usd: at(12 + i, c$) })) } };
  return { rows, bills, sheet, pos, files: { invoices: "sales.csv", bills: "bills.csv", sheet: "count.csv", pos: "orders.csv" }, setup, own: [] };
}
const SEATS = [["sales", {}], ["warehouse", {}], ["warehouse", { sees_costs: true }], ["manager", { sees_prices: false }]]
  .map(([role, sees]) => seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, ...sees }));
const called = (s) => `${s.role}, costs ${s.costs ? "seen" : "hidden"}, prices ${s.prices ? "seen" : "hidden"}`;
const BASE = { false: business(), true: business({ bare: true }) }, ASOF = day(0);
const mapOf = (inputs, seat) => { const ont = veil(ontologyOf(inputs), seat); ont.seat = seat; return ont; };
const said = (list) => (list ? JSON.stringify([list.name, list.said, list.tool, list.result]) : null);
const twins = new Map();
/** The business and its twin, each with its map for this person, in units or with some lines' quantities missing. */
function pair(seat, bare) {
  const k = `${seat.costs}${seat.prices}${seat.role}${bare}`;
  if (!twins.has(k)) twins.set(k, [BASE[bare], business({ costs: seat.costs ? null : 11, prices: seat.prices ? null : 12, bare })].map((inputs) => ({ inputs, ont: mapOf(inputs, seat) })));
  return twins.get(k);
}
/** Is this list the same, open or closed and to the letter, on the business and on its twin? */
function holds(own, seat, bare, why) {
  const [one, other] = pair(seat, bare).map(({ inputs, ont }) => said(listFor(own, inputs, ASOF, { ont, seat, max: 200 })));
  if (other !== one) assert.fail(`${called(seat)}${bare ? ", some lines without a quantity" : ""}: ${why ?? own.name} shows what a hidden figure decides\n${JSON.stringify({ ...own, asked: undefined })}\n${String(one).slice(0, 700)}\n${String(other).slice(0, 700)}`);
  return one != null;
}
const kept = (raw, inputs = BASE.false) => { const r = readOwn({ name: "One list", asked: "ZQX what they typed", ...raw }, { rows: inputs.rows, map: mapShape(inputs.setup) }); return r.own ?? r; };

/** Every recipe, measure, reading and table the product has, each as a list an owner could keep. */
function everyList() {
  const out = [];
  for (const [id, r] of Object.entries(RECIPES)) {
    const base = Object.fromEntries(Object.entries(r.inputs).filter(([, i]) => i.required).map(([k, i]) => [k, i.type === "number" ? 30 : "SP-2"]));
    out.push([`recipe ${id}`, kept({ recipe: id, inputs: base })]);
    if (r.inputs.by) out.push([`recipe ${id} by ${r.inputs.by.choices.at(-1)}`, kept({ recipe: id, inputs: { by: r.inputs.by.choices.at(-1) } })]);
  }
  for (const [id, m] of Object.entries(MEASURES)) for (const [op, value] of [["over", 1], ["under", m.unit === "%" ? -1 : 700]]) out.push([`measure ${id} ${op}`, kept({ measure: id, op, value, ...(m.item || m.takes === "item" || /item/.test(id) ? { item: "SP-2" } : {}) })]);
  for (const id of Object.keys(LIST_READINGS)) out.push([`reading ${id}`, kept({ reading: id })]);
  for (const [table, def] of Object.entries(TABLES)) {
    out.push([`table ${table}`, kept({ query: { table, limit: 200 } })]);
    for (const [f, d] of Object.entries(def.fields)) {
      out.push([`${table} by ${f}`, kept({ query: { table, sort: [{ by: f, dir: "desc" }], limit: 5 } })]);
      out.push([`${table} with ${f}`, kept({ query: { table, where: [{ field: f, op: "not_empty" }], limit: 200 } })]);
      if (d.type === "number") for (const g of Object.keys(def.fields).filter((x) => def.fields[x].type === "text").slice(0, 1)) out.push([`${table} sum ${f}`, kept({ query: { table, group_by: [g], measures: [{ op: "sum", field: f }] }, line: { field: `sum_${f}`, op: "over", value: 1 } })]);
    }
  }
  return out;
}
const LISTS = everyList();
/** Every list that shows what it may not, said together. */
function sweep(lists, seat, bare) {
  let open = 0; const leaks = [];
  for (const [name, own] of lists) try { open += holds(own, seat, bare, name) ? 1 : 0; } catch (e) { if (e.code !== "ERR_ASSERTION") throw e; leaks.push(e.message); }
  assert.equal(leaks.length, 0, `${leaks.length} lists\n${leaks.slice(0, 12).join("\n")}`);
  return open;
}

test("every measure and reading is marked with what its rows say; one nobody marked needs both", () => {
  assert.deepEqual(Object.keys(LIST_NEEDS.measure).sort(), Object.keys(MEASURES).sort());
  assert.deepEqual(Object.keys(LIST_NEEDS.reading).sort(), Object.keys(LIST_READINGS).sort());
});

test("a number typed into a formula, an answer the role may not give and a list held back are not passed on", () => {
  const { inputs, ont } = pair(SEATS[1], false)[0], calc = (unit, name) => kept({ tool: { name: "Shelf", of: "stock", blocks: [{ id: "c", block: "calculation", name, unit, formula: { op: "*", a: { property: "on_hand" }, b: { number: 12.5 } } }, { id: "t", block: "table", show: ["item", name] }, { id: "f", block: "figures", figures: [{ label: "Worth $400", measure: { op: "count" } }, { label: "Items", measure: { op: "count" } }] }] } });
  const shown = (o) => listFor(o, inputs, ASOF, { ont, seat: SEATS[1] })?.tool.blocks.find((b) => b.block === "table").show;
  assert.deepEqual([shown(calc("$", "worth")), shown(calc(null, "worth_it")), shown(calc("units", "cost_of")), shown(calc("units", "boxes"))], [["item"], ["item"], ["item"], ["item", "boxes"]]);
  assert.deepEqual(listFor(calc("units", "boxes"), inputs, ASOF, { ont, seat: SEATS[1] }).tool.blocks.find((b) => b.block === "figures").figures.map((f) => f.label), ["Items"]);
  const fills = kept({ tool: { name: "Kinds", of: "customer", blocks: [{ id: "t", block: "table", show: ["account", "kind", "spend_usd"], fill: ["kind"] }] } });
  const typed = (seat) => { const [p] = pair(seat, false); return listFor(fills, p.inputs, ASOF, { ont: p.ont, seat }).tool.blocks[0].fill; };
  assert.deepEqual([typed(SEATS[0]), typed(SEATS[1]), typed(SEATS[3])], [undefined, undefined, ["kind"]], "only a role that may edit is given boxes to type in");
  const jobs = kept({ tool: { name: "Jobs", of: "job", blocks: [{ id: "t", block: "table", show: ["job", "price_usd"] }, { id: "d", block: "details", show: ["job"], actions: ["finish_job"] }] } });
  const acts = (seat) => { const [p] = pair(seat, false); return listFor(jobs, p.inputs, ASOF, { ont: p.ont, seat }).tool.blocks[1].actions; };
  assert.deepEqual([acts(SEATS[0]), acts(SEATS[1])], [[], ["finish_job"]]);
  assert.equal(listFor({ name: "Broken", asked: "x", measure: "no_such" }, inputs, ASOF, { ont, seat: SEATS[1] }), null);
  assert.equal(listFor({ name: "Junk", asked: "x", query: { table: "orders" }, every: "day", versions: [{ query: 3 }] }, inputs, ASOF, { ont, seat: SEATS[1] }), null, "one stored half written closes, and Today still opens");
});

test("what is level is never settled by a hidden figure: every item out of stock, and two items of one name", () => {
  const seat = SEATS[1], made = [business({ out: true }), business({ out: true, prices: 12, costs: 11 })].map((b) => ({ ...b, sheet: b.sheet.map((l, i) => (i === 4 ? { ...l, what: "Hex bolt" } : l)) }));
  for (const [name, own] of LISTS.filter(([n]) => /stock|low/.test(n))) {
    const [one, other] = made.map((inputs) => said(listFor(own, inputs, ASOF, { ont: mapOf(inputs, seat), seat, max: 3 })));
    assert.equal(one, other, name);
  }
});

test("a list a role may open says what the owner's own says: no file asked for, no name left off", () => {
  const plain = { ...BASE.false, rows: BASE.false.rows.map(({ due, paid, ...r }) => r) }, seat = SEATS[1], ont = mapOf(plain, seat);
  const open = (raw, inputs = plain, map = ont, s = seat) => listFor(kept(raw, inputs), inputs, ASOF, { ont: map, seat: s, max: 200 });
  for (const table of ["orders", "invoice_lines"]) { const l = open({ query: { table } }); assert.equal(l.result.needs, null, table); assert.equal(l.result.total, ownResult(kept({ query: { table } }, plain), plain, ASOF).total, table); }
  // a table stops at 200 rows before its line is drawn: the ones that pass come first, whatever order the owner asked
  const all = (l) => l.result.rows.length, q = { query: { table: "invoice_lines", sort: [{ by: "amount_usd", dir: "desc" }], limit: 200 }, line: { field: "qty", op: "over", value: 18 } };
  assert.equal(all(open(q)), plain.rows.filter((r) => r.qty > 18).length);
  // a name opens its own page on the map they see, as the owner's does
  assert.match(open({ query: { table: "orders" } }).result.rows[0].page, /^#business\?thing=customer&key=/);
  // a recipe's own arithmetic is not a figure somebody typed
  const sales = pair(SEATS[0], false)[0];
  assert.ok(open({ recipe: "ordering_less" }, sales.inputs, sales.ont, SEATS[0]));
});

test("a name that gives a figure away is known by it, however it is written; a count of days, a top 20 or a code is not one", () => {
  for (const s of ["Over $5,000 a month", "Over 5,000 a month", "Acme pays 12.50 each", "USD5000 and up", "Margin under 20", "Pump housing costs 48", "5 grand accounts", "Fifty dollar club", "pays_12_50_each", "Up 3%"]) assert.equal(saysFigure(s), true, s);
  for (const s of ["Late on their usual", "Prices left behind", "Quiet 45 days", "Top 20 customers", "HB-8 watch", "SP-2 buyers", "Cutting fluid, 5 gal", "days_past_30_days", "12-month look"]) assert.equal(saysFigure(s), false, s);
});

test("every recipe, measure, reading and table: what a role is shown never turns on a figure hidden from it", () => {
  const bad = LISTS.filter(([, o]) => o.say).map(([n, o]) => `${n}: ${o.say}`);
  assert.deepEqual(bad, [], "each is a list the product would keep");
  for (const seat of SEATS) for (const bare of seat.prices ? [false] : [false, true]) {
    const open = sweep(LISTS, seat, bare);
    assert.ok(open > 20, `${called(seat)}: ${open} lists open`);
  }
});

/** Every file this person can take out, on the business and on its twin: open or shut the same, and the same to the byte. */
function sameFiles(seat, bare, lists, more = []) {
  // as businessFile makes them, on the map already worked out for this person (lib/access.test.mjs asks through the server)
  const take = ({ inputs, ont }, p, own) => { const out = p.tool ? listOut({ ...inputs, own }, p, { seat, ont }) : kindOut(ont, p.thing, p); return out && !out.say ? Buffer.from(fileOf(out).bytes).toString("latin1") : JSON.stringify(out); };
  const [one, other] = pair(seat, bare); let got = 0;
  for (const [p, own, name] of [...lists.map(([n, o]) => [{ tool: o.name }, [o], n]), ...more.map((p) => [p, [], JSON.stringify(p)])]) {
    const a = take(one, p, own); if (a.startsWith("PK")) got++;
    assert.ok(a === take(other, p, own), `${called(seat)}${bare ? ", some lines without a quantity" : ""}: the file of ${name} shows what a hidden figure decides`);
  }
  return got;
}

test("every file a role can take out is the same on the twin: every list, every kind and the sheet that fills it in", () => {
  const kinds = Object.keys(ontologyOf(BASE.false).kinds);
  for (const seat of SEATS) for (const bare of seat.prices ? [false] : [false, true]) {
    const got = sameFiles(seat, bare, LISTS, kinds.flatMap((thing) => [{ thing }, ...(SHEETS[thing] ? [{ thing, sheet: {} }] : [])]));
    assert.ok(got > 25, `${called(seat)}: ${got} files`);
  }
});

/** A tool made up at random from the map: any kind, conditions, calculations through any path of links, charts and a table. */
function madeUp(r, shape) {
  const kind = r.of(Object.keys(shape.kinds)), calcs = [], all = (k) => ({ ...shape.propertiesOf(k), ...Object.fromEntries(calcs.filter((c) => c.of === k).map((c) => [c.name, { type: "number", unit: c.unit }])) });
  const prop = (k, type = null) => r.of(Object.entries(all(k)).filter(([, f]) => !type || f.type === type).map(([p]) => p));
  const cond = (k) => { const p = prop(k), t = all(k)[p].type; return { property: p, ...r.of([{ op: "not_empty" }, { op: "is_empty" }, t === "number" ? { op: r.of([">", "<"]), value: r.of([0, 5, 30, 500, 4000]) } : t === "date" ? { op: r.of([">", "<"]), value: r.of(["90 days ago", "today", "in 14 days"]) } : t === "text" ? { op: "contains", value: r.of(["a", "o", "steel"]) } : { op: "=", value: true }]) }; };
  const linked = (k) => { let at = k; const path = []; do { const l = r.of(shape.linksOf(at)); if (!l) break; path.push(l.link); at = l.to; } while (path.length < 2 && r() < 0.4); if (!path.length) return { number: 1 }; const op = r.of(["count", "sum", "avg", "max", "min", "first"]), p = prop(at, op === "first" ? null : "number");
    return { [op]: { path, ...(op === "count" ? {} : { property: p }), ...(r() < 0.3 ? { where: [cond(at)] } : {}) } }; };
  const operand = (k, deep = 0) => { const x = r(); return x < 0.35 && prop(k, "number") ? { property: prop(k, "number") } : x < 0.45 && prop(k, "date") ? { days_since: { property: prop(k, "date") } } : x < 0.55 ? { number: 12.5 } : x < 0.8 || deep ? linked(k) : { op: r.of(["+", "-", "*", "/", "pct"]), a: operand(k, 1), b: operand(k, 1) }; };
  for (let i = 0, n = Math.floor(r() * 4); i < n; i++) { const of = r() < 0.75 ? kind : r.of(Object.keys(shape.kinds)), by = prop(of, "number"); calcs.push({ id: `c${i}`, block: "calculation", of, name: `calc_${"abcd"[i]}`, unit: r.of([null, "days", "units", "$", "%"]), ...(r() < 0.25 && by ? { rank: { by, dir: r.of(["asc", "desc"]) } } : { formula: operand(of) }) }); }
  const m = () => { const p = prop(kind, "number"); return p && r() < 0.6 ? { op: r.of(["sum", "avg", "min", "max"]), property: p } : { op: "count" }; };
  const show = () => r.some(Object.keys(all(kind)), 1 + Math.floor(r() * 5)), word = prop(kind, "text");
  const blocks = [...calcs, { id: "tb", block: "table", show: show(), sort: r() < 0.6 ? [{ by: prop(kind), dir: r.of(["asc", "desc"]) }] : [], limit: r.of([3, 5, 50]) }, { id: "fg", block: "figures", figures: [{ label: "One figure", measure: m(), ...(r() < 0.4 ? { where: [cond(kind)] } : {}) }] }, { id: "dt", block: "details", show: show(), actions: [] },
    ...(word ? [{ id: "pi", block: "pie", by: word, measure: m() }, { id: "pv", block: "pivot", rows: [word], measures: [m()] }] : []), { id: "ba", block: "bar", x: prop(kind), measure: m() }];
  return { name: "Made up", of: kind, where: Array.from({ length: Math.floor(r() * 2.4) }, () => cond(kind)), filters: r() < 0.3 ? [prop(kind)] : [], blocks };
}

test("hundreds of tools made up at random, on their own screen too: none turns on a figure hidden from the role", () => {
  const r = dice(20261222), shape = mapShape(BASE.false.setup), tools = [];
  while (tools.length < 700) { const own = kept({ tool: madeUp(r, shape) }); if (!own.say) tools.push([`tool ${tools.length}`, own]); }
  for (const seat of SEATS) for (const bare of seat.prices ? [false] : [false, true]) {
    const open = sweep(tools, seat, bare);
    assert.ok(open > 60, `${called(seat)}: ${open} of 700 open`);
    const screens = pair(seat, bare).map(({ inputs }) => tools.slice(0, 120).map(([, own]) => businessScreen({ ...inputs, own: [own] }, { tool: own.name }, { seat })));
    screens[0].forEach((html, i) => { assert.equal(html, screens[1][i], `${called(seat)}: the screen of ${tools[i][0]}`); assert.doesNotMatch(html, /ZQX/); });
    sameFiles(seat, bare, tools.slice(0, 120));
  }
});

test("every list's build screen, with its rows followed back, is the same on the twin and never names a file they may not see", () => {
  let followed = 0;
  for (const seat of SEATS) for (const bare of seat.prices ? [false] : [false, true]) for (const [name, own] of LISTS) {
    const at = `${called(seat)}${bare ? ", some lines without a quantity" : ""}: the build screen of ${name}`, open = pair(seat, bare).map(({ inputs }) => (row) => businessScreen({ ...inputs, own: [own] }, { build: own.name, row }, { seat }));
    const first = open[0](null), rows = [null, ...[...first.matchAll(/&amp;row=([^"]+)"/g)].map((m) => new URLSearchParams(`row=${m[1]}`).get("row")).slice(0, 1)];
    for (const row of rows) {
      const [one, other] = open.map((f) => f(row));
      assert.equal(one, other, at);
      assert.doesNotMatch(one, /ZQX|data-own-keep|data-own-drop|data-gap/, at);
      if (!seat.costs) assert.doesNotMatch(one, /bills\.csv|orders\.csv|count\.csv/, at);
      if (!seat.prices) assert.doesNotMatch(one, /sales\.csv/, at);
      if (!seat.costs && !seat.prices) assert.doesNotMatch(one, /\$\d/, at);
      followed += /data-trace/.test(one);
    }
  }
  assert.ok(followed > 50, `${followed} rows were followed back`);
});

test("staff's Today and every screen of the map are the same on the twin", () => {
  for (const seat of SEATS) for (const bare of seat.prices ? [false] : [false, true]) {
    const pages = pair(seat, bare).map(({ inputs, ont }) => {
      const own = LISTS.map(([n, o]) => ({ ...o, name: n.replace(/_/g, " ") })), view = staffView({ owner: { name: "Ola", business: "Marlow" }, seat }, { ...inputs, own }, NOW);
      const kinds = Object.keys(ont.kinds);
      // every folder of their Today as it is drawn, with the working pane of its first rows, and all that is sent for it
      const st = (folder, open = null) => ({ ...freshState(), folder, open, been: true }), folders = ["open", "waiting", "handled", "card:work", "card:later", ...view.lists.map((l) => `list:${l.name}`)];
      const drawn = (f) => { const rows = rowsOf(view, st(f)).slice(0, 4).map((x) => x.id), part = (id) => todayParts(view, st(f, id), { cards: {}, names: {}, files: "" }); return (part(null).middle ?? "") + rows.map((id) => part(id).right).join(""); };
      return [ownerPage(view, {}) + folders.filter((f) => !f.startsWith("card:")).map(drawn).join(""), JSON.stringify(view), ...[{}, { q: "steel" }, ...kinds.map((thing) => ({ thing })), ...kinds.flatMap((thing) => ont.things(thing).slice(0, 2).map((x) => ({ thing, key: x._key })))].map((p) => businessScreen(inputs, p, { seat })
        // how wide a trend's next-4-weeks range is comes from every item together (lib/trend.js), dollars among them where a
        // line carries no quantity: it moves by a unit, and says no item's or customer's figure
        .replace(/<section class="ws-card ob-tr">[\s\S]*?<\/section>/g, bare ? "" : "$&"))];
    });
    pages[0].forEach((html, i) => { const at = [...html].findIndex((c, j) => c !== pages[1][i][j]); assert.ok(html === pages[1][i], `${called(seat)}${bare ? ", some lines without a quantity" : ""}, page ${i}: "${html.slice(at - 200, at + 80)}" against "${pages[1][i].slice(at - 30, at + 80)}"`); });
    assert.match(pages[0][0], /Your lists/);
    assert.doesNotMatch(pages[0][0], /ZQX/);
  }
});

test("staff's own Today: the office sees who owes past their usual, the warehouse what has not come, sales who to call, each without what is hidden", () => {
  const iso = (n) => new Date(Date.UTC(2026, 0, 5 + n)).toISOString().slice(0, 10);
  const rows = ["Harlow", "Marl", "Zeller"].flatMap((who, c) => Array.from({ length: 24 }, (_, i) => ({ line: c * 40 + i + 2, who, invoice: `${c}${i}`, when: iso(i * 7), due: iso(i * 7 + 30), what: "Hex bolt", qty: 1, unitCents: 43210, cents: 43210, ...(who === "Harlow" && i > 8 ? {} : { paid: iso(i * 7 + 5) }) }))).filter((r) => r.who !== "Zeller" || r.when < iso(110));
  const pos = Array.from({ length: 20 }, (_, i) => ({ line: i + 2, po: `P${i}`, supplier: "NORDEN", what: "Hex bolt", code: null, qty: 5, ordered: iso(i * 7), received: i === 12 ? null : iso(i * 7 + 6) }));
  const day = (role) => staffView({ owner: { name: "Ola", business: "Marlow" }, seat: seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices }) }, { rows, bills: [], pos, setup: {} }, new Date("2026-06-20T15:00:00Z"));
  const office = day("office"), sales = day("sales"), warehouse = day("warehouse");
  const of = (v, kind) => v.gaps.filter((g) => g.kind === kind);
  assert.equal(of(office, "unpaid")[0].on.title, "Harlow");
  assert.ok(of(office, "unpaid")[0].worth > 0); assert.match(of(office, "unpaid")[0].says, /^\d+ invoices past due, the oldest by \d+ days\./);
  assert.match(of(warehouse, "not_arrived")[0].title, /^P12 from Norden/i);
  assert.deepEqual([of(warehouse, "unpaid"), of(warehouse, "quiet"), of(sales, "unpaid"), of(office, "quiet")], [[], [], [], []]);
  assert.doesNotMatch(JSON.stringify(warehouse), /\$/);
  assert.ok(of(sales, "quiet").every((g) => !/\$/.test(g.says)));
});
