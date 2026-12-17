// The ordering page's settings and the buyers' links (task 11c, docs/history/SPEC.md section 11), as lib/owner_ordering.js
// keeps them: no link until it is on, a link shared and revoked, out of stock in one tap, and the orders as a file an
// accounting system imports. Since the three rooms of 2026-12-12 the owner app offers none of it (Hagen: "That's not
// what they're paying for. If they want to build that, they can."): its route refuses it and no room draws it. The
// buyer's page itself (lib/order_route.js) is unchanged. Every business, buyer and figure here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importInvoices } from "./importer.js";
import { memoryStore } from "./agent_store.js";
import { handleOwner } from "./owner_route.js";
import { handleOrder } from "./order_route.js";
import { readOrderToken } from "./order_link.js";
import { daysSaid, orderingAnswer, ordersCsv, orderingView, pagePreview, readOrderingSettings, topAccounts } from "./owner_ordering.js";
import { ownerView } from "./owner.js";
import { ownerPage } from "./owner_page.js";
import { usualsOf } from "./ordering.js";
import { fakeDb } from "./checkout_fakes.mjs";

const fx = (p) => readFileSync(new URL(`../scripts/fixtures/henderson/${p}`, import.meta.url), "utf8");
const ROWS = importInvoices(fx("MADE-UP-henderson-invoice-lines.csv")).rows;
const FIXTURE = JSON.parse(fx("MADE-UP-henderson-setup.json"));
// Henderson Supply before ordering was turned on: no settings, no phone, no ordering root
const { ordering: _o, phone: _p, ...BEFORE } = FIXTURE;
const OFF = { ...BEFORE, connections: BEFORE.connections.filter((c) => c.kind !== "ordering_page") };
const A = "11111111-1111-4111-8111-111111111111";
const SECRET = "test-order-secret-not-a-real-one";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", ORDER_LINK_SECRET: SECRET };
const NOW = new Date("2026-11-30T12:00:00Z");
const JOE = "Joe's Diner";

