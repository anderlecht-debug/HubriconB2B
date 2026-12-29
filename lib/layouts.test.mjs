// The layout book (lib/layouts.js; docs/build/ONTOLOGY.md, "The pipeline learns"): one owner says which column is
// which, once; every file after, theirs or another client's, is read with no question; the book keeps names, never a value.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyBook, headerOf, keepable, namesOf, readInvoices, teach } from "./layouts.js";

// an export from a system whose column names the importer has never seen (every name invented)
const file = (who) => [
  "Bill-to party,Doc dt,Material,Net value,Doc no",
  `${who},2026-10-01,Hex bolt,120.00,9001`,
  `${who},2026-10-08,Hex bolt,80.50,9002`,
  "Quarry Fabrication,2026-10-09,Flat washer,44.00,9003",
].join("\n");
const picks = { who: "Bill-to party", when: "Doc dt", what: "Material", cents: "Net value" };

test("a file in a layout never seen is asked which column is which, with its own headings to choose from", () => {
  const r = readInvoices(file("Harlow Machine"), emptyBook());
  assert.equal(r.rows.length, 0);
  assert.deepEqual(r.pick.missing, ["who", "when", "what", "cents"]);
  assert.deepEqual(r.pick.headings, ["Bill-to party", "Doc dt", "Material", "Net value", "Doc no"]);
});

test("the owner's answer reads the file and teaches the book; the next client's file in that layout reads with no question", () => {
  const one = readInvoices(file("Harlow Machine"), emptyBook(), { picks, client: "c1" });
  assert.equal(one.rows.length, 3);
  assert.deepEqual(one.rows[0], { line: 2, who: "Harlow Machine", when: "2026-10-01", what: "Hex bolt", cents: 12000, invoice: "9001", marked: { under: "Doc no", no: "9001" } });
  assert.deepEqual(one.learned.map((l) => l.key), ["who", "when", "what", "cents"]);
  const two = readInvoices(file("Elm Fork Barbecue"), one.book, { client: "c2" });
  assert.equal(two.ask, null);
  assert.equal(two.rows.length, 3);
  assert.equal(two.rows[0].who, "Elm Fork Barbecue");
  // a second client teaching the same name counts it; the same client again does not
  const again = teach(one.book, headerOf(file("x")).cells, picks, "c2");
  assert.equal(again.book.names.who.billtoparty.clients.length, 2);
  assert.equal(teach(again.book, headerOf(file("x")).cells, picks, "c2").learned.length, 0);
});

test("the book keeps a column's name and what it is, never a value: no digit, nothing that is one of the file's own cells", () => {
  assert.equal(keepable("Bill-to party"), true);
  assert.equal(keepable("Acct 40211"), false, "a number never rides in as a name");
  assert.equal(keepable("2026-10-01"), false);
  assert.equal(keepable("Harlow Machine", new Set(["harlowmachine"])), false, "a heading that is also a value in the file");
  assert.equal(keepable("x"), false);
  // a file whose header row is one of its own customers' names: the name is read, never kept
  const odd = ["Harlow Machine,Doc dt,Material,Net value", "Harlow Machine,2026-10-01,Hex bolt,1.00", "Harlow Machine,2026-10-02,Hex bolt,2.00"].join("\n");
  const r = readInvoices(odd, emptyBook(), { picks: { who: "Harlow Machine", when: "Doc dt", what: "Material", cents: "Net value" }, client: "c1" });
  assert.equal(r.rows.length, 2);
  assert.ok(!r.book.names.who?.harlowmachine, "the customer's name is not in the book");
  assert.doesNotMatch(JSON.stringify(r.book.names).replace(/"c1"/g, ""), /\d/, "no digit in what the book learned");
});

test("a pick that names no heading of the file, or a key the importer does not read, teaches nothing", () => {
  const t = teach(emptyBook(), ["A", "B", "C"], { who: "Nope", colour: "A" }, "c1");
  assert.deepEqual(t.learned, []);
  assert.deepEqual(namesOf(t.book), {});
});
