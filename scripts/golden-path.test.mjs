// The golden path (docs/history/SPEC.md section 1): the whole chain, from a lead the list engine found to the
// private page showing it all, run as one story in test mode on fakes. Nothing reaches a network, a database, Stripe
// or an inbox, and every business, person and figure is invented.
//
// The chain crosses into Python once, at a file both sides hold to:
//   scripts/fixtures/golden-path/list-engine-lead.json   the first lead of an invented night, as the list engine
//                                                         writes it (engine/tests/test_golden_path.py writes it and
//                                                         fails when the engine would write something else)
// (Until 2026-12-21 a second file handed the engine the kept lists' graded calls. The plan is one monthly fee now,
// which Stripe charges, and nothing Hubris builds is graded or counted toward a month.)
// After a change that moves it: cd engine && GOLDEN_WRITE=1 uv run pytest tests/test_golden_path.py
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createECDH } from "node:crypto";
import { isTestMode } from "../lib/test_mode.js";
import { PREFIX, FIXED_DAY, build } from "./fixtures/henderson/make.mjs";
import { memoryCaller } from "../lib/caller_data.js";
import { handleAdmin } from "../lib/admin_route.js";
import { personalise, joinLink, EXPORT_LINK } from "../lib/meet.js";
import { DISCOVERY } from "../lib/demo.js";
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
import { handleStripeEvent } from "../lib/stripe_events.js";
import { adminView } from "../lib/admin.js";
import { deliverToHagen, memoryFounderStore } from "../lib/founder_push.js";
import { newVapidKeys } from "../lib/push.js";

globalThis.fetch = () => { throw new Error("the golden path reached the network"); };

const DIR = new URL("./fixtures/golden-path/", import.meta.url);
const LEAD = JSON.parse(readFileSync(new URL("list-engine-lead.json", DIR), "utf8"));
const DAY = 86400000;
const at = (iso) => new Date(iso);
// Monday 30 November 2026, in Dallas: the night's list, the call at 9, the Meet at 2, the card and setup on it
const CALL = at("2026-11-30T15:00:00Z"), MEET = "2026-11-30T20:00:00.000Z", DROP = at("2026-11-30T20:05:00Z");
const CARD = at("2026-11-30T20:15:00Z"), SETUP = at("2026-11-30T20:20:00Z");
const LATER = at("2027-01-21T12:00:00Z");                                  // weeks on, when the private page is read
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
const admin = (body, q = "") => handleAdmin(new Request(`https://www.hubricon.com/api/admin${q}`, body
  ? { method: "POST", headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" }, body: JSON.stringify(body) } : { headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" } }),
  { env: ENV, access: async () => "ok", caller: world.caller, now: () => world.now });
const owner = (method, body, query = "") => handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method,
  headers: { authorization: "Bearer tok-owner", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }),
  { env: ENV, db: world.db, makeStore: () => world.store, now: () => world.now });
// Hagen's phone, with the private page's alerts turned on: its own key pair and auth secret
const phone = createECDH("prime256v1");
phone.generateKeys();
const PHONE = { endpoint: "https://web.push.apple.com/hagen-phone", p256dh: phone.getPublicKey().toString("base64url"), auth: Buffer.from("0123456789abcdef").toString("base64url") };
/** Hagen's alerts at this moment, read from the rows as the hourly pass reads them: the titles that went to his phone. */
const seen = { clients: [], events: [] };
const founder = memoryFounderStore({ ...seen, devices: [PHONE] });
async function hagenHears() {
  seen.clients.splice(0, Infinity, ...world.db.store.clients.map((c) => ({ id: c.id, company_name: c.company_name })));
  seen.events.splice(0, Infinity, ...(world.db.store.funnel_events ?? []), ...world.caller.state.events.map((e, i) => ({ id: `c${i}`, ...e })));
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
  const { caller } = await (await admin(null, "?room=caller")).json();
  assert.equal(caller.lead.business, LEAD.business);
  assert.equal(caller.lead.city, LEAD.city);
  assert.equal(caller.lead.competitor, LEAD.competitor);
  assert.match(caller.lead.tel, /^tel:/);
  assert.ok(caller.lead.script.steps.length > 0, "with the script");
  assert.ok(JSON.stringify(caller.lead.script.voicemail).includes(`Hi ${LEAD.owner_first}, it's [your name] with Hubricon`), "filled in with this lead's name");
});

