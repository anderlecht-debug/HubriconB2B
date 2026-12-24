import { twoOf } from "./claims.js";
import test from "node:test";
import assert from "node:assert/strict";
import { GENERAL, accountOf, addedTo, whoseWords } from "./asked.js";

// an invented bakery's ask, as somebody types it
const ASK = "Hi, we need a board for the ovens. Each bake shows who mixed it, and I want a total of loaves for the day!\nCan it text the driver when it's ready? Thanks.";
const all = Object.fromEntries(GENERAL.map((g) => [g.id, "yes: looked, and it does"])), T = (means, more = {}) => ({ type: "text", means, ...more }), manifest = { name: "Oven board", does: "Every bake, by oven.", checks: ["bakes stand on the board", "the day adds up", "who mixed it"], reads: {}, open_to: ["office"], not: [],
  adds: [{ id: "bake", name: "Bake", plural: "Bakes", means: "one tray in an oven", key: "bake", properties: { bake: T("which bake"), oven: T("the oven it is in"), mixed_by: T("who mixed it"), loaves: { type: "number", unit: "loaves", means: "how many" }, step: T("where it stands", { choices: ["Mixing", "Baking"] }) } }], changes: [{ kind: "bake", may: ["add", "edit", "remove"], roles: ["office"] }] };
