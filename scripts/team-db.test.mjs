// Handing out the day's numbers, on a real Postgres started for this file (scripts/trial/pg_db.mjs): the rules live in
// supabase/migrations/20261222000003_call_teams.sql. Skipped, and says so, on a machine with no Postgres; CI's has one.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { noPostgres, openTestDatabase } from "./trial/pg_db.mjs";
import { SECRET, inventedList } from "./trial/teams.mjs";
import { readMakers } from "../lib/team.js";
import { addMakers, linksOf, markCall, repView, saveTeam, stopCalling, supabaseTeams, teamsView } from "../lib/team_data.js";
import { callRows } from "../lib/admin_data.js";
import { callsView } from "../lib/calls_room.js";
import { callerState, supabaseCaller } from "../lib/caller_data.js";

const skip = noPostgres();
const DAY = "2026-12-22", NEXT = "2026-12-23", NOW = new Date("2026-12-22T15:20:00Z"), TOMORROW = new Date("2026-12-23T15:20:00Z");
let pg, store, caller, one, two;
const given = (day) => pg.sql("select r.name, r.id as rep, l.id, l.phone, l.priority, l.status from call_leads l join call_reps r on r.id = l.rep_id where l.given_on = $1 order by r.name, l.id", [day]);
const by = (rows) => Object.groupBy(rows, (r) => r.name);
const reps = async (t) => Object.fromEntries((await store.reps(t.id)).map((r) => [r.name, r]));

before(async () => {
  if (skip) return;
  pg = await openTestDatabase(); store = supabaseTeams(pg.db); caller = supabaseCaller(pg.db);
  // one number an earlier search found, still uncalled, and one it called: the first becomes the manufacturer's
  await pg.sql("insert into call_leads (source_key, source, metro, tz, business, phone, qualified, status, attempts) values ('old:1', 'places', 'dfw', 'America/Chicago', 'Old name', '2542000000', true, 'new', 0), ('old:2', 'places', 'dfw', 'America/Chicago', 'Called before', '2542000001', true, 'done', 1)");
  const { rows } = readMakers(inventedList("TX", 400));
  assert.deepEqual(await addMakers(store, rows), { added: 399, read: 400 });
  assert.deepEqual(await addMakers(store, rows), { added: 0, read: 400 }, "the same list again adds nothing");
  one = await saveTeam(store, { name: "Team 1", lead: "Dana", states: ["TX"], names: "Ana\nBen" });
  two = await saveTeam(store, { name: "Team 2", lead: "Sam", states: ["TX"], names: "Cal" });
});
after(async () => { await pg?.close(); });

test("each person gets their count, two teams on one state asking at once share nobody, and asking again changes nothing", { skip }, async () => {
  const lines = await Promise.all([1, 2, 3, 4].map(() => pg.connect()));
  try {
    await Promise.all(lines.map((c, i) => c.query("select public.give_numbers($1, $2, 50)", [[one, two][i % 2].id, DAY])));
  } finally { await Promise.all(lines.map((c) => c.end())); }
  const rows = await given(DAY), n = by(rows);
  assert.deepEqual(Object.entries(n).map(([k, v]) => [k, v.length]), [["Ana", 50], ["Ben", 50], ["Cal", 50]]);
  assert.equal(new Set(rows.map((r) => r.phone)).size, 150);
  const best = (k) => n[k].reduce((s, r) => s + r.priority, 0);
  assert.ok(Math.abs(best("Ana") - best("Ben")) <= 10, "the best numbers are dealt round, not given to the first");
  await store.give(one.id, DAY, 50);
  assert.deepEqual(await given(DAY), rows);
});

