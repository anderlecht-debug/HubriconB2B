// Papers against each other and beside the exports (lib/paper_match.js, lib/paper_rows.js; docs/build/PAPER.md): the
// same goods written by two businesses in their own codes, units and words, and no paper counted twice or lost. Every
// business, item and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPaper, readPaper } from "./paper.js";
import { matchPapers, provenBy } from "./paper_match.js";
import { withPapers } from "./paper_rows.js";
import { asOfOf } from "./model.js";
import { CTX, OWNER } from "../scripts/trial/papers.mjs";

const NORDEN = "Norden Fastener Co.", HARLOW = "Harlow Machine Works";
let n = 0;
const L = (code, description, qty, unit = "", unit_price = "", amount = "") => ({ code, description, qty, unit, unit_price, amount });
const paper = (kind, o) => { const p = readPaper({ kind, seller: NORDEN, buyer: OWNER, date: "2026-11-18", po_number: kind === "purchase_order" ? "" : "4471", charges: [], ...o }, CTX); return { ...p, ...checkPaper(p, CTX), state: "kept", n: ++n }; };
const bill = (lines, o = {}) => paper("bill", { number: `B-${n}`, lines, total: (lines.reduce((s, l) => s + Math.round(Number(l.amount.replace(/,/g, "") || 0) * 100), 0) / 100).toFixed(2), ...o });
const order = (lines, o = {}) => paper("purchase_order", { number: "4471", lines, ...o });
const slip = (lines, o = {}) => paper("packing_slip", { number: `S-${n}`, lines, ...o });
const said = (...ps) => { const [m] = matchPapers(ps); return { notes: m.notes.map((x) => x.says), kinds: m.notes.map((x) => x.kind), agree: m.agree }; };

test("the owner's codes on the order and the supplier's on the bill are one item when the words and every size agree", () => {
  const o = order([L("A-100", "Hex cap screw 3/8-16 x 1", "500", "EA", "0.124", "62.00"), L("A-101", "Hex cap screw 3/8-24 x 1", "200", "EA", "0.13", "26.00")]);
  assert.deepEqual(said(o, bill([L("HCS-3816", "HEX CAP SCREWS 3/8-16x1", "500", "EA", "0.124", "62.00")])), { notes: [], kinds: [], agree: ["The bill matches the order's items, quantities and prices."] });
  assert.deepEqual(said(o, bill([L("HCS-1213", "Hex cap screw 1/2-13 x 1", "50", "EA", "0.30", "15.00")])).kinds, ["not_ordered"], "another size is another item");
  assert.deepEqual(said(order([L("", "Hex cap screw 3/8-16 x 1 grade 8", "500", "EA")]), bill([L("", "Hex cap screw 3/8-16 x 1", "500", "EA", "0.124", "62.00")])).kinds, ["not_compared"], "a size one of them leaves out is not settled either way");
});

test("hundreds, dozens and boxes are set beside each other only where the paper says how many that is", () => {
  const five = bill([L("X1", "Washer", "5", "C", "12.40/C", "62.00")]), all = bill([L("X1", "Washer", "500", "C", "12.40/C", "62.00")]);
  for (const b of [five, all]) assert.deepEqual(said(b, slip([L("X1", "Washer", "500", "EA")])), { notes: [], kinds: [], agree: ["Everything billed was received."] });
  assert.deepEqual(said(five, slip([L("X1", "Washer", "4", "C")])).notes[0].includes("billed 500, received 400"), true);
  assert.deepEqual(said(bill([L("X1", "Washer", "2", "DZ", "6.00/DZ", "12.00")]), slip([L("X1", "Washer", "24", "EA")])).agree, ["Everything billed was received."]);
  const box = said(bill([L("X1", "Washer", "2", "BX", "31.00", "62.00")]), slip([L("X1", "Washer", "200", "EA")]));
  assert.deepEqual([box.kinds, box.agree], [["not_compared"], []]);
  assert.match(box.notes[0], /different units/);
});

