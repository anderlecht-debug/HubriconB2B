// Counterexamples to the grading that decides the money-back promise (docs/history/SPEC.md section 0.6):
// the first $1,000 is refunded unless the calls of the first 30 days are graded as proving $1,000 on
// the client's own files (lib/agent.js measure, lib/calls.js grade, golive.py month_proof, which
// sums the credited cents of the calls graded "landed"). A grader that credits what would have
// happened anyway takes a refund away from a client who was owed it.
//
// Everything here runs on Henderson Supply, an invented example, plus rows made up for the test.
// "The null world" is a world where no call does anything: every account goes on as its own files
// say it does (its own gaps, its own orders, its own payment days, prices and costs unchanged).
//
// READ THIS BEFORE CHANGING A TEST. These tests pin behaviour that is WRONG today, so that it is
// written down and cannot drift unseen. Each one asserts that the grader credits money the call did
// not make. When the grader is fixed (a model or measurement change: re-run engine/bench on seeds
// 101/202/303 and 404/505/606 first, per CLAUDE.md), the matching test here fails: flip its
// assertion to the fixed behaviour in the same pull request. Never weaken one to make it pass.
//   node --test lib/grading.counterexamples.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { quietComeBackRate } from "./attack.js";
import { ordersOf } from "./firstrun.js";
import { callFromFind, grade } from "./calls.js";
import { COHORT_KINDS, capOf, findAll, measure, sealedAs, settleCohorts } from "./agent.js";

const DAY = 86400000;
const dayNo = (d) => Date.parse(`${d}T00:00:00Z`) / DAY;
const isoDay = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const FEE_CENTS = 100000;                                    // data/offer.json proven_to_charge_usd, $1,000
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const { files, golden } = build();
const FIXED = golden.fixed_day;                              // 2026-11-30
const base = {
  setup: JSON.parse(files[`${PREFIX}setup.json`]),
  rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows,
  bills: importBills(files[`${PREFIX}supplier-bills.csv`]).rows,
  statement: readStatement(files[`${PREFIX}bank-statement.csv`]).rows,
  files: {},
};
const { finds, credits } = findAll(base, FIXED);
const findOf = (kind, who) => {
  const f = finds.find((x) => x.kind === kind && (who == null || x.who === who));
  assert.ok(f, `${kind}${who ? ` for ${who}` : ""} is among Henderson's finds`);
  return f;
};
const callOn = (f, out, extra = {}) => ({ ...callFromFind(f, { clientId: "henderson", directiveId: `cx-${f.kind}-${f.who}`, issuedAt: out }), out_at: out, find: f, ...extra });
const graded = (call, inputs) => { const m = measure(call, inputs, credits); return { m, g: m ? grade(call, m.cents) : null }; };
const byAcct = ordersOf(base.rows);
const lastCost = new Map(); for (const b of base.bills) if (!b.credit && b.code) lastCost.set(b.code, b);
const supplierOf = new Map(); for (const b of base.bills) if (b.code) supplierOf.set(b.code, b.supplier);
let line = 800000;

/**
 * The null world for one seed. An active account keeps ordering at gaps drawn from its own last 20,
 * each order a copy of one of its own last 12 (quantities scaled 0.92 to 1.08, its prices unchanged),
 * paid at one of its own last 12 payment lags. An account past 1.5 of its usual gap (Acme Foods, the
 * slipping one) comes back on its own with probability `slipBack`, on a day drawn from Dec 1 to 20,
 * then at its own rhythm; one past 3 gaps (lost) comes back with probability 0.1. Each Monday the
 * supplier bills what sold the week before, at the last cost billed. No call changes any of it.
 */
