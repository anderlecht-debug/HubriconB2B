// Each name on a kept list opens its own page on the owner's map (lib/own_pages.js). Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "./ontology.js";
import { readOwn, ownView } from "./own.js";
import { businessParams, businessScreen } from "./owner_business.js";
import { withPages } from "./own_pages.js";
import { ownCard } from "./owner_page.js";
import { builtScreen } from "./owner_tool.js";

const ASOF = "2026-12-01";
const row = (line, who, when, what = "Flour 50 lb", code = "FLR50", more = {}) => ({ line, who, when, what, code, qty: 1, unitCents: 2500, cents: 2500, invoice: String(1000 + line), ...more });
const ROWS = [row(2, "Ann's Diner", "2026-11-02"), row(3, "Bo & Sons", "2026-11-20", "Oil, 35 lb", "OIL"), row(4, "Cy's Cafe", ASOF),
  // two different items the invoices call by one name
  row(5, "Cy's Cafe", ASOF, "Gasket", "G-1"), row(6, "Cy's Cafe", ASOF, "Gasket", "G-2")];
const BILLS = [{ line: 2, supplier: "Mill Co", what: "Flour 50 lb", code: "FLR50", when: "2026-11-01", qty: 10, unitCents: 1500, cents: 15000 }];
const inputs = { rows: ROWS, bills: BILLS, files: { invoices: "a.csv", bills: "b.csv" }, setup: {} };
const list = (name, raw) => { const r = readOwn({ name, asked: "As asked", ...raw }, { rows: ROWS }); assert.ok(r.own, r.say); return r.own; };
const pages = (own, given = inputs) => Object.fromEntries(withPages(ownView([own], given, ASOF).due, [own], ontologyOf(given), given)[0].rows.map((r) => [r.who, r.page ?? null]));
const opens = (href, name, given = inputs) => {
  const html = businessScreen(given, businessParams(href));
  assert.ok(html.includes(`<h1 class="ws-tool-t">${name}</h1>`), `${href} opens ${name}`);
};

test("a customer's name opens that customer, whether the list is a measure or a query", () => {
  for (const own of [list("Quiet", { measure: "days_since_order", op: "over", value: 5 }), list("By spend", { query: { table: "accounts", fields: ["account", "spend_usd"] } }),
    list("Grouped", { query: { table: "invoice_lines", group_by: ["account"], measures: [{ op: "count" }] } })]) {
    const p = pages(own);
    opens(p["Ann's Diner"], "Ann&#39;s Diner");
    opens(p["Bo & Sons"], "Bo &amp; Sons");
  }
});

test("an item, a supplier and an order open their own pages; a name two items share opens neither", () => {
  const items = pages(list("Items", { query: { table: "invoice_lines", group_by: ["item"], measures: [{ op: "count" }] } }));
  opens(items["Oil, 35 lb"], "Oil, 35 lb");
  assert.equal(items.Gasket, null);
  opens(pages(list("Bought from", { query: { table: "bills", group_by: ["supplier"], measures: [{ op: "count" }] } }))["Mill Co"], "Mill Co");
  opens(pages(list("Orders", { query: { table: "orders", fields: ["order", "total_usd"] } }))["1002"], "1002");
});

test("a name that is another item's code, or was another item's once, and a number two orders share open nothing", () => {
  const over = (rows, more = {}) => ({ ...inputs, rows, ...more });
  const items = list("Items", { query: { table: "invoice_lines", group_by: ["item"], measures: [{ op: "count" }] } });
  const code = over([row(2, "Ann's Diner", ASOF, "OIL-9", "X1"), row(3, "Bo & Sons", ASOF, "Motor oil", "OIL-9")]);
  opens(pages(items, code)["OIL-9"], "OIL-9", code);
  opens(pages(items, code)["Motor oil"], "Motor oil", code);
  const renamed = over([row(2, "Bo & Sons", "2026-10-01", "Gasket", "G-1"), row(3, "Bo & Sons", ASOF, "Gasket, large", "G-1"), row(4, "Ann's Diner", ASOF, "Gasket", "G-2")]);
  assert.equal(pages(items, renamed).Gasket, null);
  opens(pages(items, renamed)["Gasket, large"], "Gasket, large", renamed);
  const po = over(ROWS.slice(0, 3), { pos: [{ line: 2, po: "P2", supplier: "Mill Co", what: "Oil, 35 lb", code: "OTHER", ordered: ASOF, qty: 1 }] });
  assert.equal(pages(items, po)["Oil, 35 lb"], null);
  const twice = over([row(2, "Ann's Diner", "2026-11-02", undefined, undefined, { invoice: "1001" }), row(3, "Bo & Sons", "2026-11-05", undefined, undefined, { invoice: "1001" }), row(4, "Bo & Sons", ASOF)]);
  const p = pages(list("Orders", { query: { table: "orders", fields: ["order", "total_usd"] } }), twice);
  assert.equal(p["1001"], null);
  opens(p["1004"], "1004", twice);
});

