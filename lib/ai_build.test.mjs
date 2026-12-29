// Hubris's builder and its monthly limit (lib/ai_build.js, lib/ai_budget.js; Hagen, 2026-12-19: "set the limit to
// $50"). The model is never called here: a fake client answers as the API would, and the network guard holds. On
// Henderson Supply's invented files; every sentence below is invented too.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { handleOwner } from "./owner_route.js";
import { ownerPage } from "./owner_page.js";
import { AI, budgetOf, costOf, fits, monthOf, rateOf, spentThisMonth, usageRows, worstCase } from "./ai_budget.js";
import { EXAMPLE } from "./mcp/build.js";
import { defineKind } from "./ontology.js";
import { nearestTo } from "./nearest.js";
import { proposeForGaps } from "./own_propose.js";
import { SURE, SYSTEM, buildForGap, buildGap, buildPrompt } from "./ai_build.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const setup = JSON.parse(files[`${PREFIX}setup.json`]);
const at = T0.toISOString();
const ROWS = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const AS_OF = ROWS.reduce((m, r) => (r.when > m ? r.when : m), "");
const INPUTS = { rows: ROWS, own: [] };
// nothing in the word rules reads this one (lib/owner_gaps.test.mjs uses the same sentence as "nothing builds it")
const DRIVERS = "My drivers write delivery changes on paper and I retype them every night.";
const BIG = "Show me the accounts whose last order was a big one, over five hundred dollars.";
const USAGE = { input_tokens: 900, output_tokens: 600, cache_creation_input_tokens: 0, cache_read_input_tokens: 4000 };

/** A client that answers each create with the next reply, and keeps what it was asked. */
function fakeAnthropic(replies) {
  const asked = [];
  return { asked, messages: { create: async (req) => { asked.push(structuredClone(req)); const r = replies.shift(); if (r instanceof Error) throw r; return r; } } };
}
const propose = (input, id = "tu_1") => ({ model: AI.builder.model, stop_reason: "tool_use", usage: USAGE, content: [{ type: "tool_use", id, name: "propose_list", input }] });

test("the limit is $50 a business a month, and the prices name their source", () => {
  assert.equal(AI.limit_usd_per_client_month, 50);
  assert.equal(AI.prices.basis, "sourced");
  assert.match(AI.prices.source, /platform\.claude\.com/);
  assert.deepEqual(rateOf("claude-opus-5-6"), { input: 4, output: 20, cache_write: 5, cache_read: 0.2, priced: true });
  assert.equal(rateOf(AI.builder.model).priced, true, "the builder's own model is on the price list, so its spend is counted at its real price");
  // a model the list does not price is priced as the dearest one named, so the limit never under-counts
  assert.deepEqual([rateOf("claude-new-9").input, rateOf("claude-new-9").priced], [10, false]);
});

test("what a reply cost, from its own usage, and the month the limit counts in", () => {
  const rows = usageRows(USAGE, "claude-opus-5-6");
  assert.deepEqual(rows.map((r) => [r.unit, r.quantity]), [["input_tokens", 900], ["output_tokens", 600], ["cache_read_tokens", 4000]]);
  // 900 x $4 + 600 x $20 + 4000 x $0.20, per million
  assert.equal(Math.round(costOf(rows) * 1e6), 900 * 4 + 600 * 20 + 4000 * 0.2);
  // Chicago's month, as the private page counts it: CST is UTC-6, CDT UTC-5
  assert.deepEqual(monthOf(new Date("2026-12-19T19:00:00Z")), { from: "2026-12-01T06:00:00.000Z", to: "2027-01-01T06:00:00.000Z" });
  assert.equal(monthOf(new Date("2027-01-01T03:00:00Z")).from, "2026-12-01T06:00:00.000Z", "New Year's Eve evening in Chicago is still December");
  assert.deepEqual(monthOf(new Date("2027-03-15T12:00:00Z")), { from: "2027-03-01T06:00:00.000Z", to: "2027-04-01T05:00:00.000Z" });
});

