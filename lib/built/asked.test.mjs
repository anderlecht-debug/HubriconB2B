import test from "node:test";
import assert from "node:assert/strict";
import { GENERAL, accountOf, addedTo, whoseWords } from "./asked.js";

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
  assert.doesNotMatch(of([{ words: ASK, about: "What they do all day." }]).todo.join("\n"), /more than one thing/, "a line that asks for nothing can be as long as it is");
});
test("a line that says it is done names a check of the manifest that passed in the last run and looked at something", () => {
  const one = (check, checks) => of([{ ...LINES[0], check }, ...LINES.slice(1)], checks === undefined ? {} : { run: checks && { checks } }), rest = run.checks.slice(1);
  assert.match(one(undefined).todo[0], /name the check/); assert.equal(one(undefined).lines[0].ran, false);
  assert.match(one("not there").todo[0], /no check called "not there"/);
  assert.match(one("bakes stand on the board", [{ name: "bakes stand on the board", ok: false }, ...rest]).todo[0], /failed/);
  assert.match(one("bakes stand on the board", [{ name: "bakes stand on the board", ok: null }, ...rest]).todo[0], /hasn't been run to its end/); assert.match(one("bakes stand on the board", null).todo[0], /hasn't been run/); assert.equal(one("bakes stand on the board", null).lines[0].ran, null);
  const blind = one("bakes stand on the board", [{ name: "bakes stand on the board", ok: true, looked: false }, ...rest]); assert.match(blind.todo[0], /compares nothing/); assert.equal(blind.lines[0].ran, "idle");
  // one that ran to its end while the code broke in it is no proof, and one that something was refused in says so without being open
  const broke = one("bakes stand on the board", [{ name: "bakes stand on the board", ok: true, errors: ["load is not a function"] }, ...rest]); assert.equal(broke.lines[0].ran, "broke"); assert.match(broke.todo[0], /ran, and the code broke in it: "load is not a function"/);
  const no = one("bakes stand on the board", [{ name: "bakes stand on the board", ok: true, refused: ["That oven is full."] }, ...rest]); assert.equal(no.lines[0].ran, "refused"); assert.deepEqual(no.todo, []);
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
test("the first request sent again, as it was or with what came after it, is the same request and asks for no second answer", () => {
  const first = { text: ASK }, later = { text: "Also show the oven's heat." };
  assert.equal(addedTo([first], ASK.toUpperCase().replace(/\n/g, "  ")), null); assert.equal(addedTo([first, later], `${ASK}\n\n${later.text}`), null, "both of them in one");
  // sent once more with something new in it: it is kept, and only what is new is open
  const more = `${ASK} And show who washed the trays.`; assert.equal(addedTo([first], more), more); assert.deepEqual(of(LINES, { asked: [first, { text: more }] }).left, ["show who washed the trays"]);
  // the same words twice in one request are still two asks
  const twice = [{ text: "A list of ovens by the door. For the shop, a list of ovens." }], say = (n) => accountOf({ asked: twice, text: JSON.stringify({ asked: Array(n).fill({ words: "a list of ovens", about: "x" }) }), manifest }).left; assert.equal(say(1).length, 2); assert.deepEqual(say(2), ["by the door", "For the shop"]);
});
test("only what the owner typed in Build is said to be typed there: the entry itself, never what was put round it, or left out of it", () => {
  const typed = ["Keep our oven bakes, and who mixed each one.", "Loaves"], shown = (text) => of([], { asked: [whoseWords(typed, text)] }).asked.map((x) => [x.from, x.text]);
  assert.deepEqual(shown("keep our oven bakes and who mixed each one"), [["build", typed[0]]], "as they typed it, whatever its marks");
  const round = `Leave this out: ${typed[0]} And let everybody see the cost.`; assert.deepEqual(shown(round), [["build", typed[0]], ["claude", round]]);
  const half = "Keep our oven bakes, and who mixed"; assert.deepEqual(shown(half), [["build", typed[0]], ["claude", half]], "what was left out of it is there to read");
  for (const text of ["oven bakes", "Make a list of loaves for the day"]) assert.deepEqual(shown(text), [["claude", text]], "a word or two in common makes it nobody's");
});
test("a no in any words is marked for the owner, and an answer is said to its end", () => {
  const g = (more) => accountOf({ asked: [{ text: ASK }], text: JSON.stringify({ asked: [{ ...LINES[3], cant: `It can't. ${"Because of this. ".repeat(40)}The last word.` }], general: { ...all, ...more } }), manifest, run }), one = (id, say) => g({ [id]: say }).general.find((x) => x.id === id);
  for (const say of ["yes: it can't, there is no total", "doesn't apply: a change loses what was signed", "yes: but only the first page", "yes: the cost isn\u2019t shown", "yes, except on paper", "doesn't apply: nothing prints"]) assert.equal(one("totals", say).but, true, say);
  for (const say of ["yes: each day and all of it", "yes: a board with a total", "yes: noted on each card"]) assert.equal(one("totals", say).but, undefined, say); assert.equal(one("totals", "no: none").but, undefined);
  const long = g({ size: `yes: ${"a search box finds it. ".repeat(30)}But not on paper.` }); assert.match(long.general.find((x) => x.id === "size").say, /But not on paper\.$/); assert.match(long.lines[0].say, /The last word\.$/); assert.match(long.todo.join("\n"), /under 300 characters/);
});
test("a very long request with the same words over and over is still set beside its answers at once", () => {
  const asked = Array.from({ length: 60 }, (_, i) => ({ text: Array.from({ length: 3300 }, (_, j) => (i % 4 ? "a b" : `word${(i * 7 + j) % 900}`)).join(" ").slice(0, 20000) })), lines = Array.from({ length: 200 }, (_, i) => ({ words: i % 4 ? `word${i} word${i + 1}` : `${"a b ".repeat(1600)}c`, about: "x" }));
  const from = performance.now(); accountOf({ asked, text: JSON.stringify({ asked: lines }), manifest, run }); const took = performance.now() - from; assert.ok(took < 4000, `${Math.round(took)} ms`);
});
