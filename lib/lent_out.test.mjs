// "Cylinders at Ridgeline": what came back is not with them, on a list that came in and in software that keeps it, with no day anything is due back (lib/ask_own.js, lib/line_over.js lends).
import { test } from "node:test";
import assert from "node:assert/strict";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const CRATES = (day) => `Crate no,Wood,Where is it,Out since,Came back\nC-1,oak,Ridge Cellars,${day(-40)},\nC-2,pine,Ridge Cellars,${day(-70)},${day(-20)}\nC-3,oak,Hollow Farm,${day(-12)},\nC-4,ash,Ridge Cellars,,\nC-5,oak,,,`;
const NO = { type: "text" };
const PIECE = { name: "Crates out", adds: [{ id: "crate_out", name: "Crate", plural: "Crates", means: "one crate we lend out", key: "no", properties: { no: { ...NO, means: "its number" }, who: { ...NO, means: "who has it" }, since: { type: "date", means: "out since" }, back: { type: "date", means: "came back" } }, sheet: { no: "Crate no", who: "Where is it", since: "Out since", back: "Came back" } }] };

test("what came back is left out of who has it and said, on the list they sent", async () => {
  const s = await keptShop((day) => ({ "Crates.csv": CRATES(day) })), at = async (q) => wordsOf(await s.screen(`q=${encodeURIComponent(q)}`));
  const now = await at("crates at Ridge Cellars"); assert.match(now, /\b2 crates\b/i, now); assert.match(now, /Not counted: 1 crate that came back \(C-2\)\./);
  assert.match(now, /C-1/); assert.match(now, /C-4/, "one with no day out is not lost");
  assert.match(await at("crates Ridge Cellars has had"), /\b3 crates\b/i);
});

test("and in the software that keeps them", async () => {
  const s = await keptShop((day) => ({ "Crates.csv": CRATES(day) }));
  await s.build(PIECE); const now = wordsOf(await s.screen(`q=${encodeURIComponent("crates at Ridge Cellars")}`));
  assert.match(now, /\b2 crates\b/i, now); assert.match(now, /Not counted: 1 crate that came back \(C-2\)\./);
});

test("an answer stands alone: no second, smaller count of the same things under it", async () => {
  const s = await keptShop((day) => ({ "Crates.csv": CRATES(day) })), at = async (q) => wordsOf(await s.screen(`q=${encodeURIComponent(q)}`));
  const said = await at("crates at Ridge Cellars"); assert.doesNotMatch(said, /\d+ found for/, said);
  await s.build(PIECE); const live = await at("crates at Ridge Cellars"); assert.doesNotMatch(live, /\d+ found for/, live);
  assert.match(await at("C-3"), /1 found for “C-3”|C-3/, "a name alone is still found");
});
