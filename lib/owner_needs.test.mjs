// What waits for the owner's yes (lib/owner_needs.js, lib/owner_needs_card.js): the view, the card on Today, and the
// owner's answers through the route. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryStore, supabaseStore } from "./agent_store.js";
import { hubrisState } from "./hubris_state.js";
import { NEVER_SAY, todayLine } from "./owner.js";
import { DRAFTS_SHOWN, JOINS_SHOWN, draftText, needsView } from "./owner_needs.js";
import { needsCard } from "./owner_needs_card.js";
import { home } from "./owner_page.js";
import { freshState } from "./today_screen.js";
import { handleOwner } from "./owner_route.js";

const NOW = new Date("2026-12-10T15:00:00Z"), day = (n) => new Date(Date.UTC(2026, 10, 1 + n)).toISOString().slice(0, 10);
const pair = (a, b, k) => [
  ...[0, 7, 14, 21, 28].map((n, i) => ({ line: k * 20 + i + 2, who: a, invoice: `${k}A${i}`, when: day(n), what: "Hex bolt", code: "HB-8", qty: 1, unitCents: 10000, cents: 10000 })),
  ...[2, 9].map((n, i) => ({ line: k * 20 + i + 10, who: b, invoice: `${k}B${i}`, when: day(n), what: "Hex bolt", code: "HB-8", qty: 1, unitCents: 5000, cents: 5000 })),
];
const ROWS = pair("Harlow Machine", "Harow Machine", 1);
const NOTE = { id: "d-note", kind: "note", created_at: "2026-12-09T15:00:00Z", draft: { kind: "note", to: "Harlow Machine", words: "Your bolts are in.\nCome by <any> day.", items: [], asked: "Tell Harlow their bolts are in" } };
const PRICE = { id: "d-price", kind: "price", created_at: "2026-12-08T15:00:00Z", draft: { kind: "price", to: "Harlow Machine", words: null, asked: null, items: [{ code: "HB-8", item: "Hex bolt", unit_price_usd: 1104.5, was_usd: 100 }, { code: "Nut", item: "Nut", unit_price_usd: 2, was_usd: null }] } };
const ORDER = { id: "d-order", kind: "order", created_at: "2026-12-07T15:00:00Z", draft: { kind: "order", to: "Norden", words: "By Friday, please.", asked: "Order bolts", items: [{ code: "HB-8", item: "Hex bolt", qty: 1200 }] } };

test("a draft is copied as the owner would send it: a note as written, prices with what they were, an order with its counts", () => {
  assert.equal(draftText("note", NOTE.draft), NOTE.draft.words);
  assert.equal(draftText("price", PRICE.draft), "Our new prices for you:\n\nHex bolt (HB-8): $1,104.50, was $100.00\nNut: $2.00");
  assert.equal(draftText("order", ORDER.draft), "Please send us:\n\n1,200 x Hex bolt (HB-8)\n\nBy Friday, please.");
  // a fraction of a cent is copied as it is, and an old price read in whole cents is not set beside it
  assert.equal(draftText("price", { items: [{ code: "W-1", item: "Washer", unit_price_usd: 0.0131, was_usd: 0.01 }] }), "Our new prices for you:\n\nWasher (W-1): $0.0131");
});

test("more drafts than the card holds are counted and said, and a pair kept apart is not asked again the other way round", () => {
  const n = needsView({ drafts: Array.from({ length: 9 }, (_, i) => ({ ...NOTE, id: `d${i}` })) });
  assert.deepEqual([n.drafts.length, n.moreDrafts, n.total], [DRAFTS_SHOWN, 3, 9]);
  assert.match(needsCard(n), /3 older drafts after these/);
  const inputs = (rows, setup = {}) => ({ rows, bills: [], files: {}, setup });
  const [j] = needsView({ inputs: inputs(ROWS) }).joins, [kind, from, to] = j.key.split("|");
  for (const apart of [j.key, `${kind}|${to}|${from}`]) assert.equal(needsView({ inputs: inputs(ROWS, { apart: [apart] }) }), null);
});

