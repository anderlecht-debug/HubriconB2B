// Push to Hagen (docs/history/SPEC.md section 12, task 8c), on an invented book of clients on a fixed day:
// a Meet booked, a card saved, a client's first $1,000 proven, a broken connection, the ordering
// fallback used, and a pause or a cancel each reach the devices Hagen turned alerts on for from the
// Forest, sealed so only that browser can open them; each goes once however many passes run; with no
// device, they come by email to FOUNDER_EMAIL; and the Forest's door takes a device on and off and
// nothing else. Nothing here reaches the network: the push services and Resend are fakes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, createHmac } from "node:crypto";
import { newVapidKeys } from "./push.js";
import { FOUNDER_KINDS, deliverToHagen, founderAlerts, memoryFounderStore } from "./founder_push.js";
import { handleForest } from "./forest_route.js";
import { forestPage, pushPanel } from "./forest_page.js";
import { forestView } from "./forest.js";
import { handleAgentPost } from "./agent_route.js";

globalThis.fetch = () => { throw new Error("nothing here may reach the network"); };

const NOW = new Date("2026-12-04T16:00:00Z");
const DAY = 86400000;
const ago = (d) => new Date(NOW.getTime() - d * DAY).toISOString();
const A = "00000000-0000-4000-8000-000000000001", B = "00000000-0000-4000-8000-000000000002", C = "00000000-0000-4000-8000-000000000003";
const KEYS = newVapidKeys();
const ENV = { VAPID_PUBLIC_KEY: KEYS.publicKey, VAPID_PRIVATE_KEY: KEYS.privateKey, FOUNDER_EMAIL: "founder@example.test", RESEND_API_KEY: "re_test", TEST_MODE: "1" };

/** An invented book: three clients and what happened to them in the last two days, and some before. */
function book() {
  return {
    clients: [{ id: A, company_name: "Henderson Supply" }, { id: B, company_name: "Brazos Restaurant Supply" }, { id: C, company_name: "Gulf Coast Ice" }],
    events: [
      { id: 1, kind: "meet_booked", client_id: null, payload: { business: "Blackland Produce" }, occurred_at: ago(0.2) },
      { id: 2, kind: "self_serve_paid", client_id: C, payload: {}, occurred_at: ago(0.5) },
      { id: 3, kind: "ordering_fallback", client_id: A, payload: {}, occurred_at: ago(0.7) },
      { id: 4, kind: "self_serve_paused", client_id: B, payload: {}, occurred_at: ago(1) },
      { id: 5, kind: "self_serve_cancel_requested", client_id: C, payload: {}, occurred_at: ago(1.2) },
      { id: 6, kind: "meet_booked", client_id: null, payload: {}, occurred_at: ago(3) },   // too old: sent long since
      { id: 7, kind: "demo_done", client_id: null, payload: {}, occurred_at: ago(0.1) },    // not an alert of Hagen's
    ],
    outbox: [
      { id: "o1", client_id: B, at: ago(0.3), type: "forest", body: { broken: "The sales file had no date column." } },
      { id: "o2", client_id: B, at: ago(0.3), type: "push", body: { title: "Landed" } },
    ],
    calls: [
      // Henderson crossed $1,000 an hour ago; Brazos crossed it a month back; Gulf Coast is not there yet
      { client_id: A, state: "landed", credited_cents: 60_000, measured: { at: ago(20) } },
      { client_id: A, state: "landed", credited_cents: 45_000, measured: { at: ago(0.04) } },
      { client_id: A, state: "landed", credited_cents: 30_000, measured: { at: ago(0.02) } },
      { client_id: B, state: "landed", credited_cents: 150_000, measured: { at: ago(30) } },
      { client_id: B, state: "landed", credited_cents: 20_000, measured: { at: ago(0.5) } },
      { client_id: C, state: "landed", credited_cents: 40_000, measured: { at: ago(0.5) } },
      { client_id: C, state: "missed", credited_cents: 0, measured: { at: ago(0.5) } },
    ],
  };
}

/** A browser of our own: its key pair and auth secret, and the subscription it would hand the Forest. */
function browser(endpoint) {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = Buffer.from("0123456789abcdef");
  return { ua, auth, device: { endpoint, p256dh: ua.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } };
}
const hkdf = (salt, ikm, info, n) => createHmac("sha256", createHmac("sha256", salt).update(ikm).digest()).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, n);
function openPush(body, { ua, auth }) {
  const salt = body.subarray(0, 16), idlen = body[20], asPub = body.subarray(21, 21 + idlen), sealed = body.subarray(21 + idlen);
  const ikm = hkdf(auth, ua.computeSecret(asPub), Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPub]), 32);
  const d = createDecipheriv("aes-128-gcm", hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16), hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12));
  d.setAuthTag(sealed.subarray(-16));
  const plain = Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]);
  return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString("utf8"));
}
function wire(status = () => 201) {
  const got = { pushes: [], emails: [] };
  const fetchFn = async (url, init) => {
    if (url === "https://api.resend.com/emails") { got.emails.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: "em_1" }) }; }
    got.pushes.push({ url, body: init.body });
    return { status: status(url) };
  };
  return { got, fetchFn };
}

