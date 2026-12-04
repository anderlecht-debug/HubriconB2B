// The owner app's Home (docs/build/SPEC.md sections 10 and 9.5, task 7a), on Henderson Supply's made-up
// files: every state is reachable and says one plain sentence with one action, the greeting counts only
// money graded as landed, the route shows a signed-in owner their own business and nobody else's, and a
// file sent is read at once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importBills, importInvoices } from "./importer.js";
import { readStatement } from "./bank.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { NEVER_SAY, ROOMS, greeting, ownerView, partOfDay } from "./owner.js";
import { handleOwner, readAnyFile } from "./owner_route.js";
import { ownerPage } from "./owner_page.js";

const { files, golden } = build();
const DAY = 86400000;
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);   // 9 in the morning in Texas
const later = (days) => new Date(T0.getTime() + days * DAY);
const setup = JSON.parse(files[`${PREFIX}setup.json`]);
const henderson = (at = T0.toISOString()) => ({
  setup,
  invoices: { name: `${PREFIX}invoice-lines.csv`, rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, at },
  bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows, at },
  statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows, at },
});
globalThis.fetch = () => { throw new Error("nothing here may reach the network"); };

/** Henderson after its files arrived and the agent read them. */
async function read(at = T0) {
  const store = memoryStore({ clients: { h: henderson(at.toISOString()) } });
  await handleArrival({ store, clientId: "h", kind: "file", now: at });
  return store;
}
const viewOf = async (store, now, owner = { name: "Dale" }) => {
  let inputs = null;
  try { inputs = await store.inputs("h"); } catch { inputs = null; }
  return ownerView({ inputs, calls: await store.calls("h"), log: await store.recent("h"), owner, now });
};
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&");

test("live: the account that matters is named with its days, and the moves waiting for a yes are counted", async () => {
  const v = await viewOf(await read(), T0);
  assert.equal(v.state, "live");
  assert.equal(v.business, setup.business);
  assert.equal(v.greeting, "Morning, Dale.");
  assert.match(v.line, new RegExp(`^${golden.slipping.account} is ${golden.slipping.days_late} days late on its usual order\\. \\d+ moves wait for your yes\\.$`));
  assert.equal(v.action.label, "Send this week's file");
  assert.equal(v.tree.accounts.length, 40);
  assert.deepEqual(v.tree.roots.filter((r) => ["invoices", "bills", "bank"].includes(r.key)).map((r) => r.health), ["live", "live", "live"]);
});

test("empty: a business that has sent nothing gets a seedling and one action", async () => {
  const store = memoryStore({ clients: { h: { setup } } });
  const v = await viewOf(store, T0);
  assert.equal(v.state, "empty");
  assert.equal(v.line, "Drop your first file and Hubris starts growing your tree.");
  assert.equal(v.action.label, "Drop your first file");
  const page = ownerPage(v, { width: 1120, height: 780 });
  assert.ok(page.includes('class="tp-seedling"'));
  assert.ok(!page.includes('class="tp-crest"'), "no trunk before the first account");
});

test("loading: a file that arrived after the last read is being read, with its count", async () => {
  const store = await read();
  // a new invoice export lands an hour later, before the agent has finished with it
  const c = store.inputsOf.h;
  c.invoices.at = new Date(T0.getTime() + 3600000).toISOString();
  const v = await viewOf(store, new Date(T0.getTime() + 3601000));
  assert.equal(v.state, "loading");
  assert.equal(v.line, `Reading your invoices: ${c.invoices.rows.length.toLocaleString("en-US")} lines.`);
  assert.ok(ownerPage(v, {}).includes("ow-pulse is-reading"));
});

test("broken: a file the agent could not read says so, snaps its root, and asks for it again", async () => {
  const store = await read();
  store.inputsOf.h.invoices.at = later(1).toISOString();
  await store.log({ client_id: "h", at: later(1).toISOString(), trigger: "file", what: "broken", detail: { error: "a line with no date" } });
  const v = await viewOf(store, later(1));
  assert.equal(v.state, "broken");
  assert.match(v.line, /^I couldn't read the invoice export that arrived on Dec 1\. Send it again and I'll pick up from there\.$/);
  assert.equal(v.action.label, "Send it again");
  assert.ok(ownerPage(v, {}).includes('data-root="invoices" data-health="broken"'));
});

test("stale: an overdue file says how long ago it arrived and dries its root", async () => {
  const v = await viewOf(await read(), later(12));
  assert.equal(v.state, "stale");
  assert.equal(v.line, "Your last invoice export arrived 12 days ago.");
  assert.equal(v.action.label, "Send this week's file");
  assert.ok(ownerPage(v, {}).includes('data-root="invoices" data-health="stale"'));
});

test("quiet: no account late and nothing waiting is a quiet week", async () => {
  const store = await read();
  const inputs = await store.inputs("h");
  inputs.rows = inputs.rows.filter((r) => r.who !== golden.slipping.account);
  const v = ownerView({ inputs, calls: [], log: await store.recent("h"), owner: { name: "Dale" }, now: T0 });
  assert.equal(v.state, "quiet");
  assert.equal(v.line, "All accounts on rhythm this week.");
});

test("the greeting counts only money graded as landed in the last seven days", () => {
  const landed = (days, cents) => ({ state: "landed", credited_cents: cents, updated_at: later(-days).toISOString() });
  assert.equal(greeting({ name: "Mike", now: T0, calls: [landed(2, 100000), landed(3, 24000), landed(9, 500000), { state: "missed", credited_cents: 0, updated_at: T0.toISOString() }] }),
    "Morning, Mike. $1,240 made and kept this week.");
  assert.equal(partOfDay(new Date(`${golden.fixed_day}T20:00:00Z`)), "Afternoon");
  assert.equal(partOfDay(new Date(`${golden.fixed_day}T23:30:00Z`)), "Evening");
});

