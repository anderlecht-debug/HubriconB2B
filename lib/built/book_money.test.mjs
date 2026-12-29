// A cost from the owner's own books is hidden money, and only what a person puts in counts as typed (docs/build/BUILDER.md, section 7): what a piece that
// reads a cost writes, what a person writes over it, and what they are told as they save. Every business here is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { needsOf, seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, madeDoor, writeVersion } from "./door.js";
import { bookMoney } from "./book_money.js";
import { hiddenOf, leftIn, tellsFigure } from "./hidden.js";
import { MEASURED } from "./figures.js";
import { keptBy, mapFor } from "./kept.js";
import { shapeOf } from "./manifest.js";
import { filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), shared = keptBy();
const load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) }), PADS = (await load()).map.things("item").find((x) => x.code === "ABS-50"), COST = String(PADS.last_cost_usd);
const TEAM = [{ id: "sam", name: "Sam", role: "warehouse", sees_costs: false, sees_prices: false }, { id: "lee", name: "Lee", role: "warehouse", sees_costs: true, sees_prices: false }], who = (id, name, role, sees = {}) => ({ seat: seatOf({ role, ...sees }), me: { id, name } });
const OWNER = who("owner", "Marcus", "owner"), SAM = who("sam", "Sam", "warehouse", TEAM[0]), LEE = who("lee", "Lee", "warehouse", TEAM[1]), text = (means, more = {}) => ({ type: "text", means, ...more });
const DESK = (more = {}) => ({ name: "Desk", does: "What we buy.", open_to: ["warehouse"], checks: [], reads: { item: ["item", "code", "supplier", "last_cost_usd"] }, changes: [{ kind: "buy", may: ["add", "edit"], roles: ["warehouse"] }],
  adds: [{ id: "buy", name: "Buy", plural: "Buys", means: "one thing to buy", key: "no", properties: { no: text("its number"), item: text("what it is"), note: text("what to say"), many: { type: "number", unit: "pieces", means: "how many" }, due: { type: "date", means: "the day it is due" }, step: text("where it is", { choices: ["Open", "Gone"] }) } }], ...more });
