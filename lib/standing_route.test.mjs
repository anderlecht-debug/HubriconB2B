// Standing orders, and the emails to both sides, end to end (task 15b, docs/history/SPEC.md section 11): Joe's
// Diner turns an order into a standing one from Henderson Supply's ordering page, the hourly catch-up places
// each run before the cut-off, the buyer gets a confirmation with the invoice when they left an email, and the
// distributor hears of every change. Fixed dates, never the real clock. Every business, buyer, address and
// figure here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importInvoices } from "./importer.js";
import { memoryStore } from "./agent_store.js";
import { handleOrder, LIMITS, maskEmail } from "./order_route.js";
import { deliverOrders } from "./order_mail.js";
import { offToken, offUrl, orderToken } from "./order_link.js";
import { placeStanding } from "./order_place.js";
import { invoiceOf } from "./buyer_mail.js";
import { SlidingWindow } from "./ratelimit.js";
import { doneScreen, orderScreen } from "./order_page.js";
import { ownerView } from "./owner.js";
import { ownerPage } from "./owner_page.js";
import { orderingAnswer, orderingView } from "./owner_ordering.js";

const fx = (p) => readFileSync(new URL(`../scripts/fixtures/henderson/${p}`, import.meta.url), "utf8");
const ROWS = importInvoices(fx("MADE-UP-henderson-invoice-lines.csv")).rows;
const JOE = "Joe's Diner", ACME = "Acme Foods";
const SECRET = "test-order-secret-not-a-real-one";
const ENV = { ORDER_LINK_SECRET: SECRET, RESEND_API_KEY: "re_test", TEST_MODE: "off" };
const NOW = new Date("2026-11-30T12:00:00Z");   // Monday, 6 a.m. in Dallas; delivery Mon and Thu, cut-off 2:00 PM
const POSTAL = "1200 Commerce St, Dallas, TX 75202";
const OWNER = "owner@henderson.example", BUYER = "joe@joesdiner.example";
const SETUP = { ...JSON.parse(fx("MADE-UP-henderson-setup.json")), phone: "214-555-0100", postal_address: POSTAL,
  ordering: { since: "2026-11-02", days: [1, 4], cutoff: "14:00", hidden: [], out: [], buyers: { [JOE]: { v: 1 }, [ACME]: { v: 1 } } } };
const link = (account) => orderToken(SECRET, { clientId: "hs", account, v: 1, business: "Henderson Supply", phone: "214-555-0100" });
const T = (iso) => new Date(iso);

function rig({ setup = SETUP, wrap = (s) => s } = {}) {
  const store = memoryStore({ clients: { hs: { setup, invoices: { name: "MADE-UP-henderson-invoice-lines.csv", rows: ROWS, at: "2026-11-30T08:00:00Z" },
    contact: { email: OWNER, business: "Henderson Supply" } } } });
  const reported = [];
  let clock = NOW, n = 0;
  const deps = { env: ENV, makeStore: () => wrap(store), report: async (e) => { reported.push(e); }, now: () => clock, id: () => `t${++n}`,
    limiter: { ip: new SlidingWindow(LIMITS.perIp), link: new SlidingWindow(LIMITS.perLink) } };
  const post = async (account, body) => {
    const res = await handleOrder(new Request("https://www.hubricon.com/api/order", { method: "POST", body: JSON.stringify({ t: link(account), ...body }) }), deps);
    return { status: res.status, body: await res.json() };
  };
  const sent = [];
  const mail = async (env = ENV) => {
    const fetchFn = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: `em_${sent.length}` }), { status: 200 }); };
    await deliverOrders({ store, env, fetchFn, now: clock });
    return sent;
  };
  const pass = (iso) => placeStanding({ store, now: T(iso), report: async (e) => { reported.push(e); } });
  const setSetup = async (next) => store.putInput("hs", "setup", { rows: next, at: clock.toISOString() });
  return { store, reported, post, mail, sent, pass, setSetup, deps, at: (iso) => { clock = T(iso); } };
}
const lastLines = async (post) => (await post(JOE, { do: "view" })).body.view.last.lines.map(({ item, qty }) => ({ item, qty }));
const toBuyer = (sent) => sent.filter((m) => m.to[0] === BUYER);
const toOwner = (sent) => sent.filter((m) => m.to[0] === OWNER);

