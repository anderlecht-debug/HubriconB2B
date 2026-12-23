// The separate tables on a sheet, and numbers written another way (lib/built/sheet_tables.js, lib/built/sheet_keys.js). Every sheet is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { alike, farOff, spoiled } from "./sheet_keys.js";
import { nameOf, tablesOf } from "./sheet_tables.js";

const names = (...lines) => tablesOf(lines.join("\n") + "\n").map(nameOf);
test("tables side by side and one under another are each their own", () => {
  assert.deepEqual(names("Order,Customer,,Item,Price", "1,Alder,,Film,8", "2,Birch,,Glue,7", "3,Cedar,,,"), ["Order to Customer, lines 1 to 4", "Item to Price, lines 1 to 3"]);
  assert.deepEqual(names("Order,Customer,Qty", "1,Alder,3", "2,Birch,2", "", "Truck,Driver,Boxes,Cost", "8,Sam,3,14"), ["Order to Qty, lines 1 to 3", "Truck to Cost, lines 5 to 6"]);
  // under it with no empty line between, and one beside that begins further down with a name of its own
  assert.deepEqual(names("Order,Customer,Qty", "1,Alder,3", "2,Birch,2", "Item,Customer,Price list", "Film,Alder,8", "Glue,Birch,7").length, 2);
  assert.deepEqual(names("Order,Customer,,,", "1,Alder,,Price list,", "2,Birch,,Item,Price", "3,Cedar,,Film,8", "4,Dale,,Glue,7"), ["Order to Customer, lines 1 to 5", "Price list, lines 3 to 5"]);
});
test("what is one list stays one: an empty column nobody filled, notes after a gap, the headings again, a gap in the lines", () => {
  assert.equal(names("1,,Alder,3", "2,,Birch,2", "3,,Cedar,1").length, 1); assert.equal(names("Order,Customer,Qty,,Notes", "1,Alder,3,,ring first", "2,Birch,2,,", "3,Cedar,1,,gate 4").length, 1);
  assert.equal(names("Order,Customer", "1,Alder", "", "Order,Customer", "2,Birch").length, 1); assert.equal(names("Order,Customer,Qty", "1,Alder,3", "", "2,Birch,2", "3,Cedar,1").length, 1);
});
test("a number written another way is told from another number", () => {
  for (const [a, b, why] of [["00417", "417", "zeros"], ["3-4", "4-Mar", "day"], ["12300000001", "1.23E+10", "short"], ["1040", "J-1040", "front"], ["MAR1", "1-Mar", "day"], ["12-1-25", "2025-12-01", "day"], ["#88", "88", "front"]]) { assert.equal(alike(a, b), why, `${a} and ${b}`); assert.equal(alike(b, a), why, `${b} and ${a}`); }
  for (const [a, b] of [["K-1040", "J-1040"], ["1041", "1042"], ["1040", "1040A"], ["417", "4170"], ["1.23E+10", "1.24E+10"], ["Alder", "Birch"], ["3-4", "5-Mar"], ["1040", "1040"]]) assert.equal(alike(a, b), null, `${a} and ${b}`);
  assert.deepEqual(spoiled([["2", "417"], ["3", "1.23E+10"], ["4", "4-Mar"], ["5", "88"], ["6", "99"]].map(([line, v]) => ({ line, v }))).map((x) => [x.v, x.why]), [["1.23E+10", "short"], ["4-Mar", "day"]]); assert.deepEqual(spoiled([{ line: 2, v: "4-Mar" }, { line: 3, v: "5-Mar" }]), [], "a column of days is a column of days");
});
test("one number far above the rest is found, and a new run of them is not", () => {
  assert.deepEqual(farOff([104200000], [1040, 1041, 1060]), [104200000]); assert.deepEqual(farOff([7001, 7002, 7003, 7004], [1, 2, 3]), []); assert.deepEqual(farOff([1061, 1062], [1040, 1060]), []); assert.deepEqual(farOff([5], [1040]), [], "far below leads nothing");
});
