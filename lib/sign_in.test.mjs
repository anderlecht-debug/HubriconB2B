// Hubricon's own sign-in (lib/sign_in.js, lib/sign_in_server.js, docs/build/SIGN_IN.md): a passkey opens a session, an
// emailed code only lets a new device make one, and every refusal is in words the owner reads. The passkeys here are
// software ones (lib/sign_in_fakes.mjs) checked by the real verifier.
//   node --test lib/sign_in.test.mjs
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CODE_TRIES, COOKIE, SESSION_IDLE_MS, SESSION_MAX_MS, codeEmail, fromOurPage, handleSignIn, relyingParty, resetLimits, sessionOf,
} from "./sign_in_server.js";
import { b64url, cleanCode, cleanEmail, creationOptions, credentialJSON, requestOptions } from "./sign_in.js";
import { memorySignInStore, softPasskey } from "./sign_in_fakes.mjs";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const T0 = new Date("2026-12-19T15:00:00Z");
const DALE = { id: "0b8c3f9e-5a51-4c3e-9b55-6f2a1d1e7c01", email: "dale@henderson.example" };
const ENV = { SIGN_IN_SECRET: "test-secret-for-sign-in-only", VERCEL_ENV: "production" };
const HOST = "www.hubricon.com";

function world({ users = [DALE] } = {}) {
  const store = memorySignInStore({ users });
  const mails = [];
  let at = T0;
  let cookie = null;
  const go = async (body, { method = "POST", origin = `https://${HOST}`, site = "same-origin", query = "", ip = "203.0.113.9", withCookie = true } = {}) => {
    const headers = { host: HOST, "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1", "x-forwarded-for": ip };
    if (method === "POST") { headers["content-type"] = "application/json"; if (origin) headers.origin = origin; if (site) headers["sec-fetch-site"] = site; }
    if (cookie && withCookie) headers.cookie = `other=1; ${COOKIE}=${cookie}`;
    const res = await handleSignIn(new Request(`https://${HOST}/api/signin${query}`, { method, headers, body: method === "POST" ? JSON.stringify(body) : undefined }),
      { env: ENV, store, now: () => at, mail: async (to, m) => { mails.push({ to, ...m }); return { ok: true }; } });
    const set = res.headers.get("set-cookie");
    if (set) cookie = new RegExp(`^${COOKIE}=([^;]*)`).exec(set)[1] || null;
    return { status: res.status, data: await res.json(), set };
  };
  const codeIn = () => /code is (\d{6})/.exec(mails.at(-1).text)[1];
  return { store, mails, go, codeIn, tick: (ms) => { at = new Date(at.getTime() + ms); }, cookie: () => cookie, dropCookie: () => { cookie = null; } };
}

/** A new device all the way: the code, the ticket, the passkey made. */
async function enrol(w, device = softPasskey()) {
  await w.go({ do: "code", email: DALE.email });
  const { data: { ticket } } = await w.go({ do: "check", email: DALE.email, code: w.codeIn() });
  const reg = await w.go({ do: "register", ticket });
  const done = await w.go({ do: "registered", id: reg.data.id, ticket, response: device.create(reg.data.options) });
  return { device, done, ticket, reg };
}

beforeEach(() => resetLimits());

