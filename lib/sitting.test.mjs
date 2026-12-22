// A setup sitting (lib/sitting.js): what the token is, when it stops, and what it may do at /api/owner.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { SITTING_HOURS, SITTING_SCHEME, mayInSitting, readSitting, sittingToken, sittingUntil } from "./sitting.js";
import { meetToken, readMeetToken } from "./meet_token.js";
import { uploadToken } from "./checkout.js";

const SECRET = "a-secret-for-the-test";
const CLIENT = "22222222-2222-4222-8222-222222222222";
const T0 = new Date("2026-12-04T15:00:00Z");
const until = T0.getTime() + 60 * 60 * 1000;

test("a sitting ends two hours after the card page was opened, however often it is asked for", () => {
  assert.equal(SITTING_HOURS, 2);
  const opened = Math.floor(T0.getTime() / 1000);
  assert.equal(sittingUntil({ created: opened }), T0.getTime() + 2 * 60 * 60 * 1000);
  // a session that carries no time gets none: there is nothing to count from
  for (const s of [null, {}, { created: 0 }, { created: "soon" }]) assert.equal(sittingUntil(s), null);
});

test("the token opens for the client it names until its moment, and for nobody after", () => {
  const token = sittingToken(SECRET, { clientId: CLIENT, until });
  assert.match(token, /^[A-Za-z0-9_-]{60,600}$/, "it travels after a # as it is");
  assert.ok(!token.includes(CLIENT.replace(/-/g, "")) && !token.includes(CLIENT), "the client is never readable in it");
  assert.deepEqual(readSitting(SECRET, token, { now: T0 }), { clientId: CLIENT, until });
  assert.deepEqual(readSitting(SECRET, token, { now: new Date(until - 1000) }), { clientId: CLIENT, until });
  assert.equal(readSitting(SECRET, token, { now: new Date(until) }), null, "at its moment it has ended");
  assert.equal(readSitting(SECRET, token, { now: new Date(until + 86400000) }), null);
  // two tokens for the same sitting differ (a fresh nonce), and both open
  const again = sittingToken(SECRET, { clientId: CLIENT, until });
  assert.notEqual(again, token);
  assert.equal(readSitting(SECRET, again, { now: T0 }).clientId, CLIENT);
  // a client id that is not a uuid is carried as it is
  assert.equal(readSitting(SECRET, sittingToken(SECRET, { clientId: "c-1", until }), { now: T0 }).clientId, "c-1");
});

test("a token that was changed, made up, or sealed with another secret opens nothing", () => {
  const token = sittingToken(SECRET, { clientId: CLIENT, until });
  assert.equal(readSitting("another-secret", token, { now: T0 }), null);
  assert.equal(readSitting("", token, { now: T0 }), null);
  assert.equal(readSitting(null, token, { now: T0 }), null);
  for (let i = 0; i < token.length; i += 7) {
    const c = token[i] === "A" ? "B" : "A";
    assert.equal(readSitting(SECRET, token.slice(0, i) + c + token.slice(i + 1), { now: T0 }), null, `changed at ${i}`);
  }
  // one more character on the end, which a lenient decoder would drop: only the token as it was made opens
  for (const tail of ["A", "Q", "-", "_", "AA"]) assert.equal(readSitting(SECRET, token + tail, { now: T0 }), null, `with ${tail} added`);
  for (const bad of ["", "x", "a".repeat(64), "a".repeat(700), token + "=", `${token} `, null, undefined, 7, {}, [token]]) {
    assert.equal(readSitting(SECRET, bad, { now: T0 }), null, String(bad).slice(0, 20));
  }
  assert.throws(() => sittingToken("", { clientId: CLIENT, until }), /CHECKOUT_TOKEN_SECRET/);
  assert.throws(() => sittingToken(SECRET, { clientId: "", until }), /names a client/);
  assert.throws(() => sittingToken(SECRET, { clientId: CLIENT, until: NaN }), /names a client/);
});

