// A newer file joins what was sent before and never erases it (lib/file_history.js), on its own and through the owner's
// door (lib/owner_route.js). Every business and figure here is made up.
//   node --test lib/file_history.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { addFile, takeOut, voidGone, fixesIn, unsureAsk } from "./file_history.js";
import { importBills } from "./bill_import.js";
import { importInvoices } from "./importer.js";
import { ontologyOf } from "./ontology.js";
import { settingsRoom } from "./owner_page.js";
import { handleOwner } from "./owner_route.js";

const H = "Invoice No,Customer,Invoice Date,Product,Qty,Amount", B = "Customer,Invoice Date,Product,Qty,Amount";
const rowsOf = (lines, head = H) => importInvoices([head, ...lines].join("\n")).rows;
const send = (before, name, lines, head) => addFile(before, { kind: "invoices", name, rows: rowsOf(lines, head) });
const said = (x) => x.rows.map((r) => [r.when, r.who, r.what, r.cents].join("|"));
const day = (i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
/** Forty days, two lines a day; with or without invoice numbers. */
const history = (from = 0, to = 40, no = true) => Array.from({ length: to - from }, (_, k) => from + k).flatMap((i) => ["Oil", "Salt"].map((p, j) => `${no ? `${100 + i},` : ""}${["Acme", "Beta", "Cole"][i % 3]},${day(i)},${p},${1 + j},${10 + i}.${j}0`));

for (const no of [true, false]) test(`the whole history, then this week, then this week again, then the history again: nothing is lost or doubled (${no ? "with" : "without"} invoice numbers)`, () => {
  const head = no ? H : B, all = send(null, "sales.csv", history(0, 40, no), head), want = said({ rows: rowsOf(history(0, 45, no), head) }).sort();
  const week = send(all, "week.csv", history(38, 45, no), head);
  assert.equal(all.rows.length, 80);
  assert.deepEqual(said(week).sort(), want);
  assert.equal(week.note, "10 are new and join what you sent before. You have 90 in all.");
  assert.equal(week.name, "sales.csv and 1 newer file");
  const again = send(week, "week.csv", history(38, 45, no), head);
  assert.deepEqual(said(again).sort(), want);
  assert.equal(again.note, "Every line was here already, so nothing was counted twice. You have 90 in all.");
  // the old, shorter export sent once more does not take the newer week with it
  assert.deepEqual(said(send(again, "sales.csv", history(0, 40, no), head)).sort(), want);
  assert.equal(new Set(again.rows.map((r) => r.line)).size, 90, "no two lines share a number");
  assert.deepEqual(week.rows.at(-1).from, { file: "week.csv", line: 15 }, "and each keeps its place in its own file");
});

test("half a day exported at noon is filled in at night, two sales alike on one day stay two, and one customer's file takes nobody else's lines", () => {
  const noon = send(null, "a.csv", ["Acme,2026-01-05,Oil,1,10.00", "Acme,2026-01-05,Oil,1,10.00"], B);
  const night = send(noon, "b.csv", ["Acme,2026-01-05,Oil,1,10.00", "Acme,2026-01-05,Oil,1,10.00", "Acme,2026-01-05,Salt,1,10.00", "Beta,2026-01-05,Oil,1,4.00"], B);
  assert.deepEqual(said(night), ["2026-01-05|Acme|Oil|1000", "2026-01-05|Acme|Oil|1000", "2026-01-05|Acme|Salt|1000", "2026-01-05|Beta|Oil|400"]);
  const all = send(null, "sales.csv", history());
  assert.equal(send(all, "acme.csv", history().filter((l) => l.includes(",Acme,"))).rows.length, 80);
  assert.equal(send(all, "oil.csv", history().filter((l) => l.includes(",Oil,"))).rows.length, 80, "nor does one product's");
});

test("a changed line and a paid date are taken from the newer file; a line it lacks is never taken out", () => {
  const all = send(null, "sales.csv", history());
  const fixed = send(all, "fix.csv", history(20, 21).map((l) => l.replace("30.10", "99.00")));
  assert.equal(fixed.rows.length, 80);
  assert.ok(said(fixed).includes("2026-01-21|Cole|Salt|9900") && !said(fixed).includes("2026-01-21|Cole|Salt|3010"));
  assert.equal(fixed.note, "1 line you had is now as this file has it: Cole, Salt, 120, $30.10 is $99.00 now, on Jan 21, 2026. You have 80 in all.", "what it put right is named");
  // the same weeks without one customer's few lines looks just like a filtered export, so they stay
  assert.equal(send(all, "again.csv", history(10, 40).filter((l) => !l.startsWith("125,"))).rows.length, 80);
  assert.match(send(all, "again.csv", history(10, 40).filter((l) => !l.startsWith("125,"))).note, /2 lines you sent before for those days are not in this file, and stay\./);
  const paid = addFile(all, { kind: "invoices", name: "paid.csv", rows: rowsOf([`100,Acme,${day(0)},Oil,1,10.00,2026-02-09`], `${H},Paid Date`) });
  assert.deepEqual([paid.rows.length, paid.rows[0].paid], [80, "2026-02-09"]);
});

test("part of an invoice never takes the rest of it: a report cut in two, a file of one product, a credit under its number, numbers that start again", () => {
  const whole = history();
  for (let cut = 1; cut < 80; cut++) {
    const two = send(send(null, "1.csv", whole.slice(0, cut)), "2.csv", whole.slice(cut));
    assert.deepEqual(said(two).sort(), said(send(null, "all.csv", whole)).sort(), `cut at ${cut}`);
  }
  // the last invoice of one file at the top of the next, at another figure: put right, or its second line where the export was cut.
  // Nothing in the file says which, so it is asked; said to be the same, the old line is kept beside it
  const cut = [send(null, "1.csv", [`1,Acme,${day(1)},Oil,1,10.00`, `2,Beta,${day(2)},Oil,1,10.00`]), { kind: "invoices", name: "2.csv", rows: rowsOf([`2,Beta,${day(2)},Oil,2,12.00`, `3,Cole,${day(3)},Oil,1,9.00`]) }];
  assert.deepEqual(addFile(...cut).did.unsure.map((x) => [x.line, x.who, x.wasCents, x.cents]), [[2, "Beta", 1000, 1200]]);
  assert.deepEqual(addFile(...cut, { 2: false }).rows.map((r) => r.cents), [1000, 1000, 1200, 900]);
  const next = addFile(...cut, { 2: true }).rows;
  assert.deepEqual(next.map((r) => [r.who, r.cents, r.over?.row.cents]), [["Acme", 1000, undefined], ["Beta", 1200, 1000], ["Cole", 900, undefined]]);
  // the last invoice, or the first, put right and sent again is that invoice, not another
  for (const [i, at] of [[78, "2026-02-09"], [0, "2026-01-01"]]) {
    const fixed = addFile(send(null, "1.csv", whole), { kind: "invoices", name: "fix.csv", rows: rowsOf([whole[i].replace(/[\d.]+$/, "77.00")]) }, { all: true });
    assert.equal(fixed.rows.length, 80);
    assert.ok(fixed.rows.some((r) => r.when === at && r.cents === 7700));
  }
  const oil = whole.filter((l) => l.includes(",Oil,")), salt = whole.filter((l) => l.includes(",Salt,"));
  assert.equal(send(send(null, "oil.csv", oil), "salt.csv", salt).rows.length, 80);
  const all = send(null, "sales.csv", whole);
  assert.equal(send(all, "credit.csv", [`110,Beta,${day(12)},Oil,-1,-5.00`]).rows.length, 81);
  assert.equal(send(all, "next.csv", history(0, 40).map((l) => l.replace("2026-", "2027-").replace(/(\d)\.(\d)0$/, "$1.$25"))).rows.length, 160);
});

test("the same price is not the same sale: another product, another payee, another store of one name", () => {
  assert.equal(send(send(null, "a.csv", ["Acme,2026-01-05,Flour,1,18.00"], B), "b.csv", ["Acme,2026-01-05,Rice,1,18.00"], B).rows.length, 2);
  const paid = (description) => ({ line: 2, date: "2026-01-05", description, cents: -5000 });
  assert.equal(addFile({ name: "a.csv", rows: [paid("ACH ULINE")] }, { kind: "statement", name: "b.csv", rows: [paid("SHELL OIL")] }).rows.length, 2);
  const N = `Customer No,${B}`;
  assert.equal(send(send(null, "a.csv", ["17,Subway,2026-01-05,Oil,1,10.00"], N), "b.csv", ["18,Subway,2026-01-05,Oil,1,10.00"], N).rows.length, 2);
  assert.equal(send(send(null, "a.csv", ["17,Subway,2026-01-05,Oil,1,10.00"], N), "b.csv", ["17,Subway Elm St,2026-01-05,Oil,1,10.00"], N).rows.length, 1);
});

test("an invoice number written another way, or missing from one file, is still the same line", () => {
  const all = send(null, "a.csv", history());
  assert.equal(send(all, "b.csv", history().map((l) => `INV-00${l}`)).rows.length, 80);
  const mixed = send(send(null, "a.csv", history(0, 20)), "b.csv", history(20, 40, false), B);
  assert.equal(send(mixed, "c.csv", history()).rows.length, 80);
});

test("a system that words its products another way now does not double the week, and one customer keeps one name", () => {
  const all = send(null, "sales.csv", history(0, 40, false), B);
  const other = send(all, "new.csv", history(30, 42, false).map((l) => l.replace(",Oil,", ",OIL-35 Fryer oil,").replace("Acme,", "ACME Inc,")), B);
  assert.equal(other.rows.length, 84);
  assert.deepEqual([...new Set(other.rows.map((r) => r.who))].sort(), ["Acme", "Beta", "Cole"]);
});

test("a file taken back out leaves every line as it was before it, whatever it added, changed, paid or renamed", () => {
  const P = `${H},Paid Date`, row = (l) => `${l},`;
  const one = addFile(null, { kind: "invoices", name: "sales.csv", rows: rowsOf(history().map(row), P) });
  const two = addFile(one, { kind: "invoices", name: "week.csv", rows: rowsOf(history(38, 42).map(row), P) });
  const wrong = addFile(two, { kind: "invoices", name: "wrong.csv", rows: rowsOf([...history(20, 21).map((l) => row(l.replace("30.10", "99.00"))), ...history(5, 6).map((l) => `${l},2026-02-01`), ...Array.from({ length: 90 }, (_, i) => `${900 + i},ACME INC,2026-01-10,Rope,1,3.00,`)], P) });
  assert.ok(wrong.rows.length === 174 && wrong.rows.some((r) => r.paid) && wrong.rows.some((r) => r.cents === 9900) && !wrong.rows.some((r) => r.who === "ACME INC") && wrong.rows.some((r) => r.wrote === "ACME INC"), "it did all four, and a customer keeps the name they are held by");
  const clean = (rows) => rows.map(({ last, ...r }) => r);
  assert.deepEqual(takeOut(wrong.rows), clean(two.rows));
  assert.equal(takeOut(wrong.rows).some((r) => r.last), false, "and the file before it is not taken out by a second press");
});

test("bills and the bank statement join too; a picture of one moment takes the last one's place", () => {
  const bill = (when, cents) => ({ line: 2, supplier: "MILL CO", when, code: null, what: "Bar", qty: 1, unitCents: cents, cents, credit: false });
  const paid = (date, cents) => ({ line: 2, date, description: "MILL", cents });
  assert.equal(addFile({ name: "b.csv", rows: [bill("2026-01-05", 500)] }, { kind: "bills", name: "c.csv", rows: [bill("2026-02-05", 700)] }).rows.length, 2);
  assert.equal(addFile({ name: "b.csv", rows: [paid("2026-01-05", 500)] }, { kind: "statement", name: "c.csv", rows: [paid("2026-02-05", 700), paid("2026-01-05", 500)] }).rows.length, 2);
  const count = [{ line: 2, code: "A", onHand: 4 }];
  assert.deepEqual(addFile({ name: "s.csv", rows: [{ line: 2, code: "B", onHand: 9 }] }, { kind: "stock_count", name: "t.csv", rows: count }), { name: "t.csv", rows: count, note: null });
});

test("through the owner's door: a big file, a small one, the small one again; the screen says so and each line names its own file", async () => {
  let T0 = new Date("2026-12-21T15:00:00Z");
  const A = "c1000000-0000-4000-8000-000000000009";
  const big = readFileSync(new URL("../scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv", import.meta.url), "utf8");
  const store = memoryStore({ clients: { [A]: { setup: { business: "Ashgrove" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Ashgrove", contact_name: "Pat Lee" }], client_users: [{ user_id: "ua", client_id: A }], usage_events: [] }, { sessions: { "tok-a": { id: "ua" } } });
  const ask = async (body) => (await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, body: JSON.stringify(body) }),
    { env: { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" }, db, makeStore: () => store, now: () => (T0 = new Date(+T0 + 1000)) })).json(), post = (name, text) => ask({ file: { name, text } });
  const lines = (await post("sales.csv", big)).read.lines, small = `${H}\nW-1,Harlow Fittings,2026-12-20,Oil,1,10.00\nW-1,Harlow Fittings,2026-12-20,Salt,1,4.00\n`;
  assert.ok(lines > 1000);
  for (const note of [`They join what you sent before. You have ${(lines + 2).toLocaleString("en-US")} in all.`, `Every line was here already, so nothing was counted twice. You have ${(lines + 2).toLocaleString("en-US")} in all.`]) {
    const got = await post("week.csv", small);
    assert.deepEqual([got.read.lines, got.read.notes[0]], [2, note]);
    assert.equal((await store.inputs(A)).rows.length, lines + 2);
  }
  // a wrong file, and its way back out: named in Settings, gone on one press, and not offered again
  await ask({ open: true });
  const all = await store.inputs(A);
  const wrong = await post("wrong.csv", `${H}\nZ-9,Nobody Inc,2026-12-21,Rope,1,3.00\n`);
  assert.match(settingsRoom(wrong.view), /The last one: wrong\.csv, 1 line\. <button[^>]*data-file-out="invoices"/);
  const out = await ask({ take_out: { kind: "invoices" } });
  assert.equal(out.said, `Taken out: wrong.csv. You have ${(lines + 2).toLocaleString("en-US")} lines, as before it came.`);
  assert.doesNotMatch(settingsRoom(out.view), /data-file-out/);
  assert.equal((await ask({ take_out: { kind: "invoices" } })).say, "There is no file here to take back out.");
  const inputs = await store.inputs(A), ont = ontologyOf(inputs, "2026-12-20");
  const order = ont.things("order").find((o) => o.account === "Harlow Fittings");
  assert.deepEqual(inputs.rows.map(({ last, ...r }) => r), all.rows.map(({ last, ...r }) => r), "every line as it was");
  assert.deepEqual(ont.source(order).lines.map((l) => [l.file, l.line]), [["week.csv", 2], ["week.csv", 3]]);
});

test("the only file, sent wrong in setup, can be taken out too, and the screen asks for the right one", async () => {
  const A = "c1000000-0000-4000-8000-000000000008", store = memoryStore({ clients: {} });
  const db = fakeDb({ clients: [{ id: A, company_name: "Ashgrove", contact_name: "Pat Lee" }], client_users: [{ user_id: "ua", client_id: A }], usage_events: [] }, { sessions: { "tok-a": { id: "ua" } } });
  const ask = async (body) => (await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, body: JSON.stringify(body) }),
    { env: { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" }, db, makeStore: () => store, now: () => new Date("2026-12-21T15:00:00Z") })).json();
  const sent = await ask({ file: { name: "wrong.csv", text: `${H}\nZ-9,Nobody Inc,2026-12-21,Rope,1,3.00\n` } });
  assert.deepEqual([sent.view.state, sent.view.setup.sent.invoices], ["setup", { kind: "invoices", name: "wrong.csv", lines: 1 }]);
  const out = await ask({ take_out: { kind: "invoices" } });
  assert.deepEqual([out.said, out.view.state, out.view.setup.panels[0].done], ["Taken out: wrong.csv. Send the right one when you have it.", "setup", false]);
  assert.equal((await ask({ open: true })).say, "Send your invoice export first, then Today opens.");
  // and once Today is open, taking out the only file still leaves a screen, not an error
  await ask({ file: { name: "right.csv", text: `${H}\nZ-9,Nobody Inc,2026-12-21,Rope,1,3.00\n` } });
  await ask({ open: true });
  const empty = await ask({ take_out: { kind: "invoices" } });
  assert.ok(empty.view?.state, JSON.stringify(empty).slice(0, 200));
});

test("an invoice line corrected from a price with a part of a cent to a whole one takes the new price, and taking the file out gives the old one back", () => {
  const head = "Invoice No,Customer,Invoice Date,Product,Qty,Unit Price,Amount", price = (x) => x.rows.find((r) => r.what === "Bolt");
  const one = send(null, "one.csv", ["99,Acme,2026-11-01,Nut,1,1.00,1.00", "100,Acme,2026-11-02,Bolt,1000,0.0425,42.50", "101,Acme,2026-11-03,Nut,1,1.00,1.00"], head);
  assert.equal(price(one).unitExact, 0.0425);
  const two = send(one, "two.csv", ["99,Acme,2026-11-01,Nut,1,1.00,1.00", "100,Acme,2026-11-02,Bolt,1000,0.05,50.00", "101,Acme,2026-11-03,Nut,1,1.00,1.00"], head);
  const line = ontologyOf({ rows: two.rows, bills: [], setup: {} }).things("order_line").filter((l) => l.item === "Bolt");
  assert.deepEqual(line.map((l) => [l.unit_price_usd, l.amount_usd]), [[0.05, 50]]);
  assert.equal(takeOut(two.rows).find((r) => r.what === "Bolt").unitExact, 0.0425);
});

test("one export says an item by its code, the next by its name: the week is not doubled, a corrected line is one line, and its name stays", () => {
  const coded = "Invoice No,Customer,Invoice Date,Item Code,Description,Qty,Amount", bare = "Invoice No,Customer,Invoice Date,Item,Qty,Amount", items = [["W-1", "Wire"], ["T-2", "Tips"], ["GLV", "Gloves"]];
  const lines = (from, to, full) => Array.from({ length: to - from }, (_, k) => from + k).flatMap((i) => items.map(([c, w], j) => `${100 + i},Acme,${day(i)},${full ? `${c},${w}` : c},${j + 1},${10 + i + j}.00`));
  const all = send(null, "sales.csv", lines(0, 20, true), coded), week = send(all, "week.csv", lines(15, 22, false), bare);
  assert.equal(week.rows.length, 66);
  // the second time, a few lines already here carry the new file's own words
  assert.equal(send(week, "week.csv", lines(15, 22, false), bare).rows.length, 66);
  const fixed = send(week, "fix.csv", lines(15, 22, false).map((l) => l.replace(/^116,(.*)W-1,1,26\.00/, "116,$1W-1,0,0.00")), bare);
  assert.equal(fixed.rows.length, 66);
  const line = fixed.rows.find((r) => r.invoice === "116" && r.code === "W-1");
  assert.deepEqual([line.cents, line.what], [0, "Wire"]);
  assert.deepEqual(said({ rows: takeOut(fixed.rows) }), said(week));
});

test("an invoice the corrected export leaves out is named, stays until the owner says it was voided, and comes back with the file taken out", () => {
  const all = send(null, "sales.csv", history()), lines = history(10, 40), corrected = lines.filter((l) => !l.startsWith("115,"));
  const next = send(all, "again.csv", corrected);
  assert.deepEqual(next.gone, [{ no: "115", who: "Acme", day: day(15), cents: 0 }].map((g) => ({ ...g, cents: all.rows.filter((r) => r.invoice === "115").reduce((s, r) => s + r.cents, 0) })));
  assert.equal(next.rows.length, 80);
  const voided = voidGone(next.rows, next.gone), sum = (rows) => rows.reduce((s, r) => s + r.cents, 0);
  assert.equal(sum(voided), sum(all.rows) - next.gone[0].cents);
  assert.deepEqual(said({ rows: takeOut(voided) }), said(all));
  // one customer's export, or one product's, says nothing of the rest
  assert.equal(send(all, "acme.csv", history().filter((l) => l.includes(",Acme,"))).gone, undefined);
  assert.equal(send(all, "oil.csv", history().filter((l) => l.includes(",Oil,"))).gone, undefined);
  // marked void with its amount still on it
  const marked = rowsOf(["1,Acme,2026-01-05,Oil,1,10.00,Void", "2,Acme,2026-01-06,Oil,1,10.00,Open"], `${H},Status`);
  assert.deepEqual(marked.map((r) => [r.qty, r.cents]), [[0, 0], [1, 1000]]);
});

test("a corrected bill is that bill, and bills with one number from two suppliers stay two", () => {
  const bills = (lines) => importBills(["Bill No,Bill Date,Supplier,Item Code,Description,Qty,Unit Cost,Amount", ...lines].join("\n")).rows;
  const had = { name: "bills.csv", rows: bills(["7,2026-05-01,Norden,F-1,Bolts,10,4.00,40.00", "7,2026-05-01,Tesson,F-1,Bolts,10,4.00,40.00", "8,2026-05-08,Norden,F-1,Bolts,10,4.00,40.00"]) };
  const fixed = addFile(had, { kind: "bills", name: "fix.csv", rows: bills(["7,2026-05-01,Norden,F-1,Bolts,10,4.50,45.00"]) }, { all: true });
  assert.deepEqual(fixed.rows.map((r) => [r.bill, r.cents]).sort(), [["7", 4000], ["7", 4500], ["8", 4000]].sort());
  assert.deepEqual(takeOut(fixed.rows).map((r) => r.cents), [4000, 4000, 4000]);
});

test("the lines a file leaves out are counted whatever it corrects, on its first day, its last or between", () => {
  const lines = Array.from({ length: 12 }, (_, i) => `${100 + i},Acme,${day(10 + i)},Oil,5,10`), all = send(null, "sales.csv", lines), left = lines.filter((_, i) => ![4, 5, 6].includes(i));
  const fix = (...at) => left.map((l, i) => (at.includes(i) ? l.replace(",5,10", ",6,12") : l));
  for (const at of [[], [0], [0, 8], [3], [0, 3, 8]]) {
    const got = send(all, "again.csv", fix(...at));
    assert.match(got.note, /3 lines you sent before for those days are not in this file, and stay\./, `corrected: ${at}`);
    assert.deepEqual([got.did.stay, got.did.changed, got.rows.length], [3, at.length, 12]);
  }
});

test("a newer file with no customer numbers names the customers they have, unless two accounts share the name", () => {
  const line = (who, invoice, whoNo) => ({ line: 2, who, invoice, when: "2026-06-01", what: "Cut-off wheels", qty: 1, cents: 100, ...(whoNo ? { whoNo } : {}) });
  const names = (old, fresh) => { const got = addFile({ name: "a.csv", rows: old }, { kind: "invoices", name: "b.csv", rows: fresh }); return [got.rows.at(-1).who, got.did.spelled]; };
  const had = [line("Redfern Steel Works", "1", "A-1041"), line("Redfern Steel Works", "2", "A-1041")];
  assert.deepEqual(names(had, [line("REDFERN STEEL WORKS.", "9")]), ["Redfern Steel Works", [["REDFERN STEEL WORKS.", "Redfern Steel Works"]]]);
  assert.deepEqual(names(had, [line("REDFERN STEEL WORKS.", "9", "C-9")])[0], "REDFERN STEEL WORKS.", "another number is another account");
  assert.deepEqual(names([...had, line("Redfern Steel Works LLC", "3", "B-7")], [line("REDFERN STEEL WORKS.", "9")])[0], "REDFERN STEEL WORKS.", "which of the two is not ours to say");
});

test("a bare name read as the Inc is told apart again once a Co comes too, and is one with it again when that file is taken out", () => {
  const line = (who, invoice) => ({ line: Number(invoice), who, invoice, when: "2026-06-01", what: "Cut-off wheels", qty: 1, cents: 100 }), who = (rows) => rows.map((r) => r.who).sort();
  const one = importInvoices(`Customer,Invoice No,Invoice Date,Product,Qty,Amount\nHarper Fab,1,2026-05-01,Bolt,1,5.00\nHarper Fab,2,2026-05-02,Bolt,1,5.00\n"Harper Fab, Inc.",3,2026-05-03,Bolt,1,5.00\n`);
  assert.deepEqual(who(one.rows), ["Harper Fab", "Harper Fab", "Harper Fab"], "one kind of company alone: one business");
  const two = addFile({ name: "a.csv", rows: one.rows }, { kind: "invoices", name: "b.csv", rows: [line("Harper Fab Co", "9")] });
  assert.deepEqual(who(two.rows), ["Harper Fab", "Harper Fab", "Harper Fab Co", "Harper Fab, Inc."], "the bare ones are nobody's until the owner says");
  assert.deepEqual(who(takeOut(two.rows)), ["Harper Fab", "Harper Fab", "Harper Fab"]);
});

test("every line in doubt is shown with an answer of its own, however many: corrections and second orders stand side by side", () => {
  const items = [..."ABCDEFGHIJKLMN"], file = (name, usd) => ({ kind: "invoices", name, rows: items.map((x, i) => ({ line: i + 2, who: "Ash Mill", when: "2026-05-04", what: `Item ${x}`, qty: 1, cents: usd(i) * 100 })) });
  const a = addFile(null, file("a.csv", () => 100)), b = file("b.csv", (i) => (i < 10 ? 110 : 50)), { fixes, say } = unsureAsk(addFile(a, b).did.unsure);
  assert.match(say, /^14 lines in this file look like lines you sent before/);
  assert.deepEqual(fixes.map((f) => f.line), items.map((_, i) => i + 2));
  assert.ok(fixes.every((f, i) => f.said.includes(`Item ${items[i]}:`)), "each says which it is");
  const said = Object.fromEntries(fixes.map((f, i) => [`fix_${f.line}`, i < 10 ? "yes" : "no"])), { rows, did } = addFile(a, b, fixesIn(said));
  assert.deepEqual([rows.length, rows.reduce((t, r) => t + r.cents, 0), did.unsure], [18, 170000, undefined]);
});

test("a line on the file's first or last day that it leaves out is said to stay, as one between them is", () => {
  const row = (line, who, when, what, usd) => ({ line, who, when, what, qty: 1, cents: usd * 100 });
  const a = { kind: "invoices", name: "a.csv", rows: [row(2, "Ash Mill", "2026-05-04", "Bolt", 100), row(3, "Bay Cab", "2026-05-05", "Nut", 50), row(4, "Cole Fab", "2026-05-06", "Pin", 70)] };
  // the first day's item put right in its words, the last day's customer put right: neither has a number to say it is the same line
  const first = addFile(a, { ...a, name: "b.csv", rows: [row(2, "Ash Mill", "2026-05-04", "Bolt M8", 100), ...a.rows.slice(1)] }), last = addFile(a, { ...a, name: "b.csv", rows: [...a.rows.slice(0, 2), row(4, "Dell Works", "2026-05-06", "Pin", 70)] });
  for (const r of [first, last]) { assert.deepEqual([r.did.added, r.did.stay], [1, 1]); assert.match(r.note, /1 line you sent before for those days is not in this file, and stays/); }
});

test("an item sent once by its name and once as a code beside its description is one item, on lines and in its history", () => {
  const csv = (heads, rows) => [heads, ...rows].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n"), usd = (rows) => rows.reduce((t, r) => t + r.cents, 0) / 100;
  const ways = { name: [["Product"], (c, n) => [n]], code: [["Product"], (c) => [c]], both: [["Item", "Description"], (c, n) => [c, n]] };
  const LINES = [["Ash", "1", "2026-05-01", "H-1", "Hinge, brass", "2000.00"], ["Bay", "2", "2026-05-02", "B-2", "Bolt", "15.75"], ["Bay", "3", "2026-05-03", "B-2", "Bolt", "40.00"]];
  for (const [first, then] of [["name", "both"], ["both", "name"], ["code", "both"], ["both", "code"]]) for (const no of [true, false]) {
    const read = (way, lines) => importInvoices(csv(["Customer", ...(no ? ["Invoice No"] : []), "Invoice Date", ...ways[way][0], "Amount"], lines.map(([w, n, d, c, name, a]) => [w, ...(no ? [n] : []), d, ...ways[way][1](c, name), a]))).rows;
    // the second file has the first two again, the hinge put right where a number can say so, and a new line
    const a = read(first, LINES), b = read(then, [no ? [...LINES[0].slice(0, 5), "2150.00"] : LINES[0], LINES[1], ["Ash", "4", "2026-05-09", "B-2", "Bolt", "10.00"]]), g = addFile({ name: "a", rows: a }, { kind: "invoices", name: "b", rows: b }), l = `${first} then ${then}, ${no ? "numbered" : "no number"}`;
    assert.deepEqual([g.rows.length, usd(g.rows)], [4, no ? 2215.75 : 2065.75], l);
    assert.deepEqual(ontologyOf({ rows: g.rows, bills: [], setup: {} }, "2026-06-01").things("item").map((x) => x._key).sort(), ["b-2", "h-1"], l);
    assert.deepEqual(takeOut(g.rows).map(({ code, what, cents }) => [code, what, cents]), a.map(({ code, what, cents }) => [code, what, cents]), "taken out, each line says what it said");
  }
});

test("a number with other letters before it, more than a week off, is asked about, unless the system writes many so; on the same day it is one written two ways", () => {
  const file = (name, no, when, usd) => ({ kind: "invoices", name, rows: [{ line: 2, who: "Ash Mill", when, what: "Bolt", invoice: no, qty: 1, cents: usd * 100 }] }), a = addFile(null, file("a.csv", "9802", "2026-05-25", 100));
  const got = (no, when) => { const { rows, did } = addFile(a, file("b.csv", no, when, 80)); return [rows.length, Boolean(did.unsure)]; };
  assert.deepEqual(got("N9802", "2026-06-08"), [2, true], "one that may be either is asked about");
  assert.deepEqual(got("9802", "2026-06-08")[1], true, "the same number two weeks off is asked about");
  assert.deepEqual(got("INV-9802", "2026-05-25"), [2, true], "the same day, with nothing else in either file: put right, or its second line");
  const many = (pre, month, usd) => Array.from({ length: 6 }, (_, i) => ({ line: i + 2, who: "Ash Mill", when: `2026-0${month}-0${i + 1}`, what: "Bolt", invoice: `${pre}${9802 + i}`, qty: 1, cents: usd * 100 }));
  const two = addFile({ name: "a.csv", rows: many("", 5, 100) }, { kind: "invoices", name: "b.csv", rows: many("N", 6, 80) });
  assert.deepEqual([two.rows.length, two.did.unsure], [12, undefined], "six at once are another series of numbers");
});

const kept = (lines, head) => ({ name: "a.csv", rows: rowsOf(lines, head) }), next = (lines, head) => ({ kind: "invoices", name: "b.csv", rows: rowsOf(lines, head) });
test("a credit never takes another credit's place unasked: a second one on a later day stands beside the first, and one that may be either is asked about", () => {
  const had = kept([`101,Acme,${day(1)},Oil,5,50.00`, `101,Acme,${day(3)},Oil,-2,-20.00`]);
  const later = addFile(had, next([`102,Beta,${day(6)},Oil,1,10.00`, `101,Acme,${day(6)},Oil,-1,-10.00`]));
  assert.deepEqual([later.did.unsure, later.rows.map((r) => r.cents)], [undefined, [5000, -2000, 1000, -1000]]);
  // the same day at another amount, or a file that covers the first one's day and hasn't got it
  for (const lines of [[`102,Beta,${day(6)},Oil,1,10.00`, `101,Acme,${day(3)},Oil,-1,-10.00`], [`102,Beta,${day(2)},Oil,1,10.00`, `101,Acme,${day(6)},Oil,-1,-10.00`]]) assert.deepEqual(addFile(had, next(lines)).did.unsure?.map((x) => [x.wasCents, x.cents]), [[-2000, -1000]]);
  assert.equal(addFile(had, next([`102,Beta,${day(2)},Oil,1,10.00`, `101,Acme,${day(3)},Oil,-2,-20.00`])).rows.length, 3, "the same credit again is counted once");
});

test("an invoice sent again is put right without a question; one of whose lines nothing else came again is asked about", () => {
  const had = kept([`100,Beta,${day(0)},Oil,1,9.00`, `101,Acme,${day(1)},Oil,5,50.00`, `101,Acme,${day(1)},Salt,1,4.00`, `103,Cole,${day(4)},Oil,1,9.00`]);
  assert.deepEqual(addFile(had, next([`101,Acme,${day(1)},Oil,3,30.00`, `101,Acme,${day(1)},Salt,1,4.00`, `104,Cole,${day(5)},Oil,1,8.00`])).did.unsure, undefined);
  assert.deepEqual(addFile(had, next([`101,Acme,${day(1)},Oil,3,30.00`, `104,Cole,${day(5)},Oil,1,8.00`])).did.unsure.map((x) => x.line), [2]);
});

test("a file that ends before what is here names what it would change back, with both amounts, and is asked about once", () => {
  const had = kept([`101,Acme,${day(1)},Oil,5,80.00`, `102,Beta,${day(2)},Oil,1,10.00`, `103,Cole,${day(9)},Oil,1,9.00`]), old = next([`101,Acme,${day(1)},Oil,5,100.00`, `102,Beta,${day(2)},Oil,1,10.00`, `99,Cole,${day(2)},Salt,1,7.00`]);
  const { did } = addFile(had, old), q = unsureAsk([], did.older);
  assert.deepEqual([q.fixes, q.back.lines], [[], ["Acme, Oil, 101: $80.00 becomes $100.00."]]);
  const by = (back) => { const x = addFile(had, old, {}, {}, [], { back }); return [x.rows.map((r) => r.cents).sort((a, b) => a - b), x.did.older, x.did.added]; };
  assert.deepEqual(by("yes"), [[700, 900, 1000, 10000], undefined, 1]);
  assert.deepEqual(by("no"), [[700, 900, 1000, 8000], undefined, 1], "what they had stays, and only what is new joins");
  assert.equal(addFile(had, next([`102,Beta,${day(2)},Oil,1,10.00`, `99,Cole,${day(2)},Salt,1,7.00`])).did.older, undefined, "nothing to ask where it changes nothing");
});

test("with no numbers, what they buy again on another day is another order, unless the file has every other line of those days", () => {
  const had = kept([`Acme,${day(1)},Oil,5,50.00`, `Beta,${day(2)},Oil,1,10.00`, `Cole,${day(2)},Oil,2,20.00`, `Cole,${day(3)},Salt,2,20.00`], B);
  assert.equal(addFile(had, next([`Beta,${day(1)},Salt,1,3.00`, `Acme,${day(4)},Oil,3,30.00`], B)).did.unsure, undefined);
  assert.deepEqual(addFile(had, next([`Acme,${day(2)},Oil,3,30.00`, `Beta,${day(2)},Oil,1,10.00`, `Cole,${day(2)},Oil,2,20.00`, `Cole,${day(3)},Salt,2,20.00`, `Beta,${day(1)},Salt,1,3.00`], B)).did.unsure.map((x) => x.who), ["Acme"]);
  assert.deepEqual(addFile(had, next([`Acme,${day(1)},Oil,3,30.00`, `Beta,${day(5)},Oil,1,10.00`], B)).did.unsure.map((x) => x.who), ["Acme"], "the same day at another amount is asked about");
});

test("every corrected line is named with both amounts, and one they had right stays", () => {
  const had = kept([`101,Acme,${day(1)},Oil,5,50.00`, `102,Beta,${day(2)},Oil,1,10.00`]), again = next([`101,Acme,${day(1)},Oil,3,30.00`, `102,Beta,${day(2)},Oil,1,10.00`, `103,Cole,${day(4)},Oil,1,9.00`]);
  assert.deepEqual(addFile(had, again).did.put.map((x) => [x.who, x.no, x.wasCents, x.cents]), [["Acme", "101", 5000, 3000]]);
  assert.deepEqual(fixesIn({ fix_2: "old", "fix_3_4": "yes", fix_x: "yes" }), { 2: "old", "3_4": true });
  const far = next([`101,Acme,${day(20)},Oil,3,30.00`]);
  assert.deepEqual(addFile(had, far, { 2: "old" }).rows.map((r) => r.cents), [5000, 1000]);
});

test("two alike on one day with no number: the one paid second is not the first again, and one put right to the other's figure is asked about", () => {
  const P = "Customer,Invoice Date,Product,Qty,Amount,Paid Date", two = kept([`Acme,${day(1)},Oil,5,50.00,${day(4)}`, `Acme,${day(1)},Oil,5,50.00,`], P);
  assert.deepEqual(addFile(two, next([`Acme,${day(1)},Oil,5,50.00,${day(9)}`], P)).rows.map((r) => r.paid).sort(), [day(4), day(9)]);
  assert.deepEqual(addFile(two, next([`Acme,${day(1)},Oil,5,50.00,${day(9)}`, `Acme,${day(1)},Oil,5,50.00,${day(4)}`], P)).rows.map((r) => r.paid).sort(), [day(4), day(9)]);
  const had = kept([`Acme,${day(1)},Oil,9,90.00`, `Acme,${day(1)},Oil,5,54.00`], B), again = next([`Acme,${day(1)},Oil,9,90.00`, `Beta,${day(5)},Oil,1,10.00`], B);
  assert.deepEqual(addFile(had, again).did.unsure.map((x) => [x.line, x.wasCents, x.cents]), [[2, 5400, 9000]]);
  assert.deepEqual([true, false].map((is) => addFile(had, again, { 2: is }).rows.map((r) => r.cents)), [[9000, 9000, 1000], [9000, 5400, 1000]]);
  assert.equal(addFile(had, next([`Acme,${day(1)},Oil,9,90.00`, `Acme,${day(1)},Oil,5,54.00`], B)).did.unsure, undefined, "both are in it: nothing to ask");
});

test("a line that may be one of several asks which: the nearest figure first, and two lines never take the same one", () => {
  const had = kept([`Acme,${day(1)},Oil,9,90.00`, `Acme,${day(1)},Oil,5,54.00`, `Beta,${day(3)},Pin,1,10.00`], B), one = next([`Acme,${day(1)},Oil,4,40.00`, `Beta,${day(3)},Pin,1,10.00`], B);
  const { fixes: [ask] } = unsureAsk(addFile(had, one).did.unsure), [near, other] = ask.of;
  assert.match(ask.said, /you had \$54\.00 on .+ and \$90\.00 on .+\. This file says \$40\.00\. Is it one of those, or another\?$/);
  assert.deepEqual([near.value, /^at_\d+$/.test(other.value)], ["yes", true]);
  const end = (file, picks) => { const r = addFile(had, file, fixesIn(picks)); return r.did.unsure ? r.did.unsure.map((x) => [x.line, x.wasCents]) : r.rows.map((x) => x.cents).sort((a, b) => a - b); };
  assert.deepEqual(end(one, { fix_2: "yes" }), [1000, 4000, 9000]);
  assert.deepEqual(end(one, { fix_2: other.value }), [1000, 4000, 5400]);
  assert.deepEqual(end(one, { fix_2: "no" }), [1000, 4000, 5400, 9000]);
  const two = next([`Acme,${day(1)},Oil,4,40.00`, `Acme,${day(1)},Oil,8,80.00`, `Beta,${day(3)},Pin,1,10.00`], B);
  assert.deepEqual(end(two, {}), [[2, 5400], [3, 9000]]);
  assert.deepEqual(end(two, { fix_all: "yes" }), [1000, 4000, 8000]);
  assert.deepEqual(end(two, { fix_2: other.value, fix_3: "yes" }), [[3, 5400]], "the one shown to the second is taken: asked again, not guessed");
  assert.deepEqual(end(two, { fix_2: other.value, fix_3: "no" }), [1000, 4000, 5400, 8000]);
  const [left] = unsureAsk(addFile(had, two, fixesIn({ fix_2: other.value, fix_3: "yes" })).did.unsure).fixes;
  assert.match(left.said, /Is it that one, or another\?$/);
  assert.deepEqual(end(two, { fix_2: other.value, fix_3: left.of[0].value }), [1000, 4000, 8000], "and their answer to that is the end of it");
});

test("an older file that ends the same day is asked about where all it would change goes back to what the line said before", () => {
  const H = `${B},Invoice No`, first = [`Acme,${day(1)},Oil,5,50.00,101`, `Acme,${day(1)},Pin,1,10.00,101`], put = [`Acme,${day(1)},Oil,3,30.00,101`, first[1]];
  const at = (n) => (rows) => ({ ...next(rows, H), n }), a = addFile(null, at(1)(first)), b = addFile(a, at(2)(put));
  assert.deepEqual([b.did.older, b.rows.map((r) => r.cents)], [undefined, [3000, 1000]], "a correction is no older file");
  const back = addFile(b, at(3)(first)), ask = unsureAsk([], back.did.older);
  assert.match(ask.say, /^This file has figures you had before they were put right, and would change one line back\./);
  assert.match(ask.back.lines[0], /Acme, Oil, 101: \$30\.00 becomes \$50\.00\.$/);
  assert.deepEqual(["yes", "no"].map((x) => addFile(b, at(3)(first), {}, {}, [], { back: x }).rows.map((r) => r.cents)), [[5000, 1000], [3000, 1000]]);
});

test("the same item twice on an invoice cut across two files is asked about, and both are kept where they say so", () => {
  const had = kept([`101,Acme,${day(1)},Oil,5,50.00`, `102,Beta,${day(2)},Nut,1,5.00`, `102,Beta,${day(2)},Pin,3,30.00`], H), rest = next([`102,Beta,${day(2)},Pin,3,30.00`, `103,Cole,${day(3)},Oil,1,10.00`], H);
  const { fixes: [ask], say } = unsureAsk(addFile(had, rest).did.unsure);
  assert.match(ask.said, /^Beta, Pin, 102: you had \$30\.00 on .+\. This file says \$30\.00 too\. Same one, or two\?$/);
  assert.match(say, /just like one you sent before, on an invoice that starts in one file and ends in the other/);
  const end = (is) => addFile(had, rest, { 2: is }).rows.map((r) => r.cents);
  assert.deepEqual([end(true), end(false)], [[5000, 500, 3000, 1000], [5000, 500, 3000, 3000, 1000]]);
  assert.equal(addFile(had, next([`101,Acme,${day(1)},Oil,5,50.00`, `102,Beta,${day(2)},Nut,1,5.00`, `102,Beta,${day(2)},Pin,3,30.00`, `103,Cole,${day(3)},Oil,1,10.00`], H)).did.unsure, undefined, "the invoice sent again whole is no question");
});

test("where an item stands twice on an invoice that moved, each line goes to its own twin", () => {
  const had = kept([`101,Acme,${day(1)},Oil,5,50.00`, `101,Acme,${day(1)},Oil,7,70.00`, `102,Beta,${day(2)},Nut,1,5.00`], H);
  const r = addFile(had, next([`101,Acme,${day(3)},Oil,7,70.00`, `101,Acme,${day(3)},Oil,6,60.00`, `102,Beta,${day(2)},Nut,1,5.00`], H));
  assert.deepEqual(r.rows.map((x) => [x.when, x.cents, x.over?.row.cents]).filter((x) => x[1] !== 500), [[day(3), 6000, 5000], [day(3), 7000, 7000]]);
});

test("two lines alike on one invoice cut across two files: the second one's payment is not the first's again", () => {
  const P = `${H},Paid Date`, had = kept([`101,Acme,${day(1)},Oil,5,50.00,`, `101,Acme,${day(1)},Oil,5,50.00,`], P);
  const one = addFile(had, { ...next([`101,Acme,${day(1)},Oil,5,50.00,${day(4)}`], P), name: "part 1.csv" }), two = addFile(one, { ...next([`101,Acme,${day(1)},Oil,5,50.00,${day(4)}`], P), name: "part 2.csv" });
  assert.deepEqual(two.rows.map((r) => r.paid), [day(4), day(4)]);
});

test("what an item is called holds when a newer file has another name for its code, and the other name is kept beside it", async () => {
  const { objectScreen } = await import("./ontology_page.js");
  const row = (line, day, what, code) => ({ line, who: "Ash Mill", when: day, invoice: String(100 + line), what, ...(code ? { code } : {}), qty: 1, cents: 5000 });
  for (const [first, then, title, beside] of [
    [[row(2, "2026-05-01", "BR-10-4"), row(3, "2026-05-02", "BR-12")], [row(2, "2026-05-01", "Wire brush 10 in", "BR-10-4"), row(9, "2026-05-20", "Wire brush 10 in", "BR-10-4")], "BR-10-4", "Wire brush 10 in"],
    [[row(2, "2026-05-01", "Wire brush 10 in", "BR-10-4"), row(3, "2026-05-02", "BR-12")], [row(9, "2026-05-20", "BRUSH, WIRE, 10", "BR-10-4")], "Wire brush 10 in", "BRUSH, WIRE, 10"],
  ]) {
    const g = addFile({ name: "a", rows: first }, { kind: "invoices", name: "b", rows: then }), ont = ontologyOf({ rows: g.rows, bills: [], setup: {} }, "2026-06-01"), x = ont.get("item", "br-10-4");
    assert.deepEqual([x._title, x.code, ont.itemByName(beside)], [title, "BR-10-4", "br-10-4"]);
    const head = objectScreen(ont, "item", "br-10-4").match(/<header class="om-thing-h">.*?<\/header>/s)[0];
    for (const said of [title, "BR-10-4", beside]) assert.ok(head.includes(said), `${said} at the top of its page`);
  }
  // one code used for many things ("LABOR") keeps each line's own words
  const labor = addFile({ name: "a", rows: [row(2, "2026-05-01", "Labor, fit a gate", "LAB"), row(3, "2026-05-02", "Labor, hang a door", "LAB")] }, { kind: "invoices", name: "b", rows: [row(9, "2026-05-20", "Labor, paint", "LAB")] });
  assert.deepEqual(labor.rows.map((r) => r.what), ["Labor, fit a gate", "Labor, hang a door", "Labor, paint"]);
});
