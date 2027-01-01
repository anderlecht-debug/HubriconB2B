// One supplier bill, or two (lib/one_bill.js): what each press does to the lines, that it holds when files come again, and that it can be undone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addFile, takeOut } from "./file_history.js";
import { keptBills, knownDays, openBills, pairsHtml, pressed, settled, toldApart, twiceSaid, withFound } from "./one_bill.js";

const row = (n, supplier, day, what, cents) => ({ line: n, supplier, when: `2026-${day}`, what, cents, qty: 1 });
const A = [row(2, "Bay Cab", "05-04", "Nut", 2000), row(3, "Ash Mill", "05-06", "Bolt", 5000), row(4, "Ash Mill", "05-06", "Clip", 3000)];
const B = [row(2, "Ash Mill", "05-11", "Bolt", 6000), row(3, "Ash Mill", "05-11", "Clip", 3000), row(4, "Cole Fab", "05-12", "Pin", 4000)];
const got = (name, rows) => ({ kind: "bills", name, rows });
const send = (state, name, rows, pairs) => {
  const all = addFile(state, got(name, rows), {}, {}, [], { pic: false, picked: true, known: knownDays(pairs) });
  all.rows = settled(all.rows, pairs);
  return { ...all, pairs: keptBills(all.rows, withFound(pairs, all.did?.twice, name)) };
};
const two = () => send({ name: "a.csv", rows: A }, "b.csv", B);
const lines = (rows) => rows.map((r) => `${r.supplier} ${r.when.slice(5)} ${r.what} ${r.cents}`);
const press = (s, is, id = s.pairs.ask[0].id) => pressed(s.rows, s.pairs, { id, is, on: "2026-05-20" });
const BOTH = ["Bay Cab 05-04 Nut 2000", "Ash Mill 05-06 Bolt 5000", "Ash Mill 05-06 Clip 3000", "Ash Mill 05-11 Bolt 6000", "Ash Mill 05-11 Clip 3000", "Cole Fab 05-12 Pin 4000"];

test("both count until they say, and the whole bill is one question", () => {
  const s = two();
  assert.deepEqual(lines(s.rows), BOTH);
  assert.equal(openBills(s.rows, s.pairs).length, 1);
  assert.equal(twiceSaid(s.rows, s.pairs), "1 bill may be counted twice, for Ash Mill, so the total may be too high. The question is on that page.");
});

test("one bill: the newer takes the place, the other is kept, and Undo brings it back", () => {
  const s = two(), one = press(s, "one");
  assert.deepEqual(lines(one.rows), ["Bay Cab 05-04 Nut 2000", "Ash Mill 05-11 Bolt 6000", "Ash Mill 05-11 Clip 3000", "Cole Fab 05-12 Pin 4000"]);
  assert.deepEqual(one.rows.flatMap((r) => r.out ?? []).map((r) => r.cents).sort(), [3000, 5000]);
  assert.match(one.said, /^One bill: Ash Mill, \$90\.00 on May 11, 2026\. \$80\.00 on May 6, 2026 no longer counts\.$/);
  assert.equal(twiceSaid(one.rows, one.pairs), "");
  assert.ok(pressed(one.rows, one.pairs, { id: "s1", is: "one" }).say, "pressed twice does nothing");
  const back = pressed(one.rows, one.pairs, { id: "s1", is: "undo" });
  assert.deepEqual(lines(back.rows), BOTH);
  assert.equal(openBills(back.rows, back.pairs).length, 1);
});

test("two bills: both stay, and the same files never bring the question back", () => {
  const s = two(), said = press(s, "two"), was = { name: "a.csv", rows: A };
  assert.deepEqual(lines(said.rows), BOTH);
  assert.equal(send(was, "b.csv", B, said.pairs).pairs.ask.length, 0);
});

