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

/** A made-up statement, tied to made-up printed balances (they must tie, or nothing is graded). */
// four made-up bills paid out, so each file reads as a checking account (lib/bank.js reads a file of
// almost only money in as a card statement, and the grader refuses one)
const BILLS = ["2026-10-02,MADE UP SUPPLY HOUSE,-41.10", "2026-10-03,MADE UP FUEL STOP,-52.20", "2026-10-04,MADE UP PHONE CO,-63.30", "2026-10-12,MADE UP INSURER,-74.40"];
function tied(lines, { from = "2026-10-01", to = "2026-11-30", opening = "1000.00" } = {}) {
  const read = readStatement(["Date,Description,Amount", ...BILLS, ...lines].join("\n"));
  assert.equal(read.cardStatement, false);
  const sum = read.rows.reduce((s, r) => s + r.cents, 0);
  const closing = ((100000 + sum) / 100).toFixed(2);
  const tie = tieOut(read, { opening, closing, from, to });
  assert.ok(tie.ok, tie.problems.join(" "));
  return { read, tie };
}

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
  const r = grade({ sealed: OWED, statement: tied(STATEMENT, { to: "2026-11-05" }) });
  const by = Object.fromEntries(r.items.map((i) => [i.line, i]));
  assert.equal(by[2].status, "collected");
  assert.equal(by[2].how, "deposit");
  assert.deepEqual(by[2].lines, [7]); // the file's own line: four bills and the header come first
  assert.equal(by[3].status, "collected");
  assert.equal(r.collected.cents, 45000 + 88000);
  assert.equal(r.collected.textedCents, 133000);
  assert.deepEqual(r.collected.count, { collected: 2, notYet: 1, unclear: 4 });
  assert.equal(by[8].status, "not yet");
  assert.equal(r.final, true);
  assert.deepEqual(r.window, { sealedOn: "2026-10-01", from: "2026-10-02", to: "2026-10-31" });
  assert.equal(WINDOW_DAYS.owed, 30);
});

test("two items of one amount are never matched to a name, even by one exact deposit", () => {
  const r = grade({ sealed: OWED, statement: tied(STATEMENT) });
  for (const line of [4, 5]) {
    const it = r.items.find((i) => i.line === line);
    assert.equal(it.status, "unclear");
    assert.equal(it.paidCents, 0);
    assert.match(it.why, /2 sealed items of this amount/);
  }
  // and two deposits of one amount for one item
  const one = { kind: "owed", sealedOn: "2026-10-01", items: [{ line: 1, cents: 45000, nameHash: h("Alex River") }] };
  const two = grade({ sealed: one, statement: tied(["2026-10-05,ZELLE FROM ALEX RIVER,450.00", "2026-10-09,ZELLE FROM ROB ELM,450.00"]) });
  assert.equal(two.items[0].status, "unclear");
});

test("a batched deposit is never matched, and a card batch net of fees never grades collected", () => {
  const r = grade({ sealed: OWED, statement: tied(STATEMENT) });
  const card = r.items.find((i) => i.line === 6);
  assert.notEqual(card.status, "collected");
  assert.equal(card.status, "unclear");
  // a batch of exactly the amount still never matches
  const exact = { kind: "owed", sealedOn: "2026-10-01", items: [{ line: 1, cents: 20000, nameHash: h("Pat Lee") }] };
  for (const desc of ["SQUARE INC DEPOSIT", "STRIPE TRANSFER", "BANKCARD MTOT DEP", "VENMO CASHOUT", "BRANCH DEPOSIT 3 ITEMS"]) {
    const g = grade({ sealed: exact, statement: tied([`2026-10-08,${desc},200.00`]) });
    assert.equal(g.items[0].status, "unclear", desc);
  }
});

test("a named deposit of the amount less 2.9% and $0.30 never grades collected", () => {
  const r = grade({ sealed: OWED, statement: tied(STATEMENT) });
  const it = r.items.find((i) => i.line === 7);
  assert.equal(it.status, "unclear");
  assert.match(it.why, /near the amount/);
});

test("a bare deposit, with no payer on it, is never matched", () => {
  const one = { kind: "owed", sealedOn: "2026-10-01", items: [{ line: 1, cents: 64000, nameHash: h("Ann Fir") }] };
  for (const desc of ["MOBILE CHECK DEPOSIT", "DEPOSIT", "REMOTE DEPOSIT CAPTURE", "ATM CHECK DEPOSIT"]) {
    const g = grade({ sealed: one, statement: tied([`2026-10-05,${desc},640.00`]) });
    assert.equal(g.items[0].status, "unclear", desc);
  }
  assert.equal(depositKind({ description: "MOBILE CHECK DEPOSIT" }), "bare");
  assert.equal(payerOf("ZELLE PAYMENT FROM ALEX RIVER"), "ALEX RIVER");
});

