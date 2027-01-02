// Whom software that holds money is closed to (docs/build/BUILDER.md, section 4): judged by the people on the owner's own list and what each of them
// sees, asked again at every call, and opened only by the owner, for what they were told.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { ROLES, seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, endOpenings, madeDoor } from "./door.js";
import { keptBy, mapFor } from "./kept.js";
import { filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), shared = keptBy();
const load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) });
const text = (means, more = {}) => ({ type: "text", means, ...more }), kind = (id, properties, more = {}) => ({ id, name: id[0].toUpperCase() + id.slice(1), plural: `${id[0].toUpperCase()}${id.slice(1)}s`, means: `one ${id}`, properties: { [id]: text("which"), ...properties }, ...more });
const piece = (name, more) => ({ name, does: "Keeps what we write down.", changes: [], open_to: [], checks: [], ...more });
function world() {
  const store = newStore(), list = [], person = (name, role, sees = {}) => { const p = { id: name.toLowerCase(), name, role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, ...sees }; list.push(p); return p; };
  const MARCUS = { id: "owner", name: "Marcus", role: "owner" };
  const ask = (p, body) => madeDoor({ built: { store }, clientId: "trial", seat: seatOf(p), me: { id: p.id, name: p.name }, at: NOW, load, people: async () => structuredClone(list), body });
  const good = async (p, body) => { const r = await ask(p, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const write = async (m, pid = null) => { const f = filesFor(m), c = await checkedNow(store, "trial", pid, f, (await load()).map); assert.deepEqual(c.say ?? [], []); const r = await store.addVersion("trial", { piece: pid, was: null, manifest: c.manifest, files: f, at: NOW.toISOString() }); return { piece: r.piece.id, n: r.version.n, notes: c.notes }; };
  const on = async (m, pid = null, more = {}) => { const { notes, ...v } = await write(m, pid); await good(MARCUS, { do: "on", ...v, ...more }); return v; };
  const add = async (p, v, k, values) => (await good(p, { do: "save", ...v, ops: [{ do: "add", kind: k, values }], hands: [Object.keys(values)] }));
  /** Every way in there is, for somebody it is closed to. */
  const shut = async (p, v, k) => {
    for (const body of [{ do: "open" }, { do: "open", draft: true }, { do: "read", asks: { kind: k } }, { do: "read", asks: [{ kind: k }] }, { do: "save", ops: [{ do: "add", kind: k, values: {} }] }, { do: "history", kind: k }, { do: "undo", save: "s1" }, { do: "file", file: { rows: [] } }, { do: "sheet", name: "x", sheets: [] }, { do: "sheet_keep" }, { do: "sheet_out", save: "s1" }, { do: "failed", what: "error", said: "x" }])
      { const r = await ask(p, { ...v, ...body }); assert.equal(r.status, 403, `${body.do} answered ${r.status} ${JSON.stringify(r.body)}`); assert.deepEqual(Object.keys(r.body).filter((x) => !["say", "code"].includes(x)), []); }
    assert.ok(!(await good(p, { do: "list" })).pieces.some((x) => x.id === v.piece));
  };
  return { store, list, person, MARCUS, ask, good, write, on, add, shut };
}
const COST = "costs:item.last_cost_usd";
const DESK = piece("Desk", { adds: [kind("note", { words: text("what it says") })], reads: { item: ["item", "last_cost_usd"] }, changes: [{ kind: "note", may: ["add", "edit"], roles: ["sales", "manager"] }], open_to: ["sales", "manager"] });

test("software that can read a cost and save is closed to each person who doesn't see costs, whatever their role usually sees, until the owner opens it to them by name", async () => {
  const w = world(), { MARCUS } = w, ana = w.person("Ana", "sales"), lee = w.person("Lee", "manager"), kim = w.person("Kim", "manager", { sees_costs: false }), bo = w.person("Bo", "sales", { sees_costs: true });
  const d = await w.write(DESK); assert.match(d.notes.join("\n"), /Closed by itself to Sales, .*it reads last cost and also saves/);
  // before the press: who, and why, and nothing that says it is safe
  const said = (await w.good(MARCUS, { do: "open", piece: d.piece, draft: true })).said.shut;
  assert.deepEqual(said.people.map((p) => [p.name, p.of, p.open]), [["Ana", [COST], false], ["Kim", [COST], false]]);
  assert.deepEqual(said.says, ["This software can read costs. A box you tick for Ana and Kim could hold a figure worked out from one."]); assert.doesNotMatch(JSON.stringify(said), /safe|secure|protected|checked/i);
  assert.match((await w.good(MARCUS, { do: "on", piece: d.piece, n: d.n })).said, /It is closed to Ana, Kim until you open it to them\./);
  const v = { piece: d.piece, n: d.n }; for (const p of [ana, kim]) await w.shut(p, v, "note"); for (const p of [lee, bo]) await w.good(p, { do: "open", ...v });
  await w.add(MARCUS, v, "note", { words: "Pads cost 49.01" }); await w.add(MARCUS, v, "note", { words: "Call before you come" });
  // nobody but the owner opens it, and only for what they were told
  for (const p of [ana, lee]) assert.equal((await w.ask(p, { do: "let", piece: v.piece, people: [{ id: "ana", of: [COST] }] })).status, 403);
  assert.equal((await w.ask(MARCUS, { do: "let", piece: v.piece, people: [{ id: "ana", of: [] }] })).status, 409); assert.equal((await w.ask(MARCUS, { do: "let", piece: v.piece, people: [{ id: "somebody", of: [COST] }] })).status, 409); assert.equal((await w.ask(MARCUS, { do: "let", piece: v.piece, people: [] })).status, 422);
  await w.good(MARCUS, { do: "let", piece: v.piece, people: [{ id: "ana", of: [COST] }] });
  const got = (await w.good(ana, { do: "read", ...v, asks: [{ kind: "note" }, { kind: "item", limit: 2 }] })).read; assert.deepEqual(got[0].rows.map((r) => r.words), [null, "Call before you come"], "nor a note that repeats it"); assert.deepEqual(got[1].rows.map((r) => r.last_cost_usd), [null, null], "the cost itself stays hidden"); await w.shut(kim, v, "note");
  const now = (await w.good(MARCUS, { do: "open", piece: v.piece })).said.shut; assert.deepEqual(now.people.map((p) => [p.name, p.open]), [["Ana", true], ["Kim", false]]); assert.deepEqual([now.says.length, now.opened.length], [1, 1]);
  // what they may see changes: it is looked at afresh
  ana.sees_prices = false; await w.shut(ana, v, "note"); ana.sees_prices = true; bo.sees_costs = false; await w.shut(bo, v, "note");
  await w.good(MARCUS, { do: "unlet", piece: v.piece, people: [{ id: "ana" }] }); await w.shut(ana, v, "note");
});
test("what was opened for one thing isn't opened for another: a version that reads more closes again", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), m = { ...DESK, open_to: ["warehouse"], changes: [{ kind: "note", may: ["add"], roles: [] }] };
  const v = await w.on(m); await w.good(MARCUS, { do: "let", piece: v.piece, people: [{ id: "sam", of: [COST] }] }); await w.good(sam, { do: "open", ...v });
  const same = await w.on({ ...m, does: "The same again." }, v.piece); await w.good(sam, { do: "open", ...same });
  const more = await w.on({ ...m, reads: { item: ["item", "last_cost_usd", "last_price_usd"] } }, v.piece); await w.shut(sam, more, "note");
});
test("money counts through any number of pieces, words included: whoever reads what such a piece writes", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), ana = w.person("Ana", "sales");
  const passes = (name, id, from) => piece(name, { adds: [kind(id, { words: text("what it says") })], reads: { [from]: [from, "words"] }, changes: [{ kind: id, may: ["add"], roles: [] }] });
  const first = await w.on(DESK), second = await w.on(passes("Middle", "copy", "note")), third = await w.on(passes("Next", "again", "copy"));
  // the last one saves nothing and reads no figure at all: only words somebody else's software wrote
  const floor = await w.on(piece("Floor", { reads: { again: ["again", "words"] }, open_to: ["warehouse", "sales"] })), said = (await w.good(MARCUS, { do: "open", piece: floor.piece })).said.shut;
  assert.deepEqual(said.people.map((p) => [p.name, p.of]), [["Sam", [COST]], ["Ana", [COST]]]); assert.deepEqual(said.says, ["It shows what Next changes, and money Sam and Ana may not see could be told by that."]);
  await w.add(MARCUS, first, "note", { words: "Pads cost 49.01" }); await w.add(MARCUS, second, "copy", { words: "Pads cost 49.01" }); await w.add(MARCUS, third, "again", { words: "Pads cost 49.01" });
  await w.shut(sam, floor, "again"); await w.shut(ana, floor, "again");
  // the one that read it is gone, and so is what was written: the words were, and their history is
  await w.good(MARCUS, { do: "out", piece: first.piece, sure: true }); await w.shut(sam, floor, "again");
  const row = (await w.good(MARCUS, { do: "read", ...third, asks: { kind: "again" } })).read.rows[0]; const free = await w.on({ ...passes("Next", "again", "copy"), reads: {}, changes: [{ kind: "again", may: ["add", "remove"], roles: [] }] }, third.piece);
  await w.good(MARCUS, { do: "save", ...free, ops: [{ do: "remove", kind: "again", key: row.key }] }); await w.shut(sam, floor, "again");
});
test("turned on, a piece that can write money's words into what others read closes those too, and the owner reads that first", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), jobs = await w.on(piece("Jobs", { adds: [kind("chore", { say: text("what to do") })], changes: [{ kind: "chore", may: ["add", "edit"], roles: ["warehouse"] }], open_to: ["warehouse"] }));
  await w.add(sam, jobs, "chore", { say: "Load bay 2" });
  const bid = await w.write(piece("Bids", { reads: { order: ["order", "total_usd"], chore: ["chore", "say"] }, changes: [{ kind: "chore", may: ["edit"], roles: [], only: ["say"] }] })), said = (await w.good(MARCUS, { do: "open", piece: bid.piece, draft: true })).said.shut;
  assert.deepEqual(said.closes, [{ name: "Jobs", who: ["Sam"], says: ["It shows what Bids changes, and money Sam may not see could be told by that."] }]); await w.good(sam, { do: "open", ...jobs });
  await w.good(MARCUS, { do: "on", piece: bid.piece, n: bid.n }); await w.shut(sam, jobs, "chore");
  // written, then undone: what was written can still be read in its history, so it stays closed
  const [r] = (await w.good(MARCUS, { do: "read", ...jobs, asks: { kind: "chore" } })).read.rows, v = { piece: bid.piece, n: bid.n }, { save } = await w.good(MARCUS, { do: "save", ...v, ops: [{ do: "edit", kind: "chore", key: r.key, values: { say: "Worth 1,204" }, was: { say: r.say } }] });
  await w.good(MARCUS, { do: "undo", ...v, save }); await w.good(MARCUS, { do: "out", piece: bid.piece, sure: true }); await w.shut(sam, jobs, "chore");
});
test("money typed in and kept from somebody closes it to them, and follows the owner's word when that changes", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), dana = w.person("Dana", "office"), m = piece("Rentals", { adds: [kind("rental", { fee: { type: "number", unit: "$", means: "what they pay" }, note: text("anything") })], changes: [{ kind: "rental", may: ["add", "edit"], roles: ["office", "warehouse"] }], open_to: ["office", "warehouse"] });
  const v = await w.on(m, null, { hide_money: ["warehouse"] }); await w.add(dana, v, "rental", { fee: 77.5, note: "fee 77.5" }); await w.shut(sam, v, "rental");
  assert.deepEqual((await w.good(MARCUS, { do: "open", piece: v.piece })).said.shut.says, ["The fee typed into it is hidden from Sam. A box you tick could hold a figure worked out from it."]);
  // a version that no longer keeps the fee still holds the words
  const less = structuredClone(m); delete less.adds[0].properties.fee; const two = await w.on(less, v.piece); await w.shut(sam, two, "rental");
  const three = await w.on(m, v.piece, { hide_money: [] }); assert.equal((await w.good(sam, { do: "read", ...three, asks: { kind: "rental" } })).read.rows[0].fee, 77.5);
});
test("software that reads no money, itself or through others, opens to its roles as before; and one that only shows prices opens with them left out", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"); await w.on(DESK);
  const v = await w.on(piece("Shifts", { adds: [kind("shift", { words: text("what happened") })], reads: { order: ["order", "date"] }, changes: [{ kind: "shift", may: ["add"], roles: ["warehouse"] }], open_to: ["warehouse"] }));
  await w.add(sam, v, "shift", { words: "Quiet" }); assert.deepEqual((await w.good(MARCUS, { do: "open", piece: v.piece })).said.shut.people, []);
  const show = await w.on(piece("Orders", { reads: { order: ["order", "total_usd"] }, open_to: ["warehouse"] })); assert.equal((await w.good(sam, { do: "read", ...show, asks: { kind: "order", limit: 1 } })).read.rows[0].total_usd, null);
});

