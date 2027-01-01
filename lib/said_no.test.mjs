// The same list asked for in other words is the same list, and one that differs is not (lib/said_no.js). Invented lists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { noTo, whatItIs, withNo } from "./said_no.js";
import { recipe } from "./tool_recipes.js";

const AT = "2026-06-13T12:00:00.000Z", later = (n) => new Date(Date.parse(AT) + n * 86400000).toISOString();
const past = (n) => ({ field: "days_past_due", op: ">", value: n }), open = { field: "open", op: "=", value: true };
const late = (over, x = {}) => ({ name: "Owes", asked: "who owes me", every: "day", query: { table: "orders", where: [open, past(over)] }, ...x });
const owing = (name, label, formula, x = {}) => ({ name: label, asked: label, every: "day", tool: { name: label, words: label, of: "customer", where: [], filters: [], blocks: [
  { id: name.slice(0, 3), block: "calculation", of: "customer", name, unit: "$", formula }, { id: "f", block: "figures", figures: [{ label, measure: { op: "sum", property: name }, where: [] }] },
  { id: "t", block: "table", show: ["account", name], sort: [{ by: name, dir: "desc" }], limit: 20, ...x }] } });
const add = (a, b) => ({ op: "+", a: { property: a }, b: { property: b } });

test("other words, another order of the same conditions and other names for a figure are the same list", () => {
  assert.equal(whatItIs(late(30)), whatItIs({ ...late(30), name: "Money out", asked: "who has not paid", query: { where: [past(30), open], table: "orders" } }));
  assert.equal(whatItIs(owing("owed_usd", "Owed", add("open_usd", "late_usd"))), whatItIs(owing("money_out", "Money out", add("late_usd", "open_usd"))));
});
test("a list that differs in what it is may be asked", () => {
  const one = whatItIs(late(30)), tool = whatItIs(owing("owed_usd", "Owed", add("open_usd", "late_usd")));
  for (const o of [late(14), late(30, { every: 1 }), late(30, { query: { table: "orders", where: [open] } })]) assert.notEqual(whatItIs(o), one);
  assert.notEqual(whatItIs(owing("owed_usd", "Owed", add("open_usd", "sales_usd"))), tool, "another sum under the same name");
  assert.notEqual(whatItIs(owing("owed_usd", "Owed", add("open_usd", "late_usd"), { show: ["account"] })), tool);
});
test("a recipe and the tool it stands for are one list", () => {
  const { tool } = recipe("prices_behind", {}, {});
  assert.ok(tool);
  assert.equal(whatItIs({ name: "A", every: "day", recipe: "prices_behind", inputs: {} }), whatItIs({ name: "B", every: "day", tool: { ...tool, name: "B" } }));
});
test("a no holds for thirty days, and then it may be asked again", () => {
  const setup = withNo({ keep: 1, ai_refused: [{ is: "old", at: later(-31) }] }, late(30), AT);
  assert.deepEqual([setup.keep, setup.ai_refused.length], [1, 1]);
  assert.equal(noTo(setup, late(30, { asked: "money not in" }), later(29)), AT);
  assert.equal(noTo(setup, late(30), later(31)), null);
  assert.equal(noTo(setup, late(14), later(1)), null);
  assert.equal(noTo({ ai_refused: "junk" }, late(14), later(1)), null);
});