function nullWorld(seed, { slipBack = 0.5, until = "2027-01-10" } = {}) {
  const r = rng(seed); const pick = (xs) => xs[Math.floor(r() * xs.length)];
  const rows = []; let inv = 0;
  for (const [who, os] of byAcct) {
    if (os.length < 3) continue;
    const last = os[os.length - 1];
    const gaps = os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when)).slice(-20);
    const usual = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
    const idle = dayNo(FIXED) - dayNo(last.when);
    let next;
    if (idle > 3 * usual) { if (r() >= 0.1) continue; next = dayNo(FIXED) + 1 + Math.floor(r() * 30); }
    else if (idle > 1.5 * usual) { if (r() >= slipBack) continue; next = dayNo(FIXED) + 1 + Math.floor(r() * 20); }
    else next = dayNo(last.when) + pick(gaps);
    const lags = os.filter((o) => o.paid).slice(-12).map((o) => dayNo(o.paid) - dayNo(o.when));
    const past = base.rows.filter((x) => x.who === who);
    const invoices = [...new Set(past.map((x) => x.invoice))].slice(-12);
    for (; next <= dayNo(until); next += pick(gaps)) {
      if (next <= dayNo(FIXED)) continue;
      const chosen = pick(invoices), scale = 0.92 + r() * 0.16, paid = next + (lags.length ? pick(lags) : 30), no = `NULL-${seed}-${inv++}`;
      for (const x of past.filter((p) => p.invoice === chosen)) {
        const qty = Math.max(1, Math.round(x.qty * scale));
        rows.push({ ...x, line: line++, when: isoDay(next), invoice: no, qty, cents: qty * x.unitCents, due: isoDay(next + 30), paid: paid <= dayNo(until) ? isoDay(paid) : null });
      }
    }
  }
  const week = new Map();
  for (const x of rows) { const w = dayNo(x.when) - ((dayNo(x.when) - dayNo("2025-06-02")) % 7); const k = `${w}|${x.code}`; week.set(k, (week.get(k) ?? 0) + x.qty); }
  const bills = [];
  for (const [k, qty] of week) {
    const [w, code] = k.split("|"); const c = lastCost.get(code); const when = isoDay(+w + 7);
    if (c && when <= until) bills.push({ line: line++, supplier: supplierOf.get(code), when, code, what: c.what, qty, unitCents: c.unitCents, cents: qty * c.unitCents, credit: false });
  }
  return { ...base, rows: [...base.rows, ...rows], bills: [...base.bills, ...bills] };
}

/**
 * Every Henderson find, out on `out` and graded in `world`: the cents month_proof would count. As the agent does it
 * (lib/agent.js runAgent): a come-back kind (COHORT_KINDS) is measured as its orders less what its state orders with
 * no note, and settled with the month's calls of its kind together (settleCohorts); every other kind is graded alone.
 */
function provenIn(world, out) {
  let cents = 0; const landed = [], cohort = [];
  for (const f of finds) {
    const call = { ...sealedAs(f, callOn(f, out), { rows: base.rows, asOf: FIXED }), state: "due" };
    if (COHORT_KINDS.includes(f.kind)) {
      const m = measure(call, world, credits);
      if (m) cohort.push({ ...call, excess_cents: m.excess, noise_cents: m.noise });
      continue;
    }
    const { g } = graded(call, world);
    if (g?.landed && g.creditedCents > 0) { cents += g.creditedCents; landed.push(f.kind); }
  }
  for (const s of settleCohorts(cohort, { at: "2027-06-01T00:00:00Z" })) if (s.landed) { cents += s.credited; landed.push(s.call.kind); }
  return { cents, landed };
}
const falseProofs = (seeds, out, opts) => seeds.filter((s) => provenIn(nullWorld(s, opts), out).cents >= FEE_CENTS).length;
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

// ------------------------------------------------------------------ the null world --

test("null world, calls out Dec 1: no seed proves $1,000 (the grader is not fooled at the find's own day)", () => {
  assert.equal(falseProofs(SEEDS.slice(0, 6), "2026-12-01T15:00:00Z", { slipBack: 1 }), 0);
});

test("null world, Acme stays quiet: no seed proves $1,000 whenever the calls go out", () => {
  assert.equal(falseProofs(SEEDS.slice(0, 6), "2026-12-08T15:00:00Z", { slipBack: 0 }), 0);
});

