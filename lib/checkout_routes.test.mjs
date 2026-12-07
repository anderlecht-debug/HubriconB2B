// The three routes of the card offer, every answer, on fakes
// (lib/checkout_fakes.mjs): no Stripe, no database, no email leaves.
import test from "node:test";
import assert from "node:assert/strict";
import { SlidingWindow } from "./ratelimit.js";
import { handleCheckout, handleCheckoutSession, handleBilling, CANCEL_MONEY_BACK } from "./checkout_routes.js";
import { CHECKOUT_ENV, NOT_SWITCHED_ON, billingKey, uploadToken } from "./checkout.js";
import { ENV, fakeDb, fakeStripe, paidSession } from "./checkout_fakes.mjs";
import { readSitting } from "./sitting.js";
import { provisionSelfServe } from "./provision.js";

const SITE = "https://www.hubricon.com";
const open = () => new SlidingWindow({ limit: 1000, windowMs: 60_000 });
const post = (path, body, headers = {}) => new Request(`${SITE}${path}`, {
  method: "POST",
  headers: typeof body === "string" ? { "content-type": "application/x-www-form-urlencoded", ...headers } : { "content-type": "application/json", ...headers },
  body: typeof body === "string" ? body : JSON.stringify(body),
});
const get = (path) => new Request(`${SITE}${path}`);
const pay = (request, over = {}) => {
  const stripe = over.stripe ?? fakeStripe();
  return handleCheckout(request, { env: ENV, makeStripe: () => stripe, limiter: open(), ...over }).then((res) => ({ res, stripe }));
};

// ---------------------------------------------------------- POST /api/checkout
test("the button, pressed by the page, answers the card page's address and the session id", async () => {
  const { res, stripe } = await pay(post("/api/checkout", { platform: "amazon" }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(await res.json(), { url: "https://checkout.stripe.test/c/pay/cs_test_abc12345", session_id: "cs_test_abc12345" });
  const [, params] = stripe.calls[0];
  assert.equal(params.mode, "payment", "the first month is charged and the card saved; no subscription is made at checkout");
  assert.equal(params.metadata.hubricon_platform, "amazon");
  assert.equal(params.success_url, `${SITE}/start?session_id={CHECKOUT_SESSION_ID}`);
  assert.equal(params.cancel_url, `${SITE}/start?cancelled=1`);
});

test("the button, pressed as a plain form, sends the browser to the card page", async () => {
  const { res, stripe } = await pay(post("/api/checkout", ""));
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "https://checkout.stripe.test/c/pay/cs_test_abc12345");
  assert.equal(stripe.calls[0][1].metadata.hubricon_platform, "shopify");

  const form = await pay(post("/api/checkout", "platform=amazon&from=%2Fstart"));
  assert.equal(form.res.status, 303);
  assert.equal(form.stripe.calls[0][1].metadata.hubricon_platform, "amazon");
});

test("an owner-operator's or a distributor's route rides on the session, with the platform it makes", async () => {
  for (const route of ["bank", "prices", "tree"]) {
    const { res, stripe } = await pay(post("/api/checkout", { platform: route, from: "/start" }));
    assert.equal(res.status, 200, route);
    const [, params] = stripe.calls[0];
    assert.equal(params.metadata.hubricon_route, route);
    assert.equal(params.metadata.hubricon_platform, "any");
    assert.deepEqual(params.payment_intent_data.metadata, { ...params.metadata, hubricon_charge: "first_month" });
  }
});

test("a platform that is none of the five routes is refused before Stripe is asked", async () => {
  const { res, stripe } = await pay(post("/api/checkout", { platform: "etsy" }));
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, "bad_platform");
  assert.match(body.message, /Nothing was charged/);
  assert.equal(stripe.calls.length, 0);
});

test("with any part of the chain missing the button says so and takes no card", async () => {
  for (const missing of CHECKOUT_ENV) {
    const env = { ...ENV, [missing]: "" };
    const { res, stripe } = await pay(post("/api/checkout", {}), { env });
    assert.equal(res.status, 503, missing);
    const body = await res.json();
    assert.deepEqual(body, { error: "not_configured", message: NOT_SWITCHED_ON });
    assert.equal(stripe.calls.length, 0);
    // The name of what is missing is for the log, never for the buyer.
    assert.ok(!JSON.stringify(body).includes(missing));
  }
  const form = await pay(post("/api/checkout", ""), { env: {} });
  assert.equal(form.res.status, 503);
  assert.match(form.res.headers.get("content-type"), /text\/html/);
  const html = await form.res.text();
  assert.ok(html.includes(NOT_SWITCHED_ON));
  assert.ok(html.includes('href="/start"'));
  assert.ok(!html.includes("STRIPE"));
});

