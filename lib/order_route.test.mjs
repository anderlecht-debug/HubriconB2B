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
import { bookDays, bookSection, bookTimes, callScreen, doneScreen, orderScreen, packOf, reviewScreen } from "./order_page.js";
import { ordersOf } from "./firstrun.js";
import { treeFrom } from "./tree_data.js";
import { ownerView } from "./owner.js";
import { ownerPage } from "./owner_page.js";
import { bookingAnswer } from "./owner_audience.js";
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
  // in order, top to bottom: the name, Order for, the repeat panel and its button, the suggestion, the usuals
  const at = (s) => { const i = html.indexOf(s); assert.ok(i >= 0, s); return i; };
  const order = [at('class="or-biz">Henderson Supply'), at("Order for Joe&#39;s Diner"), at("Your last order · Mon 30 Nov"), at("Repeat last order"),
    at("Places like yours also order fryer oil."), at("Your usuals")];
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.equal((html.match(/data-step="1"/g) ?? []).length, view.usuals.length);
  assert.equal((html.match(/data-add=/g) ?? []).length, 1, "never more than one suggestion");
  assert.doesNotMatch(html, /<nav|<img|sign up|password|log ?in/i);
  assert.doesNotMatch(html, /or-bar/, "the bar shows once something is in the order");
  assert.match(orderScreen(view, { items: { EGG15: 2 } }), /class="or-bar"[^>]*><span>2 items · \$/);
  // a picture on every item (the founder, 2026-12-11): drawn in the page from the pack words in the item's own name, so
  // no photo is asked of anyone and none is fetched; one line of the last order, the suggestion and each usual carry one
  assert.equal((html.match(/class="or-pic"/g) ?? []).length, Math.min(view.last.lines.length, 5) + 1 + view.usuals.length);
  assert.deepEqual(["Salsa, 1 gal, 4 ct", "Russet potatoes, 50 lb", "Black beans, #10 can, 6 ct", "Eggs, 15 dozen", "Truck wash, 5 gal", "Plate, 3/16 x 24 x 48 in", "Hex nuts, 7/8 in, 100 ct", "Gear housings, 4 ct"].map(packOf),
    ["jug", "sack", "can", "eggs", "pail", "sheets", "part", "box"], "the pack in the name picks the picture; a box is what anything else ships in");
  // nothing to take away until something is in: one plus on each usual, then minus, the count and plus
  assert.doesNotMatch(html, /data-step="-1"/);
  assert.match(orderScreen(view, { items: { EGG15: 2 } }), /data-step="-1" data-item="EGG15"[^>]*>−<\/button><span class="or-n" aria-live="polite">2<\/span>/);
  const css = read("assets/order.css");
  assert.match(css, /\.or-pm \{ width: 44px; height: 44px;/);
  assert.match(css, /\.or-usual \{ min-height: 64px;/);
  assert.match(css, /\.or-go \{[^}]*min-height: 56px;/);
  // review, with what must be asked, and done
  const rv = reviewScreen(view, { items: { EGG15: 2 }, note: "" }, { asks: [{ key: "double", say: "You placed this same order at 6:02 AM. Send it again?" }] });
  assert.match(rv, /Leave at the back door/);
  assert.match(rv, /Send it again\?/);
  assert.match(rv, /data-yes>Yes, send it/);
  const done = doneScreen({ number: 1001, business: "Henderson Supply", phone: "214-555-0100", delivery: { words: "Thursday 3 December" } });
  for (const s of ["Order placed.", "Arrives Thursday 3 December.", "Order 1001", 'href="tel:2145550100"', "Hubricon"]) assert.ok(done.includes(s), s);
});

