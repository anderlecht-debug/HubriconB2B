// The client's Profit Record (portal.html), checked without a browser.
//
// The page keeps its arithmetic and its sentences in one block, between
// `/* portal:pure` and `/* /portal:pure */`: no DOM, no network, no clock but the
// one handed in. This file runs that block in node:vm against fixtures, so each
// number on the scoreboard and each sentence about money has a test saying why
// it is true. The rest is read as text: what the page must never say, the one
// printed page, and the migration the portal writes through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const html = read("portal.html");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const migration = read("supabase/migrations/20261001000006_portal_consents.sql");

function pure() {
  const start = html.indexOf("/* portal:pure");
  const end = html.indexOf("/* /portal:pure */");
  assert.ok(start > 0 && end > start, "portal.html keeps its arithmetic between the portal:pure markers");
  return vm.runInNewContext(`${html.slice(start, end)}\n;P`, { PORTAL_LOCALE: "en-US" });
}
const P = pure();
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h);          // local noon: a calendar day, wherever the test runs
const strip = (s) => String(s).replace(/<[^>]+>/g, "");
// values made inside the vm carry its own Array and Object: compare them as data
const same = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, message);

const row = (o) => ({ channel: "amazon", fee_usd: 6000, disputed_usd: 0, free: false, moves: [], ...o });
const JUN = { month_index: 0, month_start: "2026-06-03", month_end: "2026-07-02", free: true };
const JUL = { month_index: 1, month_start: "2026-07-03", month_end: "2026-08-02" };
const AUG = { month_index: 2, month_start: "2026-08-03", month_end: "2026-09-02" };
const agreed = { id: "c1", status: "pending", plan: "retainer", created_at: "2026-05-28T15:00:00Z", retainer_started_at: "2026-06-03T15:00:00Z" };
const mv = (directive_id, usd, attribution, kind, verdict = "measured") => ({ directive_id, usd, attribution, kind, verdict });

// ── proven since day one: one number, one basis at a time ────────────────────

test("proven is every month on the Record after disputes, all channels, once a month exists", () => {
  const months = P.monthsOf([
    row({ ...JUN, attributed_usd: 2900 }),
    row({ ...JUL, attributed_usd: 5000 }),
    row({ ...JUL, channel: "shopify", attributed_usd: 2000, disputed_usd: 500 }),
  ]);
  assert.equal(months.length, 2);
  assert.equal(months[1].total, 6500);
  const proven = P.provenOf(months, { value_total: 99999 }, []);
  same({ ...proven }, { basis: "record", value: 9400 });
  assert.equal(P.provenLabel(proven, agreed, "agreed", at(2026, 9, 1)), "Proven on your Profit Record since day one");
});

test("before the first month closes, the number is what is measured so far, and says when the month closes", () => {
  const proven = P.provenOf([], { value_total: 1234 }, []);
  same({ ...proven }, { basis: "measured", value: 1234 });
  assert.equal(P.provenLabel(proven, agreed, "agreed", at(2026, 6, 20)), "Measured so far · your first month closes Jul 2");
  assert.equal(P.provenLabel(proven, agreed, "agreed", at(2026, 7, 5)), "Measured so far · your first month closed Jul 2");
  // no chart pack yet: the measured moves themselves
  const fromMoves = P.provenOf([], null, [{ measured_at: "2026-07-01", measured_impact_usd: 400 }, { measured_impact_usd: 900 }]);
  assert.equal(fromMoves.value, 400);
});

test("the number ticks up only from a number of the same kind; a basis switch or a dispute is set, never animated", () => {
  assert.equal(P.tickPlan(null, { basis: "record", value: 10 }).animate, false);
  assert.equal(P.tickPlan({ basis: "measured", value: 9000 }, { basis: "record", value: 4000 }).animate, false);
  assert.equal(P.tickPlan({ basis: "measured", value: 100 }, { basis: "record", value: 4000 }).animate, false);
  assert.equal(P.tickPlan({ basis: "record", value: 9000 }, { basis: "record", value: 8600 }).animate, false);
  same({ ...P.tickPlan({ basis: "record", value: 8000 }, { basis: "record", value: 9400 }) }, { animate: true, from: 8000 });
  assert.match(script, /P\.tickPlan\(prev, proven\)/, "showProven decides through tickPlan");
  assert.doesNotMatch(html, /<section[^>]*id="score"[^>]*aria-live/, "the count-up is not read out frame by frame");
  assert.match(html, /id="score-sr" aria-live="polite"/);
});

// ── the month table reads the invoice, never assumes one ─────────────────────

test("each month's outcome is what became of its invoice", () => {
  const [jun, jul, aug] = P.monthsOf([row({ ...JUN, attributed_usd: 2900 }), row({ ...JUL, attributed_usd: 7300 }),
    row({ ...AUG, attributed_usd: 5030 })]);
  const say = (m, inv) => P.outcomeText(m, P.outcomeOf(m, inv));
  assert.equal(say(jun, null), "Free: the Proving Month");
  assert.equal(say(jul, null), "Cleared · billing not switched on yet");
  assert.equal(say(jul, { status: "open", issued_at: "2026-08-10T15:00:00" }), "Cleared · sent Aug 10");
  assert.equal(say(jul, { status: "paid", paid_at: "2026-08-14T15:00:00" }), "Cleared · paid Aug 14");
  assert.equal(say(jul, { status: "draft" }), "Cleared · invoice not sent yet");
  assert.equal(say(aug, null), "Under the fee: free · no invoice");
  assert.equal(say(aug, { status: "void", voided_at: "2026-09-10" }), "Under the fee: free · voided unsent");
  assert.equal(say(aug, { status: "paid", refunded_usd: 6000 }), "Under the fee: free · refunded $6,000");
  const disputed = P.monthsOf([row({ ...AUG, attributed_usd: 7000, disputed_usd: 1500 })])[0];
  assert.equal(say(disputed, { status: "void" }), "Under the fee: free · voided", "a month a dispute took under may have been sent");
  assert.equal(say(disputed, { status: "open", issued_at: "2026-09-10T15:00:00" }), "Under the fee after a dispute · sent Sep 10");
});

test("a billed month links its invoice, and only Stripe's own invoice page", () => {
  const jul = P.monthsOf([row({ ...JUL, attributed_usd: 7300 })])[0];
  const aug = P.monthsOf([row({ ...AUG, attributed_usd: 5030 })])[0];
  const url = "https://invoice.stripe.com/i/acct_1/test_x";
  const link = (m, inv) => P.invoiceLink(inv, P.outcomeOf(m, inv));
  const sent = { status: "open", number: "HUB-0002", hosted_invoice_url: url, issued_at: "2026-08-10T15:00:00" };
  assert.equal(link(jul, sent), ` · <a href="${url}" target="_blank" rel="noopener">Invoice HUB-0002</a>`);
  assert.match(link(jul, { ...sent, status: "paid" }), /Invoice HUB-0002<\/a>$/, "paid: the page carries the receipt");
  assert.match(link(aug, { ...sent, status: "paid", refunded_usd: 6000 }), /href=/, "refunded: the credit note is on it");
  assert.equal(link(jul, { ...sent, status: "draft" }), "", "a held invoice is not the client's to see");
  assert.equal(link(aug, { ...sent, status: "void" }), "", "a voided month has nothing to pay or file");
  assert.equal(link(jul, null), "");
  assert.equal(link(jul, { ...sent, hosted_invoice_url: "https://evil.example/i/x" }), "");
  assert.equal(link(jul, { ...sent, hosted_invoice_url: null }), "");
  assert.match(link(jul, { ...sent, number: '<b>"x' }), /Invoice &lt;b&gt;&quot;x<\/a>/);
  assert.match(script, /select=status,number,hosted_invoice_url,/, "the portal reads the invoice's number and page");
});

