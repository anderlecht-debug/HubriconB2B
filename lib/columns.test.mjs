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
  assert.ok(marks.filter(([, m]) => m === "right").length >= 11, JSON.stringify(marks));
});

test("the arithmetic finds the amount under headings that say nothing, and the count and the price with it", () => {
  const p = readInvoices(file("field_letters").text, emptyBook()).pick;
  assert.deepEqual([p.suggest.cents, p.also], ["Field G", { qty: "Field E", unitCents: "Field F" }]);
  assert.equal(p.examples["Field C"].length, 3, "its values are shown beside it");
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
  assert.equal(asked.say, "This file names its columns in a way I haven't seen. Here is how I read them. Check each one, then read the file.");
  assert.deepEqual(asked.pick.suggest, f.answer);
  assert.equal((await store.layouts()), null, "a suggestion teaches nothing");
  const got = await send({ file: { name: "sales.xlsx", text: f.text, picks: { ...asked.pick.suggest, ...asked.pick.also } } });
  assert.deepEqual([got.status, got.read.kind, got.read.lines, got.read.notes], [200, "invoices", 240, []]);
  const { rows } = await store.inputs(A);
  assert.ok(rows.every((r) => r.qty != null && r.unitCents != null), "the count and the price of one came with it");
  // the next file in that layout is read with no question
  assert.equal((await send({ file: { name: "june.xlsx", text: f.text } })).status, 200);
});
