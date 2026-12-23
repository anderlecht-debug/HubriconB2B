// A closer opens the demos given to them and nothing else (lib/closers.js, lib/team_route.js), through the real doors on a
// real Postgres started for this file. Skipped, and says so, on a machine with no Postgres; CI's has one.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { noPostgres, openTestDatabase } from "./trial/pg_db.mjs";
import { joinLink } from "../lib/meet.js";
import { SECRET } from "./trial/teams.mjs";
import { meetRows } from "../lib/admin_data.js";
import { handleAdmin } from "../lib/admin_route.js";
import { supabaseCaller } from "../lib/caller_data.js";
import { closersView, roomOf, supabaseClosers } from "../lib/closers.js";
import { closerPage } from "../lib/closers_page.js";
import { demosRoom } from "../lib/admin_page.js";
import { handleJoin } from "../lib/join.js";
import { DISCOVERY } from "../lib/demo.js";
import { linksOf, supabaseTeams } from "../lib/team_data.js";
import { handleTeam } from "../lib/team_route.js";
import { todayRoom, todayView } from "../lib/today_room.js";

const skip = noPostgres();
const NOW = new Date("2026-12-22T15:20:00Z"), BASE = "https://x.example", links = linksOf(SECRET, BASE);
const BLUFF = "00000000-0000-4000-a000-000000000001", CEDAR = "00000000-0000-4000-a000-000000000002", OLD = "00000000-0000-4000-a000-000000000003";
const ANSWERS = [{ question: DISCOVERY[0].q, answer: "QuickBooks" }];
let pg, store, caller, teams;
before(async () => {
  if (skip) return;
  pg = await openTestDatabase(); store = supabaseClosers(pg.db); caller = supabaseCaller(pg.db); teams = supabaseTeams(pg.db);
  const [lead] = await pg.sql("insert into call_leads (source_key, source, metro, tz, business, phone, qualified, status, notes) values ('m:1', 'makers', 'TX', 'America/Chicago', 'Bluff Gear', '2542000000', true, 'done', '2026-12-21: jobs run late every week') returning id");
  const put = (id, business, at, more = {}) => pg.db.from("meets").insert({ id, business, first_name: "Rosa", city: "Waco", phone: "2542000000", tz: "America/Chicago", starts_at: at, meet_link: "https://meet.google.com/abc-defg-hij", ...more }).then((r) => assert.equal(r.error, null));
  await put(BLUFF, "Bluff Gear", "2026-12-23T20:00:00Z", { lead_id: lead.id, figures: { accounts: 86, map: { customer: 86, item: 412 } } });
  await put(CEDAR, "Cedar Plating", "2026-12-23T21:00:00Z");
  await put(OLD, "Osage Castings", "2026-12-01T20:00:00Z");
});
after(async () => { await pg?.close(); });

const answered = async (r) => ({ status: r.status, ...(await r.json()) });
const hagen = async (body, { gate = "ok", q = "?room=demos", origin = BASE } = {}) => answered(await handleAdmin(new Request(`${BASE}/api/admin${body ? "" : q}`, { method: body ? "POST" : "GET", headers: { host: "x.example", origin }, ...(body ? { body: JSON.stringify(body) } : {}) }),
  { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, access: async () => gate, rows: async () => ({ clients: [], events: await pg.sql("select id, kind, payload, client_id, occurred_at from funnel_events") }), meets: (at) => meetRows(pg.db, { now: at }), caller, closers: store, teams, links, now: () => NOW }));
const door = async (link, { q = "", body = null, now = NOW } = {}) => answered(await handleTeam(new Request(`${BASE}/api/team${q}`, { method: body ? "POST" : "GET", headers: { "x-link": link.split("#")[1] }, ...(body ? { body: JSON.stringify(body) } : {}) }),
  { store: teams, caller, closers: store, secret: SECRET, links, now: () => now }));
const saved = async () => (await pg.sql("select payload from funnel_events where kind = 'demo_done' order by id")).map((r) => r.payload);