test("what is signed keeps its content and its words through a draft, a renamed choice and a changed sign-off, and the owner is told before the press", async () => {
  const w = world(), { MARCUS } = w, slip = (more = {}, change = () => {}) => { const k = kind("slip", { slip: text("its number", { numbered: { from: 100 } }), pieces: { type: "number", unit: "pieces", means: "how many" }, step: text("where it is", { choices: ["Quoted", "Made"] }) }, { signs: { approved: { means: "it may be made", roles: [], locks: true } } }); change(k); return piece("Slips", { adds: [k], changes: [{ kind: "slip", may: ["add", "edit", "remove"], roles: [] }], ...more }); };
  const v = await w.on(slip()), [r] = (await w.add(MARCUS, v, "slip", { pieces: 10, step: "Quoted" })).saved.rows, sign = { kind: "slip", key: r.key, sign: "approved" }; await w.good(MARCUS, { do: "save", ...v, ops: [{ do: "sign", ...sign, was: { pieces: 10, step: "Quoted" } }] });
  // taken off, changed and signed again in a draft: what stands is what was signed
  const d = await w.write(slip({ does: "Two." }), v.piece), x = { piece: d.piece, n: d.n }; await w.good(MARCUS, { do: "save", ...x, ops: [{ do: "unsign", ...sign }] }); await w.good(MARCUS, { do: "save", ...x, ops: [{ do: "edit", kind: "slip", key: r.key, values: { pieces: 999 }, was: { pieces: 10 } }] });
  assert.deepEqual((await w.good(MARCUS, { do: "open", piece: v.piece, draft: true })).said.loses, ["One thing you changed while trying is signed. What was signed stays as it was signed, and your change to it is left out."]);
  await w.good(MARCUS, { do: "on", ...x, keep: true }); const stands = async (n) => { const [q] = (await w.good(MARCUS, { do: "read", piece: v.piece, n, asks: { kind: "slip" } })).read.rows; return [q.pieces, q.step, q.approved_by]; }; assert.deepEqual(await stands(x.n), [10, "Quoted", "Marcus"]);
  const no = async (m, re) => assert.match(((await checkedNow(w.store, "trial", v.piece, filesFor(m), (await load()).map)).say ?? []).join(" "), re);
  await no(slip({}, (k) => { k.properties.step = { ...k.properties.step, choices: ["Cancelled", "Made"], renamed: { Quoted: "Cancelled" } }; }), /signed with step "Quoted"/);
  await no(slip({}, (k) => { k.signs.approved.means = "it was paid in full"; }), /which said "it may be made"/); await no(slip({}, (k) => { k.properties.pieces.unit = "boxes"; }), /counted in pieces/);
});
test("before the press: numbers Hubricon stops giving, and a kind that goes away with signed things in it; and nobody else's software takes that kind over", async () => {
  const w = world(), { MARCUS } = w, slip = (numbered = true) => kind("slip", { slip: text("its number", numbered ? { numbered: { from: 100 } } : {}), says: text("what") }, { signs: { approved: { means: "it may be made", roles: [], locks: true } } }), m = (adds) => piece("Slips", { adds, changes: adds.map((k) => ({ kind: k.id, may: ["add", "edit"], roles: [] })) }), loses = async (pid) => (await w.good(MARCUS, { do: "open", piece: pid, draft: true })).said.loses;
  const v = await w.on(m([slip()])), [r] = (await w.add(MARCUS, v, "slip", { says: "Gate" })).saved.rows; await w.good(MARCUS, { do: "save", ...v, ops: [{ do: "sign", kind: "slip", key: r.key, sign: "approved", was: { says: "Gate" } }] });
  await w.write(m([slip(false)]), v.piece); assert.deepEqual(await loses(v.piece), ["Hubricon no longer gives each slip its number. It is typed in by hand from then on, so one can be changed, and the same one given twice."]);
  const bare = slip(); delete bare.properties.says; await w.write(m([bare]), v.piece); assert.deepEqual(await loses(v.piece), ["It no longer shows says on slips. 1 of them has it filled in, 1 of them signed. It stays kept, out of sight."]);
  const gone = await w.on(m([kind("other", {})]), v.piece); await w.write(m([kind("other", {})]), v.piece); assert.deepEqual(await loses(v.piece), []);
  const said = async (m2, pid = null) => ((await checkedNow(w.store, "trial", pid, filesFor(m2), (await load()).map)).say ?? []).join(" "); assert.match(await said({ ...m([slip()]), name: "Not theirs" }), /another piece kept slip before/);
  // its own piece may bring it back, as it was
  assert.equal(await said(m([slip()]), v.piece), ""); const other = slip(); other.properties.says = { type: "date", means: "when" }; assert.match(await said(m([other]), v.piece), /slip\.says was text/); void gone;
});
test("our words name a property the way it is said, never by its id; and putting the last version back says whom it is closed to", async () => {
  const w = world(), { MARCUS } = w, ana = w.person("Ana", "sales"), run = (numbered) => ({ ...kind("run", { run_no: text("its number", numbered ? { numbered: { from: 100 } } : {}) }), key: "run_no" }), m = (more, numbered = true) => { const k = run(numbered); delete k.properties.run; return piece("Runs", { adds: [k], changes: [{ kind: "run", may: ["add"], roles: ["sales"] }], open_to: ["sales"], ...more }); };
  const v = await w.on(m({ reads: { item: ["item", "last_cost_usd"] } })), typed = await w.ask(MARCUS, { do: "save", ...v, ops: [{ do: "add", kind: "run", values: { run_no: "7" } }, { do: "add", kind: "run", values: { run_no: "7" } }] });
  assert.equal(typed.status, 422); assert.match(typed.body.say, /^There is already a run numbered 7\.$/);
  const next = await w.write(m({}, false), v.piece); assert.match((await w.good(MARCUS, { do: "open", piece: v.piece, draft: true })).said.loses.join(), /no longer gives each run its number\./);
  await w.good(MARCUS, { do: "on", piece: next.piece, n: next.n }); assert.deepEqual((await w.good(MARCUS, { do: "back", piece: v.piece, look: true })).shuts, [ana.name]);
});
test("a refusal names a list and a property in the owner's words, by whichever way it comes; and a call its code made wrongly is marked as its writer's", async () => {
  const w = world(), LEE = w.person("Lee", "office"), ord = { id: "ord", name: "Shop order", plural: "Shop orders", means: "one order in the shop", key: "ord", sheet: { shp_dt: "Ship date" }, properties: { ord: text("the order number"), shp_dt: { type: "date", means: "when it goes" }, stp: text("where it stands", { choices: ["Cut", "Sent"] }) } };
  const v = await w.on(piece("Orders", { adds: [ord], reads: {}, changes: [{ kind: "ord", may: ["add"], roles: ["office"] }, { kind: "ord", may: ["edit"], roles: ["office"], only: ["stp"] }], open_to: ["office"] }));
  const [row] = (await w.add(w.MARCUS, v, "ord", { ord: "A1", stp: "Cut" })).saved.rows, save = (p, op) => w.ask(p, { do: "save", ...v, ops: [op] }), edit = (values) => ({ do: "edit", kind: "ord", key: row.key, values, was: Object.fromEntries(Object.keys(values).map((x) => [x, row[x] ?? null])) });
  for (const [who, op, says] of [
    [LEE, edit({ shp_dt: "2026-07-01" }), "Your role can't change the ship date here. The owner can change it."], [w.MARCUS, edit({ shp_dt: "2026-07-01" }), "This piece doesn't change the ship date. Its manifest has to say so first."],
    [w.MARCUS, { do: "remove", kind: "ord", key: row.key }, "This piece doesn't remove any shop orders. Its manifest has to say so first."], [w.MARCUS, edit({ stp: "Lost" }), "\"where it stands\" is one of Cut, Sent."],
    [w.MARCUS, { do: "add", kind: "ord", values: { ord: "A2", shp_dt: "soon" } }, "the ship date is a day, written like 2026-06-05."],
  ]) { const r = await save(who, op); assert.equal(r.body.say.toLowerCase(), says.toLowerCase()); assert.doesNotMatch(r.body.say, /\b(ord|shp|stp)\b/); }
  assert.deepEqual((await w.good(w.MARCUS, { do: "open", ...v })).said.keeps.map((x) => [x.name, x.of.map((p) => p.name)]), [["Shop orders", ["order number", "ship date", "where it stands"]]]);
  // what only its writer can put right carries a mark of its own, so a screen doesn't read an id out to the owner
  for (const body of [{ do: "read", asks: { kind: "ord", sort: "shp_dtt" } }, { do: "read", asks: { kind: "ord", fields: ["nope"] } }, { do: "read", asks: { kind: "ordr" } }, { do: "save", ops: [{ do: "add", kind: "ord", values: { ord: "A3", nope: 1 } }] }]) { const r = await w.ask(w.MARCUS, { ...v, ...body }); assert.equal(r.status, 422); assert.ok(["asked", "undeclared"].includes(r.body.code), JSON.stringify(r.body)); }
  assert.ok(!["asked", "undeclared"].includes((await save(w.MARCUS, edit({ stp: "Lost" }))).body.code));
});
test("a property that says no more than its own id is asked for in words before it is kept", async () => {
  const m = (p, means) => piece("Orders", { adds: [{ id: "job_line", name: "Job line", plural: "Job lines", means: "one line", key: p, properties: { [p]: text(means) } }], reads: {} });
  for (const [p, means] of [["ord", "ord"], ["ord", " Ord. "], ["shp_dt", "shp dt"]]) assert.match((await checkedNow(newStore(), "trial", null, filesFor(m(p, means)), (await load()).map)).say?.join() ?? "", /means says what it is as the owner would/, means);
  for (const [p, means] of [["ord", "the order number"], ["customer", "customer"], ["due", "due"]]) assert.equal((await checkedNow(newStore(), "trial", null, filesFor(m(p, means)), (await load()).map)).say, undefined, means);
});
test("a kind that goes away is said before the press", async () => {
  const w = world(), { MARCUS } = w, m = (id) => piece("Slips", { adds: [kind(id, {})], changes: [{ kind: id, may: ["add"], roles: [] }] }), v = await w.on(m("slip")); await w.add(MARCUS, v, "slip", { slip: "A" }); await w.add(MARCUS, v, "slip", { slip: "B" });
  await w.write(m("other"), v.piece); assert.deepEqual((await w.good(MARCUS, { do: "open", piece: v.piece, draft: true })).said.loses, ["It no longer has slips. 2 slips are entered. They stay kept, and nobody can open them while this version is on."]);
});

