// A newer copy of a whole sheet is the truth about its own lines: a box emptied in it, a line deleted from it, capitals and line numbers, over the real route
// (lib/pile_keep.js). A piano hire shop: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const FILE = "pianos.csv", HEAD = "Tag,Piano,Out to,Went out,Due back,Status,Came back ok,Note", rest = () => new Promise((r) => setTimeout(r, 15));
const LINES = (day) => Array.from({ length: 12 }, (_, i) => [`PN-${String(i + 1).padStart(2, "0")}`, ["Upright walnut", "Baby grand black", "Spinet oak"][i % 3], ...(i % 2 ? [["Orchard School", "Tern Hall", "Vale Church"][i % 3], day(-20 - i), day(i + 2), "out"] : ["", "", "", "in"]), ["Yes", "yes", "Scratched lid"][i % 3], i === 3 ? "bench missing" : ""]);
const csv = (rows, head = HEAD) => `${head}\n${rows.map((r) => r.join(",")).join("\n")}\n`, home = (r) => [r[0], r[1], "", "", "", "in", r[6], "back Monday"];
const shop = async () => { const s = await keptShop((day) => ({ [FILE]: csv(LINES(day)) })), kind = await s.kindOf(FILE); return { ...s, kind, lines: LINES(s.day), list: async () => (await s.setup()).entered[kind], one: async (tag) => (await s.setup()).entered[kind].find((r) => r.tag === tag), came: async () => wordsOf(await s.screen("moved=1")), act: (action, key, args = {}, as = "") => s.ask({ act: { name: action, kind, key, args } }, as) }; };
/** PN-04 and PN-06 came home, PN-08 is deleted, and there is a new one at the foot. */
const newer = (rows) => [...rows.filter((r) => r[0] !== "PN-08").map((r) => (["PN-04", "PN-06"].includes(r[0]) ? home(r) : r)), ["PN-13", "Spinet oak", "", "", "", "in", "", "new"]];

test("a box emptied in a newer copy of the sheet is empty on the map, told as a change, and put back in one press", async () => {
  const s = await shop(), before = await s.one("PN-04"); await rest(); await s.drop({ [FILE]: csv(newer(s.lines)) });
  const r = await s.one("PN-04"); assert.equal(r.status, "in"); for (const p of ["out_to", "went_out", "due_back"]) assert.equal(r[p] ?? null, null, p);
  assert.match(await s.came(), /PN-04 ?: Emptied Out to, which said “Orchard School”/);
  const at = (await s.setup()).line_changes.find((c) => c.key === "pn-04").at; assert.equal((await s.act("change_back", "pn-04", { "-at": at })).status, 200);
  const back = await s.one("PN-04"); assert.equal(back.out_to, before.out_to); assert.equal(back.due_back, before.due_back);
});

