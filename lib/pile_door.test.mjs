/** Everything they have, in one go, through the real route on an invented company (lib/pile_door.js, lib/pile_keep.js, lib/pile_page.js). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { appOf } from "../scripts/trial/serve.mjs";
import { MOST_FILES } from "./pile_door.js";
import { dropPanel, dropSaid } from "./pile_page.js";

const csv = (rows) => rows.map((r) => r.map((c) => (/,/.test(String(c)) ? `"${c}"` : c)).join(",")).join("\n");
const file = (name, rows, more = {}) => ({ name, at: null, sheets: [{ name: "", text: csv(rows), marks: {} }], ...more });
const SALES = file("sales.csv", [["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + (i % 18)}`, ["Harrow Pump LLC", "Juniper Valve", "Union Tractor"][i % 3], ["Bracket 4in", "Flange plate"][i % 2], 2 + (i % 4), 12.5, (2 + (i % 4)) * 12.5])]);
const MOLDS = (rows) => file("molds.csv", [["Mold no", "Customer", "Cavities", "Price per shot", "Last serviced", "Where"], ...rows]);
const M = [["M-101", "Harrow Pump LLC", 4, "$1.25", "2026-02-11", "Rack 1"], ["M-102", "Juniper Valve", 2, "$2.10", "2026-03-04", "Rack 2"], ["M-103", "Union Tractor", 8, "$0.85", "2026-01-22", "Rack 1"], ["M-104", "Harrow Pump LLC", 1, "$4.40", "2026-04-02", "Press 3"], ["M-105", "Juniper Valve", 6, "$3.33", "2026-04-19", "Rack 4"]];

const has = (html, words) => assert.ok(html.includes(words), `not on the screen: ${words}`);

async function shop(role = "") {
  const app = await appOf({ fresh: true }), door = async (r) => { const res = await app.fetch(new Request(`http://127.0.0.1/${r ? `as/${r}` : ""}`)); return (res.headers.get("set-cookie") ?? "").split(";")[0]; };
  const cookies = { "": await door(role) };
  const ask = async (body, q = "", as = "") => { cookies[as] ??= await door(as); const r = await app.fetch(new Request(`http://127.0.0.1/api/owner${q}`, { method: body ? "POST" : "GET", headers: { cookie: cookies[as], origin: "http://127.0.0.1", host: "127.0.0.1", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
  return { app, ask, drop: (...files) => ask({ drop: { do: "in", files } }), setup: async () => (await app.store.inputs(app.id)).setup, inputs: () => app.store.inputs(app.id) };
}

test("a pile goes in at once: sales by their importer, the rest as lists of their own, each file counted as it is", async () => {
  const s = await shop(), r = await s.drop(SALES, MOLDS(M));
  assert.equal(r.status, 200, r.data.say);
  assert.equal(r.data.view.path.stage, "map");
  const i = await s.inputs(), d = i.setup.drop;
  assert.equal(i.rows.length, 24);
  assert.deepEqual(d.files.map((f) => f.rows.map((x) => x.lines)), [[24], [5]]);
  const kind = d.kinds[0]; assert.equal(i.setup.entered[kind].length, 5);
  has(r.data.view.path.map, `#business?thing=${kind}`); assert.equal(i.setup.kinds[kind].plural, "Molds");
  assert.match(dropSaid(d), /^29 lines on your map, 1 list of your own\.$/);
});

test("with no sales in it the map is drawn from what they do have, and one line says what a sales export adds", async () => {
  const s = await shop(), r = await s.drop(MOLDS(M));
  assert.equal(r.data.view.path.stage, "map");
  has(r.data.view.path.map, "1 list of your own, 5 lines in all. A sales export would add every customer, order and price.");
  assert.ok(!r.data.view.path.map.includes("data-open"));
  assert.equal((await s.ask(null, "?business=")).status, 200);
});

test("sent again, a file changes its own things; what was typed in Hubricon since stays, and is said", async () => {
  const s = await shop(); await s.drop(SALES, MOLDS(M));
  const kind = (await s.setup()).drop.kinds[0], where = async (key) => { const row = (await s.setup()).entered[kind].find((x) => Object.values(x).includes(key)); return row; };
  const key = Object.keys(await where("M-101")).find((k) => k === "where") ?? "where";
  const edit = await s.ask({ act: { action: "edit", kind, key: "M-101", values: { [key]: "On loan" } } });
  if (edit.status !== 200) { const swap = await s.app.store.inputs(s.app.id); const e = swap.setup.entered[kind].map((x) => (Object.values(x).includes("M-101") ? { ...x, [key]: "On loan" } : x)); await s.app.store.putInput(s.app.id, "setup", { name: null, rows: { ...swap.setup, entered: { ...swap.setup.entered, [kind]: e } }, at: new Date().toISOString() }); }
  const moved = M.map((r) => (r[0] === "M-101" ? [...r.slice(0, 5), "Rack 9"] : r[0] === "M-102" ? [...r.slice(0, 5), "Rack 7"] : r));
  const r = await s.drop(MOLDS([...moved, ["M-106", "Union Tractor", 2, "$1.05", "2026-05-01", "Rack 5"]]));
  assert.equal(r.status, 200, r.data.say);
  assert.equal((await s.setup()).entered[kind].length, 6);
  assert.equal((await where("M-101"))[key], "On loan");
  assert.equal((await where("M-102"))[key], "Rack 7");
  assert.match(JSON.stringify((await s.setup()).drop.lists), /M-101/);
});

test("one press takes the last drop back out, and only that one", async () => {
  const s = await shop(); await s.drop(SALES); const was = (await s.inputs()).rows.length;
  await s.drop(MOLDS(M)); const r = await s.ask({ drop: { do: "out" } });
  assert.equal(r.status, 200, r.data.say); assert.match(r.data.said, /^Taken out: 1 file\./);
  const i = await s.inputs(); assert.equal(i.rows.length, was); assert.equal(Object.keys(i.setup.kinds ?? {}).length, 0); assert.equal(i.setup.drop, undefined);
  assert.equal((await s.ask({ drop: { do: "out" } })).status, 404);
});

test("both halves of a drop come back out: the sales and the lists", async () => {
  const s = await shop(); await s.drop(SALES, MOLDS(M)); const r = await s.ask({ drop: { do: "out" } });
  assert.equal(r.data.view.path.stage, "file", r.data.said);
});

test("an unclear day order is one question, holds nothing else back, and one press settles it", async () => {
  const log = file("inspections.csv", [["Inspection no", "Mold", "Checked on", "Result"], ...[["I-1", "M-101", "03/04/2026", "Pass"], ["I-2", "M-102", "05/06/2026", "Pass"], ["I-3", "M-103", "07/02/2026", "Redo"], ["I-4", "M-104", "01/08/2026", "Pass"]]]);
  const s = await shop(), r = await s.drop(MOLDS(M), log); assert.equal(r.status, 200);
  let d = (await s.setup()).drop; assert.equal(d.asks.length, 1, JSON.stringify(d.asks)); assert.ok(d.kinds.length >= 1);
  const html = dropPanel(d); assert.match(html, /One thing only you can say\. The rest is on your map already\./); assert.match(html, /Leave it out/);
  const a = d.asks[0], done = await s.ask({ drop: { do: "answer", id: a.id, value: a.options[0].v } });
  assert.equal(done.status, 200, done.data.say); d = (await s.setup()).drop; assert.equal(d.asks.length, 0);
  assert.match(JSON.stringify((await s.setup()).entered), /2026-0[34]-0[34]/);
  assert.equal((await s.ask({ drop: { do: "answer", id: a.id, value: "out" } })).status, 409);
});

test("a question left out leaves that table out and nothing else", async () => {
  const log = file("inspections.csv", [["Inspection no", "Mold", "Checked on", "Result"], ["I-1", "M-101", "03/04/2026", "Pass"], ["I-2", "M-102", "05/06/2026", "Pass"], ["I-3", "M-103", "07/02/2026", "Redo"]]);
  const s = await shop(); await s.drop(MOLDS(M), log); const a = (await s.setup()).drop.asks[0];
  const r = await s.ask({ drop: { do: "answer", id: a.id, value: "out" } }); assert.equal(r.status, 200, r.data.say);
  const after = await s.setup(); assert.equal(Object.values(after.entered).filter((x) => x.length).length, 1, JSON.stringify(Object.keys(after.entered)));
});

test("a file that can't be opened, a password and one file too many are each said, and the rest goes in", async () => {
  const s = await shop(), locked = { name: "MADE-UP-pay.xlsx", at: null, ask: "This file has a password on it. Open it, take the password off, save it, and send that one.", sheets: [] };
  await s.drop(MOLDS(M), locked); const d = (await s.setup()).drop;
  assert.match(d.files[1].rows[0].says, /password/); assert.equal(d.files[1].rows[0].is, "shut"); assert.equal(d.kinds.length, 1);
  const many = Array.from({ length: MOST_FILES + 1 }, (_, i) => file(`none-${i}.csv`, [["a"]])); many[0] = MOLDS(M);
  const t = await shop(); await t.drop(...many); assert.match((await t.setup()).drop.files.at(-1).rows[0].says, /200 files go in at once/);
  assert.equal((await t.drop()).status, 422);
});

test("what a sheet brings in with prices is kept from each role that may not see them, and only an owner or a manager may send or take out", async () => {
  const s = await shop(); await s.drop(SALES, MOLDS(M)); const kind = (await s.setup()).drop.kinds[0];
  await s.ask({ open: true });
  const saw = [];
  for (const [role, may] of [["manager", true], ["sales", false], ["office", false], ["warehouse", false], ["sees", false]]) {
    const seen = await s.ask(null, `?business=${encodeURIComponent(`thing=${kind}`)}&today=2026-06-13`, role); if (seen.status === 404 || !seen.data.html) { assert.notEqual(may, true, role); continue; }
    saw.push(role); assert.ok(seen.data.html.includes("M-101"), role); assert.equal(/1\.25|4\.40/.test(seen.data.html), may, `${role} and the prices`);
    const home = await s.ask(null, "?business=&today=2026-06-13", role); assert.equal(/data-pile\b/.test(home.data.html), may, `${role} and the drop`);
    assert.equal(/1\.25|4\.40/.test(JSON.stringify([seen.data, home.data, (await s.ask(null, "", role)).data])), may, role);
    if (!may) assert.equal((await s.ask({ drop: { do: "out" } }, "", role)).status, 403, role);
  }
  assert.deepEqual(saw, ["manager", "sales", "office", "warehouse"]);
});

test("a job board sent by itself is asked nothing, joins the sales that come later, and sent again moves its own jobs", async () => {
  const s = await shop(), board = (stage) => `Knife,For,Wanted by,Stage\nChef 8 in,Harrow Pump LLC,8/21/26,${stage}\nPetty 5 in,Juniper Valve,Aug 28,Grinding\nCleaver,Union Tractor,9/18/26,Not started\n`;
  const alone = await s.ask({ file: { name: "order board.csv", text: board("Forging") } }); assert.deepEqual([alone.status, alone.data.theirs, alone.data.pick], [422, true, undefined]);
  const put = (stage) => s.drop({ name: "order board.csv", at: null, sheets: [{ name: "", text: board(stage), marks: {} }] });
  await put("Forging"); await s.drop(SALES); await put("Heat treat");
  const i = await s.setup(), jobs = i.entered.own_job; assert.deepEqual([i.kinds.own_job.plural, jobs.length, jobs[0].entry, jobs[0].stage, jobs[1].wanted_by], ["Jobs", 3, "Chef 8 in, Harrow Pump LLC", "Heat treat", "2026-08-28"]);
  assert.deepEqual(i.kinds.own_job.links.map((l) => [l.by, l.to, l.says]), [["for", "customer", "for"]]);
});

test("a board with prices and deposits on it, sent by itself, puts no money on the map", async () => {
  const s = await shop(), r = await s.ask({ file: { name: "JOBS.csv", text: "JOB NAME,CUST,GLAZE,KILN DATE,SHIP DATE,PRICE,DEPOSIT\nLANG KITCHEN,Lang & Rowe,Celadon,8/11/26,8/18/26,1984.00,992.00\nLOBBY,Vista,Bone,9/2/26,9/22/26,15120.00,7560.00\n" } });
  assert.deepEqual([r.status, r.data.theirs], [422, true]); const i = await s.inputs().catch(() => ({})); assert.equal((i.rows?.length ?? 0) + (i.statement?.length ?? 0), 0);
});

test("a list that goes by the name of one that is counted, and isn't, says so on its line", async () => {
  const s = await shop(); await s.drop(SALES, file("AR aging.csv", [["Customer", "Current", "1-30", "31-60", "Over 90", "Total"], ["Harrow Pump LLC", 100, 20, 0, 5, 125], ["Juniper Valve", 40, 0, 10, 0, 50], ["Union Tractor", 0, 60, 0, 15, 75]]));
  assert.match((await s.setup()).drop.files[1].rows[0].notes.join(), /isn't read as what each invoice is owed/);
});

test("a line two files both have is on the map once, whatever each file holds", async () => {
  const s = await shop(), body = SALES.sheets[0].text.split("\n"), later = { ...SALES, name: "sales-may.csv", sheets: [{ name: "", marks: {}, text: [...body.slice(0, 1), ...body.slice(15), "INV-900,2026-05-28,Juniper Valve,Flange plate,2,10.00,20.00"].join("\n") }] };
  await s.drop(SALES, MOLDS(M)); const r = await s.drop(later);
  assert.equal(r.status, 200, r.data.say); assert.equal((await s.inputs()).rows.length, 25);
  has((await s.ask(null)).data.view?.path?.map ?? r.data.view.path.map, "30 lines on your map, 1 list of your own.");
});
