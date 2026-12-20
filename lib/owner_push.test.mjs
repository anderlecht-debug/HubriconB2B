// Push (docs/history/SPEC.md section 8, task 7g-2), on Henderson Supply's made-up files: a win reaches
// the owner as a push carrying its call's rosette, sealed so only their own browser can open it; every
// push is also a feed line; an owner with no device on gets the same message by email; and while
// TEST_MODE is on, a push goes only to Hagen's own devices and the email only to FOUNDER_EMAIL.
// Nothing here reaches the network: the push services and Resend are fakes that record what they got.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from "node:crypto";
import { inflateSync } from "node:zlib";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { MEASURE_AFTER_DAYS, runAgent } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { newVapidKeys, pushHostAllowed, sealPayload, vapidAuth, vapidOf } from "./push.js";
import { deliverPushes, pushMessage, readSubscription } from "./owner_push.js";
import { rosettePng } from "./rosette_png.js";
import { handleOwner } from "./owner_route.js";
import { alertsPanel, ownerPage } from "./owner_page.js";
import { ownerView, NEVER_SAY } from "./owner.js";
import { fakeDb } from "./checkout_fakes.mjs";

const { files, golden } = build();
const DAY = 86400000;
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const later = (days) => new Date(T0.getTime() + days * DAY);
globalThis.fetch = () => { throw new Error("nothing here may reach the network"); };

const KEYS = newVapidKeys();
const HAGEN = "founder@example.test", DALE = "dale@henderson.example";

/** A browser of our own: its key pair and auth secret, and the subscription it would hand the app. */
function browser(endpoint, email) {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = Buffer.from("0123456789abcdef");
  return { ua, auth, sub: { endpoint, p256dh: ua.getPublicKey().toString("base64url"), auth: auth.toString("base64url"), email } };
}
const hkdf = (salt, ikm, info, n) => createHmac("sha256", createHmac("sha256", salt).update(ikm).digest()).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, n);
/** What the browser does on arrival (RFC 8291): open the sealed message with its own private key. */
function openPush(body, { ua, auth }) {
  const salt = body.subarray(0, 16), idlen = body[20], asPub = body.subarray(21, 21 + idlen), sealed = body.subarray(21 + idlen);
  const ikm = hkdf(auth, ua.computeSecret(asPub), Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPub]), 32);
  const d = createDecipheriv("aes-128-gcm", hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16), hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12));
  d.setAuthTag(sealed.subarray(-16));
  const plain = Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]);
  return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString("utf8"));
}

/** The push services and Resend, recording every request; status sets what a push service answers. */
function wire(status = () => 201) {
  const got = { pushes: [], emails: [] };
  const fetchFn = async (url, init) => {
    if (url === "https://api.resend.com/emails") { got.emails.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: "em_1" }) }; }
    got.pushes.push({ url, headers: init.headers, body: init.body });
    return { status: status(url) };
  };
  return { got, fetchFn };
}

/** Henderson's agent run to a landed call: the first file, then a month on, Fresho graded (as lib/agent.test.mjs). */
async function aWin(extra = {}) {
  const store = memoryStore({ clients: { henderson: {
    setup: { ...JSON.parse(files[`${PREFIX}setup.json`]), own_moves: true },   // the old moves' machinery (lib/agent.js OWN_MOVES)
    invoices: { name: `${PREFIX}invoice-lines.csv`, rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows },
    bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows },
    statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows },
    contact: { email: DALE, business: "Henderson Supply" }, ...extra,
  }, other: { setup: {}, ...(extra.other ?? {}) } } });
  await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: later(1.5) });
  for (const [d, x, c] of [["2026-12-15", "TRINITY INDUSTRIAL PARK RENT", -320000], ["2027-01-02", "TRINITY INDUSTRIAL PARK RENT", -320000]]) {
    store.inputsOf.henderson.statement.rows.unshift({ line: 9000, date: d, description: x, cents: c });
  }
  const at = later(1.5 + MEASURE_AFTER_DAYS + 1);
  await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: at });
  const win = [...store.callsById.values()].find((c) => c.dedupe_key === "tool:Fresho");
  const leaf = (await store.record("henderson")).entries.find((e) => e.entry_key === `called:${win.id}`).leaf;
  return { store, win, leaf, at };
}
const LIVE = { TEST_MODE: "off", VAPID_PUBLIC_KEY: KEYS.publicKey, VAPID_PRIVATE_KEY: KEYS.privateKey, RESEND_API_KEY: "re_test", FOUNDER_EMAIL: HAGEN };
const TEST = { ...LIVE, TEST_MODE: "" };