async function world({ manifest = DESK(), let_ = true, answers = null, load_ = load } = {}) {
  let clock = NOW.getTime(), i = 0; const store = newStore(), ask = (p, body) => madeDoor({ built: { store }, clientId: "trial", ...p, at: new Date(clock += 1000), load: load_, people: async () => TEAM, body }), good = async (p, body) => { const r = await ask(p, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const write = async (m) => { const f = filesFor(m), c = await checkedNow(store, "trial", null, f, (await load_()).map); assert.deepEqual(c.say ?? [], []); const r = await writeVersion(store, "trial", { piece: null, was: null, manifest: c.manifest, files: f, said: "", at: NOW.toISOString() }); return { piece: r.piece.id, n: r.version.n }; }, v = await write(manifest);
  const lets = async (at) => { const { people } = (await good(OWNER, { do: "open", piece: at.piece })).said.shut; if (people.length) await good(OWNER, { do: "let", piece: at.piece, people: people.filter((p) => !p.open).map((p) => ({ id: p.id, of: p.of })) }); }, open = async () => (await good(OWNER, { do: "open", piece: v.piece })).said;
  await good(OWNER, { do: "on", ...v }); if (let_) await lets(v); if (answers) await good(OWNER, { do: "cash", piece: v.piece, answers });
  const rows = async (as, at = v) => (await good(as, { do: "read", ...at, asks: [{ kind: "buy" }] })).read[0].rows;
  /** Saved as the page sends it. how: what it says a person put in. */
  const save = async (as, op, how = {}) => good(as, { do: "save", ...v, ops: [op], hands: [Object.keys(how).filter((p) => how[p] !== "mixed")], how: [how] });
  const add = async (values, how, as = OWNER) => { const no = `B${i += 1}`; return { no, ...await save(as, { do: "add", kind: "buy", values: { no, ...values } }, how) }; }, edit = async (no, values, how, as = OWNER) => { const r = (await rows(as)).find((x) => x.no === no); return save(as, { do: "edit", kind: "buy", key: r.key, values, was: Object.fromEntries(Object.keys(values).map((p) => [p, r[p]])) }, how); };
  const sees = async (as, no, at) => { const r = (await rows(as, at)).find((x) => x.no === no); return [r.note, r.many]; };
  return { store, ask, good, write, lets, open, v, add, edit, sees, save };
}

test("what the code of a piece that reads a cost writes is hidden from whoever may not see costs, near the item or not, and read by whoever may", async () => {
  const w = await world();
  for (const x of [{ note: "half of it is 24.5", many: 25 }, { item: PADS.item, note: "ring them", many: 7 }, { note: `at ${COST}` }]) { const { no } = await w.add(x); assert.deepEqual(await w.sees(SAM, no), [null, null], JSON.stringify(x)); assert.deepEqual(await w.sees(LEE, no), [x.note, x.many ?? null], "Lee sees costs"); }
  // a day, a choice and our own words are none of it
  const { no } = await w.add({ due: "2026-06-09", step: "Open" }), key = (await w.good(SAM, { do: "read", ...w.v, asks: [{ kind: "buy" }] })).read[0].rows.find((x) => x.no === no); assert.deepEqual([key.due, key.step], ["2026-06-09", "Open"]);
  // the same piece with no cost in it hides nothing
  const plain = await world({ manifest: DESK({ reads: { item: ["item", "code", "supplier"] } }), let_: false }), one = await plain.add({ note: "ring them", many: 7 }); assert.deepEqual(await plain.sees(SAM, one.no), ["ring them", 7]);
});

test("what a person types there is read, but for a cost of the books said again; and what the books say to everybody is theirs when the code says it", async () => {
  const w = await world(), own = { note: "own", many: "own" }, says = async (values, how) => w.sees(SAM, (await w.add(values, how)).no);
  assert.deepEqual(await says({ note: "ring them", many: 7 }, own), ["ring them", 7]); assert.deepEqual(await says({ note: `they want $${COST}` }, own), [null, null], "as money, anywhere"); assert.deepEqual(await says({ item: PADS.item, note: `take it at ${COST}` }, { ...own, item: "own" }), [null, null]);
  assert.deepEqual(await says({ item: PADS.item, note: PADS.supplier }, { item: "own" }), [PADS.supplier, null]); assert.deepEqual(await says({ item: PADS.item, note: PADS.item }, { item: "own" }), [PADS.item, null]); assert.deepEqual(await says({ item: PADS.item, note: `${PADS.supplier} 24` }, { item: "own" }), [null, null], "with more beside it");
  // a tick lets its code's words through, and never the cost itself
  await w.good(OWNER, { do: "cash", piece: w.v.piece, answers: { "buy.note/made": "show", "buy.many/made": "show" } }); assert.deepEqual(await says({ note: "ring them", many: 7 }), ["ring them", 7]); assert.deepEqual(await says({ note: `at $${COST} each` }), [null, null]);
});

test("a cost of the books can't stand in a name, which everybody reads", async () => {
  const w = await world(), r = await w.ask(OWNER, { do: "save", ...w.v, ops: [{ do: "add", kind: "buy", values: { no: `Pads $${COST}`, item: PADS.item } }], hands: [["no", "item"]] }); assert.equal(r.status, 422); assert.match(r.body.say, /Leave it out of the name/);
  assert.equal((await w.ask(SAM, { do: "save", ...w.v, ops: [{ do: "add", kind: "buy", values: { no: `Pads $${COST}` } }], hands: [["no"]] })).status, 200, "whoever can't see it is never told a guess was right");
});

test("only what a person put in is theirs: what the piece wrote and they added to, or had put in the box itself, stays the code's, and what they wrote afresh is read", async () => {
  const w = await world(), at = async (first, values, how) => { const { no } = await w.add(first); await w.edit(no, values, how); return w.sees(SAM, no); };
  assert.deepEqual(await at({ note: "half is 24.5" }, { note: "half is 24.5, call first" }, { note: "over" }), [null, null]); assert.deepEqual(await at({ note: "half is 24.5" }, { note: "bring a ladder" }, { note: "own" }), ["bring a ladder", null]);
  // told from the value held here, whatever the page says of it
  assert.deepEqual(await at({ note: "half is 24.5" }, { note: "24.5" }, { note: "own" }), [null, null]); assert.deepEqual(await at({ many: 25 }, { many: 25.5 }, { many: "mixed" }), [null, null]); assert.deepEqual(await at({ many: 25 }, { many: 40 }, { many: "own" }), [null, 40]);
  // over their own words it is theirs still
  const { no } = await w.add({ note: "ring them" }, { note: "own" }); await w.edit(no, { note: "ring them, twice" }, { note: "over" }); assert.deepEqual(await w.sees(SAM, no), ["ring them, twice", null]);
  // a new one: put in the box by the piece, or picked from what the piece offers, with a figure in it
  for (const [values, how, got] of [[{ note: "ring them" }, "mixed", null], [{ note: "24.5 each" }, "pick", null], [{ note: "North rack" }, "pick", "North rack"]]) assert.equal((await w.sees(SAM, (await w.add(values, { note: how })).no))[0], got, `${values.note}, ${how}`);
  // a page that says less than it does now hasn't said they wrote it afresh
  const { no: old } = await w.add({ note: "half is 24.5" }), r = (await w.good(OWNER, { do: "read", ...w.v, asks: [{ kind: "buy" }] })).read[0].rows.find((x) => x.no === old); await w.good(OWNER, { do: "save", ...w.v, ops: [{ do: "edit", kind: "buy", key: r.key, values: { note: "bring a ladder" }, was: { note: r.note } }], hands: [["note"]] }); assert.equal((await w.sees(SAM, old))[0], null);
});

test("as they save, a person is told who can't read what they put in, and why; and nobody is told of somebody the piece is closed to", async () => {
  const w = await world(), { no, unseen } = await w.add({ note: "ring them" }, { note: "own" }); assert.equal(unseen, undefined, "everybody reads it");
  await w.add({ note: "half is 24.5" }); const half = "B2"; assert.equal((await w.edit(half, { note: "half is 24.5, call first" }, { note: "over" })).unseen, "Sam can't see the note you put in, because it holds what your software wrote."); assert.equal(no, "B1");
  assert.equal((await w.add({ note: `they want $${COST}` }, { note: "own" })).unseen, "Sam can't see the note you put in, because it repeats a cost or price that is hidden.");
  assert.equal((await w.add({ note: "ring them", many: 3 }, { note: "mixed", many: "mixed" })).unseen, "Sam can't see 2 of the boxes you filled in, because they hold what your software wrote.");
  // somebody of the team is told that much, and no name
  assert.equal((await w.add({ note: "ring them" }, { note: "mixed" }, LEE)).unseen, "Not everybody can see the note you put in, because it holds what your software wrote.");
  // what Sam can't see is no reason to tell Sam anything
  assert.equal((await w.add({ note: `they want $${COST}` }, { note: "own" }, SAM)).unseen, undefined); assert.equal((await w.add({ note: "they want $999.99" }, { note: "own" }, SAM)).unseen, undefined);
  // what only its code wrote is nobody's entry
  assert.equal((await w.add({ note: "ring them" })).unseen, undefined);
  const shut = await world({ let_: false }); assert.equal((await shut.add({ note: "ring them" }, { note: "mixed" })).unseen, undefined, "closed to Sam altogether, which stands above the piece");
});

test("the question names costs, is asked where a cost of the books is all that is hidden, and of whoever reads it in another piece", async () => {
  const w = await world(), { beside, shut } = await w.open(); assert.deepEqual([beside.books, beside.who, beside.ask.map((x) => [x.id, x.read, x.state])], [["costs"], ["Sam", "Lee"], [["buy.item/made", false, "open"], ["buy.note/made", false, "open"], ["buy.many/made", true, "open"]]]);
  assert.ok(shut.people.every((p) => p.name === "Sam")); const { no } = await w.add({ note: "ring them", many: 7 }); await w.good(OWNER, { do: "cash", piece: w.v.piece, answers: { "buy.many/made": "show", "buy.note/made": "hide" } }); assert.deepEqual(await w.sees(SAM, no), [null, 7]); assert.deepEqual(await w.sees(LEE, no), [null, 7], "left unticked, it is hidden from everybody named in the question");
  // the desk is the owner's alone, and a board shows Sam what it writes
  const alone = await world({ manifest: DESK({ open_to: [], changes: [{ kind: "buy", may: ["add", "edit"], roles: [] }] }), let_: false }); assert.equal((await alone.open()).beside, undefined, "nobody else reads it");
  const board = await alone.write({ name: "Board", does: "What is to buy.", open_to: ["warehouse"], checks: [], adds: [], changes: [], reads: { buy: ["no", "note", "many"] } }); await alone.good(OWNER, { do: "on", ...board }); await alone.lets(board);
  assert.deepEqual([(await alone.open()).beside.who, (await alone.open()).beside.books], [["Sam", "Lee"], ["costs"]]); const b = await alone.add({ note: "ring them", many: 7 }); assert.deepEqual(await alone.sees(SAM, b.no, board), [null, null]); assert.deepEqual(await alone.sees(LEE, b.no, board), ["ring them", 7]);
});

test("a cost goes with what is written from it: a second piece that reads what the first wrote, and no cost itself, has its own writing hidden and asked about, and after it is ticked the cost is hidden still", async () => {
  const w = await world({ let_: false }), wall = await w.write({ name: "Wall", does: "What goes on the wall.", open_to: ["warehouse"], checks: [], reads: { buy: ["no", "note", "many"] }, adds: [{ id: "wall", name: "Wall item", plural: "Wall items", means: "one line", key: "line", properties: { line: text("its line"), memo: text("what it says"), cap: { type: "number", unit: "pieces", means: "how many" } } }], changes: [{ kind: "wall", may: ["add"], roles: ["warehouse"] }] });
  await w.good(OWNER, { do: "on", ...wall });
  const third = await w.write({ name: "Door", does: "What hangs on the door.", open_to: ["warehouse"], checks: [], reads: { wall: ["line", "memo"] }, adds: [{ id: "sheetlet", name: "Card", plural: "Cards", means: "one card", key: "card", properties: { card: text("which"), memo: text("what it says") } }], changes: [{ kind: "sheetlet", may: ["add"], roles: ["warehouse"] }] });
  await w.good(OWNER, { do: "on", ...third }); for (const p of [wall, third]) { assert.equal((await w.ask(SAM, { do: "open", piece: p.piece })).status, 403); await w.lets(p); }
  for (const [at, kind, first] of [[wall, "wall", "line"], [third, "sheetlet", "card"]]) {
    const put = async (name, memo, how = {}) => { await w.good(OWNER, { do: "save", ...at, ops: [{ do: "add", kind, values: { [first]: name, memo } }], hands: [Object.keys(how)], how: [how] }); }, memo = async (as, name) => (await w.good(as, { do: "read", ...at, asks: [{ kind }] })).read[0].rows.find((x) => x[first] === name).memo;
    await put("1", "half is 24.5"); assert.deepEqual([await memo(SAM, "1"), await memo(LEE, "1")], [null, "half is 24.5"], kind); await put("2", "ring them", { memo: "own" }); assert.equal(await memo(SAM, "2"), "ring them");
    const { beside } = (await w.good(OWNER, { do: "open", piece: at.piece })).said; assert.deepEqual([beside.books, beside.ask.some((x) => x.id === `${kind}.memo/made` && x.state === "open")], [["costs"], true]); await w.good(OWNER, { do: "cash", piece: at.piece, answers: { [`${kind}.memo/made`]: "show" } });
    assert.equal(await memo(SAM, "1"), "half is 24.5", "the owner's word"); await put("3", `it was $${COST}`); assert.equal(await memo(SAM, "3"), null);
  }
});

test("what is left of what the software wrote is told from the two values; and a figure picked, or 'in all' beside one, is a figure", () => {
  for (const [had, now, left] of [["Birch owes 850", "850 it is", true], ["owes 7,319", "7319", true], ["owes eighty five", "say eighty", true], ["call Ana about the gate", "about the gate, now", true], ["Birch owes 850", "Bring a ladder", false], ["Birch owes 850", "Birch owes 900", false], ["half of J850", "850", false], [25, 25, true], [25, 26, false]]) assert.equal(leftIn(had, now), left, `${had} / ${now}`);
  for (const [v, is] of [[85, true], [4, false], ["$4", true], ["850 net", true], ["North rack", false], ["Rack 45", false], ["PO 7319", false]]) assert.equal(tellsFigure(v), is, String(v));
  for (const s of [" in all", " in cash", " in the end"]) assert.doesNotMatch(s, MEASURED); for (const s of [" in", " in pipe", " inches", " pcs"]) assert.match(s, MEASURED);
});

test("the money of the books by its figure and by what names it: to the dollar too, a name within words where it tells one thing, and a thing that is only its number by itself", async () => {
  const { map } = await load(), item = (item_, last_cost_usd, more = {}) => ({ _kind: "item", _key: item_, _title: item_, item: item_, last_cost_usd, ...more }), stub = (things) => Object.assign(Object.create(map), { things: (k) => things[k] ?? [] }), seat = OWNER.seat, manifest = DESK();
  const of = bookMoney({ map: stub({ item: [item("Brass elbow 40", 7319.42, { supplier: "Kent" }), item("12", 5.5), item("Cap", 6.5), item("Nothing", 0)] }), seat, manifest }), ids = (...s) => of.near(s).map((x) => x.id);
  assert.deepEqual(of.from, ["item.last_cost_usd"]); for (const n of [7319.42, 7319, 5.5]) assert.deepEqual(of.figures(n), ["item.last_cost_usd"], String(n)); for (const n of [5, 7320, 0]) assert.deepEqual(of.figures(n), [], String(n));
  assert.deepEqual(ids("two brass elbow 40, please"), ["item/Brass elbow 40"]); assert.deepEqual(ids("12"), ["item/12"]); assert.deepEqual(ids("12 cap on the way"), ["item/Cap"], "12 is a count there"); assert.deepEqual(ids("Nothing", "elbow"), []);
  assert.deepEqual(of.near(["Brass elbow 40"])[0].says, [["item", "Brass elbow 40"], ["supplier", "Kent"]]);
  // a name that holds a figure which is a cost elsewhere is a name still, whole; and nobody who can't see the money has any of this
  const shape = shapeOf(map, [manifest]), hid = hiddenOf({ entries: [], shape, seat, books: of }), at = hid.booked(["Brass elbow 40"]); assert.equal(hid.says(at, "Brass elbow 40"), true); assert.equal(hid.says(at, "Kent"), true); assert.equal(hid.says(at, "Kent 7319"), false); assert.deepEqual(hid.holds("$7,319 to Ana"), ["item.last_cost_usd"]);
  assert.deepEqual(bookMoney({ map, seat: SAM.seat, manifest }).from, []); assert.deepEqual(bookMoney({ map, seat, manifest: DESK({ reads: { item: ["item"] } }) }).from, []);
  // more sorts of money than are named one by one: hidden while a cost of the books is
  assert.equal(shape.moneyAt("*").hid, true); assert.equal(shapeOf(map, [DESK({ reads: {} })]).moneyAt("*").hid, false);
  // a kind that is hidden whole: its figures of money count, and nothing in it is read by everybody
  const whole = Object.keys(map.kinds).find((k) => needsOf(k, null, map).length && Object.keys(map.propertiesOf(k)).some((p) => /_usd$/.test(p))), p = Object.keys(map.propertiesOf(whole)).find((x) => /_usd$/.test(x)), n = Object.keys(map.propertiesOf(whole)).find((x) => map.propertiesOf(whole)[x].type === "number" && !/_usd$|_pct$/.test(x) && !/\$|usd/i.test(map.propertiesOf(whole)[x].unit ?? ""));
  const w = bookMoney({ map: stub({ [whole]: [{ _kind: whole, _key: "K1", _title: "Bill one", [p]: 88.25, ...(n ? { [n]: 31 } : {}) }] }), seat, manifest: DESK({ reads: { [whole]: [p, ...(n ? [n] : [])] } }) }); assert.deepEqual(w.from, [`${whole}.${p}`]); assert.deepEqual(w.near(["Bill one"])[0].says, []);
});

test("an item whose own name holds a figure that is a cost somewhere can be named whole, in a name and by the code, and nothing is said to be hidden in it", async () => {
  const plain = JSON.stringify(INPUTS), named = plain.replaceAll("Carbide inserts, CNMG 432, box of 10", `Carbide inserts, $${COST} grade`); assert.notEqual(plain, named); const kept = keptBy(), there = () => mapFor(kept, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => { const x = JSON.parse(named); return { inputs: withDay(x, NOW), setup: x.setup }; } });
  const name = `Carbide inserts, $${COST} grade`; assert.ok((await there()).map.things("item").some((x) => x.item === name)); const w = await world({ load_: there });
  assert.equal((await w.ask(OWNER, { do: "save", ...w.v, ops: [{ do: "add", kind: "buy", values: { no: name, item: name } }], hands: [["no", "item"]] })).status, 200); assert.equal((await w.ask(OWNER, { do: "save", ...w.v, ops: [{ do: "add", kind: "buy", values: { no: `${name} 2`, item: name } }], hands: [["no", "item"]] })).status, 422);
  assert.deepEqual(await w.sees(SAM, (await w.add({ item: name, note: name }, { item: "own" })).no), [name, null]);
});
