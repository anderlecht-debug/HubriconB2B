// money_on_the_table, byte for byte: the quotes list (docs/offer/WORTH_1000.md, build job 1) changed
// lib/money.js, which the live connector reads through. This holds the connector's answer, and the
// invoice rows lib/mcp/check.js reads, to what they were before that change on every made-up file and
// typed list the tests already use (each output kept as its SHA-256, so every byte counts). The one change allowed is named in its own test below: a file of
// quotes alone is no longer read as money owed.
//   npm test                                   checks
//   UPDATE_GOLDEN=1 node --test lib/mcp/money_unchanged.test.mjs   rewrites the golden (only with a reason)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { moneyOnTableAnswer } from "./moves.js";
import { readCustomers } from "../money.js";

const root = new URL("../../", import.meta.url);
const file = (p) => readFileSync(new URL(p, root), "utf8");
const GOLDEN = new URL("money_unchanged.golden.json", import.meta.url);
const sha = (s) => createHash("sha256").update(s).digest("hex");
const csv = (head, rows) => `${head}\n${rows.join("\n")}\n`;

// every made-up export in the repo's fixtures before the quotes list (the quotes file it added is tested below)
const NEW = new Set(["scripts/fixtures/money/MADE-UP-shop-quotes.csv"]);
const FILES = ["scripts/fixtures/invoices/", "scripts/fixtures/money/", "scripts/fixtures/mcp/"]
  .flatMap((d) => readdirSync(new URL(d, root)).filter((f) => f.endsWith(".csv")).sort().map((f) => d + f)).filter((f) => !NEW.has(f));
// the exports written inline in lib/money.test.mjs and lib/mcp/moves.test.mjs
const lawn = (years) => { const out = []; for (const y of years) for (let w = 0; w < (years.length > 1 ? 30 : 28); w++) out.push(`Lee,${new Date(Date.UTC(+y, 2, 1 + 7 * w)).toISOString().slice(0, 10)},45.00,0`); out.push("Other,2026-12-20,100.00,0"); return out; };
const INLINE = [
  csv("Customer,Date,Total,Balance", ["Smith Roofing Job,2026-01-05,5000.00,0", "Smith Roofing Job,2026-01-12,5000.00,0", "Smith Roofing Job,2026-01-19,5000.00,0", "Other,2026-11-20,100.00,0"]),
  csv("Customer,Date,Total,Balance", lawn(["2025", "2026"])),
  csv("Customer,Date,Total,Balance", lawn(["2026"])),
  csv("Invoice #,Customer,Date,Item,Line Total,Balance Due", ["1001,Ann Lee,2026-01-05,Parts,300.00,500.00", "1001,Ann Lee,2026-01-05,Labor,200.00,500.00"]),
  csv("Invoice Date,Customer Name,Amount Requested,Amount Paid,Status", ["2026-01-05,Bo Diaz,4500.00,4000.00,Partially paid"]),
  csv("Date,Transaction type,Num,Name,Due date,Amount,Open balance", ["2026-01-05,Invoice,1,Cy Ray,2026-02-04,850.00,850.00", "2026-02-10,Payment,,Cy Ray,,-100.00,-100.00", "2026-01-07,Invoice,2,Di Fox,2026-02-06,200.00,200.00", "2026-01-20,Credit Memo,,Di Fox,,-200.00,-200.00"]),
  csv("Customer,Invoice Date,Due Date,Total,Balance", ["Ann,2026-11-30,2026-12-30,800.00,800.00", "Bo,2026-10-01,2026-10-31,300.00,300.00"]),
  csv("Customer,Date,Total,Balance", ["Ann,2026-11-20,100.00,100.00", "Bo,2026-10-20,100.00,100.00"]),
  csv("Customer,Date,Type,Total,Balance", ["Ann,2026-01-05,Repair,200.00,200.00", "Bo,2026-01-06,Install,900.00,0"]),
  csv("Customer,Date,Total,Outstanding balance", ["Ann,2026-01-05,200.00,150.00"]),
  "Date,Description,Amount\n2026-01-01,DEPOSIT,10.00\n",
  "Date,Description,Amount\n2026-01-05,A/C tune-up,89.00\n",
  csv("Customer,Date,Total,Balance", ["Lou Ng,2026-01-05,200.00,200.00", "Lou Ng,2026-02-05,-200.00,-200.00"]),
  csv("Customer,Date,Total,Paid", ["Ann,2026-01-05,600.00,Yes", "Bo,2026-01-05,300.00,No"]),
  csv("Customer,Date,Total,Paid,Status", ["Ann,2026-01-05,600.00,2026-01-09,Paid"]),
  csv("Customer,Date,Job,Total,Balance", ["Ann,2026-10-01,#1,450.00,450.00"]),
  // estimates inside an invoice export, by status and by Type: left off money owed before and after
  csv("Customer,Date,Total,Balance,Status", ["Ann,2026-10-01,450.00,450.00,Sent", "Bo,2026-09-01,7200.00,7200.00,Estimate", "Cy,2026-09-02,300.00,0,Quote", "Di,2026-09-03,90.00,90.00,Declined"]),
  csv("Date,Type,Num,Name,Due date,Amount,Open balance", ["2026-09-01,Invoice,1,Cy Ray,2026-10-01,850.00,850.00", "2026-09-05,Estimate,2,Bo Diaz,,7200.00,7200.00"]),
];
const TYPED = [
  "Johnson 450\nhello",
  "Johnson 450",
  "Johnson 450\nApt 12 Jones 300\n$450 Paul\nLinda Ortiz $640 tune-up\nMrs. Patel, 1,200.50, roof leak\n1.2k Smith\nhello",
  "Johnson 450 214-555-1234\nRoom 101 Smith 75\nfoo 12 bar 30 baz",
  "Johnson 450\nLinda Ortiz $640 tune-up",
  "hello",
];
const DAYS = ["2026-12-01T15:00:00Z", "2026-07-01T12:00:00Z"];
const SIGN = [{}, { owner_name: "Sam", business: "Sam's A/C", file_name: "year.csv", pay_link: "https://square.link/u/x" }];