test("the sentence under the number says 'our bill' only when a bill was sent", () => {
  const jul = P.monthsOf([row({ ...JUL, attributed_usd: 7300 })])[0];
  const none = P.monthSentence(jul, P.outcomeOf(jul, null));
  assert.doesNotMatch(none, /Our bill/);
  assert.match(none, /Billing is not switched on yet, so no invoice exists for it\./);
  const sent = strip(P.monthSentence(jul, P.outcomeOf(jul, { status: "open", issued_at: "2026-08-10T15:00:00" })));
  assert.equal(sent, "Jul 3 – Aug 2: your Record measured $7,300. Our bill for it: $6,000, sent Aug 10. You are $1,300 up on the month.");
  const jun = P.monthsOf([row({ ...JUN, attributed_usd: 2900 })])[0];
  assert.match(P.monthSentence(jun, P.outcomeOf(jun, null)), /That was your Proving Month: free, whatever it measured\./);
  assert.doesNotMatch(script, /this is your Proving Month/, "no 'this is your Proving Month' after it has ended");
});

test("an invoice belongs to the month the gate judged, or to the month it bills in arrears", () => {
  const sched = P.schedule("2026-06-03T15:00:00Z", at(2026, 10, 1));
  same(sched.map((m) => m.index), [0, 1, 2, 3]);
  const jul = { index: 1 }, aug = { index: 2 };
  const judged = { gate_month_index: 1, status: "paid", issued_at: "2026-08-10" };
  const unjudged = { gate_month_index: null, status: "draft", period_start: "2026-09-03", issued_at: "2026-09-03" };
  assert.equal(P.invoiceFor(jul, [judged, unjudged], sched), judged);
  assert.equal(P.invoiceFor(aug, [judged, unjudged], sched), unjudged);
  assert.equal(P.invoiceFor({ index: 0 }, [judged, unjudged], sched), null);
  assert.equal(P.billedTotal([{ status: "paid", amount_due: 6000 }, { status: "open", amount_due: 6000, refunded_usd: 6000 },
    { status: "void", amount_due: 6000 }, { status: "draft", amount_due: 6000 }]), 6000);
});

// ── where the client stands: nothing assumes a yes before one is given ───────

test("the stage is read the way the engine reads it (lifecycle.stage)", () => {
  const now = at(2026, 10, 1);
  assert.equal(P.stageOf({ status: "pending" }, "2026-10-06T15:00:00Z", now), "booked");
  assert.equal(P.stageOf({ status: "pending" }, null, now), "booked");
  assert.equal(P.stageOf({ status: "pending" }, "2026-09-28T15:00:00Z", now), "called");
  assert.equal(P.stageOf({ status: "pending", retainer_started_at: "2026-09-29" }, null, now), "agreed");
  assert.equal(P.stageOf({ status: "active" }, null, now), "agreed");
  assert.equal(P.stageOf({ status: "past_due" }, null, now), "agreed");
  assert.equal(P.stageOf({ status: "declined", retainer_started_at: null }, null, now), "declined");
  assert.equal(P.stageOf({ status: "churned", retainer_started_at: "2026-06-03" }, null, now), "churned");
  assert.equal(P.provenLabel({ basis: "measured", value: 0 }, { status: "pending" }, "booked", now), "Your Profit Record");
  // the copy before a yes is about the call and the yes, never a month that has not begun
  const booked = { client: { status: "pending", plan: "retainer", created_at: "2026-09-20T15:00:00Z" }, stage: "booked",
    callAt: "2026-10-06T15:00:00Z", months: [], invoices: [], sched: [], now };
  assert.match(P.scoreLine(booked), /^Your call is Tuesday, October 6\b.*\. Your Proving Month starts the day you say yes after the call/);
  assert.match(script, /"Client since"|Client since \$\{fmonth\(c\.client\.retainer_started_at\)\}/);
  assert.doesNotMatch(script, /fmonth\(client\.created_at\)/, "'Client since' is the yes, not the booking");
});

// ── the heartbeat ─────────────────────────────────────────────────────────────

