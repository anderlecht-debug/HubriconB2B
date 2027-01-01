// Software written for a list that is already on the map opens filled from it (lib/built/from_map.js, lib/built/fill.js). Every shop, sheet and name here is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { seatOf, veil } from "../access.js";
import { ontologyOf } from "../ontology.js";
import { readAnyFile } from "../owner_route.js";
import { ownFrom, sortPile } from "../pile.js";
import { keepLists } from "../pile_keep.js";
import { madeDoor, writeVersion } from "./door.js";
import { checkFiles } from "./check.js";
import { fillFromMap } from "./fill.js";
import { sheetOf } from "./from_map.js";

const DAY = "2026-06-10", NOW = new Date(`${DAY}T15:00:00.000Z`), ID = "trial", OWNER = { seat: seatOf({ role: "owner" }), me: { id: "owner", name: "Ines" } };
const KILN = "Kiln board,,,,,\nLoad,Customer,Due,Price,Shelves,Glazed\nL-1,Ash Mill,2026-06-02,120.50,3,Yes\nL-2,Bay Dairy,2026-06-12,80,1.125,No\nL-3,Cy Farms,2026-06-19,95,2,Yes\nL-4,Ash Mill,2026-06-22,410,7,No\n";
/** A shop that dropped these files: { [name]: text }, or [text, marks]. */
function dropped(files, before = {}) {
  const sheets = Object.entries(files).map(([name, x]) => ({ name, at: null, sheets: [{ name: "", text: [x].flat()[0], marks: [x].flat()[1] ?? {} }] })), { tables } = sortPile(sheets, { read: readAnyFile });
  const { setup } = keepLists(before, ownFrom(tables, { ont: ontologyOf({ setup: before }) }).kinds, { at: NOW.toISOString(), day: DAY }); return { setup, map: ontologyOf({ setup, today: DAY }), kinds: Object.keys(setup.kinds) };
}
const T = (means) => ({ type: "text", means }), LOAD = { id: "load", name: "Load", plural: "Loads", means: "one kiln load", key: "load", sheet: { load: "Load", who: "Customer", due: "Due", price: "Price", shelves: "Shelves" }, properties: { load: T("its number"), who: T("who it is for"), due: { type: "date", means: "the day it is due" }, price: { type: "number", unit: "$", means: "what it is sold for" }, shelves: { type: "number", unit: "shelves", means: "how many shelves it takes" } } };
const piece = (adds, more = {}) => ({ name: "Kiln", does: "Keeps the kiln.", adds, reads: {}, changes: adds.map((k) => ({ kind: k.id, may: ["add", "edit", "remove"], roles: ["warehouse"] })), open_to: ["warehouse"], ...more });
async function wrote(shop, manifest, { store = newStore(), pid = null, was = null, asked = [], fill = true } = {}) {
  const files = { "manifest.json": JSON.stringify(manifest), "index.html": "<main></main>", "app.js": "// nothing" }, c = checkFiles(files, { map: shop.map }); assert.deepEqual(c.say ?? [], []);
  const { piece: p, version } = await writeVersion(store, ID, { piece: pid, was, manifest: c.manifest, files, said: "", at: NOW.toISOString(), asked });
  const people = async () => [{ id: "w", name: "Ola", role: "warehouse", sees_costs: false, sees_prices: false }], load = async () => ({ map: shop.map, setup: shop.setup, as: (seat) => veil(shop.map, seat) });
  const ask = (who, body) => madeDoor({ built: { store }, clientId: ID, ...who, at: NOW, load, people, body: { piece: p.id, n: version.n, ...body } }), good = async (body, who = OWNER) => { const r = await ask(who, body); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 600)); return r.body; };
  const got = fill ? await fillFromMap({ built: { store }, clientId: ID, pid: p.id, map: shop.map, setup: shop.setup, me: OWNER.me, at: NOW }) : null;
  return { store, pid: p.id, n: version.n, got, ask, good, rows: async (who, kind = manifest.adds[0].id) => (await good({ do: "read", asks: { kind, limit: 500 } }, who)).read.rows, open: () => good({ do: "open", draft: true }) };
}

