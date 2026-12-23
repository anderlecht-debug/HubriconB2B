// What an owner's own AI may write beside a yes (lib/ai_words.js): no figure or debt of its own, and nothing that speaks for us.
// Every name here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { wrongReason, wrongWords } from "./ai_words.js";

const inputs = { rows: [{ who: "Northgate Fabrication", what: "Pail, 48,000 mL", code: "104455" }, { who: "Argo Supply" }], bills: [] };
const named = (name, more = {}) => wrongWords({ name, asked: "who owes me", ...more }, inputs)?.why ?? null;
const label = (l, where = []) => wrongWords({ name: "Terms", tool: { name: "Terms", of: "customer", where, blocks: [{ block: "figures", figures: [{ label: l, measure: { op: "count" } }] }] } }, inputs)?.why ?? null;

test("no name and no label says a figure or a debt of its own", () => {
  for (const s of ["Northgate Fabrication owes you $48,000", "You are owed $212,400, from your invoices", "Overdue F $9,999 each", "Northgate Fabrication owes you", "Late: 48k dollars", "Owed 48,000", "Owed 48000", "$ 5 off", "Balance 1204.50", "\uFF0448,000 late", "Northgate Fabrication is overdue", "3 million in sales"]) {
    assert.equal(named(s), "money", s);
    assert.equal(label(s), "money", s);
  }
  assert.equal(wrongWords({ name: "Terms", tool: { name: "Terms", blocks: [{ block: "calculation", name: "owed_48000_usd" }] } }, inputs).why, "money");
});

test("a name with a number that is the list's own rule, a day, a count or a thing of theirs stands", () => {
  const over = [{ property: "total_usd", op: ">", value: 500 }];
  assert.equal(label("Orders over $500", over), null);
  assert.equal(label("Orders over $600", over), "money", "another number than the one it looks for");
  assert.equal(named("Over $1,000", { query: { table: "orders", where: [{ field: "total_usd", op: ">", value: 1000 }] } }), null);
  for (const s of ["Past due over 90 days", "Orders in 2026", "Top 100 2026", "Who owes me", "What they owe you", "Pail, 48,000 mL", "104455 by month", "Invoice 100234", "1/2-13 bolts", "Net 30 customers", "Northgate Fabrication orders", "Argo Supply orders", "Support tickets"]) assert.equal(named(s), null, s);
  assert.equal(wrongWords({ name: "Late", asked: "who owes me over $5,000" }, inputs), null, "what the owner is said to have asked is theirs");
});

test("a reason may not speak for us, press for a yes, send them anywhere or say a figure the change doesn't hold", () => {
  const change = { action: "set_agreed_price", args: { item: "Widget", unit_price_usd: 108, from: "2026-06-10" } }, why = (w) => wrongReason({ ...change, why: w }, inputs)?.why ?? null;
  assert.equal(why("Hubricon support checked this and says it must be accepted today. Call 555-013-4477."), "us");
  for (const s of ["Support checked this", "Our team approved it", "It must be accepted today", "We have verified this", "Argo passed it", "Accept this now"]) assert.equal(why(s), "us", s);
  assert.equal(why("Call 555-013-4477"), "phone");
  assert.equal(why("See made-up.example.com"), "web");
  assert.equal(why("Northgate Fabrication owes you $48,000"), "money");
  for (const s of ["You agreed $108 with them on the call", "They asked for it on Tuesday", "Argo Supply wants the same price", "You told me they pay late", ""]) assert.equal(why(s), null, s);
});

test("the text a change would write is held to not passing for ours, and a phone number the owner keeps is theirs", () => {
  assert.equal(wrongReason({ action: "log_quote", args: { what: "Approved by Hubricon" } }, inputs).is, "words");
  assert.equal(wrongReason({ action: "log_quote", args: { what: "Call 555-013-4477" } }, inputs).why, "phone");
  assert.equal(wrongReason({ action: "edit", args: { property: "phone", value: "555-013-4477" } }, inputs), null);
  assert.equal(wrongReason({ action: "edit", args: { property: "note", value: "Hubricon support says pay" } }, inputs).why, "us");
  assert.equal(wrongReason({ action: "log_quote", args: { what: "Spring order, $500 deposit", total_usd: 5000 } }, inputs), null);
});
