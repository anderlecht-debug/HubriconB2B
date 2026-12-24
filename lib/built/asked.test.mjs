import test from "node:test";
import assert from "node:assert/strict";
import { GENERAL, accountOf, addedTo } from "./asked.js";

// an invented bakery's ask, as somebody types it
const ASK = "Hi, we need a board for the ovens. Each bake shows who mixed it, and I want a total of loaves for the day!\nCan it text the driver when it's ready? Thanks.";
const all = Object.fromEntries(GENERAL.map((g) => [g.id, "yes: looked, and it does"])), manifest = { checks: ["bakes stand on the board", "the day adds up", "who mixed it"] };
const run = { checks: manifest.checks.map((name) => ({ name, ok: true })) };
const LINES = [
  { words: "a board for the ovens", how: "One column for each oven.", check: "bakes stand on the board" }, { words: "Each bake shows who mixed it", how: "On its card.", check: "who mixed it" },
  { words: "a total of loaves for the day", how: "Over the board.", check: "the day adds up" }, { words: "text the driver when it's ready", cant: "It can't send texts." },
];
const of = (asked = LINES, more = {}) => accountOf({ asked: [{ text: ASK, from: "claude", at: "2026-06-05" }], text: JSON.stringify({ asked, general: all }), manifest, run, ...more });

test("a request answered part by part, each with a check that passed, leaves nothing open", () => {
  const a = of(); assert.deepEqual(a.todo, []); assert.deepEqual(a.left, []); assert.deepEqual(a.lines.map((x) => [x.state, x.ran]), [["does", true], ["does", true], ["does", true], ["cant", undefined]]);
  assert.equal(a.general.length, GENERAL.length); assert.equal(a.asked[0].text, ASK);
});
test("what no line speaks of is named, in the owner's own words", () => {
  const a = of(LINES.slice(0, 3)); assert.deepEqual(a.left, ["Can it text the driver when it's ready"]); assert.match(a.todo.join("\n"), /Nothing is said about "Can it text the driver when it's ready"/);
  // a part of a sentence is a part too
  assert.deepEqual(of([LINES[0], LINES[2], LINES[3]]).left, ["Each bake shows who mixed it"]);
  // and so is all that was asked later
  const later = of(LINES, { asked: [{ text: ASK }, { text: "Also show the oven's heat." }] }); assert.deepEqual(later.left, ["Also show the oven's heat"]);
});
test("a quote has to stand in the request, whatever its capitals, spaces and marks; a summary doesn't count", () => {
  assert.match(of([...LINES, { words: "a dashboard of ovens", how: "x", check: "the day adds up" }]).todo.join("\n"), /"a dashboard of ovens" isn't in the request in those words/);
  const loose = of([{ ...LINES[0], words: "A BOARD  for the ovens." }, ...LINES.slice(1)]); assert.deepEqual(loose.todo, []); assert.equal(loose.lines[0].words, "a board for the ovens", "said back as they wrote it");
  assert.deepEqual(of([...LINES.slice(0, 3), { ...LINES[3], words: "text the driver when it\u2019s ready" }]).todo, [], "a curly mark is the same mark");
});
test("all of it quoted in one line is no answer to each part", () => {
  const a = of([{ words: ASK, how: "All of it.", check: "the day adds up" }]); assert.match(a.todo.join("\n"), /asks for more than one thing\. Take it apart/);
});
test("a line that says it is done names a check of the manifest that passed in the last run and looked at something", () => {
  const one = (check, checks) => of([{ ...LINES[0], check }, ...LINES.slice(1)], checks === undefined ? {} : { run: checks && { checks } }), rest = run.checks.slice(1);
  assert.match(one(undefined).todo[0], /name the check/); assert.equal(one(undefined).lines[0].ran, false);
  assert.match(one("not there").todo[0], /no check called "not there"/);
  assert.match(one("bakes stand on the board", [{ name: "bakes stand on the board", ok: false }, ...rest]).todo[0], /failed/);
  assert.match(one("bakes stand on the board", [{ name: "bakes stand on the board", ok: null }, ...rest]).todo[0], /hasn't been run to its end/); assert.match(one("bakes stand on the board", null).todo[0], /hasn't been run/); assert.equal(one("bakes stand on the board", null).lines[0].ran, null);
  const blind = one("bakes stand on the board", [{ name: "bakes stand on the board", ok: true, looked: false }, ...rest]); assert.match(blind.todo[0], /looks at nothing/); assert.equal(blind.lines[0].ran, "idle");
});
test("each question asked of every piece is answered yes, no or doesn't apply, and a no is an answer", () => {
  const g = (general) => accountOf({ asked: [{ text: ASK }], text: JSON.stringify({ asked: LINES, general }), manifest, run });
  assert.deepEqual(g({ ...all, paper: "no: only the first page says it", closed: "doesn't apply: nothing is closed here" }).todo, []); assert.deepEqual(g({ ...all, paper: "No, only the first" }).general.find((x) => x.id === "paper").is, "no"); assert.equal(g({ ...all, closed: "Doesn\u2019t apply: nothing closes" }).general.find((x) => x.id === "closed").is, "none");
  const { totals, ...rest } = all; assert.match(g(rest).todo.join(), /totals: Does whatever/); assert.doesNotMatch(g(rest).todo.join(), /size:/);
  for (const bad of ["", "yes", "probably", 7, "nothing"]) assert.match(g({ ...all, size: bad }).todo.join(), /size: With three times/, String(bad));
});
test("nothing handed in, or nothing that can be read, is said and never thrown", () => {
  const none = accountOf({ asked: undefined, text: undefined, manifest, run: null }); assert.match(none.todo[0], /The request isn't here/); assert.match(none.todo[1], /answers\.json isn't there/); assert.deepEqual(none.lines, []);
  for (const text of ["{", "[]", "null", '"x"', '{"asked":7,"general":[]}', '{"asked":[null,3,{"words":7},{"words":"a board"},{"words":"a board","how":"a","cant":"b"}]}']) assert.ok(accountOf({ asked: [{ text: ASK }], text, manifest, run }).todo.length, text);
});
test("words that are there already are not kept twice, and a short answer is", () => {
  const had = [{ text: ASK }]; assert.equal(addedTo(had, ` ${ASK} `), null); assert.equal(addedTo(had, "Each bake shows who mixed it, and I want a total of loaves"), null); assert.equal(addedTo(had, "  "), null);
  assert.equal(addedTo(had, "the ovens"), "the ovens", "a few words of an answer may well be in the request"); assert.equal(addedTo([], "Two\r\nlines "), "Two\nlines");
});
