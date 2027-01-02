// Today says which save of the files it was drawn from, so a page left open can ask with one small question whether anything came in since (assets/owner-app.js
// lookAgain), over the real route. A tent hire yard: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop } from "../scripts/trial/kept_shop.mjs";

const rest = () => new Promise((r) => setTimeout(r, 15)), csv = (ids, kept = "Ada") => `Tent,Size,Kept by\n${ids.map((i) => `TN-${i},${i % 2 ? "Big" : "Small"},${kept}`).join("\n")}\n`, ids = (n, from = 10) => Array.from({ length: n }, (_, i) => from + i);
const SALES = `Invoice,Date,Customer,Item,Qty,Rate,Amount\n${ids(12).map((i) => `${900 + i},2026-05-${i},Fell Side School,Marquee,2,40.00,80.00`).join("\n")}\n`;
const since = (v) => (v.since?.rows ?? []).map((r) => r.say).join("; ");

test("the owner's open page can tell that a file from the team came in, or that a list came off the map, and asked again it says what is so now", async () => {
  const s = await keptShop({ "sales.csv": SALES, "poles.csv": `Pole,Feet\n${ids(9).map((i) => `PL-${i},${i}`).join("\n")}\n` }), look = async () => (await s.ask(null, "")).view, stamp = async (as = "") => (await s.ask(null, as, "?stamp=1")).stamp;
  await rest(); await s.drop({ "poles.csv": `Pole,Feet\n${ids(10).map((i) => `PL-${i},${i}`).join("\n")}\n` }); await s.good({ open: true }); await rest(); await s.drop({ "tents.csv": csv(ids(11)) });
  const open = await look(); assert.match(since(open), /Tents: 11 lines, new on your map/); assert.ok(open.stamp); assert.equal(open.stamp, await stamp(), "nothing came since, so nothing is asked for again");
  await rest(); await s.drop({ "tents.csv": csv(ids(12), "Bruno") }, "manager"); assert.notEqual(await stamp(), open.stamp);
  const now = await look(); assert.equal(now.stamp, await stamp()); assert.match(since(now), /Tents: 1 new line and 11 changed ones/);
  const tents = await s.kindOf("tents.csv"); await rest(); await s.good({ define: { do: "off", id: tents } }); assert.notEqual(await stamp(), now.stamp); assert.doesNotMatch(since(await look()), /Tents/);
});

test("an answer that brings Today with it brings its stamp too, and a manager's Today carries it as the owner's does", async () => {
  const s = await keptShop({ "tents.csv": csv(ids(11)) }); await rest();
  const r = await s.drop({ "tents.csv": csv(ids(12)) }); assert.equal(r.view.stamp, (await s.ask(null, "", "?stamp=1")).stamp);
  assert.equal((await s.ask(null, "manager")).view.stamp, r.view.stamp);
});
