// Your gaps (lib/owner_gaps.js; docs/build/PROVING.md, round three, 2026-12-19): the owner says what their software
// leaves them doing by hand, in their own words, any day, in the signed-in app. It is kept as said; where the word rules
// and the owner's own files can make a list from it the list is ready to keep, and only the owner's Keep makes the gap
// built. On Henderson Supply's invented files; every sentence below is invented too.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { builtTable } from "./built_table.js";
import { businessScreen } from "./owner_business.js";
import { ownerPage } from "./owner_page.js";
import { handleOwner } from "./owner_route.js";
import { answersOf } from "./demo.js";
import { proposeForGaps } from "./own_propose.js";
import { mayInSitting } from "./sitting.js";
import { MAX_GAPS, MAX_WORDS, SOFTWARE, answerFor, dropGap, gapsView, meanGap, readGap, sayGap } from "./owner_gaps.js";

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
/** Too big for a list or a piece of software made from the words: it lands on what it takes. */
const RETYPE = "I retype every order from email into QuickBooks.";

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

test("a gap is ready when the word rules can make a list from it, built only once the owner keeps that list, else heard", () => {
  const gaps = [sayGap([], QUIET, at).gap, sayGap([], DRIVERS, at).gap];
  const v = gapsView({ gaps, inputs: INPUTS, asOf: AS_OF });
  assert.deepEqual(v.gaps.map((g) => [g.words, g.state, g.name, g.mine]), [[QUIET, "ready", "Late on their usual", true], [DRIVERS, "heard", null, true]]);
  assert.deepEqual([v.built, v.total], [0, 2]);
  // the list made from it is asked in the owner's own words, and is one lib/own.js works out on their own file
  const [p] = v.ready;
  assert.deepEqual([p.key, p.from, p.asked, p.own.recipe], [`g:${gaps[0].id}`, "gap", QUIET, "gone_quiet"]);
  assert.ok(p.total > 0);
  // kept: built
  const kept = [{ ...p.own, proposed: p.key }];
  const after = gapsView({ gaps, inputs: INPUTS, asOf: AS_OF, own: kept });
  // a release that can't work the kept list out holds it (docs/build/ARGO.md): the gap is still built, not asked for again
  const held = gapsView({ gaps, inputs: INPUTS, asOf: AS_OF, own: [{ name: p.own.name, asked: QUIET, reading: "gone_from_this_release", proposed: p.key }] });
  assert.equal(held.gaps.find((g) => g.id === gaps[0].id).state, "built");
  assert.deepEqual(after.gaps.map((g) => g.state), ["built", "heard"]);
  assert.deepEqual([after.built, after.ready.length], [1, 0]);
});

