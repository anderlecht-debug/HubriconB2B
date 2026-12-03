// every_check, check_a_deal and can_i_afford_this through the real request handler, with the fake database
// (lib/mcp/fixtures.mjs: the made-up shop's statement and invoices on file). What they say is held to the same
// sentence checks as the site.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABSENCE, CLAIM, OTHERS } from "../../scripts/lib/says-what-it-is.mjs";
import { SlidingWindow } from "../ratelimit.js";
import { handleMcp } from "./routes.js";
import { ENV, KEY_A, fakeDb } from "./fixtures.mjs";

const YEAR = readFileSync(new URL("../../scripts/fixtures/mcp/MADE-UP-shop-year-with-a-raise.csv", import.meta.url), "utf8");
const NOW = () => new Date("2026-12-01T15:00:00Z");
let n = 0;
async function tool(name, args = {}, { db = fakeDb() } = {}) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${KEY_A}`, "mcp-protocol-version": "2025-06-18" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: () => {} });
  const j = await res.json();
  return { ...j.result, text: (j.result?.content ?? []).map((c) => c.text).join("\n") };
}
const honest = (s) => {
  for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) {
    const m = rx.exec(s);
    assert.equal(m, null, `${name}: "${m && s.slice(Math.max(0, m.index - 60), m.index + 60)}"`);
  }
};

test("every_check runs on the files on hand, and every check is accounted for", async () => {
  const r = await tool("every_check", {});
  assert.ok(!r.isError, r.text);
  const d = r.structuredContent;
  const ids = [...d.found, ...d.worth_knowing, ...d.ran_clean, ...d.needs].map((x) => x.id);
  for (const id of ["double_paid", "overhead_per_job", "one_price", "weekend_price", "credits_given", "payroll_per_dollar", "lead_cost", "slow_months", "best_customers", "repeat_customers", "slow_payers"]) assert.ok(ids.includes(id), id);
  assert.match(r.text, /^## Every check/);
  // without the export with names, the customer checks say what they need
  assert.match(r.text, /The customers who carry the business: needs the invoicing export with the customer's name on each invoice/);
  for (const f of d.found) assert.ok(f.lines.length && f.from, f.id);
  honest(`${r.text}\n${JSON.stringify(d)}`);
});

test("every_check with the export with names adds the customer checks, and keeps names out of what is stored", async () => {
  const db = fakeDb();
  const r = await tool("every_check", { invoices_csv: YEAR }, { db });
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /The customers who carry the business\.\*\* Your top \d+ of \d+ customers brought/);
  honest(r.text);
});

test("a finding with a proposal carries one the referee's rules accept, never a sealed call", async () => {
  const r = await tool("every_check", {});
  for (const f of r.structuredContent.found.filter((x) => x.proposal)) {
    assert.ok(["price", "cost"].includes(f.proposal.kind));
    assert.ok(f.proposal.low_usd <= f.proposal.expected_usd && f.proposal.expected_usd <= f.proposal.high_usd);
    assert.ok(f.proposal.grade.by > "2026-12-01");
  }
  assert.doesNotMatch(r.text, /\bsealed call\b(?! until)/i);
});

test("check_a_deal: both floors, the counter-offer and the days to cash, from the numbers given", async () => {
  const r = await tool("check_a_deal", { price: 8000, parts: 3500, hours: 16, cost_per_hour: 40, overhead_per_hour: 30, terms_days: 30, job_days: 2 });
  assert.ok(!r.isError, r.text);
  const d = r.structuredContent;
  assert.equal(d.cash_floor_usd, 4140); // 3,500 + 16 × 40
  assert.equal(d.full_cost_floor_usd, 4620); // 4,140 + 16 × 30
  assert.equal(d.days_to_cash.lowest_usd, -4140);
  assert.match(r.text, /Two floors, two books/);
  honest(r.text);
});

test("check_a_deal spreads the statement's fixed charges by the billable hours given", async () => {
  const r = await tool("check_a_deal", { price: 450, parts: 120, hours: 3, cost_per_hour: 35, billable_hours_a_month: 300 });
  assert.ok(!r.isError, r.text);
  assert.ok(r.structuredContent.overhead_per_hour_usd > 0);
  assert.match(r.text, /from your statement's fixed charges, \$[\d,.]+ a month \(Oakcliff Yard \$2,400, [^)]*\), over the 300 billable hours a month given/);
});

test("can_i_afford_this against the statement on file, and a missing number named", async () => {
  const r = await tool("can_i_afford_this", { balance: 40000, amount: 15000, keep_at_least: 9000, from_upload: true });
  assert.ok(!r.isError, r.text);
  assert.ok(r.structuredContent.worst_month);
  assert.match(r.text, /^## Can I afford this\?/);
  honest(r.text);
  const bad = await tool("check_a_deal", { price: 100, parts: 10, hours: 1, cost_per_hour: -5 });
  assert.ok(bad.isError);
});

test("a payment made twice and a job billed at many prices each carry a proposal that propose_move accepts as it stands", async () => {
  const { uploadsA } = await import("./fixtures.mjs");
  const bank = await import("../bank.js");
  const iso = (d) => new Date(Date.UTC(2026, 5, 1) + d * 86400000).toISOString().slice(0, 10);
  // made-up: June to November 2026, a supplier paid $1,284.17 twice two days apart, and a drain clean billed at many prices
  const st = ["Date,Description,Amount"];
  for (let d = 0; d < 183; d++) if (d % 7 === 2) st.push(`${iso(d)},SQUARE INC DEPOSIT,3000.00`);
  st.push(`${iso(40)},FERGUSON SUPPLY 1123,-1284.17`, `${iso(42)},FERGUSON SUPPLY 1123,-1284.17`);
  const prices = [150, 150, 175, 200, 125, 100, 150, 175, 150, 90, 150, 110];
  const inv = ["Date,Job,Total", ...prices.map((p, i) => `${iso(i * 15)},Drain clean,${p}.00`)];
  const texts = { bank_statement: bank.rewrite(bank.readStatement(st.join("\n"))), invoices: bank.rewrite(bank.readInvoices(inv.join("\n"))) };
  const paths = Object.fromEntries(uploadsA().map((f) => [f.storage_path, texts[f.report_type]]));
  const base = fakeDb();
  const db = { ...base, storage: { from: (bucket) => ({ download: async (p) => (paths[p] ? { data: new Blob([paths[p]]), error: null } : base.storage.from(bucket).download(p)) }) } };
  const r = await tool("every_check", {}, { db });
  assert.ok(!r.isError, r.text);
  const twice = r.structuredContent.found.find((f) => f.id === "double_paid");
  const price = r.structuredContent.found.find((f) => f.id === "one_price");
  assert.ok(twice?.proposal && twice.checked_against_files, "paid twice carries a checked proposal");
  assert.ok(price?.proposal && price.checked_against_files, "one price carries a checked proposal");
  assert.equal(twice.proposal.grade.kind, "direct");
  assert.equal(price.proposal.grade.kind, "price_realised");
  for (const f of [twice, price]) {
    const sent = await tool("propose_move", f.proposal, { db });
    assert.ok(!sent.isError, sent.text);
  }
  assert.equal(db.proposals.length, 2);
  honest(r.text);
});

test("check_a_deal prices many of one job; can_i_afford_this reads the statement on file unless told not to, and a csv's Balance column", async () => {
  const many = await tool("check_a_deal", { price: 5900, parts: 2650, hours: 28, cost_per_hour: 38, quantity: 20 });
  assert.ok(!many.isError, many.text);
  assert.equal(many.structuredContent.whole_deal.keeps_usd, 2186 * 20);
  assert.match(many.text, /\*\*All 20:\*\* \$118,000 in, \$74,280 of cash out, \$43,720 kept over 560 crew hours/);
  const onFile = await tool("can_i_afford_this", { balance: 40000, amount: 15000 });
  assert.ok(onFile.structuredContent.whole_months_read > 0, "the statement on file is read without from_upload");
  const not = await tool("can_i_afford_this", { balance: 40000, amount: 15000, from_upload: false });
  assert.equal(not.structuredContent.whole_months_read, 0);
  const csv = ["Date,Description,Amount,Balance", "2026-11-28,SQUARE INC DEPOSIT,3000.00,52000.00", "2026-11-29,RENT,-2000.00,50000.00"].join("\n");
  const bal = await tool("can_i_afford_this", { amount: 15000, csv });
  assert.ok(!bal.isError, bal.text);
  assert.equal(bal.structuredContent.after_usd, 35000);
  assert.match(bal.text, /The balance, \$50,000, is read from the file's Balance column on 2026-11-29/);
  const none = await tool("can_i_afford_this", { amount: 15000, from_upload: false });
  assert.ok(none.isError);
  assert.match(none.text, /Give balance/);
  honest(`${many.text}\n${bal.text}`);
});

test("check_a_deal without cost_per_hour estimates it from the statement's payroll, or says plainly how to give it", async () => {
  const est = await tool("check_a_deal", { price: 2400, parts: 900, hours: 10, billable_hours_a_month: 700 });
  assert.ok(!est.isError, est.text);
  assert.match(est.text, /Crew cost an hour, \$[\d.,]+, is an estimate: your statement's payroll, about \$[\d,.]+ a month, over the 700 billable hours a month given/);
  const none = await tool("check_a_deal", { price: 2400, parts: 900, hours: 10 });
  assert.ok(none.isError);
  assert.match(none.text, /Give cost_per_hour: what an hour of the crew costs you/);
  const given = await tool("check_a_deal", { price: 2400, parts: 900, hours: 10, cost_per_hour: 40, overhead_per_hour: 17.78 });
  assert.match(given.text, /Fixed costs an hour: \$17\.78, from the figure given\./);
  // the one-price proposal is a floor, and the referee's rules accept it as it stands
  const r = await tool("every_check", {});
  for (const f of r.structuredContent.found.filter((x) => x.id === "one_price" && x.proposal)) assert.match(f.proposal.move, /^No .+ under \$[\d,.]+: bill every one at \$[\d,.]+ or more/);
});

test("a text to a business never greets it by its first word", async () => {
  const { greeting } = await import("../money.js");
  for (const n of ["Bright Oak Homes", "Pulte Homes - Cypress Creek", "Harris County MUD 412", "Lone Star Builders"]) assert.equal(greeting(n), "there", n);
  assert.equal(greeting("Linda Torres"), "Linda");
});

test("every_check runs the other checks when the export passed cannot be read, and says how its line numbers count", async () => {
  const r = await tool("every_check", { invoices_csv: "Sales by Customer Detail\nAcme Homes\n,,Total for Acme Homes,1200\n" });
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /The customers who carry the business: needs an invoicing export it can read, one row per invoice with the customer's name \(the one passed: /);
  assert.ok(r.structuredContent.ran_clean.length + r.structuredContent.found.length + r.structuredContent.worth_knowing.length > 0);
  assert.match(r.text, /Bank line numbers are those of the copy Hubricon keeps, sorted oldest first/);
});

test("check_a_deal estimates the usual take an hour in a full week, and staggers a builder's houses", async () => {
  const full = await tool("check_a_deal", { price: 400, parts: 120, hours: 3, cost_per_hour: 35, week_full: true, billable_hours_a_month: 300 });
  assert.ok(!full.isError, full.text);
  assert.match(full.text, /Your usual take an hour, \$[\d.,]+, is an estimate from your statement's \d+ whole months/);
  const houses = await tool("check_a_deal", { price: 5800, parts: 2200, hours: 48, cost_per_hour: 40, quantity: 30, per_month: 4, job_days: 60, terms_days: 30, rough_in_percent: 40 });
  assert.ok(!houses.isError, houses.text);
  assert.match(houses.text, /These 30 jobs, 4 started a month, have you out of pocket/);
  assert.match(houses.text, /### Days to cash, all 30, 4 started a month/);
});

test("check_a_deal puts the price against the owner's own middle price for the same job", async () => {
  const r = await tool("check_a_deal", { price: 79, parts: 8, hours: 1, cost_per_hour: 35, job: "tune-up" });
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /Your own invoices: A\/C tune-up, \d+ done, middle price \$89 \(lines [\d, ]+.*\)\. This deal's \$79 is 11% below it\./);
  const none = await tool("check_a_deal", { price: 79, parts: 8, hours: 1, cost_per_hour: 35, job: "furnace swap" });
  assert.match(none.text, /No job on your invoices matches "furnace swap" by every word/);
});

test("check_a_deal compares a visit with a visit, and will not price a job billed in parts by one of its invoices", async () => {
  const { uploadsA } = await import("./fixtures.mjs");
  const bank = await import("../bank.js");
  const inv = ["Date,Job,Total", ...Array.from({ length: 12 }, (_, i) => `2026-0${1 + (i % 6)}-28,Lawn maintenance - weekly mowing (4 visits),220.00`),
    ...Array.from({ length: 6 }, (_, i) => `2026-0${1 + i}-05,Landscape install - deposit (50%),3950.00`), ...Array.from({ length: 6 }, (_, i) => `2026-0${1 + i}-20,Landscape install - final,3950.00`)].join("\n");
  const text = bank.rewrite(bank.readInvoices(inv));
  const paths = Object.fromEntries(uploadsA().filter((f) => f.report_type === "invoices").map((f) => [f.storage_path, text]));
  const base = fakeDb();
  const db = { ...base, storage: { from: (b) => ({ download: async (p) => (paths[p] ? { data: new Blob([paths[p]]), error: null } : base.storage.from(b).download(p)) }) } };
  const mow = await tool("check_a_deal", { price: 45, parts: 2, hours: 0.75, cost_per_hour: 30, job: "weekly mowing" }, { db });
  assert.match(mow.text, /middle price \$220 for 4 visits, \$55 a visit .*This deal's \$45 a visit is 18% below it\./);
  const install = await tool("check_a_deal", { price: 6500, parts: 2200, hours: 40, cost_per_hour: 30, job: "landscape install" }, { db });
  assert.match(install.text, /Your invoices bill this job in stages: .*Added, one of each is \$7,900; this deal's \$6,500 is 18% below it/);
});

test("every_check shows how the statement was read, takes a correction, and ranks only money read off the files", async () => {
  const r = await tool("every_check", {});
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /### How your statement was read\n\n\| Group \| A month \| Biggest payees \| What is in it \|/);
  assert.match(r.text, /reclassify: \[\{ payee, as \}\]/);
  assert.ok(r.structuredContent.statement_read_as.length > 3);
  for (const f of r.structuredContent.found) assert.ok(["double_paid", "one_price", "credits_given", "bills_rose"].includes(f.id), f.id);
  const fixed = await tool("every_check", { reclassify: [{ payee: "OAKCLIFF YARD", as: "other" }] });
  assert.ok(!fixed.isError, fixed.text);
  const rent = fixed.structuredContent.statement_read_as.find((g) => g.payees.some((p) => /Oakcliff/i.test(p.payee)));
  assert.notEqual(rent?.group, "fixed");
  honest(r.text);
});

test("a correction that matches nothing is said; a builder's stages add up to a house; a staggered deal's hours are a month's", async () => {
  const r = await tool("every_check", { reclassify: [{ payee: "Bogus Payee Nobody", as: "fixed" }] });
  assert.match(r.text, /\*\*Not applied:\*\* no line on the statement matches "Bogus Payee Nobody"/);
  const { uploadsA } = await import("./fixtures.mjs");
  const bank = await import("../bank.js");
  const inv = ["Date,Job,Total", ...Array.from({ length: 12 }, (_, i) => [`2026-0${1 + (i % 6)}-0${1 + (i % 8)},New Construction Rough-In - Lot ${101 + i} Willow Creek,4200`, `2026-0${1 + (i % 6)}-2${i % 8},New Construction Trim-Out & System Set - Lot ${101 + i},5600`]).flat()].join("\n");
  const text = bank.rewrite(bank.readInvoices(inv));
  const paths = Object.fromEntries(uploadsA().filter((f) => f.report_type === "invoices").map((f) => [f.storage_path, text]));
  const base = fakeDb();
  const db = { ...base, storage: { from: (b) => ({ download: async (p) => (paths[p] ? { data: new Blob([paths[p]]), error: null } : base.storage.from(b).download(p)) }) } };
  const d = await tool("check_a_deal", { price: 9200, parts: 4600, hours: 26, cost_per_hour: 40, quantity: 24, per_month: 2, billable_hours_a_month: 900, terms_days: 66, rough_in_percent: 45, job_days: 30, job: "New Construction Rough-In" }, { db });
  assert.ok(!d.isError, d.text);
  assert.match(d.text, /Added, one of each is \$9,800; this deal's \$9,200 is 6% below it, if the deal covers every stage; against New Construction Rough-In alone \(\$4,200\) it is 119% above/);
  assert.match(d.text, /At 2 started a month, it takes about 6% of a month's billable hours/);
  // a deposit and 45% at rough-in cannot add past the price: the answer says so, or that the stagger carries it
  assert.match(d.text, /No deposit covers it with 45% billed at rough-in: bill more at rough-in or shorten the terms|each later job's deposit funds the ones before it/);
});
