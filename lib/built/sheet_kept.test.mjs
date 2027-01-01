// A sheet as people really keep it (lib/built/sheet_lines.js, lib/built/sheet_parts.js, lib/built/sheet.js): in sections, with notes at the foot, days half
// written and columns with no heading. Nothing of it is lost, nothing is made up, and every count is the same one. Every sheet here is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, madeDoor } from "./door.js";
import { keptBy, mapFor } from "./kept.js";
import { filesFor } from "./sample.mjs";
import { countOf, fitText, lookAt, placesOf, shapeText } from "./sheet.js";
import { linesOf } from "../own_sheet.js";
import { halfDay, letterOf, placeSaid, unitOf } from "./sheet_parts.js";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), OWNER = { seat: seatOf({ role: "owner" }), me: { id: "owner", name: "Marcus" } }, OFFICE = { seat: seatOf({ role: "office", sees_costs: false, sees_prices: true }), me: { id: "office", name: "Dana" } };
const shared = keptBy(), load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) }), { map: MAP } = await load();
const T = (means, more = {}) => ({ type: "text", means, ...more }), D = (means) => ({ type: "date", means }), N = (means, unit) => ({ type: "number", means, unit });
const keeps = (name, kind, more = {}) => ({ name, does: `Keeps the ${kind.plural.toLowerCase()}.`, adds: [kind], changes: [{ kind: kind.id, may: ["add", "edit", "remove"], roles: ["office"] }], open_to: ["office"], checks: [], ...more });
const CHORE = { id: "chore", name: "Task", plural: "Tasks", means: "one thing a machine needs", key: "chore", sheet: { chore: "Task", every: "Every", due: "Next due", runs: "Runs" },
  properties: { chore: T("what is done"), every: T("how often"), due: D("the next day it is due"), runs: N("how many runs between two of them", "runs"), machine: T("which machine it is for"), plant: T("where that machine stands"), done: D("the day it was done") } }, CARE = keeps("Upkeep", CHORE);
async function world(manifest = CARE, store = newStore(), { on = true } = {}) {
  const ask = (who, body) => madeDoor({ built: { store }, clientId: "trial", ...who, at: NOW, load, people: async () => [{ id: "office", name: "Dana", role: "office", sees_costs: false, sees_prices: true }], body }), good = async (who, body) => { const r = await ask(who, body); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 700)); return r.body; };
  const f = filesFor(manifest), c = await checkedNow(store, "trial", null, f, MAP); assert.deepEqual(c.say ?? [], []);
  const { piece } = await store.addVersion("trial", { manifest: c.manifest, files: f, at: NOW.toISOString() }), v = { piece: piece.id, n: 1 }; if (on) await good(OWNER, { do: "on", ...v });
  const S = (text, name = "upkeep.csv") => ({ ...v, name, sheets: [{ name: "", text }] }), look = async (text, more = {}, name) => (await good(OWNER, { do: "sheet", ...S(text, name), ...more })).look;
  const keep = async (text, more = {}, name) => { const l = await look(text, more, name); return good(OWNER, { do: "sheet_keep", ...S(text, name), ...more, seal: l.seal }); }, rows = async (more = {}) => (await good(OWNER, { do: "read", ...v, asks: { kind: manifest.adds[0].id, limit: 2000, ...more } })).read.rows;
  return { store, v, ask, good, S, look, keep, rows, manifest: c.manifest };
}
const said = (l) => Object.fromEntries(l.left.map((x) => [x.line, x.say])), col = (l, name) => String(l.headings.findIndex((h) => h.name === name)), OVER = "The heading above each line";
/** Every entry of a look is one of these and no other: they add up to the count everybody is given. */
const adds = (l) => l.add.length + l.maybe.length + l.aside.length + l.far.length + l.removed.length + l.skipped.length + l.ask.length + l.same + new Set([...l.change, ...l.clear].map((c) => c.line)).size + l.unusable;
const fitOf = (manifest, text, name = "Kept.csv") => { const l = lookAt({ places: placesOf([{ name: "", text }]), map: MAP, seat: OWNER.seat, manifest, entries: [], saves: [] }); return fitText(l, name, l.kind); };

