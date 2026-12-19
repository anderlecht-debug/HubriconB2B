// Measuring every kind of call (docs/history/SPEC.md sections 7.2 and 7.5, task 5e), on Henderson Supply,
// an invented example: each call is measured on the client's own files after it went out, and waits
// while those files do not reach the end of its thirty days. The rows added here are made up, for the
// test only.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyBundle } from "../assets/verify.js";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { costsFrom } from "./defense.js";
import { WORTH } from "./rules.js";
import { callFromFind, grade } from "./calls.js";
import { MEASURE_AFTER_DAYS, findAll, measure, runAgent } from "./agent.js";
import { cautiousRate, firstBuyRate } from "./attack.js";
import { memoryStore } from "./agent_store.js";

const { files, golden } = build();
// the old moves' machinery, kept on for its own tests until that code is taken out (lib/agent.js OWN_MOVES)
const henderson = () => ({
  setup: { ...JSON.parse(files[`${PREFIX}setup.json`]), own_moves: true },
  rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows,
  bills: importBills(files[`${PREFIX}supplier-bills.csv`]).rows,
  statement: readStatement(files[`${PREFIX}bank-statement.csv`]).rows,
  files: {},
});
const DAY = 86400000;
const dayNo = (d) => Date.parse(`${d}T00:00:00Z`) / DAY;
const OUT = "2026-12-01T15:00:00Z";             // the call went out the day after the fixed day
const END = "2026-12-31";                        // its thirty days end here
const base = henderson();
const { finds } = findAll(base, golden.fixed_day);
const findOf = (kind, who) => {
  const f = finds.find((x) => x.kind === kind && (who == null || x.who === who));
  assert.ok(f, `${kind}${who ? ` for ${who}` : ""} is among Henderson's finds`);
  return f;
};
const callOf = (f) => ({ ...callFromFind(f, { clientId: "henderson", directiveId: `t-${f.kind}`, issuedAt: "2026-11-30T15:00:00Z" }), out_at: OUT, find: f });
let line = 90000;
/** Made-up invoice lines after the call, plus one line on the window's last day so the file reaches it. */
const withInvoices = (inputs, rows) => ({ ...inputs, rows: [...inputs.rows, ...rows.map((r) => ({ line: line++, cents: Math.round(r.qty * r.unitCents), ...r })),
  { line: line++, who: "Joe's Diner", when: END, what: "Salsa, 1 gal, 4 ct", code: "SAL04", qty: 1, unitCents: 4940, cents: 4940, invoice: "MADE-UP-END" }] });
const withBills = (inputs, bills) => ({ ...inputs, bills: [...inputs.bills, ...bills.map((b) => ({ line: line++, credit: b.cents < 0, ...b })),
  { line: line++, supplier: "GULF COAST POULTRY", when: END, code: "CHK40", what: "Chicken thighs, 40 lb case", qty: 1, unitCents: 9000, cents: 9000, credit: false }] });

test("a call whose files do not reach the end of its thirty days waits, whatever its kind", () => {
  for (const kind of ["stale_price", "small_drop", "rebate", "price_creep", "slow_payer", "cross_sell"]) {
    assert.equal(measure(callOf(findOf(kind)), base, []), null, `${kind}: Henderson's files end on ${golden.fixed_day}`);
  }
});

