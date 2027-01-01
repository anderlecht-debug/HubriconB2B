// Which column is which, from what the columns hold (lib/columns.js), through the owner's own door (lib/owner_route.js):
// suggested, never read until the owner sends it back. The files are invented (scripts/trial/ai/column_files.mjs).
//   node --test lib/columns.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { columnFiles, gradeColumns } from "../scripts/trial/ai/column_files.mjs";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { headerOf, suggest } from "./columns.js";
import { emptyBook, readInvoices } from "./layouts.js";
import { handleOwner, readAnyFile } from "./owner_route.js";

const FILES = columnFiles(), file = (id) => FILES.find((f) => f.id === id);

test("on fifteen layouts never seen, nothing is filled in wrong, and most are filled in whole", () => {
  const marks = FILES.map((f) => { const p = readInvoices(f.text, emptyBook()).pick; return [f.id, gradeColumns(f, p.suggest, p.missing)]; });
  assert.deepEqual(marks.filter(([, m]) => m === "wrong"), [], "a wrong one is worse than an empty one");
  assert.ok(marks.filter(([, m]) => m === "right").length >= 13, JSON.stringify(marks));
});

test("the arithmetic finds the amount under headings that say nothing, and the count and the price with it", () => {
  const p = readInvoices(file("field_letters").text, emptyBook()).pick;
  assert.deepEqual([p.suggest.cents, p.also], ["Field G", { qty: "Field E", unitCents: "Field F" }]);
  assert.equal(p.examples["Field C"].length, 3, "its values are shown beside it");
});

test("under headings that say nothing, an invoice's own lines tell the customer from the product; two such columns, or a driver, are left", () => {
  const p = readInvoices(file("field_letters").text, emptyBook()).pick;
  assert.deepEqual(p.suggest, { when: "Field B", cents: "Field G", who: "Field C", what: "Field D" });
  // the same file with a column added or put in the customer's place, its own words made from the invoice's number
  const [head, ...lines] = file("field_letters").text.trim().split("\n").map((l) => l.match(/("[^"]*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, "")).slice(0, 7));
  const seen = (rows) => suggest([head.concat(rows[0].length > 7 ? ["Field H"] : []), ...rows].map((r) => r.join(",")).join("\n"), ["when", "who", "what", "cents"]).picks;
  const town = (r) => `Town of ${"ABCDEFGHIJKLMNOPQRST"[r[2].length % 20]}`, driver = (r) => `Driver ${"abcdefghijkl"[r[0] % 12]}${"abcdefghijkl"[r[0] % 12]}`;
  assert.equal(seen(lines.map((r) => [...r, town(r)])).who, undefined, "a town holds for a whole invoice too");
  const few = Array.from({ length: 4 }, (_, k) => lines.map((r) => [String(Number(r[0]) + k * 1000), ...r.slice(1)])).flat();
  assert.equal(seen(few.map((r) => [r[0], r[1], driver(r), ...r.slice(3)])).who, undefined, "twelve names on two hundred invoices are not customers");
  assert.equal(seen(lines.map((r) => [...r.slice(0, 3), ["Fasteners", "Safety", "Fluids"][r[3].length % 3], ...r.slice(4)])).what, undefined, "a kind of product is not the product");
});

test("two days the same three days apart are left for the owner: nothing in the file says which one is the invoice's", () => {
  const f = file("two_days"), p = readInvoices(f.text, emptyBook()).pick;
  assert.equal(p.suggest.when, undefined);
  assert.equal(gradeColumns(f, { ...f.answer }, p.missing), "right", "leaving it is the right answer");
  for (const when of ["Dt one", "Dt two"]) assert.equal(gradeColumns(f, { ...f.answer, when }, p.missing), "wrong", "a guess is not");
});

test("two that fit equally well are left for the owner", () => {
  const rows = Array.from({ length: 20 }, (_, i) => `2026-01-0${1 + (i % 9)},Ann ${i},Oil ${i},${i}.10,${i}.20`);
  const s = suggest(["Day,Client,Goods,Net A,Net B", ...rows].join("\n"), ["when", "who", "what", "cents"]);
  assert.equal(s.picks.cents, undefined);
});

test("a heading with a number in it is still a heading; a line of the file is not", () => {
  assert.deepEqual(headerOf("Address 2,Purchaser,Col 3\nx,y,1.00")?.row, 0);
  assert.equal(headerOf("2026-01-01,Ann,3.00\n2026-01-02,Bo,4.00"), null);
});