step(2, "Meet booked creates the invite, prepares the file link, and fills the demo with the lead's company and city", async () => {
  world.now = CALL;
  const res = await admin({ call: { lead: "00000000-0000-4000-8000-0000000000a1", outcome: "meet_booked", step: 8, okToText: true,
    meet: { at: MEET, email: `${LEAD.owner_first.toLowerCase()}@${LEAD.domain}` } } });
  assert.equal(res.status, 200);
  ({ booked } = await res.json());
  assert.match(booked.invite.ics, /DTSTART:20261130T200000Z/);
  assert.match(booked.invite.google, /hubricon\.com(%2F|\/)join(%2F|\/)/);
  assert.ok(booked.message.text.includes(joinLink({ id: booked.meet.id, meet_link: MEET_LINK })), "the way in, in the text Hagen sends");
  assert.ok(booked.message.text.includes(EXPORT_LINK.replace("https://", "")), "and the link the export is dropped on");
  assert.ok(booked.message.text.includes(booked.message.fileLink) && new URL(booked.message.fileLink).searchParams.get("meet"), "the Meet's own, so a file dropped on it fills this demo");
  assert.ok(!booked.message.fileLink.includes(booked.meet.id), "its id sealed, never shown");
  const { demo } = await (await admin(null, `?demo=${booked.meet.id}`)).json();
  assert.equal(demo.business, LEAD.business);
  assert.equal(demo.city, LEAD.city);
  const view = personalise(JSON.parse(readFileSync(new URL("../assets/demo-henderson.json", import.meta.url), "utf8")), demo);
  assert.ok(ownerPage(view, { room: "home", width: 1120, height: 770 }).includes(LEAD.business));
  assert.deepEqual(view.sample, { city: LEAD.city, business: LEAD.business });
  // the Meet happens: the discovery answers are kept, and the private page counts it demoed
  world.now = at(MEET);
  assert.equal((await admin({ demoDone: { meet: booked.meet.id, answers: [{ question: DISCOVERY[0].q, answer: "About 40" }] } })).status, 200);
  assert.deepEqual(await hagenHears(), ["A Meet was booked"]);
});

step(3, "a sample invoice export dropped on the Meet's file link is read within seconds, and its counts reach the Meet's demo", async () => {
  world.now = DROP;
  const started = performance.now();
  const m = foundModel(importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, { file: "invoices.csv" });
  const took = performance.now() - started;
  assert.ok(took < 5000, `read in ${Math.round(took)} ms`);
  assert.ok(m.accounts > 0 && m.kept.map.order_line === m.lines, "what was read, counted");
  assert.doesNotMatch(JSON.stringify(m), /\$|low|high|finds/, "no figure in dollars");
  // dropped on the Meet's own file link: the page's figures go onto that Meet, and its demo shows them as theirs
  const token = new URL(booked.message.fileLink).searchParams.get("meet");
  const res = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify(dropNotice(m, { meet: token })) }),
    { store: world.caller, now: () => world.now, ip: "192.0.2.30", meetOf: (t, now) => readMeetToken(meetSecret(ENV), t, { now }) });
  assert.equal(res.status, 200);
  const { demo } = await (await admin(null, `?demo=${booked.meet.id}`)).json();
  assert.deepEqual(demo.figures, m.kept, "the counts, never a row");
  assert.deepEqual(await hagenHears(), ["A file was dropped"]);
});

step(4, "owner setup completes, roots appear on the tree, and the first-run lists are ready to keep", async () => {
  // the yes: the plan bought on the call (Stripe Checkout in subscription mode charges the first month; the webhook
  // runs provisionSelfServe). Stripe charges every month after, on the same card
  world.now = CARD;
  const mail = fakeResend();
  const made = await provisionSelfServe({ db: world.db, env: ENV, now: CARD, welcome: true, fetchImpl: mail.fetchImpl,
    session: paidSession({ id: "cs_test_golden", customer: "cus_golden", subscription: "sub_golden", invoice: "in_golden_0",
      customer_details: { email: `${LEAD.owner_first.toLowerCase()}@${LEAD.domain}`, name: LEAD.owner_name },
      metadata: { hubricon_plan: "self_serve", hubricon_platform: "any" } }) });
  assert.equal(made.ok, true, JSON.stringify(made));
  clientId = made.clientId;
  const row = world.db.store.clients.find((c) => c.id === clientId);
  assert.equal(row.status, "active", "the first month paid: the plan is live");
  row.company_name = LEAD.business;   // the name Hagen types on the call
  for (const e of world.db.store.funnel_events) e.occurred_at ??= CARD.toISOString();   // the column's default, now()
  assert.deepEqual(await hagenHears(), ["A client signed"]);
  // setup on the call: the owner signs in and sends the sales file, the bank panel, the statement and the bills
  world.db.sessions["tok-owner"] = { id: world.db.store.client_users.find((u) => u.client_id === clientId).user_id };
  // Hubris's store for the client; its contact is the clients row, as the Supabase store reads it, with the day it paid
  world.store = memoryStore({ clients: { [clientId]: { contact: { email: row.contact_email, business: row.company_name, name: row.contact_name, started_at: row.retainer_started_at }, setup: {} } } });
  world.now = SETUP;
  let r = await (await owner("POST", { file: { name: "invoices.csv", text: files[`${PREFIX}invoice-lines.csv`] } })).json();
  assert.equal(r.view.state, "setup");
  r = await (await owner("POST", { bank: { tools: "Ledgerline\nFresho" } })).json();
  r = await (await owner("POST", { file: { name: "statement.csv", text: files[`${PREFIX}bank-statement.csv`] } })).json();
  r = await (await owner("POST", { file: { name: "bills.csv", text: files[`${PREFIX}supplier-bills.csv`] } })).json();
  assert.equal(r.view.setup.current, null, "every panel finished");
  r = await (await owner("POST", { open: true })).json();
  assert.notEqual(r.view.state, "setup");
  const roots = r.view.tree.roots.map((x) => x.key);
  for (const k of ["invoices", "bank"]) assert.ok(roots.includes(k), `the ${k} root`);
  assert.ok(r.view.tree.accounts.length > 0, "the accounts on the tree");
  // the first-run finds: lists ready to keep, built from the owner's own files. Nothing is sent or charged for
  // (Hagen, 2026-12-19: "Only what owners name or keep")
  const ready = r.view.yours.proposed;
  assert.deepEqual(ready.map((p) => p.key), ["p:price", "p:supplier", "p:pay"], "found in the files: prices behind cost, suppliers that went up, slow payers");
});

