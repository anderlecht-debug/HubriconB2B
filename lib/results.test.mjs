// What a thing built brings, and which results count toward a month today (lib/results.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { RESULTS, counts, resultOf } from "./results.js";
import { MEASURES, LIST_READINGS } from "./own.js";
import { kindOf } from "./own_proof.js";
import { builtRoom } from "./owner_page.js";

test("every part a list is made of names its result", () => {
  for (const reading of Object.keys(LIST_READINGS)) assert.ok(RESULTS[resultOf({ reading })], reading);
  for (const measure of Object.keys(MEASURES)) assert.ok(RESULTS[resultOf({ measure })], measure);
  assert.equal(resultOf({ reading: "supplier_rises" }), "spent_less");
  assert.equal(resultOf({ reading: "stale_prices" }), "more_per_sale");
  assert.equal(resultOf({ measure: "days_past_usual" }), "customer_back");
  assert.equal(resultOf({ reading: "slow_payers" }), "cash_sooner");
  assert.equal(resultOf({ reading: "running_low" }), "stock_right");
  assert.equal(resultOf({ query: { table: "orders" } }), "time_back");
  assert.equal(resultOf(null), null);
});

test("only results the files can show beyond what would have come anyway count, and the count reads only those", () => {
  assert.deepEqual(Object.keys(RESULTS).filter(counts), ["spent_less", "more_per_sale"]);
  const list = (raw) => ({ name: "L", asked: "x", every: "monday", ...raw });
  assert.equal(kindOf(list({ reading: "supplier_rises" })), "spent_less");
  assert.equal(kindOf(list({ measure: "days_past_usual", op: "over", value: 7 })), null, "a customer buying again is shown, not counted");
  for (const r of Object.values(RESULTS)) assert.doesNotMatch(r.said + r.why, /raise|raised|price move|move a price/i);
});

test("Built says what each thing brings, and whether it counts yet", () => {
  const html = builtRoom({ yours: { proposed: [], ai: { on: false }, from: null, lists: [
    { name: "Suppliers that went up", asked: "x", kept: "asked", said: "", result: "spent_less", total: 1, rows: [] },
    { name: "Hasn't ordered lately", asked: "y", kept: "asked", said: "", result: "customer_back", total: 2, rows: [] },
  ] } });
  assert.ok(html.includes("<b>What it brings:</b> less spent with a supplier. Counted toward your month on your own files."));
  assert.ok(html.includes("<b>What it brings:</b> a customer buying again. Shown, not counted yet: your files can&#39;t tell") || html.includes("<b>What it brings:</b> a customer buying again. Shown, not counted yet: your files can't tell"), html);
});