test("an overcharge is added up a line at a time, never the dearest price on all of them", () => {
  const got = said(order([L("X1", "Reamer", "200", "EA", "5.00", "1000.00")]), bill([L("X1", "Reamer", "100", "EA", "5.00", "500.00"), L("X1", "Reamer", "100", "EA", "6.00", "600.00")]));
  assert.deepEqual(got.notes, ["Reamer: billed at $6.00, ordered at $5.00. $100.00 more on 100."]);
});

test("only what was compared is said to match", () => {
  const o = order([L("X1", "Reamer", "200", "EA")]);
  assert.deepEqual(said(o, bill([L("X1", "Reamer", "200", "EA", "5.00", "1000.00")])).agree, ["The bill matches the order's items and quantities. I had no two prices to compare."]);
  const priced = order([L("X1", "Reamer", "200", "EA", "5.00", "1000.00")]);
  assert.deepEqual(said(priced, bill([L("X1", "Reamer", "100", "EA", "5.00", "500.00")])).agree, ["Everything billed was ordered, at the order's prices."], "half of an order is not the order's quantity");
  assert.deepEqual(said(bill([L("X1", "Reamer", "", "", "", "500.00")]), slip([L("X1", "Reamer", "100", "EA")])).agree, [], "a bill with no quantity was not compared with what came");
});

test("freight on a line is not goods nobody received", () => {
  const b = bill([L("X1", "Reamer", "10", "EA", "5.00", "50.00"), L("", "Freight charge", "1", "", "12.00", "12.00")]);
  assert.deepEqual(said(b, slip([L("X1", "Reamer", "10", "EA")])), { notes: [], kinds: [], agree: ["Everything billed was received."] });
  assert.deepEqual(said(b, order([L("X1", "Reamer", "10", "EA", "5.00", "50.00")])).kinds, []);
  assert.deepEqual(said(bill([L("SL", "Shipping labels 4x6", "10", "RL", "5.00", "50.00")]), slip([L("X1", "Reamer", "10", "EA")])).kinds, ["billed_over_received"], "labels are goods");
});

test("a slip is proven one line to one: two lines of the bill are not proven by one of the slip's twice", () => {
  const S = (lines) => { const p = slip(lines); return { ...p, ...checkPaper(p, CTX) }; };
  const b = bill([L("X1", "Reamer", "10", "EA", "5.00", "50.00"), L("X2", "Drill bit", "4", "EA", "2.00", "8.00")]);
  assert.equal(provenBy(S([L("X1", "Reamer", "10"), L("X1", "Reamer", "10")]), [b]), null);
  assert.equal(provenBy(S([L("X2", "Drill bit", "4"), L("X1", "Reamer", "10")]), [b]), b);
  const two = bill([L("X1", "Reamer", "10", "EA", "5.00", "50.00"), L("X1", "Reamer", "4", "EA", "5.00", "20.00")]);
  assert.equal(provenBy(S([L("X1", "Reamer", "4"), L("X1", "Reamer", "10")]), [two]), two, "in either order");
});

test("an order's two lines of one item share what came: the second waits until it is covered too", () => {
  const o = order([L("X1", "Reamer", "100", "EA"), L("X1", "Reamer", "100", "EA")], { date: "2026-11-09" });
  const at = (...slips) => withPapers({ rows: [], bills: [], pos: [], files: {} }, [o, ...slips]).pos.map((p) => p.received);
  assert.deepEqual(at(slip([L("X1", "Reamer", "100", "EA")])), ["2026-11-18", null]);
  assert.deepEqual(at(slip([L("X1", "Reamer", "200", "EA")])), ["2026-11-18", "2026-11-18"]);
});

// ── beside the exports ──
const row = (line, when, cents, o = {}) => ({ line, supplier: "NORDEN FASTENER CO", when, what: "Fasteners", cents, ...o });
const put = (bills, ...ps) => withPapers({ rows: [], bills, pos: [], files: {} }, ps);
const one = (cents, o) => bill([L("X1", "Reamer", "1", "EA", (cents / 100).toFixed(2), (cents / 100).toFixed(2))], o);

