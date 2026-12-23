/** The random shops (scripts/trial/counts_bench.mjs): a wrong quantity with nothing said stays as rare as it was made. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { rightOrder, run, shopOf } from "./counts_bench.mjs";

test("a shop is the same every time, and has something to order in it", () => {
  assert.deepEqual(shopOf(7).inputs, shopOf(7).inputs);
  assert.ok(Array.from({ length: 20 }, (_, i) => shopOf(i + 1)).some((s) => s.items.some((x) => rightOrder(x, s).qty > 0)));
});
test("in 300 shops full of what goes wrong in real files, no more than 2 have a wrong order with nothing said", () => {
  const t = run({ shops: 300 });
  assert.ok(t.silent <= 2, JSON.stringify(t.silent_shops)); assert.ok(t.exact > 0.4 * t.shops, `${t.exact} exact`);
  assert.ok(t.right_marked < 0.5 * t.right, `${t.right_marked} of ${t.right} right items marked`);
});
