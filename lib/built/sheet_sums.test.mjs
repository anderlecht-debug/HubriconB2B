// A total in a sheet that its own lines don't add up to is said to the owner and to their Claude (docs/build/BUILDER.md, section 9), and a right one never is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { keptBy, mapFor } from "./kept.js";
import { checkManifest } from "./manifest.js";
import { fitText, lookAt, placesOf, shapeText, tableSaid } from "./sheet.js";
import { sumsOff } from "./sheet_lines.js";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z");
const { map: MAP } = await mapFor(keptBy(), { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) });
const off = (text) => placesOf([{ name: "", text }]).filter((p) => !p.one && !p.all).flatMap((p) => sumsOff(p.table)).map((x) => [x.line, x.column, x.says, x.adds]);
const JOBS = (total) => `Job,Customer,Hours\nJ-1,Ashby,40\nJ-2,Birch,38.5\nJ-3,Cole,25\nTotal,,${total}\n`;
test("a total its lines don't add up to is found, with what they come to", () => {
  assert.deepEqual(off(JOBS("116")), [[5, "Hours", "116", "103.5"]]); assert.deepEqual(off(JOBS("103.5")), []);
  assert.deepEqual(off("Job,Hours,Price\nA,10,\"$1,200.00\"\nB,20,$300.00\nTotal:,30,\"$1,600.00\"\n"), [[4, "Price", "$1,600.00", "1,500"]]);
});
test("each part's own total, and one of all of them, are held to the lines they stand for", () => {
  const parts = (a, b, all) => `Job,Who,Hours\nJ-1,Ann,4\nJ-2,Lou,6\nSubtotal,,${a}\nJ-3,Ann,5\nJ-4,Lou,8\nSubtotal,,${b}\nGrand total,,${all}\n`;
  assert.deepEqual(off(parts(10, 13, 23)), []); assert.deepEqual(off(parts(10, 15, 23)), [[7, "Hours", "15", "13"]]); assert.deepEqual(off(parts(10, 13, 32)), [[8, "Hours", "32", "23"]]);
  assert.deepEqual(off("Job,Who,Hours\nPlant 1,,\nJ-1,Ann,4\nJ-2,Lou,6\nPlant 2,,\nJ-3,Ann,5\nJ-4,Lou,8\nTotal Plant 2,,13\n"), []);
});
test("nothing is said where it may be right: a count, an average, a box that can't be read, no lines to add", () => {
  assert.deepEqual(off(JOBS("3")), []); assert.deepEqual(off("Item,Qty,Price\nA,2,5\nB,4,6\nC,3,10\nTotal,9,7\n"), []);
  assert.deepEqual(off("Job,Who,Hours\nJ-1,Ann,4\nJ-2,Lou,about 6\nJ-3,Max,5\nTotal,,15\n"), []); assert.deepEqual(off("Job,Who,Hours\nJ-1,Ann,4\nTotal,,9\n"), []);
});
test("the owner and their Claude are both told", () => {
  const sheets = [{ name: "", text: JOBS("116") }], [p] = placesOf(sheets); assert.deepEqual(tableSaid(p, 0).sums, [{ line: 5, tab: null, column: "Hours", says: "116", adds: "103.5" }]);
  assert.match(shapeText([{ id: "f1", name: "jobs.csv", at: "2026-06-05T00:00:00Z", sheets }], MAP), /Its own total doesn't add up: line 5 says 116 under "Hours", and the lines above it come to 103\.5\. Tell the owner/);
  assert.doesNotMatch(shapeText([{ id: "f1", name: "jobs.csv", at: "2026-06-05T00:00:00Z", sheets: [{ name: "", text: JOBS("103.5") }] }], MAP), /add up/);
  // and again when the sheet is brought into the software, whoever looks at it
  const { manifest, say } = checkManifest({ name: "Hours", does: "Keeps them.", adds: [{ id: "stint", name: "Stint", plural: "Stints", means: "hours on a job", key: "stint", properties: { stint: { type: "text", means: "which job" }, hours: { type: "number", unit: "hours", means: "how long" } }, sheet: { stint: "Job", hours: "Hours" } }], changes: [{ kind: "stint", may: ["add"] }], checks: [] }, { map: MAP });
  assert.deepEqual(say ?? [], []); const look = lookAt({ places: placesOf(sheets), map: MAP, seat: seatOf({ role: "owner" }), manifest, entries: [], saves: [], today: "2026-06-05" });
  assert.equal(look.add.length, 3); assert.deepEqual(look.sums.map((x) => [x.says, x.adds]), [["116", "103.5"]]); assert.match(fitText(look, "jobs.csv", "Stints"), /line 5 says 116 under "Hours", and the lines above it come to 103\.5/);
});
