// lib/collected.js: the grader, on made-up statements and exports only. Every name, amount and date
// below is invented for the test; none is a client's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readStatement } from "./bank.js";
import { tieOut } from "./photo_statement.js";
import { readCustomers } from "./money.js";
import { drawHoldBack, grade, normName, payerOf, depositKind, WINDOW_DAYS } from "./collected.js";

const SALT = "made-up salt for the test";
const hashName = (n) => createHmac("sha256", SALT).update(n).digest("hex").slice(0, 32);
const h = (name) => hashName(normName(name));

// four made-up bills paid out, so each file reads as a checking account (lib/bank.js reads a file of
// almost only money in as a card statement, and the grader refuses one)
const BILLS = ["2026-10-02,MADE UP SUPPLY HOUSE,-41.10", "2026-10-03,MADE UP FUEL STOP,-52.20", "2026-10-04,MADE UP PHONE CO,-63.30", "2026-10-12,MADE UP INSURER,-74.40"];

/** A made-up statement, tied to made-up printed balances (they must tie, or nothing is graded). */
function tied(lines, { from = "2026-10-01", to = "2026-11-30", opening = "1000.00" } = {}) {
  const read = readStatement(["Date,Description,Amount", ...BILLS, ...lines].join("\n"));
  assert.equal(read.cardStatement, false);
  const sum = read.rows.reduce((s, r) => s + r.cents, 0);
  const closing = ((100000 + sum) / 100).toFixed(2);
  const tie = tieOut(read, { opening, closing, from, to });
  assert.ok(tie.ok, tie.problems.join(" "));
  return { read, tie };
}
const G = (args) => grade({ hashName, ...args });
const one = (cents, name, kind = "owed") => ({ kind, sealedOn: "2026-10-01", items: [{ line: 1, cents, nameHash: h(name) }] });

// the invented card fee: 2.9% and $0.30 [inference: an invented fee for the test]
const netOfFee = (cents) => Math.round(cents - cents * 0.029 - 30);

const OWED = {
  kind: "owed", sealedOn: "2026-10-01",
  items: [
    { line: 2, cents: 45000, nameHash: h("Alex River") },          // a Zelle from him, exact: collected
    { line: 3, cents: 88000, nameHash: h("Northwind Property Mgmt") }, // an ACH credit from them, exact: collected
    { line: 4, cents: 30000, nameHash: h("Jo Doe") },               // two items of $300 ...
    { line: 5, cents: 30000, nameHash: h("Sam Vale") },             // ... and one $300 deposit: never matched
    { line: 6, cents: 20000, nameHash: h("Pat Lee") },              // paid by card: only a batch net of fees comes in
    { line: 7, cents: 31500, nameHash: h("Kim Ash") },              // a Zelle of $315 less the fee: never matched
    { line: 8, cents: 150000, nameHash: h("Lou Park") },            // nothing comes: not yet
  ],
};
const STATEMENT = [
  "2026-10-01,ZELLE FROM LOU PARK,1500.00",            // the seal day: may have come before the text
  "2026-10-05,ZELLE FROM ALEX RIVER,450.00",
  "2026-10-06,ACH CREDIT NORTHWIND PROPERTY MGMT,880.00",
  "2026-10-07,ZELLE FROM JO DOE,300.00",
  `2026-10-08,SQUARE INC DEPOSIT,${(netOfFee(20000) / 100).toFixed(2)}`,
  `2026-10-09,ZELLE FROM KIM ASH,${(netOfFee(31500) / 100).toFixed(2)}`,
  "2026-10-10,HOME DEPOT,-212.40",
  "2026-10-11,TRANSFER FROM SAVINGS,1500.00",          // his own money: never a customer's
  "2026-11-03,ZELLE FROM LOU PARK,1500.00",            // after the window: not counted
];

