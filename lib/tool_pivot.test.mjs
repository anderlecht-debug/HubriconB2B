// The pivot block (lib/tool.js, lib/tool_page.js): a grid that always adds up to its set. Every customer and item here
// is invented; the month-by-month recipe is checked cell by cell against the invoice lines it reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { ontologyOf } from "./ontology.js";
import { checkTool, runTool, toolSaid } from "./tool.js";
import { ownResult } from "./own.js";
import { recipe } from "./tool_recipes.js";
import { toolScreen } from "./tool_page.js";

const row = (line, who, when, what, code, dollars, invoice, extra = {}) => ({ line, who, when, what, code, qty: 1, unitCents: dollars * 100, cents: dollars * 100, invoice, ...extra });
const ROWS = [
  row(2, "Ann's Diner", "2026-08-03", "Oak table", "TBL", 900, "1001", { due: "2026-09-02", paid: "2026-08-20" }),
  row(3, "Ann's Diner", "2026-08-17", "Oak chair", "CHR", 100, "1002", { due: "2026-09-16", paid: "2026-09-01" }),
  row(4, "Bo's Grill", "2026-10-09", "Oak table", "TBL", 950, "1003", { due: "2026-11-08" }),
  row(5, "Ann's Diner", "2026-11-12", "Oak chair", "CHR", 200, "1004", { due: "2026-12-12" }),
];
const ONT = ontologyOf({ rows: ROWS });
const ok = (spec) => { const c = checkTool(spec); assert.ok(c.tool, c.say); return c.tool; };
const pivot = (p, extra = {}) => ({ name: "Grid", of: "order", blocks: [{ id: "g", block: "pivot", ...p }], ...extra });
const run = (p, opts, extra, ont = ONT) => runTool(ok(pivot(p, extra)), ont, opts).blocks[0];
const TOTAL = { op: "sum", property: "total_usd" };

test("a grid by customer and month: an empty month is shown, an empty cell is no value, and the last month is so far", () => {
  const g = run({ rows: ["account"], column: "date", measures: [TOTAL] });
  assert.deepEqual(g.across, [{ at: "2026-08" }, { at: "2026-09" }, { at: "2026-10" }, { at: "2026-11", so_far: true }]);
  assert.deepEqual(g.groups, [
    { at: "Ann's Diner", values: [1000, null, null, 200], total: 1200 },
    { at: "Bo's Grill", values: [null, null, 950, null], total: 950 },
  ]);
  assert.deepEqual(g.all, { values: [1000, null, 950, 200], total: 2150 });
});

test("a total is worked out from the things, not from the cells: an average of averages is wrong", () => {
  const g = run({ rows: ["account"], column: { property: "date", bucket: "quarter" }, measures: [{ op: "avg", property: "total_usd" }] });
  assert.deepEqual(g.across.map((c) => c.at), ["2026-Q3", "2026-Q4"]);
  assert.deepEqual(g.groups.find((x) => x.at === "Ann's Diner"), { at: "Ann's Diner", values: [500, 200], total: 400 }, "(900 + 100 + 200) / 3, not (500 + 200) / 2");
  assert.equal(g.all.total, 537.5);
});

test("two groups down, and up to four measures across with no column", () => {
  const g = run({ rows: ["account", { property: "date", bucket: "year" }], measures: [{ op: "count" }, TOTAL, { op: "max", property: "total_usd" }] });
  assert.equal(g.across, null);
  assert.deepEqual(g.groups[0], { at: "Ann's Diner", values: [3, 1200, 900], under: [{ at: "2026", so_far: true, values: [3, 1200, 900] }] });
  assert.deepEqual(g.all.values, [4, 2150, 950]);
});

test("what is past the limit, or has no value, keeps a row or a column of its own, so the grid adds up to the set", () => {
  const many = Array.from({ length: 40 }, (_, i) => row(i + 2, `Shop ${String(i % 9)}`, `${2023 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-05`, "Oak chair", "CHR", 10 + i, String(2000 + i), i % 2 ? { paid: `${2023 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-15` } : {}));
  const all = many.reduce((s, r) => s + r.cents / 100, 0), o = ontologyOf({ rows: many });
  const sum = (vs) => Math.round(vs.reduce((s, v) => s + (v ?? 0), 0) * 100) / 100;
  const g = run({ rows: ["account"], column: "date", measures: [TOTAL], limit: 4 }, {}, {}, o);
  assert.deepEqual(g.across[0], { at: null, rest: 28 });
  assert.equal(g.across.length, 13);
  assert.equal(g.groups.length, 5);
  assert.equal(g.groups.at(-1).rest, 5);
  assert.equal(sum(g.groups.map((x) => x.total)), all);
  assert.equal(sum(g.all.values), all);
  assert.equal(g.all.total, all);
  const paid = run({ rows: ["account"], column: { property: "paid", bucket: "year" }, measures: [TOTAL] }, {}, {}, o);
  assert.equal(paid.across.at(-1).at, null, "the ones with no paid day");
  assert.equal(sum(paid.all.values), all);
});