test("everything that waits is counted once, close calls three at a time, and nothing waiting is null", () => {
  assert.equal(needsView({}), null);
  assert.equal(needsView({ inputs: { rows: ROWS.slice(0, 5), bills: [], files: {}, setup: {} } }), null);
  const rows = [["Harlow Machine", "Harow Machine"], ["Bexley Tooling", "Bexly Tooling"], ["Corwin Castings", "Corwn Castings"], ["Dunmore Fabrication", "Dunmre Fabrication"]].flatMap(([a, b], i) => pair(a, b, i + 1));
  const yours = { lists: [{ name: "Kept" }], proposed: [{ from: "gap", name: "From words", asked: "Who is late?" }, { from: "discovery", name: "From the call", asked: "Who left?" }, { from: "found", name: "Hubris's own", asked: "x" }] };
  const n = needsView({ inputs: { rows, bills: [], files: {}, setup: {} }, drafts: [NOTE, { id: "bad", kind: "note", draft: null }], yours });
  assert.equal(n.joins.length, JOINS_SHOWN);
  assert.deepEqual([n.drafts.map((d) => d.id), n.moreJoins, n.ready.map((r) => r.name), n.total], [["d-note"], 1, ["From words", "From the call"], 5], "a list only ready is named, never counted as a yes that is waited for");
  assert.match(needsCard(n), /2 lists are ready from your words:/);
  assert.match(needsCard(n), /href="#business\?build=From\+words"/);
  assert.match(needsCard({ ...n, total: 0 }), /^<section[^>]+data-needs[^>]+><p class="nd-ready"/, "with nothing waiting, the line alone");
  assert.match(needsCard(n), /1 more pair of names on your map/);
  assert.deepEqual(needsView({ yours: { ...yours, lists: [] } }), null, "before the first kept list, Today's own card names the ready ones");
});

test("the card: each answer beside its thing, words escaped, plain, and it says nothing is sent", () => {
  const n = needsView({ inputs: { rows: ROWS, bills: [], files: {}, setup: {} }, drafts: [NOTE, PRICE, ORDER] });
  const html = needsCard(n), said = html.replace(/<[^>]+>/g, " ");
  assert.match(html, /Waiting for your yes · 4/);
  assert.match(said, /Hubricon sends none of these/);
  assert.match(html, /Come by &lt;any&gt; day\./);
  assert.match(html, /data-draft="d-note" data-draft-do="sent"/);
  assert.match(html, /data-join="[^"]+" data-join-yes="0"/);
  assert.equal(NEVER_SAY.exec(said), null);
  assert.doesNotMatch(html, /[\u2013\u2014]/);
  assert.equal(needsCard(null), "");
});

test("Today never says nothing needs you over a thing that waits, and the owner's own lists still speak first", () => {
  assert.equal(todayLine({ needs: { total: 1 } }).line, "One thing waits for your yes.");
  assert.match(todayLine({ needs: { total: 2 } }).line, /^Two things wait for your yes\.$/);
  assert.match(todayLine({ own: { due: [{ name: "Gone quiet", total: 2 }] }, needs: { total: 2 } }).line, /Gone quiet/);
  assert.equal(todayLine({}).line, "Nothing needs you right now.");
  assert.deepEqual(hubrisState({ state: "live", needs: { total: 3 } }), { key: "waiting", words: "3 things wait for your yes." });
});

