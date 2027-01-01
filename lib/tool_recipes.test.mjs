// lib/tool_recipes.js: the recipe book, each recipe measured against an owner's gap in scripts/trial/ontology_bench.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { ontologyOf } from "./ontology.js";
import { runTool, toolSaid } from "./tool.js";
import { RECIPES, recipe } from "./tool_recipes.js";

const SAMPLE = { item_lapsed: { item: "FRY35", days: 30 }, never_bought: { item: "FRY35" } };

test("every recipe builds a tool its own check accepts, with its defaults and the inputs it needs", () => {
  for (const [id, r] of Object.entries(RECIPES)) {
    const c = recipe(id, SAMPLE[id] ?? {});
    assert.ok(c.tool, `${id}: ${c.say}`);
    assert.ok(r.says.length && r.means && r.problem, `${id} says what it is for`);
    assert.doesNotMatch(toolSaid(c.tool).join(" "), /[\u2013\u2014]|\brecords?\b|undefined/i, id);
  }
  assert.match(recipe("item_lapsed", {}).say, /needs item/);
  assert.match(recipe("biggest", { colour: "red" }).say, /takes days, top; not colour/);
  assert.match(recipe("nothing").say, /no recipe "nothing"/);
});

test("on Henderson's made-up files every recipe runs, in well under a second each", () => {
  const { files } = build();
  const o = ontologyOf({ rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, bills: importBills(files[`${PREFIX}supplier-bills.csv`]).rows });
  for (const id of Object.keys(RECIPES)) {
    const t0 = performance.now(), r = runTool(recipe(id, SAMPLE[id] ?? {}).tool, o);
    assert.ok(performance.now() - t0 < 1500, `${id} ran in ${Math.round(performance.now() - t0)} ms`);
    assert.ok(r.blocks.length, id);
  }
  const big = runTool(recipe("biggest", { days: 90, top: 5 }).tool, o).blocks.find((b) => b.block === "table");
  assert.equal(big.rows.length, 5);
  assert.ok(big.rows[0].values[1] >= big.rows[4].values[1], "the biggest first");
});

test("suppliers that went up: now is the last bill's cost, not an average over the weeks it changed in, and a credit is no cost", () => {
  const day = (n) => new Date(Date.UTC(2026, 5, 5) - n * 86400000).toISOString().slice(0, 10);
  const bill = (line, n, unitCents, more = {}) => ({ line, supplier: "NORDEN", when: day(n), code: "HCS", what: "Cap screws", qty: 1, unitCents, cents: unitCents, credit: false, ...more });
  // $23.82 every week to 18 days back, $25.11 since; then a credit at another cost, and the file listing one old bill last
  const bills = [...[120, 113, 106, 99, 60, 25, 18].map((n, i) => bill(i + 2, n, 2382)), bill(20, 11, 2511), bill(21, 4, 2511), bill(22, 100, 900, { credit: true, cents: -900 }), bill(23, 2, 900, { credit: true, cents: -900 }), bill(24, 67, 2382)];
  const rows = [{ line: 2, who: "Oak Mill", invoice: "1", when: day(0), code: "HCS", what: "Cap screws", qty: 1, unitCents: 3265, cents: 3265 }];
  const o = ontologyOf({ rows, bills, setup: {} }), t = runTool(recipe("supplier_rises", {}).tool, o).blocks.find((b) => b.block === "table");
  assert.deepEqual(t.rows.map((r) => r.values), [["NORDEN", "Cap screws", 23.82, 25.11, 5.42, 2.58, 11]], "$1.29 more on each of the 2 bought since it went up 11 days ago, credits aside");
  assert.equal(RECIPES.supplier_rises.row({ cost_then: 23.82, cost_now: 25.11, rise_pct: 5.42 }), "$23.82 then, $25.11 now (up 5.4%).");
  assert.equal(RECIPES.supplier_rises.row({ cost_then: 23.82, cost_now: 25.11, rise_pct: 5.42, paid_more_usd: 2.58, went_up_days_ago: 11 }, day(0)), "$23.82 then, $25.11 now (up 5.4%). You've paid $3 more for it since May 25.");
});

