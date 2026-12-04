// Cost to Serve's figures (/learn/cost-to-serve), worked on Henderson Supply's invented invoice lines, supplier
// bills and setup (scripts/fixtures/henderson/, made up and labelled so) by the code Hubris itself runs: the
// importer (lib/importer.js), the cost-to-serve rule and the six months it reads (lib/defense.js serveLedger and
// defense, its numbers in lib/rules.js), the path the agent takes on a file (lib/agent.js findAll), the move and
// the house rules it applies (lib/agent.js moveOf, lib/house_rules.js) and the note a buyer would get
// (lib/outreach.js messageFor). Writes data/learn-cost-to-serve.json; scripts/build-pages.mjs prints the course
// from it, and scripts/learn/cost-to-serve.test.mjs fails a stale page.
//
// Every account with a drive time is laid out here over the rule's six months, line by line, and held to Hubris:
// the course's margin, deliveries, cost of waiting and what is left must be serveLedger's to the cent, and every
// account left under water must be a find of Hubris's own, or an account it already reports as a small drop.
// On this example the only accounts under water are the two small drops, so Hubris makes no cost-to-serve call:
// this throws if that changes, and the lessons say it plainly rather than invent a costly account.
//
//   node scripts/learn/cost_to_serve.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { importInvoices, importBills } from "../../lib/importer.js";
import { ordersOf } from "../../lib/firstrun.js";
import { defense, serveLedger, costsFrom } from "../../lib/defense.js";
import { findAll, moveOf, topAccounts, MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../../lib/agent.js";
import { allows, DEFAULT_RULES, RULE_SENTENCES } from "../../lib/house_rules.js";
import { messageFor } from "../../lib/outreach.js";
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
const C = RULES.COST_TO_SERVE, D = RULES.SMALL_DROP;
const files = { invoices: "invoices.csv", bills: "bills.csv" };
const perMinute = setup.delivery.cost_per_drive_minute_usd;
const legs = setup.delivery.round_trip ? 2 : 1;
const house = { ...DEFAULT_RULES, ...setup.house_rules };
const windowDays = C.months * 30.4;
// the first day inside the six months: an order counts when the file's last day is under 182.4 days after it
const from = isoOf(Math.floor(dayNo(end) - windowDays) + 1);
if (!(dayNo(end) - dayNo(from) < windowDays && dayNo(end) - dayNo(from) + 1 >= windowDays)) throw new Error("the six months' first day");

// --- what Hubris finds: the rule on its own, the agent's path, and the six months it read for each account
const byRule = defense({ rows, bills, setup, asOf: end, file: files.invoices, billsFile: files.bills }).finds;
const { finds } = findAll({ rows, bills, setup, files }, end);
const ledger = serveLedger({ rows, bills, setup, asOf: end });
if (!ledger) throw new Error("the example has the drive times, the cost a minute and the bills the rule needs");
const costly = byRule.filter((f) => f.kind === "cost_to_serve");
const drops = byRule.filter((f) => f.kind === "small_drop");
const top = topAccounts(rows, end);

// --- each account's six months, worked line by line here and held to serveLedger to the cent
const cost = costsFrom(bills);
const orders = ordersOf(rows);
const kinds = new Map(setup.accounts.map((a) => [a.name, a]));
function account(x) {
  const a = kinds.get(x.who);
  const os = (orders.get(x.who) ?? []).filter((o) => dayNo(end) - dayNo(o.when) < windowDays);
  const deliveryCents = Math.round(a.drive_minutes * legs * perMinute * 100);
  if (deliveryCents !== x.deliveryCents) throw new Error(`${x.who}: a drive costs ${deliveryCents} here, ${x.deliveryCents} to Hubris`);
  const row = { name: x.who, kind: a.kind ?? null, drive_minutes: a.drive_minutes, delivery_cents: deliveryCents, deliveries: os.length, rank: top.indexOf(x.who) + 1 };
  if (os.length < 3) {
    if (x.six) throw new Error(`${x.who}: ${os.length} deliveries in the six months, and Hubris read it`);
    const all = orders.get(x.who) ?? [];
    return { ...row, state: "not read", last_order: all.at(-1)?.when ?? null };
  }
  // the lines of each delivery, each at its own day's cost, as the rule reads an invoice
  const lines = rows.filter((r) => r.who === x.who && dayNo(end) - dayNo(r.when) < windowDays);
  const margin = lines.reduce((s, r) => s + (r.qty && r.unitCents != null && cost(r.code, r.when) != null ? r.qty * (r.unitCents - cost(r.code, r.when)) : 0), 0);
  const sales = lines.reduce((s, r) => s + r.cents, 0);
  const waitDays = median(os.filter((o) => o.paid).map((o) => dayNo(o.paid) - dayNo(o.when)));
  const waitCents = sales * (waitDays / 365) * C.moneyRate;
  const drives = deliveryCents * os.length;
  const net = margin - drives - waitCents;
  const s = x.six;
  if (!s || s.orders.length !== os.length || s.margin !== margin || s.sales !== sales || s.waitDays !== waitDays || s.deliveries !== drives || Math.abs(s.waitCost - waitCents) > 1e-9 || Math.abs(s.net - net) > 1e-9) {
    throw new Error(`${x.who}: the course reads ${JSON.stringify({ margin, sales, waitDays, drives, waitCents, net })}, Hubris ${JSON.stringify(s && { ...s, orders: s.orders.length })}`);
  }
  // under water, Hubris calls it costly to serve unless it already reports it as a small drop: the course holds both
  const drop = drops.find((f) => f.who === x.who) ?? null;
  const f = costly.find((g) => g.who === x.who) ?? null;
  if ((net < 0 && !drop) !== Boolean(f)) throw new Error(`${x.who}: ${net < 0 ? "under water" : "above the line"}${drop ? ", a small drop" : ""}, and Hubris ${f ? "made" : "did not make"} a cost-to-serve call`);
  if (f && JSON.stringify(f.worth) !== JSON.stringify({ low: floorTo(-net * 2 * WORTH.cost_to_serve.low, 100), high: floorTo(-net * 2 * WORTH.cost_to_serve.high, 100) })) throw new Error(`${x.who}: the worth`);
  return {
    ...row, sales_cents: sales, margin_cents: margin, margin_share: sales ? margin / sales : 0, drives_cents: drives, wait_days: waitDays, wait_cents: waitCents, net_cents: net,
    state: net >= 0 ? "pays" : drop ? "small drop" : "costly",
    first_in: os[0].when, last_in: os.at(-1).when,
    find: f && { low_cents: f.worth.low, high_cents: f.worth.high, move: f.move, detail: f.detail },
    small_drop: drop && { low_cents: drop.worth.low, high_cents: drop.worth.high, move: drop.move, detail: drop.detail },
  };
}

const book = ledger.map(account).sort((p, q) => (p.state === "not read") - (q.state === "not read") || q.net_cents - p.net_cents);
const read6 = book.filter((b) => b.state !== "not read");
const under = read6.filter((b) => b.net_cents < 0);
const notRead = book.filter((b) => b.state === "not read");
// the example teaches: the only accounts under water are the two small drops, Hubris reports them once, as small
// drops, and makes no cost-to-serve call; every other account with a drive time pays its way, or is not read
if (costly.length || finds.some((f) => f.kind === "cost_to_serve")) throw new Error("the lessons say Hubris makes no cost-to-serve call on the example");
if (under.map((b) => b.name).sort().join("|") !== "Lakeview Snack Bar|Rowlett Bait & Grill" || under.some((b) => b.state !== "small drop")) {
  throw new Error("the lessons teach Lakeview Snack Bar and Rowlett Bait & Grill as the two accounts under water, both small drops");
}
if (setup.accounts.some((a) => !a.drive_minutes)) throw new Error("the lessons say every account has a drive time");
if (notRead.length !== 1) throw new Error("the lessons teach one account the rule does not read");

// --- the one account closest to the line, and what would tip it: more deliveries for the same buying, a longer
// drive, or a thinner margin. Each is the rule's own arithmetic on its six months, checked against the line.
const near = read6.filter((b) => b.net_cents >= 0).at(-1);
const waitN = near.wait_cents;
const tipDeliveries = Math.floor((near.margin_cents - waitN) / near.delivery_cents) + 1;
const netAt = (n, drive = near.delivery_cents, margin = near.margin_cents) => margin - n * drive - waitN;
if (!(netAt(tipDeliveries) < 0 && netAt(tipDeliveries - 1) >= 0)) throw new Error("the deliveries that tip it");
// the drive, one way, in whole minutes, at which its own deliveries would cost more than its margin leaves
const tipMinutes = Math.floor((near.margin_cents - waitN) / near.deliveries / (legs * perMinute * 100)) + 1;
const driveAt = (min) => Math.round(min * legs * perMinute * 100);
if (!(netAt(near.deliveries, driveAt(tipMinutes)) < 0 && netAt(near.deliveries, driveAt(tipMinutes - 1)) >= 0)) throw new Error("the drive that tips it");
// the margin share at which it would tip: the margin the drives and the wait take, over its sales
const tipShare = (near.drives_cents + waitN) / near.sales_cents;
const nearRow = {
  ...near,
  per_delivery_sales_cents: near.sales_cents / near.deliveries, per_delivery_margin_cents: near.margin_cents / near.deliveries,
  tip: { deliveries: tipDeliveries, more: tipDeliveries - near.deliveries, sales_each_cents: near.sales_cents / tipDeliveries, minutes: tipMinutes, share: tipShare },
  // the smallest delivery that pays for its own drive, at its margin share
  pays_cents: near.delivery_cents / near.margin_share,
};

// --- the two under water, as the cost-to-serve rule would price them were they not small drops: Hubris counts a
// loss once, so these are shown beside the small-drop finds it keeps, never added to them
const twice = under.map((b) => ({
  name: b.name, net_cents: b.net_cents, deliveries: b.deliveries, margin_cents: b.margin_cents, drives_cents: b.drives_cents, wait_cents: b.wait_cents,
  delivery_cents: b.delivery_cents, margin_share: b.margin_share,
  as_cost_to_serve: { low_cents: floorTo(-b.net_cents * 2 * WORTH.cost_to_serve.low, 100), high_cents: floorTo(-b.net_cents * 2 * WORTH.cost_to_serve.high, 100) },
  small_drop: b.small_drop,
  // how many of its own drives the six months' margin pays for: fewer, bigger deliveries close the gap only down to that
  drives_paid: Math.floor(b.margin_cents / b.delivery_cents),
})).sort((p, q) => p.net_cents - q.net_cents);

// --- the waiting: the slowest to pay, and the largest bill for waiting, across the book
const slowest = [...read6].sort((p, q) => q.wait_days - p.wait_days || q.wait_cents - p.wait_cents);
const dearest = [...read6].sort((p, q) => q.wait_cents - p.wait_cents)[0];

// --- one account through lessons 1 to 3: Joe's Diner, the course shelf's own first account
const joe = read6.find((b) => b.name === "Joe's Diner");
if (!joe || joe.state !== "pays") throw new Error("the lessons walk Joe's Diner through its six months, an account that pays its way");
const joeOrders = (orders.get(joe.name) ?? []).filter((o) => o.when >= from);
const joeLast = joeOrders.at(-1);
const joeLastLines = rows.filter((r) => r.who === joe.name && r.when === joeLast.when).map((r) => {
  const c = r.qty && r.unitCents != null ? cost(r.code, r.when) : null;
  return { code: r.code, what: r.what, qty: r.qty, price_cents: r.unitCents, cost_cents: c, margin_cents: c != null ? r.qty * (r.unitCents - c) : 0 };
});
const joeRow = { ...joe, last: { when: joeLast.when, sales_cents: joeLast.cents, margin_cents: joeLastLines.reduce((s, l) => s + l.margin_cents, 0), lines: joeLastLines },
  paid: joeOrders.filter((o) => o.paid).length };

// --- the move, as Hubris would make it: a price move, held for the owner's yes on a top account; and the note a
// buyer would get. The example has no costly account, so these are shown for the kind of call, not as a call made.
const move = moveOf({ kind: "cost_to_serve", who: near.name });
if (move.kind !== "price" || move.raisePct != null) throw new Error("the lessons say a cost-to-serve call is a price move with no raise in it");
const note = messageFor({ kind: "cost_to_serve", who: near.name }, { business: setup.business, owner: setup.owner });
if (!note || note !== messageFor({ kind: "small_drop", who: near.name }, { business: setup.business, owner: setup.owner })) throw new Error("the lessons say a cost-to-serve note is the small drop's");
const heads = house.top_accounts_heads_up;
const topN = top.slice(0, heads);
const held = allows({ kind: "price", who: topN[0], raisePct: null }, { rules: house, topAccounts: top });
const free = allows(move, { rules: house, topAccounts: top });
if (held.go || !held.needsYes || !free.go || topN.includes(near.name)) throw new Error("the lessons say a top account's price move waits for a yes, and the account nearest the line is not one");

const sum = (k) => read6.reduce((s, b) => s + b[k], 0);
const out = {
  about: "Worked on Henderson Supply's invented invoice lines, supplier bills and setup (scripts/fixtures/henderson/), an invented example, by Hubris's own rules: lib/defense.js, lib/rules.js, lib/agent.js, lib/house_rules.js, lib/outreach.js.",
  generated_by: "scripts/learn/cost_to_serve.mjs",
  file: { invoices: INVOICES.split("/").at(-1), bills: BILLS.split("/").at(-1), setup: SETUP.split("/").at(-1), lines: rows.length, bill_lines: bills.length, first, last: end,
    accounts: new Set(rows.map((r) => r.who)).size, with_drive: setup.accounts.filter((a) => a.drive_minutes).length,
    six_lines: rows.filter((r) => r.when >= from).length },
  rules: {
    months: C.months, window_days: windowDays, from, money_rate: C.moneyRate, says: C.says,
    worth: [WORTH.cost_to_serve.low, WORTH.cost_to_serve.high], assumption: WORTH.cost_to_serve.assumption,
    per_minute_usd: perMinute, round_trip: setup.delivery.round_trip, legs, min_deliveries: 3,
    small_drop_of: D.of, small_drop_under: D.under,
    measure_days: MEASURE_AFTER_DAYS, stop_hours: STOP_WINDOW_HOURS,
    heads_up: heads, heads_up_says: RULE_SENTENCES.top_accounts_heads_up(heads),
  },
  book, totals: { read: read6.length, margin_cents: sum("margin_cents"), drives_cents: sum("drives_cents"), wait_cents: sum("wait_cents"), net_cents: sum("net_cents"), sales_cents: sum("sales_cents"),
    deliveries: sum("deliveries") },
  under: twice, near: nearRow, not_read: notRead,
  joe: joeRow, slowest: slowest.slice(0, 5).map(({ name, wait_days, wait_cents, sales_cents }) => ({ name, wait_days, wait_cents, sales_cents })),
  dearest_wait: { name: dearest.name, wait_days: dearest.wait_days, wait_cents: dearest.wait_cents, sales_cents: dearest.sales_cents },
  call: { kind: move.kind, note, heads_up_held: { why: held.why, needs_yes: held.needsYes }, top: topN, near_go: free.go },
  costly_calls: costly.length,
};

/** The figures, worked out afresh on import: scripts/learn/cost-to-serve.test.mjs holds the data file to them. */
export const figures = out;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL("data/learn-cost-to-serve.json", root), JSON.stringify(out, null, 1) + "\n");
  const $ = (c) => `$${(c / 100).toFixed(2)}`;
  console.log(`${out.file.lines} lines, ${out.file.bill_lines} bill lines, ${out.file.accounts} accounts to ${end}; six months from ${from} (${out.file.six_lines} lines)`);
  for (const b of book) console.log(`${b.name}: ${b.drive_minutes} min, ${b.deliveries} drops, ${b.state}${b.state === "not read" ? `, last ${b.last_order}` : `, margin ${$(b.margin_cents)} - drives ${$(b.drives_cents)} - wait ${b.wait_days}d ${$(b.wait_cents)} = ${$(b.net_cents)}`}`);
  console.log(`near: ${near.name}, tips at ${tipDeliveries} drops (${tipDeliveries - near.deliveries} more), ${tipMinutes} min, ${(tipShare * 100).toFixed(2)}% margin; pays from ${$(nearRow.pays_cents)}`);
  console.log(`under: ${JSON.stringify(twice)}`);
  console.log(`totals: ${JSON.stringify(out.totals)}; call ${JSON.stringify(out.call)}`);
}
