// A plain question in the search box (lib/ask.js, lib/ask_page.js): figures added up here by hand, what it says when it
// can't be sure, and the list it keeps, asked for through /api/owner. The larger score is
// scripts/trial/ask_bench.test.mjs. Every business, person and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ask, askList, examples } from "./ask.js";
import { answerCard } from "./ask_page.js";
import { businessHref, businessScreen } from "./owner_business.js";
import { ontologyOf } from "./ontology.js";
import { ownResult } from "./own.js";
import { ROLES, seatOf, veil } from "./access.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { handleOwner } from "./owner_route.js";

const A = "11111111-1111-4111-8111-111111111111", NOW = new Date("2026-11-02T18:00:00Z"), TODAY = "2026-11-02";
const line = (who, invoice, when, what, code, qty, unit, due, paid = null) => ({ who, invoice, when, what, code, qty, unitCents: unit * 100, cents: qty * unit * 100, due, paid });
const ROWS = [
  line("Harlow Machine", "501", "2026-09-03", "Hex bolt", "HB-8", 10, 3, "2026-10-03", "2026-10-01"),
  line("Harlow Machine", "507", "2026-10-05", "Steel plate", "SP-2", 4, 200, "2026-10-20"),
  line("Harlow Machine", "507", "2026-10-05", "Hex bolt", "HB-8", 100, 3, "2026-10-20"),
  line("Zeller Tool", "509", "2026-10-12", "Steel plate", "SP-2", 2, 210, "2026-11-20"),
  line("Zeller Supply", "510", "2026-10-30", "Hex bolt", "HB-8", 50, 3, "2026-11-29"),
].map((r, i) => ({ ...r, line: i + 2 }));
const BILLS = [{ line: 2, supplier: "Corvid Steel", when: "2026-10-01", what: "Steel plate", code: "SP-2", qty: 5, unitCents: 15000, cents: 75000 }];
const SHEET = [["SP-2", "Steel plate", 9], ["HB-8", "Hex bolt", 400]].map(([code, what, onHand], i) => ({ line: i + 2, code, what, onHand, counted: "2026-10-30", supplier: "Corvid Steel", quotedLead: 7 }));
const INPUTS = { rows: ROWS, bills: BILLS, sheet: SHEET, files: { invoices: "sales.csv", bills: "bills.csv", sheet: "count.csv" }, setup: { business: "Marlow Fabrication", steps: { opened_at: "2026-09-01T00:00:00Z" } } };
const given = { inputs: INPUTS, ont: ontologyOf(INPUTS), day: TODAY };
const says = (a) => [a.say ?? []].flat().map((x) => x?.t ?? x).join("");
const text = (a) => answerCard(a, { href: businessHref, words: "" }).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("a total over a month, a named customer, an item and an order number are added up from the rows", () => {
  for (const [q, want] of [["how much did we sell in October", /\$1,670/], ["what does Harlow Machine owe", /\$1,100/], ["who is overdue", /Harlow Machine/], ["how many hex bolts did we sell in october", /150/],
    ["how much steel plate did Zeller Tool buy", /\$420|\b2\b/], ["invoice 509", /Zeller Tool/], ["how much steel plate do we have", /\b9\b/], ["how much did we spend with Corvid Steel", /\$750/]]) {
    const a = ask(q, given);
    assert.equal(a.state, "answer", `${q}: ${says(a)}`);
    assert.match(text(a), want, q);
    assert.ok(a.from && a.read, `${q}: says which file, and how it was read`);
  }
});

test("a name it can't place, two that could be meant, or a word it can't use: it says so and gives no figure", () => {
  for (const q of ["how much did we sell to Brightwater", "sales by rep in october", "how much did we sell in october excluding bolts", "what did invoice 999 come to"]) {
    const a = ask(q, given);
    assert.notEqual(a.state === "answer" && /\$\d/.test(says(a)), true, `${q}: ${says(a)}`);
    assert.doesNotMatch(says(a), /\$\d/, q);
    if (a.state === "unsure") for (const o of a.offers) assert.equal(ask(o, given).state, "answer", o);
  }
  // a name two customers share: it says there are two, and shows each
  const two = ask("what does Zeller owe", given);
  assert.match(says(two), /2 customers called “zeller”/i);
  assert.match(text(two), /Zeller Tool.*Zeller Supply|Zeller Supply.*Zeller Tool/);
  // what needs a file they have not sent says which one
  const { sheet: _s, ...bare } = INPUTS, a = ask("how much steel plate do we have", { ...given, inputs: bare, ont: ontologyOf(bare) });
  assert.equal(a.state, "needs");
  assert.match(says(a), /stock count/);
  // a plain search is left to the search
  assert.equal(ask("steel plate", given).state, "none");
});

test("the search screen puts the answer above what matches, and escapes the words", () => {
  const html = businessScreen(INPUTS, { q: "what does Harlow Machine owe" }, { day: TODAY });
  assert.match(html, /\$1,100/);
  assert.match(businessScreen(INPUTS, { q: "best customers" }, { day: TODAY }), /data-answer-keep/);
  assert.doesNotMatch(html, /Nothing in your business matches/);
  assert.doesNotMatch(businessScreen(INPUTS, { q: "who owes <img src=x onerror=1> money" }, { day: TODAY }), /<img src=x/);
});

