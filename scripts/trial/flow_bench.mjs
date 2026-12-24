/**
 * What lib/flow.js says has waited too long, set beside stalls planted in the invented companies' files
 * (docs/build/PROVING.md). Each company's invoices, and purchase orders made for its bills, are read once a week for 26
 * weeks as they stood that day. With nothing planted, each thing said to be past its usual is a false alarm. Then a known
 * stall is planted, one at a time, and the days until it is said are counted from the day the thing would have been
 * done. Both are done on payments as regular as the world makes them, and on ones as uneven as an office's (uneven).
 *
 *   node scripts/trial/flow_bench.mjs [--seeds 101,202,303]     about 40 seconds; writes .cache/trial/flow_bench.json
 */
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { World, dateOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { ontologyOf } from "../../lib/ontology.js";
import { flowOf } from "../../lib/flow.js";

const here = fileURLToPath(import.meta.url), LAST = 182, START = 28, WEEKS = 16, NEVER = 9999;

/**
 * Every invoice with the day it is paid, and a purchase order behind every bill, each supplier with a lead time of its
 * own. uneven: payments swing twice to three times as much, are entered only on the 1st and the 15th, one customer in
 * fifteen pays on no pattern at all, orders arrive as unevenly, and one paper in fifty is done and never marked.
 */
export function papers(world, uneven = false) {
  const u = (...k) => world.u("flow", ...k), z = (...k) => world.z("flow", ...k), twice = (d) => { while (!/-(01|15)$/.test(dateOf(d))) d += 1; return d; };
  const invoices = world.invoices.map((v) => {
    let lag = v.paidDay - v.day;
    if (uneven) lag = Math.max(1, Math.round(lag * Math.exp((u("wild", v.who) < 0.067 ? 0.8 : 0.35) * z("pay", v.no))));
    return { no: v.no, who: v.who, day: v.day, cents: v.cents, paid: uneven ? (u("unmarked", v.no) < 0.02 ? NEVER : twice(v.day + lag)) : v.day + lag };
  });
  const by = new Map();
  for (const b of world.bills) if (!b.credit) (by.get(b.no) ?? by.set(b.no, []).get(b.no)).push(b);
  const pos = [...by].map(([no, ls]) => {
    const lead = (6 + 24 * u("lead", ls[0].supplier)) * Math.exp((uneven ? 0.4 : 0.15) * z("came", no));
    return { no: no.replace("B-", "PO-"), supplier: ls[0].supplier, day: ls[0].day, came: uneven && u("unmarked", no) < 0.02 ? NEVER : ls[0].day + Math.max(1, Math.round(lead)), lines: ls.map((l) => ({ code: l.code, what: l.what, qty: l.qty })) };
  });
  return { invoices, pos, credits: world.credits.map((v) => ({ no: v.no, who: v.who, day: v.day, cents: v.cents })) };
}
/** The two files as they stood at the end of a day. */
export function asOn(p, d) {
  let line = 1;
  const rows = p.invoices.filter((v) => v.day <= d).map((v) => ({ line: ++line, invoice: v.no, when: dateOf(v.day), who: v.who, what: "Goods", qty: 1, unitCents: v.cents, cents: v.cents, due: dateOf(v.day + 30), ...(v.paid <= d ? { paid: dateOf(v.paid) } : {}) }));
  // what was sent back waits for no payment, so nothing here may ever be said to be stuck
  for (const v of p.credits ?? []) if (v.day <= d) rows.push({ line: ++line, invoice: v.no, when: dateOf(v.day), who: v.who, what: "Goods", qty: -1, unitCents: -v.cents, cents: v.cents });
  line = 1;
  const pos = p.pos.filter((o) => o.day <= d).flatMap((o) => o.lines.map((l) => ({ line: ++line, po: o.no, supplier: o.supplier, what: l.what, code: l.code, qty: l.qty, ordered: dateOf(o.day), received: o.came <= d ? dateOf(o.came) : null })));
  return { rows, pos, bills: [], setup: {} };
}
const look = (p, d) => { const f = flowOf(ontologyOf(asOn(p, d))); return { paid: f.find((s) => s.step === "paid"), arrived: f.find((s) => s.step === "arrived") }; };
/** The things the card names: those past their usual, and the first three of the ones later ones have overtaken. */
const held = (s) => [...(s?.stuck ?? []).flatMap((x) => x.things), ...(s?.skipped ?? []).slice(0, 3)];

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
/** Each stall: what it does to the papers from START on, and what it falls on: the step, the numbers of the papers it holds up, and the day the first would have been done. No numbers: the whole step. */
export const STALLS = {
  "a customer stops paying": (p, pick) => {
    const open = pick([...new Set(p.invoices.filter((v) => v.day < START && v.paid >= START).map((v) => v.who))], "stops");
    const usual = median(p.invoices.filter((v) => v.who === open && v.paid < START).map((v) => v.paid - v.day)) ?? 30;
    const first = Math.min(...p.invoices.filter((v) => v.who === open && v.paid >= START).map((v) => v.day));
    const mine = p.invoices.filter((v) => v.who === open && v.paid >= START);
    for (const v of mine) v.paid = NEVER;
    return { step: "paid", nos: new Set(mine.map((v) => v.no)), owed: Math.max(START, first + usual) };
  },
  "a customer pays twice as late": (p, pick) => {
    const who = pick([...new Set(p.invoices.filter((v) => v.day >= START && v.day < START + 28).map((v) => v.who))], "late");
    const mine = p.invoices.filter((v) => v.who === who && v.day >= START), first = Math.min(...mine.map((v) => v.paid));
    for (const v of mine) v.paid = v.day + 2 * (v.paid - v.day);
    return { step: "paid", nos: new Set(mine.map((v) => v.no)), owed: first };
  },
  "a purchase order never comes": (p, pick) => {
    const o = pick(p.pos.filter((x) => x.day >= START && x.day < START + 14), "lost"), owed = o.came;
    o.came = NEVER;
    return { step: "arrived", nos: new Set([o.no]), owed };
  },
  "a supplier takes twice as long": (p, pick) => {
    const s = pick([...new Set(p.pos.map((o) => o.supplier))], "slow"), mine = p.pos.filter((o) => o.supplier === s && o.day >= START), owed = Math.min(...mine.map((o) => o.came));
    for (const o of mine) o.came = o.day + 2 * (o.came - o.day);
    return { step: "arrived", nos: new Set(mine.map((o) => o.no)), owed };
  },
  "every customer pays a third later": (p) => {
    const owed = Math.min(...p.invoices.filter((v) => v.day >= START).map((v) => v.paid));
    for (const v of p.invoices) if (v.day >= START) v.paid = v.day + Math.round((v.paid - v.day) * 4 / 3);
    return { step: "paid", owed };
  },
};

export function runFlow({ company, seed, uneven = false }) {
  const world = new World(company, { seed }).advanceTo(LAST + 120), clean = papers(world, uneven);
  const never = new Set([...clean.invoices.filter((v) => v.paid === NEVER), ...clean.pos.filter((o) => o.came === NEVER)].map((x) => x.no));
  const said = { paid: new Map(), arrived: new Map() }, waits = { paid: new Set(), arrived: new Set() };
  let looks = 0, slower = 0;
  for (let d = 0; d <= LAST; d += 7) {
    const f = look(clean, d); looks += 1;
    if (f.paid?.slower || f.arrived?.slower) slower += 1;
    for (const step of ["paid", "arrived"]) for (const x of held(f[step])) if (!never.has(x.no) && !said[step].has(x.no)) said[step].set(x.no, d);
    for (const v of clean.invoices) if (v.day <= d && v.paid > d) waits.paid.add(v.no);
    for (const o of clean.pos) if (o.day <= d && o.came > d) waits.arrived.add(o.no);
  }
  const stalls = {};
  for (const [name, plant] of Object.entries(STALLS)) {
    stalls[name] = [];
    for (let n = 0; n < (name.startsWith("every") ? 1 : 3); n++) {
      const p = { invoices: clean.invoices.map((v) => ({ ...v })), pos: clean.pos.map((o) => ({ ...o })), credits: clean.credits };
      const at = plant(p, (xs, k) => xs[Math.floor(world.u("stall", k, n) * xs.length)]);
      let days = null;
      for (let d = START + 7; d <= START + WEEKS * 7 && days == null; d += 7) {
        const s = look(p, d)[at.step];
        if (at.nos ? held(s).some((x) => at.nos.has(x.no)) : s?.slower) days = d - at.owed;
      }
      stalls[name].push(days);
    }
  }
  return { company: company.key, seed, uneven, looks, slower, months: LAST / 28, said: { paid: said.paid.size, arrived: said.arrived.size }, waited: { paid: waits.paid.size, arrived: waits.arrived.size }, stalls };
}

function main() {
  const i = process.argv.indexOf("--seeds"), seeds = (i > 0 ? process.argv[i + 1] : "101,202,303").split(",").map(Number);
  const all = [false, true].flatMap((uneven) => Object.values(COMPANIES).flatMap((company) => seeds.map((seed) => runFlow({ company, seed, uneven }))));
  for (const uneven of [false, true]) {
    const runs = all.filter((r) => r.uneven === uneven), n = (f) => runs.reduce((s, r) => s + f(r), 0), months = n((r) => r.months);
    console.log(`\n${uneven ? "payments and arrivals as uneven as an office's" : "regular payments and arrivals"}`);
    for (const name of Object.keys(STALLS)) {
      const got = runs.flatMap((r) => r.stalls[name]), hit = got.filter((x) => x != null);
      console.log(`  ${name.padEnd(34)} said ${String(hit.length).padStart(2)} of ${got.length} within ${WEEKS} weeks, half within ${median(hit)} days of when it was owed`);
    }
    for (const step of ["paid", "arrived"]) console.log(`  said with no stall planted, ${step.padEnd(8)} ${n((r) => r.said[step])} of ${n((r) => r.waited[step]).toLocaleString("en-US")} (${((100 * n((r) => r.said[step])) / n((r) => r.waited[step])).toFixed(1)}%), ${(n((r) => r.said[step]) / months).toFixed(1)} every 4 weeks`);
    console.log(`  a step called slower with none slowed: ${n((r) => r.slower)} of ${n((r) => r.looks)} weekly looks`);
  }
  const out = path.join(path.dirname(here), "../../.cache/trial");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "flow_bench.json"), JSON.stringify(all, null, 1));
}
if (process.argv[1] === here) main();
