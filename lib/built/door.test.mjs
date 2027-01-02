import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { SlidingWindow } from "../ratelimit.js";
import { movedRows } from "./check.js";
import { RATE, checkedNow, madeDoor } from "./door.js";
import { keptBy, mapFor } from "./kept.js";
import { DELIVERIES, filesFor } from "./sample.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z");
const person = (role, name = role, id = role) => ({ seat: seatOf({ role, sees_costs: ["manager"].includes(role), sees_prices: ["manager", "sales", "office"].includes(role) }), me: { id, name } });
const OWNER = person("owner", "Marcus"), OFFICE = person("office", "Dana"), WAREHOUSE = person("warehouse", "Sam");
const PEOPLE = [OFFICE, WAREHOUSE].map(({ seat, me }) => ({ ...me, role: seat.role, sees_costs: seat.costs, sees_prices: seat.prices }));
const shared = keptBy(), files = { stamp: async () => "1" }, read = async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup });
function world() {
  const store = newStore(), load = () => mapFor(shared, { store: files, clientId: "trial", now: NOW, read });
  const ask = (who, body, more = {}) => madeDoor({ built: { store, ...more }, clientId: "trial", ...who, at: NOW, load, people: async () => PEOPLE, body });
  const write = async (manifest, piece = null, extra = {}) => { const f = filesFor(manifest, extra), c = await checkedNow(store, "trial", piece, f, (await load()).map); assert.deepEqual(c.say ?? [], []); const r = await store.addVersion("trial", { piece, was: null, manifest: c.manifest, files: f, at: new Date(NOW.getTime() + 1).toISOString() }); return { piece: r.piece.id, n: r.version.n }; };
  /** As software_write does it: what was tried moves with a renamed choice. */
  const ai = async (manifest, piece) => { const f = filesFor(manifest), c = await checkedNow(store, "trial", piece, f, (await load()).map); assert.deepEqual(c.say ?? [], []); const tried = await store.tried("trial"), r = await store.addVersion("trial", { piece, manifest: c.manifest, files: f, at: NOW.toISOString(), moved: movedRows(tried, c.manifest).filter((e, i) => e !== tried[i]) }); return { piece: r.piece.id, n: r.version.n }; };
  const good = async (who, body) => { const r = await ask(who, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const on = async (manifest, piece, extra) => { const v = await write(manifest, piece, extra); await good(OWNER, { do: "on", ...v, hide_money: [] }); return v; };
  /** The owner opens one that is closed by itself to somebody. */
  const letIn = (who, v, of) => good(OWNER, { do: "let", piece: v.piece, people: [{ id: who.me.id, of }] });
  return { store, ask, write, ai, good, on, load, let: letIn };
}
const CUSTOMER = "Northgate Fabrication";

test("what is entered in a draft is the draft's alone, and a check's is nobody's", async () => {
  const w = await world(), v = await w.write(DELIVERIES), add = [{ do: "add", kind: "delivery", values: { customer: CUSTOMER.toLowerCase(), step: "planned", on_day: "+1" } }], all = { do: "read", ...v, asks: { kind: "delivery" } };
  // a check of it: what it saves goes with its own next call, and is kept nowhere
  const tried = await w.good(OWNER, { do: "save", ...v, ops: add, empty: true, trial: [] });
  assert.deepEqual([tried.saved.rows[0].customer, tried.saved.rows[0].on_day, tried.saved.rows[0].delivery], [CUSTOMER, "2026-06-06", "Delivery 1"]);
  assert.equal((await w.good(OWNER, { ...all, trial: [add], empty: true })).read.total, 1);
  assert.equal((await w.good(OWNER, all)).read.total, 0); assert.deepEqual(await w.store.tried("trial"), []);
  // the owner trying it: there at the next call, on another server, and as somebody else would see it
  const mine = await w.good(OWNER, { do: "save", ...v, ops: add }); assert.equal(mine.tried, 1);
  assert.equal((await w.good(OWNER, all)).read.total, 1); assert.equal((await w.good(OWNER, { ...all, as: "warehouse" })).read.total, 1);
  assert.equal((await w.good(OWNER, { ...all, empty: true, trial: [] })).read.total, 0, "a check starts with nothing entered");
  assert.equal((await w.good(OWNER, { ...all, apart: true, trial: [add] })).read.total, 2); assert.equal((await w.store.entries("trial", ["delivery"])).length, 0);
  assert.equal((await w.ask(OFFICE, { do: "open", piece: v.piece })).status, 404); assert.equal((await w.ask(OFFICE, all)).status, 404);
  assert.equal((await w.ask(OFFICE, { do: "on", ...v })).status, 403); assert.equal((await w.ask(OFFICE, { do: "clear", piece: v.piece })).status, 403);
  // undone in the draft, and not by the page of one that is on
  assert.equal((await w.good(OWNER, { do: "undo", ...v, save: mine.save })).tried, 0); assert.equal((await w.good(OWNER, all)).read.total, 0);
  await w.good(OWNER, { do: "save", ...v, ops: add }); await w.good(OWNER, { do: "clear", piece: v.piece }); assert.equal((await w.good(OWNER, all)).read.total, 0);
  await w.good(OWNER, { do: "on", ...v });
  await w.good(OFFICE, { do: "save", ...v, ops: add });
  assert.equal((await w.good(WAREHOUSE, all)).read.rows[0].by, "Dana");
});
test("a new version of a draft starts with what was entered in the one before, and a field it no longer has is kept, unseen", async () => {
  const w = await world(), v = await w.write(DELIVERIES), rows = async (x) => (await w.good(OWNER, { do: "read", ...x, asks: { kind: "delivery" } })).read.rows;
  await w.good(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "delivery", values: { customer: CUSTOMER, step: "Loaded" } }, { do: "add", kind: "truck", values: { truck: "Blue", holds: 12 } }] });
  const less = structuredClone(DELIVERIES); delete less.adds[1].properties.customer; delete less.adds[1].links.customer; less.today = []; less.adds[1].properties.step.choices = ["Planned", "Gone"];
  const two = await w.write(less, v.piece), [r] = await rows(two);
  assert.deepEqual([r.delivery, r.step, "customer" in r], ["Delivery 1", null, false], "what no longer fits is empty, not wrong");
  await w.good(OWNER, { do: "save", ...two, ops: [{ do: "edit", kind: "delivery", key: r.key, values: { on_day: "today" }, was: { on_day: null } }] });
  const three = await w.write(DELIVERIES, v.piece), [back] = await rows(three);
  assert.deepEqual([back.customer, back.step, back.on_day], [CUSTOMER, "Loaded", "2026-06-05"]);
  // a choice that got another name moves with it, and stays moved when the version after says nothing of it
  const named = structuredClone(DELIVERIES); named.adds[1].properties.step = { ...named.adds[1].properties.step, choices: ["Planned", "On the truck", "Delivered"], renamed: { Loaded: "On the truck" } };
  const wrote = await w.ai(named, v.piece); assert.equal((await rows(wrote))[0].step, "On the truck");
  delete named.adds[1].properties.step.renamed; assert.equal((await rows(await w.ai(named, v.piece)))[0].step, "On the truck");
});
test("turned on, what was tried is kept if the owner says so, and never over what somebody changed since", async () => {
  const w = await world(), v = await w.on(DELIVERIES), save = (who, x, ops) => w.good(who, { do: "save", ...x, ops }), add = (delivery, step = "Planned") => ({ do: "add", kind: "delivery", values: { delivery, step } });
  const [a, b, c] = (await save(OFFICE, v, [add("A"), add("B"), add("C")])).saved.rows, two = await w.write(DELIVERIES, v.piece), edit = (k, step, was = "Planned") => ({ do: "edit", kind: "delivery", key: k.key, values: { step }, was: { step: was } });
  await save(OWNER, two, [edit(a, "Loaded"), edit(b, "Loaded"), { do: "remove", kind: "delivery", key: c.key }, add("D"), add("E")]);
  const names = async (x) => (await w.good(OWNER, { do: "read", ...x, asks: { kind: "delivery", sort: "delivery" } })).read.rows.map((r) => `${r.delivery} ${r.step}`);
  assert.deepEqual(await names(v), ["A Planned", "B Planned", "C Planned"]); assert.deepEqual(await names(two), ["A Loaded", "B Loaded", "D Planned", "E Planned"]);
  await save(OFFICE, v, [edit(b, "Delivered"), add("D")]);
  assert.equal((await w.good(OWNER, { do: "open", piece: v.piece, draft: true })).tried, 5);
  const on = await w.good(OWNER, { do: "on", ...two, keep: true });
  assert.match(on.said, /3 things you entered are kept\. 1 was left out: somebody changed the same one since\. 1 was left out: there is one by that name already\./);
  assert.deepEqual(await names(two), ["A Loaded", "B Delivered", "D Planned", "E Planned"]); assert.deepEqual(await w.store.tried("trial"), []);
  // not kept when they don't say so
  const three = await w.write(DELIVERIES, v.piece); await save(OWNER, three, [add("F")]); await w.good(OWNER, { do: "on", ...three });
  assert.deepEqual(await names(three), ["A Loaded", "B Delivered", "D Planned", "E Planned"]); assert.deepEqual(await w.store.tried("trial"), []);
});
const LOADS = { name: "Loads", does: "What is on each truck.", adds: [{ id: "load", name: "Load", plural: "Loads", means: "one load", links: { truck: "truck" }, properties: { load: { type: "text", means: "which" }, truck: { type: "text", means: "the truck" } } }], reads: { truck: ["truck", "holds"] }, changes: [{ kind: "load", may: ["add"], roles: [] }] };
test("a draft reads what another draft keeps, and the one it needs goes on first", async () => {
  const w = await world(), a = await w.write(DELIVERIES), b = await w.write(LOADS);
  await w.good(OWNER, { do: "save", ...a, ops: [{ do: "add", kind: "truck", values: { truck: "Blue", holds: 12 } }] });
  await w.good(OWNER, { do: "save", ...b, ops: [{ do: "add", kind: "load", values: { truck: "blue" } }] });
  const read = (await w.good(OWNER, { do: "read", ...b, asks: { kind: "load", linked: { truck: ["holds"] } } })).read.rows[0]; assert.equal(read.linked.truck[0].holds, 12);
  const early = await w.ask(OWNER, { do: "on", ...b }); assert.equal(early.status, 422); assert.match(early.body.say, /It reads what "Deliveries" keeps, and that isn't on yet\. Turn that one on first/);
  assert.match((await checkedNow(w.store, "trial", b.piece, filesFor(LOADS), (await w.load()).map)).notes.join(), /The owner turns "Deliveries" on first/);
  // each needing the other could never go on
  const ring = structuredClone(DELIVERIES); ring.reads.load = ["load"];
  assert.match((await checkedNow(w.store, "trial", a.piece, filesFor(ring), (await w.load()).map)).say.join(), /neither could go on first/);
  await w.good(OWNER, { do: "on", ...a, keep: true }); await w.good(OWNER, { do: "on", ...b, keep: true });
  assert.equal((await w.good(OWNER, { do: "read", ...b, asks: { kind: "load", linked: { truck: true } } })).read.rows[0].linked.truck[0].title, "Blue");
  // and with the one it needs taken out, it still opens and says so, what it asks for is refused in words, and its own can still be added to
  const warned = await w.ask(OWNER, { do: "out", ...a }); assert.equal(warned.status, 409); assert.match(warned.body.ask, /^Loads reads trucks from this one\./); await w.good(OWNER, { do: "out", sure: true, ...a }); const alone = await w.good(OWNER, { do: "open", piece: b.piece }); assert.ok(alone.missing.length); assert.ok(alone.said.reads.some((x) => /\(gone\)$/.test(x.name)));
  const gone = await w.ask(OWNER, { do: "read", ...b, asks: { kind: "truck" } }); assert.equal(gone.status, 422, JSON.stringify(gone)); assert.match(JSON.stringify(gone.body), /This shows something another piece kept, and that one is taken out\./);
  assert.equal((await w.ask(OWNER, { do: "save", ...b, ops: [{ do: "add", kind: "load", values: { truck: "blue" } }] })).status, 200, "a name typed is kept as typed, as any name that is on no list is");
});
test("what goes on is what was read: a version written in between is refused", async () => {
  const w = await world(), v = await w.write(DELIVERIES); await w.write(DELIVERIES, v.piece);
  assert.match((await w.ask(OWNER, { do: "on", ...v })).body.say, /newer version came in/);
});
test("one save over several kinds: all of it or none", async () => {
  const w = await world(), v = await w.on(DELIVERIES);
  const bad = await w.ask(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "truck", values: { truck: "Blue", holds: 12 } }, { do: "add", kind: "delivery", values: { step: "Lost" } }] });
  assert.match(bad.body.say, /step is one of Planned, Loaded, Delivered/);
  assert.equal((await w.store.entries("trial", ["truck", "delivery"])).length, 0);
  const r = await w.good(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "truck", values: { truck: "Blue", holds: "12" } }, { do: "add", kind: "delivery", values: { truck: "blue" } }] });
  assert.equal(r.n, 2); assert.equal(r.saved.rows[1].truck, "Blue");
  // renamed, what names it follows; and undo takes both back
  const blue = r.saved.rows[0], s = await w.good(OWNER, { do: "save", ...v, ops: [{ do: "edit", kind: "truck", key: blue.key, values: { truck: "Big blue" }, was: { truck: "Blue" } }] });
  const deliveries = async () => (await w.good(OWNER, { do: "read", ...v, asks: { kind: "delivery" } })).read.rows;
  assert.equal((await deliveries())[0].truck, "Big blue");
  await w.good(OWNER, { do: "undo", piece: v.piece, n: v.n, save: s.save });
  assert.equal((await deliveries())[0].truck, "Blue");
});
test("a press that saved in several batches is undone whole, and says how many; where somebody changed one since, none of it is", async () => {
  const w = await world(), v = await w.on(DELIVERIES), many = (n, at) => Array.from({ length: n }, (_, i) => ({ do: "add", kind: "truck", values: { truck: `T${at + i}`, holds: 5 } })), trucks = async () => (await w.good(OWNER, { do: "read", ...v, asks: { kind: "truck" } })).read.total;
  const press = async () => { const all = []; for (const [n, at] of [[50, 0], [50, 50], [42, 100]]) all.push(await w.good(OWNER, { do: "save", ...v, ops: many(n, at) })); return all; };
  const was = await press(), undo = (xs, who = OWNER) => w.ask(who, { do: "undo", ...v, save: xs.at(-1).save, with: xs.slice(0, -1).map((x) => x.save) }); assert.equal(await trucks(), 142);
  assert.equal((await undo(was, WAREHOUSE)).status, 404, "nobody else's");
  const got = await undo(was); assert.deepEqual([got.status, got.body.said, await trucks()], [200, "Undone, all 142 of them.", 0]); assert.equal((await undo(was)).status, 409);
  // put in, and changed by the same press
  const [one] = [await w.good(OWNER, { do: "save", ...v, ops: many(2, 500) })], t = one.saved.rows[0], two = await w.good(OWNER, { do: "save", ...v, ops: [{ do: "edit", kind: "truck", key: t.key, values: { holds: 9 }, was: { holds: 5 } }] });
  assert.equal((await undo([one, two])).body.said, "Undone, all 2 of them."); assert.equal(await trucks(), 0);
  // one of the first batch is somebody else's change by now: none of it goes
  const load = () => w.good(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "delivery", values: { step: "Planned" } }] }), next = [await load(), await load()], x = next[0].saved.rows[0];
  await w.good(WAREHOUSE, { do: "save", ...v, ops: [{ do: "edit", kind: "delivery", key: x.key, values: { step: "Loaded" }, was: { step: "Planned" } }] });
  assert.equal((await undo(next)).status, 409); assert.equal((await w.good(OWNER, { do: "read", ...v, asks: { kind: "delivery" } })).read.total, 2);
});
test("an edit on what somebody changed since is refused, and so is undoing over them", async () => {
  const w = await world(), v = await w.on(DELIVERIES), [d] = (await w.good(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "delivery", values: { step: "Planned" } }] })).saved.rows;
  const edit = (step, was) => ({ do: "save", ...v, ops: [{ do: "edit", kind: "delivery", key: d.key, values: { step }, was: { step: was } }] });
  const mine = await w.good(WAREHOUSE, edit("Loaded", "Planned"));
  const late = await w.ask(OWNER, edit("Delivered", "Planned"));
  assert.equal(late.status, 409); assert.match(late.body.say, /Somebody changed the step/);
  await w.good(OWNER, edit("Delivered", "Loaded"));
  assert.equal((await w.ask(WAREHOUSE, { do: "undo", ...v, save: mine.save })).status, 409);
  assert.match((await w.ask(OWNER, { do: "save", ...v, ops: [{ do: "edit", kind: "delivery", key: d.key, values: { step: "Loaded" } }] })).body.say, /Read this delivery before/);
});
test("a role holds at every save, whatever the code asks", async () => {
  const w = await world(), v = await w.on(DELIVERIES), [d] = (await w.good(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "delivery", values: { step: "Planned" } }] })).saved.rows;
  const as = (ops) => w.ask(WAREHOUSE, { do: "save", ...v, ops });
  assert.match((await as([{ do: "add", kind: "delivery", values: {} }])).body.say, /Your role can't add/);
  assert.match((await as([{ do: "edit", kind: "delivery", key: d.key, values: { customer: "x" }, was: { customer: null } }])).body.say, /can't change the customer here/);
  assert.match((await as([{ do: "edit", kind: "order", key: "41001", values: { date: "today" }, was: {} }])).body.say, /owner's files/);
  assert.match((await as([{ do: "remove", kind: "delivery", key: d.key }])).body.say, /can't remove/);
  // the roles it says itself, or being on, are nothing the server listens to
  assert.equal((await w.ask(WAREHOUSE, { do: "read", ...v, asks: { kind: "delivery" }, as: "manager", trial: [[{ do: "remove", kind: "delivery", key: d.key }]] })).body.read.total, 1);
  assert.equal((await w.ask(person("sales"), { do: "open", piece: v.piece })).status, 403);
});
test("a hidden price can't be read, sorted by, counted or summed, and never leaves in the raw answer", async () => {
  const w = await world(), v = await w.on({ name: "Orders", does: "Lists orders.", reads: { order: ["order", "account", "total_usd"], price: ["item", "unit_price_usd"] }, open_to: ["office", "warehouse"] });
  const asks = [{ kind: "order", limit: 5 }, { kind: "order", where: { property: "total_usd", op: ">", value: 5000 } }, { kind: "order", group: { by: "account", sum: "total_usd", max: "total_usd" }, limit: 3 }, { kind: "price" }, { kind: "order", sort: "-total_usd", limit: 3 }];
  const seen = (await w.good(WAREHOUSE, { do: "read", ...v, asks })).read, owner = (await w.good(OWNER, { do: "read", ...v, asks })).read;
  assert.ok(owner[1].total > 0 && owner[0].rows[0].total_usd > 0);
  assert.deepEqual(seen[0].hidden, ["total_usd"]);
  assert.equal(seen[1].total, 0); assert.equal(seen[2].rows[0].sum_total_usd, null); assert.equal(seen[3].total, 0);
  assert.deepEqual(seen[4].rows.map((r) => r.key), seen[0].rows.slice(0, 3).map((r) => r.key));
  assert.doesNotMatch(JSON.stringify(seen), /total_usd":\s*\d/);
  assert.equal((await w.good(OWNER, { do: "read", ...v, asks: asks[0] })).read.from.file, "sales.csv");
  assert.deepEqual((await w.good(OWNER, { do: "read", ...v, asks: asks[2] })).read.from.of, { account: "sales.csv", total_usd: "sales.csv" });
  const i = await w.on({ name: "Items", does: "Lists items.", reads: { item: ["item", "units", "last_cost_usd"] }, open_to: [] }), got = async (more) => (await w.good(OWNER, { do: "read", ...i, asks: { kind: "item", limit: 1, ...more } })).read.from;
  assert.deepEqual(await got({}), { file: null, as_of: "2026-06-05", of: { item: "sales.csv", units: "sales.csv", last_cost_usd: "bills.csv" } });
  assert.equal((await got({ fields: ["last_cost_usd"] })).file, "bills.csv");
});
test("what the manifest doesn't declare isn't there, though the owner may see it", async () => {
  const w = await world(), v = await w.on(DELIVERIES);
  for (const [asks, re] of [[{ kind: "supplier" }, /doesn't read supplier/], [{ kind: "customer", fields: ["spend_usd"] }, /fields lists some of/], [{ kind: "customer", where: { property: "spend_usd", op: ">", value: 1 } }, /property is one of/], [{ kind: "customer", sort: "-spend_usd" }, /no spend_usd/], [{ kind: "customer", group: { sum: "spend_usd" } }, /isn't a number this piece reads/], [{ kind: "order", linked: { has_line: true } }, /doesn't read order line/], [{ kind: "__proto__" }, /doesn't read/]]) {
    const r = await w.ask(OWNER, { do: "read", ...v, asks }); assert.equal(r.status, 422, JSON.stringify(asks)); assert.match(r.body.say, re);
  }
  const { read } = await w.good(OWNER, { do: "read", ...v, asks: { kind: "order", where: [{ property: "account", op: "=", value: CUSTOMER }], linked: { places: ["last_order"] }, limit: 1 } });
  assert.equal(read.rows[0].linked.places[0].title, CUSTOMER);
  assert.deepEqual(Object.keys(read.rows[0].linked.places[0]).sort(), ["key", "last_order", "title"]);
});
test("taken out it stops, put back it is as it was; a renamed step goes there and back", async () => {
  const w = await world(), v = await w.on(DELIVERIES);
  await w.good(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "delivery", values: { step: "Loaded" } }] });
  await w.good(OWNER, { do: "out", piece: v.piece });
  assert.equal((await w.ask(OFFICE, { do: "open", piece: v.piece })).status, 404);
  await w.good(OWNER, { do: "back", piece: v.piece });
  const step = async (n) => (await w.good(OWNER, { do: "read", piece: v.piece, n, asks: { kind: "delivery" } })).read.rows[0].step;
  assert.equal(await step(1), "Loaded");
  const later = structuredClone(DELIVERIES); later.adds[1].properties.step.choices = ["Planned", "On the truck", "Delivered"];
  const c = await checkedNow(w.store, "trial", v.piece, filesFor(later), (await w.load()).map);
  assert.match(c.say.join(), /1 of the deliveries already entered has step "Loaded"/);
  later.adds[1].properties.step.renamed = { Loaded: "On the truck" };
  const v2 = await w.write(later, v.piece);
  assert.equal(await step(v2.n), "On the truck"); assert.equal(await step(1), "Loaded");
  await w.good(OWNER, { do: "on", ...v2 }); assert.equal(await step(2), "On the truck");
  await w.good(OWNER, { do: "back", piece: v.piece }); assert.equal(await step(1), "Loaded");
});
test("a later version says what is new before the press; putting the last one back says what changes, keeps what was entered, and leaves the way forward open", async () => {
  const w = await world(), one = await w.on(DELIVERIES), later = structuredClone(DELIVERIES), look = () => w.good(OWNER, { do: "back", piece: one.piece, look: true }), row = async (n) => (await w.good(OWNER, { do: "read", piece: one.piece, n, asks: { kind: "delivery" } })).read.rows[0];
  assert.equal((await w.good(OWNER, { do: "open", piece: one.piece })).said.news, null, "nothing to say of one that is on");
  later.adds[1].properties.step.choices.push("Lost"); later.adds[1].properties.pallets_back = { type: "number", means: "how many came back", unit: "pallets" }; later.open_to = [...later.open_to, "manager"];
  const two = await w.write(later, one.piece), news = (await w.good(OWNER, { do: "open", piece: one.piece, draft: true })).said.news;
  assert.ok(news.includes("Manager can open it now.")); assert.ok(news.some((x) => /^The step of a delivery can be "Lost" now\.$/.test(x)), JSON.stringify(news)); assert.doesNotMatch(news.join(), /_|pallets_back/);
  await w.good(OWNER, { do: "on", ...two }); await w.good(OWNER, { do: "save", ...two, ops: [{ do: "add", kind: "delivery", values: { step: "Lost", pallets_back: 4 } }] });
  // asked first: nothing is changed by asking
  const what = await look(); assert.deepEqual([what.n, what.now], [1, 2]); assert.ok(what.news.includes("Manager can't open it any more.")); assert.match(what.left.join(), /^1 delivery is at "Lost", which the version before doesn't have\. It stays as it is/); assert.match(what.loses.join(), /1 of them has it filled in\. It stays kept, out of sight/);
  assert.equal((await w.store.pieces("trial"))[0].on, 2); assert.equal((await w.ask(OFFICE, { do: "back", piece: one.piece, look: true })).status, 403);
  const back = { do: "back", piece: one.piece, n: what.n, now: what.now }; assert.equal((await w.ask(OWNER, { ...back, now: 1 })).status, 409, "another one is on than the one read about");
  assert.equal((await w.good(OWNER, back)).ahead, true); assert.equal((await row(1)).step, "Lost");
  // forward again: the later one waits, says what is new again, and has all that was entered
  assert.equal((await w.good(OWNER, { do: "open", piece: one.piece })).waiting, 2); assert.ok((await w.good(OWNER, { do: "open", piece: one.piece, draft: true })).said.news.includes("Manager can open it now."));
  await w.good(OWNER, { do: "on", ...two }); assert.equal((await row(2)).pallets_back, 4);
  // one their Claude wrote since is the way forward, and stays it
  const three = await w.write({ ...later, does: "Again." }, one.piece); assert.equal((await look()).waits, true); await w.good(OWNER, { do: "back", piece: one.piece }); assert.equal((await w.good(OWNER, { do: "open", piece: one.piece })).waiting, three.n);
  // taken out while one waits: it says it is out, and that one waits
  await w.good(OWNER, { do: "out", piece: one.piece }); { const r = await w.good(OWNER, { do: "open", piece: one.piece }); assert.deepEqual([r.out, r.waiting], [true, three.n]); assert.equal((await w.good(OWNER, { do: "open", piece: one.piece, draft: true })).n, three.n); } await w.good(OWNER, { do: "back", piece: one.piece });
  // taken out and put back whole: nothing changes, and there is nothing to go forward to
  await w.good(OWNER, { do: "out", piece: one.piece }); assert.deepEqual((await look()).news, []); const r = await w.good(OWNER, { do: "back", piece: one.piece }); assert.equal(r.ahead, undefined);
});
test("the kept copy: the store is asked each time, the files once, and one business is never answered with another's", async () => {
  const cache = keptBy({ most: 2 }); let mark = "a", reads = 0;
  const of = (clientId, inputs) => mapFor(cache, { store: { stamp: async () => mark }, clientId, now: NOW, read: async () => { reads += 1; return { inputs: withDay(inputs, NOW), setup: {} }; } });
  const other = { ...INPUTS, rows: INPUTS.rows.slice(0, 50).map((r) => ({ ...r, who: "Someone Else" })) };
  const a = await of("a", INPUTS), b = await of("b", other);
  assert.equal(await of("a", null), a); assert.equal(reads, 2);
  assert.deepEqual(b.map.things("customer").map((x) => x._title), ["Someone Else"]);
  assert.ok(!a.map.things("customer").some((x) => x._title === "Someone Else"));
  assert.equal(await of("b", null), b);
  mark = "b"; await of("a", INPUTS); assert.equal(reads, 3);
  await of("c", other); assert.equal(cache.held.size, 2);
});
test("two servers over one store, and too many calls at once", async () => {
  const w = await world(), v = await w.on(DELIVERIES), second = w.store.open(), limiter = new SlidingWindow(RATE);
  assert.equal((await second.piece("trial", v.piece)).on, 1);
  assert.equal(await second.piece("other", v.piece), null);
  let last; for (let i = 0; i < 61; i += 1) last = await w.ask(OWNER, { do: "read", ...v, asks: { kind: "truck" } }, { limiter });
  assert.equal(last.status, 429);
  assert.match(last.body.say, /more than 60 calls in 10 seconds/);
  // a check of a draft has room of its own: it neither uses theirs up nor is stopped by it
  const d = await w.write(DELIVERIES, v.piece), apart = { do: "read", ...d, asks: { kind: "truck" }, empty: true, trial: [] };
  for (let i = 0; i < 80; i += 1) assert.equal((await w.ask(OWNER, apart, { limiter })).status, 200);
  assert.equal((await w.ask(OWNER, { do: "read", ...d, asks: { kind: "truck" } }, { limiter })).status, 429);
});

const FEES = { name: "Rentals", does: "Who has what.", adds: [{ id: "rental", name: "Rental", plural: "Rentals", means: "one thing out", properties: { rental: { type: "text", means: "which" }, fee: { type: "number", unit: "$", means: "what they pay us" } } }], changes: [{ kind: "rental", may: ["add", "edit"], roles: ["office"] }], open_to: ["office", "warehouse"], checks: [] };
test("money typed into a piece is seen by whom the owner says, and the choice holds for every read", async () => {
  const w = await world(), v = await w.write(FEES);
  for (const odd of ["owner", "nobody"]) assert.equal((await w.ask(OWNER, { do: "on", ...v, hide_money: ["warehouse", odd] })).status, 422, "a role there is no hiding from is said, not dropped");
  await w.good(OWNER, { do: "on", ...v, hide_money: ["warehouse"] });
  assert.equal((await w.ask(WAREHOUSE, { do: "open", ...v })).status, 403, "it could write the fee into words, so it is closed to them"); await w.let(WAREHOUSE, v, ["role:warehouse:rental.fee"]);
  await w.good(OFFICE, { do: "save", ...v, ops: [{ do: "add", kind: "rental", values: { rental: "Deck 1", fee: 40 } }, { do: "add", kind: "rental", values: { rental: "Deck 2", fee: 90 } }] });
  const ask = (who, asks) => w.good(who, { do: "read", ...v, asks }).then((b) => b.read);
  assert.deepEqual((await ask(OFFICE, { kind: "rental" })).rows.map((r) => r.fee), [40, 90]);
  const seen = await ask(WAREHOUSE, [{ kind: "rental" }, { kind: "rental", where: { property: "fee", op: ">", value: 50 } }, { kind: "rental", group: { sum: "fee" } }, { kind: "rental", sort: "-fee" }]);
  assert.deepEqual(seen[0].rows.map((r) => r.fee), [null, null]); assert.deepEqual(seen[0].hidden, ["fee"]);
  assert.equal(seen[1].total, 0); assert.equal(seen[2].rows[0].sum_fee, null); assert.deepEqual(seen[3].rows.map((r) => r.key), seen[0].rows.map((r) => r.key));
  // said again at the next turning on, it is changed; not said, it stays
  const two = await w.write(FEES, v.piece); await w.good(OWNER, { do: "on", ...two });
  assert.equal((await w.good(WAREHOUSE, { do: "read", ...two, asks: { kind: "rental" } })).read.rows[0].fee, null);
  const three = await w.write(FEES, v.piece); await w.good(OWNER, { do: "on", ...three, hide_money: [] });
  assert.equal((await w.good(WAREHOUSE, { do: "read", ...three, asks: { kind: "rental" } })).read.rows[0].fee, 40);
});
test("a price copied in while the piece could read one stays hidden after a version that reads none", async () => {
  const w = await world(), v = await w.on({ ...FEES, reads: { price: ["item", "unit_price_usd"] }, changes: [{ kind: "rental", may: ["add"], roles: [] }], open_to: [] });
  await w.good(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "rental", values: { rental: "Copied", fee: 12.5 } }] });
  const two = await w.on(FEES, v.piece);
  const { people, says } = (await w.good(OWNER, { do: "open", piece: v.piece })).said.shut; assert.deepEqual(people.map((p) => [p.name, p.fields, p.of]), [["Sam", ["price", "fee"], ["prices:price", "prices:price.item", "prices:price.unit_price_usd", "prices:rental.fee"]]]); assert.match(says.join(" "), /Software that could read money Sam may not see was able to change things in it/);
  await w.let(WAREHOUSE, v, people[0].of);
  await w.good(OFFICE, { do: "save", ...two, ops: [{ do: "add", kind: "rental", values: { rental: "Typed", fee: 40 } }] });
  const rows = (await w.good(WAREHOUSE, { do: "read", ...two, asks: { kind: "rental" } })).read.rows;
  assert.deepEqual(rows.map((r) => [r.rental, r.fee]), [["Copied", null], ["Typed", 40]]);
});