test("the next check is the next Monday 11:00 UTC, and only for clients the sweep visits", () => {
  const utc = (s) => new Date(s);
  assert.equal(P.nextCheck(utc("2026-10-01T09:00:00Z")).toISOString(), "2026-10-05T11:00:00.000Z");
  assert.equal(P.nextCheck(utc("2026-10-05T10:59:00Z")).toISOString(), "2026-10-05T11:00:00.000Z");
  assert.equal(P.nextCheck(utc("2026-10-05T11:00:00Z")).toISOString(), "2026-10-12T11:00:00.000Z");
  assert.equal(P.nextCheck(utc("2026-10-04T23:00:00Z")).toISOString(), "2026-10-05T11:00:00.000Z");
  const now = utc("2026-10-01T15:00:00Z");
  assert.match(P.heartbeat("2026-09-28T11:42:00Z", { status: "active" }, now), /^Last checked 3 days ago · next check \w+day, Oct \d+$/);
  assert.equal(P.heartbeat("2026-09-28T11:42:00Z", { status: "past_due" }, now), "Last checked 3 days ago");
  assert.equal(P.heartbeat(null, { status: "active" }, now), "");
  assert.doesNotMatch(script, /within the hour/i);
  assert.doesNotMatch(script, /id="asof"|#asof/, "no 'as of' the browser's own date");
  assert.match(script, /addEventListener\("visibilitychange"/);
  assert.match(script, /REFRESH_MS = 5 \* 60 \* 1000/);
});

// ── the save and the forward line ────────────────────────────────────────────

const july = () => P.monthsOf([row({ ...JUN, attributed_usd: 2900 }), row({ ...JUL, attributed_usd: 7342.5, moves: [
  mv("d1", 2400, "isolated", "ad_bleed_terms"), mv("d3", 980, "attributable", "price_step"),
  mv("d4", 1342.5, "direct", "recovery_filing"), mv("d5", 0, "none", "campaign_trim", "closed")] })]);

test("the save counts leaks still held shut in the latest month, never a one-off reimbursement", () => {
  assert.equal(strip(P.heldLine(july())), "2 leaks held shut · $3,380 held in Jul 3 – Aug 2");
  const disputed = P.monthsOf([row({ ...JUL, attributed_usd: 3380, disputed_usd: 3000, moves: [mv("d1", 2400, "isolated"), mv("d3", 980, "attributable")] })]);
  assert.equal(strip(P.heldLine(disputed)), "2 leaks held shut · $380 held in Jul 3 – Aug 2", "never above the month after disputes");
  assert.equal(P.heldLine([]), null);
});

test("one forward line, for a client who said yes, after a closed month, labelled as a straight line", () => {
  const months = july();
  const proven = P.provenOf(months, null, []);
  const now = at(2026, 10, 1);
  assert.equal(P.monthsLeftInYear(now), 3);
  const f = P.forwardLine("agreed", months, proven, now);
  assert.equal(f.rate, 3380);
  assert.equal(strip(f.html), "By December 31, 2026, at this rate: $20,383.A straight line through what is already measured. Not a forecast, not a promise.");
  assert.equal(P.FORWARD_NOTE, "A straight line through what is already measured. Not a forecast, not a promise.");
  for (const stage of ["booked", "called", "declined", "churned"]) assert.equal(P.forwardLine(stage, months, proven, now), null, stage);
  assert.equal(P.forwardLine("agreed", [], { basis: "measured", value: 5000 }, now), null);
});

// ── the scary moment ─────────────────────────────────────────────────────────

test("the alert under the score is the freshest warning from the latest sweep, or nothing", () => {
  const packs = [{ run_id: "r9", created_at: "2026-09-28T11:42:00Z" }, { run_id: "r9b", created_at: "2026-09-28T11:30:00Z" },
    { run_id: "r8", created_at: "2026-09-21T11:40:00Z" }];
  const alerts = [
    { id: "old", run_id: "r8", severity: "critical", created_at: "2026-09-21T11:39:00Z" },
    { id: "info", run_id: "r9", severity: "info", created_at: "2026-09-28T11:41:00Z" },
    { id: "warn", run_id: "r9", severity: "warning", created_at: "2026-09-28T11:40:00Z" },
    { id: "warn2", run_id: "r9b", severity: "warning", created_at: "2026-09-28T11:29:00Z" },
  ];
  assert.equal(P.freshAlert(alerts, packs).id, "warn");
  assert.equal(P.freshAlert([...alerts, { id: "crit", run_id: "r9b", severity: "critical", created_at: "2026-09-28T11:28:00Z" }], packs).id, "crit");
  assert.equal(P.freshAlert([...alerts, { id: "net", run_id: null, severity: "warning", created_at: "2026-09-30T08:00:00Z" }], packs).id, "net");
  assert.equal(P.freshAlert(alerts.filter((a) => a.id === "old" || a.id === "info"), packs), null);
  assert.equal(P.freshAlert(alerts, []), null);
  for (const gone of ["escalated — action issued", "flagged at last sweep", "already has a reorder waiting"]) {
    assert.ok(!html.includes(gone), `"${gone}" is back`);
  }
});

// ── every leak named, and sealed ─────────────────────────────────────────────

test("each leak is named on the product as the client names it", () => {
  const names = { "KT-17": "1.7L Gooseneck Kettle" };
  assert.equal(P.leakName({ kind: "fee_anomaly", evidence: { sku: "KT-17" } }, names), "A fee change on 1.7L Gooseneck Kettle");
  assert.equal(P.leakName({ kind: "price_step", evidence: { item_id: "PO-2" } }, names), "Price on PO-2");
  assert.equal(P.leakName({ kind: "ad_bleed_terms", evidence: { campaign_name: "Auto — Kettles" } }, names), "Search terms spending with no sales in Auto — Kettles");
  assert.equal(P.leakName({ kind: "fee_anomaly", evidence: { scope: "fee_type", item_id: "fba_fee_per_unit" } }, names), "A fee change on fba fee per unit");
  assert.equal(P.leakName({ kind: "something_new", action_text: "Do the thing." }, names), "Do the thing.");
});

test("moves fall into sealed and holding, paid once, called, stopped holding, missed and not made", () => {
  const months = P.monthsOf([row({ ...AUG, attributed_usd: 2400, moves: [mv("d1", 2400, "isolated"), mv("d2", 0, "isolated", "fee_anomaly", "closed")] })]);
  const d = (id, o) => ({ id, status: "done", issued_at: "2026-07-01", ...o });
  const { groups } = P.groupMoves([
    d("d1", { measured_at: "2026-07-20", measured_impact_usd: 2400, attribution: "isolated" }),
    d("d2", { measured_at: "2026-07-21", measured_impact_usd: 1650, attribution: "isolated" }),
    d("d4", { measured_at: "2026-07-22", measured_impact_usd: 1342.5, attribution: "direct", kind: "recovery_filing" }),
    d("d5", { measured_at: "2026-07-23", measured_impact_usd: 0, status: "closed" }),
    d("d6", { executed_at: "2026-09-24" }),
    d("d7", { status: "issued" }),
    d("d8", { status: "declined" }),
    d("d9", { status: "draft" }),
  ], months);
  const ids = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.map((x) => x.id)]));
  same(ids, { holding: ["d1"], once: ["d4"], called: ["d6", "d7"], stopped: ["d2"], missed: ["d5"], notMade: ["d8"] });
  for (const label of ["Sealed and holding", "Called, not yet measured", "Missed, shown at what it earned"]) assert.ok(script.includes(`"${label}"`), label);
  assert.ok(!script.includes('["Measured", sealed'), "the old 'Measured' group label is gone");
});

test("the seal beside each move is the promise's first twelve characters; the head reads in eight groups of eight", () => {
  const leaf = "3f9a1c0b2e7d" + "a".repeat(52);
  const seals = P.sealsByMove([
    { entry: "called", directive_id: "d1", leaf, sealed: "late" },
    { entry: "measured", directive_id: "d1", leaf: "f".repeat(64) },
    { entry: "called", directive_id: "d2", leaf: "8c01e4d27b55" + "b".repeat(52), sealed: "at_issue" },
  ]);
  same({ ...seals.d1 }, { short: "3f9a1c0b2e7d", late: true });
  assert.equal(strip(P.sealHtml(seals.d1)), " · seal 3f9a1c0b2e7d · sealed late");
  assert.equal(strip(P.sealHtml(seals.d2)), " · seal 8c01e4d27b55");
  assert.match(P.sealHtml(seals.d2), /class="hash"/);
  const head = "9d4e0c7a1b2f3e8d5c6a7b9e0f1d2c3b4a5e6f708192a3b4c5d6e7f8091a2b3c";
  assert.equal(P.grouped(head), "9d4e0c7a 1b2f3e8d 5c6a7b9e 0f1d2c3b 4a5e6f70 8192a3b4 c5d6e7f8 091a2b3c");
  assert.match(script, /Called \$\{fdate\(d\.issued_at\)\}\$\{P\.sealHtml\(seal\)\}/);
});

// ── the one page ─────────────────────────────────────────────────────────────