test("one day typed years off does not hide the rest: one behind is in earlier, one ahead leaves only the months that hold something", () => {
  const at = (when) => run({ rows: ["account"], column: "date" }, {}, {}, ontologyOf({ rows: [row(9, "Cy's Cafe", when, "Oak chair", "CHR", 1, "9"), ...ROWS] })).across.map((c) => c.at ?? c.rest);
  const old = at("2001-01-05");
  assert.deepEqual([old.length, old[0], old[1], old.at(-1)], [13, 1, "2025-12", "2026-11"]);
  assert.deepEqual(at("2099-01-05"), ["2026-08", "2026-10", "2026-11", "2099-01"]);
});

test("a customer who buys now and then, or has stopped, shows the empty months, up to the month the files end in", () => {
  const o = ontologyOf({ rows: [row(2, "Dee", "2025-12-03", "X", "X", 1, "1"), row(3, "Dee", "2026-03-03", "X", "X", 1, "2"), row(4, "Dee", "2026-06-03", "X", "X", 1, "3"), row(5, "Eve", "2026-11-10", "X", "X", 1, "4")] });
  const g = run({ rows: ["account"], column: "date" }, { filter: { account: "Dee" } }, { filters: ["account"] }, o);
  assert.deepEqual(g.across.map((c) => c.at), ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
  // a tool that leaves out the later days itself does not show them as empty
  const w = run({ rows: ["account"], column: "date" }, {}, { where: [{ property: "date", op: "<", value: "2026-07-01" }] }, o);
  assert.equal(w.across.at(-1).at, "2026-06");
});

test("one name typed two ways is one group, and its link leads to the same things", () => {
  const o = ontologyOf({ rows: [row(2, "A", "2026-11-02", "Oak Chair", "", 100, "1"), row(3, "B", "2026-11-03", "oak  chair", "", 100, "2")] });
  const spec = { ...pivot({ rows: ["item"] }, { filters: ["item"] }), of: "order_line" };
  const [g] = runTool(ok(spec), o).blocks[0].groups;
  assert.equal(g.values[0], 2);
  assert.equal(runTool(ok(spec), o, { filter: { item: g.at } }).count, 2);
});

test("the grid as it is read adds up: small amounts keep their cents, big ones say they are rounded, a credit is -$5", () => {
  const show = (list) => toolScreen(runTool(ok(pivot({ rows: ["account"], measures: [TOTAL] })), ontologyOf({ rows: list })));
  const small = show([row(2, "A", "2026-11-02", "X", "X", 10.5, "1"), row(3, "B", "2026-11-02", "X", "X", -5.3, "2")]);
  for (const part of ["$10.50", "-$5.30", "$5.20"]) assert.ok(small.includes(part), part);
  const big = show([row(2, "A", "2026-11-02", "X", "X", 20000.5, "1"), row(3, "B", "2026-11-02", "X", "X", -0.3, "2")]);
  assert.ok(big.includes("Rounded to the dollar") && !big.includes("$-0") && !big.includes("-$0"));
});

test("a period down the side says so far too", () => {
  const g = run({ rows: ["date"], measures: [TOTAL] });
  assert.deepEqual(g.groups.map((x) => [x.at, x.so_far ?? false]), [["2026-08", false], ["2026-09", false], ["2026-10", false], ["2026-11", true]]);
});

test("each period follows the one before it over a year's end", () => {
  const o = ontologyOf({ rows: [row(2, "A", "2025-11-20", "X", "X", 1, "1"), row(3, "A", "2025-12-01", "X", "X", 1, "2"), row(4, "A", "2026-02-02", "X", "X", 1, "3")] });
  const at = (bucket) => run({ rows: ["account"], column: { property: "date", bucket } }, {}, {}, o).across.map((c) => c.at);
  assert.deepEqual(at("month"), ["2025-11", "2025-12", "2026-01", "2026-02"]);
  assert.deepEqual(at("quarter"), ["2025-Q4", "2026-Q1"]);
  assert.deepEqual(at("year"), ["2025", "2026"]);
  assert.equal(at("week")[0], "2025-11-17");
});

test("checkTool refuses a pivot it cannot draw truly, in words the builder can act on", () => {
  const bad = (p, re) => assert.match(checkTool(pivot(p)).say ?? "", re);
  bad({}, /rows is a list of 1 or 2/);
  bad({ rows: ["total_usd"] }, /total_usd is not a word or yes\/no or a date/);
  bad({ rows: ["account"], column: { property: "date", bucket: "day" } }, /bucket is week, month, quarter, year/);
  bad({ rows: ["account"], column: { property: "date", bucket: "constructor" } }, /bucket is week/);
  bad({ rows: ["account"], column: "account" }, /each group is a different property/);
  bad({ rows: ["account"], column: "date", measures: [TOTAL, { op: "count" }] }, /with a column, a pivot shows one measure/);
  bad({ rows: ["account"], measures: [{ op: "sum", property: "date" }] }, /date is not a number/);
});

test("a yes or no picked on the rail narrows the set (it came back as the word and matched nothing)", () => {
  const t = pivot({ rows: ["account"] }, { filters: ["open"] });
  assert.equal(runTool(ok(t), ONT, { filter: { open: "Yes" } }).count, 2);
  assert.equal(runTool(ok(t), ONT, { filter: { open: "No" } }).count, 2);
  assert.equal(runTool(ok(t), ONT, { filter: { open: true } }).count, 2);
});

test("the screen: names from files escaped, a name the rail filters by narrows the screen and a second choice clears it", () => {
  const o = ontologyOf({ rows: [...ROWS, row(6, "<script>x</script>", "2026-11-12", "Oak chair", "CHR", 1, "1005")] });
  const tool = ok(pivot({ rows: ["account"], column: "date", measures: [TOTAL] }, { filters: ["account"] }));
  const href = (p) => `#${new URLSearchParams(p)}`;
  const html = toolScreen(runTool(tool, o), { href });
  for (const part of ["ws-pivot", "Total by account and month", "Nov 26, so far", "$1,000", 'href="#account=Ann%27s+Diner"', "<tfoot>"]) assert.ok(html.includes(part), part);
  assert.ok(!html.includes("<script>") && html.includes("&lt;script&gt;"));
  assert.doesNotMatch(html, /[\u2013\u2014]|undefined|NaN/);
  const filter = { account: "Ann's Diner" };
  const one = toolScreen(runTool(tool, o, { filter }), { href, filter });
  assert.ok(!one.includes("Bo&#39;s Grill</a></th>"));
  assert.match(one, /<th scope="row"><a href="#">Ann&#39;s Diner/);
  assert.match(toolScreen(runTool(tool, o, { filter: { account: "nobody" } })), /Nothing to show with these filters/);
  assert.deepEqual(toolSaid(tool)[1], "A grid of the total by account, across by date (by month).");
});

test("sales month by month on Henderson's made-up files: every cell is the sum of its own invoice lines", () => {
  const { files } = build(), lines = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
  const o = ontologyOf({ rows: lines }), t0 = performance.now();
  const g = runTool(recipe("month_by_month").tool, o).blocks[0];
  assert.ok(performance.now() - t0 < 1500);
  const cents = new Map(); let all = 0;
  for (const r of lines) { const k = `${r.who}|${r.when.slice(0, 7)}`; cents.set(k, (cents.get(k) ?? 0) + r.cents); all += r.cents; }
  let cells = 0;
  for (const x of g.groups.filter((y) => y.at)) g.across.forEach((c, i) => { if (c.at) { assert.equal(x.values[i] ?? 0, (cents.get(`${x.at}|${c.at}`) ?? 0) / 100, `${x.at} ${c.at}`); cells++; } });
  assert.ok(cells > 100, `${cells} cells checked`);
  assert.equal(g.all.total, all / 100);
  assert.ok(recipe("month_by_month", { by: "item" }).tool);
  assert.equal(recipe("month_by_month", { by: null }).tool.name, "Sales by customer, month by month");
  assert.match(recipe("month_by_month", { by: "moon" }).say, /by is one of customer, item/);
});

test("a grid by something the files never say is not 0 on Today: the table under it has the things, and alone it shows them as one group", () => {
  const of = (blocks) => { const r = ownResult({ name: "Grid", every: "day", tool: ok({ name: "Grid", of: "customer", blocks }) }, { rows: ROWS }, "2026-11-12", { max: 5 }); return [r.total, r.rows.map((x) => x.who)]; };
  const grid = (by) => ({ id: "g", block: "pivot", rows: [by], measures: [{ op: "count" }] }), table = { id: "t", block: "table", show: ["account", "spend_usd"], sort: [{ by: "account", dir: "asc" }], limit: 5 };
  assert.deepEqual(of([grid("kind"), table]), [2, ["Ann's Diner", "Bo's Grill"]]);
  assert.deepEqual(of([grid("kind")]), [1, ["No value"]]);
  // a grid that names its groups is still the list, whatever stands under it
  assert.deepEqual(of([grid("first_order"), table]), [4, ["Nov 2026, so far", "Oct 2026", "Sep 2026", "Aug 2026"]]);
});