test("a buyer turns an order into a standing one from the done screen; it starts after that order, and the distributor hears of it", async () => {
  const { post, store, mail } = rig();
  const lines = await lastLines(post);
  const placed = await post(JOE, { do: "place", lines });
  assert.equal(placed.body.done.number, 1001);
  const { status, body } = await post(JOE, { do: "standing", act: "save", after: 1001, every: "delivery", lines });
  assert.equal(status, 200);
  assert.equal(body.said, "Your standing order is set up.");
  const [s] = body.standing.list;
  assert.equal(s.words, "Every Mon and Thu");
  assert.equal(s.next.date, "2026-12-07", "Thursday's delivery already has this order; the first run is Monday's");
  assert.equal(s.says, "Next: Monday 7 December. Change or skip it until Sunday 6 December, 8:00 AM.");
  assert.equal((await store.standing("hs"))[0].starts, "2026-12-04");
  const owner = toOwner(await mail());
  assert.deepEqual(owner.map((m) => m.subject), ["New order from Joe's Diner: $577.20, delivery Thursday 3 December",
    "Joe's Diner set up a standing order from their ordering link: every Mon and Thu"]);
  assert.match(owner[1].text, /3 × Salsa, 1 gal, 4 ct/);
  assert.match(owner[1].text, /six hours before your cut-off on the day before delivery, at Joe's Diner's own prices that day/);
  // the owner hears of it by email (above); the lib still lists it with its next run (lib/owner_ordering.js), and the
  // owner app shows no ordering since the three rooms of 2026-12-12
  const inputs = await store.inputs("hs");
  assert.deepEqual(orderingView({ setup: inputs.setup, inputs, standing: await store.standing("hs"), now: NOW }).standing.map((x) => [x.account, x.words, x.says]), [[JOE, "Every Mon and Thu", "Next: Monday 7 December."]]);
  const view = ownerView({ inputs, owner: { business: "Henderson Supply" }, now: NOW });
  const html = ownerPage(view, { room: "wiring", width: 1120 });
  assert.ok(!html.includes("Standing orders") && !html.includes("data-standing-stop"), "no ordering panel in Settings");
});

test("each run goes in once before the cut-off, at that day's prices, on an order's own path; two passes place one", async () => {
  const { post, store, mail, pass, reported } = rig();
  await post(JOE, { do: "standing", act: "save", every: "delivery", lines: [{ item: "SAL04", qty: 3 }, { item: "EGG15", qty: 2 }] });
  // Henderson raises Joe's salsa on Tuesday's invoice: the run goes in at the new price
  const raised = { ...ROWS.find((r) => r.who === JOE && r.code === "SAL04"), when: "2026-12-01", invoice: "59999", unitCents: 5500, cents: 5500, qty: 1, line: 99999 };
  await store.putInput("hs", "invoices", { name: "MADE-UP-henderson-invoice-lines.csv", rows: [...ROWS, raised], at: "2026-12-01T08:00:00Z" });
  assert.deepEqual(await pass("2026-12-02T13:00:00Z"), { placed: 0, missed: 0, nothing: 0, reminded: 0, failed: [] }, "not before 8:00 AM Wednesday");
  assert.equal((await pass("2026-12-02T14:05:00Z")).placed, 1);
  assert.equal((await pass("2026-12-02T15:05:00Z")).placed, 0, "the next hourly pass places nothing more");
  const orders = await store.orders("hs");
  assert.equal(orders.length, 1);
  const [o] = orders;
  assert.deepEqual([o.account, o.delivery, o.date, o.standing], [JOE, "2026-12-03", "2026-12-02", (await store.standing("hs"))[0].id]);
  assert.deepEqual(o.lines.map((l) => [l.item, l.qty, l.cents]), [["SAL04", 3, 5500], ["EGG15", 2, 4545]]);
  assert.equal(o.total, 3 * 5500 + 2 * 4545);
  // the store itself refuses a second run for the same delivery day, so two passes at once cannot double it
  assert.equal(await store.putOrder({ ...o, id: undefined }), null);
  // a leaf on Joe's branch, the owner's email and the Forest, like any order
  const inputs = await store.inputs("hs");
  assert.ok(inputs.rows.some((r) => r.source === "ordering_page" && r.who === JOE && r.when === "2026-12-02"));
  assert.deepEqual(reported.filter((e) => e.kind === "order_placed").map((e) => e.payload), [{ account: JOE, number: 1001, total_cents: o.total, standing: true }]);
  const [owner] = toOwner(await mail());
  assert.match(owner.text, /^Joe's Diner's standing order went in at Wed/);
  const view = ownerView({ inputs, owner: { business: "Henderson Supply" }, now: T("2026-12-02T15:05:00Z"), standing: await store.standing("hs") });
  const row = view.calls.feed.days.flatMap((d) => d.rows).find((r) => r.state === "order");
  assert.match(row.parts[0].t, /^Joe's Diner's standing order went in: $/);
  // the buyer's page has moved on to Monday
  assert.match((await post(JOE, { do: "view" })).body.view.standing.list[0].says, /^Next: Monday 7 December/);
});

