// lib/tool.js on small invented rows counted by hand: a tool's spec checked against the ontology, one set driving every
// block, the filter rail, calculations that walk links, and a maker's job profit after materials. Every customer, item
// and supplier here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "./ontology.js";
import { aboutSaid, checkTool, listOf, runTool, toolSaid } from "./tool.js";

const row = (line, who, when, what, code, cents, invoice, extra = {}) => ({ line, who, when, what, code, qty: 1, unitCents: cents, cents, invoice, ...extra });
const ROWS = [
  row(2, "Ann's Diner", "2026-11-02", "Oak table", "TBL", 90000, "1001", { due: "2026-12-02", paid: "2026-11-20" }),
  row(3, "Ann's Diner", "2026-11-16", "Oak chair", "CHR", 20000, "1002", { due: "2026-12-16" }),
  row(4, "Bo's Grill", "2026-11-09", "Oak table", "TBL", 95000, "1003", { due: "2026-12-09" }),
  row(5, "Cy's Cafe", "2026-11-30", "Oak chair", "CHR", 21000, "1004", { due: "2026-12-30" }),
];
const BILLS = [
  { line: 2, when: "2026-10-20", supplier: "North Timber", what: "Oak board", code: "OAK", qty: 40, unitCents: 1500, cents: 60000 },
  { line: 3, when: "2026-10-21", supplier: "Bolt & Co", what: "Steel screws", code: "SCR", qty: 1000, unitCents: 5, cents: 5000 },
];
const ENTERED = {
  job: [
    { job: "J1", account: "Bo's Grill", item: "Oak table", qty: 2, price_usd: 1900, due: "2026-12-05", status: "open" },
    { job: "J2", account: "Ann's Diner", item: "Oak chair", qty: 4, price_usd: 800, due: "2026-12-03", status: "open" },
  ],
  material: [
    { id: "M1", made: "Oak table", item: "Oak board", qty_per: 10 },
    { id: "M2", made: "Oak table", item: "Steel screws", qty_per: 40 },
    { id: "M3", made: "Oak chair", item: "Oak board", qty_per: 3 },
    { id: "M4", made: "Oak chair", item: "Glue", qty_per: 1, unit_cost_usd: 2 },
  ],
};
const IN = { rows: ROWS, bills: BILLS, files: { invoices: "invented.csv" }, setup: { entered: ENTERED } };
const ok = (spec) => { const c = checkTool(spec); assert.ok(c.tool, c.say); return c.tool; };

// the screen of the guide's Workshop: charts on top, a table, a details panel with buttons, filters down the right
const INBOX = {
  name: "Open invoices", words: "Which invoices are still open and who owes me?", of: "order",
  filters: ["account", "open", "total_usd"],
  blocks: [
    { id: "money", block: "figures", figures: [{ label: "Open", measure: { op: "sum", property: "total_usd" }, where: [{ property: "open", op: "=", value: true }] }, { label: "Invoices", measure: { op: "count" } }] },
    { id: "split", block: "pie", by: "open" },
    { id: "weeks", block: "bar", x: "date", by: "open", measure: { op: "sum", property: "total_usd" } },
    { id: "all", block: "table", show: ["account", "date", "total_usd", "open", "due"], sort: [{ by: "total_usd", dir: "desc" }] },
    { id: "one", block: "details", show: ["order", "account", "total_usd", "due"], actions: ["add_note"] },
  ],
};

test("one set drives every block, so the figures, the pie, the bars and the table agree", () => {
  const r = runTool(ok(INBOX), ontologyOf(IN));
  const [figs, pie, bars, table, details] = r.blocks;
  assert.equal(r.count, 4);
  assert.deepEqual(figs.figures, [{ label: "Open", value: 1360, unit: "$" }, { label: "Invoices", value: 4, unit: "count" }]);
  assert.deepEqual(pie.slices, [{ value: "Yes", n: 3, pct: 75 }, { value: "No", n: 1, pct: 25 }]);
  assert.deepEqual(bars.segments, ["No", "Yes"]);
  assert.deepEqual(bars.bars, [{ at: "2026-11-02", values: [900, 0] }, { at: "2026-11-09", values: [0, 950] }, { at: "2026-11-16", values: [0, 200] }, { at: "2026-11-30", values: [0, 210] }]);
  assert.deepEqual(table.rows.map((x) => x.values[0]), ["Bo's Grill", "Ann's Diner", "Cy's Cafe", "Ann's Diner"]);
  assert.equal(details.key, "bo's grill|1003", "the details panel shows the table's first thing until one is chosen");
  assert.deepEqual(details.actions, [{ action: "add_note", means: "Keep a note on this, for you and Hubris.", writes: "hubricon", refused: null }]);
});

