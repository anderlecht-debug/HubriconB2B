// npm run mcp-key: a key is issued to exactly one client, stored only as its hash, and the
// message Hagen sends carries the steps for every assistant an owner uses.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { issue, message, revoke } from "./mcp-key.mjs";
import { hashKey } from "../lib/mcp/keys.js";

const ROWS = [
  { id: "3f2a9c10-1111-4aaa-8bbb-000000000001", company_name: "Acme Goods", contact_email: "jane@acme.com" },
  { id: "3f2a0000-2222-4aaa-8bbb-000000000002", company_name: "Birch & Co", contact_email: "sam@birch.co" },
];
const KEY = "hbr_mcp_TESTTESTTESTTESTTESTTESTTESTTEST";

function fakeDb({ missing = false } = {}) {
  const rpcs = [];
  return {
    rpcs,
    from() {
      const filters = [];
      const q = {
        select() { return q; },
        eq(k, v) { filters.push((r) => r[k] === v); return q; },
        range() { return q; },
        then(resolve) { return Promise.resolve({ data: ROWS.filter((r) => filters.every((f) => f(r))), error: null }).then(resolve); },
      };
      return q;
    },
    async rpc(name, args) {
      rpcs.push({ name, args });
      if (missing) return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
      return { data: name === "mcp_revoke_keys" ? 1 : "k-1", error: null };
    },
  };
}

test("a key goes to one client, and the database gets its hash, never the key", async () => {
  const db = fakeDb();
  const r = await issue(db, "jane@acme.com", { makeKey: () => KEY });
  assert.equal(r.key, KEY);
  assert.equal(r.client.company_name, "Acme Goods");
  assert.deepEqual(db.rpcs, [{ name: "mcp_issue_key", args: { p_client_id: ROWS[0].id, p_token_hash: hashKey(KEY), p_label: "mcp key" } }]);
  assert.doesNotMatch(JSON.stringify(db.rpcs), new RegExp(KEY));
});

test("a reference two clients share issues nothing", async () => {
  const db = fakeDb();
  const r = await issue(db, "3f2a", { makeKey: () => KEY });
  assert.match(r.error, /2 clients match/);
  assert.equal(db.rpcs.length, 0);
});

test("before the migration it says so and issues nothing", async () => {
  const r = await issue(fakeDb({ missing: true }), "jane@acme.com", { makeKey: () => KEY });
  assert.match(r.error, /apply supabase\/migrations\/20261130000001_mcp_connector\.sql first\. No key was issued/);
});

test("revoke says how many keys stopped working", async () => {
  const r = await revoke(fakeDb(), "sam@birch.co");
  assert.equal(r.revoked, 1);
  assert.equal(r.client.company_name, "Birch & Co");
});

test("the message carries the line for Claude Code, the link for Claude, ChatGPT, Gemini and any other assistant, and the password warning", async () => {
  const r = await issue(fakeDb(), "jane@acme.com", { makeKey: () => KEY });
  const text = message(r);
  assert.ok(text.includes(`https://www.hubricon.com/mcp/${KEY}`));
  for (const app of ["Claude", "ChatGPT", "Gemini", "Another assistant"]) assert.match(text, new RegExp(`\\n  ${app}: In `), app);
  assert.ok(text.includes(`\n  claude mcp add --transport http --scope user hubricon https://www.hubricon.com/mcp --header "Authorization: Bearer ${KEY}"\n`)); assert.ok(text.indexOf("claude mcp add") < text.indexOf("  Claude: In "), "Claude Code first");
  assert.doesNotMatch(text, /mcpServers|"servers"|Cursor|VS Code|developer mode|bank statement/);
  assert.match(text, /password to your business/);
  assert.match(text, /for Acme Goods/);
});
