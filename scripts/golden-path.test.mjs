// The golden path (docs/history/SPEC.md section 1): the whole chain, from a lead the list engine found to the
// Forest showing it all, run as one story in test mode on fakes. Nothing reaches a network, a database, Stripe
// or an inbox, and every business, person and figure is invented.
//
// The chain crosses into Python twice, and each crossing is a file both sides hold to:
//   scripts/fixtures/golden-path/list-engine-lead.json   the first lead of an invented night, as the list engine
//                                                         writes it (engine/tests/test_golden_path.py writes it and
//                                                         fails when the engine would write something else)
//   scripts/fixtures/golden-path/hubris-calls.json       the client row and the kept lists' graded calls this story leaves;
//                                                         this test fails when it is stale, and the engine's test
//                                                         charges the saved card from it, exactly once (step 6)
// After a change that moves either: GOLDEN_WRITE=1 node --test scripts/golden-path.test.mjs, and
// cd engine && GOLDEN_WRITE=1 uv run pytest tests/test_golden_path.py
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createECDH } from "node:crypto";
import { isTestMode } from "../lib/test_mode.js";
import { PREFIX, FIXED_DAY, build } from "./fixtures/henderson/make.mjs";
import { memoryCaller } from "../lib/caller_data.js";
import { handleForest } from "../lib/forest_route.js";
import { personalise, EXPORT_LINK } from "../lib/meet.js";
import { DISCOVERY, figuresFor } from "../lib/demo.js";
import { ownerPage } from "../lib/owner_page.js";
import { importInvoices } from "../lib/importer.js";
import { importBills } from "../lib/bill_import.js";
import { readStatement } from "../lib/bank.js";
import { dropNotice, foundModel } from "../lib/found.js";
import { handleBook } from "../lib/book.js";
import { meetSecret, readMeetToken } from "../lib/meet_token.js";
import { ENV as CARD_ENV, fakeDb, fakeResend, paidSession } from "../lib/checkout_fakes.mjs";
import { provisionSelfServe } from "../lib/provision.js";
import { memoryStore } from "../lib/agent_store.js";
import { handleOwner } from "../lib/owner_route.js";
import { runAgent } from "../lib/agent.js";
import { READ_AFTER_DAYS } from "../lib/own_proof.js";
import { verifyBundle } from "../assets/verify.js";
import { rosette } from "../lib/rosette.js";
import { handleStripeEvent } from "../lib/stripe_events.js";
import { forestView, FIRST_PROVEN_CENTS } from "../lib/forest.js";
import { deliverToHagen, memoryFounderStore } from "../lib/founder_push.js";
import { newVapidKeys } from "../lib/push.js";

globalThis.fetch = () => { throw new Error("the golden path reached the network"); };

const DIR = new URL("./fixtures/golden-path/", import.meta.url);
const LEAD = JSON.parse(readFileSync(new URL("list-engine-lead.json", DIR), "utf8"));
const CALLS_FILE = new URL("hubris-calls.json", DIR);
const DAY = 86400000;
const at = (iso) => new Date(iso);
// Monday 30 November 2026, in Dallas: the night's list, the call at 9, the Meet at 2, the card and setup on it
const CALL = at("2026-11-30T15:00:00Z"), MEET = "2026-11-30T20:00:00.000Z", DROP = at("2026-11-30T20:05:00Z");
const CARD = at("2026-11-30T20:15:00Z"), SETUP = at("2026-11-30T20:20:00Z");
// the first month's next files, once the month is over and its readings are due (lib/own_proof.js READ_AFTER_DAYS)
const GRADED = new Date(CARD.getTime() + (30 + READ_AFTER_DAYS + 2) * DAY);
const LATER = at("2027-01-21T12:00:00Z");                                  // weeks on, when the Forest is read
const MEET_LINK = "https://meet.google.com/abc-defg-hij";
const KEYS = newVapidKeys();
const ENV = { ...CARD_ENV, TEST_MODE: "1", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service",
  VAPID_PUBLIC_KEY: KEYS.publicKey, VAPID_PRIVATE_KEY: KEYS.privateKey, FOUNDER_EMAIL: "founder@example.test", RESEND_API_KEY: "re_test" };