function rig(setup = OFF) {
  const store = memoryStore({ clients: { [A]: { setup, invoices: { name: "invoices.csv", rows: ROWS, at: "2026-11-30T08:00:00Z" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }], client_users: [{ user_id: "ua", client_id: A }] },
    { sessions: { "tok-a": { id: "ua" } } });
  const deps = { env: ENV, db, makeStore: () => store, now: () => NOW };
  const owner = async (method, body, query = "") => {
    const res = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method, headers: { authorization: "Bearer tok-a", ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined }), deps);
    return { status: res.status, res, body: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  // the ordering settings as lib/owner_ordering.js keeps them, on the business's own files
  const ordering = async (body) => {
    const inputs = await store.inputs(A);
    return orderingAnswer({ store, clientId: A, body, setup: { ...inputs.setup, business: inputs.setup.business ?? "Henderson Supply" }, inputs, env: ENV, now: NOW });
  };
  const panel = async () => { const inputs = await store.inputs(A); return orderingView({ setup: inputs.setup, inputs, now: NOW }); };
  const buyer = async (t, body) => {
    const res = await handleOrder(new Request("https://www.hubricon.com/api/order", { method: "POST", body: JSON.stringify({ t, ...body }) }),
      { env: ENV, makeStore: () => store, now: () => NOW, report: async () => {} });
    return { status: res.status, body: await res.json() };
  };
  return { store, owner, ordering, panel, buyer };
}
const turnOn = { do: "on", days: [1, 4], cutoff: "14:00", phone: "214-555-0100", hidden: ["SAL04"] };

test("the owner app offers no ordering page since 2026-12-12: its route refuses it, and no room draws it", async () => {
  const { owner, store } = rig();
  for (const body of [{ ordering: turnOn }, { ordering: { do: "link", account: JOE } }, { textOrder: { do: "read", text: "4 fryer oil" } }]) {
    const r = await owner("POST", body);
    assert.deepEqual([r.status, r.body.say], [400, "Not here."], JSON.stringify(body));
  }
  assert.equal((await store.inputs(A)).setup.ordering, undefined, "nothing was turned on");
  const csv = await owner("GET", null, "?orders=csv");
  assert.ok(!/^text\/csv/.test(csv.res.headers.get("content-type") ?? ""), "no orders file from the app");
  const { view } = (await owner("GET")).body;
  assert.ok(!("ordering" in view.wiring) && !("paste" in view));
  for (const room of ["home", "yours", "wiring"]) {
    const html = ownerPage(view, { room, width: 1120 });
    for (const gone of ["ordering page", "ORDERING PAGE", "data-ordering", "data-order-", "Repeat last order", "postal address", "data-paste"]) assert.ok(!html.includes(gone), `${room}: ${gone}`);
  }
});

test("off: no link can be made until it is on", async () => {
  const { ordering, panel } = rig();
  const o = await panel();
  assert.equal(o.on, false);
  assert.equal(o.said, "No buyer link exists until you turn it on.");
  const link = await ordering({ do: "link", account: JOE });
  assert.deepEqual([link.status, link.body.say], [409, "Turn your ordering page on first."]);
});

test("turning it on keeps the days, the cut-off, the phone and the hidden items, and keeps the ordering_page connection", async () => {
  const { ordering, store, panel } = rig();
  for (const [bad, say] of [[{ ...turnOn, days: [] }, "Pick at least one delivery day."], [{ ...turnOn, cutoff: "2pm" }, "Give the cut-off as a time, like 14:00."],
    [{ ...turnOn, phone: "555" }, "Give the phone number your buyers call, with its area code."]]) {
    assert.deepEqual([(await ordering(bad)).status, (await ordering(bad)).body.say], [422, say]);
  }
  const on = await ordering(turnOn);
  assert.equal(on.status, 200);
  assert.equal(on.body.said, "Your ordering page is on. Share each buyer's link from here.");
  const inputs = await store.inputs(A);
  const setup = inputs.setup;
  assert.deepEqual({ ...setup.ordering, buyers: undefined }, { since: "2026-11-30", days: [1, 4], cutoff: "14:00", hidden: ["SAL04"], out: [], buyers: undefined });
  assert.equal(setup.phone, "214-555-0100");
  assert.ok(setup.connections.some((c) => c.kind === "ordering_page"), "the connection is kept");
  assert.ok(!ownerView({ inputs, owner: { name: "Dale" }, now: NOW }).tree.roots.some((r) => r.key === "ordering_page"), "the owner app draws no ordering root since 2026-12-12");
  const o = await panel();
  assert.equal(o.said, "Delivering Mon and Thu. Orders in by 2:00 PM go on the next delivery day from tomorrow.");
  assert.equal(daysSaid([1, 2, 3, 4, 5]), "Mon to Fri");
  assert.equal(daysSaid([1, 3, 5]), "Mon, Wed and Fri");
  // a hidden item is not on a buyer's page
  assert.deepEqual(readOrderingSettings({ ...turnOn, hidden: ["SAL04", "NOT-AN-ITEM"] }, o.products).settings.hidden, ["SAL04"]);
});

test("a buyer's link: the same each time, revoked, then a new one", async () => {
  const { ordering, buyer, panel } = rig();
  await ordering(turnOn);
  const first = await ordering({ do: "link", account: JOE });
  assert.equal(first.status, 200);
  const { url, text } = first.body.link;
  assert.match(url, /^https:\/\/www\.hubricon\.com\/order#/);
  assert.equal(text, `Hi, it's Henderson Supply. You can order from us here any time, in two taps: ${url}`);
  const t = url.split("#")[1];
  assert.deepEqual(readOrderToken(SECRET, t), { clientId: A, account: JOE, v: 1, business: "Henderson Supply", phone: "214-555-0100" });
  assert.equal((await ordering({ do: "link", account: JOE })).body.link.url, url, "asking again gives the same link");
  // the buyer's page opens, without the hidden item
  const view = (await buyer(t, { do: "view" })).body.view;
  assert.equal(view.account, JOE);
  assert.ok(!view.usuals.some((u) => u.item === "SAL04"));
  // revoked: the old link opens nothing; a new one does
  const gone = await ordering({ do: "revoke", account: JOE });
  assert.equal(gone.body.said, "Joe's Diner's link no longer opens. Share a new one when you're ready.");
  assert.equal((await buyer(t, { do: "view" })).status, 410);
  const second = (await ordering({ do: "link", account: JOE })).body.link.url;
  assert.notEqual(second, url);
  assert.equal(readOrderToken(SECRET, second.split("#")[1]).v, 2);
  assert.equal((await buyer(second.split("#")[1], { do: "view" })).status, 200);
  assert.equal((await ordering({ do: "link", account: "Nobody's Café" })).status, 404);
  const o = await panel();
  assert.equal(o.buyers.find((b) => b.account === JOE).live, true);
  assert.equal(o.buyers.find((b) => b.account === "Acme Foods").live, false);
});

test("out of stock in one tap: it stops showing on every buyer's page, and comes back", async () => {
  const { ordering, buyer, panel } = rig();
  await ordering(turnOn);
  const t = (await ordering({ do: "link", account: JOE })).body.link.url.split("#")[1];
  const out = await ordering({ do: "out", item: "EGG15", out: true });
  assert.equal(out.body.said, "Eggs, 15 dozen is marked out of stock and stops showing.");
  assert.equal((await panel()).products.find((p) => p.item === "EGG15").out, true);
  const view = (await buyer(t, { do: "view" })).body.view;
  assert.ok(!view.usuals.some((u) => u.item === "EGG15") && !view.last.lines.some((l) => l.item === "EGG15"));
  await ordering({ do: "out", item: "EGG15", out: false });
  assert.ok((await buyer(t, { do: "view" })).body.view.usuals.some((u) => u.item === "EGG15"));
});

test("the orders export as invoice lines an accounting system imports, and read back as the same orders", async () => {
  const { ordering, buyer, store } = rig();
  await ordering(turnOn);
  const t = (await ordering({ do: "link", account: JOE })).body.link.url.split("#")[1];
  const placed = await buyer(t, { do: "place", lines: [{ item: "EGG15", qty: 2 }, { item: "BEN10", qty: 1 }], note: "=HYPERLINK(\"x\") back door" });
  assert.equal(placed.status, 200);
  const csv = ordersCsv((await store.inputs(A)).rows);
  assert.equal(csv.split("\r\n")[0], "Invoice No,Invoice Date,Customer,Product Code,Product,Qty,Unit Price,Line Amount,Delivery Date,Note");
  assert.match(csv, /,"'=HYPERLINK\(""x""\) back door"\r\n/, "a buyer's note never runs as a formula");
  // our own importer reads it back as the same lines, as any invoicing software's import would
  const back = importInvoices(csv).rows;
  assert.deepEqual(back.map((r) => [r.invoice, r.who, r.code, r.qty, r.cents]),
    placed.body.done.lines.map((l) => [`ORDER-${placed.body.done.number}`, JOE, l.item, l.qty, l.qty * l.cents]));
  assert.equal(ordersCsv([]).trim().split("\r\n").length, 1, "no orders, just the header");
  assert.equal(orderingView({ setup: {}, inputs: null }).on, false);
});

test("before it is on: the page the biggest customer would open, at their own prices", async () => {
  const top = topAccounts(ROWS);
  assert.ok(top.length === 5 && top.every((t, i) => i === 0 || top[i - 1].orders >= t.orders), "most orders first");
  const { panel } = rig();
  const p = (await panel()).preview;
  assert.equal(p.account, top[0].account);
  assert.deepEqual(p.usuals.map((u) => [u.item, u.cents]), usualsOf(ROWS, p.account, { asOf: "2026-11-30" }).map((u) => [u.item, u.cents]),
    "their own usuals at their own last prices, as the buyer page shows them");
  assert.ok(p.last && p.delivery.words, "their last order and the next delivery day");
  assert.deepEqual(pagePreview({ setup: OFF, inputs: { rows: [] }, now: NOW }), null, "no invoices, no page to show");
});