test("the lines are in the draft by themselves, as if the file had been chosen, and go on with it", async () => {
  const shop = dropped({ "Kiln board.csv": KILN }), w = await wrote(shop, piece([LOAD]));
  assert.deepEqual(w.got, { came: [{ name: "Kiln board.csv", many: "loads", added: 4, said: "Kiln board.csv: 4 loads added. It is in this draft only.", left: [] }], asks: [] });
  const rows = await w.rows(); assert.deepEqual(rows.map((r) => [r.load, r.who, r.due, r.price, r.shelves]).sort(), [["L-1", "Ash Mill", "2026-06-02", 120.5, 3], ["L-2", "Bay Dairy", "2026-06-12", 80, 1.125], ["L-3", "Cy Farms", "2026-06-19", 95, 2], ["L-4", "Ash Mill", "2026-06-22", 410, 7]]);
  const { sheet, came } = await w.open(); assert.deepEqual(sheet.kept.map((k) => [k.name, k.added, k.list, k.what, k.one]), [["Kiln board.csv", 4, shop.kinds[0], "loads", "load"]]); assert.deepEqual(came.sheets.map((s) => s.name), ["Kiln board.csv"], "and it is on the list at Turn it on");
  await w.good({ do: "on", keep: true }); assert.equal((await w.store.entries(ID, ["load"])).length, 4);
});

test("a newer version doesn't bring them twice, and one press takes them out for good", async () => {
  const shop = dropped({ "Kiln board.csv": KILN }), w = await wrote(shop, piece([LOAD])), two = await wrote(shop, piece([LOAD], { does: "Keeps the kiln, by day." }), { store: w.store, pid: w.pid, was: 1 });
  assert.deepEqual(two.got, { came: [], asks: [] }); assert.equal((await two.rows()).length, 4);
  const { sheet } = await two.open(); await two.good({ do: "sheet_out", save: sheet.kept[0].save }); assert.equal((await two.rows()).length, 0);
  const three = await wrote(shop, piece([LOAD]), { store: w.store, pid: w.pid, was: 2 }); assert.deepEqual(three.got, { came: [], asks: [] }); assert.equal((await three.rows()).length, 0);
  const [k] = (await three.open()).sheet.lists; assert.equal(k.before, true); assert.deepEqual(k.lists.map((l) => l.name), ["Kiln board.csv"], "it can still be asked for by hand");
});

test("the same file sent later changes the lines that changed and adds the new one", async () => {
  const shop = dropped({ "Kiln board.csv": KILN }), w = await wrote(shop, piece([LOAD])), later = `${KILN.replace("2026-06-12", "2026-06-15")}L-5,Bay Dairy,2026-07-01,60,1,No\n`, sheets = [{ name: "", text: later }];
  const { look } = await w.good({ do: "sheet", name: "Kiln board.csv", sheets }); assert.deepEqual([look.add.length, look.change.length, look.same, look.ask.length], [1, 1, 3, 0]);
  await w.good({ do: "sheet_keep", name: "Kiln board.csv", sheets, seal: look.seal }); const rows = await w.rows(); assert.equal(rows.length, 5); assert.equal(rows.find((r) => r.load === "L-2").due, "2026-06-15");
});

test("a struck line stays out and is said, as it is when the file is chosen", async () => {
  const shop = dropped({ "Kiln board.csv": [KILN, { struck: [4] }] }), w = await wrote(shop, piece([LOAD]));
  assert.equal(w.got.came[0].added, 3); assert.deepEqual(w.got.came[0].left, ["1 load hidden or struck through in your spreadsheet: line 4."]); assert.deepEqual((await w.open()).sheet.kept[0].left, w.got.came[0].left);
});

