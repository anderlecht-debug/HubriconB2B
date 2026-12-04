// The Small Drop's figures (/learn/small-drop), worked on Henderson Supply's invented invoice lines,
// supplier bills and setup (scripts/fixtures/henderson/, made up and labelled so) by the code Hubris itself
// runs: the importer (lib/importer.js), the small-drop rule (lib/defense.js, its numbers in lib/rules.js),
// the ranking and the house rules the agent applies (lib/agent.js, lib/house_rules.js), and the measure a
// call is judged by (lib/agent.js measure). It is the same path the agent takes on a file with bills and a
// setup (lib/agent.js findAll). Writes data/learn-small-drop.json; scripts/build-pages.mjs prints the course
// from it, and scripts/learn/small-drop.test.mjs fails a stale page.
//
// Each account's last six deliveries are laid out here for the lessons, line by line, and held to Hubris:
// the course's margins, delivery cost, deliveries a year and range must give the account's own find to the
// dollar, and every account the course reads as short in fewer than three of six must have no find. When
// they disagree, this throws rather than print a figure Hubris would not.
//
//   node scripts/learn/small_drop.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { importInvoices, importBills } from "../../lib/importer.js";
import { ordersOf } from "../../lib/firstrun.js";
import { defense, costsFrom } from "../../lib/defense.js";
import { findAll, moveOf, topAccounts, measure, MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../../lib/agent.js";
import { allows } from "../../lib/house_rules.js";
import { callFromFind, grade } from "../../lib/calls.js";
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
const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const floorTo = (c, step) => Math.floor(c / step) * step;
const D = RULES.SMALL_DROP;
const cost = costsFrom(bills);
const files = { invoices: "invoices.csv", bills: "bills.csv" };
const perMinute = setup.delivery.cost_per_drive_minute_usd;
const legs = setup.delivery.round_trip ? 2 : 1;
const house = setup.house_rules;

// --- what Hubris finds: the agent's path, and the rule on its own
const { finds } = findAll({ rows, bills, setup, files }, end);
const drops = finds.filter((f) => f.kind === "small_drop");
const byRule = defense({ rows, bills, setup, asOf: end, file: files.invoices, billsFile: files.bills }).finds;
const costly = byRule.filter((f) => f.kind === "cost_to_serve");
const top = topAccounts(rows, end);
const orders = ordersOf(rows);

/** One delivery as the lessons lay it out: its lines, each at the day's cost, and what the drop earned. */
function delivery(o) {
  // the lines of one delivery: the same account and day, as lib/defense.js reads an order without invoice numbers
  const lines = rows.filter((r) => r.who === o.who && r.when === o.when).map((r) => {
    const c = r.qty && r.unitCents != null ? cost(r.code, r.when) : null;
    return { code: r.code ?? null, what: r.what, qty: r.qty ?? null, price_cents: r.unitCents ?? null, cost_cents: c, margin_cents: c != null ? r.qty * (r.unitCents - c) : 0 };
  });
  return { when: o.when, sales_cents: o.cents, margin_cents: lines.reduce((s, l) => s + l.margin_cents, 0), lines };
}

/** One account: what a drive to it costs, its last six deliveries against that, the find Hubris keeps, and what its house rules say. */
function account(who) {
  const a = setup.accounts.find((x) => x.name === who);
  const os = orders.get(who);
  if (!a?.drive_minutes || !os) throw new Error(`the example has no account ${who} with a drive time and orders`);
  const deliveryCents = Math.round(a.drive_minutes * legs * perMinute * 100);
  const last6 = os.slice(-D.of).map(delivery);
  const short = last6.filter((x) => x.margin_cents < deliveryCents);
  const gapDays = median(os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when)));
  const perYear = 365 / Math.max(1, gapDays);
  const shortfall = short.length ? short.reduce((s, x) => s + (deliveryCents - x.margin_cents), 0) / short.length : 0;
  const mine = short.length >= D.under ? { low: floorTo(shortfall * perYear * (short.length / D.of) * WORTH.small_drop.low, 100), high: floorTo(shortfall * perYear * (short.length / D.of) * WORTH.small_drop.high, 100) } : null;
  const f = drops.find((x) => x.who === who) ?? null;
  if (JSON.stringify(mine) !== JSON.stringify(f ? f.worth : null)) throw new Error(`${who}: the course reads ${JSON.stringify(mine)}, Hubris says ${JSON.stringify(f?.worth ?? null)}`);
  const ok = f ? allows(moveOf(f), { rules: house, topAccounts: top }) : null;
  // the last year of deliveries, every one at its own day's cost: what they earned against what the drives cost
  const year = os.filter((o) => dayNo(end) - dayNo(o.when) < 365).map(delivery);
  const sales6 = last6.reduce((s, x) => s + x.sales_cents, 0), margin6 = last6.reduce((s, x) => s + x.margin_cents, 0);
  return {
    name: who, kind: a.kind, rank: top.indexOf(who) + 1,
    drive_minutes: a.drive_minutes, delivery_cents: deliveryCents,
    orders: os.length, first_order: os[0].when, gap_days: gapDays, per_year: perYear,
    last6, short: short.length, shortfall_cents: shortfall, median_margin_cents: median(last6.map((x) => x.margin_cents)),
    min_margin_cents: Math.min(...last6.map((x) => x.margin_cents)),
    // the share of a delivery's sales it keeps as margin, over its last six: what any order to it earns on a dollar
    margin_share: sales6 ? margin6 / sales6 : 0,
    year: { deliveries: year.length, sales_cents: year.reduce((s, x) => s + x.sales_cents, 0), margin_cents: year.reduce((s, x) => s + x.margin_cents, 0), drive_cents: year.length * deliveryCents },
    find: f && { rule: f.rule, low_cents: f.worth.low, high_cents: f.worth.high, assumption: f.assumption, move: f.move, detail: f.detail, says: f.says },
    house: ok && { go: ok.go, needs_yes: ok.needsYes, why: ok.why },
  };
}

