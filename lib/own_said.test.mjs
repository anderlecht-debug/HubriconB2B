// What a fresh reader of the ear's lists found on 2026-12-21, each held here: a list shows the side of the line the owner
// said, the number they said, no more than they asked for, and nothing the file is too short to show. On Henderson
// Supply's invented files; every sentence is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importBills } from "./bill_import.js";
import { importInvoices } from "./importer.js";
import { figuresSaid } from "./figures_said.js";
import { gapsView } from "./owner_gaps.js";
import { ownResult, ownSaid, readOwn, sameList } from "./own.js";
import { keepProposal, proposeForGaps } from "./own_propose.js";
import { builtScreen } from "./owner_tool.js";
import { MAX_FOLLOWED, checkTool } from "./tool.js";
import { recipe } from "./tool_recipes.js";

const { files } = build();
const ROWS = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, AS_OF = ROWS.reduce((m, r) => (r.when > m ? r.when : m), "");
const BILLS = importBills(files[Object.keys(files).find((n) => n.includes("bill"))]).rows;
const INPUTS = { rows: ROWS, bills: BILLS, own: [] };
const made = (words, inputs = INPUTS) => proposeForGaps({ inputs, asOf: AS_OF, gaps: [{ id: "g", words }] })[0] ?? null;
const since = (day) => ({ ...INPUTS, rows: ROWS.filter((r) => r.when >= day) });
const read = (raw) => readOwn({ name: "A list", asked: "Asked", ...raw }, { rows: ROWS });

test("the other side of a line is its own list, or none: never the opposite of what was asked", () => {
  const pays = made("Who pays in under 10 days?");
  assert.deepEqual([pays.own.measure, pays.own.op, pays.own.value], ["days_to_pay", "under", 10]);
  const bought = made("Who bought fryer oil in the last 30 days?");
  assert.deepEqual([bought.name, bought.own.measure, bought.own.op], ["Bought fryer oil, last 30 days", "days_since_item", "under"]);
  const first = new Date(Date.parse(AS_OF) - 30 * 86400000).toISOString().slice(0, 10);
  assert.equal(bought.total, new Set(ROWS.filter((r) => r.code === "FRY35" && r.when >= first).map((r) => r.who)).size, "everyone it is on an invoice of, once or often");
  assert.equal(made("Show me invoices under 30 days late"), null);
  assert.equal(made("Which suppliers have not raised prices in the last year?"), null);
  // it asks for both halves, so since 2026-12-22 the list is the items whose cost went up and price did not; before, only the suppliers
  assert.equal(made("My vendor raised prices and I have not raised mine").own.recipe, "cost_up_price_not");
  const more = made("Who is spending 20% more than usual?");
  assert.deepEqual([more.own.measure, more.own.op, more.own.value], ["spend_change_pct", "over", 20]);
});

test("a number is read whole, however it is said", () => {
  for (const [words, days] of [["twenty-one days late", 21], ["a hundred and twenty days late", 120], ["thirty-five days without an order", 35], ["who hasn't ordered in thirty-five days", 35],
    ["1.5 months without an order", 45], ["a month and a half without an order", 45], ["over 1,000 days without an order", 1000], ["half a year without an order", 180]]) assert.equal(figuresSaid(words).days, days, words);
  assert.equal(figuresSaid("spending 12.5% less").pct, 12.5);
  assert.equal(figuresSaid("my top twenty-five customers").top, 25);
  // half of the owner's own day is no share of what a customer buys
  for (const words of ["Half my day goes to chasing people who haven't ordered", "I spend half my Friday calling customers who stopped ordering"]) {
    assert.equal(figuresSaid(words).pct, null, words);
    assert.equal(made(words).own.recipe, "gone_quiet", words);
  }
});

test("the top five are five, on Today and on their own screen", () => {
  const p = made("Who are my top 5 customers this quarter?");
  assert.deepEqual([p.name, p.total], ["Top 5 customers", 5]);
  assert.match(builtScreen({ ...INPUTS, own: [p.own] }, { tool: p.name }), /5 of 5 customers/);
});

test("the days in a list's name are the days in its sentence", () => {
  const p = made("Give me everyone who ordered in the last 7 days");
  assert.equal(p.name, "Ordered in the last 7 days");
  assert.match(p.said, /in the last 7 days/);
});