// section 8.8 names six; section 14.2 adds a file dropped on /start ("When anyone drops a file or books")
test("the alerts are the seven the plan names, from the last two days, each once", () => {
  const alerts = founderAlerts(book(), { now: NOW });
  assert.deepEqual(alerts.map((a) => a.title).sort(), [
    "A Meet was booked", "A client cancelled", "A client paid $1,000", "A client paused", "A connection broke", "First $1,000 proven", "The ordering fallback was used"]);
  assert.deepEqual(FOUNDER_KINDS.sort(), ["file_dropped", "meet_booked", "ordering_fallback", "self_serve_cancel_requested", "self_serve_paid", "self_serve_paused"]);
  const by = Object.fromEntries(alerts.map((a) => [a.title, a]));
  assert.equal(by["A Meet was booked"].body, "Blackland Produce booked a Meet.");
  assert.equal(by["A client paid $1,000"].body, "Gulf Coast Ice signed and paid the first $1,000.");
  assert.equal(by["A client paused"].body, "Brazos Restaurant Supply paused their plan for a month.");
  assert.equal(by["A connection broke"].body, "Brazos Restaurant Supply's last run stopped: The sales file had no date column.");
  // only Henderson crossed $1,000 in the window, on the call that carried it past, and only once
  assert.equal(alerts.filter((a) => a.title === "First $1,000 proven").length, 1);
  assert.equal(by["First $1,000 proven"].body, "Henderson Supply passed $1,000 proven: $1,050 so far.");
  assert.equal(by["First $1,000 proven"].at, ago(0.04));
  assert.equal(by["First $1,000 proven"].url, `/forest#client=${A}`);
  assert.equal(by["A Meet was booked"].url, "/forest");
  // newest first
  assert.deepEqual(alerts.map((a) => a.at), [...alerts.map((a) => a.at)].sort().reverse());
});

