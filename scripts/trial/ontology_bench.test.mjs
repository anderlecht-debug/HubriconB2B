// The ontology's bench (scripts/trial/ontology_bench.mjs; docs/build/ONTOLOGY.md, "Measured"): the 17 gaps of round
// three, each built from the recipe book and judged against the invented world. Two months of seed 101 here; the
// numbers ONTOLOGY.md quotes are six months on three seeds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runBench } from "./ontology_bench.mjs";
import { COMPANIES } from "./companies.mjs";

const runs = Object.values(COMPANIES).map((company) => runBench({ company, seed: 101, months: 2 }));
const gaps = runs.flatMap((r) => r.gaps);

test("every one of the 17 gaps builds from a recipe; 14 are judged, and the 3 the world cannot judge say why", () => {
  assert.equal(gaps.length, 17);
  assert.deepEqual(gaps.filter((g) => g.judged === false).map((g) => g.id).sort(), ["quotes", "shelves", "zinc_dust"]);
  for (const g of gaps.filter((x) => x.judged === false)) assert.ok(g.why, g.id);
});

test("the reports are exact, and the prices left behind by mistake are all true", () => {
  const by = Object.fromEntries(gaps.map((g) => [g.id, g]));
  for (const id of ["late_invoices", "biggest", "new_accounts"]) assert.equal(by[id].true, 1, id);
  assert.equal(by.contract_prices.true, 1, "every price it shows was left behind by mistake");
  assert.ok(by.contract_prices.holds > 0.5);
});
