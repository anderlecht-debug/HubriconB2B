// Two servers over one store, and a version turned on, put back or written while somebody is saving. One of the two is held at each point where it reads or
// writes, one after another, while the other does the whole of its own: nothing entered may end at a step the version that is on doesn't have, and
// whoever was told a thing is kept finds it kept.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { another, newStore } from "../../scripts/trial/built_stores.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, madeDoor, writeVersion } from "./door.js";
import { keptBy, mapFor } from "./kept.js";
import { filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), shared = keptBy();
const load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) });
const OWNER = { seat: seatOf({ role: "owner" }), me: { id: "owner", name: "Marcus" } }, OFFICE = { seat: seatOf({ role: "office", sees_prices: true }), me: { id: "office", name: "Dana" } };
const text = (means, more = {}) => ({ type: "text", means, ...more });
const TICKETS = (choices, renamed = null, more = {}) => ({ name: "Tickets", does: "Holds the tickets.", adds: [{ id: "ticket", name: "Ticket", plural: "Tickets", means: "one job", key: "ticket", sheet: { ticket: "Name", step: "Step" }, properties: { ticket: text("its name"), step: text("where it stands", { choices, ...(renamed ? { renamed } : {}) }) } }], changes: [{ kind: "ticket", may: ["add", "edit", "remove"], roles: ["office"] }], open_to: ["office"], ...more });
const ONE = TICKETS(["Open", "Done"]), TWO = TICKETS(["Started", "Done"], { Open: "Started" });
const add = (ticket, step) => ({ do: "add", kind: "ticket", values: { ticket, step } });
const door = (store) => (who, body) => madeDoor({ built: { store }, clientId: "trial", ...who, at: NOW, load, people: async () => [{ id: "office", name: "Dana", role: "office", sees_costs: false, sees_prices: true }], body });
const good = async (r) => { const x = await r; assert.equal(x.status, 200, JSON.stringify(x.body)); return x.body; };
const write = async (store, manifest, piece = null) => { const f = filesFor(manifest), c = await checkedNow(store, "trial", piece, f, (await load()).map); assert.deepEqual(c.say ?? [], []); const was = piece ? (await store.piece("trial", piece)).latest : null; const r = await writeVersion(store, "trial", { piece, was, manifest: c.manifest, files: f, said: "", at: NOW.toISOString() }); return { piece: r.piece.id, n: r.version.n }; };

/** The same store, held just before its nth call until `then` has run. */
const heldAt = (store, nth, then) => { let i = 0; const held = { ran: false, points: () => i }; for (const [k, fn] of Object.entries(store)) held[k] = typeof fn !== "function" ? fn : async (...a) => { i += 1; if (i === nth) { held.ran = true; await then(); } return fn(...a); }; return held; };
/** Every point the slow one passes, a fresh business for each. setup -> what the two need; after: what must hold whoever came first. */
async function everyPoint(setup, slow, fast, after) {
  for (let nth = 1; ; nth += 1) {
    const store = newStore(), other = await another(store), s = await setup(store); let quick;
    const held = heldAt(other, nth, async () => { quick = await fast(door(store), s, store); }), slowly = await slow(door(held), s, held);
    if (!held.ran) { assert.ok(nth > 4, `only ${nth - 1} points`); return nth - 1; }
    const on = await store.piece("trial", s.piece), m = on.on ? (await store.version("trial", s.piece, on.on)).manifest : null, rows = await store.entries("trial", ["ticket"]);
    if (m) for (const e of rows) assert.ok(m.adds[0].properties.step.choices.includes(e.row.step), `held at ${nth}: ${e.name} is at ${e.row.step}, and version ${on.on} has ${m.adds[0].properties.step.choices.join(", ")}`);
    await after({ s, on, m, rows, slow: slowly, fast: quick, store, at: `held at ${nth}` });
  }
}
const kept = (r, rows, name, at) => { assert.equal(rows.some((e) => e.name === name), r.status === 200, `${at}: told ${r.status} ${JSON.stringify(r.body)}`); if (r.status !== 200) { assert.equal(r.status, 409, at); assert.match(r.body.say, /Another version of this was turned on while you had it open, so nothing was kept|Somebody else changed that/, at); } };
const oneOn = async (store) => { const v = await write(store, ONE), d = door(store); await good(d(OWNER, { do: "on", ...v })); await good(d(OFFICE, { do: "save", ...v, ops: [add("T1", "Open"), add("T2", "Done")] })); return v; };
const twoWaits = async (store) => { const v = await oneOn(store); return { ...v, two: await write(store, TWO, v.piece) }; };
const twoOn = async (store) => { const v = await twoWaits(store); await good(door(store)(OWNER, { do: "on", ...v.two })); return v; };

