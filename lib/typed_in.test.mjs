// Figures that are typed in and not read from the owner's files (lib/typed_in.js), wherever they are shown. Invented companies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SHARED, ontologyOf } from "./ontology.js";
import { ownResult, ownSaid } from "./own.js";
import { checkTool, runTool } from "./tool.js";
import { RECIPES, recipe } from "./tool_recipes.js";
import { toolScreen } from "./tool_page.js";
import { rowsOnLists } from "./work.js";
import { asMade, typedIn, typedNote } from "./typed_in.js";
import { listOut } from "./get_out.js";
import { seatOf } from "./access.js";

const row = (when, who, cents, line, order) => ({ when, who, what: "Widget", code: "W1", qty: 1, unitCents: cents, cents, order, invoice: order, due: when, paid: null, line });
const rows = [row("2026-04-01", "Made-Up One", 10000, 2, "1"), row("2026-05-20", "Made-Up Two", 20000, 3, "2"), row("2026-06-01", "Made-Up Three", 30000, 4, "3")];
const tool = (formula, { name = "overdue_balance_usd", more = [] } = {}) => { const got = checkTool({ name: "Owed to you", of: "customer", blocks: [...more, { id: "c", block: "calculation", name, unit: "$", formula }, { id: "f", block: "figures", figures: [{ label: "All of it", measure: { op: "sum", property: name } }] }, { id: "t", block: "table", show: ["account", name] }] }); assert.ok(got.tool, got.say); return got.tool; };
const how = (formula, more) => typedIn(tool(formula, more), SHARED).get("overdue_balance_usd")?.how ?? null;
const n = (number) => ({ number }), p = (property) => ({ property }), op = (o, a, b) => ({ op: o, a, b }), sales = p("spend_usd");

test("a formula that comes to one number whatever the files say is typed in, however it is dressed", () => {
  for (const f of [n(5000), op("+", op("*", sales, n(0)), n(5000)), op("+", op("-", sales, sales), n(5000)), op("or", n(5000), sales), op("+", op("*", sales, n(0.0000001)), n(5000)), op("/", op("*", sales, n(5000)), sales)]) assert.equal(how(f), "all", JSON.stringify(f));
  const first = { id: "b", block: "calculation", name: "base", unit: "$", formula: n(5000) };
  assert.equal(how(op("+", p("base"), n(0)), { more: [first] }), "all", "one that stands on another typed number");
  assert.equal(how({ max: { path: ["places"], property: "spare" } }, { more: [{ id: "b", block: "calculation", of: "order", name: "spare", formula: n(5000) }] }), "all", "a typed number read off their orders");
});

test("one read from the files is not, and a number typed beside what is read says which", () => {
  for (const f of [sales, op("*", sales, n(1)), op("+", sales, n(0)), op("or", sales, n(0)), { count: { path: ["places"] } }, op("/", sales, { count: { path: ["places"] } }), { sum: { path: ["places"], property: "total_usd" } }]) assert.equal(how(f), null, JSON.stringify(f));
  assert.equal(how(op("or", sales, n(5000))), "gaps");
  // times three is as made up as plus five thousand: every customer's figure is three times what the files say
  for (const f of [op("-", n(5000), sales), op("+", sales, n(5000)), op("*", sales, n(3)), op("*", n(100), sales), op("/", sales, n(0.1)), op("*", sales, n(0.004)), op("pct", sales, n(5000)), op("*", { days_since: p("last_order") }, n(1000)), op("*", { count: { path: ["places"] } }, n(5000))]) assert.equal(how(f), "part", JSON.stringify(f));
  const each = { more: [{ id: "b", block: "calculation", of: "order", name: "each", formula: n(5000) }] };
  assert.equal(how({ sum: { path: ["places"], property: "each" } }, each), "part", "a typed number for each order, added up");
  const t = tool(op("+", op("*", sales, n(3)), n(5000)));
  assert.match(typedNote(t, SHARED), /^Overdue balance is worked out with numbers typed in \(5,000 and 3\), so it is not what your files say on their own\.$/);
});

