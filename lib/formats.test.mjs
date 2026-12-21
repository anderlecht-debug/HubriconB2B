// Any export as the rows every importer reads (lib/formats.js): the same invented invoices saved as Excel, JSON, XML, a
// web page called .xls and old text encodings come back as the rows the CSV gives. Every file here is made up.
//   node --test lib/formats.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { xlsxOf, zipOf } from "../scripts/fixtures/xlsx.mjs";
import { parseCsv } from "./bank.js";
import { readFile } from "./formats.js";
import { importInvoices } from "./importer.js";

const CSV = readFileSync(new URL("../scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv", import.meta.url), "utf8");
const cells = parseCsv(CSV).slice(0, 401).map((r) => r.cells), [HEAD, ...BODY] = cells;
const WANT = importInvoices(cells.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n")).rows;
const bytes = (s) => new TextEncoder().encode(s);
const read = async (data) => { const r = await readFile(data); assert.equal(r.ask, undefined, r.ask); return { ...r, ...importInvoices(r.text) }; };
const bare = (rows) => rows.map(({ line, ...r }) => r);
const at = (name) => HEAD.indexOf(name);
const typed = (row) => row.map((c, i) => (/date/i.test(HEAD[i]) && c ? { day: new Date(`${c} UTC`).toISOString().slice(0, 10) } : /^(qty|unit price|line amount)$/i.test(HEAD[i]) ? Number(c) : c));

test("the fixture is what this file thinks it is", () => {
  assert.ok(WANT.length === 400 && WANT[0].invoice && WANT[0].qty, JSON.stringify(WANT[0]));
});

test("Excel: the same rows as the CSV, dates as days, on the sheet's own line numbers", async () => {
  const got = await read(xlsxOf({ Sheet1: [["Henderson Supply"], [], HEAD, ...BODY.map(typed)] }));
  assert.deepEqual(bare(got.rows), bare(WANT));
  assert.deepEqual(got.rows.map((r) => r.line), WANT.map((r) => r.line + 2), "a title and a blank row above move every line by two");
  // the 1904 calendar an old Mac's workbook counts days in
  assert.deepEqual(bare((await read(xlsxOf({ S: [HEAD, ...BODY.map(typed)] }, { from1904: true }))).rows), bare(WANT));
});

test("Excel: a sheet a month is read as one file; a summary, a hidden sheet and a tips page are not", async () => {
  const months = { Tips: [["How to use this file"]], Jan: [HEAD, ...BODY.slice(0, 200).map(typed)], Feb: [HEAD, ...BODY.slice(200).map(typed)], Totals: [["Month", "Sales"], ["Jan", 5]], Old: [HEAD, ...BODY.map(typed)] };
  const got = await read(xlsxOf(months, { hidden: ["Old"] }));
  assert.deepEqual(bare(got.rows), bare(WANT));
  const { notes } = await readFile(xlsxOf(months, { hidden: ["Old"] }));
  assert.match(notes.join(" "), /^2 sheets laid out the same way were read as one: Jan and Feb\. I read those sheets and left Tips and Totals\./);
});

test("Excel: a code keeps the zeros it shows, a sum keeps no machine dust, a line break in a cell stays in its cell", async () => {
  const { text } = await readFile(xlsxOf({ S: [["Customer", "Date", "Product", "Item Code", "Amount"], ["Ann & Co, Ltd", { day: "2026-02-28" }, "Oil\n35 lb", { code: 42, zeros: 5 }, 0.1 + 0.2]] }));
  assert.equal(text, 'Customer,Date,Product,Item Code,Amount\n"Ann & Co, Ltd",2026-02-28,Oil 35 lb,00042,0.3\n');
});

test("JSON: records however deep, each invoice's lines made rows that carry the invoice, its own total never taken for a line's", async () => {
  const by = new Map();
  for (const r of WANT) (by.get(r.invoice) ?? by.set(r.invoice, []).get(r.invoice)).push(r);
  const invoices = [...by].map(([number, ls]) => ({ number, date: `${ls[0].when}T00:00:00Z`, customer: { id: ls[0].whoNo ?? null, name: ls[0].who }, total: ls.reduce((s, l) => s + l.cents, 0) / 100,
    payments: [{ amount: 1 }, { amount: 2 }], lines: ls.map((l) => ({ name: l.what, qty: l.qty, unitPrice: l.unitCents / 100, amount: l.cents / 100 })) }));
  const pick = (rows) => rows.map((r) => [r.invoice, r.when, r.who, r.what, r.qty, r.unitCents, r.cents].join("|")).sort();
  for (const shape of [invoices, { page: 1, total: 9, data: { invoices } }]) {
    const got = await read(bytes(JSON.stringify(shape)));
    // a list with no name cannot say whose number it is, so only the named one gives the invoice number
    const want = shape === invoices ? WANT.map(({ invoice, ...r }) => r) : WANT;
    assert.deepEqual(pick(got.rows), pick(want));
  }
  const stream = invoices.map((x) => JSON.stringify(x)).join("\n");
  assert.equal((await read(bytes(stream))).rows.length, WANT.length, "one record a line reads the same");
});

test("XML: elements and attributes, one invoice by itself, and Excel's older XML workbook", async () => {
  const one = `<?xml version="1.0"?><!-- made up --><Export><Invoice no="55"><Customer>Harlow &amp; Sons</Customer><InvoiceDate>2026-03-01</InvoiceDate><Lines><Line><Item><![CDATA[Bolt <3/8>]]></Item><Amount>5.00</Amount></Line><Line><Item>Nut</Item><Amount>6.00</Amount></Line></Lines></Invoice></Export>`;
  assert.deepEqual((await read(bytes(one))).rows, [{ line: 2, who: "Harlow & Sons", when: "2026-03-01", what: "Bolt <3/8>", cents: 500, invoice: "55" }, { line: 3, who: "Harlow & Sons", when: "2026-03-01", what: "Nut", cents: 600, invoice: "55" }]);
  const old = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns:ss="s"><Worksheet ss:Name="A"><Table><Row><Cell><Data ss:Type="String">Customer</Data></Cell><Cell><Data ss:Type="String">Date</Data></Cell><Cell><Data ss:Type="String">Product</Data></Cell><Cell><Data ss:Type="String">Memo</Data></Cell><Cell><Data ss:Type="String">Amount</Data></Cell></Row><Row ss:Index="4"><Cell><Data ss:Type="String">Ann</Data></Cell><Cell><Data ss:Type="DateTime">2026-01-02T00:00:00.000</Data></Cell><Cell><Data ss:Type="String">Oil</Data></Cell><Cell ss:Index="5"><Data ss:Type="Number">12.5</Data></Cell></Row></Table></Worksheet></Workbook>`;
  const [r] = (await read(bytes(old))).rows;
  assert.deepEqual([r.line, r.who, r.when, r.cents], [4, "Ann", "2026-01-02", 1250]);
});

test("a web page a system calls .xls, a zip of one file, and text saved in older alphabets", async () => {
  const page = `<html><head><style>td{}</style></head><body><table border=1><tr><th>Customer<th>Date<th>Item<th>Amount</tr><tr><td>Caf&#233;&nbsp;Ann</td><td>1/2/2026</td><td><b>Oil</b></td><td>$1,200.00</td></tr></table></body></html>`;
  assert.deepEqual((await read(bytes(page))).rows, [{ line: 2, who: "Café Ann", when: "2026-01-02", what: "Oil", cents: 120000 }]);
  const plain = "Customer,Date,Item,Amount\nCafé Ann,1/2/2026,Oil,12.00\n", want = importInvoices(plain).rows;
  assert.deepEqual((await read(zipOf({ "__MACOSX/._a.csv": "x", "a.csv": plain }))).rows, want);
  assert.deepEqual((await read(new Uint8Array(Buffer.from(plain, "latin1")))).rows, want, "Windows");
  assert.deepEqual((await read(new Uint8Array(Buffer.from(`\ufeff${plain}`, "utf16le")))).rows, want, "UTF-16, marked");
  assert.deepEqual((await read(new Uint8Array(Buffer.from(plain, "utf16le")))).rows, want, "UTF-16, unmarked");
  assert.equal((await readFile(bytes(plain))).text, plain, "a plain CSV comes through as it was");
});

test("what cannot be read is refused in one sentence that says what to send, and never throws", async () => {
  const whole = xlsxOf({ S: [HEAD, ...BODY.map(typed)] });
  for (const [data, say] of [
    [new Uint8Array(0), /empty/], [bytes("  \n"), /empty/], [new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2]), /older Excel file, or one with a password/],
    [bytes("%PDF-1.7"), /can't read this kind/], [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 13]), /can't read this kind/], [whole.subarray(0, whole.length - 900), /damaged/],
    [zipOf({ "a.csv": "x", "b.csv": "y" }), /more than one file/], [zipOf({ "word/document.xml": "<x/>", "[Content_Types].xml": "<x/>" }), /can't read this kind/],
    [bytes('{"invoices":[{"number":1,'), /damaged/], [bytes("[]"), /no rows/], [bytes("<a><b></a>"), /damaged/], [xlsxOf({ S: [] }), /no rows/],
  ]) { const r = await readFile(data); assert.match(r.ask ?? "read it", say); assert.equal(r.text, undefined); }
});

test("an XML file's own entities and outside files are never used, and a nest with no end is refused", async () => {
  const bomb = `<!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b SYSTEM "file:///etc/passwd">]><r><i><Customer>&a;</Customer><Date>2026-01-01</Date></i><i><Customer>&b;</Customer><Date>2026-01-02</Date></i></r>`;
  assert.match((await readFile(bytes(bomb))).text, /&a;[\s\S]*&b;/, "left as they were written");
  assert.match((await readFile(bytes("<a>".repeat(5000)))).ask, /can't read this kind|damaged/);
});
