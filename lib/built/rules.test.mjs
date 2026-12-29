// A rule a piece says once in its manifest, held by the server on every road in (lib/built/rules.js). A saw shop invented for this.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, madeDoor } from "./door.js";
import { examplesFor } from "./examples.js";
import { keptBy, mapFor } from "./kept.js";
import { filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), shared = keptBy();
const load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) }), { map: MAP } = await load();
const who = (role, name, more = {}) => ({ seat: seatOf({ role, sees_costs: false, sees_prices: false, ...more }), me: { id: role, name } }), OWNER = { seat: seatOf({ role: "owner" }), me: { id: "owner", name: "Marcus" } }, OFFICE = who("office", "Dana"), FLOOR = who("warehouse", "Sam");
const T = (means, more = {}) => ({ type: "text", means, ...more }), N = (means, unit) => ({ type: "number", means, unit }), D = (means) => ({ type: "date", means });
const all = (kind, roles = ["office", "warehouse"]) => ({ kind, may: ["add", "edit", "remove"], roles }), NOTE = "A coil with no test sheet can't be cut from.", FULL = "A coil can't have more cut from it than it weighs.", FAR = "A cut can't be planned further out than two weeks.";
const COIL = { id: "coil", name: "Coil", plural: "Coils", means: "one coil on the floor", key: "coil", properties: { coil: T("its tag"), test_sheet: T("the number on its test sheet"), weighs: N("what it weighs", "lb"), grade: T("which steel", { choices: ["Mild", "Spring"] }) } };
const CUT = { id: "cut", name: "Cut", plural: "Cuts", means: "one cut from a coil", key: "cut", links: { coil: "coil" }, sheet: { cut: "Cut", coil: "Coil", pounds: "Pounds" }, properties: { cut: T("which cut"), coil: T("the coil it comes from"), pounds: N("how much is cut", "lb"), on_day: D("the day it is cut") } };
const rule = (say, never, more = {}) => ({ kind: "cut", never, say, ...more }), BARE = rule(NOTE, [{ property: "coil.test_sheet", op: "empty" }]);
const SAW = { name: "Slitting", does: "Keeps the coils and every cut.", adds: [COIL, CUT], changes: [all("coil"), all("cut")], open_to: ["office", "warehouse"], checks: [], rules: [BARE] };

