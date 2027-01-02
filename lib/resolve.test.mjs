// The pipeline's join (lib/resolve.js; docs/build/ONTOLOGY.md, "The pipeline, measured"): a bill line with no code
// reaches its item by itself only when the two names say exactly the same; one item under two names and a name with a slip are
// offered to the owner, never joined.
import { test } from "node:test";
import assert from "node:assert/strict";
import { joinBillItems, joinedRows, nameProposals, refusals, resolveInputs, twinProposals, wordsOf } from "./resolve.js";
import { likeness, nearest, readName } from "./same_item.js";

const rows = [
  { who: "Harlow Machine", code: "BX-100", what: "Hex bolt, grade 8, box of 100" },
  { who: "Harlow Machine", code: "BX-250", what: "Hex bolt, grade 5, box of 250" },
  { who: "Ashby Tank", code: "CF-5", what: "Cutting fluid 5 gallon" },
];

test("words read the same whoever wrote them: abbreviations and quiet words make no difference", () => {
  assert.deepEqual([...wordsOf("Hex Bolt Gr 8 Bx 100")].sort(), [...wordsOf("Hex bolt, grade 8, box of 100")].sort());
});

test("a bill line with no code joins its item when one item is plainly the match, by exact name or by words", () => {
  const bills = [
    { supplier: "NORDEN", code: null, what: "Hex bolt, grade 8, box of 100" },
    { supplier: "NORDEN", code: null, what: "HEX BOLT GR 8 BX 100" },
    { supplier: "NORDEN", code: "CF-5", what: "Cutting fluid 5 gallon" },
  ];
  const got = joinBillItems(rows, bills);
  assert.deepEqual(got.bills.map((b) => b.code), ["BX-100", "BX-100", "CF-5"]);
  assert.equal(got.joined.length, 1, "the exact name needs no join to be said");
  assert.equal(got.joined[0].to, "BX-100");
  assert.equal(got.proposals.length, 0);
});

test("a line as near to two items as to one is not offered: a yes could be the wrong one", () => {
  const got = joinBillItems(rows, [{ supplier: "NORDEN", code: null, what: "Hex bolt grade box" }]);
  assert.equal(got.bills[0].code, null);
  assert.equal(got.proposals.length, 0);
});

test("another size or grade is another item, however alike the words; a supplier's short way of writing one is offered", () => {
  const got = joinBillItems(rows, ["Hex bolt, grade 5, box of 100", "Cutting fluid 55 gallon", "HX BLT GR8 100/BX"].map((what) => ({ supplier: "NORDEN", code: null, what })));
  assert.deepEqual(got.bills.map((b) => b.code), [null, null, null]);
  assert.deepEqual(got.proposals.map((p) => [p.from, p.to]), [["HX BLT GR8 100/BX", "BX-100"]]);
});

test("nothing that could be another product is joined by itself: a unit, a pack, an order, a sign, a letter it can't read", () => {
  const joins = (sold, billed) => joinBillItems([{ code: "A1", what: sold }], [{ supplier: "NORDEN", code: null, what: billed }]).joined.length;
  for (const [a, b] of [["Paint, white, gallon", "Paint white quart"], ["Hose 10 ft", "Hose 10 in"], ["Rod 5'", 'Rod 5"'], ["Grease 14 oz", "Grease 14 lb"], ["Hex nuts, box", "Hex nuts, each"], ["Bolt M8 x 20", "Bolt M20 x 8"],
    ["Hex bolt 1/2 x 5, grade 8", "Hex bolt 1/2 x 8, grade 5"], ["Reducer 2 x 1", "Reducer 1 x 2"], ["Adapter 1/2 M x 3/4 F", "Adapter 1/2 F x 3/4 M"], ["Wire, red with white stripe", "Wire, white with red stripe"],
    ["Shim .0015", "Shim .002"], ["Probe -20 F", "Probe 20 F"], ["Насос 5 kg", "Клапан 5 kg"], ["Work shirt, S", "Work shirt, L"], ["Screws, grade A", "Screws, grade B"], ["Bearing 6203-2RS", "Bearing 6203 ZZ"], ["Cable 2/0", "Cable 20"], ["Copper cable 0 AWG", "Copper cable 00 AWG"], ["Filter 007", "Filter 7"], ["Dye, blue", "Die, blue"], ["Safety glass", "Safety glasses"]]) assert.equal(joins(a, b), 0, `${a} | ${b}`);
  for (const [a, b] of [["Hex bolt, grade 8, box of 100", "HEX BOLTS GR 8 BX 100"], ["Rope, 1,000 ft", "ROPE 1000FT"], ["Tape, 2 in x 60 ft", "TAPE 2\" X 60'"], ["Rod 0.50", "ROD .5"]]) assert.equal(joins(a, b), 1, `${a} | ${b}`);
});

