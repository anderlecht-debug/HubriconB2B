// The Calls (docs/build/SPEC.md section 10.3, task 7c), on Henderson Supply's made-up files: the feed
// says what Hubris noticed, did and made, newest first under its day, with the call's rosette, badge and
// state; the three cards keep their number behind "See what it made you"; Coming up holds every planned
// move with "Stop this", or Yes and No outside the house rules; the owner's answer is kept and a yes
// goes out at once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importBills, importInvoices } from "./importer.js";
import { readStatement } from "./bank.js";
import { handleArrival, runAgent } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { NEVER_SAY, ownerView } from "./owner.js";
import { FEED_ROWS, SIDE, answerCall, callsView, cards, feedRow, orderFeedRow } from "./owner_calls.js";
import { TYPED_NOTE } from "./defense.js";
import { handleOwner } from "./owner_route.js";
import { ownerPage } from "./owner_page.js";

const { files, golden } = build();
const DAY = 86400000;
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const later = (h) => new Date(T0.getTime() + h * 3600000);
const setup = { ...JSON.parse(files[`${PREFIX}setup.json`]), business: "Henderson Supply" };
const A = "11111111-1111-4111-8111-111111111111";
const henderson = () => ({
  setup,
  invoices: { name: `${PREFIX}invoice-lines.csv`, rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, at: T0.toISOString() },
  bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows, at: T0.toISOString() },
  statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows, at: T0.toISOString() },
});
globalThis.fetch = () => { throw new Error("nothing here may reach the network"); };
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');

