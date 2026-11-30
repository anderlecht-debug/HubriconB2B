import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  CORE, ALLOWED, maySend, coreSet, callAt, stage, addMonths, provingMonth, nextSweep, plainProblem, presentUpload,
  summarizeCards, statusLine, intakeView, dispatchOperator,
  BY_HAND, BY_HAND_MAX_BYTES, REFUSED, isByHand, verifyBankStatement, verifyInvoices, verifyPriceList, verifyByHand, settleByHand,
} from "./intake.js";
import * as bank from "./bank.js";
import * as start from "./start.js";

const NOW = new Date("2026-10-01T15:00:00Z"); // a Thursday

// A Supabase client wide enough for intakeView: select/eq/in/not/order/limit/maybeSingle, awaited.
function fakeDb(tables = {}, { broken = [] } = {}) {
  return {
    from(name) {
      const rows = tables[name] ?? [];
      const filters = [];
      let one = false;
      const run = () => {
        if (broken.includes(name)) return { data: null, error: { message: `relation "${name}" does not exist` } };
        const hit = rows.filter((r) => filters.every((f) => f(r)));
        return { data: one ? hit[0] ?? null : hit, error: null };
      };
      const q = {
        select() { return q; },
        eq(k, v) { filters.push((r) => r[k] === v); return q; },
        in(k, vs) { filters.push((r) => vs.includes(r[k])); return q; },
        not(k, op, v) { filters.push((r) => (op === "is" && v === null ? r[k] != null : true)); return q; },
        order() { return q; },
        limit() { return q; },
        maybeSingle() { one = true; return q; },
        then(resolve, reject) { return Promise.resolve(run()).then(resolve, reject); },
      };
      return q;
    },
  };
}

// ── the lifecycle mirror ─────────────────────────────────────────────────────

test("the stage mirrors lifecycle.py: a yes, a no, a call that has or has not happened", () => {
  const past = new Date("2026-09-30T15:00:00Z"), soon = new Date("2026-10-02T15:00:00Z");
  assert.equal(stage({ status: "pending" }, soon, NOW), "booked");
  assert.equal(stage({ status: "pending" }, null, NOW), "booked");
  assert.equal(stage({ status: "pending" }, past, NOW), "called");
  assert.equal(stage({ status: "pending", retainer_started_at: "2026-10-01T00:00:00Z" }, soon, NOW), "agreed");
  assert.equal(stage({ status: "active" }, null, NOW), "agreed");
  assert.equal(stage({ status: "past_due" }, null, NOW), "agreed");
  assert.equal(stage({ status: "declined", retainer_started_at: "2026-10-01" }, past, NOW), "declined");
  assert.equal(stage({ status: "churned", retainer_started_at: "2026-10-01" }, past, NOW), "churned");
  // the engine's own table of stages is the one mirrored here
  const py = readFileSync(new URL("../engine/src/hubricon_engine/lifecycle.py", import.meta.url), "utf8");
  assert.match(py, /STAGES = \("booked", "called", "agreed", "declined", "churned"\)/);
  assert.match(py, /retainer_started_at"\) or status in \("active", "past_due"\)/);
});

test("what may be sent at each stage is lifecycle.py's table, word for word", () => {
  const py = readFileSync(new URL("../engine/src/hubricon_engine/lifecycle.py", import.meta.url), "utf8");
  const table = py.match(/ALLOWED: dict\[str, frozenset\[str\]\] = \{([\s\S]*?)\n\}/)[1];
  const parsed = {};
  for (const [, name, body] of table.matchAll(/"(\w+)": frozenset\((?:\{([^}]*)\})?\)/g)) {
    parsed[name] = [...(body || "").matchAll(/"(\w+)"/g)].map((m) => m[1]).sort();
  }
  assert.deepEqual(Object.fromEntries(Object.entries(ALLOWED).map(([k, v]) => [k, [...v].sort()])), parsed);
  assert.equal(maySend("booked", "call_prep"), true);
  assert.equal(maySend("booked", "nudge"), false, "no nudge before the call");
  assert.equal(maySend("declined", "files"), false, "nothing after a no");
});

test("the call is the latest booking that is not a kickoff", () => {
  const at = callAt([
    { starts_at: "2026-10-01T16:00:00Z", event_type: "Hubricon call", created_at: "2026-09-20T00:00:00Z" },
    { starts_at: "2026-10-08T16:00:00Z", event_type: "Kick-off", created_at: "2026-09-29T00:00:00Z" },
    { starts_at: "2026-10-03T16:00:00Z", event_type: "Hubricon call", created_at: "2026-09-25T00:00:00Z" }, // a reschedule
  ]);
  assert.equal(at.toISOString(), "2026-10-03T16:00:00.000Z");
  assert.equal(callAt([{ starts_at: null, event_type: "call", created_at: "x" }]), null);
  assert.equal(callAt([]), null);
});

// ── dates the code keeps ─────────────────────────────────────────────────────

