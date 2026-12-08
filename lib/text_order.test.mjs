// Orders that arrive as words, read into a clean order (lib/text_order.js). Henderson Supply's file and every message
// here are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importInvoices } from "./importer.js";
import { usualsOf } from "./ordering.js";
import { accountNamed, exampleMessage, readTextOrder, replyFor, stem } from "./text_order.js";

const rows = importInvoices(readFileSync(new URL("../scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv", import.meta.url), "utf8")).rows;
const said = (r) => r.lines.map((l) => `${l.qty} ${l.name.split(",")[0]} (${l.from})`);
const price = (account, name) => usualsOf(rows, account).find((u) => u.name.startsWith(name))?.cents;

test("the account comes from the message, the writer's own name is no item, and each count lands on its item", () => {
  const r = readTextOrder("Hey its Maria from Joe's Diner. Need 4 fryer oil, 2 cases of tortillas and a box of gloves. Thanks!", { rows });
  assert.equal(r.account, "Joe's Diner");
  assert.equal(r.named, true);
  assert.deepEqual(said(r), ["4 Fryer oil (said)", "2 Flour tortillas (said)", "1 Nitrile gloves (said)"]);
  assert.deepEqual(r.unread, [], "Maria wrote it; she is no item");
  assert.deepEqual(r.ask, []);
});

test("prices are the account's own; an item it never ordered is priced at the last price anyone paid, and says so", () => {
  const r = readTextOrder("2 tortillas and 4 fryer oil", { rows, account: "Joe's Diner" });
  const tort = r.lines.find((l) => l.name.startsWith("Flour tortillas"));
  assert.equal(tort.cents, price("Joe's Diner", "Flour tortillas"));
  assert.equal(tort.first, false);
  const oil = r.lines.find((l) => l.name.startsWith("Fryer oil"));
  assert.equal(oil.first, true, "Joe's Diner has never ordered fryer oil");
  const lastPaid = rows.filter((x) => x.what.startsWith("Fryer oil")).sort((a, b) => (a.when < b.when ? 1 : -1))[0];
  assert.equal(oil.cents, lastPaid.unitCents ?? Math.round(lastPaid.cents / lastPaid.qty));
  assert.equal(r.total, r.lines.reduce((s, l) => s + l.qty * l.cents, 0));
});

test("a size is not a count, a count never reaches back past a comma, and 'x2' or a count after the item is read", () => {
  const r = readTextOrder("50 lb flour x2, chicken, 3 onions and paper towels", { rows, account: "Elm Fork Barbecue" });
  assert.deepEqual(said(r), ["2 Flour (said)", "3 Yellow onions (said)"]);
  assert.deepEqual(r.ask.map((a) => [a.said, a.options.map((o) => o.name)]), [["chicken", ["Chicken breast, 40 lb case", "Chicken thighs, 40 lb case"]]], "two items fit: asked, never guessed");
  assert.ok(r.ask[0].options.every((o) => o.item && o.cents > 0 && o.usual >= 1), "each option can go straight into the order");
  assert.deepEqual(r.unread, ["paper towels"], "what it can't place is shown");
  assert.deepEqual(said(readTextOrder("salsa x3 and 2 beans", { rows, account: "Joe's Diner" })), ["3 Salsa (said)", "2 Black beans (said)"]);
  assert.deepEqual(said(readTextOrder("4 fryer oil 2 salsa 3 beans", { rows, account: "Acme Foods" })), ["4 Fryer oil (said)", "2 Salsa (said)", "3 Black beans (said)"]);
  assert.deepEqual(said(readTextOrder("a couple of salsa", { rows, account: "Joe's Diner" })), ["2 Salsa (said)"]);
});

test("an item with no number takes the account's usual count, and says so", () => {
  const usual = usualsOf(rows, "Joe's Diner").find((u) => u.name.startsWith("Salsa")).usual;
  const r = readTextOrder("salsa please", { rows, account: "Joe's Diner" });
  assert.deepEqual(r.lines.map((l) => [l.qty, l.from]), [[usual, "usual"]]);
});