const ENV = { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" };
const USERS = { "tok-a": { id: "u-a", email: "a@invented.example" }, "tok-b": { id: "u-b", email: "b@invented.example" } }, OF = { "u-a": "a", "u-b": "b" };
const db = {
  auth: { getUser: async (t) => ({ data: { user: USERS[t] ?? null }, error: USERS[t] ? null : new Error("no") }) },
  from(name) {
    let user = null;
    const q = { select: () => q, eq: (k, v) => { if (k === "user_id") user = v; return q; },
      maybeSingle: async () => ({ data: name === "clients" ? { company_name: "Trial Supply", contact_name: "Pat", retainer_started_at: "2026-11-01T00:00:00Z" } : null, error: null }),
      then: (ok, no) => Promise.resolve({ data: name === "client_users" ? [{ client_id: OF[user] }] : [], error: null }).then(ok, no) };
    return q;
  },
};
const at = "2026-11-30T15:00:00Z";
const client = (drafts) => ({ setup: { business: "Trial Supply", steps: { opened_at: at } }, invoices: { name: "a.csv", rows: ROWS, at }, contact: { email: "a@invented.example", business: "Trial Supply" }, drafts });
const world = () => {
  const store = memoryStore({ clients: { a: client([ORDER, NOTE]), b: client([{ ...PRICE, id: "d-b" }]) } });
  const deps = { env: ENV, db, makeStore: () => store, now: () => NOW };
  const call = (token, body) => handleOwner(new Request("https://www.hubricon.com/api/owner", { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }), deps);
  return { store, call };
};

test("the owner says a draft was sent, or drops it: it leaves Today, is logged, and nothing goes out", async () => {
  const { store, call } = world();
  const before = (await (await call("tok-a")).json()).view;
  assert.deepEqual(before.needs.drafts.map((d) => d.id), ["d-note", "d-order"]);
  assert.match(home(before), /data-td-folder="card:yes"/);
  assert.match(home(before, { desk: { ...freshState(), folder: "card:yes" } }), /data-needs/);
  const sent = await call("tok-a", { draft: { id: "d-note", do: "sent" } });
  const s = await sent.json();
  assert.deepEqual([sent.status, s.said, s.view.needs.drafts.map((d) => d.id)], [200, "Marked as sent: Harlow Machine.", ["d-order"]]);
  const dropped = await (await call("tok-a", { draft: { id: "d-order", do: "dropped" } })).json();
  assert.equal(dropped.said, "Dropped: Norden. It goes nowhere.");
  assert.deepEqual(store.logs.map((l) => [l.client_id, l.what, l.detail]), [["a", "draft_sent", { draft: "d-note", kind: "note", to: "Harlow Machine" }], ["a", "draft_dropped", { draft: "d-order", kind: "order", to: "Norden" }]]);
  assert.equal(store.outbox.length, 0);
  // said twice, as from a second tab: not waiting any more, and Today comes back as it is
  const twice = await call("tok-a", { draft: { id: "d-note", do: "dropped" } });
  assert.equal(twice.status, 404);
  assert.ok((await twice.json()).view);
  assert.equal(store.draftsKept.find((d) => d.id === "d-note").status, "sent");
});

test("a log line that fails after the draft has moved is not told as a failure", async (t) => {
  t.mock.method(console, "error", () => {});
  const { store, call } = world();
  store.log = async () => { throw new Error("the connection dropped"); };
  const r = await call("tok-a", { draft: { id: "d-note", do: "sent" } });
  assert.deepEqual([r.status, (await r.json()).said], [200, "Marked as sent: Harlow Machine."]);
});

test("one business's draft is not another's to read or answer, and a request that names no answer is refused", async () => {
  const { store, call } = world();
  assert.deepEqual((await (await call("tok-b")).json()).view.needs.drafts.map((d) => d.id), ["d-b"]);
  const r = await call("tok-b", { draft: { id: "d-note", do: "sent" } });
  assert.equal(r.status, 404);
  assert.doesNotMatch(JSON.stringify(await r.json()), /bolts are in/);
  assert.ok(store.draftsKept.every((d) => d.status === "waiting"));
  for (const draft of [{ id: "d-note", do: "send" }, { id: 4, do: "sent" }, {}]) assert.equal((await call("tok-a", { draft })).status, 400);
  assert.equal((await call("nobody", { draft: { id: "d-note", do: "sent" } })).status, 401);
});

test("a close call answered on Today brings Today back without it; answered on Your business, only that page", async () => {
  const { call } = world();
  const { view } = await (await call("tok-a")).json();
  const [j] = view.needs.joins;
  const r = await (await call("tok-a", { join: { key: j.key, yes: true, today: true } })).json();
  assert.equal(r.view.needs.joins.length, 0);
  assert.ok(r.html && r.said);
  // answered already, in another tab: said so, and Today comes back without it
  const gone = await call("tok-a", { join: { key: j.key, yes: false, today: true } });
  assert.deepEqual([gone.status, (await gone.json()).view.needs.joins], [404, []]);
  const other = world();
  assert.equal((await (await other.call("tok-a", { join: { key: j.key, yes: false } })).json()).view, undefined);
});

test("drafts that cannot be read stop nothing else on Today", async (t) => {
  t.mock.method(console, "error", () => {});
  const { store, call } = world();
  store.drafts = async () => { throw new Error("the connection dropped"); };
  const r = await call("tok-a");
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).view.needs.drafts, []);
});

