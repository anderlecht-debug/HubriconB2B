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

test("an item is one item however its code is typed, and before it had a code; a credit or a free sample is no purchase", () => {
  const iso = (n) => new Date(Date.UTC(2026, 0, 5) + n * 86400000).toISOString().slice(0, 10);
  const line = (i, code, what, more = {}) => ({ line: i + 2, who: "Acme", when: iso(i * 7), invoice: `A${i}`, code, what, qty: 100, unitCents: 500, cents: 50000, ...more });
  const of = (f) => Array.from({ length: 8 }, (_, i) => line(i, ...f(i)));
  const stopped = (rows) => attack({ rows }).finds.filter((f) => f.kind === "item_stopped").map((f) => f.item);
  assert.deepEqual(stopped(of((i) => [i < 4 ? "nut-1" : "NUT-1", "Hex nut"])), []);
  assert.deepEqual(stopped(of((i) => [i < 4 ? undefined : "NUT", "Hex nut"])), []);
  assert.deepEqual(stopped(of((i) => [undefined, i < 4 ? "Hex nut" : "HEX NUT"])), []);
  // two items of one name: a line with no code could be for either, so it is its own
  assert.deepEqual(stopped([...of((i) => [i < 4 ? undefined : "NUT", "Hex nut"]), line(7, "NUT-2", "Hex nut")]), ["Hex nut"]);
  assert.deepEqual(stopped(of((i) => (i < 4 ? ["NUT", "Hex nut"] : ["BLT", "Bolt"]))), ["NUT"]);
  // it came back only as a return written with a positive amount: it has still stopped
  assert.deepEqual(stopped([...of((i) => (i < 4 ? ["NUT", "Hex nut"] : ["BLT", "Bolt"])), line(7, "NUT", "Hex nut", { qty: -2, unitCents: -500, cents: 1000 })]), ["NUT"]);
});

test("asked twice, the second answer is the same whatever was done to the first; other accounts, day or rows give their own", () => {
  const ask = (more = {}) => attack({ rows, setup, asOf: golden.fixed_day, ...more }), was = structuredClone(ask()), got = ask();
  got.finds.splice(0, 3);
  for (const f of got.finds) f.evidence.lines.length = 0;
  got.states[golden.healthy.account] = "changed";
  assert.deepEqual(ask(), was);
  assert.ok(!ask({ setup: { ...setup, accounts: [] } }).finds.some((f) => f.kind === "cross_sell"), "without the kinds of business, no cross-sell");
  assert.notDeepEqual(ask({ asOf: "2026-06-30" }).states, was.states);
  const fewer = ask({ rows: rows.filter((r) => r.who !== golden.lost.account) });
  assert.equal(fewer.states[golden.lost.account], undefined);
  assert.deepEqual(ask({ file: "other.csv" }).finds.map((f) => f.evidence.file), was.finds.map(() => "other.csv"));
});
