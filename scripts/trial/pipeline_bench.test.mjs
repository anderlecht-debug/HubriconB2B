// The pipeline's bench (scripts/trial/pipeline_bench.mjs; docs/build/ONTOLOGY.md, "The pipeline, measured"): the
// invented world's sales and bills written the way real systems and people write them, read by the product's own
// importers and ontology. One seed on day 180 here; ONTOLOGY.md quotes three seeds and both companies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FORMATS, readBench } from "./pipeline_bench.mjs";
import { COMPANIES } from "./companies.mjs";

const company = Object.values(COMPANIES)[0];
const runs = FORMATS.map((format) => readBench({ company, seed: 101, format }));

test("every format is read with no question, every real line exactly with its due and paid dates, and the money read is the money made", () => {
  for (const r of runs) {
    assert.equal(r.asked, null, r.format);
    assert.equal(r.exact, r.lines, r.format);
    assert.ok(Math.abs(r.money_off_pct) < 0.1, `${r.format}: ${r.money_off_pct}%`);
    assert.equal(r.dates_right, r.lines, `${r.format}: due and paid dates, with the receivables export where the sales file has none`);
  }
});

test("invoices exported twice are read once", () => {
  for (const r of runs) {
    assert.ok(r.twice > 0, r.format);
    assert.ok(r.twice_kept <= r.twice * 0.01, `${r.format}: ${r.twice_kept} of ${r.twice} kept twice`);
  }
});

test("each business is one thing however it was typed, and every bill line for an item reaches it by itself", () => {
  for (const r of runs) {
    assert.equal(r.customers.split, 0, r.format);
    assert.equal(r.suppliers.split, 0, r.format);
    assert.equal(r.bill_items.reach_their_item, r.bill_items.lines - r.bill_items.rebates, r.format);
    assert.ok(r.bill_items.rebates < 10, `${r.format}: ${r.bill_items.rebates} rebate lines`);
  }
});
