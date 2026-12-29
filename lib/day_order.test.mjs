// The order the dates of a sales file and a bill file are in, 31/01 or 01/31 (lib/importer.js dayOrder), sent through the owner's own
// door (lib/owner_route.js): what the files before it settled is used, what nothing settles is asked, and one file is never read
// both ways. And the headings and refusals of real accounting exports (lib/file_kind.js). Every business here is invented.
//   node --test lib/day_order.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { kindSaid } from "./file_kind.js";
import { importBills } from "./bill_import.js";
import { dayOrder, importInvoices, MIXED_DATES } from "./importer.js";
import { handleOwner, readAnyFile } from "./owner_route.js";

const A = "11111111-1111-4111-8111-111111111111", T0 = new Date("2026-06-20T12:00:00Z");
const door = () => {
  const store = memoryStore({ clients: { [A]: { setup: { business: "Ashgrove" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Ashgrove", contact_name: "Pat Lee" }], client_users: [{ user_id: "ua", client_id: A }], usage_events: [] }, { sessions: { "tok-a": { id: "ua" } } });
  const post = async (body) => { const r = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, body: JSON.stringify(body) }), { env: { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" }, db, makeStore: () => store, now: () => T0 }); return { status: r.status, ...(await r.json()) }; };
  return { post, send: (name, text, picks) => post({ file: { name, text, ...(picks ? { picks } : {}) } }), inputs: () => store.inputs(A) };
};
const WHO = ["Alder Co", "Corbin Works", "Tamarack Mill"], WHAT = ["Chain", "Hex bolt", "Steel plate"];
let no = 100;
const sales = (days) => ["Customer,Invoice No,Invoice Date,Product,Qty,Unit Price,Amount", ...days.map((d, i) => `${WHO[i % 3]},${++no},${d},${WHAT[i % 3]},${i + 1},10.00,${i + 1}0.00`)].join("\n");
const bills = (days) => ["Vendor,Bill No,Bill Date,Item,Qty,Unit Cost,Amount", ...days.map((d, i) => `Norden Steel,B${++no},${d},${WHAT[i % 3]},${i + 1},4.00,${(i + 1) * 4}.00`)].join("\n");
const JAN = ["05/01/2026", "14/01/2026", "22/01/2026", "30/01/2026"], MARCH = ["02/03/2026", "03/03/2026", "04/03/2026"], IS = ["2026-03-02", "2026-03-03", "2026-03-04"];

for (const [kind, file, held] of [["sales", sales, "rows"], ["bills", bills, "bills"]]) {
  const days = async (w) => ((await w.inputs())[held] ?? []).map((r) => r.when).filter((d) => d >= "2026-02-01").sort();
  const opened = async () => { const w = door(); assert.equal((await w.send("s.csv", sales(["2026-01-05", "2026-01-09"]))).status, 200); return w; };

  test(`${kind}: a file whose every date reads either way is in the order the files before it were`, async () => {
    const w = await opened();
    const jan = await w.send("jan.csv", file(JAN));
    assert.equal(jan.status, 200, jan.say);
    assert.match(jan.read.notes.join(" "), /day first \(31\/01\/2026\)/);
    const mar = await w.send("mar.csv", file(MARCH));
    assert.equal(mar.status, 200, mar.say);
    assert.deepEqual(await days(w), IS);
    // one alone, two alone: the same
    assert.equal((await w.send("apr.csv", file(["05/04/2026"]))).status, 200);
    assert.ok((await days(w)).includes("2026-04-05"));
    // and month first stays month first
    const us = await opened();
    await us.send("jan.csv", file(["01/05/2026", "01/14/2026", "01/22/2026"]));
    assert.equal((await us.send("mar.csv", file(["03/02/2026", "03/04/2026"]))).status, 200);
    assert.deepEqual(await days(us), ["2026-03-02", "2026-03-04"]);
  });

  test(`${kind}: where nothing settles it the owner is asked, nothing is kept until then, and the answer holds for the next file`, async () => {
    const w = await opened();
    for (const few of [["02/03/2026"], ["02/03/2026", "04/03/2026"]]) {
      const r = await w.send("mar.csv", file(few));
      assert.equal(r.status, 422, JSON.stringify(few));
      assert.match(r.say, /could be read two ways/);
      assert.equal(r.pick.dates.said, few.at(-1));
      assert.deepEqual(await days(w), []);
    }
    assert.equal((await w.send("mar.csv", file(MARCH.slice(0, 2)), { dates: "day" })).status, 200);
    assert.equal((await w.send("mar2.csv", file(["04/03/2026"]))).status, 200);
    assert.deepEqual(await days(w), IS);
  });

  test(`${kind}: a file whose own dates sit the other way round from the ones before is asked about`, async () => {
    const w = await opened();
    await w.send("jan.csv", file(JAN));
    const r = await w.send("mar.csv", file(["03/02/2026", "03/04/2026", "03/05/2026", "03/09/2026", "03/11/2026"]));
    assert.equal(r.status, 422);
    assert.match(r.say, /could be read two ways/);
    // proven the other way: read as it proves, and the owner is told the files differ; the one after is asked about
    const p = await w.send("mar.csv", file(["03/02/2026", "03/24/2026"]));
    assert.equal(p.status, 200, p.say);
    assert.match(p.read.notes.join(" "), /month first \(01\/31\/2026\)\. The files before this one were read day first/);
    assert.equal((await w.send("apr.csv", file(["04/05/2026"]))).status, 422);
  });

  test(`${kind}: day first and month first in one file are refused, never half read`, () => {
    const got = readAnyFile(file(["13/01/2026", "01/14/2026"]));
    assert.deepEqual([got.kind, got.ask], [null, MIXED_DATES]);
  });
}

test("a file taken back out takes with it the order it alone had settled", async () => {
  const w = door();
  await w.send("jan.csv", sales(["2026-01-05", "2026-01-09"]));
  await w.send("feb.csv", sales(["13/02/2026", "14/02/2026"]));
  assert.equal((await w.inputs()).setup.day_order.invoices.is, "day");
  assert.equal((await w.post({ take_out: { kind: "invoices" } })).status, 200);
  assert.equal((await w.inputs()).setup.day_order?.invoices, undefined);
  assert.equal((await w.send("mar.csv", sales(MARCH.slice(0, 1)))).status, 422);
});

test("a due date over the 12th settles invoice dates that read either way, and a bill read day first loses no line", () => {
  const got = importInvoices("Customer,Invoice Date,Product,Amount,Due Date\nAlder Co,02/03/2026,Chain,10.00,16/03/2026\nAlder Co,04/03/2026,Chain,10.00,18/03/2026\n");
  assert.deepEqual(got.rows.map((r) => [r.when, r.due]), [["2026-03-02", "2026-03-16"], ["2026-03-04", "2026-03-18"]]);
  assert.equal(got.twoWays, undefined);
  const b = importBills(bills(JAN));
  assert.deepEqual([b.rows.map((r) => r.when), b.left, b.order], [["2026-01-05", "2026-01-14", "2026-01-22", "2026-01-30"], 0, "day"]);
  assert.deepEqual(dayOrder(["03/03/2026", "05/05/2026"]), { order: "month" }, "the same day either way is nothing to ask about");
  // billed on the 1st of each month, or a run of days in January: nothing in the file says which
  for (const ds of [["01/01/2026", "01/02/2026", "01/03/2026", "01/04/2026"], ["02/01/2026", "03/01/2026", "05/01/2026", "06/01/2026"]]) assert.ok(dayOrder(ds).ways, ds.join());
});

test("sales headed Bill To, Sold To or Ship To beside Inv Date are read, day first or month first, and never called a list of items", () => {
  const rows = (us) => JAN.map((d, i) => `${us ? d.replace(/^(\d+)\/(\d+)/, "$2/$1") : d},${900 + i},${WHO[i % 3]},HB-${i},${WHAT[i % 3]},${i + 1},10.00,${i + 1}0.00`);
  for (const who of ["Bill To", "Sold To", "Ship To", "Bill To Name", "Sold-To Customer", "Ship To Name", "Customer Name", "Company Name"]) for (const when of ["Inv Date", "Invoice Dt", "Date Invoiced", "Trans Date", "Issue Date", "Billing Date"]) for (const us of [false, true]) {
    const text = [`${when},Inv No,${who},Item Number,Item Description,Qty Sold,Selling Price,Extended Amount`, ...rows(us)].join("\n"), got = readAnyFile(text);
    assert.equal(got.kind, "invoices", `${who}, ${when}: ${got.ask}`);
    assert.deepEqual([got.rows.length, got.rows[1].when, got.rows[1].who, got.rows[1].what, got.rows[1].code, got.rows[1].qty, got.rows[1].cents], [4, "2026-01-14", "Corbin Works", "Hex bolt", "HB-1", 2, 2000], `${who}, ${when}`);
  }
  // a date nobody has named so before is asked about, with the days in it seen whichever way they are written
  for (const us of [false, true]) {
    const got = readAnyFile(["Raised,Inv No,Bill To,Item,Qty,Amount", ...rows(us).map((r) => r.split(",")).map((c) => [c[0], c[1], c[2], c[4], c[5], c[7]].join(","))].join("\n"));
    assert.equal(got.kind, null);
    assert.doesNotMatch(got.ask, /list of your items/);
    assert.deepEqual([got.pick.missing, got.pick.suggest.when], [["when"], "Raised"]);
  }
});

test("a customer's number under Customer # is never read as the name while a name stands beside it", () => {
  const got = importInvoices("Customer #,Bill To,Inv #,Inv Date,Part #,Part Desc,Qty Shipped,Price,Ext Price\nC7,Alder Co,901,2026-01-05,HB-1,Hex bolt,2,3.00,6.00\n").rows[0];
  assert.deepEqual([got.who, got.whoNo, got.invoice, got.code, got.what, got.qty, got.cents], ["Alder Co", "C7", "901", "HB-1", "Hex bolt", 2, 600]);
  assert.equal(importInvoices("Customer #,Inv Date,Item,Amount\nC7,2026-01-05,Hex bolt,6.00\n").rows[0].who, "C7", "the one thing that says who");
});

test("bills under the names real systems write are read as bills", () => {
  for (const [who, when, cost, sum] of [["Vendor", "Inv Date", "Cost Each", "Ext Cost"], ["Supplier Name", "Vendor Invoice Date", "Purchase Price", "Extended Amount"], ["Payee Name", "Date of Bill", "Unit Cost", "Line Cost"], ["Vendor Name", "Posting Date", "Unit Price", "Net Amount"]]) {
    const got = readAnyFile([`${who},Bill No,${when},Item Number,Item Name,Qty Received,${cost},${sum}`, ...JAN.map((d, i) => `Norden Steel,B${i},${d},HB-${i},Chain,${i + 1},4.00,${(i + 1) * 4}.00`)].join("\n"));
    assert.equal(got.kind, "bills", `${who}, ${when}: ${got.ask}`);
    assert.deepEqual([got.rows.length, got.rows[3].when, got.rows[3].code, got.rows[3].qty, got.rows[3].unitCents, got.rows[3].cents], [4, "2026-01-30", "HB-3", 4, 400, 1600]);
  }
});

test("a real item list and a real customer list are still named for what they are", () => {
  assert.match(kindSaid("Item Number,Item Description,Selling Price\nHB-12,Hex bolt,0.42\nSP-14,Steel plate,86.50"), /list of your items/);
  assert.match(kindSaid("Bill To Name,Phone,Email,City,Terms\nAlder Co,302-555-0101,a@example.com,Dover,Net 30\nCorbin,302-555-0102,b@example.com,Dover,Net 30"), /list of your customers/);
});

test("bills that name a dock or the owner's own company beside the supplier are bills, a sales export that names an item's supplier is sales, and a card's list is neither", () => {
  const of = (head, line) => readAnyFile([head, ...JAN.map((d, i) => line(d, i))].join("\n"));
  for (const head of ["Vendor,Ship To,Inv Date,Item,Qty,Unit Cost,Amount", "Supplier,Company,Invoice Date,Item,Qty,Unit Cost,Amount", "Vendor Name,Bill To,Bill Date,Item,Qty,Unit Price,Amount"]) {
    const got = of(head, (d, i) => `${["Norden Steel", "Halvard"][i % 2]},Ashgrove,${d},Chain,2,3.00,6.00`);
    assert.deepEqual([got.kind, got.rows.length, got.rows[0].supplier, got.rows[1].when], ["bills", 4, "NORDEN STEEL", "2026-01-14"], head);
  }
  for (const head of ["Vendor,Ship To,Inv Date,Item,Qty,Price,Amount", "Supplier,Bill To Name,Inv Date,Item,Qty,Unit Price,Amount", "Vendor,Customer,Inv Date,Item,Qty,Unit Cost,Amount"]) {
    const got = of(head, (d, i) => `Norden Steel,${WHO[i % 3]},${d},Chain,2,3.00,6.00`);
    assert.deepEqual([got.kind, got.rows.length, got.rows[1].who], ["invoices", 4, "Corbin Works"], head);
  }
  assert.notEqual(of("Posting Date,Payee,Amount", (d, i) => `${d},Shop ${i},-6.00`).kind, "bills");
});