test("the filter rail narrows every block at once; its choices are counted before it", () => {
  const tool = ok(INBOX), o = ontologyOf(IN);
  const r = runTool(tool, o, { filter: { account: "ann's diner" }, selected: "1002" });
  assert.equal(r.count, 2);
  assert.deepEqual(r.blocks[0].figures.map((f) => f.value), [200, 2]);
  assert.deepEqual(r.blocks[1].slices.map((s) => [s.value, s.n]), [["No", 1], ["Yes", 1]]);
  assert.equal(r.blocks[4].title, "1002");
  assert.deepEqual(r.rail[0].choices, [{ value: "Ann's Diner", n: 2 }, { value: "Bo's Grill", n: 1 }, { value: "Cy's Cafe", n: 1 }]);
  assert.deepEqual(r.rail[2], { property: "total_usd", type: "number", min: 200, max: 950, chosen: null });
  assert.equal(runTool(tool, o, { filter: { total_usd: { min: 500 } } }).count, 2);
  assert.equal(runTool(tool, o, { filter: { sql: "1=1" } }).count, 4, "a filter the tool does not offer is ignored");
});

test("a maker's job profit after materials: calculations walk the links, a material's cost from the bills or as entered", () => {
  const tool = ok({
    name: "Job profit", words: "What does each job make after materials?", of: "job",
    blocks: [
      { id: "mat_cost", block: "calculation", of: "material", name: "cost_usd", unit: "$", formula: { op: "*", a: { property: "qty_per" }, b: { op: "or", a: { property: "unit_cost_usd" }, b: { first: { path: ["material_item"], property: "last_cost_usd" } } } } },
      { id: "item_cost", block: "calculation", of: "item", name: "materials_usd", unit: "$", formula: { sum: { path: ["made_of"], property: "cost_usd" } } },
      { id: "job_cost", block: "calculation", name: "materials_usd", unit: "$", formula: { op: "*", a: { property: "qty" }, b: { first: { path: ["makes"], property: "materials_usd" } } } },
      { id: "profit", block: "calculation", name: "profit_usd", unit: "$", formula: { op: "-", a: { property: "price_usd" }, b: { property: "materials_usd" } } },
      { id: "list", block: "table", show: ["account", "item", "price_usd", "materials_usd", "profit_usd"], sort: [{ by: "profit_usd" }] },
      { id: "when", block: "schedule", date: "due", days_ahead: 14 },
      { id: "add", block: "form", action: "finish_job" },
    ],
  });
  const o = ontologyOf(IN);
  const r = runTool(tool, o);
  const list = r.blocks.find((b) => b.id === "list");
  // a chair: 3 boards at $15 and glue at $2 = $47; four chairs $188 against $800. A table: 10 boards and 40 screws at
  // $0.05 = $152; two tables $304 against $1,900. Oak chair and Oak table are invoice items, so a job reaches them.
  assert.deepEqual(list.rows.map((x) => x.values), [["Ann's Diner", "Oak chair", 800, 188, 612], ["Bo's Grill", "Oak table", 1900, 304, 1596]]);
  assert.deepEqual(r.blocks.find((b) => b.id === "when").days.map((d) => d.day), ["2026-12-03", "2026-12-05"]);
  assert.equal(r.blocks.find((b) => b.id === "add").inputs[0].input, "done");
  assert.deepEqual(toolSaid(tool).slice(0, 3), ["Built on your jobs.", "Works out cost for each material.", "Works out materials for each item, from what it is made of."]);
});

test("checkTool refuses anything the ontology does not have, in words the builder can act on", () => {
  const base = { name: "T", of: "order", blocks: [{ id: "t", block: "table", show: ["account"] }] };
  assert.ok(checkTool(base).tool);
  const bad = (patch, re) => assert.match(checkTool({ ...base, ...patch }).say ?? "", re);
  bad({ of: "rocket" }, /not a kind of thing/);
  bad({ blocks: [{ id: "t", block: "table", show: ["colour"] }] }, /an order has no "colour"/);
  bad({ blocks: [{ id: "t", block: "script", code: "fetch()" }] }, /block is one of/);
  bad({ blocks: [{ id: "p", block: "pie", by: "total_usd" }] }, /is not a word/);
  bad({ blocks: [{ id: "c", block: "calculation", name: "x", formula: { sum: { path: ["sent"], property: "amount_usd" } } }] }, /from a order the links are|from an order|the links are/);
  bad({ blocks: [{ id: "d", block: "details", actions: ["draft_order"] }] }, /on a order the actions are|the actions are/);
  bad({ blocks: [{ id: "c", block: "calculation", name: "account", formula: { number: 1 } }] }, /new property name/);
  bad({ filters: ["nothing"] }, /has no "nothing"/);
  bad({ blocks: [{ id: "t", block: "table", show: ["account"] }, { id: "t", block: "pie", by: "account" }] }, /new short name/);
  bad({ name: "x".repeat(10), blocks: Array.from({ length: 17 }, (_, i) => ({ id: `t${i}`, block: "table", show: ["account"] })) }, /1 to 16 blocks/);
  bad({ words: "w".repeat(9000) }, /at most 8192 characters/);
});