const { files } = build();

// one world the whole story writes to
const world = {
  caller: memoryCaller({ leads: [{ id: "00000000-0000-4000-8000-0000000000a1", status: "new", attempts: 0, pickups: 0, ...LEAD }], settings: { meetLink: MEET_LINK } }),
  db: fakeDb({ clients: [], invoices: [] }),
  store: null,
  pushes: [], emails: [],
};
const wire = async (url, init) => {
  if (url === "https://api.resend.com/emails") { world.emails.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: `em_${world.emails.length}` }) }; }
  world.pushes.push({ url, at: init?.headers?.TTL ?? null });
  return { ok: true, status: 201 };
};
const forest = (body, q = "") => handleForest(new Request(`https://www.hubricon.com/api/forest${q}`, body
  ? { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify(body) } : { headers: { authorization: "Bearer t" } }),
  { env: ENV, access: async () => "ok", caller: world.caller, now: () => world.now });
const owner = (method, body, query = "") => handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method,
  headers: { authorization: "Bearer tok-owner", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }),
  { env: ENV, db: world.db, makeStore: () => world.store, now: () => world.now });
// Hagen's phone, with the Forest's alerts turned on: its own key pair and auth secret
const phone = createECDH("prime256v1");
phone.generateKeys();
const PHONE = { endpoint: "https://web.push.apple.com/hagen-phone", p256dh: phone.getPublicKey().toString("base64url"), auth: Buffer.from("0123456789abcdef").toString("base64url") };
/** Hagen's alerts at this moment, read from the rows as the hourly pass reads them: the titles that went to his phone. */
const seen = { clients: [], events: [], calls: [] };
const founder = memoryFounderStore({ ...seen, devices: [PHONE] });
async function hagenHears() {
  seen.clients.splice(0, Infinity, ...world.db.store.clients.map((c) => ({ id: c.id, company_name: c.company_name })));
  seen.events.splice(0, Infinity, ...(world.db.store.funnel_events ?? []), ...world.caller.state.events.map((e, i) => ({ id: `c${i}`, ...e })));
  seen.calls.splice(0, Infinity, ...(world.store ? [...world.store.callsById.values()] : []));
  const before = new Set(founder.claimed.keys()), pushes = world.pushes.length;
  const sent = await deliverToHagen({ store: founder, env: ENV, now: world.now, fetchFn: wire });
  assert.equal(sent.emailed, 0, "they reach his phone, not his inbox");
  assert.equal(world.pushes.length - pushes, sent.pushed);
  return [...founder.claimed.entries()].filter(([k]) => !before.has(k)).map(([, c]) => c.title);
}

let clientId = null, booked = null;
const step = (n, name, fn) => test(`golden path ${n}. ${name}`, fn);

test("the golden path runs in test mode, on invented businesses", () => {
  assert.equal(isTestMode(ENV), true);
  assert.equal(FIXED_DAY, "2026-11-30");
  assert.equal(LEAD.city, "Testville", "the list engine's metro is invented");
});

step(1, "the list engine adds a qualified lead, and it shows in the caller dashboard", async () => {
  assert.equal(LEAD.qualified, true);
  assert.ok(LEAD.competitor && LEAD.competitor_fact && LEAD.why, "with a competitor and its fact");
  world.now = CALL;
  const { caller } = await (await forest(null, "?room=caller")).json();
  assert.equal(caller.lead.business, LEAD.business);
  assert.equal(caller.lead.city, LEAD.city);
  assert.equal(caller.lead.competitor, LEAD.competitor);
  assert.match(caller.lead.tel, /^tel:/);
  assert.ok(caller.lead.script.steps.length > 0, "with the script");
  assert.ok(JSON.stringify(caller.lead.script.voicemail).includes(LEAD.competitor), "filled in with this lead's competitor");
});

