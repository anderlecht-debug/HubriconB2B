// Two lines by one name on a list with no number for each: in a newer sheet each stays itself, whichever of them was deleted, and a line kept beside a changed one is said (lib/pile_keep.js twins).
// A shop that prints signs: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const FILE = "sign runs.csv", rest = () => new Promise((r) => setTimeout(r, 15)), csv = (rows) => `Order,Goes,Customer,Sign,How many,Cut,Note\n${rows.map((r) => r.join(",")).join("\n")}\n`, WHO = ["Aldous Cafe", "Brand Garage", "Cull Farm"];
/** Order 702 is on lines 3 and 4, by one day. */
const LINES = (day) => [[701, 1, "Window letters", 4], [702, 2, "Gate board", 2], [702, 2, "Wall board", 7], [703, 3, "Van sides", 2], [704, 4, "Gate board", 9], [705, 5, "Barn letters", 3], [706, 6, "Wall board", 30], [707, 7, "Roof sign", 1], [708, 8, "Van sides", 5]].map(([o, d, sign, n], i) => [o, day(d), WHO[o % 3], sign, n, i % 3 ? "" : "x", i % 4 ? "" : `proof ${i + 1} is signed`]);
const shop = async () => { const s = await keptShop((day) => ({ [FILE]: csv(LINES(day)) })), kind = await s.kindOf(FILE); await rest(); return { ...s, kind, lines: LINES(s.day), list: async () => (await s.setup()).entered[kind], came: async () => wordsOf(await s.screen("moved=1")) }; };

test("with the first of two lines by one name deleted, the second is still itself, now and the next time", async () => {
  const s = await shop(), [, gate, wall] = await s.list(); assert.match(wall.entry, /\(2\)$/); const fewer = s.lines.filter((r) => r[0] !== 702 || r[3] !== "Gate board"); await s.drop({ [FILE]: csv(fewer) });
  assert.deepEqual((await s.setup()).own_sheets[s.kind].changed, []); assert.deepEqual((await s.setup()).taken_out[s.kind].map((o) => [o.row.entry, o.row.sign]), [[gate.entry, "Gate board"]]); assert.deepEqual((await s.list()).filter((r) => r.order === "702").map((r) => [r.entry, r.sign]), [[wall.entry, "Wall board"]]);
  await rest(); await s.drop({ [FILE]: csv(fewer.map((r) => (r[0] === 702 ? r.with(5, "x") : r))) }); const rows = (await s.list()).filter((r) => r.order === "702"); assert.deepEqual(rows.map((r) => [r.entry, r.sign, r.cut]), [[wall.entry, "Wall board", true]]);
  // and back in the sheet, the one that was deleted is the one that was deleted
  await rest(); await s.drop({ [FILE]: csv(s.lines) }); assert.deepEqual((await s.list()).filter((r) => r.order === "702").map((r) => [r.entry, r.sign]).sort(), [[gate.entry, "Gate board"], [wall.entry, "Wall board"]].sort());
});
test("the two in another order are no change", async () => {
  const s = await shop(), [a, b, c, ...more] = s.lines; await s.drop({ [FILE]: csv([a, c, b, ...more]) }); assert.deepEqual((await s.setup()).own_sheets[s.kind].changed, []); assert.equal((await s.list()).length, 9);
});
test("names that end in a number in the sheet itself are the sheet's own", async () => {
  const bins = (a, b) => `Bin,What,How many\nBin (2),Bolts M8,${a}\nBin (3),Bolts M8,${b}\nBin (4),Nuts,70\nBin (5),Washers,90\n`, s = await keptShop({ "bins.csv": bins(5, 8) }), kind = await s.kindOf("bins.csv"); await rest(); await s.drop({ "bins.csv": bins(8, 5) });
  assert.deepEqual((await s.setup()).entered[kind].slice(0, 2).map((r) => [r.bin, r.how_many]), [["Bin (2)", 8], ["Bin (3)", 5]]);
});
test("a line that stays beside one that may be it, changed, is said to be that", async () => {
  // the owner changed it here, and then moved its day on the sheet: it has another name there now
  const s = await shop(), key = (await s.list()).find((r) => r.order === "705").entry.toLowerCase(), seen = /name="-seen" value="([^"]*)"/.exec(await s.screen(`thing=${s.kind}&key=${encodeURIComponent(key)}`))[1], r = await s.ask({ act: { name: "change", kind: s.kind, key, args: { "-seen": seen, note: "Ida has it" } } }); assert.equal(r.status, 200, r.say);
  await rest(); await s.drop({ [FILE]: csv(s.lines.map((x) => (x[0] === 705 ? x.with(1, s.day(20)) : x))) }); assert.equal((await s.list()).filter((x) => x.order === "705").length, 2);
  assert.match(await s.came(), /705, [^.]* is new in it and much like 705, [^.]*, which stays on your list as well\. If they are one, take one of them out\./);
});
