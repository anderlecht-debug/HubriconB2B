// The golden path (docs/history/SPEC.md section 1): the whole chain, from a lead the list engine found to a buyer
// reordering in two taps, run as one story in test mode on fakes. Nothing reaches a network, a database, Stripe
// or an inbox, and every business, person and figure is invented.
//
// The chain crosses into Python twice, and each crossing is a file both sides hold to:
//   scripts/fixtures/golden-path/list-engine-lead.json   the first lead of an invented night, as the list engine
//                                                         writes it (engine/tests/test_golden_path.py writes it and
//                                                         fails when the engine would write something else)
//   scripts/fixtures/golden-path/hubris-calls.json       the client row and Hubris's graded calls this story leaves;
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
import { orderingAnswer, orderingView } from "../lib/owner_ordering.js";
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
import { runAgent, PRICE_DAYS } from "../lib/agent.js";
import { verifyBundle } from "../assets/verify.js";
import { rosette } from "../lib/rosette.js";
import { handleOrder } from "../lib/order_route.js";
import { deliverOrders } from "../lib/order_mail.js";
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
const OUT = new Date(SETUP.getTime() + 1.5 * DAY);                        // the stop window passed: the calls go out
const GRADED = new Date(OUT.getTime() + (PRICE_DAYS + 3) * DAY);           // six weeks on (a price call's window), the next files graded
const BUYER = at("2027-01-21T12:00:00Z");                                  // a Thursday, 6 a.m. in Dallas
const MEET_LINK = "https://meet.google.com/abc-defg-hij";
const SECRET = "golden-path-order-secret-not-a-real-one";
const KEYS = newVapidKeys();
const ENV = { ...CARD_ENV, TEST_MODE: "1", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", ORDER_LINK_SECRET: SECRET,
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
const buyer = (t, body) => handleOrder(new Request("https://www.hubricon.com/api/order", { method: "POST", body: JSON.stringify({ t, ...body }) }),
  { env: ENV, makeStore: () => world.store, now: () => world.now, report: async (e) => world.db.store.funnel_events.push({ id: 900 + world.db.store.funnel_events.length, occurred_at: world.now.toISOString(), ...e }) });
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

let clientId = null, joeLink = null, booked = null;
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

step(4, "owner setup completes, roots appear on the tree, and the first-run finds show", async () => {
  // the yes: the first $1,000 paid on the call and the card saved (Stripe Checkout in payment mode; the webhook runs
  // provisionSelfServe). It pays for the first month and is kept; a month after it is charged only once its moves
  // prove $1,000 (engine golive.settle_month)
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
  // setup on the call: the owner signs in and sends the sales file, the bank panel and the house rules
  world.db.sessions["tok-owner"] = { id: world.db.store.client_users.find((u) => u.client_id === clientId).user_id };
  // Hubris's store for the client; its contact is the clients row, as the Supabase store reads it
  // The chain as it ran before Hagen's card of 2026-12-19 ("Only what owners name or keep"): Hubris's own moves, sealed,
  // sent, graded and charged for. It runs here on the old machinery (lib/agent.js OWN_MOVES, `setup.own_moves`) until
  // that code, the ordering page and this chain's billing are taken out ("After 275 and 276 merge"); the product as it
  // is now runs in scripts/owner-path.test.mjs
  world.store = memoryStore({ clients: { [clientId]: { contact: { email: row.contact_email, business: row.company_name, name: row.contact_name }, setup: { own_moves: true } } } });
  world.now = SETUP;
  let r = await (await owner("POST", { file: { name: "invoices.csv", text: files[`${PREFIX}invoice-lines.csv`] } })).json();
  assert.equal(r.view.state, "setup");
  r = await (await owner("POST", { bank: { tools: "QuickBooks 90\nFresho, $499 a month", minutes_per_order: "6", hourly_usd: "24" } })).json();
  r = await (await owner("POST", { file: { name: "statement.csv", text: files[`${PREFIX}bank-statement.csv`] } })).json();
  r = await (await owner("POST", { file: { name: "bills.csv", text: files[`${PREFIX}supplier-bills.csv`] } })).json();
  r = await (await owner("POST", { rules: { max_raise_without_asking_pct: "5", heads_up_top_accounts: "5", max_winback_discount_pct: "10", max_messages_per_buyer_week: "1" } })).json();
  assert.equal(r.view.setup.current, null, "every panel finished");
  r = await (await owner("POST", { open: true })).json();
  assert.notEqual(r.view.state, "setup");
  const roots = r.view.tree.roots.map((x) => x.key);
  for (const k of ["invoices", "bank"]) assert.ok(roots.includes(k), `the ${k} root`);
  assert.ok(r.view.tree.accounts.length > 0, "the accounts on the tree");
  // the first-run finds, as moves coming up and sealed before anything is done
  const calls = await world.store.calls(clientId);
  assert.ok(calls.length >= 3, "the first run's finds became calls");
  assert.ok(r.view.calls.coming.length > 0, "Coming up shows them");
});

step(5, "Hubris seals a call, acts inside the house rules, grades it later; its rosette draws and turns blue when it lands", async () => {
  const s = world.store;
  // sealed before anything is done: every call is on the Record, and the Record verifies
  assert.equal(verifyBundle(s.records.get(clientId)).status, "ok");
  // a top account waits for a yes; a move nobody stopped goes out after its window, queued for the owner, never sent from here
  world.now = OUT;
  const out = await runAgent({ store: s, clientId, trigger: "catch_up", now: OUT });
  assert.ok(out.called.length > 0);
  const held = [...s.callsById.values()].filter((c) => c.state === "needs_yes");
  assert.ok(held.length > 0, "the house rules held back what goes past them, for a yes");
  assert.ok(s.outbox.some((e) => e.type === "send"), "the owner's message is queued for the owner app");
  // the owner reads Coming up and says yes to what waited: the top account's reminder and the reprices; each goes out at once
  for (const c of held) assert.equal((await owner("POST", { answer: { call: c.id, do: "yes" } })).status, 200, c.action_text);
  assert.ok(held.every((c) => s.callsById.get(c.id).state === "out"));
  // six weeks on, the next files. On the statement, Fresho's charge stops. In the invoices, the next six weeks and more look
  // like the last six (a price is graded on the 6 weeks after it against the 6 weeks before), except that each
  // repriced account now pays the raised price, and each late account the reminder went to orders what it used to,
  // ten days after the call
  const inputs = { rows: s.inputsOf[clientId].invoices.rows, statement: s.inputsOf[clientId].statement };
  const repriced = new Map(held.filter((c) => c.kind === "stale_price").map((c) => [c.find.who, c.find.raisePct]));
  assert.ok(repriced.size > 0, "the reprices waited for a yes: each raises more than the house rule allows");
  const late = [...s.callsById.values()].filter((c) => c.state === "out" && ["slipping", "lapsed"].includes(c.kind));
  const rows = [...inputs.rows];
  let line = Math.max(...rows.map((x) => x.line)) + 1;
  const shift = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
  const end = rows.reduce((m, x) => (x.when > m ? x.when : m), "");
  for (const x of rows.filter((x) => x.when > shift(end, -45))) {
    const pct = repriced.get(x.who);
    const unitCents = pct && x.unitCents != null ? Math.round(x.unitCents * (1 + pct / 100)) : x.unitCents;
    rows.push({ ...x, line: line++, invoice: `N-${x.invoice}`, when: shift(x.when, 45), unitCents, cents: x.qty && unitCents != null ? x.qty * unitCents : x.cents });
  }
  for (const c of late) {
    const last = inputs.rows.filter((x) => x.who === c.evidence.account).sort((a, b) => (a.when < b.when ? 1 : -1))[0];
    rows.push({ ...last, line: line++, invoice: `R-${c.id.slice(0, 6)}`, when: shift(c.issued_at.slice(0, 10), 10) });
  }
  await s.putInput(clientId, "invoices", { name: "invoices-next.csv", rows, at: GRADED.toISOString() });
  const st = inputs.statement;
  await s.putInput(clientId, "statement", { name: st.name, rows: [
    { line: 9001, date: shift(end, 15), description: "TESTVILLE INDUSTRIAL PARK RENT", cents: -320000 },
    { line: 9002, date: shift(end, 34), description: "TESTVILLE INDUSTRIAL PARK RENT", cents: -320000 }, ...st.rows], at: GRADED.toISOString() });
  world.now = GRADED;
  const graded = await runAgent({ store: s, clientId, trigger: "file", now: GRADED });
  assert.ok(graded.graded.length > 0, "the calls that were due are graded on the client's own files");
  const landed = [...s.callsById.values()].filter((c) => c.state === "landed");
  assert.ok(landed.length >= 2, "and some land");
  assert.equal(verifyBundle(s.records.get(clientId)).status, "ok", "the measurements are sealed on the same Record");
  // its rosette: drawn from its seal, ink while it waits, with the blue thread once it lands
  const { view } = await (await owner("GET")).json();
  const row = view.calls.feed.days.flatMap((d) => d.rows).find((x) => x.id === landed[0].id);
  assert.ok(row?.fingerprint, "the landed call has its seal on the Record");
  assert.match(rosette(row.fingerprint, { landed: row.landed }), /var\(--blue/);
  const waiting = [...s.callsById.values()].find((c) => c.state === "needs_yes");
  const wrow = view.calls.feed.days.flatMap((d) => d.rows).find((x) => x.id === waiting?.id);
  if (wrow?.fingerprint) assert.doesNotMatch(rosette(wrow.fingerprint, { landed: wrow.landed }), /var\(--blue/);
  assert.ok(s.outbox.some((e) => e.type === "push" && e.body.title === "A call landed"), "the owner hears of it");
});

step(6, "the first 30 days' calls prove $1,000: the first month stands, and Stripe, in test mode, charges month two", async () => {
  const calls = [...world.store.callsById.values()];
  const proven = calls.filter((c) => c.state === "landed").reduce((t, c) => t + (c.credited_cents ?? 0), 0);
  assert.ok(proven >= FIRST_PROVEN_CENTS, `$${proven / 100} proven`);
  assert.ok((await hagenHears()).includes("First $1,000 proven"));
  // the hand-off: the client row and the hubris_calls rows exactly as the database holds them, which the engine's
  // go-live reads (engine/tests/test_golden_path.py charges the saved card from this file, once)
  const client = world.db.store.clients.find((c) => c.id === clientId);
  const handoff = {
    note: "Written by scripts/golden-path.test.mjs: an invented client and Hubris's calls for it. Not a client's.",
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
  // the calls were made inside the first 30 days and graded after them, as every call is
  assert.ok(calls.filter((c) => c.state === "landed").every((c) => Date.parse(c.issued_at) - CARD.getTime() <= 30 * DAY));
  assert.ok(GRADED.getTime() - CARD.getTime() > 30 * DAY, "a call is graded over the 30 days after it");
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

step(7, "a buyer repeats an order in two taps; it lands in the Foundation, on the tree and in the distributor's email", async () => {
  world.now = BUYER;
  // the owner app offers no ordering page since the three rooms of 2026-12-12 ("That's not what they're paying for"):
  // its route refuses it, and the page is set up through lib/owner_ordering.js itself
  assert.equal((await owner("POST", { ordering: { do: "on", days: [1, 4], cutoff: "14:00", phone: "469-555-0100", hidden: [] } })).status, 400);
  const ordering = async (body) => {
    const inputs = await world.store.inputs(clientId);
    return orderingAnswer({ store: world.store, clientId, body, setup: { ...inputs.setup, business: inputs.setup.business ?? LEAD.business }, inputs, env: ENV, now: BUYER });
  };
  const on = await ordering({ do: "on", days: [1, 4], cutoff: "14:00", phone: "469-555-0100", hidden: [] });
  assert.equal(on.status, 200);
  const inputs = await world.store.inputs(clientId);
  const joe = orderingView({ setup: inputs.setup, inputs, now: BUYER }).buyers.find((b) => b.account === "Joe's Diner");
  assert.ok(joe, "an account from the invoices");
  joeLink = (await ordering({ do: "link", account: "Joe's Diner" })).body.link;
  assert.match(joeLink.text, new RegExp(`^Hi, it's ${LEAD.business}\\.`));
  const t = joeLink.url.split("#")[1];
  // tap one: the page opens on the last order; tap two: Repeat last order, then Confirm order sends it
  const { view } = await (await buyer(t, { do: "view" })).json();
  assert.ok(view.last.lines.length > 0);
  const before = (await world.store.inputs(clientId)).rows.length;
  const placed = await (await buyer(t, { do: "place", lines: view.last.lines.map(({ item, qty }) => ({ item, qty })), note: "", confirmed: [] })).json();
  assert.ok(placed.done?.number >= 1001, JSON.stringify(placed));
  // the Foundation: the order joins the invoice rows Hubris reads
  const after = await world.store.inputs(clientId);
  assert.equal(after.rows.length, before + view.last.lines.length);
  // the tree: one more order on Joe's branch
  const { view: ov } = await (await owner("GET")).json();
  const branch = ov.tree.accounts.find((a) => a.name === "Joe's Diner");
  assert.ok(branch && branch.last === BUYER.toISOString().slice(0, 10), "the order is the newest on Joe's branch");
  // the distributor's email, from the outbox, to Hagen while TEST_MODE is on
  await deliverOrders({ store: world.store, env: ENV, now: BUYER, fetchFn: wire });
  const email = world.emails.find((e) => /New order from Joe's Diner/.test(e.subject));
  assert.ok(email, "the order email");
  // while TEST_MODE is on it comes to Hagen, saying whose it was
  assert.deepEqual([].concat(email.to), [ENV.FOUNDER_EMAIL]);
  assert.ok(email.subject.startsWith(`[TEST, meant for ${LEAD.owner_first.toLowerCase()}@${LEAD.domain}] New order from Joe's Diner: $`), email.subject);
});

step(8, "the Forest shows all of it, and Hagen receives the push notifications", async () => {
  world.now = BUYER;
  const events = [...(world.db.store.funnel_events ?? []), ...world.caller.state.events.map((e, i) => ({ id: `c${i}`, ...e }))];
  const v = forestView({ clients: world.db.store.clients.map((c) => ({ ...c, created_at: CARD.toISOString(), status: c.status === "pending" ? "active" : c.status })),
    calls: [...world.store.callsById.values()], invoices: world.db.store.invoices, events, log: world.store.logs }, { now: BUYER });
  const tree = v.trees.find((x) => x.id === clientId);
  assert.equal(tree.stage, "paying", "paid at signing, first $1,000 proven, and paying");
  assert.ok(tree.lifetimeCents >= FIRST_PROVEN_CENTS);
  assert.equal(v.pipeline.find((p) => p.key === "paying").count, 1);
  assert.ok(events.some((e) => e.kind === "order_placed"), "the order reached the Forest's funnel");
  // every alert reached Hagen's phone in its moment, each once
  const heard = [...founder.claimed.values()].map((c) => c.title);
  assert.deepEqual(heard, ["A Meet was booked", "A file was dropped", "A client paid $1,000", "First $1,000 proven"]);
  assert.equal(new Set(heard).size, heard.length);
});
