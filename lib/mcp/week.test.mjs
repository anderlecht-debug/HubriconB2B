// The tools that make the connector worth opening weekly: this_week, my_reading, my_files,
// compare_months, get_lines, the uploaded files behind from_upload, propose_move and the raise
// what-if. Run through the real request handler with the fake database (lib/mcp/fixtures.mjs).
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABSENCE, CLAIM, OTHERS } from "../../scripts/lib/says-what-it-is.mjs";
import * as bank from "../bank.js";
import { SlidingWindow } from "../ratelimit.js";
import { handleMcp } from "./routes.js";
import { ENV, KEY_A, KEY_B, MARKER_B, fakeDb, readingA, uploadsA } from "./fixtures.mjs";
import { toYou } from "./week.js";
import { staleness, whatIf } from "./maths.js";
import { priceListArgs } from "./files.js";
import * as start from "../start.js";

const NOW = () => new Date("2026-12-01T15:00:00Z");
let n = 0;
async function tool(name, args = {}, { key = KEY_A, db = fakeDb(), version = "2025-06-18" } = {}) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}`, "mcp-protocol-version": version },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: () => {} });
  const j = await res.json();
  return { ...j.result, text: j.result.content.map((c) => c.text).join("\n") };
}

// rests on the uploaded statement's own lines: Lone Star Fleet Ins, $612 on lines 11 and 70
const PROPOSAL = {
  kind: "cost", move: "Ask Lone Star Fleet Ins to go back to $612, then get one other quote for the same cover.", expected_usd: 56, low_usd: 0, high_usd: 56, per: "month",
  grade: { kind: "direct", on: "the next statement: the Lone Star Fleet Ins premium", by: "2027-01-15" },
  rests_on: [{ file: "bank statement", lines: [11, 70], says: "Lone Star Fleet Ins, $612 every month" }], source: "my accountant",
};

test("this_week puts the reading's move, the next 7 days of charges and a stale-file warning in one answer", async () => {
  const r = await tool("this_week", { today: "2026-12-01" });
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /## This week, Dec 1, 2026 to Dec 8, 2026/);
  assert.match(r.text, /### The move for this week, from your reading\n\n\*\*Lone Star Fleet Ins went from \$612 to \$668 a month/);
  // a weekly charge comes every week, not once
  assert.equal(r.structuredContent.charges.expected.filter((c) => c.payee === "Cintas").length, 2);
  assert.match(r.text, /The file ends Jun 30, 2026, 154 days before today/);
  assert.match(r.text, /Every move is yours to make or leave/);
});

test("this_week names an overdue grade first, and a grade due within the week", async () => {
  const late = await tool("this_week", { today: "2027-01-20" });
  assert.match(late.text, /\*\*Overdue:\*\* Raise the tune-up from \$89 to \$99\. \(e0000004\): its grade was due Jan 17, 2027/);
  const soon = await tool("this_week", { today: "2027-01-12" });
  assert.match(soon.text, /- Raise the tune-up from \$89 to \$99\. \(e0000004\): graded by Jan 17, 2027, on what customers paid/);
  assert.deepEqual(soon.structuredContent.grades_due.map((g) => g.ref), ["e0000004"]);
});

test("this_week for a client with nothing on file says so plainly, and lists proposals once sent", async () => {
  const db = fakeDb();
  const b = await tool("this_week", {}, { key: KEY_B, db });
  assert.doesNotMatch(b.text, /Lone Star|Cintas/);
  await tool("propose_move", PROPOSAL, { db });
  const a = await tool("this_week", { today: "2026-12-01" }, { db });
  assert.match(a.text, /### Moves you proposed\n- Waiting for Hagen: Ask Lone Star Fleet Ins to go back/);
});

test("my_reading serves the published reading only while its fingerprint and wording check", async () => {
  const good = await tool("my_reading");
  assert.match(good.text, /## Your reading, published Nov 30, 2026/);
  assert.match(good.text, /### This week\n\*\*Lone Star Fleet Ins went from \$612 to \$668/);
  assert.match(good.text, /Line numbers are those of the copy Hubricon keeps, sorted oldest first: the statement as your bank exported it can number the same row differently/);
  // the words the owner reads (the first block; the second carries the same answer as data, 2026-12-12)
  assert.doesNotMatch(good.content[0].text, /\bhe (needs|charges|tells)\b|\bhis\b/);
  // a snapshot edited after it was published is never shown
  const db = fakeDb();
  const edited = readingA();
  edited.reading.snapshot.top.title = "Lone Star Fleet Ins went from $612 to $9,999 a month.";
  db.rpc = ((orig) => async (name, args) => (name === "mcp_reading" ? { data: edited, error: null } : orig(name, args)))(db.rpc.bind(db));
  const held = await tool("my_reading", {}, { db });
  assert.match(held.text, /being checked and is not shown/);
  assert.doesNotMatch(held.text, /9,999/);
  const none = await tool("my_reading", {}, { db: fakeDb({ reading: false }) });
  assert.match(none.text, /No reading has been published to you yet/);
});

test("the reading's notes about the owner are said to the owner", () => {
  assert.equal(toYou("needs the prices he charges (the five he tells Hagen)"), "needs the prices you charge (the five you tell Hagen)");
  assert.equal(toYou("a forecast of the cash he needs"), "a forecast of the cash you need");
  assert.equal(toYou("his card rate"), "your card rate");
  assert.equal(toYou("He has 6 months"), "You have 6 months");
  assert.equal(toYou("the theme here"), "the theme here");
});

test("my_files lists what is on file, never a storage path", async () => {
  const r = await tool("my_files");
  assert.match(r.text, /the bank statement sent Nov 30, 2026; the invoices sent Nov 30, 2026; the price list sent Nov 30, 2026/);
  assert.doesNotMatch(JSON.stringify(r), /a1a1a1a1-0000|storage_path|f1000001-0000-4000/);
  const b = await tool("my_files", {}, { key: KEY_B });
  assert.match(b.text, /Nothing has been sent through your upload link yet/);
});

test("from_upload reads the file already sent, and gives the same figures as passing the same text", async () => {
  const up = await tool("read_bank_statement", { from_upload: true, today: "2026-12-01" });
  const statement = uploadsA()[0].text;
  const passed = await tool("read_bank_statement", { csv: statement, file_name: "chase-june.csv", today: "2026-12-01" });
  assert.match(up.text, /Read from the bank statement you sent Hubricon on Nov 30, 2026: the copy Hubricon keeps/);
  assert.equal(up.structuredContent.repeat.year_usd, passed.structuredContent.repeat.year_usd);
  assert.deepEqual(up.structuredContent.rose, passed.structuredContent.rose);
  assert.equal(up.structuredContent.file.from_upload, true);
  const inv = await tool("read_invoices", { from_upload: true });
  assert.equal(inv.structuredContent.totals.invoices, 120);
});

test("from_upload: neither, both, nothing on file, or a path outside the client's folder are each refused plainly", async () => {
  assert.match((await tool("read_bank_statement", {})).text, /Pass the file's whole text as csv, or set from_upload/);
  assert.match((await tool("read_bank_statement", { csv: "a,b", from_upload: true })).text, /Give csv or from_upload, not both/);
  const none = await tool("read_bank_statement", { from_upload: true }, { key: KEY_B });
  assert.equal(none.isError, true);
  assert.match(none.text, /No bank statement has been sent to Hubricon yet/);
  // a row whose path sits in another client's folder is never downloaded
  const db = fakeDb();
  db.rpc = ((orig) => async (name, args) => {
    if (name !== "mcp_uploads") return orig(name, args);
    const r = await orig(name, args);
    r.data.files[0].storage_path = "b2b2b2b2-0000-4000-8000-000000000002/x/statement.csv";
    return r;
  })(db.rpc.bind(db));
  const outside = await tool("read_bank_statement", { from_upload: true }, { db });
  assert.equal(outside.isError, true);
  assert.ok(!db.calls.some((c) => c.name === "storage.download"), "nothing outside the client's folder is downloaded");
});

test("before the new migration, the new tools say they are not switched on; the old ones work", async () => {
  const db = fakeDb({ newMissing: true });
  assert.match((await tool("this_week", {}, { db })).text, /not switched on yet/);
  assert.match((await tool("my_files", {}, { db })).text, /not switched on yet/);
  assert.ok(!(await tool("check_seal", {}, { db })).isError);
});

test("compare_months: the last two whole months, the figures the statement's own reading gives", async () => {
  const r = await tool("compare_months", { file: "bank_statement", from_upload: true });
  assert.match(r.text, /## June 2026 against May 2026: your bank statement/);
  const read = bank.readStatement(uploadsA()[0].text);
  const may = bank.analyseStatement(read).byMonth.find((m) => m.month === "2026-05");
  assert.equal(r.structuredContent.a.out_usd, may.outCents / 100);
  assert.equal(r.structuredContent.movers[0].payee, "Acme HVAC Supply");
  assert.match(r.text, /the same month a year earlier is not in it/);
  const inv = await tool("compare_months", { file: "invoices", from_upload: true });
  assert.match(inv.text, /## May 2026 against April 2026: your invoices/);
  assert.match(inv.text, /### Every whole month/);
  const short = await tool("compare_months", { file: "bank_statement", csv: "Date,Description,Amount\n2026-01-05,COFFEE,-4.00\n2026-01-09,COFFEE,-4.00\n" });
  assert.match(short.text, /needs two whole months in the file; it has 0/);
});

test("get_lines shows each line and how it was read, and names a line that is not there", async () => {
  const r = await tool("get_lines", { file: "bank_statement", from_upload: true, lines: [999999, 1, 7] });
  const rows = r.structuredContent.lines;
  assert.deepEqual(rows.map((x) => x.line), [1, 7, 999999]);
  assert.equal(rows[0].read_as, "the header row");
  assert.equal(rows[1].read_as, "money out, to Square");
  assert.equal(rows[2].read_as, "no such line in the file");
  // what came from the file is masked; the line numbers are Hubricon's and print whole
  for (const x of rows) assert.doesNotMatch(`${x.description ?? ""} ${(x.cells ?? []).join(" ")}`, /\d{6,}/);
  assert.match(r.text, /\| 999999 \|/);
});

test("propose_move stores a checked move and says it is not a call; a bad move stores nothing", async () => {
  const db = fakeDb();
  const ok = await tool("propose_move", PROPOSAL, { db });
  assert.ok(!ok.isError, ok.text);
  assert.match(ok.text, /## Proposal p0000001 is with Hagen/);
  assert.match(ok.text, /It is a proposal, not a call: nothing is sealed, sent or charged/);
  assert.equal(db.proposals.length, 1);
  assert.deepEqual(db.proposals[0].move.grade, { kind: "direct", on: PROPOSAL.grade.on, by: "2027-01-15" });
  assert.equal(db.proposals[0].source, "my accountant");
  assert.ok(!("source" in db.proposals[0].move), "who advised it is kept apart from the move file");
  const bad = await tool("propose_move", { ...PROPOSAL, low_usd: 300, grade: { kind: "price_realised", on: "x", by: "2026-12-10" } }, { db });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /The move was not stored\. Fix these and send it again:\n- the range: low_usd ≤ expected_usd ≤ high_usd\n- grade\.by: at least 6 weeks/);
  assert.equal(db.proposals.length, 1);
  const rec = await tool("my_record", {}, { db });
  assert.match(rec.text, /### Moves you proposed\n- Ask Lone Star Fleet Ins.*: waiting for Hagen/);
});

test("ten proposals a day, then the eleventh is refused and says why", async () => {
  const db = fakeDb();
  for (let i = 0; i < 10; i++) assert.ok(!(await tool("propose_move", PROPOSAL, { db })).isError);
  const eleventh = await tool("propose_move", PROPOSAL, { db });
  assert.equal(eleventh.isError, true);
  assert.match(eleventh.text, /10 proposals a day is the limit/);
});

test("one client's files, reading and proposals never reach another client", async () => {
  const db = fakeDb();
  await tool("propose_move", { ...PROPOSAL, move: `Cut ${MARKER_B} now.` }, { key: KEY_B, db });
  for (const name of ["this_week", "my_reading", "my_files", "my_record"]) {
    const r = await tool(name, {}, { key: KEY_A, db });
    assert.doesNotMatch(JSON.stringify(r), new RegExp(MARKER_B), name);
  }
  for (const name of ["this_week", "my_files", "my_record"]) {
    const r = await tool(name, {}, { key: KEY_B, db });
    assert.doesNotMatch(JSON.stringify(r), /Lone Star|chase-june|Made-Up Goods|Oakcliff/, name);
  }
  const downloads = db.calls.filter((c) => c.name === "storage.download").map((c) => c.args.path);
  assert.ok(downloads.every((p) => p.startsWith("a1a1a1a1-0000-4000-8000-000000000001/")), downloads.join(", "));
});

test("the raise what-if: any raise and jobs lost, what comes in and what is kept, by hand", () => {
  const s = start.pricesModel({ jobs: [{ name: "A/C tune-up", price: 89, perMonth: 120 }], share: 40 });
  const w = whatIf({ jobs: [{ name: "A/C tune-up", price: 89, jobs_a_month: 120, jobs_lost: 10 }], raise_percent: 12 }, s);
  // 110 × $89 × 1.12 = $10,964.80 in; kept = that − 110 × $89 × 40% = $7,048.80; now kept $6,408
  assert.equal(w.data.rows[0].in_after, 10964.8);
  assert.equal(w.data.rows[0].kept_after, 7048.8);
  assert.equal(w.data.change_kept_usd_a_month, 640.8);
  // whole dollars, rounded to the nearest: $7,048.80 is $7,049, never cut to $7,048
  assert.match(w.text, /At \+12% with those jobs gone, you keep \$641 more a month \(\$6,408 → \$7,049\)/);
  assert.equal(whatIf({ jobs: [{ name: "A/C tune-up", price: 89, jobs_a_month: 120 }] }, s), null);
});

test("the prices sent through the upload page read back as size_a_raise's jobs", async () => {
  const fromFile = priceListArgs(uploadsA()[2].text, bank.parseCsv);
  assert.deepEqual(fromFile, { jobs: [{ name: "A/C tune-up", price: 89, jobs_a_month: 120 }, { name: "Capacitor", price: 245, jobs_a_month: 14 }], parts_and_labor_share: 40 });
  const r = await tool("size_a_raise", { from_upload: true, raise_percent: 15 });
  assert.match(r.text, /Read from the prices you sent Hubricon on Nov 30, 2026\. Parts and labor at 40% of the price, from your price list\./);
  // sized on the invoices' counts, which the files on hand measure: 10.6 tune-ups and 2.5 capacitors a month
  assert.match(r.text, /### Your what-if\n\nAt \+15%, you keep \$233 more a month \(\$934 → \$1,167\)\./);
});

test("a file that ends long before today says so, a recent one does not", () => {
  assert.match(staleness("2026-06-30", "2026-12-01"), /ends Jun 30, 2026, 154 days before today/);
  assert.equal(staleness("2026-11-20", "2026-12-01"), null);
});

test("every new answer says what it is: no absence announced, no claim it cannot back", async () => {
  const db = fakeDb();
  const outs = [
    await tool("this_week", { today: "2026-12-01" }, { db }), await tool("my_reading", {}, { db }), await tool("my_files", {}, { db }),
    await tool("my_files", {}, { key: KEY_B, db }), await tool("my_reading", {}, { db: fakeDb({ reading: false }) }),
    await tool("compare_months", { file: "bank_statement", from_upload: true }, { db }), await tool("compare_months", { file: "invoices", from_upload: true }, { db }),
    await tool("get_lines", { file: "invoices", from_upload: true, lines: [1, 2, 3] }, { db }),
    await tool("propose_move", PROPOSAL, { db }), await tool("my_record", {}, { db }),
    await tool("size_a_raise", { from_upload: true, raise_percent: 15 }, { db }), await tool("read_bank_statement", { from_upload: true }, { db }),
  ];
  for (const o of outs) {
    for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) {
      const m = rx.exec(o.text);
      assert.equal(m, null, `${name}: "${m && o.text.slice(Math.max(0, m.index - 60), m.index + 60)}"`);
    }
  }
});

test("my_files with only a store's reports on file says what from_upload reads, in words", async () => {
  const db = fakeDb({ uploads: false });
  db.rpc = ((orig) => async (name, args) => (name === "mcp_uploads"
    ? { data: { client_id: "a1a1a1a1-0000-4000-8000-000000000001", files: [{ id: "x1", report_type: "inventory_health", original_filename: "age.csv", row_count: 3, uploaded_at: "2026-09-02T00:00:00Z", storage_path: "a1a1a1a1-0000-4000-8000-000000000001/x1/age.csv" }] }, error: null }
    : orig(name, args)))(db.rpc.bind(db));
  const r = await tool("my_files", {}, { db });
  assert.match(r.text, /from_upload reads a bank statement, invoices or prices; none of those has been sent yet/);
  assert.match(r.text, /\| inventory health \| age\.csv \|/);
  assert.doesNotMatch(r.text, /reads: \./);
});

test("a proposal citing a line its file does not bear out is refused with the line's real words", async () => {
  const db = fakeDb();
  const fake = { ...PROPOSAL, move: "Drop the answering service.", expected_usd: 240, low_usd: 200, high_usd: 260,
    rests_on: [{ file: "bank statement", lines: [221], says: "AnswerFirst, $240 every month" }] };
  const r = await tool("propose_move", fake, { db });
  assert.equal(r.isError, true);
  assert.match(r.text, /what it cites is not what your files show/);
  assert.match(r.text, /line 221 reads: Apr 25, 2026 · ORIG CO NAME:MADEUP AUTO FINANCE.* · −\$845\.17/);
  assert.match(r.text, /ANSWERFIRST does not appear there; \$240 is not there\./);
  assert.equal(db.proposals.length, 0);
  const noLine = await tool("propose_move", { ...PROPOSAL, rests_on: [{ file: "bank statement", lines: [999999], says: "Lone Star Fleet Ins, $612" }] }, { db });
  assert.match(noLine.text, /line 999999: there is no such transaction line/);
  assert.equal(db.proposals.length, 0);
});

test("a true citation is stored and says what was checked; with no file on hand it says it was not checked", async () => {
  const db = fakeDb();
  const ok = await tool("propose_move", PROPOSAL, { db });
  assert.match(ok.text, /Checked against your files: bank statement lines 11, 70 show what the move says\./);
  const b = await tool("propose_move", PROPOSAL, { key: KEY_B, db });
  assert.ok(!b.isError, b.text);
  assert.match(b.text, /Not checked here: rests_on\[1\] \(no bank statement on file with Hubricon\)\. Hagen reviews every proposal before calling it, and a move resting on a file Hubricon does not hold waits until that file is shown to him/);
  assert.doesNotMatch(b.text, /by hand/);
  assert.equal(db.proposals.length, 2);
});

test("check_my_files puts the price list against the invoices and invoiced against money in, each with its file", async () => {
  const r = await tool("check_my_files");
  assert.match(r.text, /### Where they disagree/);
  assert.match(r.text, /Your price list says 120 A\/C tune-up a month; your invoices show 10\.6 a month \(Jan 5, 2026 to Jun 26, 2026\)\. A raise sized on one is 11\.4 times one sized on the other/);
  assert.match(r.text, /### What you invoiced against what came into the bank/);
  assert.match(r.text, /The two need not match/);
  assert.equal(r.structuredContent.findings.find((f) => f.kind === "count").times, 11.4);
  const b = await tool("check_my_files", {}, { key: KEY_B });
  assert.match(b.text, /Checking needs two of your files; Hubricon has none of them yet/);
});

test("size_a_raise from the uploaded prices sizes on what the invoices show was done, and says so", async () => {
  const r = await tool("size_a_raise", { from_upload: true });
  assert.match(r.text, /### Counted from your invoices\n\nYour price list and your invoices disagree on how many, so this is sized on what the invoices show was done:\n- A\/C tune-up: 10\.6 a month from your invoices \(Jan 5, 2026 to Jun 26, 2026\); your price list says 120, 11\.4 times as many\./);
  assert.match(r.text, /Your two jobs bring in \$1,556 a month/);
  assert.equal(r.structuredContent.counted_from_invoices, true);
});

test("the reading stops waiting on prices that are already on file", async () => {
  const r = await tool("my_reading");
  assert.doesNotMatch(r.text, /needs the five you tell Hagen|needs the prices you charge/);
  assert.match(r.text, /Your prices are with Hubricon now: size_a_raise with from_upload sizes a raise on them/);
});

test("compare_months says when its file is old; the bank reading ranks where the money goes", async () => {
  const c = await tool("compare_months", { file: "bank_statement", from_upload: true });
  assert.match(c.text, /The file ends Jun 30, 2026, 154 days before today/);
  const b = await tool("read_bank_statement", { from_upload: true, today: "2026-12-01" });
  assert.match(b.text, /### Where the money goes, biggest first[\s\S]*\| Gusto \| \$53,560 \| 44% \|/);
  // the card processor's own plan is never on the list to cut
  assert.doesNotMatch(b.text.split("Go down the list")[1]?.split("\n")[0] ?? "", /Square/);
});

test("a note that ends a sentence is not given a second full stop", async () => {
  const db = fakeDb();
  await tool("propose_move", PROPOSAL, { db });
  Object.assign(db.proposals[0], { status: "declined", note: "Keep it through July.", decided_at: "2026-12-01T09:00:00Z" });
  const r = await tool("my_record", {}, { db });
  assert.match(r.text, /not called\. Hagen: Keep it through July\.$/m);
  assert.doesNotMatch(r.text, /\.\./);
});

test("this_week leads with an old statement and names files that disagree", async () => {
  const r = await tool("this_week", { today: "2026-12-01" });
  const [, lead] = r.text.split("\n\n");
  assert.match(lead, /^\*\*Your statement ends Jun 30, 2026, 154 days ago\.\*\* Send this month's through your upload link/);
  assert.match(r.text, /### Your files disagree\n- Your price list says 120 A\/C tune-up a month/);
  assert.equal(r.structuredContent.statement_stale, true);
});

test("my_files says what each statement and invoices file covers, read from the file", async () => {
  const r = await tool("my_files");
  assert.match(r.text, /\| bank statement \| chase-june\.csv \| \d+ \| Jan 1, 2026 to Jun 30, 2026 \|/);
  assert.match(r.text, /\| invoices \| jobber\.csv \| \d+ \| Jan 5, 2026 to Jun 26, 2026 \|/);
});

test("the bank reading's repeat table adds up to its headline, and names are said once", async () => {
  const r = await tool("read_bank_statement", { from_upload: true, today: "2026-12-01" });
  const yearOf = r.structuredContent.repeat.year_usd;
  const rows = r.text.split("### What goes out on repeat")[1].split("###")[0].split("\n").filter((l) => /^\| (?!Payee|---)/.test(l));
  const total = rows.reduce((a, l) => a + Number(l.split("|")[5].replace(/[$,\s]/g, "")), 0);
  assert.ok(Math.abs(total - yearOf) < 1, `rows ${total} against headline ${yearOf}`);
  assert.match(r.text, /\| Card processor fees \| 6 fee lines of \$60 over 5\.9 months \| \$60 \| \$60\.54 \|/);
  assert.doesNotMatch(r.text, /Ins Ins|Prem \|/);
});

test("get_lines prints the exact cents; the what-if gives the break-even at the raise asked about", async () => {
  const l = await tool("get_lines", { file: "bank_statement", from_upload: true, lines: [221] });
  assert.match(l.text, /\| 221 \| Apr 25, 2026 \| .* \| −\$845\.17 \|/);
  const w = await tool("size_a_raise", { jobs: [{ name: "A/C tune-up", price: 89, jobs_a_month: 120, jobs_lost: 1 }], parts_and_labor_share: 40, raise_percent: 15 });
  assert.match(w.text, /At \+15% you keep more as long as you lose fewer than 1 in 5 of those jobs: 15% ÷ \(1 − 40% \+ 15%\) = 20\.0%\./);
  assert.equal(w.structuredContent.what_if.break_even.fewer_than_one_in, 5);
});

test("a citation with no lines is searched for in the whole file: found, it is stored; not there, it is refused", async () => {
  const db = fakeDb();
  const none = await tool("propose_move", { ...PROPOSAL, move: "Drop the answering service.", expected_usd: 240, low_usd: 200, high_usd: 260,
    rests_on: [{ file: "bank statement", says: "AnswerFirst answering service, $240 every month" }] }, { db });
  assert.equal(none.isError, true);
  assert.match(none.text, /no line of the bank statement you sent Hubricon on Nov 30, 2026 shows ANSWERFIRST, ANSWERING at \$240/);
  assert.match(none.text, /Payees it does show include: /);
  assert.equal(db.proposals.length, 0);
  const found = await tool("propose_move", { ...PROPOSAL, rests_on: [{ file: "bank statement", says: "Lone Star Fleet Ins, $668 every month" }] }, { db });
  assert.ok(!found.isError, found.text);
  assert.match(found.text, /Checked against your files: bank statement lines [\d, ]+ \(found by searching it\)/);
});

test("a citation of a file Hubricon does not hold is never called checked", async () => {
  const r = await tool("propose_move", { ...PROPOSAL, rests_on: [{ file: "the export you passed", lines: [5], says: "Tune-up, $99" }] });
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /Not checked here: rests_on\[1\] \(the export your AI passed is read in memory and never stored; pass it again as invoices_csv to check it here\)\. Hagen reviews every proposal before calling it, and a move resting on a file Hubricon does not hold waits until that file is shown to him/);
  assert.doesNotMatch(r.text, /Checked against your files/);
  const other = await tool("propose_move", { ...PROPOSAL, rests_on: [{ file: "my accountant's notes", says: "Tune-up, $99" }] });
  assert.match(other.text, /Not checked here: rests_on\[1\] \(Hubricon holds no copy of "my accountant's notes"\)/);
});

test("the export passed with a proposal is checked against its own lines, in memory, and never stored", async () => {
  const year = readFileSync(new URL("../../scripts/fixtures/mcp/MADE-UP-shop-year-with-a-raise.csv", import.meta.url), "utf8");
  const rows = year.split(/\r?\n/);
  const line = rows.findIndex((l) => l.includes("A/C tune-up") && l.includes("$99.00")) + 1;
  assert.ok(line > 1);
  const db = fakeDb();
  const ok = await tool("propose_move", { ...PROPOSAL, rests_on: [{ file: "the export you passed", lines: [line], says: "Tune-up, $99" }], invoices_csv: year }, { db });
  assert.ok(!ok.isError, ok.text);
  assert.match(ok.text, new RegExp(`Checked against your files: the export you passed \\(read in memory, not stored\\) line ${line} show`));
  assert.doesNotMatch(JSON.stringify(db.proposals), /Made-up Customer/);
  const wrong = await tool("propose_move", { ...PROPOSAL, rests_on: [{ file: "the export you passed", lines: [line], says: "Tune-up, $129" }], invoices_csv: year }, { db });
  assert.equal(wrong.isError, true);
  assert.match(wrong.text, /the export you passed does not show that: \$129 not on the lines named/);
  const gone = await tool("propose_move", { ...PROPOSAL, rests_on: [{ file: "the export you passed", lines: [99999], says: "Tune-up, $99" }], invoices_csv: year }, { db });
  assert.match(gone.text, /no invoice on line 99999/);
});

test("compare_months says how much of a change is the number of paydays", async () => {
  const r = await tool("compare_months", { file: "bank_statement", from_upload: true });
  assert.match(r.text, /Payday count: Gusto ran 3 times in May and 2 in June\. −\$4,120 of the change in money out is the number of paydays in the month, not spending; without it, money out changed −\$3,528\.89\./);
});

test("money owed is grouped by age, and one day is one day", async () => {
  const year = readFileSync(new URL("../../scripts/fixtures/mcp/MADE-UP-shop-year-with-a-raise.csv", import.meta.url), "utf8");
  const r = await tool("money_on_the_table", { csv: year });
  assert.match(r.text, /By age: up to 30 days past due, \$330 from 2; over 90 days, \$955 from 4\./);
  assert.doesNotMatch(r.text, /\b1 days\b/);
});

test("a processor's deposits are never shown under a fees label, and the cut list is said from what it lists", async () => {
  const r = await tool("read_bank_statement", { from_upload: true });
  assert.doesNotMatch(r.text, /\*\*Card fees:\*\* [^\n]*deposited/);
  const line = r.text.split("\n").find((l) => /other recurring charge/.test(l)) ?? "";
  const listed = (line.split("cut what you no longer use: ")[1] ?? "").split(". A plan")[0].split(", ").length;
  assert.ok(line.includes(`**${listed} other recurring charges**`), line);
  // rent is where the work is done: off the list and out of its total, and named apart
  assert.match(line, /\*\*4 other recurring charges\*\*: \$619\.66 a month\./);
  assert.match(line, /Not on the list: Oakcliff Yard \$2,400 a month, rent or a lease, where the work is done\./);
  assert.doesNotMatch(line.split("Not on the list")[0], /Oakcliff/);
});