step(2, "Meet booked creates the invite, prepares the file link, and fills the demo with the lead's company and city", async () => {
  world.now = CALL;
  const res = await forest({ call: { lead: "00000000-0000-4000-8000-0000000000a1", outcome: "meet_booked", step: 8, okToText: true,
    meet: { at: MEET, email: `${LEAD.owner_first.toLowerCase()}@${LEAD.domain}` } } });
  assert.equal(res.status, 200);
  ({ booked } = await res.json());
  assert.match(booked.invite.ics, /DTSTART:20261130T200000Z/);
  assert.match(booked.invite.google, /meet\.google\.com%2Fabc-defg-hij|meet\.google\.com\/abc-defg-hij/);
  assert.ok(booked.message.text.includes(MEET_LINK), "the Meet link, in the text Hagen sends");
  assert.ok(booked.message.text.includes(EXPORT_LINK.replace("https://", "")), "and the link the export is dropped on");
  assert.ok(booked.message.text.includes(booked.message.fileLink) && new URL(booked.message.fileLink).searchParams.get("meet"), "the Meet's own, so a file dropped on it fills this demo");
  assert.ok(!booked.message.fileLink.includes(booked.meet.id), "its id sealed, never shown");
  const { demo } = await (await forest(null, `?demo=${booked.meet.id}`)).json();
  assert.equal(demo.business, LEAD.business);
  assert.equal(demo.city, LEAD.city);
  const view = personalise(JSON.parse(readFileSync(new URL("../assets/demo-henderson.json", import.meta.url), "utf8")), demo);
  assert.ok(ownerPage(view, { room: "home", width: 1120, height: 770 }).includes(LEAD.business));
  assert.deepEqual(view.sample, { city: LEAD.city, business: LEAD.business });
  // the Meet happens: the discovery answers are kept, and the Forest counts it demoed
  world.now = at(MEET);
  assert.equal((await forest({ demoDone: { meet: booked.meet.id, answers: [{ question: DISCOVERY[0].q, answer: "About 40" }] } })).status, 200);
  assert.deepEqual(await hagenHears(), ["A Meet was booked"]);
});

step(3, "a sample invoice export dropped on See my numbers returns a stacked yearly total and ranked finds within seconds, and the Meet's demo shows them", async () => {
  world.now = DROP;
  const started = performance.now();
  const m = foundModel(importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, { file: "invoices.csv" });
  const took = performance.now() - started;
  assert.ok(took < 5000, `read in ${Math.round(took)} ms`);
  assert.equal(m.clears, true);
  assert.match(m.total, /^\$[\d,]+ to \$[\d,]+ a year$/, "one stacked yearly range");
  assert.ok(m.top.length === 3 && m.count > 3, "the biggest finds first, then the rest");
  // dropped on the Meet's own file link: the page's figures go onto that Meet, and its demo shows them as theirs
  const token = new URL(booked.message.fileLink).searchParams.get("meet");
  const res = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify(dropNotice(m, { meet: token })) }),
    { store: world.caller, now: () => world.now, ip: "192.0.2.30", meetOf: (t, now) => readMeetToken(meetSecret(ENV), t, { now }) });
  assert.equal(res.status, 200);
  const { demo } = await (await forest(null, `?demo=${booked.meet.id}`)).json();
  assert.deepEqual(demo.figures, m.kept, "the totals and the finds, never a row");
  assert.equal(figuresFor(demo, null).own, true);
  assert.deepEqual(await hagenHears(), ["A file was dropped"]);
});