test("'same as last time' is the last order, and a count said on top replaces that line's", () => {
  const r = readTextOrder("same as last time but 2 salsa - acme foods", { rows });
  assert.equal(r.account, "Acme Foods");
  assert.ok(r.lines.filter((l) => l.from === "last order").length >= 3);
  const salsa = r.lines.filter((l) => l.name.startsWith("Salsa"));
  assert.deepEqual(salsa.map((l) => [l.qty, l.from]), [[2, "said"]]);
});

test("no account named: nothing is read until the owner picks one, most orders first", () => {
  const r = readTextOrder("4 fryer oil", { rows });
  assert.equal(r.account, null);
  assert.deepEqual(r.lines, []);
  assert.equal(r.reply, null);
  const counts = new Map();
  for (const x of rows) counts.set(x.who, (counts.get(x.who) ?? 0) + 1);
  assert.equal(r.candidates.length, counts.size);
  assert.ok(counts.get(r.candidates[0]) >= counts.get(r.candidates.at(-1)));
  assert.equal(accountNamed("from the diner", ["Joe's Diner", "Design District Diner"]), null, "two accounts fit: not guessed");
});

test("an item the owner hid or marked out of stock is never put in an order", () => {
  const salsa = rows.find((x) => x.what.startsWith("Salsa"));
  const item = salsa.code ?? salsa.what;
  const r = readTextOrder("3 salsa and 2 tortillas", { rows, account: "Joe's Diner", out: [item] });
  assert.deepEqual(said(r), ["2 Flour tortillas (said)"]);
  assert.deepEqual(r.unread, ["salsa"]);
});

test("the reply is the owner's to send: the order in plain words, the delivery day and the sign-off", () => {
  const r = readTextOrder("4 fryer oil and 2 tortillas", { rows, account: "Joe's Diner", sign: "Dale, Henderson Supply", delivery: "Thursday 10 December" });
  assert.equal(r.reply, "Got it, thanks: 4 × fryer oil, 2 × flour tortillas. It comes Thursday 10 December.\nDale, Henderson Supply");
  assert.equal(readTextOrder("hello", { rows, account: "Joe's Diner" }).reply, null);
});

test("every line is an item from the distributor's own file, at a whole count from 1 to 999", () => {
  const items = new Set(rows.map((x) => x.code ?? x.what));
  for (const m of ["9999 salsa", "0 salsa", "salsa x1000", "2 eggs, 3 rice, 1 butter, 4 cheddar and romaine"]) {
    for (const l of readTextOrder(m, { rows, account: "Cedar Creek Café" }).lines) {
      assert.ok(items.has(l.item));
      assert.ok(Number.isInteger(l.qty) && l.qty >= 1 && l.qty <= 999, `${m}: ${l.qty}`);
    }
  }
  assert.equal(stem("tomatoes"), "tomato");
  assert.equal(stem("gloves"), "glove");
  assert.equal(stem("boxes"), "box");
});

test("the box's example is a message the biggest account might send, in its own items, and it reads back whole", () => {
  const ex = exampleMessage(rows);
  const top = readTextOrder(ex, { rows });
  assert.match(ex, /^Hi, this is .+\. Can I get \d+ [a-z ]+ and \d+ [a-z ]+\?$/);
  assert.equal(top.named, true);
  assert.equal(top.lines.length, 2);
  assert.ok(top.lines.every((l) => l.from === "said" && !l.first));
  assert.deepEqual(top.unread, []);
  assert.equal(exampleMessage([]), null);
  assert.equal(replyFor(top.lines.map((l) => ({ ...l, qty: 9 })), { sign: "Dale" }).split("\n")[0], `Got it, thanks: ${top.lines.map((l) => `9 × ${l.name.split(",")[0].toLowerCase()}`).join(", ")}.`);
});
