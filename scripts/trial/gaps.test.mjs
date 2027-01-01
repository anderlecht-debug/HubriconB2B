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
    assert.ok(gap.spec && g.hand, `${g.id} has a list composed by hand`);
  }
});

test("all 17 sentences build the thing meant", async () => {
  // 5 meant, 5 another thing and 7 nothing before the recipe book was reached from words (2026-12-21). The rules and the
  // ear were written with these sentences in view, so this counts parts reached, not an ear proven: scripts/trial/ear.mjs
  // measures the ear on sentences it was never shown
  assert.deepEqual((await all()).filter((g) => g.heard !== "the thing meant").map((g) => [g.id, g.heard, g.heard_as]), []);
});

test("on the call the product builds every gap the two owners named, each from its own answer", async () => {
  const a = await run("ashgrove"), c = await run("corvale");
  assert.deepEqual(a.gaps.filter((g) => g.on_call).map((g) => g.id), ["contract_prices", "quiet", "late_invoices", "cutting_fluid"]);
  assert.deepEqual(c.gaps.filter((g) => g.on_call).map((g) => g.id), ["stopped", "price_sheets", "zinc"]);
  for (const r of [a, c]) assert.deepEqual(r.gaps.filter((g) => g.by_another_answer), []);
  assert.deepEqual([a.call.kept, c.call.kept], [4, 3]);
  // keeping them makes room for three more, from what Hubris found in the files
  assert.deepEqual(a.call.proposed_after_keeping, ["Prices behind cost", "Suppliers that went up", "Slow to pay"]);
});

test("a gap said after the call is said in the app: of the ten, the reader hears nine as the list that was meant, three of them waiting on a file or a fact, and makes nothing of quotes, which no file holds", async () => {
  for (const key of ["ashgrove", "corvale"]) {
    const months = ledger(await run(key));
    assert.equal(months.length, 6);
    // the call's own builds are counted in month one only
    for (const m of months.slice(1)) { assert.equal(m.said, 1); assert.equal(m.by_product, 0); assert.equal(m.in_app_meant + m.in_app_other + m.in_app_heard, 1); }
    // each gap is counted once: by the product on the call, made ready in the app as the thing meant, or by hand only
    for (const m of months) assert.equal(m.by_product + m.in_app_meant + m.by_hand, m.said - (key === "ashgrove" && m.month === 6 ? 1 : 0), `${key}, month ${m.month}`);
  }
  const later = (await all()).filter((g) => typeof g.when === "number");
  assert.equal(later.length, 10);
  assert.deepEqual(later.filter((g) => !g.in_app?.meant).map((g) => g.id), ["quotes"]);
  assert.deepEqual(later.filter((g) => g.in_app?.needs).map((g) => [g.id, g.in_app.needs]), [
    ["shelves", "a stock count"],
    ["resin_margin", "what your products are made of, added on each item's page in Your business"], ["zinc_dust", "a stock count of your materials"]]);
});

test("the lists the product builds from the owners' words show what is true in the world", async () => {
  const share = Object.fromEntries((await all()).filter((g) => g.result.product?.shown_right != null).map((g) => [g.id, g.result.product.shown_right]));
  // of the rows Today shows, on one seed's first month of files; docs/build/PROVING.md has six months on three seeds
  for (const id of ["contract_prices", "late_invoices", "price_sheets", "biggest", "new_accounts"]) assert.equal(share[id], 1, id);
  for (const [id, x] of Object.entries(share)) assert.ok(x >= 0.6, `${id}: ${x}`);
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
});
