import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { SlidingWindow } from "../ratelimit.js";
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
  const good = async (who, body) => { const r = await ask(who, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const on = async (manifest, piece, extra) => { const v = await write(manifest, piece, extra); await good(OWNER, { do: "on", ...v }); return v; };
  return { store, ask, write, good, on, load };
}
const CUSTOMER = "Northgate Fabrication";

test("a draft is tried and nothing of it is kept; on, it is", async () => {
  const w = await world(), v = await w.write(DELIVERIES), add = [{ do: "add", kind: "delivery", values: { customer: CUSTOMER.toLowerCase(), step: "planned", on_day: "+1" } }];
  const tried = await w.good(OWNER, { do: "save", ...v, ops: add });
  assert.equal(tried.saved.rows[0].customer, CUSTOMER);
  assert.equal(tried.saved.rows[0].on_day, "2026-06-06");
  assert.equal(tried.saved.rows[0].delivery, "Delivery 1");
  assert.equal((await w.good(OWNER, { do: "read", ...v, asks: { kind: "delivery" }, trial: [add] })).read.total, 1);
  assert.equal((await w.good(OWNER, { do: "read", ...v, asks: { kind: "delivery" } })).read.total, 0);
  assert.equal((await w.ask(OFFICE, { do: "open", piece: v.piece })).status, 404);
  assert.equal((await w.ask(OFFICE, { do: "read", ...v, asks: { kind: "delivery" } })).status, 404);
  assert.equal((await w.ask(OFFICE, { do: "on", ...v })).status, 403);
  await w.good(OWNER, { do: "on", ...v });
  await w.good(OFFICE, { do: "save", ...v, ops: add });
  assert.equal((await w.good(WAREHOUSE, { do: "read", ...v, asks: { kind: "delivery" } })).read.rows[0].by, "Dana");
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
  await w.good(OFFICE, { do: "save", ...two, ops: [{ do: "add", kind: "rental", values: { rental: "Typed", fee: 40 } }] });
  const rows = (await w.good(WAREHOUSE, { do: "read", ...two, asks: { kind: "rental" } })).read.rows;
  assert.deepEqual(rows.map((r) => [r.rental, r.fee]), [["Copied", null], ["Typed", 40]]);
});
