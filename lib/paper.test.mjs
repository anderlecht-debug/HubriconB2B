// Paper as rows (lib/paper.js; docs/build/PAPER.md): the arithmetic that checks a copied page, the papers against each
// other, and their lines beside the exports' own. Every paper is invented (scripts/trial/papers.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPaper, fixPaper, numberOf, readPaper, samePaper } from "./paper.js";
import { matchPapers, provenBy } from "./paper_match.js";
import { withPapers } from "./paper_rows.js";
import { ontologyOf } from "./ontology.js";
import { CTX, PAPERS } from "../scripts/trial/papers.mjs";
import { runPaperBench } from "../scripts/trial/paper_bench.mjs";

const copy = (id, i = 0) => structuredClone(PAPERS.find((p) => p.id === id).copy[i]);
let n = 0;
const kept = (c, state) => { const p = readPaper(c, CTX), k = checkPaper(p, CTX); return { ...p, ...k, state: state ?? k.state, n: ++n }; };

test("a printed number is read whatever it is printed with, and never guessed at", () => {
  assert.deepEqual(["1,200", "$0.0425", "12.40/C", "24 EA", "(3)", ".5", "", "12?", "1.2.3"].map(numberOf), [1200, 0.0425, 12.4, 24, -3, 0.5, null, null, null]);
  assert.deepEqual(["1 1/2", "1-1/2", "1/2", "12.40/100", "12.40 per C", "6.00/DZ"].map(numberOf), [1.5, 1.5, 0.5, 12.4, 12.4, 6]);
});

test("a bill priced by the hundred and the thousand, with freight, ties to the cent", () => {
  const p = kept(copy("bill_per_hundred"));
  assert.deepEqual([p.kind, p.way, p.number, p.po, p.date, p.total, p.state, p.problems], ["supplier_bill", "bought", "88213", "4471", "2026-11-18", 28155, "tied", []]);
  assert.equal(kept(copy("bill_tax_discount")).state, "tied", "a discount in brackets takes away, tax adds");
});

test("what does not add up is said, line by line, in dollars", () => {
  assert.deepEqual(kept(copy("bill_wrong_total")).problems, ["The lines come to $210.00 and the total printed is $228.00: $18.00 apart."]);
  assert.deepEqual(kept(copy("bill_line_wrong")).problems, ["Line 1: 80 at 4.85 is $388.00, and the line reads $428.00."]);
  const c = copy("bill_per_hundred");
  c.lines[0].amount = "6?.00"; c.date = "11/1?/2026";
  const p = kept(c);
  assert.equal(p.lines[0].cents, null);
  assert.ok(p.problems.some((x) => /"6\?\.00" is not an amount/.test(x)) && p.problems.some((x) => /is not a date/.test(x)), p.problems.join(" "));
});

test("which way a paper goes is told from the owner's own name, then from names their files know, and asked when neither is", () => {
  assert.equal(kept(copy("own_invoice")).kind, "sales_invoice");
  assert.equal(kept(copy("email_order")).kind, "customer_order");
  assert.equal(kept({ ...copy("bill_per_hundred"), buyer: "J. Ash, shop 2" }).way, "bought", "Norden is a supplier already");
  const p = kept({ ...copy("bill_no_codes"), buyer: "J. Ash, shop 2" });
  assert.equal(p.way, null);
  assert.match(p.problems[0], /Neither name on it is yours/);
});

test("a code that looks like one of the owner's, read with a letter for a digit, is asked about", () => {
  const c = copy("bill_per_hundred");
  c.lines[0].code = "HC5-3816";
  assert.deepEqual(kept(c).problems, ["Line 1: the code reads HC5-3816, and your files have HCS-3816."]);
});

test("a due date before its own date is a misread", () => {
  assert.match(kept({ ...copy("bill_per_hundred"), due_date: "2025-12-18" }).problems.join(), /before its own date/);
});

