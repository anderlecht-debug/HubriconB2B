/** This week's orders in ordinary shops, held to the bar they were given (docs/build/PROVING.md, scripts/trial/ordinary_bench.mjs). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ordinaryShop, run, SITUATIONS } from "./ordinary_bench.mjs";

test("a shop is the same every time, its shelf never holds fewer than none, and every situation comes up", () => {
  assert.deepEqual(ordinaryShop(7).inputs, ordinaryShop(7).inputs);
  const seen = new Set();
  for (let s = 1; s <= 120; s++) for (const i of ordinaryShop(s).items) { assert.ok(i.count >= 0, `shop ${s}, ${i.what}`); for (const t of i.tags) seen.add(t); }
  assert.deepEqual(SITUATIONS.filter((s) => !seen.has(s)), []);
});
test("at most 1 shop in 100 has a line that is badly wrong with no mark, and no situation gives one every time", () => {
  const t = run({ shops: 400 }), named = (xs) => JSON.stringify(xs.map((x) => [x.seed, x.item, x.right, x.got]));
  assert.ok(t.stopShops <= 0.01 * t.shops, `${t.stopShops} of ${t.shops}: ${named([...t.stop, ...t.stopUnkept])}`);
  for (const [s, x] of Object.entries(t.by)) assert.ok(x.stop <= 0.1 * x.lines, `${s}: ${x.stop} of ${x.lines}`);
  // where no orders are kept, every such line says that what is on its way is to be taken off
  assert.equal(t.stopUnkept.length, 0, named(t.stopUnkept));
  // a mark is for a number that may be wrong: at most 1 right line in 20 says "Check the number"
  assert.ok(t.right_check <= 0.05 * t.right, `${t.right_check} of ${t.right}: ${JSON.stringify(t.ids)}`);
  // and a box is asked about where the files leave it open, not where the shop buys it the way it sells it
  assert.ok(t.ownAsk + t.ownBlankAsk <= 0.02 * (t.own + t.ownBlank), `${t.ownAsk} of ${t.own}, ${t.ownBlankAsk} of ${t.ownBlank}`); assert.ok(t.asked <= 0.16 * t.items, `${t.asked} of ${t.items}`);
});
test("once the owner says what is on its way, the shops that keep no orders are held to the same", () => {
  const t = run({ shops: 200, from: 401, answered: true });
  assert.ok(t.stopShopsWay <= 0.01 * t.shops, JSON.stringify([...t.stop, ...t.stopUnkept, ...t.stopWay].map((x) => [x.seed, x.item, x.right, x.got])));
});
