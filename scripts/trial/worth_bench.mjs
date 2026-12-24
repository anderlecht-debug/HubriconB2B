/**
 * A paper test: from only the files a wholesaler already has, can we name which customers don't pay for the work of
 * handling their orders? (docs/build/PROVING.md). Nothing here is on a screen, and no model is asked for anything.
 *
 * The invented world is given something no file shows: what each order truly took. People's time goes on taking and
 * packing an order, on each line, on each box, on a delivery for the customers who get one, on the customer's own fuss,
 * on putting mistakes right and on chasing late money. Those weights are drawn anew for every world, and the method is
 * never told them. It reads the invoice, bill and bank exports through the product's importers and nothing else, but
 * for one answer from the owner: about how much of payroll goes on handling orders, itself often wrong.
 *
 * Every weight below is an assumption [inference]; none is measured at a real wholesaler. So a pass says the sums can
 * be trusted if real shops work roughly like this. It cannot say that they do.
 *
 * Set down before the final worlds were run (2026-12-22):
 *   practice worlds, seeds 1-24, may be used to choose between methods; the final worlds, seeds 501-540, are run once
 *   pass = on the final worlds, at least 90 in 100 of the customers named as losing AND of those named as paying are
 *   named rightly; it names three or more losing customers in at least half the worlds that hold five or more; and
 *   more of its losing names are right than of the same count picked by smallest sales
 *   the hard worlds (customers differ far more, in ways no file shows) are reported beside it and do not decide
 *
 *   node scripts/trial/worth_bench.mjs [--final] [--hard]
 */