test("the same number of another unit, pack or size to wear is not even offered; what differs is said on the rest", () => {
  const offers = (sold, billed) => joinBillItems([{ code: "A1", what: sold }], [{ supplier: "NORDEN", code: null, what: billed }]).proposals;
  for (const [a, b] of [["Paint, white, gallon", "Paint white quart"], ["Hose 10 ft", "Hose 10 in"], ["Work shirt, blue, S", "Work shirt, blue, L"], ["Насос 5 kg", "Клапан 5 kg"]]) assert.deepEqual(offers(a, b), [], `${a} | ${b}`);
  assert.equal(offers("Hex bolt, zinc, metric", "HEX BOLT ZINC")[0].why, "only the second says “metric”");
  assert.equal(offers("Hex bolt, zinc, box of 100", "ZINC HEX BOLT 100/BX")[0].why, "the same words and numbers, in another order");
  assert.equal(offers("Epoxy, part A", "Epoxy, part B")[0].why, "only the first says “b”; only the second says “a”");
  assert.match(offers("Probe, 20 F", "Probe -20 F")[0].why, /check the sizes and the units/);
});

test("a line with no code is not offered an item whose price its cost could not be", () => {
  const sold = [{ code: "A1", what: "Hex nut, zinc, 1/2", unitCents: 100 }], bill = (unitCents) => [{ supplier: "NORDEN", code: null, what: "ZINC HEX NUT 1/2", unitCents }];
  assert.equal(joinBillItems(sold, bill(60)).proposals.length, 1);
  assert.equal(joinBillItems(sold, bill(9000)).proposals.length, 0);
});

test("a no to a part number holds after its supplier is joined to another name", () => {
  const no = refusals({ apart: ["item|1001 from harlow fastners|a1"], aliases: { supplier: { "Harlow Fastners": "Harlow Fasteners" } } });
  assert.ok(no("item", "1001 from Harlow Fasteners", "A1") && no("item", "A1", "1001 from Harlow Fastners"));
  assert.ok(!no("item", "1002 from Harlow Fasteners", "A1"));
});

test("one name under two codes is joined to neither, unless this supplier bills only one of them", () => {
  const two = [{ code: "OLD", what: "Hex bolt" }, { code: "NEW", what: "Hex bolt" }], bill = { supplier: "NORDEN", code: null, what: "Hex bolt" };
  assert.equal(joinBillItems(two, [bill]).bills[0].code, null);
  assert.equal(joinBillItems(two, [bill, { ...bill, code: "NEW" }]).bills[0].code, "NEW");
});

const line = (o) => ({ who: "Harlow Machine", when: "2026-03-01", unitCents: 2000, ...o });
test("a supplier's own part number is offered as the item it is, unless its cost says it is not", () => {
  const sold = [line({ no: "1", code: "BX-100", what: "Hex bolt, grade 8, box of 100" }), line({ no: "1", code: "CF-5", what: "Cutting fluid 5 gallon" })];
  const bill = (unitCents) => [{ supplier: "NORDEN", code: "N-7731", what: "HX BLT GR8 100/BX", unitCents, when: "2026-02-01" }];
  assert.deepEqual(twinProposals(sold, bill(1200)).map((p) => [p.from, p.said, p.to]), [["N-7731 from NORDEN", "HX BLT GR8 100/BX", "BX-100"]]);
  assert.deepEqual(twinProposals(sold, bill(12)), [], "a cost for one bolt is not the box's");
});