test("the printed page carries the Record, its method and the head, and nothing unproven", () => {
  const months = july();
  const head = "9d4e0c7a1b2f3e8d5c6a7b9e0f1d2c3b4a5e6f708192a3b4c5d6e7f8091a2b3c";
  const out = P.printHtml({
    company: "Northwind Kitchen", now: at(2026, 10, 1), lastAt: "2026-09-28T11:42:00Z",
    label: "Proven on your Profit Record since day one", proven: P.provenOf(months, null, []), months,
    outcome: (m) => P.outcomeText(m, P.outcomeOf(m, null)),
    sealed: [{ id: "d1", kind: "ad_bleed_terms", evidence: {}, attribution: "isolated", measured_impact_usd: 2400 }],
    seals: { d1: { short: "3f9a1c0b2e7d", late: false } }, names: {}, head,
  });
  const text = strip(out);
  assert.ok(text.includes("Northwind Kitchen"));
  assert.ok(text.includes("Proven on your Profit Record since day one"));
  assert.ok(text.includes("$10,243"));
  assert.ok(text.includes("Cleared · billing not switched on yet"));
  assert.ok(text.includes("Search terms spending with no sales") && text.includes("isolated") && text.includes("3f9a1c0b2e7d"));
  assert.ok(text.endsWith("Kept by Hubricon · Written down first · Record head 9d4e0c7a 1b2f3e8d 5c6a7b9e 0f1d2c3b 4a5e6f70 8192a3b4 c5d6e7f8 091a2b3c · Check this Record's export at hubricon.com/verify"));
  assert.equal((out.match(/<li>/g) || []).length, 3, "a three-line method");
  for (const never of [P.FORWARD_NOTE, "at this rate", "found, not yet measured", "forecast", "expected"]) {
    assert.ok(!text.includes(never), `the printed page says "${never}"`);
  }
  assert.match(html, /id="print"[^>]*>Print one page</);
  assert.match(html, /@media print \{[\s\S]*#app > \*:not\(#print-page\) \{ display: none !important; \}/);
});

test("a hash is set in Inter: slashed zero, tabular, no monospace anywhere", () => {
  assert.doesNotMatch(html, /monospace/i);
  const rule = html.match(/\.hash \{[^}]*\}/)[0];
  assert.match(rule, /font-family: var\(--font\)/);
  assert.match(rule, /font-size: var\(--t-12\)/);
  assert.match(rule, /font-feature-settings: "zero"/);
  assert.match(rule, /font-variant-numeric: tabular-nums/);
});

// ── yours ────────────────────────────────────────────────────────────────────

test("each permission the terms name, with its state; withdrawal is one click where the RPC exists", () => {
  const caps = { consent_kinds: ["anonymised_results", "testimonial", "calibration", "network"], withdraw_only: ["named_results"] };
  const rows = P.consentRows([
    { kind: "anonymised_results", granted: true, answered_at: "2026-08-11T09:00:00" },
    { kind: "testimonial", granted: null },
    { kind: "calibration", granted: false, answered_at: "2026-08-11T09:00:00" },
  ], caps);
  same(rows.map((r) => r.kind), ["anonymised_results", "testimonial", "calibration", "network"]);
  same(rows.map((r) => r.state), ["Given Aug 11", "Asked, not answered", "Not given · Aug 11", "Not asked yet"]);
  same(rows.map((r) => r.canWithdraw), [true, false, false, false]);
  assert.ok(P.consentRows([{ kind: "named_results", granted: true }], caps).find((r) => r.kind === "named_results").canWithdraw);
  assert.ok(P.consentRows([{ kind: "anonymised_results", granted: true }], null).every((r) => !r.canWithdraw), "no RPC, no button");
  assert.equal(P.CHANGE_BY_EMAIL, "Reply to any email from us to change this.");
  assert.equal(P.referralUrl("nk7Qx2aB"), "https://www.hubricon.com/?ref=nk7Qx2aB");
  assert.equal(P.referralUrl("<script>"), null);
  assert.match(script, /rpc\("my_portal", \{ p_client_id: client\.id \}\)/);
  assert.match(script, /\/rest\/v1\/rpc\/set_my_consent/);
});

test("the migration lets a member withdraw only what the terms name, and give back only what was asked", () => {
  assert.match(migration, /create or replace function public\.set_my_consent\(p_client_id uuid, p_kind text, p_granted boolean\)/);
  assert.match(migration, /security definer\s+set search_path = ''/);
  assert.match(migration, /from public\.client_users u\s+where u\.user_id = \(select auth\.uid\(\)\) and u\.client_id = p_client_id/);
  assert.match(migration, /p_kind in \('anonymised_results', 'testimonial', 'calibration', 'network'\)/);
  assert.match(migration, /p_kind = 'named_results' and p_granted is false/);
  assert.match(migration, /revoke execute on function public\.set_my_consent\(uuid, text, boolean\) from public, anon;/);
  assert.match(migration, /revoke execute on function public\.my_portal\(uuid\) from public, anon;/);
  // the kinds the RPC accepts are the /say page's, less the one the terms do not name
  // (the /say page's words and kinds moved to lib/consent_page.js on 2026-10-01)
  const say = read("lib/consent_page.js").match(/export const KINDS = \[([^\]]+)\]/)[1].match(/"([a-z_]+)"/g).map((s) => s.slice(1, -1));
  same(say.filter((k) => k !== "named_results").sort(), ["anonymised_results", "calibration", "network", "testimonial"]);
});

// ── never two workspaces on one page; never a dead link ──────────────────────

test("every table the page reads is scoped to the workspace on screen", () => {
  const load = script.slice(script.indexOf("async function loadNow"), script.indexOf("/* ── freshness"));
  const reads = [...load.matchAll(/\/rest\/v1\/(?!rpc\/)([a-z_]+)\?([^`]*)`/g)].filter(([, t]) => t !== "clients");
  assert.ok(reads.length >= 12, `found ${reads.length} reads`);
  for (const [, table, query] of reads) assert.match(query, /\$\{f\}/, `${table} is read without the workspace filter`);
  assert.doesNotMatch(script, /clients\[0\];\s*\n\s*\$\("#company"\)/);
  assert.doesNotMatch(html, /id="export-link"[^>]*href="#"/);
  assert.match(html, /<button class="link" id="export-link" type="button">/);
  assert.match(script, /mailto:\$\{EXPORT_EMAIL\}/);
});

// ── the words ────────────────────────────────────────────────────────────────

test("no retired word and no untrue line in what the client reads", () => {
  const visible = html.replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<style>[\s\S]*?<\/style>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ");
  const months = july();
  const rendered = [
    ...months.map((m) => P.monthSentence(m, P.outcomeOf(m, null))),
    ...months.map((m) => P.outcomeText(m, P.outcomeOf(m, null))),
    P.heldLine(months), P.forwardLine("agreed", months, P.provenOf(months, null, []), at(2026, 10, 1)).html,
    ...P.consentRows([], null).flatMap((r) => [r.name, r.note, r.state]),
    ...["ad_bleed_terms", "campaign_trim", "price_step", "markdown", "sku_exit", "recovery_filing", "inventory_reorder"]
      .map((kind) => P.leakName({ kind, evidence: { sku: "X" } }, {})),
  ].map(strip).join("\n");
  for (const word of ["desk", "ledger", "quantitative", "retainer", "engagement", "directive", "Teardown", "three-minute brief"]) {
    const re = new RegExp(`\\b${word}\\b`, "i");
    assert.doesNotMatch(visible, re, `"${word}" in the page's text`);
    assert.doesNotMatch(rendered, re, `"${word}" in a sentence the page writes`);
  }
  for (const untrue of ["Cleared: invoiced", "negative-matched by us", "we pause it as a tracked test", "wire schedule under management", "We file, Amazon pays"]) {
    assert.ok(!html.includes(untrue), `"${untrue}" is back`);
  }
});

// ── a Shopify store, met as one (2026-10-01) ─────────────────────────────────

test("what is read while a price step is live: the Buy Box on Amazon, the orders on Shopify, nothing claimed when unknown", () => {
  same(P.channelsOf("both"), ["amazon", "shopify"]);
  same(P.channelsOf("shopify"), ["shopify"]);
  same(P.channelsOf(null), ["amazon"]);
  // an owner-operator has no store: no Amazon example, no Buy Box, nothing said to be watched
  same(P.channelsOf("any"), []);
  assert.equal(P.testChannel({}, [], "any"), null);
  assert.match(P.directLine([]), /The platform's own record shows the money moved/);
  assert.match(script, /any: "" \}\[client\.platform\] \?\? " · Amazon"/, "the masthead names no store for an owner-operator");
  const dirs = [{ id: "d1", channel: "shopify" }, { id: "d2", channel: "amazon" }];
  assert.equal(P.testChannel({ directive_id: "d1" }, dirs, "both"), "shopify", "the move the test carries out names the store");
  assert.equal(P.testChannel({ directive_id: "d2" }, dirs, "both"), "amazon");
  assert.equal(P.testChannel({}, dirs, "shopify"), "shopify", "a single store's test is that store's");
  assert.equal(P.testChannel({}, dirs, "both"), null, "on both, an unlinked test is not guessed");
  const t = { buy_box_share_before: 92, buy_box_share_during: 80 };
  assert.equal(P.priceTestCell(t, "amazon", false), "92% → 80%", "an Amazon store's column is unchanged");
  assert.equal(P.priceTestCell(t, "amazon", true), "Buy Box 92% → 80%");
  assert.equal(P.priceTestCell({}, "shopify", false), "your orders");
  assert.equal(P.priceTestCell(t, null, true), "—");
  assert.equal(P.priceTestColumn(["amazon"]), "Buy Box");
  assert.equal(P.priceTestColumn(["shopify"]), "Read on");
  assert.equal(P.priceTestColumn(["amazon", "shopify"]), "Watched");
  assert.equal(P.STEP_READ.shopify.chip, "read on your orders");
  assert.match(P.pricingHint("shopify"), /each step is read on your orders/);
  assert.doesNotMatch(P.pricingHint("shopify"), /Buy Box|conversion/);
  assert.match(P.pricingHint("amazon"), /with the Buy Box watched while a step is live\.$/);
  // nothing on the page says a Shopify conversion rate is watched: nothing ingests one
  assert.doesNotMatch(html, /conversion rate[^.<]*watched|Buy Box watched while live` \}\);|Buy Box watched while the step is live` \}\);/);
  assert.match(script, /P\.STEP_READ\[P\.testChannel\(t, directives, client\.platform\)\]/);
});