function answer(args, now) {
  try {
    const r = moneyOnTableAnswer(args, { now: () => new Date(now) });
    return sha(JSON.stringify(r));
  } catch (err) {
    return `ERROR ${err.message}`;
  }
}
function rowsOf(text) {
  try { return sha(JSON.stringify(readCustomers(text).rows)); } catch (err) { return `ERROR ${err.message}`; }
}
function all() {
  const out = {};
  for (const [name, text] of [...FILES.map((f) => [f, file(f)]), ...INLINE.map((t, i) => [`inline ${i + 1}`, t])]) {
    out[`rows · ${name}`] = rowsOf(text);
    for (const now of DAYS) for (const [k, sign] of SIGN.entries()) out[`csv · ${name} · ${now} · sign ${k}`] = answer({ csv: text, ...sign }, now);
  }
  for (const [i, t] of TYPED.entries()) for (const now of DAYS) for (const [k, sign] of SIGN.entries()) out[`typed ${i + 1} · ${now} · sign ${k}`] = answer({ typed: t, ...sign }, now);
  return out;
}

test("money_on_the_table and the rows check.js reads are unchanged, byte for byte, on every existing made-up file and typed list", () => {
  const now = all();
  if (process.env.UPDATE_GOLDEN) writeFileSync(GOLDEN, `${JSON.stringify(now, null, 1)}\n`);
  const was = JSON.parse(readFileSync(GOLDEN, "utf8"));
  assert.deepEqual(Object.keys(now), Object.keys(was), "the same inputs");
  for (const k of Object.keys(was)) assert.equal(now[k], was[k], k);
});

// The one change, named for Hagen's go: before, an estimates export whose status read Sent was listed
// as money owed ("Just a reminder about the $8,400"), and a Type column of Estimate alone was read as
// billed visits. Now the connector is told the file is a list of quotes and shows nobody owing anything.
test("the one live change: a file of quotes alone is never money owed in money_on_the_table", () => {
  const files = [
    "Estimate #,Customer,Date,Title,Total,Status,Expires\n1,Ann Lee,2026-08-14,New 3-ton system,8400.00,Sent,2026-09-14\n2,Bo Diaz,2026-07-01,New heat pump,7100.00,Open,\n3,Cy Ray,2026-09-02,Condenser,4600.00,Awaiting response,\n",
    "Customer,Date,Type,Total\nAnn,2026-09-01,Estimate,7000.00\nBo,2026-09-02,Estimate,300.00\n",
    file("scripts/fixtures/money/MADE-UP-shop-quotes.csv"),
  ];
  for (const csvText of files) {
    assert.throws(() => moneyOnTableAnswer({ csv: csvText }, { now: () => new Date(DAYS[0]) }),
      (err) => /^This file cannot show who owes you: This file is a list of quotes \(estimates\), not invoices, so it shows nobody who owes you\. It needs your invoicing software's export of invoices/.test(err.message));
  }
  // a typed list of quotes alone is told the same way, never listed as owed
  assert.throws(() => moneyOnTableAnswer({ typed: "Garcia 7200 quote" }, { now: () => new Date(DAYS[0]) }), /a quote is not money owed/);
  // and a quote typed beside a debt: the debt is owed, the quote is not on the list
  const r = moneyOnTableAnswer({ typed: "Johnson 450\nGarcia 7200 quote" }, { now: () => new Date(DAYS[0]) });
  assert.deepEqual(r.data.owed.map((o) => [o.customer, o.usd]), [["Johnson", 450]]);
  assert.doesNotMatch(r.text, /Garcia|7,200/);
});