test("what Today would say of a draft: each at the first day it holds, in words", async () => {
  const m = structuredClone(DELIVERIES); m.today.push({ kind: "delivery", when: [{ property: "on_day", op: "<", value: "today" }, { property: "step", op: "!=", value: "Delivered" }], title: "{delivery} was due {on_day}, {truck}" });
  const w = await world(), v = await w.write(m), add = (delivery, on_day, step = "Planned") => ({ do: "add", kind: "delivery", values: { delivery, on_day, step, customer: CUSTOMER } });
  assert.deepEqual(await w.good(OWNER, { do: "today", ...v }), { today: [], more: 0 });
  await w.good(OWNER, { do: "save", ...v, ops: [add("A", "+3"), add("B", "-2"), add("C", "+90"), add("D", "-2", "Delivered")] });
  assert.deepEqual((await w.good(OWNER, { do: "today", ...v })).today.map((x) => [x.on, x.says]), [["Today", "B was due Wed Jun 3, (no truck)"], ["Mon Jun 8", `A goes to ${CUSTOMER}`], ["Tue Jun 9", "A was due Mon Jun 8, (no truck)"]]);
  assert.equal((await w.good(OWNER, { do: "today", ...v, empty: true, trial: [[add("E", "today")]] })).today.length, 2);
  await w.good(OWNER, { do: "on", ...v }); assert.equal((await w.ask(OWNER, { do: "today", ...v })).status, 400);
});

