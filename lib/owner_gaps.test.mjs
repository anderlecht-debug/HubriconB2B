// Your gaps (lib/owner_gaps.js; docs/build/PROVING.md, round three, 2026-12-19): the owner says what their software
// leaves them doing by hand, in their own words, any day, in the signed-in app. It is kept as said and handed
// to their own LLM, and no list is ever offered for it. On Henderson Supply's invented files; every sentence below is invented too.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { businessScreen } from "./owner_business.js";
import { ownerPage } from "./owner_page.js";
import { handleOwner } from "./owner_route.js";
import { answersOf } from "./demo.js";
import { mayInSitting } from "./sitting.js";
import { gapsNow } from "./gaps_now.js";
import { LOANED, handKept } from "../scripts/trial/hand_kept.mjs";
import { ontologyOf } from "./ontology.js";
import { MAX_GAPS, MAX_WORDS, backGap, dropGap, gapBy, gapsView, keepGap, readGap, sayGap } from "./owner_gaps.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const setup = JSON.parse(files[`${PREFIX}setup.json`]);
const at = T0.toISOString();
const ROWS = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const AS_OF = ROWS.reduce((m, r) => (r.when > m ? r.when : m), "");
const INPUTS = { rows: ROWS, own: [] };
/** The same business once a quote is logged in Hubris: before that a list of quotes has nothing in it. */
const QUOTED = { ...INPUTS, setup: { entered: { quote: [{ quote: "Q-1", account: ROWS[0].who, what: "A first order", date: AS_OF, total_usd: 100, status: "open" }] } } };
// said in the app (invented): one the word rules can read, and one nothing in the product builds
const QUIET = "I never know which restaurants have stopped ordering until the rep mentions it.";
const DRIVERS = "My drivers write delivery changes on paper and I retype them every night.";
test("a gap is the owner's sentence, kept as said: tidied, not too short, not too long, said once", () => {
  assert.deepEqual(readGap("  I retype   every order\nby hand.  "), { words: "I retype every order by hand." });
  assert.match(readGap("help").say, /Say a little more/);
  assert.match(readGap("x".repeat(MAX_WORDS + 1)).say, /4,000 characters/);
  const one = sayGap([], QUIET, at);
  assert.deepEqual(Object.keys(one.gap), ["id", "words", "at"]);
  assert.match(one.gap.id, /^[0-9a-f]{8}$/);
  assert.equal(sayGap([], QUIET, at).gap.id, one.gap.id, "the same words at the same moment are the same gap");
  assert.match(sayGap(one.list, `  ${QUIET.toUpperCase()} `, at).say, /You've said that one/);
  const full = Array.from({ length: MAX_GAPS }, (_, i) => ({ id: `g${i}`, words: `A gap of its own, number ${i}`, at }));
  assert.match(sayGap(full, QUIET, at).say, /24 at most/);
  // one taken out by its id; an id nobody holds says so
  const out = dropGap({ gaps: one.list }, one.gap.id, "2026-12-29T09:00:00Z"); assert.deepEqual(out.setup.gaps, []);
  assert.match(dropGap({ gaps: one.list }, "nobody").say, /isn't in Hubris any more/);
  // and it can go back as it was, once
  const back = backGap(out.setup, one.gap.id); assert.deepEqual(back.setup.gaps, one.list); assert.match(backGap(back.setup, one.gap.id).say, /nothing to put back/);
});

test("nothing said, on the call or in the app: no gaps on the view, and the box to say one is still drawn", () => {
  assert.equal(gapsView({ inputs: INPUTS, asOf: AS_OF }), null);
});

test("a gap is heard, and built once a list they keep came of it; no list is offered for one", () => {
  const gaps = [sayGap([], QUIET, at).gap, sayGap([], DRIVERS, at).gap], v = gapsView({ gaps });
  assert.deepEqual(v.gaps.map((g) => [g.words, g.state, g.name, g.mine]), [[QUIET, "heard", null, true], [DRIVERS, "heard", null, true]]);
  assert.deepEqual([v.built, v.total, "ready" in v], [0, 2, false]);
  // a release that can't work a kept list out holds it (docs/build/ARGO.md): the gap is still built, not asked for again
  for (const how of [{ recipe: "gone_quiet" }, { reading: "gone_from_this_release" }]) {
    const after = gapsView({ gaps, own: [{ name: "Late on their usual", asked: QUIET, ...how, proposed: `g:${gaps[0].id}` }] });
    assert.deepEqual([after.gaps.map((g) => g.state), after.built], [["built", "heard"], 1]);
  }
});

test("the call's answers are the first gaps, said once each, a list they keep by hand keeps which it was, and one found before 2026-12-31 is gone", () => {
  const discovery = { gaps: "I keep a spreadsheet of who hasn't reordered.", wish: "Tell me when a restaurant stops buying fryer oil." };
  assert.deepEqual(gapsView({ discovery }).gaps.map((g) => [g.id, g.when, g.state, g.name, g.mine, g.may]), [["call-gaps", "On the call", "heard", null, true, false], ["call-wish", "On the call", "heard", null, true, false]]);
  const wish = gapBy("call-wish", { gaps: [], discovery }), found = { id: "f1", words: "Loaned gauges are tracked by hand.", at, of: "hand:loaned_gauge", title: LOANED }, was = { id: "f0", words: "Tell me who is late.", at, of: "late|x", title: "X is late" };
  const list = gapsView({ discovery, gaps: [...keepGap([], wish), was, found] }).gaps;
  assert.deepEqual(list.map((g) => [g.id, g.of ?? null, g.title ?? null]), [["call-gaps", null, null], ["call-wish", null, null], ["f1", "hand:loaned_gauge", LOANED]]);
});

// ── through the signed-in route ──
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const db = () => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
const call = (deps, token, body) => handleOwner(new Request("https://www.hubricon.com/api/owner", {
  method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }), deps);
const henderson = (extra = {}) => ({ setup: { ...setup, steps: { opened_at: at } }, invoices: { name: `${PREFIX}invoice-lines.csv`, rows: ROWS, at }, ...extra });

test("a gap said is kept as said, logged, and handed over in their own words; no list is offered for it, and none can be turned on by its key", async () => {
  const store = memoryStore({ clients: { [A]: henderson({ discovery: answersOf({ wish: "Tell me when a restaurant stops buying fryer oil." }) }), [B]: henderson({ setup: { ...setup, business: "Other Foods", steps: { opened_at: at } } }) } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  const before = (await (await call(deps, "tok-a")).json()).view;
  assert.deepEqual(before.yours.gaps.list.map((g) => [g.id, g.state]), [["call-wish", "heard"]], "what was said on the call is the first gap");

  const outbox = store.outbox.length;
  const r = await call(deps, "tok-a", { gap: { do: "say", words: QUIET, name: "MARKER", measure: "days_since_order" } });
  assert.equal(r.status, 200);
  const out = await r.json(), [gap] = (await store.inputs(A)).setup.gaps;
  assert.deepEqual([gap.words, gap.at], [QUIET, at]);
  assert.deepEqual([out.give.id, out.give.words, out.give.can, out.give.on, out.give.done], [gap.id, QUIET, true, false, null], "handed over, waiting on their LLM");
  assert.match(out.open, /^#business\?build=gap%3A/);
  assert.doesNotMatch(businessScreen(await store.inputs(A), { build: decodeURIComponent(out.open.split("build=")[1]) }), /data-near=|data-own-keep/);
  assert.ok(!JSON.stringify(await store.inputs(A)).includes("MARKER"), "only the words are kept");
  assert.deepEqual(out.view.yours.gaps.list.map((g) => [g.words, g.state, g.name]), [["Tell me when a restaurant stops buying fryer oil.", "heard", null], [QUIET, "heard", null]]);
  const said = store.logs.find((l) => l.what === "gap_said");
  assert.deepEqual([said.client_id, said.trigger, said.detail.gap.words, said.detail.built], [A, "owner", QUIET, null]);
  assert.equal(store.outbox.length, outbox, "saying a gap sends nothing");
  for (const key of [`g:${gap.id}`, "p:reorder", "book:slow_payers"]) assert.ok((await call(deps, "tok-a", { own: { do: "keep", key } })).status >= 400, key);
  assert.deepEqual((await store.inputs(A)).own ?? [], []);
  const page = ownerPage(out.view, { room: "built", width: 1120 });
  assert.ok(page.includes("data-gap-form") && page.includes("data-gap-words") && page.includes("data-gap-build"));
  assert.ok(!page.includes('data-gap-drop="call-wish"'), "what was said on the call is not taken out here");

  // the other business said nothing, and sees none of it
  const b = (await (await call(deps, "tok-b")).json()).view;
  assert.equal(b.yours.gaps, undefined);
  assert.ok(ownerPage(b, { room: "built", width: 1120 }).includes("data-gap-form"), "the box to say the first one is there");
});

test("Build it on a list kept by hand keeps its request in plain words, once, and hands it over", async () => {
  const store = memoryStore({ clients: { [A]: henderson({ setup: { ...handKept(setup, { rows: ROWS, day: at.slice(0, 10) }), steps: { opened_at: at } } }) } }), deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const inputs = await store.inputs(A), [g] = gapsNow({ inputs, ont: ontologyOf(inputs), today: at.slice(0, 10) }), press = async () => (await call(deps, "tok-a", { gap: { do: "build", id: g.id } })).json();
  const one = await press(), two = await press();
  assert.deepEqual([one.give.of, one.give.title, one.give.words.length > 20], [g.id, g.title, true]);
  assert.deepEqual([two.give.id, (await store.inputs(A)).setup.gaps.length], [one.give.id, 1]);
  assert.equal((await call(deps, "tok-a", { gap: { do: "build", id: "late|nobody" } })).status, 404);
});

const PAY_ONLINE = "Our customers want to log in and pay online.";
test("a gap nothing builds stays, heard, in the owner's words, and is logged for Hagen as not built", async () => {
  const store = memoryStore({ clients: { [A]: henderson() } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  const r = await call(deps, "tok-a", { gap: { do: "say", words: `${PAY_ONLINE} <script>alert(1)</script>` } });
  const out = await r.json();
  assert.equal(r.status, 200); assert.match(out.open, /build=gap%3A/);
  assert.deepEqual(out.view.yours.gaps.list.map((g) => [g.state, g.name]), [["heard", null]]);
  assert.equal(store.logs.find((l) => l.what === "gap_said").detail.built, null);
  const page = ownerPage(out.view, { room: "built", width: 1120 });
  assert.ok(page.includes("&lt;script&gt;") && !page.includes("<script>alert"), "the owner's words are drawn as words");
  // said again, too short, or not a gap at all
  assert.deepEqual([(await call(deps, "tok-a", { gap: { do: "say", words: `${PAY_ONLINE} <script>alert(1)</script>` } })).status, (await call(deps, "tok-a", { gap: { do: "say", words: "hi" } })).status], [200, 422], "said again, it is handed over again");
  assert.equal((await call(deps, "tok-a", { gap: { do: "sing" } })).status, 400);
  // taken out by its id: gone from the view, and the taking is in the log
  const [gap] = (await store.inputs(A)).setup.gaps;
  const gone = await call(deps, "tok-a", { gap: { do: "drop", id: gap.id } });
  assert.deepEqual([gone.status, (await gone.json()).view.yours.gaps], [200, undefined]);
  assert.ok(store.logs.some((l) => l.what === "gap_dropped" && l.detail.gap.id === gap.id));
  assert.equal((await call(deps, "tok-a", { gap: { do: "drop", id: gap.id } })).status, 404);
  // the rest of setup is as it was
  assert.deepEqual((await store.inputs(A)).setup.steps, { opened_at: at });
});

test("a setup sitting cannot say a gap: it waits for the owner's own sign-in", () => {
  assert.equal(mayInSitting("POST", "https://www.hubricon.com/api/owner", { gap: { do: "say", words: QUIET } }), false);
});
