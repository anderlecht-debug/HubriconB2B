// Hermes reading the owner's map (lib/mcp/objects.js, docs/build/SYSTEMS.md): map, objects and act, through POST /mcp
// with the fake database of lib/mcp/fixtures.mjs. Client A holds Henderson Supply's made-up files. Every business and
// figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { LINKS } from "../ontology.js";
import { BLOCKS } from "../tool.js";
import { RECIPES } from "../tool_recipes.js";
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

test("map with build: every recipe with its inputs and defaults, and how a tool is composed, fetched only when asked for", async () => {
  const plain = await ask("map"), built = await ask("map", { build: true });
  assert.equal(built.isError, false, built.text);
  assert.ok(built.text.startsWith(plain.text), "the map, and then the book");
  assert.doesNotMatch(plain.text, /item_lapsed/);
  assert.deepEqual(built.data.recipes.map((r) => r.recipe), Object.keys(RECIPES));
  assert.match(built.text, /- item_lapsed: Customers who bought one item .* Inputs: item \(text, needed\): .*; days \(number, needed\): .*; kind \(text\): /);
  assert.match(built.text, /- biggest: .* days \(number, 90 by default\): .*; top \(number, 20 by default\)/);
  assert.match(built.text, /- prices_behind: .* mistakes_only \(yes\/no, yes by default\)/);
  // every block, link and kind the check knows is in the grammar, and what the book adds stays small
  for (const b of Object.keys(BLOCKS)) assert.match(built.text, new RegExp(`\\b${b}\\b`), b);
  for (const l of Object.keys(LINKS)) assert.match(built.text, new RegExp(`\\b${l} > `), l);
  assert.ok(built.text.length - plain.text.length < 9000, `${built.text.length - plain.text.length} characters`);
  assert.ok(JSON.stringify(built.data).length < JSON.stringify(plain.data).length, "its data is no larger than the plain map's");
  assert.doesNotMatch(built.text, /\brecords?\b|[\u2013\u2014]|Palantir|Hermes|Argo|Poneglyph/i);
});

test("objects: a page at a time, every thing once, and what is left said", async () => {
  const seen = [], sort = { by: "spend_usd", dir: "desc" };
  for (let page = 1; page <= 3; page++) {
    const r = await ask("objects", { kind: "customer", sort, limit: 15, page });
    seen.push(...r.data.objects.map((o) => o.key));
    assert.deepEqual([r.data.page, r.data.more], [page, [25, 10, 0][page - 1]]);
    if (page < 3) assert.match(r.text, new RegExp(`\\n${r.data.more} more: ask again with page ${page + 1}, or narrow it with where\\.`));
    else assert.doesNotMatch(r.text, / more:/);
    if (page === 2) assert.match(r.text, /^## 40 customers at Henderson Supply, 16 to 30 shown/);
  }
  assert.equal(new Set(seen).size, 40);
  const past = await ask("objects", { kind: "customer", limit: 15, page: 4 });
  assert.equal(past.isError, true);
  assert.match(past.text, /^There are 3 pages of 15 here: 40 in all\.$/);
});

test("objects: a name or key that matches nothing answers up to three near ones, and none where nothing is near", async () => {
  const q = await ask("objects", { kind: "customer", q: "Joes Dinner" });
  assert.equal(q.isError, false, q.text);
  assert.equal(q.data.total, 0);
  assert.ok(q.data.near.length <= 3);
  assert.deepEqual(q.data.near[0], { kind: "customer", key: "joe's diner", title: "Joe's Diner" });
  assert.match(q.text, /No name here holds "Joes Dinner"\. Nearest: Joe's Diner \(key joe's diner\)/);
  const key = await ask("objects", { kind: "supplier", key: "lonestar oil" });
  assert.equal(key.isError, true);
  assert.match(key.text, /^No supplier on the map has the key "lonestar oil"\. Nearest: LONE STAR OILS \(key lone star oils\)/);
  const far = await ask("objects", { kind: "customer", q: "zzqx" });
  assert.equal(far.data.near, undefined);
  assert.match(far.text, /No name here holds "zzqx"\.$/);
  const party = await ask("objects", { kind: "party", key: "lone star oils" });
  assert.deepEqual([party.data.total, party.data.objects[0].kind], [1, "supplier"], "a key on an interface finds the one thing");
  const b = await ask("objects", { kind: "customer", q: "Joes Dinner" }, { key: KEY_B });
  assert.doesNotMatch(b.text, /Joe's Diner/, "near names are the key's own business's only");
});

test("objects: a date in where is a day, today, or days ago, counted from the files' last day", async () => {
  const total = async (property, value, kind = "order", op = ">=") => { const r = await ask("objects", { kind, where: [{ property, op, value }], limit: 1 }); assert.equal(r.isError, false, r.text); return r.data.total; };
  const ago = await total("date", "30 days ago"), all = await total("date", "2020-01-01");
  assert.equal(ago, await total("date", "2026-10-31"), "30 days before Nov 30");
  assert.ok(ago > 0 && ago < all);
  assert.equal(await total("date", "today", "order", "="), await total("date", "2026-11-30", "order", "="));
  assert.equal(await total("date", "30 days ago", "line"), await total("date", "2026-10-31", "line"), "through an interface too");
  for (const value of ["last month", "2026-02-31", 90]) {
    const bad = await ask("objects", { kind: "order", where: [{ property: "date", op: ">=", value }] });
    assert.equal(bad.isError, true, String(value));
    assert.match(bad.text, /^date is a date: give YYYY-MM-DD, "today", "90 days ago" or "in 14 days", counted from 2026-11-30\./);
  }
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
