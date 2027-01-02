// A newer copy of a list is read the way the first one was: a column of words keeps its words, whatever the newer copy alone would pass for (lib/pile_own.js asBefore).
// A shop that fires pottery for others: every name, number and word is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const WHO = ["Alder Studio", "Birch Clay", "Cedar Pots"], csv = (head, rows) => `${head}\n${rows.map((r) => r.join(",")).join("\n")}\n`;
const LOADS = ["x", "x", "", "part", "x", "", "", ""], load = (fired) => csv("Load,Customer,Ware,Fired,Shelves", fired.map((f, i) => [`L${30 + i}`, WHO[i % 3], i % 2 ? "Bowls" : "Mugs", f, 4 + i]));
const BROKE = ["half", "no", "yes", "yes", "half", "no", "yes"], broke = (again) => csv("Ticket,Customer,What broke,Fire again?", again.map((a, i) => [`T${500 + i}`, WHO[i % 3], i % 2 ? "Glaze ran" : "Cracked", a]));
const col = async (s, kind, p, key) => Object.fromEntries((await s.setup()).entered[kind].map((r) => [r[key], r[p] ?? ""]));

test("words that a newer copy alone would read as yes and no stay the words they are", async () => {
  const s = await keptShop({ "Kiln loads.csv": load(LOADS), "Broken ware.csv": broke(BROKE) }), loads = await s.kindOf("Kiln loads.csv"), tickets = await s.kindOf("Broken ware.csv");
  // the load that was half fired is fired now, and nobody is halfway any more
  const fired = LOADS.with(3, "x"), again = BROKE.map((a) => (a === "half" ? "yes" : a));
  await s.drop({ "Kiln loads.csv": load(fired), "Broken ware.csv": broke(again) });
  assert.deepEqual(Object.values(await col(s, loads, "fired", "load")), fired); assert.deepEqual(Object.values(await col(s, tickets, "fire_again", "ticket")), again);
  const last = (await s.setup()).own_sheets; assert.deepEqual(last[loads].changed.map((c) => [c.key, c.values]), [["l33", [{ p: "fired", was: "part", now: "x" }]]]); assert.deepEqual(last[tickets].changed.map((c) => c.key), ["t500", "t504"]);
  assert.match(wordsOf(await s.screen(`thing=${loads}&key=l33`)), /Fired x/);
  // and in software that keeps the list, where a note said "What you wrote is kept" of a word nobody wrote
  const more = await s.build({ name: "Kiln work", adds: [{ id: "firing", name: "Firing", plural: "Firings", means: "one load", key: "load", sheet: { load: "Load", ware: "Ware", fired: "Fired" }, properties: { load: { type: "text", means: "its number" }, ware: { type: "text", means: "what is in it" }, fired: { type: "text", means: "how far it is fired", choices: ["part", "x"] } } }] });
  assert.ok(more); assert.deepEqual((await s.rows("firing")).map((e) => e.row.fired ?? "").sort(), fired.toSorted());
});
test("a column of figures or days stays one where a newer copy says words in it, and the words are kept", async () => {
  const day = (n) => `3/${n + 13}/26`, list = (qty, due) => csv("Order,Customer,Tiles,Due", qty.map((q, i) => [`R${i + 1}`, WHO[i % 3], q, due[i]])), s = await keptShop({ "Tile orders.csv": list([40, 60, 80, "", 20, 30], [0, 1, 2, 3, 4].map(day).concat("")) }), kind = await s.kindOf("Tile orders.csv");
  await s.drop({ "Tile orders.csv": list(["40", "60 or so", "ask Ida", "a few", "ask Ida", "30"], ["ask Ida", "when dry", "when dry", "no rush", day(4), "no rush"]) });
  const rows = (await s.setup()).entered[kind]; assert.deepEqual(rows.map((r) => r.tiles ?? null), [40, 60, 80, null, 20, 30]); assert.equal((await s.setup()).kinds[kind].properties.tiles.type, "number");
  assert.equal(rows[0].due, "2026-03-13"); assert.match(wordsOf(await s.screen(`thing=${kind}&key=r4`)), /Tiles “a few”/); assert.match(wordsOf(await s.screen(`thing=${kind}&key=r6`)), /Due “no rush”/);
});
test("a list with a long name and a column called By comes in, whatever its file is called", async () => {
  const s = await keptShop((day) => ({ "organ visits last 300 days.csv": csv("Date,Organ,What was done,By", Array.from({ length: 9 }, (_, i) => [day(-i * 9), WHO[i % 3], "Tuned the reeds", ["Ivo", "Maud"][i % 2]])) })), kind = await s.kindOf("organ visits last 300 days.csv"), rows = (await s.setup()).entered[kind];
  assert.equal(rows.length, 9); assert.ok(rows.every((r) => Object.values(r).includes("Ivo") || Object.values(r).includes("Maud")));
});