test("a price call is graded on its own products, 6 weeks after against 6 weeks before, with lost orders against it", () => {
  // the find names the products whose price fell behind, and only those are read
  const f = findOf("stale_price");
  assert.ok(f.codes?.length && f.codes.every((c) => base.rows.some((r) => r.who === f.who && r.code === c)), JSON.stringify(f.codes));
  // made up: Elm Street Grill buys fryer oil (the repriced product) at $10 and salsa at $5; the call goes out Dec 1
  const call = { kind: "stale_price", out_at: OUT, evidence: { account: "Elm Street Grill" }, find: { kind: "stale_price", who: "Elm Street Grill", codes: ["FRY35"] } };
  const l = (when, code, qty, unitCents) => ({ line: line++, who: "Elm Street Grill", when, code, what: code === "FRY35" ? "Fryer oil, 35 lb jug" : "Salsa, 1 gal, 4 ct", qty, unitCents, cents: qty * unitCents, invoice: `ELM-${when}` });
  const was = [l("2026-09-01", "FRY35", 10, 1000), l("2026-11-10", "FRY35", 10, 1000), l("2026-11-24", "FRY35", 10, 1000), l("2026-11-24", "SAL04", 4, 500)];
  const end = (when) => ({ line: line++, who: "Joe's Diner", when, code: "SAL04", what: "Salsa, 1 gal, 4 ct", qty: 1, unitCents: 4940, cents: 4940, invoice: `END-${when}` });
  const world = (after, to = "2027-01-12") => ({ rows: [...was, ...after, end(to)] });
  // the same 20 jugs in the 6 weeks after, at $11: $1 more on 20 jugs is $20, counted at 30 days' worth ($14.29);
  // salsa's own new price is not the move's, so it adds nothing
  const kept = measure(call, world([l("2026-12-08", "FRY35", 10, 1100), l("2026-12-22", "FRY35", 10, 1100), l("2026-12-08", "SAL04", 4, 600)]), []);
  assert.equal(kept.cents, Math.round((2000 * 30) / 42));
  assert.equal(kept.says, "Elm Street Grill paid $20 more at the new prices in the 6 weeks since the call: $14 for 30 days.");
  assert.equal(kept.lines.length, 2, "only the repriced product's lines are read");
  // 15 jugs at $11 against 20 before: $15 more, less the 5 jugs that went away at $10 ($50), counts nothing
  const fewer = measure(call, world([l("2026-12-08", "FRY35", 10, 1100), l("2026-12-22", "FRY35", 5, 1100)]), []);
  assert.equal(fewer.cents, Math.round(((1500 - 5000) * 30) / 42));
  assert.equal(fewer.says, "Elm Street Grill paid $15 more at the new prices in the 6 weeks since the call, and $50 of orders went away against the 6 weeks before: it counts nothing.");
  assert.equal(grade({ band: [5, 20] }, fewer.cents).creditedCents, 0, "a raise that lost more orders than it gained adds nothing");
  // the old price, still: nothing realised
  assert.deepEqual(measure(call, world([l("2026-12-08", "FRY35", 10, 1000), l("2026-12-22", "FRY35", 10, 1000)]), []).says, "Elm Street Grill still pays the old prices.");
  // the files reach 30 days, not 6 weeks: it waits
  assert.equal(measure(call, world([l("2026-12-08", "FRY35", 10, 1100)], END), []), null);
  // a call sealed before the find named its products counts nothing, rather than every product the account buys
  assert.equal(measure({ ...call, find: { kind: "stale_price", who: "Elm Street Grill" } }, world([l("2026-12-08", "FRY35", 10, 1100)]), []).cents, 0);
});

test("a small drop is measured as its margin less the drive, against its usual thirty days; a delivery fee counts", () => {
  const f = findOf("small_drop");
  const mine = base.rows.filter((r) => r.who === f.who);
  const lastDay = mine.reduce((m, r) => (r.when > m ? r.when : m), "");
  const order = mine.filter((r) => r.when === lastDay).map((r) => ({ who: f.who, when: "2026-12-12", code: r.code, what: r.what, qty: r.qty, unitCents: r.unitCents, invoice: "MADE-UP-D1" }));
  const plain = measure(callOf(f), withInvoices(base, order), []);
  const fee = { who: f.who, when: "2026-12-12", code: "DELIV", what: "Delivery fee", qty: 1, unitCents: 9000, invoice: "MADE-UP-D1" };
  const withFee = measure(callOf(f), withInvoices(base, [...order, fee]), []);
  assert.equal(withFee.cents - plain.cents, 9000, "the fee line is margin, the drive is counted once");
  // the arithmetic, done here again: margin from the bills' costs, less one round trip at the setup's rate
  const a = base.setup.accounts.find((x) => x.name === f.who);
  const drive = Math.round(a.drive_minutes * 2 * base.setup.delivery.cost_per_drive_minute_usd * 100);
  const cost = costsFrom(base.bills);
  const margin = order.reduce((s, r) => s + r.qty * (r.unitCents - cost(r.code, r.when)), 0);
  const first = mine.reduce((m, r) => (r.when < m ? r.when : m), "9999");
  const days = Math.min(182, dayNo("2026-12-01") - dayNo(first));
  const usualRows = mine.filter((r) => dayNo("2026-12-01") - dayNo(r.when) < days);
  const usualNet = usualRows.reduce((s, r) => s + r.qty * (r.unitCents - cost(r.code, r.when)), 0) - drive * new Set(usualRows.map((r) => r.invoice)).size;
  assert.equal(plain.cents, margin - drive - Math.round((usualNet / days) * MEASURE_AFTER_DAYS));
  assert.match(withFee.says, new RegExp(`^After its deliveries, ${f.who} (earned|cost you) \\$[\\d,]+ in the 30 days since the call, against (earning|costing you) \\$[\\d,]+ in a usual 30 days\\.$`));
});

