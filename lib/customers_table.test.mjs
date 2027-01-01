// lib/customers_table.js: the table of customers on Your business. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { customersTable } from "./customers_table.js";

test("the heading says whose count it is: a customer with only a credit is on the map and has placed no order", () => {
  const html = customersTable({ accounts: [{ name: "Alder Porch", last: "2026-05-04", yearCents: 12000 }, { name: "Birch Cafe", last: "2026-05-09", yearCents: 9000 }] });
  assert.match(html, />Customers who have ordered · 2</); assert.doesNotMatch(html, />Customers · /);
});
