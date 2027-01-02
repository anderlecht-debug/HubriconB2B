// The unit of a number of theirs, said the same on the list, a board, paper and in a spreadsheet (lib/unit_said.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ownUnit, withUnit } from "./unit_said.js";
import { shown } from "./tool_page.js";
import { printed } from "./document_page.js";
import { kindOut } from "./get_out.js";

test("a unit is said once: not where its heading has it, and not for dollars, percents, days or a count", () => {
  assert.equal(withUnit("1", "yr", "term"), "1 yr"); assert.equal(withUnit("5", "lbs", "weight_lb"), "5"); assert.equal(withUnit("5", "lbs", "Weight (lbs)"), "5");
  for (const u of [null, "", "$", "%", "days", "count", "number", "a very long unit"]) assert.equal(ownUnit(u, "term"), null, String(u));
});

test("a term of one year reads 1 yr on a board, on paper and in the heading of a spreadsheet, where the cell stays a number", () => {
  assert.equal(shown(1, { type: "number", unit: "yr", property: "term" }), "1 yr");
  assert.equal(printed(1, { type: "number", unit: "yr", label: "Term" }), "1 yr");
  assert.equal(printed(1200, { type: "number", unit: "lb", label: "Weight lb" }), "1,200");
  const def = { plural: "Leases", means: "a lease", fields: {} }, fields = { lease: { type: "text", unit: null }, term: { type: "number", unit: "yr" }, cylinders: { type: "number", unit: "count" }, price: { type: "number", unit: "$" } };
  const rows = [{ _key: "L-1", lease: "L-1", term: 1, cylinders: 2, price: 170 }], out = kindOut({ kinds: { lease: def }, propertiesOf: () => fields, things: () => rows, count: () => 1, asOf: null }, "lease");
  assert.deepEqual(out.tables[0].columns.map((c) => c.label), ["Lease", "Term (yr)", "Cylinders", "Price"]); assert.deepEqual(out.tables[0].rows[0], ["L-1", 1, 2, 170]);
});
