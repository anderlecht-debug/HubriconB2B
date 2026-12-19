// Round four of the proving ground (scripts/trial/worth.mjs; docs/build/PROVING.md): the invented owner acts on the
// lists built for their gaps, and what that truly brought is set beside what their own files show afterwards. These
// hold the round's footing: the world where nothing works brings nothing, and a reading of "what followed" still reads
// thousands there. When a reading is made honest, or the world learns to judge a price, one of them fails: change
// PROVING.md with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTS, NEW_ONLY, UNJUDGED, readAct, readTogether, runWorth } from "./worth.mjs";
import { GAPS } from "./gaps.mjs";
import { COMPANIES } from "./companies.mjs";
import { dateOf } from "./world.mjs";
import { PROVEN_CENTS } from "../../lib/owner_month.js";

const inv = (line, who, day, code, qty, unitCents) => ({ line, who, when: dateOf(day), code, qty, unitCents, cents: qty * unitCents });
const bill = (line, day, code, qty, unitCents, credit = false) => ({ line, supplier: "S", when: dateOf(day), code, qty, unitCents, cents: qty * unitCents, credit });

test("every gap with a list says what the owner does with a row, and a report or a price list is not acted on", () => {
  for (const g of Object.values(GAPS).flat()) if (g.spec || g.nearest) assert.ok(ACTS[g.id]?.does, g.id);
  assert.deepEqual(Object.entries(ACTS).filter(([, a]) => !a.act).map(([id]) => id), ["contract_prices", "shelves", "biggest", "price_sheets", "new_accounts"]);
  assert.deepEqual(Object.entries(ACTS).filter(([, a]) => a.unjudged).map(([id]) => id), ["contract_prices", "price_sheets"]);
});

test("what the files show after an act: orders after a ring, a first buy, a cost that came back down, each up to the day the month is decided", () => {
  const files = {
    inv: [inv(1, "A", -20, "X", 2, 1000), inv(2, "A", 12, "X", 3, 1000), inv(3, "A", 20, "Y", 1, 5000), inv(4, "A", 80, "X", 9, 1000), inv(5, "B", 14, "Y", 2, 5000), inv(6, "B", -5, "X", 1, 1000)],
    bills: [bill(1, 3, "X", 10, 800), bill(2, 17, "X", 10, 760), bill(3, 24, "X", 5, 820), bill(4, 31, "X", 1, 700, true), bill(5, 90, "X", 10, 700)],
  };
  const ring = { type: "note_late", who: "A", day: 10, month: 1 };
  // month one is decided on day 75: line 4, on day 80, is left out; line 1 was before the ring
  assert.deepEqual(readAct(ring, files), [{ line: "i2", cents: 3000 }, { line: "i3", cents: 5000 }]);
  assert.deepEqual(readAct({ ...ring, type: "note_item", item: "X" }, files), [{ line: "i2", cents: 3000 }]);
  // a first buy is read only for an account with none of the item on any invoice before: B has it, A does not
  assert.deepEqual(readAct({ type: "note_cross", who: "A", item: "Y", day: 10, month: 1 }, files), [{ line: "i3", cents: 5000 }]);
  assert.deepEqual(readAct({ type: "note_cross", who: "B", item: "X", day: 10, month: 1 }, files), []);
  // a cost under what it was on the last bill before the ask, on what was bought since; a dearer bill and a credit are not read
  assert.deepEqual(readAct({ type: "pushback", who: "S", item: "X", day: 10, month: 1 }, files), [{ line: "b2", cents: 400 }]);
  assert.deepEqual(readAct({ type: "chase", who: "A", day: 10, month: 1 }, files), []);
  // a line two acts both read is counted once
  assert.equal(readTogether([ring, { ...ring, type: "note_item", item: "X" }], files), 8000);
  assert.equal(readTogether([ring], files, 100), 17000, "to a later day when asked");
  assert.deepEqual(NEW_ONLY, ["note_cross", "pushback"]);
});

test("in the world where nothing works, acting on the lists brings nothing, and the orders that follow a ring still read as thousands", async () => {
  const r = await runWorth({ company: COMPANIES.ashgrove, seed: 101, physics: "deaf", months: 3 });
  const list = (id) => r.lists.find((l) => l.id === id);
  for (const l of r.lists) { assert.equal(l.truly, 0, l.id); assert.equal(l.made, 0, l.id); }
  for (const m of r.months) { assert.equal(m.truly, 0); assert.equal(m.made, 0); }
  // the owner rang the accounts the list showed, and most of those only late ordered again by themselves
  assert.ok(list("quiet").acts >= 10 && list("quiet").on_leaving < list("quiet").acts);
  assert.ok(list("quiet").read >= 10 * PROVEN_CENTS, `${list("quiet").read}`);
  assert.ok(r.months.some((m) => m.k > 1 && m.read >= PROVEN_CENTS), "a month after the first is read at $1,000 or more with nothing made");
  // a supplier asked takes nothing back here, and no cost comes down by itself: nothing is read
  assert.ok(list("supplier_rises").acts > 0);
  assert.equal(list("supplier_rises").read, 0);
  assert.deepEqual(r.months.map((m) => m.read_new), [0, 0, 0]);
  // the list of prices left behind is shown and not acted on, and says why
  assert.deepEqual([list("contract_prices").acts, list("contract_prices").unjudged], [0, UNJUDGED]);
  assert.ok(list("contract_prices").rows_shown > 0);
  // each list says who built it: the product from the owner's words, or by hand (round three)
  assert.deepEqual(r.lists.map((l) => [l.id, l.by, l.from_month]), [["contract_prices", "words", 1], ["quiet", "words", 1], ["late_invoices", "hand", 1], ["cutting_fluid", "words", 1], ["supplier_rises", "words", 2], ["shelves", "words", 3]]);
  assert.deepEqual([list("shelves").needs, list("shelves").acts], ["a stock count", 0]);
});
