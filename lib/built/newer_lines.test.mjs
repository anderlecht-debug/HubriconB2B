// "Bring in a spreadsheet" inside software that keeps a list of theirs: what left the newer sheet is named and taken out in one press or left, an emptied box is a change like
// the others, and the lines are counted and numbered as the owner counts them in the sheet. A shop that hires out scaffold: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../../scripts/trial/kept_shop.mjs";

const T = (means) => ({ type: "text", means }), FILE = "towers.csv", rest = () => new Promise((r) => setTimeout(r, 15));
const LINES = () => Array.from({ length: 10 }, (_, i) => [`T${i + 1}`, ["Narrow tower", "Wide tower"][i % 2], i % 3 ? ["Cobb Roofing", "Lyle Paint"][i % 2] : "", i % 3 ? `Bay ${i}` : "Yard"]), csv = (rows) => `Tower,Sort,With,Stands\n${rows.map((r) => r.join(",")).join("\n")}\n`;
const MINE = { name: "Tower book", adds: [{ id: "hired", name: "Tower", plural: "Towers", means: "one tower", key: "tower", sheet: { tower: "Tower", sort: "Sort", who: "With", stands: "Stands" }, properties: { tower: T("its number"), sort: T("which sort"), who: T("who has it"), stands: T("where it is") } }] };
/** T2 is deleted, nobody has T5 any more, T7 stands elsewhere, and T11 is new. */
const newer = () => [...LINES().filter((r) => r[0] !== "T2").map((r) => (r[0] === "T5" ? r.with(2, "") : r[0] === "T9" ? r.with(3, "Bay 30") : r)), ["T11", "Wide tower", "", "Yard"]];
const shop = async () => { const s = await keptShop({ [FILE]: csv(LINES()) }), kind = await s.kindOf(FILE), piece = await s.build(MINE); await rest(); return { ...s, kind, piece, names: async () => (await s.rows("hired")).map((e) => e.name).sort() }; };

for (const way of ["a newer file dropped on Hubricon and brought in from the map", "the same file chosen inside the software"]) test(`${way}: what left it is named, and the count and the lines are the sheet's own`, async () => {
  const s = await shop(), map = way.startsWith("a newer"); if (map) await s.drop({ [FILE]: csv(newer()) });
  const ask = { piece: s.piece, n: 1, kind: "hired", ...(map ? { list: s.kind } : { name: FILE, sheets: [{ name: "", text: csv(newer()) }] }) }, { look } = await s.made({ do: "sheet", ...ask });
  assert.equal(look.count.lines, 10); assert.deepEqual(look.add.map((a) => [a.row.tower, a.line]), [["T11", 11]]); assert.deepEqual(look.change.map((c) => [c.title, look.where?.[c.line] ?? c.line]), [["T9", 9]]);
  assert.deepEqual(look.clear.map((c) => [c.title, c.line, c.values.map((v) => v.p)]), [["T5", 5, ["who"]]]); assert.equal(look.on.clear, true, "an emptied box is ticked like any other change");
  assert.deepEqual(look.missing.map((m) => m.title), ["T2"]); assert.equal(look.on.drop, false);
  if (map) assert.match(wordsOf(await s.screen("")), /1 new line and 2 changed ones aren't in Tower book yet\. 1 line in Tower book is no longer in the file\./);
  // kept without the press for it, nothing is taken out; with it, in the same one press, it is
  const { said } = await s.made({ do: "sheet_keep", ...ask, seal: look.seal }); assert.match(said, /1 tower added, 2 towers changed\./); assert.ok((await s.names()).includes("T2")); assert.equal((await s.rows("hired")).find((e) => e.name === "T5").row.who ?? null, null);
  const again = (await s.made({ do: "sheet", ...ask })).look; assert.deepEqual(again.missing.map((m) => m.title), ["T2"]);
  assert.match((await s.made({ do: "sheet_keep", ...ask, drop: true, seal: again.seal })).said, /1 tower taken out/); assert.ok(!(await s.names()).includes("T2"));
});

test("a newer file that only lost a line, or only emptied a box, is offered too", async () => {
  const s = await shop(); await s.drop({ [FILE]: csv(LINES().filter((r) => r[0] !== "T2")) }); assert.match(wordsOf(await s.screen("")), /towers\.csv came in [^.]*\. 1 line in Tower book is no longer in the file\. See it and bring it in/);
});

test("a list with lines from two files says which file each line is in, and never a number that is in neither", async () => {
  const s = await shop(); await s.drop({ "towers 2.csv": csv([["T40", "Wide tower", "", "Yard"], ["T41", "Wide tower", "", "Yard"]]) });
  const { look } = await s.made({ do: "sheet", piece: s.piece, n: 1, kind: "hired", list: s.kind }); assert.deepEqual(look.add.map((a) => look.where[a.line]), ["Line 2 of towers 2.csv", "Line 3 of towers 2.csv"]);
});