test("the next day: calls to make again and numbers not reached come first, then new ones; a file's are not repeated", { skip }, async () => {
  const { Ana, Ben } = await reps(one), mine = (await repView(store, one, Ana, { now: NOW, give: false })).numbers;
  const [a, b, c, d, e] = mine;
  await markCall(store, caller, Ana, { lead: a.id, outcome: "no_answer" }, { now: NOW });
  await markCall(store, caller, Ana, { lead: b.id, outcome: "not_interested" }, { now: NOW });
  await markCall(store, caller, Ana, { lead: c.id, outcome: "dnc" }, { now: NOW });
  await markCall(store, caller, Ana, { lead: d.id, outcome: "callback", callbackAt: "2026-12-30T15:00:00Z" }, { now: NOW });
  await markCall(store, caller, Ana, { lead: e.id, outcome: "meet_booked", meet: { at: "2026-12-23T20:00:00Z", email: "" } }, { now: NOW });
  assert.equal(await markCall(store, caller, Ben, { lead: a.id, outcome: "no_answer" }, { now: NOW }), null, "Ben can't log a call on Ana's number");
  assert.equal((await pg.sql("select rep_id from meets"))[0].rep_id, Ana.id);
  const seen = (await teamsView(store, linksOf(SECRET, "https://x.example"), { now: NOW })).teams[0];
  assert.deepEqual([seen.called, seen.talked, seen.booked, seen.numbers], [5, 4, 1, 99]);
  const bens = (await given(DAY)).filter((r) => r.name === "Ben").map((r) => r.id);
  await store.filed(Ben.id, DAY);

  await store.give(one.id, NEXT, 50);
  const n = by(await given(NEXT)), ana = n.Ana.map((r) => r.id);
  assert.deepEqual([n.Ana.length, n.Ben.length], [50, 50]);
  assert.ok(ana.includes(a.id), "no answer: tried again");
  for (const x of [b, c, d, e]) assert.ok(!ana.includes(x.id));
  assert.equal(mine.slice(5).filter((x) => ana.includes(x.id)).length, 45, "the ones not reached are still Ana's");
  assert.equal(bens.filter((id) => n.Ben.some((r) => r.id === id)).length, 0, "a list that left in a file is not handed out again");
  assert.deepEqual((await repView(store, one, Ana, { now: TOMORROW, give: false })).numbers.filter((x) => x.outcome), [], "yesterday's marks are yesterday's");
});

test("a number on the do-not-call list is never handed out, whoever asked and whenever", { skip }, async () => {
  const free = await pg.sql("select id, phone from call_leads where source = 'makers' and rep_id is null and status = 'new' order by priority desc, id limit 2");
  await stopCalling(store, free[0].phone);
  await pg.sql("insert into suppressions (phone, reason) values ($1, 'said on a call')", [free[1].phone]);
  const cal = (await given(DAY)).find((r) => r.name === "Cal");
  await stopCalling(store, `+1 ${cal.phone}`);
  await store.give(two.id, NEXT, 100);
  const phones = (await given(NEXT)).map((r) => r.phone);
  for (const p of [free[0].phone, free[1].phone, cal.phone]) assert.ok(!phones.includes(p));
  assert.equal((await repView(store, two, (await reps(two)).Cal, { now: NOW, give: false })).numbers.some((x) => x.phone === cal.phone), false, "and it left today's list at once");
});

test("someone leaves: what they had not called goes to the others, and their name can be used again", { skip }, async () => {
  const { Ana } = await reps(one), had = (await given(NEXT)).filter((r) => r.name === "Ana" && r.status === "new").map((r) => r.id);
  await store.letGo([Ana.id]);
  assert.equal(await store.rep(Ana.id), null);
  assert.equal((await pg.sql("select count(*)::int n from call_leads where rep_id = $1 and status = 'new'", [Ana.id]))[0].n, 0);
  await store.addReps(one.id, ["Ana"]);
  await store.give(one.id, "2026-12-24", 50);
  assert.ok((await given("2026-12-24")).some((r) => r.rep !== Ana.id && had.includes(r.id)), "handed out again");
});

test("a state runs out: the lists come up short and nothing breaks; a file's numbers come back after 30 days", { skip }, async () => {
  await store.give(two.id, "2026-12-28", 1000);
  assert.equal((await store.left()).length, 0);
  const { Cal } = await reps(two), short = (await given("2026-12-28")).filter((r) => r.name === "Cal").length;
  assert.ok(short > 0 && short < 1000);
  await store.filed(Cal.id, "2026-12-28");
  await store.give(two.id, "2027-01-20", 1000);
  assert.equal((await pg.sql("select count(*)::int n from call_leads where rep_id = $1 and given_on = '2027-01-20' and status = 'new'", [Cal.id]))[0].n, 0, "inside 30 days");
  await store.give(two.id, "2027-01-28", 1000);
  assert.ok((await pg.sql("select count(*)::int n from call_leads where rep_id = $1 and given_on = '2027-01-28' and status = 'new'", [Cal.id]))[0].n > 0, "after them");
});