const names = drops.map((f) => f.who).sort();
const accounts = names.map(account);
const contrast = account("Joe's Diner");
if (names.join("|") !== "Lakeview Snack Bar|Rowlett Bait & Grill" || contrast.find || costly.length) {
  throw new Error("the example no longer shows what the lessons teach: Lakeview Snack Bar and Rowlett Bait & Grill as small drops, Joe's Diner not, and no account costly to serve");
}
for (const a of accounts) {
  // the lessons teach one product a drop: two or three bags of flour, every week
  const codes = new Set(a.last6.flatMap((x) => x.lines.map((l) => l.code)));
  if (codes.size !== 1 || a.short !== D.of) throw new Error(`${a.name}: the lessons teach every one of its last ${D.of} deliveries short, on one product`);
}

// --- every account with a drive time, as the rule reads it: its last six deliveries' margin against the drive
const book = setup.accounts.filter((a) => a.drive_minutes && orders.get(a.name)?.length >= D.of).map((a) => {
  const x = account(a.name);
  if ((x.short >= D.under) !== Boolean(x.find)) throw new Error(`${a.name}: short in ${x.short} of ${D.of}, and Hubris ${x.find ? "found" : "did not find"} a small drop`);
  return { name: x.name, drive_minutes: x.drive_minutes, delivery_cents: x.delivery_cents, median_margin_cents: x.median_margin_cents, after_cents: x.median_margin_cents - x.delivery_cents, short: x.short };
}).sort((p, q) => q.after_cents - p.after_cents);

// --- the order that pays for the drive: the delivery's cost over the share of a sale the account keeps as margin,
// and in the one product it buys, the units whose margin covers the drive
const lake = accounts.find((a) => a.name === "Lakeview Snack Bar"), rowlett = accounts.find((a) => a.name === "Rowlett Bait & Grill");
const line = lake.last6.at(-1).lines[0];
const unitMargin = line.price_cents - line.cost_cents;
const pays = { units: Math.ceil(lake.delivery_cents / unitMargin), order_cents: Math.ceil(lake.delivery_cents / unitMargin) * line.price_cents, unit_margin_cents: unitMargin, dollars_cents: lake.delivery_cents / lake.margin_share, code: line.code, what: line.what, price_cents: line.price_cents, cost_cents: line.cost_cents };
// a fee that closes the shortfall on a drop of the usual size
const fee = { lakeview_cents: lake.delivery_cents - lake.median_margin_cents, rowlett_cents: rowlett.delivery_cents - rowlett.median_margin_cents };
// fewer drops: the same flour every other week, in one drop of twice the size
const fortnight = { margin_cents: 2 * lake.median_margin_cents, after_cents: 2 * lake.median_margin_cents - lake.delivery_cents };