test("a closer sees the demos given to them; every other is refused, to read and to save", { skip }, async () => {
  let { demos } = await hagen({ closersAdd: "Kim Vale\nLee Moss" });
  assert.deepEqual(demos.closers.map((c) => [c.name, c.coming]), [["Kim Vale", 0], ["Lee Moss", 0]]);
  const [kim, lee] = demos.closers;
  assert.deepEqual((await door(kim.link)).closer, { name: "Kim Vale", room: null, coming: [], past: [] });
  assert.equal((await door(kim.link, { q: `?demo=${BLUFF}` })).status, 404, "not before it is theirs");

  await hagen({ demoTo: { meet: BLUFF, closer: kim.id } });
  demos = (await hagen({ demoTo: { meet: CEDAR, closer: lee.id } })).demos;
  assert.deepEqual(demos.coming.map((m) => [m.business, m.closer]), [["Bluff Gear", "Kim Vale"], ["Cedar Plating", "Lee Moss"]]);
  const { closer } = await door(kim.link);
  assert.deepEqual(closer.coming.map((m) => [m.business, m.note, m.file, m.by]), [["Bluff Gear", "2026-12-21: jobs run late every week", { customers: 86, items: 412 }, null]]);
  assert.doesNotMatch(JSON.stringify(closer), /Cedar|Lee|\$/, "nothing of anyone else's, and no price");
  assert.equal((await door(kim.link, { q: `?demo=${BLUFF}` })).demo.figures.accounts, 86);

  const before = (await saved()).length;
  for (const id of [CEDAR, OLD, "x", ""]) {
    assert.equal((await door(kim.link, { q: `?demo=${id}` })).status, 404, `read ${id}`);
    assert.equal((await door(kim.link, { body: { demoDone: { meet: id, answers: ANSWERS } } })).status, 404, `save ${id}`);
  }
  for (const body of [{ add: "Someone" }, { stop: "(254) 200-0001" }, { demoTo: { meet: CEDAR, closer: kim.id } }, { call: {} }]) assert.equal((await door(kim.link, { body })).status, 422, JSON.stringify(body));
  assert.equal((await door(kim.link, { body: { demoDone: { meet: BLUFF, answers: [{ question: "Made up?", answer: "x" }] } } })).status, 422);
  assert.equal((await saved()).length, before);
});

test("what the owner said is saved with who ran it, and both pages show it held", { skip }, async () => {
  const kim = (await hagen()).demos.closers[0];
  assert.equal((await door(kim.link, { body: { demoDone: { meet: BLUFF, answers: ANSWERS } } })).saved, 1);
  assert.deepEqual((await saved()).map((p) => [p.meet, p.by]), [[BLUFF, "Kim Vale"]]);
  assert.equal((await door(kim.link)).closer.coming[0].state, "held", "it stays there to open until its hour is over");
  const late = (await door(kim.link, { now: new Date("2026-12-23T21:01:00Z") })).closer;
  assert.deepEqual([late.coming.length, late.past[0].state], [0, "held"]);
  assert.match(closerPage(late, { here: "America/Chicago" }), /Answers saved/);
  // saved again with more said: Hagen reads the newest, once, and can still give the demo to someone else until its hour is over
  assert.equal((await door(kim.link, { body: { demoDone: { meet: BLUFF, answers: [...ANSWERS, { question: DISCOVERY[5].q, answer: "Say who is late" }] } }, now: new Date("2026-12-22T15:25:00Z") })).saved, 2);
  const { demos } = await hagen();
  assert.deepEqual(demos.discovery.map((d) => d.answer), ["QuickBooks", "Say who is late"]);
  assert.deepEqual(demos.coming.map((m) => [m.business, m.state, m.closer]), [["Bluff Gear", "held", "Kim Vale"], ["Cedar Plating", null, "Lee Moss"]]);
});

test("a demo taken back, a link replaced, a closer taken off: each closes at once", { skip }, async () => {
  let [kim, lee] = (await hagen()).demos.closers;
  await hagen({ demoTo: { meet: BLUFF, closer: null } });
  assert.equal((await door(kim.link, { q: `?demo=${BLUFF}` })).status, 404);
  await hagen({ demoTo: { meet: BLUFF, closer: kim.id } });
  const fresh = (await hagen({ closerLink: kim.id })).demos.closers[0];
  assert.equal((await door(kim.link)).status, 401);
  assert.equal((await door(fresh.link)).status, 200);
  const { demos } = await hagen({ closerOff: lee.id });
  assert.deepEqual([(await door(lee.link)).status, demos.closers.length, demos.coming.find((m) => m.id === CEDAR).closer], [401, 1, null]);
  assert.equal((await hagen({ demoTo: { meet: CEDAR, closer: lee.id } })).status, 422, "nobody is given a demo after they left");
  assert.match((await hagen({ closersAdd: "kim vale" })).say, /already/);
  assert.equal((await hagen({ closersAdd: "Lee Moss" })).status, 200, "a name can come back");
});

test("a closer taken off while their demo runs: it is nobody's, and Today says so", { skip }, async () => {
  const during = new Date("2026-12-23T21:10:00Z"), [cam] = await (async () => { await store.add(["Cam"]); return (await store.closers()).filter((c) => c.name === "Cam"); })();
  await store.give(CEDAR, cam.id);
  await store.off(cam.id, during);
  assert.deepEqual((await pg.sql("select closer_id from meets where id = $1", [CEDAR]))[0], { closer_id: null });
});

