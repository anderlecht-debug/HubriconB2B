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
import { NO_TABLES, liveBuilt } from "../../lib/built/live.js";
import { reminderPushes, reminderWords } from "../../lib/built/remind_run.js";
import { DELIVERIES, filesFor } from "../../lib/built/sample.mjs";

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
  assert.equal(said.said ?? said.say, "Kept in your words. Nothing opens until you press it.");
  assert.equal(said.view.yours.proposed.find((p) => p.from === "gap"), undefined, "nothing opens by itself");
  const id = said.view.yours.gaps.list.at(-1).id, { html } = await owner(null, `/api/owner?business=${encodeURIComponent(`build=gap:${id}`)}`);
  assert.match(html, /<h3>Suppliers that went up<\/h3>/, "the first of the nearest");
  const opened = await owner({ gap: { do: "open", id, key: /data-gap-open="([^"]+)"/.exec(html)[1] } });
  assert.equal(opened.status, 200, opened.say);
  const list = opened.view.yours.proposed.find((p) => p.from === "gap");
  assert.equal(list.name, "Suppliers that went up");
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

/** What the owner's own Claude and the app answer with, with the software it writes switched as the setting says, and shared with staff (lib/built/alone.test.mjs has it for the owner alone). */
const software = async (setting, db = pg.db) => {
  const env = { ...ENV, ...(setting ? { OWNER_SOFTWARE: setting, OWNER_SOFTWARE_SHARING: "on" } : {}) }, told = [], built = await liveBuilt({ env, db, seen: new Map(), tell: (l) => told.push(l) });
  const as = (path, body) => ask(path, body, (r) => handleOwner(r, { env, db: pg.db, built, makeStore: () => supabaseStore(pg.db), makeStripe: () => stripe, now }));
  const r = await (await as("/api/owner", { mcp: { do: "key" } })).json();
  const rpc = async (method, params = {}) => (await (await handleMcp(new Request(r.mcp.link.replace("/mcp/", "/api/mcp?k="), { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }), { env, makeDb: () => pg.db, built, now })).json());
  const tool = async (name, args = {}) => { const x = await rpc("tools/call", { name, arguments: args }); return { ok: !x.error && !x.result.isError, says: x.error?.message ?? x.result.content[0].text }; };
  const made = async (body, status = 200) => { const x = await as("/api/owner", { made: body }), y = await x.json(); assert.equal(x.status, status, JSON.stringify(y).slice(0, 400)); return y; };
  return { told, built, as, rpc, tool, made };
};
step("software their own Claude writes is off unless the setting is on and its tables are there: no tool, no door, no screen, and Hagen alone is told", async () => {
  // a deploy that comes before the database's own step: every table is asked for and none is there
  const none = { ...pg.db, from: (t) => (/^built_/.test(t) ? pg.db.from(`${t}_not_there`) : pg.db.from(t)) };
  for (const [setting, db] of [[null, pg.db], ["off", pg.db], ["on", none]]) {
    const { told, built, as, rpc, tool, made } = await software(setting, db); assert.equal(built, null); assert.deepEqual(told, db === none ? [NO_TABLES] : []);
    const { tools } = (await rpc("tools/list")).result; assert.ok(tools.length > 5); assert.deepEqual(tools.map((t) => t.name).filter((n) => /software|build_guide/.test(n)), []);
    for (const name of ["software_write", "software_list", "build_guide"]) assert.equal((await tool(name)).ok, false, name);
    for (const what of ["list", "open", "save", "on"]) assert.deepEqual(await made({ do: what, piece: "new" }, 404), { say: "This isn't switched on here yet." });
    for (const piece of ["new", "all", "p1"]) { const x = await as(`/api/owner?business=${encodeURIComponent(`piece=${piece}`)}`); assert.equal(x.status, 200); assert.doesNotMatch(JSON.stringify(await x.json()), /data-made|built_|OWNER_SOFTWARE/); }
    assert.equal((await as("/api/owner")).status, 200);
  }
});

step("switched on, their Claude writes software, they try it, turn it on, somebody on their team uses it, it is changed and put back, all of it kept", async () => {
  const { told, tool, made } = await software("on"); assert.deepEqual(told, []);
  assert.match((await tool("build_guide")).says, /What this business is made of|hub\.read/);
  const wrote = await tool("software_write", { files: filesFor(DELIVERIES) }); assert.ok(wrote.ok, wrote.says); const piece = /piece (p\d+)/.exec(wrote.says)[1], [{ who: customer }] = (await pg.sql("select rows from public.hubris_inputs where kind = 'invoices'"))[0].rows;
  const add = (v, more = {}) => ({ do: "save", piece, n: v, ops: [{ do: "add", kind: "delivery", values: { customer, step: "planned", on_day: "+1", ...more } }] }), rows = async (n) => (await made({ do: "read", piece, n, asks: { kind: "delivery" } })).read.rows;
  // tried by the owner, and nothing of it is real until they say so
  assert.equal((await made({ do: "open", piece, draft: true })).draft, true); await made(add(1)); assert.equal((await rows(1)).length, 1); assert.deepEqual(await pg.sql("select 1 from public.built_entries"), []);
  assert.match((await made({ do: "on", piece, n: 1, keep: true })).said, /Deliveries is on\. 1 thing you entered is kept/); assert.equal((await pg.sql("select 1 from public.built_entries where gone_at is null")).length, 1);
  // somebody in the office, with a sign-in of their own
  const joined = await owner({ people: { do: "add", name: "Dana Example", email: "dana@ashgrove.example", role: "office" } }); assert.equal(joined.status, 200, joined.say); const pat = cookie, dana = softPasskey(); cookie = null;
  assert.equal((await signIn({ do: "code", email: "dana@ashgrove.example" })).status, 200); const { ticket } = await (await signIn({ do: "check", email: "dana@ashgrove.example", code: mails.at(-1).text.match(/\b(\d{6})\b/)[1] })).json(), { id, options } = await (await signIn({ do: "register", ticket })).json();
  cookie = (await signIn({ do: "registered", ticket, id, response: dana.create(options) })).headers.get("set-cookie").split(";")[0]; const office = cookie;
  assert.deepEqual((await made({ do: "list" })).pieces.map((p) => p.name), ["Deliveries"]); const { save, saved } = await made(add(1, { on_day: "+2" })); assert.ok(save); await made({ do: "on", piece, n: 1 }, 403);
  assert.equal((await pg.sql("select by from public.built_saves where n = $1", [Number(save.slice(1))]))[0].by, "Dana");
  cookie = pat;
  // changed by a second version, and put back: what everybody entered stays through both
  const next = await tool("software_write", { piece, version: 1, files: filesFor({ ...DELIVERIES, name: "Drops" }) }); assert.ok(next.ok, next.says); assert.match((await made({ do: "on", piece, n: 2 })).said, /Drops is on/); assert.equal((await rows(2)).length, 2);
  cookie = office; await made({ do: "undo", piece, n: 2, save }); assert.ok(!(await rows(2)).some((r) => r.key === saved.rows[0].key)); await made(add(2, { on_day: "+3" })); cookie = pat;
  assert.match((await made({ do: "back", piece })).said, /The version before is back/); assert.equal((await rows(1)).length, 2); assert.match((await tool("software_list")).says, /Deliveries \(p1\).*on \(version 1\)/); assert.match((await made({ do: "out", piece })).said, /is out/);
  // another server, with nothing in its memory, finds all of it
  const other = await software("on"); assert.equal((await other.made({ do: "open", piece })).out, true); assert.match((await other.made({ do: "back", piece })).said, /with what was entered in it/); assert.equal((await other.made({ do: "read", piece, n: 1, asks: { kind: "delivery" } })).read.total, 2);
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
  // each yes carries what its button does: which list the screen showed beside it (lib/ai_draft.js)
  const screen = (await owner(null, "/api/owner?business=")).html, over = (id) => screen.match(new RegExp(`data-proposal="${id}" data-proposal-yes="1" data-over="([^"]*)"`))[1];
  const both = await Promise.all((await waits()).map((w) => owner({ proposal: { id: w.id, yes: true, over: over(w.id) } })));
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
  // software of theirs that reminds them each morning: it does while they are a client
  const { built, tool, made } = await software("on"), store = supabaseStore(pg.db), look = () => reminderPushes({ store, built, now: now() }), sent = async () => { const had = mails.length; await deliverPushes({ store, env: { ...ENV, RESEND_API_KEY: "invented", TEST_MODE: "off" }, now: now(), fetchFn: resend, reminder: (e) => reminderWords({ store, built, event: e, now: now() }) }); return mails.slice(had).filter((m) => /reminder/.test(m.subject)); };
  const wrote = await tool("software_write", { files: filesFor({ name: "Pump checks", does: "Keeps when each pump is looked at.", adds: [{ id: "pump", name: "Pump", plural: "Pumps", means: "one of our pumps", key: "pump", properties: { pump: { type: "text", means: "which one" }, since: { type: "date", means: "the day it came" } } }], reads: {}, changes: [{ kind: "pump", may: ["add"], roles: [] }], open_to: [], reminders: [{ kind: "pump", every: { days: 1 }, date: "since" }], checks: [] }) }); assert.ok(wrote.ok, wrote.says);
  const piece = /piece (p\d+)/.exec(wrote.says)[1]; await made({ do: "on", piece, n: 1 }); await made({ do: "save", piece, n: 1, ops: [{ do: "add", kind: "pump", values: { pump: "Pump 1", since: "-3" } }] });
  day += 1; assert.deepEqual(await look(), { told: 1, left: 0, failed: [] }); assert.equal((await sent()).length, 1); day += 1; assert.equal((await look()).told, 1, "and the next morning, written and not sent yet");
  const later = day; day -= 2;   // their sign-in lasts to the day it was, and the cancel is theirs to press
  const gone = await owner({ plan: { do: "cancel", why: "Trying it out" } });
  day = later;
  assert.equal(gone.status, 200, gone.say);
  assert.equal(await event("customer.subscription.deleted", { id: "sub_new1" }), null);
  assert.equal(await status(), "churned");
  assert.deepEqual(await sent(), [], "what was written before the cancel doesn't go out after it"); for (let i = 0; i < 3; i += 1) { day += 1; assert.deepEqual(await look(), { told: 0, left: 0, failed: [] }); assert.deepEqual(await sent(), []); }
  // the hourly pass leaves them alone from here, and an alert written before the cancel doesn't go out after it
  const [{ client_id: id }] = await pg.sql("select distinct client_id from public.hubris_inputs"), mail = [];
  assert.deepEqual(await store.clients(), []);
  await store.emit({ client_id: id, at: now().toISOString(), type: "push", body: { title: "Your lists are ready", body: "A made-up alert." } });
  const send = () => deliverPushes({ store, env: ENV, now: now(), fetchFn: async (url, init) => { mail.push(url); return resend(url, init); } });
  assert.deepEqual([await send(), mail], [{ pushed: 0, emailed: 0, waiting: 0 }, []]);
  // somebody who comes back is looked at again
  await pg.sql("update public.clients set status = 'active'");
  assert.deepEqual(await store.clients(), [id]);
  await pg.sql("update public.clients set status = 'churned'");
  // more lines than one read brings: everybody is still reached
  await pg.sql("insert into public.clients (id, company_name, contact_email, status) select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Made up ' || n, 'n' || n || '@example.com', 'active' from generate_series(1, 300) n");
  await pg.sql("insert into public.hubris_inputs (client_id, kind, rows) select c.id, k, '[]'::json from public.clients c, unnest(array['invoices', 'bills', 'stock_count', 'own', 'setup']) k where c.company_name like 'Made up %'");
  assert.equal((await store.clients()).length, 300);
  await pg.sql("delete from public.clients where company_name like 'Made up %'");
  await pg.sql("update public.clients set status = 'active'"); day += 1; assert.equal((await look()).told, 1, "and a client who comes back is reminded again");
});