const notes = (id, more = {}, changes = [{ kind: id, may: ["add", "edit"], roles: ["warehouse"] }]) => piece(`${id[0].toUpperCase()}${id.slice(1)}s`, { adds: [kind(id, { words: text("what it says"), ...more })], changes, open_to: ["warehouse"] });
const money = (means, unit = "$") => ({ type: "number", unit, means });
test("a list is closed by whatever a piece that reads a cost may do to it, and stays closed once that piece is out, with everything that shows it", async () => {
  for (const [id, may, more] of [["tick", ["remove"], {}], ["slip", ["edit"], { signs: { ok: { means: "it is fine", roles: ["warehouse"], locks: false } } }], ["line", ["add"], {}]]) {
    const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), kept = id === "line" ? "row" : id, m = notes(kept); Object.assign(m.adds[0], more); const v = await w.on(m); await w.add(sam, v, kept, { words: "One" });
    // one that reads that list and shows it, and one that only links to it
    const seen = await w.on(piece("Board", { reads: { [kept]: [kept] }, open_to: ["warehouse"] })), hours = kind("hour", { on: text("which one it was for") }, { links: { on: kept } }), sheet = await w.on(piece("Hours", { adds: [hours], changes: [{ kind: "hour", may: ["add"], roles: ["warehouse"] }], open_to: ["warehouse"] }));
    for (const x of [v, seen, sheet]) await w.good(sam, { do: "open", ...x });
    const desk = await w.write(piece("Tidy", { reads: { item: ["last_cost_usd"], [kept]: [kept] }, changes: [{ kind: kept, may, roles: [] }] })), said = (await w.good(MARCUS, { do: "open", piece: desk.piece, draft: true })).said.shut.closes;
    assert.deepEqual(said.map((x) => [x.name, x.who]), [[m.name, ["Sam"]], ["Board", ["Sam"]], ["Hours", ["Sam"]]], `may ${may}`);
    await w.good(MARCUS, { do: "on", piece: desk.piece, n: desk.n }); for (const [x, k] of [[v, kept], [seen, kept], [sheet, "hour"]]) await w.shut(sam, x, k);
    // it changed nothing at all, and is gone: it could have
    await w.good(MARCUS, { do: "out", piece: desk.piece }); for (const [x, k] of [[v, kept], [seen, kept], [sheet, "hour"]]) await w.shut(sam, x, k);
    const again = await w.on({ ...m, does: "Another version of it." }, v.piece); await w.shut(sam, again, kept);
    const of = (await w.good(MARCUS, { do: "open", piece: v.piece })).said.shut.people[0]; assert.deepEqual([of.of, of.fields], [[COST], ["last cost"]]); await w.good(MARCUS, { do: "let", piece: v.piece, people: [{ id: "sam", of: of.of }] }); await w.good(sam, { do: "open", ...again }); await w.shut(sam, seen, kept);
  }
});
test("what a draft that read a cost took out or signed closes the list too, when a later draft without the cost goes on and keeps it", async () => {
  for (const did of ["remove", "sign", "edit"]) {
    const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), m = notes("note"); m.adds[0].signs = { ok: { means: "it is fine", roles: ["warehouse"], locks: false } }; m.changes = [{ kind: "note", may: ["add", "edit", "remove"], roles: [] }];
    const v = await w.on(m); for (const words of ["One", "Two"]) await w.add(MARCUS, v, "note", { words }); await w.good(sam, { do: "open", ...v });
    const reads = await w.write({ ...m, reads: { item: ["last_cost_usd"] } }, v.piece), d = { piece: reads.piece, n: reads.n }, [r] = (await w.good(MARCUS, { do: "read", ...d, asks: { kind: "note" } })).read.rows;
    await w.good(MARCUS, { do: "save", ...d, ops: [{ remove: { do: "remove", kind: "note", key: r.key }, sign: { do: "sign", kind: "note", key: r.key, sign: "ok", was: { words: r.words } }, edit: { do: "edit", kind: "note", key: r.key, values: { words: "3" }, was: { words: r.words } } }[did]] });
    const plain = await w.write({ ...m, does: "Reads nothing." }, v.piece), x = { piece: plain.piece, n: plain.n }; await w.good(MARCUS, { do: "on", ...x, keep: true }); await w.shut(sam, x, "note");
  }
});
test("an opening is for each money field by its name: one more, read or typed in, closes it again, and the owner is told who loses it before the press and may open it again there", async () => {
  const base = { ...DESK, open_to: ["warehouse", "office"], changes: [{ kind: "note", may: ["add"], roles: [] }] };
  for (const [what, m, fields, hide] of [["another cost", { ...base, reads: { item: ["item", "last_cost_usd"], supplier: ["supplier", "spend_usd"] } }, ["last cost", "spend"]], ["a money field in one that reads a cost", { ...base, adds: [kind("note", { words: text("what it says"), wage: money("what each earns") })] }, ["last cost", "wage"]]]) {
    const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), dana = w.person("Dana", "office"), v = await w.on(base); await w.good(MARCUS, { do: "let", piece: v.piece, people: [{ id: "sam", of: [COST] }] }); await w.good(sam, { do: "open", ...v });
    const two = await w.write(m, v.piece), x = { piece: two.piece, n: two.n }, said = (await w.good(MARCUS, { do: "open", piece: v.piece, draft: true })).said.shut, p = said.people.find((q) => q.id === "sam");
    assert.deepEqual([p.open, p.lost, p.fields], [false, [fields[1]], fields], what); assert.equal(said.people.find((q) => q.id === "dana").lost, undefined, "Dana never had it"); assert.deepEqual(said.lost, [`You opened it to Sam for the last cost. Now it can also show the ${fields[1]}, so it closes to them again.`]);
    // pressed with nothing said of Sam: closed, and it stays closed when that field is taken out again
    await w.good(MARCUS, { do: "on", ...x }); await w.shut(sam, x, "note"); const three = await w.on({ ...base, does: "As it was." }, v.piece); await w.shut(sam, three, "note");
    // opened again in the same press, for what was read
    const four = await w.write({ ...m, does: "Again." }, v.piece), y = { piece: four.piece, n: four.n }; assert.equal((await w.ask(MARCUS, { do: "on", ...y, let: [{ id: "sam", of: [COST] }] })).status, 409); await w.good(MARCUS, { do: "on", ...y, let: [{ id: "sam", of: p.of }] }); await w.good(sam, { do: "open", ...y }); await w.shut(dana, y, "note");
  }
  // money typed in: opened for the fee, and then there are wages
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), one = notes("fee_note", { fee: money("the fee") }), v = await w.on(one, null, { hide_money: ["warehouse"] }), of = "role:warehouse:fee_note.fee"; await w.good(MARCUS, { do: "let", piece: v.piece, people: [{ id: "sam", of: [of] }] }); await w.good(sam, { do: "open", ...v });
  const two = await w.on(notes("fee_note", { fee: money("the fee"), wage: money("what each earns") }), v.piece); await w.shut(sam, two, "fee_note");
  // shown to the whole role, then hidden from it again: what was opened before that is over
  const x = world(), pat = x.person("Pat", "warehouse"), a = await x.on(one, null, { hide_money: ["warehouse"] }); await x.good(x.MARCUS, { do: "let", piece: a.piece, people: [{ id: "pat", of: [of] }] }); await x.good(pat, { do: "open", ...a });
  const b = await x.on({ ...one, does: "For all." }, a.piece, { hide_money: [] }); await x.good(pat, { do: "open", ...b }); await x.shut(pat, await x.on(one, a.piece, { hide_money: ["warehouse"] }), "fee_note");
});
test("a role or a sight taken away ends what was opened for good: giving it back opens nothing", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), ana = w.person("Ana", "warehouse"), m = { ...DESK, open_to: ["warehouse", "office"], changes: [{ kind: "note", may: ["add"], roles: [] }] }, v = await w.on(m), other = await w.on({ ...m, name: "Second", adds: [kind("second", {})], changes: [{ kind: "second", may: ["add"], roles: [] }] });
  for (const x of [v, other]) await w.good(MARCUS, { do: "let", piece: x.piece, people: ["sam", "ana"].map((id) => ({ id, of: [COST] })) }); for (const x of [v, other]) await w.good(sam, { do: "open", ...x });
  await endOpenings(w.store, "trial", "sam"); for (const x of [v, other]) { await w.shut(sam, x, x === v ? "note" : "second"); await w.good(ana, { do: "open", ...x }); }
  // and where nobody ended it, one given to the role before isn't the new role's, whatever they see
  ana.role = "office"; await w.shut(ana, v, "note");
});
test("what hides money is never passed over without a word", async () => {
  const w = world(), { MARCUS } = w, v = await w.write(notes("note")), on = { do: "on", piece: v.piece, n: v.n };
  const r = await w.ask(MARCUS, { ...on, hide_money: ["warehouse"] }); assert.equal(r.status, 422); assert.equal(r.body.say, "Nothing it keeps is counted as money, so there is nothing to hide from Warehouse. Turn it on without that, or have your LLM give the number its unit.");
  const odd = await w.ask(MARCUS, { ...on, hide_money: ["drivers"] }); assert.equal(odd.status, 422); assert.match(odd.body.say, /drivers isn't a role/); await w.good(MARCUS, { ...on, hide_money: [] });
});
test("a number that may be money is treated as money until the owner says it isn't, and their answer holds while it says the same", async () => {
  const w = world(), { MARCUS } = w, m = (unit = "%", means = "our margin on it") => notes("note", { rate: money(means, unit) }), v = await w.write(m()), x = { piece: v.piece, n: v.n }, said = async () => (await w.good(MARCUS, { do: "open", piece: v.piece, draft: true })).said;
  assert.deepEqual((await said()).ask, [{ id: "note.rate", name: "rate", of: "Notes", unit: "%", word: "margin", money: true }]); assert.deepEqual((await said()).typed.of, ["rate"]); assert.match(v.notes.join(" "), /note\.rate is counted in "%", and "margin" in its name or what it means is why it may be money\. The owner is asked before it goes on, and until then it counts as money/);
  await w.good(MARCUS, { do: "on", ...x, plain: ["note.rate"] }); const now = (await w.good(MARCUS, { do: "open", piece: v.piece })).said; assert.equal(now.typed, null); assert.equal(now.ask[0].money, false);
  await w.write({ ...m(), does: "The same number." }, v.piece); assert.equal((await said()).ask[0].money, false); await w.write(m("%", "what we make on it, our margin"), v.piece); assert.equal((await said()).ask[0].money, true, "it says something else now");
  const z = await w.write(m("% of the price"), v.piece); assert.equal((await said()).ask[0].money, true); await w.good(MARCUS, { do: "on", piece: z.piece, n: z.n, plain: ["note.rate"] }); await w.write(m("k"), v.piece); assert.equal((await said()).ask[0].money, true, "it counts something else now");
  // what is money whatever anybody says
  const sure = notes("sum", { rate: money("a day", "MXN") }); sure.name = "Sums"; const s = await w.write(sure); assert.equal((await w.ask(MARCUS, { do: "on", piece: s.piece, n: s.n, plain: ["sum.rate"] })).body.say, "The rate of sums is money by its unit. Nothing was turned on.");
});
test("a figure written into the code: the owner reads each and says yes, and one that is a cost in their books closes the piece to whoever may not see it", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), lee = w.person("Lee", "manager"), { map } = await load(), item = map.things("item").find((x) => x.last_cost_usd % 1), cost = item.last_cost_usd.toFixed(2), show = piece("Pads sheet", { open_to: ["warehouse", "manager"] });
  const put = async (html, app_js = "document.title = 'x';", pid = null) => { const f = filesFor(show, { "index.html": html, "app.js": app_js }), c = await checkedNow(w.store, "trial", pid, f, map); assert.deepEqual(c.say ?? [], []); const r = await w.store.addVersion("trial", { piece: pid, was: null, manifest: c.manifest, files: f, at: NOW.toISOString() }); return { v: { piece: r.piece.id, n: r.version.n }, notes: c.notes.join("\n") }; };
  const a = await put(`<main>\n<p>Pads cost us $${cost} a bale</p></main>`), said = (await w.good(MARCUS, { do: "open", piece: a.v.piece, draft: true })).said; assert.match(a.notes, new RegExp(`index\\.html, line 2: "Pads cost us \\$${cost} a bale"`));
  assert.deepEqual(said.figures, [{ file: "index.html", line: 2, words: `Pads cost us $${cost} a bale`, same: ["last cost", "unit cost"] }]); assert.deepEqual(said.shut.people.map((p) => p.name), ["Sam"]); assert.match(said.shut.says.join(), /Its code has a figure that is the last cost and unit cost of something in your books/);
  const no = await w.ask(MARCUS, { do: "on", ...a.v }); assert.equal(no.status, 422); assert.match(no.body.say, /money written into it/); await w.good(MARCUS, { do: "on", ...a.v, figures: 1 }); await w.good(lee, { do: "open", ...a.v }); const r = await w.ask(sam, { do: "open", ...a.v }); assert.equal(r.status, 403);
  // in the code, with nothing beside it that says money
  const b = await put("<main id=out></main>", `const ROWS = [["x", ${cost}]];`); await w.good(MARCUS, { do: "on", ...b.v, figures: 1 }); assert.equal((await w.ask(sam, { do: "open", ...b.v })).status, 403);
  // a figure of their own that is nobody's cost is read and confirmed, and closes nothing
  const c = await put("<main><p>Orders over $1,000,003.77 go to Marcus</p></main>"); assert.equal((await w.ask(MARCUS, { do: "on", ...c.v })).status, 422); await w.good(MARCUS, { do: "on", ...c.v, figures: 1 }); await w.good(sam, { do: "open", ...c.v });
  const d = await put("<main><p>Three trucks, 12 pallets each</p></main>", "const rows = Array.from({ length: 40 }, (_, i) => i * 1.5);"); assert.deepEqual((await w.good(MARCUS, { do: "open", piece: d.v.piece, draft: true })).said.figures, []); await w.good(MARCUS, { do: "on", ...d.v }); await w.good(sam, { do: "open", ...d.v });
});