test("the row of headings is the one over the values: not what the report was filtered by, and never a line of the file", () => {
  const body = Array.from({ length: 12 }, (_, i) => `D-${100 + i},2026-01-${String(i + 1).padStart(2, "0")},${i % 2 ? "Zenith Foods" : "Harbor Deli"},Gasket kit,${i + 1}.50`);
  for (const top of ["Sold to:,Zenith Foods,Acct:,C-1042", "Sold to,Zenith Foods,Account,House", "Report for,Marlowe Mills,By,Dana Whit,North"]) assert.deepEqual(headerOf([top, "Doc Ref,Doc Dt,Partner,Material,Nett", ...body].join("\n"))?.cells[2], "Partner", top);
  // a file with no headings at all: its first line is a sale, even where its date and amount are not ones we read
  assert.equal(headerOf(["INV-1999,TBC,Zenith Foods,Opening kit,\u20ac625.00", ...body].join("\n")), null);
  assert.equal(headerOf(["open,TBC,Zenith Foods,Gasket kit,to follow", ...body].join("\n")), null);
  // headings printed again at the top of every page are still the headings
  assert.equal(headerOf(["Doc Ref,Doc Dt,Partner,Material,Nett", ...body.slice(0, 6), "Doc Ref,Doc Dt,Partner,Material,Nett", ...body.slice(6)].join("\n"))?.row, 0);
});

test("what a line cost, an order's total, a clerk and a billing cycle are never filled in as the sale", () => {
  const rows = Array.from({ length: 24 }, (_, i) => { const n = Math.floor(i / 3), q = 2 + (i % 5), list = 10 + i, cost = 6 + i / 4;
    return [`S${n}`, `2026-01-${String(n + 1).padStart(2, "0")}`, "2026-01-31", ["Dana Whit", "Tess Oak"][n % 2], ["Fox Grill", "Elm Diner", "Gale Motel"][n % 3], ["Bolts", "Screws"][i % 2], `Part ${i % 7} zinc`, q, list.toFixed(2), (q * list * (i % 2 ? 0.9 : 0.85)).toFixed(2), (100 + n).toFixed(2), cost.toFixed(2), (q * cost).toFixed(2)].join(","); });
  const { picks } = suggest(["Inv #,Dated,Bill Cycle,Account Manager,Outlet,Product Family,Specification,Qty Shp,List Prc,Nett,Order Total,Std Cost,Ext Cost", ...rows].join("\n"), ["who", "when", "what", "cents"]);
  assert.deepEqual(picks, { when: "Dated", cents: "Nett", who: "Outlet", what: "Specification" });
});

test("real headings are not refused for a row of units under them, a value spelled like one, a colon, or a first line of words", () => {
  const body = Array.from({ length: 8 }, (_, i) => `2026-01-0${i + 1},Harbor ${i % 3},Service,${i + 1},${i + 2}.50`), H = "Posted,Partner,Service,Pcs,Nett";
  for (const [why, lines] of Object.entries({ units: [H, ",,,cases,USD,USD", ...body], "a value spelled like its heading": [H, ...body], "a value spelled like a plain heading": ["Posted,Kind,Service,Pcs,Nett", ...body.map((l) => l.replace("Harbor 2", "Kind"))], colons: [H.replace(/,/g, ":,"), ...body], "a first line of words": [H, "Opening,Harbor 9,Opening balance,,", ...body] }))
    assert.equal(headerOf(lines.join("\n"))?.row, 0, why);
  assert.equal(readAnyFile(["Date,Partner,Service,Qty,Amount", ...body].join("\n")).kind, null, "asked about, never a bank statement");
});

// ── through the owner's door ──
const A = "c1000000-0000-4000-8000-000000000001", T0 = new Date("2026-06-01T15:00:00Z");
const door = () => {
  const store = memoryStore({ clients: { [A]: { setup: { business: "Ashgrove" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Ashgrove", contact_name: "Pat Lee" }], client_users: [{ user_id: "ua", client_id: A }], usage_events: [] }, { sessions: { "tok-a": { id: "ua" } } });
  const deps = { env: { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" }, db, makeStore: () => store, now: () => T0 };
  const send = async (body, more = {}) => { const r = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, body: JSON.stringify(body) }), { ...deps, ...more }); return { status: r.status, ...(await r.json()) }; };
  return { store, db, send };
};

test("sales under strange names are asked about, never taken for a bank statement; the owner's answer reads and teaches them", async () => {
  const { store, send } = door(), f = file("with_rep_and_due");
  assert.equal(readAnyFile(f.text).kind, null, "a day, an amount and some words are not enough to call it a statement");
  const asked = await send({ file: { name: "sales.xlsx", text: f.text } });
  assert.equal(asked.status, 422);
  assert.equal(asked.say, "sales.xlsx: This file names its columns in a way I haven't seen. Here is how I read them. Check each one, then read the file.");
  assert.deepEqual(asked.pick.suggest, f.answer);
  assert.equal((await store.layouts()), null, "a suggestion teaches nothing");
  const got = await send({ file: { name: "sales.xlsx", text: f.text, picks: { ...asked.pick.suggest, ...asked.pick.also } } });
  assert.deepEqual([got.status, got.read.kind, got.read.lines, got.read.notes], [200, "invoices", 240, []]);
  const { rows } = await store.inputs(A);
  assert.ok(rows.every((r) => r.qty != null && r.unitCents != null), "the count and the price of one came with it");
  // the next file in that layout is read with no question
  assert.equal((await send({ file: { name: "june.xlsx", text: f.text } })).status, 200);
});