test("null world, calls out Dec 8 and Acme returns on its own: no seed proves $1,000 (fixed 2026-12-13, the cohort)", () => {
  // measured 2026-12-11 with this generator: seeds 1..12 gave 7 of 12 at $3,389.83 each (the band top) with no call doing
  // anything, crediting (1 - rate) of Acme's return at a rate read from 2 spells. Since 2026-12-13 a come-back call is its
  // orders less what its state orders with no note, at the cautious end, settled with its month's calls of the kind
  // (lib/agent.js cohortResult, settleCohorts): Acme's natural return no longer proves the fee on any seed
  assert.equal(falseProofs(SEEDS, "2026-12-08T15:00:00Z", { slipBack: 1 }), 0);
});

// --------------------------------------------- the come-back rate jumps from 90% to 0% --

test("the old come-back rate, retired from grading on 2026-12-13: pooled over every account's gaps, it falls off a cliff", () => {
  // kept to show why it went: the cohort reads each account against its own rhythm instead (lib/attack.js seriesShare)
  const at = (from, gap) => quietComeBackRate(base.rows.filter((r) => r.when <= from), gap, from);
  // Acme's gap on the day the call goes out: 22 days on Dec 4, 24 on Dec 6
  assert.deepEqual(at("2026-12-04", 22), { rate: 0.9, spells: 20, back: 18 }, "the 21-day accounts' normal gaps count as quiet spells");
  assert.deepEqual(at("2026-12-06", 24), { rate: 0, spells: 2, back: 0 }, "two days later: a rate of 0% from 2 spells (the lost account and a won-back one)");
});

test("the same natural return is worth nothing, whichever day the owner said yes (fixed 2026-12-13, the cohort)", () => {
  const f = findOf("slipping", "Acme Foods");
  const usual = base.rows.filter((r) => r.who === "Acme Foods" && r.when === "2026-11-12");
  assert.ok(usual.length, "Acme's last order before the fixed day");
  // Acme comes back by itself on Dec 10 and keeps its 9-day rhythm: the call did nothing
  const back = ["2026-12-10", "2026-12-19", "2026-12-28", "2027-01-06"].flatMap((when, k) =>
    usual.map((x) => ({ ...x, line: line++, when, invoice: `BACK-${k}`, paid: null })));
  const end = { who: "Joe's Diner", whoNo: "C-1002", when: "2027-01-08", code: "SAL04", what: "Salsa, 1 gal, 4 ct", qty: 1, unitCents: 4940, cents: 4940, invoice: "BACK-END", line: line++ };
  const world = { ...base, rows: [...base.rows, ...back, end] };
  // measured 2026-12-11: $0 credited out on Dec 4, $1,000+ out on Dec 8, for the same return that came anyway. Now each is
  // its orders less what its state orders with no note, at the cautious end, settled as its month's one call of the kind
  for (const out of ["2026-12-04T15:00:00Z", "2026-12-08T15:00:00Z"]) {
    const call = { ...sealedAs(f, callOn(f, out), { rows: base.rows, asOf: FIXED }), state: "due" };
    const m = measure(call, world, credits);
    const [s] = settleCohorts([{ ...call, excess_cents: m.excess, noise_cents: m.noise }], { at: "2027-06-01T00:00:00Z" });
    assert.equal(s.credited, 0, `out ${out.slice(0, 10)}: ${s.credited / 100} credited for a return that came anyway`);
    assert.equal(s.landed, false);
  }
});

// --------------------------------------------------------- the same dollars twice --

