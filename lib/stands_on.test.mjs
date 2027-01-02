/**
 * Who may take away what the owner's software stands on (lib/stands_on.js, lib/gone.js), over the real route on an invented shop: a manager is refused on the
 * server and not only in what is shown, the owner reads what stands on it first, Build never says a piece runs while something it reads is gone, and who did
 * what is said in words. As a mouse-only walk found it on 2026-12-30.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { newStore } from "../scripts/trial/built_stores.mjs";
import { appOf } from "../scripts/trial/serve.mjs";
import { mapFor, keptBy } from "./built/kept.js";
import { checkedNow } from "./built/door.js";
import { filesFor } from "./built/sample.mjs";
import { withDay } from "./local_time.js";
import { peoplePanel } from "./owner_page.js";
import { sealOf } from "./own_sheet.js";
import { ownersAlone, sentAs } from "./stands_on.js";
import { builtTable } from "./built_table.js";

const csv = (rows) => rows.map((r) => r.join(",")).join("\n");
const file = (name, rows) => ({ name, at: null, sheets: [{ name: "", text: csv(rows), marks: {} }] });
const SALES = file("sales.csv", [["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + i % 18}`, ["Harrow Pump LLC", "Juniper Valve", "Union Tractor"][i % 3], "Impeller", 2, 40, 80])]);
const MOLDS = file("molds.csv", [["Mold no", "Customer", "Cavities", "Where"], ["M-101", "Harrow Pump LLC", 4, "Rack 1"], ["M-102", "Juniper Valve", 2, "Rack 2"], ["M-103", "Union Tractor", 8, "Rack 1"]]);
const FIELDS = [["Truck", "text"], ["Miles", "number"]].map(([name, type]) => ({ name, type, means: "" }));

async function shop({ files = [SALES, MOLDS], piece = true } = {}) {
  const store = newStore(), app = await appOf({ fresh: true, built: store }), cookies = {};
  const door = async (as) => (cookies[as] ??= (await app.fetch(new Request(`http://127.0.0.1/${as ? `as/${as}` : ""}`))).headers.get("set-cookie").split(";")[0]);
  const ask = async (body, { as = "", q = "" } = {}) => { const r = await app.fetch(new Request(`http://127.0.0.1/api/owner${q}`, { method: body ? "POST" : "GET", headers: { cookie: await door(as), origin: "http://127.0.0.1", host: "127.0.0.1", "content-type": "application/json", "sec-fetch-site": "same-origin" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
  const inputs = () => app.store.inputs(app.id), screen = async (q, as) => (await ask(null, { as, q: `?business=${encodeURIComponent(q)}` })).html;
  assert.equal((await ask({ drop: { do: "in", files } })).status, 200);
  const kind = Object.keys((await inputs()).setup.kinds ?? {})[0] ?? null;
  const write = async (name, reads) => {
    const at = new Date(), i = await inputs(), load = () => mapFor(keptBy(), { store: app.store, clientId: app.id, now: at, read: async () => ({ inputs: withDay(i, at), setup: i.setup }) });
    const m = { name, does: "Shows them by rack.", adds: [{ id: "visit", name: "Visit", plural: "Visits", means: "one visit", key: "visit", properties: { visit: { type: "text", means: "which" } } }], reads, changes: [], open_to: [], checks: [] }, f = filesFor(m), c = await checkedNow(store, app.id, null, f, (await load()).map); assert.deepEqual(c.say ?? [], []);
    const v = await store.addVersion(app.id, { piece: null, was: null, manifest: c.manifest, files: f, at: at.toISOString() }), on = await ask({ made: { do: "on", piece: v.piece.id, n: v.n ?? 1 } }); assert.equal(on.status, 200, on.say); return v.piece.id;
  };
  const spec = kind && (await inputs()).setup.kinds[kind], id = piece && kind ? await write("Mold board", { [kind]: Object.keys(spec.properties) }) : null;
  return { app, ask, inputs, screen, kind, id, write };
}
/** The form of a kind as it stands, as the screen would send it. */
const typeIn = (spec, p) => { const to = (spec.links ?? []).find((l) => l.by === p)?.to; return to ? `to:${to}` : spec.properties[p].choices ? "choices" : spec.properties[p].type; };
const formOf = (spec, change = (f) => f) => Object.entries(spec.properties).map(([p, f]) => ({ was: p, name: p.replace(/_/g, " "), type: typeIn(spec, p), means: f.means ?? "", unit: f.unit ?? "", choices: (f.choices ?? []).join("\n"), key: p === spec.key })).map(change);