test("a build starts only when its worst case still fits: the limit is a ceiling, never passed", () => {
  const worst = worstCase({ inputChars: buildPrompt({ words: DRIVERS, inputs: INPUTS, asOf: AS_OF }).inputChars });
  assert.ok(worst > 0.1 && worst < 0.5, `one build at its worst is cents, not dollars (${worst})`);
  assert.equal(fits(0, worst), true);
  assert.equal(fits(50 - worst, worst), true);
  assert.equal(fits(50 - worst + 0.01, worst), false);
  assert.deepEqual(budgetOf(12.345), { spent: 12.35, limit: 50, left: 37.66, state: "ok" });
  assert.equal(budgetOf(40).state, "near");
  assert.equal(budgetOf(50).state, "reached");
});

test("the fixed part of the prompt is the same for every business, so the API caches it; the owner's files follow it", () => {
  const a = buildPrompt({ words: DRIVERS, inputs: INPUTS, asOf: AS_OF });
  const b = buildPrompt({ words: BIG, inputs: { rows: ROWS.slice(0, 50) }, asOf: AS_OF });
  assert.deepEqual(a.system, b.system);
  assert.deepEqual(a.tools, b.tools);
  assert.deepEqual(a.system.at(-1).cache_control, { type: "ephemeral" });
  assert.ok(!SYSTEM.includes("Henderson") && !SYSTEM.includes(AS_OF), "nothing of one business is in the cached part");
  const text = a.messages[0].content;
  assert.ok(text.includes(`<owner_words>${DRIVERS}</owner_words>`));
  // item names go, account names and amounts do not
  const anAccount = ROWS.find((r) => r.who).who;
  assert.ok(!text.includes(anAccount), "no account is named to the model");
  assert.ok(text.includes(ROWS[0].what));
});

test("the list the model picks is checked by readOwn; one refusal gets one more try with what to fix", async () => {
  const ai = fakeAnthropic([
    propose({ name: "Big last orders", measure: "last_order_usd", op: "sideways", value: 500 }),
    propose({ name: "Big last orders", measure: "last_order_usd", op: "over", value: 500 }, "tu_2"),
  ]);
  const r = await buildGap({ anthropic: ai, words: BIG, inputs: INPUTS, asOf: AS_OF });
  assert.deepEqual([r.own.measure, r.own.op, r.own.value, r.own.asked], ["last_order_usd", "over", 500, BIG], "asked is always the owner's own words");
  assert.equal(ai.asked.length, 2);
  const retry = ai.asked[1].messages.at(-1).content[0];
  assert.deepEqual([retry.type, retry.tool_use_id, retry.is_error, retry.content], ["tool_result", "tu_1", true, 'op is "over" or "under".']);
  assert.equal(ai.asked[0].model, AI.builder.model);
  assert.deepEqual(ai.asked[0].output_config, { effort: AI.builder.effort });
  assert.equal(ai.asked[0].max_tokens, AI.builder.max_tokens);
  assert.equal(r.usage.length, 6, "both replies are counted");
});

test("no part fits, both tries refused, or the API fails: nothing is built, and what came back is still counted", async () => {
  const none = await buildGap({ anthropic: fakeAnthropic([{ model: AI.builder.model, usage: USAGE, content: [{ type: "tool_use", id: "x", name: "cannot_build", input: { why: "No part reads delivery notes." } }] }]), words: DRIVERS, inputs: INPUTS, asOf: AS_OF });
  assert.deepEqual([none.none, none.own, none.usage.length], ["No part reads delivery notes.", undefined, 3]);
  const bad = propose({ name: "x", measure: "no_such" });
  const twice = await buildGap({ anthropic: fakeAnthropic([bad, structuredClone(bad)]), words: DRIVERS, inputs: INPUTS, asOf: AS_OF });
  assert.deepEqual([twice.none, twice.usage.length], ["the list did not check out", 6]);
  const down = await buildGap({ anthropic: fakeAnthropic([new Error("overloaded")]), words: DRIVERS, inputs: INPUTS, asOf: AS_OF });
  assert.deepEqual([down.error, down.usage], ["overloaded", []]);
});