test("a file too short to compare is not compared, and nobody on its first pages is called new", () => {
  const biggest = read({ recipe: "biggest" }).own, short = ownResult(biggest, since("2026-08-02"), AS_OF, { max: 50 }), whole = ownResult(biggest, INPUTS, AS_OF, { max: 50 });
  assert.ok(short.total && short.rows.every((r) => !/before|%/.test(r.says)), short.rows[0].says);
  assert.match(whole.rows[0].says, /before/);
  const opened = read({ recipe: "opened" }).own, half = ownResult(opened, since("2026-06-01"), AS_OF, { max: 50 });
  assert.ok(half.total < 5, `${half.total} opened`);
  assert.match(ownSaid(opened), /at least 90 days after your invoices start/);
  assert.match(ownResult(opened, since("2026-09-15"), AS_OF).needs, /go back more than 120 days/);
});

test("two lists that differ by a number are two lists, each by its own name", () => {
  const thirty = made("Which invoices are more than 30 days late?"), own = [{ ...thirty.own, proposed: thirty.key }];
  const inputs = { ...INPUTS, own }, gaps = [{ id: "h", words: "Which invoices are more than 60 days late?", at: `${AS_OF}T00:00:00Z` }];
  const [sixty] = proposeForGaps({ inputs, asOf: AS_OF, gaps });
  assert.notEqual(sixty.name, thirty.name);
  const { asked: _asked, item_named: _named, ...picked } = sixty.own;
  assert.equal(gapsView({ gaps: [{ ...gaps[0], picked }], inputs, asOf: AS_OF, own }).gaps[0].state, "ready", "once they press it, it is not taken for the one that is on");
  assert.equal(keepProposal(own, sixty.key, [sixty]).list.length, 2);
  // the same name kept for something else: the new one takes a number, and both can be kept
  const other = [{ ...read({ measure: "days_since_order", op: "over", value: 5 }).own, name: sixty.name }];
  assert.equal(proposeForGaps({ inputs: { ...INPUTS, own: other }, asOf: AS_OF, gaps })[0].name, `${sixty.name} (2)`);
  assert.ok(sameList({ recipe: "biggest", inputs: { top: 5, days: 30 }, name: "A" }, { recipe: "biggest", inputs: { days: 30, top: 5 }, name: "B" }));
});

test("a recipe's numbers stay inside what they can mean", () => {
  for (const [id, inputs] of [["biggest", { days: -5 }], ["biggest", { top: 0 }], ["biggest", { days: 1.5 }], ["biggest", { days: 1e9 }], ["ordering_less", { weeks: 60 }], ["ordering_less", { pct: 20 }]]) assert.match(recipe(id, inputs).say, /from -?\d+ to -?\d+/, JSON.stringify(inputs));
  assert.ok(recipe("supplier_rises", { pct: 2.5 }).tool);
  assert.ok(recipe("late_invoices", { late_by: 0 }).tool);
});

test("a tool that looks through too much is stopped, and the rest of the page is not held up", () => {
  const path = ["line_item", "line_item", "has_line", "has_line", "line_item"];
  const { own } = read({ tool: { name: "Heavy", of: "order_line", blocks: [{ id: "c", block: "calculation", name: "n", formula: { count: { path } } }, { id: "t", block: "table", show: ["account", "n"], sort: [{ by: "n", dir: "desc" }] }] } });
  const at = performance.now(), r = ownResult(own, INPUTS, AS_OF);
  assert.deepEqual([r.total, r.rows], [0, []]);
  assert.match(r.needs, /too much of your files/);
  assert.ok(performance.now() - at < 5000, `stopped inside ${MAX_FOLLOWED} links`);
});

test("names every object carries are no kind, property, block or recipe", () => {
  for (const spec of [{ of: "constructor" }, { of: "customer", show: ["constructor"] }, { of: "customer", block: "constructor" }]) {
    const c = checkTool({ name: "X", of: spec.of, blocks: [{ id: "t", block: spec.block ?? "table", show: spec.show ?? ["account"] }] });
    assert.ok(c.say, JSON.stringify(spec));
  }
  assert.match(recipe("constructor").say, /There is no recipe/);
});

test("invoices with no dates say so, and the screen a list is kept from has a place to say it was kept", () => {
  const rows = ROWS.slice(0, 50).map((r) => ({ ...r, when: null })), own = [read({ recipe: "gone_quiet" }).own];
  assert.match(builtScreen({ rows, own }, { tool: "A list" }), /invoices with a date on each/);
  assert.match(builtScreen({ ...INPUTS, own }, { tool: "A list" }), /data-yours-said/);
});
