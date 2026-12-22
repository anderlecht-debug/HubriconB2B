// The numbers an owner says out loud (lib/figures_said.js) and the list that carries them (lib/own_propose.js). A list
// drawn at a line the owner did not say is another list. On Henderson Supply's invented files; every sentence is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { figuresSaid } from "./figures_said.js";
import { proposeForGaps } from "./own_propose.js";

const { files } = build();
const ROWS = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, AS_OF = ROWS.reduce((m, r) => (r.when > m ? r.when : m), "");
const made = (words) => proposeForGaps({ inputs: { rows: ROWS, own: [] }, asOf: AS_OF, gaps: [{ id: "g", words }] })[0] ?? null;
const said = (words) => Object.fromEntries(Object.entries(figuresSaid(words)).filter(([, v]) => v != null));

test("a number, a share, a count, a stretch and a day are read as an owner says them, and a number that is no line is left alone", () => {
  for (const [words, want] of [
    ["Somebody can go two months without buying a thing", { days: 60 }], ["who hasn't ordered in 45 days", { days: 45 }], ["more than a couple of weeks without an order", { days: 14 }],
    ["still not paid a month after they were due", { days: 30 }], ["Every Friday, who bought 20% less", { pct: 20, weekday: 5 }], ["orders half what they normally do", { pct: 50 }],
    ["my twenty biggest accounts this quarter", { top: 20, period: 90 }], ["top 10 customers", { top: 10 }], ["everyone who ordered in the past week", { period: 7 }], ["the last 90 days", { period: 90 }],
    ["show me every morning", { weekday: "day" }],
    ["We lost a week of production", {}], ["I pay $499 a month for it", {}], ["one of my top accounts", {}], ["in a while", {}], ["I opened the shop 12 years ago", {}], ["My 3 reps", {}]]) {
    assert.deepEqual(said(words), want, words);
  }
});

test("the list carries the number the owner said", () => {
  const own = (words) => { const { name: _n, asked: _a, ...o } = made(words)?.own ?? {}; return o; };
  assert.deepEqual(own("Who hasn't ordered in 45 days?"), { measure: "days_since_order", op: "over", value: 45, every: "day" });
  assert.deepEqual(own("Every Tuesday show me who's ordering 30% less than usual"), { measure: "spend_change_pct", op: "under", value: -30, every: 2 });
  assert.deepEqual(own("Which invoices are more than 30 days past due?"), { recipe: "late_invoices", inputs: { late_by: 30 }, every: 5 });
  assert.deepEqual(own("Who takes more than 60 days to pay?"), { recipe: "slow_payers", inputs: { days: 60 }, every: 5 });
  assert.deepEqual(own("Who are my ten biggest accounts this month?"), { recipe: "biggest", inputs: { days: 30, top: 10 }, every: 1 });
  assert.equal(own("Which suppliers raised prices more than 5 percent?").inputs.pct, 5);
  assert.deepEqual(made("Who hasn't bought fryer oil in 45 days?").own.inputs, { item: "FRY35", days: 45 });
  // with no number said, each list keeps the line it is written with
  assert.deepEqual(own("I keep a spreadsheet of who hasn't ordered lately").inputs, { days: 7 });
});

test("who ordered lately is not who stopped", () => {
  assert.deepEqual([made("Give me everyone who ordered in the past week so I can thank them.").own].map((o) => [o.name, o.measure, o.op, o.value]), [["Ordered in the last 7 days", "days_since_order", "under", 8]]);
});

test("a customer named is the only one on the list; a word that is part of many names is nobody's", () => {
  const who = ROWS[0].who, p = made(`Let me know if ${who} ever goes more than three weeks without an order.`);
  assert.deepEqual([p.own.measure, p.own.value, p.own.accounts], ["days_since_order", 21, [who]]);
  const usual = made(`Tell me if ${who} slows down their orders`);
  assert.deepEqual(usual.own.accounts, [who]);
  assert.equal(made("Tell me when a restaurant stops ordering").own.accounts, undefined);
});
