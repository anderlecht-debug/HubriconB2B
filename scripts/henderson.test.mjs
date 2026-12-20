// Henderson Supply, the made-up distributor (docs/history/SPEC.md section 6): every planted fact is in
// the raw files, the files are the same every time they are built, and the ones in the repo are the
// ones the script makes today. Every figure here is read from the files, never typed in.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIXED_DAY, PREFIX, build } from "./fixtures/henderson/make.mjs";

const DIR = new URL("./fixtures/henderson/", import.meta.url);
const { files } = build();
const rows = (name) => {
  const [head, ...body] = files[`${PREFIX}${name}`].trim().split("\n").map((l) => l.match(/("([^"]|"")*"|[^,]*)(?=,|$)/g).filter((_, i, a) => i % 2 === 0 || a[i - 1] !== "").map((c) => c.replace(/^"|"$/g, "").replace(/""/g, '"')));
  return body.map((cells) => Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ""])));
};
const day = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const lines = rows("invoice-lines.csv");
const invoicesOf = (name) => {
  const by = new Map();
  for (const l of lines.filter((x) => x.Customer === name)) {
    const v = by.get(l["Invoice No"]) ?? { date: l["Invoice Date"], paid: l["Paid Date"], cents: 0, codes: [] };
    v.cents += Math.round(Number(l["Line Amount"]) * 100); v.codes.push(l["Product Code"]);
    by.set(l["Invoice No"], v);
  }
  return [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
};
const gaps = (vs) => vs.slice(1).map((v, i) => day(v.date) - day(vs[i].date));

test("Henderson is the same every time it is built, and the files in the repo are today's", () => {
  assert.deepEqual(build().files, files);
  for (const [name, text] of Object.entries(files)) assert.equal(readFileSync(new URL(name, DIR), "utf8").replace(/\r\n/g, "\n"), text, `${name} is stale: run node scripts/fixtures/henderson/make.mjs`);
  assert.equal(new Date(`${FIXED_DAY}T00:00:00Z`).getUTCDay(), 1, "the fixed day is a Monday");
  assert.ok(Object.keys(files).filter((n) => n !== "golden.json").every((n) => n.startsWith("MADE-UP-")));
});

test("the four accounts the tree is drawn from: slipping, healthy, lost and won back", () => {
  const acme = invoicesOf("Acme Foods");
  assert.equal(median(gaps(acme)), 9);
  assert.equal(day(FIXED_DAY) - day(acme.at(-1).date), 18);
  assert.ok(day(acme.at(-1).date) - day(acme[0].date) >= 14 * 30, "fourteen months of orders");
  const lastThree = acme.slice(-3).map((v) => v.cents);
  assert.ok(lastThree[0] > lastThree[1] && lastThree[1] > lastThree[2], "the last three orders shrink");
  const joe = invoicesOf("Joe's Diner");
  assert.ok(gaps(joe).every((g) => g === 7), "every 7 days, never missed");
  assert.ok(!joe.some((v) => v.codes.includes("FRY35")), "Joe's buys no fryer oil");
  const blue = invoicesOf("Blue Door Catering");
  assert.equal(blue.at(-1).date.slice(0, 7), "2026-06");
  const marigold = invoicesOf("Marigold Café");
  const pause = gaps(marigold).reduce((m, g) => Math.max(m, g), 0);
  assert.equal(pause, 70, "ten weeks without an order");
  assert.ok(marigold.some((v) => v.date === "2026-10-12"));
});

test("prices left behind, a supplier's rise, a slow payer, small drops and a missed rebate", () => {
  // the three accounts still pay 2025's price for the same product; everyone else pays more since March
  const priceOf = (cust, code, after) => lines.find((l) => l.Customer === cust && l["Product Code"] === code && l["Invoice Date"] >= after)?.["Unit Price"];
  for (const cust of ["Pecan Street Kitchen", "Trinity Taqueria", "Cedar Creek Café"]) {
    const code = lines.find((l) => l.Customer === cust)["Product Code"];
    assert.equal(priceOf(cust, code, "2026-11-01"), priceOf(cust, code, "2025-06-01"), cust);
    const other = lines.find((l) => l.Customer !== cust && l["Product Code"] === code && l["Invoice Date"] >= "2026-11-01" && !["Pecan Street Kitchen", "Trinity Taqueria", "Cedar Creek Café"].includes(l.Customer));
    assert.ok(Number(other["Unit Price"]) > Number(priceOf(cust, code, "2026-11-01")), `${cust} pays less than ${other.Customer}`);
  }
  const bills = rows("supplier-bills.csv");
  const oil = (d) => Number(bills.find((b) => b["Product Code"] === "FRY35" && b["Bill Date"] >= d)["Unit Cost"]);
  const before = Number([...bills].reverse().find((b) => b["Product Code"] === "FRY35" && b["Bill Date"] < "2026-11-02")["Unit Cost"]);
  assert.ok(Math.abs(oil("2026-11-02") / before - 1.06) < 0.002, "fryer oil up 6% from Nov 2");
  const north = invoicesOf("Northside Grill").filter((v) => v.paid);
  assert.ok(median(north.map((v) => day(v.paid) - day(v.date))) >= 55, "pays in about 58 days on 30-day terms");
  const setup = JSON.parse(files[`${PREFIX}setup.json`]);
  for (const cust of ["Lakeview Snack Bar", "Rowlett Bait & Grill"]) {
    const vs = invoicesOf(cust);
    assert.ok(median(gaps(vs)) === 7 && vs.every((v) => v.cents < 9000), `${cust}: weekly, under $90`);
    assert.ok(setup.accounts.find((a) => a.name === cust).drive_minutes >= 40);
  }
  const tier = setup.rebates[0].quarter_threshold_usd * 100;
  const q3 = bills.filter((b) => b.Supplier === "GULF COAST POULTRY" && b["Bill Date"] >= "2026-07-01" && b["Bill Date"] <= "2026-09-30").reduce((s, b) => s + Math.round(Number(b.Amount) * 100), 0);
  assert.ok(q3 > tier, "the third quarter passed the tier");
  assert.ok(!bills.some((b) => b.Supplier === "GULF COAST POULTRY" && Number(b.Amount) < 0 && b["Bill Date"] >= "2026-10-01"), "and no credit followed");
});

test("the ordering app on the statement, order entry by hand, six sealed calls and three bookings", () => {
  const bank = rows("bank-statement.csv");
  const fresho = bank.filter((b) => /FRESHO/.test(b.Description));
  assert.ok(fresho.length >= 17 && fresho.every((b) => b.Amount === "-499.00"));
  const setup = JSON.parse(files[`${PREFIX}setup.json`]);
  assert.equal(setup.order_entry, undefined, "order entry left the offer with the ordering page");
  assert.equal(setup.label, "An invented example");
  const calls = JSON.parse(files[`${PREFIX}calls.json`]);
  assert.deepEqual([calls.length, calls.filter((c) => c.outcome === "landed").length], [6, 4]);
  assert.ok(calls.every((c) => c.sealed >= "2026-09-01" && c.sealed <= FIXED_DAY));
  const bookings = JSON.parse(files[`${PREFIX}bookings.json`]);
  assert.deepEqual(bookings.map((b) => b.date), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.equal(new Set(lines.map((l) => l.Customer)).size, 40);
});

test("the golden answers are what the files say", () => {
  const g = JSON.parse(files["golden.json"]);
  const acme = invoicesOf("Acme Foods");
  assert.equal(g.slipping.days_late, day(FIXED_DAY) - day(acme.at(-1).date) - median(gaps(acme)));
  assert.equal(g.lost.last_order, invoicesOf("Blue Door Catering").at(-1).date);
  assert.equal(g.counts.invoice_lines, lines.length);
});
