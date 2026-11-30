#!/usr/bin/env node
/**
 * node scripts/fixtures/money/make.mjs
 *
 * Writes MADE-UP-jobber-like-year.csv: an invented service shop's year of invoices (Dec 2025 to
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
