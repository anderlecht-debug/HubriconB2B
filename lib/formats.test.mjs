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

const H = ["Customer", "Invoice Date", "Product", "Amount"], D = (n, m = "01") => ({ day: `2026-${m}-${String(n).padStart(2, "0")}` });
const lines = (rows) => rows.map((r) => [r.who, r.when, r.what, r.cents].join("|"));

test("Excel: a formula that failed is not a blank, a cell drawn over several lines is each line's, and a sum over them is not", async () => {
  const got = await read(xlsxOf({ S: [[...H, "Freight"], ["Acme", D(5), "Oil", 10, 7.25], [{ error: "#N/A" }, { error: "#N/A" }, "Salt", 500], ["Beta", D(6), "Rice", { formula: "B2*C2" }], ["Cole", D(7), "Tea", 3, 9.5], [null, null, "Cup", 4]] }, { merges: { S: ["A5:A6", "B5:B6", "E5:E6"] } }));
  assert.deepEqual(lines(got.rows), ["Acme|2026-01-05|Oil|1000", "Cole|2026-01-07|Tea|300", "Cole|2026-01-07|Cup|400"]);
  assert.match(got.text, /Cole,2026-01-07,Cup,4,$/m, "the 9.50 is not said twice");
});

test("Excel: a whole-dollar sum drawn over three lines is said once, and an invoice's number is said on each", async () => {
  const { text } = await readFile(xlsxOf({ S: [["Invoice No", ...H], [7, "Acme", D(5), "Oil", 500], [null, null, null, "Salt"], [null, null, null, "Tea"]] }, { merges: { S: ["A2:A4", "B2:B4", "C2:C4", "E2:E4"] } }));
  assert.equal(text.trim().split("\n").slice(1).join(" "), "7,Acme,2026-01-05,Oil,500 7,Acme,2026-01-05,Salt, 7,Acme,2026-01-05,Tea,");
});

test("Excel: an invoice number is read as its format shows it", async () => {
  assert.equal((await read(xlsxOf({ S: [["Invoice No", ...H], [{ code: 12, inv: true }, "Acme", D(5), "Oil", 10]] }))).rows[0].invoice, "INV-00012");
});

test("Excel: a sheet of the whole year beside its months is read once; months whose columns moved are still one file", async () => {
  const jan = ["Acme", D(5), "Oil", 10], feb = ["Beta", D(5, "02"), "Oil", 10], mar = ["Beta", D(5, "03"), "Oil", 10];
  const all = await read(xlsxOf({ All: [H, jan, feb], Jan: [H, jan], Feb: [H, feb], Mar: [H, mar] }));
  assert.deepEqual(lines(all.rows), ["Acme|2026-01-05|Oil|1000", "Beta|2026-02-05|Oil|1000", "Beta|2026-03-05|Oil|1000"]);
  assert.match((await readFile(xlsxOf({ All: [H, jan, feb], Jan: [H, jan], Feb: [H, feb] }))).notes.join(" "), /^Every line on Jan and Feb is on another sheet too, so it was read once\.$/);
  const moved = await read(xlsxOf({ Jan: [H, jan], Feb: [["Amount", "Product", "Invoice Date", "Customer"], [...feb].reverse()] }));
  assert.deepEqual(lines(moved.rows), ["Acme|2026-01-05|Oil|1000", "Beta|2026-02-05|Oil|1000"]);
});

test("Excel: a sheet of purchases gives way to one called sales, and one stray cell far out does not make the file too large", async () => {
  const two = await readFile(xlsxOf({ Purchases: [H, ["Mill", D(5), "Bar", 900]], Sales: [["Bill-to party", "Posted", "Material", "Net value"], ["Acme", D(5), "Oil", 10]] }));
  assert.match(two.text, /^Bill-to party/);
  assert.match(two.notes[0], /^I read the sheet Sales and left Purchases\./);
  const far = [...H]; far[5000] = "x";
  const { text } = await readFile(xlsxOf({ S: [far, ...Array.from({ length: 500 }, (_, i) => ["Acme", D(1 + (i % 28)), "Oil", 10])] }));
  assert.ok(text.length < 20000, String(text.length));
});

test("JSON: a payment's date, a line's tax and the seller's name are never the invoice's own", async () => {
  const said = async (v) => (await readFile(bytes(JSON.stringify(v)))).text.split("\n")[0];
  assert.equal(await said([{ customer: "Acme", issued: "2026-01-05", payment: { date: "2026-02-20" }, lines: [{ product: "Oil", tax: { amount: 8 }, total: 108 }] }]), "product,tax amount,total,customer,issued,payment date");
  assert.equal(await said([{ seller: { company: "Us" }, buyer: { company: "Acme" }, date: "2026-01-05", lines: [{ product: "Oil", amount: 1 }] }]), "product,amount,seller company,buyer company,date");
});

