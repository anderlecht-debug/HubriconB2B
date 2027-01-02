// Lines with no name of their own, changed in two boxes or more, in a newer sheet: paired with the line they were, or asked about, and never on the list twice (lib/line_pairs.js,
// lib/built/sheet.js lookAt, lib/pile_keep.js). A shop that rents out cranes: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../../scripts/trial/kept_shop.mjs";

const T = (means) => ({ type: "text", means }), D = (means) => ({ type: "date", means }), rest = () => new Promise((r) => setTimeout(r, 15)), csv = (head, rows) => `${head}\n${rows.map((r) => r.join(",")).join("\n")}\n`;
const FILE = "lift board.csv", HEAD = "Job,Goes,Customer,Site,Lift,Tons,Rigged,Driver,Note", WHO = ["Cobb Roofing", "Lyle Steel", "Marsh Dairy"];
/** Job 812 is on two lines, 815 on two, and every other number on one. */
const LINES = (day) => [[810, "x", "gate code 4"], [811, "x", ""], [812, "part", "slings short"], [812, "", ""], [813, "part", "two slings rigged so far"], [814, "", "call Ida first"], [815, "", ""], [815, "", "low wires"], [816, "", ""], [817, "", ""], [818, "", "back gate"]].map(([job, rigged, note], i) => [job, day(Math.floor(i / 2) + 1), WHO[i % 3], ["Mill Rd", "Dock 2", "North barn", "Quarry"][i % 4], ["Roof truss", "Boiler", "Silo ring", "Steel beam", "Air unit", "Tank"][i % 6], 3 + i, rigged, ["Ned", "Flo"][i % 2], note]);
const BOARD = { name: "Lift work", adds: [{ id: "yard_lift", name: "Yard lift", plural: "Yard lifts", means: "one lift", key: "ref", title: "lift", sheet: { job: "Job", goes: "Goes", who: "Customer", site: "Site", lift: "Lift", tons: "Tons", rigged: "Rigged", driver: "Driver", note: "Note" }, properties: { ref: T("which one, named by Hubricon if left empty"), job: T("job number"), goes: D("the day it goes"), who: T("who for"), site: T("where"), lift: T("what is lifted"), tons: { type: "number", unit: "tons", means: "tons" }, rigged: T("how far it is rigged"), driver: T("who drives"), note: T("note") } }] };
const at = (rows, job, change, nth = 0) => { let k = -1; return rows.map((r) => (r[0] === job && (k += 1) === nth ? change(r) : r)); };
const shop = async () => { const s = await keptShop((day) => ({ [FILE]: csv(HEAD, LINES(day)) })), kind = await s.kindOf(FILE), piece = await s.build(BOARD); await rest(); return { ...s, kind, piece, lines: LINES(s.day), all: async () => (await s.rows("yard_lift")).map((e) => e.row) }; };

for (const way of ["brought in from the map", "chosen inside the software"]) test(`a line changed in two boxes is the line its own number says it is, ${way}`, async () => {
  const s = await shop(), rows = [...at(s.lines, 813, (r) => r.with(6, "x").with(8, "all four rigged")), [819, s.day(9), "Cobb Roofing", "Quarry", "Steel beam", 9, "", "Flo", ""]], map = way.startsWith("brought"); if (map) await s.drop({ [FILE]: csv(HEAD, rows) });
  const ask = { piece: s.piece, n: 1, kind: "yard_lift", ...(map ? { list: s.kind } : { name: FILE, sheets: [{ name: "", text: csv(HEAD, rows) }] }) }, { look } = await s.made({ do: "sheet", ...ask });
  assert.deepEqual(look.add.map((a) => a.row.job), ["819"]); assert.deepEqual(look.ask, []); assert.deepEqual(look.missing, []);
  assert.deepEqual(look.change.map((c) => c.values.map((v) => [v.p, v.was, v.now])), [[["rigged", "part", "x"], ["note", "two slings rigged so far", "all four rigged"]]]);
  const { said } = await s.made({ do: "sheet_keep", ...ask, seal: look.seal }); assert.match(said, /1 yard lift added, 1 yard lift changed/); const all = await s.all(); assert.equal(all.length, 12); assert.deepEqual(all.filter((r) => r.job === "813").map((r) => r.rigged), ["x"]);
});
test("where a number stands on two lines, or too little is the same, it is asked about, and the main press keeps neither twice", async () => {
  const s = await shop(), rows = at(at(s.lines, 812, (r) => r.with(6, "x").with(8, "slings came")), 818, (r) => r.with(2, "Lyle Steel").with(3, "Dock 9").with(4, "Crane mast").with(5, 40).with(7, "Ned").with(8, "")); await s.drop({ [FILE]: csv(HEAD, rows) });
  const ask = { piece: s.piece, n: 1, kind: "yard_lift", list: s.kind }, { look } = await s.made({ do: "sheet", ...ask });
  assert.deepEqual(look.add, []); assert.deepEqual(look.missing, []); assert.deepEqual(look.ask.map((a) => [a.row.job, a.was.length]), [["812", 1], ["818", 1]]);
  // nothing else in the file, and it is still offered where the owner looks
  assert.match(wordsOf(await s.screen("")), /2 changed lines aren't in Lift work yet/);
  const yes = { ...ask, pairs: { all: "same" } }, two = (await s.made({ do: "sheet", ...yes })).look; assert.equal(two.change.length, 2); await s.made({ do: "sheet_keep", ...yes, seal: two.seal }); assert.equal((await s.all()).length, 11);
});
test("a list with no number of any sort: a line changed in two boxes is asked about, and a new one that only shares a customer is new", async () => {
  const head = "Out,Customer,What,How many,Driver,Back,Note", lines = (day) => Array.from({ length: 10 }, (_, i) => [day(-50 + i * 5), WHO[i % 3], ["Slings", "Shackles", "Road plates", "Spreader bar"][i % 4], 2 + i, ["Ned", "Flo"][i % 2], i % 2 ? day(-40 + i * 5) : "", i === 4 ? "one is bent" : ""]);
  const s = await keptShop((day) => ({ "gear out.csv": csv(head, lines(day)) })), kind = await s.kindOf("gear out.csv"), piece = await s.build({ name: "Gear book", adds: [{ id: "gear", name: "Loan", plural: "Loans", means: "one loan", key: "ref", title: "what", sheet: { out: "Out", who: "Customer", what: "What", many: "How many", driver: "Driver", back: "Back", note: "Note" }, properties: { ref: T("which one"), out: D("day out"), who: T("customer"), what: T("what went"), many: { type: "number", unit: "pieces", means: "how many" }, driver: T("driver"), back: D("day back"), note: T("note") } }] }); await rest();
  const was = lines(s.day), rows = [...was.slice(0, 4), was[4].with(5, s.day(-2)).with(6, "bent one kept"), ...was.slice(5, 9), [s.day(-1), WHO[0], "Road plates", 30, "Flo", "", "for the dock"]]; await s.drop({ "gear out.csv": csv(head, rows) });
  const { look } = await s.made({ do: "sheet", piece, n: 1, kind: "gear", list: kind }); assert.deepEqual(look.ask.map((a) => a.row.note), ["bent one kept"]); assert.deepEqual(look.add.map((a) => a.row.note), ["for the dock"]); assert.equal(look.missing.length, 1);
});
