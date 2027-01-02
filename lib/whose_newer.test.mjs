// A newer copy of the owner's sheet sent by somebody who may not take a line out: it adds and changes, and takes nothing off and empties nothing, and they are told
// (lib/pile_keep.js, lib/stands_on.js ownersAlone), over the real route. A scaffold hire yard: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const FILE = "harnesses.csv", rest = () => new Promise((r) => setTimeout(r, 15));
const LINES = (day) => Array.from({ length: 12 }, (_, i) => [`HN-${String(i + 1).padStart(2, "0")}`, ["Full body", "Chest", "Seat"][i % 3], ["Ada", "Bruno", "Cleo"][i % 3], day(i + 2), i % 2 ? "out" : "in"]);
const csv = (rows) => `Tag,Harness,Kept by,Check by,Status\n${rows.map((r) => r.join(",")).join("\n")}\n`;
/** HN-10 to HN-12 are left out, HN-02 has nobody's name and no status, HN-04 is another person's, and HN-20 is new. */
const shorter = (rows) => [...rows.slice(0, 9).map((r) => (r[0] === "HN-02" ? r.with(2, "").with(4, "") : r[0] === "HN-04" ? r.with(2, "Dov") : r)), ["HN-20", "Seat", "Dov", rows[0][3], "in"]];
const shop = async (from = "") => {
  const s = await keptShop((day) => (from ? { "ladders.csv": `Ladder,Feet,Kept by\n${Array.from({ length: 10 }, (_, i) => `LD-${i + 1},${10 + i},Ada`).join("\n")}\n` } : { [FILE]: csv(LINES(day)) })); if (from) { await rest(); await s.drop({ [FILE]: csv(LINES(s.day)) }, from); }
  const kind = await s.kindOf(FILE), list = async () => (await s.setup()).entered[kind];
  return { ...s, kind, lines: LINES(s.day), list, tags: async () => (await list()).map((r) => r.tag), one: async (tag) => (await list()).find((r) => r.tag === tag) };
};
const ALL = LINES(() => "").map((r) => r[0]);

test("a manager's shorter copy of the owner's sheet adds and changes, and takes no line off and empties no box", async () => {
  const s = await shop(); await rest(); await s.drop({ [FILE]: csv(shorter(s.lines)) }, "manager");
  assert.deepEqual(await s.tags(), [...ALL, "HN-20"]); assert.equal((await s.one("HN-04")).kept_by, "Dov");
  const two = await s.one("HN-02"); assert.equal(two.kept_by, "Bruno"); assert.equal(two.status, "out"); assert.equal(((await s.setup()).taken_out?.[s.kind] ?? []).length, 0);
});

test("they are told on the map they land on and in What came in: how many lines aren't in it, and that only the owner takes one out", async () => {
  const s = await shop(); await rest(); await s.drop({ [FILE]: csv(shorter(s.lines)) }, "manager"); const says = /3 lines on your list aren't in this copy: HN-10, HN-11 and HN-12\. Only the owner can take a line out, so they stay\. 2 boxes are empty in this copy, so what was in them stays\./;
  // on the card over the map, before anything on it is opened
  const map = await s.screen("", "manager"), card = map.slice(map.indexOf("data-pile aria-label")); assert.match(wordsOf(card.slice(0, card.indexOf("<details"))), says);
  assert.match(wordsOf(await s.screen("")), /3 lines on your list aren't in this copy: HN-10, HN-11 and HN-12\. They stay until you take them out\./, "and the owner is told it as the owner");
  assert.match(wordsOf(await s.screen("moved=1", "manager")), /3 lines on your list aren't in this copy/);
  const own = wordsOf(await s.screen("moved=1")); assert.match(own, /Changed Kept by from “Ada” to “Dov”/i); assert.doesNotMatch(own, /came off your list/);
});

test("the owner's own copy after it takes them off as before, under the manager's file name too, and they go back in one press", async () => {
  for (const name of [FILE, "harnesses (2).csv"]) {
    const s = await shop(); await rest(); await s.drop({ [name]: csv(shorter(s.lines)) }, "manager"); await rest(); await s.drop({ [FILE]: csv(shorter(s.lines)) });
    assert.deepEqual(await s.tags(), [...ALL.slice(0, 9), "HN-20"], name); assert.equal((await s.one("HN-02")).kept_by ?? null, null, name);
    const out = (await s.setup()).taken_out[s.kind]; assert.deepEqual(out.map((o) => o.row.tag), ["HN-10", "HN-11", "HN-12"]);
    const back = await s.ask({ act: { name: "put_back", kind: s.kind, key: "hn-10", args: { "-at": out[0].at } } }); assert.equal(back.status, 200, back.say); assert.ok(await s.one("HN-10"));
  }
});

test("taken back out, a manager's copy leaves the list just as it was", async () => {
  const s = await shop(), before = await s.list(); await rest(); await s.drop({ [FILE]: csv(shorter(s.lines)) }, "manager"); assert.notDeepEqual(await s.list(), before);
  await s.good({ drop: { do: "out" } }, "manager"); assert.deepEqual(await s.list(), before);
});

test("a list only the manager sent is theirs to shorten, until the owner's software reads it", async () => {
  const s = await shop("manager"); await rest(); await s.drop({ [FILE]: csv(shorter(s.lines)) }, "manager");
  assert.deepEqual(await s.tags(), [...ALL.slice(0, 9), "HN-20"]); assert.equal((await s.one("HN-02")).kept_by ?? null, null);
  const t = await shop("manager"); await t.build({ name: "Yard board", reads: { [t.kind]: ["tag", "status"] }, adds: [{ id: "visit", name: "Visit", plural: "Visits", means: "one visit", key: "code", properties: { code: { type: "text", means: "its code" } } }] });
  await rest(); await t.drop({ [FILE]: csv(shorter(t.lines)) }, "manager"); assert.deepEqual(await t.tags(), [...ALL, "HN-20"]);
});

test("the owner answering a question about a manager's copy doesn't make it the owner's", async () => {
  const s = await shop(), odd = shorter(s.lines).map((r, i) => r.with(3, `0${(i % 8) + 1}/0${(i % 6) + 2}/2026`)); await rest(); await s.drop({ [FILE]: csv(odd) }, "manager");
  const ask = (await s.setup()).drop.asks[0]; assert.ok(ask, "its days can be read two ways, so it is asked"); await s.good({ drop: { do: "answer", id: ask.id, value: ask.options[0].v } });
  assert.deepEqual(await s.tags(), [...ALL, "HN-20"]); assert.equal((await s.one("HN-02")).kept_by, "Bruno");
});
