// Rows off a piece's screen as a spreadsheet (lib/built/file.js), and the call that asks for one (lib/built/door.js). Every business and line here is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { appOf } from "../../scripts/trial/serve.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, madeDoor } from "./door.js";
import { MOST, sheetFile } from "./file.js";
import { keptBy, mapFor } from "./kept.js";
import { STOPS, filesFor } from "./sample.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), shared = keptBy();
const load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) }), { map } = await load();
const store = newStore(), files = filesFor(STOPS), { manifest } = await checkedNow(store, "trial", null, files, map), of = (raw) => sheetFile(raw, { name: "Stop sheet", manifest, map, business: "Ashgrove", day: "2026-06-05" });
/** The first sheet as the file holds it. */
function sheet(file) {
  const b = Buffer.from(file, "base64"); let at = 0;
  while (b.readUInt32LE(at) === 0x04034b50) { const size = b.readUInt32LE(at + 18), n = b.readUInt16LE(at + 26), name = b.toString("utf8", at + 30, at + 30 + n), body = b.subarray(at + 30 + n, at + 30 + n + size); if (name === "xl/worksheets/sheet1.xml") return inflateRawSync(body).toString(); at += 30 + n + size; }
  return "";
}
const COLUMNS = [{ name: "Customer", of: "customer" }, { name: "Day", of: "goes" }, { name: "Pieces", of: "pieces" }, { name: "Came to", type: "money" }, { name: "Sure", of: null }];

test("numbers are numbers, days are days, and words that read as a formula stay words", () => {
  const got = of({ name: "Stops", columns: COLUMNS, rows: [["=HYPERLINK(\"http://x.invalid\")", "2026-06-08", 1200, 12.5, true], ["+1 555", "2026-06-09", "7", "3.25", false], ["Thistle <Machine> & Sons", null, null, -2, null]] }), x = sheet(got.file);
  assert.equal(got.name, "Ashgrove Stops 2026-06-05.xlsx");
  assert.doesNotMatch(x, /<f>/); assert.match(x, /s="2" t="inlineStr"><is><t xml:space="preserve">=HYPERLINK/); assert.match(x, /s="2" t="inlineStr"><is><t xml:space="preserve">\+1 555/); assert.match(x, /Thistle &lt;Machine&gt; &amp; Sons/);
  assert.match(sheet(of({ columns: [{ name: "Came", type: "time" }, { name: "Left" }], rows: [["2026-06-05T14:30-05:00", "2026-06-05T16:05-05:00"]] }).file), /2026-06-05 2:30 pm[\s\S]*2026-06-05 4:05 pm/, "a day and time, in words");
  assert.match(x, /<c r="B2" s="3"><v>46181<\/v>/, "a day, by the piece's own type"); assert.match(x, /<c r="C2" s="6"><v>1200<\/v>/); assert.match(x, /<c r="C3" s="6"><v>7<\/v>/, "a number that came as words"); assert.match(x, /<c r="D2" s="4"><v>12.5<\/v>/); assert.match(x, /<c r="D4" s="4"><v>-2<\/v>/); assert.match(x, />Yes</);
});
test("nothing is cut without a word: too much, or nothing, is said", () => {
  assert.match(of({ columns: COLUMNS, rows: [] }).say, /no lines/); assert.match(of(null).say, /no lines/); assert.match(of({ columns: COLUMNS, rows: Array.from({ length: MOST.rows + 1 }, () => ["x"]) }).say, /more than one file holds/);
  assert.match(sheet(of({ columns: [{ name: { a: 1 } }, {}], rows: [[{ toString: 1 }, "x"], "not a row", null] }).file), /Column 2/);
});
test("asked for through the door by whoever may open the piece, and by nobody else; it keeps nothing", async () => {
  const seat = (role) => seatOf({ role, sees_costs: false, sees_prices: role !== "warehouse" }), ask = (role, body) => madeDoor({ built: { store }, clientId: "trial", seat: seat(role), me: { id: role, name: role }, business: "Ashgrove", at: NOW, load, body });
  const { piece } = await store.addVersion("trial", { manifest, files, at: NOW.toISOString() }), v = { piece: piece.id, n: 1 }, body = { do: "file", ...v, file: { name: "Stops", columns: COLUMNS, rows: [["Thistle Machine", "2026-06-08", 3, null, null]] } };
  assert.equal((await ask("warehouse", body)).status, 404, "a draft is the owner's"); assert.equal((await ask("owner", { do: "on", ...v })).status, 200);
  const was = await store.stamp("trial"), got = await ask("warehouse", body); assert.equal(got.status, 200, JSON.stringify(got.body)); assert.match(got.body.name, /^Ashgrove Stops/); assert.match(sheet(got.body.file), /Thistle Machine/); assert.equal(await store.stamp("trial"), was);
  assert.notEqual((await ask("sales", body)).status, 200, "it isn't open to them");
});
