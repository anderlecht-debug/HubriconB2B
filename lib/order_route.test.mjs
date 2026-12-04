// The buyer ordering page end to end (task 11b, docs/build/SPEC.md section 11): Joe's Diner reorders in two taps
// from Henderson Supply, the order reaches the store, the tree, the feed and the distributor's email, and with
// the database off the buyer sees the phone number. Every business, buyer, address and figure here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { importInvoices } from "./importer.js";
import { memoryStore } from "./agent_store.js";
import { handleOrder, LIMITS } from "./order_route.js";
import { deliverOrders, orderEmail } from "./order_mail.js";
import { orderToken } from "./order_link.js";
import { SlidingWindow } from "./ratelimit.js";
import { callScreen, doneScreen, orderScreen, reviewScreen } from "./order_page.js";
import { ordersOf } from "./firstrun.js";
import { treeFrom } from "./tree_data.js";
import { ownerView } from "./owner.js";
import { UNUSUAL_TIMES } from "./ordering.js";

const fx = (p) => readFileSync(new URL(`../scripts/fixtures/henderson/${p}`, import.meta.url), "utf8");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ROWS = importInvoices(fx("MADE-UP-henderson-invoice-lines.csv")).rows;
const JOE = "Joe's Diner", ACME = "Acme Foods";
const SECRET = "test-order-secret-not-a-real-one";
const ENV = { ORDER_LINK_SECRET: SECRET, RESEND_API_KEY: "re_test", TEST_MODE: "off" };
const NOW = new Date("2026-11-30T12:00:00Z");   // Monday, 6 a.m. in Dallas
const SETUP = { ...JSON.parse(fx("MADE-UP-henderson-setup.json")), phone: "214-555-0100",
  ordering: { since: "2026-11-02", days: [1, 4], cutoff: "14:00", hidden: [], out: [], buyers: { [JOE]: { v: 1 }, [ACME]: { v: 1 } } } };
const link = (account, v = 1) => orderToken(SECRET, { clientId: "hs", account, v, business: "Henderson Supply", phone: "214-555-0100" });

function rig({ setup = SETUP, now = NOW, store = null } = {}) {
  const s = store ?? memoryStore({ clients: { hs: { setup, invoices: { name: "MADE-UP-henderson-invoice-lines.csv", rows: ROWS, at: "2026-11-30T08:00:00Z" },
    contact: { email: "owner@henderson.example", business: "Henderson Supply" } } } });
  const reported = [];
  const limiter = { ip: new SlidingWindow(LIMITS.perIp), link: new SlidingWindow(LIMITS.perLink) };
  let clock = now;
  const deps = { env: ENV, makeStore: () => s, report: async (e) => { reported.push(e); }, limiter, now: () => clock };
  const post = async (body, ip = "203.0.113.7") => {
    const res = await handleOrder(new Request("https://www.hubricon.com/api/order", { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(body) }), deps);
    return { status: res.status, body: await res.json() };
  };
  return { store: s, reported, post, deps, at: (d) => { clock = d; } };
}

test("the page: one account's last order, usuals and prices, the one suggestion, the delivery day", async () => {
  const { post } = rig();
  const { status, body: { view } } = await post({ t: link(JOE), do: "view" });
  assert.equal(status, 200);
  assert.equal(view.business, "Henderson Supply");
  assert.equal(view.account, JOE);
  assert.equal(view.last.when, "2026-11-30");
  assert.equal(view.delivery.words, "Thursday 3 December");
  assert.equal(view.suggestion.says, "Places like yours also order fryer oil.");
  // every item and price is Joe's own: nothing Joe's never bought but the one suggestion, each at Joe's last price
  const joes = new Set(ROWS.filter((r) => r.who === JOE).map((r) => r.code));
  for (const u of view.usuals) {
    assert.ok(joes.has(u.item), `${u.name} is one of Joe's`);
    const last = ROWS.filter((r) => r.who === JOE && r.code === u.item).sort((a, b) => (a.when < b.when ? 1 : -1))[0];
    assert.equal(u.cents, last.unitCents);
  }
  const acme = (await post({ t: link(ACME), do: "view" })).body.view;
  assert.equal(acme.account, ACME);
  assert.notDeepEqual(acme.usuals.map((u) => u.item).sort(), view.usuals.map((u) => u.item).sort(), "another buyer's link shows another buyer's items");
  assert.ok(!JSON.stringify(view).includes(ACME), "Joe's page never names another buyer");
});