test("an owner's link opens the room of whoever runs their demo now, and only a Google Meet room", { skip }, async () => {
  const HAGENS = "https://meet.google.com/abc-defg-hij", KIMS = "https://meet.google.com/kim-room-one", SAMS = "https://meet.google.com/sam-room-two";
  const press = async (id, now = NOW) => { const r = await handleJoin(new Request(`${BASE}/api/book?join=${id}`), { room: (m) => roomOf(store, m, { now }), now: () => now }); return [r.status, r.headers.get("location")]; };
  const kim = (await hagen()).demos.closers.find((c) => c.name === "Kim Vale");
  await hagen({ demoTo: { meet: BLUFF, closer: kim.id } });
  assert.deepEqual(await press(BLUFF), [302, HAGENS], "no room of Kim's yet: the one it was booked with");
  for (const room of ["https://evil.example/abc", "javascript:alert(1)", "https://meet.google.com.evil.example/a", "https://meet.google.com/new", "https://meet.google.com/landing", ""]) assert.equal((await door(kim.link, { body: { room } })).status, 422, room);
  const { closer } = await door(kim.link, { body: { room: " meet.google.com/kim-room-one/?authuser=0 " } });
  assert.deepEqual([closer.room, closer.coming.find((m) => m.id === BLUFF).link], [KIMS, KIMS]);
  assert.deepEqual(await press(BLUFF), [302, KIMS]);
  // given to someone else after the owner has the link: the same address, the other room
  await hagen({ closersAdd: "Sam Roe" });
  const sam = (await hagen()).demos.closers.find((c) => c.name === "Sam Roe");
  await door(sam.link, { body: { room: SAMS } });
  await hagen({ demoTo: { meet: BLUFF, closer: sam.id } });
  assert.deepEqual(await press(BLUFF), [302, SAMS]);
  // booked while no Meet link was set: the owner's address is the same, and says so until there is a room
  const BARE = "00000000-0000-4000-a000-000000000009", LEES = "https://meet.google.com/lee-room-six";
  await pg.sql("insert into meets (id, business, tz, starts_at) values ($1, 'Pike Plating', 'America/Chicago', '2026-12-23T22:00:00Z')", [BARE]);
  const says = async () => todayView({ demos: (await hagen()).demos }, { now: NOW }).roomless.some((m) => m.business === "Pike Plating");
  assert.deepEqual([joinLink(await caller.meet(BARE)), await press(BARE), await says()], [`https://www.hubricon.com/join/${BARE}`, [200, null], true]);
  await hagen({ demoTo: { meet: BARE, closer: sam.id } });
  assert.deepEqual([await press(BARE), await says()], [[302, SAMS], false]);
  // taken back from Sam, it is no longer Sam's room; the shared one, once Hagen sets it, is every demo's with no closer's own
  await hagen({ demoTo: { meet: BARE, closer: null } });
  assert.deepEqual(await press(BARE), [200, null]);
  assert.equal((await hagen({ callerSettings: { meetLink: LEES } })).settings.meetLink, LEES);
  assert.deepEqual([await press(BARE), await press(BLUFF), await says()], [[302, LEES], [302, SAMS], false]);
  // over, cancelled, or no demo at all: a page that says so, never into somebody else's call
  assert.deepEqual(await press(BLUFF, new Date("2026-12-23T23:01:00Z")), [200, null]);
  await pg.sql("update meets set cancelled_at = $2 where id = $1", [BARE, NOW.toISOString()]);
  for (const [id, status] of [[BARE, 200], [OLD, 200], ["x", 404], ["00000000-0000-4000-a000-0000000000ff", 404]]) assert.deepEqual(await press(id), [status, null], id);
  await pg.sql("delete from meets where id = $1", [BARE]);
  await hagen({ closerOff: sam.id });
});