// ── the month's spend, from usage_events ──
const A = "11111111-1111-4111-8111-111111111111";
const tokens = (client_id, occurred_at, quantity, unit = "output_tokens", item = "claude-opus-5-6") => ({ client_id, occurred_at, service: "anthropic", unit, quantity, item });

test("a business's month counts every Anthropic event of its own this month, the engine's too, and nothing else", async () => {
  const db = fakeDb({ usage_events: [
    tokens(A, "2026-12-03T10:00:00Z", 1_000_000),                       // $20
    tokens(A, "2026-12-18T10:00:00Z", 500_000, "input_tokens"),          // $2, written by the engine
    tokens(A, "2026-12-01T05:59:59Z", 9_000_000),                       // last month, in Chicago
    tokens("someone-else", "2026-12-05T10:00:00Z", 9_000_000),          // another business
    { client_id: A, occurred_at: "2026-12-05T10:00:00Z", service: "resend", unit: "emails", quantity: 1 },
  ] });
  const m = await spentThisMonth(db, A, new Date("2026-12-19T19:00:00Z"));
  assert.equal(Math.round(m.spent * 100) / 100, 22);
  db.fail["usage_events.select"] = "relation does not exist";
  assert.ok((await spentThisMonth(db, A, new Date("2026-12-19T19:00:00Z"))).error);
});

test("buildForGap: off without a key, refused at the limit, fails closed on a spend it cannot read, counts what it spends", async () => {
  const args = { clientId: A, words: BIG, inputs: INPUTS, asOf: AS_OF, now: new Date("2026-12-19T19:00:00Z") };
  assert.deepEqual(await buildForGap({ ...args, db: fakeDb() }), { state: "off" });

  // at $49.90 this month, the worst case of one more build does not fit: the model is not called
  const full = fakeDb({ usage_events: [tokens(A, "2026-12-02T10:00:00Z", 2_495_000)] });
  let made = 0;
  const r = await buildForGap({ ...args, db: full, makeAnthropic: () => { made++; return fakeAnthropic([]); } });
  assert.deepEqual([r.state, r.budget.spent, r.budget.state, made], ["limit", 49.9, "near", 0]);

  const broken = fakeDb();
  broken.fail["usage_events.select"] = "down";
  assert.deepEqual(await buildForGap({ ...args, db: broken, makeAnthropic: () => { made++; return fakeAnthropic([]); } }), { state: "off" });
  assert.equal(made, 0, "a spend that cannot be read builds nothing");

  const db = fakeDb();
  const ok = await buildForGap({ ...args, db, makeAnthropic: () => fakeAnthropic([propose({ name: "Big last orders", measure: "last_order_usd", op: "over", value: 500 })]) });
  assert.equal(ok.state, "built");
  const written = db.store.usage_events;
  assert.deepEqual(written.map((w) => [w.client_id, w.service, w.unit, w.component, w.item]), [
    [A, "anthropic", "input_tokens", "builder", "claude-opus-5-6"], [A, "anthropic", "output_tokens", "builder", "claude-opus-5-6"], [A, "anthropic", "cache_read_tokens", "builder", "claude-opus-5-6"]]);
  assert.equal(Math.round(ok.usd * 1e6), 900 * 4 + 600 * 20 + 4000 * 0.2);
});

// ── through the signed-in route ──
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const dbWith = (usage = []) => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }],
  client_users: [{ user_id: "ua", client_id: A }],
  usage_events: usage,
}, { sessions: { "tok-a": { id: "ua" } } });
const call = (deps, body) => handleOwner(new Request("https://www.hubricon.com/api/owner", {
  method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, body: JSON.stringify(body) }), deps);