test("a list that came from the owner's file is only the owner's to take off, to rename or to change, on the server and on the screen", async () => {
  const s = await shop({ piece: false }), was = (await s.inputs()).setup, spec = was.kinds[s.kind];
  const off = await s.ask({ define: { do: "off", id: s.kind } }, { as: "manager" }); assert.equal(off.status, 403); assert.match(off.say, /^The owner sent this in molds\.csv, so only the owner can do that\.$/);
  const keep = (rows, more = {}) => s.ask({ define: { do: "keep", id: s.kind, name: spec.name, plural: spec.plural, means: spec.means, seal: sealOf(spec), rows, drops: Object.keys(spec.properties), ...more } }, { as: "manager" });
  { const r = await keep(formOf(spec, (f) => (f.was === "where" ? { ...f, name: "Shelf" } : f))); assert.equal(r.status, 403, `another name for a property: ${r.say}`); }
  assert.equal((await keep(formOf(spec).filter((f) => f.was !== "where"))).status, 403, "a property left off");
  assert.equal((await keep(formOf(spec, (f) => (f.was === "cavities" ? { ...f, type: "text" } : f)))).status, 403, "another type");
  assert.equal((await keep(formOf(spec), { name: "Tool", plural: "Tools" })).status, 403, "another name for the list");
  assert.deepEqual((await s.inputs()).setup.kinds, was.kinds);
  const out = await s.ask({ act: { name: "take_out", kind: s.kind, key: "m-101", args: {} } }, { as: "manager" }); assert.equal(out.status, 403, "one of its lines"); assert.equal((await s.inputs()).setup.entered[s.kind].length, 3);
  const page = await s.screen(`define=1&thing=${s.kind}`, "manager"); assert.doesNotMatch(page, /data-kind-off/); assert.match(page, /You can change what any of its lines says, and add to it\. Only the owner can take .* off the map, take out a line of that file, or change the headings here/);
  // and the screen offers none of what would be refused: no heading to write over, none to take off, while the owner's own screen has both
  const rowsOf = (html) => html.slice(html.indexOf("data-kind-rows"), html.indexOf("<template data-kind-blank>")), theirs = rowsOf(page), mine = rowsOf(await s.screen(`define=1&thing=${s.kind}`));
  assert.doesNotMatch(theirs, /data-kind-less/); assert.ok([...theirs.matchAll(/<input type="text" name="name"[^>]*>/g)].every(([x]) => / readonly/.test(x))); assert.ok([...theirs.matchAll(/<select name="type"[^>]*>/g)].every(([x]) => / disabled/.test(x)));
  assert.match(mine, /data-kind-less/); assert.doesNotMatch(mine, / readonly| disabled/); assert.match(page, /name="kind_name"[^>]* readonly/);
  // it is still theirs to add to and fill in
  const more = await keep([...formOf(spec), { name: "Weight", type: "number", means: "", unit: "lb" }]); assert.equal(more.status, 200, more.say ?? more.ask);
});