test("an item marked out of stock or hidden is dropped and said; a run with nothing left places nothing", async () => {
  const { post, store, mail, pass, setSetup } = rig();
  await post(JOE, { do: "standing", act: "save", every: "week", day: 4, lines: [{ item: "SAL04", qty: 3 }, { item: "TOR12", qty: 2 }, { item: "EGG15", qty: 1 }] });
  await post(JOE, { do: "standing", act: "save", every: "delivery", lines: [{ item: "SAL04", qty: 1 }] });
  await setSetup({ ...SETUP, ordering: { ...SETUP.ordering, out: ["SAL04"], hidden: ["TOR12"] } });
  const r = await pass("2026-12-02T14:30:00Z");
  assert.deepEqual([r.placed, r.nothing], [1, 1]);
  const [o] = await store.orders("hs", JOE);
  assert.deepEqual(o.lines.map((l) => l.item), ["EGG15"]);
  assert.deepEqual(o.dropped, [{ item: "SAL04", name: "Salsa, 1 gal, 4 ct", why: "out of stock" }, { item: "TOR12", name: "Flour tortillas, 12 in, 120 ct", why: "no longer offered" }]);
  const sent = toOwner(await mail());
  assert.ok(sent.some((m) => m.text.includes("Left out: Salsa, 1 gal, 4 ct (out of stock), Flour tortillas, 12 in, 120 ct (no longer offered).")));
  assert.ok(sent.some((m) => m.subject.startsWith("Joe's Diner's standing order for Thursday 3 December placed nothing: every item on it is out of stock or no longer offered")));
});

test("the cut-off passed with no pass: the run is missed and said, never placed late; a revoked link places nothing", async () => {
  const { post, store, mail, pass, reported, setSetup } = rig();
  await post(JOE, { do: "standing", act: "save", every: "delivery", lines: [{ item: "EGG15", qty: 2 }] });
  const r = await pass("2026-12-02T21:00:00Z");
  assert.deepEqual([r.placed, r.missed], [0, 1]);
  assert.equal((await store.orders("hs")).length, 0, "Thursday's run is not put on Monday");
  assert.equal((await pass("2026-12-02T22:00:00Z")).missed, 0, "said once");
  assert.ok(reported.some((e) => e.kind === "ordering_fallback" && /not placed before the cut-off/.test(e.payload.why)));
  assert.ok(toOwner(await mail()).some((m) => m.subject === "Joe's Diner's standing order for Thursday 3 December was not placed before the cut-off. Call Joe's Diner to take it"));
  // the owner revokes Joe's link: Monday's run is neither placed nor said missed
  await setSetup({ ...SETUP, ordering: { ...SETUP.ordering, buyers: { ...SETUP.ordering.buyers, [JOE]: { v: 1, revoked: true } } } });
  assert.deepEqual(await pass("2026-12-06T15:00:00Z"), { placed: 0, missed: 0, nothing: 0, reminded: 0, failed: [] });
  assert.equal((await store.orders("hs")).length, 0);
});

test("the buyer's own same order for that delivery day is not doubled", async () => {
  const { post, store, pass, at } = rig();
  const lines = [{ item: "EGG15", qty: 2 }, { item: "POT50", qty: 4 }];
  await post(JOE, { do: "standing", act: "save", every: "delivery", lines });
  at("2026-12-01T15:00:00Z");
  await post(JOE, { do: "place", lines });
  await pass("2026-12-02T14:30:00Z");
  assert.equal((await store.orders("hs")).length, 1);
  assert.equal((await store.standing("hs"))[0].history.at(-1).what, "already");
});

