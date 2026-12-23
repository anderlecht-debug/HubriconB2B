// Figures that are typed in and not read from the owner's files (lib/typed_in.js), wherever they are shown. Invented companies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SHARED, ontologyOf } from "./ontology.js";
import { ownResult, ownSaid } from "./own.js";
import { checkTool, runTool } from "./tool.js";
import { RECIPES, recipe } from "./tool_recipes.js";
import { toolScreen } from "./tool_page.js";
import { rowsOnLists } from "./work.js";
import { typedIn } from "./typed_in.js";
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
  for (const f of [sales, op("*", sales, n(100)), op("or", sales, n(0)), { count: { path: ["places"] } }, op("*", op("/", sales, { count: { path: ["places"] } }), n(1.1)), { sum: { path: ["places"], property: "total_usd" } }]) assert.equal(how(f), null, JSON.stringify(f));
  assert.equal(how(op("or", sales, n(5000))), "gaps");
  assert.equal(how(op("-", n(5000), sales)), "part");
});

test("no list we built ourselves holds one", () => {
  for (const id of Object.keys(RECIPES)) { const t = recipe(id, Object.fromEntries(Object.entries(RECIPES[id].inputs ?? {}).filter(([, i]) => i.default != null).map(([k, i]) => [k, i.default]))); if (t?.tool) assert.deepEqual([...typedIn(t.tool, SHARED)].filter(([, x]) => x.how === "all"), [], id); }
});

test("on Today, on the list and in its own words it says it was typed in, and no line of a file stands beside it as proof", () => {
  const own = { name: "Owed to you", asked: "who owes me", every: "day", tool: tool(n(5000)) }, inputs = { rows, bills: [], own: [own], setup: {} };
  const r = ownResult(own, inputs, "2026-06-01", { files: true });
  assert.equal(r.total, 3);
  for (const x of r.rows) { assert.match(x.says, /\$5,000 \(typed in, not from your files\)/); assert.deepEqual([x.lines, x.file], [[], undefined]); }
  assert.match(ownSaid(own), /Overdue balance is a number typed into this list, not read from your files\.$/);
  const screen = toolScreen(runTool(own.tool, ontologyOf(inputs)));
  assert.match(screen, /Overdue balance is a number typed into this list/);
  assert.match(screen, /All of it \(typed in, not from your files\)/);
  assert.match(screen, /<th scope="col"[^>]*>Overdue balance \(typed in, not from your files\)/);
  assert.equal(rowsOnLists(inputs)[0].on.column, null, "and the month adds nothing up from it");
  assert.match(JSON.stringify(listOut(inputs, { tool: "Owed to you" }, { seat: seatOf({ role: "owner" }) })), /Overdue balance \(typed in, not from your files\)/, "and in the file they download");
  const real = { ...own, tool: tool(sales) }, shown = ownResult(real, { ...inputs, own: [real] }, "2026-06-01");
  assert.ok(shown.rows.every((x) => x.lines.length && !/typed/.test(x.says)));
});