test("Hagen's own calls room is never offered a number a rep holds, and the day's calls count everyone", { skip }, async () => {
  const s = await callerState(caller, { now: NOW });
  assert.equal(s.lead, null);
  assert.equal(s.today.dials, 0);
  assert.deepEqual((await pg.db.rpc("calls_on", { p_day: DAY })).data.map((r) => [Number(r.dials), Number(r.meets)]), [[5, 1]]);
});

test("Hagen's Team room: a lead's name is enough, a person added midday gets theirs at once, and the week adds up", { skip }, async () => {
  await addMakers(store, readMakers(inventedList("OH", 600, { start: 50000 })).rows);
  const links = linksOf(SECRET), team = await saveTeam(store, { lead: "Lou Reyes" }), see = async (now) => (await teamsView(store, links, { now })).teams.find((t) => t.id === team.id);
  assert.deepEqual([(await see(NOW)).name, (await see(NOW)).every, (await see(NOW)).people], ["Lou's team", true, []]);
  await store.addReps(team.id, ["Kim"]);
  assert.deepEqual((await see(NOW)).people.map((p) => [p.name, p.numbers]), [["Kim", 300]]);
  await store.addReps(team.id, ["Lee"]);
  const both = await see(NOW);
  assert.deepEqual([both.people.map((p) => p.numbers), both.numbers, both.left], [[300, 300], 600, 0], "and Kim keeps the ones already given");
  const kim = both.people[0], [first, second] = await store.numbers(kim.id, DAY);
  await markCall(store, caller, { id: kim.id }, { lead: first.id, outcome: "not_interested" }, { now: NOW });
  await markCall(store, caller, { id: kim.id }, { lead: second.id, outcome: "no_answer" }, { now: TOMORROW });
  const later = (await see(TOMORROW)).people[0];
  assert.deepEqual([later.called, later.week], [1, { called: 2, talked: 1, booked: 0 }]);
  // the lists all given out: what nobody reached is theirs again the next day, before anyone opens a link
  const after = new Date("2026-12-24T15:20:00Z"), over = await teamsView(store, links, { now: after });
  assert.equal(over.left.reduce((n, s) => n + s.numbers, 0), 0);
  assert.ok(over.teams.find((t) => t.id === team.id).numbers > 0);
  // Kim leaves: Kim's calls and who set the call back are still known, and the top figures still match the rows
  const [third] = await store.numbers(kim.id, "2026-12-24");
  await markCall(store, caller, { id: kim.id }, { lead: third.id, outcome: "callback", callbackAt: "2026-12-28T16:00:00Z" }, { now: after });
  await store.letGo([kim.id]);
  const rows = await callRows(pg.db, { now: after }), v = callsView(rows, await teamsView(store, links, { now: after }), { now: after });
  assert.equal(v.callbacks.find((c) => c.business === third.business).who, "Nobody yet: Kim left");
  assert.ok(v.others.some((o) => o.name === "People who left" && o.week.called >= 3));
  assert.equal([...v.people, ...v.others].reduce((n, r) => n + r.week.called, 0), v.week.dials);
});

test("nobody but the server reads or runs any of it", { skip }, async () => {
  const mine = ["add_makers", "give_numbers", "team_day", "numbers_left", "calls_on", "let_go"];
  const who = await pg.sql("select p.proname as fn, has_function_privilege('service_role', p.oid, 'execute') as server, has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') as open from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any($1)", [mine]);
  assert.deepEqual(who.map((r) => r.fn).sort(), [...mine].sort());
  assert.ok(who.every((r) => r.server && !r.open));
  const open = await pg.sql("select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname in ('call_teams', 'call_reps', 'call_leads', 'call_attempts') and not c.relrowsecurity");
  assert.deepEqual(open, []);
});