test("a 50% deposit on a sealed quote never grades collected", () => {
  const quotes = { kind: "quote", sealedOn: "2026-10-01", items: [{ line: 1, cents: 700000, nameHash: h("Dee Oak") }, { line: 2, cents: 200000, nameHash: h("Max Bay") }] };
  const r = grade({ sealed: quotes, statement: tied(["2026-10-20,ZELLE FROM DEE OAK,3500.00"], { to: "2026-12-05" }) });
  assert.equal(r.window.to, "2026-11-30");
  assert.equal(r.items[0].status, "unclear");
  assert.equal(r.items[0].paidCents, 0);
  assert.equal(r.items[1].status, "not yet");
  assert.equal(r.collected.cents, 0);
});

test("a deposit later returned, or from a payer who is not the name sealed, is unclear", () => {
  const one = { kind: "owed", sealedOn: "2026-10-01", items: [{ line: 1, cents: 45000, nameHash: h("Alex River") }] };
  const back = grade({ sealed: one, statement: tied(["2026-10-05,ZELLE FROM ALEX RIVER,450.00", "2026-10-07,ZELLE RETURNED PAYMENT,-450.00"]) });
  assert.equal(back.items[0].status, "unclear");
  const other = grade({ sealed: one, statement: tied(["2026-10-05,ZELLE FROM ROB ELM,450.00"]), hashName });
  assert.equal(other.items[0].status, "unclear");
  const same = grade({ sealed: one, statement: tied(["2026-10-05,ZELLE FROM ALEX RIVER,450.00"]), hashName });
  assert.equal(same.items[0].status, "collected");
  assert.equal(same.items[0].payerChecked, true);
});

test("a statement that ends before the window closes says nothing is final", () => {
  const one = { kind: "owed", sealedOn: "2026-10-01", items: [{ line: 1, cents: 45000, nameHash: h("Alex River") }] };
  const r = grade({ sealed: one, statement: tied(["2026-10-05,ZELLE FROM ALEX RIVER,450.00"], { to: "2026-10-15" }) });
  assert.equal(r.final, false);
  assert.equal(r.items[0].status, "unclear");
});

test("a statement that does not tie grades nothing; a sealed name is refused", () => {
  const read = readStatement("Date,Description,Amount\n2026-10-05,ZELLE FROM ALEX RIVER,450.00");
  const tie = tieOut(read, { opening: "0", closing: "999", from: "2026-10-01", to: "2026-10-31" });
  assert.throws(() => grade({ sealed: OWED, statement: { read, tie } }), /does not tie/);
  assert.throws(() => grade({ sealed: { ...OWED, items: [{ line: 1, cents: 100, name: "Alex River" }] }, statement: tied(STATEMENT) }), /never the name/);
  const card = readStatement(["Date,Description,Amount", "2026-10-05,MADE UP DINER,45.00", "2026-10-06,MADE UP GAS,30.00", "2026-10-07,MADE UP STORE,12.00"].join("\n"));
  const cardTie = tieOut(card, { opening: "0", closing: "-87.00", from: "2026-10-01", to: "2026-10-31" });
  assert.ok(cardTie.ok);
  assert.throws(() => grade({ sealed: OWED, statement: { read: card, tie: cardTie } }), /card statement/);
});

const EXPORT = `Customer,Invoice Date,Invoice #,Total,Balance,Status
Alex River,2026-09-01,1001,450.00,0.00,Paid
Jo Doe,2026-09-02,1002,300.00,0.00,Closed
Sam Vale,2026-09-03,1003,300.00,300.00,Overdue
Dee Oak,2026-10-25,1004,6900.00,0.00,Paid
Max Bay,2026-10-26,1005,2500.00,0.00,Paid`;