step(4, "owner setup completes, roots appear on the tree, and the first-run lists are ready to keep", async () => {
  // the yes: the first $1,000 paid on the call and the card saved (Stripe Checkout in payment mode; the webhook runs
  // provisionSelfServe). It pays for the first month and is kept; a month after it is charged only once what Hubris
  // built has brought $1,000 (engine golive.settle_month)
  world.now = CARD;
  const mail = fakeResend();
  const made = await provisionSelfServe({ db: world.db, env: ENV, now: CARD, welcome: true, fetchImpl: mail.fetchImpl,
    session: paidSession({ id: "cs_test_golden", customer: "cus_golden", payment_intent: "pi_golden",
      customer_details: { email: `${LEAD.owner_first.toLowerCase()}@${LEAD.domain}`, name: LEAD.owner_name },
      metadata: { hubricon_plan: "self_serve", hubricon_platform: "any" } }) });
  assert.equal(made.ok, true, JSON.stringify(made));
  clientId = made.clientId;
  const row = world.db.store.clients.find((c) => c.id === clientId);
  assert.equal(row.status, "pending", "the first month paid: not on monthly billing yet");
  row.company_name = LEAD.business;   // the name Hagen types on the call
  for (const e of world.db.store.funnel_events) e.occurred_at ??= CARD.toISOString();   // the column's default, now()
  assert.deepEqual(await hagenHears(), ["A client paid $1,000"]);
  // setup on the call: the owner signs in and sends the sales file, the bank panel, the statement and the bills
  world.db.sessions["tok-owner"] = { id: world.db.store.client_users.find((u) => u.client_id === clientId).user_id };
  // Hubris's store for the client; its contact is the clients row, as the Supabase store reads it, with the day it paid
  world.store = memoryStore({ clients: { [clientId]: { contact: { email: row.contact_email, business: row.company_name, name: row.contact_name, started_at: row.retainer_started_at }, setup: {} } } });
  world.now = SETUP;
  let r = await (await owner("POST", { file: { name: "invoices.csv", text: files[`${PREFIX}invoice-lines.csv`] } })).json();
  assert.equal(r.view.state, "setup");
  r = await (await owner("POST", { bank: { tools: "QuickBooks 90\nFresho, $499 a month", minutes_per_order: "6", hourly_usd: "24" } })).json();
  r = await (await owner("POST", { file: { name: "statement.csv", text: files[`${PREFIX}bank-statement.csv`] } })).json();
  r = await (await owner("POST", { file: { name: "bills.csv", text: files[`${PREFIX}supplier-bills.csv`] } })).json();
  assert.equal(r.view.setup.current, null, "every panel finished");
  r = await (await owner("POST", { open: true })).json();
  assert.notEqual(r.view.state, "setup");
  const roots = r.view.tree.roots.map((x) => x.key);
  for (const k of ["invoices", "bank"]) assert.ok(roots.includes(k), `the ${k} root`);
  assert.ok(r.view.tree.accounts.length > 0, "the accounts on the tree");
  // the first-run finds: lists ready to keep, built from the owner's own files. Nothing is sealed, sent or charged for
  // until the owner keeps one (Hagen, 2026-12-19: "Only what owners name or keep")
  const ready = r.view.yours.proposed;
  assert.deepEqual(ready.map((p) => p.key), ["p:price", "p:supplier", "p:pay"], "found in the files: prices behind cost, suppliers that went up, slow payers");
  assert.equal((await world.store.calls(clientId)).length, 0, "nothing sealed before a list is kept");
});

