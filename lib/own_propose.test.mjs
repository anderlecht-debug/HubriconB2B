// Built, ready before the owner lifts a finger (docs/build/FDE.md, "Ready on day one", 2026-12-13). Hagen: "Works
// without AI; the owner's AI amplifies." Three lists proposed from what the owner told Hagen on the demo and from their
// own top items, each worked out by lib/own.js on their own file with today's names, kept only by the owner's tap in the
// signed-in app. On Henderson Supply's invented files; the demo's answers below are invented too.
//   npm test
import { pane } from "./today_panes.js";
import { freshState, rowsOf } from "./today_screen.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { ownerView } from "./owner.js";
import { ownerPage } from "./owner_page.js";
import { handleOwner } from "./owner_route.js";
import { DISCOVERY, answersOf } from "./demo.js";
import { MAX_OWN, ownResult, readOwn } from "./own.js";
import { HEARD, INTENTS, discoveryOf, keepProposal, proposeLists, regularItems } from "./own_propose.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const setup = JSON.parse(files[`${PREFIX}setup.json`]);
const at = T0.toISOString();
const ROWS = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const AS_OF = ROWS.reduce((m, r) => (r.when > m ? r.when : m), "");
const INPUTS = { rows: ROWS, own: [] };
// what an owner might tell Hagen on the demo, typed as he would (invented)
const HEARD_ON_DEMO = {
  tool: "Fresho", bend: "Fresho makes me take orders its way, through its own app.",
  gaps: "I keep a spreadsheet of who hasn't reordered, and I chase late payments by phone.",
  wish: "Tell me when a restaurant stops buying fryer oil.",
};