test("a line for Today sets one property beside another, knows who signed and when", async () => {
  const bin = { id: "bin", name: "Bin", plural: "Bins", means: "one bin of parts", key: "bin", title: "part", signs: { counted: { means: "it was counted", roles: ["warehouse"] } },
    properties: { bin: { type: "text", means: "which bin" }, part: { type: "text", means: "the part in it" }, there: { type: "number", unit: "pieces", means: "how many are on the shelf" }, least: { type: "number", unit: "pieces", means: "the least we keep" }, last: { type: "date", means: "the last count" }, next: { type: "date", means: "the next count" }, seen: { type: "time", means: "when it was seen" } } };
  const under = { property: "there", op: "<", value: { property: "least" } }, m = { name: "Bins", does: "What is on the shelf.", adds: [bin], changes: [{ kind: "bin", may: ["add", "edit"], roles: ["warehouse"] }], open_to: ["warehouse"], today: [
    { kind: "bin", when: [under, { property: "counted_at", op: "empty" }], title: "{part} is under {least}" }, { kind: "bin", when: [{ property: "counted_at", op: "<=", value: "-3" }], title: "{part} was counted by {counted_by}" }, { kind: "bin", when: [{ property: "last", op: ">=", value: { property: "next" } }], title: "{part} has its days the wrong way round" }], not: [], checks: [] };
  const w = await world(), v = await w.write(m), add = (part, there, least, more = {}) => ({ do: "add", kind: "bin", values: { part, there, least, ...more } }), said = async () => (await w.good(OWNER, { do: "today", ...v })).today;
  const { saved: { rows } } = await w.good(OWNER, { do: "save", ...v, ops: [add("Hinge", 3, 10), add("Bolt", 10, 10), add("Latch", 2, null), add(null, 1, 5), add("Cam", 9, 1, { last: "2026-06-04", next: "2026-06-04" })] });
  assert.deepEqual((await said()).map((x) => x.says), ["Hinge is under 10", "(no part) is under 5", "Cam has its days the wrong way round"]);
  await w.good(OWNER, { do: "save", ...v, ops: [{ do: "sign", kind: "bin", key: rows[0].key, sign: "counted", was: { part: "Hinge", there: 3, least: 10 } }] });
  assert.deepEqual((await said()).filter((x) => /Hinge/.test(x.says)).map((x) => [x.on, x.says]), [["Mon Jun 8", "Hinge was counted by Marcus"]], "signed today, said in three days");
  const says = async (change) => { const x = structuredClone(m); change(x); return ((await checkedNow(w.store, "trial", v.piece, filesFor(x), (await w.load()).map)).say ?? []).join(" "); };
  assert.match(await says((x) => { x.today[0].when[0].value.property = "part"; }), /there is number and part is text, so one can't be set beside the other/); assert.match(await says((x) => { x.today[0].when[0].value.property = "min"; }), /names another property of the same thing/); assert.match(await says((x) => { x.today[0].when[0] = { property: "bin", op: "<", value: { property: "part" } }; }), /with = or !=/);
  assert.match(await says((x) => { x.reminders = [{ kind: "bin", before: 1, date: "next", where: [under] }]; }), /value is words, a number/); assert.match(await says((x) => { x.adds[0].title = "there"; }), /title names the text property/);
});
test("the owner's Claude is asked for a title where a thing would be called by a name that is only a number", async () => {
  const kind = (more = {}) => ({ id: "renewal", name: "Renewal", plural: "Renewals", means: "one to renew", key: "code_word", properties: { code_word: { type: "text", means: "which one" }, vendor: { type: "text", means: "who it is with" }, ends: { type: "date", means: "the last day" } }, ...more }), rule = { kind: "renewal", before: 5, date: "ends" };
  const m = (k, more = { reminders: [rule] }) => ({ name: "Renewals", does: "What runs out.", adds: [k], changes: [{ kind: "renewal", may: ["add", "edit"], roles: [] }], open_to: [], today: [], not: [], checks: [], ...more });
  const w = await world(), { map } = await w.load(), notes = async (x, app = "hub.changed(() => {});", pid = null) => { const c = await checkedNow(w.store, "trial", pid, { ...filesFor(x), "app.js": app }, map); assert.ok(c.manifest, c.say?.join()); return c.notes.join("\n"); }, asks = /would call a renewal "Renewal 1"\. If people know it by something else, name that property as title in its kind: "title": "vendor"/;
  assert.match(await notes(m(kind())), asks); assert.match(await notes(m(kind(), { today: [{ kind: "renewal", when: [{ property: "ends", op: "=", value: "today" }], title: "x" }] })), asks);
  const quiet = /would call/; assert.doesNotMatch(await notes(m(kind({ title: "vendor" }))), quiet); assert.doesNotMatch(await notes(m(kind(), {})), quiet, "nothing says its name"); assert.doesNotMatch(await notes(m(kind()), "const code_word = 1;"), quiet, "its screen fills the name in");
  const v = await w.write(m(kind())); await w.good(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "renewal", values: { vendor: "Acme" } }] }); assert.match(await notes(m(kind()), "const code_word = 1;", v.piece), asks, "one is called that already");
});

