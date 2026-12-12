// Your own through the connector (docs/build/OWN.md, lib/mcp/own.js), through POST /mcp with the fake database of
// lib/mcp/fixtures.mjs: client A holds Henderson Supply's made-up files, client B an invented distributor whose every
// name carries MARKER_B. An owner's assistant tries a watch, saves it, lists it, changes it and takes it away; one
// client's watches never reach another. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, MARKER_B, fakeDb } from "./fixtures.mjs";
import { instructions } from "./server.js";
import { ABSENCE, CLAIM, OTHERS } from "../../scripts/lib/says-what-it-is.mjs";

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
  return { text: r?.content?.[0]?.text ?? "", data: r?.structuredContent ?? null, isError: Boolean(r?.isError) };
}
const OIL = { name: "Fryer oil watch", asked: "Every Monday, show me anyone who buys fryer oil and hasn't in two weeks", measure: "days_since_item", op: "over", value: 14, item: "fryer oil", every: "monday" };

test("an owner's assistant tries a watch in the owner's words, then saves it, and it is listed with what it shows", async () => {
  const db = fakeDb();
  const tried = await ask("make_my_own", { ...OIL, try_only: true }, { db });
  assert.equal(tried.isError, false, tried.text);
  assert.match(tried.text, /^## Tried, not saved: Fryer oil watch/);
  assert.match(tried.text, /Every Monday: accounts that buy Fryer oil, 35 lb jug and have had none of it in over 14 days\./);
  assert.deepEqual(tried.data.today.map((r) => r.who), ["Blue Door Catering", "Acme Foods", "Garland Road Tex-Mex"]);
  assert.equal(db.calls.filter((c) => c.name === "mcp_own_save").length, 0, "trying saves nothing");

  const saved = await ask("make_my_own", OIL, { db });
  assert.equal(saved.isError, false, saved.text);
  assert.match(saved.text, /^## Saved: Fryer oil watch/);
  assert.match(saved.text, /It shows on the owner's Today every Monday/);
  assert.match(saved.text, /Nothing is sent: it shows on Today, and the owner decides\./);
  const write = db.calls.find((c) => c.name === "mcp_own_save");
  assert.deepEqual(Object.keys(write.args), ["p_token_hash", "p_own"], "through the key's hash, never a client id");
  assert.equal(write.args.p_own[0].item.code, "FRY35");

  const list = await ask("my_own", {}, { db });
  assert.deepEqual(list.data.own.map((o) => [o.name, o.count, o.shows]), [["Fryer oil watch", 3, "Monday"]]);
  assert.match(list.text, /The owner asked: "Every Monday, show me anyone who buys fryer oil and hasn't in two weeks"/);

  // the same name changes it; another name adds one; dropping takes one away
  const changed = await ask("make_my_own", { ...OIL, value: 17 }, { db });
  assert.match(changed.text, /^## Changed: Fryer oil watch/);
  await ask("make_my_own", { name: "Slow payers", asked: "Who takes more than 45 days to pay?", measure: "days_to_pay", op: "over", value: 45 }, { db });
  const two = await ask("my_own", {}, { db });
  assert.deepEqual(two.data.own.map((o) => [o.name, o.count]), [["Fryer oil watch", 2], ["Slow payers", 1]]);
  const dropped = await ask("drop_my_own", { name: "fryer oil watch" }, { db });
  assert.match(dropped.text, /^Taken away: Fryer oil watch\./);
  assert.deepEqual((await ask("my_own", {}, { db })).data.own.map((o) => o.name), ["Slow payers"]);
  const none = await ask("drop_my_own", { name: "Nope" }, { db });
  assert.equal(none.isError, true);
  assert.match(none.text, /No watch is called "Nope"\. Saved: Slow payers\./);
});

test("what an assistant gets wrong is said plainly, and an item that could be several is asked about", async () => {
  const wrong = await ask("make_my_own", { ...OIL, item: "salsa or chips" });
  assert.equal(wrong.isError, true);
  assert.match(wrong.text, /No item on the invoices matches "salsa or chips"/);
  const stock = await ask("make_my_own", { name: "Low", asked: "what runs out soon", measure: "days_of_stock", op: "under", value: 10, try_only: true });
  assert.deepEqual(stock.data.today.map((r) => r.who), ["Fryer oil, 35 lb jug"]);
});

test("one client's watches never reach another's, and a business keeps at most twelve", async () => {
  const db = fakeDb();
  await ask("make_my_own", OIL, { db });
  const b = await ask("my_own", {}, { key: KEY_B, db });
  assert.deepEqual(b.data.own, []);
  assert.doesNotMatch(JSON.stringify(b), /Fryer|Henderson|Acme/);
  await ask("make_my_own", { name: "Quiet", asked: "who's quiet", measure: "days_since_order", op: "over", value: 10 }, { key: KEY_B, db });
  const a = await ask("my_own", {}, { db });
  assert.ok(!JSON.stringify(a).includes(MARKER_B));
  assert.deepEqual(a.data.own.map((o) => o.name), ["Fryer oil watch"]);
  for (let i = 0; i < 11; i++) await ask("make_my_own", { name: `W${i}`, asked: "x", measure: "days_since_order", op: "over", value: 10 + i }, { db });
  const full = await ask("make_my_own", { name: "W99", asked: "x", measure: "days_since_order", op: "over", value: 99 }, { db });
  assert.equal(full.isError, true);
  assert.match(full.text, /keeps 12 of its own/);
});

test("the AI is told how to make the owner's own, and the migration writes only the key's own client's list", () => {
  const ins = instructions({ client: { company_name: "Henderson Supply" } });
  for (const t of ["make_my_own", "my_own"]) assert.match(ins, new RegExp(`- ${t}: `));
  assert.match(ins, /Try it first with try_only/);
  const sql = readFileSync(new URL("../../supabase/migrations/20261212000001_own_watches.sql", import.meta.url), "utf8");
  assert.match(sql, /v_client uuid := private\.mcp_client\(p_token_hash\);/);
  assert.match(sql, /security definer\s+set search_path = ''/);
  assert.match(sql, /values \(v_client, 'own'/);
  assert.match(sql, /jsonb_array_length\(p_own\) > 12/);
  assert.ok(sql.includes("revoke execute on function public.mcp_own_save(text, jsonb) from public, anon, authenticated;"));
  assert.ok(sql.includes("grant execute on function public.mcp_own_save(text, jsonb) to service_role;"));
  assert.match(sql, /'stock_count', 'purchase_orders', 'own'/);
});

test("every answer says what it is", async () => {
  const db = fakeDb();
  const out = [await ask("make_my_own", { ...OIL, try_only: true }, { db }), await ask("make_my_own", OIL, { db }), await ask("my_own", {}, { db }), await ask("my_own", {}, { key: KEY_B, db })];
  for (const a of out) {
    const s = `${a.text}\n${JSON.stringify(a.data)}`;
    for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) {
      const m = rx.exec(s);
      assert.equal(m, null, `${name}: "${m && s.slice(Math.max(0, m.index - 60), m.index + 60)}"`);
    }
  }
});
