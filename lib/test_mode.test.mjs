// TEST_MODE: nothing reaches a real person or a real card until Hagen turns it off.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isTestMode, routeEmail, stripeEnv, stripeKey } from "./test_mode.js";
import { sendResend } from "./tool_email.js";

test("test mode is on unless TEST_MODE is exactly off", () => {
  assert.equal(isTestMode({}), true);
  assert.equal(isTestMode({ TEST_MODE: "on" }), true);
  assert.equal(isTestMode({ TEST_MODE: "false" }), true);
  assert.equal(isTestMode({ TEST_MODE: " OFF " }), false);
});

test("in test mode Stripe gets a test key only, and a live key is refused", () => {
  assert.equal(stripeKey({ STRIPE_SECRET_KEY: "sk_live_abc" }), null);
  assert.equal(stripeKey({ STRIPE_SECRET_KEY: "sk_live_abc", STRIPE_TEST_SECRET_KEY: "sk_test_xyz" }), "sk_test_xyz");
  assert.equal(stripeKey({ STRIPE_SECRET_KEY: "sk_test_123" }), "sk_test_123");
  assert.equal(stripeEnv({ STRIPE_SECRET_KEY: "sk_live_abc" }).STRIPE_SECRET_KEY, undefined);
  // live, once Hagen flips it
  assert.equal(stripeKey({ TEST_MODE: "off", STRIPE_SECRET_KEY: "sk_live_abc" }), "sk_live_abc");
});

test("in test mode every email goes to FOUNDER_EMAIL, naming who it was meant for", async () => {
  assert.deepEqual(routeEmail({ to: "owner@example.com", subject: "Hi" }, { FOUNDER_EMAIL: "f@example.com" }), { to: "f@example.com", subject: "[TEST, meant for owner@example.com] Hi" });
  const sent = [];
  const fetchImpl = async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: "x" }) }; };
  const r = await sendResend({ apiKey: "re_x", from: "a@b.c", to: "owner@example.com", subject: "Hi", text: "t", fetchImpl, env: { FOUNDER_EMAIL: "f@example.com" } });
  assert.ok(r.ok);
  assert.deepEqual(sent[0].to, ["f@example.com"]);
  assert.match(sent[0].subject, /meant for owner@example\.com/);
  // with no FOUNDER_EMAIL, nothing is sent at all
  const none = await sendResend({ apiKey: "re_x", from: "a@b.c", to: "owner@example.com", subject: "Hi", text: "t", fetchImpl, env: {} });
  assert.equal(none.ok, false);
  assert.equal(sent.length, 1);
});