test("two codes on the invoices are two items, unless one took over from the other", () => {
  const two = (a, b) => twinProposals([line({ no: "1", code: "HB8", what: "Hex bolts gr 8, bx 100", when: a }), line({ no: "2", code: "BX-100", what: "Hex bolt, grade 8, box of 100", when: b })], []).map((p) => [p.from, p.to]);
  assert.deepEqual(two("2026-01-05", "2026-03-01"), [["HB8", "BX-100"]]);
  assert.deepEqual(two("2026-03-01", "2026-03-01"), []);
  const uncoded = { code: null, what: "Hex bolts gr 8, bx 100" };
  assert.equal(twinProposals([line({ no: "1", ...uncoded }), line({ no: "2", code: "BX-100", what: "Hex bolt, grade 8, box of 100" })], []).length, 1);
  assert.equal(twinProposals([line({ no: "1", ...uncoded }), line({ no: "1", code: "BX-100", what: "Hex bolt, grade 8, box of 100" })], []).length, 0, "both on one invoice");
});

test("a name one letter from a commoner one is offered from the rarer to the commoner; short names are left alone", () => {
  const r = [...Array(5)].map(() => ({ who: "Harlow Machine" })).concat([{ who: "Harow Machine" }, { who: "Ashby Tank" }, { who: "Ashby Bank" }, { who: "Corner Store 12" }, { who: "Corner Store 13" }]);
  const got = nameProposals(r, []);
  assert.deepEqual(got.map((p) => [p.kind, p.from, p.to]), [["customer", "Harow Machine", "Harlow Machine"]]);
});

test("resolveInputs fills the codes into the bills it returns and gathers every offer", () => {
  const got = resolveInputs({ rows, bills: [{ supplier: "NORDEN", code: null, what: "hex bolt grade 5 box 250" }], other: 1 });
  assert.equal(got.inputs.bills[0].code, "BX-250");
  assert.equal(got.inputs.other, 1);
  assert.equal(got.joined.length, 1);
});

test("files asked about twice are worked out once, and again when any part of them or of the setup is another thing", () => {
  const inputs = { rows: rows.map((r) => ({ ...r })), bills: [{ supplier: "NORDEN", code: null, what: "hex bolt grade 5 box 250" }], setup: {} };
  assert.equal(joinedRows(inputs), inputs, "no joins: the files as given");
  const first = resolveInputs(inputs);
  assert.equal(resolveInputs(inputs), first);
  inputs.setup = { aliases: { customer: { "Ashby Tank": "Harlow Machine" } } };
  const joined = joinedRows(inputs);
  assert.equal(joined.rows[2].who, "Harlow Machine");
  assert.equal(joinedRows(inputs), joined);
  inputs.setup.aliases.customer = { "Harlow Machine": "Ashby Tank" };
  assert.equal(joinedRows(inputs).rows[0].who, "Ashby Tank", "a join written into the same setup is seen");
  inputs.bills.push({ supplier: "NORDEN", code: null, what: "cutting fluid 5 gal" });
  assert.equal(resolveInputs(inputs).inputs.bills.length, 2, "a line added to the same file is seen");
  assert.notEqual(resolveInputs({ ...inputs }), resolveInputs(inputs), "another request's files are never answered from these");
});

test("bills that all carry a code come back as they were given, with nothing to offer", () => {
  const bills = [{ supplier: "NORDEN", code: "BX-100", what: "Hex bolt" }, { supplier: "NORDEN", code: null, what: null }];
  assert.deepEqual(joinBillItems(rows, bills), { bills, joined: [], proposals: [] });
});

test("every kind of slip is found: a letter dropped, added, changed or swapped, at the start of a word's rest and at its end", () => {
  const said = (typo) => nameProposals([{ who: "Harlow Machine" }, { who: "Harlow Machine" }, { who: typo }]).map((p) => [p.from, p.to]);
  for (const typo of ["Hrlow Machine", "Harlow Machin", "Harrlow Machine", "Harlow Machines", "Harlaw Machine", "Harlow Machina", "Hralow Machine", "Harlow Machien"]) assert.deepEqual(said(typo), [[typo, "Harlow Machine"]], typo);
  for (const far of ["Hralow Machien", "Harlow Mach", "Barlow Machine"]) assert.deepEqual(said(far), [], far);
});

