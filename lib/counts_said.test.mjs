// Numbers on the owner's lists that could be money: kept from the team until the owner says what they are. The shop and every name are invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const lines = (n, of) => Array.from({ length: n }, (_, i) => of(i)).join("\n");
const FILES = (day) => ({
  "Warp list.csv": `Order,Customer,What,Pcs,Due\n${lines(8, (i) => `${410 + i},${["Alder Mill", "Birch Weaving", "Cedar Cloth"][i % 3]},throw,${[18, 6, 45, 60][i % 4]},${day(i + 3)}`)}\n`,
  "Rack count.csv": `Rack,Yarn,Standing,Spoken for,Deposit\n${lines(8, (i) => `R${i + 1},wool ${i},${90 + i},${10 + i},${100 + i}`)}\n`,
});
test("pieces down a plain list show to the whole crew, and what could be money waits for the owner's word, one press for each or for all", async () => {
  const s = await keptShop(FILES), list = await s.kindOf("Warp list.csv"), rack = await s.kindOf("Rack count.csv"), at = (k, as) => s.screen(`thing=${k}`, as);
  assert.match(wordsOf(await at(list, "warehouse")), /throw 18 /); assert.doesNotMatch(await at(list), /data-counts/);
  // the deposit speaks of money itself, so it is never asked about and never shown
  const own = await at(rack); assert.match(wordsOf(own), /Your team can't see these numbers, since they could be money\. Say what they are\. Standing 90, 91, 92, 93 Not money Dollars Spoken for/); assert.doesNotMatch(own, /data-count-said="deposit"/);
  for (const as of ["manager", "warehouse", "sales"]) assert.doesNotMatch(await at(rack, as), /data-counts/, as);
  assert.doesNotMatch(wordsOf(await at(rack, "warehouse")), /\b9[0-7]\b/);
  for (const as of ["manager", "warehouse"]) assert.ok((await s.ask({ define: { do: "count", id: rack, p: "standing" } }, as)).status >= 400, as);
  const r = await s.good({ define: { do: "count", id: rack, p: "standing" } }); assert.equal(r.said, "Your team can see Standing now.");
  const crew = wordsOf(await at(rack, "warehouse")); assert.match(crew, /\b93\b/); assert.doesNotMatch(crew, /\b10[0-7]\b/);
  await s.good({ define: { do: "count", id: rack, p: "spoken_for", money: true } }); assert.doesNotMatch(await at(rack), /data-counts/); assert.match(wordsOf(await at(rack)), /\$10/); assert.doesNotMatch(wordsOf(await at(rack, "warehouse")), /\b1[0-7]\b(?! )/);
});
test("in Settings the owner is told which lists still have such numbers", async () => {
  const s = await keptShop(FILES), r = await s.ask(null, "", "?people=1"); assert.deepEqual(r.unsure.map((u) => u.name), ["Racks"]);
  const { peoplePanel } = await import("./owner_page.js"); assert.match(wordsOf(peoplePanel(r)), /They can't see some numbers on your lists, since those could be money\. Open a list to say which are not: Racks ?\./);
});
test("a number reads with the unit their sheet gave it, and with no second one where the column says it", async () => {
  const s = await keptShop({ "Pots.csv": `House,Plant,Pot,Run hours\n${lines(9, (i) => `House ${i + 1},Plant ${i},${[3, 5, 7][i % 3]} gal,${i + 20} hours`)}\n` }), k = await s.kindOf("Pots.csv"), w = wordsOf(await s.screen(`thing=${k}`));
  assert.match(w, /House 2 Plant 1 5 gal 21 House 3/);
});
test("what the owner said a number is stays said when a newer copy of the sheet comes in", async () => {
  const s = await keptShop(FILES), rack = await s.kindOf("Rack count.csv"), at = (as) => s.screen(`thing=${rack}`, as);
  await s.good({ define: { do: "count", id: rack, p: "standing" } }); await s.good({ define: { do: "count", id: rack, p: "spoken_for", money: true } });
  await s.drop({ "Rack count.csv": `Rack,Yarn,Standing,Spoken for,Deposit\n${lines(9, (i) => `R${i + 1},wool ${i},${70 + i},${30 + i},${100 + i}`)}\n` });
  assert.doesNotMatch(await at(), /data-counts/); const crew = wordsOf(await at("warehouse")); assert.match(crew, /\b78\b/); assert.doesNotMatch(crew, /\b3[0-8]\b/); assert.match(wordsOf(await at()), /\$38/);
});