test("when Stripe refuses, the answer is a 502 that says nothing was charged and leaks nothing", async () => {
  const stripe = fakeStripe({ fail: { "checkout.create": "No such price: price_secret123" } });
  const { res } = await pay(post("/api/checkout", {}), { stripe });
  assert.equal(res.status, 502);
  const body = await res.json();
  assert.equal(body.error, "stripe_error");
  assert.match(body.message, /Nothing was charged/);
  assert.ok(!JSON.stringify(body).includes("price_secret123"));
});

test("an oversized or broken body is refused, and a script is slowed down", async () => {
  const big = await pay(post("/api/checkout", { platform: "x".repeat(5000) }));
  assert.equal(big.res.status, 413);
  assert.equal(big.stripe.calls.length, 0);

  const broken = await pay(new Request(`${SITE}/api/checkout`, { method: "POST", headers: { "content-type": "application/json" }, body: "{not json" }));
  assert.equal(broken.res.status, 400);
  assert.equal((await broken.res.json()).error, "bad_request");

  const limiter = new SlidingWindow({ limit: 2, windowMs: 60_000 });
  const stripe = fakeStripe();
  const hit = () => handleCheckout(post("/api/checkout", {}, { "x-forwarded-for": "203.0.113.9" }), { env: ENV, makeStripe: () => stripe, limiter });
  assert.equal((await hit()).status, 200);
  assert.equal((await hit()).status, 200);
  const third = await hit();
  assert.equal(third.status, 429);
  assert.ok(Number(third.headers.get("retry-after")) >= 1);
  assert.equal(stripe.calls.length, 2);
});

// -------------------------------------------------- GET /api/checkout-session
const ID = "cs_test_a1b2c3d4e5f6";
const ask = (id, { session, db = fakeDb(), env = ENV, stripe } = {}) => {
  const s = stripe ?? fakeStripe({ sessions: session ? { [session.id]: session } : {} });
  return handleCheckoutSession(get(`/api/checkout-session?session_id=${id}`), {
    env, makeStripe: () => s, makeDb: () => db, limiter: open(),
  }).then(async (res) => ({ res, body: await res.json(), db, stripe: s }));
};

test("a session that paid answers paid, with the email, the upload link and charged: true", async () => {
  const { res, body, db, stripe } = await ask(ID, { session: paidSession() });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const token = uploadToken(ENV.CHECKOUT_TOKEN_SECRET, ID);
  const [client] = db.store.clients;
  // Every field /start reads keeps its name; `charged` and `waiting` were added (the deadline went with the 14-day rule).
  assert.deepEqual(body, {
    status: "paid",
    email: "owner@brand.com",
    upload_url: `${SITE}/intake?t=${token}`,
    upload_token: token,
    platform: "shopify",
    route: "shopify",
    cancel_url: `${SITE}/api/billing?c=${client.id}&k=${billingKey(ENV.CHECKOUT_TOKEN_SECRET, client.id)}`,
    charged: true,
    waiting: true,
  });
  assert.equal(client.plan, "self_serve");
  assert.equal(client.status, "pending", "not on monthly billing yet");
  assert.equal(db.store.intake_tokens.length, 1);
  // The page setting a client up never sends the email: that is the webhook's.
  assert.equal((db.store.client_emails ?? []).length, 0);
  // Coming back to the page never charges anything.
  assert.deepEqual(stripe.calls.map(([name]) => name), ["checkout.retrieve"]);
});

test("an owner-operator's paid answer says platform any and the route, and files the client as any", async () => {
  const session = paidSession({ metadata: { hubricon_plan: "self_serve", hubricon_route: "bank", hubricon_platform: "any" } });
  const { body, db } = await ask(ID, { session });
  assert.equal(body.status, "paid");
  assert.equal(body.platform, "any");
  assert.equal(body.route, "bank");
  assert.equal(db.store.clients[0].platform, "any");
});

// ---- whose links: the upload link and the cancel link go to the card page that made the business ----
const NOW = new Date("2026-12-04T15:00:00Z");
// Stripe's webhook, landing before the page asks: the same step the page takes, with the welcome email
const hooked = (session, db) => provisionSelfServe({ db, session, env: ENV, now: NOW, welcome: true, fetchImpl: async () => new Response(JSON.stringify({ id: "em_1" }), { status: 200 }) });
const LINKS = ["upload_url", "upload_token", "cancel_url"];
// one ask, with the answer's text as it went out, to look through all of it
const askRaw = async (session, db) => {
  const s = fakeStripe({ sessions: { [session.id]: session } });
  const res = await handleCheckoutSession(get(`/api/checkout-session?session_id=${session.id}`), { env: ENV, makeStripe: () => s, makeDb: () => db, limiter: open() });
  const text = await res.text();
  return { res: { status: res.status, text }, body: JSON.parse(text) };
};

