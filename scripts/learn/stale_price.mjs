// The Stale Price's figures (/learn/stale-price), worked on Henderson Supply's invented invoice lines and
// supplier bills (scripts/fixtures/henderson/, made up and labelled so) by the code Hubris itself runs:
// the importer (lib/importer.js), the two rules for a price left behind (lib/firstrun.js against the other
// accounts, lib/defense.js against cost, both in lib/rules.js), the ranking and the house rules the agent
// applies (lib/agent.js, lib/house_rules.js). It is the same path the connector's stale_prices reading takes
// (lib/mcp/readings.js: findAll). Writes data/learn-stale-price.json; scripts/build-pages.mjs prints the course
// from it, and scripts/learn/stale-price.test.mjs fails a stale page.
//
// Each account's figure by product is laid out here for the lessons, and is held to Hubris twice: each
// product alone, run through Hubris's own rule, gives the same month, and the products together give the
// account's own find to the dollar. When they disagree, this throws rather than print a figure Hubris
// would not.
//
//   node scripts/learn/stale_price.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { importInvoices, importBills } from "../../lib/importer.js";
import { firstRun } from "../../lib/firstrun.js";
import { defense, costsFrom } from "../../lib/defense.js";
import { findAll, moveOf, topAccounts } from "../../lib/agent.js";
import { allows } from "../../lib/house_rules.js";
import { RULES, WORTH } from "../../lib/rules.js";

const root = new URL("../../", import.meta.url);
const DIR = "scripts/fixtures/henderson/";
const INVOICES = `${DIR}MADE-UP-henderson-invoice-lines.csv`, BILLS = `${DIR}MADE-UP-henderson-supplier-bills.csv`, SETUP = `${DIR}MADE-UP-henderson-setup.json`;
const read = (p) => readFileSync(new URL(p, root), "utf8");
const rows = importInvoices(read(INVOICES)).rows;
const bills = importBills(read(BILLS)).rows;
const setup = JSON.parse(read(SETUP));
const end = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
const first = rows.reduce((m, r) => (!m || r.when < m ? r.when : m), "");

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const age = (iso) => dayNo(end) - dayNo(iso);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const floorTo = (c, step) => Math.floor(c / step) * step;
// Hubris's own constants for both rules that lib/rules.js does not name: "now" is the last 90 days, the
// others' price a year ago is read from lines a year old or more, and an account counts from $25 a month
const WINDOW = 90, YEAR = 365, MIN_MONTH_CENTS = 2500;
const T = RULES.STALE_PRICE, C = RULES.STALE_PRICE_COST;
const cost = costsFrom(bills);
const files = { invoices: "invoices.csv", bills: "bills.csv" };

// --- what Hubris finds: the agent's path (lib/agent.js findAll, which reads prices against cost once it has the bills),
// and each rule on its own: against the other accounts (the first look at an invoice file) and against cost
const { finds } = findAll({ rows, bills, setup, files }, end);
const stale = finds.filter((f) => f.kind === "stale_price");
const byOthers = firstRun(rows, { file: files.invoices, asOf: end }).finds.filter((f) => f.kind === "stale_price");
const byCost = defense({ rows, bills, setup, asOf: end, file: files.invoices, billsFile: files.bills }).finds.filter((f) => f.kind === "stale_price");
const top = topAccounts(rows, end);
const house = setup.house_rules;