async function world(manifest = SAW, { store = newStore(), on = true } = {}) {
  const ask = (w, body) => madeDoor({ built: { store }, clientId: "trial", ...w, at: NOW, load, people: async () => [OFFICE, FLOOR].map(({ seat, me }) => ({ ...me, role: seat.role, sees_costs: seat.costs, sees_prices: seat.prices })), body });
  const good = async (w, body) => { const r = await ask(w, body); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 700)); return r.body; };
  const write = async (m, piece = null) => { const f = filesFor(m), c = await checkedNow(store, "trial", piece, f, MAP); assert.deepEqual(c.say ?? [], []); const r = await store.addVersion("trial", { piece, manifest: c.manifest, files: f, at: new Date(NOW.getTime() + 1).toISOString() }); return { piece: r.piece.id, n: r.version.n }; };
  const v = await write(manifest); if (on) await good(OWNER, { do: "on", ...v, hide_money: [] });
  const w_ = { v }, save = (ops, more = {}, w = OWNER, at = w_.v) => ask(w, { do: "save", ...at, ops: [ops].flat(), ...more }), rows = async (kind, at = w_.v) => (await good(OWNER, { do: "read", ...at, asks: { kind, limit: 500 } })).read.rows;
  const add = (kind, values) => ({ do: "add", kind, values }), edit = async (kind, name, values, at) => { const r = (await rows(kind, at)).find((x) => x[kind] === name); return { do: "edit", kind, key: r.key, values, was: Object.fromEntries(Object.keys(values).map((p) => [p, r[p] ?? null])) }; }, remove = async (kind, name) => ({ do: "remove", kind, key: (await rows(kind)).find((x) => x[kind] === name).key });
  return Object.assign(w_, { store, ask, good, write, save, rows, add, edit, remove });
}
const refused = (r, say, code = "rule") => { assert.deepEqual([r.status, r.body.code], [422, code], JSON.stringify(r.body)); assert.ok(r.body.say.startsWith(say), r.body.say); };
/** Two coils, one with its test sheet and one without, and a cut from the good one. */
const stocked = async (w) => { const r = await w.save([w.add("coil", { coil: "C-1", test_sheet: "TS-88", weighs: 500 }), w.add("coil", { coil: "C-2", weighs: 900 }), w.add("cut", { cut: "Tray", coil: "C-1", pounds: 40 })]); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const says = async (m) => (await checkedNow(newStore(), "trial", null, filesFor({ ...SAW, ...m }), MAP)).say ?? [];

test("a rule is held on every road in: added, edited, renamed onto, from the other end, taken out and put back, and with others in one save", async () => {
  const w = await world(); await stocked(w);
  for (const p of [OWNER, OFFICE, FLOOR]) refused(await w.save(w.add("cut", { cut: "Lid", coil: "C-2" }), {}, p), NOTE);
  refused(await w.save(await w.edit("cut", "Tray", { coil: "C-2" })), NOTE);
  // the other end: the coil a cut names loses its sheet, and the words say whose cut it would be
  const lost = await w.save(await w.edit("coil", "C-1", { test_sheet: null })); refused(lost, NOTE); assert.match(lost.body.say, /Tray/);
  // all or nothing, and in either order within one save
  refused(await w.save([w.add("cut", { cut: "One", coil: "C-1" }), w.add("cut", { cut: "Two", coil: "C-2" })]), NOTE); assert.equal((await w.rows("cut")).length, 1);
  assert.equal((await w.save([w.add("cut", { cut: "Three", coil: "C-3" }), w.add("coil", { coil: "C-3", test_sheet: "TS-3" })])).status, 200, "what the whole save leaves is what is looked at");
  // a name nothing goes by has no sheet either; a cut that names no coil says nothing of one
  refused(await w.save(w.add("cut", { cut: "Four", coil: "C-99" })), NOTE); assert.equal((await w.save(w.add("cut", { cut: "Five" }))).status, 200);
  // another coil given the good one's name once that one is gone
  await w.save(await w.remove("coil", "C-1")); assert.equal((await w.save(await w.edit("cut", "Tray", { pounds: 41 }))).status, 200, "what a removal left can still be worked on");
});
test("an undo is held to it, and so is the undo of what kept it", async () => {
  const w = await world(); await stocked(w);
  const gave = await w.save(await w.edit("coil", "C-2", { test_sheet: "TS-9" })); assert.equal(gave.status, 200); await w.good(OWNER, { do: "save", ...w.v, ops: [w.add("cut", { cut: "Lid", coil: "C-2" })] });
  const back = await w.ask(OWNER, { do: "undo", ...w.v, save: gave.body.save }); refused(back, NOTE); assert.match(back.body.say, /Nothing was undone/); assert.equal((await w.rows("coil")).find((x) => x.coil === "C-2").test_sheet, "TS-9");
});
test("of lines of a sheet kept out by several rules, each gives its own reason, and a total keeps out only the line that takes it over", async () => {
  const over = { kind: "coil", never: [{ sum: "pounds", kind: "cut", by: "coil", where: [{ property: "on_day", op: "filled" }], op: ">", value: { property: "weighs" } }], say: FULL }, late = rule(FAR, [{ property: "on_day", op: ">", value: "2026-06-19" }]);
  const w = await world({ ...SAW, adds: [COIL, { ...CUT, sheet: { ...CUT.sheet, on_day: "Day" } }], rules: [BARE, late, over] }); await stocked(w);
  // C-1 weighs 500. Rail alone would take it over, once Lid is out for its day; Tin has no day, so it isn't counted and is no part of why
  const s = { ...w.v, name: "cuts.csv", sheets: [{ name: "", text: "Cut,Coil,Pounds,Day\nPan,C-1,300,2026-06-08\nHood,C-2,30,2026-06-08\nLid,C-1,150,2026-09-01\nCap,C-1,100,2026-06-08\nRail,C-1,200,2026-06-09\nTin,C-1,90,\n" }] };
  const { look } = await w.good(OWNER, { do: "sheet", ...s }), out = look.notes.filter((x) => /stays? out/.test(x));
  assert.deepEqual(out.sort(), [`Line 3 stays out: ${NOTE}`, `Line 4 stays out: ${FAR}`, `Line 6 stays out: ${FULL}`]); assert.deepEqual(look.add.map((x) => x.row.cut), ["Pan", "Cap", "Tin"]);
  const kept = await w.good(OWNER, { do: "sheet_keep", ...s, seal: look.seal }); for (const x of out) assert.ok(kept.said.includes(x), kept.said);
});
test("a sheet's lines that break it stay out, are named, and the rest go in", async () => {
  const w = await world(); await stocked(w); const s = { ...w.v, name: "cuts.csv", sheets: [{ name: "", text: "Cut,Coil,Pounds\nPan,C-1,12\nHood,C-2,30\nRail,C-1,8\n" }] };
  const { look } = await w.good(OWNER, { do: "sheet", ...s }); assert.deepEqual(look.add.map((x) => x.row.cut), ["Pan", "Rail"]); assert.ok(look.notes.includes(`Line 3 stays out: ${NOTE}`), JSON.stringify(look.notes));
  const kept = await w.good(OWNER, { do: "sheet_keep", ...s, seal: look.seal }); assert.match(kept.said, /2 cuts added/i); assert.ok(kept.said.includes(NOTE), kept.said); assert.deepEqual((await w.rows("cut")).map((x) => x.cut).sort(), ["Pan", "Rail", "Tray"]);
});
test("an example is held to it, and so is another piece that changes the same thing", async () => {
  const w = await world(SAW, { on: false }), ex = await examplesFor({ store: w.store, clientId: "trial", pid: w.v.piece, add: [{ kind: "coil", values: { coil: "X-1" } }, { kind: "cut", values: { cut: "Shown", coil: "X-1" } }], map: MAP, at: NOW.toISOString(), zone: "America/Chicago" });
  assert.ok(ex.say?.includes(NOTE), JSON.stringify(ex)); assert.equal((await w.store.tried("trial")).length, 0);
  const on = await world(); await stocked(on);
  const other = await on.write({ name: "Coil desk", does: "Keeps the test sheets.", adds: [{ id: "visit", name: "Visit", plural: "Visits", means: "one visit", key: "visit", properties: { visit: T("which visit") } }], reads: { coil: ["coil", "test_sheet"] }, changes: [all("visit", ["office"]), { kind: "coil", may: ["edit"], roles: ["office"] }], open_to: ["office"], checks: [] }); await on.good(OWNER, { do: "on", ...other, hide_money: [] });
  const c = (await on.rows("coil")).find((x) => x.coil === "C-1"); refused(await on.save({ do: "edit", kind: "coil", key: c.key, values: { test_sheet: null }, was: { test_sheet: "TS-88" } }, {}, OFFICE, other), NOTE);
});
test("two savers can't go round it between them", async () => {
  for (let i = 0; i < 3; i += 1) {
    const w = await world(); await stocked(w); await w.save(await w.edit("coil", "C-2", { test_sheet: "TS-9" }));
    const got = await Promise.all([w.save(w.add("cut", { cut: "Lid", coil: "C-2" }), {}, OFFICE), w.save(await w.edit("coil", "C-2", { test_sheet: null }), {}, FLOOR)]); assert.ok(got.some((r) => r.status !== 200), "one of the two is turned away");
    const coil = (await w.rows("coil")).find((x) => x.coil === "C-2"), lid = (await w.rows("cut")).some((x) => x.cut === "Lid"); assert.ok(!(lid && !coil.test_sheet), "never both");
  }
});
test("a total and a number of days hold too, and what is past one already may only come back", async () => {
  const w = await world({ ...SAW, rules: [rule(FULL, [{ kind: "cut", by: "coil", sum: "pounds", op: ">", value: { property: "weighs" } }], { kind: "coil" }), rule(FAR, [{ property: "on_day", op: ">", value: "+14" }])] }); await stocked(w);
  refused(await w.save(w.add("cut", { cut: "Lid", coil: "C-1", pounds: 470 })), FULL); assert.equal((await w.save(w.add("cut", { cut: "Lid", coil: "C-1", pounds: 460 }))).status, 200);
  refused(await w.save(await w.edit("coil", "C-1", { weighs: 400 })), FULL); refused(await w.save(await w.edit("cut", "Tray", { pounds: 41 })), FULL);
  refused(await w.save(w.add("cut", { cut: "Late", on_day: "+15" })), FAR); assert.equal((await w.save(w.add("cut", { cut: "Late", on_day: "+14" }))).status, 200);
});
test("one that asks first: asked, yes by those who may, remembered, and nobody else", async () => {
  const w = await world({ ...SAW, rules: [{ ...BARE, ask: ["office"] }] }); await stocked(w); const lid = w.add("cut", { cut: "Lid", coil: "C-2" }), first = await w.save(lid, {}, OFFICE);
  refused(first, NOTE, "ask"); assert.deepEqual(first.body.asks.map((x) => x.say), [NOTE]); refused(await w.save(lid, { yes: ["Something else."] }, OFFICE), NOTE, "ask");
  const no = await w.save(lid, { yes: [NOTE] }, FLOOR); refused(no, NOTE); assert.match(no.body.say, /Only the owner or .* can say yes/);
  assert.equal((await w.save(lid, { yes: [NOTE] }, OFFICE)).status, 200); const e = (await w.store.entries("trial", ["cut"])).find((x) => x.name === "Lid"); assert.equal(e.agreed[NOTE].by, "Dana");
  assert.equal((await w.save(await w.edit("cut", "Lid", { pounds: 5 }), {}, FLOOR)).status, 200, "a change that has nothing to do with it isn't asked about");
  refused(await w.save([{ ...w.add("cut", { cut: "Pan", coil: "C-2" }), agreed: { [NOTE]: { by: "Dana" } }, yes: [NOTE] }], {}, OFFICE), "Change 1: ", "asked");
  // and one that refuses can't be said yes to by anybody
  const hard = await world(); await stocked(hard); refused(await hard.save(hard.add("cut", { cut: "Lid", coil: "C-2" }), { yes: [NOTE] }), NOTE);
});
test("somebody who may not see what it turns on is told that, and not which way it went", async () => {
  const m = { ...SAW, adds: [{ ...COIL, properties: { ...COIL.properties, paid: { type: "number", unit: "$", means: "what we paid" } } }, CUT], rules: [rule("A coil that cost over $900 can't be cut on this line.", [{ property: "coil.paid", op: ">", value: 900 }])] };
  const w = await world(m, { on: false }); await w.good(OWNER, { do: "on", ...w.v, hide_money: ["warehouse"] }); await w.save([w.add("coil", { coil: "Dear", paid: 1000 }), w.add("coil", { coil: "Cheap", paid: 10 })]);
  // the saw desk's own piece shows no price, and changes the same cuts
  const desk = await w.write({ name: "Saw desk", does: "Enters cuts at the saw.", adds: [{ id: "visit", name: "Visit", plural: "Visits", means: "one visit", key: "visit", properties: { visit: T("which visit") } }], reads: { cut: ["cut", "coil", "pounds"] }, changes: [all("visit", ["warehouse"]), all("cut", ["warehouse"])], open_to: ["warehouse"], checks: [] }); await w.good(OWNER, { do: "on", ...desk, hide_money: [] }); const { people } = (await w.good(OWNER, { do: "open", ...desk })).said.shut; await w.good(OWNER, { do: "let", piece: desk.piece, people: people.map((p) => ({ id: p.id, of: p.of })) });
  const said = []; for (const c of ["Dear", "Cheap"]) { const r = await w.save(w.add("cut", { cut: `From ${c}`, coil: c }), {}, FLOOR, desk); said.push([r.status, r.body.say]); } assert.deepEqual(said[0], said[1]); assert.notEqual(said[0][0], 200); assert.match(said[0][1], /somebody who sees it has to save it/);
  assert.equal((await w.save(w.add("cut", { cut: "Ok", coil: "Cheap" }))).status, 200);
});
test("turning it on: the panel says each rule, what is there already stays and is named, and what was entered while trying is held to it", async () => {
  const free = { ...SAW, rules: [] }, w = await world(free); await stocked(w); await w.save(w.add("cut", { cut: "Old", coil: "C-2" }));
  const two = await w.write(SAW, w.v.piece), said = (await w.good(OWNER, { do: "open", ...two, draft: true })).said.rules; assert.equal(said.length, 1); assert.equal(said[0].say, NOTE); assert.match(said[0].how, /refuses it, whoever saves it/); assert.deepEqual(said[0].stand, ["Old"]);
  await w.good(OWNER, { do: "on", ...two, hide_money: [] }); w.v = two; assert.equal((await w.save(await w.edit("cut", "Old", { pounds: 9 }))).status, 200); refused(await w.save(await w.edit("cut", "Tray", { coil: "C-2" })), NOTE);
  // tried in a draft with no such rule, then the next version has it
  const d = await world(free, { on: false }); await d.good(OWNER, { do: "save", ...d.v, typed: [["coil"], ["cut", "coil"]], ops: [d.add("coil", { coil: "C-5" }), d.add("cut", { cut: "Lid", coil: "C-5" })] });
  const next = await d.write(SAW, d.v.piece), panel = (await d.good(OWNER, { do: "open", ...next, draft: true })).said.rules[0]; assert.deepEqual(panel.out, ["Lid"]);
  const on = await d.good(OWNER, { do: "on", ...next, hide_money: [], keep: true }); assert.ok(on.said.includes(`Lid was left out: ${NOTE}`), on.said); assert.equal((await d.rows("cut", next)).length, 0);
});
test("a rule that says nothing it can hold isn't taken", async () => {
  const no = async (r, like) => assert.match((await says({ rules: [r].flat() })).join("\n"), like);
  assert.deepEqual(await says({}), []);
  await no({ ...BARE, never: [] }, /1 to 6 conditions/); await no({ ...BARE, never: [{ property: "coil.colour", op: "empty" }] }, /coil\.test_sheet/); await no({ ...BARE, kind: "account" }, /one this piece adds/); await no({ ...BARE, say: "" }, /what somebody reads/);
  await no({ ...BARE, hold: "page" }, /isn't a field of a rule/); await no({ ...BARE, ask: ["driver"] }, /isn't a role to give/); await no([BARE, BARE], /says the same words/); await no("No cert, no cut", /kind, never, say, ask/);
});
