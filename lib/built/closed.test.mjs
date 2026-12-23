// Whom software that holds money is closed to (docs/build/BUILDER.md, section 4): judged by the people on the owner's own list and what each of them
// sees, asked again at every call, and opened only by the owner, for what they were told.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { ROLES, seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, madeDoor } from "./door.js";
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
  const add = async (p, v, k, values) => (await good(p, { do: "save", ...v, ops: [{ do: "add", kind: k, values }] }));
  /** Every way in there is, for somebody it is closed to. */
  const shut = async (p, v, k) => {
    for (const body of [{ do: "open" }, { do: "open", draft: true }, { do: "read", asks: { kind: k } }, { do: "read", asks: [{ kind: k }] }, { do: "save", ops: [{ do: "add", kind: k, values: {} }] }, { do: "history", kind: k }, { do: "undo", save: "s1" }, { do: "file", file: { rows: [] } }, { do: "sheet", name: "x", sheets: [] }, { do: "sheet_keep" }, { do: "sheet_out", save: "s1" }, { do: "failed", what: "error", said: "x" }])
      { const r = await ask(p, { ...v, ...body }); assert.equal(r.status, 403, `${body.do} answered ${r.status} ${JSON.stringify(r.body)}`); assert.deepEqual(Object.keys(r.body).filter((x) => !["say", "code"].includes(x)), []); }
    assert.ok(!(await good(p, { do: "list" })).pieces.some((x) => x.id === v.piece));
  };
  return { store, list, person, MARCUS, ask, good, write, on, add, shut };
}
const DESK = piece("Desk", { adds: [kind("note", { words: text("what it says") })], reads: { item: ["item", "last_cost_usd"] }, changes: [{ kind: "note", may: ["add", "edit"], roles: ["sales", "manager"] }], open_to: ["sales", "manager"] });