test("the Proving Month runs from the day of the yes to the day before the same date a month on", () => {
  assert.deepEqual(provingMonth("2026-10-01T09:30:00+00:00"), { start: "2026-10-01", end: "2026-10-31" });
  assert.deepEqual(provingMonth("2026-10-14"), { start: "2026-10-14", end: "2026-11-13" });
  // monthly.add_months clamps: a yes on 31 January runs to 27 February
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.deepEqual(provingMonth("2027-01-31"), { start: "2027-01-31", end: "2027-02-27" });
  assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
  assert.equal(provingMonth(null), null);
});

test("the next weekly pass is the next Monday at 11:00 UTC, as sweep.yml schedules it", () => {
  const yml = readFileSync(new URL("../.github/workflows/sweep.yml", import.meta.url), "utf8");
  assert.match(yml, /cron: "0 11 \* \* 1"/);
  assert.equal(nextSweep(NOW), "2026-10-05");
  assert.equal(nextSweep(new Date("2026-10-05T10:59:00Z")), "2026-10-05");
  assert.equal(nextSweep(new Date("2026-10-05T11:00:00Z")), "2026-10-12");
  assert.equal(nextSweep(new Date("2026-10-04T23:00:00Z")), "2026-10-05");
});

// ── the files ────────────────────────────────────────────────────────────────

test("every error the readers and parsers raise becomes a sentence that says what to fix", () => {
  const raised = [
    "File is not text in any supported encoding",
    "Could not find a header row in the first 20 lines",
    "CSV parse failed: Error tokenizing data. C error: Expected 3 fields in line 9, saw 5",
    "File contains a header but no data rows",
    "Unrecognized date '13/45/2026'",
    "Unrecognized time of day in '25:99'",
    "Missing required column(s) ['units_ordered']; file headers were: ['SKU', 'Title']",
    "The products export states no Cost per item and no Variant Inventory Qty. Fill in Cost per item in Shopify",
    "No usable data rows after parsing",
    "something nobody has seen before",
  ];
  const seen = new Set();
  for (const err of raised) {
    const said = plainProblem(err, "business_report");
    assert.doesNotMatch(said, /\[|\]|'\w+'|_|Error|parse failed|column\(s\)/, `the parser's words reached the client: ${said}`);
    assert.match(said, /\.$/);
    seen.add(said);
  }
  assert.equal(seen.size, raised.length - 1, "the two date errors share one fix; every other error has its own");
  assert.match(plainProblem("Missing required column(s) ['sku']", "ppc_campaign"), /“Advertising” card/);
  assert.match(plainProblem("Missing required column(s) ['unit_cost_usd']", "cogs"), /cost template/);
  // the messages mapped here are the ones the engine still raises
  const readers = readFileSync(new URL("../engine/src/hubricon_engine/ingest/readers.py", import.meta.url), "utf8");
  for (const m of ["not text in any supported encoding", "Could not find a header row", "CSV parse failed", "header but no data rows"]) {
    assert.ok(readers.includes(m), `readers.py no longer raises "${m}"`);
  }
  const cli = readFileSync(new URL("../engine/src/hubricon_engine/cli.py", import.meta.url), "utf8");
  assert.ok(cli.includes("No usable data rows after parsing"));
});

test("an upload is shown as received, read or failed; one never confirmed is not shown", () => {
  assert.equal(presentUpload({ status: "pending", report_type: "cogs" }), null);
  const read = presentUpload({ id: "u1", status: "parsed", report_type: "ppc_campaign", row_count: 412, original_filename: "c.csv",
    period_start: "2026-08-01", period_end: "2026-09-29", uploaded_at: "2026-09-30T10:00:00Z", parse_error: null });
  assert.deepEqual(read, { id: "u1", kind: "ppc_campaign", card: "ppc", filename: "c.csv", status: "parsed", rows: 412,
    period_start: "2026-08-01", period_end: "2026-09-29", uploaded_at: "2026-09-30T10:00:00Z", problem: null });
  const failed = presentUpload({ id: "u2", status: "failed", report_type: "cogs", parse_error: "File contains a header but no data rows" });
  assert.equal(failed.status, "failed");
  assert.equal(failed.rows, null);
  assert.match(failed.problem, /headings but no rows/);
  assert.equal(presentUpload({ id: "u3", status: "uploaded", report_type: "cogs", row_count: 9 }).rows, null, "no rows before it is read");
});