test("a rebate is measured on the supplier's credit after it, on the bills or on the statement", () => {
  const f = findOf("rebate", golden.rebate?.supplier ?? "GULF COAST POULTRY");
  const credit = withBills(base, [{ supplier: f.who, when: "2026-12-20", code: null, what: "Volume rebate 2026 Q3", qty: null, unitCents: null, cents: -92400 }]);
  assert.deepEqual(measure(callOf(f), credit, []), { cents: 92400, says: "Gulf Coast Poultry credited $924 since the call.", lines: [`credit|${f.who}|2026-12-20|-92400`] });
  // the credit is counted once: a later call for the same supplier does not read it again
  assert.equal(measure(callOf(f), credit, [], { claimed: new Set([`credit|${f.who}|2026-12-20|-92400`]) }).cents, 0);
  const g = grade(callOf(f), 92400);
  assert.equal(g.landed, true);
  assert.equal(g.creditedCents, Math.round(callOf(f).band[1] * 100), "credited at the promise, never above it");
  // paid by deposit instead: the statement names the supplier
  const deposit = { ...withBills(base, []), statement: [...base.statement, { line: line++, date: "2026-12-22", description: `${f.who} REBATE`, cents: 92400 }] };
  assert.equal(measure(callOf(f), deposit, []).cents, 92400);
  assert.deepEqual(measure(callOf(f), withBills(base, []), []), { cents: 0, says: "No credit from Gulf Coast Poultry since the call.", lines: [] });
});

test("a supplier's price creep is measured on the bills after it: the price held, times the quantity", () => {
  const f = findOf("price_creep");
  assert.ok(f.code && f.wasCents < f.nowCents, "the find carries the product and both prices");
  const held = withBills(base, [{ supplier: f.who, when: "2026-12-15", code: f.code, what: f.product, qty: 12, unitCents: f.wasCents, cents: 12 * f.wasCents }]);
  const m = measure(callOf(f), held, []);
  assert.equal(m.cents, (f.nowCents - f.wasCents) * 12);
  assert.match(m.says, /less than the raised price on the bills since the call\.$/);
  const still = withBills(base, [{ supplier: f.who, when: "2026-12-15", code: f.code, what: f.product, qty: 12, unitCents: f.nowCents, cents: 12 * f.nowCents }]);
  assert.deepEqual(measure(callOf(f), still, []), { cents: 0, says: "Fryer oil still costs the raised price." });
});

test("a slow payer is measured on the paid dates after it: the days faster, as cash freed at the cautious rate", () => {
  const f = findOf("slow_payer");
  // an invoice from before the call, paid inside its window 30 days after it was raised
  const paid = [{ who: f.who, when: "2026-11-16", code: "SAL04", what: "Salsa, 1 gal, 4 ct", qty: 4, unitCents: 4940, invoice: "MADE-UP-S1", due: "2026-12-16", paid: "2026-12-16" }];
  const inputs = withInvoices(base, paid);
  const m = measure(callOf(f), inputs, []);
  const orders = new Map();
  for (const r of inputs.rows.filter((x) => x.who === f.who)) orders.set(r.invoice, { ...(orders.get(r.invoice) ?? { cents: 0 }), when: r.when, paid: r.paid, cents: (orders.get(r.invoice)?.cents ?? 0) + r.cents });
  const os = [...orders.values()];
  const before = os.filter((o) => o.paid && o.paid <= "2026-12-01").sort((x, y) => (x.paid < y.paid ? -1 : 1)).slice(-6).map((o) => dayNo(o.paid) - dayNo(o.when)).sort((x, y) => x - y);
  const was = (before[2] + before[3]) / 2;
  const year = os.filter((o) => o.when <= "2026-12-01" && dayNo("2026-12-01") - dayNo(o.when) < 365).reduce((s, o) => s + o.cents, 0);
  assert.equal(m.cents, Math.round(((year / 365) * (was - 30) * WORTH.slow_payer.low) / 12));
  assert.match(m.says, new RegExp(`^${f.who} paid in 30 days since the call, against ${was} before\\. That frees about \\$[\\d,]+\\.$`));
  assert.deepEqual(measure(callOf(f), withInvoices(base, []), []), { cents: 0, says: `${f.who} has paid nothing since the call.` });
});