test("a made-up statement grades to the cent", () => {
  const r = G({ sealed: OWED, statement: tied(STATEMENT) });
  const by = Object.fromEntries(r.items.map((i) => [i.line, i]));
  assert.equal(by[2].status, "collected");
  assert.equal(by[2].how, "deposit");
  assert.deepEqual(by[2].lines, [7]); // the file's own line: the header and four bills come first
  assert.equal(by[3].status, "collected");
  assert.equal(r.collected.cents, 45000 + 88000);
  assert.equal(r.collected.textedCents, 133000);
  assert.deepEqual(r.collected.count, { collected: 2, notYet: 1, unclear: 4 });
  assert.equal(by[8].status, "not yet");
  assert.equal(r.final, true);
  assert.deepEqual(r.window, { sealedOn: "2026-10-01", from: "2026-10-02", to: "2026-10-31" });
  assert.equal(WINDOW_DAYS.owed, 30);
});

test("two items of one amount are never matched to a name, even by one exact deposit from one of them", () => {
  const r = G({ sealed: OWED, statement: tied(STATEMENT) });
  for (const line of [4, 5]) {
    const it = r.items.find((i) => i.line === line);
    assert.equal(it.status, "unclear");
    assert.equal(it.paidCents, 0);
    assert.match(it.why, /2 sealed items of this amount/);
  }
  const two = G({ sealed: one(45000, "Alex River"), statement: tied(["2026-10-05,ZELLE FROM ALEX RIVER,450.00", "2026-10-09,ZELLE FROM ROB ELM,450.00"]) });
  assert.equal(two.items[0].status, "unclear");
});

test("a batched deposit is never matched, and a card batch net of fees never grades collected", () => {
  const r = G({ sealed: OWED, statement: tied(STATEMENT) });
  assert.equal(r.items.find((i) => i.line === 6).status, "unclear");
  for (const desc of ["SQUARE INC DEPOSIT", "STRIPE TRANSFER", "BANKCARD MTOT DEP", "VENMO CASHOUT", "BRANCH DEPOSIT 3 ITEMS"]) {
    const g = G({ sealed: one(20000, "Pat Lee"), statement: tied([`2026-10-08,${desc},200.00`]) });
    assert.equal(g.items[0].status, "unclear", desc);
  }
});

test("a named deposit of the amount less 2.9% and $0.30 never grades collected", () => {
  const r = G({ sealed: OWED, statement: tied(STATEMENT) });
  const it = r.items.find((i) => i.line === 7);
  assert.equal(it.status, "unclear");
  assert.match(it.why, /near the amount/);
});

test("a bare deposit, with no payer on it, is never matched", () => {
  for (const desc of ["MOBILE CHECK DEPOSIT", "DEPOSIT", "REMOTE DEPOSIT CAPTURE", "ATM CHECK DEPOSIT"]) {
    const g = G({ sealed: one(64000, "Ann Fir"), statement: tied([`2026-10-05,${desc},640.00`]) });
    assert.equal(g.items[0].status, "unclear", desc);
  }
  assert.equal(depositKind({ description: "MOBILE CHECK DEPOSIT" }), "bare");
  assert.equal(payerOf("ZELLE PAYMENT FROM ALEX RIVER"), "ALEX RIVER");
});

test("a 50% deposit on a sealed quote never grades collected, on that quote or on another of that size", () => {
  const quotes = { kind: "quote", sealedOn: "2026-10-01", items: [{ line: 1, cents: 700000, nameHash: h("Dee Oak") }, { line: 2, cents: 200000, nameHash: h("Max Bay") }] };
  const r = G({ sealed: quotes, statement: tied(["2026-10-20,ZELLE FROM DEE OAK,3500.00"], { to: "2026-12-15" }) });
  assert.equal(r.window.to, "2026-11-30");
  assert.equal(r.items[0].status, "unclear");
  assert.equal(r.items[0].paidCents, 0);
  assert.equal(r.items[1].status, "not yet");
  // the red team's input: Dee Oak's 50% deposit is exactly Max Bay's quote
  const clash = { kind: "quote", sealedOn: "2026-10-01", items: [{ line: 1, cents: 800000, nameHash: h("Dee Oak") }, { line: 2, cents: 400000, nameHash: h("Max Bay") }] };
  const c = G({ sealed: clash, statement: tied(["2026-10-20,ZELLE FROM DEE OAK,4000.00"], { to: "2026-12-15" }) });
  assert.equal(c.collected.cents, 0);
  assert.deepEqual(c.items.map((i) => i.status), ["unclear", "unclear"]);
});

