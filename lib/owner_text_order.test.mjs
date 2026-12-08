// "Type an order for me" in the owner app (lib/owner_text_order.js): a buyer's message read into a draft at the
// account's own prices, then placed on the owner's word like an order from the ordering page. Every business, buyer,
// message and figure here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importInvoices } from "./importer.js";
import { memoryStore } from "./agent_store.js";
import { handleOwner } from "./owner_route.js";
import { usualsOf } from "./ordering.js";
import { mayInSitting } from "./sitting.js";
import { TEXT_MAX, exampleDraft, liveLink } from "./owner_text_order.js";
import { readOrderToken } from "./order_link.js";
import { draftCard, pastePanel } from "./owner_page.js";
import { fakeDb } from "./checkout_fakes.mjs";

const fx = (p) => readFileSync(new URL(`../scripts/fixtures/henderson/${p}`, import.meta.url), "utf8");
const ROWS = importInvoices(fx("MADE-UP-henderson-invoice-lines.csv")).rows;
const SETUP = JSON.parse(fx("MADE-UP-henderson-setup.json"));
const A = "11111111-1111-4111-8111-111111111111";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const NOW = new Date("2026-11-30T12:00:00Z");   // Monday, 6 a.m. in Dallas
const MSG = "Hey its Maria from Joe's Diner. Need 4 fryer oil, 2 cases of tortillas and some paper towels. Thanks!";

function rig({ rows = ROWS, env = ENV, setup = SETUP } = {}) {
  const store = memoryStore({ clients: { [A]: { setup, ...(rows ? { invoices: { name: "invoices.csv", rows, at: "2026-11-30T08:00:00Z" } } : {}) } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }], client_users: [{ user_id: "ua", client_id: A }] },
    { sessions: { "tok-a": { id: "ua" } } });
  const owner = async (body) => {
    const res = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" },
      body: JSON.stringify(body) }), { env, db, makeStore: () => store, now: () => NOW });
    return { status: res.status, body: await res.json() };
  };
  return { store, owner };
}

test("a pasted message becomes a draft: the account it names, its own prices, what it couldn't place, and the reply to send", async () => {
  const { owner } = rig();
  const { status, body } = await owner({ textOrder: { do: "read", text: MSG } });
  assert.equal(status, 200);
  const d = body.draft;
  assert.equal(d.account, "Joe's Diner");
  assert.deepEqual(d.lines.map((l) => [l.qty, l.name.split(",")[0]]), [[4, "Fryer oil"], [2, "Flour tortillas"]]);
  assert.equal(d.lines[1].cents, usualsOf(ROWS, "Joe's Diner").find((u) => u.name.startsWith("Flour tortillas")).cents);
  assert.deepEqual(d.unread, ["paper towels"]);
  assert.match(d.reply, /^Got it, thanks: 4 × fryer oil, 2 × flour tortillas\. It comes \w+day \d+ \w+\. Paper towels: I'll check on that and come back to you\.\n/,
    "the reply never says the order is complete when it isn't");
  assert.equal(body.view, undefined, "reading changes nothing");
});

test("placed on the owner's word: priced again from the file, never from the browser, and in the day's orders", async () => {
  const { owner, store } = rig();
  const draft = (await owner({ textOrder: { do: "read", text: MSG } })).body.draft;
  const lines = draft.lines.map((l) => ({ item: l.item, qty: l.qty, cents: 1 }));
  const { status, body } = await owner({ textOrder: { do: "place", account: draft.account, lines: [...lines, { item: "NOT-SOLD", qty: 3 }] } });
  assert.equal(status, 200);
  assert.equal(body.placed.account, "Joe's Diner");
  assert.deepEqual(body.placed.lines.map((l) => l.cents), draft.lines.map((l) => l.cents), "the price the browser sent is never read");
  assert.equal(body.placed.total, draft.total);
  const orders = await store.orders(A);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].account, "Joe's Diner");
  assert.equal(orders[0].note, "Typed by Hubris from a message");
  assert.ok(body.view, "the app redraws with the order on the tree");
});