test("software that can read a cost and save is closed to each person who doesn't see costs, whatever their role usually sees, until the owner opens it to them by name", async () => {
  const w = world(), { MARCUS } = w, ana = w.person("Ana", "sales"), lee = w.person("Lee", "manager"), kim = w.person("Kim", "manager", { sees_costs: false }), bo = w.person("Bo", "sales", { sees_costs: true });
  const d = await w.write(DESK); assert.match(d.notes.join("\n"), /Closed by itself to Sales, .*it reads last cost and also saves/);
  // before the press: who, and why, and nothing that says it is safe
  const said = (await w.good(MARCUS, { do: "open", piece: d.piece, draft: true })).said.shut;
  assert.deepEqual(said.people.map((p) => [p.name, p.of, p.open]), [["Ana", ["costs"], false], ["Kim", ["costs"], false]]);
  assert.deepEqual(said.says, ["This software can read costs, and it could write one into a note Ana and Kim can read."]); assert.doesNotMatch(JSON.stringify(said), /safe|secure|protected|checked/i);
  assert.match((await w.good(MARCUS, { do: "on", piece: d.piece, n: d.n })).said, /It is closed to Ana, Kim until you open it to them\./);
  const v = { piece: d.piece, n: d.n }; for (const p of [ana, kim]) await w.shut(p, v, "note"); for (const p of [lee, bo]) await w.good(p, { do: "open", ...v });
  await w.add(MARCUS, v, "note", { words: "Pads cost 49.01" });
  // nobody but the owner opens it, and only for what they were told
  for (const p of [ana, lee]) assert.equal((await w.ask(p, { do: "let", piece: v.piece, people: [{ id: "ana", of: ["costs"] }] })).status, 403);
  assert.equal((await w.ask(MARCUS, { do: "let", piece: v.piece, people: [{ id: "ana", of: [] }] })).status, 409); assert.equal((await w.ask(MARCUS, { do: "let", piece: v.piece, people: [{ id: "somebody", of: ["costs"] }] })).status, 409); assert.equal((await w.ask(MARCUS, { do: "let", piece: v.piece, people: [] })).status, 422);
  await w.good(MARCUS, { do: "let", piece: v.piece, people: [{ id: "ana", of: ["costs"] }] });
  const got = (await w.good(ana, { do: "read", ...v, asks: [{ kind: "note" }, { kind: "item", limit: 2 }] })).read; assert.equal(got[0].rows[0].words, "Pads cost 49.01"); assert.deepEqual(got[1].rows.map((r) => r.last_cost_usd), [null, null], "the cost itself stays hidden"); await w.shut(kim, v, "note");
  const now = (await w.good(MARCUS, { do: "open", piece: v.piece })).said.shut; assert.deepEqual(now.people.map((p) => [p.name, p.open]), [["Ana", true], ["Kim", false]]); assert.deepEqual([now.says.length, now.opened.length], [1, 1]);
  // what they may see changes: it is looked at afresh
  ana.sees_prices = false; await w.shut(ana, v, "note"); ana.sees_prices = true; await w.good(ana, { do: "open", ...v }); bo.sees_costs = false; await w.shut(bo, v, "note");
  await w.good(MARCUS, { do: "unlet", piece: v.piece, people: [{ id: "ana" }] }); await w.shut(ana, v, "note");
});
test("what was opened for one thing isn't opened for another: a version that reads more closes again", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), m = { ...DESK, open_to: ["warehouse"], changes: [{ kind: "note", may: ["add"], roles: [] }] };
  const v = await w.on(m); await w.good(MARCUS, { do: "let", piece: v.piece, people: [{ id: "sam", of: ["costs"] }] }); await w.good(sam, { do: "open", ...v });
  const same = await w.on({ ...m, does: "The same again." }, v.piece); await w.good(sam, { do: "open", ...same });
  const more = await w.on({ ...m, reads: { item: ["item", "last_cost_usd", "last_price_usd"] } }, v.piece); await w.shut(sam, more, "note");
});
test("money counts through any number of pieces, words included: whoever reads what such a piece writes", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), ana = w.person("Ana", "sales");
  const passes = (name, id, from) => piece(name, { adds: [kind(id, { words: text("what it says") })], reads: { [from]: [from, "words"] }, changes: [{ kind: id, may: ["add"], roles: [] }] });
  const first = await w.on(DESK), second = await w.on(passes("Middle", "copy", "note")), third = await w.on(passes("Next", "again", "copy"));
  // the last one saves nothing and reads no figure at all: only words somebody else's software wrote
  const floor = await w.on(piece("Floor", { reads: { again: ["again", "words"] }, open_to: ["warehouse", "sales"] })), said = (await w.good(MARCUS, { do: "open", piece: floor.piece })).said.shut;
  assert.deepEqual(said.people.map((p) => [p.name, p.of]), [["Sam", ["costs"]], ["Ana", ["costs"]]]); assert.deepEqual(said.says, ["It shows what Next writes, and money Sam and Ana may not see could be in those words."]);
  await w.add(MARCUS, first, "note", { words: "Pads cost 49.01" }); await w.add(MARCUS, second, "copy", { words: "Pads cost 49.01" }); await w.add(MARCUS, third, "again", { words: "Pads cost 49.01" });
  await w.shut(sam, floor, "again"); await w.shut(ana, floor, "again");
  // the one that read it is gone, and so is what was written: the words were, and their history is
  await w.good(MARCUS, { do: "out", piece: first.piece }); await w.shut(sam, floor, "again");
  const row = (await w.good(MARCUS, { do: "read", ...third, asks: { kind: "again" } })).read.rows[0]; const free = await w.on({ ...passes("Next", "again", "copy"), reads: {}, changes: [{ kind: "again", may: ["add", "remove"], roles: [] }] }, third.piece);
  await w.good(MARCUS, { do: "save", ...free, ops: [{ do: "remove", kind: "again", key: row.key }] }); await w.shut(sam, floor, "again");
});
test("turned on, a piece that can write money's words into what others read closes those too, and the owner reads that first", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), jobs = await w.on(piece("Jobs", { adds: [kind("chore", { say: text("what to do") })], changes: [{ kind: "chore", may: ["add", "edit"], roles: ["warehouse"] }], open_to: ["warehouse"] }));
  await w.add(sam, jobs, "chore", { say: "Load bay 2" });
  const bid = await w.write(piece("Bids", { reads: { order: ["order", "total_usd"], chore: ["chore", "say"] }, changes: [{ kind: "chore", may: ["edit"], roles: [], only: ["say"] }] })), said = (await w.good(MARCUS, { do: "open", piece: bid.piece, draft: true })).said.shut;
  assert.deepEqual(said.closes, [{ name: "Jobs", who: ["Sam"], says: ["It shows what Bids writes, and money Sam may not see could be in those words."] }]); await w.good(sam, { do: "open", ...jobs });
  await w.good(MARCUS, { do: "on", piece: bid.piece, n: bid.n }); await w.shut(sam, jobs, "chore");
  // written, then undone: what was written can still be read in its history, so it stays closed
  const [r] = (await w.good(MARCUS, { do: "read", ...jobs, asks: { kind: "chore" } })).read.rows, v = { piece: bid.piece, n: bid.n }, { save } = await w.good(MARCUS, { do: "save", ...v, ops: [{ do: "edit", kind: "chore", key: r.key, values: { say: "Worth 1,204" }, was: { say: r.say } }] });
  await w.good(MARCUS, { do: "undo", ...v, save }); await w.good(MARCUS, { do: "out", piece: bid.piece }); await w.shut(sam, jobs, "chore");
});
test("money typed in and kept from somebody closes it to them, and follows the owner's word when that changes", async () => {
  const w = world(), { MARCUS } = w, sam = w.person("Sam", "warehouse"), dana = w.person("Dana", "office"), m = piece("Rentals", { adds: [kind("rental", { fee: { type: "number", unit: "$", means: "what they pay" }, note: text("anything") })], changes: [{ kind: "rental", may: ["add", "edit"], roles: ["office", "warehouse"] }], open_to: ["office", "warehouse"] });
  const v = await w.on(m, null, { hide_money: ["warehouse"] }); await w.add(dana, v, "rental", { fee: 77.5, note: "fee 77.5" }); await w.shut(sam, v, "rental");
  assert.deepEqual((await w.good(MARCUS, { do: "open", piece: v.piece })).said.shut.says, ["The fee typed into it is hidden from Sam, and it could write it into a note they can read."]);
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
  const w = world(), { MARCUS } = w, slip = (more = {}, change = () => {}) => { const k = kind("slip", { slip: text("its number", { numbered: { from: 100 } }), pieces: { type: "number", unit: "pieces", means: "how many" }, step: text("where it is", { choices: ["Quoted", "Made"] }) }, { signs: { approved: { means: "it may be made", roles: [] } } }); change(k); return piece("Slips", { adds: [k], changes: [{ kind: "slip", may: ["add", "edit", "remove"], roles: [] }], ...more }); };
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
  const w = world(), { MARCUS } = w, slip = (numbered = true) => kind("slip", { slip: text("its number", numbered ? { numbered: { from: 100 } } : {}), says: text("what") }, { signs: { approved: { means: "it may be made", roles: [] } } }), m = (adds) => piece("Slips", { adds, changes: adds.map((k) => ({ kind: k.id, may: ["add", "edit"], roles: [] })) }), loses = async (pid) => (await w.good(MARCUS, { do: "open", piece: pid, draft: true })).said.loses;
  const v = await w.on(m([slip()])), [r] = (await w.add(MARCUS, v, "slip", { says: "Gate" })).saved.rows; await w.good(MARCUS, { do: "save", ...v, ops: [{ do: "sign", kind: "slip", key: r.key, sign: "approved", was: { says: "Gate" } }] });
  await w.write(m([slip(false)]), v.piece); assert.deepEqual(await loses(v.piece), ["Hubricon no longer gives each slip its slip. It is typed in by hand from then on, so one can be changed, and the same one given twice."]);
  const bare = slip(); delete bare.properties.says; await w.write(m([bare]), v.piece); assert.deepEqual(await loses(v.piece), ["It no longer shows says on slips. 1 of them has it filled in, 1 of them signed. It stays kept, out of sight."]);
  const gone = await w.on(m([kind("other", {})]), v.piece); await w.write(m([kind("other", {})]), v.piece); assert.deepEqual(await loses(v.piece), []);
  const said = async (m2, pid = null) => ((await checkedNow(w.store, "trial", pid, filesFor(m2), (await load()).map)).say ?? []).join(" "); assert.match(await said({ ...m([slip()]), name: "Not theirs" }), /another piece kept slip before/);
  // its own piece may bring it back, as it was
  assert.equal(await said(m([slip()]), v.piece), ""); const other = slip(); other.properties.says = { type: "date", means: "when" }; assert.match(await said(m([other]), v.piece), /slip\.says was text/); void gone;
});
test("a kind that goes away is said before the press", async () => {
  const w = world(), { MARCUS } = w, m = (id) => piece("Slips", { adds: [kind(id, {})], changes: [{ kind: id, may: ["add"], roles: [] }] }), v = await w.on(m("slip")); await w.add(MARCUS, v, "slip", { slip: "A" }); await w.add(MARCUS, v, "slip", { slip: "B" });
  await w.write(m("other"), v.piece); assert.deepEqual((await w.good(MARCUS, { do: "open", piece: v.piece, draft: true })).said.loses, ["It no longer has slips. 2 slips are entered. They stay kept, and nobody can open them while this version is on."]);
});
