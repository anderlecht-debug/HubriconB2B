// POST /mcp end to end with a fake database (lib/mcp/fixtures.mjs): the key, the plan's state,
// the switch, the rate limit, what reaches the database, and that one client's words never reach
// another client's answers.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, KEY_GONE, MARKER_B, fakeDb } from "./fixtures.mjs";

const csv = readFileSync(new URL("../../scripts/fixtures/bank/MADE-UP-chase-checking.csv", import.meta.url), "utf8");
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
    assert.match(json.result.instructions, /the Record of Made-Up Goods \(test\)/);
  }
});

test("the database sees the key's hash, the method and the tool's name: never the key, never the arguments", async () => {
  const { db, status } = await call(tool("read_bank_statement", { csv, file_name: "chase.csv" }));
  assert.equal(status, 200);
  const sent = JSON.stringify(db.calls);
  assert.doesNotMatch(sent, new RegExp(KEY_A));
  assert.doesNotMatch(sent, /Lone Star|Posting Date/);
  assert.deepEqual(db.calls.map((c) => c.name), ["mcp_auth"]);
  assert.deepEqual(Object.keys(db.calls[0].args).sort(), ["p_method", "p_token_hash", "p_tool"]);
  assert.match(db.calls[0].args.p_token_hash, /^[0-9a-f]{64}$/);
  assert.equal(db.calls[0].args.p_method, "tools/call");
  assert.equal(db.calls[0].args.p_tool, "read_bank_statement");
});

test("a plan that is not running (churned, declined): 403, the connector is off, and the export is still theirs", async () => {
  for (const status of ["churned", "declined"]) {
    const r = await call(tool("my_record"), {}, { dbOpts: { status } });
    assert.equal(r.status, 403, status);
    assert.match(r.json.error.message, /is not running.*export is yours/, status);
  }
  for (const status of ["pending", "active", "past_due"]) assert.equal((await call(tool("my_record"), {}, { dbOpts: { status } })).status, 200, status);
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
  const newer = await call(tool("my_record"), { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.ok(newer.json.result.structuredContent);
  const older = await call(tool("my_record"), { headers: { "mcp-protocol-version": "2024-11-05" } });
  assert.equal(older.json.result.structuredContent, undefined);
  assert.equal(older.json.result.content.length, 2);
});

test("one client's words never reach another client's answers, whichever tool asks", async () => {
  const askA = [tool("my_record"), tool("get_call", { call: "e000" }), tool("check_seal")];
  for (const body of askA) {
    const { json } = await call(body, { key: KEY_A });
    assert.doesNotMatch(JSON.stringify(json), new RegExp(MARKER_B), body.params.name);
  }
  const { json } = await call(tool("my_record"), { key: KEY_B });
  assert.match(JSON.stringify(json), new RegExp(MARKER_B));
  assert.doesNotMatch(JSON.stringify(json), /Raise SKU-1/);
  // B cannot open A's call by naming it
  const reach = await call(tool("get_call", { call: "d0000001" }), { key: KEY_B });
  assert.equal(reach.json.result.isError, true);
  assert.doesNotMatch(JSON.stringify(reach.json), /Raise SKU-1/);
});

test("when the Record cannot be read the AI is told plainly, and the log gets the reason without the arguments", async () => {
  const { json, errors } = await call(tool("my_record"), {}, { dbOpts: { failRecord: true } });
  assert.equal(json.result.isError, true);
  assert.match(json.result.content[0].text, /could not answer just now\. Nothing was changed/);
  assert.deepEqual(errors, ["tools/call my_record: mcp_record: connection reset"]);
});

test("a file that fails to read is never written to the log", async () => {
  const { errors, json } = await call(tool("read_bank_statement", { csv: "Card number,Note\n4111 1111 1111 1111,hello" }));
  assert.equal(json.result.isError, true);
  assert.deepEqual(errors, []);
});

test("a whole session the way an AI app runs one: initialize, initialized, list, call", async () => {
  const init = await call(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "app", version: "1" } }));
  assert.equal(init.json.result.protocolVersion, "2025-06-18");
  assert.equal((await call({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  const list = await call(rpc("tools/list"), { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.deepEqual(list.json.result.tools.map((t) => t.name), ["money_moves", "every_check", "check_a_deal", "can_i_afford_this", "money_on_the_table", "what_my_changes_did", "this_week", "my_reading", "my_files", "check_my_files", "my_record", "get_call", "check_seal",
    "read_bank_statement", "read_invoices", "compare_months", "get_lines", "size_a_raise", "slipping_accounts", "account_rhythm", "stale_prices", "todays_orders", "stock", "make_my_own", "my_own", "drop_my_own", "propose_move"]);
  // every tool reads, but propose_move, which only stores a proposal, and make_my_own and drop_my_own, which keep the
  // owner's own list of watches: only taking a watch away is destructive, and nothing reaches outside Hubricon
  const WRITES = new Set(["propose_move", "make_my_own", "drop_my_own"]);
  for (const t of list.json.result.tools) {
    assert.equal(t.annotations.readOnlyHint, !WRITES.has(t.name), t.name);
    assert.equal(t.annotations.destructiveHint, t.name === "drop_my_own", t.name);
    assert.equal(t.annotations.openWorldHint, false, t.name);
  }
  const prompts = await call(rpc("prompts/list"), { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.deepEqual(prompts.json.result.prompts.map((x) => x.name), ["find_the_money", "run_every_check", "what_do_i_do_this_week", "referee_this_advice", "find_what_goes_out_on_repeat", "where_my_calls_stand", "size_my_next_raise"]);
  const res = await call(rpc("resources/read", { uri: "hubricon://grading" }), { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.match(res.json.result.contents[0].text, /price realised/);
});
