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
test("in 300 shops full of what goes wrong in real files, no more than 2 have a wrong order with nothing said", () => {
  const t = run({ shops: 300, newer: false });
  assert.ok(t.silent <= 2, JSON.stringify(t.silent_shops)); assert.ok(t.exact > 0.4 * t.shops, `${t.exact} exact`);
  assert.ok(t.right_marked < 0.5 * t.right, `${t.right_marked} of ${t.right} right items marked`);
});
test("with suppliers who bill late or by the month and shelves counted twice in them as well, no more than 5, and a quiet word on few of the lines", () => {
  const t = run({ shops: 300 });
  assert.ok(t.silent <= 5, `${t.silent}: ${JSON.stringify(t.silent_shops)}`); assert.ok(t.exact > 0.3 * t.shops, `${t.exact} exact`);
  assert.ok(t.right_marked < 0.5 * t.right, `${t.right_marked} of ${t.right} right items marked`); assert.ok(t.lines_about < 0.2 * t.lines, `${t.lines_about} of ${t.lines}`);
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