test("a deposit of the amount from any other payer is never the item's", () => {
  for (const desc of ["ZELLE FROM ROB ELM", "REFUND JOHNSTONE SUPPLY", "WISETACK FUNDING"]) {
    const g = G({ sealed: one(41250, "Alex River"), statement: tied([`2026-10-05,${desc},412.50`]) });
    assert.equal(g.items[0].status, "unclear", desc);
  }
  assert.throws(() => grade({ sealed: OWED, statement: tied(STATEMENT) }), /hashName/);
});

test("a deposit followed by a debit of the same amount, however worded, is unclear", () => {
  for (const back of ["ZELLE RETURNED PAYMENT", "ADJUSTMENT"]) {
    const g = G({ sealed: one(45000, "Alex River"), statement: tied(["2026-10-05,ZELLE FROM ALEX RIVER,450.00", `2026-10-07,${back},-450.00`]) });
    assert.equal(g.items[0].status, "unclear", back);
  }
  const same = G({ sealed: one(45000, "Alex River"), statement: tied(["2026-10-05,ZELLE FROM ALEX RIVER,450.00"]) });
  assert.equal(same.items[0].status, "collected");
});

test("a statement that stops before 10 days past the window says nothing is final", () => {
  for (const to of ["2026-10-15", "2026-10-31", "2026-11-09"]) {
    const r = G({ sealed: one(45000, "Alex River"), statement: tied(["2026-10-14,ZELLE FROM ALEX RIVER,450.00"], { to }) });
    assert.equal(r.final, false, to);
    assert.equal(r.items[0].status, "unclear", to);
  }
  assert.equal(G({ sealed: one(45000, "Alex River"), statement: tied(["2026-10-14,ZELLE FROM ALEX RIVER,450.00"], { to: "2026-11-10" }) }).items[0].status, "collected");
});

test("a statement that does not tie, or a card statement, grades nothing; a sealed item holds no name", () => {
  const read = readStatement("Date,Description,Amount\n2026-10-05,ZELLE FROM ALEX RIVER,450.00");
  const tie = tieOut(read, { opening: "0", closing: "999", from: "2026-10-01", to: "2026-10-31" });
  assert.throws(() => G({ sealed: OWED, statement: { read, tie } }), /does not tie/);
  const card = readStatement(["Date,Description,Amount", "2026-10-05,MADE UP DINER,45.00", "2026-10-06,MADE UP GAS,30.00", "2026-10-07,MADE UP STORE,12.00"].join("\n"));
  const cardTie = tieOut(card, { opening: "0", closing: "-87.00", from: "2026-10-01", to: "2026-10-31" });
  assert.ok(cardTie.ok);
  assert.throws(() => G({ sealed: OWED, statement: { read: card, tie: cardTie } }), /card statement/);
  const st = tied(STATEMENT);
  assert.throws(() => G({ sealed: { ...OWED, items: [{ line: 1, cents: 100, nameHash: h("Alex River"), name: "Alex River" }] }, statement: st }), /never the name/);
  assert.throws(() => G({ sealed: { ...OWED, items: [{ line: 1, cents: 100, nameHash: h("Alex River"), customerName: "Alex River" }] }, statement: st }), /never the name/);
  assert.throws(() => G({ sealed: { ...OWED, items: [{ line: 1, cents: 100, nameHash: "Alex River" }] }, statement: st }), /salted hash/);
});

