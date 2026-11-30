// money_moves, money_on_the_table, the owner's own price changes and the seal example, through the
// real request handler with the fake database (lib/mcp/fixtures.mjs) and the made-up year of
// invoices (scripts/fixtures/mcp/MADE-UP-shop-year-with-a-raise.csv, scripts/fixtures/mcp/make.mjs).
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABSENCE, CLAIM, OTHERS } from "../../scripts/lib/says-what-it-is.mjs";
import * as bank from "../bank.js";
import { moneyOnTable, readCustomers } from "../money.js";
import { SlidingWindow } from "../ratelimit.js";
import { handleMcp } from "./routes.js";
import { ENV, KEY_A, KEY_B, fakeDb } from "./fixtures.mjs";
import { chargeChanges, priceSteps, stepText } from "./moves.js";
import { exampleSealAnswer, sampleRecord } from "./record.js";
import { check } from "./move.js";

const YEAR = readFileSync(new URL("../../scripts/fixtures/mcp/MADE-UP-shop-year-with-a-raise.csv", import.meta.url), "utf8");
const NOW = () => new Date("2026-12-01T15:00:00Z");
let n = 0;
async function tool(name, args = {}, { key = KEY_A, db = fakeDb() } = {}) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}`, "mcp-protocol-version": "2025-06-18" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: () => {} });
  const j = await res.json();
  return { ...j.result, text: j.result.content.map((c) => c.text).join("\n") };
}

test("money_on_the_table gives what lib/money.js gives, with a text for each, and sends nothing", async () => {
  const r = await tool("money_on_the_table", { csv: YEAR, owner_name: "Sam", business: "Sam's A/C", file_name: "year.csv" });
  const t = moneyOnTable(readCustomers(YEAR), { today: NOW() });
  assert.equal(r.structuredContent.owed_usd, t.owedCents / 100);
  assert.equal(r.structuredContent.quiet_usd_a_year, t.quietCents / 100);
  assert.deepEqual(r.structuredContent.owed.map((o) => o.customer), t.owed.map((o) => o.customer));
  assert.match(r.text, /\*\*\$1,285 is past due\*\*, from 6 customers\./);
  assert.match(r.text, /"Hi Made-up Customer 300, it's Sam from Sam's A\/C\. Just a reminder about the \$310 for the refrigerant recharge on February 9\./);
  assert.match(r.text, /nothing was stored, and Hubricon sends nothing/);
  assert.equal(r.structuredContent.sent, false);
});

test("money_on_the_table on a file with no customer column says what it needs", async () => {
  const r = await tool("money_on_the_table", { csv: "Date,Description,Amount\n2026-01-05,A/C tune-up,89.00\n" });
  assert.equal(r.isError, true);
  assert.match(r.text, /needs your invoicing software's export of invoices with the customer's name on each/);
});

test("the owner's own raise is read from the invoices, with the jobs before and after", () => {
  const steps = priceSteps(bank.readInvoices(YEAR));
  const tune = steps.find((s) => /tune/i.test(s.job));
  assert.ok(tune, JSON.stringify(steps));
  assert.deepEqual([tune.from_cents, tune.to_cents, tune.since, tune.days], [8900, 9900, "2026-04-01", 90]);
  assert.ok(tune.before.jobs > 0 && tune.after.jobs > 0);
  // read against the other jobs in the same weeks, whose price did not move: the season taken out as far as they carry it
  assert.match(stepText(tune), /^A\/C tune-up went from \$89 to \$99 \(\+11%\) on Apr 1, 2026\. In the 90 days before: \d+ jobs.*Your other jobs, whose price did not move, went from \d+ to \d+ in the same weeks.*A read from your own invoices, not a forecast\.$/);
  assert.equal(typeof tune.against_other_jobs_pct, "number");
  // a job at one price all year has no step to read
  assert.equal(steps.filter((s) => /maintenance/i.test(s.job)).length, 0);
});

test("a price that dipped after its rise is not called a raise that held", () => {
  const csv = ["Date,Job,Total", ...["2026-01-05", "2026-01-12", "2026-01-19", "2026-02-02"].map((d) => `${d},Tune-up,89.00`),
    ...["2026-03-02", "2026-03-09"].map((d) => `${d},Tune-up,99.00`), "2026-03-16,Tune-up,89.00", "2026-03-23,Tune-up,99.00"].join("\n");
  assert.equal(priceSteps(bank.readInvoices(csv)).length, 0);
});

test("money_moves ranks every move by dollars, and each ready proposal passes the referee's rules and goes through propose_move", async () => {
  const db = fakeDb();
  const r = await tool("money_moves", { invoices_csv: YEAR }, { db });
  const moves = r.structuredContent.moves;
  assert.deepEqual(moves.map((m) => m.kind), ["a supplier that grew against the work", "money owed", "a raise", "a bill that rose", "regulars gone quiet", "a bill that rose"]);
  // the headline sums the high ends and the middles, calls the middle a middle, and says every move can bring nothing
  const sum = (k) => Math.round(moves.reduce((s, m) => s + m.usd_next_12_months[k], 0) * 100) / 100;
  assert.deepEqual(r.structuredContent.usd_12_months, { low: sum("low"), middle: sum("middle"), high: sum("high") });
  assert.equal(r.structuredContent.usd_12_months.low, 0);
  assert.match(r.text, /Your files support 6 moves: up to \$18,680\.56 in the next 12 months if each lands at its high end, and \$9,340\.28 at the middle of their ranges, which is a middle, not a forecast\. Each can also bring nothing: every range starts at \$0\. Ranked by the middle/);
  // "first" is said as what it is: the soonest to grade, never "surest"
  assert.match(r.text, /The quickest to grade is 4 customers over 30 days past due: graded by Dec 31, 2026/);
  assert.doesNotMatch(r.text, /surest/i);
  // a bill that rose: the owner can be told no, so the range he sees starts at $0, while the call itself is that it goes back
  const roseMove = moves.find((m) => m.kind === "a bill that rose");
  assert.equal(roseMove.usd_next_12_months.low, 0);
  assert.match(roseMove.range, /^\$0 \(they say no\) to \$672 a year \(it goes back\)\. The call is that it goes back: anything less is a miss$/);
  // a raise that loses more jobs than it pays for lands below $0, and says from how many
  assert.match(moves.find((m) => m.kind === "a raise").range, /below \$0 if more than 1 in 16 of these jobs go/);
  // the structured answer carries the range, never one end of it as the figure, and rounds to the cent
  for (const m of moves) {
    assert.equal(m.usd_a_year, undefined, m.what);
    for (const v of Object.values(m.usd_next_12_months)) assert.equal(Math.round(v * 100) / 100, v, m.what);
  }
  // no call counts what would have come anyway, and money owed and regulars can bring nothing
  const byKind = Object.fromEntries(moves.map((m) => [m.kind, m.proposal]));
  const owed = byKind["money owed"];
  assert.deepEqual([owed.low_usd, owed.expected_usd, owed.high_usd], [0, 477.5, 955]);
  assert.match(owed.grade.on, /The expected figure is the middle of the range, not a rate/);
  assert.equal(byKind["regulars gone quiet"].low_usd, 0);
  assert.equal(owed.grade.kind, "attributable");
  assert.match(owed.grade.on, /against the stated counterfactual that, already over 30 days past due and unpaid, they stay unpaid without a text/);
  assert.match(r.text, /\$330 from 2 customers under 30 days past due is left out of the call: those often pay with no reminder/);
  assert.equal(byKind["regulars gone quiet"].grade.kind, "attributable");
  // a raise's call is the middle of its range, not its best case
  assert.deepEqual([byKind["a raise"].low_usd, byKind["a raise"].expected_usd, byKind["a raise"].high_usd], [0, 37.1, 74.2]);
  assert.equal(byKind["a raise"].move, "Raise A/C tune-up from $99 to $106.");
  const roseCall = moves.find((m) => m.kind === "a bill that rose").proposal;
  assert.equal(roseCall.low_usd, roseCall.high_usd);
  // the supplier: its share of money in, months of the year apart, is never called isolated from the season
  const sup = byKind["a supplier that grew against the work"];
  assert.deepEqual([sup.low_usd, sup.kind, sup.grade.kind], [0, "cost", "forecast_check"]);
  assert.match(sup.grade.on, /The season is not taken out/);
  assert.match(r.text, /\*\*What the statement shows:\*\* Acme HVAC Supply took 16\.9% of the money that came in from Jan to Mar 2026/);
  assert.match(r.text, /\*\*Your own last raise:\*\* A\/C tune-up went from \$89 to \$99/);
  // no customer's name goes into what Hubricon would store
  for (const m of moves) assert.doesNotMatch(JSON.stringify(m.proposal), /Made-up Customer/, m.what);
  for (const m of moves) {
    assert.ok(m.proposal, `${m.what} has a proposal`);
    assert.ok(m.checked_against_files, `${m.what} is checked against the lines it cites`);
    assert.deepEqual(check(structuredClone(m.proposal), "2026-12-01"), m.proposal, m.what);
    const sent = await tool("propose_move", { ...m.proposal, invoices_csv: YEAR }, { db });
    assert.ok(!sent.isError, `${m.what}: ${sent.text}`);
    assert.doesNotMatch(sent.text, /Not checked here/, m.what);
  }
  assert.equal(db.proposals.length, 6);
  // a bill that rose rests on the uploaded statement's own lines, and says it was checked against them
  const rose = await tool("propose_move", moves.find((m) => m.kind === "a bill that rose").proposal, { db });
  assert.match(rose.text, /Checked against your files: bank statement lines/);
});

test("money_moves without the customer export says what it did not look at, and still ranks the rest", async () => {
  const r = await tool("money_moves");
  assert.deepEqual(r.structuredContent.moves.map((m) => m.kind), ["a supplier that grew against the work", "a raise", "a bill that rose", "a bill that rose"]);
  assert.match(r.text, /Not looked at: money owed and regulars gone quiet: pass your invoicing export with customer names as invoices_csv/);
  const b = await tool("money_moves", {}, { key: KEY_B });
  assert.match(b.text, /Your files on hand support no move yet/);
});

test("this_week names the biggest money move in the files, apart from the reading's own", async () => {
  const r = await tool("this_week", { today: "2026-12-01" });
  assert.match(r.text, /### The biggest money move in your files\n\n\*\*Acme HVAC Supply: 16\.9% → 22\.1% of the money in\*\*: \$7,862\.58 in the next 12 months at the middle of its range: a middle, not a forecast/);
  assert.match(r.text, /The move above is the one Hagen picked for your reading; this is the biggest your files support by the middle of its range, which starts at \$0\./);
  assert.match(r.text, /A proposal for it is ready/);
  // what goes out counts what is bought as needed too, and the next payroll says what it takes to answer whether it is covered
  assert.match(r.text, /\*\*Out over these 7 days: about \$[\d,.]+\*\* \(fixed charges \$[\d,.]+, bought as needed, such as supplies and fuel, \$[\d,.]+ at the file's pace\)\. In: about \$[\d,.]+/);
  assert.match(r.text, /\*\*Payroll:\*\* Gusto's next payroll, about \$4,120, is due Dec 11, 2026\. Whether it is covered takes the balance/);
  const big = r.structuredContent.biggest_move;
  assert.deepEqual(Object.keys(big.usd_next_12_months), ["low", "middle", "high"]);
  assert.equal(big.usd_a_year, undefined);
});

test("a statement with its own balance column says whether the next payroll is covered, and an old balance says it is too old", async () => {
  const chase = readFileSync(new URL("../../scripts/fixtures/bank/MADE-UP-chase-checking.csv", import.meta.url), "utf8");
  const now = await tool("read_bank_statement", { csv: chase, today: "2026-07-02" });
  assert.deepEqual(now.structuredContent.expected_next_30_days.balance, { usd: 67606.56, on: "2026-06-30", line: 2, column: "Balance" });
  assert.match(now.text, /\*\*Payroll:\*\* Gusto's next payroll, about \$4,120, is due Jul 10, 2026\. Your balance was \$67,606\.56 on Jun 30, 2026 \(line 2\)\. If nothing comes in before then, .* still leave \$[\d,.]+: covered from the balance alone\. At the file's pace .* An estimate that counts on money not yet in, not a promise\./);
  const old = await tool("read_bank_statement", { csv: chase, today: "2026-12-01" });
  assert.match(old.text, /Your statement's last balance, \$67,606\.56, is from Jun 30, 2026, 154 days ago: too old to say whether it is covered/);
  // a tight balance: money not yet in never covers a payroll; the answer leads with what it is short by
  const tight = chase.replace(/^(DEBIT|CREDIT),06\/30\/2026,("[^"]*"),(-?[\d.]+),(\w+),67606\.56,/m, "$1,06/30/2026,$2,$3,$4,2500.00,");
  assert.notEqual(tight, chase);
  const t = await tool("read_bank_statement", { csv: tight, today: "2026-07-01" });
  assert.match(t.text, /\*\*If nothing comes in before then, it is short by \$7,013\.86\*\*.* It is covered only if at least \$7,013\.86 comes in by Jul 10, 2026\./);
  // a file passed whole with no balance column is told so, not told to pass the file it passed
  const wells = readFileSync(new URL("../../scripts/fixtures/bank/MADE-UP-wells-fargo-checking.csv", import.meta.url), "utf8");
  const w = await tool("read_bank_statement", { csv: wells, today: "2026-07-01" });
  assert.match(w.text, /this file has no balance column: export one from your bank that does/);
  assert.doesNotMatch(w.text, /the copy of your statement Hubricon keeps has no balance column/);
});

test("propose_move says when a cut is graded on the saving only, and when the statement on file never shows the payee", async () => {
  const r = await tool("propose_move", { kind: "cost", move: "Drop the AnswerFirst answering service.", expected_usd: 240, low_usd: 200, high_usd: 240, per: "month",
    grade: { kind: "direct", on: "the next statement: the AnswerFirst charge stops", by: "2027-01-15" }, rests_on: [{ file: "my accountant's email", says: "AnswerFirst, $240 every month" }] });
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /The bank statement on file \(Jan 1, 2026 to Jun 30, 2026\) shows no ANSWERFIRST: paid from another account or card\?/);
  assert.match(r.text, /Graded on the saving only: what the move may cost you/);
});

test("a charge newer than the statement on file: the refusal says so, and a newer statement passed as bank_csv checks it", async () => {
  const move = { kind: "cost", move: "Drop the AnswerFirst answering service.", expected_usd: 240, low_usd: 200, high_usd: 240, per: "month",
    grade: { kind: "direct", on: "the next statement: the AnswerFirst charge stops", by: "2027-01-15" }, rests_on: [{ file: "bank statement", says: "AnswerFirst, $240 every month" }] };
  const refused = await tool("propose_move", move);
  assert.equal(refused.isError, true);
  assert.match(refused.text, /A charge newer than the statement on file \(it ends Jun 30, 2026\)\? Pass this month's statement whole as bank_csv/);
  const newer = ["Date,Description,Amount", "2026-11-03,ANSWERFIRST SERVICE,-240.00", "2026-11-10,SQUARE DEPOSIT,5000.00", "2026-12-01,ANSWERFIRST SERVICE,-240.00"].join("\n");
  const db = fakeDb();
  const ok = await tool("propose_move", { ...move, bank_csv: newer }, { db });
  assert.ok(!ok.isError, ok.text);
  assert.match(ok.text, /Checked against your files: bank statement lines [\d, ]+ \(found by searching it\)/);
  assert.doesNotMatch(JSON.stringify(db.proposals), /SQUARE DEPOSIT/);
});

test("get_lines finds a row by its date and amount, so the owner's own file and the kept copy name the same row", async () => {
  const r = await tool("get_lines", { file: "bank_statement", from_upload: true, date: "2026-04-25", amount: -845.17 });
  assert.match(r.text, /Found by Apr 25, 2026 and \$845\.17: 1 row\./);
  assert.match(r.text, /money out, to Madeup Auto Finance/);
  assert.match(r.text, /sorted oldest first: the file as you exported it can number the same row differently/);
});

test("money_on_the_table on an export with no balance column never says nothing is past due", async () => {
  const csv = readFileSync(new URL("../../scripts/fixtures/invoices/MADE-UP-servicetitan-like-invoices.csv", import.meta.url), "utf8");
  const r = await tool("money_on_the_table", { csv });
  assert.doesNotMatch(r.text, /Nothing in this file is past due|is past due\*\*/);
  assert.match(r.text, /This export has no balance, paid or status column, so it cannot show who owes you/);
  assert.equal(r.structuredContent.owed_known, false);
  assert.equal(r.structuredContent.owed_usd, null);
  const m = await tool("money_moves", { invoices_csv: csv });
  assert.ok(!m.structuredContent.moves.some((x) => x.kind === "money owed"));
  assert.match(m.text, /money owed: the export you passed has no balance, paid or status column/);
});

test("the statement shows a supplier bought as needed that grew against the money in, and every payroll run and loan payment ahead", async () => {
  const r = await tool("read_bank_statement", { from_upload: true, today: "2026-12-01" });
  assert.match(r.text, /### Bought as needed, against the money the work brought in/);
  const g = r.structuredContent.grew_against_the_work;
  assert.deepEqual(g.map((x) => x.payee), ["Acme HVAC Supply"]);
  assert.ok(g[0].share_late - g[0].share_early >= 0.03);
  const ahead = r.structuredContent.expected_next_30_days;
  assert.deepEqual([...new Set(ahead.payroll_and_loans.map((u) => u.is))].sort(), ["loan", "payroll"]);
  assert.match(r.text, /\*\*Out over these 30 days: about \$[\d,.]+\*\* \(fixed charges \$[\d,.]+, payroll \$[\d,.]+, loan payments \$[\d,.]+, bought as needed, such as supplies and fuel, \$[\d,.]+ at the file's pace\)/);
});

test("what_my_changes_did reads back each raise, and each fixed charge stopped or started, with what followed", async () => {
  const r = await tool("what_my_changes_did", { invoices_csv: YEAR });
  assert.deepEqual(r.structuredContent.price_changes.map((p) => [p.job, p.from_usd, p.to_usd, p.since]), [["A/C tune-up", 89, 99, "2026-04-01"]]);
  assert.match(r.text, /Hindsight from your own files, not proof/);
  // a made-up statement: an answering service stopped after April, a software plan started in March
  const rows = ["Date,Description,Amount"];
  for (const m of ["01", "02", "03", "04", "05", "06"]) {
    rows.push(`2026-${m}-01,OAKCLIFF YARD RENT,-2400.00`, `2026-${m}-10,SQUARE DEPOSIT,9000.00`);
    if (m <= "04") rows.push(`2026-${m}-12,ANSWERFIRST SERVICE,-240.00`);
    if (m >= "03") rows.push(`2026-${m}-15,FIELDPRO SOFTWARE,-249.00`);
  }
  rows.push("2026-06-30,SQUARE DEPOSIT,100.00");
  const read = bank.readStatement(rows.join("\n"));
  const ch = chargeChanges(bank.analyseStatement(read), read);
  assert.deepEqual(ch.map((c) => [c.payee.split(" ")[0].toUpperCase(), Boolean(c.stopped), Boolean(c.started)]).sort(), [["ANSWERFIRST", true, false], ["FIELDPRO", false, true]]);
  const stop = ch.find((c) => c.stopped);
  assert.equal(stop.stopped, "2026-04-12");
  assert.ok(stop.sinceCents > 0);
});

test("the seal example is the sample /verify carries, labelled invented, and catches one edited figure", () => {
  const sample = sampleRecord();
  assert.match(sample.sample, /Invented for hubricon\.com\/verify/);
  const holds = exampleSealAnswer();
  assert.equal(holds.data.status, "holds");
  assert.match(holds.text, /An invented example: the sample Record on hubricon\.com\/verify, invented for that page to show how a check reads\. Your own Record is checked with check_seal without example\./);
  const broken = exampleSealAnswer({ changeAFigure: true });
  assert.equal(broken.data.status, "broken");
  assert.match(broken.text, /entry 1's expected dollars, \$412\.37 → \$512\.37/);
  assert.match(broken.text, /its words no longer hash to its seal/);
});

test("check_seal example through the handler never touches the owner's Record", async () => {
  const db = fakeDb();
  const r = await tool("check_seal", { example: true, change_a_figure: true }, { db });
  assert.match(r.text, /## The seal check on an invented example: it does NOT hold/);
  assert.ok(!db.calls.some((c) => c.name === "mcp_record" || c.name === "mcp_global"));
});

test("every new answer says what it is: no absence announced, no claim it cannot back", async () => {
  const outs = [
    await tool("money_on_the_table", { csv: YEAR, owner_name: "Sam" }), await tool("money_moves", { invoices_csv: YEAR }),
    await tool("money_moves", {}, { key: KEY_B }), await tool("check_seal", { example: true }), await tool("check_seal", { example: true, change_a_figure: true }),
    await tool("this_week", { today: "2026-12-01" }),
    await tool("what_my_changes_did", { invoices_csv: YEAR }), await tool("what_my_changes_did"),
    await tool("money_on_the_table", { csv: readFileSync(new URL("../../scripts/fixtures/invoices/MADE-UP-servicetitan-like-invoices.csv", import.meta.url), "utf8") }),
    await tool("read_bank_statement", { from_upload: true, today: "2026-12-01" }),
  ];
  for (const o of outs) {
    for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) {
      const m = rx.exec(o.text);
      assert.equal(m, null, `${name}: "${m && o.text.slice(Math.max(0, m.index - 60), m.index + 60)}"`);
    }
  }
});
