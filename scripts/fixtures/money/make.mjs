#!/usr/bin/env node
/**
 * node scripts/fixtures/money/make.mjs
 *
 * Writes MADE-UP-jobber-like-year.csv (and MADE-UP-shop-quotes.csv, below): an invented service shop's year of invoices (Dec 2025 to
 * Nov 2026), seeded so it never changes. Some customers come back on a rhythm (quarterly upkeep);
 * some of those stopped; a few invoices are still unpaid. Every name is "Made-up Customer NN" and
 * every figure is invented: it exists to test lib/money.js and to draw the example page, never as a
 * result.
 */
import { writeFileSync } from "node:fs";

let seed = 20261201;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
const day = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const us = (iso) => { const [y, m, d] = iso.split("-"); return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m - 1]} ${d}, ${y}`; };
const JOBS = [["Maintenance visit", 149], ["Service call", 89], ["Capacitor replacement", 245], ["Drain line clear", 175], ["Refrigerant recharge", 310], ["Thermostat install", 220]];
const START = "2025-12-01", END = "2026-11-30";
const rows = [];
const add = (n, date, job, cents, balance = 0, status = "Paid") => rows.push({ n, date, job, cents, balance, status });

// 14 regulars on a maintenance rhythm; numbers 01-09 keep coming, 10-14 stopped after a few visits
for (let c = 1; c <= 14; c++) {
  const every = pick([84, 91, 98, 112, 120]);
  let d = day(START, Math.floor(rnd() * 40));
  const stopAfter = c >= 10 ? 3 + (c % 2) : 99;
  for (let k = 0; d <= END && k < stopAfter; k++, d = day(d, every + Math.floor(rnd() * 9) - 4)) add(c, d, "Maintenance visit", 14900);
}
// 40 one-off customers
for (let c = 15; c <= 54; c++) {
  const [job, price] = pick(JOBS.slice(1));
  add(c, day(START, Math.floor(rnd() * 360)), job, price * 100);
}
rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.n - b.n));
// six invoices still unpaid, of different ages and sizes
const owe = [[16, 31000, "Past due"], [22, 24500, "Past due"], [31, 17500, "Awaiting payment"], [37, 31000, "Awaiting payment"], [44, 8900, "Awaiting payment"], [3, 14900, "Awaiting payment"]];
for (const [n, , status] of owe) {
  const r = [...rows].reverse().find((x) => x.n === n);
  r.balance = r.cents; r.status = status;
}
// one partly paid
const part = rows.find((x) => x.n === 27);
part.balance = 12000; part.status = "Past due";
// a void and a draft, which never billed anyone
rows.push({ n: 55, date: "2026-03-02", job: "Service call", cents: 8900, balance: 0, status: "Void" });
rows.push({ n: 56, date: "2026-11-28", job: "Thermostat install", cents: 22000, balance: 22000, status: "Draft" });

const name = (n) => `Made-up Customer ${String(n).padStart(2, "0")}`;
const money = (c) => `$${(c / 100).toFixed(2)}`;
const csv = ["Invoice #,Client name,Subject,Issued date,Due date,Total,Balance,Status",
  ...rows.map((r, i) => [2001 + i, name(r.n), r.job, `"${us(r.date)}"`, `"${us(day(r.date, 14))}"`, money(r.cents), money(r.balance), r.status].join(","))];
writeFileSync(new URL("MADE-UP-jobber-like-year.csv", import.meta.url), `${csv.join("\n")}\n`);
// the same file, served, for the example on /money (scripts/ is not served: .vercelignore)
writeFileSync(new URL("../../../assets/examples/MADE-UP-shop-invoices.csv", import.meta.url), `${csv.join("\n")}\n`);
console.log(`wrote ${rows.length} invoices`);

// MADE-UP-shop-quotes.csv: the same invented shop's quotes for new systems, as an estimates export
// lists them (no balance, no due date). Seven still open, one of them two options a day apart; one
// approved, one turned into a job, one declined, one archived, one draft; one over a year old. Every
// name and figure is invented, to test the quotes list and draw the example, never as a result.
const quotes = [
  ["2025-11-10", 61, "New 3-ton system", 7400, "Awaiting response"],
  ["2026-03-18", 62, "New 4-ton heat pump", 11800, "Expired"],
  ["2026-05-06", 63, "Condenser replacement", 4600, "Awaiting response"],
  ["2026-06-22", 64, "New 3-ton system, good", 6900, "Sent"],
  ["2026-06-23", 64, "New 3-ton system, best", 9800, "Sent"],
  ["2026-07-09", 65, "New 2.5-ton system", 6200, "Approved"],
  ["2026-07-15", 66, "New 5-ton system", 12400, "Changes requested"],
  ["2026-08-02", 67, "Furnace and coil", 5800, "Converted"],
  ["2026-08-19", 68, "New 3-ton system", 7600, "Awaiting response"],
  ["2026-09-04", 69, "Ductwork and new system", 9300, "Declined"],
  ["2026-09-30", 70, "New 4-ton system", 8900, "Sent"],
  ["2026-10-14", 71, "Mini-split, two zones", 5400, "Archived"],
  ["2026-11-20", 72, "New 3-ton system", 7200, "Draft"],
];
const quoteCsv = ["Quote #,Client name,Title,Created date,Total,Status",
  ...quotes.map(([date, n, job, usd, status], i) => [501 + i, name(n), `"${job}"`, `"${us(date)}"`, money(usd * 100), status].join(","))];
writeFileSync(new URL("MADE-UP-shop-quotes.csv", import.meta.url), `${quoteCsv.join("\n")}\n`);
writeFileSync(new URL("../../../assets/examples/MADE-UP-shop-quotes.csv", import.meta.url), `${quoteCsv.join("\n")}\n`);
console.log(`wrote ${quotes.length} quotes`);
