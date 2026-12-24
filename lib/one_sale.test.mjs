// One sale, or two (lib/one_sale.js): what each press does to the lines, that it holds when files come again, and that it can be undone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addFile, takeOut } from "./file_history.js";
import { keptSales, knownDays, openSales, pressed, salesHtml, salesSaid, settled, toldApart, withFound } from "./one_sale.js";

const row = (n, who, day, what, cents, more = {}) => ({ line: n, who, when: `2026-${day}`, what, cents, qty: 1, ...more });
const A = [row(2, "Bay Cab", "05-04", "Nut", 2000), row(3, "Ash Mill", "05-06", "Bolt", 5000, { paid: "2026-05-08" }), row(4, "Ash Mill", "05-06", "Clip", 3000, { paid: "2026-05-08" })];
const B = [row(2, "Ash Mill", "05-11", "Bolt", 6000), row(3, "Ash Mill", "05-11", "Clip", 3000), row(4, "Cole Fab", "05-12", "Pin", 4000)];
const got = (name, rows) => ({ kind: "invoices", name, rows });
const send = (state, name, rows, sales) => {
  const all = addFile(state, got(name, rows), {}, {}, [], { pic: false, picked: true, known: knownDays(sales, "invoices") });
  all.rows = settled(all.rows, sales, "invoices");
  return { ...all, sales: keptSales(all.rows, withFound(sales, { invoices: all.did?.twice }, name), "invoices") };
};
const two = () => send({ name: "a.csv", rows: A }, "b.csv", B);
const lines = (rows) => rows.map((r) => `${r.who} ${r.when.slice(5)} ${r.what} ${r.cents}${r.paid ? " paid" : ""}`);
const press = (s, is, id = s.sales.invoices.ask[0].id) => pressed(s.rows, s.sales, "invoices", { id, is, on: "2026-05-20" });
const BOTH = ["Bay Cab 05-04 Nut 2000", "Ash Mill 05-06 Bolt 5000 paid", "Ash Mill 05-06 Clip 3000 paid", "Ash Mill 05-11 Bolt 6000", "Ash Mill 05-11 Clip 3000", "Cole Fab 05-12 Pin 4000"];

test("both count until they say, and the whole sale is one question", () => {
  const s = two();
  assert.deepEqual(lines(s.rows), BOTH);
  assert.equal(openSales(s.rows, s.sales, "invoices").length, 1);
  assert.equal(salesSaid(s.rows, s.sales, "invoices"), "1 sale may be counted twice, for Ash Mill, so the total may be too high. The question is on that page.");
});

test("one sale: the newer takes the place with the payment known, the other is kept, and Undo brings it back", () => {
  const s = two(), one = press(s, "one");
  assert.deepEqual(lines(one.rows), ["Bay Cab 05-04 Nut 2000", "Ash Mill 05-11 Bolt 6000 paid", "Ash Mill 05-11 Clip 3000 paid", "Cole Fab 05-12 Pin 4000"]);
  assert.deepEqual(one.rows.flatMap((r) => r.out ?? []).map((r) => r.cents).sort(), [3000, 5000]);
  assert.match(one.said, /^One sale: Ash Mill, \$90\.00 on May 11, 2026\. \$80\.00 on May 6, 2026 no longer counts\.$/);
  assert.equal(salesSaid(one.rows, one.sales, "invoices"), "");
  assert.ok(pressed(one.rows, one.sales, "invoices", { id: "s1", is: "one" }).say, "pressed twice does nothing");
  const back = pressed(one.rows, one.sales, "invoices", { id: "s1", is: "undo" });
  assert.deepEqual(lines(back.rows), BOTH);
  assert.equal(openSales(back.rows, back.sales, "invoices").length, 1);
});

test("two sales: both stay, and the same files never bring the question back", () => {
  const s = two(), said = press(s, "two"), was = { name: "a.csv", rows: A };
  assert.deepEqual(lines(said.rows), BOTH);
  assert.equal(send(was, "b.csv", B, said.sales).sales.invoices.ask.length, 0);
});