test("a card says Read only once a file is parsed, and a re-sent file clears its fix", () => {
  const up = (id, status, extra = {}) => presentUpload({ id, status, report_type: "business_report", original_filename: `${id}.csv`, ...extra });
  const cards = summarizeCards([
    up("aug", "parsed", { row_count: 40, period_start: "2026-08-01", period_end: "2026-08-31", uploaded_at: "2026-09-01T00:00:00Z" }),
    up("sep", "failed", { period_start: "2026-09-01", period_end: "2026-09-30", uploaded_at: "2026-09-02T00:00:00Z", parse_error: "Unrecognized date 'x'" }),
    up("jul", "parsed", { row_count: 38, period_start: "2026-07-01", period_end: "2026-07-31", uploaded_at: "2026-09-03T00:00:00Z" }),
  ]);
  assert.equal(cards.business_report.status, "failed");
  assert.equal(cards.business_report.read, 2);
  assert.equal(cards.business_report.rows, 78);
  assert.equal(cards.business_report.period_start, "2026-07-01");
  assert.equal(cards.business_report.period_end, "2026-08-31");
  assert.equal(cards.business_report.problems.length, 1);

  const again = summarizeCards([
    up("sep", "failed", { period_start: "2026-09-01", uploaded_at: "2026-09-02T00:00:00Z", parse_error: "x" }),
    up("sep2", "uploaded", { period_start: "2026-09-01", uploaded_at: "2026-09-04T00:00:00Z" }),
  ]);
  assert.equal(again.business_report.status, "received", "received, not read: nothing has parsed it yet");
  assert.equal(again.business_report.problems.length, 0);
});

// ── the status line ──────────────────────────────────────────────────────────

const booking = (starts_at) => ({ starts_at, event_type: "Hubricon call", created_at: "2026-09-25T00:00:00Z" });

test("before the call: the call, the files, and the rule for the first read; no Proving Month, no move notices", () => {
  const line = statusLine({ client: { platform: "amazon", status: "pending" }, bookings: [booking("2026-10-02T16:00:00Z")],
    uploads: [], firstReadAt: null, now: NOW });
  assert.equal(line.stage, "booked");
  assert.deepEqual(line.call, { at: "2026-10-02T16:00:00.000Z", past: false });
  assert.deepEqual(line.files, { core: CORE.amazon, in: [], count: 0, of: 2, last_upload_at: null });
  assert.deepEqual(line.first_read, { published_at: null });
  assert.equal(line.proving_month, null);
  assert.equal(line.move_notices, null);
});

test("after the yes: the Proving Month's dates and the next weekly pass", () => {
  const uploads = [
    presentUpload({ id: "a", status: "parsed", report_type: "shopify_orders", row_count: 9, uploaded_at: "2026-09-29T00:00:00Z" }),
    presentUpload({ id: "b", status: "failed", report_type: "shopify_products", parse_error: "x", uploaded_at: "2026-09-30T00:00:00Z" }),
  ];
  const line = statusLine({ client: { platform: "shopify", status: "pending", retainer_started_at: "2026-10-01T12:00:00Z" },
    bookings: [booking("2026-09-30T16:00:00Z")], uploads, firstReadAt: "2026-09-30T20:00:00Z", movesNotified: false, now: NOW });
  assert.equal(line.stage, "agreed");
  assert.equal(line.call.past, true);
  assert.deepEqual(line.files.in, ["shopify_orders"], "a file that failed is not in");
  assert.equal(line.files.last_upload_at, "2026-09-30T00:00:00Z");
  assert.equal(line.first_read.published_at, "2026-09-30T20:00:00.000Z");
  assert.deepEqual(line.proving_month, { start: "2026-10-01", end: "2026-10-31" });
  assert.deepEqual(line.move_notices, { first: true, next_pass: "2026-10-05" });
  const later = statusLine({ client: { platform: "shopify", status: "active", retainer_started_at: "2026-10-01" },
    bookings: [], uploads: [], movesNotified: true, now: NOW });
  assert.equal(later.move_notices.first, false);
});

test("after a no, nothing is promised: no first read to wait for, no Proving Month", () => {
  for (const status of ["declined", "churned"]) {
    const line = statusLine({ client: { platform: "both", status, retainer_started_at: "2026-10-01" },
      bookings: [booking("2026-09-30T16:00:00Z")], uploads: [], now: NOW });
    assert.equal(line.first_read, null);
    assert.equal(line.proving_month, null);
    assert.equal(line.move_notices, null);
    assert.equal(line.files.of, 4, "a two-platform client's core set is both platforms'");
  }
  assert.deepEqual(coreSet("both"), [...CORE.amazon, ...CORE.shopify]);
  assert.deepEqual(coreSet(undefined), CORE.amazon);
});

