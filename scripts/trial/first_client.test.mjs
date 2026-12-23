// The first client, end to end, on the production database's own shape (scripts/trial/pg_db.mjs): the pay link's
// session, the webhook, the welcome email, the emailed code and the passkey, the files, the gap in the owner's words,
// the list kept, the next week's file, the hourly pass, their own AI's key, a failed card and the cancel. Every handler
// is the one production runs. Stripe, Resend and the passkey's device are stand-ins; the company is invented.
// Skipped, and says so, on a machine with no Postgres; CI's runner has one.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { noPostgres, openTestDatabase } from "./pg_db.mjs";
import { World, SIGNUP } from "./world.mjs";
import { ASHGROVE } from "./companies.mjs";
import { ENV as CARD, fakeStripe, paidSession } from "../../lib/checkout_fakes.mjs";
import { handleStripeEvent } from "../../lib/stripe_events.js";
import { handleSignIn, supabaseSignInStore } from "../../lib/sign_in_server.js";
import { softPasskey } from "../../lib/sign_in_fakes.mjs";
import { handleOwner } from "../../lib/owner_route.js";
import { supabaseStore } from "../../lib/agent_store.js";
import { runAll } from "../../lib/agent.js";
import { morningPushes } from "../../lib/owner_mornings.js";
import { deliverPushes } from "../../lib/owner_push.js";
import { handleMcp } from "../../lib/mcp/routes.js";
import { hashKey } from "../../lib/mcp/keys.js";
import { liveBuilt } from "../../lib/built/live.js";

const skip = noPostgres();
const DAY = 86400000, START = Date.parse(`${SIGNUP}T15:00:00Z`), SITE = "https://www.hubricon.com";
const OWNER = "pat@ashgrove.example";
const ENV = { ...CARD, SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", SIGN_IN_SECRET: "a-secret-for-this-test", VERCEL_ENV: "production" };
const mails = [];
const resend = async (url, init) => { mails.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: `em_${mails.length}` }) }; };
let pg, day = 0, cookie = null;
const now = () => new Date(START + day * DAY);
const world = new World(ASHGROVE, { seed: 1 });
const files = (d) => { world.advanceTo(d - 1); return world.files(d, "full"); };

