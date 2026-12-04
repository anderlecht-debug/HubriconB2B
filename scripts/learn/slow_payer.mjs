// The Slow Payer's figures (/learn/slow-payer), worked on Henderson Supply's invented invoice lines, setup and
// bank statement (scripts/fixtures/henderson/, made up and labelled so) by the code Hubris itself runs: the
// importer (lib/importer.js), the slow-payer rule (lib/firstrun.js, its numbers in lib/rules.js), the path the
// agent takes on a file (lib/agent.js findAll), the house rules it applies (lib/house_rules.js), the note it
// writes the buyer (lib/outreach.js messageFor) and the measure and grade a call is judged by (lib/agent.js
// measure, lib/calls.js grade). Writes data/learn-slow-payer.json; scripts/build-pages.mjs prints the course from
// it, and scripts/learn/slow-payer.test.mjs fails a stale page.
//
// Each account's last six paid invoices are laid out here for the lessons, and held to Hubris: the course's days
// to pay, terms and money waiting must give the account's own find to the dollar, and every account the course
// reads as under the line must have no find. When they disagree, this throws rather than print a figure Hubris
// would not. Hubris reads the paid date from the invoice file; the bank statement is read only to show that its
// deposits say the same, and this throws if they do not.
//
//   node scripts/learn/slow_payer.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { importInvoices, importBills } from "../../lib/importer.js";
import { ordersOf } from "../../lib/firstrun.js";
import { readStatement } from "../../lib/bank.js";
import { findAll, moveOf, topAccounts, measure, MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../../lib/agent.js";
import { allows, DEFAULT_RULES } from "../../lib/house_rules.js";
import { callFromFind, grade, GRADING } from "../../lib/calls.js";
import { messageFor } from "../../lib/outreach.js";
import { RULES, WORTH } from "../../lib/rules.js";

const root = new URL("../../", import.meta.url);
const DIR = "scripts/fixtures/henderson/";
const INVOICES = `${DIR}MADE-UP-henderson-invoice-lines.csv`, BILLS = `${DIR}MADE-UP-henderson-supplier-bills.csv`;
const SETUP = `${DIR}MADE-UP-henderson-setup.json`, BANK = `${DIR}MADE-UP-henderson-bank-statement.csv`;
const read = (p) => readFileSync(new URL(p, root), "utf8");
const rows = importInvoices(read(INVOICES)).rows;
const bills = importBills(read(BILLS)).rows;
const setup = JSON.parse(read(SETUP));
const bank = readStatement(read(BANK)).rows;
const end = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
const first = rows.reduce((m, r) => (!m || r.when < m ? r.when : m), "");

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const floorTo = (c, step) => Math.floor(c / step) * step;
const P = RULES.SLOW_PAYER;
const files = { invoices: "invoices.csv", bills: "bills.csv" };
const house = { ...DEFAULT_RULES, ...setup.house_rules };

// --- what Hubris finds: the agent's path on the file
const { finds } = findAll({ rows, bills, setup, files }, end);
const slow = finds.filter((f) => f.kind === "slow_payer");
const top = topAccounts(rows, end);
const orders = ordersOf(rows);
// an invoice's number, from its lines: ordersOf keeps one order per account and invoice
const numberOf = (who, when) => rows.find((r) => r.who === who && r.when === when)?.invoice ?? null;

/** One invoice as the lessons lay it out: its dates, its amount, how long it took to pay and its terms. */
function invoice(o) {
  const terms = o.due ? dayNo(o.due) - dayNo(o.when) : P.defaultTerms;
  const days = o.paid ? dayNo(o.paid) - dayNo(o.when) : null;
  return { number: numberOf(o.who, o.when), when: o.when, cents: o.cents, due: o.due, paid: o.paid, terms, days, past: days == null ? null : days - terms };
}

/** One account: its last six paid invoices against its terms, the money its lateness keeps waiting, and the find Hubris keeps. */
function account(who) {
  const os = orders.get(who);
  if (!os) throw new Error(`the example has no account ${who}`);
  const paid = os.filter((o) => o.paid).slice(-P.invoices).map(invoice);
  const terms = median(paid.map((x) => x.terms)), toPay = median(paid.map((x) => x.days));
  const year = os.filter((o) => dayNo(end) - dayNo(o.when) < 365);
  const yearCents = year.reduce((s, o) => s + o.cents, 0);
  const past = toPay - terms;
  const tied = (yearCents / 365) * past;
  const mine = paid.length >= P.invoices && past >= P.daysPastTerms ? { low: floorTo(tied * WORTH.slow_payer.low, 100), high: floorTo(tied * WORTH.slow_payer.high, 100) } : null;
  const f = slow.find((x) => x.who === who) ?? null;
  if (JSON.stringify(mine) !== JSON.stringify(f ? f.worth : null)) throw new Error(`${who}: the course reads ${JSON.stringify(mine)}, Hubris says ${JSON.stringify(f?.worth ?? null)}`);
  const ok = f ? allows(moveOf(f), { rules: house, topAccounts: top }) : null;
  const open = os.filter((o) => !o.paid).map(invoice).map((x) => ({ ...x, past_due: Math.max(0, dayNo(end) - dayNo(x.due ?? isoOf(dayNo(x.when) + P.defaultTerms))) }));
  return {
    name: who, rank: top.indexOf(who) + 1, invoices: os.length, paid_invoices: os.filter((o) => o.paid).length, first_invoice: os[0].when,
    last6: paid, terms, to_pay: toPay, past,
    year: { invoices: year.length, cents: yearCents, per_day_cents: yearCents / 365 },
    tied_cents: tied,
    // every paid invoice it ever had: the slowest and the quickest, so the lessons can say how steady it is
    ever: { slowest: Math.max(...os.filter((o) => o.paid).map((o) => dayNo(o.paid) - dayNo(o.when))), quickest: Math.min(...os.filter((o) => o.paid).map((o) => dayNo(o.paid) - dayNo(o.when))) },
    open, open_cents: open.reduce((s, x) => s + x.cents, 0),
    past_due: open.filter((x) => x.past_due > 0), past_due_cents: open.filter((x) => x.past_due > 0).reduce((s, x) => s + x.cents, 0),
    find: f && { rule: f.rule, low_cents: f.worth.low, high_cents: f.worth.high, assumption: f.assumption, move: f.move, detail: f.detail, says: f.says },
    house: ok && { go: ok.go, needs_yes: ok.needsYes, why: ok.why },
  };
}

const names = slow.map((f) => f.who).sort();
if (names.join("|") !== "Northside Grill") throw new Error("the example no longer shows what the lessons teach: Northside Grill as the one slow payer");
const north = account("Northside Grill");
const contrast = account("Joe's Diner");
if (contrast.find) throw new Error("the lessons teach Joe's Diner as paying near its terms");
if (north.last6.some((x) => x.terms !== P.defaultTerms) || north.terms !== P.defaultTerms) throw new Error("the lessons teach Northside Grill on 30-day terms, every invoice");
// the lessons say it has paid this way all along
if (north.ever.quickest - north.terms < P.daysPastTerms) throw new Error("the lessons say every invoice Northside Grill ever paid was paid past the line");

// --- the bank statement says the same: each of Northside's last six paid invoices came in as one deposit, on the
// day the invoice file says, for the invoice's amount, naming its number
const deposits = north.last6.map((x) => {
  const d = bank.filter((b) => b.cents > 0 && String(b.description).toUpperCase().includes(`INV ${x.number}`));
  if (d.length !== 1 || d[0].date !== x.paid || d[0].cents !== x.cents) throw new Error(`invoice ${x.number}: the bank statement does not show it paid on ${x.paid} for ${x.cents}`);
  return { date: d[0].date, description: d[0].description, cents: d[0].cents, number: x.number };
});

// --- every account with six paid invoices, as the rule reads it: its middle days to pay against its terms
const book = [...orders.keys()].filter((who) => orders.get(who).filter((o) => o.paid).length >= P.invoices).map((who) => {
  const x = account(who);
  if ((x.past >= P.daysPastTerms) !== Boolean(x.find)) throw new Error(`${who}: ${x.past} days past terms, and Hubris ${x.find ? "found" : "did not find"} a slow payer`);
  return { name: who, to_pay: x.to_pay, terms: x.terms, past: x.past };
}).sort((p, q) => p.to_pay - q.to_pay || (p.name < q.name ? -1 : 1));
const fewer = [...orders.keys()].filter((who) => orders.get(who).filter((o) => o.paid).length < P.invoices);
const others = book.filter((b) => b.name !== north.name);
const nextSlow = others.at(-1);

// --- an early-pay discount, worked on Northside as an illustration (Henderson offers none): the discount is a share
// of every invoice in a year, set against what the wait costs at the share WORTH.slow_payer puts on it
const DISCOUNT = { pct: 0.02, days: 10 };
const discount = { pct: DISCOUNT.pct, days: DISCOUNT.days, year_cents: Math.round(north.year.cents * DISCOUNT.pct) };

// --- how Hubris would judge a call: its own measure, run as if the call had gone out thirty days before the
// file's last day. Nothing changed at Northside in those days: the reading shows the yardstick, not a result.
const asIf = isoOf(dayNo(end) - MEASURE_AFTER_DAYS);
const northFind = slow.find((f) => f.who === north.name);
const read30 = measure({ kind: "slow_payer", out_at: `${asIf}T00:00:00.000Z`, evidence: { account: north.name }, find: northFind }, { rows, bills, setup });
if (!read30) throw new Error("the measure did not read the last thirty days");
const call = callFromFind(northFind, { clientId: "henderson", directiveId: "example", issuedAt: `${asIf}T00:00:00.000Z` });
const graded = grade(call, read30.cents);
const paidSince = orders.get(north.name).filter((o) => o.paid && o.paid > asIf && o.paid <= end).length;
const business = setup.business, owner = setup.owner ?? null;
const out = {
  about: "Worked on Henderson Supply's invented invoice lines, setup and bank statement (scripts/fixtures/henderson/), an invented example, by Hubris's own rules: lib/firstrun.js, lib/rules.js, lib/agent.js, lib/house_rules.js, lib/outreach.js.",
  generated_by: "scripts/learn/slow_payer.mjs",
  file: { invoices: INVOICES.split("/").at(-1), bank: BANK.split("/").at(-1), setup: SETUP.split("/").at(-1), lines: rows.length, invoice_count: [...orders.values()].reduce((s, os) => s + os.length, 0),
    deposits: bank.filter((b) => b.cents > 0).length, first, last: end, accounts: orders.size },
  rules: {
    invoices: P.invoices, days_past_terms: P.daysPastTerms, default_terms: P.defaultTerms, says: P.says,
    worth: [WORTH.slow_payer.low, WORTH.slow_payer.high], assumption: WORTH.slow_payer.assumption,
    measure_days: MEASURE_AFTER_DAYS, stop_hours: STOP_WINDOW_HOURS, floor_cents: GRADING.floorCents,
    house_top: house.top_accounts_heads_up, house_messages_per_week: house.max_messages_per_buyer_per_week,
  },
  account: north, contrast, book, fewer, next_slow: nextSlow,
  deposits, discount,
  note: messageFor(northFind, { business, owner }),
  measured: { as_if: asIf, account: north.name, paid_since: paidSince, cents: read30.cents, says: read30.says, credited_cents: graded.creditedCents, landed: graded.landed,
    band_cents: call.band.map((v) => Math.round(v * 100)) },
  // what the worksheet's example rows are: every invoice of these two accounts, and the rest of the file's
  example: { accounts: [north.name, contrast.name] },
};

/** The figures, worked out afresh on import: scripts/learn/slow-payer.test.mjs holds the data file to them. */
export const figures = out;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL("data/learn-slow-payer.json", root), JSON.stringify(out, null, 1) + "\n");
  console.log(`${out.file.lines} lines, ${out.file.invoice_count} invoices, ${out.file.accounts} accounts to ${end}`);
  for (const a of [north, contrast]) console.log(`${a.name} (#${a.rank}): pays in ${a.to_pay} on ${a.terms}, ${a.past} past; year $${(a.year.cents / 100).toFixed(2)}; ties $${(a.tied_cents / 100).toFixed(2)}; open ${a.open.length} ($${(a.open_cents / 100).toFixed(2)}), past due ${a.past_due.length}; ${a.find ? `$${a.find.low_cents / 100}–$${a.find.high_cents / 100}; ${JSON.stringify(a.house)}` : "no find"}`);
  console.log(`next slowest: ${nextSlow.name} ${nextSlow.to_pay} (${nextSlow.past}); fewer than six paid: ${fewer.join(", ")}`);
  console.log(`discount ${DISCOUNT.pct * 100}% = $${(discount.year_cents / 100).toFixed(2)} a year`);
  console.log(`measure as if ${asIf}: ${read30.says} (${read30.cents}, credited ${graded.creditedCents}, landed ${graded.landed})`);
  console.log(`note: ${out.note}`);
}
