// Documents filled from the map (lib/document.js, lib/document_page.js; docs/build/DOCUMENTS.md): a quote, a packing
// list and a report, on made-up files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DOCUMENTS, OUTSIDE, checkDocument, fillDocument } from "./document.js";
import { documentScreen, messageOf } from "./document_page.js";
import { businessParams, businessScreen } from "./owner_business.js";
import { THINGS, ontologyOf, propertiesOf } from "./ontology.js";

const day = (n) => new Date(Date.UTC(2026, 9, 1 + n)).toISOString().slice(0, 10);
const line = (n, who, invoice, when, what, code, qty, unitCents) => ({ line: n, who, invoice, when, what, code, qty, unitCents, cents: qty == null ? unitCents : qty * unitCents });
const rows = [
  line(2, "Harlow Machine", "A1", day(0), "Hex bolt", "HB-8", 40, 250),
  line(3, "Harlow Machine", "A1", day(0), "Flat washer", "FW-8", null, 1200),
  line(4, "Harlow Machine", "A1", day(0), "Hex bolt returned", "HB-8", -5, 250),
  line(5, "Dunn <b>Tools</b>", "B1", day(50), "Hex bolt", "HB-8", 10, 300),
];
const bills = [{ line: 2, supplier: "Secret Steel", when: day(-5), what: "Hex bolt", code: "HB-8", qty: 100, unitCents: 111, cents: 11100 }];
const quote = { quote: "Q-1", account: "Harlow Machine", date: day(40), what: "Brackets, cut & bent", total_usd: 4850.5, status: "lost", day: day(40) };
const inputs = { rows, bills, files: { invoices: "sales.csv", bills: "bills.csv" }, setup: { business: "Corvale Coatings", entered: { quote: [quote] } } };
const ont = ontologyOf(inputs);
const screen = (address, given = inputs) => businessScreen(given, businessParams(address));
/** The page that prints, without the notes beside it. */
const paper = (html) => html.slice(html.indexOf("<article"), html.indexOf("</article>"));

test("a packing list carries what goes in the box: no price, no credit, and a missing quantity is said, not left out", () => {
  const d = fillDocument(DOCUMENTS.packing_list, ont, { key: "A1", business: "Corvale Coatings" });
  assert.deepEqual(d.blocks.find((b) => b.block === "lines").rows, [["HB-8", "Hex bolt", 40], ["FW-8", "Flat washer", null]]);
  assert.match(d.notes.join(" "), /1 credit is left off/);
  assert.match(d.notes.join(" "), /1 of 2 lines have no quantity in your files/);
  const html = screen("thing=order&key=a1&doc=packing_list");
  assert.doesNotMatch(paper(html), /\$/);
  assert.match(paper(html), /Corvale Coatings.*Packing list.*A1.*Harlow Machine/s);
  assert.match(html, /Sales\.csv, lines 2, 3, 4/);
});

test("a quote prints its number, words and total to the cent, and never that it was lost", () => {
  const html = screen("thing=quote&key=Q-1&doc=quote");
  assert.match(paper(html), /Brackets, cut &amp; bent/);
  assert.match(paper(html), /\$4,850\.50/);
  assert.doesNotMatch(paper(html), /lost|Hubris|Hubricon/i);
  assert.match(html, /data-doc="Quote Q-1 Harlow Machine"/);
  assert.match(screen("thing=quote&key=Q-9&doc=quote"), /No quote &quot;Q-9&quot;|No quote "Q-9"/);
});

