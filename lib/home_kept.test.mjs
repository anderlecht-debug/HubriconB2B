/** Home kept (lib/home_kept.js): the kept screen is the one that would be worked out, after anything that can change it. */
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { seatOf } from "./access.js";
import { KINDS, carefulStore, supabaseStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { homeKey, readyHomes, release } from "./home_kept.js";
import { datedStore } from "./local_time.js";
import { homeOf, homeReady } from "./owner_route.js";
import { bigApp } from "../scripts/trial/big_bench.mjs";

let clock = Date.parse("2026-12-14T16:00:00Z"), app;
const now = () => new Date(clock), DAY = 86400000;
// the person bigApp signs in, as lib/owner_route.js ownerOfUser makes them
const ME = "0f6d5a7e-1c2b-4d3e-8f90-a1b2c3d4e5f6", OWNER = { business: "Invented Supply", seat: seatOf({ role: "owner" }), id: "owner", userId: ME, name: "Marcus" };
const who = (more = {}) => { const seat = more.seat ?? OWNER.seat; return { clientId: app.id, userId: more.userId ?? ME, seat, owner: { ...OWNER, seat, userId: more.userId ?? ME, ...(more.owner ?? {}) } }; };
/** One look at Home, as a request of its own; was: whether the kept one was shown. */
async function look(w = who(), store = app.store) {
  let reads = 0;
  const s = datedStore({ ...store, inputs: (...a) => { reads += 1; return store.inputs(...a); } }, now), view = JSON.parse(JSON.stringify(await homeOf(carefulStore(s), w, now())));
  return { view, was: reads === 0 };
}
const truth = async (w = who()) => JSON.parse(JSON.stringify(await homeOf(carefulStore(datedStore({ ...app.store, homes: null }, now)), w, now())));
/** Looks twice: neither is ever anything but what would be worked out, and the second is the kept one. first: whether the first was. */
async function right(what, first, w = who()) {
  const want = await truth(w), a = await look(w), b = await look(w);
  assert.deepEqual(a.view, want, `${what}: the first look`);
  assert.equal(a.was, first, `${what}: ${first ? "worked out again for nothing" : "an old screen could have been shown"}`);
  assert.deepEqual(b.view, want, `${what}: the second look`);
  assert.equal(b.was, true, `${what}: not kept`);
}
const post = async (body) => { const r = await app.ask("POST", "", body); assert.equal(r.status, 200, JSON.stringify(r.data).slice(0, 300)); return r.data; };

before(async () => {
  app = await bigApp({ lines: 2500, builder: false, now });
  app.store.homesFrom = 1;
  await post({ file: { name: "invoices.csv", text: app.files.invoices } });
  await post({ file: { name: "bills.csv", text: app.files.bills } });
  await post({ open: true });
});

test("nothing changed: the kept Home is the one that would be worked out, and the files aren't read", async () => { await look(); await right("at rest", true); });

test("anything the owner sends, keeps or says is on the next look", async () => {
  for (const [what, body] of [["a stock count", { file: { name: "count.csv", text: app.files.count } }], ["purchase orders", { file: { name: "orders.csv", text: app.files.orders } }],
    ["a gap in their words", { gap: { do: "say", words: "who hasn't ordered in 60 days, and nobody tells me" } }], ["a newer file", { file: { name: "week.csv", text: [app.files.invoices.split("\n")[0], ...app.files.invoices.split("\n").slice(-60)].join("\n") } }]]) {
    const before = (await look()).view;
    const said = await post(body);
    const next = await look(), after = next.view;
    assert.equal(next.was, true, `${what}: the screen its own save made is the one shown next`);
    assert.notDeepEqual(after, before, what);
    assert.deepEqual(after, await truth(), what);
    if (body.gap) {
      // an ask Hubris isn't sure of opens nothing: their press on the nearest does, and that is on the next look too
      const id = said.view.yours.gaps.list.at(-1).id, { html } = (await app.ask("GET", `?business=${encodeURIComponent(`build=gap:${id}`)}`)).data;
      assert.equal(said.view.yours.proposed.find((x) => x.from === "gap"), undefined);
      const p = (await post({ gap: { do: "open", id, key: /data-gap-open="([^"]+)"/.exec(html)[1] } })).view.yours.proposed.find((x) => x.from === "gap");
      await post({ own: { do: "keep", key: p.key } }); assert.ok((await look()).view.yours.lists.some((l) => l.name === p.name), "the list they kept"); }
    await right(what, true);
  }
});

test("the hour changes only the greeting, and a new day is worked out again", async () => {
  await look();
  clock += 5 * 3600000;
  const later = await look();
  assert.equal(later.was, true); assert.match(later.view.greeting, /^Afternoon/); assert.deepEqual(later.view, await truth());
  for (const days of [1, 9, 40]) { clock += days * DAY; await right(`${days} days on`, false); }
});

test("each person has their own, and a changed name or role is never shown the old one", async () => {
  await look();
  const manager = who({ userId: "u2", seat: seatOf({ role: "manager" }) }), store = who({ userId: "u3", seat: seatOf({ role: "warehouse" }) });
  await right("a manager's first", false, manager);
  await right("the warehouse's first", false, store);
  assert.notDeepEqual((await look(store)).view, (await look()).view);
  await right("the manager is now in the warehouse", false, who({ userId: "u2", seat: seatOf({ role: "warehouse" }) }));
  await right("another name", false, who({ owner: { name: "Dana" } }));
  await right("the owner again", false);
});

test("what waits beside the files is on the next look: a proposal, a draft, a broken run", async () => {
  await look();
  const c = (await app.store.inputs(app.id)).rows[0].who.toLowerCase();
  app.store.proposed.push({ id: "p1", client_id: app.id, change: { action: "edit", target: { kind: "customer", key: c, title: c }, args: { property: "kind", value: "Machine shop" }, why: "You said so." }, status: "waiting", created_at: now().toISOString() });
  await right("a proposal", false);
  app.store.draftsKept.push({ id: "d1", client_id: app.id, status: "waiting", created_at: now().toISOString(), kind: "price", draft: { kind: "price", to: c, asked: "Put it up", words: "Our cost went up.", items: [] } });
  await right("a draft", false);
  const log = (what) => app.store.log({ client_id: app.id, at: now().toISOString(), trigger: "catch_up", what, detail: {} });
  for (const w of ["read", "found", "done"]) await log(w);
  assert.equal((await look()).was, true, "an hourly pass that found nothing new costs no second working out");
  clock += 1000; await log("broken");
  await right("a file that couldn't be read", false);
  assert.equal((await look()).view.state, "broken");
  clock += 1000; await log("done");
  await right("read again", false);
});

test("a save that lands while Home is worked out is never hidden by it", async () => {
  clock += DAY;
  const slow = { ...app.store, inputs: async (...a) => { const got = await app.store.inputs(...a); if (!slow.done) { slow.done = true; const { setup } = await app.store.inputs(app.id); await app.store.putInput(app.id, "setup", { rows: { ...setup, business: "Renamed Supply" }, at: now().toISOString() }); } return got; } };
  assert.notEqual((await look(who(), slow)).view.business, "Renamed Supply");
  const next = await look();
  assert.equal(next.was, false); assert.equal(next.view.business, "Renamed Supply");
});

test("every thing Home is made from is in the key, whatever order it comes back in", () => {
  const basis = { zone: "America/Chicago", received: { invoices: "2026-12-14T10:00:00Z", bills: "2026-12-14T11:00:00Z" } }, read = { log: [], llm: null, proposals: [], carried: null, watched: null, drafts: [], month: null };
  const on = { stamp: "s", basis, owner: OWNER, now: new Date("2026-12-14T16:00:00Z"), read, env: { GITHUB_SHA: "a" } }, key = homeKey(on), turned = (o) => Object.fromEntries(Object.entries(o).reverse());
  assert.equal(homeKey({ ...on, basis: { received: turned(basis.received), zone: basis.zone }, owner: turned(OWNER), read: turned(read) }), key, "the database hands a kept basis back in an order of its own");
  const tied = { invoices: "2026-12-14T10:00:00Z", bills: "2026-12-14T10:00:00Z" };
  assert.equal(homeKey({ ...on, basis: { ...basis, received: tied } }), homeKey({ ...on, basis: { ...basis, received: turned(tied) } }), "two files that came the same second");
  for (const [what, more] of Object.entries({ "their AI": { llm: { since: "2026-12-10" } }, "a proposal": { proposals: [{ id: 1 }] }, "the demo's answers": { carried: { gaps: ["a"] } }, "the last look at their lists": { watched: { day: "2026-12-14" } }, "a draft": { drafts: [{ id: 1 }] }, "the month's lines": { month: [{ what: "order" }] }, "something they did": { log: [{ what: "own_kept", at: "2026-12-14T12:00:00Z" }] } }))
    assert.notEqual(homeKey({ ...on, read: { ...read, ...more } }), key, what);
  assert.notEqual(homeKey({ ...on, stamp: "t" }), key, "a save");
  // with a finished run in the log nothing is being read, so only the line itself can change the key
  const ran = { ...on, read: { ...read, log: [{ what: "done", at: "2026-12-14T11:30:00Z" }] } }, line = (what) => homeKey({ ...ran, read: { ...read, log: [...ran.read.log, { what, at: "2026-12-14T12:00:00Z" }] } });
  assert.notEqual(line("own_kept"), homeKey(ran), "a list they kept"); assert.equal(line("found"), homeKey(ran), "an hourly line that changes nothing");
  assert.notEqual(homeKey({ ...ran, read: { ...read, log: [{ what: "done", at: "2026-12-14T09:00:00Z" }] } }), homeKey(ran), "a file being read now");
  // 23:30 and 00:30 in Chicago are one day in London, and 17:30 and 18:30 there are two
  const at = (iso) => homeKey({ ...on, basis: { ...basis, received: {} }, now: new Date(iso) });
  assert.notEqual(at("2026-12-15T05:30:00Z"), at("2026-12-15T06:30:00Z"), "midnight where the business is");
  assert.notEqual(at("2026-12-14T23:30:00Z"), at("2026-12-15T00:30:00Z"), "midnight on the server's clock");
  assert.equal(at("2026-12-14T15:30:00Z"), at("2026-12-14T19:30:00Z"), "an hour alone changes nothing");
});

test("only the owner's own look counts as one, never the hourly pass", async () => {
  await look(); const mine = async () => (await app.store.homesOpened("2000-01-01")).find((h) => h.who === String(who().userId)).opened, was = await mine();
  clock += 3 * DAY;
  await readyHomes({ store: app.store, open: homeReady({ store: app.store, now }), now });
  assert.equal(await mine(), was, "the pass");
  await look();
  assert.equal(await mine(), now().toISOString(), "a look");
});

test("a screen made across midnight is of neither day, so it is not kept", async () => {
  clock = Date.parse("2027-03-10T05:59:59Z"); let kept = 0, reads = 0;   // one second before midnight in Chicago
  const tick = () => new Date(clock), store = { ...app.store, keepHome: async () => { kept += 1; }, inputs: async (...a) => { const got = await app.store.inputs(...a); if (!reads++) clock += 2000; return got; } };
  const at = tick(); await homeOf(carefulStore(datedStore(store, tick)), who(), at);
  assert.equal(kept, 0);
});

test("which save this is counts every kind of file and the owner's own lists, in memory and in the database", async () => {
  const kinds = KINDS, s = supabaseStore(fakeDb({}));
  for (const missing of kinds) assert.notEqual(s.stampOf((k) => (kinds.includes(k) ? "1" : null)), s.stampOf((k) => (kinds.includes(k) ? (k === missing ? "2" : "1") : null)), missing);
  const was = await app.store.stamp(app.id), { own } = await app.store.inputs(app.id);
  await app.store.putInput(app.id, "own", { rows: own ?? [], at: new Date(clock + 1000).toISOString() });
  assert.notEqual(await app.store.stamp(app.id), was);
});

test("a kept screen that is damaged is worked out again", async () => {
  await look();
  for (const view of ["{}", "[]", "7", "null", "", "{\"state\":"]) {
    const quiet = console.error; console.error = () => {};
    try {
      const bad = { ...app.store, homes: async (...a) => (await app.store.homes(...a)).map((c) => ({ ...c, view: async () => view })) };
      assert.deepEqual((await look(who(), bad)).view, await truth(), view || "nothing");
    } finally { console.error = quiet; }
  }
});

test("another release works it out again", () => {
  const on = { stamp: "s", basis: { zone: "America/Chicago", received: {} }, owner: OWNER, now: now(), read: {} };
  assert.notEqual(homeKey({ ...on, env: { VERCEL_GIT_COMMIT_SHA: "a".repeat(40) } }), homeKey({ ...on, env: { VERCEL_GIT_COMMIT_SHA: "b".repeat(40) } }));
  assert.equal(homeKey({ ...on, env: { VERCEL_GIT_COMMIT_SHA: "a".repeat(40) } }), homeKey({ ...on, env: { GITHUB_SHA: "a".repeat(40) } }), "the hourly job and the site are one release");
  // where nothing says which commit this is, the code itself does, so a deploy never shows the last one's screen
  assert.match(homeKey({ ...on, env: {} }), /^[0-9a-f]{64}$/); assert.notEqual(release({}), "local"); assert.equal(release({}), release({}));
});

test("the hourly pass has it ready before the first look of the day, and forgets who stopped looking", async () => {
  await look(); clock += DAY;
  const pass = () => readyHomes({ store: app.store, open: homeReady({ store: app.store, now }), now });
  const r = await pass();
  assert.deepEqual(r.failed, []); assert.ok(r.ready >= 1);
  await right("the morning after", true);
  clock += 20 * DAY;
  assert.equal((await pass()).ready, 0);
  await right("back after three weeks", false);
});

test("a copy that can't be read or kept never stops the screen, and a small business keeps none", async () => {
  const quiet = console.error; console.error = () => {};
  try {
    const down = { ...app.store, homes: async () => { throw new Error("down"); }, keepHome: async () => { throw new Error("down"); } };
    assert.deepEqual((await look(who(), down)).view, await truth());
  } finally { console.error = quiet; }
  clock += DAY; let kept = 0;
  await look(who(), { ...app.store, homesFrom: 1e6, keepHome: async () => { kept += 1; } });
  assert.equal(kept, 0);
});

test("in the database: with the table, without it, and never another business's", async () => {
  const a = "a".repeat(8), b = "b".repeat(8), at = "2026-12-14T16:00:00.000Z", rec = { key: "k1", basis: { zone: "America/Chicago" }, view: "{\"x\":1}", at };
  const db = fakeDb({ hubris_homes: [], hubris_inputs: [{ client_id: a, kind: "setup", updated_at: at }, { client_id: a, kind: "invoices", updated_at: at }] }), s = supabaseStore(db);
  await s.keepHome(a, "u1", rec);
  const other = supabaseStore({ from: (t) => db.from(t) }), [got] = await other.homes(a, "u1");   // another server, which made no copy of its own
  assert.equal(got.key, "k1"); assert.equal(await got.view(), rec.view);
  assert.deepEqual(await s.homes(b, "u1"), [], "this server's own copies are told apart by business too"); assert.deepEqual(await other.homes(b, "u1"), []); assert.deepEqual(await other.homes(a, "u2"), []);
  await s.keepHome(a, "u1", { ...rec, key: "k2", view: "{\"x\":2}" });
  assert.equal(await got.view(), null, "a newer copy is never taken for the one the key was for");
  assert.equal((await other.homesOpened("2026-12-01")).length, 1);
  assert.equal(await s.stamp(a), s.stampOf((k) => (["setup", "invoices"].includes(k) ? at : null)));
  const none = supabaseStore({ from: () => { const q = { select: () => q, eq: () => q, gte: () => q, order: () => q, limit: async () => miss, maybeSingle: async () => miss, upsert: async () => miss }, miss = { data: null, error: { code: "PGRST205", message: "no table" } }; return q; } });
  await none.keepHome(a, "u1", rec);
  assert.equal((await none.homes(a, "u1")).length, 1, "this server's own copy"); assert.deepEqual(await none.homesOpened("2026-12-01"), []);
});

test("someone with no Home to make is not counted as ready", async () => {
  const store = { homesOpened: async () => [{ client_id: "a", who: "gone" }, { client_id: "a", who: "here" }] };
  assert.deepEqual(await readyHomes({ store, now: () => new Date(0), open: async (_c, who) => (who === "gone" ? null : {}) }), { ready: 1, failed: [] });
});