const ask = (path, body, handler) => handler(new Request(`${SITE}${path}`, { method: body ? "POST" : "GET",
  headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json", origin: SITE, "sec-fetch-site": "same-origin" } : {}) }, body: body ? JSON.stringify(body) : undefined }));
const signIn = (body, path = "/api/signin") => ask(path, body, (r) => handleSignIn(r, { env: ENV, store: supabaseSignInStore(pg.db), now, mail: async (to, m) => { mails.push({ to: [to], ...m }); } }));
const stripe = fakeStripe(), device = softPasskey();
const owner = async (body, path = "/api/owner") => {
  const res = await ask(path, body, (r) => handleOwner(r, { env: ENV, db: pg.db, makeStore: () => supabaseStore(pg.db), makeStripe: () => stripe, now }));
  return { status: res.status, ...(await res.json()) };
};
const event = (type, object) => handleStripeEvent({ type, data: { object } }, { db: pg.db, stripe, env: ENV, fetchImpl: resend });
const send = (name, text) => owner({ file: { name, text } });

before(async () => { if (!skip) pg = await openTestDatabase(); });
after(async () => { await pg?.close(); });
const step = (name, fn) => test(`first client: ${name}`, { skip }, fn);

step("the card is paid, and the business, its seat and the welcome email are there", async () => {
  await pg.db.from("funnel_events").insert({ kind: "demo_done", occurred_at: new Date(START - DAY).toISOString(), payload: { business: ASHGROVE.business, meet: null,
    answers: [{ q: "What do you still do by hand, or in a spreadsheet, because it can't?", a: "A spreadsheet of who hasn't ordered lately" }] } });
  const session = paidSession({ customer_details: { email: OWNER, name: "Pat Example" },
    metadata: { hubricon_plan: "self_serve", hubricon_route: "tree", hubricon_platform: "any", hubricon_business: ASHGROVE.business } });
  assert.equal(await event("checkout.session.completed", session), null);
  assert.equal(await event("checkout.session.completed", session), null, "Stripe sends it twice");
  const [c, ...more] = await pg.sql("select * from public.clients");
  assert.deepEqual([more.length, c.status, c.plan, Number(c.monthly_fee_usd), c.contact_email], [0, "active", "self_serve", 2500, OWNER]);
  assert.equal((await pg.sql("select * from public.client_users")).length, 1);
  assert.equal(mails.length, 1, "one welcome email");
  assert.match(mails[0].text, /hubricon\.com\/app/);
});

step("they sign in with the emailed code and a passkey", async () => {
  assert.equal((await signIn({ do: "code", email: OWNER })).status, 200);
  const code = mails.at(-1).text.match(/\b(\d{6})\b/)[1];
  const { ticket } = await (await signIn({ do: "check", email: OWNER, code })).json();
  const { id, options } = await (await signIn({ do: "register", ticket })).json();
  const res = await signIn({ do: "registered", ticket, id, response: device.create(options) });
  assert.equal(res.status, 200, await res.clone().text());
  cookie = res.headers.get("set-cookie").split(";")[0];
  assert.equal((await owner()).status, 200);
});

step("the app says whose business it is", async () => {
  assert.equal((await owner()).view.business, ASHGROVE.business);
});

step("their files are read, whole", async () => {
  const f = files(0);
  const sales = await send("sales.csv", f.invoices);
  assert.deepEqual([sales.status, sales.read?.kind], [200, "invoices"], sales.say);
  assert.equal(sales.read.lines, f.invoices.trim().split("\n").length - 1);
  assert.equal((await send("bills.csv", f.bills)).read?.kind, "bills");
  assert.equal((await owner({ open: true })).status, 200);
});

step("a gap in their words is a list, and the list is kept", async () => {
  const said = await owner({ gap: { do: "say", words: "Which suppliers went up on me, and on what?" } });
  assert.match(said.said ?? said.say, /A list is ready from it: Suppliers that went up/);
  const list = said.view.yours.proposed.find((p) => p.from === "gap");
  assert.ok(list.rows.length, "it shows rows from their own bills");
  const kept = await owner({ own: { do: "keep", key: list.key } });
  assert.equal(kept.status, 200, kept.say);
  assert.deepEqual(kept.view.yours.lists.map((l) => l.name), ["Suppliers that went up"]);
});

step("they add what no file says, on a customer's own page, and it is still there on the next look", async () => {
  const [{ rows }] = await pg.sql("select rows from public.hubris_inputs where kind = 'invoices'");
  const customer = rows[0].who, page = `/api/owner?business=${encodeURIComponent(`thing=customer&key=${customer}`)}`;
  assert.equal((await owner(null, page)).status, 200);
  const quote = await owner({ act: { name: "log_quote", kind: "customer", key: customer, args: { date: "2026-06-01", total_usd: "1234", what: "A pallet of made-up bolts" } } });
  assert.equal(quote.status, 200, quote.say);
  assert.match((await owner(null, page)).html, /1,234/);
});

step("the next week's file and the hourly pass reach every client, and alerts go to the owner", async () => {
  day = 7;
  const f = files(7);
  cookie = null;                                              // a week on, the session is over
  assert.equal((await owner()).status, 401);
  const { id, options } = await (await signIn({ do: "options" })).json();
  const back = await signIn({ do: "verify", id, response: device.get(options) });
  assert.equal(back.status, 200, await back.clone().text());
  cookie = back.headers.get("set-cookie").split(";")[0];
  assert.equal((await send("sales.csv", f.invoices)).status, 200);
  const store = supabaseStore(pg.db);
  const ran = await runAll({ store, trigger: "catch_up", now: now() });
  assert.deepEqual([ran.ran, ran.failed], [1, []]);
  const mornings = await morningPushes({ store, now: now() });
  assert.deepEqual(mornings.failed, []);
  await deliverPushes({ store, env: ENV, now: now(), fetchFn: resend });
});

step("software their own Claude writes is off, whatever the setting says, while the database has no tables for it: no tool, no door, no screen", async () => {
  for (const env of [ENV, { ...ENV, OWNER_SOFTWARE: "off" }, { ...ENV, OWNER_SOFTWARE: "on" }]) {
    const built = liveBuilt({ env, db: pg.db }), as = (path, body) => ask(path, body, (r) => handleOwner(r, { env, db: pg.db, built, makeStore: () => supabaseStore(pg.db), makeStripe: () => stripe, now }));
    const r = await (await as("/api/owner", { mcp: { do: "key" } })).json(), rpc = async (method, params = {}) => (await (await handleMcp(new Request(r.mcp.link.replace("/mcp/", "/api/mcp?k="), { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }), { env, makeDb: () => pg.db, built, now })).json());
    const { tools } = (await rpc("tools/list")).result; assert.ok(tools.length > 5); assert.deepEqual(tools.map((t) => t.name).filter((n) => /software|build_guide/.test(n)), []);
    for (const name of ["software_write", "software_list", "build_guide"]) { const x = await rpc("tools/call", { name, arguments: {} }); assert.ok(x.error || x.result.isError, name); }
    for (const what of ["list", "open", "save", "on"]) { const x = await as("/api/owner", { made: { do: what, piece: "new" } }); assert.equal(x.status, 404); assert.deepEqual(await x.json(), { say: "This isn't switched on here yet." }); }
    for (const piece of ["new", "all", "p1"]) { const x = await as(`/api/owner?business=${encodeURIComponent(`piece=${piece}`)}`); assert.equal(x.status, 200); assert.doesNotMatch(JSON.stringify(await x.json()), /data-made/); }
  }
  assert.deepEqual(await pg.sql("select tablename from pg_tables where schemaname = 'public' and tablename like 'built_%'"), []);
});

step("their own AI, with the key they made, reads the business, and what it builds is on their Today once they say yes", async () => {
  const r = await owner({ mcp: { do: "key" } });
  assert.equal(r.status, 200, r.say);
  const tool = async (name, args = {}) => {
    const res = await handleMcp(new Request(r.mcp.link.replace("/mcp/", "/api/mcp?k="), {   // the rewrite in vercel.json
      method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }), { env: ENV, makeDb: () => pg.db, now });
    const said = await res.json();
    assert.ok(res.status === 200 && !said.error && !said.result.isError, JSON.stringify(said).slice(0, 400));
    return said.result.content[0].text;
  };
  assert.match(await tool("describe"), new RegExp(ASHGROVE.business));
  await tool("map");
  await tool("keep_list", { name: "Biggest accounts", asked: "Who are my biggest accounts?", query: { table: "accounts", sort: [{ by: "spend_usd", dir: "desc" }], limit: 5 } });
  const names = async () => (await owner()).view.yours.lists.map((l) => l.name), waits = async () => (await pg.sql("select id, change from public.mcp_changes where status = 'waiting' order by created_at"));
  const lists = async () => (await pg.sql("select rows from public.hubris_inputs where kind = 'own'"))[0].rows.map((o) => o.name);
  assert.deepEqual(await names(), ["Suppliers that went up"], "nothing their AI builds is on by itself");
  const [first] = await waits(), yes = await owner({ proposal: { id: first.id, yes: true } });
  assert.equal(yes.status, 200, yes.say);
  assert.deepEqual(await names(), ["Suppliers that went up", "Biggest accounts"]);
  assert.match(await tool("describe"), /Biggest accounts.*turned it on/);
  // two answers in the same moment, one taking a list out and one turning another on: on the real database, both hold
  await tool("drop_list", { name: "Biggest accounts" });
  await tool("keep_list", { name: "Smallest accounts", asked: "Who are my smallest accounts?", query: { table: "accounts", sort: [{ by: "spend_usd", dir: "asc" }], limit: 5 } });
  const both = await Promise.all((await waits()).map((w) => owner({ proposal: { id: w.id, yes: true } })));
  assert.deepEqual(both.map((r) => r.status), [200, 200]);
  assert.deepEqual([await lists(), await waits()], [["Suppliers that went up", "Smallest accounts"], []]);
  const rpc = pg.db.rpc;
  // the database's own guard, which no tool of theirs calls any more: two saves worked out from one read, the second waits for the first, then writes nothing
  const { inputs } = (await rpc("mcp_hubris", { p_token_hash: hashKey(r.mcp.link.split("/mcp/")[1]) })).data, own = inputs.find((i) => i.kind === "own");
  const [one, two] = [await pg.connect(), await pg.connect()];
  const swap = (c, rows) => c.query("select public.mcp_own_swap($1, $2, $3) as r", [hashKey(r.mcp.link.split("/mcp/")[1]), JSON.stringify(rows), own.updated_at]).then((x) => x.rows[0].r);
  try {
    await one.query("begin");
    assert.deepEqual(await swap(one, [...own.rows, { name: "From one" }]), { saved: 3 });
    const second = swap(two, [...own.rows, { name: "From two" }]);
    await one.query("commit");
    assert.deepEqual(await second, { changed: true });
  } finally { await one.end(); await two.end(); }
  assert.deepEqual(await lists(), ["Suppliers that went up", "Smallest accounts", "From one"]);
  await tool("draft", { kind: "note", to: (await pg.sql("select rows from public.hubris_inputs where kind = 'invoices'"))[0].rows[0].who, words: "A made-up note." });
  await tool("ask_for_a_part", { words: "A made-up part" });
});

step("a card that fails, then pays, then a cancel", async () => {
  const invoice = (over) => ({ id: "in_new2", customer: "cus_new1", status: "open", amount_due: 250000, amount_paid: 0, created: START / 1000 + 86400 * 30, ...over });
  const status = async () => (await pg.sql("select status from public.clients"))[0].status;
  assert.equal(await event("invoice.payment_failed", invoice({})), null);
  assert.equal(await status(), "past_due");
  assert.equal((await owner()).status, 200, "their work stays open to them");
  assert.equal(await event("invoice.paid", invoice({ status: "paid", amount_paid: 250000 })), null);
  assert.equal(await status(), "active");
  const gone = await owner({ plan: { do: "cancel", why: "Trying it out" } });
  assert.equal(gone.status, 200, gone.say);
  assert.equal(await event("customer.subscription.deleted", { id: "sub_new1" }), null);
  assert.equal(await status(), "churned");
});
