// The Forgotten Rebate's figures (/learn/forgotten-rebate), worked on Henderson Supply's invented supplier bills,
// setup, invoice lines and bank statement (scripts/fixtures/henderson/, made up and labelled so) by the code Hubris
// itself runs: the importer (lib/importer.js), the unclaimed-rebate rule (lib/defense.js, its numbers in
// lib/rules.js), the path the agent takes on a file (lib/agent.js findAll), the house rules it applies
// (lib/house_rules.js) and the measure and grade a call is judged by (lib/agent.js measure, lib/calls.js grade).
// Writes data/learn-forgotten-rebate.json; scripts/build-pages.mjs prints the course from it, and
// scripts/learn/forgotten-rebate.test.mjs fails a stale page.
//
// The tier's supplier's bills are laid out here quarter by quarter for the lessons, and held to Hubris: every
// quarter the course reads as over its tier with no credit must be a find of Hubris's own, to the dollar, and
// every other quarter must be none. When they disagree, this throws rather than print a figure Hubris would not.
// A rebate is an internal move: Hubris writes to no supplier, and this throws if that ever changes, so the last
// lesson's claim stays the owner's to send.
//
//   node scripts/learn/forgotten_rebate.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { importInvoices, importBills } from "../../lib/importer.js";
import { readStatement } from "../../lib/bank.js";
import { defense } from "../../lib/defense.js";
import { findAll, moveOf, topAccounts, measure, feedLineOut, MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../../lib/agent.js";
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

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const floorTo = (c, step) => Math.floor(c / step) * step;
const R = RULES.REBATE;
const files = { invoices: "invoices.csv", bills: "bills.csv" };
const house = { ...DEFAULT_RULES, ...setup.house_rules };

// --- the one tier Henderson's owner told Hubris about
if (setup.rebates?.length !== 1) throw new Error("the lessons teach one supplier's tier");
const tier = setup.rebates[0];
if (tier.supplier !== "GULF COAST POULTRY") throw new Error("the lessons teach Gulf Coast Poultry's tier");
const tierCents = tier.quarter_threshold_usd * 100;

// --- what Hubris finds: every quarter its rule reads, and the one call the agent keeps per supplier
const all = defense({ rows, bills, setup, asOf: end, file: files.invoices, billsFile: files.bills }).finds.filter((f) => f.kind === "rebate");
const { finds } = findAll({ rows, bills, setup, files }, end);
const kept = finds.filter((f) => f.kind === "rebate");

/** A calendar quarter: its first and last day and its name, as Hubris names it ("2026 Q3"). */
function quarterOf(iso) {
  const y = +iso.slice(0, 4), q = Math.floor((+iso.slice(5, 7) - 1) / 3);
  const q0 = `${y}-${String(q * 3 + 1).padStart(2, "0")}-01`;
  const next = q === 3 ? `${y + 1}-01-01` : `${y}-${String(q * 3 + 4).padStart(2, "0")}-01`;
  return { name: `${y} Q${q + 1}`, start: q0, end: isoOf(dayNo(next) - 1) };
}

const mine = bills.filter((b) => b.supplier === tier.supplier);
const billNos = (bs) => [...new Set(bs.map((b) => rawBill.get(b.line)))];
// the bill number is not in Hubris's bill rows; it is read from the file's first column, by line, for the lessons
const rawBill = new Map(read(BILLS).trim().split(/\r?\n/).map((l, i) => [i + 1, l.split(",")[0]]));
const credits = mine.filter((b) => b.credit).map((b) => ({ bill: rawBill.get(b.line), when: b.when, what: b.what, cents: -b.cents }));

/** One quarter of the tier's supplier, as the lessons lay it out and as the rule reads it. */
function quarter(q) {
  const bs = mine.filter((b) => !b.credit && b.when >= q.start && b.when <= q.end);
  const spent = bs.reduce((s, b) => s + b.cents, 0);
  const over = dayNo(end) >= dayNo(q.end);
  const read60 = dayNo(end) - dayNo(q.end) >= R.days;
  const after = credits.filter((c) => c.when > q.end && dayNo(c.when) - dayNo(q.end) <= R.days);
  const counts = q.start >= quarterOf(tier.since).start;
  const owed = Math.round(spent * tier.rate);
  const state = !counts ? "before the tier" : !over ? "still open" : spent < tierCents ? "under the tier" : after.length ? "credited" : !read60 ? "not read yet" : "unclaimed";
  const f = all.find((x) => x.move.includes(`${q.name}'s`)) ?? null;
  if ((state === "unclaimed") !== Boolean(f)) throw new Error(`${q.name}: the course reads ${state}, and Hubris ${f ? "found" : "did not find"} a rebate`);
  if (f && JSON.stringify(f.worth) !== JSON.stringify({ low: floorTo(owed * WORTH.rebate.low, 100), high: floorTo(owed * WORTH.rebate.high, 100) })) throw new Error(`${q.name}: the course owes ${owed}, Hubris says ${JSON.stringify(f.worth)}`);
  return {
    name: q.name, start: q.start, end: q.end, bills: billNos(bs).length, lines: bs.length, spent_cents: spent,
    past_tier_cents: spent - tierCents, owed_cents: spent >= tierCents && counts ? owed : 0, state,
    credit: after[0] ?? null, credit_days: after[0] ? dayNo(after[0].when) - dayNo(q.end) : null,
    first_bill: billNos(bs)[0] ?? null, last_bill: billNos(bs).at(-1) ?? null,
    find: f && { rule: f.rule, low_cents: f.worth.low, high_cents: f.worth.high, assumption: f.assumption, move: f.move, detail: f.detail, says: f.says },
  };
}

const quarters = [];
for (let q = quarterOf(mine[0].when); q.start <= end; q = quarterOf(isoOf(dayNo(q.end) + 1))) quarters.push(quarter(q));
const forgotten = quarters.filter((q) => q.state === "unclaimed");
if (forgotten.map((q) => q.name).join("|") !== "2026 Q3") throw new Error("the lessons teach 2026 Q3 as the one quarter whose credit never came");
const claimed = quarters.filter((q) => q.state === "credited");
if (claimed.map((q) => q.name).join("|") !== "2026 Q2") throw new Error("the lessons teach 2026 Q2 as the quarter credited");
if (all.length !== 1 || kept.length !== 1 || kept[0].move !== all[0].move) throw new Error("Hubris keeps one rebate call, and the lessons teach it");
const q3 = forgotten[0], q2 = claimed[0];
// the lessons say the second quarter's credit is the tier's rate on the whole quarter, to the cent
if (q2.credit.cents !== q2.owed_cents) throw new Error(`the second quarter's credit ${q2.credit.cents} is not ${tier.rate} of ${q2.spent_cents}`);
if (credits.length !== 1) throw new Error("the lessons teach one credit on Gulf Coast Poultry's bills");
if (bills.some((b) => b.credit && b.supplier !== tier.supplier)) throw new Error("the lessons say no other supplier sent a credit");
const open = quarters.at(-1);
if (open.state !== "still open" || open.spent_cents >= tierCents) throw new Error("the lessons teach the fourth quarter as open and under its tier");

// the weeks of the open quarter so far: the lessons give their average, and the days left
const openBills = mine.filter((b) => !b.credit && b.when >= open.start);
const openWeeks = new Set(openBills.map((b) => b.when)).size;
const openQuarter = { ...open, weeks: openWeeks, per_week_cents: Math.round(open.spent_cents / openWeeks), days_left: dayNo(open.end) - dayNo(end), short_cents: tierCents - open.spent_cents,
  at_tier_cents: Math.round(tierCents * tier.rate) };

// --- the bank statement: no deposit from the supplier, and each bill since the credit paid in full, so the memo
// is still to be taken off a payment on the file's last day. Hubris reads deposits naming the supplier; the
// lessons show the reader why the memo on its own is not yet money.
const name = tier.supplier;
const deposits = bank.filter((x) => x.cents > 0 && String(x.description).toUpperCase().includes(name));
if (deposits.length) throw new Error("the lessons say no deposit from Gulf Coast Poultry is on the bank statement");
// every payment to the supplier after the credit's day: each names one bill, and each is that bill in full
const paidInFull = bank.filter((x) => x.cents < 0 && x.date > q2.credit.when && String(x.description).toUpperCase().includes(name)).map((x) => {
  const no = String(x.description).toUpperCase().match(/BILL (\S+)/)?.[1];
  const due = mine.filter((b) => !b.credit && rawBill.get(b.line) === no).reduce((s, b) => s + b.cents, 0);
  if (!no || -x.cents !== due) throw new Error(`the lessons say every payment to Gulf Coast Poultry after the credit was one bill in full: ${x.description}`);
  return { no, due, paid: -x.cents, date: x.date };
});
if (!paidInFull.length) throw new Error("the lessons say Henderson paid Gulf Coast Poultry after the credit");
const firstPaid = paidInFull.reduce((a, p) => (!a || p.date < a.date ? p : a), null);

// --- every supplier's last full quarter: what the reader totals for their own suppliers in lesson 1
const suppliers = [...new Set(bills.map((b) => b.supplier))].map((s) => {
  const bs = bills.filter((b) => b.supplier === s && !b.credit && b.when >= q3.start && b.when <= q3.end);
  return { name: s, spent_cents: bs.reduce((t, b) => t + b.cents, 0), bills: billNos(bs).length, tier: s === tier.supplier };
}).sort((a, b) => b.spent_cents - a.spent_cents);

// --- the call: an internal move, through the house rules, and the feed lines the agent writes for it
const find = kept[0];
const move = moveOf(find);
if (move.kind !== "internal") throw new Error("the lessons say Hubris writes to no supplier: a rebate must stay an internal move");
if (messageFor(find, { business: setup.business, owner: setup.owner }) != null) throw new Error("the lessons say Hubris writes no note for a rebate");
const ok = allows(move, { rules: house, topAccounts: topAccounts(rows, end) });

// --- how Hubris would judge a call: its own measure, run as if the call had gone out thirty days before the
// file's last day (nothing came), and over the thirty days after the second quarter ended (its credit came).
// No call was made in either window: the readings show the yardstick, not a result.
const asIf = isoOf(dayNo(end) - MEASURE_AFTER_DAYS);
const inputs = { rows, bills, setup, statement: bank };
const callAt = (day) => ({ kind: "rebate", out_at: `${day}T00:00:00.000Z`, evidence: { account: find.who }, find });
const read30 = measure(callAt(asIf), inputs);
const readQ2 = measure(callAt(q2.end), inputs);
if (!read30 || !readQ2) throw new Error("the measure did not read its thirty days");
if (readQ2.cents !== q2.credit.cents) throw new Error("the measure no longer reads the second quarter's credit");
const call = callFromFind(find, { clientId: "henderson", directiveId: "example", issuedAt: `${asIf}T00:00:00.000Z` });
const graded = grade(call, read30.cents);
const usd = (c) => `$${Math.floor(c / 100).toLocaleString("en-US")}`;
const band = call.band.map((v) => Math.round(v * 100));

const out = {
  about: "Worked on Henderson Supply's invented supplier bills, setup, invoice lines and bank statement (scripts/fixtures/henderson/), an invented example, by Hubris's own rules: lib/defense.js, lib/rules.js, lib/agent.js, lib/house_rules.js, lib/calls.js.",
  generated_by: "scripts/learn/forgotten_rebate.mjs",
  file: { bills: BILLS.split("/").at(-1), setup: SETUP.split("/").at(-1), bank: BANK.split("/").at(-1), bill_lines: bills.length,
    bill_count: new Set(bills.map((b) => rawBill.get(b.line))).size, suppliers: suppliers.length, first: bills[0].when, last: end },
  rules: {
    days: R.days, says: R.says, worth: [WORTH.rebate.low, WORTH.rebate.high], assumption: WORTH.rebate.assumption,
    measure_days: MEASURE_AFTER_DAYS, stop_hours: STOP_WINDOW_HOURS, floor_cents: GRADING.floorCents,
  },
  tier: { supplier: tier.supplier, threshold_cents: tierCents, rate: tier.rate, since: tier.since },
  quarters, forgotten: q3.name, claimed: q2.name, open: openQuarter,
  credits, deposits: deposits.length, paid_since: { bills: paidInFull.length, first: firstPaid },
  suppliers,
  call: {
    move: find.move, detail: find.detail, kind: move.kind, house: { go: ok.go, needs_yes: ok.needsYes, why: ok.why },
    feed_called: `I called it: ${find.move} Expected ${usd(band[0])} to ${usd(band[1])} in the next ${MEASURE_AFTER_DAYS} days.`,
    feed_out: feedLineOut(call, null),
  },
  measured: { as_if: asIf, cents: read30.cents, says: read30.says, credited_cents: graded.creditedCents, landed: graded.landed, band_cents: band,
    q2_from: q2.end, q2_says: readQ2.says, q2_cents: readQ2.cents },
};

/** The figures, worked out afresh on import: scripts/learn/forgotten-rebate.test.mjs holds the data file to them. */
export const figures = out;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL("data/learn-forgotten-rebate.json", root), JSON.stringify(out, null, 1) + "\n");
  console.log(`${out.file.bill_lines} bill lines, ${out.file.bill_count} bills, ${out.file.suppliers} suppliers, ${out.file.first} to ${end}`);
  for (const q of quarters) console.log(`${q.name}: $${(q.spent_cents / 100).toFixed(2)} on ${q.bills} bills, ${q.state}${q.credit ? `, credited ${q.credit.when} (${q.credit_days} days)` : ""}${q.find ? `, ${q.find.detail}` : ""}`);
  console.log(`open: ${openQuarter.weeks} weeks, $${(openQuarter.per_week_cents / 100).toFixed(2)} a week, $${(openQuarter.short_cents / 100).toFixed(2)} short, ${openQuarter.days_left} days left`);
  console.log(`paid in full since the credit: ${paidInFull.length} bills, first ${JSON.stringify(firstPaid)}`);
  console.log(`call: ${JSON.stringify(out.call)}`);
  console.log(`measure as if ${asIf}: ${read30.says} (credited ${graded.creditedCents}); from ${q2.end}: ${readQ2.says}`);
}
