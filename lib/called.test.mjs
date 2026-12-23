// A figure is what its name says, or its name is not taken (lib/called.js). Invented companies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { draftsOf } from "./ai_draft.js";
import { without } from "./ai_words.js";
import { calledNote, calledWrong } from "./called.js";
import { calledSaid } from "./draft_parts.js";
import { SHARED } from "./ontology.js";
import { checkTool } from "./tool.js";
import { RECIPES, recipe } from "./tool_recipes.js";

const p = (property) => ({ property }), op = (o, a, b) => ({ op: o, a, b }), n = (number) => ({ number }), sum = (property, where = []) => ({ sum: { path: ["places"], property, where } });
const late = { property: "days_past_due", op: ">", value: 0 };
const made = (tool) => { const got = checkTool(tool); assert.ok(got.tool, got.say); return got.tool; };
const list = (name, formula, { unit = "$", of = "customer", title = "List", ...more } = {}) => made({ name: title, of, blocks: [{ id: "c", block: "calculation", name, unit, formula }, { id: "t", block: "table", show: [of === "customer" ? "account" : "item", name] }], ...more });
const wrong = (name, formula, more) => { const t = list(name, formula, more); return calledWrong({ name: t.name }, t, SHARED)?.said ?? null; };

test("a figure called by what the files hold, and worked out from something else, is not that", () => {
  assert.equal(wrong("overdue_balance", p("spend_usd")), "overdue");
  assert.equal(wrong("overdue_balance", op("*", p("spend_usd"), n(3))), "overdue");
  assert.equal(wrong("overdue_balance", n(5000)), "overdue");
  assert.equal(wrong("overdue_balance", op("+", op("*", p("open_usd"), n(0)), n(5000))), "overdue", "what they owe times nothing is not read");
  assert.equal(wrong("overdue_balance", p("open_usd")), "overdue", "open is owed, and may not be late yet");
  assert.equal(wrong("owed_usd", op("*", p("spend_usd"), { count: { path: ["places"], where: [late] } })), "owed", "a count of late ones makes no dollar an owed one");
  assert.equal(wrong("open_balance", op("+", p("open_usd"), p("spend_usd"))), "a balance", "every dollar in it has to be one");
  assert.equal(wrong("on_hand_now", p("units"), { of: "item", unit: "units" }), "on hand");
  assert.equal(wrong("profit_usd", p("sales_usd"), { of: "item" }), "a margin");
  assert.equal(wrong("paid_usd", p("spend_usd")), "paid");
  assert.equal(wrong("invoices_overdue", { count: { path: ["places"] } }, { unit: "count" }), "overdue");
});

test("one that is worked out from it keeps its name", () => {
  assert.equal(wrong("overdue_balance", sum("left_usd", [late])), null);
  assert.equal(wrong("overdue_balance", sum("total_usd", [late])), null);
  assert.equal(wrong("owed_usd", p("open_usd")), null);
  assert.equal(wrong("invoices_overdue", { count: { path: ["places"], where: [late] } }, { unit: "count" }), null);
  assert.equal(wrong("days_overdue", p("days_past_usual"), { unit: "days" }), null, "overdue for an order");
  assert.equal(wrong("on_hand_now", { sum: { path: ["stocked"], property: "on_hand" } }, { of: "item", unit: "units" }), null);
  assert.equal(wrong("spend_each", op("/", p("spend_usd"), p("orders"))), null);
  for (const id of Object.keys(RECIPES)) { const t = recipe(id, Object.fromEntries(Object.entries(RECIPES[id].inputs).filter(([, i]) => i.required).map(([k, i]) => [k, i.type === "number" ? 10 : "Widget"]))).tool; if (t) assert.equal(calledWrong({ name: t.name }, t, SHARED), null, id); }
});

test("a label and a list's own name are held to it too, and a customer's name never is", () => {
  const t = made({ name: "Customers", of: "customer", blocks: [{ id: "f", block: "figures", figures: [{ label: "Past due", measure: { op: "sum", property: "spend_usd" } }] }, { id: "t", block: "table", show: ["account"] }] });
  assert.deepEqual([calledWrong({ name: "Customers" }, t, SHARED).is, calledWrong({ name: "Customers" }, t, SHARED).said], ["label", "overdue"]);
  const plain = list("spent_each", p("avg_order_usd"));
  assert.equal(calledWrong({ name: "Overdue balances" }, plain, SHARED).is, "name");
  const files = { rows: [{ who: "On Hand Supply" }] };
  assert.equal(calledWrong({ name: "On Hand Supply orders" }, plain, SHARED, (s) => without(s, files)), null);
  assert.equal(calledWrong({ name: "Overdue", recipe: "biggest" }, recipe("biggest").tool, SHARED).is, "name");
  assert.equal(calledWrong({ name: "Overdue", query: { table: "invoice_lines", group_by: ["account"], measures: [{ op: "sum", field: "amount_usd" }] } }, null, SHARED).is, "name");
  assert.equal(calledWrong({ name: "Overdue", query: { table: "orders", where: [{ field: "days_past_due", op: ">", value: 0 }] } }, null, SHARED), null);
});

test("their AI is told why and what to call it, an owner's own is remarked on, and one already waiting is not drawn", () => {
  const t = list("overdue_balance", op("*", p("spend_usd"), n(3)), { title: "Late money" }), own = { name: "Late money", asked: "who is late", every: "day", tool: t }, w = calledWrong(own, t, SHARED);
  assert.equal(calledSaid(w, SHARED), 'Nothing was proposed. Its figure, "Overdue balance", is called overdue, and it is not worked out from what is overdue in their files: it is spend times 3. Work it out from days_past_due and left_usd on their orders, or call it what it is, such as "Spend times 3", and propose it again.');
  assert.equal(calledNote(own, t, SHARED), "“Overdue balance” is called overdue, but it is not worked out from what is overdue in your files.");
  const rows = [{ when: "2026-06-01", who: "Made-Up One", what: "Widget", code: "W1", qty: 1, unitCents: 100, cents: 100, order: "1", invoice: "1", line: 2 }];
  const [d] = draftsOf([{ id: "1", created_at: "2026-06-01T12:00:00Z", change: { action: "keep_list", target: { kind: "list", key: own.name }, args: own } }], { rows, bills: [], own: [], setup: {} });
  assert.match(d.why, /not worked out from what is overdue in your files/);
  assert.equal(d.name, "A list your AI proposed");
});