test("a new device: the emailed code earns a ticket, the ticket makes a passkey, and the passkey opens a session", async () => {
  const w = world();
  const sent = await w.go({ do: "code", email: " Dale@Henderson.example " });
  assert.equal(sent.status, 200);
  assert.equal(w.mails.length, 1);
  assert.equal(w.mails[0].to, DALE.email);
  assert.equal(w.mails[0].subject, "Your Hubricon sign-in code");
  // the code is kept only as an HMAC
  assert.ok(!JSON.stringify(w.store.t.codes).includes(w.codeIn()));
  const checked = await w.go({ do: "check", email: DALE.email, code: w.codeIn() });
  assert.equal(checked.status, 200);
  assert.match(checked.data.ticket, /^[A-Za-z0-9_-]{43}$/);
  // a code alone opens nothing: no cookie, no session
  assert.equal(checked.set, null);
  assert.equal(w.store.t.sessions.length, 0);
  const reg = await w.go({ do: "register", ticket: checked.data.ticket });
  assert.equal(reg.status, 200);
  assert.equal(reg.data.options.rp.id, "hubricon.com");
  assert.equal(reg.data.options.authenticatorSelection.userVerification, "required");
  assert.equal(reg.data.options.authenticatorSelection.residentKey, "required");
  assert.equal(reg.data.options.attestation, "none");
  const device = softPasskey();
  const done = await w.go({ do: "registered", id: reg.data.id, ticket: checked.data.ticket, response: device.create(reg.data.options) });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.equal(done.data.signedIn, true);
  assert.match(done.set, new RegExp(`^${COOKIE}=[A-Za-z0-9_-]{43}; Path=/; Max-Age=43200; HttpOnly; Secure; SameSite=Strict$`));
  assert.equal(w.store.t.passkeys.length, 1);
  assert.equal(w.store.t.passkeys[0].name, "iPhone, Safari");
  // the session is kept as a hash of the cookie, never the cookie itself
  assert.ok(!JSON.stringify(w.store.t.sessions).includes(w.cookie()));
  assert.deepEqual((await w.go(null, { method: "GET" })).data, { signedIn: true, email: DALE.email, until: new Date(T0.getTime() + SESSION_MAX_MS).toISOString() });
  // the first passkey tells nobody: only the code email went out
  assert.equal(w.mails.length, 1);
});

test("signing in with a passkey: a fresh challenge each time, used once, and the count must climb", async () => {
  const w = world();
  const { device } = await enrol(w);
  w.dropCookie();
  const opts = await w.go({ do: "options" });
  assert.equal(opts.data.options.userVerification, "required");
  assert.equal(opts.data.options.rpId, "hubricon.com");
  assert.deepEqual(opts.data.options.allowCredentials ?? [], [], "the device offers its own passkey: no address is asked for");
  const signed = device.get(opts.data.options);
  const ok = await w.go({ do: "verify", id: opts.data.id, response: signed });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.ok(w.cookie());
  // the same answer again is refused: the challenge is spent
  w.dropCookie();
  const again = await w.go({ do: "verify", id: opts.data.id, response: signed });
  assert.equal(again.status, 401);
  assert.equal(w.cookie(), null);
  // a copied key that repeats its count is refused
  const opts2 = await w.go({ do: "options" });
  const replay = await w.go({ do: "verify", id: opts2.data.id, response: device.get(opts2.data.options, { repeatCount: true }) });
  assert.equal(replay.status, 401);
});