test("two taps: Repeat last order, Confirm. The order reaches the store, the tree, the feed, the Forest and the distributor's email", async () => {
  const { store, reported, post } = rig();
  const { view } = (await post({ t: link(JOE), do: "view" })).body;
  const branch = ordersOf(ROWS).get(JOE).length;
  // the first tap fills the order from the last one; the second sends it
  const { status, body } = await post({ t: link(JOE), do: "place", lines: view.last.lines.map(({ item, qty }) => ({ item, qty })) });
  assert.equal(status, 200);
  assert.equal(body.done.number, 1001);
  assert.equal(body.done.delivery.words, "Thursday 3 December");
  assert.equal(body.done.total, view.last.total);
  // the store
  const [order] = await store.orders("hs");
  assert.deepEqual([order.account, order.number, order.delivery, order.total], [JOE, 1001, "2026-12-03", view.last.total]);
  // a leaf on Joe's branch: one more order, read like any other
  const inputs = await store.inputs("hs");
  assert.equal(ordersOf(inputs.rows).get(JOE).length, branch + 1);
  const tree = treeFrom({ rows: inputs.rows, setup: inputs.setup, asOf: "2026-11-30" });
  assert.ok(tree.accounts.find((a) => a.name === JOE));
  // the feed
  const home = ownerView({ inputs, owner: { business: "Henderson Supply" }, now: NOW });
  const row = home.calls.feed.days.flatMap((d) => d.rows).find((r) => r.state === "order");
  assert.equal(row.badge, "ORDER");
  assert.equal(row.stateWords, "ORDER 1001");
  assert.equal(row.parts.map((p) => p.t ?? p.money).join(""), `Joe's Diner ordered on your ordering page: $${Math.round(view.last.total / 100).toLocaleString("en-US")}, for Thursday 3 December.`);
  // the Forest counts it
  assert.deepEqual(reported.map((e) => [e.kind, e.payload.number]), [["order_placed", 1001]]);
  // the distributor's email: queued as the order went, sent by the delivery pass
  const sent = [];
  const fetchFn = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: "em_1" }), { status: 200 }); };
  assert.deepEqual(await deliverOrders({ store, env: ENV, fetchFn, now: NOW }), { emailed: 1, waiting: 0 });
  assert.deepEqual(sent[0].to, ["owner@henderson.example"]);
  assert.match(sent[0].subject, /^New order from Joe's Diner: \$[\d,]+\.\d\d, delivery Thursday 3 December$/);
  assert.match(sent[0].text, /Order number 1001/);
  assert.deepEqual(await deliverOrders({ store, env: ENV, fetchFn, now: NOW }), { emailed: 0, waiting: 0 }, "never sent twice");
});

test("an email that can't go waits for the catch-up, and goes to Hagen while TEST_MODE is on", async () => {
  const { store, post } = rig();
  const { view } = (await post({ t: link(JOE), do: "view" })).body;
  await post({ t: link(JOE), do: "place", lines: view.last.lines.map(({ item, qty }) => ({ item, qty })) });
  const down = async () => new Response("{}", { status: 503 });
  assert.deepEqual(await deliverOrders({ store, env: ENV, fetchFn: down, now: NOW }), { emailed: 0, waiting: 1 });
  const sent = [];
  const ok = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); };
  await deliverOrders({ store, env: { ...ENV, TEST_MODE: "on", FOUNDER_EMAIL: "founder@example.com" }, fetchFn: ok, now: NOW });
  assert.deepEqual(sent[0].to, ["founder@example.com"]);
});

