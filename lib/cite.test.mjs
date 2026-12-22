// Citations through a live connection (lib/cite.js, docs/build/LIVE.md): Henderson Supply's made-up invoices cut into an
// upload, three files of a drop folder and one table, put together as a live read does. Whatever the owner's assistant is
// told a figure rests on is looked up in the text of the very file it names. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cited, whereSaid } from "./cite.js";
import { compose } from "./live.js";
import { addFile } from "./file_history.js";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { assemble } from "./agent_store.js";
import { asOfOf } from "./model.js";
import { ontologyOf } from "./ontology.js";
import { handleMcp } from "./mcp/routes.js";
import { SlidingWindow } from "./ratelimit.js";
import { ENV, KEY_A, fakeDb, hubrisA } from "./mcp/fixtures.mjs";

const henderson = (p) => readFileSync(new URL(`../scripts/fixtures/henderson/MADE-UP-henderson-${p}.csv`, import.meta.url), "utf8").trim().split("\n");
const [head, ...sold] = henderson("invoice-lines"), [billHead, ...bought] = henderson("supplier-bills");
const cut = (from, to) => [head, ...sold.filter((l) => { const d = l.split(",")[1]; return d >= from && d < to; })];
const TEXT = { "2025 sales.csv": cut("2025-01", "2026-01"), "exports/q1.csv": cut("2026-01", "2026-04"), "exports/q2.csv": cut("2026-04", "2026-07"), "exports/q3.csv": cut("2026-07", "2026-10"),
  "bills/a.csv": [billHead, ...bought.slice(0, 200)], "bills/b.csv": [billHead, ...bought.slice(200)] };
const TABLE = cut("2026-10", "2027-01").slice(1), keyOf = (i) => `r${1000 + i}`;

function live() {
  const file = (read, f, c = "k1") => read(TEXT[f].join("\n")).rows.map((r) => ({ ...r, src: { c, f, n: r.line } }));
  const invoices = compose("invoices", [
    { id: "upload/invoices", at: "2026-01-02T00:00:00Z", upload: true, rows: importInvoices(TEXT["2025 sales.csv"].join("\n")).rows },
    ...["q1", "q2", "q3"].map((q, i) => ({ id: `k1/invoices/${q}`, at: `2026-0${i * 3 + 4}-01T00:00:00Z`, rows: file(importInvoices, `exports/${q}.csv`) })),
    { id: "k2/invoices/public.invoices", at: "2026-11-30T00:00:00Z", table: true, rows: importInvoices([head, ...TABLE].join("\n")).rows.map((r) => ({ ...r, src: { c: "k2", f: "public.invoices", k: keyOf(r.line - 2) } })) }]).rows;
  const bills = compose("bills", ["a", "b"].map((b, i) => ({ id: `k1/bills/${b}`, at: `2026-10-0${i + 1}T00:00:00Z`, rows: file(importBills, `bills/${b}.csv`) }))).rows;
  const base = hubrisA();
  return { ...base, inputs: base.inputs.map((x) => (x.kind === "invoices" ? { ...x, name: "2025 sales.csv", rows: invoices } : x.kind === "bills" ? { ...x, name: "Supplier bills from the office folder", rows: bills } : x)) };
}
const HELD = live();