/** One account and product as the lessons lay it out: its price, since when, the cost then and now, the others. */
function pair(who, code) {
  const rs = rows.filter((r) => r.who === who && r.code === code && r.qty && r.unitCents != null);
  const all = rows.filter((r) => r.code === code && r.qty && r.unitCents != null);
  const lastChange = rs.reduce((d, r, i) => (i && r.unitCents !== rs[i - 1].unitCents ? r.when : d), rs[0].when);
  const now = rs.filter((r) => age(r.when) < WINDOW);
  const then = rs.filter((r) => age(r.when) >= T.months * 30).at(-1) ?? null;
  const othersNow = median(all.filter((r) => r.who !== who && age(r.when) < WINDOW).map((r) => r.unitCents));
  const othersThen = median(all.filter((r) => r.who !== who && age(r.when) >= YEAR).map((r) => r.unitCents));
  const costThen = cost(code, lastChange), costNow = cost(code, end);
  const price = rs.at(-1).unitCents;
  const qty = now.reduce((s, r) => s + r.qty, 0);
  const behindCost = age(lastChange) >= C.months * 30.4 && costThen && costNow >= costThen * (1 + C.costRose);
  const unchanged = then && now.length && now.every((r) => r.unitCents === then.unitCents);
  const behindOthers = Boolean(unchanged && othersNow && othersThen && othersNow >= othersThen * (1 + T.othersRose) && othersNow > now[0].unitCents);
  // the 90 days' shortfall on this product, as each rule counts it (cents, over the window)
  const gapCost = behindCost ? now.reduce((s, r) => s + Math.round(r.unitCents * (costNow / costThen - 1)) * r.qty, 0) : 0;
  const gapOthers = behindOthers ? now.reduce((s, r) => s + (othersNow - r.unitCents) * r.qty, 0) : 0;
  // Held to Hubris: this product alone, through each rule, gives the same year to the dollar
  const alone = (fs) => fs.find((f) => f.kind === "stale_price" && f.who === who) ?? null;
  const hc = alone(defense({ rows: rs, bills, asOf: end }).finds), ho = alone(firstRun(all, { asOf: end }).finds);
  const yearOf = (g) => (g / 3 >= MIN_MONTH_CENTS ? floorTo((g / 3) * 12, 100) : null);
  if ((hc?.worth.high ?? null) !== yearOf(gapCost) || (ho?.worth.high ?? null) !== yearOf(gapOthers)) {
    throw new Error(`${who}, ${code}: the course's reading (${yearOf(gapCost)}, ${yearOf(gapOthers)}) is not Hubris's (${hc?.worth.high ?? null}, ${ho?.worth.high ?? null})`);
  }
  return {
    code, what: rs[0].what, price_cents: price, since: lastChange, days_at_price: age(lastChange),
    cost_then_cents: costThen, cost_now_cents: costNow, others_now_cents: othersNow, others_then_cents: othersThen,
    qty_90: qty, sales_90_cents: now.reduce((s, r) => s + r.cents, 0), margin_90_cents: now.reduce((s, r) => s + (r.unitCents - costNow) * r.qty, 0),
    behind_cost: Boolean(behindCost), behind_others: behindOthers, gap_cost_cents: gapCost, gap_others_cents: gapOthers,
  };
}

/** One account: its products, each rule's month and year, the find Hubris keeps, and what its house rules say. */
function account(who) {
  const codes = [...new Set(rows.filter((r) => r.who === who && r.code).map((r) => r.code))];
  const products = codes.map((c) => pair(who, c));
  const sum = (k) => products.reduce((s, p) => s + p[k], 0);
  const reading = (gap, f) => {
    const month = gap / 3;
    const mine = month >= MIN_MONTH_CENTS ? { low: floorTo(month * 12 * WORTH.stale_price.low, 100), high: floorTo(month * 12 * WORTH.stale_price.high, 100) } : null;
    if (JSON.stringify(mine) !== JSON.stringify(f ? f.worth : null)) throw new Error(`${who}: its products add to ${JSON.stringify(mine)}, Hubris says ${JSON.stringify(f?.worth ?? null)}`);
    return f ? { month_cents: Math.round(month), low_cents: f.worth.low, high_cents: f.worth.high, rule: f.rule, detail: f.detail, move: f.move } : null;
  };
  const f = stale.find((x) => x.who === who) ?? null;
  const fc = byCost.find((x) => x.who === who) ?? null;
  const ok = f ? allows(moveOf(f), { rules: house, topAccounts: top }) : null;
  const yearRows = rows.filter((r) => r.who === who && age(r.when) < YEAR);
  return {
    name: who,
    rank: top.indexOf(who) + 1,
    year_cents: yearRows.reduce((s, r) => s + r.cents, 0),
    products,
    by_others: reading(sum("gap_others_cents"), byOthers.find((x) => x.who === who) ?? null),
    by_cost: reading(sum("gap_cost_cents"), fc),
    raise_pct: fc?.raisePct ?? null,
    // the find the agent keeps for the account (lib/agent.js findAll and rank), and what its house rules say of the move
    find: f && { rule: f.rule, low_cents: f.worth.low, high_cents: f.worth.high, assumption: f.assumption, move: f.move, detail: f.detail },
    house: ok && { go: ok.go, needs_yes: ok.needsYes, why: ok.why },
    // the last 90 days, at today's cost: what it earns on its old prices, and what the rise adds
    sales_90_cents: sum("sales_90_cents"), margin_90_cents: sum("margin_90_cents"), gain_90_cents: sum("gap_cost_cents"),
  };
}

const names = stale.map((f) => f.who);
const accounts = names.map(account);
const healthy = account("Joe's Diner");
if (names.length !== 3 || accounts.some((a) => !a.by_cost || !a.by_others || a.find.rule !== "STALE_PRICE_COST") || healthy.find || healthy.by_cost || healthy.by_others) {
  throw new Error("the example no longer shows what the lessons teach: three accounts behind both their cost and the other accounts, Joe's Diner kept up");
}

// --- the day the costs rose on the bills, and the day the other accounts' prices followed
const firstBill = (code, cents) => bills.filter((b) => b.code === code && b.unitCents === cents && !b.credit).map((b) => b.when).sort()[0];
const pecan = accounts.find((a) => a.name === "Pecan Street Kitchen"), cedar = accounts.find((a) => a.name === "Cedar Creek Café");
if (!pecan || !cedar) throw new Error("the lessons follow Pecan Street Kitchen's flour and Cedar Creek Café's fryer oil");
const flour = pecan.products.find((p) => p.code === "FLR50"), oil = cedar.products.find((p) => p.code === "FRY35");
if (!flour?.behind_others || !oil?.behind_cost) throw new Error("Pecan Street's flour and Cedar Creek's oil no longer show the two rules");