test("skip next, put it back, pause, resume, change and stop, from the page; each reaches the distributor", async () => {
  const { post, store, mail, pass, at } = rig();
  const made = (await post(JOE, { do: "standing", act: "save", every: "delivery", lines: [{ item: "EGG15", qty: 2 }] })).body.standing.list[0];
  const act = (a, extra = {}) => post(JOE, { do: "standing", act: a, id: made.id, ...extra });
  assert.equal((await act("skip")).body.said, "Skipped Thursday 3 December.");
  assert.equal((await act("skip")).status, 409, "already skipped");
  assert.equal((await pass("2026-12-02T14:30:00Z")).placed, 0, "a skipped run goes nowhere");
  assert.equal((await post(JOE, { do: "view" })).body.view.standing.list[0].says, "Skipping Thursday 3 December. Then Monday 7 December.");
  at("2026-12-02T21:00:00Z");
  assert.equal((await act("unskip")).status, 409, "nothing left to put back once its cut-off has passed");
  assert.equal((await post(JOE, { do: "view" })).body.view.standing.list[0].next.date, "2026-12-07");
  assert.equal((await act("pause")).body.said, "Paused. Nothing goes in until you resume it.");
  assert.equal((await pass("2026-12-06T15:00:00Z")).placed, 0, "paused: Monday goes nowhere and is not missed");
  assert.equal((await act("resume")).body.said, "Resumed.");
  const changed = await act("save", { every: "week", day: 4, lines: [{ item: "EGG15", qty: 5 }] });
  assert.equal(changed.body.said, "Saved. Your standing order is changed.");
  assert.equal(changed.body.standing.list[0].words, "Every Thursday");
  assert.equal((await act("stop")).body.said, "Stopped. Nothing more goes in from it.");
  assert.equal((await post(JOE, { do: "view" })).body.view.standing.list.length, 0);
  assert.equal((await act("pause")).status, 404, "a stopped one is gone");
  const subjects = toOwner(await mail()).map((m) => m.subject);
  for (const want of ["Joe's Diner set up a standing order", "Joe's Diner skipped their standing order for Thursday 3 December", "Joe's Diner paused their standing order",
    "Joe's Diner resumed their standing order", "Joe's Diner changed their standing order: every Thursday", "Joe's Diner stopped their standing order (every Thursday)"]) {
    assert.ok(subjects.some((x) => x.startsWith(want)), want);
  }
  assert.deepEqual((await store.standing("hs"))[0].history.map((h) => h.what), ["created", "skipped", "paused", "resumed", "changed", "stopped"]);
});

test("a buyer sees and changes only their own account's standing orders, and at most four", async () => {
  const { post, store } = rig();
  const joes = (await post(JOE, { do: "standing", act: "save", every: "delivery", lines: [{ item: "EGG15", qty: 2 }] })).body.standing.list[0];
  const acme = (await post(ACME, { do: "view" })).body.view;
  assert.equal(acme.standing.list.length, 0, "Acme's page never shows Joe's");
  for (const a of ["stop", "pause", "skip"]) {
    const r = await post(ACME, { do: "standing", act: a, id: joes.id, account: JOE, client_id: "hs" });
    assert.equal(r.status, 404, a);
  }
  assert.equal((await post(ACME, { do: "standing", act: "save", id: joes.id, every: "delivery", lines: [{ item: acme.usuals[0].item, qty: 1 }] })).status, 404);
  assert.equal((await store.standing("hs", JOE))[0].state, "active");
  assert.deepEqual((await store.standing("hs", JOE))[0].lines.map((l) => l.qty), [2]);
  for (let i = 0; i < 3; i++) await post(JOE, { do: "standing", act: "save", every: "week", day: 1, lines: [{ item: "EGG15", qty: 1 }] });
  const fifth = await post(JOE, { do: "standing", act: "save", every: "week", day: 4, lines: [{ item: "EGG15", qty: 1 }] });
  assert.deepEqual([fifth.status, fifth.body.say], [409, "You have 4 standing orders. To add another, call Henderson Supply."]);
});