test("money typed in, or brought in by a sheet, starts out seen by those alone who see that sort of money here already, and the rest open the piece with it left out", async () => {
  const w = world(), { MARCUS } = w, wes = w.person("Wes", "warehouse"), una = w.person("Una", "office"), ana = w.person("Ana", "sales"), lee = w.person("Lee", "manager"), every = ["warehouse", "office", "sales", "manager"];
  const JOB = (means, id = "shop_job", more = {}) => piece("Jobs", { adds: [kind(id, { step: text("the step it is on"), money: { type: "number", unit: "$", means } }, more)], changes: [{ kind: id, may: ["add", "edit"], roles: every }], open_to: every }), typed = async (v) => (await w.good(MARCUS, { do: "open", ...v, draft: true })).said.typed.roles.filter((r) => r.sees).map((r) => r.id);
  // said to be ours to a customer from end to end, or both sights: whoever's price it is, a word that isn't known is never a yes
  const TWO = ["manager"], start = async (means, more, i) => (await w.good(MARCUS, { do: "open", ...(await w.write(JOB(means, `k_${i}`, more))), draft: true })).said.typed, costs = ["what the mill charges", "the hauler's quote", "their price each", "the mill's invoice total", "last quote from the mill", "invoice from the painter", "what the hauler charged", "what they bill us", "supplier price",
    "what we were quoted", "price of the yarn we sell", "what the mill charges for what we sell", "our price from the mill", "what we charged back to the mill", "what we quoted and what the mill charged", "quote", "invoice total", "sale price at the mill", "what we quoted for by the mill", "deposit"], ours = ["what we quoted", "what we charge the customer", "the price we sell it for", "price quoted to the customer", "our selling price", "what the customer pays us", "the day rate we charge", "what we charge for the rack"];
  for (const [i, x] of costs.entries()) { const t = await start(x, {}, `c${i}`); assert.deepEqual(t.roles.filter((r) => r.sees).map((r) => r.id), TWO, x); assert.deepEqual(t.maybe, [`k_c${i}.money`], x); }
  for (const [i, x] of ours.entries()) { const t = await start(x, {}, `o${i}`); assert.deepEqual(t.roles.filter((r) => r.sees).map((r) => r.id).sort(), ["manager", "office", "sales"], x); assert.deepEqual(t.maybe, [], x); }
  assert.deepEqual((await start("what we quoted", { sheet: { k_s1: "Job", step: "Step", money: "Mill quote" } }, "s1")).roles.filter((r) => r.sees).map((r) => r.id), TWO, "its column in the sheet says otherwise");
  const { notes, ...cost } = await w.write(JOB("what it costs us", "shop_job", { sheet: { shop_job: "Job", step: "Step", money: "What it costs us" } })); assert.match(notes.join("\n"), /starts out hidden from .*Warehouse.*who opens the piece without it/); assert.doesNotMatch(notes.join("\n"), /Closed by itself/);
  assert.deepEqual(await typed(cost), ["manager"]); assert.deepEqual((await typed(await w.write(JOB("what we quoted", "quoted_job")))).sort(), ["manager", "office", "sales"]); assert.deepEqual(await typed(await w.write(JOB("the amount", "third_job"))), ["manager"], "where its words don't say which, both");
  // turned on without a word about it, it is as it was shown: hidden, and closed to those nobody let in
  await w.add(MARCUS, cost, "shop_job", { shop_job: "J1", step: "Cutting", money: 49.01 }); const shut = (await w.good(MARCUS, { do: "open", ...cost, draft: true })).said.shut; assert.ok(shut.people.every((p) => p.typed)); assert.deepEqual(shut.staff.map((p) => p.name), ["Wes", "Una", "Ana", "Lee"]);
  const { said } = await w.good(MARCUS, { do: "on", ...cost, keep: true, let: shut.people.filter((p) => p.name !== "Ana").map(({ id, of }) => ({ id, of })) }); assert.match(said, /It is closed to Ana until/); await w.shut(ana, cost, "shop_job");
  const row = async (p) => (await w.good(p, { do: "read", ...cost, asks: { kind: "shop_job" } })).read.rows[0];
  for (const p of [wes, una]) { const r = await row(p); assert.deepEqual([r.shop_job, r.step, r.money ?? null], ["J1", "Cutting", null], p.name); assert.doesNotMatch(JSON.stringify(await w.good(p, { do: "read", ...cost, asks: { kind: "shop_job", sum: "money" } }).catch(() => null)), /49\.01/); } assert.equal((await row(lee)).money, 49.01);
  await w.add(wes, cost, "shop_job", { shop_job: "J2", step: "Packed" });
});