test("the call's answers are the first gaps, and one is built when a list made from its words is kept", () => {
  const discovery = { gaps: "I keep a spreadsheet of who hasn't reordered.", wish: "Tell me when a restaurant stops buying fryer oil." };
  const v = gapsView({ discovery, inputs: INPUTS, asOf: AS_OF });
  assert.deepEqual(v.gaps.map((g) => [g.id, g.when, g.state, g.name, g.mine]), [["call:gaps", "On the call", "ready", "Late on their usual", false], ["call:wish", "On the call", "ready", "Fryer oil watch", false]]);
  const kept = [{ name: "Late on their usual", asked: "Who's more than a week past their usual order?", measure: "days_past_usual", op: "over", value: 7, every: "day", proposed: "p:reorder" }];
  assert.deepEqual(gapsView({ discovery, inputs: INPUTS, asOf: AS_OF, own: kept }).gaps.map((g) => g.state), ["built", "ready"]);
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
  assert.deepEqual(before.yours.gaps.list.map((g) => [g.id, g.state]), [["call:wish", "ready"]], "what was said on the call is the first gap");

  const outbox = store.outbox.length;
  const r = await call(deps, "tok-a", { gap: { do: "say", words: QUIET, name: "MARKER", measure: "days_since_order" } });
  assert.equal(r.status, 200);
  const out = await r.json();
  assert.equal(out.said, "Heard. Look at what I made of it beside what you said, before any of it opens.");
  assert.match(out.open, /^#business\?build=gap%3A/);
  // held up beside their words; their press opens the list itself
  const up = businessScreen(await store.inputs(A), { build: decodeURIComponent(out.open.split("build=")[1]) });
  assert.match(up, /data-check-screen/); assert.ok(up.includes(`data-gap-open="g:${(await store.inputs(A)).setup.gaps[0].id}"`));
  const [gap] = (await store.inputs(A)).setup.gaps;
  assert.deepEqual([gap.words, gap.at], [QUIET, at]);
  assert.ok(!JSON.stringify(await store.inputs(A)).includes("MARKER"), "only the words are kept");
  assert.deepEqual(out.view.yours.gaps.list.map((g) => [g.words, g.state, g.name]), [["Tell me when a restaurant stops buying fryer oil.", "ready", "Fryer oil watch"], [QUIET, "ready", "Late on their usual"]]);
  assert.equal(out.view.yours.proposed[0].key, `g:${gap.id}`, "what the owner asked for by name is first among the lists ready");
  const said = store.logs.find((l) => l.what === "gap_said");
  assert.deepEqual([said.client_id, said.trigger, said.detail.gap.words, said.detail.built], [A, "owner", QUIET, "Late on their usual"]);
  assert.equal(store.outbox.length, outbox, "saying a gap sends nothing");

  // Keep names the gap's key and nothing else; the list is worked out again from the words the server kept
  const k = await call(deps, "tok-a", { own: { do: "keep", key: `g:${gap.id}`, asked: "MARKER" } });
  assert.equal(k.status, 200);
  const kept = await k.json();
  const [own] = (await store.inputs(A)).own;
  assert.deepEqual([own.name, own.asked, own.recipe, own.proposed], ["Late on their usual", QUIET, "gone_quiet", `g:${gap.id}`]);
  assert.deepEqual(kept.view.yours.gaps.list.map((g) => g.state), ["ready", "built"]);
  assert.equal(kept.view.yours.gaps.built, 1);
  assert.deepEqual(kept.view.yours.lists.map((l) => [l.name, l.kept]), [["Late on their usual", "asked"]], "a list from the owner's own words is one they asked for");
  const page = ownerPage(kept.view, { room: "built", width: 1120 });
  assert.match(page, new RegExp(`data-built-row="Late on their usual" data-state="on"[^]*?“${QUIET.replace(/[.?]/g, "\\$&")}”`), "its row says the words it came from");
  assert.ok(page.includes("data-gap-form") && page.includes("data-gap-words"));
  assert.ok(businessScreen(await store.inputs(A), { build: "Late on their usual" }).includes(`data-gap-drop="${gap.id}"`), "its own screen takes the words out");
  assert.ok(!page.includes('data-gap-drop="call:wish"'), "what was said on the call is not taken out here");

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
  assert.equal(r.status, 200); assert.match(out.said, /^Heard, and kept here in your words\. \S/); assert.equal(out.open, undefined);
  assert.deepEqual(out.view.yours.gaps.list.map((g) => [g.state, g.name]), [["heard", null]]);
  assert.equal(store.logs.find((l) => l.what === "gap_said").detail.built, null);
  const page = ownerPage(out.view, { room: "built", width: 1120 });
  assert.match(out.said, /We don't take orders from your customers/); assert.match(page, /take orders from your customers/, "what we don't do is said beside it");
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

test("a gap no list answers is never the end: the nearest piece is held up beside the words, and opens to be tried on their press", async () => {
  const stayed = [], planned = [];
  for (const words of ["keep track of our deliveries and who signed for each one", DRIVERS, "we glaze pots in batches and I want to know which kiln each batch went in and how it came out", "a log of phone messages with who called, what they wanted and who's calling back"]) {
    const store = memoryStore({ clients: { [A]: henderson() } });
    await handleArrival({ store, clientId: A, kind: "file", now: T0 });
    const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 }, out = await (await call(deps, "tok-a", { gap: { do: "say", words } })).json();
    if (/bigger than a list/.test(out.said)) { planned.push(words); continue; }
    if (!out.open) { assert.match(out.said, /can't make that from words here yet\. The nearest I have doesn't show this part: “|I don't know enough to make it yet\. Say what starts it/, words); stayed.push(words); continue; }
    assert.match(out.said, /^Heard\. Look at what I made of it/); assert.match(out.open, /^#business\?build=gap%3A/, words);
    const up = businessScreen(await store.inputs(A), { build: decodeURIComponent(out.open.split("build=")[1]) }), key = up.match(/data-gap-open="([^"]+)"/)[1];
    assert.match((await (await call(deps, "tok-a", { gap: { do: "open", key } })).json()).open, /^#business\?app=new&words=/, words);
  }
  assert.deepEqual([stayed, planned], [["a log of phone messages with who called, what they wanted and who's calling back"], [DRIVERS]], "and where it isn't near enough, that is said");
});

test("a setup sitting cannot say a gap: it waits for the owner's own sign-in", () => {
  assert.equal(mayInSitting("POST", "https://www.hubricon.com/api/owner", { gap: { do: "say", words: QUIET } }), false);
});

test("a gap about a thing not on the map yet leads to setting it up, and is read again once it is there", async () => {
  const words = "Which machines are due a service in the next two weeks?", gaps = [{ id: "a1", words, at }];
  const view = (more = {}) => gapsView({ gaps, inputs: { ...INPUTS, setup: more }, asOf: AS_OF });
  const [g] = view().gaps;
  assert.deepEqual([g.state, g.missing], ["heard", { one: "machine", many: "machines" }]);
  const html = builtTable({ gaps: { list: view().gaps } });
  assert.match(html, /Machines aren(?:'|&#39;)t on your map yet\./);
  assert.match(html, /href="#business\?define=1&amp;name=machine">Set up machines first/);
  const { businessParams, businessScreen } = await import("./owner_business.js");
  assert.match(businessScreen(INPUTS, businessParams("#business?define=1&name=machine")), /name="kind_name" value="Machine"[^]*name="kind_plural" value="Machines"/);
  assert.doesNotMatch(businessScreen(INPUTS, businessParams("#business?define=1&name=%3Cimg%3E")), /<img>/);
  // set up and filled, the same words make the list
  const { kindAnswer } = await import("./own_kind.js"), { seatOf } = await import("./access.js");
  const { setup: s } = kindAnswer(INPUTS, { do: "keep", name: "Machine", means: "Each machine.", rows: [{ name: "Machine", type: "text", key: true }, { name: "Next service", type: "date" }] }, { day: AS_OF, at, seat: seatOf({ role: "owner" }) });
  const after = view({ ...s, entered: { machine: [{ machine: "Press 1", next_service: AS_OF, day: AS_OF }] } }).gaps[0];
  assert.deepEqual([after.state, after.missing], ["ready", undefined]);
  // a thing to keep up with is software of its own, with the same way on, and no list of stock is guessed at in its place;
  // a list the ear is sure of, or a thing they sell, never is
  const one = (words) => gapsView({ gaps: [{ id: "c", words, at }], inputs: INPUTS, asOf: AS_OF }).gaps[0];
  const unsure = one("Which machines are down right now? I walk the floor to find out.");
  assert.deepEqual([unsure.state, unsure.kind, unsure.name, unsure.missing?.one], ["heard", "software", null, "machine"]);
  assert.equal(unsure.plan.id, "machine");
  const guessed = { ...unsure, kind: "unsure", state: "ready", name: "Running low", guess: true, plan: undefined };
  assert.match(builtTable({ gaps: { list: [guessed] }, proposed: [{ gap: "c", from: "gap", name: guessed.name, asked: guessed.words, total: 1, rows: [] }] }), /Machines aren(?:'|&#39;)t on your map yet\./);
  assert.equal(one(QUIET).missing, undefined);
  assert.equal(one("Which gloves are selling best?").missing, undefined);
  // a gap about what every business has never asks for that
  assert.equal(gapsView({ gaps: [{ id: "b", words: DRIVERS, at }], inputs: INPUTS, asOf: AS_OF }).gaps[0].missing, undefined);
});

// ── the four answers (scripts/trial/said_bench.mjs scores them on some 200 sentences more) ──
const SPEC = { of: "run", many: "runs", kinds: [{ id: "run", def: { name: "Run", key: "run", properties: { run: {} } } }], screens: [{ name: "Board" }] };
const answer = (words, more = {}) => answerFor(words, { inputs: INPUTS, asOf: AS_OF, ...more });

test("a message that sends itself is a limit said plainly, never a list that reads as if it were running", () => {
  for (const words of ["make it automatically text customers when their invoice is late", "have it phone everybody who owes us", "send reminders to people that owe us by itself"]) {
    const g = answer(words, { own: [{ name: "Past due", asked: "x", recipe: "late_invoices", inputs: {}, every: 5 }] });
    assert.deepEqual([g.kind, g.limit?.id, g.state, g.name], ["limit", "send", "heard", null], words);
    assert.match(g.limit.say, /^Nothing goes out by itself here/);
  }
  assert.match(answer("sales by rep").limit.say, /don't say who sold each order/);
});

test("something to keep, plan or run is handed over with the words, and a list it is sure of never is", () => {
  const asked = [], compose = (words, how) => { asked.push([words, Object.keys(how)]); return { ...SPEC, name: "Press board", sure: 0.8 }; };
  const g = answer("Scheduling the presses is a nightmare, the board changes every hour", { compose });
  assert.deepEqual([g.kind, g.software, g.plan, asked.length, asked[0][1]], ["software", { name: "Press board", sure: 0.8 }, undefined, 1, ["inputs", "map", "today"]]);
  assert.deepEqual([answer("Who owes me money right now?", { compose }).kind, answer("run our payroll for us", { compose }).kind, asked.length], ["list", "limit", 1]);
  // nothing composed: what it takes, as before
  assert.equal(answer("Scheduling the presses is a nightmare, the board changes every hour", { compose: () => null }).plan.id, "schedule");
});

test("not sure is said, with up to three to pick from, and the owner's pick is taken", () => {
  const words = "returns are out of control", g = answer(words);
  assert.equal(g.kind, "unsure");
  assert.ok(g.sure < 0.6 && g.closest.length >= 1 && g.closest.length <= 3 && g.closest.every((x) => x.key && x.name && x.why && ["list", "software"].includes(x.kind)), JSON.stringify(g.closest));
  const one = sayGap([], words, at), pick = meanGap(one.list, one.gap.id, SOFTWARE.key);
  assert.equal(gapsView({ gaps: pick.list, inputs: INPUTS, asOf: AS_OF }).gaps[0].kind, "software");
  assert.match(meanGap(one.list, one.gap.id, "anything").say, /Not here/);
});

test("two and three asks in one sentence are each answered, in the order said, and a complaint beside one is not an ask", () => {
  const g = answer("who owes me money, who hasn't ordered in a while, and what quotes are still open", { inputs: QUOTED });
  assert.deepEqual([g.name, ...g.also.map((x) => x.name)], ["Who owes you past due", "Late on their usual", "Quotes and what they became"]);
  assert.deepEqual(g.also.map((x) => x.key), ["g:said:2", "g:said:3"]);
  const mixed = answer("who hasn't paid and I need the jobs laid out by day for the shop floor");
  assert.deepEqual([mixed.kind, mixed.also.map((x) => x.kind)], ["list", ["software"]]);
  assert.equal(answer("people owe me money and nobody chases them").also, undefined);
});

test("what a list leaves out of the sentence is said in the owner's words", () => {
  assert.deepEqual(answer("customers over 90 days past due who are still ordering").left, ["who are still ordering"]);
  assert.equal(answer("customers over 90 days past due").left, undefined);
});

test("a thing named with the steps it moves through is whole software, whatever list has its name; a question the files answer stays a list", () => {
  const asked = [], compose = (words) => { asked.push(words); return { ...SPEC, name: "Board", sure: 0.9 }; };
  for (const words of ["I want to follow every quote from when they ask to when we win it or lose it", "follow each job from the drawing to when it ships", "keep every customer complaint from the call to the fix",
    "see where every order is, asked, then approved, then picked, then loaded", "I want every sample request on a board with each step it goes through"]) {
    for (const inputs of [INPUTS, QUOTED]) assert.equal(answer(words, { inputs }).kind, "software", words);
    assert.deepEqual(answer(words, { compose }).software, { name: "Board", sure: 0.9 }, words);
  }
  const before = asked.length;
  for (const [words, name] of [["who hasn't paid", "Who owes you past due"], ["what sold best", "Best sellers"]]) {
    const g = answer(words, { compose }); assert.deepEqual([g.kind, g.name], ["list", name], words);
  }
  // a question their files answer, whose list falls short of what they said: it is said, and it is no board to type in either
  const short = answer("who pays late, from when we bill to when it lands", { compose }); assert.deepEqual([short.kind, short.name, short.software, short.stop], ["unsure", null, undefined, "when we bill to when it lands"]);
  assert.equal(asked.length, before, "a list heard for certain is never handed over");
  for (const words of ["how long from order to payment does each customer take", "sales from january to march", "which customers went from 40 orders to 10"]) assert.notEqual(answer(words).kind, "software", words);
  const both = answer("who owes me and follow each job from the drawing to when it ships");
  assert.deepEqual([both.kind, both.also.map((x) => x.kind)], ["list", ["software"]]);
});

test("a list of what nobody has entered yet would come up empty, so it is never chosen over software to keep it in", () => {
  for (const words of ["which bids did we win", "what happened to the quotes I sent last month"]) {
    assert.equal(answer(words).kind, "software", words);
    assert.deepEqual(proposeForGaps({ inputs: INPUTS, asOf: AS_OF, gaps: [{ id: "g", words }] }), [], "the owner's own AI is offered no empty list either");
    assert.deepEqual([answer(words, { inputs: QUOTED }).kind, answer(words, { inputs: QUOTED }).name], ["list", "Quotes and what they became"], words);
  }
});
