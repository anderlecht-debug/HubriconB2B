/**
 * An amount to order rests on three things: the unit it is bought in, what is on the shelf in the unit it is sold in, and
 * what is already on its way (docs/build/DOCUMENTS.md, "This week's orders"). Each test is one way a file already says one
 * of them, or does not, in the shop of lib/counts_right.test.mjs: a few sold every weekday, and a supplier who takes 10 days.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { importBills } from "./bill_import.js";
import { importStockSheet, importPurchaseOrders } from "./stock.js";
import { buyingOf } from "./buying.js";
import { ontologyOf } from "./ontology.js";
import { seatOf } from "./access.js";
import { mapFor } from "./owner_business.js";
import { AMOUNTS } from "./order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const DAY = 864e5, on = (d) => new Date(Date.parse("2026-06-01T00:00:00Z") + d * DAY).toISOString().slice(0, 10), workday = (d) => ![0, 6].includes(new Date(Date.parse(on(d))).getUTCDay());
const owner = seatOf({ role: "owner" });
let line = 9000;
const see = (inputs, seat = owner) => { const whole = ontologyOf(inputs); return buyingOf(inputs, { ont: mapFor(whole, seat), whole, today: whole.day }); };
const row = (inputs, key = "g-1") => see(inputs).suppliers.flatMap((g) => g.rows).find((r) => r.key === key) ?? null;
const csv = (rows) => rows.map((r) => r.join(",")).join("\n");
/** Gloves sold one by one, ten a weekday, and bought by the case of 24 from one supplier, who bills each of its orders. */
const sales = () => { const out = []; for (let d = -112; d < 0; d++) if (workday(d)) out.push({ line: ++line, invoice: `I${line}`, when: on(d), who: d % 2 ? "Fenwick Steel" : "Harlow Machine", code: "G-1", what: "Work gloves", qty: 10, unitCents: 900, cents: 9000 }); return out; };
const LOTS = [-52, -45, -38, -31, -24, -17];
const billsFile = (heading, pack = 24) => importBills(csv([["Vendor", "Bill Date", "Bill No", "Item Code", "Description", "Qty", "U/M", ...(heading ? [heading] : []), "Unit Cost", "Amount"], ...LOTS.map((d, i) => ["Norden", on(d + 10), `B${i}`, "G-1", "Work gloves", 2, "CS", ...(heading ? [pack] : []), "96.00", "192.00"])])).rows;
const orders = () => importPurchaseOrders(csv([["PO Number", "Vendor", "Item Code", "Description", "Qty", "Ordered", "Received"], ...LOTS.map((d, i) => [`PO-${i}`, "Norden", "G-1", "Work gloves", 2, on(d), on(d + 10)])])).rows;
const sheet = (qty, unit = null, heading = "Count Unit") => importStockSheet(csv([["Item Code", "Description", "On Hand", ...(unit ? [heading] : []), "Counted", "Supplier"], ["G-1", "Work gloves", qty, ...(unit ? [unit] : []), on(-3), "Norden"]])).rows;
const shop = (more = {}) => ({ rows: sales(), bills: billsFile("Case Pack"), pos: orders(), sheet: sheet(60), setup: { business: "Invented Supply" }, files: {}, today: on(0), ...more });

test("a column that says how many are in one is read, whatever it is called, and nothing is asked", () => {
  assert.equal(row(shop({ bills: billsFile(null) })), null, "with no such column nobody can say, and it is asked");
  assert.equal(see(shop({ bills: billsFile(null) })).ask[0]?.id, "unit");
  const known = row(shop());
  assert.ok(known.order_qty > 0 && known.order_qty % 24 === 0, `in whole cases of 24, not ${known.order_qty}`);
  for (const h of ["Pack Size", "Pack", "Case Pack", "Case Qty", "Qty Per", "Pk Qty", "Qty/Case", "Pack Qty", "Inner", "Units/Case", "Case Size"]) {
    const b = see(shop({ bills: billsFile(h) }));
    assert.equal(b.ask.length, 0, h);
    assert.equal(b.suppliers[0].rows[0].order_qty, known.order_qty, h);
    assert.equal(row(shop({ bills: billsFile(h, "24/CS") })).order_qty, known.order_qty, `${h}, as 24/CS`);
  }
});
test("a size a thing comes in is no number of them", () => {
  assert.equal(billsFile("Pack Size", "5 GAL")[0].pack, undefined);
  assert.equal(billsFile("Pack Size", "24 EA")[0].pack, 24);
  assert.equal(billsFile("Pack", "1")[0].pack, undefined);
});
test("a count that says it is by the case is read by the case, whatever its column is called, with nothing left to look at", () => {
  const singles = row(shop({ sheet: sheet(72) }));
  for (const h of ["Count Unit", "U/M", "Unit", "Count UOM"]) {
    const r = row(shop({ sheet: sheet(3, "CS", h) }));
    assert.equal(r.on_hand, 72, h); assert.equal(r.order_qty, singles.order_qty, h); assert.equal(r.check, null, h);
  }
});
test("one bill for two orders and no more is no reason to look at the line", () => {
  // two orders two days apart, each marked in nowhere, and one bill for what both asked for
  const two = (billed) => ({ ...shop(), sheet: sheet(12), pos: [...orders(), ...importPurchaseOrders(csv([["PO Number", "Vendor", "Item Code", "Description", "Qty", "Ordered", "Received"], ["PO-8", "Norden", "G-1", "Work gloves", 1, on(-14), ""], ["PO-9", "Norden", "G-1", "Work gloves", 1, on(-12), ""]])).rows.map((x) => ({ ...x, line: x.line + 500 }))], bills: [...billsFile("Case Pack"), { ...billsFile("Case Pack")[0], line: ++line, bill: "B-9", when: on(-2), qty: billed, cents: 9600 * billed }] });
  const r = row(two(2));
  assert.equal(r.on_order, 0); assert.equal(r.check, null, JSON.stringify(r.check));
  assert.equal(row(two(3)).check?.id, "part", "more than both asked for is still said");
});