test("an old file sent again does not bring back the bill they said is one, and a second like it stays", () => {
  const s = two(), one = press(s, "one"), again = send({ name: s.name, rows: one.rows }, "a again.csv", A, one.pairs);
  assert.deepEqual(lines(again.rows), lines(one.rows));
  const real = send({ name: "a.csv", rows: [...A, row(5, "Ash Mill", "05-06", "Clip", 3000)] }, "b.csv", [{ ...B[0], cents: 5000 }, B[1]]), first = press(real, "one");
  assert.equal(first.rows.filter((r) => r.when === "2026-05-06").length, 1, "two alike that day: one was put right, the other is real");
  assert.equal(settled(first.rows, first.pairs), first.rows);
});

test("taking the file back out brings back the bill it took the place of", () => {
  const s = two(), one = press(s, "one");
  assert.deepEqual(lines(takeOut(one.rows)).sort(), lines(A).sort());
  const next = send({ name: s.name, rows: one.rows }, "c.csv", [row(2, "Cole Fab", "05-12", "Pin", 4000)], one.pairs);
  assert.deepEqual(lines(takeOut(next.rows)), lines(one.rows), "a file after it leaves the answer as it was");
});

test("a question follows its bill when the bill is put right again, and ends when it goes", () => {
  const s = two(), one = press(s, "one"), pairs = { n: 2, said: [], ask: [{ id: "s2", who: "Ash Mill", lines: [{ what: "Bolt", was: { day: "2026-05-06", cents: 5000 }, now: { day: "2026-05-12", cents: 7000 } }] }] };
  const rows = [...one.rows, row(9, "Ash Mill", "05-12", "Bolt", 7000)];
  assert.deepEqual(openBills(rows, pairs)[0].lines[0].was, { day: "2026-05-11", cents: 6000 });
  assert.equal(openBills(one.rows, pairs).length, 0);
});

test("where what they had came from a later export, which one stands is theirs to say", () => {
  const s = send({ name: "b.csv", rows: B }, "a.csv", A);
  assert.equal(s.pairs.ask[0].either, true);
  assert.deepEqual(lines(press(s, "old").rows), ["Bay Cab 05-04 Nut 2000", "Ash Mill 05-11 Bolt 6000", "Ash Mill 05-11 Clip 3000", "Cole Fab 05-12 Pin 4000"]);
});

test("the question names the supplier, both amounts and days, with one press each; staff see no amounts", () => {
  const s = two(), inputs = { bills: s.rows, setup: { bill_pairs: s.pairs } }, html = pairsHtml(inputs, { day: "2026-05-20" });
  assert.match(html, /Ash Mill<\/b>, Bolt and Clip|Ash Mill<\/b>, Clip and Bolt/);
  assert.match(html, /you had \$80\.00 on May 6, 2026, and b\.csv has \$90\.00 on May 11, 2026/);
  assert.deepEqual([...html.matchAll(/data-bill-is="(\w+)">([^<]+)</g)].map((m) => [m[1], m[2]]), [["one", "One bill"], ["two", "Two bills"]]);
  assert.doesNotMatch(pairsHtml(inputs, { may: false }), /\$|<button/);
  assert.equal(pairsHtml(inputs, { of: (who) => who === "Bay Cab" }), "");
});

test("a file with both bills settles it, and a quiet one also goes with a whole file that still has the earlier", () => {
  const s = two(), left = (pairs, rows, last) => toldApart(pairs, rows, last).ask.length;
  const quiet = { ...s.pairs, ask: s.pairs.ask.map((p) => ({ ...p, quiet: true })) };
  for (const pairs of [s.pairs, quiet]) {
    assert.equal(left(pairs, [...A, ...B]), 0, "both are in it, so they are two");
    assert.equal(left(pairs, B), 1, "only the newer says nothing of the earlier");
  }
  const older = [...A, row(9, "Cole Fab", "05-30", "Pin", 700)];
  assert.equal(left(s.pairs, older, "2026-05-12"), 1, "a question asked is theirs to answer");
  assert.equal(left(quiet, older, "2026-05-12"), 0);
});
