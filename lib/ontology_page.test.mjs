// lib/ontology_page.js: the map of a business and one kind's page, on Henderson's made-up files. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices, importBills } from "./importer.js";
import { ontologyOf, THINGS } from "./ontology.js";
import { mapScreen, thingScreen } from "./ontology_page.js";

const { files } = build();
const o = ontologyOf({ rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, bills: importBills(files[`${PREFIX}supplier-bills.csv`]).rows });

test("the map: a card for every kind, its count and where it stands, and the drawing of every link", () => {
  const html = mapScreen(o, { href: (p) => `#${new URLSearchParams(p)}` });
  for (const k of Object.keys(THINGS)) assert.ok(html.includes(`href="#thing=${k}"`), k);
  assert.match(html, /40 customers/);
  assert.match(html, /Ready to fill/);
  assert.match(html, /Waiting for a file/, "stock is waiting: no count was sent here");
  assert.equal((html.match(/class="om-edge/g) ?? []).length, 22, "every link drawn");
  assert.match(html, /<title>Customer places order: 1,750 pairs<\/title>/);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b|ontology/i, "no dashes, no 'records', and plain words on the screen");
});

test("one kind's page: its properties with the one that names it, its actions, its links with their counts", () => {
  const html = thingScreen(o, "customer", { href: (p) => `#${new URLSearchParams(p)}` });
  assert.match(html, /Account <span class="om-tag">Names it<\/span>/);
  assert.match(html, /Log quote/);
  assert.match(html, /Places orders<\/span><span class="ws-num">1,750</);
  assert.match(html, /href="#thing=order"/);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b/i);
});