test("one order is credited once: a reminder and a cross-sell on the same account (fixed 2026-12-13)", () => {
  const slip = findOf("slipping", "Acme Foods");
  const cs0 = findOf("cross_sell");
  const cs = { ...cs0, who: "Acme Foods", item: "TOM10", product: "Diced tomatoes, #10, 6 ct", move: "Offer Acme Foods diced tomatoes." };
  const out = "2026-12-08T15:00:00Z";
  const csCall = callOn(cs, out, { evidence: { ...callFromFind(cs0, { clientId: "henderson", directiveId: "e", issuedAt: out }).evidence, account: "Acme Foods" } });
  // one return order on Dec 15, with $600 of the offered product in it, and the file reaching Jan 7
  const order = [
    { who: "Acme Foods", whoNo: "C-1001", when: "2026-12-15", code: "TOM10", what: "Diced tomatoes, #10, 6 ct", qty: 20, unitCents: 3000, cents: 60000, invoice: "TWICE-1", line: line++ },
    { who: "Acme Foods", whoNo: "C-1001", when: "2026-12-15", code: "FRY35", what: "Fryer oil, 35 lb jug", qty: 40, unitCents: 4530, cents: 181200, invoice: "TWICE-1", line: line++ },
    { who: "Joe's Diner", whoNo: "C-1002", when: "2027-01-07", code: "SAL04", what: "Salsa, 1 gal, 4 ct", qty: 1, unitCents: 4940, cents: 4940, invoice: "TWICE-END", line: line++ },
  ];
  const world = { ...base, rows: [...base.rows, ...order] };
  // graded alone, each would take the tomatoes: that was the counterexample
  const alone = measure(csCall, world, credits);
  assert.ok(alone.actual === 60000 && alone.lines.length === 1, "the cross-sell alone reads the tomato line");
  // the oldest is graded first and its lines are its own; the other reads what is left (lib/agent.js runAgent, "Once")
  const a = measure(callOn(slip, out), world, credits);
  assert.ok(a.lines.length === 2 && a.actual === 241200, "the reminder reads the whole order");
  const b = measure(csCall, world, credits, { claimed: new Set(a.lines) });
  assert.ok(b.actual === 0 && b.lines.length === 0 && b.says.startsWith("Acme Foods has not bought diced tomatoes since the call."), "the tomatoes are the reminder's already");
  // and the other way round: a cross-sell graded first keeps the tomatoes, and the reminder counts only the oil
  const a2 = measure(callOn(slip, out), world, credits, { claimed: new Set(alone.lines) });
  assert.ok(a2.lines.length === 1 && a2.actual === 181200, `${a2.actual}`);
});

// ------------------------------------------------ sales counted as money made --

test("COUNTEREXAMPLE a cross-sell counts the sale above its baseline, and a swap still counts", () => {
  // the founder chose sales over margin on 2026-12-13 (the promise now says "in sales or savings"), so a sale counted
  // at the sale is the rule; what is still wrong is that a product it stopped buying in exchange is not taken off
  const f = findOf("cross_sell", "Trinity Groves Noodle House");
  const out = "2026-12-01T15:00:00Z";
  const mine = base.rows.filter((r) => r.who === f.who);
  const last = mine.reduce((m, r) => (r.when > m ? r.when : m), "");
  const dropped = mine.find((r) => r.when === last);
  // it starts buying 20 jugs of fryer oil and stops buying one of its usual products of about the same value
  const sold = { who: f.who, whoNo: dropped.whoNo, when: "2026-12-10", code: "FRY35", what: "Fryer oil, 35 lb jug", qty: 20, unitCents: 4530, cents: 90600, invoice: "SWAP-1", line: line++ };
  const end = { who: "Joe's Diner", whoNo: "C-1002", when: "2026-12-31", code: "SAL04", what: "Salsa, 1 gal, 4 ct", qty: 1, unitCents: 4940, cents: 4940, invoice: "SWAP-END", line: line++ };
  const call = { ...callOn(f, out), state: "due" };
  const m = measure(call, { ...base, rows: [...base.rows, sold, end] }, credits);
  const [s] = settleCohorts([{ ...call, excess_cents: m.excess, noise_cents: m.noise }], { at: "2027-06-01T00:00:00Z" });
  const cost = lastCost.get("FRY35").unitCents * 20;
  assert.equal(m.actual, 90600, "the sale counts as the sale");
  assert.ok(m.expected > 0 && m.excess === 90600 - m.expected, "less what it might have bought anyway");
  assert.ok(s.credited <= capOf(call), "never above the promise, less the cohort's own swing");
  assert.ok(s.credited > 90600 - cost, `${s.credited / 100} credited; the margin on it is $${(90600 - cost) / 100}`);
  assert.ok(s.landed, "and landed, though the account stopped buying something else");
});

// --------------------------------------- money that came for another reason --

