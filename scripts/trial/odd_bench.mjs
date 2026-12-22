/**
 * What lib/odd.js says is worth a look, set beside mistakes planted in the invented companies' files
 * (docs/build/PROVING.md). On six days four weeks apart, each company's own files are read twice: as they are, where
 * every reading is a false alarm, and with known mistakes put into the last 4 weeks, one of each kind on lines picked
 * by the seed, where each is either caught or missed. Both
 * are done on the files as they come, and as an untidy office's would look (office, below).
 *
 *   node scripts/trial/odd_bench.mjs [--seeds 101,202,303]     about 30 seconds; writes .cache/trial/odd_bench.json
 */
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { World, dateOf, dayOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { ontologyOf } from "../../lib/ontology.js";
import { oddOf } from "../../lib/odd.js";

const here = fileURLToPath(import.meta.url);
const priced = (l, unit) => { l.unitCents = Math.max(1, Math.round(unit)); l.cents = Math.round(l.unitCents * l.qty); };
const counted = (l, qty) => { l.qty = Math.max(1, Math.round(qty)); l.cents = Math.round(l.unitCents * l.qty); };
/**
 * The same files as a real office's look, with nothing wrong in them: one customer in twelve always gets 10% off the
 * amount, one line in twenty some whole percent off, bigger orders a lower price, one item in eight priced at part of a
 * cent (the file rounds it), freight at a different price each time, one supplier 30% dearer from two weeks ago, and one
 * customer in ten on a standing order that sometimes comes early.
 */
export function office(world, d, { rows, bills }) {
  const u = (...k) => world.u("office", ...k), out = [], mid = new Map(), standing = new Map();
  const dear = [...new Set(bills.map((b) => b.supplier))].sort()[Math.floor(u("dear") * new Set(bills.map((b) => b.supplier)).size)];
  let line = 500000;
  for (const l of rows) {
    const day = dayOf(l.when);
    if (u("standing", l.who) < 0.1) {
      // the first order again, each week, one in ten of them four days early
      const s = standing.get(l.who) ?? standing.set(l.who, { from: day, invoice: l.invoice, lines: [] }).get(l.who);
      if (l.invoice === s.invoice) s.lines.push(l);
      continue;
    }
    const r = { ...l }, k = `${l.who}|${l.code}`, m = mid.get(k) ?? mid.set(k, l.qty).get(k);
    if (l.qty >= m * 1.6) r.unitCents = Math.round(l.unitCents * 0.75);
    r.cents = r.unitCents * r.qty;
    if (u("cent", l.code) < 0.125) { r.cents = Math.round(((r.unitCents + 0.4) / 100) * r.qty * 100); r.qty *= 100; r.unitCents = Math.max(1, Math.round(r.unitCents / 100)); }
    if (u("tenth", l.who) < 0.083) r.cents = Math.round(r.cents * 0.9);
    else if (u("off", l.line) < 0.05) r.cents = Math.round(r.cents * (1 - Math.ceil(u("pct", l.line) * 25) / 100));
    out.push(r);
    if (u("freight", l.line) < 0.05) { const c = Math.round(2000 + 30000 * u("cost", l.line)); out.push({ ...l, line: ++line, code: "FRT", what: "Freight", qty: 1, unitCents: c, cents: c }); }
  }
  for (const [who, s] of standing) for (let day = s.from, n = 0; day < d; n++) {
    for (const l of s.lines) out.push({ ...l, who, line: ++line, invoice: `S${who}${n}`, when: dateOf(day), due: undefined, paid: undefined });
    day += u("early", who, n) < 0.1 ? 3 : 7;
  }
  return { rows: out, bills: bills.map((b) => (b.supplier === dear && dayOf(b.when) >= d - 14 ? { ...b, unitCents: Math.round(b.unitCents * 1.3), cents: Math.round(b.unitCents * 1.3) * b.qty } : b)) };
}

/** Each mistake: the file it is in, and what it does to a line. Those a person makes typing, or a system in an export. */
export const SLIPS = {
  "price, decimal left": ["rows", (l) => priced(l, l.unitCents / 10)],
  "price, decimal right": ["rows", (l) => priced(l, l.unitCents * 10)],
  "price, first digit wrong": ["rows", (l) => { const s = String(l.unitCents); priced(l, Number(`${(+s[0] % 9) + 1}${s.slice(1)}`)); }],
  "quantity, a zero more": ["rows", (l) => counted(l, l.qty * 10)],
  "amount, two digits swapped": ["rows", (l) => { const s = String(l.cents); l.cents = Number(s[1] + s[0] + s.slice(2)) || l.cents * 10; if (String(l.cents) === s) l.cents *= 10; }],
  "invoiced twice": ["rows", "twice"],
  "cost, decimal right": ["bills", (l) => priced(l, l.unitCents * 10)],
  "cost, first digit wrong": ["bills", (l) => { const s = String(l.unitCents); priced(l, Number(`${(+s[0] % 9) + 1}${s.slice(1)}`)); }],
  "bill quantity, a zero more": ["bills", (l) => counted(l, l.qty * 10)],
  "billed twice": ["bills", "twice"],
};

export function runOdd({ company, seed, messy = false, days = [0, 28, 56, 84, 112, 140] }) {
  const world = new World(company, { seed }), slips = Object.fromEntries(Object.keys(SLIPS).map((k) => [k, { planted: 0, caught: 0 }]));
  let alarms = 0, lines = 0;
  const alarmsBy = {};
  for (const d of days) {
    world.advanceTo(d - 1);
    const f = world.files(d, "full"), tidy = { rows: importInvoices(f.invoices).rows, bills: importBills(f.bills).rows };
    const { rows, bills } = messy ? office(world, d, tidy) : tidy;
    const read = (r, b) => oddOf(ontologyOf({ rows: r, bills: b, setup: {} }));
    const clean = read(rows, bills);
    alarms += clean.length;
    for (const r of clean) alarmsBy[r.what] = (alarmsBy[r.what] ?? 0) + 1;
    const recent = { rows: rows.filter((l) => dayOf(l.when) >= d - 28 && l.qty > 0), bills: bills.filter((l) => dayOf(l.when) >= d - 28 && !l.credit) };
    lines += recent.rows.length + recent.bills.length;
    // three of each kind on a day, each in a copy of its own so one never hides another
    const names = Object.keys(SLIPS);
    for (let round = 0; round < 3; round++) {
      const copy = { rows: rows.map((l) => ({ ...l })), bills: bills.map((l) => ({ ...l })) }, planted = new Map(), used = new Set();
      names.forEach((name, i) => {
        const [file, slip] = SLIPS[name], pool = recent[file];
        let at = Math.floor(world.u("slip", d, round, i) * pool.length);
        while (used.has(`${file}${pool[at].line}`)) at = (at + 1) % pool.length;
        const src = pool[at], thing = file === "rows" ? "order_line" : "supplier_bill";
        const slipOf = (l) => l.when === src.when && (file === "rows" ? l.invoice === src.invoice : l.supplier === src.supplier);
        if (slip === "twice") {
          // the whole paper again, the same day or up to 6 days on, under a number of its own (one bill in three keeps its number)
          const when = new Date(Date.parse(src.when) + Math.floor(world.u("later", d, round, i) * 7) * 86400000).toISOString().slice(0, 10);
          for (const l of pool.filter(slipOf)) { used.add(`${file}${l.line}`); const again = { ...l, line: 900000 + copy[file].length, when, ...(l.invoice ? { invoice: `${l.invoice}9` } : {}), ...(l.bill && round ? { bill: `${l.bill}9` } : {}) }; copy[file].push(again); planted.set(`${thing} line ${again.line}`, name); }
        } else { used.add(`${file}${src.line}`); slip(copy[file].find((l) => l.line === src.line)); planted.set(`${thing} line ${src.line}`, name); }
        slips[name].planted += 1;
      });
      const found = new Set(read(copy.rows, copy.bills).map((r) => planted.get(`${r.thing} ${r.key}`)).filter(Boolean));
      for (const name of found) slips[name].caught += 1;
    }
  }
  return { company: company.key, seed, messy, months: days.length, lines, alarms, alarmsBy, slips };
}

function main() {
  const i = process.argv.indexOf("--seeds"), seeds = (i > 0 ? process.argv[i + 1] : "101,202,303").split(",").map(Number);
  const all = [false, true].flatMap((messy) => Object.values(COMPANIES).flatMap((company) => seeds.map((seed) => runOdd({ company, seed, messy }))));
  for (const messy of [false, true]) {
    const runs = all.filter((r) => r.messy === messy), n = (k) => runs.reduce((s, r) => s + r[k], 0), by = {};
    console.log(`\n${messy ? "an untidy office's files" : "tidy files"}`);
    for (const name of Object.keys(SLIPS)) {
      const p = runs.reduce((s, r) => s + r.slips[name].planted, 0), c = runs.reduce((s, r) => s + r.slips[name].caught, 0);
      console.log(`  ${name.padEnd(28)} caught ${String(c).padStart(3)} of ${p} (${Math.round((c / p) * 100)}%)`);
    }
    for (const r of runs) for (const [k, v] of Object.entries(r.alarmsBy)) by[k] = (by[k] ?? 0) + v;
    console.log(`  raised with no mistake there: ${n("alarms")} in ${n("months")} 4-week stretches, on ${n("lines").toLocaleString("en-US")} lines (${(n("alarms") / n("months")).toFixed(1)} every 4 weeks) ${JSON.stringify(by)}`);
  }
  const out = path.join(path.dirname(here), "../../.cache/trial");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "odd_bench.json"), JSON.stringify(all, null, 1));
}
if (process.argv[1] === here) main();
