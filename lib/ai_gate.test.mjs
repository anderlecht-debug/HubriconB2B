// What an owner's AI wrote is quoted on its way out wherever it stands, and what the owner, our map or their files say is left alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aiPhrases, asked, drawn, freeWords, heardFrom, out, said } from "./ai_gate.js";
import { BY_AI } from "./icons.js";

const list = (name, more = {}) => ({ name, asked: `who is on ${name}`, proposed: "ai:1", query: { table: "orders" }, ...more });
const inputs = (setup = {}, own = [], rows = []) => [["inputs", { setup, own, rows }]];

test("the words are the AI's own, less what the owner, our map or their files say too", () => {
  const entered = { quote: [{ quote: "Q-1", what: "Brackets, urgent", ai_words: ["Brackets, urgent"] }, { quote: "Q-2", what: "Hinges, plain" }] };
  assert.deepEqual(aiPhrases(inputs({ entered })), ["Brackets, urgent"]);
  assert.deepEqual(aiPhrases(inputs({ entered, gaps: [{ words: "brackets,  URGENT" }] })), [], "the owner said it as well");
  assert.deepEqual(aiPhrases(inputs({ entered }, [], [{ what: "Brackets, urgent" }])), [], "their files say it");
  assert.deepEqual(aiPhrases(inputs({}, [list("Customers")])), ["who is on Customers"], "one of our own words is ours");
  assert.deepEqual(aiPhrases([]), []);
});

test("in quotes once, in what is read and what is read aloud; an address, a hidden value and what is quoted already stay", () => {
  const w = ["Late payers"], d = (h) => drawn(h, w);
  assert.equal(d("<p>See Late payers now</p>"), "<p>See “Late payers” now</p>");
  assert.equal(d("<p>See “Late payers” now</p>"), "<p>See “Late payers” now</p>");
  assert.equal(d("<p>See “<b>Late payers</b>” now</p>"), "<p>See “<b>Late payers</b>” now</p>");
  assert.equal(d(`<a href="#x?tool=Late payers" title="Open Late payers">Late payers</a>${BY_AI}`), `<a href="#x?tool=Late payers" title="Open “Late payers”">Late payers</a>${BY_AI}`);
  assert.equal(d('<input type="hidden" value="Late payers">'), '<input type="hidden" value="Late payers">');
  assert.equal(d('<input value="Late payers">'), `<input value="Late payers">${BY_AI}`);
  assert.equal(d("<select><option>Late payers</option></select>"), '<select><option value="Late payers">“Late payers”</option></select>');
  assert.equal(d("<script>Late payers</script>"), "<script>Late payers</script>");
  assert.equal(d("<p>Late payersville</p>"), "<p>Late payersville</p>", "part of another word is another word");
  assert.equal(said("Kept: Late payers.", w), "Kept: “Late payers”.");
  assert.equal(said('Kept: "Late payers".', w, { straight: true }), 'Kept: "Late payers".');
});

test("one plain word is quoted alone or with its capital in a sentence, never where we would say it ourselves", () => {
  const w = ["Late"];
  assert.equal(drawn("<td>Late</td>", w), "<td>“Late”</td>");
  assert.equal(said("It goes to Late every day.", w), "It goes to “Late” every day.");
  assert.equal(said("Kept: Late from Harlow.", w), "Kept: “Late” from Harlow.");
  assert.equal(said("Late by 3 days. Two are late.", w), "Late by 3 days. Two are late.");
});

test("a longer name of the owner's with the AI's inside it is left whole", () => {
  const w = aiPhrases(inputs({}, [list("Late payers"), { name: "Late payers, my way", query: {} }]));
  assert.equal(said("Late payers, my way took the place of Late payers.", w), "Late payers, my way took the place of “Late payers”.");
});

test("a name cut short is known by how it begins", () => {
  assert.equal(drawn("<p>Everyone who still ow…</p>", ["Everyone who still owes us"]), "<p>“Everyone who still ow…”</p>");
});

test("on a paper for a customer the words stay plain, and the owner is told first which are their AI's", () => {
  const h = drawn('<main><article data-goes-out class="dc-paper"><p>Brackets, urgent</p></article></main>', ["Brackets, urgent"]);
  assert.match(h, /^<main><p class="by-ai-w dc-ai" data-ai-on-paper>Your AI wrote “Brackets, urgent”\. Read it before this goes to anyone\.<\/p><article/);
  assert.match(h, /<p>Brackets, urgent<\/p><\/article>/);
});

test("what was read is known, and the store answers as it did", async () => {
  const { store, heard } = heardFrom({ inputs: async (id) => ({ id }), swapInput(x) { return [this.n, x]; }, n: 4 });
  assert.deepEqual(await store.inputs(2), { id: 2 });
  assert.deepEqual(store.swapInput(1), [4, 1]);
  assert.deepEqual(heard, [["inputs", { id: 2 }]]);
});

test("an answer's sentences and screens go through; names and addresses in it are used as they are", () => {
  assert.deepEqual(out({ said: "Late payers is on.", name: "Late payers", html: "<b>Late payers</b>", view: { a: 1 }, n: 3 }, ["Late payers"]),
    { said: "“Late payers” is on.", name: "Late payers", html: "<b>“Late payers”</b>", view: { a: 1, ai_words: ["Late payers"] }, n: 3 });
  const body = { said: "x" };
  assert.equal(out(body, []), body);
});

test("what a call of the connector's gave in the AI's own words", () => {
  assert.deepEqual(freeWords("log_quote", { date: "2026-06-13", total_usd: 5, item: "B-1", what: "Brackets, urgent" }), ["Brackets, urgent"]);
  assert.deepEqual(aiPhrases(asked("keep_list", { name: "Late payers", asked: "who is late now" })), ["who is late now", "Late payers"]);
});