step(5, "the owner keeps two lists; they show on Today and in Built, and Hubris sends nothing", async () => {
  const s = world.store;
  for (const key of ["p:price", "p:supplier"]) {
    const res = await owner("POST", { own: { do: "keep", key } });
    assert.equal(res.status, 200, key);
  }
  world.now = new Date(SETUP.getTime() + 3600000);
  const run = await runAgent({ store: s, clientId, trigger: "catch_up", now: world.now });
  assert.deepEqual(Object.keys(run).sort(), ["clientId", "finds", "trigger"], "it reads and finds; it seals, grades and counts nothing");
  assert.ok(!s.outbox.some((e) => e.type === "send"), "nothing goes to a customer");
  const { view } = await (await owner("GET")).json();
  assert.equal(view.yours.lists.length, 2, "both kept lists are in Built");
  assert.equal(view.verdict, undefined, "no Record, no verdict");
  assert.equal(view.month, undefined, "no month counted");
  const home = ownerPage(view, { room: "home", width: 1120 });
  for (const gone of ["data-month", "data-record", "tp-acorn", "brought in this month"]) assert.ok(!home.includes(gone), gone);
});

step(6, "Stripe charges the second month on the same card, and the webhook mirrors it", async () => {
  const client = world.db.store.clients.find((c) => c.id === clientId);
  // what Stripe sends when the subscription renews: its invoice for the fee, paid; the webhook mirrors it
  const paidAt = Math.floor((CARD.getTime() + 30 * DAY) / 1000);
  const mail = fakeResend();
  await handleStripeEvent({ id: "evt_golden_paid", type: "invoice.paid", data: { object: {
    id: "in_golden_1", object: "invoice", customer: client.stripe_customer_id, status: "paid", amount_due: 250000, amount_paid: 250000, currency: "usd",
    created: paidAt, status_transitions: { finalized_at: paidAt, paid_at: paidAt }, billing_reason: "subscription_cycle",
    parent: { type: "subscription_details", subscription_details: { subscription: "sub_golden", metadata: { hubricon_client_id: clientId, hubricon_plan: "self_serve" } } },
    lines: { data: [{ period: { start: paidAt, end: paidAt + 30 * DAY / 1000 } }] } } } }, { db: world.db, stripe: null, env: ENV, fetchImpl: mail.fetchImpl });
  const inv = world.db.store.invoices.find((i) => i.stripe_invoice_id === "in_golden_1");
  assert.equal(inv.status, "paid");
  assert.equal(inv.amount_paid, 2500);
  assert.equal(inv.client_id, clientId);
  assert.equal(client.status, "active");
});

step(7, "the private page shows all of it, and Hagen receives the push notifications", async () => {
  world.now = LATER;
  const events = [...(world.db.store.funnel_events ?? []), ...world.caller.state.events.map((e, i) => ({ id: `c${i}`, ...e }))];
  const v = adminView({ clients: world.db.store.clients.map((c) => ({ ...c, created_at: CARD.toISOString() })),
    invoices: world.db.store.invoices, events, log: world.store.logs }, { now: LATER });
  const client = v.clients.find((x) => x.id === clientId);
  assert.equal(client.stage, "paying", "paid at signing, and paying");
  assert.equal(v.pipeline.find((p) => p.key === "paying").count, 1);
  // every alert reached Hagen's phone in its moment, each once
  const heard = [...founder.claimed.values()].map((c) => c.title);
  assert.deepEqual(heard, ["A Meet was booked", "A file was dropped", "A client signed"]);
  assert.equal(new Set(heard).size, heard.length);
});