test("the card page that made the business gets its upload and cancel links, whoever got there first", async () => {
  const session = paidSession();
  // the page first
  const first = await ask(session.id, { session });
  for (const k of LINKS) assert.ok(first.body[k], k);
  // asked again (a reload): the same links
  const again = await ask(session.id, { session, db: first.db });
  assert.deepEqual(LINKS.map((k) => again.body[k]), LINKS.map((k) => first.body[k]));
  // Stripe's own message first: the page's ask finds the business made, and its note says by this card page
  const db = fakeDb();
  await hooked(session, db);
  const after = await ask(session.id, { session, db });
  assert.equal(after.body.status, "paid");
  assert.equal(after.body.upload_token, uploadToken(ENV.CHECKOUT_TOKEN_SECRET, session.id));
  assert.equal(new URL(after.body.cancel_url).searchParams.get("k"), billingKey(ENV.CHECKOUT_TOKEN_SECRET, db.store.clients[0].id));
});

test("an email typed at checkout is not its owner: a row that was there before hands this page no link of its own", async () => {
  // Anyone can type any address on Stripe's page. When that address already has a business here, the answer says the
  // card is saved and nothing else about that business: not the link that cancels its plan, not one that uploads into it.
  const rows = {
    "a second card for a client still waiting": { id: "c-wait", contact_email: "owner@brand.com", status: "pending", plan: "self_serve", stripe_customer_id: "cus_theirs" },
    "a second card for a live client": { id: "c-live", contact_email: "owner@brand.com", status: "active", plan: "self_serve", stripe_customer_id: "cus_theirs", stripe_subscription_id: "sub_theirs" },
    "a client who left": { id: "c-left", contact_email: "owner@brand.com", status: "churned", plan: "self_serve", stripe_customer_id: null },
    "an earlier prospect": { id: "c-old", contact_email: "owner@brand.com", status: "declined", plan: "managed" },
  };
  for (const [what, row] of Object.entries(rows)) {
    const session = paidSession({ customer: "cus_typed_the_email" });
    const db = fakeDb({ clients: [row] });
    for (const nth of ["first", "second", "third"]) {
      const { res, body } = await askRaw(session, db);
      assert.equal(body.status, "paid", `${what}, ${nth} ask`);
      for (const k of LINKS) assert.ok(!(k in body), `${what}: no ${k} on the ${nth} ask`);
      // nor anywhere else in the answer
      assert.ok(!res.text.includes(billingKey(ENV.CHECKOUT_TOKEN_SECRET, row.id)), `${what}: the cancel key`);
      assert.ok(!res.text.includes(uploadToken(ENV.CHECKOUT_TOKEN_SECRET, session.id)), `${what}: the upload token`);
      assert.ok(!res.text.includes("/intake?t=") && !res.text.includes("/api/billing"), what);
    }
    assert.equal(db.store.clients.length, 1, what);
    // and with no link to cancel with, the row a duplicate found is as it was
    if (/second card/.test(what)) {
      assert.equal(db.store.clients[0].status, row.status, what);
      assert.equal(db.store.clients[0].stripe_customer_id, "cus_theirs", what);
    }
  }
  // Stripe's message first, on a row that was there before: the page's one ask finds `same`, and still gets none
  const session = paidSession({ customer: "cus_typed_the_email" });
  const db = fakeDb({ clients: [rows["a client who left"]] });
  assert.equal((await hooked(session, db)).outcome, "convert");
  const { body } = await askRaw(session, db);
  assert.equal(body.status, "paid");
  for (const k of LINKS) assert.ok(!(k in body), k);
});

// ---- the setup sitting (lib/sitting.js): from the card straight into setup, on the Meet ----
const openedAt = (minutesAgo) => Math.floor((NOW.getTime() - minutesAgo * 60000) / 1000);
const TREE = { hubricon_plan: "self_serve", hubricon_route: "tree", hubricon_platform: "any" };
const askSit = (session, { db = fakeDb(), sit = "&sit=1" } = {}) => {
  const s = fakeStripe({ sessions: { [session.id]: session } });
  return handleCheckoutSession(get(`/api/checkout-session?session_id=${session.id}${sit}`), {
    env: ENV, makeStripe: () => s, makeDb: () => db, limiter: open(), now: () => NOW,
  }).then(async (res) => ({ res, body: await res.json(), db }));
};

