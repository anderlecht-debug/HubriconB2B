// What stands is worked out from the files, their order and the answers as they are now (lib/files_kept.js, lib/file_trail.js).
// Every business and figure here is made up.
//   node --test lib/files_kept.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { addFile, takeOut, voidGone } from "./file_history.js";
import { filesIn } from "./file_trail.js";
import { laidOut, movedBy, movedSaid } from "./files_kept.js";

const day = (i) => new Date(Date.UTC(2026, 2, 1 + i)).toISOString().slice(0, 10);
/** [customer, day, item, dollars, under Ref, under No, paid] as the reader gives it, before anyone has said which is the number. */
const file = (...xs) => xs.map(([who, d, what, usd, ref, no, paid], i) => ({ line: i + 2, who, when: day(d), what, qty: 1, cents: usd * 100, ...(paid ? { paid: day(paid) } : {}), marked: { under: "Ref", no: ref, also: { No: no } } }));
function sent(files, said, { answers = [], from = null } = {}) {
  let rows = from;
  for (const [i, f] of files.entries()) {
    const laid = laidOut(rows, "invoices", said, f, answers[i]);
    rows = addFile(laid.rows?.length ? { name: "x", rows: laid.rows } : null, { kind: "invoices", name: `${i}.csv`, rows: laid.fresh, n: laid.n }, answers[i] ?? {}, said, Object.keys(said).filter((k) => said[k])).rows;
  }
  return rows;
}
const seen = (rows) => rows.map((r) => [r.who, r.when, r.what, r.cents, r.invoice ?? null, r.paid ?? null, r.over?.row.cents ?? null].join("|")).sort();
const REF = { ref: true, no: false }, NO = { ref: false, no: true }, NONE = { ref: false, no: false };
const A = file(["Ash", 0, "Oil", 50, "C-1", "101"], ["Bay", 1, "Oil", 20, "C-2", "102"], ["Ash", 2, "Salt", 9, "C-1", "103"]);
// Ash's first invoice put right and dated two days on, Bay's paid, and one new
const B = file(["Ash", 2, "Oil", 40, "C-1", "101"], ["Bay", 1, "Oil", 20, "C-2", "102", 5], ["Bay", 8, "Oil", 30, "C-2", "104"]);

test("the lines carry the files they came in, whole: each is read back as it was sent", () => {
  const { base, files } = filesIn(sent([A, B], NO, { answers: [{}, { 2: true }] }));
  assert.equal(base.length, 0);
  const plain = (rows) => rows.map((r) => [r.line, r.who, r.when, r.what, r.cents, r.paid ?? null]);
  assert.deepEqual(files.map((f) => [f.n, f.name, plain(f.rows)]), [[1, "0.csv", plain(A)], [2, "1.csv", plain(B)]]);
});

test("the end depends on the files and the final answers, not on what was said in between", () => {
  const straight = seen(sent([A, B], NO, { answers: [{}, { 2: true }] }));
  assert.equal(straight.length, 4);
  // read by Ref first, with the second file's lines said to be two; then the number is No after all
  const wrong = sent([A, B], REF, { answers: [{}, { all: false }] }), laid = laidOut(wrong, "invoices", NO);
  assert.deepEqual(laid.open.map((x) => [x.file, x.line, x.wasCents, x.cents]), [["1.csv", 2, 5000, 4000]], "the pair only No shows is asked about, not lost");
  assert.deepEqual(seen(laidOut(wrong, "invoices", NO, null, { "2_2": true }).rows), straight);
  // there and back, as often as they like
  let rows = sent([A, B], NO, { answers: [{}, { 2: true }] });
  for (const said of [REF, NONE, NO, NONE, REF, NO]) rows = laidOut(rows, "invoices", said).rows;
  assert.deepEqual(seen(rows), straight);
  assert.equal(laidOut(rows, "invoices", NONE).rows.reduce((t, r) => t + r.cents, 0), 14900, "no number: all of it counts, Bay's paid line once");
});

test("a file taken out is out of every reading, and a line said to be voided stays at nothing through a changed answer", () => {
  const first = sent([A], NO), both = sent([B], NO, { from: first, answers: [{ 2: true }] });
  assert.deepEqual(seen(takeOut(both)), seen(first));
  assert.deepEqual(filesIn(takeOut(both)).files.map((f) => f.name), ["0.csv"]);
  const gone = voidGone(both, [{ no: "103", who: "Ash", day: day(2) }]), again = laidOut(laidOut(gone, "invoices", NONE).rows, "invoices", NO).rows;
  assert.equal(again.find((r) => r.what === "Salt").cents, 0);
  assert.equal(takeOut(again).find((r) => r.what === "Salt").cents, 900);
});

test("lines kept before they carried their files are what was here before, and the files since are laid over them", () => {
  const base = sent([A], NO).map(({ h: _h, ...r }) => r), rows = sent([B], NO, { from: base, answers: [{ 2: true }] });
  assert.deepEqual(seen(rows), seen(sent([A, B], NO, { answers: [{}, { 2: true }] })));
  assert.deepEqual([filesIn(rows).base.length, filesIn(rows).files.length], [3, 1]);
  assert.deepEqual(seen(laidOut(laidOut(rows, "invoices", NONE).rows, "invoices", NO).rows), seen(rows));
});

test("under a clear number nothing is carried and nothing is laid down again", () => {
  const clear = A.map(({ marked: _m, ...r }, i) => ({ ...r, invoice: String(i) })), laid = laidOut(clear, "invoices", {}, clear);
  assert.deepEqual([laid.n, laid.rows, laid.open], [0, clear, []]);
});

test("what an answer moved is said line by line, with both amounts", () => {
  const no = sent([A, B], NO, { answers: [{}, { 2: true }] }), none = laidOut(no, "invoices", NONE).rows;
  assert.equal(movedSaid(movedBy(none, no, "invoices")), "Put right: Ash, Oil, 101, $50.00 is $40.00 now.");
  assert.equal(movedSaid(movedBy(no, none, "invoices")), "Both count again: Ash, Oil, 101, $50.00 and $40.00.");
});