import { fileURLToPath } from "node:url";
import { World, dateOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { readStatement } from "../../lib/bank.js";

const YEAR = 365, sum = (l, f) => l.reduce((t, x) => t + f(x), 0), between = (u, a, b) => a + (b - a) * u;

/** A wholesaler and the year behind it, with the truth no file shows. */
export function worldOf(seed, hard = false) {
  const base = COMPANIES.ashgrove ?? Object.values(COMPANIES).find((c) => c.key === "ashgrove");
  const w = new World({ ...base }, { seed }).advanceTo(-1), u = (...k) => w.u("worth", ...k), z = (...k) => w.z("worth", ...k);
  const orders = w.invoices.filter((v) => v.day >= -YEAR && v.day < 0);
  const gross = (v) => sum(v.lines, (l) => l.qty * (l.unit - w.cost(l.code, v.day)));
  // payroll set so the business keeps between -2% and 8% of its sales, as a going concern might
  const sales = sum(orders, (v) => v.cents), all = sum(orders, gross), other = 12 * (w.c.rent + sum(w.c.tools ?? [], (t) => t.monthly_usd)) * 100;
  w.c.payroll = Math.round((all - other - between(u("keeps"), -0.02, 0.08) * sales) / 26 / 100);
  const share = between(u("share"), 0.35, 0.75), pool = share * w.c.payroll * 26 * 100;
  const F = between(u("F"), 10, 30), L = between(u("L"), 2, 6), B = between(u("B"), 0.2, 0.8), D = between(u("D"), 15, 40), trucked = between(u("trucked"), 0.3, 0.6);
  const minutes = (v) => (F + L * v.lines.length + B * sum(v.lines, (l) => l.qty)) * Math.exp((hard ? 0.6 : 0.35) * z("fuss", v.who))
    + (u("truck", v.who) < trucked ? D : 0) + (u("wrong", v.no) < 0.06 ? between(u("fix", v.no), 30, 90) : 0) + (v.paidDay - v.due > 15 ? 12 : 0);
  const total = sum(orders, minutes), truth = new Map();
  for (const v of orders) truth.set(v.who, (truth.get(v.who) ?? 0) + gross(v) - (pool * minutes(v)) / total);
  for (const v of w.credits) if (v.day >= -YEAR && v.day < 0 && truth.has(v.who)) truth.set(v.who, truth.get(v.who) + gross(v));
  // what the owner would say: a round number, often off by ten points and now and then by twenty
  const said = Math.min(0.9, Math.max(0.2, Math.round((share + 0.1 * z("said")) * 10) / 10));
  return { files: w.files(0), truth, share, said };
}

/** Only what the files say: each customer's year, and what was paid in wages. */
export function readFiles(files) {
  const rows = importInvoices(files.invoices).rows, bills = importBills(files.bills).rows.filter((b) => !b.credit).sort((a, b) => (a.when < b.when ? -1 : 1)), bank = readStatement(files.statement).rows;
  const from = dateOf(-YEAR), by = Map.groupBy(bills, (b) => b.code), costAt = (code, d) => { const l = by.get(code); return l ? (l.findLast((b) => b.when <= d) ?? l[0]).unitCents : null; };
  const wages = -sum(bank.filter((r) => r.date >= from && r.cents < 0 && /payroll/i.test(`${r.payee} ${r.description}`)), (r) => r.cents);
  const customers = [...Map.groupBy(rows.filter((r) => r.when >= from), (r) => r.who)].map(([who, l]) => ({
    who, sales: sum(l, (r) => r.cents), gross: sum(l, (r) => r.cents - r.qty * costAt(r.code, r.when)), orders: new Set(l.filter((r) => r.cents > 0).map((r) => r.invoice)).size, lines: l.filter((r) => r.cents > 0).length, boxes: sum(l, (r) => r.qty) }));
  return { customers, wages };
}

/**
 * The names. Each customer's share of the handling is worked out three ways (by orders, by lines, half by orders and
 * half by boxes) at both ends of what the owner's answer could mean. It is named only when every one agrees.
 * margin: how much cheaper or dearer than its share a customer may be to handle before the answer changes.
 */
export function namesOf({ customers, wages }, said, { margin = 1 } = {}) {
  const T = { orders: sum(customers, (c) => c.orders), lines: sum(customers, (c) => c.lines), boxes: sum(customers, (c) => c.boxes) };
  const [lo, hi] = said == null ? [0.3, 0.8] : [Math.max(0.1, said - 0.15), Math.min(1, said + 0.15)];
  const losing = [], paying = [], unsure = [];
  for (const c of customers) {
    if (c.orders < 6) { unsure.push(c); continue; }
    const s = [c.orders / T.orders, c.lines / T.lines, (c.orders / T.orders + c.boxes / T.boxes) / 2];
    const least = wages * lo * Math.min(...s) / margin, most = wages * hi * Math.max(...s) * margin;
    (c.gross < least ? losing : c.gross > most ? paying : unsure).push(c);
  }
  return { losing, paying, unsure };
}

const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : "-");
export function score(seeds, { hard = false, asked = true, margin = 1 } = {}, cache = new Map()) {
  const t = { losing: 0, losingRight: 0, paying: 0, payingRight: 0, unsure: 0, customers: 0, trulyLosing: 0, worlds5: 0, named3: 0, small: 0, smallOrder: 0, worst: 1 };
  for (const seed of seeds) {
    const key = `${seed}|${hard}`; if (!cache.has(key)) { const w = worldOf(seed, hard); cache.set(key, { ...w, files: null, read: readFiles(w.files) }); }
    const w = cache.get(key), n = namesOf(w.read, asked ? w.said : null, { margin }), bad = (c) => w.truth.get(c.who) < 0, right = n.losing.filter(bad).length;
    const able = w.read.customers.filter((c) => c.orders >= 6), first = (f) => [...able].sort((a, b) => f(a) - f(b)).slice(0, n.losing.length).filter(bad).length, truly = able.filter(bad).length;
    t.losing += n.losing.length; t.losingRight += right; t.paying += n.paying.length; t.payingRight += n.paying.filter((c) => !bad(c)).length;
    t.unsure += n.unsure.length; t.customers += w.read.customers.length; t.trulyLosing += truly; t.small += first((c) => c.sales); t.smallOrder += first((c) => c.sales / c.orders);
    if (truly >= 5) { t.worlds5 += 1; if (n.losing.length >= 3) t.named3 += 1; } if (n.losing.length >= 3) t.worst = Math.min(t.worst, right / n.losing.length);
  }
  t.pass = t.losingRight >= 0.9 * t.losing && t.payingRight >= 0.9 * t.paying && t.losing > 0 && t.named3 >= 0.5 * t.worlds5 && t.losingRight > t.small;
  return t;
}
export const say = (t) => `losing named ${t.losing}, right ${pct(t.losingRight, t.losing)} (worst world ${pct(t.worst, 1)}) | paying named ${t.paying}, right ${pct(t.payingRight, t.paying)} | not sure ${pct(t.unsure, t.customers)} | truly losing ${t.trulyLosing}, caught ${pct(t.losingRight, t.trulyLosing)} | names 3+ in ${t.named3} of ${t.worlds5} | picked by smallest sales ${pct(t.small, t.losing)}, by smallest order ${pct(t.smallOrder, t.losing)}`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const seeds = Array.from({ length: 24 }, (_, i) => 1 + i), cache = new Map();
  for (const hard of [false, true]) for (const asked of [true, false]) for (const margin of [1, 1.25, 1.5]) console.log(`${hard ? "hard" : "ordinary"} | ${asked ? "owner asked" : "not asked  "} | margin ${margin} | ${say(score(seeds, { hard, asked, margin }, cache))}`);
}