test("the page loads light, keeps the link out of requests, and handles every control it draws", () => {
  const html = read("order.html"), app = read("assets/order.js");
  assert.match(html, /<script type="module" src="\/assets\/order.js"><\/script>/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.doesNotMatch(html, /insights\/script\.js|gtag|pixel/i, "no analytics on a buyer's page");
  assert.match(app, /location\.hash/);
  assert.match(app, /JSON\.stringify\(\{ t: token, \.\.\.body \}\)/, "the link goes in the body, never the URL");
  for (const c of ["data-repeat", "data-step", "data-add", "data-more", "data-review", "data-back", "data-confirm", "data-yes", "data-note", "data-search",
    "data-book-open", "data-book-type", "data-book-day", "data-book-time", "data-book-note", "data-book-go"]) {
    assert.ok(app.includes(c.replace(/^data-/, "data-")) || app.includes(`dataset.${c.slice(5).replace(/-(\w)/g, (_, x) => x.toUpperCase())}`), `assets/order.js handles ${c}`);
  }
  const bytes = ["order.html", "assets/order.js", "lib/order_page.js"].reduce((s, p) => s + statSync(new URL(`../${p}`, import.meta.url)).size, 0);
  // 24,000 until 2026-12-11, when every item got its picture: thirteen line drawings and the rules that pick one, in
  // lib/order_page.js, so a client's page still fetches no image (a photo is drawn only where the view brings one: the
  // hero's sample, lib/hero_phone.js)
  assert.ok(bytes < 28000, `the page's own files stay small (${bytes} bytes)`);
  assert.match(html, /<link rel="stylesheet" href="\/assets\/hubricon\.css">\n<link rel="stylesheet" href="\/assets\/order\.css">/, "the house sheet, then the ordering page's own");
});

test("the distributor's email says who ordered what, at what price, for when", () => {
  const m = orderEmail({ account: JOE, number: 1001, placed_at: "2026-11-30T12:02:00Z", delivery: "2026-12-03", note: "Leave at the back door", total: 9090,
    lines: [{ item: "EGG15", name: "Eggs, 15 dozen", qty: 2, cents: 4545 }] });
  assert.equal(m.subject, "New order from Joe's Diner: $90.90, delivery Thursday 3 December");
  assert.match(m.text, /^Joe's Diner ordered on your ordering page at Mon 6:02 AM\.\n\n2 × Eggs, 15 dozen at \$45\.45 = \$90\.90\n\nTotal \$90\.90\nDelivery Thursday 3 December\nNote: Leave at the back door\nOrder number 1001/);
  assert.match(m.html, /Joe&#39;s Diner|Joe's Diner/);
});

// ---------------------------------------------------------------- booking from the link (task 15a) --
// Joe's Diner books a time with Henderson Supply from the same link it orders from. Acme Foods already has a
// delivery booked by the owner on Thursday at 7:00 AM, with a note only the owner should read.
const ACME_DELIVERY = { id: "bk_acme", date: "2026-12-03", time: "07:00", type: "Delivery", account: ACME, note: "Dock 2, ask for Ray", by: "owner", state: "booked",
  made_at: "2026-11-28T15:00:00Z", updated_at: "2026-11-28T15:00:00Z" };
const bookingRig = (opts = {}) => {
  const r = rig({ ...opts, store: opts.store ?? memoryStore({ clients: { hs: { setup: opts.setup ?? SETUP, bookings: [ACME_DELIVERY],
    invoices: { name: "MADE-UP-henderson-invoice-lines.csv", rows: ROWS, at: "2026-11-30T08:00:00Z" } } } }) });
  let n = 0;
  r.deps.id = () => `t${++n}`;
  return r;
};

test("the view carries the booking section: the owner's types, the open days and times, and only this account's own bookings", async () => {
  const { post } = bookingRig();
  const { view } = (await post({ t: link(JOE), do: "view" })).body;
  const { book } = view;
  assert.deepEqual(book.types.map((t) => t.type), ["Delivery", "Pickup"], "a setup that names no types offers deliveries and pickups");
  // Monday 6 a.m., before the cut-off: from tomorrow to two weeks out; deliveries on the delivery days (Mon, Thu), pickups Monday to Friday
  assert.deepEqual(book.types[0].days.map((d) => d.date), ["2026-12-03", "2026-12-07", "2026-12-10", "2026-12-14"]);
  assert.equal(book.types[0].days[0].words, "Thursday 3 December");
  assert.deepEqual(book.types[1].days.map((d) => d.date), ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14"]);
  assert.ok(book.types.every((t) => t.days.every((d) => d.date > "2026-11-30")), "never today or a day gone by");
  assert.deepEqual([book.times[0], book.times.at(-1), book.times.length], [{ time: "06:00", words: "6:00 AM" }, { time: "16:00", words: "4:00 PM" }, 21]);
  assert.deepEqual(book.taken, ["2026-12-03 07:00"], "a taken slot is closed, and says nothing of whose it is");
  assert.deepEqual(book.mine, []);
  assert.ok(!JSON.stringify(view).includes(ACME) && !JSON.stringify(view).includes("Dock 2"), "Joe's page never names another account or its booking");
  // after the cut-off, tomorrow is no longer offered
  const { post: late } = bookingRig({ now: new Date("2026-11-30T21:00:00Z") });
  assert.equal((await late({ t: link(JOE), do: "view" })).body.view.book.types[1].days[0].date, "2026-12-02");
});

test("a buyer books from their ordering link: by the buyer, for the link's own account whatever the body names", async () => {
  const { store, post } = bookingRig();
  const { status, body } = await post({ t: link(JOE), do: "book", type: "delivery", date: "2026-12-03", time: "08:00", note: "Back door, before nine please", account: ACME, client_id: "other" });
  assert.equal(status, 200);
  assert.deepEqual(body.booked, { id: "bk_t1", type: "Delivery", date: "2026-12-03", time: "08:00", words: "Thursday 3 December at 8:00 AM", note: "Back door, before nine please",
    business: "Henderson Supply", phone: "214-555-0100" });
  const saved = (await store.bookings("hs")).find((b) => b.id === "bk_t1");
  assert.deepEqual([saved.client_id, saved.account, saved.by, saved.state, saved.made_at], ["hs", JOE, "buyer", "booked", NOW.toISOString()]);
  assert.equal((await store.bookings("other")).length, 0, "a client named in the body is never read either");
  assert.deepEqual(store.logs.at(-1), { client_id: "hs", at: NOW.toISOString(), trigger: "buyer", what: "booking_added", detail: { booking: "bk_t1", account: JOE } });
  // the answer and the next view show what Joe booked, and close the slot
  assert.deepEqual(body.book.mine.map((m) => [m.type, m.words]), [["Delivery", "Thursday 3 December at 8:00 AM"]]);
  const again = (await post({ t: link(JOE), do: "view" })).body.view.book;
  assert.deepEqual(again.mine.map((m) => m.id), ["bk_t1"]);
  assert.ok(again.taken.includes("2026-12-03 08:00"));
  // Acme's page shows Acme's own delivery, not Joe's
  const acme = (await post({ t: link(ACME), do: "view" })).body.view.book;
  assert.deepEqual(acme.mine.map((m) => m.id), ["bk_acme"]);
  assert.ok(!JSON.stringify(acme).includes(JOE) && !JSON.stringify(acme).includes("Back door") && !JSON.stringify(acme).includes("Dock 2"), "never a note in the buyer's list");
});

test("a booking is refused on a day gone by, a day or time not offered, a slot already booked, and past four ahead", async () => {
  const { store, post } = bookingRig();
  const book = (b) => post({ t: link(JOE), do: "book", ...b });
  const refused = async (b, status, say) => { const r = await book(b); assert.deepEqual([r.status, r.body.say], [status, say], JSON.stringify(b)); assert.ok(r.body.book, "the fresh slots come back"); };
  await refused({ type: "Pickup", date: "2026-11-27", time: "09:00" }, 422, "Pick a day from today on.");
  await refused({ type: "Pickup", date: "2026-11-30", time: "09:00" }, 422, "Pick one of the days shown.");
  await refused({ type: "Delivery", date: "2026-12-01", time: "09:00" }, 422, "Pick one of the days shown.");
  await refused({ type: "Pickup", date: "2026-12-16", time: "09:00" }, 422, "Pick one of the days shown.");
  await refused({ type: "Pickup", date: "2026-12-01", time: "09:15" }, 422, "Pick one of the times shown.");
  await refused({ type: "Pickup", date: "2026-12-01", time: "05:30" }, 422, "Pick one of the times shown.");
  await refused({ type: "Tasting", date: "2026-12-01", time: "09:00" }, 422, "Pick one of your booking types.");
  // the owner's delivery for Acme holds Thursday at 7:00 AM, for every type
  await refused({ type: "Pickup", date: "2026-12-03", time: "07:00" }, 409, "That time was just booked. Pick another.");
  assert.equal((await store.bookings("hs")).length, 1, "nothing written");
  // a cancelled booking frees its slot
  await store.putBooking({ ...ACME_DELIVERY, state: "cancelled" });
  assert.equal((await book({ type: "Pickup", date: "2026-12-03", time: "07:00" })).status, 200);
  for (const date of ["2026-12-04", "2026-12-07", "2026-12-08"]) assert.equal((await book({ type: "Pickup", date, time: "10:00" })).status, 200);
  await refused({ type: "Pickup", date: "2026-12-09", time: "10:00" }, 409, "You have 4 bookings coming up. To add another, call Henderson Supply.");
  const { body: { view } } = await post({ t: link(JOE), do: "view" });
  assert.equal(view.book.full, true);
  assert.match(orderScreen(view, { items: {} }), /To book more, call Henderson Supply at <a href="tel:2145550100">/);
});

test("with the store failing, a booking is the phone-number fallback, and the order page goes on without the booking section", async () => {
  const base = memoryStore({ clients: { hs: { setup: SETUP, invoices: { rows: ROWS } } } });
  const { post, reported } = rig({ store: { ...base, bookings: async () => { throw new Error("relation owner_bookings does not exist"); } } });
  const view = await post({ t: link(JOE), do: "view" });
  assert.equal(view.status, 200);
  assert.ok(view.body.view.usuals.length && !("book" in view.body.view), "ordering never waits on the bookings");
  const b = await post({ t: link(JOE), do: "book", type: "Pickup", date: "2026-12-01", time: "09:00" });
  assert.deepEqual([b.status, b.body], [200, { fallback: { business: "Henderson Supply", phone: "214-555-0100", say: "Call Henderson Supply to book this." } }]);
  assert.deepEqual(reported.map((e) => e.kind), ["ordering_fallback"]);
  // a write that fails is the fallback too
  const { post: p2 } = rig({ store: { ...memoryStore({ clients: { hs: { setup: SETUP, invoices: { rows: ROWS } } } }), putBooking: async () => { throw new Error("write failed"); } } });
  assert.ok((await p2({ t: link(JOE), do: "book", type: "Pickup", date: "2026-12-01", time: "09:00" })).body.fallback);
  // a revoked link books nothing
  const { post: p3, store: s3 } = bookingRig({ setup: { ...SETUP, ordering: { ...SETUP.ordering, buyers: { [JOE]: { v: 1, revoked: true } } } } });
  assert.equal((await p3({ t: link(JOE), do: "book", type: "Pickup", date: "2026-12-01", time: "09:00" })).status, 410);
  assert.equal((await s3.bookings("hs")).length, 1);
});

test("the owner sees the buyer's booking on The Audience's path and in the feed, marked as the buyer's, and moves or cancels it", async () => {
  const { store, post } = bookingRig();
  await post({ t: link(JOE), do: "book", type: "Delivery", date: "2026-12-03", time: "08:00", note: "Back door, before nine please" });
  const look = async (now = NOW) => ownerView({ inputs: await store.inputs("hs"), bookings: await store.bookings("hs"), owner: { business: "Henderson Supply" }, now });
  const home = await look();
  const stone = home.audience.stones.find((s) => s.id === "bk_t1");
  assert.deepEqual([stone.tag, stone.by, stone.note, stone.when], ["DELIVERY · JOE'S DINER", "buyer", "Back door, before nine please", "8:00 AM"]);
  assert.deepEqual(home.audience.days.find((d) => d.date === "2026-12-03").items.map((s) => s.id), ["bk_acme", "bk_t1"], "on the day list like any other");
  const page = ownerPage(home, { room: "audience", width: 1120 });
  const card = page.slice(page.indexOf('data-booking-card="bk_t1"'), page.indexOf("</div>", page.indexOf('data-booking-card="bk_t1"') + 400) + 6);
  assert.match(card, /Booked by the buyer, Joe&#39;s Diner, from their ordering link\./);
  assert.match(card, /Their note: Back door, before nine please/);
  assert.match(page, /data-booking="bk_t1"/, "a stone on the path");
  // the feed, as an order shows there
  const row = home.calls.feed.days.flatMap((d) => d.rows).find((r) => r.id === "bk_t1");
  assert.deepEqual([row.badge, row.stateWords, row.parts[0].t], ["BOOKING", "BOOKED", "Joe's Diner booked a delivery from their ordering link, for Thursday 3 December at 8:00 AM."]);
  assert.match(ownerPage(home, { room: "calls", width: 1120 }), /BOOKING · NOV 30 · BOOKED[\s\S]*Their note: Back door, before nine please/);
  // the owner moves it and cancels it, as their own
  const moved = await bookingAnswer({ store, clientId: "hs", setup: SETUP, now: NOW, body: { do: "move", id: "bk_t1", date: "2026-12-07", time: "09:30" } });
  assert.equal(moved.said, "Moved: delivery for Joe's Diner, now Mon, Dec 7 at 9:30 AM. Let Joe's Diner know.");
  assert.equal((await look()).calls.feed.days.flatMap((d) => d.rows).find((r) => r.id === "bk_t1").parts[0].t, "Joe's Diner booked a delivery from their ordering link, for Monday 7 December at 9:30 AM.");
  assert.deepEqual((await post({ t: link(JOE), do: "view" })).body.view.book.mine.map((m) => m.words), ["Monday 7 December at 9:30 AM"], "the buyer sees it moved");
  await bookingAnswer({ store, clientId: "hs", setup: SETUP, now: NOW, body: { do: "cancel", id: "bk_t1" } });
  const after = await look();
  assert.ok(!after.audience.stones.some((s) => s.id === "bk_t1"), "off the path");
  assert.deepEqual(after.calls.feed.days.flatMap((d) => d.rows).find((r) => r.id === "bk_t1").stateWords, "CANCELLED");
});

test("the booking section: quiet, under the usuals, large tap targets, and Booked. with the phone for changes", async () => {
  const { post } = bookingRig();
  const { view } = (await post({ t: link(JOE), do: "view" })).body;
  const html = orderScreen(view, { items: {} });
  const at = (s) => { const i = html.indexOf(s); assert.ok(i >= 0, s); return i; };
  assert.ok(at("Repeat last order") < at("Your usuals") && at("Your usuals") < at(">Bookings<"), "below the ordering flow, never above it");
  assert.match(html, /data-book-open>Book a time</);
  assert.doesNotMatch(html, /data-book-day/, "the form waits for a tap");
  // opened, Delivery picked, Thursday picked: Thursday's 7:00 AM is not offered
  const open = bookSection(view, { open: true, type: "Delivery", date: "2026-12-03", time: "" });
  assert.match(open, /data-book-type="Delivery" aria-pressed="true"/);
  assert.match(open, /<option value="2026-12-03" selected>Thursday 3 December<\/option>/);
  assert.doesNotMatch(open, /<option value="2026-12-01"/, "no delivery on a Tuesday");
  assert.doesNotMatch(open, /<option value="07:00"/);
  assert.match(open, /<option value="07:30">7:30 AM<\/option>/);
  assert.match(open, /data-book-go disabled>Book it/, "a day and a time first");
  assert.match(bookSection(view, { open: true, type: "Delivery", date: "2026-12-03", time: "07:30" }), /data-book-go>Book it/);
  assert.equal(bookTimes(view.book, "2026-12-03").length, 20);
  assert.deepEqual(bookDays(view.book, "Pickup").length, 10);
  const done = bookSection({ ...view, book: { ...view.book, mine: [{ id: "bk_t1", type: "Delivery", date: "2026-12-03", time: "08:00", words: "Thursday 3 December at 8:00 AM" }] } },
    { done: { id: "bk_t1", type: "Delivery", words: "Thursday 3 December at 8:00 AM" } });
  for (const s of ["Booked.", "Delivery, Thursday 3 December at 8:00 AM.", 'To change it, call Henderson Supply at <a href="tel:2145550100">214-555-0100</a>', ]) assert.ok(done.includes(s), s);
  assert.doesNotMatch(done, /coming up/i, "the one just booked is not listed twice");
  const css = read("assets/order.css");
  assert.match(css, /\.or-bk-open, \.or-bk-go \{ min-height: 48px;/);
  assert.match(css, /\.or-bk-type \{ min-height: 44px;/);
  assert.match(css, /\.or-bk-field select \{ min-height: 48px;/);
  const block = css.slice(css.indexOf(".or-book {"), css.indexOf(".or-bk-h {") + 200);
  assert.doesNotMatch(block, /red|green|#[0-9a-f]{3,6}\b|--blue|--leak/i, "ink and paper only: no red, no green, and no blue, which is for money");
});