test("each line of the export stands for one paper: two bills for the same money are two bills", () => {
  const a = one(5000, { number: "1" }), b = one(5000, { number: "2" }), got = put([row(2, "2026-11-18", 5000)], a, b);
  assert.deepEqual([got.bills.length, got.placed], [2, { [a.n]: { at: "there", day: "2026-11-18" } }]);
  assert.equal(put([row(2, "2026-11-18", 5000), row(3, "2026-11-18", 5000)], a, b).bills.length, 2);
});

test("a bill is known in the export as its lines, as one total among others that day, or entered some days later", () => {
  const b = bill([L("X1", "Reamer", "10", "EA", "5.00", "50.00"), L("X2", "Drill bit", "4", "EA", "2.00", "8.00")], { charges: [{ what: "Freight", amount: "12.00" }], total: "70.00" });
  const where = (...rows) => put(rows, b).placed?.[b.n]?.day ?? null;
  assert.equal(where(row(2, "2026-11-18", 5000), row(3, "2026-11-18", 800), row(4, "2026-11-18", 99900)), "2026-11-18", "beside another bill's lines");
  assert.equal(where(row(2, "2026-11-18", 7000), row(3, "2026-11-18", 99900)), "2026-11-18", "one line for the whole bill, beside another");
  assert.equal(where(row(2, "2026-11-21", 7000)), "2026-11-21");
  assert.equal(where(row(2, "2026-11-25", 7000)), null, "a week later is the next delivery");
  assert.equal(where(row(2, "2026-11-17", 7000)), null, "never before its own date");
  const got = put([row(2, "2026-11-18", 7000)], { ...b, apart: true });
  assert.deepEqual([got.bills.length, got.placed], [3, undefined], "the owner says it is another one");
});

test("a sale newer than the last invoice exported waits, so no customer looks lost; an older one goes in", () => {
  const sale = (date, number) => { const p = readPaper({ kind: "bill", seller: OWNER, buyer: HARLOW, number, date, lines: [L("X1", "Reamer", "1", "EA", "9.00", "9.00")], total: "9.00" }, CTX); return { ...p, ...checkPaper(p, CTX), n: ++n }; };
  const rows = [{ line: 2, who: HARLOW, invoice: "900", when: "2026-11-30", what: "Reamer", cents: 900 }], late = sale("2026-12-19", "950"), missed = sale("2026-11-20", "899");
  const got = withPapers({ rows, bills: [], pos: [], files: {} }, [late, missed]);
  assert.deepEqual(got.rows.map((r) => r.when), ["2026-11-20", "2026-11-30"]);
  assert.deepEqual(got.placed, { [late.n]: { at: "waits", day: "2026-11-30" } });
  assert.equal(asOfOf(got), "2026-11-30");
  assert.equal(withPapers({ rows: [], bills: [], pos: [], files: {} }, [late]).rows.length, 1, "with no export at all the paper is what there is");
});

test("a credit that shares its invoice's number is not taken for it, and 1001-1 is not 10011", () => {
  const p = readPaper({ kind: "credit_memo", seller: OWNER, buyer: HARLOW, number: "900", date: "2026-11-25", lines: [L("X1", "Reamer", "1", "EA", "9.00", "9.00")], total: "9.00" }, CTX), credit = { ...p, ...checkPaper(p, CTX), n: ++n };
  const at = (rows, x) => withPapers({ rows, bills: [], pos: [], files: {} }, [x]).rows.length;
  const inv = { line: 2, who: HARLOW, invoice: "900", when: "2026-11-30", what: "Reamer", cents: 900 };
  assert.equal(at([inv], credit), 2);
  assert.equal(at([inv, { ...inv, line: 3, cents: -900 }], credit), 2);
  assert.equal(at([{ ...inv, invoice: "10011" }], { ...credit, kind: "sales_invoice", number: "1001-1", lines: [{ ...credit.lines[0], cents: 900 }] }), 2);
});