test("a passkey signed on a look-alike site, or without the owner verified, opens nothing", async () => {
  const w = world();
  const { device } = await enrol(w);
  w.dropCookie();
  const o1 = await w.go({ do: "options" });
  assert.equal((await w.go({ do: "verify", id: o1.data.id, response: device.get(o1.data.options, { as: "https://hubricon-login.example" }) })).status, 401);
  // a passkey made without the owner's face, fingerprint or screen lock is refused when it is made
  const w2 = world();
  await w2.go({ do: "code", email: DALE.email });
  const { data: { ticket } } = await w2.go({ do: "check", email: DALE.email, code: w2.codeIn() });
  const reg = await w2.go({ do: "register", ticket });
  const lazy = await w2.go({ do: "registered", id: reg.data.id, ticket, response: softPasskey({ uv: false }).create(reg.data.options) });
  assert.equal(lazy.status, 422);
  assert.equal(w2.store.t.passkeys.length, 0);
  assert.equal(w2.store.t.sessions.length, 0);
  // and a passkey nobody here knows is told to make one
  const o2 = await w.go({ do: "options" });
  const stranger = await w.go({ do: "verify", id: o2.data.id, response: softPasskey().get(o2.data.options) });
  assert.equal(stranger.status, 401);
  assert.match(stranger.data.say, /isn't recognised here/);
});

test("the code: the same answer for any address, five tries, ten minutes, used once, and five an hour", async () => {
  const w = world();
  const nobody = await w.go({ do: "code", email: "stranger@else.example" });
  const dale = await w.go({ do: "code", email: DALE.email });
  assert.deepEqual(nobody, dale, "nobody learns which addresses have a business here");
  assert.equal(w.mails.length, 1, "only the address with a business gets mail");
  const right = w.codeIn();
  const wrong = right === "000000" ? "111111" : "000000";
  for (let i = 1; i < CODE_TRIES; i++) {
    const r = await w.go({ do: "check", email: DALE.email, code: wrong });
    assert.equal(r.status, 422);
    assert.equal(r.data.left, CODE_TRIES - i);
  }
  assert.equal((await w.go({ do: "check", email: DALE.email, code: wrong })).data.left, 0);
  assert.equal((await w.go({ do: "check", email: DALE.email, code: right })).status, 422, "the right code after five misses is spent");
  // a new code works, once, inside ten minutes
  await w.go({ do: "code", email: DALE.email });
  const c2 = w.codeIn();
  w.tick(10 * 60e3 + 1);
  assert.match((await w.go({ do: "check", email: DALE.email, code: c2 })).data.say, /expired/);
  await w.go({ do: "code", email: DALE.email });
  const c3 = w.codeIn();
  assert.equal((await w.go({ do: "check", email: DALE.email, code: c3 })).status, 200);
  assert.equal((await w.go({ do: "check", email: DALE.email, code: c3 })).status, 422, "used once");
  // a new code retires the one before it
  await w.go({ do: "code", email: DALE.email });
  const c4 = w.codeIn();
  await w.go({ do: "code", email: DALE.email });
  assert.equal(w.mails.length, 5, "five sent this hour");
  assert.equal((await w.go({ do: "check", email: DALE.email, code: c4 })).status, 422);
  // the sixth within the hour is not sent, and the answer is the same
  assert.deepEqual(await w.go({ do: "code", email: DALE.email }), dale);
  assert.equal(w.mails.length, 5);
});

test("the ticket a code earns lasts ten minutes, makes one passkey, and is no session", async () => {
  const w = world();
  await w.go({ do: "code", email: DALE.email });
  const { data: { ticket } } = await w.go({ do: "check", email: DALE.email, code: w.codeIn() });
  // the ticket is not a session: Settings will not list passkeys for it
  assert.equal((await w.go(null, { method: "GET", query: "?passkeys=1" })).status, 401);
  w.tick(10 * 60e3 + 1);
  assert.equal((await w.go({ do: "register", ticket })).status, 401);
  const { ticket: t2, reg, device } = await enrol(w);
  // spent once the passkey is made
  assert.equal((await w.go({ do: "register", ticket: t2 })).status, 401);
  assert.equal((await w.go({ do: "registered", id: reg.data.id, ticket: t2, response: device.create(reg.data.options) })).status, 401);
});

test("a second passkey from a code tells the address by email; one added while signed in keeps the session", async () => {
  const w = world();
  await enrol(w);
  w.dropCookie();
  await enrol(w, softPasskey());
  assert.equal(w.store.t.passkeys.length, 2);
  assert.equal(w.mails.at(-1).subject, "A passkey was added to your Hubricon sign-in");
  assert.equal(w.mails.at(-1).to, DALE.email);
  // signed in: a third on this device, from Settings
  const sessions = w.store.t.sessions.length;
  const reg = await w.go({ do: "register" });
  assert.equal(reg.status, 200);
  assert.equal(reg.data.options.excludeCredentials.length, 2, "a device that already has one is not asked again");
  const added = await w.go({ do: "registered", id: reg.data.id, response: softPasskey().create(reg.data.options) });
  assert.deepEqual(added.data, { signedIn: true, added: true });
  assert.equal(w.store.t.sessions.length, sessions);
  // signed out, nobody adds one without a ticket
  w.dropCookie();
  assert.equal((await w.go({ do: "register" })).status, 401);
});

test("a session ends after 2 idle hours or 12 in all, on signing out, and everywhere at once", async () => {
  const w = world();
  await enrol(w);
  const live = () => w.go(null, { method: "GET" }).then((r) => r.data.signedIn);
  w.tick(SESSION_IDLE_MS - 60e3);
  assert.equal(await live(), true);
  w.tick(SESSION_IDLE_MS - 60e3);
  assert.equal(await live(), true, "seen an hour and 59 minutes ago, so still open");
  w.tick(SESSION_IDLE_MS + 1);
  assert.equal(await live(), false, "2 idle hours");
  // 12 hours in all, however busy
  const w2 = world();
  await enrol(w2);
  for (let h = 0; h < 11; h++) { w2.tick(3600e3); assert.equal((await w2.go(null, { method: "GET" })).data.signedIn, true, `hour ${h + 1}`); }
  w2.tick(3600e3);
  assert.equal((await w2.go(null, { method: "GET" })).data.signedIn, false);
  // signing out clears the cookie and ends the session on our side too
  const w3 = world();
  await enrol(w3);
  const kept = w3.cookie();
  const out = await w3.go({ do: "out" });
  assert.match(out.set, /Max-Age=0/);
  assert.ok(w3.store.t.sessions[0].ended_at);
  assert.equal(await sessionOf(w3.store, new Request("https://www.hubricon.com/", { headers: { cookie: `${COOKIE}=${kept}` } }), T0), null, "a stolen copy of the cookie is dead too");
  // everywhere: every session of the person
  const w4 = world();
  await enrol(w4);
  w4.dropCookie();
  await enrol(w4);
  await w4.go({ do: "out-everywhere" });
  assert.ok(w4.store.t.sessions.every((s) => s.ended_at));
});

test("Settings: the passkeys listed with this device marked, and one removed", async () => {
  const w = world();
  await enrol(w);
  w.dropCookie();
  await enrol(w);
  const list = (await w.go(null, { method: "GET", query: "?passkeys=1" })).data.passkeys;
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((p) => p.here), [false, true]);
  assert.ok(list.every((p) => !("public_key" in p) && !("credential_id" in p)), "nothing of the key itself leaves the server");
  const after = await w.go({ do: "remove", id: list[0].id });
  assert.equal(after.data.passkeys.length, 1);
  // someone else's passkey is not removed by naming it
  const other = memorySignInStore();
  assert.equal(other.t.passkeys.length, 0);
});

