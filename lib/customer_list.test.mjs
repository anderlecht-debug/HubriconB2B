/** Payment terms and kind of business, off the owner's own customer list and onto each customer (lib/customer_list.js). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { appOf } from "../scripts/trial/serve.mjs";
import { ofCustomers, termsIn, termsOf } from "./customer_list.js";
import { ontologyOf } from "./ontology.js";
import { objectScreen } from "./ontology_page.js";

test("terms as people write them are days from the invoice, and what is no such number is left out", () => {
  for (const [said, days] of [["Net 45", 45], ["net30", 30], ["N/30", 30], ["2% 10, Net 30", 30], ["1/15 net 60", 60], ["30 days", 30], ["15", 15], [20, 20], ["Due on receipt", 0], ["COD", 0], ["Prepaid", 0], ["on delivery", 0]]) assert.equal(termsIn(said), days, String(said));
  for (const said of ["Net 30 EOM", "15th of next month", "50% deposit, net 30", "ask Dee", "Credit card", "", null, "net 900", -5]) assert.equal(termsIn(said), null, String(said));
});

const csv = (rows) => rows.map((r) => r.map((c) => (/,/.test(String(c)) ? `"${c}"` : c)).join(",")).join("\n");
const file = (name, rows) => ({ name, at: null, sheets: [{ name: "", text: csv(rows), marks: {} }] });
const sales = (who, item) => file("sales.csv", [["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + (i % 18)}`, who[i % who.length], item, 2, 40, 80])]);
async function shop(...files) {
  const app = await appOf({ fresh: true }), at = "http://127.0.0.1", cookie = (await app.fetch(new Request(`${at}/`))).headers.get("set-cookie").split(";")[0];
  const r = await app.fetch(new Request(`${at}/api/owner`, { method: "POST", headers: { cookie, origin: at, host: "127.0.0.1", "sec-fetch-site": "same-origin", "content-type": "application/json" }, body: JSON.stringify({ drop: { do: "in", files } }) }));
  assert.equal(r.status, 200);
  return app.store.inputs(app.id);
}
const on = (inputs, who) => { const x = ontologyOf(inputs).get("customer", who); return [x.kind, x.terms_days]; };

test("a wholesaler's customer list puts its terms and what each customer is on the customer's own page, and what is set by hand stands over it", async () => {
  const inputs = await shop(sales(["Bright Street Bakery", "Cole Hall Cafeteria", "Dunn & Daughters"], "Bread flour"), file("Customers.csv", [["Customer", "Type", "Terms", "Phone"], ["Bright Street Bakery", "Bakery", "Net 15", "555-0101"], ["Cole Hall Cafeteria", "School", "Net 45", "555-0102"], ["Dunn & Daughters", "Restaurant", "Due on receipt", "555-0103"]]));
  assert.deepEqual([on(inputs, "bright street bakery"), on(inputs, "cole hall cafeteria"), on(inputs, "dunn & daughters")], [["Bakery", 15], ["School", 45], ["Restaurant", 0]]);
  const hand = { ...inputs, setup: { ...inputs.setup, edits: [{ kind: "customer", key: "cole hall cafeteria", property: "terms_days", value: 60, day: "2026-06-01" }, { kind: "customer", key: "cole hall cafeteria", property: "kind", value: "College", day: "2026-06-01" }] } };
  assert.deepEqual(on(hand, "cole hall cafeteria"), ["College", 60]);
  assert.deepEqual([termsOf(hand.setup, "Cole Hall Cafeteria"), termsOf(inputs.setup, "Cole Hall Cafeteria"), termsOf(inputs.setup, "Nobody")], [60, 45, null]);
  const kept = { ...inputs, setup: { ...inputs.setup, accounts: [{ name: "Bright Street Bakery", terms_days: 10 }] } };
  assert.deepEqual(on(kept, "bright street bakery"), ["Bakery", 10]);
});

test("a machine shop's list under other headings, by account number and with a name written short, lands the same way", async () => {
  const inputs = await shop(sales(["Garnet Pump Works", "Hale Conveyor Systems", "Ibsen Marine"], "Shaft"), file("Accounts.csv", [["Acct no", "Customer name", "Industry", "Payment terms", "Buyer"], ["A-10", "Garnet Pump Works", "Pumps", "30 days", "Lou"], ["A-11", "Hale Conveyor", "Conveyors", "2% 10 net 60", "Kit"], ["A-12", "Ibsen Marine", "Boats", "15th of next month", "Ola"]]));
  assert.deepEqual([on(inputs, "garnet pump works"), on(inputs, "hale conveyor systems"), on(inputs, "ibsen marine")], [["Pumps", 30], ["Conveyors", 60], ["Boats", null]]);
});

const list = (name, plural, key, rows, links = [{ by: "customer", to: "customer", says: "names", back: "is on" }]) => ({ kinds: { [name.toLowerCase()]: { name, plural, key, properties: Object.fromEntries(Object.keys(rows[0]).map((k) => [k, { type: "text" }])), links } }, entered: { [name.toLowerCase()]: rows } });
test("a job's type is not its customer's, two lines that disagree say nothing, and the newer of two lists is read", () => {
  assert.equal(ofCustomers(list("Job", "Jobs", "job", [{ job: "1", customer: "Ibsen Marine", type: "Repair", terms: "Net 30" }])).size, 0);
  assert.deepEqual(ofCustomers(list("Customer", "Customers", "no", [{ no: "1", customer: "Ibsen Marine", type: "Boats", terms: "Net 30" }, { no: "2", customer: "Hale", type: "Belts", terms: "" }])).get("ibsen marine"), { kind: "Boats", terms_days: 30 });
  assert.equal(ofCustomers(list("Customer call", "Customer calls", "no", [1, 2, 3, 4].map((no) => ({ no: String(no), customer: "Ibsen Marine", type: "Quote" })))).size, 0, "a log of calls");
  const twice = list("Customer", "Customers", "customer", [{ customer: "Ibsen Marine", terms: "Net 30" }, { customer: "Ibsen Marine", terms: "Net 45" }]);
  assert.equal(ofCustomers(twice).get("ibsen marine").terms_days, null);
  const a = list("Customer", "Customers", "customer", [{ customer: "Hale", terms: "Net 30", type: "Belts" }]), b = list("Client", "Clients", "customer", [{ customer: "Hale", terms: "Net 60" }]);
  const both = { kinds: { ...b.kinds, ...a.kinds }, entered: { ...b.entered, ...a.entered }, pile: { customer: { day: "2026-03-01" }, client: { day: "2026-06-01" } } };
  assert.deepEqual(ofCustomers(both).get("hale"), { kind: "Belts", terms_days: 60 });
});

test("on the customer's page no days to pay reads as due on receipt, and a silence short of the longest before is no count below nought", async () => {
  const inputs = await shop(sales(["Bright Street Bakery", "Dunn & Daughters"], "Bread flour"), file("Customers.csv", [["Customer", "Type", "Terms"], ["Bright Street Bakery", "Bakery", "Net 15"], ["Dunn & Daughters", "Restaurant", "Due on receipt"]]));
  const page = (key) => objectScreen(ontologyOf(inputs), "customer", key).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(page("dunn & daughters"), /Payment terms Due on receipt/); assert.match(page("bright street bakery"), /Payment terms 15 days/);
  for (const key of ["dunn & daughters", "bright street bakery"]) { assert.doesNotMatch(page(key), /-\d+ days?/); assert.match(page(key), /Past the longest they had gone Not past it/); }
});
