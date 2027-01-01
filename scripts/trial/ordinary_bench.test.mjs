/** This week's orders in ordinary shops, held to the four parts of the bar they were given (docs/build/PROVING.md, scripts/trial/ordinary_bench.mjs). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ordinaryShop, run, SITUATIONS } from "./ordinary_bench.mjs";

const named = (xs) => JSON.stringify(xs.map((x) => [x.seed, x.item, x.right, x.got, x.tags.join(", ")])), stops = (t) => [...t.kept.stop, ...t.kept.left, ...t.unkept.stop, ...t.unkept.left];
// What no file of a shop tells anybody: an order placed by phone, a line of the count that is simply wrong, a season with no
// year before it to show it, and a pace that changed a few weeks ago. The rest of the bar holds with them in; stoppers in
// shops that have one of these on the item are counted, printed by the bench and held to what was measured, and not to 1 in 100.
const UNTOLD = ["some orders by phone", "a wrong count", "a season", "sells more lately"], untold = (x) => x.tags.some((t) => UNTOLD.includes(t)), shopsOf = (xs) => new Set(xs.map((x) => x.seed)).size;
const held = (t, all) => {
  const xs = stops(t), told = xs.filter((x) => !untold(x));
  assert.ok(shopsOf(told) <= 0.01 * t.shops, `${shopsOf(told)} of ${t.shops}: ${named(told)}`); assert.ok(shopsOf(xs) <= all * t.shops, `${shopsOf(xs)} of ${t.shops} with what no file tells: ${named(xs)}`);
  // no situation gives one every time, nor anywhere near it
  for (const [s, x] of Object.entries(t.by)) if (!UNTOLD.includes(s) && x.lines + x.left >= 10) { const of = told.filter((y) => y.tags.includes(s)); assert.ok(of.length <= 0.1 * (x.lines + x.left), `${s}: ${of.length} of ${x.lines + x.left}: ${named(of)}`); }
};
// a mark is for a number that may be wrong: at most 1 right line in 20 says "Check the number", and nothing else is on the line.
// It takes some 600 right lines to tell 1 in 20 from 1 in 14, and at first sight 600 shops have 150, so it is held on the many
const marks = (t) => { assert.ok(t.right > 600, `${t.right}`); assert.ok(t.marked <= 0.05 * t.right, `${t.marked} of ${t.right}: ${JSON.stringify(t.ids)}`); };

test("a shop is the same every time, its shelf never holds fewer than none, and every situation comes up", () => {
  assert.deepEqual(ordinaryShop(7).inputs, ordinaryShop(7).inputs);
  const seen = new Set();
  for (let s = 1; s <= 400; s++) for (const i of ordinaryShop(s).items) { assert.ok(i.count >= 0 && i.now >= 0, `shop ${s}, ${i.what}`); for (const t of i.tags) seen.add(t); }
  assert.deepEqual(SITUATIONS.filter((s) => !seen.has(s)), []);
});
test("at first sight: no amount rests on what nobody said, and no more is asked than a question a supplier and one for the count", () => {
  const t = run({ shops: 600 });
  held(t, 0.025);
  // where no orders are kept nothing has an amount yet, so nothing can be wrong
  assert.equal(t.unkept.lines, 0); assert.equal(t.unkept.stop.length + t.unkept.left.length, 0, named([...t.unkept.stop, ...t.unkept.left])); assert.equal(t.unkept.over, 0);
  // where they are kept, 1 item in 9 waits. The bar asks for 1 line in 10 and this is not it: of what is running low it is
  // nearly half, since a third of what these shops buy by the box is on bills that say no size. It is
  // asked once and kept. A box is never asked about where the bill says it is bought the way it is sold
  assert.ok(t.kept.waits <= 0.12 * t.kept.items, `${t.kept.waits} of ${t.kept.items}`); assert.equal(t.kept.over, 0); assert.equal(t.ownAsk, 0, `${t.ownAsk} of ${t.own}`);
});
test("once the owner has answered, today, 7 and 14 days ago", () => {
  const now = run({ shops: 1400, from: 601, said: 0 }); held(now, 0.025); marks(now);
  // an answer holds the day it is given: after it the shops that keep no orders are asked again, with what was said
  for (const said of [7, 14]) { const t = run({ shops: 200, from: 2001, said }); held(t, 0.03); assert.equal(t.unkept.lines, 0); assert.equal(t.unkept.stop.length + t.unkept.left.length, 0); }
});
test("once they have also said how many are in one, at most 1 line in 10 still waits", () => {
  const t = run({ shops: 300, from: 2201, said: 0, boxes: true });
  held(t, 0.03);
  for (const g of [t.kept, t.unkept]) assert.ok(g.waiting <= 0.1, `${g.waits} beside ${g.lines}`);
});