test("the nearest item is the one weighing the whole pool finds, the first in the pool where two share as much", () => {
  const sizes = ["1/4", "3/8", "1/2", "5/8", "3/4"], pool = ["Hex cap screws", "Hex nuts", "Flat washers", "Ball valves"].flatMap((w) => sizes.flatMap((s) => ["zinc", "stainless", "brass"].map((g) => readName(`${w}, ${s} in, ${g}`))));
  const near = nearest(pool);
  for (const asked of ["HEX CAP SCR 3/8 SS", "ball valve 1/2 brass", "flat washer 3/4 zinc", "hex nut 5/8", "pallet"]) {
    const r = readName(asked), all = pool.map((to) => ({ to, score: likeness(r, to) })).filter((x) => x.score).sort((x, y) => y.score - x.score), got = near(r);
    assert.equal(got.score, all[0]?.score ?? 0, asked);
    assert.equal(got.best, near(r).best, `${asked}: the same asked again`);
  }
});

test("an old code is offered toward the one that took over, however many newer codes there are", () => {
  const sold = (code, what, when) => ({ who: "Harlow Machine", code, what, when, unitCents: 500, cents: 500 });
  const words = ["Anvil", "Bucket", "Chisel", "Drill", "Easel", "Funnel", "Gasket", "Hammer", "Impeller", "Jack"];
  for (const many of [1, 10, 100]) {
    const newer = Array.from({ length: many }, (_, i) => sold(`N${i}`, `${words[i % 10]} number ${i + 100}`, "2026-06-01"));
    const got = twinProposals([sold("OLD-1", "Cutting fluid 5 gallon", "2026-01-01"), ...newer, sold("NEW-1", "Cutting fluid, 5 gal", "2026-06-02")]);
    assert.deepEqual(got.map((p) => [p.from, p.to]), [["OLD-1", "NEW-1"]], `${many} newer`);
  }
});

test("one name with two kinds of company after it is asked about, the rarer toward the commoner, and never joined", () => {
  const sold = ["Harper Fabrication Co", "Harper Fabrication Co", "HARPER FABRICATION INC."].map((who) => ({ who }));
  assert.deepEqual(nameProposals(sold).map((p) => [p.kind, p.from, p.to, p.why]), [["customer", "HARPER FABRICATION INC.", "Harper Fabrication Co", "the same name, but one ends in INC and one ends in Co; 1 line beside 2"]]);
  assert.deepEqual(nameProposals([{ who: "Harper Co" }, { who: "Harper Company" }, { who: "Mill Inc" }]), []);
  const inputs = { rows: sold.map((r) => ({ ...r, code: "B", what: "Bolt" })), bills: [], setup: { apart: ["customer|harper fabrication inc.|harper fabrication co"] } };
  assert.deepEqual(resolveInputs(inputs).proposals.filter((p) => p.kind === "customer"), [], "a no is not asked again");
});

test("a bill that names one of the shop's own codes is that item, with no question, and a bare number or a word is not", () => {
  const sold = [["SPR-2YD", "2 yd poly V-box spreader"], ["PUMP-KIT", "Plow pump rebuild kit"], ["4471", "Gate hinge"], ["HOSE", "Hydraulic line made up"]].map(([code, what]) => ({ code, what, cents: 90000, qty: 1 }));
  const bill = (what) => ({ supplier: "NORDEN", code: null, what, cents: 50000, qty: 1 }), got = joinBillItems(sold, ["spr-2yd", "PUMP-KIT", "4471", "HOSE"].map(bill));
  assert.deepEqual(got.bills.map((b) => b.code), ["SPR-2YD", "PUMP-KIT", null, null]); assert.match(got.joined[0].why, /^its own code/); assert.equal(got.proposals.filter((p) => /SPR|PUMP/i.test(p.from)).length, 0);
  // said no to once, it stays apart
  assert.equal(joinBillItems(sold, [bill("SPR-2YD")], (kind, a, b) => b === "SPR-2YD").bills[0].code, null);
});
