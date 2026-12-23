// Hermes, a change with the owner's yes (lib/mcp/proposals.js, docs/build/SYSTEMS.md): the assistant proposes through
// POST /mcp on the fake database of lib/mcp/fixtures.mjs. Client A holds Henderson Supply's made-up files; every
// business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, fakeDb } from "./fixtures.mjs";
import { PROPOSABLE } from "./proposals.js";

const NOW = () => new Date("2026-11-30T18:00:00Z");
let n = 0;
async function ask(db, name, args, key = KEY_A) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
    ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: (err) => { throw err; } });
  const r = (await res.json()).result;
  return { text: r?.content?.[0]?.text ?? "", data: r?.structuredContent ?? null, isError: Boolean(r?.isError) };
}
const quote = (over = {}) => ({ action: "log_quote", target: { kind: "customer", key: "Joe's Diner" }, args: { date: "2026-11-30", total_usd: 1200, what: "Fryer oil for the winter" }, why: "You said you quoted Joe's this morning.", ...over });

test("a proposal is checked against the map and left waiting: the owner's own files are not touched", async () => {
  const db = fakeDb();
  const r = await ask(db, "propose", quote());
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /^## Waiting for the owner's yes: log_quote on Joe's Diner/);
  assert.deepEqual([r.data.waiting, r.data.written, r.data.page], [true, false, "https://www.hubricon.com/app#business"]);
  assert.deepEqual(db.proposals[0].change, { action: "log_quote", target: { kind: "customer", key: db.proposals[0].change.target.key, title: "Joe's Diner" },
    args: { date: "2026-11-30", total_usd: 1200, what: "Fryer oil for the winter" }, why: "You said you quoted Joe's this morning.",
    was: "none" });   // nothing stood where it would write
  assert.deepEqual(db.calls.map((c) => c.name), ["mcp_auth", "mcp_hubris", "mcp_change_propose"], "one store, and no other write");
  assert.deepEqual(Object.keys(db.calls.at(-1).args), ["p_token_hash", "p_change"], "never a client id");
  assert.equal((await ask(db, "objects", { kind: "quote" })).data.total, 0, "no quote on the map before the yes");
});

test("what is wrong is said and nothing waits: a name not the owner's, a missing input, an action that isn't theirs to keep here", async () => {
  const db = fakeDb();
  for (const [args, says] of [
    [quote({ target: { kind: "customer", key: "Nobody & Co" } }), /^Not proposed: No customer "Nobody & Co"/],
    [quote({ args: { date: "2026-11-30" } }), /^Not proposed: log_quote needs total_usd/],
    [quote({ args: { date: "soon", total_usd: 5 } }), /YYYY-MM-DD/],
  ]) {
    const r = await ask(db, "propose", args);
    assert.equal(r.isError, true);
    assert.match(r.text, says);
  }
  assert.equal((await ask(db, "propose", quote({ action: "draft_note" }))).isError, true);
  assert.equal(db.proposals.length, 0);
  for (const a of ["draft_note", "draft_price", "draft_order", "keep_watch", "add_note"]) assert.ok(!PROPOSABLE.includes(a), a);
});

test("the same change waits once; one the owner said no to is not asked again; another business's key keeps its own", async () => {
  const db = fakeDb();
  await ask(db, "propose", quote());
  const again = await ask(db, "propose", quote({ why: "Asking again." }));
  assert.match(again.text, /^## Already waiting for the owner's yes/);
  assert.equal(db.proposals.length, 1);
  db.proposals[0].status = "refused";
  const no = await ask(db, "propose", quote());
  assert.equal(no.isError, true);
  assert.match(no.text, /the owner already said no/);
  const b = await ask(db, "propose", quote(), KEY_B);
  assert.match(b.text, /No customer "Joe's Diner"/, "a key reaches its own business's map only");
});

test("before the migration is applied it says so plainly, and keeps nothing", async () => {
  const db = fakeDb(), rpc = db.rpc;
  db.rpc = (name, args) => (name === "mcp_change_propose" ? { data: null, error: { code: "PGRST202", message: "Could not find the function public.mcp_change_propose" } } : rpc(name, args));
  const r = await ask(db, "propose", quote());
  assert.equal(r.isError, true);
  assert.match(r.text, /not switched on yet/);
});