// --- how Hubris would judge a call: its own measure, run as if the call had gone out thirty days before the
// file's last day. Nothing changed at Lakeview in those days, so nothing is credited: the reading shows the
// yardstick, not a result.
const asIf = isoOf(dayNo(end) - MEASURE_AFTER_DAYS);
const lakeFind = drops.find((f) => f.who === lake.name);
const read30 = measure({ kind: "small_drop", out_at: `${asIf}T00:00:00.000Z`, evidence: { account: lake.name }, find: lakeFind }, { rows, bills, setup });
if (!read30) throw new Error("the measure did not read the last thirty days");
// the call as Hubris seals it (lib/calls.js callFromFind): the find's range over twelve, its promise for the thirty
// days; and how the reading above would be graded against it (lib/calls.js grade)
const call = callFromFind(lakeFind, { clientId: "henderson", directiveId: "example", issuedAt: `${asIf}T00:00:00.000Z` });
const graded = grade(call, read30.cents);
const window30 = orders.get(lake.name).filter((o) => o.when > asIf && o.when <= end).length;

const out = {
  about: "Worked on Henderson Supply's invented invoice lines, supplier bills and setup (scripts/fixtures/henderson/), an invented example, by Hubris's own rules: lib/defense.js, lib/rules.js, lib/agent.js, lib/house_rules.js.",
  generated_by: "scripts/learn/small_drop.mjs",
  file: { invoices: INVOICES.split("/").at(-1), bills: BILLS.split("/").at(-1), setup: SETUP.split("/").at(-1), lines: rows.length, bill_lines: bills.length, first, last: end, accounts: new Set(rows.map((r) => r.who)).size },
  rules: {
    of: D.of, under: D.under, per_minute_usd: perMinute, round_trip: setup.delivery.round_trip,
    worth: [WORTH.small_drop.low, WORTH.small_drop.high],
    measure_days: MEASURE_AFTER_DAYS, stop_hours: STOP_WINDOW_HOURS,
    house_raise_pct: house.max_raise_without_asking_pct, house_top: house.top_accounts_heads_up,
  },
  accounts, contrast, book,
  total: { low_cents: accounts.reduce((s, a) => s + a.find.low_cents, 0), high_cents: accounts.reduce((s, a) => s + a.find.high_cents, 0) },
  pays, fee, fortnight,
  measured: { as_if: asIf, account: lake.name, deliveries: window30, cents: read30.cents, says: read30.says, credited_cents: graded.creditedCents, landed: graded.landed,
    band_cents: call.band.map((v) => Math.round(v * 100)) },
  // what the worksheet's example rows are: every invoice line of these accounts, and the bills for what they buy
  example: { accounts: [...names, contrast.name], codes: [...new Set([...accounts, contrast].flatMap((a) => rows.filter((r) => r.who === a.name && r.code).map((r) => r.code)))].sort() },
};

/** The figures, worked out afresh on import: scripts/learn/small-drop.test.mjs holds the data file to them. */
export const figures = out;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL("data/learn-small-drop.json", root), JSON.stringify(out, null, 1) + "\n");
  console.log(`${out.file.lines} lines, ${out.file.bill_lines} bill lines, ${out.file.accounts} accounts to ${end}`);
  for (const a of [...accounts, contrast]) console.log(`${a.name} (#${a.rank}): ${a.drive_minutes} min, drive $${(a.delivery_cents / 100).toFixed(2)}, median margin $${(a.median_margin_cents / 100).toFixed(2)}, short ${a.short}/${D.of}, every ${a.gap_days} days; year ${a.year.deliveries} drops, margin $${(a.year.margin_cents / 100).toFixed(2)} vs drives $${(a.year.drive_cents / 100).toFixed(2)}; ${a.find ? `$${a.find.low_cents / 100}–$${a.find.high_cents / 100}; ${JSON.stringify(a.house)}` : "no find"}`);
  console.log(`pays for its drive: ${pays.units} × ${pays.what} = $${(pays.order_cents / 100).toFixed(2)}; measure as if ${asIf}: ${read30.says} (${read30.cents})`);
  console.log(`book: ${book.length} accounts, ${book.filter((b) => b.after_cents < 0).length} under water; next worst after the drive $${(book.at(-3).after_cents / 100).toFixed(2)}`);
}