test("no account named: the owner picks one; a wrong account, an empty order or no sales file is said plainly", async () => {
  const { owner } = rig();
  const none = (await owner({ textOrder: { do: "read", text: "4 fryer oil please" } })).body.draft;
  assert.equal(none.account, null);
  assert.ok(none.candidates.includes("Joe's Diner"));
  const picked = (await owner({ textOrder: { do: "read", text: "4 fryer oil please", account: "Acme Foods" } })).body.draft;
  assert.deepEqual([picked.account, picked.named, picked.lines[0].qty], ["Acme Foods", false, 4]);
  assert.equal((await owner({ textOrder: { do: "place", account: "Nobody Café", lines: [{ item: "SAL04", qty: 1 }] } })).status, 422);
  assert.equal((await owner({ textOrder: { do: "place", account: "Joe's Diner", lines: [] } })).status, 422);
  assert.equal((await owner({ textOrder: { do: "read", text: "   " } })).status, 422);
  assert.equal((await rig({ rows: null }).owner({ textOrder: { do: "read", text: MSG } })).status, 409);
  const long = (await owner({ textOrder: { do: "read", text: `${"x ".repeat(TEXT_MAX)} 4 fryer oil, Joe's Diner` } })).body.draft;
  assert.deepEqual(long.lines, [], "a message is read up to its limit and no further");
});

test("on the setup call, reading a pasted order is looking; placing it waits for the owner's own sign-in", () => {
  const url = "https://www.hubricon.com/api/owner";
  assert.equal(mayInSitting("POST", url, { textOrder: { do: "read", text: MSG } }), true);
  assert.equal(mayInSitting("POST", url, { textOrder: { do: "place", account: "Joe's Diner", lines: [] } }), false);
});

test("when the account already has its ordering link, the reply carries it; never a link the owner hasn't sent", async () => {
  const SECRET = "test-order-secret-not-a-real-one";
  const env = { ...ENV, ORDER_LINK_SECRET: SECRET };
  const d = (await rig({ env }).owner({ textOrder: { do: "read", text: MSG } })).body.draft;
  const url = d.reply.match(/Next time you can order here in two taps: (\S+)/)?.[1];
  assert.ok(url, d.reply);
  assert.equal(url, d.link);
  assert.deepEqual(readOrderToken(SECRET, new URL(url).hash.slice(1)), { clientId: A, account: "Joe's Diner", v: 1, business: "Henderson Supply", phone: SETUP.phone },
    "the same link the owner sent: same account, same version");
  assert.match(d.reply, /\nDale, Henderson Supply$/, "the sign-off stays last");
  const revoked = { ...SETUP, ordering: { ...SETUP.ordering, buyers: { "Joe's Diner": { v: 1, since: "2026-11-02T15:00:00.000Z", revoked: "2026-11-20T15:00:00.000Z" } } } };
  assert.equal((await rig({ env, setup: revoked }).owner({ textOrder: { do: "read", text: MSG } })).body.draft.link, null, "revoked");
  const { ordering: _off, ...off } = SETUP;
  assert.equal((await rig({ env, setup: off }).owner({ textOrder: { do: "read", text: MSG } })).body.draft.link, null, "page off");
  assert.equal(liveLink({ setup: SETUP, env: ENV, clientId: A, account: "Joe's Diner" }), null, "no secret, no link");
  assert.equal(liveLink({ setup: SETUP, env, clientId: A, account: "Acme Foods" }), null, "an account never sent one");
});

test("a question open in the draft: nothing goes in today's orders until the owner picks one or says Neither", async () => {
  const d = (await rig().owner({ textOrder: { do: "read", text: MSG } })).body.draft;
  const ask = [{ said: "chicken", qty: 2, options: [{ item: "A", name: "Chicken breast", cents: 1 }, { item: "B", name: "Chicken thighs", cents: 1 }] }];
  const open = draftCard({ ...d, ask }, ["Joe's Diner"]);
  assert.match(open, /data-paste-place disabled>Add to today's orders/);
  assert.match(open, /data-paste-skip="0">Neither</);
  assert.doesNotMatch(draftCard(d, ["Joe's Diner"]), /data-paste-place disabled/);
});

test("Home's finished example: their biggest account's message typed up at that account's own prices, and never an order", () => {
  const x = exampleDraft({ rows: ROWS, setup: SETUP, owner: { name: "Dale Henderson" }, now: NOW });
  assert.match(x.text, new RegExp(`^Hi, this is ${x.account}\\. Can I get `));
  for (const l of x.lines) assert.equal(l.cents, usualsOf(ROWS, x.account).find((u) => u.name === l.name).cents, l.name);
  assert.match(x.reply, /^Got it, thanks: .+ It comes \w+day \d+ \w+\.\nDale, Henderson Supply$/);
  const html = pastePanel({ example: x.text, shown: x, accounts: [] });
  assert.ok(html.includes("AN EXAMPLE, MADE FROM YOUR OWN ITEMS"));
  const card = html.slice(html.indexOf("data-paste-example"), html.indexOf("data-paste-draft"));
  assert.doesNotMatch(card, /data-paste-place|<button/, "nothing in the example places an order");
  assert.equal(exampleDraft({ rows: [] }), null);
});
