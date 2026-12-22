// lib/ontology_page.js: the map of a business and one kind's page, on Henderson's made-up files. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { LINKS, ontologyOf, THINGS } from "./ontology.js";
import { mapScreen, objectScreen, thingScreen } from "./ontology_page.js";

const { files } = build();
const o = ontologyOf({ rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, bills: importBills(files[`${PREFIX}supplier-bills.csv`]).rows });

test("the map: a card for every kind, its count and where it stands, and the drawing of every link", () => {
  const html = mapScreen(o, { href: (p) => `#${new URLSearchParams(p)}` });
  for (const k of Object.keys(THINGS)) assert.ok(html.includes(`href="#thing=${k}"`), k);
  assert.match(html, /40 customers/);
  assert.match(html, /Ready to fill/);
  assert.match(html, /Waiting for a file/, "stock is waiting: no count was sent here");
  assert.equal((html.match(/class="om-edge/g) ?? []).length, Object.keys(LINKS).length, "every link drawn");
  assert.match(html, /<title>Customer places order: 1,750 pairs<\/title>/);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b|ontology/i, "no dashes, no 'records', and plain words on the screen");
});

test("one kind's page: its properties with the one that names it, its actions, its links with their counts", () => {
  const html = thingScreen(o, "customer", { href: (p) => `#${new URLSearchParams(p)}` });
  assert.match(html, /Name <span class="om-tag">Names it<\/span>/);
  assert.match(html, /Log quote/);
  assert.match(html, /Places orders<\/span><span class="ws-num">1,750</);
  assert.match(html, /href="#thing=order"/);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b/i);
});

test("one thing's own page: its properties, where it comes from, its actions, and every linked kind newest first", () => {
  const html = objectScreen(o, "customer", "Elm Fork Barbecue", { href: (p) => `#${new URLSearchParams(p)}` });
  assert.match(html, /<h1 class="ws-tool-t">Elm Fork Barbecue<\/h1>/);
  assert.match(html, /Where this comes from<\/h2>/);
  assert.match(html, /data-action="log_quote"/);
  assert.match(html, /Places orders <span class="om-count">\d/);
  const dates = [...html.matchAll(/<td [^>]*data-l="Date"[^>]*>([A-Z][a-z]{2} \d{1,2}, \d{4})<\/td>/g)].slice(0, 3).map((m) => Date.parse(m[1]));
  assert.ok(dates[0] >= dates[1] && dates[1] >= dates[2], "newest first");
  assert.match(objectScreen(o, "customer", "Nobody"), /No customer "Nobody" in your business/);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b/i);
});

test("one thing's page shows where it comes from: the lines of the owner's own file, newest first", () => {
  const html = objectScreen(o, "customer", "Elm Fork Barbecue");
  assert.match(html, /Where this comes from<\/h2><span class="om-card-n">Your invoices/);
  const lines = [...html.matchAll(/om-lineage[\s\S]*?<\/section>/g)][0][0].match(/data-l="Line" class="ws-num">(\d+)<\/td>/g).map((m) => +m.match(/\d+/)[0]);
  assert.ok(lines.length > 1 && lines[0] > lines[1], "newest line first");
});

test("a thing read from the owner's sheet says which sheet and line it came from", async () => {
  const { ontologyOf } = await import("./ontology.js");
  const { objectScreen } = await import("./ontology_page.js");
  const o = ontologyOf({ rows: [{ line: 2, who: "Ann's Diner", when: "2026-11-01", what: "Flour", cents: 1000 }], setup: { entered: { quote: [{ quote: "Q7", account: "Ann's Diner", date: "2026-11-01", total_usd: 10, line: 4, sheet: "quotes.csv" }] } } }, "2026-11-20");
  const html = objectScreen(o, "quote", o.things("quote")[0]._key);
  assert.match(html, /quotes\.csv, line 4, entered in Hubris\./);
  assert.doesNotMatch(html, /Where this comes from/);
});

