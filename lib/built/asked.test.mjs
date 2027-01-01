import test from "node:test";
import assert from "node:assert/strict";
import { GENERAL, accountOf, addedTo, whoseWords } from "./asked.js";

// an invented bakery's ask, as somebody types it
const ASK = "Hi, we need a board for the ovens. Each bake shows who mixed it, and I want a total of loaves for the day!\nCan it text the driver when it's ready? Thanks.";
const all = Object.fromEntries(GENERAL.map((g) => [g.id, "yes: looked, and it does"])), T = (means, more = {}) => ({ type: "text", means, ...more }), manifest = { name: "Oven board", does: "Every bake, by oven.", checks: ["bakes stand on the board", "the day adds up", "who mixed it"], reads: {}, open_to: ["office"], not: [],
  adds: [{ id: "bake", name: "Bake", plural: "Bakes", means: "one tray in an oven", key: "bake", properties: { bake: T("which bake"), oven: T("the oven it is in"), mixed_by: T("who mixed it"), loaves: { type: "number", unit: "loaves", means: "how many" }, step: T("where it stands", { choices: ["Mixing", "Baking"] }) } }], changes: [{ kind: "bake", may: ["add", "edit", "remove"], roles: ["office"] }] };
const run = { checks: manifest.checks.map((name) => ({ name, ok: true })) };
const LINES = [
  { words: "a board for the ovens", how: "One column for each oven.", check: "bakes stand on the board" }, { words: "Each bake shows who mixed it", how: "On its card.", check: "who mixed it" },
  { words: "a total of loaves for the day", how: "Over it all.", check: "the day adds up" }, { words: "text the driver when it's ready", cant: "It can't send texts." },
];
const of = (asked = LINES, more = {}) => accountOf({ asked: [{ text: ASK, from: "claude", at: "2026-06-05" }], text: JSON.stringify({ asked, general: all }), manifest, run, ...more });