test("a bill's name joined to a different item for each supplier opens neither, and one too long for an address stays plain", () => {
  const ont = ontologyOf(inputs), own = list("Bills", { query: { table: "bills", group_by: ["item"], measures: [{ op: "count" }] } });
  const rows = [{ who: "Kit", says: "" }], bill = { line: 9, supplier: "Mill Co", what: "Kit", when: ASOF, qty: 1, cents: 1 };
  const at = (joined) => withPages([{ name: "Bills", rows }], [own], { ...ont, joined }, { ...inputs, bills: [bill] })[0].rows[0].page;
  assert.equal(at([{ kind: "item", from: "Kit", to: "FLR50" }, { kind: "item", from: "Kit", to: "OIL" }]), undefined);
  opens(at([{ kind: "item", from: "Kit", to: "OIL" }]), "Oil, 35 lb");
  const long = { ...inputs, rows: [row(2, "Ω".repeat(310), "2026-11-02"), row(3, "Cy's Cafe", ASOF)] };
  assert.equal(pages(list("Quiet", { measure: "days_since_order", op: "over", value: 5 }), long)["Ω".repeat(310)], null);
});

test("a row naming two things opens the first; one naming a week or the whole business opens nothing", () => {
  const both = pages(list("Who buys what", { query: { table: "invoice_lines", group_by: ["account", "item"], measures: [{ op: "count" }] } }));
  opens(both["Ann's Diner · Flour 50 lb"], "Ann&#39;s Diner");
  assert.deepEqual(new Set(Object.values(pages(list("Weeks", { query: { table: "invoice_lines", group_by: ["date:week"], measures: [{ op: "count" }] } })))), new Set([null]));
  assert.deepEqual(Object.values(pages(list("All", { query: { table: "invoice_lines", measures: [{ op: "count" }] } }))), [null]);
});

test("a spelling the owner joined opens the one it was joined to, and a list with no page to give is left as it was", () => {
  const joined = { ...inputs, rows: [...ROWS, row(9, "Anns Dinner", "2026-11-03")], setup: { aliases: { customer: { "Anns Dinner": "Ann's Diner" } } } };
  const quiet = pages(list("Quiet", { measure: "days_since_order", op: "over", value: 5 }), joined);
  assert.equal(quiet["Anns Dinner"], undefined);
  opens(quiet["Ann's Diner"], "Ann&#39;s Diner", joined);
  const own = list("Quiet", { measure: "days_since_order", op: "over", value: 5 }), due = ownView([own], inputs, ASOF).due, ont = ontologyOf(inputs);
  assert.deepEqual(withPages(due, [own], null, inputs), due);
  assert.deepEqual(withPages([{ ...due[0], recalled: "x" }], [own], ont, inputs), [{ ...due[0], recalled: "x" }], "shown from an earlier version, it may name another kind of thing");
  assert.deepEqual(withPages([{ name: "Held", rows: [], held: "x" }], [own], ont, inputs), [{ name: "Held", rows: [], held: "x" }]);
});

test("a composed list's row opens the first thing it names, and an order's own number its own order", () => {
  const twice = { ...inputs, rows: [...ROWS, row(7, "Ann's Diner", ASOF, "Flour 50 lb", "FLR50", { invoice: "1004" })] };
  const tool = (of, show) => list("Composed", { tool: { name: "Composed", of, blocks: [{ id: "t", block: "table", show }] } });
  const byBuyer = pages(tool("order", ["account", "order", "total_usd"]), twice);
  opens(byBuyer["Ann's Diner · 1004"], "Ann&#39;s Diner", twice);
  opens(byBuyer["Cy's Cafe · 1004"], "Cy&#39;s Cafe", twice);
  const own = tool("order", ["order", "date"]), rows = withPages(ownView([own], twice, ASOF).due, [own], ontologyOf(twice), twice)[0].rows.filter((r) => r.who === "1004");
  assert.deepEqual(new Set(rows.map((r) => businessParams(r.page).key)), new Set(["ann's diner|1004", "cy's cafe|1004"]), "one number, two orders: each row opens its own");
  assert.ok(rows.every((r) => !("at" in r)));
  // an item is known here by its code, so two that share a name each open their own
  const gaskets = withPages(ownView([tool("item", ["item", "sales_usd"])], inputs, ASOF).due, [tool("item", ["item", "sales_usd"])], ontologyOf(inputs), inputs)[0].rows.filter((r) => r.who === "Gasket");
  assert.deepEqual(new Set(gaskets.map((r) => businessParams(r.page).key)), new Set(["g-1", "g-2"]));
  // named beside a supplier's bill, a shared name is anyone's: plain
  assert.equal(pages(tool("order_line", ["item", "qty"])).Gasket, null);
});

test("a list's whole screen links the same names", () => {
  const own = list("Quiet", { measure: "days_since_order", op: "over", value: 5 });
  assert.match(builtScreen({ ...inputs, own: [own] }, { tool: "Quiet" }), /<th scope="row"><a class="ow-named" href="#business\?thing=customer&amp;key=[^"<>]+"><b>Bo &amp; Sons<\/b><\/a><\/th>/);
});

test("on Today the name is the link, escaped, and a name with no page is plain", () => {
  const own = list("Quiet", { measure: "days_since_order", op: "over", value: 5 }), v = ownView([own], inputs, ASOF);
  const html = ownCard({ ...v, due: withPages(v.due, [own], ontologyOf(inputs), inputs) });
  assert.match(html, /<a class="ow-named" href="#business\?thing=customer&amp;key=[^"<>]+"><b>Bo &amp; Sons<\/b><\/a>: /);
  assert.doesNotMatch(ownCard(v), /ow-named/);
});
