// The maths tools give the same figures /start gives for the same file (lib/start.js is the one
// implementation), say what they are, cut account numbers, and send a file to the tool that
// reads it.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as start from "../start.js";
import { ToolError } from "./protocol.js";
import { ownersToday, readBankStatement, readInvoices, sizeRaise } from "./maths.js";

const dir = (d) => new URL(`../../scripts/fixtures/${d}/`, import.meta.url);
const files = (d) => readdirSync(dir(d)).filter((f) => f.endsWith(".csv")).map((f) => ({ name: f, csv: readFileSync(new URL(f, dir(d)), "utf8") }));
const NOW = { now: () => new Date("2026-11-30T18:00:00Z") };
const cents = (usd) => Math.round(usd * 100);

test("every made-up bank file: the same yearly figure, the same rises and the same first calls as /start", () => {
  const banks = files("bank");
  assert.ok(banks.length >= 5);
  for (const f of banks) {
    const out = readBankStatement({ csv: f.csv, file_name: f.name, today: "2026-11-30" }, NOW);
    const parsed = start.readExport(f.name, f.csv).parsed;
    const m = start.bankModel({ name: f.name, parsed });
    const rep = start.repeatModel(m.analysis, { today: new Date(2026, 10, 30), fileEnd: m.lastDate });
    assert.equal(cents(out.data.repeat.year_usd), rep.yearCents, f.name);
    assert.deepEqual(out.data.rose.map((r) => [r.payee, cents(r.from_usd), cents(r.to_usd), r.since]), m.analysis.rose.map((r) => [r.payee, r.fromCents, r.toCents, r.since]), f.name);
    // the same calls as /start, but "other recurring charges" is said from the charges listed (a processor's own plan left off)
    const ours = out.data.candidate_calls.map((c) => c.what.replace(/^\d+ other recurring charges?$/, "other recurring"));
    const theirs = start.firstMoves({ bank: m }).map((c) => c.what.replace(/^\d+ other recurring charges?$/, "other recurring"));
    assert.deepEqual(ours, theirs, f.name);
    assert.deepEqual(out.data.expected_next_30_days.charges.map((c) => c.date), rep.upcoming.map((u) => u.date), f.name);
    assert.equal(out.data.file.transactions, parsed.rows.length, f.name);
    const lead = start.yearLead(rep);
    if (lead) assert.ok(out.text.includes(lead.figure), f.name);
  }
});

test("every made-up invoices file: the same jobs and the same raise as /start", () => {
  for (const f of files("invoices")) {
    const out = readInvoices({ csv: f.csv, file_name: f.name });
    const m = start.invoicesModel({ name: f.name, parsed: start.readExport(f.name, f.csv).parsed });
    assert.deepEqual(out.data.jobs.map((j) => [j.job, j.invoices, cents(j.middle_price_usd)]), m.analysis.jobs.map((j) => [j.name, j.count, j.medianCents]), f.name);
    assert.equal(out.data.totals.total_usd * 100, m.analysis.totalCents, f.name);
    if (m.sized) assert.equal(out.data.raise.month_more_high_usd, Math.round(m.sized.high * 100) / 100, f.name);
    else assert.equal(out.data.raise, null, f.name);
  }
});

test("size_a_raise is pricesModel, in the connector's words", () => {
  const args = { jobs: [{ name: "A/C tune-up", price: 89, jobs_a_month: 120 }, { name: "Capacitor", price: 245, jobs_a_month: 14 }] };
  const out = sizeRaise(args);
  const s = start.pricesModel({ jobs: [{ name: "A/C tune-up", price: 89, perMonth: 120 }, { name: "Capacitor", price: 245, perMonth: 14 }] });
  assert.equal(out.data.month_more_low_usd, Math.round(s.low * 100) / 100);
  assert.equal(out.data.break_even.fewer_than_one_in, s.breakEven.oneIn);
  assert.match(out.text, /Give parts_and_labor_share to count what you keep/);
  assert.doesNotMatch(JSON.stringify(out), /you typed|Type parts/);
  assert.match(out.text, /Every figure here is an estimate/);
  const withShare = sizeRaise({ ...args, parts_and_labor_share: 40 });
  assert.equal(withShare.data.parts_and_labor_share, 0.4);
  assert.throws(() => sizeRaise({ jobs: [{ name: "x", price: 0, jobs_a_month: 3 }] }), ToolError);
});

