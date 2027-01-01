/** What came in and what is still to come (lib/came.js): the rules one at a time, on a few lines each. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cameOf, creditIs, nowOf, settle } from "./came.js";

let line = 0;
const order = (ordered, qty, more = {}) => ({ line: line += 10, po: `P-${line}`, supplier: "NORDEN", code: "A-1", what: "Hex nuts", qty, ordered, received: null, ...more });
const bill = (when, qty, more = {}) => ({ line: ++line, bill: `B${line}`, when, supplier: "NORDEN", code: "A-1", what: "Hex nuts", qty, unitCents: 200, cents: 200 * qty, credit: false, ...more });
const sale = (when, more = {}) => ({ line: ++line, invoice: `I${line}`, when, who: "Fenwick", code: "A-1", what: "Hex nuts", qty: 5, unitCents: 500, cents: 2500, ...more });
const read = (more) => cameOf({ rows: [sale("2026-05-01"), sale("2026-05-29")], bills: [], pos: [], sheet: [{ line: ++line, code: "A-1", what: "Hex nuts", supplier: "NORDEN", onHand: 50, counted: "2026-05-10" }], setup: {}, today: "2026-06-03", ...more });
const says = (c, item = "A-1") => (c.doubts.get(item) ?? []).map((d) => d.says).join(" | ");

test("everything but the sales is read to the real day, and a day asked about in the past stays there", () => {
  const rows = [sale("2026-05-29")];
  assert.equal(nowOf({ rows, today: "2026-06-03" }), "2026-06-03"); assert.equal(nowOf({ rows, today: "2026-06-03" }, "2026-04-01"), "2026-04-01"); assert.equal(nowOf({ rows }), "2026-05-29");
});
test("a bill covers the order of its own size first, two bills that make one up next, and then the oldest", () => {
  const go = (orders, bills) => { const os = orders.map(([ordered, qty, received = null]) => ({ who: "N", item: "A", ordered, received, qty })), bs = bills.map(([when, qty]) => ({ who: "N", item: "A", when, qty })); settle(os, bs); return [os.map((o) => o.came), bs.map((b) => b.left)]; };
  assert.deepEqual(go([["2026-05-01", 100], ["2026-05-03", 40]], [["2026-05-10", 40]]), [[0, 40], [0]]);
  assert.deepEqual(go([["2026-05-01", 100], ["2026-05-03", 90]], [["2026-05-10", 30], ["2026-05-12", 60]]), [[0, 90], [0, 0]]);
  assert.deepEqual(go([["2026-05-01", 100], ["2026-05-03", 100]], [["2026-05-10", 130]]), [[100, 30], [0]]);
  assert.deepEqual(go([["2026-05-20", 100]], [["2026-05-10", 100]]), [[0], [100]], "a bill from before the order is not for it");
  assert.deepEqual(go([["2026-05-01", 50], ["2026-05-02", 50, "2026-05-10"]], [["2026-05-11", 50]]), [[0, 50], [0]], "one marked in takes its bill first");
});
test("money back is goods, a price put right, or not known", () => {
  assert.equal(creditIs({ qty: -10, cents: -2000 }, 200), "goods"); assert.equal(creditIs({ qty: -10, cents: -300 }, 200), "money"); assert.equal(creditIs({ qty: -10, cents: -1200 }, 200), "unsure");
  assert.equal(creditIs({ qty: null, cents: -350 }, 200), "money"); assert.equal(creditIs({ qty: null, cents: -600 }, 200), "unsure", "it comes to what three cost");
});
test("an order marked in when the last of it came is here in the parts it was billed in", () => {
  const c = read({ pos: [order("2026-05-01", 100, { received: "2026-05-20" })], bills: [bill("2026-05-08", 60), bill("2026-05-20", 40)] });
  assert.deepEqual(c.in.get("A-1").map((x) => [x.day, x.qty]), [["2026-05-08", 60], ["2026-05-20", 40]]);
});
test("a code is the same whatever its capitals, spaces and dashes, and a dash only where the name agrees", () => {
  for (const code of ["a-1", "A - 1", "A1"]) assert.equal(read({ pos: [order("2026-05-25", 20, { code })] }).pos[0].item, "A-1", code);
  assert.notEqual(read({ pos: [order("2026-05-25", 20, { code: "A1", what: "Paint" })] }).pos[0].item, "A-1");
});
test("an order for something nobody knows is said, whatever else has no name", () => {
  const c = read({ pos: [order("2026-05-25", 20, { code: null, what: "Blue drums" })], bills: [bill("2026-05-25", 5, { code: null, what: "Freight in" })] });
  assert.deepEqual(c.unmatched.map((p) => [p.what, p.to_come]), [["Blue drums", 20]]);
});
test("what may be there twice and can't be told is counted, and said", () => {
  const b = bill("2026-05-20", 60, { bill: "N-7" });
  assert.match(says(read({ bills: [b, { ...b, line: ++line }] })), /60 is on their bill N-7 of May 20 twice\. Both are counted/);
  const s = sale("2026-05-20");
  assert.match(says(read({ rows: [s, { ...s, line: ++line }, sale("2026-05-29")] })), /5 to Fenwick on May 20 is on invoice I\d+ twice\. Both are counted/);
});
test("a line dated next year is said on its item, and one from a supplier on all it brings", () => {
  const c = read({ pos: [order("2027-05-25", 20), order("2026-05-20", 5, { code: "B-2", what: "Washers", unit: "EA" })], rows: [sale("2026-05-29"), sale("2026-05-28", { code: "B-2", what: "Washers", unit: "EA" })] });
  assert.equal(c.pos.length, 1); assert.match(says(c), /for 20 is dated May 25, 2027, so it is not counted/); assert.equal(says(c, "B-2"), "", "one wrong day is said once, not on everything they bring"); assert.equal(c.ahead.length, 1);
});
test("a business with no invoices yet, or nothing at all, is read without a day to go by", () => {
  assert.equal(cameOf({}).unmatched.length, 0);
  assert.equal(cameOf({ rows: [], sheet: [], pos: [order("2026-05-25", 20)] }).now, "2026-05-25");
});