test("orders must not go wrong, through the route: an unusual quantity, a double, out of stock, the cut-off, prices", async () => {
  const { post, at } = rig({ setup: { ...SETUP, ordering: { ...SETUP.ordering, out: ["SAL04"] } } });
  const { view } = (await post({ t: link(JOE), do: "view" })).body;
  assert.ok(!view.usuals.some((u) => u.item === "SAL04") && !view.last.lines.some((l) => l.item === "SAL04"), "out of stock stops showing");
  const pot = view.usuals.find((u) => u.item === "POT50");
  // unusual
  const big = await post({ t: link(JOE), do: "place", lines: [{ item: "POT50", qty: pot.usual * UNUSUAL_TIMES }] });
  assert.equal(big.status, 409);
  assert.equal(big.body.asks[0].say, `You usually order ${pot.usual} of Russet potatoes, 50 lb. Did you mean ${pot.usual * UNUSUAL_TIMES}?`);
  const sure = await post({ t: link(JOE), do: "place", lines: [{ item: "POT50", qty: pot.usual * UNUSUAL_TIMES }], confirmed: ["unusual:POT50"] });
  assert.equal(sure.status, 200);
  // the same order again within the hour
  at(new Date(NOW.getTime() + 20 * 60000));
  const again = await post({ t: link(JOE), do: "place", lines: [{ item: "POT50", qty: pot.usual * UNUSUAL_TIMES }], confirmed: ["unusual:POT50"] });
  assert.equal(again.status, 409);
  assert.equal(again.body.asks[0].key, "double");
  // a sold-out item, an item that isn't Joe's, and a price sent by the page are all ignored
  const odd = await post({ t: link(JOE), do: "place", lines: [{ item: "SAL04", qty: 1 }, { item: "CHK40", qty: 1, cents: 1 }] });
  assert.deepEqual([odd.status, odd.body.say], [422, "Add something to your order first."]);
  const priced = await post({ t: link(JOE), do: "place", lines: [{ item: "EGG15", qty: 1, cents: 1 }] });
  assert.equal(priced.body.done.total, view.usuals.find((u) => u.item === "EGG15").cents);
  // Wednesday 3 p.m.: past Thursday's cut-off, so the page says Monday before sending
  at(new Date("2026-12-02T21:00:00Z"));
  const late = await post({ t: link(JOE), do: "place", lines: [{ item: "BEN10", qty: 2 }] });
  assert.equal(late.status, 409);
  assert.deepEqual(late.body.asks, [{ key: "late:2026-12-07", say: "Today's cut-off has passed, so this arrives Monday 7 December instead of Thursday 3 December." }]);
  const ok = await post({ t: link(JOE), do: "place", lines: [{ item: "BEN10", qty: 2 }], confirmed: ["late:2026-12-07"] });
  assert.equal(ok.body.done.delivery.words, "Monday 7 December");
});

test("whatever fails, the buyer sees the phone number, never an error, and the Forest hears of it", async () => {
  // the database switched off
  const broken = { ...memoryStore(), inputs: async () => { throw new Error("connect ECONNREFUSED"); } };
  const { post, reported } = rig({ store: broken });
  for (const doing of ["view", "place"]) {
    const { status, body } = await post({ t: link(JOE), do: doing, lines: [{ item: "EGG15", qty: 1 }] });
    assert.equal(status, 200);
    assert.deepEqual(body, { fallback: { business: "Henderson Supply", phone: "214-555-0100", say: "Call Henderson Supply to place this order." } });
  }
  assert.deepEqual(reported.map((e) => [e.kind, e.client_id, e.payload.account]), [["ordering_fallback", "hs", JOE], ["ordering_fallback", "hs", JOE]]);
  // no database configured at all
  const none = await handleOrder(new Request("https://www.hubricon.com/api/order", { method: "POST", body: JSON.stringify({ t: link(JOE), do: "view" }) }),
    { env: ENV, makeStore: null, report: async () => { throw new Error("no database"); } });
  assert.equal((await none.json()).fallback.phone, "214-555-0100");
  // a store that fails while writing the order
  const { post: p2 } = rig({ store: { ...memoryStore({ clients: { hs: { setup: SETUP, invoices: { rows: ROWS } } } }), putOrder: async () => { throw new Error("write failed"); } } });
  const w = await p2({ t: link(JOE), do: "place", lines: [{ item: "EGG15", qty: 1 }] });
  assert.ok(w.body.fallback, "a failed write is the fallback too");
  // the page itself draws it with the number to call
  const html = callScreen({ business: "Henderson Supply", phone: "214-555-0100" });
  assert.match(html, /Call Henderson Supply to place this order\./);
  assert.match(html, /href="tel:2145550100"/);
});

test("a link that is not one, revoked, replaced or before ordering is on opens nothing; the page is rate-limited", async () => {
  const { post } = rig({ setup: { ...SETUP, ordering: { ...SETUP.ordering, buyers: { [JOE]: { v: 2 }, [ACME]: { v: 1, revoked: true } } } } });
  assert.equal((await post({ t: link(JOE, 1), do: "view" })).status, 410, "an older link than the account's");
  assert.equal((await post({ t: link(ACME), do: "view" })).status, 410, "a revoked link");
  const gone = (await post({ t: link(ACME), do: "view" })).body.closed;
  assert.equal(gone.phone, "214-555-0100");
  assert.equal((await post({ t: "forged.link", do: "view" })).status, 404);
  assert.equal((await post({ t: orderToken("another-secret", { clientId: "hs", account: JOE }), do: "view" })).status, 404);
  const { post: off } = rig({ setup: { ...SETUP, ordering: { ...SETUP.ordering, since: null } } });
  assert.equal((await off({ t: link(JOE), do: "view" })).status, 410, "no link opens until the owner turns ordering on");
  // too many tries from one place
  const { post: many } = rig();
  let last;
  for (let i = 0; i <= LIMITS.perIp.limit; i++) last = await many({ t: "x", do: "view" }, "198.51.100.9");
  assert.equal(last.status, 429);
});