test("COUNTEREXAMPLE any deposit naming the supplier is graded as the claimed rebate", () => {
  const f = findOf("rebate");
  const out = "2026-12-01T15:00:00Z";
  const refund = { line: line++, date: "2026-12-15", description: "ACH CREDIT GULF COAST POULTRY REFUND DAMAGED CASES", cents: 95000 };
  const { g } = graded(callOn(f, out), { ...base, statement: [...base.statement, refund], bills: [...base.bills, { line: line++, supplier: "GULF COAST POULTRY", when: "2026-12-31", code: "CHK40", what: "Chicken thighs, 40 lb case", qty: 1, unitCents: 9330, cents: 9330, credit: false }] });
  assert.ok(g.landed && g.creditedCents === 92400, `a refund for damaged cases proves the $924 rebate (${g.creditedCents / 100})`);
});

test("COUNTEREXAMPLE a supplier's price falling on its own is graded as the call's", () => {
  const f = findOf("price_creep");
  const out = "2026-12-01T15:00:00Z";
  // fryer oil falls back to its old cost market-wide; nobody asked
  const weeks = ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"].map((when) =>
    ({ line: line++, supplier: "LONE STAR OILS", when, code: "FRY35", what: "Fryer oil, 35 lb jug", qty: 150, unitCents: f.wasCents, cents: 150 * f.wasCents, credit: false }));
  const { g } = graded(callOn(f, out), { ...base, bills: [...base.bills, ...weeks] });
  assert.ok(g.landed && g.creditedCents > 0, `credited ${g.creditedCents / 100}`);
});

test("COUNTEREXAMPLE an across-the-board price list update is graded as the stale-price call's", () => {
  const f = findOf("stale_price", "Pecan Street Kitchen");
  const out = "2026-12-01T15:00:00Z";
  // on Dec 2 Henderson raises every account 6%, called or not; Pecan Street's next 6 weeks are its last 6 at the new
  // list, so no order goes away, and the file reaches the end of the 6 weeks a price call is graded over
  const mine = base.rows.filter((r) => r.who === f.who && dayNo("2026-12-01") - dayNo(r.when) < 42 && r.when <= "2026-12-01");
  const pecan = mine.map((r) => ({ ...r, line: line++, when: isoDay(dayNo(r.when) + 42), invoice: `LIST-${r.invoice}`,
    unitCents: Math.round(r.unitCents * 1.06), cents: Math.round(r.unitCents * 1.06) * r.qty }));
  const end = { who: "Joe's Diner", whoNo: "C-1002", when: "2027-01-12", code: "SAL04", what: "Salsa, 1 gal, 4 ct", qty: 1, unitCents: 4940, cents: 4940, invoice: "LIST-END", line: line++ };
  const { g } = graded(callOn(f, out), { ...base, rows: [...base.rows, ...pecan, end] });
  assert.ok(g.landed, `credited ${g.creditedCents / 100}, though every account not called rose the same 6%`);
});

test("COUNTEREXAMPLE a small drop that orders less in a slow season is graded as the delivery-fee call's", () => {
  const f = findOf("small_drop", "Lakeview Snack Bar");
  const out = "2026-12-01T15:00:00Z";
  const usual = base.rows.filter((r) => r.who === f.who && r.when === FIXED);
  // the lake is quiet in December: two drops instead of its weekly four, no fee, no new price
  const two = ["2026-12-07", "2026-12-21"].flatMap((when) => usual.map((r) => ({ ...r, line: line++, when, invoice: `SLOW-${when}` })));
  const end = { who: "Joe's Diner", whoNo: "C-1002", when: "2026-12-31", code: "SAL04", what: "Salsa, 1 gal, 4 ct", qty: 1, unitCents: 4940, cents: 4940, invoice: "SLOW-END", line: line++ };
  const bills = [...base.bills, { line: line++, supplier: "BRAZOS MILLING", when: "2026-12-31", code: "FLR50", what: "Flour, 50 lb bag", qty: 1, unitCents: lastCost.get("FLR50").unitCents, cents: lastCost.get("FLR50").unitCents, credit: false }];
  const { g } = graded(callOn(f, out), { ...base, rows: [...base.rows, ...two, end], bills });
  assert.ok(g.landed, `credited ${g.creditedCents / 100}`);
});
