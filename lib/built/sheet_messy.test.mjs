// How the reader does on thirty sheets as shops lay them out (./sheet_messy.sheets.mjs), against what is true of each: read right with no help, never a
// wrong value without a word, and every line that is really there within reach.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { keptBy, mapFor } from "./kept.js";
import { checkManifest } from "./manifest.js";
import { lookAt, placesOf } from "./sheet.js";
import { SHEETS, UNSEEN } from "./sheet_messy.sheets.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), SEAT = seatOf({ role: "owner" });
const { map: MAP } = await mapFor(keptBy(), { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) });
const manifestOf = (kind) => { const c = checkManifest({ name: "Kept", does: "Keeps them.", adds: [kind], changes: [{ kind: kind.id, may: ["add", "edit"], roles: [] }], open_to: [], checks: [] }, { map: MAP }); assert.deepEqual(c.say ?? [], [], kind.id); return c.manifest; };
export const lookOf = (s, more = {}) => lookAt({ places: placesOf(s.sheets), map: MAP, seat: SEAT, manifest: manifestOf(s.kind), entries: [], saves: [], today: "2026-06-05", ...more });
const line = (row) => JSON.stringify(Object.entries(row).filter(([, v]) => v != null && v !== "").sort(([a], [b]) => (a < b ? -1 : 1))), of = (rows) => rows.map(line).sort();
const got = (l) => (l.say || l.asks ? [] : [...l.add, ...l.maybe.filter((m) => m.on)].map((x) => x.row));
/** Everything a look says, as one text. */
const words = (l) => JSON.stringify([l.say, l.notes, l.left, l.settings, l.remarks, l.blank, l.half]);

const score = (xs) => xs.map((s) => { const l = lookOf(s), have = of(got(l)), want = of(s.want); return { s, l, right: JSON.stringify(have) === JSON.stringify(want) && (!s.needs || s.needs.test(words(l))), wrong: have.filter((x) => !want.includes(x)), have, want }; }), scored = score(SHEETS);

test("at least 24 of the 30 are read right with no help, in at least 8 layouts", (t) => {
  const right = scored.filter((x) => x.right); t.diagnostic(`${right.length} of ${scored.length} read right with no help`);
  for (const x of [...scored, ...score(UNSEEN)]) if (!x.right) t.diagnostic(`not: ${x.s.layout}, ${x.s.id}: ${x.l.say ?? (x.l.asks ? "asks" : `${x.have.length} of ${x.want.length}, ${x.wrong.length} not true`)}`);
  assert.equal(SHEETS.length, 30); assert.ok(new Set(SHEETS.map((s) => s.layout)).size >= 8); assert.ok(right.length >= 24, `${right.length}`);
});