const henderson = () => ({ setup: { ...setup, steps: { opened_at: at } }, invoices: { name: `${PREFIX}invoice-lines.csv`, rows: ROWS, at } });

test("a list built while someone else saves: both are kept, and the build is paid for once", async () => {
  const store = memoryStore({ clients: { [A]: henderson() } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const ai = fakeAnthropic([propose({ name: "Big last orders", measure: "last_order_usd", op: "over", value: 500 })]);
  const create = ai.messages.create;
  // a change lands while the model is still answering
  ai.messages.create = async (req) => { await store.putInput(A, "setup", { rows: { ...(await store.inputs(A)).setup, meanwhile: "kept" }, at }); return create(req); };
  const db = dbWith();
  const r = await call({ env: ENV, db, makeStore: () => store, makeAnthropic: () => ai, now: () => T0 }, { gap: { do: "say", words: BIG } });
  assert.equal(r.status, 200);
  const after = (await store.inputs(A)).setup;
  assert.deepEqual([after.meanwhile, after.gaps.length, after.gaps[0].spec.measure], ["kept", 1, "last_order_usd"]);
  assert.deepEqual([ai.asked.length, db.store.usage_events.length, store.logs.filter((l) => l.what === "gap_said").length], [1, 3, 1]);
});

test("Tell Hubris: where the word rules make nothing, Hubris builds the list, stores it on the gap, and turning it on keeps it", async () => {
  const store = memoryStore({ clients: { [A]: henderson() } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const ai = fakeAnthropic([propose({ name: "Big last orders", measure: "last_order_usd", op: "over", value: 500 })]);
  const db = dbWith();
  const deps = { env: ENV, db, makeStore: () => store, makeAnthropic: () => ai, now: () => T0 };
  const r = await call(deps, { gap: { do: "say", words: BIG } });
  const out = await r.json();
  assert.deepEqual([r.status, out.said], [200, "Kept in your words. Nothing opens until you press it."]);
  const [gap] = (await store.inputs(A)).setup.gaps;
  assert.deepEqual([gap.words, gap.spec.measure, gap.spec.asked], [BIG, "last_order_usd", BIG]);
  const said = store.logs.find((l) => l.what === "gap_said");
  assert.deepEqual([said.detail.built, said.detail.ai.state], [null, "built"], "built, and shown like any other: nothing is made theirs before their press");
  assert.ok(said.detail.ai.usd > 0);
  assert.equal(db.store.usage_events.length, 3, "its tokens are counted against the business");
  // drawn by the app's own panels, like every list
  const near = nearestTo(gap, { inputs: await store.inputs(A), asOf: AS_OF });
  assert.equal(near[0].name, "Big last orders", "first of the nearest");
  const opened = await (await call(deps, { gap: { do: "open", id: gap.id, key: near[0].key } })).json();
  const page = ownerPage(opened.view, { room: "yours", width: 1120 });
  assert.ok(page.includes("Big last orders"));

  const k = await call(deps, { own: { do: "keep", key: `g:${gap.id}` } });
  assert.equal(k.status, 200);
  const [own] = (await store.inputs(A)).own;
  assert.deepEqual([own.name, own.measure, own.asked, own.proposed], ["Big last orders", "last_order_usd", BIG, `g:${gap.id}`]);
  assert.equal(ai.asked.length, 1, "a list built once is never built again");
});

test("the model may pick a recipe or compose a tool; each is checked as an owner's own assistant's is", async () => {
  assert.ok(SYSTEM.includes("- late_invoices:") && SYSTEM.includes("A composed tool:"));
  const rec = await buildGap({ anthropic: fakeAnthropic([propose({ name: "Past due", recipe: "late_invoices", inputs: { late_by: 14 }, every: "friday" })]), words: DRIVERS, inputs: INPUTS, asOf: AS_OF });
  assert.deepEqual([rec.own.recipe, rec.own.inputs, rec.own.every], ["late_invoices", { late_by: 14 }, 5]);
  const tool = await buildGap({ anthropic: fakeAnthropic([propose({ name: "Big this quarter", tool: EXAMPLE })]), words: DRIVERS, inputs: INPUTS, asOf: AS_OF });
  assert.equal(tool.own.tool.of, "customer");
  // a recipe there is none of is refused with the ones there are, and gets its one more try
  const ai = fakeAnthropic([propose({ name: "x", recipe: "no_such" }), propose({ name: "Biggest", recipe: "biggest", inputs: { top: 5 } }, "tu_2")]);
  const again = await buildGap({ anthropic: ai, words: DRIVERS, inputs: INPUTS, asOf: AS_OF });
  assert.equal(again.own.inputs.top, 5);
  assert.match(ai.asked[1].messages.at(-1).content[0].content, /There is no recipe "no_such"\. The recipes: gone_quiet/);
});

test("a business's own kinds reach the builder as they were set up, never what was entered; a tool of one is checked on its map alone", async () => {
  const { setup: kinds } = defineKind({}, { name: "Machine", means: "a machine on the floor", key: "machine", properties: { machine: { type: "text", means: "its name" }, state: { type: "text", means: "how it is", choices: ["up", "down"] }, next_service: { type: "date", means: "when it is due" } } });
  const inputs = { ...INPUTS, setup: { ...kinds, entered: { machine: [{ machine: "Old Bessie", state: "down", next_service: AS_OF }] } } };
  const words = "machines I keep worrying about", p = buildPrompt({ words, inputs, asOf: AS_OF }), sent = p.messages[0].content;
  assert.match(sent, /- machine \(Machine: a machine on the floor\)\. machine: text, its name; state: text, how it is, one of "up", "down"; next_service\*: date, when it is due\. Links: none\./);
  assert.doesNotMatch(JSON.stringify(p), /Bessie/);
  assert.deepEqual(p.system, buildPrompt({ words, inputs: INPUTS, asOf: AS_OF }).system, "the cached part stays the same for every business");
  assert.doesNotMatch(buildPrompt({ words, inputs: INPUTS, asOf: AS_OF }).messages[0].content, /only this business has/);
  const spec = { name: "Machines down", tool: { name: "Machines down", of: "machine", where: [{ property: "state", op: "=", value: "down" }], blocks: [{ id: "rows", block: "table", show: ["machine"] }] } };
  const r = await buildGap({ anthropic: fakeAnthropic([propose(spec)]), words, inputs, asOf: AS_OF });
  assert.equal(r.spec?.tool?.of, "machine");
  assert.equal(proposeForGaps({ inputs, asOf: AS_OF, gaps: [{ id: "a", words, spec: r.spec }] })[0].count ?? 1, 1);
  const other = await buildGap({ anthropic: fakeAnthropic([propose(spec), propose(spec)]), words, inputs: INPUTS, asOf: AS_OF });
  assert.equal(other.spec, undefined, "another business has no such kind");
});

test("Tell Hubris: where the ear is sure nothing is asked or spent; where it is not, the model's list comes first of the nearest, and its no leaves what else is near", async () => {
  const say = async (words, replies) => {
    const store = memoryStore({ clients: { [A]: henderson() } }), ai = fakeAnthropic(replies);
    await handleArrival({ store, clientId: A, kind: "file", now: T0 });
    const out = await (await call({ env: ENV, db: dbWith(), makeStore: () => store, makeAnthropic: () => ai, now: () => T0 }, { gap: { do: "say", words } })).json();
    const gap = (await store.inputs(A)).setup.gaps[0];
    return { asked: ai.asked.length, said: out.said, gap, near: nearestTo(gap, { inputs: await store.inputs(A), asOf: AS_OF }).map((x) => x.name), ready: out.view.yours.proposed.filter((p) => p.key.startsWith("g:")) };
  };
  const sure = await say("I keep a spreadsheet of who hasn't ordered lately", []);
  assert.deepEqual([sure.asked, sure.near[0], sure.ready], [0, "Late on their usual", []]);
  // heard as something, at less than SURE
  const UNSURE = "What brought in the most money over the last month, product by product?";
  const [guess] = proposeForGaps({ inputs: INPUTS, asOf: AS_OF, gaps: [{ id: "g", words: UNSURE }] });
  assert.ok(guess && guess.sure < SURE, "the sentence is one the ear guesses at");
  const best = (where) => [propose({ name: "Best sellers", query: { table: "invoice_lines", ...where, group_by: ["item"], measures: [{ op: "sum", field: "amount_usd" }] } })];
  const built = await say(UNSURE, best({ where: [{ field: "date", op: ">=", value: "30 days ago" }] }));
  assert.deepEqual([built.asked, built.near[0], built.ready], [1, "Best sellers", []]);
  const no = await say(UNSURE, [{ model: AI.builder.model, usage: USAGE, content: [{ type: "tool_use", id: "x", name: "cannot_build", input: { why: "No part." } }] }]);
  assert.deepEqual([no.asked, no.gap.spec, no.ready], [1, undefined, []]);
  assert.equal(no.said, built.said, "nothing is said of how the sentence was read, either way");
});

test("Tell Hubris at the month's limit: the gap is kept as said and nothing is asked or spent", async () => {
  const store = memoryStore({ clients: { [A]: henderson() } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const db = dbWith([tokens(A, monthOf(T0).from, 2_500_000)]);   // $50 already, from the first moment of the month
  const ai = fakeAnthropic([]);
  const r = await call({ env: ENV, db, makeStore: () => store, makeAnthropic: () => ai, now: () => T0 }, { gap: { do: "say", words: "Zorp the blim every single morning." } });
  const out = await r.json();
  assert.deepEqual([r.status, out.said], [200, "Kept in your words. Nothing opens until you press it."]);
  assert.equal(ai.asked.length, 0);
  assert.equal(store.logs.find((l) => l.what === "gap_said").detail.ai.state, "limit");
  assert.equal((await store.inputs(A)).setup.gaps[0].spec, undefined);
});

test("the private page's Money room shows each client's AI this month against the limit, priced as the limit counts it", async () => {
  const { moneyView } = await import("./admin_rooms.js");
  const { moneyRoom } = await import("./admin_page.js");
  const NOW = new Date("2026-12-19T19:00:00Z");
  const B = "22222222-2222-4222-8222-222222222222";
  const usage = [
    { ...tokens(A, "2026-12-03T10:00:00Z", 2_000_000), component: "builder" },   // $40: near
    { ...tokens(A, "2026-12-03T10:00:00Z", 100_000, "input_tokens"), component: "builder" },
    { ...tokens(B, "2026-12-04T10:00:00Z", 50_000), component: "narrate" },
    { ...tokens(B, "2026-11-04T10:00:00Z", 9_000_000), component: "builder" },   // last month
  ];
  const m = moneyView({ clients: [{ id: A, company_name: "Henderson Supply", status: "active" }, { id: B, company_name: "Knox Street Café", status: "active" }], usage }, { now: NOW });
  assert.deepEqual(m.ai.map((a) => [a.name, a.said, a.state, a.builds]), [["Henderson Supply", "$40.40 of $50", "near", 1], ["Knox Street Café", "$1.00 of $50", "ok", 0]]);
  // the cost per client prices the builder's model too, where cost_config has no rate for it
  assert.equal(m.costs.find((c) => c.client === A).cost, "$40");
  const page = moneyRoom(m);
  assert.ok(page.includes("AI this month") && page.includes("$40.40 of $50 · 1 build · near the limit"));
});