/** A product's price lines over time, as steps: the median other accounts paid each day it changed. */
function othersSteps(code, who) {
  const days = new Map();
  for (const r of rows) if (r.code === code && r.who !== who && r.qty && r.unitCents != null) days.set(r.when, [...(days.get(r.when) ?? []), r.unitCents]);
  const steps = [];
  for (const d of [...days.keys()].sort()) {
    const c = median(days.get(d));
    if (!steps.length || steps.at(-1).cents !== c) steps.push({ from: d, cents: c });
  }
  return steps;
}
/** The cost on the bills as steps, each day it changed. */
function costSteps(code) {
  const steps = [];
  for (const b of bills.filter((x) => x.code === code && !x.credit && x.unitCents != null)) if (!steps.length || steps.at(-1).cents !== b.unitCents) steps.push({ from: b.when, cents: b.unitCents });
  return steps;
}
const flourOthers = othersSteps("FLR50", pecan.name);
const oilCost = costSteps("FRY35");
if (flourOthers.length !== 2 || oilCost.length !== 3) throw new Error("the other accounts' flour price no longer moved once, or the fryer oil's cost no longer rose twice");
// the price that keeps Cedar Creek's markup on the oil as its cost rose: its price moved by the share the cost
// rose, rounded to the cent as the cost rule rounds each line (lib/defense.js)
const oilKeep = oilCost.map((c) => ({ from: c.from, cents: oil.price_cents + Math.round(oil.price_cents * (c.cents / oil.cost_then_cents - 1)) }));
const othersDay = flourOthers.find((s) => s.cents === flour.others_now_cents)?.from;
const costDay = oilCost[1].from;

const sumOf = (f) => accounts.reduce((s, a) => s + f(a), 0);
const out = {
  about: "Worked on Henderson Supply's invented invoice lines and supplier bills (scripts/fixtures/henderson/), an invented example, by Hubris's own rules: lib/firstrun.js, lib/defense.js, lib/rules.js, lib/agent.js, lib/house_rules.js.",
  generated_by: "scripts/learn/stale_price.mjs",
  file: { invoices: INVOICES.split("/").at(-1), bills: BILLS.split("/").at(-1), lines: rows.length, bill_lines: bills.length, first, last: end, accounts: new Set(rows.map((r) => r.who)).size },
  rules: {
    months: T.months, others_rose: T.othersRose, cost_rose: C.costRose,
    window_days: WINDOW, year_days: YEAR, min_month_cents: MIN_MONTH_CENTS,
    worth: [WORTH.stale_price.low, WORTH.stale_price.high],
    house_raise_pct: house.max_raise_without_asking_pct, house_top: house.top_accounts_heads_up,
  },
  rise: { cost_day: costDay, others_day: othersDay, cost_pct: accounts[0].raise_pct },
  accounts, healthy,
  // the three together: a month behind cost (the 90 days' shortfall over three), and the finds' ranges added up
  total: { cost_month_cents: Math.round(sumOf((a) => a.gain_90_cents) / 3), low_cents: sumOf((a) => a.find.low_cents), high_cents: sumOf((a) => a.find.high_cents) },
  flour: { account: pecan.name, ...flour, others: flourOthers },
  oil: { account: cedar.name, ...oil, cost: oilCost, keep: oilKeep },
  // what the worksheet's example rows are: every invoice line of the products these accounts buy, and their bills
  example: { accounts: [...names, healthy.name], codes: [...new Set(accounts.flatMap((a) => a.products.map((p) => p.code)))].sort() },
};

/** The figures, worked out afresh on import: scripts/learn/stale-price.test.mjs holds the data file to them. */
export const figures = out;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL("data/learn-stale-price.json", root), JSON.stringify(out, null, 1) + "\n");
  console.log(`${out.file.lines} lines, ${out.file.bill_lines} bill lines, ${out.file.accounts} accounts to ${end}; costs rose ${out.rise.cost_pct}% on ${costDay}, the others' prices followed on ${othersDay}`);
  for (const a of accounts) console.log(`${a.name} (#${a.rank}): ${a.products.length} products, $${(a.by_others.month_cents / 100).toFixed(2)} a month against the others, $${(a.by_cost.month_cents / 100).toFixed(2)} against cost; worth $${a.find.low_cents / 100}–$${a.find.high_cents / 100}; ${a.house.why}`);
  console.log(`flour ${flour.price_cents} vs ${flour.others_now_cents}; oil ${oil.price_cents}, cost ${oilCost.map((s) => s.cents).join(" → ")}`);
}