test("on a phone: every value wears its column's name, and what folds is in the page once", () => {
  const html = objectScreen(o, "customer", "Elm Fork Barbecue");
  const orders = html.split("Places orders")[1].split("</section>")[0], row = orders.match(/<tbody.*?<\/tr>/)[0];
  assert.deepEqual([...row.matchAll(/data-l="([^"]+)"/g)].map((m) => m[1]), ["Date", "Total", "Still to be paid"]);
  assert.match(row, /role="row"><th scope="row" role="rowheader">/, "a stacked row is still a row to a screen reader");
  const without = (html.match(/class="is-without"/g) ?? []).length;
  assert.ok(without > 0);
  assert.equal((html.match(/No value<\/span><\/dd>/g) ?? []).length, without, "every empty property folds, and no other");
  assert.ok(html.includes(`for="om-fold-facts">${without} with no value</label>`), "and the fold says how many");
  for (const [, id] of html.matchAll(/for="([^"]+)"/g)) assert.equal(html.split(`id="${id}"`).length, 2, id);
  assert.ok(html.indexOf("Places orders") < html.indexOf("Where this comes from"), "the orders are read before the file lines");
});

const H = { href: (p) => `#${new URLSearchParams(p)}` };

test("every box of the drawing is a link to its kind, named for a screen reader", () => {
  const svg = /<svg class="om-graph"[\s\S]*<\/svg>/.exec(mapScreen(o, H))[0];
  const boxes = [...svg.matchAll(/<a class="om-node[^"]*" href="#thing=([a-z_]+)" aria-label="([^"]+)"/g)];
  assert.deepEqual(boxes.map((b) => b[1]).sort(), Object.keys(THINGS).sort());
  assert.equal(boxes.find((b) => b[1] === "customer")[2], "40 customers, from your files");
  assert.match(svg, /^<svg[^>]*role="group"/, "an image would hide the links inside it");
});

test("a linked table that says only the page's own thing says the other side in its place, and opens it", () => {
  const html = objectScreen(o, "item", o.things("item").find((x) => x.last_cost_usd != null)._key, H);
  const heads = (h, name) => [...new RegExp(`${name}[\\s\\S]*?<thead[^>]*>([\\s\\S]*?)</thead>`).exec(h)[1].matchAll(/<th[^>]*>([^<]*)/g)].map((m) => m[1]);
  assert.deepEqual(heads(html, "Is on order lines"), ["Date", "Account", "Qty", "Amount"]);
  assert.deepEqual(heads(html, "Is billed on supplier bills"), ["Date", "Supplier", "Unit cost", "Amount"]);
  assert.match(html, /<td[^>]*class="om-name"><a href="#thing=supplier&amp;key=/);
  assert.deepEqual(heads(objectScreen(o, "customer", "Elm Fork Barbecue", H), "Pays prices"), ["Item", "Unit price", "From", "Current"], "nothing repeats there");
});

test("a table that stops short says how to see the rest, and that page shows every one", () => {
  const x = o.get("customer", "Elm Fork Barbecue"), many = o.linked(x, "places").length;
  const html = objectScreen(o, "customer", x._key, H);
  assert.match(html, new RegExp(`8 of ${many}, newest first · <a href="#thing=customer&amp;key=elm\\+fork\\+barbecue&amp;all=places">See all</a>`));
  const all = objectScreen(o, "customer", x._key, { ...H, all: "places" });
  assert.equal((all.match(/<th scope="row"[^>]*>/g) ?? []).length, many);
  assert.doesNotMatch(all, /See all|Properties<\/h2>/);
  assert.equal(objectScreen(o, "customer", x._key, { ...H, all: "nothing" }), html, "a link that is not there shows the page");
  assert.doesNotMatch(objectScreen(o, "customer", x._key, { ...H, instead: ["pays"] }), /Pays prices/);
});

test("a kind's list: dated ones newest first and whose each is, and all of them when asked", () => {
  const days = (h) => [...h.matchAll(/<td[^>]*>([A-Z][a-z]{2} \d{1,2}, \d{4})<\/td>/g)].map((m) => Date.parse(m[1]));
  const some = thingScreen(o, "order", { ...H, list: 50 }), total = o.things("order").length;
  assert.ok(days(some).every((d, i, a) => !i || a[i - 1] >= d));
  assert.equal(days(some)[0], Math.max(...o.things("order").map((x) => Date.parse(`${x.date} 00:00`))));
  assert.match(some, new RegExp(`50 of ${total.toLocaleString("en-US")}, newest first · <a href="#thing=order&amp;all=1">See all</a>`));
  assert.match(some, /<th scope="col"[^>]*>Customer<\/th>/);
  assert.equal((thingScreen(o, "order", { ...H, all: true }).match(/<th scope="row"[^>]*>/g) ?? []).length, total);
  const lines = thingScreen(o, "order_line", { ...H, list: 50 }), n = o.things("order_line").length;
  assert.match(lines, n > 2000 ? />See 2,000</ : />See all</, "it never says all where it is not");
  assert.match(thingScreen(o, "customer", { ...H, list: 5 }), /5 of 40, by spend/, "the rest stay biggest first");
});