test("somebody saves while the owner turns a version on that gives a step another name: whichever is held, and wherever", async () => {
  const save = (d, s) => d(OFFICE, { do: "save", piece: s.piece, n: s.n, ops: [add("New", "Open")] }), on = (d, s) => d(OWNER, { do: "on", ...s.two });
  const ok = ({ slow, fast, rows, on: p, at }, person, turn) => { assert.equal(turn.status, 200, `${at}: ${JSON.stringify(turn.body)}`); assert.equal(p.on, 2); kept(person, rows, "New", at); };
  await everyPoint(twoWaits, save, on, (x) => ok(x, x.slow, x.fast)); await everyPoint(twoWaits, on, save, (x) => { ok(x, x.fast, x.slow); });
});
test("somebody saves while the version before is put back, or while it is taken out", async () => {
  const save = (d, s) => d(OFFICE, { do: "save", ...s.two, ops: [add("New", "Started")] }), back = (d, s) => d(OWNER, { do: "back", piece: s.piece }), out = (d, s) => d(OWNER, { do: "out", piece: s.piece });
  const ok = ({ rows, on: p, at }, person, turn) => { assert.equal(turn.status, 200, `${at}: ${JSON.stringify(turn.body)}`); assert.equal(p.on, 1); kept(person, rows, "New", at); };
  await everyPoint(twoOn, save, back, (x) => ok(x, x.slow, x.fast)); await everyPoint(twoOn, back, save, (x) => ok(x, x.fast, x.slow));
  await everyPoint(twoOn, save, out, (x) => { assert.equal(x.on.on, null); assert.equal(x.rows.some((e) => e.name === "New"), x.slow.status === 200, x.at); assert.ok([200, 404].includes(x.slow.status), x.at); });
});
test("a save taken back while a version is turned on: what it puts back is at a step that is there", async () => {
  const setup = async (store) => { const v = await twoWaits(store), d = door(store), [t] = (await good(d(OFFICE, { do: "read", piece: v.piece, n: v.n, asks: { kind: "ticket" } }))).read.rows; return { ...v, save: (await good(d(OFFICE, { do: "save", piece: v.piece, n: v.n, ops: [{ do: "edit", kind: "ticket", key: t.key, values: { step: "Done" }, was: { step: "Open" } }] }))).save }; };
  const undo = (d, s) => d(OFFICE, { do: "undo", piece: s.piece, n: s.n, save: s.save }), on = (d, s) => d(OWNER, { do: "on", ...s.two });
  for (const [a, b] of [[undo, on], [on, undo]]) await everyPoint(setup, a, b, ({ slow, fast, rows, at }) => { const u = a === undo ? slow : fast; assert.equal((a === undo ? fast : slow).status, 200, at); assert.equal(rows.find((e) => e.name === "T1").row.step, u.status === 200 ? "Started" : "Done", at); });
});
test("a sheet kept while a version is turned on goes in whole and at the new step, or not at all", async () => {
  const sheet = { name: "jobs.csv", sheets: [{ name: "", text: ["Name,Step", ...Array.from({ length: 30 }, (_, i) => `S${i},Open`)].join("\n") }] };
  const setup = async (store) => { const v = await twoWaits(store); return { ...v, seal: (await good(door(store)(OFFICE, { do: "sheet", piece: v.piece, n: v.n, ...sheet }))).look.seal }; };
  const keep = (d, s) => d(OFFICE, { do: "sheet_keep", piece: s.piece, n: s.n, ...sheet, seal: s.seal }), on = (d, s) => d(OWNER, { do: "on", ...s.two });
  for (const [a, b] of [[keep, on], [on, keep]]) await everyPoint(setup, a, b, ({ slow, fast, rows, at }) => { const k = a === keep ? slow : fast; assert.equal((a === keep ? fast : slow).status, 200, at); assert.equal(rows.filter((e) => /^S\d/.test(e.name)).length, k.status === 200 ? 30 : 0, at); });
});
test("what the owner enters in a draft while their Claude writes the next version moves with it, or is refused", async () => {
  const THREE = TICKETS(["Under way", "Done"], { Open: "Under way", Started: "Under way" }), setup = twoWaits;
  const save = (d, s) => d(OWNER, { do: "save", ...s.two, ops: [add("Tried", "Started")] }), next = (_, s, store) => write(store, THREE, s.piece);
  for (const [a, b] of [[save, next], [next, save]]) await everyPoint(setup, a, b, async ({ slow, fast, store, at }) => {
    const r = a === save ? slow : fast, tried = (await store.tried("trial")).filter((e) => e.name === "Tried"); assert.equal(tried.length, r.status === 200 ? 1 : 0, at); for (const e of tried) assert.equal(e.row.step, "Under way", at);
    if (r.status !== 200) assert.match(r.body.say, /There is a newer version/, at);
  });
});
test("on a piece somebody is saving in without a stop, the owner's press still goes through", async () => {
  const store = newStore(), v = await twoWaits(store); let n = 0;
  const busy = heldAt(store, -1), d = door(store); for (const k of ["entries", "numbers"]) { const fn = busy[k]; busy[k] = async (...a) => { if (n < 5) { n += 1; await good(d(OFFICE, { do: "save", piece: v.piece, n: v.n, ops: [add(`Busy ${n}`, "Open")] })); } return fn(...a); }; }
  await good(door(busy)(OWNER, { do: "on", ...v.two })); assert.equal(n, 5); assert.deepEqual([...new Set((await store.entries("trial", ["ticket"])).map((e) => e.row.step))].sort(), ["Done", "Started"]);
});
test("what is taken back under a later version is put back in that version's words, or said to have no place there", async () => {
  const store = newStore(), v = await twoWaits(store), d = door(store), sheet = { name: "jobs.csv", sheets: [{ name: "", text: "Name,Step\nT1,Done" }] }, look = (await good(d(OFFICE, { do: "sheet", piece: v.piece, n: v.n, ...sheet }))).look;
  const s = await good(d(OFFICE, { do: "sheet_keep", piece: v.piece, n: v.n, ...sheet, change: true, seal: look.seal })), t1 = async () => (await store.entries("trial", ["ticket"])).find((e) => e.name === "T1").row.step; assert.equal(await t1(), "Done"); await good(d(OWNER, { do: "on", ...v.two }));
  await good(d(OFFICE, { do: "sheet_out", ...v.two, save: s.save })); assert.equal(await t1(), "Started"); const [last] = await store.saves("trial", v.piece); assert.equal(last.changes[0].after.row.step, "Started", "and the history says what it says");
  // a step that is gone, and was never given another name
  const [t] = (await good(d(OFFICE, { do: "read", ...v.two, asks: { kind: "ticket" } }))).read.rows.filter((r) => r.ticket === "T1"), e = await good(d(OFFICE, { do: "save", ...v.two, ops: [{ do: "edit", kind: "ticket", key: t.key, values: { step: "Done" }, was: { step: "Started" } }] })), three = await write(store, TICKETS(["Asked for", "Done"]), v.piece); await good(d(OWNER, { do: "on", ...three }));
  const r = await d(OFFICE, { do: "undo", ...three, save: e.save }); assert.equal(r.status, 422); assert.equal(r.body.say, "T1 said \"Started\" before, and the version that is on now has no such choice. Nothing was put back. Change it by hand."); assert.equal(await t1(), "Done");
  const late = await d(OFFICE, { do: "save", ...v.two, ops: [add("Late", "Started")] }); assert.deepEqual([late.status, late.body.code, late.body.say], [409, "newer", "Another version of this was turned on while you had it open, so nothing was kept. Open it again to go on."]);
  assert.equal((await d({ seat: seatOf({ role: "warehouse" }), me: { id: "w", name: "Sam" } }, { do: "save", ...v.two, ops: [] })).status, 404, "somebody it isn't open to hears nothing of versions");
});