test("a percent the app writes is a change of unit; the same sums from the owner's own AI are marked", () => {
  const share = checkTool({ name: "Share", of: "customer", blocks: [{ id: "c", block: "calculation", name: "share_pct", unit: "%", formula: op("*", op("/", sales, p("open_usd")), n(100)) }] }).tool;
  assert.equal(typedIn(asMade(share, {}), SHARED).size, 0);
  assert.equal(typedIn(asMade(share, { proposed: "ai:1" }), SHARED).get("share_pct").how, "part");
  assert.equal(typedIn(asMade(tool(op("*", sales, n(100))), {}), SHARED).get("overdue_balance_usd").how, "part", "a hundred times their dollars is no percent");
  for (const id of ["margin_fell", "ordering_less"]) {
    const ours = recipe(id).tool, theirs = checkTool(JSON.parse(JSON.stringify(ours))).tool;
    assert.equal(typedIn(ours, SHARED).size, 0, id);
    assert.ok(typedIn(asMade(theirs, { proposed: "ai:1" }), SHARED).size, `${id}, sent by their AI as its own`);
  }
});

test("a figure worked out with a typed number says so on the list, on Today and in the file, and adds up to nothing", () => {
  const own = { name: "Spend", asked: "spend", every: "day", tool: tool(op("*", sales, n(3)), { name: "three_times_usd" }) }, inputs = { rows, bills: [], own: [own], setup: {} };
  for (const x of ownResult(own, inputs, "2026-06-01").rows) assert.match(x.says, /\(worked out with a number typed in\)/);
  const screen = toolScreen(runTool(own.tool, ontologyOf(inputs)));
  assert.match(screen, /<th scope="col"[^>]*>Three times \(worked out with a number typed in\)/);
  assert.match(screen, /Three times is worked out with a number typed in \(3\)/);
  assert.equal(rowsOnLists(inputs)[0].on.column, null);
  assert.match(JSON.stringify(listOut(inputs, { tool: "Spend" }, { seat: seatOf({ role: "owner" }) })), /Three times \(worked out with a number typed in\)/);
  const grid = { name: "Grid", of: "customer", blocks: [own.tool.blocks[0], { id: "g", block: "pivot", rows: ["kind"], measures: [{ op: "sum", property: "three_times_usd" }] }] }, got = checkTool(grid);
  assert.ok(got.tool, got.say);
  assert.match(toolScreen(runTool(got.tool, ontologyOf(inputs))), /Total three times \(worked out with a number typed in\)/);
});

test("no list we built ourselves holds one", () => {
  for (const id of Object.keys(RECIPES)) { const t = recipe(id, Object.fromEntries(Object.entries(RECIPES[id].inputs ?? {}).filter(([, i]) => i.default != null).map(([k, i]) => [k, i.default]))); if (t?.tool) assert.deepEqual([...typedIn(t.tool, SHARED)].filter(([, x]) => x.how === "all"), [], id); }
});

test("on Today, on the list and in its own words it says it was typed in, and no line of a file stands beside it as proof", () => {
  const own = { name: "Owed to you", asked: "who owes me", every: "day", tool: tool(n(5000)) }, inputs = { rows, bills: [], own: [own], setup: {} };
  const r = ownResult(own, inputs, "2026-06-01", { files: true });
  assert.equal(r.total, 3);
  for (const x of r.rows) { assert.match(x.says, /\$5,000 \(typed in, not from your files\)/); assert.deepEqual([x.lines, x.file], [[], undefined]); }
  assert.match(ownSaid(own), /Overdue balance is a number typed into this list, not read from your files\. “Overdue balance” is called overdue, but it is not worked out from what is overdue in your files\.$/);
  const screen = toolScreen(runTool(own.tool, ontologyOf(inputs)));
  assert.match(screen, /Overdue balance is a number typed into this list/);
  assert.match(screen, /All of it \(typed in, not from your files\)/);
  assert.match(screen, /<th scope="col"[^>]*>Overdue balance \(typed in, not from your files\)/);
  assert.equal(rowsOnLists(inputs)[0].on.column, null, "and the month adds nothing up from it");
  assert.match(JSON.stringify(listOut(inputs, { tool: "Owed to you" }, { seat: seatOf({ role: "owner" }) })), /Overdue balance \(typed in, not from your files\)/, "and in the file they download");
  const real = { ...own, tool: tool(sales) }, shown = ownResult(real, { ...inputs, own: [real] }, "2026-06-01");
  assert.ok(shown.rows.every((x) => x.lines.length && !/typed/.test(x.says)));
});
