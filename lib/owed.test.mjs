// What still stands on an order, line by line (lib/owed.js), on invented lines, and what each screen then says is owed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { balances, owedOf } from "./owed.js";
import { readAnyFile } from "./owner_route.js";
import { ontologyOf } from "./ontology.js";
import { ask } from "./ask.js";

const L = (what, cents, more = {}) => ({ who: "Ash Mill", when: "2026-05-04", what, cents, qty: Math.sign(cents), line: 2, ...more }), PAID = { paid: "2026-05-06" };
const say = (...lines) => { const o = owedOf(lines); return [o.paid, o.open, o.left]; };

test("a payment is the line's it stands on, and spreads only over what is plainly one invoice", () => {
  const no = { invoice: "101" }, ref = { invoice: "C-1", marked: { under: "Ref", no: "C-1" } }, sure = { invoice: "7", marked: { under: "Ref", no: "7", sure: true } };
  assert.deepEqual(say(L("Bolt", 2000, PAID), L("Nut", 3000)), [null, true, 3000], "no number: the other line is still owed");
  assert.deepEqual(say(L("Bolt", 2000, { ...PAID, ...ref }), L("Nut", 3000, ref)), [null, true, 3000], "a heading that only suggests a number");
  assert.deepEqual(say(L("Bolt", 2000, { ...PAID, ...no }), L("Nut", 3000, no)), ["2026-05-06", null, null], "one invoice, its paid day on the first line");
  assert.deepEqual(say(L("Bolt", 2000, { ...PAID, ...sure }), L("Nut", 3000, sure)), ["2026-05-06", null, null], "the same under a heading they said is the number");
  assert.deepEqual(say(L("Bolt", 2000, { ...PAID, ...no }), L("Nut", 3000, { ...no, when: "2026-05-09" })), [null, true, 3000], "one invoice billed over two days, one of them paid");
  assert.deepEqual(say(L("Bolt", 2000), L("Nut", 3000)), [null, null, null], "nothing paid: the other orders say whether that means open");
});

test("a credit stands by itself till it is paid out or used, and a discount goes with its invoice", () => {
  const no = { invoice: "102" };
  assert.deepEqual(say(L("Pin", 5000, { ...PAID, ...no }), L("Pin", -2000, { ...no, when: "2026-05-09" })), ["2026-05-06", true, -2000], "against a paid invoice: they are owed it");
  assert.deepEqual(say(L("Pin", 5000, { ...PAID, ...no }), L("Pin", -2000, no)), ["2026-05-06", true, -2000], "on the same day");
  assert.deepEqual(say(L("Pin", 5000, PAID), L("Pin", -2000)), ["2026-05-06", true, -2000], "with no number, on a paid invoice's day");
  assert.deepEqual(say(L("Pin", 5000, no), L("Pin", -2000, { ...PAID, ...no })), [null, true, 5000], "a credit used does not pay the invoice");
  assert.deepEqual(say(L("Pin", 5000, { ...PAID, ...no }), L("Less 10%", -500, { ...no, qty: null })), ["2026-05-06", null, null], "a discount is a part of its invoice");
});

test("a Balance column decides, where its figures can be what is left", () => {
  assert.deepEqual(say(L("Bolt", 2000, { ...PAID, owing: 500 }), L("Nut", 3000, { owing: 0 })), [null, true, 500]);
  assert.deepEqual(say(L("Bolt", 2000, { owing: 0 }), L("Nut", 3000, { owing: 0 })), [null, false, null]);
  const rows = [2000, 3000, 4000].map((cents, i) => ({ who: "Ash Mill", line: i + 2, cents }));
  assert.deepEqual(balances(rows, { 2: 0, 3: 3000, 4: 1000 }), [0, 3000, 1000]);
  assert.equal(balances(rows, { 2: 2000, 3: 5000, 4: 9000 }), null, "a running balance is not what is left");
  const one = rows.map((r) => ({ ...r, invoice: "101" }));
  assert.deepEqual(balances(one, { 2: 3500, 3: 3500, 4: 3500 }), [2000, 1500, 0], "the invoice's one balance, on each of its lines");
  assert.deepEqual(balances(one, { 2: 9000 }), [2000, 3000, 4000], "or on its first alone");
});

test("a file's words to the last screen: what is left is what is said, not the whole invoice", () => {
  const text = "Customer,Invoice Date,Due Date,Paid Date,Product,Amount,Balance\nAsh Mill,2026-05-04,2026-06-03,2026-05-06,Bolt,20,0\nAsh Mill,2026-05-04,2026-06-03,,Nut,30,30\nBay Cab,2026-05-05,2026-06-04,,Pin,40,15";
  const got = readAnyFile(text), ont = ontologyOf({ rows: got.rows });
  assert.deepEqual(got.read.headings.find(([k]) => k === "owing"), ["owing", "Balance"]);
  assert.deepEqual(ont.things("customer").map((c) => [c._title, c.open_usd]), [["Ash Mill", 30], ["Bay Cab", 15]]);
  assert.deepEqual(ont.things("order").map((o) => o.left_usd), [30, 15]);
  assert.match(JSON.stringify(ask("who owes me money", { inputs: { rows: got.rows }, ont, today: "2026-06-15", seat: { full: true } }).say), /\$45/);
  assert.deepEqual(ont.things("payment").map((p) => p.amount_usd), [20], "a payment with no day on it is no payment to list");
});
