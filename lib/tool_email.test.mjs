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

test("a message sent again under its own name is one message: Resend is told the name, and its answer is read right", async () => {
  const answer = (status, name) => async () => new Response(JSON.stringify({ name, message: name }), { status });
  const send = (fetchImpl, once = "push:1", to = "t") => sendResend({ apiKey: "k", from: "f", to, subject: "s", text: "t", env: { TEST_MODE: "off" }, once, fetchImpl });
  const seen = [], ok = async (_u, o) => { seen.push(o.headers["idempotency-key"]); return new Response("{}", { status: 200 }); };
  await send(ok); await send(ok); await send(ok, null); await send(ok, "push:1", "put@right.example");
  assert.match(seen[0], /^push:1:/); assert.equal(seen[1], seen[0]); assert.equal(seen[2], undefined);
  assert.notEqual(seen[3], seen[0], "an address put right in between is another message");
  assert.equal((await send(answer(409, "invalid_idempotent_request"))).ok, true, "the first one went, in words written an hour earlier");
  assert.equal((await send(answer(409, "invalid_idempotent_request"), null)).ok, false);
  assert.equal((await send(answer(409, "concurrent_idempotent_requests"))).ok, false, "not finished yet: asked again later");
});
