// Ask Hubris (docs/build/SPEC.md section 10.3, task 7g), on Henderson Supply's made-up files: a question
// in plain English answered from the owner's own files, every figure naming the file and lines it came
// from; a question the files cannot answer said plainly; a language model only rewording, never adding a
// figure, and only when Hagen switches it on; at most 40 questions a business a day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { historyOf, playHistory } from "../scripts/fixtures/henderson/history.mjs";
import { importBills, importInvoices } from "./importer.js";
import { readStatement } from "./bank.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { NEVER_SAY, ownerView } from "./owner.js";
import { ASKS_A_DAY, accountIn, askHubris, itemIn, linesSaid, polish } from "./owner_ask.js";
import { RULES } from "./rules.js";
import { handleOwner } from "./owner_route.js";
import { askAnswer, ownerPage } from "./owner_page.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const FILE = `${PREFIX}invoice-lines.csv`;
const setup = { ...JSON.parse(files[`${PREFIX}setup.json`]), business: "Henderson Supply", steps: { opened_at: T0.toISOString() } };
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const rows = importInvoices(files[FILE]).rows;
const henderson = () => ({
  setup,
  invoices: { name: FILE, rows, at: T0.toISOString() },
  bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows, at: T0.toISOString() },
  statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows, at: T0.toISOString() },
});
globalThis.fetch = () => { throw new Error("nothing here may reach the network"); };