test("the invoicing export: only an invoice marked paid, in the window, is collected", () => {
  const read = readCustomers(EXPORT);
  const r = grade({ sealed: OWED, invoices: { read, asOf: "2026-10-30" }, hashName });
  const by = Object.fromEntries(r.items.map((i) => [i.line, i]));
  assert.equal(by[2].status, "collected");
  assert.equal(by[2].how, "invoice marked paid");
  assert.equal(by[4].status, "unclear"); // nothing owed, but "Closed" is not "Paid": a write-off clears a balance too
  assert.equal(by[5].status, "not yet");
  const late = grade({ sealed: OWED, invoices: { read, asOf: "2026-11-20" }, hashName });
  assert.equal(late.items.find((i) => i.line === 2).status, "unclear");
  assert.throws(() => grade({ sealed: OWED, invoices: { read, asOf: "2026-10-30" } }), /hashName/);
});

test("a quote is collected on one paid invoice of 80% to 150% of it, after the quote", () => {
  const quotes = { kind: "quote", sealedOn: "2026-10-01", items: [{ line: 1, cents: 700000, nameHash: h("Dee Oak") }, { line: 2, cents: 520000, nameHash: h("Max Bay") }] };
  const r = grade({ sealed: quotes, invoices: { read: readCustomers(EXPORT), asOf: "2026-12-01" }, hashName });
  assert.equal(r.items[0].status, "collected");
  assert.equal(r.items[0].paidCents, 690000);
  assert.equal(r.items[1].status, "unclear"); // $2,500 paid on a $5,200 quote: a part, or another job
  assert.equal(r.collected.cents, 690000);
});

test("the hold-back: the same seed gives the same draw, each pair split, and only with consent", () => {
  const items = OWED.items;
  const a = drawHoldBack(items, "seal-hash-abc", { consent: true });
  const b = drawHoldBack(items, "seal-hash-abc", { consent: true });
  assert.deepEqual(a, b);
  assert.equal(a.ran, true);
  assert.equal(a.held.length + a.texted.length, items.length);
  for (const pair of a.pairs.filter((p) => p.length === 2)) assert.equal(pair.filter((l) => a.held.includes(l)).length, 1);
  assert.deepEqual(a.pairs[0], [8, 3]); // largest first: $1,500 with $880
  const seeds = new Set(["s1", "s2", "s3", "s4", "s5", "s6"].map((s) => drawHoldBack(items, s, { consent: true }).held.join()));
  assert.ok(seeds.size > 1);
  const no = drawHoldBack(items, "seal-hash-abc");
  assert.equal(no.ran, false);
  assert.deepEqual(no.held, []);
  assert.throws(() => drawHoldBack(items, "", { consent: true }), /seed/);
});

test("caused is kept apart from collected: a range while anything is unclear, a point when nothing is", () => {
  const sealed = { kind: "owed", sealedOn: "2026-10-01",
    items: [{ line: 1, cents: 40000, nameHash: h("A One") }, { line: 2, cents: 10000, nameHash: h("B Two") },
      { line: 3, cents: 20000, nameHash: h("C Three") }, { line: 4, cents: 20001, nameHash: h("D Four") }] };
  const draw = { ran: true, held: [2, 4], texted: [1, 3], pairs: [[2, 1], [4, 3]] };
  const st = tied(["2026-10-05,ZELLE FROM A ONE,400.00", "2026-10-06,ZELLE FROM C THREE,200.00", "2026-10-07,ZELLE FROM D FOUR,200.01"]);
  const r = grade({ sealed: { ...sealed, draw }, statement: st });
  assert.equal(r.collected.textedCents, 60000);
  assert.equal(r.collected.heldCents, 20001);
  // texted collected 60000 of 60000; held collected 20001 of 30001: lift = 60000 - (20001/30001)*60000
  assert.equal(r.caused.cents, Math.round(60000 - (20001 / 30001) * 60000));
  assert.equal(r.caused.rateTexted, "2 of 2");
  assert.equal(r.caused.rateHeld, "1 of 2");
  assert.equal(r.caused.estimate, true);
  const none = grade({ sealed, statement: st });
  assert.equal(none.caused.cents, null);
  assert.match(none.caused.why, /No hold-back/);
  // an unclear item makes it a range, never a point
  const st2 = tied(["2026-10-05,ZELLE FROM A ONE,400.00", "2026-10-06,MOBILE CHECK DEPOSIT,200.00"]);
  const ranged = grade({ sealed: { ...sealed, draw }, statement: st2 });
  assert.equal(ranged.caused.cents, null);
  assert.ok(ranged.caused.lowCents < ranged.caused.highCents);
});

test("collected is never called direct", () => {
  const r = grade({ sealed: { ...OWED, draw: drawHoldBack(OWED.items, "x", { consent: true }) }, statement: tied(STATEMENT) });
  assert.doesNotMatch(JSON.stringify(r), /\bdirect\b/i);
});
