// POST /mcp end to end with a fake database (lib/mcp/fixtures.mjs): the key, the plan's state,
// the switch, the rate limit, what reaches the database, and that one client's words never reach
// another client's answers, through any of its blocks.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, KEY_GONE, MARKER_B, fakeDb } from "./fixtures.mjs";

const NOW = () => new Date("2026-11-30T18:00:00Z");
let n = 0;

function post(body, { key = KEY_A, link = false, headers = {} } = {}) {
  const url = link && key ? `https://www.hubricon.com/api/mcp?k=${key}` : "https://www.hubricon.com/api/mcp";
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(key && !link ? { authorization: `Bearer ${key}` } : {}), ...headers },
    body: JSON.stringify(body),
  });
}
const rpc = (method, params) => ({ jsonrpc: "2.0", id: ++n, method, ...(params ? { params } : {}) });
const tool = (name, args = {}) => rpc("tools/call", { name, arguments: args });

async function call(body, opts = {}, deps = {}) {
  const db = deps.db ?? fakeDb(deps.dbOpts);
  const errors = [];
  const res = await handleMcp(post(body, opts), {
    env: ENV, makeDb: () => db, now: NOW, limiter: deps.limiter ?? new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
    ipLimiter: deps.ipLimiter ?? new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
    onError: (err, where) => errors.push(`${where}: ${err.message}`), ...deps.extra,
  });
  const text = await res.text();
  return { res, status: res.status, json: text ? JSON.parse(text) : null, db, errors };
}

test("no key: 401 with a Bearer challenge and how to sign in", async () => {
  const { status, res, json } = await call(rpc("initialize", {}), { key: null });
  assert.equal(status, 401);
  assert.match(res.headers.get("www-authenticate"), /^Bearer realm="Hubricon", error="invalid_request"/);
  assert.match(json.error.message, /Authorization: Bearer hbr_mcp_/);
});

test("something that is not a Hubricon key never reaches the database", async () => {
  const { status, db } = await call(rpc("ping"), { key: "sk_live_somethingelse" });
  assert.equal(status, 401);
  assert.equal(db.calls.length, 0);
});

test("a revoked, replaced or expired key: 401, and it says how to get a new one", async () => {
  const { status, json } = await call(rpc("ping"), { key: KEY_GONE });
  assert.equal(status, 401);
  assert.match(json.error.message, /replaced, revoked or has expired/);
});

test("the key works in the header and in the link, the same way", async () => {
  for (const link of [false, true]) {
    const { status, json } = await call(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }), { link });
    assert.equal(status, 200);
    assert.match(json.result.instructions, /connected to Made-Up Goods \(test\)\./);
  }
});

test("the database sees the key's hash, the method and the tool's name: never the key, never the arguments", async () => {
  const { db, status, json } = await call(tool("query", { table: "accounts", where: [{ field: "account", op: "contains", value: "QUOKKA-ONLY-IN-THE-ARGUMENTS" }] }));
  assert.equal(status, 200);
  assert.equal(json.result.isError, undefined, json.result.content[0].text);
  const sent = JSON.stringify(db.calls);
  assert.doesNotMatch(sent, new RegExp(KEY_A));
  assert.doesNotMatch(sent, /QUOKKA/, "a query is worked out here, never sent to the database");
  assert.deepEqual(db.calls.map((c) => c.name), ["mcp_auth", "mcp_hubris"]);
  assert.deepEqual(Object.keys(db.calls[0].args).sort(), ["p_method", "p_tool", "p_token_hash"].sort());
  assert.deepEqual(Object.keys(db.calls[1].args), ["p_token_hash"]);
  assert.match(db.calls[0].args.p_token_hash, /^[0-9a-f]{64}$/);
  assert.equal(db.calls[0].args.p_method, "tools/call");
  assert.equal(db.calls[0].args.p_tool, "query");
});

test("a plan that is not running (churned, declined): 403, the connector is off, and the export is still theirs", async () => {
  for (const status of ["churned", "declined"]) {
    const r = await call(tool("my_proof"), {}, { dbOpts: { status } });
    assert.equal(r.status, 403, status);
    assert.match(r.json.error.message, /is not running.*export is yours/, status);
  }
  for (const status of ["pending", "active", "past_due"]) assert.equal((await call(tool("my_proof"), {}, { dbOpts: { status } })).status, 200, status);
});

