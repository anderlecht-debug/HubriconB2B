// The proving ground (docs/build/PROVING.md): the world it runs is the same every time, answers only what reaches it,
// and gives exports the product reads with nothing asked. The long runs are scripts/trial/run.mjs, not a test.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { World, PHYSICS } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { runTrial } from "./trial.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { readStatement } from "../../lib/bank.js";
import { defense } from "../../lib/defense.js";

const all = Object.values(COMPANIES);

test("a world is the same every time, and two runs differ only by what reached them", () => {
  for (const c of all) {
    const a = new World(c, { seed: 7 }).advanceTo(60), b = new World(c, { seed: 7 }).advanceTo(60);
    assert.deepEqual(a.invoices, b.invoices, c.key);
    assert.equal(a.files(61).invoices, b.files(61).invoices);
    assert.notEqual(new World(c, { seed: 8 }).advanceTo(0).sales(-365, 0), a.sales(-365, 0), "another seed is another company's year");
    // a note to an account that left: before it arrives the two worlds are one; in a world that answers nothing, after it too
    const gone = a.accounts.find((x) => a.truthOf(x.name, 10) === "gone");
    assert.ok(gone, `${c.key} has an account that left`);
    const noted = new World(c, { seed: 7 }); noted.intervene({ day: 10, type: "note_late", who: gone.name, id: "t" }); noted.advanceTo(60);
    assert.equal(noted.sales(-600, 10), a.sales(-600, 10));
    const deaf = () => new World(c, { seed: 7, physics: PHYSICS.deaf });
    const told = deaf(); told.intervene({ day: 10, type: "note_late", who: gone.name, id: "t" });
    assert.equal(told.advanceTo(60).sales(0, 61), deaf().advanceTo(60).sales(0, 61), "nothing answers in the deaf world");
  }
});

test("every company is invented, names no place, and is the size of the businesses on the lead list", () => {
  for (const c of all) {
    const w = new World(c, { seed: 1 }).advanceTo(0);
    const year = w.sales(-365, 0) / 100;
    assert.ok(year > 1_000_000 && year < 8_000_000, `${c.key} sells $${Math.round(year)} a year`);
    assert.ok(new Set(w.accounts.map((a) => a.name)).size === w.accounts.length, "no two accounts share a name");
    assert.doesNotMatch(JSON.stringify(c), /Texas|Dallas|Houston|Austin|Fort Worth|San Antonio|\bTX\b/);
  }
});

test("the product reads each company's exports with nothing asked; the accounting report has no paid date, so no slow payer", () => {
  for (const c of all) {
    const w = new World(c, { seed: 1 }).advanceTo(0);
    const full = w.files(1, "full"), qbo = w.files(1, "qbo");
    const a = importInvoices(full.invoices), q = importInvoices(qbo.invoices), bills = importBills(full.bills), st = readStatement(full.statement);
    for (const r of [a, q, bills, st]) assert.equal(r.ask ?? null, null);
    assert.equal(q.rows.length, a.rows.length, "the report grouped by customer gives the same lines");
    assert.equal(q.rows.reduce((s, r) => s + r.cents, 0), w.sales(-1000, 1));
    assert.ok(a.rows.some((r) => r.paid) && !q.rows.some((r) => r.paid));
    const kinds = (rows) => new Set(defense({ rows, bills: bills.rows, setup: {}, asOf: rows.at(-1).when }).finds.map((f) => f.kind));
    assert.ok(kinds(a.rows).has("slow_payer") && !kinds(q.rows).has("slow_payer"));
  }
});

test("a trial's first two weeks run on the real agent with no day broken, and no note is written to a buyer, let alone sent", async () => {
  const r = await runTrial({ company: COMPANIES.ashgrove, seed: 1, months: 0, days: 14 });
  assert.deepEqual(r.broken, []);
  assert.deepEqual(r.asked, []);
  assert.ok(r.dayOne.finds > 0 && r.dayOne.accounts > 50);
  const sends = r.live.store.outbox.filter((e) => e.type === "send").length;
  // Hagen, 2026-12-19: "Only what owners name or keep". The agent makes no move of its own (lib/agent.js OWN_MOVES)
  assert.equal(sends, 0, "the agent writes no note of its own");
  assert.equal(r.live.store.callsById.size, 0, "and seals no move of its own");
  assert.ok(!r.live.done.some((x) => x.type.startsWith("note_")), "and nothing delivers one (lib/outreach.js sendBuyerEmail has no caller)");
});