let n = 0;
async function ask(name, args = {}) {
  const db = fakeDb(), rpc = db.rpc.bind(db);
  db.rpc = async (fn, a) => (fn === "mcp_hubris" ? { data: structuredClone(HELD), error: null } : rpc(fn, a));
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", { method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", authorization: `Bearer ${KEY_A}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }) }),
  { env: ENV, makeDb: () => db, now: () => new Date("2026-11-30T18:00:00Z"), limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: (err) => { throw err; } });
  const r = (await res.json()).result;
  assert.equal(Boolean(r.isError), false, r.content?.[0]?.text);
  return { text: r.content[0].text, data: r.structuredContent };
}

/** The very lines a citation names, out of the files' own text. */
function look(c) {
  const places = c.files ?? [c];
  return places.flatMap((p) => (p.table ? p.rows.map((k) => { assert.equal(p.table, "public.invoices"); return TABLE[+k.slice(1) - 1000]; })
    : (p.lines ?? []).map((l) => { assert.ok(TEXT[p.file], `no file ${p.file}`); return TEXT[p.file][l - 1]; })));
}
const rest = (c, word) => { const got = look(c); assert.ok(got.length, "it names no line"); for (const l of got) assert.ok(l?.includes(word), `${JSON.stringify(c)} names a line about something else: ${l}`); };

test("every row is held, and more than one source is behind them", () => {
  const rows = HELD.inputs.find((x) => x.kind === "invoices").rows;
  assert.equal(rows.length, importInvoices([head, ...sold].join("\n")).rows.length);
  assert.equal(new Set(rows.map((r) => r.src?.f ?? "upload")).size, 5);
});

test("a query's rows name the file or table each line is in", async () => {
  const joes = (dir) => ask("query", { table: "invoice_lines", where: [{ field: "account", op: "=", value: "Joe's Diner" }], sort: [{ by: "date", dir }], limit: 200 });
  const all = await joes("asc"), late = await joes("desc");
  for (const r of [...all.data.rows, ...late.data.rows]) { const [l] = look(r.cites); assert.ok(l.includes("Joe's Diner") && l.includes(r.date), `${r.date}: ${l}`); }
  const by = await ask("query", { table: "invoice_lines", group_by: ["account"], measures: [{ op: "sum", field: "amount_usd" }], limit: 50 });
  for (const r of by.data.rows) rest(r.cites, r.account);
  const spread = await ask("query", { table: "bills", group_by: ["supplier"], measures: [{ op: "count" }] });
  for (const r of spread.data.rows) assert.ok(look(r.cites).every((l) => l.toUpperCase().includes(String(r.supplier).toUpperCase())), r.supplier);
  assert.match(late.text, /public\.invoices: row r1\d+ /);
  assert.match(late.text, /exports\/q3\.csv: line \d+ /);
  assert.match(all.text, /2025 sales\.csv: line 2 /, "the owner's own file is named too, once there is more than one");
});

test("the readings, hindsight, a thing in full and a list the owner keeps", async () => {
  const r = await ask("readings", { which: ["slipping", "lapsed", "stale_prices", "slow_payers"], limit: 50 });
  const finds = ["slipping", "lapsed", "stale_prices", "slow_payers"].flatMap((k) => r.data[k].accounts);
  assert.ok(finds.length > 2);
  for (const f of finds) rest(f.evidence, f.account);
  const h = await ask("readings", { which: ["hindsight"] });
  for (const a of h.data.hindsight.accounts) rest(a.cites, a.account);
  const one = await ask("objects", { kind: "customer", q: "Joe's Diner" });
  assert.match(one.text, /Where it comes from\npublic\.invoices, row r\d+; /);
  const list = await ask("try_list", { name: "Late", asked: "Who's late", reading: "lapsed" });
  assert.ok(list.data.today.length);
  for (const t of list.data.today) rest(t, t.who);
  const q = await ask("try_list", { name: "Bills", asked: "What I paid each supplier", query: { table: "bills", group_by: ["supplier"], measures: [{ op: "sum", field: "amount_usd" }] } });
  for (const t of q.data.today) assert.ok(look(t).every((l) => l.toUpperCase().includes(t.who.toUpperCase())));
});

test("a file of the owner's own is cited as it always was, and an older version by its day", () => {
  const rows = [{ line: 4 }, { line: 9 }, { line: 11 }, { line: 12 }, { line: 20 }], files = { invoices: "sales.csv" };
  assert.deepEqual(cited({ file: "sales.csv", lines: [9, 4, 9, 11, 12, 20], more: 2 }, { rows, files }), { file: "sales.csv", lines: [4, 9, 11, 12], more: 3 });
  const mixed = cited({ file: "sales.csv", lines: [4, 21, 22, 23, 24] }, { files, rows: [...rows, { line: 21, src: { c: "k", f: "a.csv", n: 3 } }, { line: 22, src: { c: "k", f: "a.csv", n: 7, o: "2026-11-02 06:00 UTC" } }, { line: 23, src: { c: "k", f: "t", k: "88" } }] });
  assert.equal(whereSaid(mixed), "line 4 of sales.csv; line 3 of a.csv; line 7 of a.csv as it was at 2026-11-02 06:00 UTC; row 88 of t; and 1 more");
});

test("two kinds out of files of one name say which they are", () => {
  const f = assemble({ invoices: { name: "Report1.csv", rows: [] }, bills: { name: "Report1.csv", rows: [] }, purchase_orders: { name: "po.csv", rows: [] } }).files;
  assert.deepEqual([f.invoices, f.bills, f.pos, f.sheet], ["Report1.csv (sales)", "Report1.csv (supplier bills)", "po.csv", undefined]);
});

test("files the owner sent one after another: a line is cited in the file it came in", () => {
  const read = (f) => importInvoices(TEXT[f].join("\n")).rows, a = addFile({ name: "2025 sales.csv", rows: read("2025 sales.csv") }, { kind: "invoices", name: "exports/q1.csv", rows: read("exports/q1.csv") });
  const last = a.rows.at(-1), inputs = { rows: a.rows, files: { invoices: a.name } }, c = cited({ file: a.name, lines: [a.rows[0].line, last.line] }, inputs);
  assert.deepEqual(c, { files: [{ file: "2025 sales.csv", lines: [a.rows[0].line] }, { file: "exports/q1.csv", lines: [last.from.line] }] });
  assert.ok(TEXT["exports/q1.csv"][last.from.line - 1].includes(last.when), "that line of that file is the one");
});

test("a line read off a paper is cited by the paper, alone, beside an export and beside a folder", () => {
  const bill = { n: 1, kind: "supplier_bill", number: "CS-771", seller: "CORVID STEEL", buyer: "Marlow Fabrication", date: "2026-10-20", charges: [], total: 172476, state: "tied", proof: "total",
    lines: [{ at: 1, code: "SH-16", what: "Sheet 16ga", qty: 12, price: "143.73", cents: 172476 }] };
  const row = (line, src) => ({ line, supplier: "CORVID STEEL", when: "2026-09-01", code: "SH-16", what: "Sheet 16ga", qty: 1, unitCents: 14000, cents: 14000, ...(src ? { src } : {}) });
  for (const [bills, said, file, lines] of [
    [null, "line 1 of Supplier bill CS-771", "Supplier bill CS-771", ["Supplier bill CS-771, line 1"]],
    [[row(2)], "line 2 of bills.csv; line 1 of Supplier bill CS-771", "more than one file", ["bills.csv, line 2", "Supplier bill CS-771, line 1"]],
    [[row(2, { c: "k", f: "sep.csv", n: 9 })], "line 9 of sep.csv; line 1 of Supplier bill CS-771", "more than one file", ["sep.csv, line 9", "Supplier bill CS-771, line 1"]],
  ]) {
    const inputs = assemble({ setup: { rows: { papers: [bill] } }, invoices: { name: "sales.csv", rows: importInvoices(cut("2026-08", "2026-12").join("\n")).rows }, ...(bills ? { bills: { name: "bills.csv", rows: bills } } : {}) });
    assert.equal(whereSaid(cited({ file: inputs.files.bills, lines: inputs.bills.map((r) => r.line) }, inputs)), said);
    const ont = ontologyOf(inputs, asOfOf(inputs)), src = ont.source({ _cite: { file: inputs.files.bills, lines: inputs.bills.map((r) => r.line) } });
    assert.equal(src.file, file); assert.deepEqual(src.lines.map((l) => l.line), lines);
    // the maths goes on citing by number; nothing but the paper's own words leaves
    assert.doesNotMatch(JSON.stringify(src), /900\d{4}/);
  }
});