const SHIFTS = { name: "Clock in", does: "Who worked when.", adds: [{ id: "shift", name: "Shift", plural: "Shifts", means: "one person's day at work", key: "shift", properties: { shift: { type: "text", means: "which" }, who: { type: "text", means: "who worked" }, came: { type: "time", means: "when they came" }, left: { type: "time", means: "when they left" } } }],
  changes: [{ kind: "shift", may: ["add", "edit"], roles: ["warehouse"] }], open_to: ["warehouse"], today: [{ kind: "shift", when: [{ property: "came", op: "<", value: "today" }, { property: "left", op: "empty" }], title: "{who} came {came} and never left" }] };
test("a time is kept as it was on the wall, now is the server's, and hours are added up past midnight and over a change of the clocks", async () => {
  const w = await world(), v = await w.on(SHIFTS), add = (who, came, left) => ({ do: "add", kind: "shift", values: { who, came, left } }), read = async (asks) => (await w.good(WAREHOUSE, { do: "read", ...v, asks: { kind: "shift", ...asks } })).read;
  const me = (await w.good(WAREHOUSE, { do: "open", piece: v.piece })).me; assert.deepEqual([me.now, me.time_zone], ["2026-06-05T10:00-05:00", "America/Chicago"]);
  await w.good(WAREHOUSE, { do: "save", ...v, ops: [add("Ana", "now", null), add("Ben", "2026-10-31T22:00", "2026-11-01T06:00"), add("Ben", "2026-06-04T22:00", "2026-06-05T06:30"), add("Cy", "2026-06-03T07:00", null), add("Dee", "7:15 am", "9:45")] });
  assert.equal((await read({ where: { property: "who", op: "=", value: "Ana" } })).rows[0].came, "2026-06-05T10:00-05:00");
  assert.deepEqual((await read({ where: [{ property: "came", op: "=", value: "today" }], sort: "came" })).rows.map((r) => r.who), ["Dee", "Ana"]);
  assert.deepEqual((await read({ where: [{ property: "came", op: "<", value: "8:00" }, { property: "came", op: ">=", value: "-1" }], sort: "-came" })).rows.map((r) => r.who), ["Dee", "Ben"]);
  assert.deepEqual((await read({ group: { by: "who", hours: ["came", "left"], max: "left" }, sort: "who" })).rows.map((r) => [r.who, r.hours, r.max_left]), [["Ana", null, null], ["Ben", 17.5, "2026-11-01T06:00-06:00"], ["Cy", null, null], ["Dee", 2.5, "2026-06-05T09:45-05:00"]]);
  assert.deepEqual((await read({ group: { by: "came:day" }, sort: "came:day", limit: 2 })).rows.map((r) => r["came:day"]), ["2026-06-03", "2026-06-04"]);
  for (const [came, re] of [["soon", /came is a time: "now"/], ["2026-03-08T02:30", /clocks go forward/]]) assert.match((await w.ask(WAREHOUSE, { do: "save", ...v, ops: [add("Eve", came, null)] })).body.say, re);
  assert.match((await w.ask(WAREHOUSE, { do: "read", ...v, asks: { kind: "shift", group: { hours: ["came", "who"] } } })).body.say, /two times/);
  const d = await w.write({ ...SHIFTS, does: "Who worked, and when." }, v.piece); assert.deepEqual((await w.good(OWNER, { do: "today", ...d })).today.map((t) => t.says), ["Cy came Wed Jun 3, 7:00 am and never left"].concat(["Ana came 10:00 am and never left"]));
});

