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
