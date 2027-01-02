/** Whether a line of a shop's own sheet says it is over with (lib/line_over.js). */
import assert from "node:assert/strict";
import test from "node:test";
import { colorSaysOver, dueSaid, overReader, phraseOver, ticksIn } from "./line_over.js";

test("what a note says of the whole thing, and what it says of a part of it", () => {
  for (const w of ["Done", "picked up 6/2", "PAID", "paid in full", "shipped UPS 5/28", "Ready", "ready for pickup", "waiting to be picked up", "complete - inv 2231", "sent 6/1", "customer took it", "cancelled per Ann", "all set", "job closed", "Installed Tuesday"]) assert.ok(phraseOver(w), w);
  for (const w of ["deposit paid", "paid half", "proof sent", "sent to plater", "fabric delivered", "ready for glaze", "not ready", "call when ready", "half done", "1 of 2 done", "will be ready Friday", "don't start until paid", "needs to be picked up from the mill", "Sewing", "at the powder coater", ""]) assert.ok(!phraseOver(w), w);
});
test("a heading that calls its day the one a thing is wanted by", () => {
  for (const h of ["Due", "Due date", "Promised", "Promise date", "Needed by", "Set by", "Ship by", "Wanted", "Req'd by", "Next due", "Customer wants it", "Deadline"]) assert.ok(dueSaid(h), h);
  for (const h of ["Date", "Received", "Shipped", "Ship date", "Started", "Hired", "Last serviced", "When", "Expires"]) assert.ok(!dueSaid(h), h);
});
test("a line is over by a filled box, a tick, a crossed out line, a color that is said to mean it, or every step ticked", () => {
  const over = (fields, x, more = {}) => overReader({ def: { keyProp: "job", fields: { job: { type: "text" }, customer: { type: "text" }, ...fields } }, today: "2026-06-10", ...more })({ job: "J-1", customer: "Closed Loop Farm", ...x }), text = { type: "text" }, date = { type: "date" }, yes = { type: "yes/no" }, num = { type: "number" };
  assert.equal(over({ notes: text }, {}), false, "a customer's name says nothing");
  assert.equal(over({ shipped: date }, { shipped: "2026-06-02" }), true); assert.equal(over({ ship_date: date }, { ship_date: "2026-06-20" }), false, "a day still to come is a plan");
  assert.equal(over({ done: yes }, { done: true }), true); assert.equal(over({ done: yes }, { done: false }), false); assert.equal(over({ picked_up: text }, { picked_up: "no" }), false);
  assert.equal(over({ qty: num, shipped: num }, { qty: 60, shipped: 40 }), false); assert.equal(over({ qty: num, shipped: num }, { qty: 60, shipped: 60 }), true);
  assert.equal(over({ crossed_out_in_the_sheet: yes }, { crossed_out_in_the_sheet: true }), true);
  assert.equal(over({ colored_in_the_sheet: yes }, { colored_in_the_sheet: true }), false); assert.equal(over({ colored_in_the_sheet: yes }, { colored_in_the_sheet: true }, { colorOver: true }), true);
  assert.equal(over({ cut: yes, sewn: yes }, { cut: true, sewn: false }), false); assert.equal(over({ cut: yes, sewn: yes }, { cut: true, sewn: true }), true);
  assert.equal(over({ received: date }, { received: "2026-06-01" }), false, "the day a repair came in"); assert.equal(over({ vendor: text, received: date }, { vendor: "Pell Steel", received: "2026-06-01" }), true, "what was ordered came in");
});
test("what a color means, and a tick among days", () => {
  assert.ok(colorSaysOver(["green = picked up"])); assert.ok(colorSaysOver(["Shop list", "Yellow = done"])); assert.ok(!colorSaysOver(["yellow = rush"])); assert.ok(!colorSaysOver(["rush in color, crossed out is done"])); assert.ok(!colorSaysOver(["Jobs done in June"]));
  assert.ok(ticksIn("Shipped", ["6/1/2026", "x"])); assert.ok(!ticksIn("Shipped", ["6/1/2026", "TBD"])); assert.ok(!ticksIn("Due", ["6/1/2026", "x"]));
});

test("PU is picked up by itself or with a day, and a rubber beside a number", async () => {
  const { phraseOver } = await import("./line_over.js");
  for (const w of ["PU", "pu 6/2", "PU'd", "PU by cust", "P/U 6/2"]) assert.ok(phraseOver(w), w);
  for (const w of ["PU 85A", "PU 90 shore", "pu foam", "PU-2605-10"]) assert.ok(!phraseOver(w), w);
});
