// "ASAP" under a day in a sheet: no day, and never lost (lib/pile_keep.js _wrote). The shop and every name are invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const board = (day, due) => ({ "Loom board.csv": `Tag #,Customer,Piece,Stage,Due\n${Array.from({ length: 8 }, (_, i) => `${7100 + i},${["Alder Mill", "Birch Weaving", "Cedar Cloth"][i % 3]},Reed,${i % 2 ? "Received" : "Winding"},${i === 2 ? due : day(i + 5)}`).join("\n")}\n` });
test("words where a day goes are kept as they were written, until a day comes", async () => {
  const s = await keptShop((day) => board(day, "ASAP")), kind = await s.kindOf("Loom board.csv"), at = async () => wordsOf(await s.screen(`thing=${kind}&key=7102`));
  assert.match(await at(), /Due “ASAP”/);
  // in software written for the list too, beside the empty box
  await s.build({ name: "Loom work", adds: [{ id: "loom_job", name: "Loom job", plural: "Loom jobs", means: "one piece on the looms", key: "tag", properties: { tag: { type: "text", means: "its number" }, customer: { type: "text", means: "who it is for" }, due: { type: "date", means: "the day it is due" } }, sheet: { tag: "Tag #", customer: "Customer", due: "Due" } }] });
  const row = (await s.rows("loom_job")).find((e) => JSON.stringify(e).includes("7102")); assert.match(JSON.stringify(row), /ASAP/);
  // a newer copy with the day in it says the day, and taken back out it says what it said
  const due = s.day(9); await s.drop(board(s.day, due)); assert.doesNotMatch(await at(), /ASAP/);
  const line = (await s.setup()).entered[kind].find((r) => String(r.tag_number) === "7102"); assert.equal(line.due, due); assert.equal(line._wrote, undefined);
});
test("an amount with no sign on it says its cents, and a size doesn't", async () => {
  const s = await keptShop((day) => ({ "Quotes out.csv": `Quote,Customer,Amount,Width,Sent\n${Array.from({ length: 8 }, (_, i) => `Q${i + 1},${["Alder Mill", "Birch Weaving", "Cedar Cloth"][i % 3]},${i === 2 ? 1875.5 : 900 + i},${i + 0.5},${day(-i)}`).join("\n")}\n` })), at = wordsOf(await s.screen(`thing=${await s.kindOf("Quotes out.csv")}&key=q3`));
  assert.match(at, /Amount 1,875\.50/); assert.match(at, /Width 2\.5 /);
});
