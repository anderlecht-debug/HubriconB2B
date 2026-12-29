// The owner app's Home (docs/history/SPEC.md sections 10 and 9.5, task 7a), on Henderson Supply's made-up
// files: every state is reachable and says one plain sentence with one action, the greeting counts only
// money graded as landed, the route shows a signed-in owner their own business and nobody else's, and a
// file sent is read at once.
import { freshState } from "./today_screen.js";
import { importPurchaseOrders, importStockSheet } from "./stock.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { MENU, NEVER_SAY, OWN_AI, ROOMS, SAMPLE_BUILT, builtFrom, greeting, ownerView, todayLine, partOfDay, readTools, spanOf } from "./owner.js";
import { SIGN_IN_FIRST, SITTING_OVER, handleOwner, readAnyFile } from "./owner_route.js";
import { sittingToken } from "./sitting.js";
import { COOKIE, handleSignIn } from "./sign_in_server.js";
import { seatSignedIn } from "./seat.js";
import { memorySignInStore, softPasskey } from "./sign_in_fakes.mjs";
import { carryOf, carryWhen } from "./carry.js";
import { invoiceLinesCsv } from "./start.js";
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
  stock_count: { name: `${PREFIX}stock-count.csv`, rows: importStockSheet(files[`${PREFIX}stock-count.csv`]).rows, at },
  purchase_orders: { name: `${PREFIX}purchase-orders.csv`, rows: importPurchaseOrders(files[`${PREFIX}purchase-orders.csv`]).rows, at },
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
  return ownerView({ inputs, log: await store.recent("h"), owner, now });
};
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
/** The app's own words: a note drafted in the owner's name to a buyer is theirs to the buyer, so it is left out. */
const ownWords = (html) => text(html.replace(/<p class="ow-dreply">[\s\S]*?<\/p>/g, " "));
const esc = (t) => t.replace(/&/g, "&amp;").replace(/'/g, "&#39;").replace(/"/g, "&quot;");

test("live: Today names only what the owner keeps or can keep, and nothing Hubris would do on its own", async () => {
  const store = await read();
  const v = await viewOf(store, T0);
  assert.equal(v.state, "live");
  assert.equal(v.business, setup.business);
  assert.equal(v.greeting, "Morning, Dale.");
  // Hagen, 2026-12-19, on a card: "Only what owners name or keep". The file is read, and nothing is sealed or sent
  assert.ok(!("calls" in store), "no move of its own: the store keeps no calls");
  assert.ok(store.logs.some((l) => l.what === "found"), "what it found is in the log");
  assert.ok(!store.outbox.some((e) => e.type === "send"), "no note to a buyer");
  // the sentence: the lists ready from the owner's own invoices, and the way to Build, where Keep is
  const n = v.yours.proposed.length;
  assert.ok(n > 0);
  assert.equal(v.line, `${["No", "One", "Two", "Three"][n]} ${n === 1 ? "list is" : "lists are"} ready from your own invoices. Turn on the ones you want in Build.`);
  assert.deepEqual(v.action, { kind: "room", room: "built", label: "Open Build" });
  // what Hubris found in the files is among them, as a list to keep: prices behind cost, a supplier's rise
  assert.ok(v.yours.proposed.some((p) => p.from === "found"), JSON.stringify(v.yours.proposed.map((p) => p.key)));
  assert.doesNotMatch(v.line, /late on its usual order|ordering less|moves? waits?/);
  const home = ownerPage(v, {});
  assert.ok(!home.includes("WAITING FOR YOUR YES"), "no move waits for a yes");
  assert.ok(!home.includes("data-answer"), "no Yes, Not now or Stop this anywhere");
  assert.ok(home.includes('data-td-folder="card:ready"'), "the ready lists are a folder of their own");
  assert.ok(ownerPage(v, { desk: { ...freshState(), folder: "card:ready" } }).includes(`Ready for you · ${n}`), "and are named in it");
  const quiet = ownerPage({ ...v, gaps: [] }, {});
  assert.ok(quiet.includes(esc(v.line)) && quiet.includes('<a class="ow-action" href="#built">Open Build</a>'), "with nothing open, the sentence and the way there");
  assert.equal(v.month, undefined, "no month line: nothing is counted toward a month");
  assert.ok(!home.includes("data-month"));
  assert.equal(v.tree.accounts.length, 40);
  assert.deepEqual(v.tree.roots.filter((r) => ["invoices", "bills", "bank"].includes(r.key)).map((r) => r.health), ["live", "live", "live"]);
});

test("Today's sentence, in order: a kept list with someone on it, one they opened and have not turned on, the ready lists, then nothing", () => {
  assert.deepEqual(todayLine({ own: { due: [{ name: "Late on their usual", total: 3 }, { name: "Slow to pay", total: 1 }, { name: "Gone quiet", total: 0 }] } }),
    { state: "live", action: null, line: "Your list Late on their usual has 3 today. 1 more of yours has someone on it." });
  assert.deepEqual(todayLine({ own: { due: [{ name: "Slow to pay", total: 0 }] }, yours: { lists: [{}], proposed: [{ from: "found", name: "Gone quiet" }, { from: "gap", name: "Running low" }] } }),
    { state: "live", action: { kind: "room", room: "built", label: "Open Build" }, line: "Running low is open and not on yet. Turn it on in Build." });
  // a list that couldn't be worked out is never "nothing needs you", and an earlier version is said to be one
  assert.equal(todayLine({ own: { due: [{ name: "Slow to pay", total: 0, held: "x" }] }, yours: { lists: [{}] } }).line, "Your list Slow to pay couldn't be worked out today. We see it on our side too.");
  assert.equal(todayLine({ own: { due: [{ name: "Slow to pay", total: 2, recalled: "x" }] } }).line, "Your list Slow to pay has 2 today, from the version before its last change.");
  assert.equal(todayLine({ yours: { lists: [], proposed: [{ from: "found", name: "Gone quiet" }] } }).line, "One list is ready from your own invoices. Turn on the ones you want in Build.");
  assert.deepEqual(todayLine({ yours: { lists: [{}], proposed: [{ from: "found", name: "Gone quiet" }] } }),
    { state: "quiet", line: "Nothing needs you right now.", action: { kind: "upload", label: "Send this week's file" } });
});

/** A business that opened its tree on the call and has no file now (they asked for them deleted). */
const opened = { ...setup, steps: { opened_at: T0.toISOString() } };

test("empty: a business with its tree open and no file gets a seedling and one action", async () => {
  const v = ownerView({ inputs: null, owner: { name: "Dale", setup: opened }, now: T0 });
  assert.equal(v.state, "empty");
  assert.equal(v.line, "Drop your first file and Hubris starts mapping your business.");
  assert.equal(v.action.label, "Drop your first file");
  const page = ownerPage(v, { width: 1120, height: 780 });
  assert.ok(page.includes(v.line) && page.includes("Send your first file"), "the sentence and the one button");
  assert.equal((page.match(/data-upload/g) ?? []).length, 1);
  assert.ok(!page.includes("<svg data-level"), "no tree before the first account");
});

test("a file that arrived after the last look is already in what Today shows, so Today says what it holds, never that it is coming", async () => {
  const store = await read();
  // a new invoice export lands an hour later: its lines are in the store, and in every figure on the page
  const c = store.inputsOf.h;
  c.invoices.at = new Date(T0.getTime() + 3600000).toISOString();
  const v = await viewOf(store, new Date(T0.getTime() + 3601000));
  assert.doesNotMatch(v.line, /^Reading/);
  assert.equal(v.line, (await viewOf(await read(), T0)).line, "the same sentence as before it came: the same lines");
  // with no invoices at all there is nothing else to say yet, and the ring draws round (lib/hubris_state.js)
  const inputs = { ...(await store.inputs("h")), rows: [], received: { bills: new Date(T0.getTime() + 3600000).toISOString() } };
  const b = ownerView({ inputs, log: await store.recent("h"), owner: { name: "Dale" }, now: new Date(T0.getTime() + 3601000) });
  assert.equal(b.state, "loading");
  assert.match(b.line, /^Reading your supplier bills: [\d,]+ lines\.$/);
  assert.ok(ownerPage(b, {}).includes(`<span class="ow-pulse ow-ring is-reading" role="img" aria-label="Hubris: ${b.line}">`));
});

test("broken: a file the agent could not read says so, snaps its root, and asks for it again", async () => {
  const store = await read();
  store.inputsOf.h.invoices.at = later(1).toISOString();
  await store.log({ client_id: "h", at: later(1).toISOString(), trigger: "file", what: "broken", detail: { error: "a line with no date" } });
  const v = await viewOf(store, later(1));
  assert.equal(v.state, "broken");
  assert.match(v.line, /^I couldn't read the invoice export that arrived on Dec 1\. Send it again and I'll pick up from there\.$/);
  assert.equal(v.action.label, "Send it again");
  assert.ok(ownerPage(v, {}).includes(`<p class="td-line1" data-live>${esc(v.line)}</p>`), "said across the top of Today");
  assert.ok(ownerPage({ ...v, businessMap: { html: "" } }, { room: "business", root: true }).includes('data-root="invoices" data-health="broken"'), "and on the tree, on Your business");
});

test("stale: an overdue file says how long ago it arrived and dries its root", async () => {
  const v = await viewOf(await read(), later(12));
  assert.equal(v.state, "stale");
  assert.equal(v.line, "Your last invoice export arrived 12 days ago.");
  assert.equal(v.action.label, "Send this week's file");
  assert.ok(ownerPage(v, {}).includes("Send this week&#39;s file"));
  assert.ok(ownerPage({ ...v, businessMap: { html: "" } }, { room: "business", root: true }).includes('data-root="invoices" data-health="stale"'));
});

test("quiet: once the owner keeps their lists and none has anyone on it today, nothing needs them", async () => {
  const store = await read();
  const inputs = await store.inputs("h");
  const first = ownerView({ inputs, log: await store.recent("h"), owner: { name: "Dale" }, now: T0 });
  // a list kept that shows nobody today: an account past twice a long gap
  inputs.own = [{ name: "Very late", asked: "Who's more than a year past their usual order?", measure: "days_past_usual", op: "over", value: 365, every: "day" }];
  inputs.setup = { ...inputs.setup, discovery: null };
  const v = ownerView({ inputs, log: await store.recent("h"), owner: { name: "Dale" }, now: T0 });
  assert.equal(first.state, "live", "before any is kept, the ready lists are the sentence");
  assert.equal(v.state, "quiet");
  assert.equal(v.line, "Nothing needs you right now.");
  assert.doesNotMatch(v.line, /rhythm/);
});

test("the greeting is the part of the day and the name, and counts no money", () => {
  assert.equal(greeting({ name: "Mike", now: T0 }), "Morning, Mike.");
  assert.equal(greeting({ now: T0 }), "Morning.");
  assert.equal(partOfDay(new Date(`${golden.fixed_day}T20:00:00Z`)), "Afternoon");
  assert.equal(partOfDay(new Date(`${golden.fixed_day}T23:30:00Z`)), "Evening");
});

test("every state speaks plainly: no engineering words, no error codes, one action each", async () => {
  const store = await read();
  const views = [await viewOf(store, T0), await viewOf(store, later(12)), ownerView({ inputs: null, owner: { setup: opened }, now: T0 })];
  for (const v of views) {
    for (const s of [v.greeting, v.line, v.action?.label ?? ""]) assert.doesNotMatch(s, NEVER_SAY, s);
    const page = ownWords(ownerPage(v, {}));
    assert.doesNotMatch(page, NEVER_SAY, `${v.state}: ${page.match(NEVER_SAY)?.[0]}`);
    for (const room of ["home", "built", "wiring"]) {
      const words = ownWords(ownerPage(v, { room }));
      assert.doesNotMatch(words, NEVER_SAY, `${v.state} ${room}`);
      // "AI" is only ever the owner's own: Hubris is never called one
      assert.equal((words.match(/\bAI\b/g) ?? []).length, (words.match(OWN_AI) ?? []).length, `${v.state} ${room}: ${words.match(/.{30}\bAI\b.{10}/)?.[0]}`);
    }
    assert.doesNotMatch(page, /!/, "no exclamation marks");
    // a file that is late or could not be read is said across the top with its one button; any other morning opens on the work
    const buttons = (ownerPage(v, {}).match(/class="ow-action"/g) ?? []).length;
    assert.equal(buttons, ["stale", "broken"].includes(v.state) ? 1 : 0, `${v.state}: one action beside its sentence, or none`);
  }
});

test("the frame: three tabs, Today, Build and Your business, Settings behind the initial, and Hubris's mark in its state", async () => {
  const v = await viewOf(await read(), T0);
  const page = ownerPage(v, { width: 1120, height: 780 });
  // Hagen, 2026-12-12: "I want it to be clutter-free. Not a ton of tabs, 3 max." The third is the Record since
  // 2026-12-18, and Settings moved into the company menu (docs/build/FDE.md, "What the signed-in screen shows")
  assert.deepEqual(ROOMS.map((r) => r.key), ["home", "built", "business"]);
  assert.deepEqual(ROOMS.map((r) => r.name), ["Today", "Build", "Your business"], "three tabs at most, each named by what the owner gets from it");
  assert.deepEqual(MENU.map((r) => [r.key, r.name]), [["wiring", "Settings"]]);
  assert.deepEqual(v.rooms, ROOMS);
  assert.deepEqual(v.menu, MENU);
  const tabsOf = (html) => [...html.matchAll(/<a class="ow-tab(?: is-here)?" href="#([a-z]+)" data-room="\1"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(tabsOf(page), [["home", "Today"], ["built", "Build"], ["business", "Your business"]]);
  for (const room of ["built", "yours", "record"]) assert.ok(ownerPage(v, { room }).includes('class="ow-tab is-here" href="#built"'), room);
  // Settings opens from the menu, and no tab is marked while it is open
  const settings = ownerPage(v, { room: "wiring" });
  assert.match(settings, /^<div class="ow ow-app" data-room="wiring">/);
  assert.ok(settings.includes('<a class="ow-menu-i is-here" href="#wiring" data-room="wiring" aria-current="page"><b>Settings</b>'));
  assert.ok(!settings.includes("ow-tab is-here"));
  // a room that went (or never was) opens Today
  for (const gone of ["calls", "verdict", "audience", "nowhere"]) assert.match(ownerPage(v, { room: gone }), /^<div class="ow ow-app" data-room="home">/);
  assert.ok(page.includes('aria-current="page"'));
  // the company's own Hubris by name, its mark in a ring that keeps the pulse's class, and its state in words
  assert.ok(page.includes(`<p class="ow-business">${setup.business}<span class="ow-hub-n"> · Hubris</span></p>`));
  assert.match(page, /<span class="ow-pulse ow-ring is-(?:waiting|acting|quiet)" role="img" aria-label="Hubris: [^"]+">/);
  assert.ok(page.includes('<p class="ow-state" data-state-said>'));
  // the person's initial opens the menu: Settings, then signing out
  assert.match(page, /<details class="ow-menu" data-menu><summary class="ow-me" aria-label="[^"]+: the menu">(?:<span class="ow-me-n">[^<]+<\/span>)?<span class="ow-initial" aria-hidden="true">[A-Z]<\/span><\/summary>/);
  assert.ok(page.includes('<button type="button" class="ow-menu-out" data-sign-out>Sign out</button>'));
  const map = (size) => ownerPage({ ...v, businessMap: { html: "" } }, { room: "business", root: true, ...size });
  assert.ok(map({ width: 1120, height: 780 }).includes('data-level="middle"'), "a laptop opens the tree on the middle level, where names can be read");
  assert.ok(map({ width: 366, height: 700, phone: true }).includes('data-level="far"'));
});

test("a file is told apart by what is in it: invoices, supplier bills, a bank statement, purchase orders or a stock count", () => {
  assert.equal(readAnyFile(files[`${PREFIX}invoice-lines.csv`]).kind, "invoices");
  assert.equal(readAnyFile(files[`${PREFIX}supplier-bills.csv`]).kind, "bills");
  assert.equal(readAnyFile(files[`${PREFIX}bank-statement.csv`]).kind, "statement");
  assert.equal(readAnyFile(files[`${PREFIX}purchase-orders.csv`]).kind, "purchase_orders");
  assert.equal(readAnyFile(files[`${PREFIX}stock-count.csv`]).kind, "stock_count");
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
  assert.equal(b.view.state, "setup", "a business that has sent nothing is still being set up");
  assert.equal(b.view.business, "Other Foods MARKER-B", "before any file, the name from its own setup");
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
  assert.equal(got.view.state, "setup", "the screen stays until the owner opens their tree");
  const opening = await (await handleOwner(req("POST", "tok-b", { open: true }), deps)).json();
  assert.ok(["live", "quiet"].includes(opening.view.state), opening.view.state);
  assert.ok(store.logs.some((l) => l.what === "read" && l.detail.invoice_lines > 1000), "the agent ran on the file inside the request");
  const bad = await handleOwner(req("POST", "tok-b", { file: { name: "x.csv", text: "colour,size\nred,large\n" } }), deps);
  assert.equal(bad.status, 422);
  assert.match((await bad.json()).say, /^I can't read this file yet/);
  assert.equal((await handleOwner(req("POST", "tok-b", { file: { name: "x.csv", text: "  " } }), deps)).status, 422);
});

// ── a setup sitting (lib/sitting.js): from the card-saved page straight into setup, with no sign-in link ──
const SIT_ENV = { ...ENV, CHECKOUT_TOKEN_SECRET: "a-secret-for-the-sitting" };
// Henderson's owner signs in; Other Foods paid today and nobody has opened its sign-in link
const sitDb = ({ signedIn = null } = {}) => fakeDb({
  clients: [
    { id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson", plan: "self_serve", status: "active" },
    { id: B, company_name: "Other Foods", contact_name: "Pat", plan: "self_serve", status: "active" },
  ],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, {
  users: [{ id: "ua", email: "dale@henderson.example", last_sign_in_at: "2026-11-20T15:00:00Z" }, { id: "ub", email: "pat@otherfoods.example", last_sign_in_at: signedIn }],
  sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } },
});
const sitFor = (clientId, { until = T0.getTime() + 3600000, secret = SIT_ENV.CHECKOUT_TOKEN_SECRET } = {}) => sittingToken(secret, { clientId, until });
const sat = (method, token, body, query = "") => new Request(`https://www.hubricon.com/api/owner${query}`, {
  method, headers: { authorization: `Sitting ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});

test("a sitting: setup from the card-saved page, for the business that card page made and no other", async () => {
  const store = memoryStore({ clients: { [A]: { ...henderson(), setup: { ...setup, business: "Henderson Supply MARKER-A" } }, [B]: {} } });
  const deps = { env: SIT_ENV, db: sitDb(), makeStore: () => store, now: () => T0 };
  const token = sitFor(B);
  // Home is the setup screen, with the business's name and nothing of anyone else's
  const home = await handleOwner(sat("GET", token), deps);
  assert.equal(home.status, 200);
  const first = await home.json();
  assert.equal("made" in await (await handleOwner(sat("GET", token), { ...deps, built: { store: {} } })).json(), false, "a sitting is never told to ask for reminders");
  assert.equal(first.view.state, "setup");
  assert.equal(first.view.business, "Other Foods");
  assert.ok(!JSON.stringify(first).includes("MARKER-A"), "another client's data never reaches a sitting");
  // setup's own answers go through: the export, the bank panel, and "Open my tree"
  const sent = await handleOwner(sat("POST", token, { file: { name: "invoices.csv", text: files[`${PREFIX}invoice-lines.csv`] } }), deps);
  assert.equal(sent.status, 200);
  assert.equal((await sent.json()).read.kind, "invoices");
  assert.equal((await handleOwner(sat("POST", token, { skip: "bank" }), deps)).status, 200);
  const opened = await (await handleOwner(sat("POST", token, { open: true }), deps)).json();
  assert.ok(["live", "quiet"].includes(opened.view.state), opened.view.state);
  // and looking at the tree it grew: Today again, an account's page
  assert.equal((await handleOwner(sat("GET", token, null, `?account=${encodeURIComponent(opened.view.tree.accounts[0].name)}`), deps)).status, 200);
  // the house rules and the share button went with the moves (2026-12-20): a sitting cannot send either
  for (const body of [{ rules: {} }, { shared: opened.view.tree.accounts[0].name }]) assert.equal((await handleOwner(sat("POST", token, body), deps)).status, 403, JSON.stringify(body));
  // there is no Ask box to ask from, in a sitting or out of one (the owner's own AI is the only place to ask)
  assert.equal((await handleOwner(sat("POST", token, { ask: "who is slipping?" }), deps)).status, 403);
});

// ── Hubricon's own sign-in (lib/sign_in_server.js): the session cookie a passkey opened names the person, and their
// seat the business ──
test("the owner's own sign-in: a passkey's session cookie opens their business, and nothing changes from another site", async () => {
  const signIn = memorySignInStore({ users: [{ id: "ua", email: "dale@henderson.example" }] });
  const env = { SIGN_IN_SECRET: "test-secret", VERCEL_ENV: "production" };
  const mails = [];
  const post = (body, cookie = "") => handleSignIn(new Request("https://www.hubricon.com/api/signin", {
    method: "POST", headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com", "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body),
  }), { env, store: signIn, now: () => T0, mail: async (to, m) => { mails.push(m); return { ok: true }; } });
  await post({ do: "code", email: "dale@henderson.example" });
  const code = /code is (\d{6})/.exec(mails[0].text)[1];
  const { ticket } = await (await post({ do: "check", email: "dale@henderson.example", code })).json();
  const reg = await (await post({ do: "register", ticket })).json();
  const done = await post({ do: "registered", id: reg.id, ticket, response: softPasskey().create(reg.options) });
  const cookie = done.headers.get("set-cookie").split(";")[0];
  assert.ok(cookie.startsWith(`${COOKIE}=`));
  const store = memoryStore({ clients: { [A]: { ...henderson(), setup: { ...setup, business: "Henderson Supply" } }, [B]: {} } });
  const deps = { env: SIT_ENV, db: sitDb(), makeStore: () => store, signIn: () => signIn, now: () => T0 };
  const ask = (method, body, headers = {}) => handleOwner(new Request("https://www.hubricon.com/api/owner", {
    method, headers: { host: "www.hubricon.com", cookie, ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined,
  }), deps);
  const home = await ask("GET");
  assert.equal(home.status, 200);
  assert.equal((await home.json()).view.business, "Henderson Supply");
  // a change from our own page goes through; the same from another site, or with no origin, does not
  assert.equal((await ask("POST", { skip: "bank" }, { origin: "https://www.hubricon.com", "sec-fetch-site": "same-origin" })).status, 200);
  assert.equal((await ask("POST", { skip: "bank" }, { origin: "https://evil.example", "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await ask("POST", { skip: "bank" })).status, 403);
  // signed out, the same cookie opens nothing
  await post({ do: "out" }, cookie);
  assert.equal((await ask("GET")).status, 401);
  // and the first sign-in counts as the owner's first, so a sitting for that business ends (lib/seat.js)
  const db = sitDb();
  assert.equal(await seatSignedIn(db, B), false);
  db.store.sign_in_sessions = [{ id: "s1", user_id: "ub" }];
  assert.equal(await seatSignedIn(db, B), true);
});

test("a sitting never makes what outlasts it, moves money, sends a move out or exports: those wait for the sign-in", async () => {
  const store = memoryStore({ clients: { [B]: { ...henderson(), setup: { ...setup, business: "Other Foods", steps: { opened_at: T0.toISOString() } } } } });
  const deps = { env: SIT_ENV, db: sitDb(), makeStore: () => store, now: () => T0, makeStripe: () => { throw new Error("a sitting never reaches Stripe to change a plan"); } };
  const token = sitFor(B);
  const refused = [
    ["POST", { mcp: { do: "key" } }], ["POST", { mcp: { do: "off" } }], ["POST", { push: { subscription: { endpoint: "https://push.example/x", keys: { p256dh: "k", auth: "a" } } } }],
    ["POST", { plan: { do: "cancel", why: "" } }], ["POST", { plan: { do: "pause" } }], ["POST", { plan: { do: "card" } }],
    ["POST", { ordering: { do: "on" } }], ["POST", { booking: { do: "add", account: "Joe's Diner", type: "delivery", date: "2026-12-10", time: "07:00" } }],
    ["POST", { bookingTypes: ["delivery"] }], ["POST", { takeover: "Ledgerline" }], ["POST", { answer: { call: "x", do: "yes" } }], ["POST", { rules: {} }], ["POST", { shared: "Joe's Diner" }],
    ["POST", { own: { do: "drop", name: "Fryer oil watch" } }], ["POST", { own: { do: "keep", key: "p:item:FRY35" } }], ["POST", { own: { do: "put_back", name: "Fryer oil watch" } }],
    ["POST", { file: { name: "x.csv", text: "a,b" }, mcp: { do: "key" } }],
    ["GET", null, "?orders=csv"],
  ];
  const before = JSON.stringify(await store.recent(B, 400));
  for (const [method, body, query = ""] of refused) {
    const res = await handleOwner(sat(method, token, body, query), deps);
    assert.equal(res.status, 403, `${method} ${query || JSON.stringify(body).slice(0, 40)}`);
    const said = await res.json();
    assert.equal(said.signin, true);
    assert.equal(said.say, SIGN_IN_FIRST);
    assert.ok(!("view" in said) && !("mcp" in said) && !("plan" in said));
  }
  assert.equal(JSON.stringify(await store.recent(B, 400)), before, "nothing was changed or logged by a refused ask");
  // the same owner, signed in by their emailed link, is asked none of this
  assert.notEqual((await handleOwner(req("POST", "tok-b", { own: { do: "drop", name: "Fryer oil watch" } }), deps)).status, 403);
});

test("a sitting that has ended, was made up, or names a business whose owner has signed in opens nothing", async () => {
  const store = memoryStore({ clients: { [A]: henderson(), [B]: {} } });
  const deps = { env: SIT_ENV, db: sitDb(), makeStore: () => store, now: () => T0 };
  const over = async (token, why, d = deps) => {
    const res = await handleOwner(sat("GET", token), d);
    assert.equal(res.status, 401, why);
    assert.equal((await res.json()).say, SITTING_OVER, why);
  };
  await over(sitFor(B, { until: T0.getTime() }), "its two hours are up");
  await over(sitFor(B, { until: T0.getTime() - DAY }), "long over");
  await over(sitFor(B, { secret: "somebody-else's-secret" }), "sealed with another secret");
  await over(`${sitFor(B).slice(0, -3)}AAA`, "changed");
  await over("made-up", "made up");
  await over(sitFor(A), "a business whose owner has signed in");
  await over(sitFor("33333333-3333-4333-8333-333333333333"), "a client that does not exist");
  await over(sitFor(B), "no secret set here", { ...deps, env: ENV });
  // a sitting is not a sign-in: sent as a session's token it is nobody
  const asBearer = await handleOwner(req("GET", sitFor(B)), deps);
  assert.equal(asBearer.status, 401);
  assert.match((await asBearer.json()).say, /^Sign in to open your business\.$/);
  // and a session's token is not a sitting
  await over("tok-b", "a session's token sent as a sitting");
  // while it is good, it opens
  assert.equal((await handleOwner(sat("GET", sitFor(B)), deps)).status, 200);
});

test("the owner's own sign-in ends a sitting, on every device: whoever saved the card has no way in after it", async () => {
  // a card saved under somebody's email seats that email's owner; once they open their sign-in link the business is
  // theirs alone, and the sitting the card page was given reads nothing they send from then on
  const store = memoryStore({ clients: { [B]: {} } });
  const db = sitDb();
  const deps = { env: SIT_ENV, db, makeStore: () => store, now: () => T0 };
  const token = sitFor(B);
  assert.equal((await handleOwner(sat("GET", token), deps)).status, 200);
  db.users.find((u) => u.id === "ub").last_sign_in_at = T0.toISOString();
  for (const [method, body] of [["GET", null], ["POST", { file: { name: "invoices.csv", text: files[`${PREFIX}invoice-lines.csv`] } }]]) {
    const res = await handleOwner(sat(method, token, body), deps);
    assert.equal(res.status, 401, method);
    assert.equal((await res.json()).say, SITTING_OVER);
  }
  assert.equal(JSON.stringify(await store.recent(B, 400)), "[]", "and nothing it sent was taken in");
  // the owner, signed in, is where they were
  assert.equal((await handleOwner(req("GET", "tok-b"), deps)).status, 200);
});

test("a read that fails is not a sitting that ended: the browser keeps its token and asks again", async () => {
  const store = memoryStore({ clients: { [B]: {} } });
  for (const broken of ["clients.select", "client_users.select", "auth.getUserById"]) {
    const db = sitDb();
    db.fail[broken] = "the connection dropped";
    const res = await handleOwner(sat("GET", sitFor(B)), { env: SIT_ENV, db, makeStore: () => store, now: () => T0 });
    assert.equal(res.status, 500, broken);
    assert.notEqual((await res.json()).say, SITTING_OVER, broken);
    delete db.fail[broken];
    assert.equal((await handleOwner(sat("GET", sitFor(B)), { env: SIT_ENV, db, makeStore: () => store, now: () => T0 })).status, 200, `${broken}, back`);
  }
});

test("a file sent in a sitting mails nothing: an alert's words reach no address nobody has signed in from", async () => {
  // somebody saves a card under any address and sends a file whose account names are their own words. What Hubris
  // raises from it is on Home and The Calls; no email carries it, in that request or in any catch-up after.
  const sentTo = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === "https://api.resend.com/emails") { sentTo.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: "em_1" }), { status: 200 }); }
    throw new Error(`a sitting reached ${url}`);
  };
  try {
    const env = { ...SIT_ENV, TEST_MODE: "off", RESEND_API_KEY: "re_test" };
    const store = memoryStore({ clients: { [B]: { contact: { email: "anyone@typed-at-checkout.example", business: "Other Foods" }, signed_in: false } } });
    const deps = { env, db: sitDb(), makeStore: () => store, now: () => T0 };
    const token = sitFor(B);
    for (const name of ["invoice-lines", "supplier-bills", "bank-statement"]) {
      const sent = await handleOwner(sat("POST", token, { file: { name: `${name}.csv`, text: files[`${PREFIX}${name}.csv`] } }), deps);
      assert.equal(sent.status, 200, name);
      // an alert waiting to go out, made up so the guard has something to hold back (a file itself raises none now)
      if (name === "invoice-lines") await store.emit({ client_id: B, at: T0.toISOString(), type: "push", body: { call: null, title: "Your lists are ready", body: "Two lists are ready in Build, from MARKER-TYPED words." } });
    }
    await handleOwner(sat("POST", token, { open: true }), deps);
    const raised = store.outbox.filter((e) => e.type === "push");
    assert.ok(raised.length > 0, "an alert waits: the test has something to hold back");
    assert.deepEqual(sentTo, [], "no email left for the typed address");
    assert.equal((await store.waiting("push")).length, 0, "and none waits to be mailed later");
    assert.equal(store.logs.filter((l) => l.what === "not_emailed").length, raised.length);
    assert.ok(!store.logs.some((l) => l.what === "emailed"));
    // the alerts themselves are in the app, where the owner is looking
    const home = await (await handleOwner(sat("GET", token), deps)).json();
    assert.ok(JSON.stringify(home.view).length > 0 && home.view.state !== "setup");
  } finally { globalThis.fetch = realFetch; }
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

test("the browser script answers every control the pages draw", () => {
  // an emptied or half-written assets/owner-app.js once passed every other test; this one fails it
  // Home's camera (task 16a) lives beside it in assets/owner-tree.js, which owner-app.js imports
  const app = ["../assets/owner-app.js", "../assets/owner-tree.js", "../assets/owner-today.js"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  // the pages are drawn by lib/owner_page.js, and the tree, the branch and the rings by lib/tree.js
  const page = ["./owner_page.js", "./onboarding_page.js", "./tree.js", "./customers_table.js", "./owner_first_card.js", "./build_page.js", "./built_page.js", "./built_table.js"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  assert.ok(app.includes('import { alertsPanel, mcpMade, ownerPage, passkeysPanel, peoplePanel, planPanel } from "/lib/owner_page.js"'));
  const controls = ["data-upload", "data-drop", "data-said", "data-live", "data-count", "data-open", "data-skip", "data-bank",
    "data-leaf", "data-stock-copy", "data-first", "data-first-said", "data-customers", "data-customers-show", "data-search-box", "data-search-open", "data-business-search",
    "data-plan", "data-plan-do", "data-plan-cancel", "data-plan-exit", "data-plan-keep",
    "data-alerts", "data-alerts-on", "data-alerts-off", "data-alerts-said",
    "data-mcp-open", "data-mcp-dialog", "data-mcp-close", "data-mcp-make", "data-mcp-made", "data-mcp-said", "data-mcp-state", "data-mcp-copy", "data-mcp-download", "data-mcp-off",
    "data-tree", "data-zoom", "data-whole",
    // Built: a list ready for the owner kept, a list taken out, and what was said about either
    "data-own-keep", "data-own-drop", "data-yours-said",
    // Your gaps: the box where the owner says one, one taken out, and what was said about either
    "data-gap-form", "data-gap-words", "data-gap-drop", "data-gap-said",
    // a build's own screen: said another way, put back, and the way down to what it found
    "data-gap-again", "data-own-back", "data-jump", "data-wiring", "data-trace",
    // onboarding: a close-call join answered, and, in a sitting, the way to their own sign-in
    "data-join", "data-join-said", "data-path-signin",
    // Settings' sign-in: the passkeys listed, one removed, one added on this device, and signing out everywhere
    "data-passkeys", "data-passkey-remove", "data-passkey-add", "data-passkeys-said", "data-sign-out-everywhere",
    // Settings' people: who the owner added, one added, changed or removed, and what was said about it
    "data-people", "data-person", "data-person-add", "data-person-remove", "data-role-said", "data-people-said"];
  for (const c of controls) {
    assert.ok(page.includes(c), `the pages draw ${c}`);
    assert.ok(app.includes(`[${c}]`) || app.includes(`[${c}:`) || app.includes(`${c.replace(/^data-/, "dataset.")}`) || app.includes(`"${c}"`), `assets/owner-app.js handles ${c}`);
  }
  for (const hook of ["treeCamera", "camera.walk", "leftAccount", "wheel", "pointerdown", "hashchange", "is-gliding", ".tp-branch[data-account]", "Escape", "?account=", "?plan=1", "planPanel", "?push=1", "alertsPanel", "pushManager.subscribe",
    'own: { do: "drop"', 'own: { do: "keep"', 'gap: { do: "say"', 'gap: { do: "drop"', 'mcp: { do: "key" }']) assert.ok(app.includes(hook), hook);
  // what went with the three rooms is neither drawn nor handled: the Ask box and its microphone, finding an account,
  // the ordering page, a pasted order, bookings, "Take this over", the cards and the feed
  const drawn = readFileSync(new URL("./owner_page.js", import.meta.url), "utf8");
  for (const gone of ["data-ask", "data-find", "data-paste", "data-ordering", "data-order-", "data-booking", "data-takeover", "data-turn", "data-earlier", "data-open-call", "data-vd-call", "data-vd-open", "data-download-said", "?record=download", "SpeechRecognition", "{ ask:", "textOrder", "orders=csv"]) {
    assert.ok(!drawn.includes(gone) && !app.includes(gone), gone);
  }
});

test("the browser script carries a sitting: kept by the card-saved page, sent as it was given, dropped when it ends or the owner signs in", () => {
  const app = readFileSync(new URL("../assets/owner-app.js", import.meta.url), "utf8");
  const page = readFileSync(new URL("../app.html", import.meta.url), "utf8");
  const startJs = readFileSync(new URL("../assets/start.js", import.meta.url), "utf8");
  // /start's card-saved page keeps it in this browser, and the app reads it from there and nowhere else: nothing in an
  // address is ever taken as a sitting, so a link somebody sends cannot seat its reader in their business
  assert.match(app, /const SIT = "hubricon_sitting";\s*const sitLoad = \(\) => \{ try \{ const t = localStorage\.getItem\(SIT\); return \/\^\[A-Za-z0-9_-\]\{60,600\}\$\/\.test\(t \?\? ""\) \? t : null; \} catch \{ return null; \} \};/);
  assert.ok(startJs.includes('const KEY_SITTING = "hubricon_sitting";'), "the two pages name the one place");
  assert.doesNotMatch(app, /#sitting|sitSave|localStorage\.setItem\(SIT/, "the app never writes a sitting, from an address or anywhere");
  for (const use of app.match(/[^\n]*location\.hash[^\n]*/g) || []) assert.doesNotMatch(use, /sit/i, use.trim());
  // sent under its own name, so the server never takes it for a session; without one, the owner's own session goes as
  // its cookie (lib/sign_in_server.js), which this script never sees
  assert.match(app, /headers: \{ \.\.\.\(sit \? \{ authorization: `Sitting \$\{sit\}` \} : \{\}\)/);
  assert.match(app, /const sit = sitLoad\(\);\s*(?:\/\/[^\n]*\s*)?if \(!sit && sittingOnly\) return \{ status: 401, data: \{\} \};/);
  assert.doesNotMatch(app, /access_token|Bearer|localStorage\.setItem\("hubricon_session"/, "no sign-in token is kept where a script could read it");
  // the owner's own sign-in (assets/sign-in.js) replaces the sitting; one that has ended is forgotten, with the
  // server's sentence, and the request goes again as whoever is signed in
  assert.match(app, /mountSignIn\(\{ onSignedIn: \(\) => \{ live\?\.reset\(\); sitForget\(\); signinSay = ""; open\(\); \} \}\)/);
  assert.match(app, /if \(sit && res\.status === 401\) \{[\s\S]*?sitForget\(\);\s*signinSay = data\.say \?\? "";\s*if \(!sittingOnly\) return api\(method, body, query, \{ watch \}\);\s*\}/);
  // what a sitting can't do leads to the sign-in, in the server's words, with the tree one press back
  assert.match(app, /if \(sit && res\.status === 403 && data\.signin\) showSignin\(data\.say \?\? SIGN_IN_FIRST\);/);
  assert.ok(app.includes(`const SIGN_IN_FIRST = ${JSON.stringify(SIGN_IN_FIRST)};`), "the page and the route say the same sentence");
  assert.match(app, /signin\.show\(said, \{ back: Boolean\(sitLoad\(\)\) \}\);/);
  assert.match(page, /<p class="si-back"><a id="signin-back" href="\/app" hidden>Back to my tree<\/a><\/p>/);
  // the Record's download is gone (2026-12-21), and with it the one control that asked the session directly
  assert.equal((app.match(/if \(res\.status === 401\) return showSignin\(sitLoad\(\) \? SIGN_IN_FIRST : undefined\);/g) || []).length, 0);
  // the token is never decoded here, and goes nowhere but /api/owner's header: api() is its one sender
  assert.doesNotMatch(app, /atob\((sit|t)\)|JSON\.parse\((sit|t)\)/);
  assert.equal((app.match(/`Sitting \$\{/g) || []).length, 1);
});

test("turning a phone never draws over the question of which column is which, half answered", () => {
  const app = readFileSync(new URL("../assets/owner-app.js", import.meta.url), "utf8");
  assert.ok(app.includes('form.className = "ow-pick"'), "the question's own form");
  assert.match(app, /const writing = \(\) => [^;]*\$\("#app \.ow-pick, \[data-doc\], \[data-paperwork\], \[data-own-sheet-view\], \[data-kind-form\]"\)/, "a column question counts as writing, and so do a sheet being looked at, paperwork being looked over and a kind being set up");
  assert.match(app, /addEventListener\("resize", \(\) => \{\s*clearTimeout\(resizing\);\s*resizing = setTimeout\(\(\) => \{ if \(innerWidth !== drawnAt && !writing\(\)\) \{ drawnAt = innerWidth; keepPicture\(draw\); \} \}, 150\);/,
    "a width that changed, never while writing; a height alone (a phone's file chooser) draws nothing");
});

test("the browser script sends the export carried from /start once: as the sitting it was made for, into a setup still waiting for its sales file", () => {
  const app = readFileSync(new URL("../assets/owner-app.js", import.meta.url), "utf8");
  assert.ok(app.includes('import { carryWhen, KEPT, keptDo } from "/lib/carry.js";'));
  // looked for once the first screen is drawn, and only by a browser that holds a sitting
  assert.match(app, /view = data\.view;\s*draw\(\);\s*carryIn\(\);\s*\/\/[^\n]*\s*if \(businessNow\(\) == null\) return;\s*const got = await loadBusiness\(\);\s*if \(got === 200\) draw\(\);\s*else if \(lost\(got\)\) sayLost\(\);\s*\}/);
  assert.equal((app.match(/\bcarryIn\(\)/g) || []).length, 2, "defined, and called from open() alone");
  assert.match(app, /async function carryIn\(\) \{\s*if \(carrying \|\| !sitLoad\(\) \|\| !globalThis\.indexedDB\) return;\s*carrying = true;/);
  // lib/carry.js decides, on the view the server just gave: send, keep or drop
  assert.match(app, /const setup = \{ open: view\?\.state === "setup", sales: Boolean\(view\?\.setup\?\.panels\?\.find\(\(p\) => p\.key === "sales"\)\?\.done\) \};\s*const what = carryWhen\(rec, \{ sitting: sitLoad\(\), setup \}\);/);
  // sent the way a dropped file is, but as the sitting or not at all: never as whoever else is signed in on the device
  assert.match(app, /if \(what === "drop" \|\| \(what === "send" && await read\(rec\.name, rec\.text, \{ sittingOnly: true \}\)\)\) await dropCarry\(\);/);
  assert.match(app, /await api\("POST", \{ file: \{ name, text, sent, \.\.\.\(picks \? \{ picks \} : \{\}\) \} \}, "", \{ sittingOnly, watch: seen\.on \}\)/);
  assert.equal((app.match(/sittingOnly: true/g) || []).length, 1, "the carried export is the one thing sent that way");
  // deleted once the server has answered it, yes or no; a request that never arrived leaves it for the next opening. Where no
  // answer came, the server is first asked whether that sending arrived (lib/arrived.js)
  assert.match(app, /let status = 0, data = \{\};\s*try \{ \(\{ status, data \} = await api\([^\n]*\); \} catch \{[^}]*\}\s*\/\/[^\n]*\s*if \(!status \|\| \(status >= 502 && !data\.say\)\) \(\{ status, data \} = await heardAgain\(\(\) => api\("GET", null, `\?sent=\$\{sent\}`, \{ sittingOnly \}\), \{[\s\S]{0,250}?\} \}\)\);\s*if \(status === 401\) \{ showSignin\(\); return true; \}/);
  assert.match(app, /return status >= 400 && status < 500;/);
  // and a sitting that ends takes what was carried for it
  assert.match(app, /const sitForget = \(\) => \{ const had = sitLoad\(\); try \{ localStorage\.removeItem\(SIT\); \} catch \{[^}]*\} if \(had\) dropCarry\(\); \};/);
  assert.match(app, /function dropCarry\(\) \{ return keptDo\("readwrite", \(s\) => s\.delete\(KEPT\.carry\)\)\.catch\(\(\) => \{\}\); \}/);
  // the app reads the record and deletes it; it never writes one, and never reads the reading /start keeps
  assert.doesNotMatch(app, /KEPT\.reading|s\.put\(/);
});

test("the export carried from /start is the file itself to Hubris: the same rows on the same lines, for that business alone", async () => {
  const text = files[`${PREFIX}invoice-lines.csv`];
  const token = sitFor(B);
  // /start read the export in the browser, and kept it written back as a file for the sitting its card page was given
  const parsed = importInvoices(text);
  const rec = carryOf({ name: "invoice-lines.csv", text: invoiceLinesCsv(parsed), lines: parsed.rows.length, sitting: token, session: "cs_test_made_up", now: T0.getTime() });
  assert.ok(rec);
  assert.equal(carryWhen(rec, { sitting: token, setup: { open: true, sales: false }, now: T0.getTime() }), "send");
  // the app posts it under that sitting; the same business, sent the file as dropped, is the yardstick
  const carried = memoryStore({ clients: { [A]: henderson(), [B]: {} } });
  const dropped = memoryStore({ clients: { [A]: henderson(), [B]: {} } });
  const send = async (store, name, body) => {
    const res = await handleOwner(sat("POST", token, { file: { name, text: body } }), { env: SIT_ENV, db: sitDb(), makeStore: () => store, now: () => T0 });
    assert.equal(res.status, 200);
    return res.json();
  };
  const a = await send(carried, rec.name, rec.text);
  const b = await send(dropped, "invoice-lines.csv", text);
  assert.deepEqual(a.read, b.read, "read as the same kind, the same count of lines");
  assert.equal(a.read.kind, "invoices");
  assert.equal(a.read.lines, parsed.rows.length);
  assert.deepEqual(carried.inputsOf[B].invoices.rows, dropped.inputsOf[B].invoices.rows, "what Hubris keeps is the same, to the field and the line");
  assert.deepEqual(carried.inputsOf[B].invoices.rows, parsed.rows, "and it is what /start read");
  assert.deepEqual(a.view, b.view, "and setup shows the same thing");
  // the business it went to has its sales file now, so the record is dropped, not sent twice
  const sales = a.view.setup.panels.find((p) => p.key === "sales");
  assert.equal(sales.done, true);
  assert.equal(carryWhen(rec, { sitting: token, setup: { open: a.view.state === "setup", sales: sales.done }, now: T0.getTime() }), "drop");
  // and nothing of it reached the other business in the store
  assert.deepEqual(carried.inputsOf[A].invoices.rows, henderson().invoices.rows);
  // another business's sitting, or none, leaves the record where it is
  assert.equal(carryWhen(rec, { sitting: sitFor(A), setup: { open: true, sales: false }, now: T0.getTime() }), "keep");
  assert.equal(carryWhen(rec, { sitting: null, setup: { open: true, sales: false }, now: T0.getTime() }), "keep");
});

// ── setup, on the call (section 10.1, task 7b) ──

const post = (deps, body, token = "tok-b") => handleOwner(req("POST", token, body), deps);
const fresh = () => {
  const store = memoryStore({ clients: { [B]: {} } });
  return { store, deps: { env: ENV, db: routeDb(), makeStore: () => store, now: () => T0 } };
};

test("setup: one screen, the welcome, two steps with only the first needed and its one filled button, the card the file turns into, and no way in until a sales file is in", async () => {
  const { deps } = fresh();
  const { view } = await (await handleOwner(req("GET", "tok-b"), deps)).json();
  assert.equal(view.state, "setup");
  assert.equal(view.setup.welcome, "Welcome, Other Foods.");
  // the outcome is the headline, the owner's name a greeting over it
  assert.equal(view.setup.headline, "Your business, read from your own invoices.", "no ordering page since 2026-12-12");
  assert.deepEqual(view.setup.panels.map((p) => p.tag), ["Your sales", "Your bank and bills"]);
  assert.equal(view.setup.current, "sales");
  assert.equal(view.setup.canOpen, false);
  const page = ownerPage(view, { width: 1120 });
  assert.ok(!page.includes("ow-tab") && !page.includes("data-menu"), "no tabs and no menu before the tree is open");
  assert.ok(page.includes('<header class="ow-setup-h"><p class="ow-hello">Welcome, Other Foods.</p><h1 class="ow-welcome">Your business, read from your own invoices.</h1>'));
  assert.equal((page.match(/class="ow-panel(?: [^"]*)?"/g) ?? []).length, 2);
  assert.ok(page.includes('class="ow-panel is-here" data-panel="sales"'), "the panel in progress is on the lifted sheet");
  assert.ok(page.includes("never changes your books."));
  // the one step it needs: the whole card takes the file, around the page's one filled button, with what file and what
  // Hubris does with it right under it, then what happens once it is in; then, quietly, where the export is
  assert.match(page, /<p class="ow-ask">Send your invoice export:[^<]*<\/p><div class="ow-drop"><svg class="ow-drop-i"[^>]*>[\s\S]*?<\/svg><label class="ow-file is-main"><input type="file"[^>]*data-upload multiple hidden><span>Choose your invoice export<\/span><\/label><span class="ow-note">An Excel or CSV file: choose it, or drop it here\. Hubris reads it and never changes your books\.<\/span><span class="ow-note ow-opens">Then Hubris maps your business from it, and you say what to build first\.<\/span><\/div><div class="lv-first" data-ways-first hidden><h2 class="st-sec">Or connect your business<\/h2><p class="ow-note">[^<]*<\/p><ul class="st-rows">(?:<li class="st-row" data-st="(books|live|db)" data-\1-row hidden><\/li>){3}<\/ul><\/div><div class="ow-where">/);
  assert.equal((page.match(/class="ow-file is-main"|<button class="ow-action"/g) ?? []).length, 1, "one filled button before a file");
  assert.ok(page.includes('Stuck on the export? Write to us at <a href="mailto:hagen.simmons@hubricon.com">hagen.simmons@hubricon.com</a>.'));
  // where the export is: a quiet line of systems, each picked one showing its numbered steps
  const where = page.match(/<div class="ow-where">.*?<\/ol><\/div>/)?.[0] ?? "";
  assert.deepEqual([...where.matchAll(/<label class="ow-sys"><input type="radio" name="ow-sys" value="\d"(?: checked)?><span>([^<]+)<\/span><\/label>/g)].map((m) => m[1]), ["QuickBooks Online", "QuickBooks Desktop", "Xero", "NetSuite", "Sage or another"]);
  assert.ok(where.includes("<li>Open Reports and search for Sales by Customer Detail.</li>"), "where the export is, in the system most of them run");
  assert.ok(where.includes("<li>Excel, then Create New Worksheet, and save the workbook.</li>"));
  // only the sales file is needed: the bank is a checklist line that says so, and what opening it asks
  assert.deepEqual([...page.matchAll(/class="ow-chip">([A-Z]+)</g)].map((m) => m[1]), ["NEEDED"]);
  assert.equal((page.match(/<i class="ow-ring" aria-hidden="true"><\/i><b class="ow-panel-n">[^<]+<\/b><span>Optional<span class="ow-opt-more"> · [^<]+<\/span><\/span>/g) ?? []).length, 1);
  assert.equal((page.match(/ name="ow-sys" value="\d" checked>/g) ?? []).length, 1, "the first system's steps open on arrival");
  assert.equal((page.match(/<details class="ow-fold">/g) ?? []).length, 1);
  assert.ok(page.includes('<span class="ow-fold-go">Add a statement, bills and software</span>'));
  assert.ok(!/house rule|Your rules/i.test(page), "no house rules: Hubris makes no move of its own to keep inside them");
  assert.ok(page.includes('<p class="ow-tag ow-opt-h">Later, if you like</p><ol class="ow-panels is-rows ow-has">'), "the one that can wait, a checklist line");
  assert.ok(!page.includes("ow-install"), "the Home Screen taps wait until the file is in");
  assert.match(view.setup.lead, /It's the only file needed\.$/);
  // the button that takes the file comes first, where the export is under it
  assert.ok(page.indexOf('<div class="ow-drop">') < page.indexOf('<div class="ow-where">'));
  assert.ok(page.includes('<span class="ow-help">Export steps for:</span><label class="ow-sys">'));
  // beside the steps: the card the file turns into, on the invented sample, said so first, with no way in
  assert.deepEqual(view.setup.sample, SAMPLE_BUILT);
  const side = page.match(/<aside class="ow-setup-side">.*?<\/aside>/)?.[0] ?? "";
  assert.ok(side.startsWith('<aside class="ow-setup-side"><p class="ow-tag">What you&#39;ll see once your file is in</p><p class="ow-src">An invented example: Henderson Supply&#39;s file.</p><section class="ow-payoff is-sample">'));
  assert.ok(side.endsWith('</ul></div></div></section></aside>'));
  assert.ok(side.includes("<b>40</b><span>customers, each with how often they usually order</span>"));
  assert.ok(side.includes("account gone quiet: Acme Foods, last order Nov 12."));
  assert.ok(side.includes("<b>18</b><span>items they buy from you</span>") && !side.includes("ow-mini") && !/ordering page/i.test(side), "what the invoices hold, and no ordering page");
  assert.ok(!page.includes("data-open"), "no way in before a file: the line says when");
  assert.ok(!page.includes("tp-seedling") && !page.includes("BOLD ENOUGH"), "no drawing on setup: the steps and what they build");
  assert.ok(page.includes("data-count") && page.includes("data-said"), "the live count of lines read, and what was read, have their places");
  assert.doesNotMatch(text(page), NEVER_SAY);
  const early = await post(deps, { open: true });
  assert.equal(early.status, 422);
  assert.equal((await early.json()).say, "Send your invoice export first, then Today opens.");
});

test("setup: the sample beside the first step is what the sample file builds", () => {
  const rows = importInvoices(readFileSync(new URL("../scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv", import.meta.url), "utf8")).rows;
  const { business, ...built } = SAMPLE_BUILT;
  assert.equal(business, "Henderson Supply");
  assert.deepEqual(builtFrom(rows, {}, business, T0), built);
});

test("setup: gone quiet is an order that was due and never came, never an account that ordered on the file's last day", () => {
  const day = (n) => new Date(Date.UTC(2026, 0, 1) + n * 86400000).toISOString().slice(0, 10);
  const row = (who, n, cents) => ({ who, when: day(n), what: "Oil", code: "OIL", qty: 1, cents, no: `${who}-${n}` });
  const rows = [];
  for (let n = 0; n <= 280; n += 7) {
    rows.push(row("Still Here", n, n > 200 ? 5000 : 50000));   // spending far less, and still on its rhythm to the last day
    if (n <= 252) rows.push(row("Gone", n, 30000));
    rows.push(row("Steady", n, 20000));
  }
  const b = builtFrom(rows);
  assert.deepEqual([b.quiet, b.quietOne], [1, { name: "Gone", gap: 7, last: day(252) }]);
});

test("setup: from the first file on, what Hubris has sits beside the step, a line each, and what the bills turned up is with what was read", async () => {
  const { store, deps } = fresh();
  let r = await (await post(deps, { file: { name: "invoices.csv", text: files[`${PREFIX}invoice-lines.csv`] } })).json();
  const sales = r.view.setup.panels[0];
  const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
  assert.equal(sales.said, `${rows.length.toLocaleString("en-US")} invoice lines, ${spanOf(rows.map((x) => x.when))}.`);
  assert.match(sales.said, /^\d[\d,]* invoice lines, [A-Z][a-z]+ \d{4} to [A-Z][a-z]+ \d{4}\.$/);
  assert.equal(r.view.setup.current, "bank");
  assert.equal(r.view.setup.canOpen, true);
  assert.equal(r.view.setup.sample, null, "the sample makes way for their own");
  assert.equal(r.view.setup.openNote, null);
  const built = r.view.setup.built;
  assert.equal(built.lines, rows.length);
  assert.equal(built.customers, new Set(rows.map((x) => x.who)).size);
  assert.ok(built.items > 0 && built.quiet >= 0);
  const side = (page) => page.match(/<aside class="ow-setup-side">[\s\S]*?<\/aside>/)?.[0] ?? "";
  let page = ownerPage(r.view, { width: 1120 });
  assert.ok(page.includes('class="ow-tick"'));
  assert.ok(!page.includes("ow-mini") && !/ordering page/i.test(page), "no ordering page anywhere in setup");
  assert.match(side(page), /^<aside class="ow-setup-side"><p class="ow-tag">What Hubris has<\/p><ol class="ow-panels is-rows ow-has"><li class="ow-panel is-row is-done" data-drop>[\s\S]*?<b class="ow-panel-n">Your sales<\/b>[\s\S]*?<li class="ow-panel is-row is-todo" data-panel="bank" data-drop>/);
  assert.ok(side(page).includes('<span class="ow-fold-go">Add a statement, bills and software</span>'));
  assert.ok(side(page).includes('Stuck? Write to us at <a href="mailto:hagen.simmons@hubricon.com">'));
  // the way in is there from the first file, quiet beside the step's own button
  assert.equal((page.match(/data-open>/g) ?? []).length, 1);
  assert.ok(side(page).includes('<button class="ow-save" type="button" data-open>Open Today now</button>'));
  assert.ok(page.includes('<p class="ow-found-e">Add your supplier bills to put your suppliers and what things cost you on your map.</p>'));
  assert.doesNotMatch(page, /rebate|price rise/i, "setup asks for bills for the map, not for the offer we left");

  r = await (await post(deps, { bank: { tools: "Ledgerline 90\nStockroom, $329 a month" } })).json();
  const bank = r.view.setup.panels[1];
  // Hubris works alongside what they run, and takes nothing over (docs/foundation/COMPANY.md)
  assert.equal(bank.said, "The software you use: Ledgerline and Stockroom. Hubris works alongside them.");
  assert.equal(bank.short, "2 apps", "a finished row's one line");
  const kept = store.inputsOf[B].setup;
  assert.deepEqual(kept.tools, [{ name: "Ledgerline" }, { name: "Stockroom" }], "what it costs is never kept");
  assert.equal(kept.order_entry, undefined, "no minutes an order or hourly cost: order entry left the offer with the ordering page");
  // the house rules went with the moves (2026-12-20): nothing takes them
  assert.equal((await post(deps, { rules: { max_raise_without_asking_pct: "8" } })).status, 400);
  assert.equal(store.inputsOf[B].setup.house_rules, undefined);
  assert.equal(r.view.setup.current, null);
  page = ownerPage(r.view, { width: 1120 });
  assert.equal((page.match(/class="ow-tick"/g) ?? []).length, 2, "one tick a finished row");
  assert.equal((page.match(/<span class="ow-fold-go">Change<\/span>/g) ?? []).length, 2, "the sales, the bank");
  assert.doesNotMatch(text(page), NEVER_SAY);
  assert.doesNotMatch(text(page), /!/);
  // the supplier bills, once sent: counted on the bank and bills line, on the map, and what they turned up under it
  r = await (await post(deps, { file: { name: "bills.csv", text: files[`${PREFIX}supplier-bills.csv`] } })).json();
  page = ownerPage(r.view, { width: 1120 });
  const billLines = importBills(files[`${PREFIX}supplier-bills.csv`]).rows.length;
  assert.ok(page.includes(`<b class="ow-panel-n">Your bank and bills</b><span>${billLines.toLocaleString("en-US")} bill lines · 2 apps</span></span><span class="ow-fold-go">Change</span>`));
  assert.ok(!page.includes('data-panel="bills"'), "with the bank step done, the bills are a count on its line");
  assert.ok(page.includes("<li><span>A supplier price rise</span><b>Lone Star Oils raised fryer oil 6% on Nov 2.</b><small>From your supplier bills</small></li>"));

  r = await (await post(deps, { open: true })).json();
  assert.notEqual(r.view.state, "setup");
  assert.ok(ownerPage(r.view, { width: 1120, height: 780 }).includes('<nav class="ow-tabs"'), "the tabs open with the tree");
});

test("setup: every step but the sales file can be left for later", async () => {
  const { store, deps } = fresh();
  let r = await (await post(deps, { skip: "bank" })).json();
  assert.deepEqual(r.view.setup.panels.map((p) => [p.key, p.skipped]), [["sales", false], ["bank", true]]);
  assert.equal(r.view.setup.current, "sales");
  assert.ok(ownerPage(r.view, {}).includes("Left for later."));
  await post(deps, { file: { name: "invoices.csv", text: files[`${PREFIX}invoice-lines.csv`] } });
  r = await (await post(deps, { open: true })).json();
  assert.notEqual(r.view.state, "setup");
});

test("setup: a statement fills the bank panel with its lines and months", async () => {
  const { deps } = fresh();
  const r = await (await post(deps, { file: { name: "bank.csv", text: files[`${PREFIX}bank-statement.csv`] } })).json();
  const st = readStatement(files[`${PREFIX}bank-statement.csv`]).rows;
  assert.equal(r.view.state, "setup");
  assert.equal(r.view.setup.panels[1].said, `${st.length.toLocaleString("en-US")} statement lines, ${spanOf(st.map((x) => x.date))}.`);
  assert.equal(r.view.setup.panels[0].done, false);
  assert.equal(r.view.setup.canOpen, false, "a statement is not a sales file");
});

test("setup's answers are read the way an owner types them", () => {
  // the names only: what each costs is never asked, so an amount typed after a name is set aside
  assert.deepEqual(readTools("Ledgerline 90\n Stockroom, $329/mo \nChat: 12.50 per month\nA spreadsheet"),
    [{ name: "Ledgerline" }, { name: "Stockroom" }, { name: "Chat" }, { name: "A spreadsheet" }]);
  assert.deepEqual(readTools(""), []);
  assert.equal(spanOf(["2026-11-03", "2026-11-28"]), "November 2026");
});