test("a distributor's card-saved page, asking for it, gets a sitting for the business that card page made", async () => {
  const session = paidSession({ metadata: TREE, created: openedAt(6) });
  const { body, db } = await askSit(session);
  assert.equal(body.status, "paid");
  assert.equal(body.route, "tree");
  const sat = readSitting(ENV.CHECKOUT_TOKEN_SECRET, body.sitting, { now: NOW });
  assert.equal(sat.clientId, db.store.clients[0].id, "it names the client, and nobody's email");
  assert.equal(sat.until, session.created * 1000 + 2 * 3600 * 1000, "two hours from the moment the card page was opened");
  // asked again (a reload, or after the webhook): the same business, the same moment it ends
  const again = await askSit(session, { db });
  assert.equal(db.store.clients.length, 1);
  assert.deepEqual(readSitting(ENV.CHECKOUT_TOKEN_SECRET, again.body.sitting, { now: NOW }), sat);
  // and it is given only when asked for: every other caller's answer is as it was
  const plain = await askSit(session, { db, sit: "" });
  assert.equal(plain.body.status, "paid");
  assert.ok(!("sitting" in plain.body));
});

test("no sitting once two hours have passed, for another route, or for a business that was there before", async () => {
  // the card page was opened more than two hours ago
  const late = await askSit(paidSession({ metadata: TREE, created: openedAt(121) }));
  assert.equal(late.body.status, "paid");
  assert.ok(!("sitting" in late.body));
  // a session that carries no time
  assert.ok(!("sitting" in (await askSit(paidSession({ metadata: TREE }))).body));
  // a bank statement's or a store's card page: their files go to the upload page, never the app's setup
  for (const metadata of [{ hubricon_plan: "self_serve", hubricon_route: "bank", hubricon_platform: "any" }, { hubricon_plan: "self_serve", hubricon_platform: "shopify" }]) {
    assert.ok(!("sitting" in (await askSit(paidSession({ metadata, created: openedAt(1) }))).body), metadata.hubricon_route ?? "shopify");
  }
  // an email that already has a row (an earlier prospect, converted): its owner signs in by email
  const converted = await askSit(paidSession({ metadata: TREE, created: openedAt(1) }),
    { db: fakeDb({ clients: [{ id: "c-old", contact_email: "owner@brand.com", status: "declined", plan: "managed" }] }) });
  assert.equal(converted.body.status, "paid");
  assert.ok(!("sitting" in converted.body));
  // a second card for a business that already saved one
  const dup = await askSit(paidSession({ metadata: TREE, created: openedAt(1), customer: "cus_second" }),
    { db: fakeDb({ clients: [{ id: "c-1", contact_email: "owner@brand.com", status: "pending", plan: "self_serve", stripe_customer_id: "cus_first" }] }) });
  assert.equal(dup.body.status, "paid");
  assert.ok(!("sitting" in dup.body));
  // a session from before go-live billing, charged at checkout
  const charged = await askSit(paidSession({ metadata: TREE, created: openedAt(1), mode: "subscription", payment_status: "paid", subscription: "sub_1" }));
  assert.ok(!("sitting" in charged.body));
});

test("a business that was there before never gets a sitting, however often or in whatever order it is asked", async () => {
  // the card page's email belongs to a row that was there before; this session's card is saved onto it (`convert`),
  // and from then on the same session reads as that row's own (`same`). Asked again, and again: still none.
  for (const old of [
    { id: "c-old", contact_email: "owner@brand.com", status: "declined", plan: "managed" },
    { id: "c-left", contact_email: "owner@brand.com", status: "churned", plan: "self_serve", stripe_customer_id: null },
  ]) {
    const session = paidSession({ metadata: TREE, created: openedAt(1) });
    const db = fakeDb({ clients: [old] });
    for (const nth of ["first", "second", "third"]) {
      const { body } = await askSit(session, { db });
      assert.equal(body.status, "paid", `${old.id}, ${nth} ask`);
      assert.ok(!("sitting" in body), `${old.id}: no sitting on the ${nth} ask`);
    }
    assert.equal(db.store.clients.length, 1);
    assert.equal(db.store.clients[0].id, old.id);
    assert.equal(db.store.funnel_events.find((e) => e.kind === "self_serve_paid").payload.outcome, "convert");
  }
  // the webhook converts the row before the page has asked once: the page's one ask finds `same`, and gets none
  const session = paidSession({ metadata: TREE, created: openedAt(1) });
  const db = fakeDb({ clients: [{ id: "c-old", contact_email: "owner@brand.com", status: "declined", plan: "managed" }] });
  assert.equal((await hooked(session, db)).outcome, "convert");
  const { body } = await askSit(session, { db });
  assert.equal(body.status, "paid");
  assert.ok(!("sitting" in body));
});

test("the webhook making the business first costs the page nothing: its note says this card page made it", async () => {
  const session = paidSession({ metadata: TREE, created: openedAt(1) });
  const db = fakeDb();
  const made = await hooked(session, db);
  assert.equal(made.outcome, "create");
  assert.equal(made.madeHere, true);
  assert.equal(db.store.funnel_events.find((e) => e.kind === "self_serve_paid").payload.outcome, "create");
  const { body } = await askSit(session, { db });
  assert.equal(readSitting(ENV.CHECKOUT_TOKEN_SECRET, body.sitting, { now: NOW }).clientId, db.store.clients[0].id);
});

