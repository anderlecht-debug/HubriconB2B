/** The random shops (scripts/trial/counts_bench.mjs): a wrong quantity with nothing said stays as rare as it was made. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { seatOf } from "../../lib/access.js";
import { buyingOf } from "../../lib/buying.js";
import { withMade } from "../../lib/made_orders.js";
import { ontologyOf } from "../../lib/ontology.js";
import { mapFor } from "../../lib/owner_business.js";
import { rightOrder, run, shopOf } from "./counts_bench.mjs";

test("a shop is the same every time, and has something to order in it", () => {
  assert.deepEqual(shopOf(7).inputs, shopOf(7).inputs);
  assert.ok(Array.from({ length: 20 }, (_, i) => shopOf(i + 1)).some((s) => s.items.some((x) => rightOrder(x, s).qty > 0)));
});
// Each limit is the one it had before, or what is measured, whichever is tighter. right_said counts the quiet "About" lines as
// marks too, and right_above what is said once above of all of a supplier's lines. The one that is not: on 2026-12-23 the truth
// itself was put right, a supplier's days between orders being read from every order and not only from those marked in. By that
// truth the app of the day before (270516db), run on this bench as it is now with the same seeds, has 216 of the first 1,000
// shops exact and this one 449: from shop 6100001, 188 and 446, and from 8100001, 190 and 406. So the yardstick moved and not
// the app. The 450 it was held to was measured on the old truth.
// On 2026-12-23 two rules changed, and with them what these count. A number stands only where the files prove what one bought unit
// holds, so the bills and orders here say EA where they are in single ones, as they said nothing before and would be asked about.
// And a line carries a mark only where the doubt could change its order by a quarter and by a case: so what must stay rare is a
// wrong order of that size with nothing said (far), held to the limits set on any size before. The smaller ones, silent by that
// rule, are held to what was measured that day. The shelf also holds what came before it was counted: a number at
// random left fewer than none there for some, which no shelf can hold and which is now said.
test("in 1,000 shops full of what goes wrong in real files, none has a wrong order with nothing said", () => {
  const t = run({ shops: 1000, newer: false });
  assert.equal(t.far, 0, JSON.stringify(t.silent_shops)); assert.ok(t.silent <= 75, `${t.silent} by any amount`); assert.ok(t.exact > 0.445 * t.shops, `${t.exact} exact`);
  assert.ok(t.right_marked < 0.395 * t.right, `${t.right_marked} of ${t.right} right items marked`); assert.ok(t.right_above < 0.495 * t.right, `${t.right_above}`); assert.ok(t.right_said < 0.48 * t.right, `${t.right_said} of ${t.right} with the quiet ones`);
});
test("with suppliers who bill late or by the month and shelves counted twice in them as well, no more than 2 of 1,000", () => {
  const t = run({ shops: 1000, wide: false });
  assert.ok(t.far <= 2, `${t.far}: ${JSON.stringify(t.silent_shops)}`); assert.ok(t.silent <= 78, `${t.silent} by any amount`); assert.ok(t.exact > 0.35 * t.shops, `${t.exact} exact`);
  assert.ok(t.right_marked < 0.415 * t.right, `${t.right_marked} of ${t.right} right items marked`); assert.ok(t.right_above < 0.5 * t.right, `${t.right_above}`); assert.ok(t.right_said < 0.485 * t.right, `${t.right_said} of ${t.right} with the quiet ones`);
  // three kinds of mark became quiet, so the two are held together: 667 of 1,000 lines loud and 93 quiet before
  assert.ok(t.lines_check < 0.585 * t.lines, `${t.lines_check} of ${t.lines}`); assert.ok(t.lines_check + t.lines_about < 0.745 * t.lines, `${t.lines_check} and ${t.lines_about} of ${t.lines}`);
});
test("with boxes, blank quantities, part deliveries, new suppliers, two codes, late seasons and files that stop in them too, no more than 5", () => {
  const t = run({ shops: 1000 });
  assert.ok(t.far <= 5, `${t.far}: ${JSON.stringify(t.silent_shops)}`); assert.ok(t.silent <= 65, `${t.silent} by any amount`); assert.ok(t.exact > 0.28 * t.shops, `${t.exact} exact`);
  assert.ok(t.right_marked < 0.41 * t.right, `${t.right_marked} of ${t.right} right items marked`); assert.ok(t.right_above < 0.5 * t.right, `${t.right_above}`); assert.ok(t.right_said < 0.485 * t.right, `${t.right_said} of ${t.right} with the quiet ones`);
});
test("with materials bought by the bag and used by the pound, and goods sold by the dozen or the pair, no more than 2", () => {
  const t = run({ shops: 1000, trades: true });
  assert.ok(t.far <= 2, `${t.far}: ${JSON.stringify(t.silent_shops)}`); assert.ok(t.silent <= 40, `${t.silent} by any amount`); assert.ok(t.exact > 0.16 * t.shops, `${t.exact} exact`);
  assert.ok(t.right_marked < 0.405 * t.right, `${t.right_marked} of ${t.right} right items marked`); assert.ok(t.right_above < 0.485 * t.right, `${t.right_above}`); assert.ok(t.right_said < 0.47 * t.right, `${t.right_said} of ${t.right} with the quiet ones`);
});
test("a line gives one reason to check its number, says nothing twice, and no item is named under two headings", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const inputs = withMade(shopOf(seed).inputs), whole = ontologyOf(inputs), ont = mapFor(whole, seatOf({ role: "owner" })), b = buyingOf(inputs, { ont, whole, today: whole.day }), rows = b.suppliers.flatMap((g) => g.rows);
    const once = (xs) => assert.equal(new Set(xs).size, xs.length, `shop ${seed}: ${JSON.stringify(xs)}`);
    for (const r of rows) {
      once(`${r.check?.says ?? ""} ${r.facts.map((f) => f.says).join(" ")}`.split(/(?<=\.) /).filter((s) => s.trim() && !/^Look|^Order/.test(s)));
      assert.ok(b.state === "count" || r.order_qty > 0); assert.ok(!r.check?.blank);
    }
    once([...rows.map((r) => r.key), ...[b.ask, [...new Map(b.late.map((x) => [x.key, x])).values()], b.out, b.watch].flatMap((xs) => xs.map((x) => x.key))]);
    if (b.lasts) assert.deepEqual([rows.length, b.ask.length, b.late.length, b.out.length, b.watch.length], [0, 0, 0, 0, 0]);
  }
});
