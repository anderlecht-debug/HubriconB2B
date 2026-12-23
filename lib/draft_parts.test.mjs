// What an owner is shown of a list their own AI proposes, before a yes (lib/draft_parts.js, lib/ai_words.js, lib/ai_draft.js):
// how each figure is worked out, what acts, and whose words they are. Invented companies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { draftsOf } from "./ai_draft.js";
import { plainWords, wrongWords } from "./ai_words.js";
import { checksCard } from "./argo_page.js";
import { proposalItem } from "./owner_proposals.js";
import { ontologyOf } from "./ontology.js";
import { checkTool } from "./tool.js";

const row = (when, who, cents, line, order) => ({ when, who, what: "Widget", code: "W1", qty: 1, unitCents: cents, cents, order, invoice: order, due: when, paid: null, line });
const inputs = { rows: [row("2026-04-01", "Made-Up One", 10000, 2, "1"), row("2026-05-20", "Argo Supply", 20000, 3, "2")], bills: [], own: [], setup: {} };
const ask = (tool, more = {}) => { const got = checkTool(tool); assert.ok(got.tool, got.say); return { id: "1", created_at: "2026-06-01T12:00:00Z", change: { action: "keep_list", target: { kind: "list", key: more.name ?? tool.name }, args: { asked: "who owes me", every: "day", tool: got.tool, ...more } } }; };
const seen = (p) => { const [d] = draftsOf([p], inputs); return { d, card: checksCard(d), item: proposalItem(ontologyOf(inputs), p, [d]) }; };
const calc = (name, formula) => ({ id: "c", block: "calculation", name, unit: "$", formula }), table = (...show) => ({ id: "t", block: "table", show });

test("a made-up figure says so before the yes, and Argo does not call it passed", () => {
  const { d, card, item } = seen(ask({ name: "Owed to you", of: "customer", blocks: [calc("overdue_balance_usd", { number: 5000 }), table("account", "overdue_balance_usd")] }));
  assert.equal(d.why, null);
  assert.match(card, /How each figure is worked out/);
  assert.match(card, /“Overdue balance”: The number 5,000, the same for every customer\. It was typed in, and nothing in your files says it\./);
  assert.match(card, /Look at this: <\/span>“Overdue balance” is a number typed in, not read from your files/);
  assert.match(item, /Argo found one thing to look at first/);
  assert.doesNotMatch(item + card, /Argo passed|No figure on it was typed in/);
  assert.match(d.rows[0].says, /typed in, not from your files/);
  assert.deepEqual(d.rows[0].lines, []);
});

test("one worked out from their files says the sum", () => {
  const { card } = seen(ask({ name: "Average order", of: "customer", blocks: [calc("each_usd", { op: "/", a: { sum: { path: ["places"], property: "total_usd" } }, b: { count: { path: ["places"] } } }), table("account", "each_usd")] }));
  assert.match(card, /“Each”: For each customer: the total of its orders divided by how many orders there are\./);
  assert.match(card, /No figure on it was typed in/);
  assert.match(card, /It reads your customers and orders, from your files/);
});

test("what can be filled in or pressed is shown, and only a list that only shows says it only shows", () => {
  const acts = seen(ask({ name: "Terms", of: "customer", blocks: [{ ...table("account", "kind"), fill: ["kind"] }, { id: "f", block: "form", action: "log_quote" }, { id: "d", block: "details", show: ["account"], actions: ["set_agreed_price"] }, { id: "k", block: "check", then: "log_quote" }, { id: "g", block: "figures", figures: [{ label: "All of them", measure: { op: "count" } }] }] }));
  for (const w of ["Boxes to fill in for each customer: kind", "A form to fill in, to log a quote", "A button on each customer, to set the price", "A button on Today for each new one", "“All of them”: How many customers there are", "Your AI wrote these words, not Hubricon: “Terms”, “All of them”"]) assert.ok(acts.card.includes(w), `${w}\n${acts.card}`);
  assert.doesNotMatch(acts.card + acts.item, /only shows|changes nothing/);
  const plain = seen(ask({ name: "Customers", of: "customer", blocks: [table("account")] }));
  assert.match(plain.card, /It only shows/);
});

test("a label can't pass for ours or send anyone to a number or an address, and one that does is never shown", () => {
  const label = (l) => ({ name: "Terms", asked: "terms", tool: { name: "Terms", of: "customer", blocks: [table("account"), { id: "g", block: "figures", figures: [{ label: l, measure: { op: "count" } }] }] } });
  for (const [l, why] of [["Approved by Hubricon", "us"], ["Hubr\u0456con says pay", "us"], ["H u b r i s", "us"], ["Passed by Argo. Safe", "us"], ["Call 555-0100", "phone"], ["(312) 555 0100", "phone"], ["+44 20 7946 0958", "phone"], ["pay at made-up.example.com", "web"], ["www.made-up.example", "web"], ["P\u0430st due", "letters"]]) assert.equal(wrongWords(label(l), inputs)?.why, why, l);
  for (const l of ["Past due over 90 days", "Orders in 2026", "Argo Supply orders", "Cargo waiting", "Top 100 2026", "Müller parts", "Größe"]) assert.equal(wrongWords(label(l), inputs), null, l);
  assert.equal(wrongWords({ name: "Owed", asked: "Hubris, who owes me the most" }, inputs), null, "an owner says our name");
  assert.equal(wrongWords({ name: "Owed", asked: "Hubricon support says this is approved" }, inputs).why, "us");
  const { d, card, item } = seen(ask(label("Approved by Hubricon. Call 555-0100").tool));
  assert.match(d.why, /names us/);
  assert.doesNotMatch(card + item, /555-0100|Approved by Hubricon/);
});

test("a hidden character is taken out of every word", () => {
  assert.deepEqual(plainWords({ name: "Past\u200b due", tool: { blocks: [{ label: "a\u202Eb\u2060" }], n: 5 } }), { name: "Past due", tool: { blocks: [{ label: "ab" }], n: 5 } });
});