test("`same` alone is never enough: without the note that this card page made the business, no sitting", async () => {
  const session = paidSession({ metadata: TREE, created: openedAt(1) });
  // the note could not be written when the business was made
  const unlogged = fakeDb();
  unlogged.fail["funnel_events.insert"] = "the log is down";
  const first = await askSit(session, { db: unlogged });
  assert.ok(first.body.sitting, "the call that made the business knows it did");
  const again = await askSit(session, { db: unlogged });
  assert.equal(again.body.status, "paid");
  assert.ok(!("sitting" in again.body), "asked again with no note to go by: the emailed sign-in, never a guess");
  // a note from before notes said what happened, a note that says another business, a note that could not be read
  for (const [what, spoil] of [
    ["an older note", (db) => { delete db.store.funnel_events.find((e) => e.kind === "self_serve_paid").payload.outcome; }],
    ["another business's note", (db) => { db.store.funnel_events.find((e) => e.kind === "self_serve_paid").client_id = "c-someone-else"; }],
    ["an unreadable log", (db) => { db.fail["funnel_events.select"] = "the log is down"; }],
  ]) {
    const db = fakeDb();
    assert.ok((await askSit(session, { db })).body.sitting, what);
    spoil(db);
    const { body } = await askSit(session, { db });
    assert.equal(body.status, "paid", what);
    assert.ok(!("sitting" in body), what);
  }
  // open, expired and still-completing sessions carry nothing at all
  for (const over of [{ status: "open" }, { status: "expired" }]) {
    const { body } = await askSit(paidSession({ metadata: TREE, created: openedAt(1), ...over }));
    assert.deepEqual(body, { status: over.status });
  }
});

test("a session from before go-live billing, charged at checkout, still answers paid, with charged: true", async () => {
  const { body } = await ask(ID, { session: paidSession({ payment_status: "paid" }) });
  assert.equal(body.status, "paid");
  assert.equal(body.charged, true);
});

test("asking again, or after the webhook, answers the same link and makes nothing twice", async () => {
  const db = fakeDb();
  const first = await ask(ID, { session: paidSession(), db });
  const second = await ask(ID, { session: paidSession(), db });
  assert.deepEqual(second.body, first.body);
  assert.equal(db.store.clients.length, 1);
  assert.equal(db.store.intake_tokens.length, 1);
});

test("open, expired and still-completing sessions say so, and never carry an email or a link", async () => {
  const cases = [
    [paidSession({ status: "open", payment_status: "unpaid" }), "open"],
    [paidSession({ status: "expired", payment_status: "unpaid" }), "expired"],
    [paidSession({ status: "complete", payment_status: "unpaid" }), "processing"],
  ];
  for (const [session, status] of cases) {
    const { res, body, db } = await ask(ID, { session });
    assert.equal(res.status, 200);
    assert.deepEqual(body, { status });
    assert.equal((db.store.clients ?? []).length, 0);
  }
});

test("a paid session whose setup cannot finish says processing, never paid", async () => {
  const down = fakeDb();
  down.fail["clients.insert"] = "database is down";
  const a = await ask(ID, { session: paidSession(), db: down });
  assert.deepEqual(a.body, { status: "processing" });

  const noEmail = await ask(ID, { session: paidSession({ customer_details: {} }) });
  assert.deepEqual(noEmail.body, { status: "processing" });

  // A live client on another plan paid by card: a person settles it.
  const taken = fakeDb({ clients: [{ id: "11111111-1111-4111-8111-111111111111", contact_email: "owner@brand.com", plan: "retainer", status: "active" }] });
  const c = await ask(ID, { session: paidSession(), db: taken });
  assert.deepEqual(c.body, { status: "processing" });
  assert.equal(taken.store.clients[0].plan, "retainer");
});

test("an unknown or malformed session id, or a Checkout that is not this offer's, is a 404", async () => {
  for (const id of ["", "nope", "cs_test_short", "cs_test_a1b2c3d4e5f6%27%20or%201=1", "../etc/passwd"]) {
    const { res, body, stripe } = await ask(id);
    assert.equal(res.status, 404, id);
    assert.deepEqual(body, { error: "not_found" });
    assert.equal(stripe.calls.length, 0);
  }
  const unknown = await ask("cs_test_zzzzzzzz9999");
  assert.equal(unknown.res.status, 404);
  assert.deepEqual(unknown.body, { error: "not_found" });

  const other = paidSession({ metadata: {} });
  const notOurs = await ask(ID, { session: other });
  assert.equal(notOurs.res.status, 404);
  assert.equal((notOurs.db.store.clients ?? []).length, 0);
});