const run = { checks: manifest.checks.map((name) => ({ name, ok: true })) };
const LINES = [
  { words: "a board for the ovens", how: "One column for each oven.", check: "bakes stand on the board", in: "bake.oven" }, { words: "Each bake shows who mixed it", how: "On its card.", check: "who mixed it", in: ["bake.mixed_by"] },
  { words: "a total of loaves for the day", how: "Over it all.", check: "the day adds up", in: ["bake.loaves"] }, { words: "text the driver when it's ready", cant: "It can't send texts." },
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

const saw = { ...run, drawn: "Oven 1 Rye mixed by Ana 40 loaves [Put it in the oven]", wrote: ["bake.oven", "bake.mixed_by", "bake.loaves"], shown: ["bake.oven", "bake.mixed_by", "bake.loaves"] };
test("a line that says it is done names what holds it, and that is there, can be filled in, and is drawn", () => {
  const first = (more, o = {}) => { const a = of([{ ...LINES[0], ...more }, ...LINES.slice(1)], { run: saw, ...o }); return [a.todo.join("\n"), a.lines[0].held]; };
  assert.deepEqual(first({}), ["", true]); assert.equal(first({ in: undefined })[1], false); assert.match(first({ in: undefined })[0], /say in "in" what holds it/);
  assert.match(first({ in: "bake.shelf" })[0], /there is no bake\.shelf: bake has bake, oven, mixed_by/); assert.match(first({ in: "tray.size" })[0], /keeps and reads no tray/);
  // it is there, and the form never asks for it; it is asked for, and nobody ever sees it
  assert.match(first({ in: "bake.step" })[0], /no check had the piece itself save anything in bake\.step\. Does the form ask for it/); assert.match(first({}, { run: { ...saw, shown: [] } })[0], /bake\.oven is never drawn/);
  assert.match(first({}, { manifest: { ...manifest, changes: [] } })[0], /nobody can fill in bake\.oven/);
  assert.deepEqual(first({ in: "Put it in the oven" }), ["", true]); assert.match(first({ in: "Oven chart" })[0], /stands on no screen/); assert.match(first({ in: "reminders" })[0], /has no reminders/); assert.deepEqual(first({ in: "rules" }, { manifest: { ...manifest, rules: [{ say: "x", kind: "bake", never: [] }] } })[1], true);
});
test("a word of theirs that nothing in the piece goes by is asked about, and answered by its name there or by why there is none", () => {
  const ask = [{ text: "Show the rack each bake is cooling on." }], one = (more) => { const a = accountOf({ asked: ask, text: JSON.stringify({ asked: [{ words: "Show the rack each bake is cooling on", how: "By oven.", check: "who mixed it", in: "bake.oven", ...more }], general: all }), manifest, run: saw }); return [a.todo.join("\n"), a.lines[0].lacks]; };
  assert.match(one({})[0], /nothing in the piece goes by "rack", "cooling"/); assert.deepEqual(one({ called: { rack: "Oven", cooling: "oven" } }), ["", undefined]); assert.match(one({ called: { rack: "Trolley", cooling: "oven" } })[0], /goes by "rack"/);
  assert.deepEqual(one({ called: { rack: "none: they said they'd skip it", cooling: "oven" } }), ["", ["rack"]]);
  const where = accountOf({ asked: [{ text: "Say where each bake is kept." }], text: JSON.stringify({ asked: [{ words: "Say where each bake is kept", how: "On it.", check: "who mixed it", in: "bake.oven" }], general: all }), manifest: { ...manifest, adds: [{ ...manifest.adds[0], properties: { ...manifest.adds[0].properties, oven: T("which oven") } }] }, run: saw }); assert.match(where.todo.join(), /goes by "where"/);
});
test("what is said never to happen needs something that holds it; what the piece itself doesn't do needs nothing", () => {
  const open = (not, more = {}) => of(LINES, { run: saw, manifest: { ...manifest, not, ...more } }).unheld, WET = "A bake with no mixer can't go in an oven.";
  assert.deepEqual(open([WET]), [WET]); assert.deepEqual(open(["It never lets a wet tray in."]), ["It never lets a wet tray in."]); assert.deepEqual(open(["Nobody can empty a hot oven."]), ["Nobody can empty a hot oven."]);
  assert.deepEqual(open([WET], { rules: [{ kind: "bake", never: [], say: "A bake can't go in an oven with no mixer." }] }), []); assert.deepEqual(open([WET], { rules: [{ kind: "bake", never: [], say: "Loaves can't be under nought." }] }), [WET], "another rule is no rule for this");
  assert.deepEqual(open(["It never emails anybody.", "It can't send texts.", "You can't print from it.", "Two bakes can't have the same name."]), []);
  assert.deepEqual(open(["The warehouse can't change a bake."]), []); const every = { open_to: ["office", "warehouse"], changes: [{ kind: "bake", may: ["add", "edit", "remove"], roles: ["office", "warehouse"] }] }; assert.equal(open(["The warehouse can't change a bake."], every).length, 1, "they can");
  assert.equal(open(["A signed bake can't be changed."]).length, 1); assert.equal(open(["A signed bake can't be changed."], { adds: [{ ...manifest.adds[0], signs: { ok: { means: "it is right", locks: true } } }] }).length, 0);
});
test("two sentences about one thing are set beside each other until one is put right, or it is said how both are so", () => {
  const A = "A loaf with no price on the sheet goes to the owner.", B = "A loaf with no price is priced as the next one up.", m = { ...manifest, not: [B] }, at = (more = {}, how = A) => accountOf({ asked: [{ text: ASK }], text: JSON.stringify({ asked: [{ ...LINES[0], how }, ...LINES.slice(1)], general: all, ...more }), manifest: m, run: saw });
  assert.deepEqual(at().two, [[A, B]]); assert.match(at().todo.join("\n"), /These are about one thing, and the owner reads both/); assert.deepEqual(at({ both: [{ of: [B, A], so: "The first is for a new loaf." }] }).two, []); assert.deepEqual(at({}, B).two, []); assert.equal(at({ both: [{ of: [A, "something else"], so: "x" }] }).two.length, 1);
});
test("each odd box of their sheet is settled by its words, or still open", () => {
  const odd = [{ sheet: "trays.csv", where: "line 4", heading: "Rack", words: "lost??", why: "the rest are numbers" }, { sheet: "trays.csv", where: "line 9", heading: "Rack", words: "LOST??", why: "the rest are numbers" }, { sheet: "trays.csv", where: "line 5", heading: "Rack", words: "HOLD", why: "the rest are numbers" }], got = (list) => accountOf({ asked: [{ text: ASK }], text: JSON.stringify({ asked: LINES, general: all, odd: list }), manifest, run: saw, odd });
  assert.equal(got([]).todo.length, 2); assert.match(got([]).todo[0], /"trays\.csv", line 4, under "Rack", says "lost\?\?"/); const a = got([{ words: " Lost?? ", ask: "Is that tray gone?" }, { words: "hold", how: "" }]); assert.equal(a.todo.length, 1); assert.deepEqual(a.odd, [{ words: "Lost??", ask: "Is that tray gone?" }]);
});
test("two sentences that only stand at the same place and share one word are not about one thing", () => {
  const say = (of, text, no = false) => ({ of, text, no, at: ["rack.bay"] });
  assert.deepEqual(twoOf([say("a", "Bays fill in turn."), say("b", "Any full bay turns red overnight.", true), say("c", "Print a label.")].slice(1)), []);
  assert.deepEqual(twoOf([say("a", "Moving a bay is kept."), say("b", "Crew names sit by each bay.", true)]), []);
  assert.equal(twoOf([say("a", "A full bay shows red."), say("b", "A full bay is hidden from the crew.", true)]).length, 1);
});
