// Hermes reading the owner's map (lib/mcp/objects.js, docs/build/SYSTEMS.md): map, objects and act, through POST /mcp
// with the fake database of lib/mcp/fixtures.mjs. Client A holds Henderson Supply's made-up files. Every business and
// figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, MARKER_B, fakeDb } from "./fixtures.mjs";

const NOW = () => new Date("2026-11-30T18:00:00Z");
let n = 0;
async function ask(name, args = {}, { key = KEY_A, db = fakeDb() } = {}) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
    ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: (err) => { throw err; } });
  const r = (await res.json()).result;
  return { text: r?.content?.[0]?.text ?? "", data: r?.structuredContent ?? null, isError: Boolean(r?.isError), db };
}

test("map: every kind with its count, links and actions, and the interfaces", async () => {
  const { text, data, isError } = await ask("map");
  assert.equal(isError, false, text);
  assert.match(text, /^## The map of Henderson Supply/);
  const by = Object.fromEntries(data.kinds.map((k) => [k.kind, k]));
  assert.equal(by.customer.count, 40);
  assert.ok(by.customer.actions.includes("log_quote"));
  assert.deepEqual(Object.keys(data.interfaces), ["party", "line", "deal"]);
});

test("objects: find by name, walk a link, filter and sort; one thing in full with its lines and its page", async () => {
  const all = await ask("objects", { kind: "customer", sort: { by: "spend_usd", dir: "desc" }, limit: 3 });
  assert.equal(all.isError, false, all.text);
  assert.equal(all.data.total, 40);
  assert.equal(all.data.objects.length, 3);
  assert.ok(all.data.objects[0].spend_usd >= all.data.objects[1].spend_usd);
  const top = all.data.objects[0];

  const one = await ask("objects", { kind: "customer", key: top.key });
  assert.equal(one.data.total, 1);
  assert.ok(one.data.detail.links.some((l) => l.link === "places" && l.count > 0));
  assert.ok(one.data.detail.source.lines.length > 0, "the lines of the owner's file it rests on");
  assert.equal(one.data.detail.page, `https://www.hubricon.com/app#business?thing=customer&key=${encodeURIComponent(top.key)}`);
  assert.ok(!Object.keys(one.data.objects[0]).some((k) => k.startsWith("_")), "nothing internal leaks");

  const orders = await ask("objects", { kind: "customer", key: top.key, walk: ["places"], where: [{ property: "total_usd", op: ">", value: 0 }], sort: { by: "date", dir: "desc" } });
  assert.equal(orders.isError, false, orders.text);
  assert.equal(orders.data.total, top.orders, "every order the customer placed");
  assert.ok(orders.data.objects.every((o) => o.account === top.account));

  const parties = await ask("objects", { kind: "party", limit: 50 });
  assert.deepEqual([...new Set(parties.data.objects.map((o) => o.kind))].sort(), ["customer", "supplier"]);
  assert.ok(parties.data.objects.every((o) => typeof o.name === "string"));

  const bad = await ask("objects", { kind: "customer", walk: ["sent"] });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /From customer, walk takes one of: places/);
});

test("act: checked against the map, never written; what is wrong said plainly", async () => {
  const top = (await ask("objects", { kind: "customer", limit: 1, sort: { by: "spend_usd", dir: "desc" } })).data.objects[0];
  const ok = await ask("act", { action: "log_quote", target: { kind: "customer", key: top.key }, args: { date: "2026-11-30", total_usd: 1200 } });
  assert.equal(ok.isError, false, ok.text);
  assert.deepEqual([ok.data.checked, ok.data.written], [true, false]);
  assert.match(ok.text, /Nothing was written from here/);
  assert.ok(!ok.db.calls.some((c) => c.name !== "mcp_auth" && c.name !== "mcp_hubris"), "no write of any kind");
  const missing = await ask("act", { action: "log_quote", target: { kind: "customer", key: top.key }, args: {} });
  assert.equal(missing.isError, true);
  assert.match(missing.text, /^Not ready:/);
});

test("one client never reads another's map", async () => {
  const a = await ask("objects", { kind: "customer", limit: 50 });
  assert.ok(!JSON.stringify(a.data).includes(MARKER_B));
  const b = await ask("objects", { kind: "customer", limit: 50 }, { key: KEY_B });
  assert.ok(!JSON.stringify(b.data).includes("Henderson"));
});