test("one address rotating made-up keys is stopped before the database is asked", async () => {
  const ipLimiter = new SlidingWindow({ limit: 2, windowMs: 60_000 });
  const db = fakeDb();
  const fake = (c) => `hbr_mcp_${c.repeat(32)}`;
  assert.equal((await call(rpc("ping"), { key: fake("x") }, { ipLimiter, db })).status, 401);
  assert.equal((await call(rpc("ping"), { key: fake("y") }, { ipLimiter, db })).status, 401);
  const third = await call(rpc("ping"), { key: fake("z") }, { ipLimiter, db });
  assert.equal(third.status, 429);
  assert.match(third.json.error.message, /from this address/);
  assert.equal(db.calls.length, 2);
});

test("before the migration, or without a database, it says it is not switched on: 503", async () => {
  assert.equal((await call(rpc("ping"), {}, { dbOpts: { missing: true } })).status, 503);
  const res = await handleMcp(post(rpc("ping")), { env: {}, makeDb: () => fakeDb(), now: NOW });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error.message, /not switched on yet/);
});

test("more than the limit on one key: 429 with Retry-After, and other keys are untouched", async () => {
  const limiter = new SlidingWindow({ limit: 2, windowMs: 60_000 });
  assert.equal((await call(rpc("ping"), {}, { limiter })).status, 200);
  assert.equal((await call(rpc("ping"), {}, { limiter })).status, 200);
  const third = await call(rpc("ping"), {}, { limiter });
  assert.equal(third.status, 429);
  assert.ok(Number(third.res.headers.get("retry-after")) >= 1);
  assert.equal((await call(rpc("ping"), { key: KEY_B }, { limiter })).status, 200);
});