test("with no demo answers, three lists from what Hubris found and the owner's own items, each one lib/own.js works out, with today's names", () => {
  const ps = proposeLists({ inputs: INPUTS, asOf: AS_OF });
  assert.equal(ps.length, 3);
  // what it found, offered as a list to keep instead of acted on (Hagen, 2026-12-19: "Only what owners name or keep"):
  // the slow payer and the account gone quiet; with no supplier bills, nothing on prices or suppliers
  assert.deepEqual(ps.map((p) => [p.key, p.from]), [["p:pay", "found"], ["p:lapsed", "found"], ["p:item:FRY35", "items"]]);
  assert.match(ps[0].why, /^Found in your files\. Each account's own days from invoice to payment/);
  assert.equal(ps[1].asked, "Who's been quiet far longer than they ever have?");
  // the item most accounts buy again and again, at twice the gap most of them keep between buying it
  const [top] = regularItems(ROWS, AS_OF);
  assert.deepEqual([top.code, top.regulars, top.gap], ["FRY35", 26, 7]);
  const fryer = ps.find((p) => p.key === "p:item:FRY35");
  assert.equal(fryer.name, "Fryer oil watch");
  assert.equal(fryer.asked, "Who usually buys fryer oil and hasn't in over 14 days?");
  assert.equal(fryer.why, "26 of your accounts buy fryer oil again and again, more than buy any other item. They usually buy it about every 7 days; this shows who has gone over twice that.");
  assert.equal(fryer.said, "Every morning: accounts that buy Fryer oil, 35 lb jug, with none of it in over 14 days.");
  // every proposal is a list lib/own.js accepts as it stands, and shows exactly what lib/own.js works out today
  for (const p of ps) {
    const r = readOwn({ ...p.own, item: p.own.item?.code }, { rows: ROWS });
    assert.ok(r.own, `${p.key}: ${r.say}`);
    assert.deepEqual(ownResult(p.own, INPUTS, AS_OF), { rows: p.rows, total: p.total, needs: p.needs }, p.key);
    assert.ok(p.total > 0 && p.rows[0].who, `${p.key} names somebody today`);
  }
  assert.ok(fryer.rows.some((r) => r.who === golden.slipping.account), "the account Today calls slipping is on it");
  // nothing before the invoices are in
  assert.deepEqual(proposeLists({ inputs: { rows: [] }, asOf: AS_OF }), []);
  assert.deepEqual(proposeLists({ inputs: INPUTS, asOf: null }), []);
});

test("the demo's answers come first, in the order the owner said them, each saying back what they said", () => {
  const answers = answersOf(HEARD_ON_DEMO);   // as the private page keeps them: [{ question, answer }]
  assert.deepEqual(discoveryOf(answers), { bend: HEARD_ON_DEMO.bend, gaps: HEARD_ON_DEMO.gaps, wish: HEARD_ON_DEMO.wish }, "only the three proposals read");
  assert.deepEqual(discoveryOf({ answers }), discoveryOf(answers));
  assert.deepEqual(HEARD.map((k) => DISCOVERY.find((d) => d.key === k)?.label), ["Where it makes you work its way", "What you still do by hand", "If it were built for you"]);
  const ps = proposeLists({ inputs: INPUTS, asOf: AS_OF, discovery: answers });
  // "who hasn't reordered" then "late payments" (what they still do by hand), then "fryer oil" (what they'd have built)
  assert.deepEqual(ps.map((p) => p.key), ["p:reorder", "p:late", "p:item:FRY35"]);
  assert.ok(ps.every((p) => p.from === "discovery"));
  assert.equal(ps[0].name, "Late on their usual");
  assert.equal(ps[0].why, `On the call you said you still do this by hand: “${HEARD_ON_DEMO.gaps}” Each account against its own usual gap between orders, from your invoices.`);
  assert.equal(ps[1].name, "Past due");
  assert.equal(ps[1].said, "Every Friday: open invoices past their due day, the longest overdue first.");
  assert.match(ps[2].why, /^On the call you said you'd have it built to do this: “Tell me when a restaurant stops buying fryer oil\.” 26 of your accounts buy fryer oil/);
  for (const p of ps) assert.ok(p.total > 0, `${p.key} names somebody today`);
  // an answer that asks for nothing a list can do leaves the owner's own items to fill the three
  const vague = proposeLists({ inputs: INPUTS, asOf: AS_OF, discovery: { bend: "It's slow and the screens are confusing." } });
  assert.deepEqual(vague.map((p) => p.key), ["p:pay", "p:lapsed", "p:item:FRY35"]);
});

test("the word rules: each kind of thing an owner says becomes its list, and nothing else", () => {
  const first = (said) => proposeLists({ inputs: INPUTS, asOf: AS_OF, discovery: { gaps: said } }).find((p) => p.from === "discovery")?.key;
  assert.equal(first("We count inventory on paper and run out of chicken thighs"), "p:stock", "the first thing said leads");
  assert.equal(first("I chase checks every Friday"), "p:late");
  assert.equal(first("Who is paying late these days?"), "p:pay", "who pays late is a customer, not an invoice");
  assert.equal(first("Our price list is a spreadsheet I update by hand"), "p:agreed");
  assert.equal(first("I can't see who is ordering less"), "p:spend");
  assert.equal(first("Following up with accounts that went quiet"), "p:reorder");
  assert.equal(first("Who still buys black beans from us?"), "p:item:BEN10", "an item of theirs, named");
  assert.equal(first("I pay $499 a month for it"), undefined, "paying for software is not slow payers: nothing heard");
  // a reading that needs a file not sent yet says what it needs, rather than names
  const stock = proposeLists({ inputs: INPUTS, asOf: AS_OF, discovery: { gaps: "running out of stock" } })[0];
  assert.deepEqual([stock.key, stock.needs, stock.total], ["p:stock", "a stock count", 0]);
  assert.equal(new Set(INTENTS.map((i) => i.key)).size, INTENTS.length);
});

test("two more things an owner says: a supplier that went up, and who should be buying an item and never has", () => {
  const first = (said) => proposeLists({ inputs: INPUTS, asOf: AS_OF, discovery: { gaps: said } })[0];
  // a supplier or vendor named as the one that went up; costs going up with no supplier named stays with prices
  for (const said of ["Which suppliers went up on me, and on what?", "My vendors keep raising prices on me", "The supplier put the price of oil up again", "I missed a vendor price increase"]) assert.equal(first(said).key, "p:supplier", said);
  assert.equal(first("My costs went up and I never passed it on").key, "p:price");
  assert.equal(first("Ordering from my suppliers takes all day").key, "p:stock");
  // with no supplier bills sent yet it says what it needs, rather than names
  const rises = first("Which suppliers went up on me?");
  assert.deepEqual([rises.name, rises.own.recipe, rises.needs, rises.total], ["Suppliers that went up", "supplier_rises", "your supplier bills", 0]);

  // an item of theirs named, with words that ask who never has: who should be buying it, not who stopped
  const fit = first("Half my restaurants fry. Which ones aren't buying fryer oil from me?");
  assert.deepEqual([fit.key, fit.name, fit.own.measure, fit.own.op, fit.own.value, fit.own.item.code], ["p:fit:FRY35", "Not buying fryer oil", "item_fit_pct", "over", 33, "FRY35"]);
  assert.equal(fit.asked, "Who buys like the accounts that buy fryer oil, and has never bought it?");
  assert.match(fit.said, /^Every Monday: accounts that have never bought Fryer oil, 35 lb jug/);
  for (const said of ["Who should be buying black beans?", "Who else would buy black beans", "Which accounts never bought black beans?", "Plenty of them don't order black beans from us"]) assert.equal(first(said).key, "p:fit:BEN10", said);
  // who bought it and stopped is the watch, as before: "any more", "stops", "lately" and "still" say they once did
  for (const said of ["Who isn't buying black beans any more?", "Tell me when a restaurant stops buying black beans", "Who still buys black beans from us?", "Who hasn't bought black beans lately?"]) assert.equal(first(said).key, "p:item:BEN10", said);
});

test("a list already kept is not proposed again, the next takes its place, and none is proposed once Built is full", () => {
  const ps = proposeLists({ inputs: INPUTS, asOf: AS_OF });
  const kept = keepProposal([], "p:item:FRY35", ps, at);
  assert.equal(kept.said, "Turned on: Fryer oil watch. It shows on Today every morning.");
  assert.equal(kept.kept.proposed, "p:item:FRY35");
  assert.equal(kept.kept.made_at, at);
  const after = proposeLists({ inputs: INPUTS, asOf: AS_OF, kept: kept.list });
  assert.deepEqual(after.map((p) => p.key), ["p:pay", "p:lapsed", "p:item:BEN10"]);
  // keeping all three makes room for more, until the call and the files have nothing left to propose
  let list = kept.list;
  for (const p of after) list = keepProposal(list, p.key, after, at).list;
  const next = proposeLists({ inputs: INPUTS, asOf: AS_OF, kept: list });
  assert.ok(next.length > 0 && next.every((p) => !list.some((o) => o.proposed === p.key)), next.map((p) => p.key).join(", "));
  // one the owner's own AI kept under the same name counts as kept
  assert.ok(!proposeLists({ inputs: INPUTS, asOf: AS_OF, kept: [{ name: "spending less", measure: "spend_change_pct", op: "under", value: -10, every: "day" }] }).some((p) => p.key === "p:spend"));
  const full = Array.from({ length: MAX_OWN }, (_, i) => ({ name: `List ${i}`, measure: "days_since_order", op: "over", value: 30, every: "day" }));
  assert.deepEqual(proposeLists({ inputs: INPUTS, asOf: AS_OF, kept: full }), []);
  assert.match(keepProposal(full, "p:pay", ps).say, /^Build holds 60 lists at most/);
  assert.match(keepProposal([], "p:nothing", ps).say, /^That one isn't ready any more/);
  assert.match(keepProposal(kept.list, "p:item:FRY35", ps).say, /^You already have one called Fryer oil watch/);
});

// ── Keep, through the signed-in route ──
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const db = () => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
const call = (deps, token, body) => handleOwner(new Request("https://www.hubricon.com/api/owner", {
  method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }), deps);
const henderson = (extra = {}) => ({ setup: { ...setup, steps: { opened_at: at } }, invoices: { name: `${PREFIX}invoice-lines.csv`, rows: ROWS, at }, ...extra });

test("no list of ours is offered or turned on through the signed-in app: no proposal on the view, Today or Build, and its key keeps nothing", async () => {
  const store = memoryStore({ clients: { [A]: henderson({ discovery: answersOf(HEARD_ON_DEMO) }) } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 }, { view } = await (await call(deps, "tok-a")).json();
  assert.equal(view.yours.proposed, undefined);
  const pages = ["home", "built"].map((room) => ownerPage(view, { room })).concat(rowsOf(view, freshState()).map((r) => pane(r, freshState(), { today: view.calendar, owner: true })));
  for (const html of pages) assert.doesNotMatch(html, /Ready for you|ready to turn on|data-own-keep|Catch the next one/);
  // the keys those lists used to be kept by
  for (const key of ["p:pay", "p:lapsed", "p:item:FRY35", "p:reorder"]) assert.ok((await call(deps, "tok-a", { own: { do: "keep", key } })).status >= 400, key);
  assert.equal((await call(deps, "tok-a", { own: { do: "keep" } })).status, 400);
  assert.deepEqual((await store.inputs(A)).own ?? [], []);
});

test("sales month by month: heard, built as a grid, and each name on Today with its last two months and its total", () => {
  const first = (said) => proposeLists({ inputs: INPUTS, asOf: AS_OF, discovery: { gaps: said } })[0];
  const by = first("Every month I build a spreadsheet of what each customer bought");
  assert.deepEqual([by.key, by.own.recipe, by.noun, by.needs], ["p:monthly", "month_by_month", "account", null]);
  assert.equal(by.total, new Set(INPUTS.rows.map((r) => r.who)).size, "every customer once, none past the limit left out of the count");
  assert.match(by.rows[0].says, /^[A-Z][a-z]{2} \d{4}(, so far)?: (\$[\d,.]+|none); [A-Z][a-z]{2} \d{4}: (\$[\d,.]+|none); In all: \$[\d,.]+\.$/);
  assert.ok(by.rows[0].lines.length, "with the lines of the file it stands on");
  const cents = INPUTS.rows.filter((r) => r.who === by.rows[0].who).reduce((n, r) => n + r.cents, 0);
  assert.equal(Math.round(by.rows[0].value * 100), cents);
  // about items and no customer: a row for each item
  const items = first("I want to see sales by item by month");
  assert.deepEqual([items.name, items.own.inputs.by, items.noun], ["Sales by item, month by month", "item", "item"]);
});

test("the lists proposed are each caller's own copy, and are worked out again when what they rest on changes", () => {
  const inputs = { rows: [...ROWS], own: [] }, asOf = ROWS.reduce((m, r) => (r.when > m ? r.when : m), "");
  const was = proposeLists({ inputs, asOf }), plain = structuredClone(was);
  was[0].own.name = "Changed"; was[0].rows.length = 0; was.length = 1;
  assert.deepEqual(proposeLists({ inputs, asOf }), plain);
  const items = regularItems(inputs.rows, asOf), first = items[0].what;
  items[0].what = "Changed";
  assert.equal(regularItems(inputs.rows, asOf)[0].what, first);
  // one is kept, another answer is given on the call, and the files lose all but a few lines
  assert.ok(!proposeLists({ inputs, asOf, kept: [{ ...plain[0].own, proposed: plain[0].key }] }).some((p) => p.key === plain[0].key));
  assert.equal(proposeLists({ inputs, asOf, discovery: { wish: "tell me who owes me money past due" } })[0].from, "discovery");
  inputs.rows.length = 1;
  assert.notDeepEqual(proposeLists({ inputs, asOf }), plain);
});

test("an item is said to be bought by the most accounts only where no other is bought by as many", () => {
  const line = (n, who, day, what) => ({ line: n, who, invoice: String(n), when: day, what, code: what.slice(0, 3).toUpperCase(), qty: 1, unitCents: 500, cents: 500 });
  const days = ["2026-10-01", "2026-10-08", "2026-10-15", "2026-10-22"], who = ["Ann", "Bob", "Cy"];
  let n = 1;
  const both = who.flatMap((w) => days.flatMap((d) => ["Anchor chain", "Hex bolt"].map((x) => line(n++, w, d, x))));
  const why = (rows) => proposeLists({ inputs: { rows }, asOf: "2026-10-22" }).find((p) => p.key.startsWith("p:item:")).why;
  assert.equal(why(both), "3 of your accounts buy anchor chain again and again. They usually buy it about every 7 days; this shows who has gone over twice that.");
  assert.match(why(both.filter((r) => r.who !== "Cy" || r.what !== "Hex bolt")), /^3 of your accounts buy anchor chain again and again, more than buy any other item\. /);
});

test("the offered item is named in full where another has the same first words, and joined customers are one account", () => {
  const line = (n, who, day, what, code) => ({ line: n, who, invoice: String(n), when: day, what, code, qty: 1, unitCents: 500, cents: 500 });
  const days = ["2026-10-01", "2026-10-03", "2026-10-05", "2026-10-07"];
  let n = 1;
  const rows = ["Ann", "Ann's Shop", "Bob"].flatMap((w) => days.flatMap((d) => [line(n++, w, d, "Hex bolts, 1 in", "H1"), ...(w === "Bob" ? [line(n++, w, d, "Hex bolts, 2 in", "H2")] : [])]));
  const why = (setup) => proposeLists({ inputs: { rows, setup }, asOf: "2026-10-07" }).find((p) => p.key === "p:item:H1").why;
  assert.equal(why({}), "3 of your accounts buy hex bolts, 1 in again and again, more than buy any other item. They usually buy it about every 2 days; this shows who has gone over 7 days.");
  assert.match(why({ aliases: { customer: { "ann's shop": "Ann" } } }), /^2 of your accounts buy hex bolts, 1 in again/);
});