test("on Henderson's made-up files the inbox tool runs on 1,750 orders well under a second", async () => {
  const { PREFIX, build } = await import("../scripts/fixtures/henderson/make.mjs");
  const { importInvoices } = await import("./importer.js");
  const { files } = build();
  const o = ontologyOf({ rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows });
  const t0 = performance.now();
  const r = runTool(ok(INBOX), o);
  assert.ok(performance.now() - t0 < 1000);
  assert.equal(r.count, 1750);
  assert.equal(r.blocks[3].rows.length, 20);
});

test("the screen: charts, the table with the chosen thing's panel, the filter rail; owner text escaped, no dashes", async () => {
  const { toolScreen } = await import("./tool_page.js");
  const o = ontologyOf({ ...IN, rows: [...ROWS, row(6, "<script>x</script>", "2026-11-30", "Oak chair", "CHR", 100, "1005")] });
  const html = toolScreen(runTool(ok({ ...INBOX, words: "who owes me <b>now</b>" }), o, { selected: "1002" }), { href: (p) => `#${new URLSearchParams(p)}` });
  for (const part of ["ws-figures", "ws-pie", "ws-bar", "ws-table", "ws-details", "ws-rail", 'data-action="add_note"', 'aria-selected="true"']) assert.ok(html.includes(part), part);
  assert.ok(!html.includes("<script>") && html.includes("&lt;script&gt;"), "names from files are escaped");
  assert.ok(html.includes("who owes me &lt;b&gt;now&lt;/b&gt;"));
  assert.doesNotMatch(html, /[\u2013\u2014]/, "no en or em dash");
  assert.doesNotMatch(html, /\brecords?\b/i);
  assert.match(html, /<title>Week of Nov 2, 2026, No: \$900<\/title>/, "every bar says its number on hover");
});

test("a tool names no result for a month's count: that count is gone (2026-12-21)", () => {
  const base = { name: "T", of: "order", blocks: [{ id: "t", block: "table", show: ["account"] }] };
  assert.equal(checkTool({ ...base, brings: "cash_sooner" }).tool.brings, undefined);
});

test("the language a builder needs: days counted back, totals over linked things with conditions, the starting thing's own values, days since, rank", () => {
  const o = ontologyOf(IN); // the files' last day is 2026-11-30
  const P = (property, op, value) => ({ property, op, value });
  const t = ok({ name: "Language", of: "customer", where: [P("last_order", ">=", "21 days ago")], blocks: [
    { id: "a", block: "calculation", name: "tables_bought", formula: { count: { path: ["places", "has_line"], where: [P("code", "=", "TBL")] } } },
    { id: "b", block: "calculation", name: "recent_usd", formula: { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", "20 days ago")] } } },
    { id: "c", block: "calculation", name: "days_since_table", formula: { days_since: { max: { path: ["places", "has_line"], property: "date", where: [P("code", "=", "TBL")] } } } },
    { id: "d", block: "calculation", name: "orders_on_last_day", formula: { count: { path: ["places"], where: [P("date", "=", { outer: "last_order" })] } } },
    { id: "e", block: "calculation", name: "rank", rank: { by: "spend_usd" } },
    { id: "rows", block: "table", show: ["account", "tables_bought", "recent_usd", "days_since_table", "orders_on_last_day", "rank"], sort: [{ by: "rank", dir: "asc" }] },
  ] });
  const rows = Object.fromEntries(runTool(t, o).blocks.at(-1).rows.map((r) => [r.title, r.values.slice(1)]));
  // Ann last ordered Nov 16 (14 days back) and Cy Nov 30; Bo's Nov 9 is 21 days back, on the line
  assert.deepEqual(rows, {
    "Ann's Diner": [1, 200, 28, 1, 1],
    "Bo's Grill": [1, null, 21, 1, 2],
    "Cy's Cafe": [0, 210, null, 1, 3],
  });
  assert.match(checkTool({ name: "x", of: "customer", blocks: [{ id: "a", block: "calculation", name: "n", formula: { count: { path: ["places"], where: [P("date", "=", { outer: "nothing" })] } } }] }).say, /has no "nothing"/);
  assert.match(toolSaid(t).join(" "), /last order on or after 21 days ago\. .*Numbers each customer by spend, 1 the most/);
});

test("a list about days still to come says so: never the days gone by", () => {
  const said = (value, op = "<=") => aboutSaid({ name: "x", of: "job", where: [{ property: "due", op, value }], blocks: [], filters: [] });
  assert.match(said("in 14 days"), /with due past or in the next 14 days/);
  assert.doesNotMatch(said("in 14 days") + said("today") + said("today", ">="), /ago|NaN|in the last/);
  assert.match(said("14 days ago"), /due more than 14 days ago/);
});

test("a list's rows on Today are its table's, though a grid stands before it", () => {
  const table = { id: "t", block: "table", show: ["account"], limit: 5 }, grid = { id: "g", block: "pivot", rows: ["kind"], measures: [{ op: "count" }] };
  assert.equal(listOf({ of: "customer", where: [], blocks: [grid, table] }).block, table);
  assert.equal(listOf({ of: "customer", where: [], blocks: [grid] }).block, grid);
});