test("any store failure on the buyer's page answers with the phone number; the page still opens without the standing orders", async () => {
  const failing = (names) => (s) => new Proxy(s, { get: (t, k) => (names.includes(k) ? async () => { throw new Error("database down"); } : t[k]) });
  const call = { business: "Henderson Supply", phone: "214-555-0100", say: "Call Henderson Supply to set this up." };
  for (const names of [["standing"], ["putStanding"], ["inputs"]]) {
    const { post } = rig({ wrap: failing(names) });
    assert.deepEqual((await post(JOE, { do: "standing", act: "save", every: "delivery", lines: [{ item: "EGG15", qty: 1 }] })).body, { fallback: call }, names.join());
  }
  for (const names of [["buyerContact"], ["putBuyerContact"]]) {
    const { post } = rig({ wrap: failing(names) });
    assert.deepEqual((await post(JOE, { do: "email", email: BUYER })).body, { fallback: call }, names.join());
  }
  const { post } = rig({ wrap: failing(["standing", "buyerContact"]) });
  const { status, body } = await post(JOE, { do: "view" });
  assert.equal(status, 200);
  assert.ok(body.view.usuals.length && !body.view.standing && !body.view.email, "ordering never waits on them");
  const placed = await post(JOE, { do: "place", lines: await lastLines(post) });
  assert.equal(placed.body.done.number, 1001, "an order still goes in when the buyer's email can't be read");
  const none = { env: ENV, makeStore: () => { throw new Error("no store"); }, now: () => NOW, report: async () => {} };
  const r = await handleOrder(new Request("https://www.hubricon.com/api/order", { method: "POST", body: JSON.stringify({ t: link(JOE), do: "standing", act: "stop", id: "x" }) }), none);
  assert.deepEqual(await r.json(), { fallback: call });
});

test("no email left: nothing goes to the buyer, only to the distributor", async () => {
  const { post, mail, pass, store } = rig();
  const lines = await lastLines(post);
  await post(JOE, { do: "place", lines });
  await post(JOE, { do: "standing", act: "save", every: "delivery", lines });
  await post(JOE, { do: "book", type: "Pickup", date: "2026-12-01", time: "09:00" });
  await pass("2026-12-03T15:00:00Z");
  await pass("2026-12-06T15:00:00Z");
  const sent = await mail();
  assert.ok(sent.length >= 4);
  assert.deepEqual([...new Set(sent.map((m) => m.to[0]))], [OWNER]);
  assert.ok(!store.outbox.some((e) => e.type.startsWith("buyer_")), "nothing even queued for the buyer");
});

test("the confirmation carries the invoice: lines at the account's prices, total, number, delivery day, the distributor's name, phone and address, and the terms", async () => {
  const { post, mail, store } = rig();
  const v = (await post(JOE, { do: "view" })).body.view;
  assert.deepEqual(v.email, { on: false, to: null });
  assert.deepEqual((await post(JOE, { do: "email", email: "not an email" })).body.say, "That doesn't look like an email address.");
  assert.deepEqual((await post(JOE, { do: "email", email: ` ${BUYER.toUpperCase()} ` })).body, { email: { on: true, to: "j•••@joesdiner.example" }, said: "Saved. Confirmations go to j•••@joesdiner.example." });
  assert.equal(maskEmail(BUYER), "j•••@joesdiner.example");
  const lines = await lastLines(post);
  await post(JOE, { do: "place", lines, note: "Back door please" });
  const [m] = toBuyer(await mail());
  assert.equal(m.from, "Henderson Supply <orders@hubricon.com>");
  assert.equal(m.reply_to, OWNER, "a reply reaches the distributor");
  assert.equal(m.subject, "Henderson Supply: order 1001, arriving Thursday 3 December");
  const [order] = await store.orders("hs");
  const inv = invoiceOf(order, { business: "Henderson Supply", phone: "214-555-0100", postal: POSTAL, account: JOE });
  assert.deepEqual(inv, { from: `Henderson Supply, ${POSTAL}, 214-555-0100`, to: JOE, title: "Invoice for order 1001", placed: "Monday 30 November 2026",
    delivery: "Thursday 3 December 2026", lines: [
      { text: "3 × Salsa, 1 gal, 4 ct at $52.35", amount: "$157.05" }, { text: "2 × Flour tortillas, 12 in, 120 ct at $39.95", amount: "$79.90" },
      { text: "4 × Russet potatoes, 50 lb at $34.45", amount: "$137.80" }, { text: "3 × Eggs, 15 dozen at $45.45", amount: "$136.35" },
      { text: "2 × Black beans, #10 can, 6 ct at $33.05", amount: "$66.10" }],
    total: "$577.20", terms: "Payable on your usual terms with Henderson Supply." });
  for (const s of ["INVOICE", inv.from, "To: Joe's Diner", "Invoice for order 1001, placed Monday 30 November 2026", "Delivery: Thursday 3 December 2026",
    "3 × Salsa, 1 gal, 4 ct at $52.35 = $157.05", "Total $577.20", "Payable on your usual terms with Henderson Supply.", "Your note: Back door please",
    "Need to change it? Call Henderson Supply at 214-555-0100."]) {
    assert.ok(m.text.includes(s), s);
  }
  for (const s of [inv.from, "INVOICE", "Invoice for order 1001, placed Monday 30 November 2026", "Delivery: Thursday 3 December 2026", "3 × Salsa, 1 gal, 4 ct at $52.35", "$157.05",
    "$577.20", "Payable on your usual terms with Henderson Supply."]) assert.ok(m.html.includes(s), `html: ${s}`);
  // Hubricon takes no payment and is not a party to the order: the invoice names neither, nor asks for money
  // (the unsubscribe link below the signature is on hubricon.com, the page that keeps the buyer's choice)
  assert.doesNotMatch(m.text.split("\n--\n")[0], /Hubricon|pay now|card|due by/i);
});