async function read() {
  const store = memoryStore({ clients: { [A]: henderson() } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  return store;
}
async function asked(store, question, now = T0) {
  const v = ownerView({ inputs: await store.inputs(A), calls: await store.calls(A), record: await store.record(A), log: [], owner: {}, now });
  return askHubris({ question, inputs: await store.inputs(A), calls: await store.calls(A), tree: v.tree, now });
}
/** The line numbers an answer shows, which must be lines of the file it names. */
const shown = (s) => (s.lines.match(/[\d,]+/g) ?? []).map((n) => Number(n.replace(/,/g, ""))).filter((n) => n > 0).slice(0, 5);

test("why did an account order less: its month against its usual, its rhythm, and the lines it rests on", async () => {
  const a = await asked(await read(), "Why did Acme order less this month?");
  assert.equal(a.kind, "account");
  assert.equal(a.account, golden.slipping.account);
  const text = a.said.join(" ");
  assert.match(text, /^In the 30 days to Nov 30, Acme Foods ordered \$[\d,]+/);
  assert.ok(text.includes(`It usually orders every ${golden.slipping.median_gap_days} days. Its last order was Nov 12`));
  assert.ok(text.includes(`so it is ${golden.slipping.days_late} days late`));
  assert.ok(text.includes(`Its last three orders shrank: ${golden.slipping.last_three_usd.map((d) => `$${d.toLocaleString("en-US")}`).join(", then ")}.`));
  assert.equal(a.sources.length, 1);
  assert.equal(a.sources[0].file, FILE);
  const byLine = new Map(rows.map((r) => [r.line, r]));
  for (const n of shown(a.sources[0])) assert.equal(byLine.get(n)?.who, "Acme Foods", `line ${n} is one of Acme's`);
  assert.doesNotMatch(text, NEVER_SAY);
});

test("who is late, the biggest accounts, and what Hubris has made, each with its source", async () => {
  const store = await read();
  const late = await asked(store, "Who's late?");
  assert.equal(late.kind, "late");
  assert.match(late.said[0], /late on (?:its|their) usual order as of Nov 30: /);
  assert.ok(late.said[0].includes(`Acme Foods, ${golden.slipping.days_late} days late`));
  assert.ok(late.sources[0].count > 0);
  const top = await asked(store, "What are my biggest accounts?");
  assert.equal(top.kind, "top");
  assert.match(top.said[0], /^Your biggest accounts this past year: [^;]+, \$[\d,]+; [^;]+, \$[\d,]+; [^;]+, \$[\d,]+\.$/);
  assert.match(top.said[1], /^Together they are \d+% of the \$[\d,]+ your accounts ordered\.$/);
  // what it has made: the made-up sealed calls of September to November, graded by December 15
  const dec15 = new Date(T0.getTime() + 15 * 86400000);
  await playHistory(store, A, historyOf(JSON.parse(files[`${PREFIX}calls.json`]), { clientId: A, file: FILE, rows }), { until: dec15.toISOString() });
  const made = await asked(store, "How much has Hubris made me?", dec15);
  assert.equal(made.kind, "made");
  assert.equal(made.said[0], "Since Sep 8, 6 calls were graded: 4 landed and 2 missed. The 4 that landed made you $4,576, counted on your later files.");
  assert.equal(made.sources[0].file, FILE);
});

test("an item named: who stopped buying it, who buys less, who buys it, each from its own lines, never the late list", async () => {
  const store = await read();
  const byLine = new Map(rows.map((r) => [r.line, r]));
  // the question a grader traced (2026-12-07): it named a product and got the late list, about Acme and every item at once
  const stopped = await asked(store, "Show me the restaurants that stopped buying fryer oil");
  assert.equal(stopped.kind, "item");
  assert.equal(stopped.said[0], `One account stopped buying fryer oil as of Nov 30: ${golden.lost.account}, last Jun 9, usually every 14 days, has ordered nothing from you since.`);
  assert.equal(stopped.said[1], RULES.ITEM_STOPPED.says, "the rule, in the owner's words, beside the answer");
  for (const n of shown(stopped.sources[0])) assert.match(byLine.get(n)?.what ?? "", /^Fryer oil/, `line ${n} is a fryer oil line`);
  const not = await asked(store, "Is anyone not buying napkins anymore?");
  assert.equal(not.kind, "item");
  assert.match(not.said[0], /stopped buying napkins/);
  const buyers = await asked(store, "Who buys fryer oil?");
  assert.match(buyers.said[0], /^\d+ accounts bought fryer oil in the year to Nov 30, \$[\d,]+ in all\.$/);
  assert.match(buyers.said[1], /^The biggest: [^;]+, \$[\d,]+, about every \d+ days?(; [^;]+, \$[\d,]+, (about every \d+ days?|once)){4}\.$/);
  const less = await asked(store, "Who is buying less chicken breast?");
  assert.equal(less.kind, "item", "an item's whole name beats one word of an account's name (Duncanville Chicken Shack)");
  assert.match(less.said[0], /spent less on chicken breast in the 90 days to Nov 30 than in the 90 before: /);
  assert.equal(less.said[1], RULES.ITEM_LESS.says);
  // a word two items share asks which, and never answers about every item at once
  const which = await asked(store, "Who stopped buying chicken?");
  assert.deepEqual([which.kind, which.said], ["which", ["Which chicken do you mean: chicken breast or chicken thighs?"]]);
  // every item the files hold, asked about by its own name, gets an answer about that item
  const inputs = await store.inputs(A), calls = await store.calls(A);
  const { tree } = ownerView({ inputs, calls, record: await store.record(A), log: [], owner: {}, now: T0 });
  for (const head of new Set(rows.map((r) => r.what.split(",")[0]))) {
    const a = askHubris({ question: `Who stopped buying ${head.toLowerCase()}?`, inputs, calls, tree, now: T0 });
    assert.equal(a.kind, "item", head);
    for (const s of a.said) assert.doesNotMatch(s, NEVER_SAY, s);
  }
  // an account named whole is still an account, even when its name holds an item's word
  assert.equal((await asked(store, "How is Duncanville Chicken Shack doing?")).kind, "account");
  assert.equal(itemIn("any gloves lately", rows)?.head, "Nitrile gloves", "a word only one item holds");
  assert.equal(itemIn("who buys potato", rows)?.head, "Russet potatoes", "potato and potatoes are one word");
  assert.equal(itemIn("what's the weather", rows), null);
});

test("a question the files cannot answer is said plainly, with what can be asked", async () => {
  const a = await asked(await read(), "What's the weather in Dallas tomorrow?");
  assert.equal(a.kind, "none");
  assert.deepEqual(a.said, ["I can only answer from your files, and they don't answer that one.", "Ask me who stopped buying an item, why an account ordered less, who is late, your biggest accounts, or what I have made you."]);
  assert.deepEqual(a.sources, []);
  assert.equal(accountIn("how is knox doing", ["Knox Street Café", "Acme Foods"]), "Knox Street Café");
  assert.equal(accountIn("tell me about the café", ["Knox Street Café", "Cedar Creek Café"]), null, "a word two accounts share names neither");
  assert.equal(linesSaid([9, 3, 3, 12]), "lines 3, 9 and 12");
  assert.equal(linesSaid([1, 2, 3, 4, 5, 6, 7]), "lines 1, 2, 3, 4, 5 and 2 more");
});

test("the wording model: off unless switched on, and a rewording with a figure of its own is thrown away", async () => {
  const answer = { kind: "account", said: ["Acme Foods ordered $1,372 on Nov 12.", "It is 9 days late."], sources: [] };
  assert.deepEqual((await polish(answer, { question: "q", env: { ANTHROPIC_API_KEY: "k" } })).model, { used: false, tokens: 0 }, "off by default");
  const reply = (text) => async (url, init) => {
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(JSON.parse(init.body).model, "claude-haiku-5-5");
    return { ok: true, json: async () => ({ content: [{ type: "text", text }], usage: { input_tokens: 120, output_tokens: 30 } }) };
  };
  const env = { HUBRIS_ASK_MODEL: "on", ANTHROPIC_API_KEY: "k" };
  const good = await polish(answer, { question: "q", env, fetchFn: reply("Acme Foods last ordered on Nov 12, $1,372. It is now 9 days late.") });
  assert.deepEqual(good.model, { used: true, tokens: 150 });
  const added = await polish(answer, { question: "q", env, fetchFn: reply("Acme Foods ordered $1,372 and will likely spend $2,000 next month.") });
  assert.deepEqual(added.said, answer.said, "a figure the answer does not hold: the plain answer stands");
  const down = await polish(answer, { question: "q", env, fetchFn: async () => { throw new Error("offline"); } });
  assert.deepEqual(down.said, answer.said);
});

// ── the route and the bar ──
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const db = () => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
const post = (deps, token, body) => handleOwner(new Request("https://www.hubricon.com/api/owner", {
  method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body),
}), deps);

test("the route answers from the owner's own files only, keeps each question for Hagen, and stops at the day's cap", async () => {
  const store = await read();
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  const got = await (await post(deps, "tok-a", { ask: "Why did Acme order less this month?" })).json();
  assert.equal(got.ask.question, "Why did Acme order less this month?");
  assert.match(got.ask.said[0], /Acme Foods ordered/);
  assert.equal(got.ask.sources[0].file, FILE);
  const kept = store.logs.find((l) => l.what === "asked");
  assert.deepEqual([kept.client_id, kept.detail.kind, kept.detail.model], [A, "account", false]);
  // another business with no files is answered from nothing of Henderson's
  const other = await (await post(deps, "tok-b", { ask: "Why did Acme order less this month?" })).json();
  assert.deepEqual(other.ask.said, ["Send me your first file and I can answer from it."]);
  for (let i = 1; i < ASKS_A_DAY; i++) await post(deps, "tok-a", { ask: "Who is late?" });
  const capped = await post(deps, "tok-a", { ask: "Who is late?" });
  assert.equal(capped.status, 429);
  assert.equal((await capped.json()).say, "That's 40 questions today. Ask me again tomorrow.");
  assert.equal((await post(deps, "tok-a", { ask: "  " })).status, 422);
  // the cap counts the day's questions, whatever else was logged since: taps and shares never make room for more
  for (let i = 0; i < 450; i++) await post(deps, "tok-a", i % 2 ? { tap: "attack" } : { shared: "Acme Foods" });
  assert.equal((await post(deps, "tok-a", { ask: "Who is late?" })).status, 429);
  assert.equal(store.logs.filter((l) => l.what === "asked" && l.client_id === A).length, ASKS_A_DAY);
  // tomorrow is a new count
  const tomorrow = { ...deps, now: () => new Date(T0.getTime() + 86400000) };
  assert.equal((await post(tomorrow, "tok-a", { ask: "Who is late?" })).status, 200);
});

test("the bar sits under every room, and an answer names its file and lines", async () => {
  const store = await read();
  const v = ownerView({ inputs: await store.inputs(A), calls: await store.calls(A), record: await store.record(A), log: [], owner: {}, now: T0 });
  for (const room of ["home", "calls", "verdict", "audience", "wiring"]) {
    const page = ownerPage(v, { room, width: 1120, height: 780 });
    assert.equal((page.match(/data-ask-form/g) ?? []).length, 1, `${room} has the bar`);
    assert.ok(page.includes('placeholder="Ask Hubris about your business"'));
    assert.ok(page.includes("data-ask-mic hidden"), "the microphone waits until the browser can listen");
  }
  const setupPage = ownerView({ inputs: null, owner: { setup: { business: "X", steps: {} } }, now: T0 });
  assert.ok(!ownerPage(setupPage, {}).includes("data-ask-form"), "setup on the call has no bar yet");
  const html = askAnswer({ question: "Who is late?", said: ["One account is late."], sources: [{ file: FILE, lines: "lines 3 and 9", count: 2 }] });
  assert.ok(html.includes(`<li>${FILE} · lines 3 and 9</li>`));
  assert.doesNotMatch(html.replace(/<[^>]+>/g, " "), /!/);
});
