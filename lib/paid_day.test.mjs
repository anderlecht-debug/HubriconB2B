// Which paid days are believed (lib/paid_day.js): up to the day the file was sent, however long after its last invoice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { doubtPaid } from "./paid_day.js";
import { ontologyOf } from "./ontology.js";

const line = (who, when, paid, cents = 4000) => ({ who, when, what: "Bolt", qty: 4, cents, line: 2, ...(paid ? { paid } : {}) });
const owes = (rows, sent) => ontologyOf({ rows, bills: [], sheet: [], setup: {}, received: { invoices: `${sent}T12:00:00Z` }, today: sent }).things("customer").map((c) => [c._title, c.open_usd ?? 0]);

test("a payment long after the export's last invoice day is a payment", () => {
  const rows = [line("Ash Mill", "2026-02-02", "2026-04-20"), line("Bay Cab", "2026-02-27")];
  assert.deepEqual(doubtPaid(rows, "2026-05-01"), { rows, said: [] });
  assert.deepEqual(owes(rows, "2026-05-01"), [["Ash Mill", 0], ["Bay Cab", 40]]);
});

test("one dated after the day the file was sent is not counted, and is said by name, with its amount and its day", () => {
  const got = doubtPaid([line("Ash Mill", "2026-02-02", "2026-05-01"), line("Bay Cab", "2026-02-27", "2026-05-02")], "2026-05-01");
  assert.deepEqual(got.said, ["Bay Cab, Bolt, $40.00 on February 27, 2026: the file says it was paid on May 2, 2026, which is still to come, so it counts as not paid."]);
  assert.deepEqual([got.rows[0].paid, got.rows[1].paid, got.rows[1].paidAhead], ["2026-05-01", undefined, "2026-05-02"]);
  assert.deepEqual(owes(got.rows, "2026-05-01"), [["Ash Mill", 0], ["Bay Cab", 40]]);
});

test("many of them are named up to five, and the rest counted", () => {
  const { said } = doubtPaid(Array.from({ length: 8 }, () => line("Ash Mill", "2026-02-02", "2027-02-20")), "2026-05-01");
  assert.equal(said.length, 6);
  assert.match(said[5], /^3 more lines have a paid day still to come/);
});