test("what a manager set up themselves is theirs to take off, until the owner's software reads it", async () => {
  const s = await shop({ files: [SALES], piece: false }), put = await s.ask({ define: { do: "keep", name: "Truck", plural: "Trucks", means: "One truck we run.", rows: FIELDS.map((f, i) => ({ ...f, key: !i })), sure: [] } }, { as: "manager" }); assert.equal(put.status, 200, put.say ?? put.ask);
  const off = () => s.ask({ define: { do: "off", id: "truck" } }, { as: "manager" });
  assert.equal((await off()).status, 200); assert.equal((await s.ask({ define: { do: "back", id: "truck" } }, { as: "manager" })).status, 200);
  await s.write("Truck board", { truck: ["truck", "miles"] });
  const no = await off(); assert.equal(no.status, 403); assert.match(no.say, /The owner's own software reads this, so only the owner can do that/); assert.ok((await s.inputs()).setup.kinds.truck);
});

test("the owner reads which software stands on it before they take it off, or change what it reads", async () => {
  const s = await shop(), spec = (await s.inputs()).setup.kinds[s.kind];
  assert.match(await s.screen(`define=1&thing=${s.kind}`), /data-sure="[^"]*Your software Mold board stands on it, and has nothing to show until you put it back\./);
  const rows = formOf(spec, (f) => (f.was === "where" ? { ...f, name: "Shelf" } : f)), keep = (sure) => s.ask({ define: { do: "keep", id: s.kind, name: spec.name, plural: spec.plural, means: spec.means, seal: sealOf(spec), rows, drops: sure } });
  const asked = await keep([]); assert.equal(asked.status, 409); assert.match(asked.ask, /Your software Mold board stands on where/); assert.ok((await s.inputs()).setup.kinds[s.kind].properties.where);
  assert.equal((await keep(asked.drops)).status, 200);
});

test("while something a piece reads is gone Build says what and who, never that it runs, with the press that puts it back", async () => {
  const s = await shop(), row = async () => { const v = (await s.ask()).view; return { p: v.pieces[0], html: builtTable({ ...v.yours, pieces: v.pieces, reminders: v.reminders }) }; };
  assert.match((await row()).html, /Running/);
  assert.equal((await s.ask({ define: { do: "off", id: s.kind } })).status, 200);
  const gone = await row(); assert.deepEqual(gone.p.gone[0].back, { kind: s.kind }); assert.match(gone.p.gone[0].says, /^\S.* took .* off your map on \w+ \d+\.$/);
  assert.doesNotMatch(gone.html, />Running</); assert.match(gone.html, /Missing something/); assert.match(gone.html, new RegExp(`data-list-back="${s.kind}"`)); assert.doesNotMatch(gone.html, /Nothing today/);
  const open = await s.ask({ made: { do: "open", piece: s.id } }); assert.deepEqual(open.gone, gone.p.gone, "its own page says the same");
  const read = await s.ask({ made: { do: "read", piece: s.id, n: open.n, asks: { kind: s.kind } } }); assert.match(read.say, /is no longer on the map/); assert.doesNotMatch(read.say, /another piece/);
  assert.equal((await s.ask({ define: { do: "back", id: s.kind } })).status, 200); assert.equal((await row()).p.gone, undefined);
  // gone with the file it came in: the same, and the press puts the file back
  const out = await s.ask({ drop: { do: "out" } }); assert.equal(out.status, 200, out.say);
  const lost = (await s.ask({ made: { do: "open", piece: s.id } })).gone; assert.equal(typeof lost[0].back.files, "string", JSON.stringify(lost)); assert.match(lost[0].says, /took out sales\.csv and molds\.csv/);
  assert.equal((await s.ask({ drop: { do: "back", at: lost[0].back.files } })).status, 200); assert.equal((await row()).p.gone, undefined);
});

