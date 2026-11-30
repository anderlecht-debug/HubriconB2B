#!/usr/bin/env node
/**
 * node scripts/fixtures/mcp/make.mjs
 *
 * Writes MADE-UP-shop-year-with-a-raise.csv: an invented A/C shop's year of invoices (Dec 2025 to
 * Nov 2026), seeded so it never changes, for the MCP connector's tests and its graders. It holds what
 * the other made-up files do not: the shop's own tune-up raise, $89 to $99 on Apr 1, 2026, with jobs
 * before and after it; customers on a maintenance rhythm, some of whom stopped; and invoices still
 * unpaid. Every name is "Made-up Customer NN" and every figure is invented: it exists to test the
 * connector, never as a result.
 */
import { writeFileSync } from "node:fs";

let seed = 20261202;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
const day = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const us = (iso) => { const [y, m, d] = iso.split("-"); return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m - 1]} ${d}, ${y}`; };
const START = "2025-12-01", END = "2026-11-30", RAISE = "2026-04-01";
const rows = [];
const add = (n, date, job, cents, balance = 0, status = "Paid") => rows.push({ n, date, job, cents, balance, status });

// tune-ups: about ten a month all year, from many one-time customers; $89 until the raise, $99 after it
let c = 100;
for (let d = START; d <= END; d = day(d, 1)) {
  const month = +d.slice(5, 7);
  const busy = month >= 4 && month <= 9 ? 0.40 : 0.27; // a few more in the warm months
  if (rnd() < busy) add(c++, d, "A/C tune-up", d < RAISE ? 8900 : 9900);
}
// service calls and repairs, one-off customers
for (let k = 0; k < 120; k++) {
  const [job, price] = pick([["Service call", 89], ["Service call", 89], ["Capacitor replacement", 245], ["Refrigerant recharge", 310], ["Drain line clear", 175]]);
  add(c++, day(START, Math.floor(rnd() * 365)), job, price * 100);
}
// 16 maintenance-plan regulars every ~3 months; 01-10 keep coming, 11-16 stopped after a few visits
for (let n = 1; n <= 16; n++) {
  const every = pick([84, 91, 98, 105]);
  let d = day(START, Math.floor(rnd() * 45));
  const stopAfter = n >= 11 ? 3 + (n % 2) : 99;
  for (let k = 0; d <= END && k < stopAfter; k++, d = day(d, every + Math.floor(rnd() * 9) - 4)) add(n, d, "Maintenance plan visit", 16500);
}
rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.n - b.n));
// invoices still unpaid, of different ages and sizes, and one partly paid
const unpaid = [[3, "Awaiting payment"], [7, "Past due"]];
for (const [n, status] of unpaid) {
  const r = [...rows].reverse().find((x) => x.n === n);
  r.balance = r.cents; r.status = status;
}
const repairs = rows.filter((r) => r.job === "Refrigerant recharge" || r.job === "Capacitor replacement");
for (const r of [repairs[3], repairs[9], repairs[14], repairs[repairs.length - 2]]) { r.balance = r.cents; r.status = "Past due"; }
const partly = rows.find((r) => r.job === "Drain line clear" && r.date > "2026-06-01");
partly.balance = 9000; partly.status = "Past due";
// a void and a draft, which never billed anyone
rows.push({ n: 900, date: "2026-03-02", job: "Service call", cents: 8900, balance: 0, status: "Void" });
rows.push({ n: 901, date: "2026-11-28", job: "Refrigerant recharge", cents: 31000, balance: 31000, status: "Draft" });

const name = (n) => `Made-up Customer ${String(n).padStart(2, "0")}`;
const money = (x) => `$${(x / 100).toFixed(2)}`;
const csv = ["Invoice #,Client name,Subject,Issued date,Due date,Total,Balance,Status",
  ...rows.map((r, i) => [3001 + i, name(r.n), r.job, `"${us(r.date)}"`, `"${us(day(r.date, 14))}"`, money(r.cents), money(r.balance), r.status].join(","))];
writeFileSync(new URL("MADE-UP-shop-year-with-a-raise.csv", import.meta.url), `${csv.join("\n")}\n`);
console.log(`wrote ${rows.length} invoices`);
