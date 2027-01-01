// The MCP protocol layer (lib/mcp/protocol.js) on its own, with a toy server: version
// negotiation, every method, notifications, batches, the HTTP edges, and how a tool's failure
// reaches the AI.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { ASSUMED, ERR, ToolError, VERSIONS, answer, kindOfMessage, negotiate, preflight, readBody, respond, toolResult, versionOf } from "./protocol.js";

const heard = [];
const server = {
  info: { name: "toy", version: "0.0.1" },
  instructions: (ctx) => `hello ${ctx.client?.company_name ?? "nobody"}`,
  tools: [
    { name: "echo", description: "Echo.", inputSchema: { type: "object", properties: { say: { type: "string", maxLength: 5 } }, required: ["say"], additionalProperties: false },
      annotations: { readOnlyHint: true }, run: (a) => ({ text: a.say, data: { said: a.say } }) },
    { name: "ask", also: { query: "question", words: "question" }, description: "Ask.", inputSchema: { type: "object", properties: { question: { type: "string" } }, required: ["question"], additionalProperties: false }, run: (a) => ({ text: a.question }) },
    { name: "refuse", description: "A ToolError.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, run: () => { throw new ToolError("Use echo instead."); } },
    { name: "crash", description: "A bug.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, run: () => { throw new Error("secret detail"); } },
  ],
  prompts: [{ name: "p", description: "A prompt.", arguments: [{ name: "who", required: true }], messages: (a) => `hi ${a.who}` }],
  resources: [{ uri: "toy://r", name: "r", description: "A resource.", mimeType: "text/markdown", text: () => "# r" }],
  onError: (err, where) => heard.push({ message: err.message, where }),
  failedText: "Could not answer.",
};
const ctx = { version: "2025-06-18", client: { company_name: "Acme" } };
const req = (method, params, id = 1) => ({ jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) });
const post = (body, headers = {}) => new Request("https://x/mcp", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

test("a client asking for a version it is offered gets it; any other gets the newest", () => {
  for (const v of VERSIONS) assert.equal(negotiate(v), v);
  assert.equal(negotiate("2099-01-01"), VERSIONS[0]);
  assert.equal(negotiate(undefined), VERSIONS[0]);
});

test("initialize names the server, its three capabilities and its instructions for the signed-in client", async () => {
  const r = await answer(server, req("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "c", version: "1" } }), ctx);
  assert.equal(r.result.protocolVersion, "2025-03-26");
  assert.deepEqual(Object.keys(r.result.capabilities).sort(), ["prompts", "resources", "tools"]);
  assert.equal(r.result.serverInfo.name, "toy");
  assert.equal(r.result.instructions, "hello Acme");
});

test("a server that offers no prompts does not say it does, and lists none when asked", async () => {
  const bare = { ...server, prompts: [] };
  const r = await answer(bare, req("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "c", version: "1" } }), ctx);
  assert.deepEqual(Object.keys(r.result.capabilities).sort(), ["resources", "tools"]);
  assert.deepEqual((await answer(bare, req("prompts/list"), ctx)).result.prompts, []);
  assert.equal((await answer(bare, req("prompts/get", { name: "p" }), ctx)).error.code, ERR.PARAMS);
});

test("messages are told apart: request, notification, a client's answer, and broken", () => {
  assert.equal(kindOfMessage(req("ping")), "request");
  assert.equal(kindOfMessage({ jsonrpc: "2.0", method: "notifications/initialized" }), "notification");
  assert.equal(kindOfMessage({ jsonrpc: "2.0", id: 4, result: {} }), "response");
  assert.equal(kindOfMessage({ jsonrpc: "1.0", id: 1, method: "ping" }), "invalid");
  assert.equal(kindOfMessage({ jsonrpc: "2.0", id: null, method: "ping" }), "invalid");
  assert.equal(kindOfMessage([]), "invalid");
});

test("tools/list shows each tool's card; its title travels once: as title from 2025-06-18, in its annotations before", async () => {
  const r = await answer(server, req("tools/list"), ctx);
  assert.deepEqual(r.result.tools.map((t) => t.name), ["echo", "ask", "refuse", "crash"]);
  assert.deepEqual(r.result.tools[0].annotations, { readOnlyHint: true });
  assert.ok(!("run" in r.result.tools[0]));
  const titled = { ...server, tools: [{ ...server.tools[0], title: "Echo it" }] };
  const now = (await answer(titled, req("tools/list"), { ...ctx, version: "2025-06-18" })).result.tools[0];
  assert.equal(now.title, "Echo it");
  assert.deepEqual(now.annotations, { readOnlyHint: true });
  const then = (await answer(titled, req("tools/list"), { ...ctx, version: "2025-03-26" })).result.tools[0];
  assert.equal(then.title, undefined);
  assert.deepEqual(then.annotations, { title: "Echo it", readOnlyHint: true });
});

test("one copy of a tool's answer: the text alone, plus structuredContent from 2025-06-18; never the data again as a JSON text block", () => {
  const out = { text: "hi", data: { a: 1 } };
  assert.deepEqual(toolResult(out, "2025-06-18"), { content: [{ type: "text", text: "hi" }], structuredContent: { a: 1 } });
  assert.deepEqual(toolResult(out, "2025-11-25"), { content: [{ type: "text", text: "hi" }], structuredContent: { a: 1 } });
  assert.deepEqual(toolResult(out, "2025-03-26"), { content: [{ type: "text", text: "hi" }] });
  assert.deepEqual(toolResult(out, "2024-11-05"), { content: [{ type: "text", text: "hi" }] });
  assert.deepEqual(toolResult({ text: "no data" }, "2025-06-18"), { content: [{ type: "text", text: "no data" }] });
  // pictures come after the words, each under the line that says what it is of
  assert.deepEqual(toolResult({ text: "hi", pictures: [{ says: "Picture 1 of 1: the screen", type: "image/png", data: "iVBORw0KGgo=" }] }, "2025-06-18"), { content: [{ type: "text", text: "hi" }, { type: "text", text: "Picture 1 of 1: the screen" }, { type: "image", data: "iVBORw0KGgo=", mimeType: "image/png" }] });
  assert.deepEqual(toolResult({ text: "refused", data: { a: 1 } }, "2025-06-18", true), { content: [{ type: "text", text: "refused" }], isError: true, structuredContent: { a: 1 } });
});

test("arguments that break the schema come back as a tool error naming every problem, and the tool never runs", async () => {
  const r = await answer(server, req("tools/call", { name: "echo", arguments: { say: "far too long", extra: 1 } }), ctx);
  assert.equal(r.result.isError, true);
  const text = r.result.content[0].text;
  assert.match(text, /echo was not run/);
  assert.match(text, /say: at most 5 characters/);
  assert.match(text, /extra: not a field this tool takes/);
});

test("an unknown tool is a protocol error that lists the tools", async () => {
  const r = await answer(server, req("tools/call", { name: "nope", arguments: {} }), ctx);
  assert.equal(r.error.code, ERR.PARAMS);
  assert.match(r.error.message, /echo, ask, refuse, crash/);
});

test("a ToolError reaches the AI word for word; a bug reaches it without its detail, and onError hears it", async () => {
  const refused = await answer(server, req("tools/call", { name: "refuse", arguments: {} }), ctx);
  assert.deepEqual(refused.result, { content: [{ type: "text", text: "Use echo instead." }], isError: true });
  heard.length = 0;
  const crashed = await answer(server, req("tools/call", { name: "crash", arguments: {} }), ctx);
  assert.deepEqual(crashed.result, { content: [{ type: "text", text: "Could not answer." }], isError: true });
  assert.doesNotMatch(JSON.stringify(crashed), /secret detail/);
  assert.deepEqual(heard, [{ message: "secret detail", where: "tools/call crash" }]);
});

test("prompts and resources list and open; a missing one is named", async () => {
  assert.equal((await answer(server, req("prompts/list"), ctx)).result.prompts[0].name, "p");
  const p = await answer(server, req("prompts/get", { name: "p", arguments: { who: "Sam" } }), ctx);
  assert.equal(p.result.messages[0].content.text, "hi Sam");
  assert.equal((await answer(server, req("prompts/get", { name: "p", arguments: {} }), ctx)).error.code, ERR.PARAMS);
  const r = await answer(server, req("resources/read", { uri: "toy://r" }), ctx);
  assert.deepEqual(r.result.contents, [{ uri: "toy://r", mimeType: "text/markdown", text: "# r" }]);
  assert.equal((await answer(server, req("resources/read", { uri: "toy://none" }), ctx)).error.code, -32002);
  assert.deepEqual((await answer(server, req("resources/templates/list"), ctx)).result, { resourceTemplates: [] });
});

test("an unknown method is -32601; ping is an empty result", async () => {
  assert.equal((await answer(server, req("sampling/createMessage"), ctx)).error.code, ERR.METHOD);
  assert.deepEqual((await answer(server, req("ping"), ctx)).result, {});
});

test("a notification alone is 202 with no body; a batch answers its requests only", async () => {
  const note = await respond(server, { jsonrpc: "2.0", method: "notifications/initialized" }, ctx);
  assert.equal(note.status, 202);
  assert.equal(await note.text(), "");
  const batch = await respond(server, [req("ping", undefined, 1), { jsonrpc: "2.0", method: "notifications/initialized" }, req("tools/list", undefined, 2)], ctx);
  assert.equal(batch.status, 200);
  assert.deepEqual((await batch.json()).map((m) => m.id), [1, 2]);
  assert.equal((await respond(server, [], ctx)).status, 400);
});

test("a message that is not JSON-RPC is a 400 with an invalid-request error", async () => {
  const res = await respond(server, { hello: "world" }, ctx);
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, ERR.INVALID_REQUEST);
});

test("the HTTP edges: no stream on GET, no session to DELETE, a preflight for browsers", async () => {
  for (const method of ["GET", "DELETE"]) {
    const res = preflight(new Request("https://x/mcp", { method }));
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("allow"), "POST, OPTIONS");
  }
  const opt = preflight(new Request("https://x/mcp", { method: "OPTIONS" }));
  assert.equal(opt.status, 204);
  assert.match(opt.headers.get("access-control-allow-headers"), /Authorization/);
  assert.equal(preflight(post(req("ping"))), null);
});

test("a body that is not JSON, not sent as JSON, or too large is refused before anything runs", async () => {
  assert.equal((await readBody(post("{not json"), 1000)).refused.status, 400);
  assert.equal((await readBody(new Request("https://x/mcp", { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" }), 1000)).refused.status, 415);
  const big = await readBody(post({ jsonrpc: "2.0", id: 1, method: "ping", params: { pad: "x".repeat(2000) } }), 1000);
  assert.equal(big.refused.status, 413);
  assert.deepEqual((await readBody(post(req("ping")), 1000)).body, req("ping"));
});

test("the version: from the header after initialize, negotiated during it, assumed 2025-03-26 without either", () => {
  assert.equal(versionOf(post(req("ping"), { "mcp-protocol-version": "2025-06-18" }), req("ping")).version, "2025-06-18");
  assert.equal(versionOf(post(req("ping")), req("ping")).version, ASSUMED);
  const init = req("initialize", { protocolVersion: "2025-11-25" });
  assert.equal(versionOf(post(init), init).version, "2025-11-25");
  assert.equal(versionOf(post(req("ping"), { "mcp-protocol-version": "1999-01-01" }), req("ping")).refused.status, 400);
});

test("an argument under the other obvious name is taken; ours wins, two of them are a problem to fix, and the card doesn't list them", async () => {
  const call = async (args) => (await answer(server, req("tools/call", { name: "ask", arguments: args }), ctx)).result;
  assert.equal((await call({ query: "how much" })).content[0].text, "how much");
  for (const args of [{ query: "a", question: "b" }, { query: "a", words: "b" }, { wat: "a" }]) assert.equal((await call(args)).isError, true, JSON.stringify(args));
  assert.doesNotMatch(JSON.stringify((await answer(server, req("tools/list"), ctx)).result), /"also"/);
});
