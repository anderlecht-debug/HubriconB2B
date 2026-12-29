// Documents filled from the map (lib/document.js, lib/document_page.js; docs/build/DOCUMENTS.md): a quote, a packing
// list and a report, on made-up files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DOCUMENTS, OUTSIDE, checkDocument, fillDocument } from "./document.js";
import { filledIn } from "./blanks.js";
import { documentScreen, documentsScreen, messageOf } from "./document_page.js";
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
  assert.match(of({ blocks: [{ block: "facts", show: [S("days_to_pay")] }] }).say, /stays inside the business/);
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

test("what is shared or copied never carries a mark of ours: every document there is, with its boxes empty and with them typed in", () => {
  const given = { rows: [line(2, "Acme", "1", day(1), "Wire", "W-1", 2, 1600), line(3, "Acme", "2", day(40), "Wire", "W-1", 2, 1600)], bills, files: { invoices: "s.csv", bills: "b.csv" }, today: day(60),
    setup: { entered: { quote: [{ quote: "Q-1", account: "Acme", date: day(2), what: "Two coils", status: "open" }], job: [{ job: "J-1", account: "Acme", what: "Cut to length", due: day(9), status: "open" }] } } };
  const ont = ontologyOf(given), marked = [];
  for (const [id, d] of Object.entries(DOCUMENTS)) {
    const x = d.of ? ont.things(d.of)[0] : null, filled = d.of && !x ? null : fillDocument(d, ont, x ? { key: x._key } : {});
    if (!filled?.blocks) continue;
    const words = messageOf({ ...filled, business: "Corvale" }), boxes = (words.match(/\{\{/g) ?? []).length;
    if (boxes) marked.push(id);
    assert.doesNotMatch(filledIn(words, []), /\{\{|\}\}/, id);
    const typed = filledIn(words, Array.from({ length: boxes }, (_, i) => `typed ${i}`));
    assert.doesNotMatch(typed, /\{\{|\}\}/, id);
    for (let i = 0; i < boxes; i++) assert.ok(typed.includes(`typed ${i}`), `${id}: box ${i} is in it`);
  }
  assert.ok(marked.length >= 2, `documents with a box to type in: ${marked}`);
  assert.equal(filledIn("Total: {{gap 0}}\nTerms: {{slot 1}}", []), "Total: ____");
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

test("the report counts its late invoices to the page's own day, whatever was paid after it", () => {
  const sold = (n, when, due, paid) => ({ ...line(n, "Harlow Machine", `R${n}`, when, "Bolt", "B-1", 1, 1000), due, paid });
  const given = { rows: [sold(2, "2026-05-01", "2026-05-31", null), sold(3, "2026-05-02", "2026-06-01", "2026-06-07"), sold(4, "2026-06-05", "2026-07-05", null)], bills: [], files: { invoices: "s.csv" }, setup: {} };
  const html = paper(screen("doc=report", given));
  assert.match(html, /Through June 5, 2026/);
  assert.match(html, /<h3>Past due<\/h3><p>As of June 5, 2026, the last invoice in your files\.<\/p>/);
  assert.match(html, /May 31, 2026<\/td><td class="ws-num"[^>]*>5 days/);
});

// ── a statement: what is late, and a credit ──
const owes = (n, invoice, cents, due) => ({ line: n, who: "Acme Fabricating", invoice, when: day(0), what: "Bolt", code: "B-1", qty: cents < 0 ? -1 : 1, unitCents: Math.abs(cents), cents, ...(due == null ? {} : { due }) });
// one paid invoice, 60 days on, so the files tell what is open and end that day
const paid = { line: 9, who: "Other Co", invoice: "Z9", when: day(60), what: "Bolt", code: "B-1", qty: 1, unitCents: 100, cents: 100, due: day(60), paid: day(60) };
const statement = (...rows) => fillDocument(DOCUMENTS.statement, ontologyOf({ rows: [...rows, paid], bills: [], files: { invoices: "s.csv" }, setup: {} }), { key: "Acme Fabricating", business: "Corvale Coatings" });
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const linesOf = (d) => d.blocks.find((b) => b.block === "lines"), totals = (d) => d.blocks.filter((b) => b.block === "total").map((b) => [b.label, b.value]);
const col = (d, label) => { const b = linesOf(d), at = b.columns.findIndex((c) => c.label === label); return at < 0 ? null : b.rows.map((r) => r[at]); };

test("a statement says how many days late each invoice is, to the last day of the files, and what is past due", () => {
  const d = statement(owes(2, "A1", 10000, day(30)), owes(3, "A2", 5000, day(60)), owes(4, "A3", 2500, day(90)));
  assert.equal(d.as_of, day(60));
  assert.deepEqual(col(d, "Days late"), [30, null, null], "due the last day is not late yet");
  assert.deepEqual(totals(d), [["Past due", 100], ["Left to pay", 175]]);
  assert.match(text(paper(documentScreen(d))), /Through November 30, 2026.*Days late.*A1.* 30 \$100\.00 \$100\.00.*Past due \$100\.00 Left to pay \$175\.00/);
});

test("with nothing late there is no column of days and no past due; an invoice with no due date is said, never called on time", () => {
  const d = statement(owes(2, "A1", 10000, day(90)), owes(3, "A2", 5000));
  assert.equal(col(d, "Days late"), null);
  assert.deepEqual(totals(d), [["Left to pay", 150]]);
  assert.match(d.notes.join(" "), /1 of 2 open invoices have no due date in your files, so it is not marked late/);
});

test("an open credit prints as money owed back, is never late, and the total is still the sum of the lines", () => {
  const d = statement(owes(2, "A1", 10000, day(30)), owes(3, "C1", -4050, day(10)));
  assert.deepEqual(col(d, "Left to pay"), [100, -40.5]);
  assert.deepEqual(col(d, "Days late"), [30, null]);
  assert.deepEqual(totals(d), [["Past due, credits taken off", 59.5], ["Left to pay", 59.5]], "never behind on more than they owe");
  assert.match(text(paper(documentScreen(d))), /-\$40\.50.*Left to pay \$59\.50/);
  assert.deepEqual(totals(statement(owes(2, "A1", 700, day(30)), owes(3, "C1", -4050, day(10)))), [["Left to pay", -33.5]], "a credit that covers it: nothing is past due");
});

test("a total added up, and days late, stand only on a column that is there and that the reader may see", () => {
  const S = (property, more = {}) => ({ property, label: "x", ...more }), of = (show, total, reader = "customer") => checkDocument({ name: "x", of: "customer", reader, blocks: [{ block: "lines", path: ["places"], show }, ...(total ? [{ block: "total", added: true, label: "x", ...total }] : [])] });
  assert.match(of([S("left_usd")], { property: "total_usd" }).say, /no column "total_usd" above it/);
  assert.match(of([S("order")], { property: "order" }).say, /no column "order" above it to add up/);
  assert.match(of([S("left_usd")], { property: "left_usd", late: "days_past_due" }).say, /no column of days late/);
  assert.match(of([S("days_past_due", { owed: "units" })]).say, /units stays inside the business/);
  assert.match(of([S("days_past_due", { owed: "due" })]).say, /due is not a number/);
  assert.equal(of([S("days_past_due", { owed: "left_usd" }), S("left_usd")], { property: "left_usd", late: "days_past_due" }).document.blocks[1].kind, "order");
});

// ── the page it prints on ──
test("the foot of every sheet says which page it belongs to: what, whose, which day and how many lines", () => {
  const foot = (d) => text(documentScreen(d).match(/<tfoot><tr><td>(.*?)<\/td>/)[1]).trim();
  assert.equal(foot(fillDocument(DOCUMENTS.packing_list, ont, { key: "A1" })), "Packing list A1 for Harlow Machine, October 1, 2026, 2 lines");
  assert.equal(foot(statement(owes(2, "A1", 10000, day(30)))), "Statement for Acme Fabricating, through November 30, 2026, 1 line");
  assert.equal(foot({ title: "Purchase order", number: "PO-1", as_of: day(0), notes: [], blocks: [{ block: "facts", facts: [{ label: "To", value: "Big Valley", type: "text" }, { label: "Date", value: day(0), type: "date" }] }, { block: "lines", columns: [], rows: Array(60).fill([]) }] }), "Purchase order PO-1 to Big Valley, October 1, 2026, 60 lines");
  assert.equal(foot(fillDocument(DOCUMENTS.report, ont)), "The last four weeks, through November 20, 2026");
});

test("the total closes the table it adds up, a code stays in one piece, and each figure carries its label for a phone", () => {
  const html = paper(documentScreen(statement(owes(2, "A1", 10000, day(30)), owes(3, "A2", 5000, day(90)))));
  assert.match(html, /<tbody class="dc-close"><tr><td[^>]*>A2<.*?<tr class="dc-late">.*?Past due.*?<tr class="dc-total">.*?Left to pay.*?<\/tbody><\/table>/, "with the last line, so a sheet can't hold the total alone");
  assert.match(html, /<td class="dc-one dc-name" data-l="Invoice">A1</);
  assert.match(html, /<td class="ws-num" data-l="Left to pay">\$100\.00</);
  // one too long to stand whole may break, so it never pushes the figures off the sheet
  const long = { title: "x", notes: [], blocks: [{ block: "lines", columns: [{ property: "code", label: "Code", type: "text" }, { property: "what", label: "Item", type: "text" }], rows: [["B-1", "Bolt"], ["X".repeat(25), "Nut"]] }] };
  assert.match(documentScreen(long), /<td class="dc-one dc-code" data-l="Code">B-1<\/td><td class="dc-name">Bolt<.*<td class="dc-code" data-l="Code">X/);
});

test("a job sheet has a tall box for notes, and speaks of the shop beside it; a customer's page does not", () => {
  const o = ontologyOf({ ...inputs, setup: { entered: { job: [{ job: "J-1", account: "Harlow Machine", what: "Weld", qty: 4, due: day(70), status: "open" }] } } });
  const d = fillDocument(DOCUMENTS.job_sheet, o, { key: "J-1", business: "Corvale Coatings" });
  assert.match(documentScreen(d), /dc-blank is-ruled is-tall"><span class="dc-k">Notes/);
  assert.match(text(documentScreen(d)), /Job sheet J-1 for Harlow Machine, due December 10, 2026.*Before you print.*Print it for the shop\./);
  assert.match(text(documentsScreen([d, d])), /Before you print.*Print them for the shop\./);
  assert.doesNotMatch(documentsScreen([d]), /Before they go|sends them/);
  assert.match(text(documentsScreen([fillDocument(DOCUMENTS.quote, ont, { key: "Q-1" })])), /Before they go.*Hubris sends them to no one/);
});