const BOATS = { "North slips.csv": "Slip,Boat,Hauled\nN-1,Petrel,2026-04-02\nN-2,Osprey,2026-04-04\nN-3,Tern,2026-04-09\n", "South docks.csv": "Slip,Boat,Hauled,Cradle\nS-1,Heron,2026-04-03,C4\nS-2,Egret,2026-04-08,C1\nS-3,Gull,2026-04-11,C2\n" }, SLIP = { id: "slip_out", name: "Slip", plural: "Slips", means: "one slip", key: "slip", sheet: { slip: "Slip", boat: "Boat", hauled: "Hauled" }, properties: { slip: T("its number"), boat: T("the boat"), hauled: { type: "date", means: "the day it was hauled" } } };
test("two lists that fit the same are asked about, and the one the request was for is not", async () => {
  const shop = dropped(BOATS); assert.equal(shop.kinds.length, 2);
  const w = await wrote(shop, piece([SLIP])); assert.deepEqual(w.got.came, []); assert.deepEqual(w.got.asks.map((a) => [a.many, a.lists.map((l) => l.name).sort()]), [["slips", ["North slips.csv", "South docks.csv"]]]); assert.equal((await w.rows()).length, 0);
  const [k] = (await w.open()).sheet.lists, pick = k.lists.find((l) => l.name === "South docks.csv"), { look } = await w.good({ do: "sheet", list: pick.list, kind: k.kind }); await w.good({ do: "sheet_keep", list: pick.list, kind: k.kind, seal: look.seal }); assert.deepEqual((await w.rows()).map((r) => r.boat).sort(), ["Egret", "Gull", "Heron"]);
  const south = shop.kinds.find((id) => shop.setup.pile[id].files[0] === "South docks.csv"), about = { ...shop, setup: { ...shop.setup, gaps: [{ id: "g1", words: "Slips are tracked by hand", of: `hand:${south}` }] } };
  const mine = await wrote(about, piece([SLIP]), { asked: [{ text: "Slips are tracked by hand", from: "build", at: NOW.toISOString(), request: "g1" }] }); assert.deepEqual(mine.got.came.map((c) => c.name), ["South docks.csv"]);
});

test("a list that software which is on keeps is not copied into another, and one that fits nothing is left alone", async () => {
  const shop = dropped({ "Kiln board.csv": KILN }), one = await wrote(shop, piece([LOAD])); await one.good({ do: "on", keep: true });
  const two = await wrote(shop, piece([{ ...LOAD, id: "firing", name: "Firing", plural: "Firings" }], { name: "Firings" }), { store: one.store }); assert.deepEqual(two.got, { came: [], asks: [] });
  const none = await wrote(shop, piece([SLIP])); assert.deepEqual(none.got, { came: [], asks: [] });
});

test("nobody sees through it what their role hides: no price reaches the warehouse, in the draft or once it is on, and a list is the owner's alone to bring in", async () => {
  // the piece calls the price a plain number, as one that was not thought about would
  const plain = { ...LOAD, properties: { ...LOAD.properties, price: { type: "number", unit: "each", means: "a figure" } } }, shop = dropped({ "Kiln board.csv": KILN }), w = await wrote(shop, piece([plain])), FLOOR = { seat: seatOf({ role: "warehouse", sees_costs: false, sees_prices: false }), me: { id: "w", name: "Ola" } };
  const figures = (x) => /120\.5|\b410\b|\b95\b/.test(JSON.stringify(x));
  // before it is on: as the warehouse would see it, by the owner's own press
  const asThem = await w.ask(OWNER, { do: "read", as: "warehouse", asks: { kind: "load", limit: 50 } }); assert.equal(figures(asThem.body), false);
  await w.good({ do: "on", keep: true, plain: [] }); const { people = [] } = (await w.good({ do: "open" })).said.shut ?? {}; if (people.length) await w.good({ do: "let", people: people.map((x) => ({ id: x.id, of: x.of })) });
  const seen = await w.good({ do: "read", asks: { kind: "load", limit: 50 } }, FLOOR); assert.equal(seen.read.rows.length, 4); assert.equal(figures(seen), false); assert.match(JSON.stringify(seen), /Ash Mill/); assert.equal(figures(await w.good({ do: "open" }, FLOOR)), false);
  const one = await w.good({ do: "one", kind: "load", key: seen.read.rows[0].key }, FLOOR); assert.equal(one.one.name, seen.read.rows[0].load); assert.equal(figures(one), false, "nor in the box of one thing");
  assert.ok(figures(await w.good({ do: "read", asks: { kind: "load", limit: 50 } })), "the owner sees them");
  for (const body of [{ do: "sheet" }, { do: "sheet_keep", seal: "x" }]) { const r = await w.ask(FLOOR, { ...body, list: shop.kinds[0], kind: "load" }); assert.equal(r.status, 404); assert.equal(figures(r.body), false); }
});

test("a figure is written so it reads one way, and each line stands where the file has it", () => {
  const shop = dropped({ "Kiln board.csv": KILN }), s = sheetOf(shop.setup, shop.map, shop.kinds[0]), lines = s.sheets[0].text.split("\n");
  assert.deepEqual(s.headings, ["Load", "Customer", "Due", "Price", "Shelves", "Glazed"]); assert.match(lines[3], /"L-2".*"\$80","1\.1250","No"/); assert.equal(s.lines, 4);
});
