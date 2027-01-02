// "Since your last file" (lib/since_last.js): what a file changed, read off the lines it touched, on made-up businesses.
//   node --test lib/since_last.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { addFile } from "./file_history.js";
import { importBills } from "./bill_import.js";
import { importInvoices } from "./importer.js";
import { ontologyOf } from "./ontology.js";
import { keptShop } from "../scripts/trial/kept_shop.mjs";
import { sinceCard } from "./since_card.js";
import { sinceLast } from "./since_last.js";
import { treeFrom } from "./tree_data.js";

const H = "Invoice No,Customer,Invoice Date,Product,Qty,Unit Price,Amount,Paid Date", AT = "2026-06-20T12:00:00.000Z", NOW = new Date(AT);
const day = (i) => new Date(Date.UTC(2026, 0, 5 + i)).toISOString().slice(0, 10);
const inv = (lines) => importInvoices([H, ...lines].join("\n")).rows;
let no = 100;
/** Five customers, one order a week for 20 weeks; Cole stopped after 10. */
const past = Array.from({ length: 20 }, (_, w) => ["Acme", "Beta", "Cole", "Dove", "Elm"].flatMap((who, k) => (who === "Cole" && w >= 10 ? [] : [`${++no},${who},${day(w * 7 + k)},Oil,2,10.00,20.00,`]))).flat();
const viewOf = (kinds) => {
  const inputs = { rows: [], received: {}, setup: {} }, last_files = {};
  for (const [kind, before, name, rows, fixes = {}] of kinds) {
    const all = addFile(before.length ? { name: "old.csv", rows: before } : null, { kind, name, rows }, fixes);
    inputs[kind === "invoices" ? "rows" : kind] = all.rows; inputs.received[kind] = AT;
    last_files[kind] = { name, lines: rows.length, at: AT, first: !before.length };
  }
  const setup = { last_files }, tree = treeFrom({ rows: inputs.rows });
  return sinceLast({ inputs, setup, tree, ont: ontologyOf(inputs), now: NOW });
};
const said = (v, key) => v.rows.find((r) => r.key === key), names = (r) => r?.names.map((x) => `${x.name}: ${x.says}`);