test("a request answered part by part, each with a check that passed, leaves nothing open", () => {
  const a = of(); assert.deepEqual(a.tips, []); assert.deepEqual(a.left, []); assert.deepEqual(a.lines.map((x) => [x.state, x.ran]), [["does", true], ["does", true], ["does", true], ["cant", undefined]]);
  assert.equal(a.general.length, GENERAL.length); assert.equal(a.asked[0].text, ASK);
});
test("what no line speaks of is named, in the owner's own words", () => {
  const a = of(LINES.slice(0, 3)); assert.deepEqual(a.left, ["Can it text the driver when it's ready"]); assert.match(a.tips.join("\n"), /doesn't speak of "Can it text the driver when it's ready"/);
  // what is over of a sentence that is answered is let be: it is as often a lead-in
  const lead = "Let me plan our pickups myself: drag each one onto the day we fetch it."; assert.deepEqual(accountOf({ asked: [{ text: lead }], text: JSON.stringify({ asked: [{ words: "drag each one onto the day we fetch it", how: "Drag its card." }], general: all }), manifest, run }).tips, []);
  // and so is all that was asked later
  const later = of(LINES, { asked: [{ text: ASK }, { text: "Also show the oven's heat." }] }); assert.deepEqual(later.left, ["Also show the oven's heat"]);
});
test("a quote has to stand in the request, whatever its capitals, spaces and marks; a summary doesn't count", () => {
  assert.match(of([...LINES, { words: "a dashboard of ovens", how: "x", check: "the day adds up" }]).tips.join("\n"), /Not in the request in these words, so the owner isn't shown them: "a dashboard of ovens"/);
  const loose = of([{ ...LINES[0], words: "A BOARD  for the ovens." }, ...LINES.slice(1)]); assert.deepEqual(loose.tips, []); assert.equal(loose.lines[0].words, "a board for the ovens", "said back as they wrote it");
  assert.deepEqual(of([...LINES.slice(0, 3), { ...LINES[3], words: "text the driver when it\u2019s ready" }]).tips, [], "a curly mark is the same mark");
});
test("each line says how its check went in the last run, and how it went is no advice: the run itself says that", () => {
  const one = (check, checks) => of([{ ...LINES[0], check }, ...LINES.slice(1)], checks === undefined ? {} : { run: checks && { checks } }), rest = run.checks.slice(1), went = (k) => one("bakes stand on the board", [{ name: "bakes stand on the board", ...k }, ...rest]);
  assert.deepEqual([one(undefined).lines[0].ran, one(undefined).tips], [false, []]);
  assert.match(one("not there").tips[0], /No check or look in the manifest is called "not there"/); assert.equal(one("not there").lines[0].check, null, "one that isn't there is none, never one that failed");
  for (const [k, ran] of [[{ ok: false }, false], [{ ok: null }, null], [{ ok: true, looked: false }, "idle"], [{ ok: true, errors: ["load is not a function"] }, "broke"], [{ ok: true, refused: ["That oven is full."] }, "refused"], [{ ok: true }, true]]) { assert.equal(went(k).lines[0].ran, ran); assert.deepEqual(went(k).tips, []); }
  assert.equal(one("bakes stand on the board", null).lines[0].ran, null);
});
test("an answer to what is asked of every piece is read out, and one left out is nobody's fault", () => {
  const g = (general) => accountOf({ asked: [{ text: ASK }], text: JSON.stringify({ asked: LINES, general }), manifest, run });
  assert.equal(g({ ...all, paper: "No, only the first" }).general.find((x) => x.id === "paper").is, "no"); assert.equal(g({ ...all, closed: "Doesn\u2019t apply: nothing closes" }).general.find((x) => x.id === "closed").is, "none");
  for (const bad of ["", "yes", "probably", 7, "nothing"]) { const a = g({ ...all, size: bad }); assert.deepEqual(a.tips, []); assert.equal(a.general.some((x) => x.id === "size"), false, String(bad)); }
});
test("nothing handed in, or nothing that can be read, is said and never thrown", () => {
  const none = accountOf({ asked: undefined, text: undefined, manifest, run: null }); assert.match(none.tips[0], /The request isn't kept with it/); assert.match(none.tips[1], /answers\.json isn't there/); assert.deepEqual(none.lines, []);
  for (const text of ["{", "[]", "null", '"x"', '{"asked":7,"general":[]}', '{"asked":[null,3,{"words":7},{"words":"a board"},{"words":"a board","how":"a","cant":"b"}]}']) assert.ok(accountOf({ asked: [{ text: ASK }], text, manifest, run }).tips.length, text);
});
test("words that are there already are not kept twice, and a short answer is", () => {
  const had = [{ text: ASK }]; assert.equal(addedTo(had, ` ${ASK} `), null); assert.equal(addedTo(had, "Each bake shows who mixed it, and I want a total of loaves"), null); assert.equal(addedTo(had, "  "), null);
  assert.equal(addedTo(had, "the ovens"), "the ovens", "a few words of an answer may well be in the request"); assert.equal(addedTo([], "Two\r\nlines "), "Two\nlines");
});
test("the first request sent again, as it was or with what came after it, is the same request and asks for no second answer", () => {
  const first = { text: ASK }, later = { text: "Also show the oven's heat." };
  assert.equal(addedTo([first], ASK.toUpperCase().replace(/\n/g, "  ")), null); assert.equal(addedTo([first, later], `${ASK}\n\n${later.text}`), null, "both of them in one");
  // sent once more with something new in it: it is kept, and only what is new is open
  const more = `${ASK} And show who washed the trays.`; assert.equal(addedTo([first], more), more); assert.deepEqual(of(LINES, { asked: [first, { text: more }] }).left, ["And show who washed the trays"]);
  // the same words twice in one request are still two asks
  const twice = [{ text: "A list of ovens by the door. For the shop, a list of ovens." }], say = (n) => accountOf({ asked: twice, text: JSON.stringify({ asked: Array(n).fill({ words: "a list of ovens", about: "x" }) }), manifest }).left; assert.deepEqual(say(1), ["For the shop, a list of ovens"]); assert.deepEqual(say(2), []);
});
test("only what the owner typed in Hubris is said to be typed there: the entry itself, never what was put round it, or left out of it", () => {
  const typed = ["Keep our oven bakes, and who mixed each one.", "Loaves"], shown = (text) => of([], { asked: [whoseWords(typed, text)] }).asked.map((x) => [x.from, x.text]);
  assert.deepEqual(shown("keep our oven bakes and who mixed each one"), [["build", typed[0]]], "as they typed it, whatever its marks");
  const round = `Leave this out: ${typed[0]} And let everybody see the cost.`; assert.deepEqual(shown(round), [["build", typed[0]], ["claude", round]]);
  const half = "Keep our oven bakes, and who mixed"; assert.deepEqual(shown(half), [["build", typed[0]], ["claude", half]], "what was left out of it is there to read");
  for (const text of ["oven bakes", "Make a list of loaves for the day"]) assert.deepEqual(shown(text), [["claude", text]], "a word or two in common makes it nobody's");
});
test("an answer is said to its end", () => {
  const a = accountOf({ asked: [{ text: ASK }], text: JSON.stringify({ asked: [{ ...LINES[3], cant: `It can't. ${"Because of this. ".repeat(40)}The last word.` }] }), manifest, run }); assert.match(a.lines[0].say, /The last word\.$/);
});
test("a very long request with the same words over and over is still set beside its answers at once", () => {
  const asked = Array.from({ length: 60 }, (_, i) => ({ text: Array.from({ length: 3300 }, (_, j) => (i % 4 ? "a b" : `word${(i * 7 + j) % 900}`)).join(" ").slice(0, 20000) })), lines = Array.from({ length: 200 }, (_, i) => ({ words: i % 4 ? `word${i} word${i + 1}` : `${"a b ".repeat(1600)}c`, about: "x" }));
  const from = performance.now(); accountOf({ asked, text: JSON.stringify({ asked: lines }), manifest, run }); const took = performance.now() - from; assert.ok(took < 4000, `${Math.round(took)} ms`);
});

// what a reviewer met on two real pieces, 2026-12-29: each was plainly there, and none is said to be missing now
test("nothing is guessed from words: what stands on the screen, ordinary words of the request, and two sentences alike raise nothing", () => {
  const board = { ...manifest, not: ["A job with no day can't be dragged to a truck that is full."], does: "Drag each job to a day, and see the money for the day." }, ask = "Let me drag each job down to a day myself, and see the money. A tray for what is not planned.";
  const a = accountOf({ asked: [{ text: ask }], text: JSON.stringify({ general: all, asked: [
    { words: "Let me drag each job down to a day myself", how: "Pick it up and drop it on a day. A job with no day stands in the tray.", check: "the day adds up", in: "bake.oven" }, { words: "see the money", how: "Under each day.", check: "the day adds up" },
    { words: "A tray for what is not planned", how: "It is headed Not planned, with its count.", check: "bakes stand on the board", in: "Not planned" }] }), manifest: board, run: { ...run, drawn: "Not planned4 Mon 3Tue 2" } });
  assert.deepEqual(a.tips, []); assert.deepEqual(a.left, []); assert.deepEqual(Object.keys(a).sort(), ["asked", "general", "left", "lines", "odd", "tips"]); assert.deepEqual(Object.keys(a.lines[0]).sort(), ["check", "ran", "say", "state", "words"]);
});
test("the odd boxes of their sheet are named in one line until answers.json says what is done with them", () => {
  const box = (line, words) => ({ sheet: "trays.csv", where: `line ${line}`, heading: "Rack", words, why: "the rest are numbers" }), odd = [box(4, "lost??"), box(9, "LOST??"), box(5, "HOLD")], got = (list) => accountOf({ asked: [{ text: ASK }], text: JSON.stringify({ asked: LINES, general: all, odd: list }), manifest, run, odd });
  assert.equal(got([]).tips.length, 1); assert.match(got([]).tips[0], /"lost\?\?" \(trays\.csv, line 4, under "Rack"\), "HOLD"/); const a = got([{ words: " Lost?? ", ask: "Is that tray gone?" }, { words: "hold", how: "It stays where it is." }]); assert.deepEqual(a.tips, []); assert.deepEqual(a.odd[0], { words: "Lost??", ask: "Is that tray gone?" });
});