test("no other link made from the same secret is a sitting, and a sitting is none of them", () => {
  const meet = meetToken(SECRET, { id: CLIENT, startsAt: T0.toISOString() });
  assert.equal(readSitting(SECRET, meet, { now: T0 }), null, "a Meet's file link");
  assert.equal(readSitting(SECRET, uploadToken(SECRET, "cs_test_a1b2c3d4e5f6"), { now: T0 }), null, "an upload link");
  assert.equal(readMeetToken(SECRET, sittingToken(SECRET, { clientId: CLIENT, until }), { now: T0 }), null);
  // those differ in shape as well, so the shape alone would refuse them. What keeps them apart is the key: a sitting's
  // own words, in a sitting's own layout, sealed with the key of any other link or with the secret itself, opens nothing
  const sealedWith = (key) => {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", key, iv);
    const body = Buffer.concat([c.update(JSON.stringify({ c: CLIENT, u: Math.floor(until / 1000) }), "utf8"), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
  };
  const labelled = (label) => createHmac("sha256", SECRET).update(label).digest();
  assert.deepEqual(readSitting(SECRET, sealedWith(labelled("sitting:setup")), { now: T0 }), { clientId: CLIENT, until }, "the helper seals as the module does");
  for (const label of ["meet:file-link", "upload:", "billing:", "sitting", "sitting:", ""]) {
    assert.equal(readSitting(SECRET, sealedWith(labelled(label)), { now: T0 }), null, `sealed with the key labelled "${label}"`);
  }
  assert.equal(readSitting(SECRET, sealedWith(createHash("sha256").update(SECRET).digest()), { now: T0 }), null, "sealed with the secret itself");
  assert.equal(readSitting("another-secret", sealedWith(labelled("sitting:setup")), { now: T0 }), null);
});

test("a sitting may set up and look; what lasts, moves money, or exports waits for the sign-in", () => {
  assert.equal(SITTING_SCHEME, "Sitting");
  const url = (q = "") => `https://www.hubricon.com/api/owner${q}`;
  // looking
  for (const q of ["", "?account=Joe%27s%20Diner", "?plan=1", "?push=1"]) assert.equal(mayInSitting("GET", url(q)), true, q);
  for (const q of ["?record=download", "?orders=csv", "?account=x&record=download", "?anything=1"]) assert.equal(mayInSitting("GET", url(q)), false, q);
  // setup's own answers
  for (const body of [{ file: { name: "invoices.csv", text: "a,b" } }, { bank: { tools: "" } }, { skip: "bank" }, { map: true }, { open: true },
    { open: true, account: "Joe's Diner" }]) {
    assert.equal(mayInSitting("POST", url(), body), true, JSON.stringify(body).slice(0, 40));
  }
  for (const body of [{ mcp: { do: "key" } }, { push: { subscription: {} } }, { plan: { do: "cancel" } }, { plan: { do: "card" } }, { ordering: { do: "link" } },
    { booking: { do: "add" } }, { bookingTypes: ["delivery"] }, { takeover: "Ledgerline" }, { answer: { call: "c1", do: "yes" } },
    // the limits and the share button went with Hubris's own moves (2026-12-20)
    { rules: {} }, { shared: "Joe's Diner" },
    // the Ask box and the cards went with the three rooms (2026-12-12); a list taken out lasts, so it waits for the sign-in
    { ask: "who is slipping?" }, { tap: "attack" }, { textOrder: { do: "read", text: "x" } }, { own: { do: "drop", name: "x" } }, { own: { do: "keep", key: "p:pay" } }, { gap: { do: "say", words: "x" } }, { join: { key: "x", yes: true } },
    { file: { name: "x", text: "y" }, mcp: { do: "key" } }, { account: "Joe's Diner" }, {}, null, [], "open", 1]) {
    assert.equal(mayInSitting("POST", url(), body), false, JSON.stringify(body));
  }
  for (const method of ["PUT", "DELETE", "PATCH"]) assert.equal(mayInSitting(method, url(), { open: true }), false, method);
});
