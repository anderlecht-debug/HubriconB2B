// lib/ontology_search.js on Henderson's made-up files: one box finds customers, items and suppliers by name, lists a
// kind the words name, and finds a thing by its other words. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { ontologyOf } from "./ontology.js";
import { searchAll, searchScreen } from "./ontology_search.js";

const { files } = build();
const o = ontologyOf({ rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, bills: importBills(files[`${PREFIX}supplier-bills.csv`]).rows });

test("a name finds the thing, best first; an item's words find who sells it", () => {
  const r = searchAll(o, "elm fork");
  assert.equal(r.kinds[0].kind, "customer");
  assert.equal(r.kinds[0].things[0].title, "Elm Fork Barbecue");
  const oil = searchAll(o, "fryer oil");
  assert.equal(oil.kinds.find((k) => k.kind === "item").things[0].title, "Fryer oil, 35 lb jug");
  assert.ok(oil.kinds.some((k) => k.kind === "supplier"), "the supplier whose bills carry it, by its words");
});

test("a kind named in the words lists that kind; line kinds only when named", () => {
  const s = searchAll(o, "suppliers");
  assert.equal(s.kinds.length, 1);
  assert.equal(s.kinds[0].kind, "supplier");
  assert.equal(s.kinds[0].total, o.things("supplier").length);
  assert.ok(!searchAll(o, "fryer oil").kinds.some((k) => k.kind === "order_line"));
  assert.ok(searchAll(o, "order lines fryer").kinds.some((k) => k.kind === "order_line"));
  assert.deepEqual(searchAll(o, "   ").kinds, []);
  assert.equal(searchAll(o, "zebra quartz").total, 0);
});

test("the screen: grouped results that open each thing, the words escaped", () => {
  const html = searchScreen(searchAll(o, "elm <b>"), { href: (p) => `#${new URLSearchParams(p)}` });
  assert.match(html, /found for “elm &lt;b&gt;”/);
  assert.doesNotMatch(html, /<input/, "the one box is in the top bar (lib/owner_page.js FIND)");
  assert.match(searchScreen(searchAll(o, "elm fork"), { href: (p) => `#${new URLSearchParams(p)}` }), /href="#thing=customer&amp;key=elm\+fork\+barbecue"/);
  assert.match(searchScreen(searchAll(o, "zebra")), /Nothing in your business matches/);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b/i);
});

test("another word, a slip and a supplier's name for it each find the thing and say how; letters come first", () => {
  const item = (q, ont = o) => searchAll(ont, q).kinds.find((k) => k.kind === "item")?.things ?? [];
  assert.deepEqual(item("frying oil").map((t) => [t.title, t.why]), [["Fryer oil, 35 lb jug", "fits \u201cfrying oil\u201d"]]);
  assert.equal(searchAll(o, "elm frok").kinds[0].things[0].why, "spelled close to \u201cfrok\u201d");
  assert.equal(item("rings").length, 0, "a word is met where a word starts");
  const row = (code, what, line) => ({ line, no: `T-${line}`, who: "Quarry Lane Works", when: "2026-06-01", code, what, qty: 1, unitCents: 100, cents: 100 });
  const b = ontologyOf({ rows: [row("P-9", "Shop special no. 9", 2), row("P-10", "Steel pail, 5 gal", 3), row("P-11", "Primer, 5 gal pail", 4)], bills: [{ line: 2, supplier: "NORDEN", when: "2026-05-01", code: "P-9", what: "Moly paste", qty: 1, unitCents: 50, cents: 50 }] });
  assert.deepEqual(item("moly paste", b).map((t) => t.title), ["Shop special no. 9"], "as its supplier bills it");
  assert.deepEqual(item("buckets", b).map((t) => t.title), ["Steel pail, 5 gal", "Primer, 5 gal pail"], "what it is before what it comes in");
});

test("one kind alone, in full, for See all", () => {
  const all = searchAll(o, "elm fork", { only: "order", per: 200 });
  assert.deepEqual(all.kinds.map((k) => k.kind), ["order"]);
  assert.equal(all.kinds[0].things.length, Math.min(200, all.kinds[0].total));
  assert.doesNotMatch(searchScreen(all), /See all/);
  assert.match(searchScreen(searchAll(o, "elm fork", { only: "order", per: 2 })), /the first 2 shown/);
  // the customers who buy what was found are the same ones the first screen counted
  const some = searchAll(o, "cheese").kinds.find((k) => k.kind === "customer");
  assert.equal(searchAll(o, "cheese", { only: "customer", per: 200 }).kinds[0].things.length, some.total);
});