test("the sealing is RFC 8291's own worked example, byte for byte, and the VAPID signature checks with the public key", () => {
  // RFC 8291 Appendix A: the keys, salt and auth secret it gives, and the message it gives back
  const as = createECDH("prime256v1");
  as.setPrivateKey(Buffer.from("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", "base64url"));
  const body = sealPayload("When I grow up, I want to be a watermelon", {
    p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg",
  }, { salt: Buffer.from("DGv6ra1nlYgDCS1FRnbzlw", "base64url"), ecdh: as });
  assert.equal(body.toString("base64url"), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");

  const header = vapidAuth({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", ...KEYS, subject: "https://www.hubricon.com", now: T0 });
  const [, jwt, k] = header.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, KEYS.publicKey);
  const [h, c, s] = jwt.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(c, "base64url")), { aud: "https://fcm.googleapis.com", exp: Math.floor(T0.getTime() / 1000) + 12 * 3600, sub: "https://www.hubricon.com" });
  const pub = Buffer.from(KEYS.publicKey, "base64url");
  const key = createPublicKey({ key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") }, format: "jwk" });
  assert.ok(verify("sha256", Buffer.from(`${h}.${c}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")));
  assert.equal(vapidOf({ VAPID_PUBLIC_KEY: KEYS.publicKey }), null, "push is off until both keys are set");
  assert.equal(vapidOf({ VAPID_PUBLIC_KEY: KEYS.publicKey, VAPID_PRIVATE_KEY: KEYS.privateKey }).subject, "https://www.hubricon.com");
});

test("a device is kept only with a known push service's address and real keys", () => {
  const ok = browser("https://fcm.googleapis.com/fcm/send/xyz").sub;
  for (const host of ["https://fcm.googleapis.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://wns2-par02p.notify.windows.com/w/?token=x"]) assert.ok(pushHostAllowed(host), host);
  for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://169.254.169.254/x", "not a url"]) assert.ok(!pushHostAllowed(bad), bad);
  assert.deepEqual(readSubscription({ endpoint: ok.endpoint, keys: { p256dh: ok.p256dh, auth: ok.auth } }), { endpoint: ok.endpoint, p256dh: ok.p256dh, auth: ok.auth });
  assert.throws(() => readSubscription({ endpoint: "https://evil.example/x", keys: { p256dh: ok.p256dh, auth: ok.auth } }), /service I don't know/);
  assert.throws(() => readSubscription({ endpoint: ok.endpoint, keys: { p256dh: "abc", auth: ok.auth } }), /didn't give me what I need/);
});

test("a win reaches the owner's device as a push carrying its rosette, and is also a line in the feed", async () => {
  const dale = browser("https://fcm.googleapis.com/fcm/send/dale-phone", DALE);
  const { store, win, leaf, at } = await aWin({ push: [dale.sub] });
  const { got, fetchFn } = wire();
  const res = await deliverPushes({ store, env: LIVE, clientId: "henderson", fetchFn, now: at });
  assert.equal(res.waiting, 0);
  assert.equal(got.emails.length, 0, "a device took every one, so no email");
  const opened = got.pushes.map((p) => ({ ...p, msg: openPush(p.body, dale) }));
  assert.ok(opened.every((p) => p.url === dale.sub.endpoint && p.headers["Content-Encoding"] === "aes128gcm" && p.headers.Authorization.startsWith("vapid t=")));
  const landed = opened.find((p) => p.msg.tag === win.id);
  assert.deepEqual(landed.msg, {
    title: "A call landed", body: `${win.action_text} $499 credited.`, tag: win.id, url: "/app#home",
    icon: `https://www.hubricon.com/api/owner?rosette=${leaf}&landed=1`,
  });
  // every push the agent wrote went out, and each is a line in the feed for the same call
  const pushes = store.outbox.filter((e) => e.type === "push");
  assert.equal(got.pushes.length, pushes.length);
  for (const p of pushes) assert.ok(store.outbox.some((e) => e.type === "feed" && e.body.call === p.body.call), `a feed line for ${p.body.call}`);
  assert.ok(store.logs.some((l) => l.what === "pushed" && l.detail.call === win.id && l.detail.devices === 1));
  for (const p of opened) assert.doesNotMatch(`${p.msg.title} ${p.msg.body}`, /!/);
  // delivered once: the next pass has nothing to send
  assert.deepEqual(await deliverPushes({ store, env: LIVE, fetchFn, now: at }), { pushed: 0, emailed: 0, waiting: 0 });
  assert.equal(got.pushes.length, pushes.length);
});

test("in test mode a push goes only to Hagen's own devices, naming the business it was meant for", async () => {
  const dale = browser("https://fcm.googleapis.com/fcm/send/dale-phone", DALE);
  const hagen = browser("https://web.push.apple.com/hagen-phone", HAGEN);
  const { store, win } = await aWin({ push: [dale.sub], other: { push: [hagen.sub] } });
  const { got, fetchFn } = wire();
  await deliverPushes({ store, env: TEST, fetchFn, now: later(40) });
  assert.ok(got.pushes.length > 0);
  assert.ok(got.pushes.every((p) => p.url === hagen.sub.endpoint), "never the owner's phone");
  const msg = got.pushes.map((p) => openPush(p.body, hagen)).find((m) => m.tag === win.id);
  assert.equal(msg.title, "[TEST, meant for Henderson Supply] A call landed");
  assert.ok(store.logs.filter((l) => l.what === "pushed").every((l) => l.detail.test === true));
});

test("an owner with no device on gets the same message by email; a device the service says is gone is forgotten", async () => {
  // live: no device at all, so the email goes to the owner
  const { store, win, leaf } = await aWin();
  const { got, fetchFn } = wire();
  const res = await deliverPushes({ store, env: LIVE, fetchFn, now: later(40) });
  assert.equal(got.pushes.length, 0);
  assert.equal(res.emailed, store.outbox.filter((e) => e.type === "push").length);
  const mail = got.emails.find((m) => m.subject.startsWith("A call landed:"));
  assert.deepEqual(mail.to, [DALE]);
  assert.equal(mail.subject, `A call landed: ${win.action_text} $499 credited.`);
  assert.ok(mail.html.includes(`src="https://www.hubricon.com/api/owner?rosette=${leaf}&amp;landed=1"`), "the email carries the rosette too");
  assert.ok(mail.text.includes("https://www.hubricon.com/app#home"));
  assert.ok(store.logs.some((l) => l.what === "emailed" && l.detail.call === win.id));

  // test mode: the email goes to Hagen, naming who it was meant for (lib/test_mode.js routeEmail)
  const t = await aWin();
  const w2 = wire();
  await deliverPushes({ store: t.store, env: TEST, fetchFn: w2.fetchFn, now: later(40) });
  assert.ok(w2.got.emails.every((m) => m.to[0] === HAGEN && m.subject.startsWith(`[TEST, meant for ${DALE}] `)));

  // a phone that was reset: the push service answers 410, the device is dropped and the email stands in
  const gone = browser("https://fcm.googleapis.com/fcm/send/old-phone", DALE);
  const g = await aWin({ push: [gone.sub] });
  const w3 = wire(() => 410);
  await deliverPushes({ store: g.store, env: LIVE, fetchFn: w3.fetchFn, now: later(40) });
  assert.equal(await g.store.pushSubs({ clientId: "henderson" }).then((s) => s.length), 0);
  assert.ok(w3.got.emails.length > 0);
});

test("no email before a first sign-in: an alert for an address nobody has signed in from stays in the app", async () => {
  // a card saved an hour ago, setup straight from the card-saved page: the address typed at checkout is unproven
  const { store } = await aWin({ signed_in: false });
  const { got, fetchFn } = wire();
  const n = store.outbox.filter((e) => e.type === "push").length;
  assert.ok(n > 0);
  assert.deepEqual(await deliverPushes({ store, env: LIVE, fetchFn, now: later(40) }), { pushed: 0, emailed: 0, waiting: 0 });
  assert.deepEqual(got, { pushes: [], emails: [] });
  assert.equal(store.logs.filter((l) => l.what === "not_emailed" && l.detail.why === "no sign-in from this address yet").length, n);
  // it is done with: the next pass, and one in test mode, mail nothing either
  assert.equal((await store.waiting("push")).length, 0);
  await deliverPushes({ store, env: LIVE, fetchFn, now: later(40.1) });
  await deliverPushes({ store, env: TEST, fetchFn, now: later(40.2) });
  assert.deepEqual(got, { pushes: [], emails: [] });
  // a device with alerts on is the owner's own (only a sign-in can turn them on): it still gets its push
  const phone = browser("https://fcm.googleapis.com/fcm/send/dales-phone", DALE);
  const p = await aWin({ signed_in: false, push: [phone.sub] });
  const w = wire();
  const out = await deliverPushes({ store: p.store, env: LIVE, fetchFn: w.fetchFn, now: later(40) });
  assert.equal(out.pushed, p.store.outbox.filter((e) => e.type === "push").length);
  assert.equal(w.got.emails.length, 0);
  // a sign-in that could not be read is not a no: the alert waits for the next pass
  const u = await aWin();
  u.store.signedIn = async () => { throw new Error("auth is down"); };
  const w2 = wire();
  const held = await deliverPushes({ store: u.store, env: LIVE, fetchFn: w2.fetchFn, now: later(40) });
  assert.equal(held.waiting, u.store.outbox.filter((e) => e.type === "push").length);
  assert.equal(w2.got.emails.length, 0);
});

test("an alert that reaches nobody waits for the next pass, and is never sent twice", async () => {
  const { store } = await aWin();
  const { got, fetchFn } = wire();
  const n = store.outbox.filter((e) => e.type === "push").length;
  // no Resend key and no device: nothing can go out, so every event stays waiting
  const first = await deliverPushes({ store, env: { ...LIVE, RESEND_API_KEY: "" }, fetchFn, now: later(40) });
  assert.deepEqual(first, { pushed: 0, emailed: 0, waiting: n });
  assert.equal((await store.waiting("push")).length, n);
  // the catch-up an hour later, with the key back, and an arrival's delivery at the same moment:
  // each event is claimed by one of them, so each goes out exactly once
  const [x, y] = await Promise.all([deliverPushes({ store, env: LIVE, fetchFn, now: later(40.05) }), deliverPushes({ store, env: LIVE, clientId: "henderson", fetchFn, now: later(40.05) })]);
  assert.equal(x.emailed + y.emailed, n);
  assert.equal(got.emails.length, n);
  assert.equal((await store.waiting("push")).length, 0);
  assert.equal((await deliverPushes({ store, env: LIVE, fetchFn, now: later(40.1) })).emailed, 0);
});

test("the rosette as a picture: a PNG drawn from the fingerprint alone, blue thread only on a landed call", () => {
  const fp = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
  const png = rosettePng(fp, { landed: true });
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(png.readUInt32BE(16), 192);
  assert.ok(png.equals(rosettePng(fp, { landed: true })), "the same seal draws the same picture");
  const pixels = (buf) => {
    const idat = [];
    for (let o = 8; o < buf.length;) { const len = buf.readUInt32BE(o), type = buf.toString("ascii", o + 4, o + 8); if (type === "IDAT") idat.push(buf.subarray(o + 8, o + 8 + len)); o += 12 + len; }
    return inflateSync(Buffer.concat(idat));
  };
  const blue = (raw) => { let n = 0; for (let i = 0; i < raw.length - 2; i++) if (i % 577 !== 0 && raw[i] < 60 && raw[i + 1] > 70 && raw[i + 1] < 130 && raw[i + 2] > 200) n++; return n; };
  assert.ok(blue(pixels(png)) > 200, "a landed call carries its blue thread");
  assert.equal(blue(pixels(rosettePng(fp, { landed: false }))), 0, "a call not landed stays ink");
});

// ── the route and Settings ──
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const db = () => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua", email: "Dale@Henderson.example" }, "tok-b": { id: "ub", email: "pat@other.example" } } });
const call = (deps, method, token, { body, query = "" } = {}) => handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, {
  method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined,
}), deps);

test("the route: the rosette picture needs no sign-in, and a device is turned on and off for the owner's own business only", async () => {
  const store = memoryStore({ clients: { [A]: {}, [B]: {} } });
  const deps = { env: { ...ENV, VAPID_PUBLIC_KEY: KEYS.publicKey, VAPID_PRIVATE_KEY: KEYS.privateKey }, db: db(), makeStore: () => store, now: () => T0 };
  const pic = await call({ ...deps, env: {} }, "GET", null, { query: "?rosette=a1b2c3d4e5f60718293a4b5c6d7e8f90&landed=1" });
  assert.equal(pic.status, 200);
  assert.equal(pic.headers.get("content-type"), "image/png");
  assert.ok(Buffer.from(await pic.arrayBuffer()).equals(rosettePng("a1b2c3d4e5f60718293a4b5c6d7e8f90", { landed: true })));
  assert.equal((await call(deps, "GET", null, { query: "?rosette=../../etc" })).status, 404);

  assert.deepEqual(await (await call(deps, "GET", "tok-a", { query: "?push=1" })).json(), { key: KEYS.publicKey });
  assert.deepEqual(await (await call({ ...deps, env: ENV }, "GET", "tok-a", { query: "?push=1" })).json(), { key: null });

  const phone = browser("https://fcm.googleapis.com/fcm/send/dale-phone").sub;
  const subscription = { endpoint: phone.endpoint, keys: { p256dh: phone.p256dh, auth: phone.auth } };
  assert.deepEqual(await (await call(deps, "POST", "tok-a", { body: { push: { subscription, device: "iPhone" } } })).json(), { push: { on: true } });
  const kept = await store.pushSubs({ clientId: A });
  assert.deepEqual(kept.map((s) => [s.endpoint, s.email, s.device]), [[phone.endpoint, "dale@henderson.example", "iPhone"]]);
  assert.equal((await call(deps, "POST", "tok-a", { body: { push: { subscription: { ...subscription, endpoint: "https://evil.example/x" } } } })).status, 422);
  assert.equal((await call({ ...deps, env: ENV }, "POST", "tok-a", { body: { push: { subscription } } })).status, 503, "no keys, no alerts");
  // another business can't turn off Dale's phone
  await call(deps, "POST", "tok-b", { body: { push: { off: phone.endpoint } } });
  assert.equal((await store.pushSubs({ clientId: A })).length, 1);
  await call(deps, "POST", "tok-a", { body: { push: { off: phone.endpoint } } });
  assert.equal((await store.pushSubs({ clientId: A })).length, 0);
  assert.deepEqual(store.logs.filter((l) => l.client_id === A).map((l) => l.what), ["alerts_on", "alerts_off"]);
});

test("Settings' ALERTS says what this device can do, and setup, once the invoices are in, ends with the Home Screen taps", () => {
  for (const state of ["reading", "off", "on", "blocked", "iphone", "unsupported"]) {
    const html = alertsPanel(state);
    assert.ok(html.startsWith('<p class="ow-tag">ALERTS</p>'));
    assert.doesNotMatch(html.replace(/<[^>]+>/g, " "), NEVER_SAY);
    assert.doesNotMatch(html.replace(/<[^>]+>/g, " "), /!/);
  }
  assert.ok(alertsPanel("off").includes("data-alerts-on>Turn on alerts</button>"));
  assert.ok(alertsPanel("on").includes("data-alerts-off"));
  assert.match(alertsPanel("iphone"), /tap Share, then Add to Home Screen/);
  // signed in, an alert comes by email while no device is on. In a setup sitting nobody has signed in from the address
  // yet and nothing is mailed before that (deliverPushes), so the panel says when email starts and promises none now.
  assert.match(alertsPanel("off"), /Each one is on Today too, and comes by email while no device has alerts on\./);
  assert.match(alertsPanel("unsupported"), /Each one comes to your email instead\./);
  for (const state of ["reading", "off", "on", "blocked", "iphone", "unsupported"]) {
    const html = alertsPanel(state, { sitting: true });
    assert.match(html, /Once you have signed in with the link in your email, it comes by email while no device has alerts on\./);
    assert.doesNotMatch(html, /and comes by email while|comes to your email instead/, state);
    assert.doesNotMatch(html.replace(/<[^>]+>/g, " "), NEVER_SAY);
  }
  assert.match(alertsPanel("unsupported", { sitting: true }), /Each one is on Today, and comes to your email once you have signed in\./);
  // before the file, setup asks only for it; once the invoices are in, what comes next ends with the Home Screen taps
  const setupPage = ownerPage(ownerView({ inputs: null, owner: { setup: { business: "X", steps: {} } }, now: T0 }), {});
  assert.ok(!setupPage.includes("ow-install"), "before the file: nothing but the file and what can wait");
  const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
  const setupIn = ownerPage(ownerView({ inputs: { rows, setup: { business: "X", steps: {} } }, owner: { setup: { business: "X", steps: {} } }, now: T0 }), {});
  assert.match(setupIn, /<li class="ow-next-app"><details class="ow-install">/);
  assert.match(setupIn, /<b>iPhone:<\/b> open this page in Safari, tap Share, then Add to Home Screen/);
  assert.match(setupIn, /<b>Android:<\/b> in Chrome, tap the three dots, then Add to Home screen or Install app/);
});

test("pushMessage falls back to the app's icon for a call not on the Record, and the service worker shows and opens it", async () => {
  const m = pushMessage({ id: "ev_1", body: { call: "c1", title: "Needs your yes", body: "Offer Acme the 20 lb bag." } }, {});
  assert.equal(m.icon, "https://www.hubricon.com/assets/app-icon-180.png");
  const { readFileSync } = await import("node:fs");
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const hook of ['addEventListener("push"', "showNotification", 'addEventListener("notificationclick"', "openWindow"]) assert.ok(sw.includes(hook), hook);
});

