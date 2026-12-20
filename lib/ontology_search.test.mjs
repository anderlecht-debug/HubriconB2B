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
  assert.match(html, /value="elm &lt;b&gt;"/);
  assert.match(searchScreen(searchAll(o, "elm fork"), { href: (p) => `#${new URLSearchParams(p)}` }), /href="#thing=customer&amp;key=elm\+fork\+barbecue"/);
  assert.match(searchScreen(searchAll(o, "zebra")), /Nothing in your business matches/);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b/i);
});
