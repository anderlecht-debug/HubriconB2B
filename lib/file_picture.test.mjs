// A file with no numbers as a picture of its days (lib/file_picture.js): what is swapped, what is asked again, and what is named.
import { test } from "node:test";
import assert from "node:assert/strict";
import { doubtful, layoutOf, swapsOf, twiceOf, wentSaid } from "./file_picture.js";

const x = (day, words, cents, more = {}) => ({ who: "ash mill", day, words, code: "", cents, ...more });

test("a line at another figure or day is the nearest one put right, and one with no match goes", () => {
  const had = [{ i: 0, ...x("2026-02-02", "bolt", 100) }, { i: 1, ...x("2026-02-09", "bolt", 300) }, { i: 2, ...x("2026-02-09", "nut", 50) }];
  assert.deepEqual(swapsOf(had, [{ j: 0, ...x("2026-02-10", "bolt", 200) }]), { pairs: [[0, 1]], gone: [0, 2] });
});

test("a remembered yes is asked again where a line would go, or move a week or more", () => {
  const had = [x("2026-02-10", "bolt", 1)], at = (day) => [x(day, "bolt", 2)];
  assert.equal(doubtful({ pairs: [[0, 0]], gone: [] }, had, at("2026-02-14")), false);
  assert.equal(doubtful({ pairs: [[0, 0]], gone: [] }, had, at("2026-02-17")), true);
  assert.equal(doubtful({ pairs: [], gone: [0] }, had, []), true);
});

// two sales as [day, item, count, price, paid?]
const of = (...xs) => xs.map(([day, words, qty, each, paid = ""], n) => ({ i: n, j: n, ...x(`2026-${day}`, words, qty * each, { qty, paid }) }));
const paired = (was, now, more = {}) => twiceOf(of(...now), of(...was), { last: "2026-05-06", ...more }).map((p) => p.lines.map(([a, o]) => `${o.day.slice(5)} ${o.words} ${o.cents} > ${a.day.slice(5)} ${a.cents}`).sort().join(", "));

test("a sale is set beside a sale: exact lines first, then the same items, whatever the order of the lines", () => {
  const was = [["05-06", "bolt", 5, 10], ["05-06", "clip", 3, 10]];
  assert.deepEqual(paired(was, [["05-11", "bolt", 5, 10], ["05-11", "clip", 3, 10]]), ["05-06 bolt 50 > 05-11 50, 05-06 clip 30 > 05-11 30"]);
  assert.deepEqual(paired(was, [["05-11", "bolt", 6, 10], ["05-11", "clip", 4, 10]]), ["05-06 bolt 50 > 05-11 60, 05-06 clip 30 > 05-11 40"], "every figure changed, and still the pair");
  assert.deepEqual(paired(was, [["05-11", "bolt", 2, 10], ["05-11", "clip", 1, 10], ["05-11", "bolt", 5, 10], ["05-11", "clip", 3, 10]]), ["05-06 bolt 50 > 05-11 50, 05-06 clip 30 > 05-11 30"], "a near match never uses up the line whose twin comes later");
});

test("of each new sale only the likeliest is named, and each they had is used once", () => {
  const was = [["02-16", "filter", 1, 11], ["02-17", "filter", 2, 11, "2026-02-24"], ["02-23", "filter", 4, 11]];
  assert.deepEqual(paired(was, [["03-12", "filter", 3, 11, "2026-02-24"]]), ["02-17 filter 22 > 03-12 33"], "the one paid the same day");
  assert.equal(paired([["05-06", "bolt", 5, 10]], [["05-06", "bolt", 6, 10], ["05-07", "bolt", 5, 10]]).length, 1);
});

test("what a regular buys every week is not asked about", () => {
  assert.deepEqual(paired([["05-01", "bolt", 5, 10], ["05-01", "nut", 2, 4]], [["05-08", "bolt", 9, 10], ["05-08", "nut", 7, 4]]), [], "the same two items a week on, at other figures");
  assert.deepEqual(paired([["05-01", "bolt", 5, 10]], [["05-08", "bolt", 5, 10]]), [], "a standing order");
  assert.deepEqual(paired([["05-05", "bolt", 1, 1.35]], [["05-06", "bolt", 1, 127.35]]), [], "two amounts that can't be one sale");
  assert.deepEqual(paired([["05-05", "bolt", 2, 10]], [["05-06", "bolt", -2, 10]]), [], "a credit is not the sale");
  assert.deepEqual(paired([["01-05", "bolt", 5, 10], ["01-05", "nut", 2, 4]], [["05-08", "bolt", 5, 10], ["05-08", "nut", 2, 4]]), [], "months apart");
});

test("the same count at a price off the usual one is asked about, and the usual price come back is not", () => {
  const usual = [["04-01", "bolt", 3, 10], ["04-02", "bolt", 7, 10], ["04-03", "bolt", 8, 10]];
  assert.equal(paired([...usual, ["04-28", "bolt", 5, 10]], [["05-09", "bolt", 5, 11]]).length, 1);
  assert.deepEqual(paired([...usual, ["04-28", "bolt", 5, 11]], [["05-09", "bolt", 5, 10]]), []);
});

test("a sale a file leaves out though it has its neighbours is asked about where the items agree", () => {
  assert.deepEqual(paired([["05-01", "bolt", 5, 10]], [["05-09", "bolt", 7, 10]]), []);
  assert.equal(paired([["05-01", "bolt", 5, 10]], [["05-09", "bolt", 7, 10]], { left: () => true }).length, 1);
});

test("a yes pairs the whole sale before any line by itself", () => {
  const had = of(["02-02", "bolt", 5, 10], ["02-02", "nut", 3, 10], ["02-09", "bolt", 6, 10]), has = of(["02-10", "bolt", 5, 10], ["02-10", "nut", 3, 10]);
  assert.deepEqual(swapsOf(had, has), { pairs: [[0, 0], [1, 1]], gone: [2] });
});

test("files with the same headings in any order are laid out alike, and nothing is said where nothing went", () => {
  assert.equal(layoutOf([["a", "Customer"], ["b", "Qty"]]), layoutOf([["b", "Qty"], ["a", "Customer"]]));
  assert.equal(wentSaid([]), "");
});

test("where the file has the rest of that day's sale just as it was, a line of it at any figure is that line", () => {
  const was = [["05-06", "bolt", 2, 10]], now = [["05-06", "bolt", 40, 10]];
  assert.deepEqual(paired(was, now), []);
  assert.equal(paired(was, now, { here: (day, who) => day === "2026-05-06" && who === "ash mill" }).length, 1);
});

test("the next order of one item is asked about only in a file that has a likelier pair", () => {
  const was = [["05-01", "bolt", 5, 10]], now = [["05-09", "bolt", 9, 10]], other = { who: "bay cab" };
  assert.deepEqual(paired(was, now), []);
  const all = twiceOf([...of(...now), ...of(["05-06", "nut", 4, 10]).map((l) => ({ ...l, ...other, j: 1 }))], [...of(...was), ...of(["05-05", "nut", 4, 10]).map((l) => ({ ...l, ...other, i: 1 }))], { last: "2026-05-06" });
  assert.deepEqual(all.map((p) => p.who), ["bay cab", "ash mill"], "the likeliest first");
});
