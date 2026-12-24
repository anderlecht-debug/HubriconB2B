// One customer reads the same wherever an owner meets them: their page, search, the statement, the past due lists, Today, the
// downloads and the connector give one sum owed, one sum past due and one last order (scripts/trial/agree.mjs). Held on the
// invented shops whose invoices carry freight, fees, finance charges and money off (lib/charges_company.mjs), beside the truth
// counted from each line's own mark, and on the company that sends a lot back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { answered, apart, companies, monthsOf, saysOf } from "../scripts/trial/agree.mjs";

for (const c of companies([])) if (/^(goods|freight|service|returns)/.test(c.name)) test(`every screen says the same of every customer: ${c.name}`, async () => {
  const says = await saysOf(c.byKind);
  assert.ok(says.length > 5);
  assert.deepEqual(apart(says, c.truth), []);
  assert.deepEqual(apart(monthsOf(c.byKind)), [], "and every month comes to the same wherever it is added up");
});

// shops whose main line is the work or the delivery, discounts said by the unit, money down, and credits bigger than what is owed:
// nothing untrue shows without a note, and once the owner has said what the names are, nothing is untrue
for (const c of companies([])) if (/^(labor|delivery|terms|riders)/.test(c.name)) test(`before an answer what isn't so says why, and after it all is so: ${c.name}`, async () => {
  assert.deepEqual(apart(await saysOf(c.byKind), c.truth, { unsaid: true }), []);
  const { byKind, asked } = answered(c.byKind, c.raw);
  assert.ok(asked.length <= 10, `${asked.length} names asked about`);
  if (/^(terms|riders)/.test(c.name)) assert.ok(asked.some((x) => x.as !== x.right), "one of them is read wrong at first, or this proves nothing");
  assert.deepEqual(apart(await saysOf(byKind), c.truth), []);
  assert.deepEqual(apart(monthsOf(byKind)), []);
});

test("a figure that isn't so is told apart unless the screen it is on says what it rests on", () => {
  const x = (said) => ({ who: "A", owes: {}, late: {}, last: { page: "2026-06-30" }, back: {}, notes: { last: { page: said }, back: {} } }), truth = () => ({ owes: 0, late: 0, last: "2026-05-01", back: 0 });
  assert.equal(apart([x(false)], truth, { unsaid: true }).length, 1);
  assert.equal(apart([x(true)], truth, { unsaid: true }).length, 0);
  assert.equal(apart([x(true)], truth).length, 1, "and after an answer a note is no excuse");
});

test("two places that differ are told apart, and so is one that is wrong everywhere", () => {
  const x = { who: "A", owes: { page: 127, search: 92 }, late: { page: 0 }, last: { page: "2026-06-30" } };
  assert.equal(apart([x]).length, 1);
  assert.deepEqual(apart([{ ...x, owes: { page: 92, search: 92 } }], () => ({ owes: 127, late: 0, last: "2026-06-30" })), ["A, owes: page 92, search 92; in truth 127"]);
});
