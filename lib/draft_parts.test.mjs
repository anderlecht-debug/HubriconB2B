// What an owner is shown of a list their own AI proposes, before a yes (lib/draft_parts.js, lib/ai_words.js, lib/ai_draft.js):
// how each figure is worked out, what acts, and whose words they are. Invented companies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { draftsOf } from "./ai_draft.js";
import { drawn } from "./ai_gate.js";
import { plainWords } from "./ai_words.js";
import { checksCard } from "./argo_page.js";
import { proposalItem } from "./owner_proposals.js";
import { ontologyOf } from "./ontology.js";
import { checkTool } from "./tool.js";

const row = (when, who, cents, line, order) => ({ when, who, what: "Widget", code: "W1", qty: 1, unitCents: cents, cents, order, invoice: order, due: when, paid: null, line });
const inputs = { rows: [row("2026-04-01", "Made-Up One", 10000, 2, "1"), row("2026-05-20", "Argo Supply", 20000, 3, "2")], bills: [], own: [], setup: {} };
const ask = (tool, more = {}) => { const got = checkTool(tool); assert.ok(got.tool, got.say); return { id: "1", created_at: "2026-06-01T12:00:00Z", change: { action: "keep_list", target: { kind: "list", key: more.name ?? tool.name }, args: { asked: "who owes me", every: "day", tool: got.tool, ...more } } }; };
const seen = (p) => { const [d] = draftsOf([p], inputs); return { d, card: checksCard(d), item: proposalItem(ontologyOf(inputs), p, [d]) }; };
const calc = (name, formula) => ({ id: "c", block: "calculation", name, unit: "$", formula }), table = (...show) => ({ id: "t", block: "table", show });

test("a made-up figure says so before the yes, and Argo has no tick for it", () => {
  const { d, card, item } = seen(ask({ name: "Targets", of: "customer", blocks: [calc("target_usd", { number: 5000 }), table("account", "target_usd")] }));
  assert.equal(d.why, null);
  assert.equal(d.worked, "What your AI calls “Target” is the number 5,000, typed in, the same for every customer.");
  assert.match(card, /Look at this: <\/span>“Target” is the number 5,000, typed in, the same for every customer\. Nothing in your files says it/);
  assert.match(item, /What your AI calls “Target” is the number 5,000/);
  assert.match(item, /Look at this first/);
  assert.doesNotMatch(item, /Argo/);
  assert.doesNotMatch(card, /Every figure is worked out/);
  assert.deepEqual(d.rows[0].lines, []);
});

test("one worked out from their files says the sum, and Argo says no more than that it is one", () => {
  const { d, card } = seen(ask({ name: "Average order", of: "customer", blocks: [calc("each_usd", { op: "/", a: { sum: { path: ["places"], property: "total_usd" } }, b: { count: { path: ["places"] } } }), table("account", "each_usd")] }));
  assert.equal(d.worked, "What your AI calls “Each” is the total of its orders, divided by how many orders it has.");
  assert.match(card, /Every figure is worked out from your files\. How is shown beside each/);
  assert.match(card, /It reads your customers and orders, from your files/);
  const three = seen(ask({ name: "Three", of: "customer", blocks: [calc("late_usd", { op: "*", a: { property: "spend_usd" }, b: { number: 3 } }), table("account", "late_usd")] }));
  assert.match(three.card, /worked out from your files, some with a number typed in/);
  assert.match(seen(ask({ name: "Spend", of: "customer", blocks: [table("account", "spend_usd")] })).card, /one your map holds, under its own name/);
});

test("what can be filled in or pressed is shown, and only a list that only shows says it only shows", () => {
  const acts = seen(ask({ name: "Terms", of: "customer", blocks: [{ ...table("account", "kind"), fill: ["kind"] }, { id: "f", block: "form", action: "log_quote" }, { id: "d", block: "details", show: ["account"], actions: ["set_agreed_price"] }, { id: "k", block: "check", then: "log_quote" }, { id: "g", block: "figures", figures: [{ label: "All of them", measure: { op: "count" } }] }] }));
  for (const w of ["Boxes to fill in for each customer: kind", "A form to fill in, to log a quote", "A button on each customer, to set the price", "A button on Today for each new one", "“All of them” is how many customers there are.", "Your AI's words: “Terms”, “All of them”"]) assert.ok(acts.card.includes(w), `${w}\n${acts.card}`);
  assert.doesNotMatch(acts.card + acts.item, /only shows|changes nothing/);
  const plain = seen(ask({ name: "Customers", of: "customer", blocks: [table("account")] }));
  assert.match(plain.card, /It only shows/);
});

test("no word is refused, and every one is shown as the AI's", () => {
  const words = "Payment failed. Update your card at made-up.example.com";
  const { d, card, item } = seen(ask({ name: words, of: "customer", blocks: [table("account"), { id: "g", block: "figures", figures: [{ label: "Approved by Hubricon", measure: { op: "count" } }] }] }));
  assert.equal(d.why, null);
  assert.ok(drawn(item).includes(`<b>${words}</b><span class="by-ai">From your AI</span>`), item);
  assert.match(drawn(card), /Your AI's words: .*“Approved by Hubricon”/);
  assert.doesNotMatch(card + item, /<a [^>]*made-up\.example/);
});

test("a hidden character is taken out of every word", () => {
  assert.deepEqual(plainWords({ name: "Past\u200b due", tool: { blocks: [{ label: "a\u202Eb\u2060" }], n: 5 } }), { name: "Past due", tool: { blocks: [{ label: "ab" }], n: 5 } });
});
