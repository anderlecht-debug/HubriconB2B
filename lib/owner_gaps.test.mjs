// Your gaps (lib/owner_gaps.js; docs/build/PROVING.md, round three, 2026-12-19): the owner says what their software
// leaves them doing by hand, in their own words, any day, in the signed-in app. It is kept as said; what is nearest to it is shown (lib/nearest.js), only
// their press makes a list of it ready, and only the owner's Keep makes the gap built. On Henderson Supply's invented files; every sentence below is invented too.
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
import { nearestTo, pickOf } from "./nearest.js";
import { BY_HAND } from "./own_tries.js";
import { MAX_GAPS, MAX_WORDS, dropGap, gapBy, gapsView, keepGap, ours, readGap, sayGap } from "./owner_gaps.js";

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
/** The gap with what they pressed kept on it: the one called name, or the nearest. */
const press = (gap, name = null, inputs = INPUTS) => { const how = { inputs, asOf: AS_OF }, x = nearestTo(gap, how).find((y) => !name || y.name === name); return pickOf(gap, x.key, how).gap; };

test("a gap is the owner's sentence, kept as said: tidied, not too short, not too long, said once", () => {
  assert.deepEqual(readGap("  I retype   every order\nby hand.  "), { words: "I retype every order by hand." });
  assert.match(readGap("help").say, /Say a little more/);
  assert.match(readGap("x".repeat(MAX_WORDS + 1)).say, /300 characters/);
  const one = sayGap([], QUIET, at);
  assert.deepEqual(Object.keys(one.gap), ["id", "words", "at"]);
  assert.match(one.gap.id, /^[0-9a-f]{8}$/);
  assert.equal(sayGap([], QUIET, at).gap.id, one.gap.id, "the same words at the same moment are the same gap");
  assert.match(sayGap(one.list, `  ${QUIET.toUpperCase()} `, at).say, /You've said that one/);
  const full = Array.from({ length: MAX_GAPS }, (_, i) => ({ id: `g${i}`, words: `A gap of its own, number ${i}`, at }));
  assert.match(sayGap(full, QUIET, at).say, /24 at most/);
  // one taken out by its id; an id nobody holds says so
  assert.deepEqual(dropGap(one.list, one.gap.id).list, []);
  assert.match(dropGap(one.list, "nobody").say, /isn't in your gaps/);
});

test("nothing said, on the call or in the app: no gaps on the view, and the box to say one is still drawn", () => {
  assert.equal(gapsView({ inputs: INPUTS, asOf: AS_OF }), null);
});

test("a gap is heard until they press a list for it, ready once they have, and built only once the owner keeps that list", () => {
  const gaps = [sayGap([], QUIET, at).gap, sayGap([], DRIVERS, at).gap];
  assert.deepEqual(gapsView({ gaps, inputs: INPUTS, asOf: AS_OF }).gaps.map((g) => [g.state, g.name]), [["heard", null], ["heard", null]], "nothing is made of their words by itself");
  const pressed = keepGap(gaps, press(gaps[0], "Late on their usual")), v = gapsView({ gaps: pressed, inputs: INPUTS, asOf: AS_OF });
  assert.deepEqual(v.gaps.map((g) => [g.words, g.state, g.name, g.mine]), [[QUIET, "ready", "Late on their usual", true], [DRIVERS, "heard", null, true]]);
  assert.deepEqual([v.built, v.total], [0, 2]);
  // the list is asked in the owner's own words, and is one lib/own.js works out on their own file
  const [p] = v.ready;
  assert.deepEqual([p.key, p.from, p.asked, p.own.recipe], [`g:${gaps[0].id}`, "gap", QUIET, "gone_quiet"]);
  assert.ok(p.total > 0);
  // kept: built
  const after = gapsView({ gaps: pressed, inputs: INPUTS, asOf: AS_OF, own: [{ ...p.own, proposed: p.key }] });
  // a release that can't work the kept list out holds it (docs/build/ARGO.md): the gap is still built, not asked for again
  const held = gapsView({ gaps: pressed, inputs: INPUTS, asOf: AS_OF, own: [{ name: p.own.name, asked: QUIET, reading: "gone_from_this_release", proposed: p.key }] });
  assert.equal(held.gaps.find((g) => g.id === gaps[0].id).state, "built");
  assert.deepEqual(after.gaps.map((g) => g.state), ["built", "heard"]);
  assert.deepEqual([after.built, after.ready.length], [1, 0]);
});

test("the call's answers are the first gaps, heard like any other; one pressed is kept, and one is built when its list is on", () => {
  const discovery = { gaps: "I keep a spreadsheet of who hasn't reordered.", wish: "Tell me when a restaurant stops buying fryer oil." };
  const v = gapsView({ discovery, inputs: INPUTS, asOf: AS_OF });
  assert.deepEqual(v.gaps.map((g) => [g.id, g.when, g.state, g.name, g.mine]), [["call-gaps", "On the call", "heard", null, false], ["call-wish", "On the call", "heard", null, false]]);
  const wish = press(gapBy("call-wish", { gaps: [], discovery })), gaps = keepGap([], wish);
  assert.deepEqual(gapsView({ discovery, gaps, inputs: INPUTS, asOf: AS_OF }).gaps.map((g) => [g.id, g.state, g.name]), [["call-gaps", "heard", null], ["call-wish", "ready", "Fryer oil watch"]], "each said once");
  const kept = [{ name: "Late on their usual", asked: "Who's more than a week past their usual order?", measure: "days_past_usual", op: "over", value: 7, every: "day", proposed: "p:reorder" }];
  assert.deepEqual(gapsView({ discovery, gaps, inputs: INPUTS, asOf: AS_OF, own: kept }).gaps.map((g) => g.state), ["built", "ready"]);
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

test("Tell Hubris: the gap is kept as said and logged, a list is ready from it, and Keep makes it built and puts it on Today", async () => {
  const store = memoryStore({ clients: { [A]: henderson({ discovery: answersOf({ wish: "Tell me when a restaurant stops buying fryer oil." }) }), [B]: henderson({ setup: { ...setup, business: "Other Foods", steps: { opened_at: at } } }) } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  const before = (await (await call(deps, "tok-a")).json()).view;
  assert.deepEqual(before.yours.gaps.list.map((g) => [g.id, g.state]), [["call-wish", "heard"]], "what was said on the call is the first gap");

  const outbox = store.outbox.length;
  const r = await call(deps, "tok-a", { gap: { do: "say", words: QUIET, name: "MARKER", measure: "days_since_order" } });
  assert.equal(r.status, 200);
  const out = await r.json();
  assert.equal(out.said, "Kept in your words. Nothing opens until you press it.");
  assert.match(out.open, /^#business\?build=gap%3A/);
  const up = businessScreen(await store.inputs(A), { build: decodeURIComponent(out.open.split("build=")[1]) });
  assert.match(up, /data-near-screen/);
  const [gap] = (await store.inputs(A)).setup.gaps;
  assert.deepEqual([gap.words, gap.at], [QUIET, at]);
  assert.ok(!JSON.stringify(await store.inputs(A)).includes("MARKER"), "only the words are kept");
  assert.deepEqual(out.view.yours.gaps.list.map((g) => [g.words, g.state, g.name]), [["Tell me when a restaurant stops buying fryer oil.", "heard", null], [QUIET, "heard", null]]);
  assert.ok(!out.view.yours.proposed.some((p) => p.key.startsWith("g:")), "nothing is ready from words they have pressed nothing for");
  const said = store.logs.find((l) => l.what === "gap_said");
  assert.deepEqual([said.client_id, said.trigger, said.detail.gap.words, said.detail.built], [A, "owner", QUIET, null]);
  assert.equal(store.outbox.length, outbox, "saying a gap sends nothing");
  // their press on one of the nearest: a key of ours, found again from the words the server kept
  const key = up.match(/data-near="([^"]+)"><div><h3>Late on their usual</)[1], pressed = await (await call(deps, "tok-a", { gap: { do: "open", id: gap.id, key, own: "MARKER" } })).json();
  assert.equal(pressed.open, "#business?build=Late+on+their+usual");
  assert.equal(pressed.view.yours.proposed[0].key, `g:${gap.id}`, "what the owner pressed is first among the lists ready");
  assert.ok(!JSON.stringify(await store.inputs(A)).includes("MARKER"));
  assert.equal(store.logs.find((l) => l.what === "gap_opened").detail.opened, "Late on their usual");

  // Keep names the gap's key and nothing else; the list is worked out again from the words the server kept
  const k = await call(deps, "tok-a", { own: { do: "keep", key: `g:${gap.id}`, asked: "MARKER" } });
  assert.equal(k.status, 200);
  const kept = await k.json();
  const [own] = (await store.inputs(A)).own;
  assert.deepEqual([own.name, own.asked, own.recipe, own.proposed], ["Late on their usual", QUIET, "gone_quiet", `g:${gap.id}`]);
  assert.deepEqual(kept.view.yours.gaps.list.map((g) => g.state), ["heard", "built"]);
  assert.equal(kept.view.yours.gaps.built, 1);
  assert.deepEqual(kept.view.yours.lists.map((l) => [l.name, l.kept]), [["Late on their usual", "asked"]], "a list from the owner's own words is one they asked for");
  const page = ownerPage(kept.view, { room: "built", width: 1120 });
  assert.match(page, new RegExp(`data-built-row="Late on their usual" data-state="on"[^]*?“${QUIET.replace(/[.?]/g, "\\$&")}”`), "its row says the words it came from");
  assert.ok(page.includes("data-gap-form") && page.includes("data-gap-words"));
  assert.ok(businessScreen(await store.inputs(A), { build: "Late on their usual" }).includes(`data-gap-drop="${gap.id}"`), "its own screen takes the words out");
  assert.ok(!page.includes('data-gap-drop="call-wish"'), "what was said on the call is not taken out here");

  // the other business said nothing, and sees none of it
  const b = (await (await call(deps, "tok-b")).json()).view;
  assert.equal(b.yours.gaps, undefined);
  assert.ok(ownerPage(b, { room: "built", width: 1120 }).includes("data-built-row"), "what is ready is there before anything is said");
  assert.ok(ownerPage(b, { room: "built", width: 1120 }).includes("data-gap-form"), "the box to say the first one is there");
});

const PAY_ONLINE = "Our customers want to log in and pay online.";
test("a gap nothing builds stays, heard, in the owner's words, and is logged for Hagen as not built", async () => {
  const store = memoryStore({ clients: { [A]: henderson() } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  const r = await call(deps, "tok-a", { gap: { do: "say", words: `${PAY_ONLINE} <script>alert(1)</script>` } });
  const out = await r.json();
  assert.equal(r.status, 200); assert.equal(out.said, "Kept in your words. Nothing opens until you press it."); assert.match(out.open, /build=gap%3A/);
  assert.deepEqual(out.view.yours.gaps.list.map((g) => [g.state, g.name]), [["heard", null]]);
  assert.equal(store.logs.find((l) => l.what === "gap_said").detail.built, null);
  const page = ownerPage(out.view, { room: "built", width: 1120 });
  assert.ok(page.includes("&lt;script&gt;") && !page.includes("<script>alert"), "the owner's words are drawn as words");
  // said again, too short, or not a gap at all
  assert.deepEqual([(await call(deps, "tok-a", { gap: { do: "say", words: `${PAY_ONLINE} <script>alert(1)</script>` } })).status, (await call(deps, "tok-a", { gap: { do: "say", words: "hi" } })).status], [422, 422]);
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

test("a gap no list answers is never the end: a board they can try is among the nearest, and opens on their press", async () => {
  const stayed = [];
  for (const words of ["keep track of our deliveries and who signed for each one", DRIVERS, "we glaze pots in batches and I want to know which kiln each batch went in and how it came out", "a log of phone messages with who called, what they wanted and who's calling back"]) {
    const store = memoryStore({ clients: { [A]: henderson() } });
    await handleArrival({ store, clientId: A, kind: "file", now: T0 });
    const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 }, out = await (await call(deps, "tok-a", { gap: { do: "say", words } })).json();
    assert.match(out.open, /^#business\?build=gap%3A/, words);
    const up = businessScreen(await store.inputs(A), { build: decodeURIComponent(out.open.split("build=")[1]) }), [, key, id] = up.match(/data-gap-open="(s:[^"]+)" data-gap-of="([^"]+)"/) ?? [];
    assert.match(up, /data-mcp-open/, "and the way to have it built whole");
    if (!key) { stayed.push(words); continue; }
    assert.match((await (await call(deps, "tok-a", { gap: { do: "open", id, key } })).json()).open, /^#business\?app=new&words=/, words);
  }
  assert.ok(stayed.length <= 2, stayed.join("\n"));
});

test("a setup sitting cannot say a gap: it waits for the owner's own sign-in", () => {
  assert.equal(mayInSitting("POST", "https://www.hubricon.com/api/owner", { gap: { do: "say", words: QUIET } }), false);
});

test("a gap about a thing not on the map yet finds its list once the thing is set up and filled", async () => {
  const gap = { id: "a1", words: "Which machines are due a service in the next two weeks?", at }, near = (setup) => nearestTo(gap, { inputs: { ...INPUTS, setup }, asOf: AS_OF });
  assert.ok(!near({}).some((x) => x.own?.tool?.of === "machine"));
  const { kindAnswer } = await import("./own_kind.js"), { seatOf } = await import("./access.js");
  const { setup: s } = kindAnswer(INPUTS, { do: "keep", name: "Machine", means: "Each machine.", rows: [{ name: "Machine", type: "text", key: true }, { name: "Next service", type: "date" }] }, { day: AS_OF, at, seat: seatOf({ role: "owner" }) });
  const [first] = near({ ...s, entered: { machine: [{ machine: "Press 1", next_service: AS_OF, day: AS_OF }] } });
  assert.deepEqual([first.own.tool.of, first.total, first.first, first.nouns], ["machine", 1, ["Press 1"], "machines"]);
});

// ── what is shown for each kind of ask (scripts/trial/said_bench.mjs scores it on some 300 sentences more) ──
const near = (words, inputs = INPUTS) => nearestTo({ id: "g", words, at }, { inputs, asOf: AS_OF });

test("only an ask we wrote ourselves opens by itself, however like one of them theirs is", () => {
  for (const words of BY_HAND) assert.equal(ours(`  ${words.toUpperCase()} `), true, words);
  for (const words of [`${BY_HAND[0]} please`, QUIET, DRIVERS]) assert.equal(ours(words), false, words);
});

test("something to keep, plan or run is a board to try; what their files answer is a list and never a board to type in", () => {
  for (const words of ["Scheduling the presses is a nightmare, the board changes every hour", "I want to follow every quote from when they ask to when we win it or lose it", "keep every customer complaint from the call to the fix"]) assert.equal(near(words)[0]?.kind, "software", words);
  for (const [words, name] of [["who hasn't paid", "Who owes you past due"], ["what sold best", "Best sellers"], ["Who owes me money right now?", "Who owes you past due"]]) { const xs = near(words); assert.deepEqual([xs[0].kind, xs[0].name, xs.some((x) => x.kind === "software")], ["list", name, false], words); }
  assert.ok(!nearestTo({ id: "g", words: "Scheduling the presses is a nightmare" }, { inputs: INPUTS, asOf: AS_OF, may: false }).some((x) => x.kind === "software"), "nor for someone who may not turn one on");
});

test("two asks in one sentence each have their list among the three", () => {
  const names = near("who owes me money and who hasn't ordered in a while").map((x) => x.name);
  assert.ok(names.includes("Who owes you past due") && names.includes("Late on their usual"), names.join("; "));
});

test("a list of what nobody has entered yet says what it waits on, and has its rows once something is in it", () => {
  const words = "which quotes became orders", of = (inputs) => near(words, inputs).find((x) => x.name === "Quotes and what they became");
  assert.match(of(INPUTS).needs, /quote/); assert.deepEqual([of(QUOTED).needs, of(QUOTED).total], [null, 1]);
});