step(5, "the owner keeps two lists; Hubris seals what each shows, sends nothing, and reads what they brought off the next files", async () => {
  const s = world.store;
  for (const key of ["p:price", "p:supplier"]) {
    const res = await owner("POST", { own: { do: "keep", key } });
    assert.equal(res.status, 200, key);
  }
  world.now = new Date(SETUP.getTime() + 3600000);
  const run = await runAgent({ store: s, clientId, trigger: "catch_up", now: world.now });
  assert.equal(run.built.length, 2, "one call for each list, for the month");
  const sealed = [...s.callsById.values()];
  assert.ok(sealed.every((c) => c.kind === "built" && c.state === "out"), "sealed, and waiting for the month to be read");
  assert.ok(!s.outbox.some((e) => e.type === "send"), "nothing goes to a customer");
  assert.equal(verifyBundle(s.records.get(clientId)).status, "ok", "every call is on the Record, and the Record verifies");
  // the next files, after the month. In the invoices, the six weeks after look like the six before, except that each
  // account on Prices behind cost now pays what the owner's other accounts pay for the item. In the bills, the supplier
  // on Suppliers that went up is back to what the item cost before. On the statement, Fresho's charge stops.
  const prices = sealed.find((c) => c.evidence.reads === "more_per_sale"), costs = sealed.find((c) => c.evidence.reads === "spent_less");
  const behind = new Set(prices.evidence.rows.map((x) => x.who));
  const inputs = s.inputsOf[clientId];
  const shift = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
  const going = new Map();
  for (const x of [...inputs.invoices.rows].sort((p, q) => (p.when < q.when ? -1 : 1))) if (!behind.has(x.who) && x.unitCents != null) going.set(x.code ?? x.what, x.unitCents);
  const end = inputs.invoices.rows.reduce((m, x) => (x.when > m ? x.when : m), "");
  const rows = [...inputs.invoices.rows];
  let line = Math.max(...rows.map((x) => x.line)) + 1;
  for (const x of inputs.invoices.rows.filter((x) => x.when > shift(end, -45))) {
    const to = behind.has(x.who) ? Math.max(x.unitCents ?? 0, going.get(x.code ?? x.what) ?? 0) : x.unitCents;
    const unitCents = to || x.unitCents;
    rows.push({ ...x, line: line++, invoice: `N-${x.invoice}`, when: shift(x.when, 45), unitCents, cents: x.qty && unitCents != null ? x.qty * unitCents : x.cents });
  }
  await s.putInput(clientId, "invoices", { name: "invoices-next.csv", rows, at: GRADED.toISOString() });
  const [risen] = costs.evidence.rows;
  const bills = [...inputs.bills.rows];
  const bend = bills.reduce((m, x) => (x.when > m ? x.when : m), "");
  let bline = Math.max(...bills.map((x) => x.line)) + 1;
  for (const x of inputs.bills.rows.filter((x) => x.when > shift(bend, -45))) {
    const back = x.supplier === risen.supplier && (x.code ?? x.what) === risen.item;
    const unitCents = back ? risen.floorCents : x.unitCents;
    bills.push({ ...x, line: bline++, when: shift(x.when, 45), unitCents, cents: x.qty && unitCents != null ? x.qty * unitCents : x.cents });
  }
  await s.putInput(clientId, "bills", { name: "bills-next.csv", rows: bills, at: GRADED.toISOString() });
  const st = inputs.statement;
  await s.putInput(clientId, "statement", { name: st.name, rows: [
    { line: 9001, date: shift(end, 15), description: "TESTVILLE INDUSTRIAL PARK RENT", cents: -320000 },
    { line: 9002, date: shift(end, 34), description: "TESTVILLE INDUSTRIAL PARK RENT", cents: -320000 }, ...st.rows], at: GRADED.toISOString() });
  world.now = GRADED;
  const graded = await runAgent({ store: s, clientId, trigger: "file", now: GRADED });
  assert.deepEqual(graded.graded.sort(), [prices.id, costs.id].sort(), "the month's two readings are due, and read on the owner's own files");
  for (const c of [prices, costs]) {
    const now = s.callsById.get(c.id);
    assert.equal(now.state, "landed", c.evidence.list);
    assert.ok(now.credited_cents > 0 && now.measured.basis.basis === "kept_list", c.evidence.list);
  }
  assert.equal(verifyBundle(s.records.get(clientId)).status, "ok", "the readings are sealed on the same Record");
  // its rosette: drawn from its seal, with the blue thread once it lands; next month's are sealed and waiting, in ink
  const { view } = await (await owner("GET")).json();
  const won = view.verdict.list.find((x) => x.id === prices.id), next = view.verdict.list.find((x) => x.state === "out");
  assert.ok(won?.fingerprint, "the landed reading has its seal on the Record");
  assert.match(rosette(won.fingerprint, { landed: won.landed }), /var\(--blue/);
  assert.ok(next, "the next month's readings are sealed the day the new files come in");
  assert.doesNotMatch(rosette(next.fingerprint, { landed: next.landed }), /var\(--blue/);
  assert.ok(!s.outbox.some((e) => e.type === "send"), "and still nothing went to a customer");
});

step(6, "what the kept lists brought in the first month proves $1,000: the first month stands, and Stripe, in test mode, charges month two", async () => {
  const calls = [...world.store.callsById.values()];
  const proven = calls.filter((c) => c.state === "landed").reduce((t, c) => t + (c.credited_cents ?? 0), 0);
  assert.ok(proven >= FIRST_PROVEN_CENTS, `$${proven / 100} proven`);
  assert.ok((await hagenHears()).includes("First $1,000 proven"));
  // the hand-off: the client row and the hubris_calls rows exactly as the database holds them, which the engine's
  // go-live reads (engine/tests/test_golden_path.py charges the saved card from this file, once)
  const client = world.db.store.clients.find((c) => c.id === clientId);
  const handoff = {
    note: "Written by scripts/golden-path.test.mjs: an invented client and what its kept lists brought, sealed as calls. Not a client's.",
    client: Object.fromEntries(["id", "company_name", "contact_email", "contact_name", "status", "plan", "platform", "monthly_fee_usd", "free_months",
      "retainer_started_at", "retainer_source", "stripe_customer_id", "stripe_subscription_id"].map((k) => [k, client[k] ?? null])),
    paid_at: CARD.toISOString(),
    graded_at: GRADED.toISOString(),
    hubris_calls: calls.sort((a, b) => (a.id < b.id ? -1 : 1)).map((c) => ({ id: c.id, client_id: c.client_id, state: c.state,
      issued_at: c.issued_at, call: { credited_cents: c.credited_cents ?? null, measured: c.measured ?? null, kind: c.kind } })),
  };
  const text = `${JSON.stringify(handoff, null, 2)}\n`;
  if (process.env.GOLDEN_WRITE) writeFileSync(CALLS_FILE, text);
  assert.equal(readFileSync(CALLS_FILE, "utf8"), text, "the hand-off to the engine is stale: GOLDEN_WRITE=1 node --test scripts/golden-path.test.mjs");
  // the readings were sealed inside the first 30 days and read after them, as every reading is
  assert.ok(calls.filter((c) => c.state === "landed").every((c) => Date.parse(c.issued_at) - CARD.getTime() <= 30 * DAY));
  assert.ok(GRADED.getTime() - CARD.getTime() > 30 * DAY, "a month's reading is read once the month is over");
  // what Stripe sends once go-live has charged month two: its $1,000 invoice, paid; the webhook mirrors it
  const paidAt = Math.floor(GRADED.getTime() / 1000) + 3600;
  const mail = fakeResend();
  await handleStripeEvent({ id: "evt_golden_paid", type: "invoice.paid", data: { object: {
    id: "in_golden_1", object: "invoice", customer: client.stripe_customer_id, status: "paid", amount_due: 100000, amount_paid: 100000, currency: "usd",
    created: paidAt, status_transitions: { finalized_at: paidAt, paid_at: paidAt },
    parent: { type: "subscription_details", subscription_details: { subscription: "sub_golden", metadata: { hubricon_client_id: clientId, hubricon_plan: "self_serve" } } },
    lines: { data: [{ period: { start: paidAt, end: paidAt + 31 * DAY / 1000 } }] } } } }, { db: world.db, stripe: null, env: ENV, fetchImpl: mail.fetchImpl });
  const inv = world.db.store.invoices.find((i) => i.stripe_invoice_id === "in_golden_1");
  assert.equal(inv.status, "paid");
  assert.equal(inv.amount_paid, 1000);
  assert.equal(inv.client_id, clientId);
});

step(7, "the Forest shows all of it, and Hagen receives the push notifications", async () => {
  world.now = LATER;
  const events = [...(world.db.store.funnel_events ?? []), ...world.caller.state.events.map((e, i) => ({ id: `c${i}`, ...e }))];
  const v = forestView({ clients: world.db.store.clients.map((c) => ({ ...c, created_at: CARD.toISOString(), status: c.status === "pending" ? "active" : c.status })),
    calls: [...world.store.callsById.values()], invoices: world.db.store.invoices, events, log: world.store.logs }, { now: LATER });
  const tree = v.trees.find((x) => x.id === clientId);
  assert.equal(tree.stage, "paying", "paid at signing, first $1,000 proven, and paying");
  assert.ok(tree.lifetimeCents >= FIRST_PROVEN_CENTS);
  assert.equal(v.pipeline.find((p) => p.key === "paying").count, 1);
  // every alert reached Hagen's phone in its moment, each once
  const heard = [...founder.claimed.values()].map((c) => c.title);
  assert.deepEqual(heard, ["A Meet was booked", "A file was dropped", "A client paid $1,000", "First $1,000 proven"]);
  assert.equal(new Set(heard).size, heard.length);
});