test("a line for Today can hold a total over what goes with a thing, on the day it is for", async () => {
  const over = structuredClone(DELIVERIES); over.adds[1].properties.pallets = { type: "number", unit: "pallets", means: "how many pallets" };
  over.today = [{ kind: "truck", when: [{ sum: "pallets", kind: "delivery", by: "truck", where: [{ property: "on_day", op: "=", value: "today" }, { property: "step", op: "!=", value: "Delivered" }], op: ">", value: { property: "holds" } }], title: "{truck} is over: {total} pallets, and it holds {holds}" },
    { kind: "truck", when: [{ count: true, kind: "delivery", by: "truck", where: [{ property: "on_day", op: "=", value: "today" }], op: ">=", value: 3 }], title: "{truck} has {total} drops" }];
  const w = await world(), v = await w.write(over), drop = (truck, on_day, pallets, step = "Planned") => ({ do: "add", kind: "delivery", values: { truck, on_day, pallets, step } });
  await w.good(OWNER, { do: "save", ...v, ops: [{ do: "add", kind: "truck", values: { truck: "Blue", holds: 12 } }, { do: "add", kind: "truck", values: { truck: "Red" } }, drop("blue", "+2", 7), drop("Blue", "+2", 6), drop("Blue", "+1", 12), drop("Blue", "+1", 5, "Delivered"), drop("Blue", "+1", 1, "Delivered"), drop("Red", "today", 90), drop(null, "+2", 40)] });
  assert.deepEqual((await w.good(OWNER, { do: "today", ...v })).today.map((t) => [t.on, t.says]), [["Sat Jun 6", "Blue has 3 drops"], ["Sun Jun 7", "Blue is over: 13 pallets, and it holds 12"]]);
  const bad = async (change, re) => { const m = structuredClone(over); change(m.today[0].when[0], m); const c = await checkedNow(w.store, "trial", v.piece, filesFor(m), (await w.load()).map); assert.match((c.say ?? []).join(" "), re); };
  await bad((c) => { c.by = "customer"; }, /by is the property of delivery that says which truck/); await bad((c) => { c.sum = "step"; }, /isn't a number/); await bad((c) => { c.count = true; }, /has sum: .* or count: true/); await bad((c) => { c.value = { property: "truck" }; }, /value is a number/); await bad((c) => { c.kind = "order"; }, /kind is what is added up/); await bad((c) => { c.sql = 1; }, /sql isn't a field/);
});

test("what a total adds up can be picked out by setting one property of it beside another", async () => {
  const m = structuredClone(DELIVERIES); Object.assign(m.adds[1].properties, { pallets: { type: "number", unit: "pallets", means: "how many are asked for" }, ready: { type: "number", unit: "pallets", means: "how many stand ready" } });
  m.today = [{ kind: "truck", when: [{ count: true, kind: "delivery", by: "truck", where: [{ property: "ready", op: "<", value: { property: "pallets" } }, { property: "on_day", op: "=", value: "today" }], op: ">=", value: 1 }], title: "{truck} waits on {total}" }];
  const w = await world(), v = await w.write(m), drop = (truck, pallets, ready, on_day = "today") => ({ do: "add", kind: "delivery", values: { truck, pallets, ready, on_day } });
  await w.good(OWNER, { do: "save", ...v, ops: [...["Blue", "Red"].map((truck) => ({ do: "add", kind: "truck", values: { truck } })), drop("Blue", 6, 2), drop("Blue", 6, 5), drop("Blue", 6, 6), drop("Blue", 6, null), drop("Blue", 6, 1, "-1"), drop("Red", 4, 4)] });
  assert.deepEqual((await w.good(OWNER, { do: "today", ...v })).today.map((t) => t.says), ["Blue waits on 2"]);
  const says = async (value) => { const x = structuredClone(m); x.today[0].when[0].where[0].value = value; return ((await checkedNow(w.store, "trial", v.piece, filesFor(x), (await w.load()).map)).say ?? []).join(" "); };
  // set beside something a person may not see, it says nothing to them, and never that there are none
  const h = structuredClone(m); h.adds[1].properties.paid = { type: "number", unit: "$", means: "what we pay the driver" }; h.today[0].when[0].where = [{ property: "ready", op: "<", value: { property: "paid" } }]; h.today.push({ kind: "truck", when: [{ ...h.today[0].when[0], op: "=", value: 0 }], title: "{truck} waits on nothing" });
  const x = await world(), y = await x.write(h); await x.good(OWNER, { do: "save", ...y, ops: [{ do: "add", kind: "truck", values: { truck: "Blue" } }, { do: "add", kind: "delivery", values: { truck: "Blue", ready: 2, paid: 60 } }] });
  const seen = async (as) => (await x.good(OWNER, { do: "today", ...y, ...(as ? { as } : {}) })).today.map((t) => t.says); assert.deepEqual([await seen(), await seen("warehouse")], [["Blue waits on 1"], []]);
  assert.match(await says({ property: "truck" }), /where\[0\]: ready is number and truck is text/); assert.match(await says({ property: "holds" }), /where\[0\]\.value names another property of the same thing/);
});