async function read() {
  const store = memoryStore({ clients: { [A]: henderson() } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  return store;
}
const viewOf = async (store, now) => ownerView({ inputs: await store.inputs(A), calls: await store.calls(A), record: await store.record(A), log: await store.recent(A), owner: { name: "Dale" }, now });

test("before anything goes out: the feed says the first call follows the first file, and Coming up holds every planned move", async () => {
  const store = await read();
  const v = await viewOf(store, later(1));
  const calls = await store.calls(A);
  assert.equal(v.calls.feed.rows, 0);
  assert.equal(v.calls.empty, "Nothing called yet. Your first call follows your first file.");
  assert.equal(v.calls.coming.length, calls.length);
  const yes = v.calls.coming.filter((m) => m.needsYes);
  assert.equal(yes.length, calls.filter((c) => c.state === "needs_yes").length);
  assert.ok(yes.length > 0 && v.calls.coming.slice(0, yes.length).every((m) => m.needsYes), "moves waiting for a yes come first");
  for (const m of v.calls.coming) assert.match(m.range, /^\$[\d,]+( to \$[\d,]+)?$/, "a range, or one figure when both ends meet");
  // the note shown "in your name" signs with the owner's first name, as the sign-in knows it, then the business
  const notes = v.calls.coming.filter((m) => m.words);
  assert.ok(notes.length > 0 && notes.every((m) => m.words.startsWith("Hi, it's Dale, Henderson Supply.")), JSON.stringify(notes.map((m) => m.words)));
  assert.equal(v.calls.coming.find((m) => !m.needsYes).when, "Goes ahead in 23 hours unless you stop it.");
  const page = ownerPage(v, { room: "calls" });
  assert.ok(page.includes("Nothing called yet. Your first call follows your first file."));
  assert.equal((page.match(/data-answer="yes"/g) ?? []).length, yes.length);
  assert.equal((page.match(/data-answer="stop"/g) ?? []).length, calls.length - yes.length);
  assert.match(page, /<button class="ow-yes" type="button" data-answer="yes"[^>]*>Yes<\/button><button class="ow-save" type="button" data-answer="no"/, "Yes solid, No in outline");
  for (const k of v.calls.cards) assert.ok(k.story.length > 20, `${k.side} says what it will hold`);
});

test("once moves go out: one row a call, newest first under its day, with its rosette, badge and state", async () => {
  const store = await read();
  await runAgent({ store, clientId: A, trigger: "catch_up", now: later(25) });
  const v = await viewOf(store, later(26));
  const out = (await store.calls(A)).filter((c) => c.state === "out");
  assert.ok(out.length > 0);
  assert.equal(v.calls.feed.rows, out.length);
  const row = v.calls.feed.days[0].rows[0];
  assert.equal(row.stateWords, "SENT");
  assert.ok(["ATTACK", "DEFENSE"].includes(row.badge));
  assert.match(row.fingerprint, /^[0-9a-f]{64}$/, "drawn from the call's own seal in the Record");
  assert.equal(row.parts[1].money.startsWith("$"), true, "the dollars are a piece of their own, set in blue");
  for (const c of out) {
    const r = v.calls.feed.days.flatMap((d) => d.rows).find((x) => x.id === c.id);
    assert.ok(r.parts[0].t.startsWith(`${c.find.detail} ${c.action_text}`), "what it noticed comes first, then what it did");
  }
  const page = ownerPage(v, { room: "calls" });
  assert.ok(page.includes('class="ow-callsroom"') && page.includes('class="ow-room is-here" href="#calls"'));
  assert.ok(page.includes('class="ow-ros"><svg'), "each row carries its rosette");
  assert.match(page, /<span class="ow-call-meta">(ATTACK|DEFENSE) · [A-Z]{3} \d+ · SENT<\/span>/);
  assert.ok(page.includes("It rests on "), "a row opens to the file and lines it rests on");
  assert.doesNotMatch(text(page), NEVER_SAY, text(page).match(NEVER_SAY)?.[0]);
  assert.doesNotMatch(text(page), /!/);
});

const landed = (n, who, cents, kind = "slipping", day = "2026-12-03") => ({
  id: `c${n}`, kind, state: "landed", action_text: `A reorder reminder to ${who}.`, band: [100, 400], credited_cents: cents,
  issued_at: `2026-11-0${(n % 8) + 1}T15:00:00.000Z`, out_at: `2026-11-0${(n % 8) + 1}T16:00:00.000Z`, updated_at: `${day}T15:00:00.000Z`,
  evidence: { account: who, file: "invoices.csv", lines: [10, 11, 12] }, find: { detail: `${who} had gone quiet.`, says: "I call an account late when..." },
});

test("the cards: a story first, and behind the button the month's proven dollars with each account's share", () => {
  const now = new Date("2026-12-04T15:00:00Z");
  const calls = [landed(1, "Acme Foods", 124000), landed(2, "Joe's Diner", 31000), landed(3, "Acme Foods", 10000), landed(4, "Old Mill", 99900, "slipping", "2026-11-20"),
    { ...landed(5, "Fresho", 0, "price_creep"), state: "out" }];
  const [attack, defense, infra] = cards(calls, { setup: { tools: [{ name: "Dunwell", monthly_usd: 79, taken_over: "2026-10-07" }] }, roots: [{ key: "invoices", health: "live" }], now });
  assert.equal(attack.tag, "ATTACK");
  assert.equal(attack.proven.money, "$1,650", "only this month's landed dollars, counted");
  assert.equal(attack.proven.says, "made and kept in December");
  assert.deepEqual(attack.proven.shares, [{ who: "Acme Foods", money: "$1,340" }, { who: "Joe's Diner", money: "$310" }]);
  assert.equal(attack.story, "I went after 3 accounts this month. 3 have brought money back.");
  assert.equal(defense.story, "I guarded your margin in 1 place this month. 1 is still out.");
  assert.equal(infra.story, "I do the work of Dunwell now, $79 a month you no longer pay. Every file is coming in on time.");
  const page = ownerPage({ business: "H", greeting: "", rooms: [{ key: "home", name: "Home", label: "" }, { key: "calls", name: "Calls", label: "" }], state: "live",
    tree: { accounts: [], roots: [] }, calls: callsView({ calls, now }) }, { room: "calls" });
  assert.match(page, /<p class="ow-story">I went after 3 accounts[^<]*<\/p><button class="ow-save" type="button" data-turn="attack">See what it made you<\/button><\/div><div class="ow-card-back" hidden>/,
    "the number sits behind the button");
  const row = feedRow(calls[0], null);
  assert.deepEqual(row.parts.map((p) => p.money ?? null).filter(Boolean), ["$1,240"]);
  assert.equal(row.stateWords, "LANDED");
});

test("the infrastructure card counts the hours the ordering page saved this month, and only the orders buyers placed there", () => {
  // terms.html and SPEC 7.2: each order a buyer places on the ordering page credits the minutes and hourly cost agreed at
  // setup. An order Hubris typed from a message (the owner still took it), a standing order's run and last month's do not.
  const now = new Date("2026-12-04T15:00:00Z");
  const order = (n, at, extra = {}) => ({ id: `o${n}`, number: String(n), account: "Joe's Diner", at, delivery: "2026-12-05", lines: [], total: 18000, ...extra });
  const orders = [order(1, "2026-12-01T14:00:00Z"), order(2, "2026-12-02T14:00:00Z"), order(3, "2026-12-03T14:00:00Z"),
    order(4, "2026-12-03T15:00:00Z", { note: TYPED_NOTE }), order(5, "2026-12-03T16:00:00Z", { standing: "s1" }), order(6, "2026-11-28T14:00:00Z")];
  const setup = { order_entry: { minutes_per_order: 5, hourly_usd: 20 } };
  const infra = cards([], { setup, roots: [{ key: "invoices", health: "live" }], now, orders })[2];
  assert.equal(infra.story, "3 orders came in through your ordering page: 0.3 hours your team didn't spend typing them, at your $20 an hour. Every file is coming in on time.");
  assert.equal(infra.proven.money, "$5", "3 orders x 5 minutes at $20 an hour");
  assert.deepEqual(infra.proven.shares, [{ who: "Your ordering page", money: "$5" }]);
  // no hourly cost agreed: nothing is assumed
  assert.equal(cards([], { setup: {}, roots: [], now, orders })[2].proven.money, "$0");
  // a typed order says it was typed from their message, never that the buyer used the page
  const typed = orderFeedRow(orders[3]).parts[0].t;
  assert.equal(typed, "Joe's Diner's order, typed from their message: ");
  assert.equal(orderFeedRow(orders[0]).parts[0].t, "Joe's Diner ordered on your ordering page: ");
});

test("the feed shows 30 rows, then Earlier", () => {
  const calls = Array.from({ length: 34 }, (_, i) => landed(i, `Account ${i}`, 5000, "slipping", `2026-11-${String(1 + (i % 28)).padStart(2, "0")}`));
  const v = callsView({ calls, now: new Date("2026-12-04T15:00:00Z") });
  assert.equal(v.feed.rows, 34);
  const page = ownerPage({ business: "H", greeting: "", rooms: [{ key: "calls", name: "Calls", label: "" }], state: "live", tree: { accounts: [], roots: [] }, calls: v }, { room: "calls" });
  assert.equal((page.match(/class="ow-call" data-call="[^"]*">/g) ?? []).length, FEED_ROWS, "30 shown");
  assert.equal((page.match(/class="ow-call" data-call="[^"]*" hidden data-later>/g) ?? []).length, 4);
  assert.ok(page.includes("data-earlier>Earlier</button>"));
});

test("an answer is kept: stop or no ends a move, yes lets it go out now, and nothing is answered twice", async () => {
  const at = "2026-12-04T15:00:00.000Z";
  assert.equal(answerCall({ state: "coming_up" }, "stop", at).state, "stopped");
  assert.equal(answerCall({ state: "needs_yes" }, "no", at).state, "stopped");
  assert.equal(answerCall({ state: "needs_yes" }, "yes", at).approved_at, at);
  assert.equal(answerCall({ state: "out" }, "stop", at), null);
  assert.equal(answerCall({ state: "coming_up" }, "yes", at), null, "a move inside the rules needs no yes");
  assert.equal(SIDE.tool, "infrastructure");
});

// ── the route ──
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const db = () => fakeDb({ clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }], client_users: [{ user_id: "ua", client_id: A }] },
  { sessions: { "tok-a": { id: "ua" } } });
const post = (deps, body) => handleOwner(new Request("https://www.hubricon.com/api/owner", {
  method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, body: JSON.stringify(body) }), deps);

test("the route: Stop this, Yes and No from Coming up, and the tap on a card kept for Hagen", async () => {
  const store = await read();
  store.inputsOf[A].setup = { ...setup, steps: { opened_at: T0.toISOString() } };
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => later(2) };
  const calls = await store.calls(A);
  const inside = calls.find((c) => c.state === "coming_up"), outside = calls.find((c) => c.state === "needs_yes");

  let r = await post(deps, { answer: { call: inside.id, do: "stop" } });
  assert.equal(r.status, 200);
  const v = (await r.json()).view;
  assert.equal((await store.calls(A)).find((c) => c.id === inside.id).state, "stopped");
  assert.ok(!v.calls.coming.some((m) => m.id === inside.id));
  assert.match(v.calls.feed.days[0].rows[0].parts.at(-1).t, /You stopped this one, so it went nowhere\.$/);
  assert.equal((await post(deps, { answer: { call: inside.id, do: "stop" } })).status, 409);
  assert.equal((await post(deps, { answer: { call: "nobody", do: "stop" } })).status, 404);

  r = await post(deps, { answer: { call: outside.id, do: "yes" } });
  assert.equal(r.status, 200);
  const sent = (await store.calls(A)).find((c) => c.id === outside.id);
  assert.equal(sent.state, "out", "a yes goes out at once, not after the stop window");
  assert.ok(store.logs.some((l) => l.what === "yes" && l.detail.call === outside.id));

  assert.equal((await post(deps, { tap: "attack" })).status, 200);
  assert.ok(store.logs.some((l) => l.what === "tap" && l.detail.card === "attack"));
  assert.equal((await post(deps, { tap: "everything" })).status, 400);
  const after = await viewOf(store, later(3));
  assert.notEqual(after.state, "loading", "a tap is not a file being read");
});
