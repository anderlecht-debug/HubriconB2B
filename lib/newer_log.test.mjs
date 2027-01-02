// A newer copy of a log that lost its oldest line, and a log cut to its last months: what each empties, takes off and says, over the real route (lib/pile_keep.js wholeOf).
// A shop that looks after church organs: every name, day and word is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const FILE = "organ visits.csv", ORGANS = ["St Brannock", "Hollin Chapel", "Quarry Road", "Tarn Abbey"], rest = () => new Promise((r) => setTimeout(r, 15));
const LINES = (day) => Array.from({ length: 14 }, (_, i) => [day(-300 + i * 20), ORGANS[i % 4], ["Tuned the reeds", "New bellows", "Cleaned pipes"][i % 3], ["Ivo", "Maud"][i % 2], i % 2 ? day(60 + i) : "", i % 5 === 1 ? "pedal sticks" : ""]);
const csv = (rows) => `Date,Organ,What was done,By,Next visit,Note\n${rows.map((r) => r.join(",")).join("\n")}\n`;
const shop = async () => { const s = await keptShop((day) => ({ [FILE]: csv(LINES(day)) })), kind = await s.kindOf(FILE); await rest(); const list = async () => (await s.setup()).entered[kind]; return { ...s, kind, lines: LINES(s.day), list, on: async (d) => (await list()).find((r) => r.date === d), came: async () => wordsOf(await s.screen("moved=1")) }; };
/** The visit on line 7 has no next one any more, and nothing is said of the pedal on line 6. */
const emptied = (rows) => rows.map((r, i) => (i === 7 ? r.with(4, "") : i === 6 ? r.with(5, "") : r));

test("a log that lost only its oldest line is a whole copy: the line comes off, and a box emptied in it is emptied here", async () => {
  const s = await shop(), [first] = s.lines; await s.drop({ [FILE]: csv([...emptied(s.lines).slice(1), [s.day(-5), "Tarn Abbey", "Tuned the reeds", "Ivo", "", ""]]) });
  assert.equal((await s.on(s.lines[7][0])).next_visit ?? null, null); assert.equal((await s.on(s.lines[6][0])).note ?? null, null); assert.equal(await s.on(first[0]), undefined); assert.equal((await s.list()).length, 14);
  const came = await s.came(); assert.match(came, /St Brannock, [^.]* isn't in this file any more, so it came off your list/); assert.match(came, /Emptied Note, which said “pedal sticks”/);
});
test("a log cut to its last months keeps what happened before them, and a box emptied in a line it has is emptied all the same", async () => {
  const s = await shop(); await s.drop({ [FILE]: csv(emptied(s.lines).slice(5)) });
  assert.equal((await s.list()).length, 14); assert.ok(await s.on(s.lines[0][0])); assert.equal((await s.on(s.lines[7][0])).next_visit ?? null, null); assert.equal((await s.on(s.lines[6][0])).note ?? null, null);
  assert.match(await s.came(), /5 lines from organ visits\.csv aren't in it, and stay on your list/);
  await s.good({ drop: { do: "out" } }); assert.equal((await s.on(s.lines[6][0])).note, "pedal sticks");
});
test("one line short under a name that says it is the last so many days, a log is a part, and its oldest line stays", async () => {
  const s = await keptShop((day) => ({ "organ visits last 300 days.csv": csv(LINES(day)) })), lines = LINES(s.day), kind = await s.kindOf("organ visits last 300 days.csv"); await rest();
  await s.drop({ "organ visits last 300 days.csv": csv(lines.slice(1)) }); assert.equal((await s.setup()).entered[kind].length, 14);
});
test("a part of a list empties nothing, and says which boxes are empty in it", async () => {
  const s = await shop(); await s.drop({ [FILE]: csv(emptied(s.lines).slice(5, 9)) }); assert.equal((await s.list()).length, 14); assert.equal((await s.on(s.lines[6][0])).note, "pedal sticks"); assert.equal((await s.on(s.lines[7][0])).next_visit, s.lines[7][4]);
  assert.match(await s.came(), /2 boxes are empty in it, and stay as they were on your list: Quarry Road, [^.;]*: note; Tarn Abbey, [^.;]*: next visit\./);
});
