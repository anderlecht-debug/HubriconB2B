// A file with no numbers as a picture of its days (lib/file_picture.js): what is swapped, what is asked again, and what is named.
import { test } from "node:test";
import assert from "node:assert/strict";
import { doubtful, layoutOf, swapsOf, twiceOf, wentSaid } from "./file_picture.js";

const x = (day, words, cents, more = {}) => ({ who: "ash mill", day, words, code: "", cents, ...more });

test("a line at another figure or day is the nearest one put right, and one with no match goes", () => {
  const had = [{ i: 0, ...x("2026-02-02", "bolt", 100) }, { i: 1, ...x("2026-02-09", "bolt", 300) }, { i: 2, ...x("2026-02-09", "nut", 50) }];
  assert.deepEqual(swapsOf(had, [{ j: 0, ...x("2026-02-10", "bolt", 200) }]), { pairs: [[0, 1]], gone: [0, 2] });
});

test("a remembered yes is asked again where much would go, or a line of the first or last day", () => {
  const span = ["2026-02-02", "2026-02-27"], mid = x("2026-02-10", "bolt", 1);
  assert.equal(doubtful([mid, mid], span, 40), false);
  assert.equal(doubtful([mid, mid, mid], span, 8), true);
  assert.equal(doubtful([x("2026-02-27", "bolt", 1)], span, 40), true);
});

test("every earlier sale a moved one may be is named, the one paid the same day first", () => {
  const was = ["02-16", "02-17", "02-23", "02-25"].map((d, i) => ({ i, ...x(`2026-${d}`, "oil filter", 1120 + i, d === "02-17" ? { paid: "2026-02-24" } : {}) }));
  const got = twiceOf([{ j: 0, ...x("2026-03-12", "oil filter", 4256, { paid: "2026-02-24" }) }], was).map((g) => g.was[0].day);
  assert.deepEqual([got[0], got.length], ["2026-02-17", 4]);
  assert.deepEqual(twiceOf([{ j: 0, ...x("2026-05-12", "oil filter", 4256) }], was), [], "months apart is another sale");
});

test("files with the same headings in any order are laid out alike, and nothing is said where nothing went", () => {
  assert.equal(layoutOf([["a", "Customer"], ["b", "Qty"]]), layoutOf([["b", "Qty"], ["a", "Customer"]]));
  assert.equal(wentSaid([]), "");
});
