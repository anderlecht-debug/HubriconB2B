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

test("the word rules build the thing meant for 5 of the 17 sentences, another thing for 5, nothing for 7", async () => {
  const heard = { "the thing meant": 0, "another thing": 0, nothing: 0 };
  for (const g of await all()) heard[g.heard]++;
  // 3, 6 and 8 until the rules were taught the two parts built for this round (lib/own_propose.js "supplier", itemFitList):
  // both rules were written with the invented owner's sentence in view, so this counts a part reached, not an ear proven
  assert.deepEqual(heard, { "the thing meant": 5, "another thing": 5, nothing: 7 });
});

test("on the call the product builds two of the wholesaler's four gaps and none of the maker's three from its own answer", async () => {
  const a = await run("ashgrove"), c = await run("corvale");
  assert.deepEqual(a.gaps.filter((g) => g.on_call).map((g) => g.id), ["quiet", "cutting_fluid"]);
  assert.deepEqual(c.gaps.filter((g) => g.on_call).map((g) => g.id), []);
  // the maker's wish for one item was read as every account gone quiet, which happens to serve what the first answer asked
  assert.deepEqual(c.gaps.filter((g) => g.by_another_answer).map((g) => g.id), ["stopped"]);
  assert.equal(a.call.kept, 3);
  // keeping the three makes room for three more, from what Hubris found in the files (it was none before 2026-12-19)
  assert.deepEqual(a.call.proposed_after_keeping, ["Suppliers that went up", "Slow to pay", "Gone quiet"]);
});

test("a gap said after the call is said in the app: of the ten, a list is made ready for five and three of those are the thing meant", async () => {
  for (const key of ["ashgrove", "corvale"]) {
    const months = ledger(await run(key));
    assert.equal(months.length, 6);
    // the call's own builds are counted in month one only
    for (const m of months.slice(1)) { assert.equal(m.said, 1); assert.equal(m.by_product, 0); assert.equal(m.in_app_meant + m.in_app_other + m.in_app_heard, 1); }
    // each gap is counted once: by the product on the call, made ready in the app as the thing meant, by hand only, or no part
    for (const m of months) assert.equal(m.by_product + m.in_app_meant + m.by_hand + m.no_part, m.said, `${key}, month ${m.month}`);
  }
  // across both companies: 2 on the call and 2 in the app that show rows, 1 in the app that waits on a stock count, 8 by
  // hand only, 4 with no part
  const total = (f) => ["ashgrove", "corvale"].reduce((n, key) => n + ledger(runs[key]).reduce((k, m) => k + f(m), 0), 0);
  assert.deepEqual([total((m) => m.by_product), total((m) => m.in_app_shows), total((m) => m.in_app_meant - m.in_app_shows), total((m) => m.by_hand), total((m) => m.no_part)], [2, 2, 1, 8, 4]);
  const later = (await all()).filter((g) => typeof g.when === "number");
  assert.equal(later.length, 10);
  // seven of the ten can be built from the parts by hand, since a supplier's rises and who should be buying an item
  // became parts (lib/own.js supplier_rises, item_fit_pct); three have no part
  assert.equal(later.filter((g) => g.hand).length, 7);
  assert.deepEqual(later.filter((g) => !g.hand).map((g) => g.id), ["quotes", "resin_margin", "zinc_dust"]);
  const ready = later.filter((g) => g.in_app);
  // three are the thing meant: the two parts built for this round, reached by the rules written for them, and the
  // shelves, which show nothing until the owner counts them. The other two are another list
  assert.deepEqual(ready.filter((g) => g.in_app.meant).map((g) => [g.id, g.in_app.name, g.in_app.needs]),
    [["supplier_rises", "Suppliers that went up", null], ["shelves", "Running low", "a stock count"], ["inserts", "Not buying carbide inserts", null]]);
  assert.deepEqual(ready.filter((g) => !g.in_app.meant).map((g) => [g.id, g.in_app.name]), [["resin_margin", "Prices behind cost"], ["new_accounts", "Late on their usual"]]);
  // the other five are kept as said, with nothing built: no rule reads them, though the parts could build three of them
  assert.deepEqual(later.filter((g) => !g.in_app).map((g) => g.id), ["biggest", "quotes", "late_payers", "half_orders", "zinc_dust"]);
  assert.deepEqual(later.filter((g) => !g.in_app && g.hand).map((g) => g.id), ["biggest", "late_payers", "half_orders"]);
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

test("the two parts built for gaps that had none show what is true in the world", async () => {
  const a = await run("ashgrove");
  const rises = a.gaps.find((g) => g.id === "supplier_rises").result.hand;
  assert.equal(rises.empty_files, 0);
  assert.equal(rises.shown_right, 1);
  assert.equal(rises.covered, 1);
  // no trade is stored for an account: the list reads it off what the item's own buyers buy
  const inserts = a.gaps.find((g) => g.id === "inserts").result.hand;
  assert.ok(inserts.shown_right >= 0.8, `of the rows shown, ${inserts.shown_right} are machine shops that never bought inserts`);
  assert.ok(inserts.covered >= 0.5, `it holds ${inserts.covered} of them`);
  // of the 17 gaps, 4 still have no part
  assert.deepEqual((await all()).filter((g) => !g.hand).map((g) => g.id), ["contract_prices", "quotes", "resin_margin", "zinc_dust"]);
});