test("an old file sent again does not bring back the sale they said is one, and a second like it stays", () => {
  const s = two(), one = press(s, "one"), again = send({ name: s.name, rows: one.rows }, "a again.csv", A, one.sales);
  assert.deepEqual(lines(again.rows), lines(one.rows));
  const real = send({ name: "a.csv", rows: [...A, row(5, "Ash Mill", "05-06", "Clip", 3000, { paid: "2026-05-08" })] }, "b.csv", [{ ...B[0], cents: 5000 }, B[1]]), first = press(real, "one");
  assert.equal(first.rows.filter((r) => r.when === "2026-05-06").length, 1, "two alike that day: one was put right, the other is real");
  assert.equal(settled(first.rows, first.sales, "invoices"), first.rows);
});

test("taking the file back out brings back the sale it took the place of", () => {
  const s = two(), one = press(s, "one");
  assert.deepEqual(lines(takeOut(one.rows)).sort(), lines(A).sort());
  const next = send({ name: s.name, rows: one.rows }, "c.csv", [row(2, "Cole Fab", "05-12", "Pin", 4000, { paid: "2026-05-19" })], one.sales);
  assert.deepEqual(lines(takeOut(next.rows)), lines(one.rows), "a file after it leaves the answer as it was");
});

test("a question follows its sale when the sale is put right again, and ends when it goes", () => {
  const s = two(), one = press(s, "one"), sales = { invoices: { n: 2, said: [], ask: [{ id: "s2", who: "Ash Mill", lines: [{ what: "Bolt", was: { day: "2026-05-06", cents: 5000 }, now: { day: "2026-05-12", cents: 7000 } }] }] } };
  const rows = [...one.rows, row(9, "Ash Mill", "05-12", "Bolt", 7000)];
  assert.deepEqual(openSales(rows, sales, "invoices")[0].lines[0].was, { day: "2026-05-11", cents: 6000 });
  assert.equal(openSales(one.rows, sales, "invoices").length, 0);
});

test("where what they had came from a later export, which one stands is theirs to say", () => {
  const s = send({ name: "b.csv", rows: B }, "a.csv", A);
  assert.equal(s.sales.invoices.ask[0].either, true);
  assert.deepEqual(lines(press(s, "old").rows), ["Bay Cab 05-04 Nut 2000", "Ash Mill 05-11 Bolt 6000 paid", "Ash Mill 05-11 Clip 3000 paid", "Cole Fab 05-12 Pin 4000"]);
});

test("the question names the customer, both amounts and days, with one press each; staff see no amounts", () => {
  const s = two(), inputs = { rows: s.rows, setup: { sales: s.sales } }, html = salesHtml(inputs, { day: "2026-05-20" });
  assert.match(html, /Ash Mill<\/b>, Bolt and Clip|Ash Mill<\/b>, Clip and Bolt/);
  assert.match(html, /you had \$80\.00 on May 6, 2026, and b\.csv has \$90\.00 on May 11, 2026/);
  assert.deepEqual([...html.matchAll(/data-sale-is="(\w+)">([^<]+)</g)].map((m) => [m[1], m[2]]), [["one", "One sale"], ["two", "Two sales"]]);
  assert.doesNotMatch(salesHtml(inputs, { may: false }), /\$|<button/);
  assert.equal(salesHtml(inputs, { of: (who) => who === "Bay Cab" }), "");
});

test("a file with both sales settles it, and a quiet one also goes with a whole file that still has the earlier", () => {
  const s = two(), left = (sales, rows, last) => (toldApart(sales, "invoices", rows, last).invoices.ask ?? []).length;
  const quiet = { ...s.sales, invoices: { ...s.sales.invoices, ask: s.sales.invoices.ask.map((p) => ({ ...p, quiet: true })) } };
  for (const sales of [s.sales, quiet]) {
    assert.equal(left(sales, [...A, ...B]), 0, "both are in it, so they are two");
    assert.equal(left(sales, B), 1, "only the newer says nothing of the earlier");
  }
  const older = [...A, row(9, "Cole Fab", "05-30", "Pin", 700)];
  assert.equal(left(s.sales, older, "2026-05-12"), 1, "a question asked is theirs to answer");
  assert.equal(left(quiet, older, "2026-05-12"), 0);
});
