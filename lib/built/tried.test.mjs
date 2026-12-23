// Numbers, and a sign-off, when what was entered while trying goes in for real (docs/build/BUILDER.md, section 3).
import test from "node:test";
import assert from "node:assert/strict";
import { numbered } from "./tried.js";

const M = (more = {}) => [{ adds: [{ id: "job", key: "number", properties: { number: { type: "text", numbered: { from: 1000, before: "J-", ...more } }, what: { type: "text" } } }] }], e = (key, number, more = {}) => ({ kind: "job", key, name: number, rev: 1, row: { number, what: null }, ...more });
const theirs = (key, number) => e(key, number, { brought: ["number"] }), of = (r) => r.puts.map((x) => x.row.number);

test("the owner's own numbers from their sheet stay as they are, even under the first one, and the next one given comes after the highest", () => {
  const sheet = Array.from({ length: 450 }, (_, i) => theirs(`s${i}`, `J-${i + 1}`));
  const r = numbered({ puts: [e("n1", "J-1"), ...sheet, e("n2", "J-2")], real: [], next: {}, manifests: M({ from: 1 }) });
  assert.deepEqual(of(r).slice(1, 451), sheet.map((x) => x.row.number)); assert.deepEqual([of(r)[0], of(r).at(-1)], ["J-451", "J-452"]); assert.deepEqual(r.numbers, [{ at: "job/number", was: null, next: 453 }]); assert.equal(new Set(of(r)).size, 452); assert.equal(r.puts[0].name, "J-451");
  // digits alone raise it too, words don't, and one under `from` is no fault
  const s = numbered({ puts: [theirs("a", "1200"), theirs("b", "Smith's"), theirs("c", "7"), e("d", "J-1000")], real: [], next: {}, manifests: M() }); assert.deepEqual(of(s), ["1200", "Smith's", "7", "J-1201"]); assert.equal(s.numbers[0].next, 1202);
});
test("a number that only looks like the next one is never given twice, and one the business gave out meanwhile is given again", () => {
  const r = numbered({ puts: [e("n", "J-1000")], real: [e("x", "J-1000"), e("y", "J-1001")], next: { "job/number": 1001 }, manifests: M() }); assert.deepEqual(of(r), ["J-1002"]); assert.deepEqual(r.numbers, [{ at: "job/number", was: 1001, next: 1003 }]);
  const low = numbered({ puts: [theirs("a", "J-5")], real: [], next: { "job/number": 1400 }, manifests: M() }); assert.deepEqual([of(low), low.numbers], [["J-5"], []], "a low one of their own never turns the count back");
});
