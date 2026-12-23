// The one way a figure is said (lib/built/amount.js), and that a reminder and Today say it that way. The screen, the paper and the spreadsheet are in scripts/verify/built_screen.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mapShape } from "../ontology.js";
import { dollars, keptSaid, placesOf, worked, workedSaid } from "./amount.js";
import { worldOf } from "./bridge.js";
import { checkManifest } from "./manifest.js";
import { lookOver, mailSaid, ruleSaid, rulesOf, wordsSaid } from "./remind.js";

test("what is kept is said to its last decimal, with two at least; what was worked out, to the cent", () => {
  for (const [n, kept, total] of [[0.0375, "$0.0375", "$0.04"], [0.004, "$0.004", "$0.004"], [0.00000125, "$0.00000125", "$0.0000013"], [37, "$37", "$37"], [37.5, "$37.50", "$37.50"], [-12.5, "-$12.50", "-$12.50"], [1234567.891, "$1,234,567.891", "$1,234,567.89"], [0, "$0", "$0"], [1.3875, "$1.3875", "$1.39"], [1.005, "$1.005", "$1.01"], [0.1 + 0.2, "$0.30", "$0.30"], [1 / 3, "$0.3333", "$0.33"], [1e21, "$1,000,000,000,000,000,000,000", "$1,000,000,000,000,000,000,000"]]) {
    assert.equal(dollars(n), kept); assert.equal(dollars(n, { kept: false }), total);
  }
  assert.equal(dollars(0.1 + 0.2 - 0.3, { kept: false }), "$0", "what arithmetic leaves behind is nothing"); assert.equal(keptSaid(2.375), "2.375"); assert.equal(workedSaid(2.375), "2.38"); assert.equal(keptSaid(0.333333333333), "0.333333333333"); assert.equal(worked(-1.3875), -1.39); assert.equal(placesOf(1.25e-6), 8);
});

const PRICED = { name: "Washers", does: "Keeps what each costs them.", open_to: ["office"], adds: [{ id: "washer", name: "Washer", plural: "Washers", means: "one size", key: "washer", properties: { washer: { type: "text", means: "which" }, each: { type: "number", unit: "$", means: "price each" }, ends: { type: "date", means: "last day" } } }], changes: [{ kind: "washer", may: ["add"], roles: ["office"] }],
  today: [{ kind: "washer", when: [{ property: "each", op: "<", value: 1 }], title: "{washer} at {each}" }],
  reminders: [{ kind: "washer", before: 5, date: "ends", says: "Raise {washer} from {each}", where: [{ property: "each", op: "<", value: 0.0425 }] }, { kind: "washer", over: 0.0525, sum: "each" }] };
test("a reminder and Today say a small price as it is kept, and a total to the cent", () => {
  const map = mapShape({}), { manifest } = checkManifest(PRICED, { map }), row = (name, each, i) => ({ kind: "washer", key: `k${i}`, name, row: { washer: name, each, ends: "2027-01-08" }, day: "2027-01-04", rev: i + 1, seq: i + 1 }), rows = [row("M4", 0.0375, 0), row("M3", 0.0185, 1)];
  const [first, over] = rulesOf(manifest), look = (r) => lookOver(r, rows, { today: "2027-01-04" });
  assert.match(ruleSaid(first), /is under \$0\.0425/); const words = look(first).items.map((x) => wordsSaid(first, x, "2027-01-04")).join(); assert.match(words, /from \$0\.0375/); assert.match(words, /from \$0\.0185/);
  assert.match(ruleSaid(over), /more than \$0\.0525/); assert.match(mailSaid(over, look(over).items[0], "2027-01-04"), /come to \$0\.06, over \$0\.0525/);
  // to the cent the two would read as one figure
  const even = rulesOf(checkManifest({ ...PRICED, reminders: [{ kind: "washer", over: 0.05, sum: "each" }] }, { map }).manifest)[0]; assert.match(mailSaid(even, lookOver(even, [row("M4", 0.0375, 0), row("M2", 0.0145, 1)], { today: "2027-01-04" }).items[0], "2027-01-04"), /come to \$0\.052, over \$0\.05$/);
  const w = worldOf({ manifest, map, entries: rows, day: "2027-01-04", me: { id: "a", name: "A" }, seat: { role: "owner", prices: true, costs: true } });
  assert.deepEqual(w.onToday(0).lines.map((t) => t.says).sort(), ["M3 at $0.0185", "M4 at $0.0375"]);
});