test("a cross-sell is measured on what the account bought of the offered product after it, above what would have come anyway", () => {
  const f = findOf("cross_sell");
  const bought = [{ who: f.who, when: "2026-12-08", code: f.item, what: f.product, qty: 20, unitCents: 4800, invoice: "MADE-UP-X1" }];
  // Henderson's own files: in the year before, 0 of 131 times did an account start buying a product most accounts buy
  // with no note; at the cautious end that is 2%, so 98% of the $960 counts, rounded down to the dollar
  const rate = firstBuyRate(base.rows.filter((r) => r.when <= "2026-12-01"), "2026-12-01");
  assert.deepEqual([rate.spells, rate.back], [131, 0]);
  // a cohort grade (lib/agent.js cohortResult): what it bought less what it might have bought anyway, the cautious rate of
  // starting with no note times what accounts like it spend on it in a month (the find's peer figure, a twelfth of a year)
  const m = measure(callOf(f), withInvoices(base, bought), []);
  const month = Math.floor(f.worth.high / 0.5 / 12), expected = Math.ceil(cautiousRate(rate) * month);
  assert.equal(m.actual, 96000);
  assert.equal(m.expected, expected);
  assert.equal(m.cents, 96000 - expected, "its grade can be below zero, and is settled with its month's offers together");
  assert.equal(m.cohort, true);
  assert.match(m.says, /^[^.]+ bought \$960 of fryer oil since the call\. Accounts in your files started on a product most of your accounts buy, with no note, 0 times in 131; /);
  assert.deepEqual([m.basis.basis, m.basis.spells, m.basis.back, m.basis.month_cents], ["first_buy", 131, 0, month]);
  const none = measure(callOf(f), withInvoices(base, []), []);
  assert.equal(none.actual, 0);
  assert.ok(none.cents < 0, "bought nothing: below what might have come anyway");
});

test("the agent keeps a due call waiting until its files arrive, then grades and seals it once", async () => {
  const store = memoryStore({ clients: { henderson: {
    setup: base.setup,
    invoices: { name: `${PREFIX}invoice-lines.csv`, rows: base.rows },
    bills: { name: `${PREFIX}supplier-bills.csv`, rows: base.bills },
    statement: { name: `${PREFIX}bank-statement.csv`, rows: base.statement },
  } } });
  const T0 = Date.parse(`${golden.fixed_day}T15:00:00Z`);
  await runAgent({ store, clientId: "henderson", trigger: "file", now: new Date(T0) });
  await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: new Date(T0 + 1.5 * DAY) });
  const creep = [...store.callsById.values()].find((c) => c.kind === "price_creep");
  assert.equal(creep.state, "out", "asking a supplier to hold a price is called once its stop window passes");
  const due = await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: new Date(T0 + (1.5 + MEASURE_AFTER_DAYS + 1) * DAY) });
  assert.ok(due.waiting.includes(creep.id));
  assert.equal(store.callsById.get(creep.id).state, "due");
  const dueLogs = store.logs.filter((l) => l.what === "due" && l.detail.call === creep.id);
  assert.equal(dueLogs.length, 1);
  assert.match(dueLogs[0].detail.why, /^waiting for files that reach 2027-01-0\d$/);
  // another hour, still no files: it waits again, and the log is not written twice
  await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: new Date(T0 + (1.5 + MEASURE_AFTER_DAYS + 1) * DAY + 3600000) });
  assert.equal(store.logs.filter((l) => l.what === "due" && l.detail.call === creep.id).length, 1);
  // the next bills arrive, reaching past the window, with the old price held
  const f = creep.find;
  const bills = store.inputsOf.henderson.bills.rows;
  bills.push({ line: 95001, supplier: f.who, when: "2026-12-20", code: f.code, what: f.product, qty: 20, unitCents: f.wasCents, cents: 20 * f.wasCents, credit: false });
  bills.push({ line: 95002, supplier: f.who, when: "2027-01-10", code: f.code, what: f.product, qty: 1, unitCents: f.wasCents, cents: f.wasCents, credit: false });
  const res = await runAgent({ store, clientId: "henderson", trigger: "file", now: new Date(T0 + (1.5 + MEASURE_AFTER_DAYS + 2) * DAY) });
  assert.ok(res.graded.includes(creep.id));
  const graded = store.callsById.get(creep.id);
  const measured = (f.nowCents - f.wasCents) * 20;
  assert.equal(graded.credited_cents, grade(graded, measured).creditedCents);
  assert.equal(graded.state, grade(graded, measured).landed ? "landed" : "missed");
  const v = verifyBundle(store.records.get("henderson"));
  assert.equal(v.status, "ok", JSON.stringify(v.problems));
  const again = await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: new Date(T0 + (1.5 + MEASURE_AFTER_DAYS + 3) * DAY) });
  assert.ok(!again.graded.includes(creep.id), "credited once");
});