test("JSON: no list of sales is dropped without a word: kept by number, by branch, by customer, in two lists, or one line by itself", async () => {
  const inv = (customer, n, lines) => ({ customer, date: `2026-01-0${n}`, lines }), oil = { product: "Oil", amount: 10 }, tea = { product: "Tea", amount: 3 };
  const want = ["Acme|2026-01-05|Oil|1000", "Acme|2026-01-05|Tea|300", "Beta|2026-01-06|Oil|1000"], a = inv("Acme", 5, [oil, tea]), b = inv("Beta", 6, [oil]);
  for (const [name, v] of Object.entries({
    "by number": { 1001: a, 1002: b }, "by branch": { east: { invoices: [a] }, west: { invoices: [b] } }, "one line by itself": { invoices: [a, { ...b, lines: oil }] },
    "by customer": [{ customer: "Acme", invoices: [{ date: "2026-01-05", memo: "x", total: 13, lines: [oil, tea] }] }, { customer: "Beta", invoices: [{ date: "2026-01-06", memo: "y", total: 10, lines: [oil] }] }],
    "two lists": [{ customer: "Acme", date: "2026-01-05", products: [oil], services: [tea] }, { customer: "Beta", date: "2026-01-06", products: [oil], services: [] }],
    "beside quotes": { quotes: [a, a, a], invoices: [a, b] },
  })) assert.deepEqual(lines((await read(bytes(JSON.stringify(v)))).rows), want, name);
  assert.match((await readFile(bytes(JSON.stringify({ quotes: [a, a, a], invoices: [a, b] })))).notes.join(" "), /^I read the list called invoices and left quotes\./);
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

test("a web page's cell over several lines belongs to each, and its letters are the letters it shows", async () => {
  const page = `<table><tr><th>Date<th>Customer<th>Product<th>Amount<th>Balance</tr><tr><td rowspan=2>2026-01-05</td><td rowspan="2">O&rsquo;Neil &Eacute;pices</td><td>Oil</td><td>10.00</td><td>10.00</td></tr><tr><td>Salt</td><td>2.00</td><td>12.00</td></tr></table>`;
  assert.deepEqual(lines((await read(bytes(page))).rows), ["O\u2019Neil \u00c9pices|2026-01-05|Oil|1000", "O\u2019Neil \u00c9pices|2026-01-05|Salt|200"]);
});

test("what cannot be read is refused in one sentence that says what to send, and never throws", async () => {
  const whole = xlsxOf({ S: [HEAD, ...BODY.map(typed)] });
  for (const [data, say] of [
    [new Uint8Array(0), /empty/], [bytes("  \n"), /empty/], [new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2]), /older kind of Excel file[^]*\.xlsx/],
    [bytes("%PDF-1.7"), /a PDF[^]*Excel or CSV/], [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 13]), /a picture[^]*Excel or CSV/], [whole.subarray(0, whole.length - 900), /damaged/],
    [zipOf({ "a.csv": "x", "b.csv": "y" }), /more than one file/], [zipOf({ "word/document.xml": "<x/>", "[Content_Types].xml": "<x/>" }), /a document, not a spreadsheet/],
    [zipOf({ "Index/Document.iwa": "x" }), /Numbers file[^]*Export To/], [zipOf({ mimetype: "x", "content.xml": "<x/>" }), /OpenDocument[^]*Save As/],
    [new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, ...new Uint8Array(40), ...Buffer.from("EncryptedPackage", "utf16le")]), /has a password/],
    [bytes('{"invoices":[{"number":1,'), /damaged/], [bytes("[]"), /no rows/], [bytes("<a><b></a>"), /damaged/], [xlsxOf({ S: [] }), /no rows/],
  ]) { const r = await readFile(data); assert.match(r.ask ?? "read it", say); assert.equal(r.text, undefined); }
});