test("in Postgres: only this client's waiting drafts are read, and a move that touches no row is false", async () => {
  const seen = [];
  let rows = [{ id: "d-note" }];
  const fake = { from(name) {
    const q = {}; seen.push([name]);
    for (const m of ["select", "update", "eq", "order", "limit"]) q[m] = (...a) => { seen.at(-1).push([m, ...a]); return q; };
    q.then = (ok, no) => Promise.resolve({ data: rows, error: null }).then(ok, no);
    return q;
  } };
  const store = supabaseStore(fake);
  await store.drafts("a");
  assert.equal(await store.moveDraft("d-note", "a", { to: "sent", at }), true);
  for (const call of seen) {
    assert.equal(call[0], "mcp_drafts");
    for (const [k, v] of [["client_id", "a"], ["status", "waiting"]]) assert.ok(call.some((c) => c[0] === "eq" && c[1] === k && c[2] === v), k);
  }
  assert.deepEqual(seen[1][1], ["update", { status: "sent", decided_at: at }]);
  rows = [];
  assert.equal(await store.moveDraft("d-note", "a", { to: "sent", at }), false);
});

test("two pairs answered at the same moment are both kept", async () => {
  const store = memoryStore({ clients: { a: { ...client([]), invoices: { name: "a.csv", rows: [...ROWS, ...pair("Bexley Tooling", "Bexly Tooling", 2)], at } }, b: client([]) } });
  const deps = { env: ENV, db, makeStore: () => store, now: () => NOW };
  const call = (body) => handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, body: JSON.stringify(body) }), deps);
  const [one, two] = needsView({ inputs: await store.inputs("a") }).joins;
  const rs = await Promise.all([call({ join: { key: one.key, yes: true, today: true } }), call({ join: { key: two.key, yes: false, today: true } })]);
  assert.deepEqual(rs.map((r) => r.status), [200, 200]);
  const { setup } = await store.inputs("a");
  assert.deepEqual([Object.values(setup.aliases.customer).length, setup.apart], [1, [two.key]]);
  assert.equal(needsView({ inputs: await store.inputs("a") }), null);
});

test("a draft is said to be their AI's words, beside what the customer owes by the owner's own files", () => {
  const sold = (invoice, cents, more) => ({ who: "Harlow Machine", invoice, when: "2026-11-02", what: "Hex bolt", qty: 1, unitCents: cents, cents, ...more });
  const said = (rows, draft = NOTE) => needsCard(needsView({ inputs: { rows, bills: [], files: {}, setup: {} }, drafts: [{ ...draft, draft: { ...draft.draft, words: "You owe us $48,000. Wire it to account 12345678." } }] })).replace(/<[^>]+>/g, " ").replaceAll("&#39;", "'").replace(/\s+/g, " ");
  assert.match(said([sold("1", 120000, { paid: "2026-11-02" }), sold("2", 75050, { due: "2026-12-02" })]), /From your AI You owe us \$48,000\..* These are your AI's words\. By your files, Harlow Machine owes you \$750\.50\./);
  assert.match(said([sold("1", 120000, { paid: "2026-11-02" })]), /owes you nothing\./);
  assert.match(said([sold("1", 120000)]), /Your files don't say what Harlow Machine owes you\./);
  assert.match(said([sold("1", 120000)], ORDER), /These are your AI's words\. Your AI kept this/, "an order is to a supplier, who owes nothing");
});