test("an account or card number written into a description never comes back whole", () => {
  const csv = [
    "Date,Description,Amount",
    ...["01/05/2026", "02/05/2026", "03/05/2026", "04/05/2026"].map((d) => `${d},TRANSFER TO ACCT 4111111111111111 SAVINGS,-250.00`),
    ...["01/09/2026", "02/09/2026", "03/09/2026", "04/09/2026"].map((d) => `${d},COMCAST BUSINESS 8155400012345678,-189.00`),
    "01/15/2026,DEPOSIT,5000.00",
  ].join("\n");
  const out = readBankStatement({ csv }, NOW);
  const all = JSON.stringify(out);
  assert.doesNotMatch(all, /4111111111111111|8155400012345678|\d{6,}/);
});

test("a file goes to the tool that reads it; anything else is named, not guessed", () => {
  const [inv] = files("invoices");
  const [bk] = files("bank");
  assert.throws(() => readBankStatement({ csv: inv.csv }, NOW), { message: /reads as invoices.*Call read_invoices/ });
  assert.throws(() => readInvoices({ csv: bk.csv }), { message: /reads as a bank statement.*Call read_bank_statement/ });
  const shopify = readFileSync(new URL("MADE-UP-shopify-products.csv", dir("start")), "utf8");
  assert.throws(() => readBankStatement({ csv: shopify }, NOW), { message: /Shopify Products export.*upload link/ });
  assert.throws(() => readBankStatement({ csv: "just,some\nwords,here" }, NOW), { message: /no date and amount columns/ });
  assert.throws(() => readBankStatement({ csv: "   " }, NOW), { message: /empty/ });
  assert.throws(() => readBankStatement({ csv: bk.csv, file_name: "statement.xlsx" }, NOW), { message: /Excel/ });
});

test("candidates are never called sealed calls", () => {
  const [bk] = files("bank");
  const out = readBankStatement({ csv: bk.csv }, NOW);
  assert.match(out.text, /candidates from your file, not sealed calls/);
  assert.match(out.data.candidates_are, /not sealed calls\. A call is sealed only when Hubricon writes it on your Record/);
  assert.doesNotMatch(JSON.stringify(out), /Type five numbers below|sealed call:/);
});

test("the owner's today moves the next-30-days list; without one it is today in UTC", () => {
  assert.equal(ownersToday("2026-12-01").getDate(), 1);
  assert.equal(ownersToday(null, new Date("2026-11-30T23:30:00Z")).getDate(), 30);
  const chase = files("bank").find((f) => /chase/.test(f.name));
  const a = readBankStatement({ csv: chase.csv, today: "2026-11-30" }, NOW).data.expected_next_30_days;
  const b = readBankStatement({ csv: chase.csv, today: "2027-02-14" }, NOW).data.expected_next_30_days;
  assert.equal(a.from, "2026-11-30");
  assert.equal(b.from, "2027-02-14");
  assert.notDeepEqual(a.charges, b.charges);
});

test("a file name from the AI is cleaned before it is printed", () => {
  const [bk] = files("bank");
  const out = readBankStatement({ csv: bk.csv, file_name: "C:\\Users\\me\\Downloads\\<script>chase.csv" }, NOW);
  assert.equal(out.data.file.name, "scriptchase.csv");
});

test("a candidate is a move, graded only if Hubricon calls it: never 'The call:' or 'Graded on'", () => {
  for (const f of files("bank")) {
    const out = readBankStatement({ csv: f.csv, file_name: f.name }, NOW);
    for (const c of out.data.candidate_calls) {
      assert.match(c.graded_if_called, /^If Hubricon calls it, it is graded on /, f.name);
      assert.doesNotMatch(c.text, /The call:/, f.name);
    }
    assert.doesNotMatch(out.text, /^\d+\. .*\. Graded on /m, f.name);
  }
});

test("the answer says how many lines arrived, so a file cut short on the way shows at once", () => {
  const chase = files("bank").find((f) => /chase/.test(f.name));
  const out = readBankStatement({ csv: chase.csv, file_name: chase.name }, NOW);
  const want = chase.csv.replace(/\r?\n$/, "").split(/\r?\n/).length;
  assert.equal(out.data.file.received_lines, want);
  assert.ok(out.text.includes(`Hubricon received ${want.toLocaleString("en-US")} lines (${out.data.file.received_kb} KB). If the file has more lines than that, it did not arrive whole`));
  assert.ok(out.data.file.received_kb > 0);
  const cut = chase.csv.split("\n").slice(0, 120).join("\n");
  assert.equal(readBankStatement({ csv: cut }, NOW).data.file.received_lines, 120);
});

test("a file's own name keeps its digits; numbers read from the file do not", () => {
  const chase = files("bank").find((f) => /chase/.test(f.name));
  const out = readBankStatement({ csv: chase.csv, file_name: "statement_20261130.csv" }, NOW);
  assert.equal(out.data.file.name, "statement_20261130.csv");
  assert.match(out.text, /from statement_20261130\.csv/);
  assert.doesNotMatch(out.text, /statement_\*\*\*\*/);
});