test("the card plan: paid with no call, so no call, no Proving Month and no move that goes live on its own", async () => {
  const paid = { platform: "shopify", status: "active", plan: "self_serve", retainer_started_at: "2026-10-01T14:00:00Z" };
  const line = statusLine({ client: paid, bookings: [], uploads: [], firstReadAt: null, movesNotified: false, now: NOW });
  assert.equal(line.stage, "agreed", "the payment is the yes");
  assert.equal(line.call, null, "nothing was booked, so no call is shown");
  assert.deepEqual(line.files, { core: CORE.shopify, in: [], count: 0, of: 2, last_upload_at: null });
  assert.deepEqual(line.first_read, { published_at: null });
  assert.equal(line.proving_month, null, "the card is charged from day one: there is no free month to show");
  assert.equal(line.move_notices, null, "the page's note says a move goes live after three days; none of theirs does");
  assert.equal(line.card_plan, true);

  // The same row on the old plan keeps every step it had.
  const old = statusLine({ client: { ...paid, plan: "retainer" }, bookings: [], uploads: [], now: NOW });
  assert.deepEqual(old.proving_month, { start: "2026-10-01", end: "2026-10-31" });
  assert.equal(old.move_notices.first, true);
  assert.equal(old.card_plan, false);

  // intakeView reads the plan from the client's own row.
  const db = fakeDb({ clients: [{ id: "c9", ...paid }], uploads: [], bookings: [], briefings: [], directives: [] });
  const view = await intakeView(db, "c9", NOW);
  assert.equal(view.platform, "shopify");
  assert.equal(view.status.card_plan, true);
  assert.equal(view.status.proving_month, null);
  assert.equal(view.status.move_notices, null);
});

test("the intake page promises a card-plan client no time for the first read, and no 90-day link", () => {
  const page = readFileSync(new URL("../intake.html", import.meta.url), "utf8");
  assert.match(page, /status\.card_plan \? "After your files are read" : "When your core files are in, or 24 hours after your last upload"/);
  assert.match(page, /cardPlan\s*\? " It is written after they are read, and says what it could not see\."/);
  assert.match(page, /<span id="link-life"> \(it expires after 90 days\)<\/span>/);
  assert.match(page, /if \(data\.status\?\.card_plan\) \$\("#link-life"\)\.textContent = "";/);
  assert.doesNotMatch(page, /calendly/i, "no booking widget anywhere on the upload page");
});

test("intakeView reads one client, and a table that is missing degrades to nothing known", async () => {
  const db = fakeDb({
    clients: [{ id: "c1", platform: "amazon", status: "pending" }, { id: "c2", platform: "shopify", status: "active" }],
    uploads: [
      { id: "u1", client_id: "c1", report_type: "sku_economics", status: "parsed", row_count: 120, original_filename: "s.csv",
        period_start: "2026-09-01", period_end: "2026-09-30", uploaded_at: "2026-09-30T10:00:00Z" },
      { id: "u2", client_id: "c1", report_type: "cogs", status: "pending" },
      { id: "u3", client_id: "c2", report_type: "shopify_orders", status: "parsed", row_count: 5 },
    ],
    bookings: [{ client_id: "c1", ...booking("2026-10-02T16:00:00Z") }],
    briefings: [{ client_id: "c2", issue_number: 1, created_at: "2026-09-20T00:00:00Z" }],
    directives: [],
  });
  const view = await intakeView(db, "c1", NOW);
  assert.equal(view.platform, "amazon");
  assert.deepEqual(view.uploads.map((u) => u.id), ["u1"], "only this client's files, and none never confirmed");
  assert.equal(view.cards.sku_economics.status, "parsed");
  assert.equal(view.status.files.count, 1);
  assert.equal(view.status.first_read.published_at, null, "another client's Issue 001 is not this client's");

  const broken = fakeDb({ clients: [{ id: "c1", platform: "shopify", status: "pending" }] }, { broken: ["uploads", "bookings", "briefings", "directives"] });
  const bare = await intakeView(broken, "c1", NOW);
  assert.equal(bare.platform, "shopify");
  assert.deepEqual(bare.uploads, []);
  assert.equal(bare.status.call, null);
});

// ── the dispatch ─────────────────────────────────────────────────────────────

test("files landing wake the operator only when the token and repo are set, and never throw", async () => {
  const calls = [];
  const ok = async (url, init) => { calls.push({ url, init }); return { status: 204 }; };
  assert.deepEqual(await dispatchOperator({}, ok), { dispatched: false, reason: "not configured" });
  assert.deepEqual(await dispatchOperator({ GITHUB_DISPATCH_TOKEN: "t" }, ok), { dispatched: false, reason: "not configured" });
  assert.equal(calls.length, 0, "nothing is called when it is not configured");

  const env = { GITHUB_DISPATCH_TOKEN: "ghp_x", GITHUB_DISPATCH_REPO: "anderlecht-debug/HubriconB2B" };
  assert.deepEqual(await dispatchOperator(env, ok), { dispatched: true });
  assert.equal(calls[0].url, "https://api.github.com/repos/anderlecht-debug/HubriconB2B/actions/workflows/operator.yml/dispatches");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.authorization, "Bearer ghp_x");
  assert.deepEqual(JSON.parse(calls[0].init.body), { ref: "main" });

  assert.deepEqual(await dispatchOperator(env, async () => ({ status: 403 })), { dispatched: false, reason: "GitHub 403" });
  assert.deepEqual(await dispatchOperator(env, async () => { throw new Error("timeout"); }), { dispatched: false, reason: "timeout" });
  assert.equal((await dispatchOperator({ ...env, GITHUB_DISPATCH_REPO: "x/y/../z" }, ok)).dispatched, false);

  // the workflow it names can be dispatched
  const yml = readFileSync(new URL("../.github/workflows/operator.yml", import.meta.url), "utf8");
  assert.match(yml, /^\s+workflow_dispatch:/m);
});