test("an XML file's own entities and outside files are never used, and a nest with no end is refused", async () => {
  const bomb = `<!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b SYSTEM "file:///etc/passwd">]><r><i><Customer>&a;</Customer><Date>2026-01-01</Date></i><i><Customer>&b;</Customer><Date>2026-01-02</Date></i></r>`;
  assert.match((await readFile(bytes(bomb))).text, /&a;[\s\S]*&b;/, "left as they were written");
  assert.match((await readFile(bytes("<a>".repeat(5000)))).ask, /can't read this kind|damaged/);
});

test("each sheet by itself, for a reader that chooses: its own lines, a percent as the sheet shows it, a hidden sheet left alone", async () => {
  const got = await readFile(xlsxOf({ Floor: [["Machine", "Hours", "Scrap"], ["Haas", 3, { percent: 7 }]], Repairs: [["Date", "Amount"], [{ day: "2026-01-31" }, 40]], Old: [["Machine"], ["Sold"]] }, { hidden: ["Old"] }), { apart: true });
  assert.deepEqual(got.sheets.map((s) => [s.name, s.text]), [["Floor", "Machine,Hours,Scrap\nHaas,3,7%\n"], ["Repairs", "Date,Amount\n2026-01-31,40\n"]]);
  assert.deepEqual((await readFile(new TextEncoder().encode("a,b\n1,2\n"), { apart: true })).sheets, [{ name: "", text: "a,b\n1,2\n" }]);
});

test("the time a cell shows beside its day comes only to a reader that asked for it", async () => {
  const file = xlsxOf({ Dock: [["Driver", "Came"], ["Lou", { day: "2026-06-08", at: "14:30" }], ["Ann", { day: "2026-06-08" }], ["Cal", { day: "2026-06-08", at: "00:00" }]] });
  assert.equal((await readFile(file, { apart: true, clocks: true })).sheets[0].text, "Driver,Came\nLou,2026-06-08 14:30\nAnn,2026-06-08\nCal,2026-06-08 00:00\n");
  assert.equal((await readFile(file, { apart: true })).sheets[0].text, "Driver,Came\nLou,2026-06-08\nAnn,2026-06-08\nCal,2026-06-08\n");
});

test("a number shown as money keeps no sign, so where it is shown so is told beside it", async () => {
  const file = xlsxOf({ Jobs: [["Job", "Came", "Rate", "Count"], ["J1", { day: "2026-06-08" }, { money: 61.25 }, 12], ["J2", { day: "2026-06-09" }, 40, { percent: 7 }]] }), [s] = (await readFile(file, { apart: true, clocks: true })).sheets; assert.match(s.text, /^J1,2026-06-08,61\.25,12$/m); assert.deepEqual(s.marks, { money_cells: [[2, 2]] });
  const xml = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="m"><NumberFormat ss:Format="Currency"/></Style><Style ss:ID="d"><NumberFormat ss:Format="[$-409]d\-mmm"/></Style></Styles><Worksheet ss:Name="Jobs"><Table><Row><Cell><Data ss:Type="String">Job</Data></Cell><Cell><Data ss:Type="String">Rate</Data></Cell></Row><Row><Cell ss:StyleID="d"><Data ss:Type="Number">4</Data></Cell><Cell ss:StyleID="m"><Data ss:Type="Number">61.25</Data></Cell></Row></Table></Worksheet></Workbook>`;
  assert.deepEqual((await readFile(new TextEncoder().encode(xml), { apart: true, clocks: true })).sheets[0].marks, { money_cells: [[2, 1]] });
});

test("what stands in a sheet and is no value is told beside it, in the two formats an .xls often is, and only where it is asked for", async () => {
  const xml = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="s1"><Font ss:StrikeThrough="1"/></Style></Styles><Worksheet ss:Name="Open"><Table><Row><Cell><Data ss:Type="String">Order</Data></Cell><Cell><Data ss:Type="String">Part</Data></Cell></Row><Row ss:Hidden="1"><Cell><Data ss:Type="String">A1</Data></Cell><Cell><Data ss:Type="String">Shim</Data></Cell></Row><Row><Cell ss:StyleID="s1"><Data ss:Type="String">A2</Data></Cell><Cell ss:StyleID="s1"><Data ss:Type="String">Gib</Data></Cell></Row></Table></Worksheet><Worksheet ss:Name="Old"><Table><Row><Cell><Data ss:Type="String">A0</Data></Cell></Row></Table><WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><Visible>SheetHidden</Visible></WorksheetOptions></Worksheet></Workbook>`;
  const html = '<html><body><table><tr><th>Order</th><th>Part</th></tr><tr style="display:none"><td>A1</td><td>Shim</td></tr><tr><td><s>A2</s></td><td><del>Gib</del></td></tr></table></body></html>', bytes = (s) => new TextEncoder().encode(s);
  for (const [what, file] of [["Excel 2003", xml], ["a page saved as .xls", html]]) { const [s] = (await readFile(bytes(file), { apart: true, clocks: true })).sheets; assert.deepEqual([s.marks.hidden, s.marks.struck], [[2], [3]], what); assert.equal((await readFile(bytes(file), { apart: true })).sheets[0].marks, undefined, what); }
  assert.deepEqual((await readFile(bytes(xml), { apart: true, clocks: true })).sheets[0].marks.hidden_sheets, [{ name: "Old", lines: 1 }]);
});
