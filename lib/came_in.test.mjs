/** "What came in" (lib/came_in.js, lib/together.js) tells of every way in, and of what is built: as a mouse-only walk found it wrong on 2026-12-30. Every business is invented. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { appOf } from "../scripts/trial/serve.mjs";
import { newStore } from "../scripts/trial/built_stores.mjs";
import { assistant } from "../scripts/trial/connector.mjs";
import { listen } from "../scripts/trial/serve.mjs";
import { EXAMPLES } from "./mcp/build_guide.js";
import { allIn } from "./came_in.js";

const HEAD = ["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], csv = (rows) => rows.map((r) => r.join(",")).join("\n");
const bill = (n, day) => [`INV-${n}`, day, "Harrow Pump LLC", "Impeller", 2, 40, 80], file = (name, rows) => ({ name, at: null, sheets: [{ name: "", text: csv(rows), marks: {} }] });
const NINE = Array.from({ length: 8 }, (_, i) => file(`week-${i + 1}.csv`, [HEAD, bill(200 + i, `2026-03-1${i}`)])).concat(file("molds.csv", [["Mold no", "Customer", "Cavities"], ["M-101", "Harrow Pump LLC", 4], ["M-102", "Juniper Valve", 2]]));
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");

async function world() {
  const app = await appOf({ fresh: true, built: newStore({ sharing: false }) }), { server, url } = await listen(app, 0), base = url.replace(/\/$/, ""); test.after(() => server.close());
  const as = async (door) => {
    const cookie = (await fetch(`${base}${door}`, { redirect: "manual" })).headers.get("set-cookie").split(";")[0], headers = { cookie, "content-type": "application/json", origin: base, "sec-fetch-site": "same-origin" };
    const ask = async (body) => { const r = await fetch(`${base}/api/owner`, { method: "POST", headers, body: JSON.stringify(body) }), data = await r.json(); assert.equal(r.status, 200, data.say); return data; };
    return { ask, came: async (at = "newest") => (await (await fetch(`${base}/api/owner?business=${encodeURIComponent(`moved=${at}`)}`, { headers })).json()).html };
  };
  return { app, base, owner: await as("/"), as };
}

test("nine files dropped at once are what came in, and so is a tenth sent alone, the newest first", async () => {
  const w = await world(); await w.owner.ask({ drop: { do: "in", files: NINE } });
  let html = await w.owner.came(), said = words(html);
  assert.doesNotMatch(said, /Nothing has come in/); for (const f of NINE) assert.ok(said.includes(f.name), f.name);
  assert.match(html, /href="#business\?thing=[^"]+">Molds, 2 lines</);
  await w.owner.ask({ file: { name: "tenth.csv", text: csv([HEAD, bill(300, "2026-04-02")]) } });
  html = await w.owner.came(); said = words(html);
  assert.ok(said.indexOf("tenth.csv") > 0 && said.indexOf("tenth.csv") < said.indexOf("week-1.csv"), "the newest first");
  assert.match(html, /href="#business\?moved=[^"]+">tenth\.csv</);
  // a pile after it is the newest thing, and no older file's picture stands in its place
  await w.owner.ask({ drop: { do: "in", files: [file("racks.csv", [["Rack no", "Aisle"], ["R-1", "A"], ["R-2", "B"]])] } });
  html = await w.owner.came(); said = words(html); assert.ok(said.indexOf("racks.csv") < said.indexOf("tenth.csv")); assert.doesNotMatch(html, /data-stage=/);
});

test("taken out, it says so with the way back; put back, it is in again", async () => {
  const w = await world(); await w.owner.ask({ drop: { do: "in", files: NINE } });
  const out = await w.owner.ask({ drop: { do: "out" } }), said = await w.owner.came();
  assert.match(words(said), /You took out 9 files on /); assert.match(said, new RegExp(`data-files-back="${out.back.drop}"`)); assert.doesNotMatch(words(said), /Nothing has come in/);
  await w.owner.ask({ drop: { do: "back", at: out.back.drop } }); const back = words(await w.owner.came()); assert.ok(back.includes("week-8.csv")); assert.doesNotMatch(back, /took out/);
  await w.owner.ask({ file: { name: "tenth.csv", text: csv([HEAD, bill(300, "2026-04-02")]) } });
  const one = await w.owner.ask({ take_out: { kind: "invoices" } }); assert.match(words(await w.owner.came()), /tenth\.csv .{0,20}Taken out again/);
  await w.owner.ask({ drop: { do: "back", at: one.back.drop } }); assert.doesNotMatch(words(await w.owner.came()), /Taken out again/);
});

test("software that is on is what is built, on the drawing and on the stages of a file", async () => {
  const w = await world(); await w.owner.ask({ drop: { do: "in", files: NINE } });
  const ai = assistant(await w.app.connect(w.base)); await ai.start(); const wrote = await ai.use("software_write", { files: EXAMPLES.deliveries }); assert.ok(wrote.ok, wrote.says);
  assert.match(words(await w.owner.came()), /Nothing is built yet/, "a draft is not on");
  await w.owner.ask({ made: { do: "on", piece: "p1", n: 1 } });
  let html = await w.owner.came(); assert.doesNotMatch(words(html), /Nothing is built yet/); assert.match(html, /href="#business\?piece=p1"/);
  const sent = await w.owner.ask({ file: { name: "tenth.csv", text: csv([HEAD, bill(300, "2026-04-02")]) } }); assert.equal(sent.moved.lists.soft, 1);
  html = await w.owner.came(sent.moved.at); assert.match(words(html), /Your software works on it\./); assert.doesNotMatch(words(html), /Nothing is built yet/);
});

test("papers and what is read by itself are in the same list; a seat that isn't full is given none of it", () => {
  const at = (d) => `2026-06-${d}T10:00:00.000Z`, setup = { files_sent: [{ name: "a.csv", at: at("02"), by: { id: "o", name: "Dana" }, rows: [{ lines: 3, to: "invoices", says: "3 lines of your sales" }] }], papers: [{ n: 1, kind: "invoice", number: "881", at: at("04"), way: "bought", seller: "Oxbow Textile", lines: [{}, {}], state: "ok" }] };
  const full = { role: "owner", full: true }, rows = allIn({ setup, live: [{ name: "QuickBooks", read_at: at("03") }], seat: full, me: "m" });
  assert.deepEqual(rows.map((r) => r.at), [at("04"), at("03"), at("02")]); assert.match(rows[0].name, /881 from Oxbow Textile/); assert.equal(rows[1].name, "QuickBooks"); assert.equal(rows[2].who, "Dana");
  assert.deepEqual(allIn({ setup, seat: { role: "sales" } }), []);
});