test("new orders, who is new and what was paid, each from the lines the file touched", () => {
  const week = [past.at(-1).replace(/,$/, ",2026-06-01"), ...[21, 22, 23].flatMap((w) => ["Acme", "Beta", "Dove"].map((who, k) => `${++no},${who},${day(w * 7 + k)},Oil,2,10.00,20.00,`)), `${++no},Cole,${day(162)},Oil,5,10.00,50.00,`, `${++no},Fern,${day(163)},Oil,1,10.00,10.00,`];
  const v = viewOf([["invoices", inv(past), "week.csv", inv(week)]]);
  assert.equal(said(v, "orders").say, "11 new orders, $240, from Jun 1 to Jun 17");
    assert.deepEqual(names(said(v, "first")), ["Fern: $10"]);
  // Cole came back after 15 weeks and Elm did not order: neither is said (docs/build/GAPS.md)
  for (const gone of ["back", "quiet"]) assert.equal(said(v, gone), undefined, gone);
  assert.equal(said(v, "paid").say, "1 invoice paid, $20");
  assert.match(said(v, "first").names[0].page, /^#business\?thing=customer&key=fern$/);
  const html = sinceCard(v);
  assert.match(html, /Since your last file/); assert.doesNotMatch(html, /had not ordered|quiet|usually/);
  assert.match(html, /data-file-out="invoices" data-name="week.csv"/);
});

test("the first file says nothing, the same file twice says nothing changed, and one customer's or an older file calls nobody quiet", () => {
  assert.equal(viewOf([["invoices", [], "a.csv", inv(past)]]), null);
  assert.equal(sinceCard(null), "");
  const same = viewOf([["invoices", inv(past), "a.csv", inv(past)]]);
  assert.deepEqual(same.rows, []);
  assert.match(sinceCard(same), /Nothing changed\. Every line in it was here already\./);
  const one = viewOf([["invoices", inv(past), "acme.csv", inv([`900,Acme,${day(165)},Oil,2,10.00,20.00,`])]]);
  assert.equal(said(one, "quiet"), undefined);
  const older = viewOf([["invoices", inv(past), "2025.csv", inv(["1,Gale,2025-11-03,Oil,2,10.00,20.00,"])]]);
  assert.deepEqual(older.rows.map((r) => r.say), ["1 older order, $20, on Nov 3, 2025"]);
});

test("a corrected invoice says the difference it makes, and a new bill is said with no word on a cost that rose", () => {
  const v = viewOf([["invoices", inv(past), "fix.csv", inv([past[0].replace("20.00", "0.00"), past[1].replace("2,10.00,20.00", "3,10.00,30.00")]), { all: true }]]);
  assert.equal(said(v, "changed_sales").say, "2 lines you had were changed, $10.00 less in sales");
  assert.deepEqual(names(said(v, "changed_sales")), ["Acme: $20.00 less", "Beta: $10.00 more"]);
  const bills = (lines) => importBills(["Bill No,Bill Date,Supplier,Item Code,Description,Qty,Unit Cost,Amount", ...lines].join("\n")).rows;
  const b = viewOf([["invoices", [], "a.csv", inv(past)], ["bills", bills(["1,2026-05-01,Norden,F-1,Bolts,10,4.00,40.00", "2,2026-05-01,Norden,F-2,Nuts,10,2.00,20.00"]), "june.csv", bills(["3,2026-06-01,Norden,F-1,Bolts,10,4.20,42.00", "4,2026-06-01,Norden,F-2,Nuts,10,2.00,20.00"])]]);
  assert.equal(said(b, "bills").say, "2 new supplier bills, $62, on Jun 1");
  assert.equal(said(b, "costs"), undefined);
  assert.deepEqual(b.files.map((f) => f.kind), ["bills"], "the first sales file has nothing before it");
});

test("a new bill's rise is said nowhere, whether it is kept to the part of a cent or not", () => {
  const bills = (lines) => importBills(["Bill No,Bill Date,Supplier,Item Code,Description,Qty,Unit Cost,Amount", ...lines].join("\n")).rows, whole = (rows) => rows.map(({ unitExact, ...b }) => b);
  const old = bills(["1,2026-03-02,Acme Bolt,S1,Small screws,10000,0.0345,345.00"]), now = bills(["2,2026-06-10,Acme Bolt,S1,Small screws,10000,0.0352,352.00"]);
  for (const was of [old, whole(old)]) { const v = viewOf([["bills", was, "june.csv", now]]); assert.equal(said(v, "costs"), undefined); assert.match(said(v, "bills").say, /1 new supplier bill/); assert.doesNotMatch(sinceCard(v), /up \d+%/); }
});

// ── the lists only this business keeps, over the real route: a candle maker's, every name and number invented ──
const rest = () => new Promise((r) => setTimeout(r, 15)), BURNS = (n, over = {}) => `Batch,Wax,Wick,Poured,Burn hours\n${Array.from({ length: n }, (_, i) => `W-${i + 1},${over[i + 1] ?? "Soy"},Cotton,2026-05-${10 + i},${30 + i}`).join("\n")}\n`, MOLDS = "Mold,Shape,Kept at\nK-1,Pillar,Shelf 1\nK-2,Taper,Shelf 2\nK-3,Votive,Shelf 2\n";
const SALES = (n) => [H, ...Array.from({ length: n }, (_, i) => `${500 + i},${["Acme", "Beta", "Dove"][i % 3]},${day(i * 5)},Oil,2,10.00,20.00,`)].join("\n");
const card = async (s, as) => { const r = await s.ask(null, as); return r.view?.since ?? null; }, told = (v) => sinceCard(v).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("a list of their own that a newer file changed is said by its name with true counts, and nothing changed stands only where nothing did", async () => {
  const s = await keptShop({ "sales.csv": SALES(12), "test burns.csv": BURNS(6) }), name = (await s.setup()).kinds[await s.kindOf("test burns.csv")].plural;
  const at = await s.setup(); await s.app.store.putInput(s.app.id, "setup", { rows: { ...at, steps: { ...at.steps, opened_at: at.drop.at } }, at: at.drop.at });   // they have opened Today
  assert.equal(await card(s), null, "the first files have nothing before them");
  await rest(); await s.drop({ "sales.csv": SALES(12) }); assert.match(told(await card(s)), /Nothing changed\. Every line in it was here already\. sales\.csv, 12 lines of invoices\./);
  await rest(); await s.drop({ "test burns.csv": BURNS(8, { 2: "Beeswax" }) }, "manager");
  for (const as of ["", "manager"]) { const v = await card(s, as), words = told(v); assert.doesNotMatch(words, /Nothing changed/, as); assert.ok(words.includes(`${name}: 2 new lines and 1 changed one`), words); assert.match(words, /W-2 changed W-7 new W-8 new/); assert.ok(words.includes(`test burns.csv, 8 lines of ${name}.`), words); assert.match(sinceCard(v), /href="#business\?thing=[^"]+key=w-2"/); assert.doesNotMatch(sinceCard(v), /data-file-out="(?!invoices)/); }
  // a list that is new since then is said to be new, and the same files again say nothing changed
  await rest(); await s.drop({ "molds.csv": MOLDS }); assert.match(told(await card(s)), /3 lines, new on your map/);
  await rest(); await s.drop({ "test burns.csv": BURNS(8, { 2: "Beeswax" }), "molds.csv": MOLDS }); const same = told(await card(s)); assert.match(same, /Nothing changed\. Every line in them was here already\./); assert.match(same, /test burns\.csv, 8 lines of/);
  // a box filled in where nothing stood is a changed line
  await rest(); await s.drop({ "test burns.csv": `${BURNS(8, { 2: "Beeswax" }).replace("Burn hours", "Burn hours,Result").replace("W-1,Soy,Cotton,2026-05-10,30", "W-1,Soy,Cotton,2026-05-10,30,Even pool")}` }); assert.match(told(await card(s)), new RegExp(`${name}: 1 changed line`));
  await s.good({ drop: { do: "out" } }); assert.doesNotMatch(told(await card(s)), /changed line/);
});

test("what is past the first three opens where it stands, each with its own page", async () => {
  const s = await keptShop({ "sales.csv": SALES(12), "test burns.csv": BURNS(6) }), at = await s.setup(); await s.app.store.putInput(s.app.id, "setup", { rows: { ...at, steps: { ...at.steps, opened_at: at.drop.at } }, at: at.drop.at });
  await rest(); await s.drop({ "test burns.csv": BURNS(12) }); const html = sinceCard(await card(s)); assert.match(html, /<summary>and 3 more<\/summary>/); for (const n of [7, 10, 12]) assert.match(html, new RegExp(`key=w-${n}"`));
});