test("each alert reaches Hagen's devices in test mode, sealed for that browser, and goes only once", async () => {
  const phone = browser("https://web.push.apple.com/hagen-phone"), laptop = browser("https://fcm.googleapis.com/fcm/send/hagen-laptop");
  const store = memoryFounderStore({ ...book(), devices: [phone.device, laptop.device] });
  const { got, fetchFn } = wire();
  const sent = await deliverToHagen({ store, env: ENV, now: NOW, fetchFn });
  assert.deepEqual(sent, { pushed: 7, emailed: 0, waiting: 0 });
  assert.equal(got.pushes.length, 14);
  assert.equal(got.emails.length, 0);
  const onPhone = got.pushes.filter((p) => p.url === phone.device.endpoint).map((p) => openPush(p.body, phone));
  // oldest first, so they stack on the phone in the order they happened
  assert.deepEqual(onPhone.map((m) => m.title), ["A client cancelled", "A client paused", "The ordering fallback was used", "A client paid $1,000",
    "A connection broke", "A Meet was booked", "First $1,000 proven"]);
  for (const m of onPhone) assert.match(m.url, /^\/forest/);
  assert.ok(!onPhone.some((m) => /\[TEST/.test(m.title)), "Hagen's own alerts are his in test mode too");
  // another pass, at once or an hour on, sends nothing again
  assert.deepEqual(await deliverToHagen({ store, env: ENV, now: NOW, fetchFn }), { pushed: 0, emailed: 0, waiting: 0 });
  assert.deepEqual(await deliverToHagen({ store, env: ENV, now: new Date(NOW.getTime() + 3600000), fetchFn }), { pushed: 0, emailed: 0, waiting: 0 });
  assert.equal(got.pushes.length, 14);
});

test("a device the push service says is gone is forgotten; with none left, the alert comes by email", async () => {
  const gone = browser("https://fcm.googleapis.com/fcm/send/old");
  const store = memoryFounderStore({ ...book(), devices: [gone.device] });
  const { got, fetchFn } = wire(() => 410);
  const sent = await deliverToHagen({ store, env: ENV, now: NOW, fetchFn });
  assert.deepEqual(sent, { pushed: 0, emailed: 7, waiting: 0 });
  assert.equal((await store.devices()).length, 0);
  assert.equal(got.pushes.length, 1, "asked once, then forgotten");
  assert.equal(got.emails.length, 7);
  assert.deepEqual([...new Set(got.emails.flatMap((e) => e.to))], ["founder@example.test"]);
  assert.match(got.emails.find((e) => /First \$1,000/.test(e.subject)).text, /https:\/\/www\.hubricon\.com\/forest#client=/);
});

test("when nothing can carry an alert, it waits for the next pass", async () => {
  const store = memoryFounderStore(book());
  const { got, fetchFn } = wire();
  const none = await deliverToHagen({ store, env: { ...ENV, FOUNDER_EMAIL: "" }, now: NOW, fetchFn });
  assert.deepEqual(none, { pushed: 0, emailed: 0, waiting: 7 });
  assert.equal(store.claimed.size, 0);
  const phone = browser("https://web.push.apple.com/hagen-phone");
  await store.putDevice(phone.device);
  assert.deepEqual(await deliverToHagen({ store, env: ENV, now: NOW, fetchFn }), { pushed: 7, emailed: 0, waiting: 0 });
  assert.equal(got.emails.length, 0);
});

const req = (body, { token = "t", method = "POST" } = {}) => new Request("https://www.hubricon.com/api/forest", {
  method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body == null ? undefined : JSON.stringify(body) });
const deps = (gate, devices) => ({ env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y", ...ENV }, access: async () => gate, devices, now: () => NOW,
  rows: async () => { throw new Error("a device's alerts read nothing else"); } });

test("the Forest's door turns a device's alerts on and off, for Hagen alone, and takes no other write", async () => {
  const store = memoryFounderStore();
  const phone = browser("https://web.push.apple.com/hagen-phone");
  const sub = { endpoint: phone.device.endpoint, keys: { p256dh: phone.device.p256dh, auth: phone.device.auth } };
  const key = await handleForest(new Request("https://www.hubricon.com/api/forest?push=1", { headers: { authorization: "Bearer t" } }), deps("ok", store));
  assert.deepEqual(await key.json(), { key: KEYS.publicKey });
  const on = await handleForest(req({ push: { subscription: sub, device: "iPhone" } }), deps("ok", store));
  assert.equal(on.status, 200);
  assert.deepEqual(await on.json(), { push: { on: true } });
  assert.deepEqual((await store.devices()).map((d) => [d.endpoint, d.device]), [[phone.device.endpoint, "iPhone"]]);
  // a stranger's push service is refused, and so is a session that isn't Hagen's or lacks its code
  const bad = await handleForest(req({ push: { subscription: { ...sub, endpoint: "https://evil.example/push" } } }), deps("ok", store));
  assert.equal(bad.status, 422);
  assert.equal((await handleForest(req({ push: { subscription: sub } }), deps("none", store))).status, 403);
  assert.equal((await handleForest(req({ push: { subscription: sub } }), deps("second_factor", store))).status, 401);
  // anything that is not about alerts is still refused
  for (const body of [{ plan: { do: "cancel" } }, { client: A }, null]) assert.equal((await handleForest(req(body), deps("ok", store))).status, 405);
  assert.equal((await handleForest(req(null, { method: "DELETE" }), deps("ok", store))).status, 405);
  const off = await handleForest(req({ push: { off: phone.device.endpoint } }), deps("ok", store));
  assert.deepEqual(await off.json(), { push: { on: false } });
  assert.equal((await store.devices()).length, 0);
});

test("an arrival tells Hagen at once, even when the run broke", async () => {
  const told = [];
  const env = { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y", HUBRIS_AGENT_SECRET: "s" };
  const store = { async claim() { return false; } };
  const request = new Request("https://www.hubricon.com/api/hubris", { method: "POST", headers: { authorization: "Bearer s" }, body: JSON.stringify({ client_id: A, kind: "file" }) });
  // a store with no client's files makes the run fail; Hagen still hears
  const res = await handleAgentPost(request, { env, makeStore: () => store, hagen: async (at) => { told.push(at); }, now: () => NOW });
  assert.equal(told.length, 1);
  assert.equal(res.status, 500);
});

test("the Forest's ALERTS carries this device's switch once the browser has said", () => {
  const view = forestView({ clients: [], calls: [], invoices: [], events: [], inputs: [], runs: [], log: [] }, { now: NOW });
  assert.match(forestPage(view), /data-push hidden>/);
  const on = forestPage(view, { push: "off" });
  assert.match(on, /data-push-on>Alert me on this device</);
  assert.match(pushPanel("on"), /data-push-off>Stop alerts here</);
  for (const s of ["blocked", "iphone", "unsupported"]) assert.doesNotMatch(pushPanel(s), /<button/);
  assert.match(pushPanel("iphone"), /Add to Home Screen/);
});

test("a call booked from an application tells the founder who applied and, in their words, what they want gone", async () => {
  const { FUNNEL_SAYS } = await import("./founder_push.js");
  const p = { source: "site", application: "a1", pain: "Every Monday I go through invoices by hand to see who stopped ordering.",
    said: { industry: "Wholesale or distribution", revenue: "$1 million to $5 million", team: "11 to 50" } };
  assert.equal(FUNNEL_SAYS.meet_booked("Trinity Produce Co.", p).body,
    'Trinity Produce Co. booked a call on the site (Wholesale or distribution, $1 million to $5 million a year, team of 11 to 50). They want gone: "Every Monday I go through invoices by hand to see who stopped ordering."');
  // a long answer is cut to fit, and a booking with no application says only that it was booked
  const long = FUNNEL_SAYS.meet_booked("X", { ...p, pain: "a ".repeat(200) }).body;
  assert.ok(long.length < 320 && long.endsWith('..."'), long);
  assert.equal(FUNNEL_SAYS.meet_booked("X", { source: "site" }).body, "X booked a call on the site.");
  // and what they pay for today, which the call's arithmetic starts from
  assert.ok(FUNNEL_SAYS.meet_booked("X", { ...p, said: { ...p.said, software: "An ordering app, about $600 a month" } }).body.endsWith('They pay for today: "An ordering app, about $600 a month"'));
});
