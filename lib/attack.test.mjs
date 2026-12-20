// Attack (docs/history/SPEC.md sections 7.4 and 7.6, task 4), on Henderson Supply: the planted slipping and
// lapsed accounts are found and ranked, the won-back account is known, and the cross-sell is the one planted.
// Expected answers come from golden.json.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { attack } from "./attack.js";

const { files, golden } = build();
const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const setup = JSON.parse(files[`${PREFIX}setup.json`]);
const run = attack({ rows, setup, asOf: golden.fixed_day });

test("the planted accounts are found, ranked, and each has its state for the tree", () => {
  assert.equal(run.states[golden.slipping.account], "slipping");
  assert.equal(run.states[golden.lost.account], "lost");
  assert.equal(run.states[golden.won_back.account], "won back");
  assert.equal(run.states[golden.healthy.account], "healthy");
  const kinds = run.finds.filter((f) => f.kind !== "cross_sell");
  assert.deepEqual(kinds.map((f) => f.who), [golden.slipping.account, golden.lost.account]);
});

test("the cross-sell is the planted one: Joe's Diner and the fryer oil places like it buy", () => {
  const joe = run.finds.filter((f) => f.kind === "cross_sell" && f.who === golden.healthy.account);
  assert.ok(joe.some((f) => /Fryer oil/.test(f.product)), JSON.stringify(joe.map((f) => f.product)));
  // the owner reads the move as a sentence: the product as a person says it, not the catalogue's "Fryer oil, 35 lb"
  assert.ok(joe.some((f) => f.move === `Offer ${golden.healthy.account} fryer oil.`), JSON.stringify(joe.map((f) => f.move)));
  assert.ok(!run.finds.some((f) => f.kind === "cross_sell" && f.who === golden.lost.account), "never to a lost account");
});