test("each role is told what it may see: no dollars in the warehouse, no costs in sales or the office", () => {
  const as = (role) => { const seat = seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices }); return { ...given, seat, ont: veil(given.ont, seat) }; };
  for (const q of ["what does Harlow Machine owe", "how much did we sell in October", "price of steel plate", "margin on steel plate", "what does steel plate cost", "how much did we spend with Corvid Steel", "best customers", "how much did Zeller Tool buy"]) assert.doesNotMatch(text(ask(q, as("warehouse"))), /\$\s?\d|\d%/, q);
  for (const role of ["sales", "office"]) for (const q of ["margin on steel plate", "what does steel plate cost", "how much did we spend with Corvid Steel"]) {
    const a = ask(q, as(role));
    assert.equal(a.state, "hidden", `${role}: ${q}`);
    assert.doesNotMatch(text(a), /\$\s?\d|\d%/, `${role}: ${q}`);
  }
  assert.equal(ask("how many hex bolts did we sell in october", as("warehouse")).state, "answer");
  assert.equal(ask("who owes us money", as("office")).keep ?? null, null);
  for (const role of ["warehouse", "sales", "office"]) for (const q of examples(as(role).ont, as(role))) assert.equal(ask(q, as(role)).state, "answer", `${role}: ${q}`);
});

test("keeping an answer: the request carries the question, the server works the list out, and only the owner may", async () => {
  const store = memoryStore({ clients: { [A]: { setup: INPUTS.setup, invoices: { name: "sales.csv", rows: ROWS, at: "2026-10-30T08:00:00Z" }, bills: { name: "bills.csv", rows: BILLS, at: "2026-10-30T08:00:00Z" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow Fabrication", contact_name: "Ada" }], client_users: [{ user_id: "ua", client_id: A }],
    business_people: [{ id: "p1", client_id: A, user_id: "us", email: "s@marlow.example", name: "Sam", role: "sales", sees_costs: false, sees_prices: true, removed_at: null }] },
  { users: [{ id: "ua", email: "ada@marlow.example" }, { id: "us", email: "s@marlow.example" }], sessions: { "tok-ua": { id: "ua", email: "ada@marlow.example" }, "tok-us": { id: "us", email: "s@marlow.example" } } });
  const keep = async (who, words) => {
    const r = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" }, body: JSON.stringify({ own: { do: "keep", words } }) }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => NOW });
    return { status: r.status, body: await r.json() };
  };
  const mine = () => store.inputsOf[A].own?.rows ?? [];
  assert.ok((await keep("us", "best customers")).status >= 400);
  assert.equal(mine().length, 0, "a person on the team keeps none");
  assert.ok((await keep("ua", "sales by rep")).status >= 400, "no answer, no list");
  assert.equal(mine().length, 0);
  const r = await keep("ua", "best customers");
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  assert.equal(mine().length, 1);
  const first = ask("best customers", given).rows[0].cells[0];
  assert.ok(ownResult(mine()[0], INPUTS, given.ont.asOf).rows[0].who.includes(first.t ?? first));
  assert.ok((await keep("ua", "best customers")).status === 409 && mine().length === 1, "and once only");
  assert.ok(askList("best customers", given).own);
  assert.equal(store.logs.find((l) => l.what === "own_kept").detail.own.name, mine()[0].name);
});

test("two stretches that are one are never set beside each other, however they are said, and no figure is given", () => {
  for (const q of ["how much more did we sell this october than last october", "sales this september vs last september", "did we sell more this october than last october", "how much more did Harlow Machine buy this october than last october", "how many more hex bolts did we sell this october than last october",
    "sales in october vs october", "sales this month vs november", "sales this year vs 2026", "sales in october vs october 2026", "more in october than last october"]) {
    const a = ask(q, given);
    assert.equal(a.state, "unsure", `${q}: ${says(a)}`);
    assert.doesNotMatch(says(a), /\$\d|the same/, q);
  }
  assert.match(says(ask("sales this october vs last october", given)), /nothing to compare.*October 2026 vs October 2025/);
});

test("an order we got is a sale and never a supplier's bill, and March is a month, not Marsh Label", () => {
  const inputs = { ...INPUTS, bills: [...BILLS, { ...BILLS[0], line: 3, supplier: "MARSH LABEL", when: "2026-10-09", cents: 31300 }] }, w = { inputs, ont: ontologyOf(inputs), day: TODAY };
  for (const [q, want] of [["how many orders did we get in october", /3 orders/], ["orders we got in october", /3 orders/], ["did we get any orders last month", /3 orders/], ["how many orders have we got this october", /3 orders/], ["how many orders did we get from Harlow Machine in october", /1 order\b/]]) {
    const a = ask(q, w);
    assert.match(says(a), want, `${q}: ${says(a)}`);
    assert.doesNotMatch(`${says(a)} ${a.read}`, /billed|supplier/i, q);
  }
  for (const q of ["how many orders did we get in march", "orders we got in march", "sales in march"]) assert.doesNotMatch(`${says(ask(q, w))} ${ask(q, w).read}`, /marsh/i, q);
  // got from a supplier is bought
  assert.match(says(ask("what did we get from Corvid Steel in october", w)), /billed \$750/);
  assert.match(says(ask("what did we get from marsh label in october", w)), /\$313/);
});