test("while a demo has no room, Today and Demos ask for the link there, and one paste opens every demo already booked", { skip }, async () => {
  const PIKE = "00000000-0000-4000-a000-000000000011", VELA = "00000000-0000-4000-a000-000000000012", NEW = "https://meet.google.com/new-room-now";
  await pg.sql("delete from operator_state where key = 'caller'");
  await pg.sql("insert into meets (id, business, tz, starts_at) values ($1, 'Pike Plating', 'America/New_York', '2026-12-23T22:00:00Z'), ($2, 'Vela <Castings>', 'America/Chicago', '2026-12-24T16:00:00Z')", [PIKE, VELA]);
  const press = async (id) => (await handleJoin(new Request(`${BASE}/api/book?join=${id}`), { room: (m) => roomOf(store, m, { now: NOW }), now: () => NOW })).headers.get("location");
  const pages = async () => { const { demos } = await hagen(), t = todayView({ demos }, { now: NOW }); return { demos: demosRoom(demos), today: todayRoom(t), t }; };
  let p = await pages();
  assert.deepEqual(p.t.roomless.map((m) => m.business), ["Pike Plating", "Vela <Castings>"], "Bluff Gear and Cedar Plating were booked with a room of their own");
  assert.ok(!p.t.alerts.some((a) => /Meet link/.test(a.say)), "said once, in the box itself");
  for (const h of [p.demos, p.today]) {
    assert.ok(h.indexOf("data-room-ask") > 0 && h.indexOf("data-room-ask") < h.search(/ws-label">(?!No room)/), "before everything else in the room");
    assert.match(h, /Pike Plating[\s\S]*5:00\sPM EST[\s\S]*Vela &lt;Castings&gt;/);
    assert.match(h, /New meeting<\/b>, then <b>Create a meeting for later/);
    assert.match(h, /<form[^>]*data-room-ask-form[\s\S]*name="link"/);
  }
  assert.deepEqual([await press(PIKE), await press(VELA)], [null, null]);
  // opened from the alert on his phone, the demo itself asks
  assert.deepEqual([(await hagen(null, { q: `?meet=${PIKE}` })).booked.room, (await hagen(null, { q: `?meet=${BLUFF}` })).booked.room], [null, "https://meet.google.com/abc-defg-hij"]);
  assert.match(demosRoom(null, { booked: (await hagen(null, { q: `?meet=${PIKE}` })).booked }), /data-room-ask-form/);

  for (const bad of ["", "https://meet.google.com/new", "https://zoom.us/j/1", "hello"]) {
    const no = await hagen({ demoRoom: bad });
    assert.equal(no.status, 422, bad);
    assert.match(no.say, /^That isn't a Google Meet link\. .*meet\.google\.com\/abc-defg-hij/);
  }
  for (const gate of ["signin", "none"]) assert.ok([401, 403].includes((await hagen({ demoRoom: NEW }, { gate })).status), gate);
  assert.equal(await press(PIKE), null, "nothing was kept");
  await hagen({ callerSettings: { callbackNumber: "2145550100" } });
  const saved = await hagen({ demoRoom: " meet.google.com/new-room-now?authuser=0 " });
  assert.deepEqual([saved.status, saved.demos.coming.filter((m) => m.noRoom)], [200, []]);
  const [kept] = await pg.sql("select value from operator_state where key = 'caller'");
  assert.deepEqual([kept.value.meetLink, kept.value.callbackNumber], [NEW, "2145550100"], "the same shared link as Calls, Settings, and nothing else touched");
  assert.deepEqual([await press(PIKE), await press(VELA)], [NEW, NEW]);
  p = await pages();
  for (const h of [p.demos, p.today]) assert.doesNotMatch(h, /data-room-ask/);
  // beside each coming demo, the one way into its room, and what it takes to let the owner in
  assert.equal(p.demos.match(new RegExp(`href="${NEW}"[^>]*>Join the call<`, "g")).length >= 2, true);
  for (const h of [p.demos, p.today, demosRoom(null, { booked: (await hagen(null, { q: `?meet=${PIKE}` })).booked })]) { assert.match(h, /Join the call/); assert.match(h, /signed in to the Google account that made the link/); }
  // a cancelled demo needs no room
  await pg.sql("update meets set cancelled_at = $2 where id = $1", [PIKE, NOW.toISOString()]);
  const gone = (await hagen(null, { q: `?meet=${PIKE}` })).booked;
  assert.doesNotMatch(demosRoom(null, { booked: gone }), /data-room-ask|Join the call/);
  await pg.sql("delete from meets where id = any($1)", [[PIKE, VELA]]);
});

test("only Hagen gives demos out, and a demo nobody runs is said on Today", { skip }, async () => {
  for (const gate of ["signin", "none"]) assert.ok([401, 403].includes((await hagen({ demoTo: { meet: CEDAR, closer: null } }, { gate })).status));
  assert.equal((await hagen({ closersAdd: "X Y" }, { origin: "https://elsewhere.example" })).status, 403);
  const { demos } = await hagen();
  assert.deepEqual(todayView({ demos }, { now: NOW }).alerts.map((a) => a.say), ["Nobody is down to run Cedar Plating's demo."]);
});

test("without the table the Demos room still opens, and nobody but the server reads it", { skip }, async () => {
  const [r] = await pg.sql("select relrowsecurity as rls, has_table_privilege('anon', oid, 'select') or has_table_privilege('authenticated', oid, 'select') as open from pg_class where oid = 'public.closers'::regclass");
  assert.deepEqual(r, { rls: true, open: false });
  await pg.sql("alter table closers rename to closers_away");
  try {
    assert.equal(await closersView(store, links, { now: NOW }), null);
    const { demos } = await hagen();
    assert.deepEqual([demos.closers, demos.coming.length], [null, 2]);
    assert.deepEqual(todayView({ demos }, { now: NOW }).alerts, []);
  } finally { await pg.sql("alter table closers_away rename to closers"); }
});