test("who saw what says what was done and by whom, in words, never in the names our own code has for it", async () => {
  const s = await shop({ files: [SALES], piece: false }), as = "manager", trucks = { do: "keep", name: "Truck", plural: "Trucks", means: "One truck we run.", rows: FIELDS.map((f, i) => ({ ...f, key: !i })), sure: [] };
  await s.ask({ define: trucks }, { as }); await s.ask({ act: { name: "add", kind: "truck", args: { truck: "Red one", miles: "4" } } }, { as });
  await s.ask(null, { as, q: "?business=thing%3Dtruck" }); await s.ask(null, { as, q: "?business=thing%3Dtruck%26key%3Dred%2520one" });
  await s.ask({ act: { name: "take_out", kind: "truck", key: "red one", args: {} } }, { as }); await s.ask({ define: { do: "off", id: "truck" } }, { as });
  const got = await s.ask(null, { q: "?people=1" }), said = [...peoplePanel(got).split('class="pp-log"')[1].matchAll(/<tr><td[^>]*>.*?<\/td><td>.*?<\/td><td>(.*?)<\/td>/g)].map((m) => m[1]);
  assert.ok(said.includes("Sam Invented took Trucks off the map"), said.join(" | ")); assert.ok(said.includes("Sam Invented took Red one out of Trucks")); assert.ok(said.includes("Sam Invented put Trucks on the map"));
  for (const x of said) assert.doesNotMatch(x, /^(kind|thing|act|did|drop|define)$/);
});

test("a file sent before who sent it was kept is the owner's", () => {
  const setup = { pile: { mold: { files: ["molds.csv"] } } }; assert.deepEqual(sentAs(setup, "mold"), [{ name: "molds.csv", by: null }]);
  assert.match(ownersAlone({ setup, kind: "mold", seat: { role: "manager", full: true }, me: "m1" }), /molds\.csv/); assert.equal(ownersAlone({ setup, kind: "mold", seat: { role: "owner", full: true } }), null);
  assert.equal(ownersAlone({ setup, kind: "mold", seat: { role: "manager", full: true }, me: "m1", typed: true }), null, "one thing entered by hand");
});

test("software that keeps a list other software reads is taken out only once the owner has read what goes empty, and that one names what to put back", async () => {
  const s = await shop(), at = new Date(), write = async (m) => {
    const i = await s.inputs(), map = (await mapFor(keptBy(), { store: s.app.store, clientId: s.app.id, now: at, read: async () => ({ inputs: withDay(i, at), setup: i.setup }) })).map, f = filesFor(m), c = await checkedNow(s.app.built, s.app.id, null, f, map); assert.deepEqual(c.say ?? [], []);
    const v = await s.app.built.addVersion(s.app.id, { piece: null, was: null, manifest: c.manifest, files: f, at: at.toISOString() }), on = await s.ask({ made: { do: "on", piece: v.piece.id, n: v.n ?? 1 } }); assert.equal(on.status, 200, on.say); return v.piece.id;
  }, tags = await write({ name: "Visit tags", does: "A tag for each visit.", adds: [{ id: "tag", name: "Tag", plural: "Tags", means: "one tag", key: "tag", properties: { tag: { type: "text", means: "which" } } }], reads: { visit: ["visit"] }, changes: [], open_to: [], checks: [] });
  const asked = await s.ask({ made: { do: "out", piece: s.id } }); assert.equal(asked.status, 409); assert.equal(asked.ask, "Visit tags reads visits from this one. It has nothing to show until you put Mold board back.");
  assert.equal((await s.ask({ made: { do: "open", piece: s.id } })).out, undefined, "nothing was taken out yet");
  assert.equal((await s.ask({ made: { do: "out", piece: s.id, sure: true } })).status, 200);
  const open = await s.ask({ made: { do: "open", piece: tags } }); assert.match(open.gone[0].says, /^This reads the visits Mold board kept\. You took Mold board out on \w+ \d+\.$/); assert.deepEqual(open.gone[0].back, { piece: s.id });
  const v = (await s.ask()).view, html = builtTable({ ...v.yours, pieces: v.pieces, reminders: v.reminders }); assert.match(html, new RegExp(`data-piece-back="${s.id}"`));
  assert.equal((await s.ask({ made: { do: "back", piece: s.id } })).status, 200); assert.equal((await s.ask({ made: { do: "open", piece: tags } })).gone, undefined);
  // one that nothing reads goes at the press
  assert.equal((await s.ask({ made: { do: "out", piece: tags } })).status, 200);
});