test("a paper with no prices waits, unless a checked one for the same order has the same items and quantities", () => {
  const slip = kept(copy("bill_and_slip_in_one", 0)), bill = kept(copy("bill_and_slip_in_one", 1));
  assert.equal(slip.state, "asks");
  assert.equal(provenBy(slip, [bill])?.n, bill.n);
  assert.equal(provenBy({ ...slip, lines: [{ ...slip.lines[0], qty: 199 }] }, [bill]), null);
  assert.equal(provenBy(slip, [{ ...bill, state: "asks" }]), null, "a paper still waiting proves nothing");
  assert.equal(provenBy(kept(copy("email_order")), [bill]), null);
});

test("the owner's corrections are checked as a fresh copy is: a figure, a line taken off, a line the copy missed", () => {
  const p = kept({ ...copy("bill_per_hundred"), lines: copy("bill_per_hundred").lines.slice(0, 2) });
  assert.equal(p.state, "asks");
  const f = fixPaper(p, { add: [{ code: "FW-38", what: "Flat washer 3/8 zinc", qty: "2,000", price: "21.50/M", amount: "43.00" }] }, CTX);
  assert.deepEqual([f.paper.state, f.paper.lines.length, f.paper.lines[2].cents], ["tied", 3, 4300]);
  assert.equal(fixPaper(kept(copy("bill_line_wrong")), { lines: [{ at: 1, amount: "388.00" }], total: "388.00" }, CTX).paper.state, "tied");
  assert.equal(fixPaper(kept(copy("bill_line_wrong")), { lines: [{ at: 1, amount: "388.00" }] }, CTX).paper.state, "asks", "the total still disagrees");
  assert.equal(fixPaper(f.paper, { lines: [{ at: 3, out: true }] }, CTX).paper.state, "asks");
  assert.match(fixPaper(p, { total: "about 300" }, CTX).bad[0], /can't be read/);
  // turned round: the same bill is one the owner sent
  assert.equal(fixPaper(p, { way: "sold" }, CTX).paper.kind, "sales_invoice");
});

test("an order, its slip and its bill side by side: what was billed and not received, and a price above the order's", () => {
  const all = [kept(copy("purchase_order")), kept(copy("packing_slip_short"), "kept"), kept(copy("bill_per_hundred"))];
  const [m, ...rest] = matchPapers(all);
  assert.equal(rest.length, 0);
  assert.deepEqual([m.po, m.papers.length], ["4471", 3]);
  assert.deepEqual(m.notes.map((x) => [x.kind, x.says]), [
    ["billed_over_received", "Hex cap screw 3/8-24 x 1: billed 1,200, received 1,000 (supplier bill 88213 beside packing slip S-70144)."],
    ["price_over_order", "Hex cap screw 3/8-24 x 1: billed at $13.15/C, ordered at $12.90/C. $3.00 more on 1,200."],
    ["short", "Hex cap screw 3/8-24 x 1: ordered 1,200, received 1,000 so far."]]);
  // a second slip brings the rest: nothing is short
  const more = copy("packing_slip_short"); more.number = "S-70171"; more.lines = [{ ...more.lines[1], qty: "200" }];
  assert.deepEqual(matchPapers([...all, kept(more, "kept")])[0].notes.map((x) => x.kind), ["price_over_order"]);
  assert.deepEqual(matchPapers([{ ...all[0], state: "asks" }, all[2]]), [], "a paper still waiting is set beside nothing");
});

test("a price above the order's is said when it comes to a dollar or more", () => {
  const po = copy("bill_tax_discount"), bill = copy("bill_tax_discount");
  const order = kept({ ...po, kind: "purchase_order", number: "4480", po_number: "", charges: [], total: "918.00" });
  bill.lines[0] = { ...bill.lines[0], unit_price: "5.10", amount: "612.00" }; bill.subtotal = "948.00"; bill.total = "974.03";
  assert.deepEqual(matchPapers([order, kept(bill)])[0].notes.map((x) => x.says), ["Flap disc 4-1/2 60 grit: billed at $5.10, ordered at $4.85. $30.00 more on 120."]);
});

test("a paper's lines join the exports' rows, once: a bill the export already carries is left out", () => {
  const bill = kept(copy("bill_per_hundred")), order = kept(copy("purchase_order")), slip = kept(copy("packing_slip_short"), "kept"), mine = kept(copy("own_invoice"));
  const got = withPapers({ rows: [], bills: [{ line: 2, supplier: "NORDEN FASTENER CO", when: "2026-10-01", what: "Bolt", cents: 100 }], pos: [], files: {} }, [bill, order, slip, mine]);
  assert.deepEqual(got.bills.slice(1).map((b) => [b.supplier, b.when, b.code, b.qty, b.cents, b.paper, b.at]), [
    ["NORDEN FASTENER CO", "2026-11-18", "HCS-3816", 500, 6200, "Supplier bill 88213", 1], ["NORDEN FASTENER CO", "2026-11-18", "HCS-3824", 1200, 15780, "Supplier bill 88213", 2], ["NORDEN FASTENER CO", "2026-11-18", "FW-38", 2000, 4300, "Supplier bill 88213", 3]],
    "under the name the export already gives the supplier");
  assert.deepEqual(got.pos.map((p) => [p.code, p.received]), [["HCS-3816", "2026-11-17"], ["HCS-3824", null], ["FW-38", "2026-11-17"]], "arrived once the slips cover it");
  assert.deepEqual(got.rows.map((r) => [r.who, r.invoice, r.cents]), [["Harlow Machine Works", "20551", 31800]]);
  const exported = bill.lines.map((l, i) => ({ line: i + 2, supplier: "Norden Fastener Co", when: bill.date, what: l.what, cents: l.cents }));
  assert.equal(withPapers({ rows: [], bills: exported, pos: [], files: {} }, [bill]).bills.length, 3, "already in the export");
  assert.equal(withPapers({ rows: [{ line: 2, who: "Harlow Machine Works", invoice: "INV-20551", when: "2026-12-11", what: "Flap disc", cents: 31800 }], bills: [], files: {} }, [mine]).rows.length, 1);
  const inputs = { rows: [], bills: [], files: {} };
  assert.equal(withPapers(inputs, [{ ...bill, state: "asks" }]), inputs, "a paper still waiting changes nothing");
});

test("a business whose only files are papers has a map, and each line names the paper it came from", () => {
  const inputs = withPapers({ rows: [], bills: [], pos: [], files: {}, setup: {} }, [kept(copy("bill_per_hundred")), kept(copy("purchase_order"))]);
  const ont = ontologyOf(inputs);
  assert.equal(ont.things("supplier").length, 1);
  assert.equal(ont.things("supplier_bill").length, 3);
  assert.ok(ont.things("purchase_order").length > 0);
  const src = ont.source(ont.things("supplier_bill")[0]);
  assert.match(JSON.stringify(src), /Supplier bill 88213, line \d/);
});

test("the same paper sent twice is known, and a different one from the same supplier is not it", () => {
  const p = kept(copy("bill_per_hundred"));
  assert.equal(samePaper([p], readPaper({ ...copy("bill_per_hundred"), number: "088213" }, CTX)), p);
  assert.equal(samePaper([p], readPaper(copy("bill_wrong_total"), CTX)), null);
});

test("the bench (scripts/trial/paper_bench.mjs): no clean bill is asked about, every misread figure or line is stopped, and a code or a date is what gets through", () => {
  const out = runPaperBench({ n: 120 });
  assert.equal(out.clean_asked, 0);
  for (const [k, v] of Object.entries(out.misreads)) { if (/code|month/.test(k)) assert.ok(v.through > 0, `${k}: said in docs/build/PAPER.md to get through`); else assert.equal(v.through, 0, k); }
});

const one = (o, l = {}) => kept({ kind: "bill", number: "1", date: "2026-12-01", seller: "Pell Abrasives", buyer: CTX.names[0], lines: [{ code: "", description: "Reamer", qty: "10", unit: "EA", unit_price: "5.00", amount: "50.00", ...l }], charges: [], subtotal: "", total: "50.00", ...o });

test("a right paper is not asked about: prices per hundred or dozen however written, no charge, a subtotal after freight, a fee that goes either way", () => {
  const right = {
    "12.40/100": one({ total: "62.00" }, { qty: "500", unit_price: "12.40/100", amount: "62.00" }), "per C": one({ total: "62.00" }, { qty: "500", unit_price: "12.40 per C", amount: "62.00" }),
    "/DZ": one({ total: "12.00" }, { qty: "24", unit_price: "6.00/DZ", amount: "12.00" }), "1-1/2": one({ total: "15.00" }, { qty: "1-1/2", unit: "HR", unit_price: "10.00", amount: "15.00" }),
    "card fee": one({ charges: [{ what: "Credit card fee", amount: "1.50" }], total: "51.50" }), "trade-in": one({ charges: [{ what: "Trade-in", amount: "20.00" }], total: "30.00" }),
    "core returned": one({ charges: [{ what: "Core returned", amount: "20.00" }], total: "30.00" }), restocking: one({ kind: "credit_memo", charges: [{ what: "Restocking fee", amount: "5.00" }], total: "45.00" }),
    "subtotal after freight": one({ charges: [{ what: "Freight", amount: "8.00" }, { what: "Tax", amount: "2.00" }], subtotal: "58.00", total: "60.00" }),
  };
  for (const [k, p] of Object.entries(right)) assert.deepEqual([k, p.problems], [k, []]);
  const free = one({ lines: [{ description: "Reamer", qty: "10", unit_price: "5.00", amount: "50.00" }, { description: "Sample disc", qty: "2", unit_price: "N/C", amount: "N/C" }] });
  assert.deepEqual([free.state, free.lines[1].cents], ["tied", 0]);
});

test("a count of cartons on a slip is not a total", () => {
  for (const total of ["12", "0.00", "3 CTNS"]) assert.deepEqual(kept({ ...copy("packing_slip_short"), total }).problems, ["It carries no prices, so there is no total to check it against. Look over the quantities."]);
});

test("a quantity with no price beside it, a charge that can't be read: asked about, and only the box put right is answered", () => {
  assert.deepEqual(one({}, { unit_price: "" }).problems, ["1 line (1) has a quantity and no price, so nothing proves I read the quantity right."]);
  assert.deepEqual(one({}, { qty: "" }).problems, ["1 line (1) has a price and no quantity."]);
  const p = one({ date: "12/?/2026", charges: [{ what: "Freight", amount: "8.?0" }], total: "58.00" });
  assert.deepEqual([p.problems, p.charges], [['Freight: "8.?0" is not an amount.', 'The date "12/?/2026" is not a date I can read.'], [{ what: "Freight", cents: null }]]);
  const half = fixPaper(p, { charges: [{ at: 1, amount: "8.00" }] }, CTX).paper;
  assert.deepEqual([half.state, half.problems], ["asks", ['The date "12/?/2026" is not a date I can read.']]);
  assert.equal(fixPaper(half, { date: "12/2/2026" }, CTX).paper.state, "tied");
  const two = one({ lines: [{ description: "Reamer", qty: "1", unit_price: "5.00", amount: "5.00" }, { description: "Disc", qty: "1?", unit_price: "5.00", amount: "50.00" }] });
  assert.deepEqual(fixPaper(two, { lines: [{ at: 1, out: true }] }, CTX).paper.problems, ['Line 1: the quantity "1?" is not a number.'], "the line after one taken off moves up with what is still unread on it");
});

test("a credit put right by hand still takes away, however the owner types it", () => {
  const p = one({ kind: "credit_memo", total: "5?.00" }, { amount: "5?.00" }), f = fixPaper(p, { lines: [{ at: 1, amount: "50.00" }], total: "50.00" }, CTX).paper;
  assert.deepEqual([f.state, f.total, f.lines[0].cents], ["tied", -5000, -5000]);
});

test("a name that can't be read can be typed in; a copy with no number is known by its figures", () => {
  const p = one({ seller: "" });
  assert.match(p.problems.join(), /who it is from/);
  const f = fixPaper(p, { who: "Pell Abrasives" }, CTX).paper;
  assert.deepEqual([f.state, f.seller], ["tied", "Pell Abrasives"]);
  assert.equal(samePaper([f], one({ number: "" })), f);
  assert.equal(samePaper([f], one({ number: "", date: "2026-12-02" })), null);
});