const PLANT = `Upkeep list,,,
Task,Every,Next due,Runs
Press 4,,,
Grease the slides,Weekly,6/12/2026,150t
Change the oil,,Nov 2026,10M
Check the clutch,Monthly,12/16,"5,000"
Brake 2,,,
Grease the slides,Weekly,every yr by March 1,240 or up
Blade check,1 shift,6/30/2026,800
Shear,,,
Blade gap,Monthly,7/1/2026,"1,200"
Bolts,,7/2/2026,
1 shift = 8 hrs,,,
`;
// both greasings are of their own, so nothing names each: Hubricon does
const TASKS = keeps("Upkeep", { ...CHORE, id: "care_task", key: "task", sheet: { chore: "Task", every: "Every", due: "Next due", runs: "Runs" }, properties: { task: T("which one it is"), ...CHORE.properties } });
test("a name alone over the lines under it is no entry, is a column of its own, and fills a property", async () => {
  const w = await world(TASKS), l = await w.look(PLANT);
  assert.deepEqual(l.add.map((a) => [a.line, a.row.chore]), [[4, "Grease the slides"], [5, "Change the oil"], [6, "Check the clutch"], [8, "Grease the slides"], [9, "Blade check"], [11, "Blade gap"], [12, "Bolts"]]);
  assert.deepEqual(said(l), { 1: "is above the headings: Upkeep list", 3: "stands over the 3 lines under it: Press 4", 7: "stands over the 2 lines under it: Brake 2", 10: "stands over the 2 lines under it: Shear", 13: "stands alone under the list: 1 shift = 8 hrs" });
  assert.ok(l.headings.some((h) => h.name === OVER)); assert.match(l.notes.join(" "), /3 lines stand over the lines under them: "Press 4", "Brake 2" and "Shear"\. What they say is kept only if it fills something/);
  const m = await w.look(PLANT, { picks: { chore: "0", every: "1", due: "2", runs: "3", machine: col(l, OVER) } });
  assert.deepEqual(m.add.map((a) => a.row.machine), ["Press 4", "Press 4", "Press 4", "Brake 2", "Brake 2", "Shear", "Shear"]); assert.doesNotMatch(m.notes.join(" "), /kept only if it fills/);
  // written so by their Claude, it needs no pick; one of them said to be a task is one; and told none is a heading, each is read like the others
  const named = await world({ ...TASKS, adds: [{ ...TASKS.adds[0], sheet: { ...TASKS.adds[0].sheet, machine: OVER } }] }); assert.deepEqual((await named.look(PLANT)).add.map((a) => a.row.machine), m.add.map((a) => a.row.machine));
  const one = await w.look(PLANT, { as: { 10: "entry" } }); assert.deepEqual([one.count.lines, one.add.some((x) => x.line === 10)], [8, true]); assert.equal((await w.look(PLANT, { flat: true })).count.lines, 10);
});
test("a heading over a heading is a column too, and a name that may be an entry is never dropped", async () => {
  const deep = "Task,Every,Next due,Runs\nPlant 1,,,\nPress 4,,,\nGrease,Weekly,6/12/2026,150\nOil,Monthly,6/14/2026,20\nPress 5,,,\nBelt,Weekly,6/13/2026,150\nPlant 2,,,\nPress 9,,,\nWipe,Daily,6/15/2026,10\nBolts,Weekly,6/16/2026,40\n", w = await world(), a = await w.look(deep);
  const l = await w.look(deep, { picks: { chore: "0", due: "2", machine: col(a, OVER), plant: col(a, "The heading over that one") } });
  assert.deepEqual(l.add.map((x) => [x.row.chore, x.row.machine, x.row.plant]), [["Grease", "Press 4", "Plant 1"], ["Oil", "Press 4", "Plant 1"], ["Belt", "Press 5", "Plant 1"], ["Wipe", "Press 9", "Plant 2"], ["Bolts", "Press 9", "Plant 2"]]);
  const loose = "Task,Every,Next due,Runs\nGrease,Weekly,6/12/2026,\nSweep,,,\nOil,,6/14/2026,\nWipe,Daily,,\n", q = await w.look(loose); assert.deepEqual([q.count.lines, q.maybe.map((x) => [x.line, x.on, x.over])], [4, [[3, true, 2]]]);
  const yes = await w.look(loose, { as: { 3: "heading" } }); assert.deepEqual([yes.count.lines, yes.add.map((x) => x.line), said(yes)[3]], [3, [2, 4, 5], "stands over the 2 lines under it: Sweep"]);
});
const CREW = keeps("Who may run what", { id: "crew_card", name: "Person", plural: "People", means: "one of the crew", key: "person", sheet: { person: "Name", lift: "Lift", press: "Press", saw: "Saw" }, properties: { person: T("who"), lift: T("whether they may drive the lift"), press: T("whether they may run the press"), saw: T("whether they may run the saw"), shop: T("where they work") } });
const CREWS = `Name,Lift,Press,Saw
PRESS SHOP,,,
Ines Calloway,x,x,
Bram Okafor,n/a,x,n/a
Tilda (new),,,
YARD,,,
Osk Lindqvist,x,-,x
Rue Whitlock,x,,
Call the yard before moving anyone,,,
Pell Arden,,x,
OFFICE,,,
Noor Vance,n/a,n/a,n/a

* x means signed off,,,
`;
test("a person nobody filled in yet is not lost among headings and notes: each line has a tick of its own", async () => {
  const w = await world(CREW), l = await w.look(CREWS); assert.deepEqual(l.add.map((a) => a.row.person), ["Ines Calloway", "Bram Okafor", "Osk Lindqvist", "Rue Whitlock", "Pell Arden", "Noor Vance"]);
  assert.deepEqual(l.maybe.map((m) => [m.row.person, m.on]), [["Tilda (new)", true], ["Call the yard before moving anyone", false]]); assert.deepEqual(l.left.map((x) => [x.line, x.sort]), [[2, "over"], [6, "over"], [11, "over"], [14, "note"]]); assert.equal(adds(l), l.count.lines);
  // one at a time, either way
  assert.deepEqual((await w.look(CREWS, { also: [9], skip: [5] })).maybe.map((m) => m.on), [false, true]); assert.match((await w.keep(CREWS)).said, /7 people added/); assert.ok((await w.rows()).some((r) => r.person === "Tilda (new)"));
  const shop = await (await world(CREW)).look(CREWS, { picks: { person: "0", lift: "1", shop: col(l, OVER) } }); assert.deepEqual([...shop.add, ...shop.maybe.filter((m) => m.on)].sort((a, b) => a.line - b.line).map((x) => x.row.shop), ["PRESS SHOP", "PRESS SHOP", "PRESS SHOP", "YARD", "YARD", "YARD", "OFFICE"]);
});
test("n/a is not the same as not filled in: the box is empty, the word stands beside it, and that is said", async () => {
  const w = await world(CREW), l = await w.look(CREWS); assert.match(l.notes.join(" "), /2 boxes under Lift say "n\/a", and are left empty with those words kept beside them: lines 4 and 12\./); assert.match(l.notes.join(" "), /2 boxes under Press say "-" and "n\/a"/);
  const kept = await w.keep(CREWS); assert.equal(kept.said, "upkeep.csv: 7 people added.", "nothing there is to put right"); const by = Object.fromEntries((await w.rows()).map((r) => [r.person, r]));
  assert.deepEqual([by["Bram Okafor"].lift, by["Bram Okafor"].as_written, by["Ines Calloway"].saw, by["Ines Calloway"].as_written], [null, { lift: "n/a", saw: "n/a" }, null, undefined]); assert.deepEqual((await w.good(OWNER, { do: "sheet_words", ...w.v })).words, []); assert.equal((await w.look(CREWS)).same, 7);
  // where the software has n/a on its own list, it is that
  const listed = await world({ ...CREW, adds: [{ ...CREW.adds[0], properties: { ...CREW.adds[0].properties, lift: T("the lift", { choices: ["x", "n/a"] }) } }] }); assert.deepEqual((await listed.look(CREWS)).add.map((a) => a.row.lift ?? null), ["x", "n/a", "x", "x", null, "n/a"]);
});
test("one count: the list in Hubris, what their Claude is told, the check and the panel all say the same, and it adds up to every line of the sheet", async () => {
  const bare = (await (await world(TASKS)).look("Zip,9,Foo\nZap,8,Bar\n")); assert.deepEqual([bare.asks, bare.count.lines], [true, bare.lines], "none of its columns found: the count is said all the same");
  const w = await world(TASKS), two = `${PLANT}\nSpare parts,,,\nPart,On hand,Shelf,\nBelt,4,A2,\nBlade,2,B1,\nTotal,6,,\n`;
  for (const [text, all] of [[PLANT, 7], [two, 9]]) {
    const l = await w.look(text), [listed] = (await w.good(OWNER, { do: "hand", name: "Upkeep.csv", sheets: [{ name: "", text }] })).handed, sheets = await w.store.sheets("trial"), told = shapeText(sheets, MAP), [first] = placesOf(sheets[0].sheets);
    assert.deepEqual([l.count.lines, adds(l), listed.lines], [7, 7, all]); assert.match(told, /: 7 lines under the headings on line 2\. Not counted: the headings, 3 headings over lines, 1 note[^\n]*1 line above the headings/); assert.match(fitOf(w.manifest, text), /would fill care_task: 7 lines, 7 to add\. Not counted: the headings, 3 headings over lines, 1 note/);
    assert.equal(countOf(first).filled, text.split("\n").filter((x) => x.replace(/[,\s]/g, "")).length, "every filled line is one thing");
  }
});
test("a line left out isn't kept, is counted and stays in sight; one already here stays as it is", async () => {
  const w = await world(TASKS), l = await w.look(PLANT, { skip: [5, 9] }); assert.deepEqual([l.add.length, l.skipped.map((x) => [x.line, x.row.chore])], [5, [[5, "Change the oil"], [9, "Blade check"]]]); assert.equal(adds(l), l.count.lines);
  assert.match((await w.keep(PLANT, { skip: [5, 9] })).said, /5 tasks added/); assert.deepEqual((await w.rows()).filter((r) => /oil|Blade check/.test(r.chore)), []);
  // of two that changed in the sheet, one left out: it stays as it is here
  const k = await world(), one = "Task,Every,Next due,Runs\nGrease,Weekly,6/12/2026,150\nOil,Monthly,6/14/2026,20\n", next = one.replace("Weekly", "Daily").replace("Monthly", "Daily"); await k.keep(one); const c = await k.look(next, { skip: [2] }); assert.deepEqual([c.change.map((x) => x.line), c.skipped.map((x) => [x.line, x.title])], [[3], [[2, "Grease"]]]);
  // a yes to what was shown is no yes to a line ticked since
  assert.equal((await k.ask(OWNER, { do: "sheet_keep", ...k.S(next), seal: c.seal })).status, 409); assert.equal((await k.keep(next, { skip: [2], change: true })).said, "upkeep.csv: 1 task changed."); assert.deepEqual((await k.rows()).map((x) => [x.chore, x.every]).sort(), [["Grease", "Weekly"], ["Oil", "Daily"]]);
});
test("what can't be read is kept as it was written, on the entry, for the owner, hub.read and the panel, until the box is filled", async () => {
  const w = await world(TASKS), l = await w.look(PLANT), at = Object.fromEntries(l.add.map((a) => [a.line, a]));
  assert.deepEqual([at[8].wrote, at[4].wrote, at[8].row.due], [{ due: "every yr by March 1", runs: "240 or up" }, { runs: "150t" }, undefined]);
  const kept = await w.keep(PLANT); assert.match(kept.said, /7 tasks added\. 4 boxes are empty with what the sheet said kept beside them: Bring in a spreadsheet lists them\./);
  const g = (await w.rows()).find((r) => r.as_written?.due === "every yr by March 1"), again = async () => (await w.rows()).find((r) => r.key === g.key).as_written; assert.deepEqual([g.due, g.runs, g.as_written], [null, null, { due: "every yr by March 1", runs: "240 or up" }]);
  assert.deepEqual((await w.rows({ fields: ["due"] })).find((r) => r.key === g.key).as_written, { due: "every yr by March 1" });
  assert.deepEqual((await w.good(OWNER, { do: "sheet_words", ...w.v })).words.map((x) => x.words).sort(), ["10M", "150t", "240 or up", "every yr by March 1"]);
  // the box is filled in the software: its words go, and the other's stay; undone, they are back
  const s = await w.good(OFFICE, { do: "save", ...w.v, ops: [{ do: "edit", kind: "care_task", key: g.key, values: { due: "2027-03-01" }, was: { due: null } }] }); assert.deepEqual(await again(), { runs: "240 or up" });
  await w.good(OFFICE, { do: "undo", ...w.v, save: s.save }); assert.deepEqual(await again(), g.as_written);
  // the same sheet again is the same, and nobody but a sheet can put words there
  const l2 = await w.look(PLANT); assert.deepEqual([l2.same, l2.change], [7, []]); assert.equal((await w.ask(OWNER, { do: "save", ...w.v, ops: [{ do: "add", kind: "care_task", values: { chore: "x" }, wrote: { due: "never" } }] })).status, 422);
});
test("a month, a day with no year, a letter for a size and a unit of its own are read only as they say, with what was taken said and theirs to change", async () => {
  const w = await world(TASKS), l = await w.look(PLANT); assert.deepEqual(l.half.map((h) => [h.line, h.given, h.v, h.how]), [[5, "Nov 2026", "2026-11-01", "month"], [6, "12/16", "2026-12-16", "year"]]); assert.equal(l.add[1].wrote.due, "Nov 2026");
  assert.equal((await w.look(PLANT, { month: "last" })).add[1].row.due, "2026-11-30"); const none = await w.look(PLANT, { month: "none", year: false }); assert.deepEqual([none.add[1].row.due ?? null, none.add[2].row.due ?? null, none.add[2].wrote.due], [null, null, "12/16"]);
  // ten thousand, or ten million: only what they say it is
  assert.equal(l.add[1].row.runs, undefined); assert.deepEqual(l.sizes.map((s) => [s.letter, s.sizes, s.now]), [["M", [1000, 1000000], null]]); const m = await w.look(PLANT, { letters: { M: 1000 } }); assert.deepEqual([m.add[1].row.runs, m.add[1].wrote.runs], [10000, "10M"]); assert.equal((await w.look(PLANT, { letters: { M: 7 } })).add[1].row.runs, undefined);
  // "2 cans" among pieces is offered as 2, with the word beside it
  const cans = "Task,Every,Next due,Runs\nPaint,Weekly,,2 cans\nShim,Weekly,,1 set\nOil,Weekly,,40\nWax,Weekly,,3rd\n", c = await w.look(cans), y = await w.look(cans, { units: true }); assert.deepEqual([c.units.map((x) => x.given), c.add.map((a) => a.row.runs ?? null)], [["2 cans", "1 set"], [null, null, 40, null]]); assert.deepEqual(y.add.map((a) => [a.row.runs ?? null, a.wrote?.runs ?? null]), [[2, "2 cans"], [1, "1 set"], [40, null], [null, "3rd"]]);
  // no guess where nothing settles it
  for (const [v, years] of [["12/16", ["2026", "2027"]], ["12/16", []], ["12/26", ["2026"]], ["2/29", ["2026"]]]) assert.ok(halfDay(v, { years })?.say, v); for (const v of ["soon", "1/2/3", "13/40", "4", "ASAP Nov"]) assert.equal(halfDay(v, { years: ["2026"] }), null, v);
  assert.deepEqual(["10M", "$2.5k", "3MM", "150t", "M"].map((v) => letterOf(v)?.n ?? null), [10, 2.5, 3, null, null]); assert.deepEqual(["column 7", "Column G", "col 2", "Columns", "column 0"].map(placeSaid), [6, 6, 1, null, null]); assert.deepEqual(["2 cans", "240 or up", "3rd", "5pm", "2 of 3"].map((v) => unitOf(v)?.n ?? null), [2, null, null, null, null]);
});
test("a column with no heading is named by its place, and one heading can fill two properties, both of them", async () => {
  const w = await world({ ...CARE, adds: [{ ...CHORE, sheet: { chore: "Task", machine: "column 2", due: "Next due", every: "Next due" } }] }), l = await w.look("Task,,Next due\nGrease,Press 4,6/12/2026\nOil,Brake 2,every May\n");
  assert.deepEqual(l.add.map((a) => [a.row.machine, a.row.due ?? null, a.row.every]), [["Press 4", "2026-06-12", "6/12/2026"], ["Brake 2", null, "every May"]]); assert.match(l.notes.join(" "), /Next due fills both/); assert.deepEqual(l.blank.map((b) => [b.line, b.given]), [[3, "every May"]]);
});
test("no column of ours is ever taken for one of theirs, whatever their Claude calls a property", () => {
  // a packing list: totals and notes between its groups, two columns with no heading, and a piece whose own word is "line"
  const text = "PACKING LIST 12  Marrow Lane,,,,,,\n,,,,,,\nCrate,Item,Qty,Each,,Done,\nA,Post,4,41,,,\nA,Cap,1 set,0.5,bag 1,,short last time\n,total crate A,5,,,,\nkeep this one dry,,,,,,\nB,Rail,2 cans,14,,,\nB,Clip,24,0.4,bag 2,,\n,total crate B,26,,,,\n";
  for (const id of ["line", "own_line", "line_no", "row"]) { const kind = { id: "packed_line", name: "Packed line", plural: "Packed lines", means: "one line of a packing list", key: id, properties: { [id]: T("which line it is"), qty: N("how many", "pieces") }, links: {} }, m = { ...keeps("Packing", kind), reminders: [], today: [] }, l = lookAt({ places: placesOf([{ name: "", text }]), map: MAP, seat: OWNER.seat, manifest: m, entries: [], saves: [] });
    assert.ok(Object.values(l.cols).every((i) => i < l.headings.length), `${id}: ${JSON.stringify(l.cols)}`); assert.match(fitOf(m, text), /Kept\.csv/); assert.doesNotMatch(JSON.stringify(l), /\u2063/); }
});
test("a sheet put in Hubris is said to wait only on the piece it is for, and only while nothing of it is in", async () => {
  const store = newStore(), care = await world(TASKS, store), other = await world(keeps("Visits", { id: "visit", name: "Visit", plural: "Visits", means: "one visit", key: "visit", properties: { visit: T("who came"), came: D("the day") }, sheet: { visit: "Visitor", came: "Day" } }), store);
  await care.good(OWNER, { do: "hand", name: "Upkeep.csv", sheets: [{ name: "", text: PLANT }] }); const waits = async (w) => (await w.good(OWNER, { do: "open", ...w.v })).sheet.handed.map((s) => [s.name, s.waits, s.again]);
  assert.deepEqual([await waits(care), await waits(other)], [[["Upkeep.csv", true, false]], [["Upkeep.csv", false, false]]]);
  // in one of two that both have its headings, all of it: it goes from both
  const twin = await world(keeps("Upkeep too", { ...TASKS.adds[0], id: "care_two", name: "Job", plural: "Jobs" }), store); assert.equal((await waits(twin))[0][1], true);
  const { handed: [{ id }] } = (await care.good(OWNER, { do: "open", ...care.v })).sheet, l = (await care.good(OWNER, { do: "sheet", ...care.v, name: "Upkeep.csv", from: id })).look; await care.good(OWNER, { do: "sheet_keep", ...care.v, name: "Upkeep.csv", from: id, seal: l.seal });
  assert.deepEqual([(await waits(care))[0][1], (await waits(twin))[0][1], (await waits(other))[0][1]], [false, false, false]);
  // put here again under the same name, it is a newer one, and says that
  await care.good(OWNER, { do: "hand", name: "Upkeep.csv", sheets: [{ name: "", text: PLANT }] }); assert.deepEqual([await waits(care), (await waits(twin))[0][1]], [[["Upkeep.csv", true, true]], false]);
});
test("one with no date that a reminder rests on is said before yes, by name", async () => {
  const w = await world({ ...CARE, reminders: [{ kind: "chore", before: 3, date: "due", done: "done", says: "{chore} is due" }] }), text = "Task,Every,Next due,Runs\nGrease,Weekly,every May,1\nOil,,Nov 2026,2\nWipe,Weekly,6/20/2026,3\n";
  assert.match((await w.look(text)).notes.join(" "), /1 task can't warn you: no next due date on it\. Grease\./); assert.match((await w.look(text, { month: "none" })).notes.join(" "), /2 tasks can't warn you: no next due date on them\. Grease and Oil\./);
  assert.doesNotMatch((await w.look("Task,Every,Next due,Runs\nOil,Weekly,6/12/2026,1\nWipe,Weekly,6/13/2026,2\n")).notes.join(" "), /can't warn you/); assert.deepEqual(await w.rows(), [], "a look keeps nothing");
});
test("a section after an empty line is more of the list, and no other table", async () => {
  const w = await world(TASKS), l = await w.look("Task,Every,Next due,Runs\nOFFICE,,,\nDust,Weekly,6/12/2026,240 or up\nTotal,,,688\n\nYARD,,,\nRake,,Nov 2026,10M\nSweep,1 shift,2026-07-01,150t\n"); assert.deepEqual([l.places.length, l.add.map((a) => a.line), l.left.map((x) => [x.line, x.sort])], [1, [3, 7, 8], [[2, "over"], [4, "total"], [6, "over"]]]);
  // another table is named from its title on, so no line of the sheet goes unsaid
  const two = await w.look("Task,Every,Next due,Runs\nDust,Weekly,6/12/2026,3\nRake,Weekly,6/13/2026,4\n\nSpare parts,,,\nPart,Shelf,On hand,\nBelt,A2,4,\n"); assert.deepEqual(two.left.map((x) => [x.line, x.to]), [[5, 7]]);
});
test("on six hundred sheets made at random, line by line against the raw file: nothing lost, nothing made up, and one count", () => {
  let s = 41; const r = (n) => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; }, pick = (xs) => xs[r(xs.length)], lone = (x) => [x, "", "", "", ""];
  const M = ["Press 4", "Brake 2", "Shear", "SHIP / PAINT", "OFFICE", "Plant 2", "Week of June 8", "Machine: Saw"], JOB = ["Grease", "Oil", "Belts", "Wipe", "Check guard", "Tilda (new)", "Flush"], NOTE = ["1 shift = 8 hrs", "* red means rush", "Note: ask Lou first", "keep dry", "weights are without the crate and it is about 85 lb"];
  const line = (at) => [`${pick(JOB)}${at ? ` ${at}` : ""}`, pick(["Weekly", "", "1 shift", "n/a", "every 3rd Tue"]), pick(["6/12/2026", "2026-07-01", "Nov 2026", "12/16", "every yr by March 1", "", "TBD", "-"]), pick(["150", "1,200", "10M", "150t", "2 cans", "", "240 or up", "3.5"]), pick(["", "", "bag A"])];
  let heads = 0; for (let i = 0; i < 600; i += 1) {
    const key = i % 2 ? "chore" : "line", L = [...(r(3) ? [] : [lone("Upkeep list 7")]), ...(r(4) ? [] : [null]), ["Task", "Every", "Next due", "Runs", ""]], parts = r(4); let no = 0;
    for (let g = parts ? 1 + r(4) : 1; g > 0; g -= 1) { if (parts) L.push(lone(parts === 3 ? pick(M).toUpperCase() : pick(M))); for (let j = 1 + r(5); j > 0; j -= 1) L.push(line(i % 2 ? (no += 1) : 0)); if (!r(4)) L.push(["Total", "", "", "44", ""]); if (!r(5)) L.push(lone(pick(NOTE))); if (!r(5)) L.push(lone(pick(JOB))); if (!r(3)) L.push(null); }
    if (!r(3)) L.push(null, lone(pick(NOTE))); if (!r(6)) L.push(null, ["Part", "Shelf", "On hand", "", ""], ["Belt", "A2", "4", "", ""], ["Blade", "B1", "2", "", ""]);
    const text = `${L.map((x) => (x ?? []).map((c) => (c.includes(",") ? `"${c}"` : c)).join(",")).join("\n")}\n`, kind = { ...CHORE, id: "care_line", key, links: {}, properties: { [key]: T("which one it is"), ...CHORE.properties, extra: T("the rest") }, sheet: { ...CHORE.sheet, extra: "column 5", machine: OVER } }, l = lookAt({ places: placesOf([{ name: "", text }]), which: 0, map: MAP, seat: OWNER.seat, manifest: { ...keeps("Upkeep", kind), today: [], reminders: [] }, entries: [], saves: [], ...pick([{}, { units: true, letters: { M: 1000 } }, { month: "none", year: false }, { heads: true }, { flat: true }]) });
    if (l.asks) continue; const raw = new Map(linesOf(text).map((x) => [x.line, x.cells])), all = [...l.add, ...l.maybe, ...l.far], O = l.headings.findIndex((h) => h.name === OVER), why = (x) => `${x}\n${text}`; if (O >= 0 && l.cols.machine === O) heads += 1;
    assert.equal(adds(l), l.count.lines, why("the parts add up")); assert.equal(l.count.filled, raw.size, why("every filled line is counted"));
    const told = new Set([...all.map((x) => x.line), ...l.left.flatMap((x) => Array.from({ length: (x.to ?? x.line) - x.line + 1 }, (_, k) => x.line + k))]); for (const [at, cells] of raw) assert.ok(told.has(at) || cells[1] === "Every", why(`line ${at} is said nowhere`));
    for (const x of all) for (const [p, c] of Object.entries(l.cols)) {
      const v = x.row[p] ?? null, w = x.wrote?.[p] ?? null; if (c === O) { assert.ok(v === null || [...raw].some(([at, cs]) => at < x.line && cs.filter(Boolean).join(" ") === v), why(`${v} stands over nothing`)); continue; }
      const was = (raw.get(x.line)[c] ?? "").trim(); if (was) assert.ok(v !== null || w === was, why(`line ${x.line} lost "${was}"`)); else assert.deepEqual([v, w], [null, null], why(`line ${x.line}: ${p} is made up`)); if (v !== null && kind.properties[p].type === "text") assert.equal(v, was, why("the words changed"));
    }
  }
  assert.ok(heads > 200, `${heads} of them had sections`);
});

