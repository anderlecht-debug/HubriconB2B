/**
 * Files taken back out, and put back (lib/files_out.js, lib/files_sent.js), over the real route on an invented shop: whose they are to take out, what is
 * kept, who did it, and that built software stays in Hubris meanwhile. As a mouse-only walk found it on 2026-12-30.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { appOf } from "../scripts/trial/serve.mjs";
import { MOST_KEPT, MOST_OUT, keepOut } from "./files_out.js";
import { filesIn, mayTakeOut } from "./files_sent.js";
import { ontologyOf } from "./ontology.js";
import { readSheet } from "./own_sheet.js";
import { outAsk } from "./pile_page.js";

const csv = (rows) => rows.map((r) => r.join(",")).join("\n");
const file = (name, rows) => ({ name, at: null, sheets: [{ name: "", text: csv(rows), marks: {} }] });
const HEAD = ["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"];
const line = (n, day, who = "Harrow Pump LLC") => [`INV-${n}`, day, who, "Impeller", 2, 40, 80];
const SALES = file("sales.csv", [HEAD, ...Array.from({ length: 24 }, (_, i) => line(100 + i, `2026-0${1 + (i % 5)}-${10 + i % 18}`, ["Harrow Pump LLC", "Juniper Valve", "Union Tractor"][i % 3]))]);
const MOLDS = file("molds.csv", [["Mold no", "Customer", "Cavities", "Where"], ["M-101", "Harrow Pump LLC", 4, "Rack 1"], ["M-102", "Juniper Valve", 2, "Rack 2"], ["M-103", "Union Tractor", 8, "Rack 1"]]);

async function shop() {
  const app = await appOf({ fresh: true }), cookies = {};
  const door = async (as) => (cookies[as] ??= (await app.fetch(new Request(`http://127.0.0.1/${as ? `as/${as}` : ""}`))).headers.get("set-cookie").split(";")[0]);
  const ask = async (body, { as = "", q = "" } = {}) => { const r = await app.fetch(new Request(`http://127.0.0.1/api/owner${q}`, { method: body ? "POST" : "GET", headers: { cookie: await door(as), origin: "http://127.0.0.1", host: "127.0.0.1", "content-type": "application/json", "sec-fetch-site": "same-origin" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
  const inputs = () => app.store.inputs(app.id);
  return { app, ask, inputs, drop: (files, as) => ask({ drop: { do: "in", files } }, { as }), out: (as) => ask({ drop: { do: "out" } }, { as }), back: (at, as) => ask({ drop: { do: "back", at } }, { as }) };
}
// what the business holds, apart from what is written down about it
const held = ({ rows, setup }) => { const { files_out: _o, ...rest } = setup; return JSON.parse(JSON.stringify({ rows, setup: rest })); };

test("a manager can't take out what the owner sent, in a pile or alone, and nothing leaves", async () => {
  const s = await shop(); await s.drop([SALES, MOLDS]);
  const was = held(await s.inputs()), kind = Object.keys(was.setup.kinds)[0];
  const no = await s.out("manager"); assert.equal(no.status, 403); assert.match(no.data.say, /only the owner can take it out/);
  assert.deepEqual(held(await s.inputs()), was);
  const alone = await s.ask({ file: { name: "more.csv", text: csv([HEAD, line(900, "2026-05-02")]) } }); assert.equal(alone.status, 200, alone.data.say);
  assert.equal((await s.ask({ take_out: { kind: "invoices" } }, { as: "manager" })).status, 403);
  assert.equal((await s.inputs()).rows.length, 25); assert.ok(kind);
  // the owner may, and the manager's screen offers them no press for it
  const page = (await s.ask(null, { as: "manager", q: "?business=" })).data.html ?? ""; assert.ok(page.length > 500); assert.doesNotMatch(page, /data-pile-out/);
  assert.match((await s.ask(null, { q: "?business=" })).data.html, /data-pile-out/);
});

test("a sheet for a list of their own is the owner's to take out as well, and can be put back", async () => {
  const s = await shop(); await s.drop([SALES, MOLDS]);
  const i = await s.inputs(), kind = Object.keys(i.setup.kinds)[0], text = "Mold no,Customer,Cavities,Where\nM-104,Harrow Pump LLC,1,Rack 7", name = "more molds.csv";
  const kept = await s.ask({ sheet: { do: "keep", kind, name, sheets: [{ name: "", text }], which: 0, seal: readSheet(text, kind, ontologyOf(i)).seal } }); assert.equal(kept.status, 200, kept.data.say);
  const was = held(await s.inputs()), at = was.setup.own_sheets[kind].at, there = async () => (await s.inputs()).setup.entered[kind].length; assert.equal(await there(), 4);
  assert.equal(filesIn(was.setup).length, 3, "counted with the files that are in");
  const no = await s.ask({ sheet: { do: "out", kind, at } }, { as: "manager" }); assert.match(no.data.say ?? "", /only the owner can take it out/); assert.equal(await there(), 4);
  const out = await s.ask({ sheet: { do: "out", kind, at } }); assert.equal(out.status, 200, out.data.say); assert.equal(await there(), 3);
  assert.equal((await s.back(out.data.back.drop)).status, 200); assert.deepEqual(held(await s.inputs()), was);
});

test("a manager takes out what they sent themselves, and the owner sees who did it and can put it back", async () => {
  const s = await shop(); await s.drop([SALES]); await s.drop([MOLDS], "manager");
  const out = await s.out("manager"); assert.equal(out.status, 200, out.data.say);
  const page = (await s.ask(null, { q: "?business=" })).data.html;
  assert.match(page, /took out molds\.csv on /); assert.doesNotMatch(page, /You took out/); assert.match(page, new RegExp(`data-files-back="${out.data.back.drop}"`));
  assert.equal((await s.back(out.data.back.drop)).status, 200); assert.equal(Object.keys((await s.inputs()).setup.kinds).length, 1);
});

test("put back, everything is as it was to the last line, and it was written down who and when", async () => {
  const s = await shop(); await s.drop([SALES, MOLDS]); const was = held(await s.inputs()), out = await s.out();
  assert.equal(out.status, 200, out.data.say); assert.equal(out.data.view.path.stage, "file");
  const gone = await s.inputs(); assert.equal(gone.rows?.length ?? 0, 0); assert.deepEqual(filesIn(gone.setup), []);
  const [kept] = gone.setup.files_out; assert.equal(kept.by.role, "owner"); assert.equal(kept.at, out.data.back.drop); assert.deepEqual(kept.names, ["sales.csv", "molds.csv"]);
  const back = await s.back(out.data.back.drop); assert.equal(back.status, 200, back.data.say); assert.match(back.data.said, /^Back on your map: 2 files\.$/);
  assert.deepEqual(held(await s.inputs()), was);
  assert.equal((await s.back(out.data.back.drop)).status, 404, "it is back once");
});

test("put back after a newer file came in, both are there and nothing twice", async () => {
  const s = await shop(); await s.drop([SALES, MOLDS]); const out = await s.out();
  await s.drop([file("june.csv", [HEAD, line(100, "2026-01-10"), line(950, "2026-06-02")])]);
  const back = await s.back(out.data.back.drop); assert.equal(back.status, 200, back.data.say); assert.match(back.data.said, /What came in since is still here/);
  const i = await s.inputs(), n = i.rows.map((r) => r.invoice); assert.equal(n.length, 25); assert.equal(new Set(n).size, 25); assert.ok(n.includes("INV-950"));
  assert.deepEqual(filesIn(i.setup).map((f) => f.name).sort(), ["june.csv", "molds.csv", "sales.csv"]);
});

test("one file sent alone can be put back too", async () => {
  const s = await shop(); await s.drop([SALES]); assert.equal((await s.ask({ file: { name: "more.csv", text: csv([HEAD, line(900, "2026-05-02")]) } })).status, 200);
  const was = held(await s.inputs()), out = await s.ask({ take_out: { kind: "invoices" } }); assert.equal(out.status, 200, out.data.say); assert.equal((await s.inputs()).rows.length, 24);
  assert.equal((await s.back(out.data.back.drop)).status, 200); assert.deepEqual(held(await s.inputs()).rows, was.rows);
});

test("nine files in, then a tenth, then a list of their own: the count is of every file that is in", async () => {
  const s = await shop(), many = Array.from({ length: 9 }, (_, i) => file(`week-${i + 1}.csv`, [HEAD, line(200 + i, `2026-03-1${i}`)]));
  const said = async () => /(\d+) files? in</.exec((await s.ask(null, { q: "?business=" })).data.html)?.[1];
  await s.drop(many); assert.equal(await said(), "9");
  await s.ask({ file: { name: "tenth.csv", text: csv([HEAD, line(300, "2026-04-02")]) } }); assert.equal(await said(), "10");
  await s.drop([MOLDS]); assert.equal(await said(), "11");
});

test("what is kept to be put back stays small enough to read with every screen, and the newest is never the one let go", () => {
  const out = (after, at) => keepOut({}, after, { at, by: null, names: ["a.csv"] }).files_out, big = (at, n) => ({ at, by: null, names: ["b.csv"], pack: "x".repeat(n) });
  assert.deepEqual(out({ files_out: [big("1", MOST_KEPT - 10), big("2", 100)] }, "3").map((o) => o.at), ["2", "3"]);
  assert.equal(out({ files_out: Array.from({ length: 20 }, (_, i) => big(String(i), 5)) }, "new").length, MOST_OUT);
  assert.equal(out({ files_out: [big("1", MOST_KEPT + 1)] }, "2").at(-1).at, "2");
});

test("the words before the press say how many, what stops showing and what is kept; whose a file is", () => {
  const ask = outAsk([{ name: "a.csv", rows: [{ lines: 3, to: "invoices" }] }, { name: "b.csv", rows: [{ lines: 2, kind: "mold", name: "Molds" }] }]);
  assert.match(ask, /^Take 2 files back out\?/); assert.match(ask, /stops showing on the map and on Today: your sales and your list Molds\./); assert.match(ask, /software you built stays, with everything typed into it/); assert.doesNotMatch(ask, /[!\u2013\u2014]|records/);
  const owner = { role: "owner", full: true }, manager = { role: "manager", full: true };
  assert.ok(mayTakeOut(null, owner, "o")); assert.ok(!mayTakeOut(null, manager, "m"), "sent before this was kept: the owner's"); assert.ok(mayTakeOut({ id: "m" }, manager, "m")); assert.ok(!mayTakeOut({ id: "m" }, { role: "sales" }, "m"));
});