test("when the status cannot be checked the answer tells the buyer not to pay again", async () => {
  const noKey = await ask(ID, { session: paidSession(), env: { ...ENV, STRIPE_SECRET_KEY: "" } });
  assert.equal(noKey.res.status, 503);
  assert.match(noKey.body.message, /Do not pay again/);

  const noSecret = await ask(ID, { session: paidSession(), env: { ...ENV, CHECKOUT_TOKEN_SECRET: "" } });
  assert.equal(noSecret.res.status, 503);
  assert.equal(noSecret.body.error, "not_configured");
  assert.ok(!("email" in noSecret.body));

  const stripe = fakeStripe({ fail: { "checkout.retrieve": "Stripe is unreachable" } });
  const down = await ask(ID, { stripe });
  assert.equal(down.res.status, 502);
  assert.match(down.body.message, /Do not pay again/);
  assert.ok(!JSON.stringify(down.body).includes("unreachable"));
});

// ------------------------------------------------------------ /api/billing
const CLIENT = "22222222-2222-4222-8222-222222222222";
const KEY = billingKey(ENV.CHECKOUT_TOKEN_SECRET, CLIENT);
const card = (over = {}) => ({
  id: CLIENT, contact_email: "owner@brand.com", plan: "self_serve", status: "active",
  stripe_customer_id: "cus_new1", stripe_subscription_id: "sub_new1", ...over,
});
const bill = (request, { db = fakeDb({ clients: [card()] }), stripe = fakeStripe(), env = ENV } = {}) =>
  handleBilling(request, { env, makeStripe: () => stripe, makeDb: () => db, limiter: open() })
    .then((res) => ({ res, db, stripe }));

test("after go-live the cancel link opens Stripe's own page on cancelling this subscription, and changes nothing itself", async () => {
  const { res, stripe } = await bill(get(`/api/billing?c=${CLIENT}&k=${KEY}`));
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "https://billing.stripe.test/p/session/bps_test_1");
  assert.deepEqual(stripe.calls, [["subscriptions.retrieve", "sub_new1"], ["portal.create", {
    customer: "cus_new1",
    return_url: `${SITE}/app#wiring`,
    flow_data: { type: "subscription_cancel", subscription_cancel: { subscription: "sub_new1" } },
  }]]);
});

test("if Stripe refuses the deep link the plain portal opens; if it refuses both, our own one button", async () => {
  const flow = await bill(get(`/api/billing?c=${CLIENT}&k=${KEY}`), { stripe: fakeStripe({ fail: { "portal.flow": "flow not allowed" } }) });
  assert.equal(flow.res.status, 303);
  assert.equal(flow.stripe.calls.length, 3);
  assert.equal(flow.stripe.calls[2][1].flow_data, undefined);

  const none = await bill(get(`/api/billing?c=${CLIENT}&k=${KEY}`), { stripe: fakeStripe({ fail: { "portal.create": "No configuration provided" } }) });
  assert.equal(none.res.status, 200);
  const html = await none.res.text();
  assert.ok(html.includes('<form method="post" action="/api/billing">'));
  assert.ok(html.includes(`name="c" value="${CLIENT}"`));
  assert.ok(html.includes(`name="k" value="${KEY}"`));
  assert.ok(html.includes("Cancel my subscription"));
  assert.ok(html.includes("stops the next $1,000 charge"));
  assert.ok(!/refund/i.test(html));
  assert.ok(!html.includes("No configuration provided"));
  // A GET never cancels: a mail scanner following the link changes nothing.
  assert.ok(!none.stripe.calls.some(([name]) => name === "subscriptions.update"));
});

test("after go-live, pressing the button ends the subscription with the paid month, and says the date", async () => {
  const { res, stripe, db } = await bill(post("/api/billing", `c=${CLIENT}&k=${encodeURIComponent(KEY)}&action=cancel`));
  assert.equal(res.status, 200);
  assert.deepEqual(stripe.calls, [
    ["subscriptions.retrieve", "sub_new1"],
    ["subscriptions.update", "sub_new1", { cancel_at_period_end: true }],
  ]);
  const html = await res.text();
  assert.ok(html.includes("Your subscription is cancelled"));
  assert.ok(html.includes("No further charge will be made."));
  assert.ok(html.includes("runs until 1 December 2026"));
  assert.ok(!/refund/i.test(html));
  assert.equal(db.store.funnel_events.length, 1);
  assert.equal(db.store.funnel_events[0].kind, "self_serve_cancel_requested");
  // The row is left as it is: Stripe's subscription.deleted ends it when the month does.
  assert.equal(db.store.clients[0].status, "active");

  const asJson = await bill(post("/api/billing", { c: CLIENT, k: KEY, action: "cancel" }));
  assert.equal(asJson.res.status, 200);
  assert.deepEqual(await asJson.res.json(), { ok: true, cancel_at_period_end: true, ends_at: "2026-12-01T00:00:00.000Z" });
});

