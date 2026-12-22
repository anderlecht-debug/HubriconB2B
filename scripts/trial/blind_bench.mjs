#!/usr/bin/env node
/**
 * Files whose headings say nothing ("Field A", "Field B"), put to the free column rules (lib/columns.js): how often each
 * of the four columns is filled in right, wrong, or left for the owner. The lines are the invented companies' own
 * (scripts/trial/world.mjs). Each file is a random stretch of them, in one of four orders, with up to eleven other
 * columns beside the ones needed, and in about three files of ten one that matters is missing: the customer, the
 * product or the invoice number. The same files every run.
 *
 *   node scripts/trial/blind_bench.mjs          1,500 files, about 5 seconds
 */
import { emptyBook, readInvoices } from "../../lib/layouts.js";
import { importInvoices } from "../../lib/importer.js";
import { COMPANIES } from "./companies.mjs";
import { World } from "./world.mjs";

const FILES = 1500, NEEDED = ["who", "what", "when", "cents"], EXTRA = ["qty", "unit", "rep", "city", "site", "cat", "custno", "supplier", "due", "note", "driver"];
const usd = (c) => (c / 100).toFixed(2), sum = (s) => [...String(s)].reduce((n, c) => n + c.charCodeAt(0), 0), by = (list, s) => list[sum(s) % list.length];
const DRIVERS = ["Al Page", "Bo Lin", "Cy Hart", "Di Fox", "Ed Roe", "Flo Kay", "Gus Orr", "Hal Poe", "Ivy Lee", "Jo Ash", "Kip Tan", "Lou Wey"];
const HOLD = {
  invoice: (r) => r.invoice, when: (r) => r.when, who: (r) => r.who, what: (r) => r.what, cents: (r) => usd(r.cents), qty: (r) => r.qty, unit: (r) => usd(r.unitCents ?? Math.round(r.cents / (r.qty || 1))),
  rep: (r) => by(["Marlow Reed", "Tess Okafor", "Dana Whitlock"], r.who), city: (r) => by(["Ridgeway", "Port Ellis", "Camden Falls", "Low Springs"], r.who), site: (r) => `${r.who.split(" ")[0]} yard`,
  cat: (r) => by(["Fasteners", "Safety", "Abrasives", "Fluids"], r.what), supplier: (r) => by(["North Mill Works", "Gulf Metal Supply", "Tri State Tool"], r.what), custno: (r) => `C${sum(r.who)}`,
  due: (r) => new Date(Date.parse(r.when) + 30 * 864e5).toISOString().slice(0, 10), note: (r, i) => (i % 9 ? "" : "call first"), driver: (r) => by(DRIVERS, r.invoice),
};
const cell = (v) => (/[",]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));

let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pools = Object.values(COMPANIES).map((c) => { const w = new World(c, { seed: 5 }); w.advanceTo(-1); return importInvoices(w.files(0, "full").invoices).rows; });
const tally = Object.fromEntries(NEEDED.map((k) => [k, { right: 0, wrong: 0, left: 0 }])), wrong = {};

for (let f = 0; f < FILES; f++) {
  const pool = pools[f % pools.length], n = 30 + Math.floor(rnd() * 400), from = Math.floor(rnd() * (pool.length - n)), order = Math.floor(rnd() * 4);
  let rows = pool.slice(from, from + n);
  if (order === 1 || order === 2) { const k = order === 1 ? "who" : "what"; rows.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0)); }
  if (order === 3) rows.reverse();
  const without = rnd(), gone = without < 0.12 ? "who" : without < 0.24 ? "invoice" : without < 0.3 ? "what" : null;
  const cols = ["invoice", ...NEEDED, ...EXTRA.filter(() => rnd() < 0.25)].filter((c) => c !== gone).map((c) => [rnd(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  const text = [cols.map((_, i) => `Field ${String.fromCharCode(65 + i)}`), ...rows.map((r, i) => cols.map((c) => HOLD[c](r, i)))].map((r) => r.map(cell).join(",")).join("\n");
  const picks = readInvoices(text, emptyBook()).pick?.suggest ?? {};
  for (const k of NEEDED) {
    const got = picks[k] ? cols[picks[k].charCodeAt(6) - 65] : null;
    tally[k][!got ? "left" : got === k ? "right" : "wrong"]++;
    if (got && got !== k) { const say = `${k}: filled in ${got}${cols.includes(k) ? "" : ", in a file with none"}`; wrong[say] = (wrong[say] ?? 0) + 1; }
  }
}
console.log(`${FILES} files whose headings say nothing`);
for (const [k, t] of Object.entries(tally)) console.log(`  ${k.padEnd(6)} right ${String(t.right).padStart(5)}   wrong ${String(t.wrong).padStart(4)}   left for the owner ${String(t.left).padStart(5)}`);
for (const [say, n] of Object.entries(wrong)) console.log(`  wrong  ${n}  ${say}`);
