// Round three of the proving ground (scripts/trial/gaps.mjs; docs/build/PROVING.md): an invented owner's gaps, put to
// the product. These hold what PROVING.md says the round found. When the product learns to hear or build more, one of
// them fails: change PROVING.md with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GAPS, ledger, runGaps } from "./gaps.mjs";
import { COMPANIES } from "./companies.mjs";

const runs = {};
const run = async (key) => (runs[key] ??= await runGaps({ company: COMPANIES[key], seed: 101, months: 1 }));
const all = async () => [...(await run("ashgrove")).gaps, ...(await run("corvale")).gaps];

test("every list composed by hand is one the product's own check accepts", async () => {
  for (const g of await all()) {
    const gap = Object.values(GAPS).flat().find((x) => x.id === g.id);
    assert.equal(g.refused, null, `${g.id}: ${g.refused}`);
    assert.equal(Boolean(g.hand), Boolean(gap.spec), `${g.id} has a spec and no list, or a list and no spec`);
    if (!gap.spec) assert.ok(gap.none, `${g.id} says why no part serves it`);
  }
});

test("the word rules build the thing meant for 3 of the 17 sentences, another thing for 6, nothing for 8", async () => {
  const heard = { "the thing meant": 0, "another thing": 0, nothing: 0 };
  for (const g of await all()) heard[g.heard]++;
  assert.deepEqual(heard, { "the thing meant": 3, "another thing": 6, nothing: 8 });
});

test("on the call the product builds two of the wholesaler's four gaps and none of the maker's three from its own answer", async () => {
  const a = await run("ashgrove"), c = await run("corvale");
  assert.deepEqual(a.gaps.filter((g) => g.on_call).map((g) => g.id), ["quiet", "cutting_fluid"]);
  assert.deepEqual(c.gaps.filter((g) => g.on_call).map((g) => g.id), []);
  // the maker's wish for one item was read as every account gone quiet, which happens to serve what the first answer asked
  assert.deepEqual(c.gaps.filter((g) => g.by_another_answer).map((g) => g.id), ["stopped"]);
  assert.equal(a.call.kept, 3);
  assert.deepEqual(a.call.proposed_after_keeping, []);
});

test("a gap said after the call is said in the app: of the ten, a list is made ready for four and one of those is the thing meant", async () => {
  for (const key of ["ashgrove", "corvale"]) {
    const months = ledger(await run(key));
    assert.equal(months.length, 6);
    // the call's own builds are counted in month one only
    for (const m of months.slice(1)) { assert.equal(m.said, 1); assert.equal(m.by_product, 0); assert.equal(m.in_app_meant + m.in_app_other + m.in_app_heard, 1); }
  }
  const later = (await all()).filter((g) => typeof g.when === "number");
  assert.equal(later.length, 10);
  assert.equal(later.filter((g) => g.hand).length, 5);
  assert.equal(later.filter((g) => !g.hand).length, 5);
  const ready = later.filter((g) => g.in_app);
  // the one that is the thing meant shows nothing until the owner counts the shelves; the other three are another list
  assert.deepEqual(ready.filter((g) => g.in_app.meant).map((g) => [g.id, g.in_app.name, g.in_app.needs]), [["shelves", "Running low", "a stock count"]]);
  assert.deepEqual(ready.filter((g) => !g.in_app.meant).map((g) => [g.id, g.in_app.name]), [["inserts", "Carbide inserts watch"], ["resin_margin", "Prices behind cost"], ["new_accounts", "Late on their usual"]]);
  // the other six are kept as said, with nothing built: no rule reads them
  assert.deepEqual(later.filter((g) => !g.in_app).map((g) => g.id), ["supplier_rises", "biggest", "quotes", "late_payers", "half_orders", "zinc_dust"]);
});

test("a report built from the parts matches the world's books line for line", async () => {
  const late = (await run("ashgrove")).gaps.find((g) => g.id === "late_invoices").result.hand;
  assert.ok(late.rows > 0);
  assert.equal(late.shown_right, 1);
  assert.equal(late.covered, 1);
  const opened = (await run("corvale")).gaps.find((g) => g.id === "new_accounts").result.hand;
  assert.equal(opened.all_right, 1);
  assert.equal(opened.covered, 1);
});

test("the list the product builds from a maker's price sheets shows nothing", async () => {
  const kept = (await run("corvale")).call.kept_lists.find((k) => k.name === "Prices behind cost");
  assert.equal(kept.rows_a_week, 0);
  assert.equal(kept.empty_weeks, kept.weeks);
});