test("what the owner says of a sheet they put in Hubris stays with it: their Claude is told it, and it comes into the piece read so", async () => {
  const w = await world(CARE), text = "Upkeep,Lou,North,2026\nTask,Every,Next due,Runs\nGrease the slides,Weekly,6/12/2026,150\nChange the oil,Monthly,7/1/2026,900\n", [put] = (await w.good(OWNER, { do: "hand", name: "Upkeep.csv", sheets: [{ name: "", text }] })).handed;
  assert.equal(put.tables.length, 1); assert.deepEqual(put.tables[0].area, { ...put.tables[0].area, from: 1, to: 4 }); const areas = (head) => [{ from: 1, to: 4, cols: null, head }];
  assert.equal((await w.ask(OFFICE, { do: "hand_say", id: put.id, sheet: 0, areas: areas(1) })).status, 403); assert.equal((await w.ask(OWNER, { do: "hand_say", id: "gone", sheet: 0, areas: areas(1) })).status, 404); assert.equal((await w.ask(OWNER, { do: "hand_say", id: put.id, sheet: 4, areas: areas(1) })).status, 404);
  const one = await w.good(OWNER, { do: "hand_say", id: put.id, sheet: 0, areas: areas(1) }); assert.equal(one.handed.length, 1); assert.deepEqual([one.handed[0].id, one.handed[0].tables[0].head, one.handed[0].at], [one.id, 1, put.at]); assert.match(shapeText(await w.store.sheets("trial"), MAP), /"Lou"/);
  const two = await w.good(OWNER, { do: "hand_say", id: one.id, sheet: 0, areas: areas(2) }); assert.equal(two.handed[0].tables[0].head, 2); assert.doesNotMatch(shapeText(await w.store.sheets("trial"), MAP), /"Lou"/);
  const at = { do: "sheet", ...w.v, from: two.id, which: [0, 0] }, { look } = await w.good(OWNER, at); assert.deepEqual(look.add.map((a) => a.row.chore), ["Grease the slides", "Change the oil"]); await w.good(OWNER, { ...at, do: "sheet_keep", seal: look.seal }); assert.equal((await w.rows()).length, 2);
  // two tables of it, and nonsense for one is no table at all
  const cut = await w.good(OWNER, { do: "hand_say", id: two.id, sheet: 0, areas: [{ from: 1, to: 3, cols: null, head: 2 }, { from: 4, to: 4, cols: null, head: 0 }] }); assert.deepEqual(cut.handed[0].tables.map((t) => [t.lines, t.bare]), [[1, false], [1, true]]);
  const back = await w.good(OWNER, { do: "hand_say", id: cut.id, sheet: 0, areas: [{ from: "x", to: -4 }, null, 7] }); assert.equal(back.handed[0].tables.length, 1); assert.equal(back.handed[0].tables[0].said ?? false, false);
});
test("of dates where some say their year and some don't, both are told by line, to the owner and to their Claude", async () => {
  const w = await world(), text = "Task,Every,Next due,Runs\nGrease,Weekly,6/12/2026,150\nOil,Monthly,6/1,20\nBelts,Monthly,12/14,20\nFilter,Yearly,5/2/2026,10\n", l = await w.look(text), of = l.years[0];
  assert.deepEqual([of.said, of.took, of.year, of.later], [[2, 5], [3, 4], "2026", [4]]);
  assert.match(l.notes.join(" "), /2 of the 4 dates under Next due say their year\. The other 2 don't, and are read as 2026: lines 3 and 4\. That puts line 4 after today\./);
  // only those that got one carry the words, so a button that moves the year can tell them from the others
  assert.deepEqual(l.add.map((a) => Boolean(a.wrote?.due)), [false, true, true, false]);
  const told = fitText(l, "upkeep.csv", "task"); assert.match(told, /due: 2 of 4 dates say a year, on lines 2, 5\. 2026 was filled in on the others, lines 3, 4, and 1 of those now falls after today: as_written\.due is set on those and on none that said a year\. Tell the owner both numbers/);
  assert.match((await w.look(text, { year: false })).notes.join(" "), /The other 2 don't, and stay empty: lines 3 and 4\./);
  assert.match(shapeText([{ id: "f1", name: "upkeep.csv", at: "2026-06-05", sheets: [{ name: "", text }] }], MAP), /"Next due": a day[^\n]*; 2 of 4 say no year, and lines 2, 5 do/);
});
test("another table of the same file is another list: its kind is found afresh, and nothing brought from the first is offered to go or to change by itself", async () => {
  const w = await world(), one = "Task,Every,Next due,Runs\nGrease,Weekly,6/12/2026,150\nOil,Monthly,6/14/2026,20\n", two = "Task,Every,Next due\nOil,Daily,6/20/2026\nSweep,Weekly,6/21/2026\n", file = { name: "upkeep.xlsx", sheets: [{ name: "Shop", text: one }, { name: "Yard", text: two }] };
  const look = async (more) => (await w.good(OWNER, { do: "sheet", ...w.v, ...file, ...more })).look, a = await look({ which: 0 }); await w.good(OWNER, { do: "sheet_keep", ...w.v, ...file, which: 0, seal: a.seal });
  const b = await look({ which: 1 }); assert.deepEqual([b.add.map((x) => x.row.chore), b.change.map((c) => [c.title, c.on]), b.missing], [["Sweep"], [["Oil", false]], []]);
  await w.good(OWNER, { do: "sheet_keep", ...w.v, ...file, which: 1, seal: b.seal }); assert.deepEqual((await w.rows()).map((r) => [r.chore, r.every]).sort(), [["Grease", "Weekly"], ["Oil", "Monthly"], ["Sweep", "Weekly"]]);
  // the first one again, with a line gone from it, is that list, and says so
  const less = await w.good(OWNER, { do: "sheet", ...w.v, name: file.name, sheets: [{ name: "Shop", text: one.replace(/Grease.*\n/, "") }, file.sheets[1]], which: 0 }); assert.deepEqual([less.look.missing.map((m) => m.title), less.look.on.drop], [["Grease"], false]);
});
test("what was typed here and never came in a sheet waits for a tick, and a box that is empty here is filled", async () => {
  const w = await world(), text = "Task,Every,Next due,Runs\nGrease,Weekly,6/12/2026,150\nOil,Monthly,6/14/2026,20\n";
  await w.good(OWNER, { do: "save", ...w.v, ops: [{ do: "add", kind: "chore", values: { chore: "Grease", every: "Daily" } }, { do: "add", kind: "chore", values: { chore: "Oil" } }] });
  const l = await w.look(text); assert.deepEqual(l.change.map((c) => [c.title, c.on]), [["Grease", false], ["Oil", true]]);
  await w.keep(text); assert.deepEqual((await w.rows()).map((r) => [r.chore, r.every]), [["Grease", "Daily"], ["Oil", "Monthly"]]);
});
test("a name that stands on two lines is said, however few they are", async () => {
  const l = await (await world()).look("Task,Every,Next due,Runs\nGrease,Weekly,6/12/2026,1\nOil,Monthly,6/14/2026,2\nBelts,Monthly,6/15/2026,3\nGrease,Daily,6/16/2026,4\nFan,Daily,6/16/2026,4\n");
  assert.equal(l.add.length, 4); assert.match(l.notes.join(" "), /Line 5 names a task that a line above names too, so it isn't read\./);
});