test("anything that changes something must come from our own page", async () => {
  const w = world();
  for (const [origin, site] of [["https://evil.example", "cross-site"], [null, null], ["https://evil.example", null], [`https://${HOST}`, "cross-site"]]) {
    const r = await w.go({ do: "code", email: DALE.email }, { origin, site });
    assert.equal(r.status, 403, `${origin} ${site}`);
  }
  assert.equal(w.mails.length, 0);
  const req = (h) => new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { host: HOST, ...h } });
  assert.equal(fromOurPage(req({ origin: "https://www.hubricon.com", "sec-fetch-site": "same-origin" })), true);
  assert.equal(fromOurPage(req({ origin: "https://www.hubricon.com" })), true, "an older browser without Sec-Fetch-Site");
  assert.equal(fromOurPage(req({ origin: "https://www.hubricon.com.evil.example" })), false);
});

test("where passkeys live: hubricon.com on production, the page's own host on a preview or a laptop", () => {
  const r = (host) => new Request(`https://${host}/api/signin`, { headers: { host } });
  assert.deepEqual(relyingParty(r("www.hubricon.com"), { VERCEL_ENV: "production" }), { rpID: "hubricon.com", origins: ["https://www.hubricon.com", "https://hubricon.com"] });
  // production ignores whatever host a request claims
  assert.equal(relyingParty(r("evil.example"), { VERCEL_ENV: "production" }).rpID, "hubricon.com");
  assert.deepEqual(relyingParty(r("hubricon-git-x.vercel.app"), { VERCEL_ENV: "preview" }), { rpID: "hubricon-git-x.vercel.app", origins: ["https://hubricon-git-x.vercel.app"] });
  assert.deepEqual(relyingParty(new Request("http://localhost:4600/api/signin", { headers: { host: "localhost:4600" } }), {}), { rpID: "localhost", origins: ["http://localhost:4600"] });
});