test("what the owner said of money typed in stands over later versions, and is asked again only of money that is new", async () => {
  const w = world(), { MARCUS } = w, open_to = ["warehouse", "sales"], fee = { type: "number", unit: "$", means: "what they were quoted" }, J = (more = {}) => piece("Jobs", { adds: [kind("shop_job", { quoted: fee, ...more })], changes: [{ kind: "shop_job", may: ["add"], roles: open_to }], open_to }), sees = async (v) => (await w.good(MARCUS, { do: "open", ...v, draft: true })).said.typed.roles.filter((r) => r.sees).map((r) => r.id).sort();
  const v = await w.on(J(), null, { hide_money: [] }); assert.deepEqual(await sees(await w.write({ ...J(), does: "Again." }, v.piece)), ["sales", "warehouse"]); assert.deepEqual(await sees(await w.write(J({ note: text("a note"), wages: { type: "number", unit: "$", means: "the wages in it" } }), v.piece)), []);
  // a person who doesn't see what their role usually does
  w.person("Dee", "sales", { sees_prices: false }); assert.deepEqual(await sees(await w.write({ ...J(), name: "Other", adds: [{ ...J().adds[0], id: "other_job", key: undefined }], changes: [{ kind: "other_job", may: ["add"], roles: open_to }] })), []);
});
