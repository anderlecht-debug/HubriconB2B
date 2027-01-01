// The Files view (lib/files_page.js, lib/build_map.js fileMap): every file that is in, what each fills, and its lines to whoever may see them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileMap } from "./build_map.js";
import { filesScreen, sideFiles } from "./files_page.js";
import { ontologyOf } from "./ontology.js";

const href = (p) => `#${new URLSearchParams(p)}`;
const rows = Array.from({ length: 130 }, (_, i) => ({ line: i + 2, who: i % 2 ? "Oak Foundry" : "Pine <Works>", invoice: String(100 + i), when: "2026-05-04", what: "Hex bolt", code: "HB", qty: 2, unitCents: 150, cents: 300 }));
const bills = [{ line: 2, supplier: "Corvid Steel", bill: "B1", when: "2026-05-01", what: "Hex bolt", code: "HB", qty: 9, unitCents: 70, cents: 630 }];
const statement = [{ line: 2, date: "2026-05-02", desc: "RENT", cents: -90000 }];
const inputs = { rows, bills, statement, files: { invoices: "sales.csv", bills: "bills.csv" }, setup: {} }, ont = ontologyOf(inputs), map = fileMap({ inputs, ont });
const lines = (html) => html.slice(html.indexOf("om-lines-of"));

test("every file that is in stands once, with a line to each kind it fills; a bank statement fills none", () => {
  const by = Object.fromEntries(map.files.map((f) => [f.name, f]));
  assert.deepEqual(Object.keys(by).sort(), ["Bank statement", "bills.csv", "sales.csv"]);
  assert.ok(["order", "customer", "item", "order_line"].every((k) => by["sales.csv"].kinds.includes(k)));
  assert.ok(["supplier", "supplier_bill", "item"].every((k) => by["bills.csv"].kinds.includes(k)) && !by["bills.csv"].kinds.includes("customer"));
  assert.deepEqual(by["Bank statement"].kinds, []);
  const html = filesScreen(ont, map, { href, inputs });
  assert.equal((html.match(/class="om-edge/g) ?? []).length, map.files.reduce((t, f) => t + f.kinds.length, 0));
  assert.deepEqual(sideFiles(map, { href }).map((f) => [f.name, f.n]), map.files.map((f) => [f.name, f.n]));
});

test("the file that is open shows its first hundred lines, each column saying where on the map it goes, and its words can't write the page", () => {
  const html = lines(filesScreen(ont, map, { href, inputs }));
  assert.equal((html.match(/<tr><td>/g) ?? []).length, 100); assert.match(html, /The first 100 of 130 lines/);
  assert.match(html, />Customer<span>.*?Customers<\/span>/s); assert.match(html, /\$1\.50/);
  assert.match(html, /Pine &lt;Works&gt;/); assert.doesNotMatch(html, /<Works>/);
  const bank = lines(filesScreen(ont, map, { href, inputs, at: "bank" }));
  assert.match(bank, /<h2>Bank statement<\/h2>/); assert.match(bank, /RENT/);
});

test("somebody who may not see the lines sees none of them, and a file address nobody has opens the first file", () => {
  const shut = filesScreen(ont, map, { href, inputs, may: false });
  assert.doesNotMatch(lines(shut), /\$|Oak Foundry|<table/); assert.match(shut, /hidden for your role/);
  assert.match(lines(filesScreen(ont, map, { href, inputs, at: "nope" })), /sales\.csv/);
});

test("with nothing in, it says so", () => {
  const none = { rows: [], setup: {} }, o = ontologyOf(none);
  assert.match(filesScreen(o, fileMap({ inputs: none, ont: o }), { href, inputs: none }), /No files are in yet/);
});

test("a list's name is read whole in its box, and a name too long for any box says it is cut and says itself whole when pointed at", () => {
  const long = "Awnings taken down for the winter and stored in the north yard", named = (names) => filesScreen(ont, { files: map.files, kinds: names.map((name, i) => ({ ...map.kinds[0], kind: i ? `own_${i}` : map.kinds[0].kind, name })) }, { href, inputs });
  const html = named(["Orders", "Customers on your list"]); assert.match(html, />Customers on your list<\/text>/);
  const wide = named([long]), said = /<text class="om-node-t"[^>]*>(Awnings[^<]*)<\/text>/.exec(wide)[1]; assert.match(said, /…$/); assert.ok(long.startsWith(said.slice(0, -1))); assert.ok(wide.includes(`<title>${long}</title>`));
});