const EXPORT = `Customer,Invoice Date,Invoice #,Total,Balance,Status
Alex River,2026-09-01,1001,450.00,0.00,Paid
Jo Doe,2026-09-02,1002,300.00,0.00,Closed
Sam Vale,2026-09-03,1003,300.00,300.00,Overdue
Kim Ash,2026-09-04,1004,315.00,0.00,Paid
Kim Ash,2026-10-10,CM-1,-315.00,0.00,Paid
Dee Oak,2026-10-25,1005,6900.00,0.00,Paid
Max Bay,2026-10-26,1006,2500.00,0.00,Paid`;

test("the invoicing export: only an invoice marked paid, in an export taken inside the window, is collected", () => {
  const read = readCustomers(EXPORT);
  const r = G({ sealed: OWED, invoices: { read, asOf: "2026-10-30" } });
  const by = Object.fromEntries(r.items.map((i) => [i.line, i]));
  assert.equal(by[2].status, "collected");
  assert.equal(by[2].how, "invoice marked paid");
  assert.equal(by[4].status, "unclear"); // nothing owed, but "Closed" is not "Paid": a write-off clears a balance too
  assert.equal(by[5].status, "not yet");
  assert.equal(by[7].status, "unclear"); // marked paid, but a credit memo to the name cleared it
  assert.match(by[7].why, /credit/);
  for (const asOf of ["2026-11-20", "2026-10-01", "2026-09-15"]) {
    const g = G({ sealed: OWED, invoices: { read, asOf } });
    assert.equal(g.items.find((i) => i.line === 2).status, "unclear", asOf);
  }
});

test("a quote is collected on one paid invoice of 80% to 150% of it, in an export taken inside the window", () => {
  const quotes = { kind: "quote", sealedOn: "2026-10-01", items: [{ line: 1, cents: 700000, nameHash: h("Dee Oak") }, { line: 2, cents: 520000, nameHash: h("Max Bay") }] };
  const read = readCustomers(EXPORT);
  const r = G({ sealed: quotes, invoices: { read, asOf: "2026-11-30" } });
  assert.equal(r.items[0].status, "collected");
  assert.equal(r.items[0].paidCents, 690000);
  assert.equal(r.items[1].status, "unclear"); // $2,500 paid on a $5,200 quote: a part, or another job
  assert.equal(r.collected.cents, 690000);
  assert.equal(G({ sealed: quotes, invoices: { read, asOf: "2027-03-01" } }).items[0].status, "unclear");
});

test("the hold-back: the same seed gives the same draw, each pair split, and only with consent", () => {
  const items = OWED.items;
  const a = drawHoldBack(items, "seal-hash-abc", { consent: true });
  assert.deepEqual(a, drawHoldBack(items, "seal-hash-abc", { consent: true }));
  assert.deepEqual(a.held, drawHoldBack([...items].reverse(), "seal-hash-abc", { consent: true }).held);
  assert.equal(a.ran, true);
  assert.equal(a.held.length + a.texted.length, items.length);
  for (const pair of a.pairs.filter((p) => p.length === 2)) assert.equal(pair.filter((l) => a.held.includes(l)).length, 1);
  assert.deepEqual(a.pairs[0], [8, 3]); // largest first: $1,500 with $880
  const draws = new Set(["s1", "s2", "s3", "s4", "s5", "s6"].map((s) => drawHoldBack(items, s, { consent: true }).held.join()));
  assert.ok(draws.size > 1);
  const no = drawHoldBack(items, "seal-hash-abc");
  assert.equal(no.ran, false);
  assert.deepEqual(no.held, []);
  assert.throws(() => drawHoldBack(items, "", { consent: true }), /seed/);
  assert.throws(() => drawHoldBack(items, { seed: 1 }, { consent: true }), /seed/);
});