// Before go-live, in setup mode: the card is saved, no subscription exists, nothing charged.
const waiting = () => fakeDb({ clients: [card({ status: "pending", stripe_subscription_id: null })] });

test("before go-live the cancel link opens our own page and asks Stripe nothing", async () => {
  const { res, stripe } = await bill(get(`/api/billing?c=${CLIENT}&k=${KEY}`), { db: waiting() });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes("Cancel now and nothing more is charged. If less than $1,000 has been proven on your own numbers, your $1,000 comes back in full."));
  assert.ok(html.includes("Cancel my subscription"));
  assert.ok(!html.includes("month already paid"), "no monthly billing has started");
  // A GET changes nothing, and there is no subscription for a portal to open on.
  assert.deepEqual(stripe.calls, []);
});

test("before go-live, pressing the button marks the client cancelled, removes the card, and nothing more is charged", async () => {
  const { res, stripe, db } = await bill(post("/api/billing", `c=${CLIENT}&k=${encodeURIComponent(KEY)}&action=cancel`),
    { db: waiting() });
  assert.equal(res.status, 200);
  assert.deepEqual(stripe.calls, [
    ["paymentMethods.list", { customer: "cus_new1", type: "card", limit: 100 }],
    ["paymentMethods.detach", "pm_new1"],
  ]);
  assert.deepEqual(stripe.cards, [], "the saved card is gone");
  assert.ok(!stripe.calls.some(([name]) => name.startsWith("subscriptions.")), "there is no subscription to touch");
  assert.equal(db.store.clients[0].status, "churned", "go-live charges only a client still waiting");
  const html = await res.text();
  assert.ok(html.includes("Your subscription is cancelled"));
  assert.ok(html.includes("Nothing more is charged to your card."));
  // the first month is settled by the engine's next pass under the money-back promise, and the page says how
  assert.ok(html.includes(CANCEL_MONEY_BACK));
  assert.equal(CANCEL_MONEY_BACK, "If less than $1,000 was proven on your own numbers, your $1,000 is refunded in full within a day, and an email confirms it.");
  assert.ok(html.includes("Your saved card is removed."));
  assert.ok(!/month already paid|runs until/i.test(html));
  const kinds = db.store.funnel_events.map((e) => e.kind);
  assert.deepEqual(kinds, ["self_serve_cancel_requested", "self_serve_cancelled_before_golive"]);
  assert.equal(db.store.funnel_events[0].payload.before_golive, true);
  assert.equal(db.store.funnel_events[1].payload.cards_removed, 1);

  // Pressed again: already cancelled, nothing more is done.
  const again = await bill(post("/api/billing", { c: CLIENT, k: KEY, action: "cancel" }), { db });
  assert.deepEqual(await again.res.json(), { ok: true, cancel_at_period_end: false, ends_at: null, money_back: true });
  assert.deepEqual(again.stripe.calls, []);
  const page = await bill(get(`/api/billing?c=${CLIENT}&k=${KEY}`), { db });
  assert.ok((await page.res.text()).includes("Nothing more is charged to your card."));

  const asJson = await bill(post("/api/billing", { c: CLIENT, k: KEY, action: "cancel" }), { db: waiting() });
  const body = await asJson.res.json();
  assert.deepEqual({ ...body, ends_at: typeof body.ends_at },
    { ok: true, cancel_at_period_end: false, ends_at: "string", money_back: true, card_removed: true });
});

test("before go-live, a card that will not detach still leaves the client cancelled, and the page does not say it was removed", async () => {
  const stripe = fakeStripe({ fail: { "paymentMethods.detach": "Stripe is down" } });
  const { res, db } = await bill(post("/api/billing", `c=${CLIENT}&k=${encodeURIComponent(KEY)}&action=cancel`), { db: waiting(), stripe });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes("Nothing more is charged to your card."));
  assert.ok(!html.includes("Your saved card is removed."));
  assert.equal(db.store.clients[0].status, "churned");
  assert.equal(db.store.funnel_events[1].payload.detach_error, "Stripe is down");

  // A row that cannot be written: nothing changed, and Stripe is not touched.
  const down = waiting();
  down.fail["clients.update"] = "database is down";
  const refused = await bill(post("/api/billing", `c=${CLIENT}&k=${encodeURIComponent(KEY)}&action=cancel`), { db: down });
  assert.equal(refused.res.status, 502);
  assert.ok((await refused.res.text()).includes("Nothing changed."));
  assert.deepEqual(refused.stripe.calls, []);
});

