// The Accounts (docs/history/SPEC.md section 10.4, task 7d), on Henderson Supply's made-up files: an
// account's page draws its branch through time, a leaf at each order's date and a dotted leaf at each
// order expected and missed, acorns at its calls; under it what Hubris sees, the facts and what the
// owner can do, with the prepared message shown in full above the share button. Nobody can open
// another client's account.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { NEVER_SAY, ownerView } from "./owner.js";
import { expectedOrders } from "./owner_account.js";
import { handleOwner } from "./owner_route.js";
import { accountPage, ownerPage } from "./owner_page.js";
import { drawBranch } from "./tree.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const setup = { ...JSON.parse(files[`${PREFIX}setup.json`]), business: "Henderson Supply", steps: { opened_at: T0.toISOString() } };
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const henderson = () => ({
  setup,
  invoices: { name: `${PREFIX}invoice-lines.csv`, rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, at: T0.toISOString() },
  bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows, at: T0.toISOString() },
  statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows, at: T0.toISOString() },
});
globalThis.fetch = () => { throw new Error("nothing here may reach the network"); };
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
const SLIP = golden.slipping.account;

async function read() {
  const store = memoryStore({ clients: { [A]: henderson() } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  return store;
}
const viewOf = async (store, account) => ownerView({ inputs: await store.inputs(A), calls: await store.calls(A), record: await store.record(A), log: await store.recent(A), owner: { name: "Dale" }, now: T0, account });

test("an account's page: what Hubris sees, in its own words, with the days late", async () => {
  const v = await viewOf(await read(), SLIP);
  const a = v.account;
  assert.equal(a.name, SLIP);
  assert.equal(a.state, "slipping");
  const acc = v.tree.accounts.find((x) => x.name === SLIP);
  assert.match(a.see, new RegExp(`^${SLIP} orders every ${acc.gap} days\\. It is \\d+ days? late`));
  assert.ok(a.see.split(/(?<=\.) /).length <= 3, "two or three sentences");
});

test("the branch runs through time: a leaf per order at its date, a dotted leaf per order missed, acorns at its calls, months beneath", async () => {
  const store = await read();
  const v = await viewOf(store, SLIP);
  const br = v.account.branch;
  const svg = drawBranch(br, { width: 1120, height: 380 });
  assert.equal((svg.match(/class="tp-order"/g) ?? []).length, br.orders.length);
  assert.ok(br.orders.length > 20 && br.orders[0].when < br.orders.at(-1).when, "oldest first, at the trunk end");
  assert.ok(br.expected.length >= 1, "the order it expected and did not see");
  assert.equal((svg.match(/class="tp-expected"/g) ?? []).length, br.expected.length);
  assert.ok(svg.includes(`<title>Expected ${br.expected[0].said}</title>`));
  const calls = (await store.calls(A)).filter((c) => c.evidence?.account === SLIP);
  assert.equal((svg.match(/class="tp-acorn"/g) ?? []).length, calls.length);
  assert.ok(br.months.length >= 12 && svg.includes('class="tp-ruler"'));
  const first = br.orders[0];
  assert.ok(svg.includes(`<title>${first.said} · ${first.money} · `), "a leaf names its order's date, total and items");
  assert.match(svg, /stroke-dasharray="1.5 3"/);
  // the leaves sit at their dates: a later order is further right
  const xs = [...svg.matchAll(/class="tp-order" tabindex="0" data-when="[^"]+"><title>[^<]*<\/title><path d="M([\d.]+)/g)].map((m) => +m[1]);
  assert.ok(xs.every((x, i) => i === 0 || x >= xs[i - 1] - 0.01), "time runs left to right");
});

test("the facts: the yearly value in blue, and what Hubris sees, with nothing for the owner to send", async () => {
  const v = await viewOf(await read(), SLIP);
  const a = v.account;
  assert.deepEqual(a.facts.map((f) => f.label), ["YEARLY VALUE", "USUAL GAP", "USUAL ORDER", "MARGIN AFTER FREIGHT", "DAYS TO PAY", "PRICES LAST CHANGED"]);
  assert.equal(a.facts[0].money, true);
  assert.match(a.facts.find((f) => f.key === "pay").figure, /^\d+ days, terms \d+$/);
  assert.equal(a.share, undefined, "no message written for the owner to send");
  const page = ownerPage(v, { room: "account", width: 1120 });
  assert.ok(page.includes('<a class="ow-back" href="#home" data-back>'));
  assert.ok(page.includes(">WHAT I SEE<") && page.includes(">THE FACTS<"));
  assert.ok(!page.includes("WHAT YOU CAN DO") && !page.includes("data-shared") && !page.includes("data-call"), "no note to send, no move to answer");
  assert.ok(page.includes('<dd class="ow-money">'));
  assert.ok(page.includes('class="ow-tab is-here" href="#home"'), "an account is the tree zoomed in, so Today stays marked");
  assert.doesNotMatch(text(page), NEVER_SAY, text(page).match(NEVER_SAY)?.[0]);
  assert.doesNotMatch(text(page), /!/);
});

test("a healthy account reads on rhythm, with no expected orders missed", async () => {
  const store = await read();
  const v = await viewOf(store, "Joe's Diner");
  assert.equal(v.account.state, "healthy");
  assert.deepEqual(expectedOrders(v.tree.accounts.find((x) => x.name === "Joe's Diner"), v.tree.asOf), []);
  assert.match(v.account.see, /on rhythm/);
});

test("a name that is not this client's account opens nothing", async () => {
  const v = await viewOf(await read(), "Somebody Else's Diner");
  assert.equal(v.account, null);
  assert.ok(accountPage(v).includes("That account is not on your tree."));
});

// ── the route ──
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const db = () => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
const get = (deps, token, q) => handleOwner(new Request(`https://www.hubricon.com/api/owner${q}`, { headers: { authorization: `Bearer ${token}` } }), deps);

test("the route: ?account= opens that owner's own account, never another client's", async () => {
  const store = await read();
  store.inputsOf[B] = { setup: { business: "Other Foods", steps: { opened_at: T0.toISOString() } } };
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  const mine = await (await get(deps, "tok-a", `?account=${encodeURIComponent(SLIP)}`)).json();
  assert.equal(mine.view.account.name, SLIP);
  const theirs = await (await get(deps, "tok-b", `?account=${encodeURIComponent(SLIP)}`)).json();
  assert.ok(!JSON.stringify(theirs).includes(SLIP), "another client's account never reaches this owner");
  const plain = await (await get(deps, "tok-a", "")).json();
  assert.ok(!("account" in plain.view), "no account is read unless one is asked for");
  // the share button went with the notes to buyers (2026-12-20): a share is no longer taken
  const r = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, body: JSON.stringify({ shared: SLIP }) }), deps);
  assert.equal(r.status, 400);
  assert.ok(!store.logs.some((l) => l.what === "shared"));
});
