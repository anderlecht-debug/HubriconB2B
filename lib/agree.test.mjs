// One customer reads the same wherever an owner meets them: their page, search, the statement, the past due lists, Today, the
// downloads and the connector give one sum owed, one sum past due and one last order (scripts/trial/agree.mjs). Held on the
// invented shops whose invoices carry freight, fees, finance charges and money off (lib/charges_company.mjs), beside the truth
// counted from each line's own mark, and on the company that sends a lot back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { apart, companies, monthsOf, saysOf } from "../scripts/trial/agree.mjs";

for (const c of companies([])) if (/^(goods|freight|service|returns)/.test(c.name)) test(`every screen says the same of every customer: ${c.name}`, async () => {
  const says = await saysOf(c.byKind);
  assert.ok(says.length > 5);
  assert.deepEqual(apart(says, c.truth), []);
  assert.deepEqual(apart(monthsOf(c.byKind)), [], "and every month comes to the same wherever it is added up");
});

test("two places that differ are told apart, and so is one that is wrong everywhere", () => {
  const x = { who: "A", owes: { page: 127, search: 92 }, late: { page: 0 }, last: { page: "2026-06-30" } };
  assert.equal(apart([x]).length, 1);
  assert.deepEqual(apart([{ ...x, owes: { page: 92, search: 92 } }], () => ({ owes: 127, late: 0, last: "2026-06-30" })), ["A, owes: page 92, search 92; in truth 127"]);
});