test("every buyer email carries the postal address and a one-click unsubscribe: confirmation, receipt, reminder, stopped", async () => {
  const { post, mail, pass, store } = rig();
  await post(JOE, { do: "email", email: BUYER });
  const lines = await lastLines(post);
  await post(JOE, { do: "place", lines });
  await post(JOE, { do: "book", type: "Pickup", date: "2026-12-01", time: "09:00" });
  const s = (await post(JOE, { do: "standing", act: "save", after: 1001, every: "delivery", lines })).body.standing.list[0];
  assert.equal((await pass("2026-12-05T15:00:00Z")).reminded, 1, "a day before Monday's run goes in");
  assert.equal((await pass("2026-12-05T16:00:00Z")).reminded, 0, "once");
  const inputs = await store.inputs("hs");
  const stop = await orderingAnswer({ store, clientId: "hs", body: { do: "standing_stop", id: s.id }, setup: inputs.setup, inputs, env: ENV, now: T("2026-12-05T17:00:00Z") });
  assert.equal(stop.body.said, "Joe's Diner's standing order is stopped. They get an email saying so.");
  const buyer = toBuyer(await mail());
  assert.deepEqual(buyer.map((m) => m.subject), ["Henderson Supply: order 1001, arriving Thursday 3 December", "Henderson Supply: pickup booked for Tuesday 1 December at 9:00 AM",
    "Henderson Supply: your standing order goes in for Monday 7 December", "Henderson Supply stopped your standing order"]);
  const off = offUrl("https://www.hubricon.com", offToken(SECRET, { clientId: "hs", account: JOE }));
  for (const m of buyer) {
    assert.ok(m.text.includes(`Henderson Supply · ${POSTAL}`) && m.html.includes(POSTAL), `${m.subject}: the postal address`);
    assert.ok(m.text.includes(`To stop these emails: ${off}`) && m.html.includes(`href="${off}"`), `${m.subject}: the unsubscribe link`);
    assert.deepEqual(m.headers, { "List-Unsubscribe": `<${off}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }, `${m.subject}: one click`);
  }
  assert.match(buyer[2].text, /goes in at 8:00 AM on Sunday 6 December, for delivery Monday 7 December 2026, at your prices that day/);
  // without a postal address the page offers no email, and an address left before it was cleared gets nothing: let go and logged
  const bare = rig({ setup: { ...SETUP, postal_address: "" } });
  assert.equal((await bare.post(JOE, { do: "view" })).body.view.email, undefined);
  assert.deepEqual(await bare.post(JOE, { do: "email", email: BUYER }), { status: 409, body: { say: "Emails from this page aren't on yet. Call Henderson Supply for a copy of your order." } });
  await bare.store.putBuyerContact({ client_id: "hs", account: JOE, email: BUYER, off_at: null, updated_at: NOW.toISOString() });
  await bare.post(JOE, { do: "place", lines });
  assert.deepEqual([...new Set((await bare.mail()).map((m) => m.to[0]))], [OWNER]);
  assert.ok(bare.store.logs.some((l) => l.what === "buyer_email_not_sent" && /postal address/.test(l.detail.why)));
});

test("unsubscribing stops every buyer email; leaving the address again on the page turns them back on", async () => {
  const { post, mail, deps, store } = rig();
  await post(JOE, { do: "email", email: BUYER });
  const off = offUrl("https://www.hubricon.com", offToken(SECRET, { clientId: "hs", account: JOE }));
  const page = await handleOrder(new Request(off), deps);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Done\. Henderson Supply&#39;s ordering page won&#39;t email you any more\./);
  const oneClick = await handleOrder(new Request(off, { method: "POST", body: "List-Unsubscribe=One-Click" }), deps);
  assert.deepEqual([oneClick.status, await oneClick.json()], [200, { ok: true }]);
  assert.equal((await handleOrder(new Request(`${off.slice(0, -3)}xyz`), deps)).status, 404, "a forged link stops nothing");
  assert.deepEqual((await post(JOE, { do: "view" })).body.view.email, { on: false, to: null });
  await post(JOE, { do: "place", lines: await lastLines(post) });
  assert.equal(toBuyer(await mail()).length, 0);
  assert.ok(!store.outbox.some((e) => e.type === "buyer_order"));
  // the page's own Stop does the same; then the buyer leaves it again, asking for the order just placed
  await post(JOE, { do: "email", email: BUYER, order: 1001 });
  assert.equal(toBuyer(await mail()).length, 1, "the confirmation of the order just placed, when asked for from the done screen");
  assert.deepEqual((await post(JOE, { do: "email", off: true })).body, { email: { on: false, to: null }, said: "Done. No more emails from this page." });
  await post(JOE, { do: "place", lines: [{ item: "EGG15", qty: 1 }] });
  assert.equal(toBuyer(await mail()).length, 1, "nothing more");
});

test("TEST_MODE: a buyer's email goes to Hagen, marked with who it was meant for; with no FOUNDER_EMAIL nothing goes", async () => {
  const { post, mail, sent } = rig();
  await post(JOE, { do: "email", email: BUYER });
  await post(JOE, { do: "place", lines: await lastLines(post) });
  await mail({ ...ENV, TEST_MODE: "on" });
  assert.equal(sent.length, 0, "no FOUNDER_EMAIL: nothing is sent, and both wait");
  await mail({ ...ENV, TEST_MODE: "on", FOUNDER_EMAIL: "founder@example.com" });
  assert.deepEqual(sent.map((m) => m.to[0]), ["founder@example.com", "founder@example.com"]);
  assert.ok(sent.some((m) => m.subject.includes(BUYER) && m.subject.startsWith("[TEST")), "the buyer's, marked");
});

test("the buyer's page: the standing orders' controls, Make this a standing order, and the email", async () => {
  const { post } = rig();
  await post(JOE, { do: "standing", act: "save", every: "delivery", lines: [{ item: "EGG15", qty: 2 }] });
  const { view } = (await post(JOE, { do: "view" })).body;
  const html = orderScreen(view, { items: {} });
  for (const s of ["STANDING ORDERS", "Every Mon and Thu", 'data-st-act="skip"', 'data-st-act="pause"', 'data-st-act="change"', 'data-st-act="ask"', "data-em-go", "for each order's confirmation and invoice (optional)"]) {
    assert.ok(html.includes(s), s);
  }
  assert.ok(orderScreen(view, { items: {} }, { sl: { stop: view.standing.list[0].id } }).includes("Stop it for good?"), "stopping asks once");
  const editing = orderScreen(view, { items: { EGG15: 2 } }, { st: { every: "week", day: 4 } });
  assert.ok(editing.includes("data-st-save") && editing.includes('data-st-every="week" data-st-day="4" aria-pressed="true"'));
  const done = doneScreen({ number: 1001, business: "Henderson Supply", phone: "214-555-0100", delivery: { words: "Thursday 3 December" } }, { view });
  assert.ok(done.includes("data-st-new") && done.includes('data-em-go data-order="1001"'));
});