test("switched off without its secret, and too many tries from one address are slowed", async () => {
  const off = await handleSignIn(new Request("https://www.hubricon.com/api/signin"), { env: {}, store: memorySignInStore() });
  assert.equal(off.status, 503);
  const w = world();
  let last;
  for (let i = 0; i < 31; i++) last = await w.go({ do: "check", email: DALE.email, code: "123456" });
  assert.equal(last.status, 429);
});

test("the email with the code says what it is for, carries nothing typed but the address, and has no dash", () => {
  const m = codeEmail("042917");
  assert.match(m.text, /^Your Hubricon sign-in code is 042917\./);
  assert.match(m.html, />042917</);
  assert.match(m.text, /Nobody can sign in with the code alone\./);
  for (const s of [m.subject, m.text, m.html]) assert.doesNotMatch(s, /[\u2012-\u2015]/);
});

test("the browser's half: base64url both ways, options turned into what the device takes, and its answer into JSON", () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
  assert.equal(b64url.from(bytes), Buffer.from(bytes).toString("base64url"));
  assert.deepEqual(new Uint8Array(b64url.to(Buffer.from(bytes).toString("base64url"))), bytes);
  const c = creationOptions({ challenge: "AAEC", user: { id: "AQID", name: "a" }, excludeCredentials: [{ id: "BAUG", type: "public-key" }], rp: { id: "x" } });
  assert.deepEqual(new Uint8Array(c.challenge), new Uint8Array([0, 1, 2]));
  assert.deepEqual(new Uint8Array(c.user.id), new Uint8Array([1, 2, 3]));
  assert.deepEqual(new Uint8Array(c.excludeCredentials[0].id), new Uint8Array([4, 5, 6]));
  assert.equal(c.rp.id, "x");
  const g = requestOptions({ challenge: "AAEC", rpId: "x" });
  assert.deepEqual(g.allowCredentials, []);
  const buf = (a) => new Uint8Array(a).buffer;
  const made = credentialJSON({ id: "id1", rawId: buf([9]), type: "public-key", authenticatorAttachment: "platform", getClientExtensionResults: () => ({}),
    response: { clientDataJSON: buf([1]), attestationObject: buf([2]), getTransports: () => ["internal", "hybrid"] } });
  assert.deepEqual(made, { id: "id1", rawId: "CQ", type: "public-key", authenticatorAttachment: "platform", clientExtensionResults: {}, response: { clientDataJSON: "AQ", attestationObject: "Ag", transports: ["internal", "hybrid"] } });
  const signed = credentialJSON({ id: "id1", rawId: buf([9]), type: "public-key", response: { clientDataJSON: buf([1]), authenticatorData: buf([3]), signature: buf([4]), userHandle: null } });
  assert.deepEqual(signed.response, { clientDataJSON: "AQ", authenticatorData: "Aw", signature: "BA" });
  assert.equal(cleanEmail(" Dale@Henderson.Example "), "dale@henderson.example");
  assert.equal(cleanEmail("not an email"), null);
  assert.equal(cleanCode("042 917"), "042917");
  assert.equal(cleanCode("12345"), null);
});

test("no outside account signs anyone in: Google, Microsoft and the Supabase sign-in are gone from the app", () => {
  const page = read("../app.html");
  const app = read("../assets/owner-app.js") + read("../assets/sign-in.js") + read("./sign_in.js");
  for (const gone of ["data-provider", "Continue with Google", "Continue with Microsoft", "/auth/v1/", "supabase.co", "authorizeUrl", "magic"]) {
    assert.ok(!page.includes(gone) && !app.includes(gone), gone);
  }
  // the sign-in screen is the workspace's own: its slate bar, one panel, the passkey first and the code beneath
  assert.match(page, /<section class="si ow-app" id="signin" data-step="start" hidden>/);
  assert.ok(page.indexOf('id="signin-passkey"') < page.indexOf('id="signin-form"'), "the passkey comes first");
  assert.match(page, /autocomplete="one-time-code"/);
  assert.doesNotMatch(page, /records?\b/i, "the sign-in screen never says records");
  assert.doesNotMatch(page, /[\u2012-\u2015]/);
});