test("a bad MCP-Protocol-Version is refused; a good one shapes the answer", async () => {
  assert.equal((await call(rpc("ping"), { headers: { "mcp-protocol-version": "1999-01-01" } })).status, 400);
  const newer = await call(tool("my_proof"), { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.ok(newer.json.result.structuredContent);
  const older = await call(tool("my_proof"), { headers: { "mcp-protocol-version": "2024-11-05" } });
  assert.equal(older.json.result.structuredContent, undefined);
  assert.equal(older.json.result.content.length, 1, "one copy: the readable text carries the whole answer");
  assert.equal(newer.json.result.content.length, 1, "no JSON copy beside structuredContent");
});

/** Each of the nine, asked with arguments that make it answer: the reads, and the writes that keep something. */
const EVERY = [
  ["describe", {}],
  ["query", { table: "invoice_lines", group_by: ["account"], measures: [{ op: "sum", field: "amount_usd" }], limit: 200 }],
  ["query", { table: "items", limit: 200 }],
  ["readings", { which: ["slipping", "lapsed", "stale_prices", "slow_payers", "stock"] }],
  ["my_proof", {}],
  ["try_list", { name: "Quiet ones", asked: "who has gone quiet", measure: "days_since_order", op: "over", value: 7 }],
  ["keep_list", { name: "Big spenders", asked: "who spends most", query: { table: "accounts", sort: [{ by: "spend_usd", dir: "desc" }], limit: 5 } }],
  ["drop_list", { name: "Big spenders" }],
  ["ask_for_a_part", { words: "Show me my delivery routes on a map" }],
];

test("one client's words never reach another client's answers, whichever of its blocks asks", async () => {
  const db = fakeDb();
  for (const [name, args] of EVERY) {
    const { json } = await call(tool(name, args), { key: KEY_A }, { db });
    assert.ok(json.result, `${name}: answered`);
    assert.doesNotMatch(JSON.stringify(json), new RegExp(MARKER_B), name);
  }
  // B's own answers carry B's words, and none of A's
  const b = await call(tool("query", { table: "accounts", limit: 200 }), { key: KEY_B }, { db });
  assert.match(JSON.stringify(b.json), new RegExp(MARKER_B));
  assert.doesNotMatch(JSON.stringify(b.json), /Henderson|Acme Foods|Joe's Diner/);
  const rec = await call(tool("my_proof"), { key: KEY_B }, { db });
  assert.match(JSON.stringify(rec.json), new RegExp(MARKER_B));
  assert.doesNotMatch(JSON.stringify(rec.json), /Raise SKU-1/);
  // B cannot open A's call by naming it, nor read A's account by name
  const reach = await call(tool("my_proof", { call: "d0000001" }), { key: KEY_B }, { db });
  assert.equal(reach.json.result.isError, true);
  assert.doesNotMatch(JSON.stringify(reach.json), /Raise SKU-1/);
  const acme = await call(tool("readings", { which: ["account"], account: "Acme Foods" }), { key: KEY_B }, { db });
  assert.equal(acme.json.result.isError, true);
  assert.doesNotMatch(acme.json.result.content[0].text.replace('"Acme Foods"', ""), /Henderson|Acme/);
  // what B keeps is B's: a list B keeps never shows in A's describe, and B's words for a part are stored as B's
  await call(tool("keep_list", { name: `${MARKER_B} list`, asked: "mine", reading: "slipping" }), { key: KEY_B }, { db });
  await call(tool("ask_for_a_part", { words: `${MARKER_B} wants a map` }), { key: KEY_B }, { db });
  const a = await call(tool("describe"), { key: KEY_A }, { db });
  assert.doesNotMatch(JSON.stringify(a.json), new RegExp(MARKER_B));
  assert.deepEqual(db.asks.map((x) => [x.client_id.slice(0, 2), x.words.includes(MARKER_B)]), [["a1", false], ["b2", true]]);
});

test("when the proof cannot be read the AI is told plainly, and the log gets the reason without the arguments", async () => {
  const { json, errors } = await call(tool("my_proof"), {}, { dbOpts: { failRecord: true } });
  assert.equal(json.result.isError, true);
  assert.match(json.result.content[0].text, /could not answer just now\. Nothing was changed/);
  assert.deepEqual(errors, ["tools/call my_proof: mcp_proof: connection reset"]);
});

test("a query that names a field the table does not have is refused, plainly, and never written to the log", async () => {
  const { errors, json, db } = await call(tool("query", { table: "orders", where: [{ field: "colour", op: "=", value: "red" }] }));
  assert.equal(json.result.isError, true);
  assert.match(json.result.content[0].text, /^The query was not run\. Fix these and send it again:\n- where\[0\]: "colour" is not a field of orders \(its fields: order, account, date/);
  assert.deepEqual(errors, []);
  assert.deepEqual(db.calls.map((c) => c.name), ["mcp_auth"], "refused before the owner's files are read");
});

test("a whole session the way an assistant runs one: initialize, initialized, list, call", async () => {
  const init = await call(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "app", version: "1" } }));
  assert.equal(init.json.result.protocolVersion, "2025-06-18");
  assert.deepEqual(Object.keys(init.json.result.capabilities).sort(), ["resources", "tools"], "no prompts offered");
  assert.equal((await call({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  const list = await call(rpc("tools/list"), { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.deepEqual(list.json.result.tools.map((t) => t.name), ["describe", "query", "map", "objects", "act", "readings", "my_proof", "try_list", "keep_list", "drop_list", "draft", "ask_for_a_part"]);
  // every block reads, but the four that write inside Hubricon only: a list, a draft, the owner's words for a part.
  // Only taking a list away is destructive, and nothing reaches outside Hubricon
  const WRITES = new Set(["keep_list", "drop_list", "draft", "ask_for_a_part"]);
  for (const t of list.json.result.tools) {
    assert.equal(t.annotations.readOnlyHint, !WRITES.has(t.name), t.name);
    assert.equal(t.annotations.destructiveHint, t.name === "drop_list", t.name);
    assert.equal(t.annotations.openWorldHint, false, t.name);
  }
  const prompts = await call(rpc("prompts/list"), { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.deepEqual(prompts.json.result.prompts, []);
  const docs = await call(rpc("resources/list"), { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.deepEqual(docs.json.result.resources.map((r) => r.uri), ["hubricon://grading", "hubricon://seal"]);
  const res = await call(rpc("resources/read", { uri: "hubricon://grading" }), { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.match(res.json.result.contents[0].text, /price realised/);
});
