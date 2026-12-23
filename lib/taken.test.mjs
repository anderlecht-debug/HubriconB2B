// What a phrase of theirs may be taken to mean (lib/taken.js): always the list's own words, never at the cost of a word that means something, and
// never one thing for another it is not. Every sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { takenAs } from "./taken.js";

const LATE = "Customers with invoices past their due day, the most owed first. Beside each: what they owe. On Today every Friday.", QUIET = "Customers with no order in over 30 days. Beside each: their last order. On Today every morning.",
  LESS = "Customers spending 25% or more below their usual 4 weeks. On Today every Monday.", SLOW = "Customers that take over 45 days to pay. On Today every Friday.", TOP = "20 biggest customers of the last 90 days. On Today every Monday.",
  BEST = "Items sold in the last 90 days, the most money first. Beside each: sold in 90 days. On Today every Monday.", IDLE = "Items not sold in over 90 days, the most money first. On Today every Monday.";
const said = (words, shows) => takenAs(words.toLowerCase().split(" "), shows).map((t) => [words.split(" ").slice(t.from, t.to + 1).join(" "), t.as]);

test("a way of saying it is told back in the list's own words", () => {
  for (const [words, shows, took] of [["who is behind on their bills", LATE, [["behind on their bills", "invoices past their due day"]]], ["accounts that went quiet", QUIET, [["accounts", "customers"], ["went quiet", "no order in over 30 days"]]],
    ["who is buying less than they used to", LESS, [["buying less than they used to", "spending 25% or more below their usual 4 weeks"]]], ["who drags their feet on bills", SLOW, [["drags their feet on bills", "take over 45 days to pay"]]], ["best sellers", BEST, [["best sellers", "the most money first"]]]]) {
    // a small word at the end of it may be left off
    const got = said(words, shows); assert.deepEqual(got.map((x) => x[1]), took.map((x) => x[1]), words);
    got.forEach(([s, as], i) => { assert.ok(took[i][0].startsWith(s), `${words}: ${s}`); assert.ok(shows.toLowerCase().includes(as.toLowerCase()), `${as} is not in the sentence`); });
  }
});

test("two things that are not the same are never alike", () => {
  for (const [words, shows] of [["who is buying less", QUIET], ["who slowed down", QUIET], ["who stopped ordering", LESS], ["who quit", LESS], ["regulars", QUIET], ["regulars", TOP], ["loyal ones", TOP], ["who pays slow", LATE.replace("invoices past their due day", "spending")],
    ["who went quiet", SLOW], ["who still orders", QUIET], ["who still buys", LESS], ["best sellers", IDLE], ["who pays on time", SLOW], ["who paid early", LATE], ["orders shipped late", LATE]]) assert.deepEqual(said(words, shows), [], `${words} | ${shows}`);
});

test("a word that means something of its own is never swallowed", () => {
  // the name inside it breaks the run, so it is told as left out and not lost
  assert.ok(!said("who haven't Prescott paid", LATE).some(([s]) => /Prescott/.test(s)));
  assert.ok(!said("who stopped the gloves ordering", QUIET).some(([s]) => /gloves/.test(s)));
  // a figure is only ever the same figure
  assert.deepEqual(said("top 10 customers", TOP), []); assert.deepEqual(said("top 20 customers", TOP), [["top 20 customers", "20 biggest customers"]]);
});

test("the things, not the customers, are what they quit buying; the shop they work in is no customer; and a board is theirs to name", () => {
  assert.deepEqual(said("what they quit buying", QUIET), []); assert.deepEqual(said("shops that quit buying", QUIET).map((x) => x[1]), ["customers", "no order in over 30 days"]);
  assert.deepEqual(said("the shop", QUIET), []); assert.deepEqual(said("the guys on the floor", QUIET), []);
  assert.deepEqual(said("the guys on the job", "Jobs you type in yourself, one by one, each with its customer and due. It starts empty."), []);
});