test("the API serves the view and dispatches only after files are confirmed", () => {
  const api = readFileSync(new URL("../api/intake.js", import.meta.url), "utf8");
  assert.match(api, /import \{ BY_HAND_MAX_BYTES, dispatchOperator, intakeView, isByHand, settleByHand \} from "\.\.\/lib\/intake\.js"/);
  const complete = api.slice(api.indexOf('body.action === "complete"'));
  assert.ok(complete.indexOf("dispatchOperator(") > complete.indexOf("completed.push"), "dispatch follows the storage check");
  assert.match(complete, /if \(completed\.length\)/);
  // a statement or price list is read in full after the storage check and before it counts as in
  assert.ok(complete.indexOf("o.name === name") < complete.indexOf("settleByHand("), "read only once it has landed");
  assert.match(complete, /if \(isByHand\(row\.report_type\)\) \{[\s\S]*?if \(got\.ok\) completed\.push\(row\.id\);[\s\S]*?refused\.push\(\{ upload_id: row\.id, problem: got\.problem \}\)/);
  assert.match(complete, /return Response\.json\(\{ ok: true, completed, refused \}\);/);
  assert.match(api, /select\("id, report_type, storage_path, status"\)/);
});

// ── the owner-operator's two files ─────────────────────────────────────────────

const BANK_DIR = new URL("../scripts/fixtures/bank/", import.meta.url);
const BANKS = readdirSync(BANK_DIR).filter((f) => f.endsWith(".csv")).sort();
const bankText = (f) => readFileSync(new URL(f, BANK_DIR), "utf8");
const TYPED = { jobs: [{ name: "AC tune-up", price: "129", perMonth: "40" }, { name: "Capacitor, replaced", price: "$245.50", perMonth: "12.5" }], share: "35" };

test("the API admits the three kinds, scoped by their own dates, under caps a statement, invoices and a price list fit", () => {
  const api = readFileSync(new URL("../api/intake.js", import.meta.url), "utf8");
  const set = (name) => new Set([...api.match(new RegExp(`const ${name} = new Set\\(\\[([\\s\\S]*?)\\]\\)`))[1].matchAll(/"([^"]+)"/g)].map(([, t]) => t));
  for (const kind of BY_HAND.kinds) assert.ok(set("REPORT_TYPES").has(kind), kind);
  assert.ok(set("RANGE_SCOPED").has("bank_statement"), "a statement carries its own first and last day");
  assert.ok(set("RANGE_SCOPED").has("invoices"), "so do invoices");
  assert.ok(set("SNAPSHOT_SCOPED").has("price_list"), "a price list is the day it was typed");
  assert.deepEqual(BY_HAND.kinds, ["bank_statement", "price_list", "invoices"]);
  assert.equal(BY_HAND.platform, "any");
  assert.ok(isByHand("bank_statement") && isByHand("price_list") && isByHand("invoices") && !isByHand("shopify_orders"));
  assert.ok(BY_HAND_MAX_BYTES.bank_statement >= 1048576 && BY_HAND_MAX_BYTES.invoices >= 1048576 && BY_HAND_MAX_BYTES.price_list <= 65536);
  // the uploads constraint the migration writes (not applied by the build) admits the same kinds
  const sql = readFileSync(new URL("../supabase/migrations/20261129000001_owner_operator.sql", import.meta.url), "utf8");
  const allowed = new Set([...sql.match(/uploads_report_type_check\s+check \(report_type in \(([\s\S]*?)\)\)/)[1].matchAll(/'([^']+)'/g)].map(([, t]) => t));
  assert.deepEqual([...set("REPORT_TYPES")].sort(), [...allowed].sort(), "the API and the constraint take the same kinds");
  // the stored name has every long digit run masked, as a bank's own file name can carry the account
  assert.match(api, /sanitizeFilename\(isByHand\(spec\.report_type\) \? maskDigits\(spec\.filename\) : spec\.filename\)/);
});

test("a statement is accepted only as lib/bank.js rewrites it, from every bank's export", () => {
  for (const f of BANKS) {
    const read = bank.readStatement(bankText(f));
    const out = start.bankUpload(read);
    assert.equal(out.split("\n")[0], "Date,Description,Amount", f);
    const got = verifyBankStatement(out);
    assert.deepEqual(got, { ok: true, rows: read.rows.length, period_start: read.first, period_end: read.last }, f);
    assert.deepEqual(verifyByHand("bank_statement", out), got);
  }
  // a description with a comma or a quote, and money in over $100,000: still the same three columns
  const odd = 'Date,Description,Amount\n2026-01-02,"ACME, ""THE"" SUPPLY",-1250.00\n2026-01-03,LOAN PROCEEDS,150000.00\n';
  assert.deepEqual(verifyBankStatement(odd), { ok: true, rows: 2, period_start: "2026-01-02", period_end: "2026-01-03" });
});

test("a statement in any other shape is refused with a sentence, and an account number never passes", () => {
  const ok = "Date,Description,Amount\n2026-01-02,SHELL OIL ****4431,-45.20\n";
  assert.equal(verifyBankStatement(ok).ok, true, "a masked run is what the rewrite writes");
  const refused = {
    "the bank's own file": bankText("MADE-UP-chase-checking.csv"),
    "debit and credit columns": "Date,Description,Debit,Credit\n2026-01-02,SHELL OIL,45.20,\n",
    "a header with a space": "Date, Description, Amount\n2026-01-02,SHELL OIL,-45.20\n",
    "an account column": "Date,Description,Amount,Account Number\n2026-01-02,SHELL OIL,-45.20,000123456789\n",
    "a fourth cell": "Date,Description,Amount\n2026-01-02,SHELL OIL,-45.20,000123456789\n",
    "a card number in a description": "Date,Description,Amount\n2026-01-02,CARD 4417123456789012 SHELL OIL,-45.20\n",
    "a card number in groups of four": "Date,Description,Amount\n2026-01-02,CARD 4111 1111 1111 1111 SHELL OIL,-45.20\n",
    "a card number with dashes": "Date,Description,Amount\n2026-01-02,PAYMENT TO MADEUP 4111-1111-1111-1111,-45.20\n",
    "an unmasked ACH id": "Date,Description,Amount\n2026-01-02,ORIG CO NAME:SQUARE ORIG ID:6888609287,1054.03\n",
    "account numbers for descriptions": "Date,Description,Amount\n2026-01-02,****4431,-45.20\n2026-01-03,****4431,-12.00\n2026-01-04,****4431,-9.99\n",
    "a US date": "Date,Description,Amount\n01/02/2026,SHELL OIL,-45.20\n",
    "a day that does not exist": "Date,Description,Amount\n2026-02-30,SHELL OIL,-45.20\n",
    "an amount without cents": "Date,Description,Amount\n2026-01-02,SHELL OIL,-45\n",
    "an account number for an amount": "Date,Description,Amount\n2026-01-02,SHELL OIL,000123456789\n",
    "no rows": "Date,Description,Amount\n",
    "nothing": "",
  };
  for (const [what, text] of Object.entries(refused)) {
    const got = verifyBankStatement(text);
    assert.equal(got.ok, false, what);
    assert.match(got.problem, /^[A-Z][^\n]*\.$/, `${what}: a sentence`);
    assert.doesNotMatch(got.problem, /\d{6,}/, `${what}: the refusal never repeats the digits`);
  }
  assert.match(verifyBankStatement(refused["a card number in a description"]).problem, /run of 6 or more digits/);
  for (const k of ["a card number in groups of four", "a card number with dashes"]) assert.match(verifyBankStatement(refused[k]).problem, /card number in groups/, k);
  assert.match(verifyBankStatement(refused["account numbers for descriptions"]).problem, /account numbers/);
  assert.match(verifyBankStatement(refused["the bank's own file"]).problem, /Date,Description,Amount/);
});

const INV_DIR = new URL("../scripts/fixtures/invoices/", import.meta.url);
const INVOICES = readdirSync(INV_DIR).filter((f) => f.endsWith(".csv")).sort();

test("invoices are accepted only as lib/bank.js rewrites them, from every made-up invoicing export (R7)", () => {
  assert.ok(INVOICES.length >= 5);
  for (const f of INVOICES) {
    const raw = readFileSync(new URL(f, INV_DIR), "utf8");
    const read = bank.readInvoices(raw);
    const out = start.invoicesUpload(read);
    assert.equal(out.split("\n")[0], "Date,Description,Amount", f);
    const got = verifyInvoices(out);
    assert.deepEqual(got, { ok: true, rows: read.rows.length, period_start: read.first, period_end: read.last }, f);
    assert.deepEqual(verifyByHand("invoices", out), got);
    // the export as it downloaded is refused: it is rewritten on the page first
    const asIs = verifyInvoices(raw);
    assert.equal(asIs.ok, false, f);
    assert.match(asIs.problem, /invoicing software's CSV export/);
  }
  // a card number in a description, in groups or not, never passes
  for (const d of ["Tune-up 4111 1111 1111 1111", "Tune-up 4111-1111-1111-1111", "Tune-up 4417123456789012"]) {
    const got = verifyInvoices(`Date,Description,Amount\n2026-01-02,${d},89.00\n`);
    assert.equal(got.ok, false, d);
    assert.doesNotMatch(got.problem, /\d{6,}|4111/, "the refusal never repeats the digits");
  }
});

test("the price list is accepted exactly as /start writes it, and refused in any other shape", () => {
  const csv = start.pricesCsv(TYPED);
  assert.equal(csv.split("\n")[0], start.PRICE_LIST_HEADER.join(","));
  assert.equal(start.PRICE_LIST_HEADER.join(","), "Job,Price,Jobs a month,Parts and labor share");
  assert.deepEqual(verifyPriceList(csv), { ok: true, rows: 2 });
  assert.deepEqual(verifyByHand("price_list", csv), { ok: true, rows: 2 });
  // five jobs, no share typed; a name with a long number in it is masked before it is written
  const five = { jobs: Array.from({ length: 5 }, (_, i) => ({ name: i === 4 ? "Unit 1234567" : `Job ${i}`, price: String(80 + i), perMonth: "3" })) };
  const fiveCsv = start.pricesCsv(five);
  assert.match(fiveCsv, /Unit \*\*\*\*4567/);
  assert.deepEqual(verifyPriceList(fiveCsv), { ok: true, rows: 5 });
  // a count that rounds to nothing is left out on the page, so it never reaches the server
  assert.equal(start.readPrices({ jobs: [{ name: "x", price: "10", perMonth: "0.04" }] }).jobs.length, 0);
  const H = "Job,Price,Jobs a month,Parts and labor share";
  const refused = {
    "another header": "Job,Price,Count,Share\nTune-up,129.00,40,\n",
    "no jobs": `${H}\n`,
    "six jobs": `${H}\n${Array.from({ length: 6 }, () => "Tune-up,129.00,40,").join("\n")}\n`,
    "three columns": `${H}\nTune-up,129.00,40\n`,
    "no name": `${H}\n,129.00,40,\n`,
    "a price without cents": `${H}\nTune-up,129,40,\n`,
    "a free job": `${H}\nTune-up,0.00,40,\n`,
    "no count": `${H}\nTune-up,129.00,0,\n`,
    "two decimals of a job": `${H}\nTune-up,129.00,4.25,\n`,
    "a share over 100": `${H}\nTune-up,129.00,40,150.0\n`,
    "two shares": `${H}\nTune-up,129.00,40,35.0\nRepair,245.50,12,40.0\n`,
    "an account number for a name": `${H}\nAcct 000123456789,129.00,40,\n`,
  };
  for (const [what, text] of Object.entries(refused)) {
    const got = verifyPriceList(text);
    assert.equal(got.ok, false, what);
    assert.match(got.problem, /^[A-Z][^\n]*\.$/, `${what}: a sentence`);
  }
  assert.equal(verifyByHand("shopify_orders", csv).ok, false, "only the two kinds are read on arrival");
});

/** A store with one object in it, and an uploads table, as settleByHand sees them. */
function storeDb({ text = null, downloadError = null, removeError = null } = {}) {
  const calls = { removed: [], updates: [] };
  return {
    calls,
    storage: {
      from: () => ({
        async download() { return downloadError ? { data: null, error: { message: downloadError } } : { data: new Blob([text]), error: null }; },
        async remove(paths) { calls.removed.push(...paths); return { data: null, error: removeError ? { message: removeError } : null }; },
      }),
    },
    from: (table) => ({
      update(patch) { return { eq: async (k, v) => { calls.updates.push({ table, patch, [k]: v }); return { error: null }; } }; },
    }),
  };
}
const ROW = (report_type) => ({ id: "u1", report_type, storage_path: "c1/u1/stmt.csv", status: "pending" });

test("a statement that passes is marked read with its own rows and days, and nothing is deleted", async () => {
  const read = bank.readStatement(bankText("MADE-UP-wells-fargo-checking.csv"));
  const db = storeDb({ text: start.bankUpload(read) });
  const got = await settleByHand(db, "intake", ROW("bank_statement"), NOW);
  assert.deepEqual(got, { ok: true, rows: read.rows.length });
  assert.deepEqual(db.calls.removed, []);
  assert.deepEqual(db.calls.updates, [{ table: "uploads", id: "u1", patch: {
    status: "parsed", row_count: read.rows.length, parse_error: null, parsed_at: NOW.toISOString(), uploaded_at: NOW.toISOString(),
    period_start: read.first, period_end: read.last } }]);
  // and the page then says Read, never Received
  const shown = presentUpload({ ...ROW("bank_statement"), ...db.calls.updates[0].patch, original_filename: "stmt.csv" });
  assert.equal(shown.status, "parsed");
  assert.equal(shown.card, "bank_statement");
  // the price list the same way, with no dates of its own
  const p = storeDb({ text: start.pricesCsv(TYPED) });
  assert.deepEqual(await settleByHand(p, "intake", ROW("price_list"), NOW), { ok: true, rows: 2 });
  assert.equal(p.calls.updates[0].patch.status, "parsed");
  assert.equal("period_start" in p.calls.updates[0].patch, false);
});

test("a refused file is deleted from the store, and its row says what to fix in the page's words", async () => {
  const db = storeDb({ text: "Date,Description,Amount\n2026-01-02,CARD 4417123456789012 SHELL OIL,-45.20\n" });
  const got = await settleByHand(db, "intake", ROW("bank_statement"), NOW);
  assert.equal(got.ok, false);
  assert.equal(got.deleted, true);
  assert.deepEqual(db.calls.removed, ["c1/u1/stmt.csv"], "the file with the card number is not kept");
  assert.match(got.problem, /run of 6 or more digits.* The file was deleted from your store\.$/);
  const [{ patch }] = db.calls.updates;
  assert.equal(patch.status, "failed");
  assert.equal(patch.parse_error, `${REFUSED}${got.problem}`);
  const shown = presentUpload({ ...ROW("bank_statement"), ...patch, original_filename: "stmt.csv" });
  assert.equal(shown.problem, got.problem, "the client reads the sentence, without the prefix");
  assert.equal(summarizeCards([shown]).bank_statement.status, "failed");

  // a delete the store refuses is never said to have happened
  const stuck = storeDb({ text: "nonsense", removeError: "denied" });
  const said = await settleByHand(stuck, "intake", ROW("bank_statement"), NOW);
  assert.equal(said.deleted, false);
  assert.doesNotMatch(said.problem, /deleted/);

  // a file the store cannot hand back changes nothing, and is asked for again
  const gone = storeDb({ downloadError: "not found" });
  assert.deepEqual(await settleByHand(gone, "intake", ROW("price_list"), NOW), { ok: false, problem: null });
  assert.deepEqual(gone.calls.updates, []);
  assert.deepEqual(gone.calls.removed, []);
});

test("an owner-operator's line: either file is enough, and the first sealed call takes the first read's place", () => {
  const card = { platform: "any", status: "pending", plan: "self_serve", retainer_started_at: "2026-10-01T14:00:00Z" };
  const none = statusLine({ client: card, bookings: [], uploads: [], now: NOW });
  assert.deepEqual(none.files, { core: ["bank_statement", "price_list", "invoices"], in: [], count: 0, of: 1, either: true, last_upload_at: null });
  assert.equal(none.first_read, null, "no engine read is written for a bank statement or a price list");
  assert.deepEqual(none.first_call, { delivered: false });
  assert.equal(none.card_plan, true);
  const one = statusLine({ client: card, bookings: [], now: NOW,
    uploads: [presentUpload({ id: "p", status: "parsed", report_type: "price_list", row_count: 3, uploaded_at: "2026-10-01T15:00:00Z" })] });
  assert.equal(one.files.count, 1, "the prices alone are enough to start");
  assert.deepEqual(one.files.in, ["price_list"]);
  // delivered once go-live has charged the card, which only the first sealed call's delivery does
  assert.deepEqual(statusLine({ client: { ...card, status: "active" }, bookings: [], uploads: [], now: NOW }).first_call, { delivered: true });
  assert.equal(statusLine({ client: { ...card, status: "churned" }, bookings: [], uploads: [], now: NOW }).first_call, null);
  // every other client's line is as it was
  assert.equal(statusLine({ client: { platform: "shopify", status: "pending" }, bookings: [], uploads: [], now: NOW }).first_call, null);
});

test("the upload page gives an owner-operator their three cards and the right lines, and nobody else those cards", () => {
  const page = readFileSync(new URL("../intake.html", import.meta.url), "utf8");
  assert.match(page, /<div class="card" data-type="bank_statement" data-platform="any">/);
  assert.match(page, /<div class="card" data-type="invoices" data-platform="any">/);
  assert.match(page, /<div class="card" data-type="price_list" data-platform="any">/);
  assert.match(page, /const keepCard = \(want, p\) => \(p === "any" \? want === "any"\s*: want !== "any" && \(want === "both" \|\| p === "both" \|\| want === p\)\);/);
  // the statement and the invoices are read on the page and only their rewrite leaves it, under a masked name
  assert.match(page, /import \{ readStatement, readInvoices, rewrite, maskDigits \} from "\/lib\/bank\.js";/);
  assert.match(page, /invoices: \{ read: "readInvoices"/);
  assert.match(page, /if \(type === "bank_statement" \|\| type === "invoices"\) return readBank\(input, statusEl, type\);/);
  assert.match(page, /new File\(\[reader\.rewrite\(read\)\], reader\.maskDigits\(file\.name\), \{ type: "text\/csv" \}\)/);
  assert.match(page, /for \(const kind of \["bank_statement", "invoices"\]\)\{/);
  assert.match(page, /new File\(\[reader\.pricesCsv\(typed\)\], "five-numbers\.csv"/);
  assert.match(page, /if \(f\.either\) step\("Files", allIn \? "Your file is in" : "A bank statement, your invoices or your prices"/);
  assert.match(page, /step\("First sealed call", done \? "Delivered" : "Prepared from your file"/);
  assert.match(page, /if \(p === "any"\) \$\("#read-note"\)\.textContent = "We read each file the moment it arrives\./);
  assert.match(page, /const \{ completed, refused = \[\] \} = await api\(/);
});