test("a document a customer reads can't be made to carry a cost, a supplier, or another customer", () => {
  const of = (extra) => checkDocument({ name: "x", of: "order", reader: "customer", ...extra });
  const S = (property) => ({ property, label: "x" });
  assert.match(of({ blocks: [{ block: "facts", show: [S("days_past_due")] }] }).say, /stays inside the business/);
  assert.match(of({ blocks: [{ block: "lines", path: ["has_line", "line_item"], show: [S("last_cost_usd")] }] }).say, /can't carry items/);
  // through an item, back out to everyone who bought it
  assert.match(of({ blocks: [{ block: "lines", path: ["has_line", "line_item", "line_item"], show: [S("amount_usd")] }] }).say, /can't carry items/);
  assert.match(of({ of: "supplier", blocks: [{ block: "facts", show: [S("supplier")] }] }).say, /can't carry suppliers/);
  assert.match(of({ blocks: [{ block: "list", tool: {} }] }).say, /can't carry one/);
  assert.match(of({ reader: undefined, blocks: [] }).say, /reader is/);
  for (const [kind, props] of Object.entries(OUTSIDE)) for (const p of props) {
    assert.ok(THINGS[kind] && propertiesOf(kind)[p], `${kind}.${p} is on the map`);
    assert.doesNotMatch(p, /cost|margin|supplier|status|note/, `${kind}.${p}`);
  }
  // everything a customer's document can walk to stays with the one customer it is about
  for (const key of ["A1", "B1"]) assert.ok(!paper(screen(`thing=order&key=${key}&doc=packing_list`)).includes(key === "A1" ? "Dunn" : "Harlow"));
});

test("a spec that names what the map does not have is refused in words that say what to fix", () => {
  const say = (raw) => checkDocument(raw).say;
  assert.match(say(null), /A document is/);
  assert.match(say({ name: "x", reader: "owner", of: "constructor", blocks: [] }), /not a kind of thing/);
  assert.match(say({ name: "x", reader: "owner", of: "order", blocks: [{ block: "facts", show: [{ property: "colour", label: "x" }] }] }), /no "colour"/);
  assert.match(say({ name: "x", reader: "owner", of: "order", blocks: [{ block: "lines", path: ["sent"], show: [] }] }), /no link "sent"/);
  assert.match(say({ name: "x", reader: "owner", blocks: [{ block: "total", property: "total_usd", label: "x" }] }), /whole business/);
  assert.match(say({ name: "x", reader: "owner", of: "order", blocks: [{ block: "total", property: "account", label: "x" }] }), /a total is a number/);
});

test("the report adds up from the owner's files, says what waits for a file, and prints a name as words", () => {
  const html = paper(screen("doc=report"));
  assert.match(html, /Through November 20, 2026/);
  assert.match(html, /Invoiced, last 4 weeks<\/dt><dd>\$30\.00/);
  assert.match(html, /The 4 weeks before<\/dt><dd>\$99\.50/);
  assert.match(html, /Dunn &lt;b&gt;Tools&lt;\/b&gt;/);
  assert.match(html, /This fills once Hubris has your paid dates/);
});

test("a thing's page offers the documents it can be, the map the report, and a document asked of the wrong thing is refused", () => {
  assert.match(screen("thing=order&key=a1"), /href="#business\?thing=order&amp;key=harlow\+machine%7Ca1&amp;doc=packing_list">Print packing list/);
  assert.match(screen("thing=quote&key=Q-1"), /doc=quote/);
  assert.doesNotMatch(screen("thing=customer&key=Harlow%20Machine"), /doc=(quote|packing_list|report)\b/);
  assert.match(screen(""), /doc=report/);
  assert.match(screen("thing=customer&key=Harlow%20Machine&doc=quote"), /opens from quote pages/);
  assert.equal(businessParams("doc=toString").doc, undefined);
});

test("more lines than the page holds is refused, never cut short", () => {
  const many = Array.from({ length: 501 }, (_, i) => line(i + 2, "Harlow Machine", "A1", day(0), `Part ${i}`, `P-${i}`, 1, 100));
  const d = fillDocument(DOCUMENTS.packing_list, ontologyOf({ rows: many, bills: [], files: { invoices: "s.csv" }, setup: {} }), { key: "A1" });
  assert.match(d.say, /501 lines, more than the 500/);
});

test("a blank is named for a screen reader and marked for the page's script", () => {
  const html = documentScreen(fillDocument(DOCUMENTS.quote, ont, { key: "Q-1" }));
  assert.match(html, /role="textbox" aria-label="Good until"[^>]*data-doc-slot/);
  assert.match(html, /name isn&#39;t on file/);
});

test("two customers on one invoice number: each one's page carries their own lines, and no path reaches the other's", () => {
  const both = [line(2, "Acme", "100", day(1), "Bolt", "B-1", 5, 100), line(3, "Zeta Rival", "100", day(2), "Secret part", "S-1", 7, 999)];
  const given = { rows: both, bills: [], files: { invoices: "s.csv" }, setup: { entered: { quote: [{ ...quote, account: "Acme", status: "won", order: "100" }] } } };
  const o = ontologyOf(given);
  for (const [who, own, other] of [["Acme", "Bolt", /Secret|Zeta/], ["Zeta Rival", "Secret part", /Bolt|Acme/]]) {
    const d = fillDocument(DOCUMENTS.packing_list, o, { key: o.things("order").find((x) => x.account === who)._key });
    assert.equal(d.blocks.find((b) => b.block === "lines").rows.length, 1);
    assert.match(JSON.stringify(d.blocks), new RegExp(own));
    assert.doesNotMatch(JSON.stringify(d.blocks), other);
  }
  for (const [of, path, key] of [["customer", ["places", "has_line"], "Acme"], ["quote", ["became", "has_line"], "Q-1"]]) {
    const spec = checkDocument({ name: "x", of, reader: "customer", blocks: [{ block: "lines", path, show: [{ property: "item", label: "x" }] }] });
    assert.deepEqual(fillDocument(spec.document, o, { key }).blocks[0].rows, [["Bolt"]]);
  }
});

test("a line that is another customer's is left off and said, wherever the map might hand one over", () => {
  // a map that hands over a stranger's line, as one keyed by the number alone did
  const o = ontologyOf(inputs), a1 = o.get("order", "A1"), stranger = o.things("order_line").find((r) => r.account !== "Harlow Machine");
  const d = fillDocument(DOCUMENTS.packing_list, { ...o, walk: (...a) => [...o.walk(...a), stranger] }, { key: a1._key });
  assert.equal(d.blocks.find((b) => b.block === "lines").rows.length, 2);
  assert.match(d.notes.join(" "), /1 line is left off: another customer has the same number/);
});

test("a number used twice by one customer is said, a part of a unit prints whole, and a report waits for invoices", () => {
  const twice = [line(2, "Acme", "1", day(1), "Wire", "W-1", 0.0625, 1600), line(3, "Acme", "1", day(40), "Wire", "W-1", 2, 1600)];
  const given = { rows: twice, bills: [], files: { invoices: "s.csv" }, setup: {} };
  assert.match(fillDocument(DOCUMENTS.packing_list, ontologyOf(given), { key: "1" }).notes.join(" "), /used twice/);
  assert.match(paper(screen("thing=order&key=1&doc=packing_list", given)), />0\.0625</);
  assert.match(screen("doc=report", { rows: [], bills, files: { bills: "b.csv" }, setup: {} }), /fills from your invoices/);
  assert.match(screen("thing=constructor&key=x"), /Your business, mapped/);
});

test("a document's message says what the page prints, and names the boxes in the order they stand on the page", () => {
  const filled = { title: "Quote", number: "Q-9", business: "Corvale", as_of: day(0), thing: { account: "Harlow" }, notes: [], document: "Quote", blocks: [
    { block: "facts", facts: [{ label: "For", value: "Harlow" }] },
    { block: "lines", columns: [{ label: "Item", type: "text" }, { label: "Each", type: "number", unit: "$", must: true }, { label: "Note", type: "text" }], rows: [["Bolt", 2.5, null], ["Nut & \"washer\"", null, null]] },
    { block: "total", label: "Total", value: null, type: "number", unit: "$" },
    { block: "blank", label: "Terms", hint: "anything agreed" }] };
  const text = messageOf(filled), html = documentScreen(filled);
  assert.equal(text, 'Quote Q-9 from Corvale\nFor: Harlow\n\nBolt\nEach $2.50\n\nNut & "washer"\nEach {{gap 0}}\n\nTotal: {{gap 1}}\nTerms: {{slot 2}}');
  assert.deepEqual([...html.matchAll(/aria-label="([^"]+)"[^>]*data-doc-slot/g)].map((m) => m[1]), ["Each", "Total", "Terms"]);
  assert.match(html, /data-doc-share="Quote Q-9[^"]*Nut &amp; &quot;washer&quot;/);
});