test("a subscription still in a trial (a checkout from before setup mode) is cancelled at once, nothing charged", async () => {
  const db = fakeDb({ clients: [card({ status: "pending" })] });
  const stripe = fakeStripe({ subs: { sub_new1: { status: "trialing", trial_end: 1859155200 } } });
  const { res } = await bill(post("/api/billing", `c=${CLIENT}&k=${encodeURIComponent(KEY)}&action=cancel`), { db, stripe });
  assert.equal(res.status, 200);
  assert.deepEqual(stripe.calls, [["subscriptions.retrieve", "sub_new1"], ["subscriptions.cancel", "sub_new1", undefined]]);
  assert.ok((await res.text()).includes("Your card was not charged, and it will not be."));
});

test("after go-live, when Stripe cannot say where the subscription stands, the cancel changes nothing", async () => {
  const stripe = fakeStripe({ fail: { "subscriptions.retrieve": "Stripe is down" } });
  const { res } = await bill(post("/api/billing", `c=${CLIENT}&k=${encodeURIComponent(KEY)}&action=cancel`), { stripe });
  assert.equal(res.status, 502);
  const html = await res.text();
  assert.ok(html.includes("Nothing changed."));
  assert.ok(!html.includes("Stripe is down"));
  assert.deepEqual(stripe.calls.map(([name]) => name), ["subscriptions.retrieve"]);
});

test("a POST without the cancel action cancels nothing", async () => {
  const { res, stripe } = await bill(post("/api/billing", `c=${CLIENT}&k=${encodeURIComponent(KEY)}`));
  assert.equal(res.status, 200);
  assert.ok((await res.text()).includes("Cancel my subscription"));
  assert.equal(stripe.calls.length, 0);
  const asJson = await bill(post("/api/billing", { c: CLIENT, k: KEY }));
  assert.equal(asJson.res.status, 400);
  assert.equal(asJson.stripe.calls.length, 0);
});

test("a link that does not verify, or names a client who is not a card client, is a 404 and touches nothing", async () => {
  const other = "33333333-3333-4333-8333-333333333333";
  const tries = [
    get(`/api/billing?c=${CLIENT}&k=wrong`),
    get(`/api/billing?c=${CLIENT}`),
    get(`/api/billing?k=${KEY}`),
    get(`/api/billing?c=${other}&k=${KEY}`),
    get(`/api/billing?c=not-a-uuid&k=${KEY}`),
    post("/api/billing", `c=${CLIENT}&k=wrong&action=cancel`),
  ];
  for (const request of tries) {
    const { res, stripe } = await bill(request);
    assert.equal(res.status, 404);
    assert.equal(stripe.calls.length, 0);
  }
  // A good key for a client on another plan: this route is the card offer's only.
  const retainer = fakeDb({ clients: [card({ plan: "retainer" })] });
  const a = await bill(post("/api/billing", `c=${CLIENT}&k=${encodeURIComponent(KEY)}&action=cancel`), { db: retainer });
  assert.equal(a.res.status, 404);
  assert.equal(a.stripe.calls.length, 0);
  // A good key for a row that has since gone.
  const gone = await bill(get(`/api/billing?c=${CLIENT}&k=${KEY}`), { db: fakeDb() });
  assert.equal(gone.res.status, 404);
});

test("when cancelling cannot be done online the page says nothing changed and how to reach a person", async () => {
  const off = await bill(get(`/api/billing?c=${CLIENT}&k=${KEY}`), { env: { ...ENV, STRIPE_SECRET_KEY: "" } });
  assert.equal(off.res.status, 503);
  const offHtml = await off.res.text();
  assert.ok(offHtml.includes("Nothing changed."));
  assert.ok(offHtml.includes("Reply to the email this link came in"));
  assert.ok(!offHtml.includes("STRIPE"));

  const refused = await bill(post("/api/billing", `c=${CLIENT}&k=${encodeURIComponent(KEY)}&action=cancel`),
    { stripe: fakeStripe({ fail: { "subscriptions.update": "No such subscription: sub_new1" } }) });
  assert.equal(refused.res.status, 502);
  const html = await refused.res.text();
  assert.ok(html.includes("The cancellation did not go through"));
  assert.ok(html.includes("Nothing changed."));
  assert.ok(!html.includes("No such subscription"));
  assert.equal((refused.db.store.funnel_events ?? []).length, 0);

  const asJson = await bill(post("/api/billing", { c: CLIENT, k: KEY, action: "cancel" }),
    { stripe: fakeStripe({ fail: { "subscriptions.update": "boom" } }) });
  assert.equal(asJson.res.status, 502);
  assert.equal((await asJson.res.json()).error, "stripe_error");
});
