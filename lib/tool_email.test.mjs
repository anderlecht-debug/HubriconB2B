import { test } from "node:test";
import assert from "node:assert/strict";
import { sendResend } from "./tool_email.js";

test("sendResend reports Resend's answer and never throws", async () => {
  // live sending, once TEST_MODE is off (test mode has its own tests in lib/test_mode.test.mjs)
  const live = { TEST_MODE: "off" };
  const calls = [];
  const okFetch = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, json: async () => ({ id: "re_123" }) }; };
  const r = await sendResend({ apiKey: "k", from: "Hagen <h@hubricon.com>", to: "a@b.co", replyTo: "h@hubricon.com", subject: "s", text: "t", html: "<p>t</p>", fetchImpl: okFetch, env: live });
  assert.deepEqual(r, { ok: true, status: 200, id: "re_123" });
  const sent = JSON.parse(calls[0].init.body);
  assert.deepEqual(sent.to, ["a@b.co"]); assert.equal(sent.reply_to, "h@hubricon.com");
  const bad = await sendResend({ apiKey: "k", from: "f", to: "t", subject: "s", text: "t", env: live, fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ message: "domain not verified" }) }) });
  assert.deepEqual(bad, { ok: false, status: 403, error: "domain not verified" });
  const none = await sendResend({ env: live, apiKey: "", from: "f", to: "t", subject: "s", text: "t" });
  assert.equal(none.ok, false);
  const boom = await sendResend({ env: live, apiKey: "k", from: "f", to: "t", subject: "s", text: "t", fetchImpl: async () => { throw new Error("offline"); } });
  assert.equal(boom.error, "offline");
});