test("a file sent from the app: the agent runs on it and its alerts go out in the same request", async () => {
  const dale = browser("https://fcm.googleapis.com/fcm/send/dale-phone", DALE);
  const store = memoryStore({ clients: { [A]: { setup: { ...JSON.parse(files[`${PREFIX}setup.json`]), business: "Henderson Supply", steps: { opened_at: T0.toISOString() }, own_moves: true }, push: [dale.sub] } } });
  const deps = { env: { ...ENV, ...LIVE }, db: db(), makeStore: () => store, now: () => T0 };
  const { got, fetchFn } = wire();
  const before = globalThis.fetch;
  globalThis.fetch = fetchFn;
  try {
    const res = await call(deps, "POST", "tok-a", { body: { file: { name: `${PREFIX}invoice-lines.csv`, text: files[`${PREFIX}invoice-lines.csv`] } } });
    assert.equal(res.status, 200);
  } finally { globalThis.fetch = before; }
  const pushes = store.outbox.filter((e) => e.type === "push");
  assert.ok(pushes.length > 0, "the first run has moves waiting on Dale's yes");
  assert.equal(got.pushes.length, pushes.length);
  assert.ok(got.pushes.map((p) => openPush(p.body, dale)).every((m) => m.title === "Needs your yes" && m.url === "/app#home"));
  assert.equal((await store.waiting("push")).length, 0);
});