test("what the buyer sees: the reorder on the first screen, large tap targets, no menu and nothing to sign up for", async () => {
  const { post } = rig();
  const { view } = (await post({ t: link(JOE), do: "view" })).body;
  const html = orderScreen(view, { items: {} });
  // in order, top to bottom: the name, ORDER FOR, the repeat panel and its button, the suggestion, the usuals
  const at = (s) => { const i = html.indexOf(s); assert.ok(i >= 0, s); return i; };
  const order = [at('class="or-biz">Henderson Supply'), at("ORDER FOR JOE&#39;S DINER"), at("YOUR LAST ORDER · MON 30 NOV"), at("Repeat last order"),
    at("Places like yours also order fryer oil."), at("YOUR USUALS")];
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.equal((html.match(/data-step="1"/g) ?? []).length, view.usuals.length);
  assert.equal((html.match(/data-add=/g) ?? []).length, 1, "never more than one suggestion");
  assert.doesNotMatch(html, /<nav|<img|sign up|password|log ?in/i);
  assert.doesNotMatch(html, /or-bar/, "the bar shows once something is in the order");
  assert.match(orderScreen(view, { items: { EGG15: 2 } }), /class="or-bar"[^>]*><span>2 items · \$/);
  const css = read("assets/hubricon.css");
  assert.match(css, /\.or-pm \{ width: 44px; height: 44px;/);
  assert.match(css, /\.or-usual \{ min-height: 64px;/);
  assert.match(css, /\.or-go \{[^}]*min-height: 56px;/);
  // review, with what must be asked, and done
  const rv = reviewScreen(view, { items: { EGG15: 2 }, note: "" }, { asks: [{ key: "double", say: "You placed this same order at 6:02 AM. Send it again?" }] });
  assert.match(rv, /Leave at the back door/);
  assert.match(rv, /Send it again\?/);
  assert.match(rv, /data-yes>Yes, send it/);
  const done = doneScreen({ number: 1001, business: "Henderson Supply", phone: "214-555-0100", delivery: { words: "Thursday 3 December" } });
  for (const s of ["Order placed.", "Arrives Thursday 3 December.", "ORDER 1001", 'href="tel:2145550100"', "Hubricon"]) assert.ok(done.includes(s), s);
});

test("the page loads light, keeps the link out of requests, and handles every control it draws", () => {
  const html = read("order.html"), app = read("assets/order.js");
  assert.match(html, /<script type="module" src="\/assets\/order.js"><\/script>/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.doesNotMatch(html, /insights\/script\.js|gtag|pixel/i, "no analytics on a buyer's page");
  assert.match(app, /location\.hash/);
  assert.match(app, /JSON\.stringify\(\{ t: token, \.\.\.body \}\)/, "the link goes in the body, never the URL");
  for (const c of ["data-repeat", "data-step", "data-add", "data-more", "data-review", "data-back", "data-confirm", "data-yes", "data-note", "data-search"]) {
    assert.ok(app.includes(c.replace(/^data-/, "data-")) || app.includes(`dataset.${c.slice(5)}`), `assets/order.js handles ${c}`);
  }
  const bytes = ["order.html", "assets/order.js", "lib/order_page.js"].reduce((s, p) => s + statSync(new URL(`../${p}`, import.meta.url)).size, 0);
  assert.ok(bytes < 24000, `the page's own files stay small (${bytes} bytes)`);
});

test("the distributor's email says who ordered what, at what price, for when", () => {
  const m = orderEmail({ account: JOE, number: 1001, placed_at: "2026-11-30T12:02:00Z", delivery: "2026-12-03", note: "Leave at the back door", total: 9090,
    lines: [{ item: "EGG15", name: "Eggs, 15 dozen", qty: 2, cents: 4545 }] });
  assert.equal(m.subject, "New order from Joe's Diner: $90.90, delivery Thursday 3 December");
  assert.match(m.text, /^Joe's Diner ordered on your ordering page at Mon 6:02 AM\.\n\n2 × Eggs, 15 dozen at \$45\.45 = \$90\.90\n\nTotal \$90\.90\nDelivery Thursday 3 December\nNote: Leave at the back door\nOrder number 1001/);
  assert.match(m.html, /Joe&#39;s Diner|Joe's Diner/);
});