test("every state speaks plainly: no engineering words, no error codes, one action each", async () => {
  const store = await read();
  const views = [await viewOf(store, T0), await viewOf(store, later(12)), await viewOf(memoryStore({ clients: { h: { setup } } }), T0)];
  for (const v of views) {
    for (const s of [v.greeting, v.line, v.action.label]) assert.doesNotMatch(s, NEVER_SAY, s);
    const page = text(ownerPage(v, {}));
    assert.doesNotMatch(page, NEVER_SAY, `${v.state}: ${page.match(NEVER_SAY)?.[0]}`);
    assert.doesNotMatch(page, /!/, "no exclamation marks");
    assert.equal((ownerPage(v, {}).match(/data-upload/g) ?? []).length, 1, `${v.state}: one action`);
  }
});

test("the frame: the rail holds only rooms that exist, the top bar the business and the pulse", async () => {
  const page = ownerPage(await viewOf(await read(), T0), { width: 1120, height: 780 });
  assert.deepEqual(ROOMS.map((r) => r.key), ["home"]);
  assert.equal((page.match(/class="ow-room(?: is-here)?"/g) ?? []).length, ROOMS.length);
  assert.ok(page.includes('aria-current="page"'));
  assert.ok(page.includes(`<p class="ow-business">${setup.business}</p>`));
  assert.ok(page.includes('class="ow-pulse'));
  assert.ok(page.includes('data-level="middle"'), "a laptop opens on the middle level, where names can be read");
  assert.ok(ownerPage(await viewOf(await read(), T0), { width: 366, height: 700, phone: true }).includes('data-level="far"'));
});

test("a file is told apart by what is in it: invoices, supplier bills or a bank statement", () => {
  assert.equal(readAnyFile(files[`${PREFIX}invoice-lines.csv`]).kind, "invoices");
  assert.equal(readAnyFile(files[`${PREFIX}supplier-bills.csv`]).kind, "bills");
  assert.equal(readAnyFile(files[`${PREFIX}bank-statement.csv`]).kind, "statement");
  const no = readAnyFile("colour,size\nred,large\n");
  assert.equal(no.kind, null);
  assert.match(no.ask, /^I can't read this file yet\. I need /);
});

// ── the route ──
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const routeDb = () => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" }, "tok-none": { id: "un" } } });
const req = (method, token, body) => new Request("https://www.hubricon.com/api/owner", {
  method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});

test("the route: a signed-in owner sees their own business and never another's", async () => {
  const store = memoryStore({ clients: { [A]: { ...henderson(), setup: { ...setup, business: "Henderson Supply" } }, [B]: { setup: { business: "Other Foods MARKER-B" } } } });
  const deps = { env: ENV, db: routeDb(), makeStore: () => store, now: () => T0 };
  assert.equal((await handleOwner(req("GET"), deps)).status, 401);
  assert.equal((await handleOwner(req("GET", "tok-bad"), deps)).status, 401);
  const none = await handleOwner(req("GET", "tok-none"), deps);
  assert.equal(none.status, 403);
  assert.match((await none.json()).say, /not linked to a business yet/);
  const a = await handleOwner(req("GET", "tok-a"), deps);
  assert.equal(a.status, 200);
  const body = JSON.stringify(await a.json());
  assert.ok(body.includes("Henderson Supply") && body.includes("Morning, Dale."));
  assert.ok(!body.includes("MARKER-B"), "another client's data never reaches this owner");
  const b = await (await handleOwner(req("GET", "tok-b"), deps)).json();
  assert.equal(b.view.state, "empty");
  assert.equal(b.view.business, "Other Foods", "before any file, the name on the client's own row");
  assert.equal((await handleOwner(req("GET", "tok-a"), { ...deps, env: {} })).status, 503);
});

test("the route: a file sent is kept and read at once, and a file it cannot read is answered in plain words", async () => {
  const store = memoryStore({ clients: { [B]: { setup: { business: "Other Foods" } } } });
  const deps = { env: ENV, db: routeDb(), makeStore: () => store, now: () => T0 };
  const sent = await handleOwner(req("POST", "tok-b", { file: { name: "invoices.csv", text: files[`${PREFIX}invoice-lines.csv`] } }), deps);
  assert.equal(sent.status, 200);
  const got = await sent.json();
  assert.equal(got.read.kind, "invoices");
  assert.ok(got.read.lines > 1000);
  assert.ok(["live", "quiet"].includes(got.view.state), got.view.state);
  assert.ok((await store.calls(B)).length > 0, "the agent ran on the file inside the request");
  const bad = await handleOwner(req("POST", "tok-b", { file: { name: "x.csv", text: "colour,size\nred,large\n" } }), deps);
  assert.equal(bad.status, 422);
  assert.match((await bad.json()).say, /^I can't read this file yet/);
  assert.equal((await handleOwner(req("POST", "tok-b", { file: { name: "x.csv", text: "  " } }), deps)).status, 422);
});

test("the app installs: a manifest that opens /app, a service worker, and icons from the Range H", () => {
  const m = JSON.parse(readFileSync(new URL("../app.webmanifest", import.meta.url), "utf8"));
  assert.equal(m.start_url, "/app");
  assert.equal(m.display, "standalone");
  for (const i of m.icons) assert.ok(existsSync(new URL(`..${i.src}`, import.meta.url)), i.src);
  const app = readFileSync(new URL("../app.html", import.meta.url), "utf8");
  assert.ok(app.includes('rel="manifest" href="/app.webmanifest"') && app.includes('src="/assets/owner-app.js"'));
  assert.ok(existsSync(new URL("../sw.js", import.meta.url)));
});
