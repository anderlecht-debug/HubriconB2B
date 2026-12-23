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
import { memoryBuilt } from "./store.js";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z");
const person = (role, name = role, id = role) => ({ seat: seatOf({ role, sees_costs: ["manager"].includes(role), sees_prices: ["manager", "sales", "office"].includes(role) }), me: { id, name } });
const OWNER = person("owner", "Marcus"), OFFICE = person("office", "Dana"), WAREHOUSE = person("warehouse", "Sam");
const shared = keptBy(), files = { stamp: async () => "1" }, read = async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup });
function world() {
  const store = memoryBuilt(), load = () => mapFor(shared, { store: files, clientId: "trial", now: NOW, read });
  const ask = (who, body, more = {}) => madeDoor({ built: { store, ...more }, clientId: "trial", ...who, at: NOW, load, body });
  const write = async (manifest, piece = null, extra = {}) => { const f = filesFor(manifest, extra), c = await checkedNow(store, "trial", piece, f, (await load()).map); assert.deepEqual(c.say ?? [], []); const r = await store.addVersion("trial", { piece, was: null, manifest: c.manifest, files: f, at: new Date(NOW.getTime() + 1).toISOString() }); return { piece: r.piece.id, n: r.version.n }; };
  /** As software_write does it: what was tried moves with a renamed choice. */
  const ai = async (manifest, piece) => { const f = filesFor(manifest), c = await checkedNow(store, "trial", piece, f, (await load()).map); assert.deepEqual(c.say ?? [], []); const tried = await store.tried("trial"), r = await store.addVersion("trial", { piece, manifest: c.manifest, files: f, at: NOW.toISOString(), moved: movedRows(tried, c.manifest).filter((e, i) => e !== tried[i]) }); return { piece: r.piece.id, n: r.version.n }; };
  const good = async (who, body) => { const r = await ask(who, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const on = async (manifest, piece, extra) => { const v = await write(manifest, piece, extra); await good(OWNER, { do: "on", ...v }); return v; };
  return { store, ask, write, ai, good, on, load };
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
  assert.match((await as([{ do: "edit", kind: "delivery", key: d.key, values: { customer: "x" }, was: { customer: null } }])).body.say, /can't change customer/);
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
  await w.good(OWNER, { do: "on", ...v, hide_money: ["warehouse", "owner", "nobody"] });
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
  assert.deepEqual((await w.good(OWNER, { do: "open", piece: v.piece })).said.priced, { n: 1, who: ["Office", "Warehouse"] });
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
