// Round four of the proving ground (scripts/trial/worth.mjs; docs/build/PROVING.md): the invented owner acts on the
// lists built for their gaps, and what that truly brought is set beside what their own files show afterwards. These
// hold the round's footing: the world where nothing works brings nothing, and a reading of "what followed" still reads
// thousands there, while a cost that came down and a price moved read nothing there. When a reading is made honest, or
// the world answers another way, one of them fails: change PROVING.md with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTS, NEW_ONLY, PRICE, SURE, readAct, readKeeps, readTogether, runWorth } from "./worth.mjs";
import { GAPS } from "./gaps.mjs";
import { COMPANIES } from "./companies.mjs";
import { dateOf } from "./world.mjs";
import { PROVEN_CENTS } from "../../lib/owner_month.js";

const inv = (line, who, day, code, qty, unitCents) => ({ line, who, when: dateOf(day), code, qty, unitCents, cents: qty * unitCents });
const bill = (line, day, code, qty, unitCents, credit = false) => ({ line, supplier: "S", when: dateOf(day), code, qty, unitCents, cents: qty * unitCents, credit });

test("every gap with a list says what the owner does with a row; a report is read, and a list waiting on a file is not acted on", () => {
  for (const g of Object.values(GAPS).flat()) if (g.spec || g.nearest) assert.ok(ACTS[g.id]?.does, g.id);
  assert.deepEqual(Object.entries(ACTS).filter(([, a]) => !a.act).map(([id]) => id), ["shelves", "biggest", "new_accounts"]);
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

test("a price moved is read off the price paid, less the units given up, and never off what the account ordered", () => {
  const two = (who, after) => [inv(`${who}1`, who, -20, "X", 10, 1000), inv(`${who}2`, who, 0, "X", 10, 1000), ...after];
  const files = { bills: [bill(1, 3, "X", 10, 800), bill(2, 17, "X", 10, 760), bill(3, 24, "X", 5, 820), bill(4, 31, "X", 1, 700, true), bill(5, 90, "X", 10, 700)], inv: [
    // B pays the new price on the units it always bought; C gives one up; D was never moved; E buys far more, at its old price
    ...two("B", [inv("B3", "B", 20, "X", 10, 1100), inv("B4", "B", 40, "X", 10, 1100)]),
    ...two("C", [inv("C3", "C", 20, "X", 10, 1100), inv("C4", "C", 40, "X", 9, 1100)]),
    ...two("D", [inv("D3", "D", 20, "X", 10, 1000), inv("D4", "D", 40, "X", 10, 1000)]),
    ...two("E", [inv("E3", "E", 20, "X", 90, 1000), inv("E4", "E", 20, "Y", 5, 9000)]),
  ] };
  const moved = (who) => ({ type: PRICE, who, codes: ["X"], day: 10, month: 1 });
  // 6 weeks at $1 more a unit on 20 units is $20, counted at thirty days' worth
  assert.deepEqual(readAct(moved("B"), files), [{ line: "pB", cents: 1429 }]);
  // one unit given up, at the old price, comes off: $19 less $10
  assert.deepEqual(readAct(moved("C"), files), [{ line: "pC", cents: 643 }]);
  assert.deepEqual(readAct(moved("D"), files), [], "the old price still paid reads nothing");
  assert.deepEqual(readAct(moved("E"), files), [], "more ordered at the old price, and another product, read nothing");
  // in any later days: the same two kinds only, each off a price on a document
  assert.deepEqual(SURE, ["pushback", PRICE]);
  const ask = { type: "pushback", who: "S", item: "X", day: 10, month: 1 };
  assert.equal(readKeeps([ask], files, 0, 30), 400);
  assert.equal(readKeeps([ask], files, 60, 120), 1000, "a cost still down three months on is read in that month");
  assert.equal(readKeeps([moved("B"), moved("D"), { type: "note_late", who: "E", day: 10, month: 1 }], files, 10, 52), 2000);
  assert.equal(readKeeps([moved("B")], files, 0, 10), 0, "nothing before the move");
  // thirty days in which it bought less than its usual six weeks would give read nothing: the reading errs low
  assert.equal(readKeeps([moved("B")], files, 30, 60), 0);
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
  // the owner moves the prices the list shows that are truly behind; here each account refuses, and nothing is read
  // and it shows no account already on today's prices (lib/defense.js: one that bought after the others moved, still at its old price)
  assert.ok(list("contract_prices").acts > 0);
  assert.equal(list("contract_prices").left.current, 0);
  assert.equal(list("contract_prices").read, 0);
  assert.deepEqual(r.months.map((m) => [m.read_price, m.keeps, m.keeps_sure, m.read_keeps]), [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  // the rule that would count a month (lib/own_proof.js) was told every row those two lists showed, and reads nothing
  assert.ok(r.shown >= 10, `${r.shown}`);
  assert.deepEqual(r.months.map((m) => m.built), [0, 0, 0]);
  // and the product's own agent, run on each week's files (lib/agent.js): it sealed a call for each list of costs or
  // prices and each month, sent nothing, and the months it has read were credited nothing
  assert.ok(r.sealed >= 3, `${r.sealed}`);
  assert.equal(r.sent, 0);
  assert.deepEqual(r.months.map((m) => m.wired), [0, 0, 0]);
  assert.ok(r.months.every((m) => m.wired_calls >= 1 && m.wired_unread === 0), JSON.stringify(r.months.map((m) => [m.wired_calls, m.wired_unread])));
  // each list says who built it: the product from the owner's words, or by hand (round three)
  assert.deepEqual(r.lists.map((l) => [l.id, l.by, l.from_month]), [["contract_prices", "words", 1], ["quiet", "words", 1], ["late_invoices", "hand", 1], ["cutting_fluid", "words", 1], ["supplier_rises", "words", 2], ["shelves", "words", 3]]);
  assert.deepEqual([list("shelves").needs, list("shelves").acts], ["a stock count", 0]);
});

test("where suppliers and buyers answer, the rule that counts a month reads one that truly reached $1,000, told only what the lists showed", async () => {
  const r = await runWorth({ company: COMPANIES.ashgrove, seed: 101, physics: "typical", months: 4 });
  // costs that came down and prices moved, inside each month's own thirty days: what they truly brought, and what the rule read
  for (const m of r.months) assert.ok(m.built > 0 && m.built <= m.keeps_sure, `month ${m.k}: read ${m.built}, truly ${m.keeps_sure}`);
  const four = r.months[3];
  assert.ok(four.built >= PROVEN_CENTS && four.keeps_sure >= PROVEN_CENTS, `${four.built} ${four.keeps_sure}`);
  assert.ok(four.built_cost > 0 && four.built_cost <= four.built);
  // month two is the first the offer charges for, and it is not proven here: the rule does not round a month up
  assert.ok(r.months[1].built < PROVEN_CENTS && r.months[1].keeps_sure < PROVEN_CENTS);
  // as the product runs it (the agent seals what the lists show and reads each month a week after it ends): never more
  // than a list's month under $25 apart from the rule's own reading, never above what was truly brought, and the same
  // month reaches $1,000
  for (const m of r.months) assert.ok(m.wired <= m.keeps_sure && Math.abs(m.wired - m.built) <= 2500 * m.wired_calls, `month ${m.k}: wired ${m.wired}, rule ${m.built}, truly ${m.keeps_sure}`);
  assert.ok(r.months.slice(1).every((m) => m.wired > 0), "every month after the first counts something; the first brought under $25, which counts nothing");
  assert.ok(four.wired >= PROVEN_CENTS && r.months[1].wired < PROVEN_CENTS, `${four.wired} ${r.months[1].wired}`);
  assert.equal(r.sent, 0);
});