test("a hold-back the seed and consent don't draw is refused", () => {
  const st = tied(STATEMENT);
  assert.throws(() => G({ sealed: { ...OWED, draw: { ran: true, held: [2], texted: [3, 4, 5, 6, 7, 8] } }, statement: st }), /not the one/);
  const real = drawHoldBack(OWED.items, "seal-hash-abc", { consent: true });
  const other = real.texted.slice(0, real.held.length);
  assert.throws(() => G({ sealed: { ...OWED, draw: { ...real, held: other } }, statement: st }), /not the one/);
  assert.throws(() => G({ sealed: { ...OWED, draw: { ...real, consent: false } }, statement: st }), /not the one/);
});

// six made-up customers, so each half holds three
const SIX = ["Al One", "Bo Two", "Cy Three", "Di Four", "Ed Five", "Fay Six"];
const sixSealed = { kind: "owed", sealedOn: "2026-10-01",
  items: [60000, 50000, 40000, 30000, 20000, 10000].map((cents, i) => ({ line: i + 1, cents, nameHash: h(SIX[i]) })) };

test("caused is kept apart from collected, says it is an estimate, and is a range while anything is unclear", () => {
  const draw = drawHoldBack(sixSealed.items, "seal-hash-six", { consent: true });
  const sealed = { ...sixSealed, draw };
  const arm = (line) => (draw.held.includes(line) ? "held" : "texted");
  // every texted item pays; of the held, only the smallest
  const smallestHeld = Math.max(...draw.held);
  const paid = sixSealed.items.filter((it) => arm(it.line) === "texted" || it.line === smallestHeld);
  const st = tied(paid.map((it) => `2026-10-${String(4 + it.line).padStart(2, "0")},ZELLE FROM ${SIX[it.line - 1].toUpperCase()},${(it.cents / 100).toFixed(2)}`));
  const r = G({ sealed, statement: st });
  const At = sixSealed.items.filter((i) => arm(i.line) === "texted").reduce((s, i) => s + i.cents, 0);
  const Ah = sixSealed.items.filter((i) => arm(i.line) === "held").reduce((s, i) => s + i.cents, 0);
  const Ch = sixSealed.items.find((i) => i.line === smallestHeld).cents;
  assert.equal(r.collected.textedCents, At);
  assert.equal(r.collected.heldCents, Ch);
  assert.equal(r.caused.cents, Math.round(At - (Ch / Ah) * At));
  assert.equal(r.caused.rateTexted, "3 of 3");
  assert.equal(r.caused.rateHeld, "1 of 3");
  assert.equal(r.caused.estimate, true);
  assert.match(r.caused.why, /estimate/);
  const none = G({ sealed: sixSealed, statement: st });
  assert.equal(none.caused.cents, null);
  assert.match(none.caused.why, /No hold-back.*estimate/);
  // an unclear item makes it a range, never a point
  const st2 = tied(["2026-10-05,ZELLE FROM AL ONE,600.00", "2026-10-06,MOBILE CHECK DEPOSIT,150.00"]);
  const ranged = G({ sealed, statement: st2 });
  assert.equal(ranged.caused.cents, null);
  assert.ok(ranged.caused.unclearLowCents < ranged.caused.unclearHighCents);
  // fewer than three a half: no point figure
  const four = { kind: "owed", sealedOn: "2026-10-01", items: sixSealed.items.slice(0, 4) };
  const small = G({ sealed: { ...four, draw: drawHoldBack(four.items, "seal-hash-four", { consent: true }) }, statement: st });
  assert.equal(small.caused.cents, null);
  assert.match(small.caused.why, /Fewer than 3/);
});

test("collected is never called direct", () => {
  const r = G({ sealed: { ...OWED, draw: drawHoldBack(OWED.items, "x", { consent: true }) }, statement: tied(STATEMENT) });
  assert.doesNotMatch(JSON.stringify(r), /\bdirect\b/i);
});