test("a Shopify store is never told about a rate card it does not have, or shown a $0 fee bleed", () => {
  const ie = { fee_schedule_effective: null, inventory_age_on_file: false, service_levels: [{ sku: "MUG", critical_fractile: 0.91 }] };
  const shop = P.invNote(ie, "shopify");
  assert.doesNotMatch(shop, /null|rate card|Inventory Age|Amazon accounts/);
  assert.match(shop, /MUG 91%/);
  assert.match(shop, /No storage fee or fee cliff is priced for your store/);
  assert.equal(P.invNote(ie, "amazon"), shop, "no schedule on file is the same as no schedule, whichever store");
  const amazon = P.invNote({ ...ie, fee_schedule_effective: "2026-01-15" }, "amazon");
  assert.match(amazon, /storage at the 2026-01-15 rate card/);
  assert.match(amazon, /Upload the Inventory Age export/);
  assert.match(script, /if \(ie\.fee_schedule_effective\) tile\(money\(b\.total_month\), "fee bleed per month"/);
  assert.equal(P.anomTitle("shopify"), "Fee creep and spend shifts");
  assert.doesNotMatch(P.anomNote("shopify"), /conversion|traffic/, "no traffic or conversion series exists for a Shopify store");
});

test("the rules' example of a direct dollar is the only one measurement.py grades direct, so Shopify gets none", () => {
  const engine = read("engine/src/hubricon_engine/measurement.py");
  assert.equal((engine.match(/attribution="direct"/g) || []).length, 1, "measurement.py grades one thing direct");
  assert.match(engine, /def measure_recovery_filing[\s\S]*?attribution="direct"/, "and it is an Amazon reimbursement");
  assert.equal(P.directLine(["amazon"]), null, "a store with Amazon keeps the rules word for word");
  assert.equal(P.directLine(["amazon", "shopify"]), null);
  assert.equal(strip(P.directLine(["shopify"])), "Direct. The platform's own record shows the money moved. Counted in full.");
  assert.doesNotMatch(P.directLine(["shopify"]), /Amazon|chargeback/i);
  assert.match(script, /li\.textContent\.startsWith\("Direct\."\)/);
  assert.doesNotMatch(P.foundNote(["shopify"]), /Amazon|claims/);
  assert.match(P.foundNote(["amazon"]), /claims filed/);
});

test("a store on both gets one read per channel, each labelled, and the switch between them", () => {
  const packs = [
    { run_id: "r3", created_at: "2026-09-28T11:20:00Z", payload: { n: 3 } },
    { run_id: "r2", created_at: "2026-09-28T11:05:00Z", payload: { n: 2 } },
    { run_id: "r1", created_at: "2026-09-21T11:05:00Z", payload: { n: 1 } },
  ];
  const runs = [{ id: "r3", params: { channel: "shopify" } }, { id: "r2", params: { channel: "amazon" } }, { id: "r1", params: { channel: "amazon" } }];
  const reads = P.packsByChannel(packs, runs, "both");
  same(reads.map((r) => [r.channel, r.pack.run_id]), [["amazon", "r2"], ["shopify", "r3"]], "the newest of each store");
  assert.match(P.packLabel("shopify", "2026-09-28"), /^Below: your Shopify store, from its read of Sep 28\./);
  same(P.packsByChannel(packs, [], "amazon").map((r) => r.pack.run_id), ["r3"], "a single store needs no run lookup");
  same(P.packsByChannel(packs, [], "both"), [], "on both, a read whose store is unknown is not shown as either");
  const load = script.slice(script.indexOf("async function loadNow"), script.indexOf("/* ── freshness"));
  assert.match(load, /\/rest\/v1\/model_runs\?select=id,params&\$\{f\}&id=in\./, "the run lookup is scoped to the workspace");
  assert.match(load, /limit=\$\{stores\.length > 1 \? 6 : 1\}/);
  assert.match(load, /renderReads\(reads, client\)/);
  assert.match(html, /<section id="pack-pick" hidden>[\s\S]*<nav class="pack-switch" id="pack-switch" aria-label="Which store.s read"><\/nav>[\s\S]*<\/section>\s*<section id="money-sect"/, "the switch heads the sections that come from a read");
});

// ── the card plan: $1,000 a month by card, paid on the page, no call (2026-11-28) ──

const CARD = { id: "c9", status: "active", plan: "self_serve", retainer_started_at: "2026-11-30T15:00:00Z" };
// What only Managed Profit can say: a free first month, a fee a month must clear, a call, a seat, a standing yes.
const MANAGED_ONLY = /Proving Month|\bfree\b|cleared the fee|invoiced only|kickoff|\bcall\b|\bseat\b|standing|goes ahead|going in|6,000/i;

test("the card plan is read from the row, and its line says what the card pays for and nothing else", () => {
  assert.equal(P.cardPlan(CARD), true);
  assert.equal(P.cardPlan({ ...CARD, plan: "retainer" }), false);
  assert.equal(P.cardPlan({}), false);
  assert.equal(P.cardPlan(null), false);
  const line = P.cardLine("agreed");
  assert.match(line, /^Your Profit Record is \$1,000 a month, charged to your card\./);
  assert.match(line, /before you make it/);
  assert.doesNotMatch(line, MANAGED_ONLY);
  assert.doesNotMatch(P.cardLine("churned"), MANAGED_ONLY);
  assert.match(P.cardLine("churned"), /has ended/);
  // The same card plan the engine charges: selfserve.MONTHLY_FEE_USD and lib/checkout.js MONTHLY_FEE_USD.
  assert.equal(P.CARD_FEE, 1000);
});

test("a card client's number carries no first-month clock, and their print names no fee to clear", () => {
  const measured = P.provenOf([], { value_total: 420 }, []);
  assert.equal(P.provenLabel(measured, CARD, "agreed", at(2026, 12, 10)), "Measured so far");
  assert.equal(P.provenLabel(measured, { ...CARD, plan: "retainer", retainer_started_at: "2026-11-20T15:00:00Z" }, "agreed", at(2026, 12, 10)),
    "Measured so far · your first month closes Dec 19");
  // a 'retainer' row started after Managed Profit ended is the column's default, not Managed Profit: no clock
  assert.equal(P.provenLabel(measured, { ...CARD, plan: "retainer" }, "agreed", at(2026, 12, 10)), "Measured so far");
  const out = P.printHtml({ company: "Store", now: at(2026, 12, 10), lastAt: null, label: "Measured so far",
    proven: measured, months: [], outcome: () => "", sealed: [], seals: {}, names: {}, head: null, card: true });
  assert.equal((out.match(/<li>/g) || []).length, 3, "a three-line method");
  assert.doesNotMatch(strip(out), MANAGED_ONLY);
  assert.match(strip(out), /a disputed dollar comes off/);
  // A managed print is unchanged.
  const managed = P.printHtml({ company: "Store", now: at(2026, 12, 10), lastAt: null, label: "x", proven: measured,
    months: [], outcome: () => "", sealed: [], seals: {}, names: {}, head: null });
  assert.match(strip(managed), /invoiced only if it cleared the fee/);
});

test("a card client's move is theirs to make: no window, no mandate, and their yes is the day they made it", () => {
  assert.doesNotMatch(P.CARD_STAMP, MANAGED_ONLY);
  assert.match(P.CARD_STAMP, /Hubricon changes nothing in your account/);
  assert.match(P.CARD_STAMP, /press I made it/);
  assert.match(script, /<button class="primary">\$\{card \? "I made it" : "Approve"\}<\/button>/, "the button the stamp names");
  assert.match(script, /if \(card\) return `<p class="stamp">\$\{esc\(P\.CARD_STAMP\)\}<\/p>`;/);
  assert.doesNotMatch(P.CARD_HINT, MANAGED_ONLY);
  const meta = strip(P.cardMadeMeta({ responded_at: "2026-12-04T10:00:00Z" }));
  assert.equal(meta, "You made it Dec 4 · measured on your next exports");
  assert.match(script, /: c\.plan === "card" \? P\.cardMadeMeta\(d\)\n\s*: c\.plan !== "managed" \? [^\n]*\n\s*: d\.auto_approved_at/, "before 'going in' is said");
});

test("the card plan's next steps promise no time, no free month and no call, and the kickoff plan is hidden", () => {
  const block = html.match(/<div id="pending-card" hidden>([\s\S]*?)<\/div>\s*<\/div>\s*<div id="pending-before"/);
  assert.ok(block, "the card plan's own next steps sit beside the other two");
  const text = strip(block[1]).replace(/\s+/g, " ");
  assert.doesNotMatch(text, MANAGED_ONLY);
  assert.doesNotMatch(text, /\bdays?\b|hours?|within|walkthrough|video/i, "no time and no recording is promised");
  assert.match(text, /written down before you make it/);
  const load = script.slice(script.indexOf("async function loadNow"), script.indexOf("/* ── freshness"));
  assert.match(load, /clients\?select=[^"]*,plan&/, "the plan is read with the client");
  assert.match(load, /\$\("#pending-agreed"\)\.hidden = !shown\.agreed;/);
  assert.match(load, /\$\("#pending-card"\)\.hidden = !shown\.card;/);
  assert.match(load, /\$\("#plan-panel"\)\.hidden = !shown\.planPanel;/);
  assert.match(load, /cardRules\(!shown\.monthRules\);/);
  same({ ...P.shownFor("card", "agreed") }, { agreed: false, before: false, card: true, planPanel: false, ref: false,
    months: false, monthRules: false, print: true });
});

test("every fee term only Managed Profit has names its plan, and sits where only a Managed Profit client sees it", () => {
  // The live offer is $1,000 a month by card, whatever a month measured (terms, the card plan). A month
  // "invoiced only if it cleared the fee" and a referral "credited against your next invoice" are Managed
  // Profit's terms (§3, §9), kept for a client who agreed before 28 November 2026, so each line says so.
  const lines = html.split("\n").filter((l) => /cleared the fee|clears the fee|invoiced only|credited against your next invoice/i.test(l));
  assert.equal(lines.length, 4, "the two next-step lines, the print's method line and the referral hint");
  for (const l of lines) assert.match(l, /On Managed Profit, /, l.trim().slice(0, 80));
  const agreed = html.match(/<div id="pending-agreed" hidden>([\s\S]*?)<\/div>\s*<\/div>\s*<!--/);
  const before = html.match(/<div id="pending-before" hidden>([\s\S]*?)<\/div>\s*<\/div>/);
  for (const [name, b] of [["agreed", agreed], ["before", before]]) {
    assert.ok(b, `the ${name} panel`);
    assert.match(strip(b[1]).replace(/\s+/g, " "),
      /On Managed Profit, each month is measured on its own about a week after it ends, and invoiced only if it cleared the fee \(terms §3\)\./);
  }
  // The card plan sees neither panel, nor the managed print method, nor a referral code (referral.py mints none for it).
  const load = script.slice(script.indexOf("async function loadNow"), script.indexOf("/* ── freshness"));
  assert.match(load, /\$\("#pending-before"\)\.hidden = !shown\.before;/);
  assert.match(script, /\$\("#ref"\)\.hidden = !url \|\| !P\.shownFor\(c\.plan, c\.stage\)\.ref;/);
  assert.match(script, /\(c\.card \? PRINT_METHOD_CARD : PRINT_METHOD\)/);
  assert.doesNotMatch(P.PRINT_METHOD_CARD.join(" "), MANAGED_ONLY);
});

test("the two rules a card plan's Record does not keep are found by the words they open with", () => {
  // cardRules hides these by their opening words: they must stay word for word in the fold.
  assert.match(html, /<li><b>It has to last\.<\/b>/);
  assert.match(html, /<p><b>Every month stands on its own\.<\/b>/);
  assert.match(html, /<p><b>Four rules apply to every dollar\.<\/b><\/p>/);
  same(P.CARD_NOT_KEPT, ["It has to last.", "Every month stands on its own."]);
  same(P.CARD_RULES_HEAD, ["Four rules apply to every dollar.", "Three rules apply to every dollar."]);
  const fold = html.slice(html.indexOf('<details class="fold" id="method-fold">'), html.indexOf('<details class="fold" id="full-read">'));
  const rules = fold.slice(fold.indexOf("Four rules"), fold.indexOf("</ul>", fold.indexOf("Four rules")));
  assert.equal((rules.match(/<li>/g) || []).length - 1, 3, "with one rule hidden, three remain, as the heading then says");
});

// ── a plan's terms only for the plan the row names; unknown shows neither ─────
//
// Managed Profit's terms (terms §1 to §9) hold only for a client who agreed to it, or booked a
// call, before 28 November 2026. A 'retainer' row made since is the column's default
// (onboarding.provision, scripts/new-client.mjs); 'recovery' has no terms on this page; and a row
// read without its plan says nothing. Each of those shows neither plan's terms.

const MANAGED = { id: "m1", status: "active", plan: "retainer", created_at: "2026-09-01T15:00:00Z", retainer_started_at: "2026-09-03T15:00:00Z" };

test("the plan is read from the row: card, Managed Profit agreed before 28 November, or unknown", () => {
  assert.equal(P.planOf(CARD), "card");
  assert.equal(P.planOf(MANAGED), "managed");
  assert.equal(P.planOf({ ...MANAGED, created_at: "2026-11-27T23:59:00Z", retainer_started_at: null }), "managed");
  // "before 28 November" is midnight in Dallas, whatever the timestamp's own offset says
  assert.equal(P.planOf({ ...MANAGED, created_at: "2026-11-28T05:59:00Z", retainer_started_at: null }), "managed");
  assert.equal(P.planOf({ ...MANAGED, created_at: "2026-11-27T23:59:00-06:00", retainer_started_at: null }), "managed");
  assert.equal(P.planOf({ ...MANAGED, created_at: "2026-11-28T06:00:00Z", retainer_started_at: null }), null);
  // the yes is a date: the 27th counts, the 28th does not
  assert.equal(P.planOf({ ...MANAGED, created_at: null, retainer_started_at: "2026-11-27T00:00:00+00:00" }), "managed");
  assert.equal(P.planOf({ ...MANAGED, created_at: null, retainer_started_at: "2026-11-28T00:00:00+00:00" }), null);
  // before a yes, Managed Profit is only for a call on the books (terms §2)
  const prospect = { status: "pending", plan: "retainer", created_at: "2026-10-01T15:00:00Z", retainer_started_at: null };
  assert.equal(P.planOf(prospect), null);
  assert.equal(P.planOf(prospect, "2026-12-02T15:00:00Z"), "managed");
  assert.equal(P.planOf({ ...prospect, status: "declined" }), "managed");
  // the database default on a row made after Managed Profit ended
  assert.equal(P.planOf({ status: "pending", plan: "retainer", created_at: "2026-11-28T06:00:00Z" }, "2026-12-02T15:00:00Z"), null);
  assert.equal(P.planOf({ status: "pending", plan: "retainer", created_at: "2026-11-30T15:00:00Z" }), null);
  assert.equal(P.planOf({ ...MANAGED, plan: "recovery" }), null);
  // read without its plan: the fallback select names none
  assert.equal(P.planOf({ id: "x", created_at: "2026-09-01T15:00:00Z", platform: "amazon" }), null);
  assert.equal(P.planOf(null), null);
  for (const stage of ["booked", "called", "agreed", "declined", "churned"])
    same({ ...P.shownFor(null, stage) }, { agreed: false, before: false, card: false, planPanel: false, ref: false,
      months: false, monthRules: false, print: false }, stage);
  // a card plan that ended or was declined is promised no first read
  assert.equal(P.shownFor("card", "churned").card, false);
  assert.equal(P.shownFor("card", "declined").card, false);
  same({ ...P.shownFor("managed", "agreed") }, { agreed: true, before: false, card: false, planPanel: true, ref: true,
    months: true, monthRules: true, print: true });
  assert.equal(P.shownFor("managed", "booked").before, true);
});

test("with the plan unknown, the line under the number says only what every plan's Record does", () => {
  const months = P.monthsOf([row({ ...JUN, attributed_usd: 900 }), row({ ...JUL, attributed_usd: 7000 })]);
  const unknown = [{ id: "x" }, { ...MANAGED, plan: undefined },
    { ...MANAGED, created_at: "2026-11-30T15:00:00Z", retainer_started_at: null, status: "pending" }];
  for (const client of unknown) {
    for (const stage of ["booked", "called", "agreed", "declined", "churned"]) {
      const line = strip(P.scoreLine({ client, stage, callAt: "2026-12-02T15:00:00Z", months, invoices: [], sched: [], now: at(2026, 12, 1) }));
      assert.doesNotMatch(line, MANAGED_ONLY, `${stage}: ${line}`);
      assert.doesNotMatch(line, /Managed Profit|\$1,000|card/, `${stage}: neither plan's terms`);
    }
  }
  assert.equal(P.scoreLine({ client: { id: "x" }, stage: "agreed", months: [], now: at(2026, 12, 1) }), P.ANY_PLAN_LINE);
  assert.equal(P.scoreLine({ client: { id: "x" }, stage: "churned", months: [], now: at(2026, 12, 1) }), P.ANY_PLAN_ENDED);
  // a decline is said as a decline, on any plan
  for (const client of [CARD, MANAGED, { id: "x" }])
    assert.equal(P.scoreLine({ client: { ...client, status: "declined" }, stage: "declined", months, now: at(2026, 12, 1) }),
      "You decided not to go ahead. Nothing here is measured or billed.");
  // a card client whose row still reads 'pending' gets the card line, never the call and the Proving Month
  assert.match(P.scoreLine({ client: { ...CARD, status: "pending" }, stage: "booked", months: [], now: at(2026, 12, 1) }),
    /^Your Profit Record is \$1,000 a month/);
});

test("Managed Profit's blocks start hidden in the page, so a slow or failed read shows none of them", () => {
  for (const id of ["pending-agreed", "pending-before", "plan-panel", "ref", "months", "score-bar"]) {
    const tag = html.match(new RegExp(`<[a-z]+[^>]*\\sid="${id}"[^>]*>`));
    assert.ok(tag, id);
    assert.match(tag[0], /\shidden[\s>]/, `#${id} starts hidden`);
  }
});

// The page itself, run in node:vm on a stub DOM and a stub fetch: what it shows when a read fails.
// Each element starts as the HTML has it (hidden or not); every text the script writes is kept.
function runPortal(route) {
  const tags = new Map();
  for (const m of html.matchAll(/<[a-z]+[^>]*\sid="([\w-]+)"[^>]*>/g)) tags.set(m[1], m[0]);
  const els = new Map(), writes = [], noop = () => {};
  const make = (id) => {
    const tag = (id && tags.get(id)) || "";
    const classes = new Set(((tag.match(/class="([^"]*)"/) || [])[1] || "").split(/\s+/).filter(Boolean));
    const dataset = Object.fromEntries([...tag.matchAll(/data-([a-z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const state = { id, hidden: /\shidden[\s>]/.test(tag), textContent: "", innerHTML: "", value: "", dataset, style: {},
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c),
        toggle: (c, f) => { const on = f === undefined ? !classes.has(c) : !!f; if (on) classes.add(c); else classes.delete(c); return on; } } };
    return new Proxy(state, {
      get(t, p) {
        if (p in t) return t[p];
        if (p === "then" || typeof p === "symbol") return undefined;
        if (p === "querySelector" || p === "closest") return () => make(null);
        if (p === "querySelectorAll") return () => [];
        if (p === "insertAdjacentHTML") return (_, h) => writes.push({ id, v: String(h) });
        return noop;
      },
      set(t, p, v) { t[p] = v; if (p === "textContent" || p === "innerHTML") writes.push({ id, v: String(v) }); return true; },
    });
  };
  const byId = (id) => { if (!els.has(id)) els.set(id, make(id)); return els.get(id); };
  // the method fold's rules, as elements with their text: cardRules hides two of them by their opening words
  const fold = html.slice(html.indexOf('<details class="fold" id="method-fold">'), html.indexOf('<details class="fold" id="full-read">'));
  const rules = [...fold.matchAll(/<(li|p)>([\s\S]*?)<\/\1>/g)].map((m) => {
    const e = make(null);
    Object.assign(e, { tagName: m[1].toUpperCase() });
    e.textContent = strip(m[2]);
    return e;
  });
  writes.length = 0;
  const document = { title: "", visibilityState: "visible", addEventListener: noop, createElement: () => make(null),
    querySelector: (s) => /^#[\w-]+$/.test(s) ? byId(s.slice(1)) : make(null),
    querySelectorAll: (s) => s.includes("#method-fold") ? rules.filter((e) => s.includes(`#method-fold ${e.tagName.toLowerCase()}`)) : [] };
  const store = { hubricon_session: JSON.stringify({ access_token: "t" }) };
  const fetch = async (url) => {
    const r = route(String(url).replace(/^https:\/\/[^/]+/, ""));
    const status = r === 500 ? 500 : 200, body = r === 500 ? "" : JSON.stringify(r ?? []);
    return { ok: status === 200, status, text: async () => body, json: async () => JSON.parse(body || "null") };
  };
  const ctx = vm.createContext({ document, fetch, URLSearchParams, Intl, PORTAL_LOCALE: "en-US",
    location: { hash: "", pathname: "/portal", origin: "https://www.hubricon.com", search: "" },
    history: { replaceState: noop },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    matchMedia: () => ({ matches: true, addEventListener: noop }), requestAnimationFrame: noop, cancelAnimationFrame: noop,
    setInterval: noop, setTimeout: noop, clearTimeout: noop, performance: { now: () => 0 },
    console: { error: noop, log: noop, warn: noop }, window: { open: noop, print: noop } });
  vm.runInContext(html.slice(html.indexOf("<script>") + "<script>".length, html.lastIndexOf("</script>")), ctx);
  const rule = (start) => rules.find((e) => e.textContent.startsWith(start));
  return { byId, writes, rule, settle: async () => { for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r)); } };
}
const MANAGED_BLOCKS = ["pending-agreed", "pending-before", "plan-panel", "ref", "months", "score-bar"];
const MONTH_RULES = ["It has to last.", "Every month stands on its own."];
// Everything a Managed Profit client would have: a month on the Record, a move waiting inside a standing
// mandate, one approved when its veto window closed, and one approved and not yet made.
const managedData = (path) =>
  path.startsWith("/rest/v1/directives") ? [
    { id: "d1", status: "issued", module: "pricing", action_text: "Raise the price", mandate: "standing",
      veto_closes_at: "2099-01-01T00:00:00Z", issued_at: "2026-11-20T00:00:00Z", created_at: "2026-11-20T00:00:00Z" },
    { id: "d2", status: "approved", module: "ads", action_text: "Cut the ad", mandate: "standing", expected_impact_usd: 400,
      auto_approved_at: "2026-11-22T00:00:00Z", issued_at: "2026-11-19T00:00:00Z", created_at: "2026-11-19T00:00:00Z" },
    { id: "d3", status: "approved", module: "fees", action_text: "Fix the shipping rate", expected_impact_usd: 300,
      responded_at: "2026-11-23T00:00:00Z", issued_at: "2026-11-18T00:00:00Z", created_at: "2026-11-18T00:00:00Z" }]
  : path.startsWith("/rest/v1/record_months") ? [row({ ...JUN, attributed_usd: 900 }), row({ ...JUL, attributed_usd: 7000 })]
  : [];

test("when the read that names the plan fails (a 500), the page shows neither plan's terms", async () => {
  const page = runPortal((path) => /^\/rest\/v1\/clients\?select=[^&]*,plan&/.test(path) ? 500
    : path.startsWith("/rest/v1/clients") ? [{ id: "c1", company_name: "Shop", goals: null, created_at: "2026-09-01T15:00:00Z", platform: "amazon" }]
    : managedData(path));
  await page.settle();
  assert.equal(page.writes.find((w) => w.id === "company")?.v, "Shop", "the page loaded from the fallback read");
  for (const id of [...MANAGED_BLOCKS, "pending-card"]) assert.equal(page.byId(id).hidden, true, `#${id} stays hidden`);
  assert.equal(page.byId("print").hidden, true, "no print of a plan's months");
  const said = page.writes.map((w) => strip(w.v)).join("\n");
  assert.doesNotMatch(said, MANAGED_ONLY);
  assert.doesNotMatch(said, /Managed Profit|under the fee|the fee|Fee \$|\$1,000/i);
  // no answer is asked for, and no decline offered, where the page shows no button to give it
  assert.doesNotMatch(said, /Decline any|Waiting on your answer/);
  assert.equal(page.writes.find((w) => w.id === "desk-hint")?.v, P.ANY_PLAN_HINT);
  assert.equal(page.writes.find((w) => w.id === "print-page")?.v, "", "the browser's own print has no months to print");
  assert.equal(page.writes.find((w) => w.id === "score-line")?.v, P.ANY_PLAN_LINE);
  for (const r of MONTH_RULES) assert.equal(page.rule(r).hidden, true, r);
  const desk = page.writes.find((w) => w.v.includes('class="no"'));
  assert.ok(desk, "the waiting move is shown");
  assert.match(desk.v, /<div class="row" hidden>/, "with no yes button whose meaning the page does not know");
});

test("when a later read throws, every plan's terms stay hidden", async () => {
  const page = runPortal((path) => path.startsWith("/rest/v1/directives") ? 500
    : path.startsWith("/rest/v1/clients") ? [{ ...CARD, company_name: "Shop", platform: "amazon", created_at: "2026-11-30T15:00:00Z" }] : []);
  await page.settle();
  assert.equal(page.writes.find((w) => w.id === "company")?.v, "Shop");
  for (const id of [...MANAGED_BLOCKS, "pending-card"]) assert.equal(page.byId(id).hidden, true, `#${id} stays hidden`);
  for (const r of MONTH_RULES) assert.equal(page.rule(r).hidden, true, `the card plan never sees "${r}"`);
});

test("each plan sees its own blocks: Managed Profit agreed before 28 November, the card plan, and a row made since", async () => {
  const run = async (client) => {
    const page = runPortal((path) => path.startsWith("/rest/v1/clients")
      ? [{ company_name: "Shop", goals: null, platform: "amazon", referral_code: "abcd1234", ...client }] : managedData(path));
    await page.settle();
    return page;
  };
  const managed = await run(MANAGED);
  for (const id of ["pending-agreed", "plan-panel", "months", "score-bar", "ref"]) assert.equal(managed.byId(id).hidden, false, `managed #${id}`);
  for (const id of ["pending-before", "pending-card"]) assert.equal(managed.byId(id).hidden, true, `managed #${id}`);
  for (const r of MONTH_RULES) assert.equal(managed.rule(r).hidden, false, `Managed Profit keeps "${r}"`);
  // the same moves, said as Managed Profit says them: the fixtures reach the lines the unknown plan must not
  assert.match(managed.writes.map((w) => strip(w.v)).join("\n"), /inside your standing mandate[\s\S]*going in|going in[\s\S]*inside your standing mandate/);
  const card = await run(CARD);
  assert.equal(card.byId("pending-card").hidden, false);
  for (const id of MANAGED_BLOCKS) assert.equal(card.byId(id).hidden, true, `card #${id}`);
  // made after 28 November with the column's default plan: neither plan's terms
  const since = await run({ id: "n1", status: "pending", plan: "retainer", created_at: "2026-11-30T15:00:00Z", retainer_started_at: null });
  for (const id of [...MANAGED_BLOCKS, "pending-card"]) assert.equal(since.byId(id).hidden, true, `since #${id}`);
  assert.doesNotMatch(since.writes.map((w) => strip(w.v)).join("\n"), MANAGED_ONLY);
  assert.equal(since.byId("yours").hidden, true, "no referral section for a plan with no credit");
  // a prospect who booked before 28 November keeps Managed Profit's next steps: the call on the books is read
  const p = runPortal((path) => path.startsWith("/rest/v1/rpc/my_portal") ? { call_at: "2099-01-02T15:00:00Z", consent_kinds: [] }
    : path.startsWith("/rest/v1/clients") ? [{ id: "p1", company_name: "Shop", goals: null, platform: "amazon", status: "pending",
        plan: "retainer", created_at: "2026-10-01T15:00:00Z", retainer_started_at: null }] : []);
  await p.settle();
  assert.equal(p.byId("pending-before").hidden, false, "the booked prospect's next steps show");
  assert.equal(p.byId("pending-agreed").hidden, true);
  assert.equal(p.byId("plan-panel").hidden, false);
});