const JOBS = { name: "Jobs", does: "Every job, by its number.", adds: [
  { id: "shop_job", name: "Job", plural: "Jobs", means: "one job in the shop", key: "number", signs: { approved: { means: "the price is right and it may be made", roles: ["manager"], locks: ["price", "what"] }, checked: { means: "it was looked over before it left", roles: ["warehouse"], locks: true } },
    properties: { number: { type: "text", means: "our job number", numbered: { from: 1042, before: "J-" } }, what: { type: "text", means: "what it is" }, price: { type: "number", unit: "$", means: "what we charge" }, step: { type: "text", means: "where it is", choices: ["Quoted", "Made", "Gone"] } } },
  { id: "note", name: "Note", plural: "Notes", means: "something said about a job", key: "note", links: { job: "shop_job" }, properties: { note: { type: "text", means: "what was said" }, job: { type: "text", means: "the job" } } }],
  changes: [{ kind: "shop_job", may: ["add", "edit", "remove"], roles: ["office", "manager"] }, { kind: "shop_job", may: ["edit"], roles: ["warehouse"], only: ["step"] }, { kind: "note", may: ["add"], roles: ["office"] }], open_to: ["manager", "office", "warehouse"] };
const MANAGER = person("manager", "Pat");
const jobs = async (w, v, who = OWNER, asks = {}) => (await w.good(who, { do: "read", ...v, asks: { kind: "shop_job", sort: "number", ...asks } })).read.rows;
const save = (w, v, who, ...ops) => w.good(who, { do: "save", ...v, ops }), nope = async (w, v, who, re, ...ops) => { const r = await w.ask(who, { do: "save", ...v, ops }); assert.notEqual(r.status, 200, `kept: ${re}`); assert.match(r.body.say, re); return r; };
const job = (what, more = {}) => ({ do: "add", kind: "shop_job", values: { what, ...more } });