test("a switch to a dearer supplier is not that supplier going up, and an unpaid credit is not past due", () => {
  const day = (n) => new Date(Date.UTC(2026, 5, 5) - n * 86400000).toISOString().slice(0, 10);
  const bill = (line, n, supplier, unitCents) => ({ line, supplier, when: day(n), code: "HCS", what: "Cap screws", qty: 1, unitCents, cents: unitCents, credit: false });
  const sale = (line, n, cents, more = {}) => ({ line, who: "Ann", invoice: `S${line}`, when: day(n), code: "HCS", what: "Cap screws", qty: Math.sign(cents), unitCents: Math.abs(cents), cents, ...more });
  const listed = (id, inputs) => runTool(recipe(id, {}).tool, ontologyOf({ ...inputs, setup: {} })).blocks.find((b) => b.block === "table").rows.map((r) => r.values);
  const rows = [sale(2, 0, 900)];
  assert.deepEqual(listed("supplier_rises", { rows, bills: [bill(2, 120, "Cheap", 300), bill(3, 8, "Cheap", 300), bill(4, 2, "Rush", 500)] }), []);
  assert.equal(listed("supplier_rises", { rows, bills: [bill(2, 120, "Cheap", 300), bill(3, 119, "Rush", 400), bill(4, 2, "Rush", 500)] })[0][2], 4, "against what Rush itself charged");
  assert.equal(listed("supplier_rises", { rows, bills: [bill(2, 120, "Rush", 300), bill(4, 2, "RUSH", 500)] }).length, 1, "one supplier, typed two ways");
  const owed = { due: day(20), paid: null };
  assert.deepEqual(listed("late_invoices", { rows: [sale(2, 40, 5000, owed), sale(3, 30, -1500, owed), sale(4, 0, 900, { due: day(-30), paid: null }), sale(5, 50, 900, { due: day(45), paid: day(44) })] }).map((v) => v[0]), ["S2"]);
});

test("what others usually pay is what others pay: the customer's own low price is not one of them", () => {
  const day = (n) => new Date(Date.UTC(2026, 5, 5) - n * 86400000).toISOString().slice(0, 10);
  let line = 1;
  const pays = (who, unitCents) => [90, 60, 30, 0].map((n) => ({ line: ++line, who, invoice: `${who}${n}`, when: day(n), code: "BEANS", what: "Black beans", qty: 10, unitCents, cents: unitCents * 10 }));
  const t = runTool(recipe("prices_behind", {}).tool, ontologyOf({ rows: [...pays("Ann", 3120), ...pays("Bo", 3305)], bills: [], setup: {} })).blocks.find((b) => b.block === "table");
  assert.deepEqual(t.rows.map((r) => r.values.slice(0, 4)), [["Ann", "Black beans", 31.2, 33.05]], "never $32.13, the middle of the two, which nobody pays");
});

test("a stretch counts the days it says, the last day in the files being one of them: the last 28 days are not 29", () => {
  const day = (n) => new Date(Date.UTC(2026, 5, 5) - n * 86400000).toISOString().slice(0, 10);
  // every ">= N days ago" of every recipe: a whole number of weeks, months or a year, from its first day to its last
  const stretches = (x, out = []) => {
    if (Array.isArray(x)) {
      const n = (p) => (/^\d+ days ago$/.test(p?.value ?? "") ? parseInt(p.value, 10) : null), end = x.find((p) => p?.op === "<" && n(p) != null);
      for (const p of x) if (p?.op === ">=" && n(p) != null) out.push(end ? n(p) - n(end) : n(p) + 1);
      x.forEach((y) => stretches(y, out));
    } else if (x && typeof x === "object") Object.values(x).forEach((y) => stretches(y, out));
    return out;
  };
  let seen = 0;
  for (const [id, r] of Object.entries(RECIPES)) for (const n of stretches(r.build({ days: 90, weeks: 4 }))) { seen++; assert.ok(n % 7 === 0 || n % 30 === 0 || n === 365, `${id} counts ${n} days`); }
  assert.ok(seen > 12, `${seen}`);
  // and on lines of their own: a sale 28 days before the last day is outside "the last 4 weeks", one 27 days before is inside
  const lately = (n) => {
    const sales = [[0, 100, "Else"], ...Array.from({ length: 48 }, (_, i) => [35 + i * 7, 10000, "Ann"]), [n, 5000, "Ann"]];
    const rows = sales.map(([d, cents, who], i) => ({ line: i + 2, who, invoice: `S${i}`, when: day(d), code: "HCS", what: "Cap screws", qty: 1, unitCents: cents, cents }));
    const t = runTool(recipe("ordering_less", { weeks: 4, pct: -10 }).tool, ontologyOf({ rows, bills: [], setup: {} })).blocks.find((b) => b.block === "table");
    return t.rows.find((r) => r.values[0] === "Ann").values[2] ?? 0;
  };
  assert.deepEqual([lately(28), lately(27)], [0, 50]);
});