test("a line deleted from the sheet comes off the list and its counts, is said by name, and goes back in one press and stays back", async () => {
  const s = await shop(); await rest(); await s.drop({ [FILE]: csv(newer(s.lines)) });
  assert.equal(await s.one("PN-08"), undefined); assert.equal((await s.list()).length, 12);
  const came = await s.screen("moved=1"); assert.match(wordsOf(came), /PN-08 isn't in this file any more, so it came off your list\. Put it back/); assert.match(came, /data-act="put_back"[^>]*data-key="pn-08"/);
  const o = (await s.setup()).taken_out[s.kind][0]; assert.equal((await s.act("put_back", "pn-08", { "-at": o.at })).status, 200); assert.equal((await s.one("PN-08")).out_to, s.lines[7][2]);
  // what they put back themselves, the same sheet again doesn't take off
  await rest(); await s.drop({ [FILE]: csv(newer(s.lines)) }); assert.ok(await s.one("PN-08"));
});

test("a line that is back in the sheet is back on the list, and one taken out by hand stays out", async () => {
  const s = await shop(); assert.equal((await s.act("take_out", "pn-02")).status, 200); await rest(); await s.drop({ [FILE]: csv(newer(s.lines)) }); assert.equal(await s.one("PN-08"), undefined);
  await rest(); await s.drop({ [FILE]: csv(s.lines) }); assert.ok(await s.one("PN-08")); assert.equal(await s.one("PN-02"), undefined); assert.deepEqual((await s.setup()).taken_out[s.kind].map((o) => o.row.tag), ["PN-02", "PN-13"]);
});

test("taken back out, a newer sheet leaves the list just as it was: boxes, lines and their places", async () => {
  const s = await shop(), before = await s.list(); await rest(); await s.drop({ [FILE]: csv(newer(s.lines)) }); assert.notDeepEqual(await s.list(), before);
  await s.good({ drop: { do: "out" } }); assert.deepEqual(await s.list(), before); assert.equal((await s.setup()).taken_out?.[s.kind]?.length ?? 0, 0);
});

test("what was changed in Hubricon since is kept over an empty box and a deleted line, and that is said", async () => {
  const s = await shop(); for (const [tag, args] of [["pn-04", { out_to: "Quay Theatre" }], ["pn-08", { note: "sold to them" }]]) { const seen = /name="-seen" value="([^"]*)"/.exec(await s.screen(`thing=${s.kind}&key=${tag}`))[1], r = await s.act("change", tag, { "-seen": seen, ...args }); assert.equal(r.status, 200, r.say); }
  await rest(); await s.drop({ [FILE]: csv(newer(s.lines)) });
  const r = await s.one("PN-04"); assert.equal(r.out_to, "Quay Theatre"); assert.equal(r.due_back ?? null, null); assert.ok(await s.one("PN-08"));
  const came = await s.came(); assert.match(came, /PN-04, out to: "Quay Theatre" here, nothing in the file/); assert.match(came, /PN-08 isn't in it any more\. It was changed in Hubricon since, so it stays/);
});

test("a part of the list, and a file of only new lines, take nothing off and empty nothing, and what isn't in them is said", async () => {
  const s = await shop(); await rest(); await s.drop({ [FILE]: csv(s.lines.slice(0, 4).map(home)) }); assert.equal((await s.list()).length, 12); assert.equal((await s.one("PN-04")).out_to, s.lines[3][2]);
  assert.match(await s.came(), /8 lines from pianos\.csv aren't in it, and stay on your list: PN-05, PN-06, PN-07 and 5 more/);
  await rest(); await s.drop({ "pianos.csv": csv([["PN-31", "Spinet oak", "", "", "", "in", "", ""], ["PN-32", "Spinet oak", "", "", "", "in", "", ""], ["PN-33", "Spinet oak", "", "", "", "in", "", ""]]) }); assert.equal((await s.list()).length, 15);
});

test("a column the newer sheet no longer has changes nothing, and lines typed in Hubricon or brought by another file stay", async () => {
  const s = await shop(); await s.drop({ "pianos 2.csv": csv([["PN-40", "Upright walnut", "Tern Hall", s.day(-3), s.day(9), "out", "", ""], ["PN-41", "Spinet oak", "Tern Hall", s.day(-3), s.day(9), "out", "", ""]]) });
  const r = await s.act("add", "", { tag: "PN-50", piano: "Spinet oak" }); assert.equal(r.status, 200, r.say);
  await rest(); await s.drop({ [FILE]: csv(newer(s.lines).map((x) => x.slice(0, 7)), HEAD.split(",").slice(0, 7).join(",")) });
  assert.equal((await s.one("PN-04")).note, "bench missing"); for (const t of ["PN-40", "PN-41", "PN-50"]) assert.ok(await s.one(t), t); assert.equal(await s.one("PN-08"), undefined);
});

test("a box that couldn't be read isn't taken for an empty one, and that is said", async () => {
  const s = await shop(), was = (await s.one("PN-06")).due_back; await rest(); await s.drop({ [FILE]: csv(s.lines.map((r) => (r[0] === "PN-06" ? r.with(4, "soon as they ring") : r))) });
  assert.equal((await s.one("PN-06")).due_back, was); assert.match(await s.came(), /PN-06, due back couldn't be read, so what was there stays/);
});

test("capitals and spaces alone are no change", async () => {
  const s = await shop(); await rest(); await s.drop({ [FILE]: csv(s.lines.map((r) => r.with(6, r[6].toLowerCase()).with(1, r[1].replace(" ", "  ").toUpperCase()))) });
  assert.equal(((await s.setup()).line_changes ?? []).length, 0); assert.doesNotMatch(await s.came(), /Changed .* from “/);
  // and it isn't taken for a change by hand the next time
  await rest(); await s.drop({ [FILE]: csv(s.lines.map((r) => r.with(6, r[0] === "PN-02" ? "Cracked key" : r[6]))) }); assert.equal((await s.one("PN-02")).came_back_ok, "Cracked key");
});

test("the line quoted for each is the one it stands on in the newest file", async () => {
  const s = await shop(); await rest(); await s.drop({ [FILE]: csv(newer(s.lines)) }); const at = Object.fromEntries((await s.list()).map((r) => [r.tag, r.line])); newer(s.lines).forEach((r, i) => assert.equal(at[r[0]], i + 2, r[0]));
});