test("a number is given by the server, goes up, and is never given twice: not after a removal, an undo, a new version, or two at once", async () => {
  const w = await world(), v = await w.on(JOBS), numbers = async () => (await jobs(w, v)).map((r) => r.number);
  const first = await save(w, v, OFFICE, job("Gate"), job("Rail")); assert.deepEqual(first.saved.rows.map((r) => r.number), ["J-1042", "J-1043"]);
  const rail = first.saved.rows[1]; await save(w, v, OFFICE, { do: "remove", kind: "shop_job", key: rail.key });
  const third = await save(w, v, OFFICE, job("Stair")); assert.equal(third.saved.rows[0].number, "J-1044"); await w.good(OFFICE, { do: "undo", ...v, save: third.save });
  // twenty people at once, on servers that share nothing but the store
  await Promise.all(Array.from({ length: 20 }, (_, i) => save(w, v, OFFICE, job(`Rush ${i}`))));
  const all = await numbers(); assert.equal(new Set(all).size, 21); assert.deepEqual([all[0], all[1], all.at(-1)], ["J-1042", "J-1045", "J-1064"]);
  await nope(w, v, OFFICE, /J-1043 was given to a job that has been taken out, and no number is given twice/, job("Mine", { number: "J-1043" })); const [gate] = await jobs(w, v);
  await nope(w, v, OFFICE, /never changes/, { do: "edit", kind: "shop_job", key: gate.key, values: { number: "J-7" }, was: { number: "J-1042" } });
  await save(w, v, OFFICE, { do: "edit", kind: "shop_job", key: gate.key, values: { number: "J-1042", what: "Big gate" }, was: { number: "J-1042", what: "Gate" } });
  // a later version starts them higher; one that says lower changes nothing
  for (const [from, got] of [[1, "J-1065"], [2000, "J-2000"], [1042, "J-2001"]]) { const m = structuredClone(JOBS); m.adds[0].properties.number.numbered.from = from; const next = await w.on(m, v.piece); assert.equal((await save(w, next, OFFICE, job("Later"))).saved.rows[0].number, got); }
});
test("a shop's own numbers are typed with its first jobs, and Hubricon goes on after them: no two alike, none given twice, and an Undo of a slip puts the count back", async () => {
  const w = await world(), v = await w.on(JOBS), one = async (values, who = OFFICE) => (await save(w, v, who, job("x", values))).saved.rows[0].number;
  assert.equal(await one({ number: "2210" }), "J-2210", "figures alone get what stands before them"); assert.equal(await one({}), "J-2211"); assert.equal(await one({ number: "J-2205" }), "J-2205", "an older one of theirs"); assert.equal(await one({ number: "Rework 4" }), "Rework 4"); assert.equal(await one({ number: "" }), "J-2212");
  await nope(w, v, OFFICE, /There is already a job numbered J-2211/, job("y", { number: "2211" })); await nope(w, v, OFFICE, /already a job numbered J-2215/, job("y", { number: "2215" }), job("y", { number: "j-2215" }));
  assert.deepEqual((await save(w, v, OFFICE, job("a", { number: "2220" }), job("b"), job("c", { number: "2222" }), job("d"))).saved.rows.map((r) => r.number), ["J-2220", "J-2221", "J-2222", "J-2223"]);
  // a slip of the hand, undone: the count is back where it was, unless somebody was given one since
  const slip = await save(w, v, OFFICE, job("z", { number: "22240" })); await w.good(OFFICE, { do: "undo", ...v, save: slip.save }); assert.equal(await one({}), "J-2224");
  const kept = await save(w, v, OFFICE, job("z", { number: "3000" })); assert.equal(await one({}), "J-3001"); await w.good(OFFICE, { do: "undo", ...v, save: kept.save }); assert.equal(await one({}), "J-3002"); assert.equal(await one({ number: "3000" }), "J-3000", "their own number is theirs to use again");
  // two at once with the same one: one has it. And in a draft the same holds, up to and past Turn on
  const both = await Promise.all([1, 2].map(() => w.ask(OFFICE, { do: "save", ...v, ops: [job("race", { number: "4000" })] }))); assert.deepEqual(both.map((r) => r.status).sort(), [200, 422]);
  const d = await w.write({ ...JOBS, does: "Again." }, v.piece); assert.deepEqual((await save(w, d, OWNER, job("t", { number: "5000" }), job("u"))).saved.rows.map((r) => r.number), ["J-5000", "J-5001"]); await w.good(OWNER, { do: "on", ...d, keep: true }); assert.equal((await save(w, d, OFFICE, job("after"))).saved.rows[0].number, "J-5002");
  // one that was here before it was numbered takes the number the shop knows it by
  const old = { ...structuredClone(JOBS), name: "Old", adds: [{ id: "run", name: "Run", plural: "Runs", means: "a run", key: "run", properties: { run: { type: "text", means: "what it is called" }, no: { type: "text", means: "its number" } } }], changes: [{ kind: "run", may: ["add", "edit"], roles: [] }], open_to: [] }, o = await w.on(old), [r] = (await save(w, o, OWNER, { do: "add", kind: "run", values: { run: "First" } })).saved.rows;
  old.adds[0].properties.no.numbered = { from: 1 }; const o2 = await w.on(old, o.piece), set = (no, was = null) => ({ do: "edit", kind: "run", key: r.key, values: { no }, was: { no: was } }); assert.equal((await save(w, o2, OWNER, set("88"))).saved.rows[0].no, "88"); await nope(w, o2, OWNER, /The number of First never changes once it has one/, set("89", "88")); assert.equal((await save(w, o2, OWNER, { do: "add", kind: "run", values: { run: "Next" } })).saved.rows[0].no, "89");
});
test("one save holds an edit and a sign-off of the same thing, and what somebody else changed meanwhile is still said", async () => {
  const w = await world(), v = await w.on(JOBS), a = (await save(w, v, OFFICE, job("Gate", { price: 900, step: "Quoted" }))).saved.rows[0], on = { kind: "shop_job", key: a.key }, saw = { number: "J-1042", what: "Gate", price: 900, step: "Quoted" }, sign = { do: "sign", ...on, sign: "approved", was: saw };
  // the screen says of both what it had read before the press
  const { saved } = await save(w, v, MANAGER, { do: "edit", ...on, values: { step: "Made", price: 950 }, was: { step: "Quoted", price: 900 } }, sign); assert.deepEqual([saved.rows[0].step, saved.rows[0].price, saved.rows[0].approved_by], ["Made", 950, "Pat"]);
  await save(w, v, MANAGER, { do: "unsign", ...on, sign: "approved" }); await save(w, v, OFFICE, { do: "edit", ...on, values: { what: "Big gate" }, was: { what: "Gate" } });
  await nope(w, v, MANAGER, /Somebody changed the what of J-1042|Somebody changed .* of J-1042/, { do: "edit", ...on, values: { step: "Gone" }, was: { step: "Made" } }, { ...sign, was: { ...saw, step: "Made", price: 950 } });
});
test("in a check, the history has each save by itself: added, changed, signed", async () => {
  const w = await world(), v = await w.write(JOBS), t = [[job("Gate", { price: 900 })]], ask = async (more) => (await w.good(OWNER, { ...v, empty: true, trial: t, ...more })), key = (await ask({ do: "read", asks: { kind: "shop_job" } })).read.rows[0].key, on = { kind: "shop_job", key };
  t.push([{ do: "edit", ...on, values: { price: 950 }, was: { price: 900 } }], [{ do: "sign", ...on, sign: "approved", was: { price: 950 } }], [job("Rail")]);
  assert.deepEqual((await ask({ do: "history", ...on })).history.map((x) => [x.did, x.by, x.what.map((c) => [c.name, c.was, c.now])]), [["signed", "Marcus", []], ["changed", "Marcus", [["price", 900, 950]]], ["added", "Marcus", []]]); assert.equal((await ask({ do: "history", kind: "shop_job" })).history.length, 4);
});
test("a thing may be part of another of its kind: linked, read, renamed along, and never part of itself", async () => {
  const w = await world(), m = { name: "Parts", does: "What each part is made of.", adds: [{ id: "mold", name: "Mold", plural: "Molds", means: "one mold", key: "mold", links: { part_of: "mold" }, properties: { mold: { type: "text", means: "what it is called" }, part_of: { type: "text", means: "the mold it goes in" } } }], changes: [{ kind: "mold", may: ["add", "edit"], roles: [] }], open_to: [] }, v = await w.on(m), add = (mold, part_of) => ({ do: "add", kind: "mold", values: { mold, part_of } });
  const [base, core] = (await save(w, v, OWNER, add("Base"), add("Core", "base"), add("Pin", "Core"))).saved.rows, read = async () => (await w.good(OWNER, { do: "read", ...v, asks: { kind: "mold", sort: "mold", linked: { part_of: true } } })).read.rows; assert.equal(core.part_of, "Base"); assert.deepEqual((await read()).map((r) => r.linked.part_of[0]?.title ?? null), [null, "Base", "Core"]);
  await save(w, v, OWNER, { do: "edit", kind: "mold", key: base.key, values: { mold: "Bed" }, was: { mold: "Base" } }); assert.deepEqual((await read()).map((r) => [r.title, r.part_of]), [["Bed", null], ["Core", "Bed"], ["Pin", "Core"]]);
  await nope(w, v, OWNER, /Core can't have itself as the mold it goes in/, { do: "edit", kind: "mold", key: core.key, values: { part_of: "core" }, was: { part_of: "Bed" } }); await nope(w, v, OWNER, /can't have itself/, add("Rim", "rim"));
  const l = (await w.good(OWNER, { do: "sheet", ...v, name: "molds.csv", sheets: [{ name: "Sheet1", text: "Mold,Part of\nPlate,Bed\nClip,Plate\n" }] })).look; assert.deepEqual(l.add.map((x) => x.row.part_of), ["Bed", "Plate"], JSON.stringify(l.notes)); assert.deepEqual(l.off, []);
  const own = structuredClone(m); own.adds[0].links = { mold: "mold" }; assert.match((await checkedNow(w.store, "trial", v.piece, filesFor(own), (await w.load()).map)).say.join(), /mold is what each mold goes by, so it can't also name another one\. Use a property of its own, such as part_of/);
});
test("numbers given while trying are made sure of when the draft goes on, and what names them follows", async () => {
  const w = await world(), v = await w.on(JOBS), d = await w.write({ ...JOBS, does: "Every job." }, v.piece);
  const t = await save(w, d, OWNER, job("Tried"), job("Tried too")); assert.deepEqual(t.saved.rows.map((r) => r.number), ["J-1042", "J-1043"]);
  await save(w, d, OWNER, { do: "add", kind: "note", values: { note: "Call first", job: "J-1043" } });
  assert.equal((await save(w, v, OFFICE, job("Real"))).saved.rows[0].number, "J-1042", "a draft uses up none of the real ones");
  await w.good(OWNER, { do: "on", ...d, keep: true });
  const rows = await jobs(w, d); assert.deepEqual(rows.map((r) => [r.number, r.what]).sort(), [["J-1042", "Real"], ["J-1043", "Tried"], ["J-1044", "Tried too"]]);
  assert.equal((await w.good(OFFICE, { do: "read", ...d, asks: { kind: "note" } })).read.rows[0].job, "J-1044");
  assert.equal((await save(w, d, OFFICE, job("Next"))).saved.rows[0].number, "J-1045");
});
test("a sign-off is the server's word on who and when, on what they saw, and what it closes stays closed until it is taken off", async () => {
  const w = await world(), v = await w.on(JOBS), a = (await save(w, v, OFFICE, job("Gate", { price: 900, step: "Quoted" }))).saved.rows[0], on = { kind: "shop_job", key: a.key }, saw = { what: "Gate", price: 900 }, sign = (was = saw, s = "approved") => ({ do: "sign", ...on, sign: s, was });
  await nope(w, v, OFFICE, /Your role can't sign that/, sign()); await nope(w, v, MANAGER, /Read this job before signing/, { do: "sign", ...on, sign: "approved" });
  await nope(w, v, MANAGER, /isn't typed in/, { do: "edit", ...on, values: { approved_by: "Pat" }, was: { approved_by: null } }); await nope(w, v, MANAGER, /no sign-off called paid/, sign(saw, "paid"));
  await save(w, v, OFFICE, { do: "edit", ...on, values: { price: 950 }, was: { price: 900 } });
  await nope(w, v, MANAGER, /Somebody changed the price of J-1042 .*before you sign/, sign());
  const done = await save(w, v, MANAGER, { ...sign({ what: "Gate", price: 950 }), by: undefined }).catch(() => null) ?? await save(w, v, MANAGER, sign({ what: "Gate", price: 950 }));
  assert.deepEqual([done.saved.rows[0].approved_by, done.saved.rows[0].approved_at], ["Pat", "2026-06-05T10:00-05:00"]); await nope(w, v, MANAGER, /Pat signed J-1042 already/, sign({ what: "Gate" }));
  // closed to everybody, the owner too, from this piece or another; what it doesn't close still moves on
  for (const who of [OFFICE, MANAGER, OWNER]) { await nope(w, v, who, /J-1042 is signed \(Pat, Fri Jun 5, 10:00 am\), so nobody changes its price/, { do: "edit", ...on, values: { price: 1 }, was: { price: 950 } }); await nope(w, v, who, /so it stays/, { do: "remove", ...on }); }
  const other = await w.on({ name: "Prices", does: "Changes prices.", reads: { shop_job: ["number", "price"] }, changes: [{ kind: "shop_job", may: ["edit"], roles: [] }], open_to: [] });
  await nope(w, other, OWNER, /is signed/, { do: "edit", ...on, values: { price: 1 }, was: { price: 950 } });
  await save(w, v, WAREHOUSE, { do: "edit", ...on, values: { step: "Made" }, was: { step: "Quoted" } }); await save(w, v, OFFICE, { do: "edit", ...on, values: { price: 950, step: "Made" }, was: { price: 950, step: "Made" } });
  await save(w, v, WAREHOUSE, sign({ step: "Made" }, "checked")); await nope(w, v, WAREHOUSE, /nobody changes it\. Take/, { do: "edit", ...on, values: { step: "Gone" }, was: { step: "Made" } });
  // read and sorted like anything else
  assert.equal((await jobs(w, v, OFFICE, { where: [{ property: "approved_at", op: "=", value: "today" }, { property: "checked_by", op: "=", value: "sam" }] })).length, 1);
  // off again: whoever signed it, or the owner
  await nope(w, v, WAREHOUSE, /Pat signed that\. Only they or the owner/, { do: "unsign", ...on, sign: "approved" });
  await save(w, v, OWNER, { do: "unsign", ...on, sign: "checked" }, { do: "unsign", ...on, sign: "approved" }); await save(w, v, OFFICE, { do: "edit", ...on, values: { price: 990 }, was: { price: 950 } });
  // undone by the one who pressed it, and only while nothing else moved
  const again = await save(w, v, MANAGER, sign({ price: 990 })); await w.good(MANAGER, { do: "undo", ...v, save: again.save }); assert.equal((await jobs(w, v))[0].approved_by, null);
  await save(w, v, MANAGER, sign({ price: 990 }));
  const less = structuredClone(JOBS); delete less.adds[0].signs.approved; assert.match((await checkedNow(w.store, "trial", v.piece, filesFor(less), (await w.load()).map)).say.join(), /1 of the jobs already entered is signed "approved"/);
});
test("what is signed stays by every way round: a save that takes the sign-off off and changes it, undo, a rename, a draft, a newer version and the one before", async () => {
  const w = await world(), v = await w.on(JOBS), a = (await save(w, v, OFFICE, job("Gate", { price: 900, step: "Quoted" }))).saved.rows[0], on = { kind: "shop_job", key: a.key }, sign = (s, was) => ({ do: "sign", ...on, sign: s, was }), cut = { do: "edit", ...on, values: { price: 1 }, was: { price: 900 } };
  const both = await save(w, v, MANAGER, { do: "edit", ...on, values: { what: "Big gate" }, was: { what: "Gate" } }, sign("approved", { price: 900 })), is = async (step = "Quoted") => { const [r] = await jobs(w, v, OWNER, { where: [{ property: "what", op: "=", value: "Big gate" }] }); assert.deepEqual([r.price, r.step, r.approved_by], [900, step, "Pat"]); };
  // off and changed in one press would leave a history that never says it was open
  for (const op of [cut, { do: "remove", ...on }]) await nope(w, v, MANAGER, /J-1042 is signed/, { do: "unsign", ...on, sign: "approved" }, op); await is();
  const undone = await w.ask(MANAGER, { do: "undo", ...v, save: both.save }); assert.equal(undone.status, 409); assert.match(undone.body.say, /J-1042 is signed, so it stays as it is/); await is();
  // the store itself, asked past every rule here
  const [e] = await w.store.entries("trial", ["shop_job"]); await assert.rejects(w.store.commit("trial", { expect: [{ ...on, rev: e.rev }], puts: [{ ...e, row: { ...e.row, price: 1 }, signed: undefined }] }), /signed: shop_job/); await is();
  // the owner takes it off in a draft and changes it there: the real one still stands signed
  const d = await w.write({ ...JOBS, does: "Again." }, v.piece); await save(w, d, OWNER, { do: "unsign", ...on, sign: "approved" }); await save(w, d, OWNER, cut); assert.match((await w.good(OWNER, { do: "on", ...d, keep: true })).said, /1 was left out: the real one is signed/); v.n = d.n; await is();
  // a choice renamed under it: said when the version is written, and by the press if it was signed since
  await save(w, v, WAREHOUSE, sign("checked", { step: "Quoted" })); const other = structuredClone(JOBS); Object.assign(other.adds[0].properties.step, { choices: ["Priced", "Made", "Gone"], renamed: { Quoted: "Priced" } });
  assert.match((await checkedNow(w.store, "trial", v.piece, filesFor(other), (await w.load()).map)).say.join(), /1 of the jobs already entered is signed with step "Quoted", and what is signed doesn't change/);
  await save(w, v, WAREHOUSE, { do: "unsign", ...on, sign: "checked" }); const n = await w.write(other, v.piece); await save(w, v, WAREHOUSE, sign("checked", { step: "Quoted" })); const late = await w.ask(OWNER, { do: "on", ...n }); assert.equal(late.status, 422); assert.match(late.body.say, /signed with step "Quoted"/); await is();
  await save(w, v, WAREHOUSE, { do: "unsign", ...on, sign: "checked" }); await w.good(OWNER, { do: "on", ...n }); v.n = n.n; await save(w, v, WAREHOUSE, sign("checked", { step: "Priced" })); await is("Priced");
  const back = await w.ask(OWNER, { do: "back", piece: v.piece }); assert.equal(back.status, 422); assert.match(back.body.say, /J-1042 is signed with a choice the version before doesn't have/); await is("Priced");
});
test("a name something signed goes by can't be changed under it", async () => {
  const w = await world(), m = { name: "Crews", does: "Who does what.", adds: [{ id: "crew", name: "Crew", plural: "Crews", means: "people who go out together", key: "crew", properties: { crew: { type: "text", means: "what it is called" } } },
    { id: "visit", name: "Visit", plural: "Visits", means: "one visit", key: "visit", links: { crew: "crew" }, signs: { done: { means: "it was done", roles: [], locks: ["crew"] }, seen: { means: "somebody read it", roles: [] , locks: ["visit"] } }, properties: { visit: { type: "text", means: "what it is" }, crew: { type: "text", means: "who goes" } } }], changes: [{ kind: "crew", may: ["add", "edit"], roles: [] }, { kind: "visit", may: ["add", "edit"], roles: [] }], open_to: [] };
  const v = await w.on(m), { rows: [c, one] } = (await save(w, v, OWNER, { do: "add", kind: "crew", values: { crew: "North" } }, { do: "add", kind: "visit", values: { visit: "Monday", crew: "North" } })).saved, rename = { do: "edit", kind: "crew", key: c.key, values: { crew: "South" }, was: { crew: "North" } }, sign = (s) => ({ do: "sign", kind: "visit", key: one.key, sign: s, was: { visit: "Monday", crew: "North" } });
  await save(w, v, OWNER, sign("done")); await nope(w, v, OWNER, /Visit Monday is signed and names North, so that name stays/, rename); await save(w, v, OWNER, { do: "unsign", kind: "visit", key: one.key, sign: "done" });
  await save(w, v, OWNER, sign("seen")); await save(w, v, OWNER, rename); assert.equal((await w.good(OWNER, { do: "read", ...v, asks: { kind: "visit" } })).read.rows[0].crew, "South");
});
test("a sign-off made while trying is left off when the draft goes on", async () => {
  const w = await world(), v = await w.write(JOBS), a = (await save(w, v, OWNER, job("Gate", { price: 1 }))).saved.rows[0]; await save(w, v, OWNER, { do: "sign", kind: "shop_job", key: a.key, sign: "approved", was: { price: 1 } });
  assert.equal((await jobs(w, v))[0].approved_by, "Marcus"); assert.match((await w.good(OWNER, { do: "on", ...v, keep: true })).said, /1 sign-off made while trying is left off/); assert.equal((await jobs(w, v))[0].approved_by, null);
});
test("who changed what: each change with who and when, cut to what the person asking may see, and nobody can write it", async () => {
  const w = await world(), v = await w.on(JOBS), a = (await save(w, v, OFFICE, job("Gate", { price: 900, step: "Quoted" }))).saved.rows[0], on = { kind: "shop_job", key: a.key }, told = async (who, more = {}) => (await w.good(who, { do: "history", ...v, ...on, ...more })).history;
  await save(w, v, MANAGER, { do: "edit", ...on, values: { price: 950, step: "Made" }, was: { price: 900, step: "Quoted" } }); await save(w, v, MANAGER, { do: "sign", ...on, sign: "approved", was: { price: 950 } });
  const b = (await save(w, v, OFFICE, job("Rail"))).saved.rows[0]; await save(w, v, OFFICE, { do: "remove", kind: "shop_job", key: b.key });
  assert.deepEqual((await told(OWNER)).map((x) => [x.by, x.did, x.sign ?? null, x.at, x.what.map((c) => [c.name, c.was, c.now])]), [["Pat", "signed", "approved", "2026-06-05T10:00-05:00", []], ["Pat", "changed", null, "2026-06-05T10:00-05:00", [["price", 900, 950], ["step", "Quoted", "Made"]]], ["Dana", "added", null, "2026-06-05T10:00-05:00", []]]);
  assert.deepEqual((await told(OWNER, { key: null })).slice(0, 2).map((x) => [x.title, x.did]), [["J-1043", "removed"], ["J-1043", "added"]]);
  // the owner keeps the price from the warehouse: so does what is told of it
  await w.good(OWNER, { do: "on", ...(await w.write({ ...JOBS, does: "Jobs." }, v.piece)), hide_money: ["warehouse"] }); const n = (await w.store.piece("trial", v.piece)).on;
  assert.equal((await w.ask(WAREHOUSE, { do: "history", piece: v.piece, n, ...on })).status, 403); await w.let(WAREHOUSE, v, ["role:warehouse:shop_job.price"]);
  const seen = (await w.good(WAREHOUSE, { do: "history", piece: v.piece, n, ...on })).history; assert.deepEqual(seen[1].what.map((c) => c.name), ["step"]); assert.doesNotMatch(JSON.stringify(seen), /"price"|:9[05]0\b/);
  assert.match((await w.ask(OWNER, { do: "history", ...v, n, kind: "customer" })).body.say, /doesn't read customer/); assert.match((await w.ask(OWNER, { do: "history", ...v, n, kind: "nothing" })).body.say, /doesn't read nothing/);
  // in a draft: what is tried there is told there, and to nobody else
  const d = await w.write({ ...JOBS, does: "Again." }, v.piece); await save(w, d, OWNER, { do: "edit", ...on, values: { step: "Gone" }, was: { step: "Made" } });
  assert.equal((await w.good(OWNER, { do: "history", ...d, ...on })).history[0].what[0].now, "Gone"); assert.equal((await w.good(OWNER, { do: "history", piece: v.piece, n, ...on })).history[0].did, "signed");
});
test("what a manifest may say of numbers and sign-offs", async () => {
  const w = await world(), { map } = await w.load(), says = async (change) => { const m = structuredClone(JOBS); change(m.adds[0], m); return ((await checkedNow(w.store, "trial", null, filesFor(m), map)).say ?? []).join(" "); };
  assert.equal(await says(() => {}), "");
  assert.match(await says((k) => { k.properties.number.numbered = { from: 0 }; }), /numbered is/); assert.match(await says((k) => { k.properties.price.numbered = { from: 1 }; }), /numbered is/); assert.match(await says((k) => { k.properties.number.numbered.before = "J1"; }), /doesn't end in a figure/); assert.match(await says((k) => { k.properties.what.numbered = { from: 1 }; }), /one number for each shop_job/);
  assert.match(await says((k) => { k.properties.approved_by = { type: "text", means: "who" }; }), /has a property called approved_by/); assert.match(await says((k) => { k.signs.approved.locks = ["cost"]; }), /locks is/); assert.match(await says((k) => { k.signs.approved.roles = ["sales"]; }), /sales may sign but may not open/); const open = (await checkedNow(w.store, "trial", null, filesFor((() => { const m = structuredClone(JOBS); delete m.adds[0].signs.approved.locks; return m; })()), (await w.load()).map)); assert.equal(open.manifest.adds[0].signs.approved.locks, false, "a sign-off closes nothing unless it says so"); assert.match(open.notes.join("\n"), /signs\.approved says no locks, so signing closes nothing/);
  assert.match(await says((k) => { k.signs.approved.by = "me"; }), /signs\.approved is/);
  assert.match(await says((k, m) => { m.changes = m.changes.filter((c) => c.kind !== "shop_job"); }), /there is nothing to sign/);
});

test("a check that got no answer is told to the owner's own screen, once it is past waiting for, and to nobody else", async () => {
  const w = await world(), v = await w.write(DELIVERIES), look = async (piece = "") => (await w.good(OWNER, { do: "look", piece })).missed ?? null, ago = (ms) => new Date(NOW.getTime() - ms).toISOString();
  assert.equal(await look(), null); await w.store.ask("trial", v.piece, v.n, ago(5000)); assert.equal(await look(), null, "it is still waited for");
  const turn = await w.store.ask("trial", v.piece, v.n, ago(9 * 60000)), got = await look(); assert.deepEqual(Object.keys(got).sort(), ["ago", "at", "name", "piece", "turn"]); assert.deepEqual([got.piece, got.name, got.turn, got.ago], [v.piece, DELIVERIES.name, turn, 9 * 60000]);
  assert.deepEqual(await look(v.piece), got); assert.deepEqual(await look("new"), got, "on any page of theirs");
  for (const who of [OFFICE, WAREHOUSE]) { const r = await w.ask(who, { do: "look", piece: v.piece }); assert.equal(r.status, 403); assert.doesNotMatch(JSON.stringify(r.body), /missed|Deliver/); }
  await w.store.report("trial", v.piece, v.n, turn, { ok: true, checks: [] }, null, NOW.toISOString()); assert.equal(await look(), null, "answered");
});
