/**
 * The tables an owner's software is kept in (supabase/migrations/20261223000002_owner_software.sql), on a throwaway Postgres: what only a real database can
 * show. Several servers at once on connections of their own, a server that dies half way, nobody but the server let in, a business that leaves nothing
 * behind, and a file that can be run twice and touches nothing that was there. What the store answers is held in lib/built/store.test.mjs.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { databaseBuilt, tablesThere } from "../../lib/built/db_store.js";
import { Changed } from "../../lib/built/store.js";
import { NO_TABLES, liveBuilt, softwareState } from "../../lib/built/live.js";
import { seatOf } from "../../lib/access.js";
import { checkedNow, madeDoor } from "../../lib/built/door.js";
import { keptBy, mapFor } from "../../lib/built/kept.js";
import { DELIVERIES, filesFor } from "../../lib/built/sample.mjs";
import { withDay } from "../../lib/local_time.js";
import { capped } from "./built_stores.mjs";
import { noPostgres, openTestDatabase } from "./pg_db.mjs";
import { supabaseStore } from "../../lib/agent_store.js";
import { appOf } from "./serve.mjs";

const skip = noPostgres(), pg = skip ? null : await openTestDatabase(); after(() => pg?.close());
const FILE = readFileSync(new URL("../../supabase/migrations/20261223000002_owner_software.sql", import.meta.url), "utf8"), AT = "2026-06-05T15:00:00.000Z";
const step = (name, fn) => test(name, { skip }, fn), sql = (...a) => pg.sql(...a), client = async (who) => (await sql("insert into public.clients (contact_email, company_name) values ($1, 'Made up') returning id", [`${who}@example.com`]))[0].id;
const servers = async (n, fn) => { const all = await Promise.all(Array.from({ length: n }, () => pg.server())); try { return await fn(all.map((s) => databaseBuilt(s.db))); } finally { await Promise.all(all.map((s) => s.end())); } };
const manifest = { name: "Jobs", does: "Holds the jobs.", adds: [] }, entry = (key, row = {}, more = {}) => ({ kind: "job", key, name: key, row, by: "Pat", day: "2026-06-05", made_at: AT, gone: false, ...more });
const saveOf = (e, row, who) => ({ expect: [{ kind: "job", key: e.key, rev: e.rev ?? null }], puts: [{ ...e, row }], save: { piece: "p1", version: 1, person: who, by: who, at: AT, changes: [{ kind: "job", key: e.key, before: e.rev ? { name: e.name, row: e.row } : null, after: { name: e.name, row } }] } });
const TABLES = skip ? [] : (await sql("select tablename as t from pg_tables where schemaname = 'public' and tablename like 'built\\_%' order by 1")).map((r) => r.t);

step("eight servers save the same thing at the same moment: one is kept, the others are told, over and over", async () => {
  const id = await client("race"); await servers(8, async (all) => {
    await all[0].commit(id, saveOf(entry("k1"), { n: 0 }, "start"));
    for (let round = 1; round <= 25; round += 1) {
      const [e] = await all[0].entries(id, ["job"]), got = await Promise.allSettled(all.map((s, i) => s.commit(id, saveOf(e, { n: round, by: i }, `s${i}`)))), won = got.flatMap((r, i) => (r.status === "fulfilled" ? [i] : []));
      assert.equal(won.length, 1); for (const r of got) if (r.status === "rejected") { assert.ok(r.reason instanceof Changed, String(r.reason)); assert.equal(r.reason.what, "job/k1"); }
      const [now] = await all[7].entries(id, ["job"]); assert.deepEqual([now.row, now.rev], [{ n: round, by: won[0] }, round + 1]);
    }
    assert.equal((await all[3].saves(id, "p1", 100)).length, 26);
  });
});
step("two servers take the same name at once, and the first save of a business ever comes from eight: one name stands, and no piece's id is given twice", async () => {
  const id = await client("names"); await servers(8, async (all) => {
    const made = await Promise.all(all.map((s) => s.addVersion(id, { manifest, files: {}, at: AT }))); assert.deepEqual(made.map((m) => m.piece.id).sort(), ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"]);
    const got = await Promise.allSettled(all.map((s, i) => s.commit(id, saveOf(entry(`k${i}`, {}, { name: i % 2 ? "Gate" : " GATE" }), {}, "x")))); assert.equal(got.filter((r) => r.status === "fulfilled").length, 1); assert.ok(got.every((r) => r.status === "fulfilled" || r.reason instanceof Changed));
    const next = await Promise.allSettled(all.map((s) => s.addVersion(id, { piece: "p1", was: 1, manifest, files: {}, at: AT }))); assert.equal(next.filter((r) => r.status === "fulfilled").length, 1);
    const turns = await Promise.all(all.map((s) => s.ask(id, "p1", 2, AT))); assert.deepEqual(turns.sort(), [1, 2, 3, 4, 5, 6, 7, 8]); assert.equal(new Set(await Promise.all(all.map((s) => s.hold(id, "p1", {})))).size, 8);
  });
});
step("a hundred numbers asked for by eight servers at once: each is given once, and none is left out", async () => {
  const id = await client("numbers"); await servers(8, async (all) => {
    const given = []; let turn = 0;
    await Promise.all(all.map(async (s, i) => { while (turn < 100) { const k = (turn += 1); for (;;) { const was = (await s.numbers(id))["job/number"] ?? null, n = was ?? 1000; try { await s.commit(id, { ...saveOf(entry(`k${k}`), { number: n }, `s${i}`), numbers: [{ at: "job/number", was, next: n + 1 }] }); given.push(n); break; } catch (err) { if (!(err instanceof Changed) || err.what !== "job/number") throw err; } } } }));
    assert.deepEqual(given.sort((a, b) => a - b), Array.from({ length: 100 }, (_, i) => 1000 + i)); assert.deepEqual((await all[0].entries(id, ["job"])).map((e) => e.row.number).sort((a, b) => a - b), given);
  });
});
step("eight passes look at the same morning at once: one has it, for each business and each day", async () => {
  const id = await client("mornings"); await servers(8, async (all) => {
    for (let d = 1; d <= 9; d += 1) { const was = (await all[0].reminded(id)).day, got = await Promise.all(all.map((s, i) => s.remind(id, { day: `2026-06-0${d}`, was, marks: [{ piece: "p1", rule: "r", subject: `k${d}`, due: `by ${i}` }] }))); assert.equal(got.filter(Boolean).length, 1); }
    const { said } = await all[3].reminded(id); assert.deepEqual(said.map((x) => x.subject), Array.from({ length: 9 }, (_, i) => `k${i + 1}`));
  });
});
step("somebody reading while a thousand things change in one save sees all of it or none", async () => {
  const id = await client("half"); await servers(3, async ([writer, ...readers]) => {
    const keys = Array.from({ length: 1000 }, (_, i) => `k${i}`), change = (es, n) => ({ expect: es.map((e) => ({ kind: "job", key: e.key, rev: e.rev ?? null })), puts: es.map((e) => ({ ...e, row: { n } })), save: { piece: "p1", version: 1, person: "x", by: "x", at: AT, changes: es.map((e) => ({ kind: "job", key: e.key, before: null, after: { name: e.name, row: { n } } })) } });
    await writer.commit(id, change(keys.map((k) => entry(k)), 0)); let writing = true, looks = 0; const seen = new Set();
    const watch = readers.map(async (r) => { while (writing) { const ns = new Set((await r.entries(id, ["job"])).map((e) => e.row.n)); assert.equal(ns.size, 1, `half a save was seen: ${[...ns]}`); seen.add([...ns][0]); looks += 1; } });
    for (let n = 1; n <= 12; n += 1) await writer.commit(id, change(await writer.entries(id, ["job"]), n)); writing = false; await Promise.all(watch); assert.ok(looks > 10 && seen.size > 2, `${looks} looks, ${seen.size} different`);
  });
  // more than one page: what is read is as it stood at one moment, not half before a save and half after
  await servers(2, async ([writer, reader]) => {
    const big = await client("pages"), all = Array.from({ length: 5000 }, (_, i) => entry(`k${i}`, { n: 0 })); await writer.commit(big, { expect: [], puts: all }); let writing = true;
    const watch = (async () => { let looks = 0; while (writing) { const es = await reader.entries(big, ["job"]); assert.equal(es.length, 5000); assert.equal(new Set([es[0].row.n, es.at(-1).row.n]).size, 1); looks += 1; } return looks; })();
    for (let n = 1; n <= 6; n += 1) { const es = await writer.entries(big, ["job"]); await writer.commit(big, { puts: [{ ...es[0], row: { n } }, { ...es.at(-1), row: { n } }] }); await new Promise((r) => setTimeout(r, 120)); } writing = false; assert.ok(await watch > 2);
  });
});
step("a server that dies in the middle of a save leaves nothing of it, and holds nobody up", async () => {
  const id = await client("dies"), s = databaseBuilt(pg.db, { sharing: true }); await s.commit(id, saveOf(entry("k1"), { n: 1 }, "x")); const before = JSON.stringify([await s.all(id), await s.stamp(id)]);
  const dying = await pg.connect(); dying.on("error", () => {}); await dying.query("begin"); const said = await dying.query("select public.built_commit($1, $2) as r", [id, JSON.stringify({ puts: [{ kind: "job", key: "k9", name: "k9", folded: "k9", row: { n: 9 } }], numbers: [{ kind: "job", property: "number", was: null, next: 5 }], save: { piece: "p1", at: AT, changes: [] } })]); assert.deepEqual(said.rows[0].r, { save: "s2" });
  const { rows: [{ pid }] } = await dying.query("select pg_backend_pid() as pid"); await sql("select pg_terminate_backend($1)", [pid]); await dying.end().catch(() => {});
  assert.equal(JSON.stringify([await s.all(id), await s.stamp(id)]), before); assert.deepEqual(await s.commit(id, { ...saveOf(entry("k2"), {}, "x"), numbers: [{ at: "job/number", was: null, next: 5 }] }), { save: "s2" });
});
step("a signed-in person's own key and the public one reach none of it: no table, no function, and no line even if somebody grants them the table", async () => {
  assert.equal(TABLES.length, 14); const id = await client("keys"), s = databaseBuilt(pg.db, { sharing: true }); await s.commit(id, saveOf(entry("k1"), {}, "x")); const them = await pg.connect(), denied = async (q, v) => { await them.query("savepoint a"); await assert.rejects(them.query(q, v), /permission denied/, q); await them.query("rollback to a"); };
  const fns = await sql("select p.oid::regprocedure::text as f, p.proname as name, pronargs as n, prorettype = 'trigger'::regtype as trigger from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'built\\_%'"); assert.equal(fns.length, 14);
  try { for (const role of ["anon", "authenticated"]) {
    await them.query(`begin; set local role ${role}`);
    for (const t of TABLES) for (const q of [`select * from public.${t}`, `insert into public.${t} (client_id) values ('${id}')`, `update public.${t} set client_id = client_id`, `delete from public.${t}`]) await denied(q);
    for (const f of fns) { assert.equal((await them.query("select has_function_privilege($1, 'execute') as may", [f.f])).rows[0].may, false, `${role} may run ${f.f}`); if (!f.trigger) await denied(`select public.${f.name}(${Array.from({ length: f.n }, () => "null").join(", ")})`); }
    await them.query("rollback; begin"); for (const t of TABLES) await them.query(`grant select, delete on public.${t} to ${role}`); await them.query(`set local role ${role}`);
    for (const t of TABLES) assert.equal((await them.query(`select count(*)::int as n from public.${t}`)).rows[0].n, 0, t); assert.equal((await them.query("delete from public.built_entries")).rowCount, 0); await them.query("rollback");
  } } finally { await them.end(); }
  for (const t of TABLES) { const [{ rls, first, gone }] = await sql(`select c.relrowsecurity as rls, (select a.attname from pg_constraint k join pg_attribute a on a.attrelid = c.oid and a.attnum = k.conkey[1] where k.conrelid = c.oid and k.contype = 'p') as first,
    exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.confrelid = 'public.clients'::regclass and k.confdeltype = 'c') as gone from pg_class c where c.oid = 'public.${t}'::regclass`); assert.deepEqual([t, rls, first, gone], [t, true, "client_id", true]); }
});
step("a signed thing can't be changed by a hand in the table either, and a business that is deleted leaves nothing in any table", async () => {
  const ours = await client("leaves"), theirs = await client("stays"), s = databaseBuilt(pg.db, { sharing: true }), counts = async (id) => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, (await sql(`select count(*)::int as n from public.${t} where client_id = $1`, [id]))[0].n])));
  for (const id of [ours, theirs]) { await s.addVersion(id, { manifest, files: { "app.js": "x" }, at: AT }); await s.commit(id, { ...saveOf(entry("k1", {}, { signed: { ok: { by: "Pat", id: "p", at: AT, locks: true } } }), { price: 1 }, "x"), numbers: [{ at: "job/number", was: null, next: 5 }], kinds: { job: ["costs:item.last_cost_usd"] } }); await s.commit(id, { tried: "p1", puts: [entry("t1")] }); await s.ask(id, "p1", 1, AT); await s.hold(id, "p1", {}); await s.putSheet(id, { name: "June", sheets: [], at: AT }); await s.failed(id, { piece: "p1", n: 1, at: AT, what: "error", said: "x" }); await s.seen(id, AT); await s.remind(id, { day: "2026-06-05", was: null, marks: [{ piece: "p1", rule: "r", subject: "k1", due: "2026-06-05" }] }); }
  for (const set of [`"row" = '{"price":2}'`, "name = 'other'", "gone_at = now()"]) await assert.rejects(sql(`update public.built_entries set ${set} where client_id = $1`, [ours]), /signed: job\/k1/);
  assert.ok(Object.values(await counts(ours)).every((n) => n > 0), JSON.stringify(await counts(ours))); const before = await counts(theirs);
  await sql("delete from public.clients where id = $1", [ours]); assert.deepEqual(await counts(ours), Object.fromEntries(TABLES.map((t) => [t, 0]))); assert.deepEqual(await counts(theirs), before);
  await s.wipe(theirs); assert.deepEqual(await counts(theirs), Object.fromEntries(TABLES.map((t) => [t, 0])));
});
step("without the tables on is off and Hagen is told; the file then adds them, twice over, and changes nothing that was there", async () => {
  const id = await client("twice"), s = databaseBuilt(pg.db, { sharing: true }), c = await pg.connect(), rest = async () => JSON.stringify((await c.query(`
    select 'column' as sort, table_name || '.' || column_name as name, concat_ws('|', data_type, column_default, is_nullable) as is from information_schema.columns where table_schema = 'public' and table_name not like 'built\\_%'
    union all select 'constraint', conrelid::regclass || '.' || conname, pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace and conrelid::regclass::text not like '%built\\_%'
    union all select 'index', indexname, indexdef from pg_indexes where schemaname = 'public' and tablename not like 'built\\_%'
    union all select 'function', oid::regprocedure::text, md5(pg_get_functiondef(oid)) || coalesce(proacl::text, '') from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' and proname not like 'built\\_%'
    union all select 'trigger', tgrelid::regclass || '.' || tgname, pg_get_triggerdef(oid) from pg_trigger where not tgisinternal and tgrelid::regclass::text not like '%built\\_%'
    union all select 'table', oid::regclass::text, relrowsecurity || coalesce(relacl::text, '') from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname not like 'built\\_%'
    union all select 'policy', tablename || '.' || policyname, concat_ws('|', cmd, roles::text, qual, with_check) from pg_policies where schemaname = 'public' order by 1, 2, 3`)).rows);
  try {
    await s.commit(id, saveOf(entry("k1"), { price: 1 }, "x")); const kept = JSON.stringify(await s.all(id)); await c.query(`begin; ${FILE}; commit`); assert.equal(JSON.stringify(await s.all(id)), kept, "run again over what is kept, and all of it is still there");
    await c.query("begin"); for (const t of TABLES) await c.query(`drop table public.${t} cascade`); for (const { f } of (await c.query("select oid::regprocedure::text as f from pg_proc where pronamespace = 'public'::regnamespace and proname like 'built\\_%'")).rows) await c.query(`drop function ${f}`); await c.query("commit");
    const env = { OWNER_SOFTWARE: "on" }, lines = []; assert.equal(await tablesThere(pg.db), false); assert.equal(await softwareState({ env, db: pg.db }), "no tables"); assert.equal(await liveBuilt({ env, db: pg.db, seen: new Map(), tell: (l) => lines.push(l) }), null); assert.deepEqual(lines, [NO_TABLES]);
    const before = await rest(); assert.ok(before.length > 10_000); await c.query(`begin; ${FILE}; commit`); assert.equal(await rest(), before); await c.query(`begin; ${FILE}; commit`); assert.equal(await rest(), before);
    assert.equal(await softwareState({ env, db: pg.db }), "on"); await s.commit(id, saveOf(entry("k1"), { price: 1 }, "x")); assert.equal((await s.entries(id, ["job"])).length, 1);
  } finally { await c.end(); }
});
step("6,000 of one kind: every call a screen makes counts all of them, over a database that hands over 1,000 lines at most", async () => {
  const app = await appOf({ key: "ashgrove", lists: true }), inputs = await app.store.inputs(app.id), at = new Date(AT), kept = keptBy(), load = () => mapFor(kept, { store: { stamp: async () => "1" }, clientId: "x", now: at, read: async () => ({ inputs: withDay(inputs, at), setup: inputs.setup }) }), { map } = await load();
  let trips = 0; const cut = capped(pg.db), db = { ...cut, from: (t) => { trips += 1; return cut.from(t); }, rpc: (...a) => { trips += 1; return cut.rpc(...a); } }, id = await client("big"), store = databaseBuilt(db, { sharing: true }), took = [];
  const who = (role) => ({ seat: seatOf({ role, sees_costs: false, sees_prices: false }), me: { id: role, name: role } }), ask = async (what, person, body) => { trips = 0; const t0 = performance.now(), r = await madeDoor({ built: { store }, clientId: id, ...who(person), at, load, body }); took.push([what, Math.round(performance.now() - t0), trips]); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const files = filesFor(DELIVERIES), c = await checkedNow(store, id, null, files, map), v = { piece: (await store.addVersion(id, { manifest: c.manifest, files, at: AT })).piece.id, n: 1 }; await ask("turn on", "owner", { do: "on", ...v });
  const all = Array.from({ length: 6000 }, (_, i) => ({ kind: "delivery", key: `k${i}`, name: `Delivery ${i + 1}`, row: { delivery: `Delivery ${i + 1}`, customer: null, truck: null, on_day: `2026-06-${String(1 + (i % 28)).padStart(2, "0")}`, step: i % 3 ? "Planned" : "Loaded" }, by: "Pat", day: "2026-06-05", made_at: AT, gone: false }));
  await store.commit(id, { puts: all, save: { piece: v.piece, version: 1, person: "x", by: "Pat", at: AT, changes: all.map((e) => ({ kind: e.kind, key: e.key, before: null, after: { name: e.name, row: e.row } })) } });
  await ask("open", "office", { do: "open", piece: v.piece }); const read = (await ask("read", "office", { do: "read", ...v, asks: [{ kind: "delivery", limit: 2000 }, { kind: "delivery", group: { by: "step", count: true } }, { kind: "delivery", where: [{ property: "delivery", op: "=", value: "Delivery 6000" }] }] })).read;
  assert.equal(read[0].total, 6000); assert.equal(read[2].total, 1); assert.equal(JSON.stringify(read[1]).match(/4000|2000/g)?.length >= 2, true, JSON.stringify(read[1]).slice(0, 300));
  const one = read[2].rows[0]; await ask("save one", "office", { do: "save", ...v, ops: [{ do: "edit", kind: "delivery", key: one.key, values: { step: "planned" }, was: { step: one.step } }] }); const h = (await ask("history of one", "office", { do: "history", ...v, kind: "delivery", key: one.key })).history; assert.equal(h.length, 2); assert.equal((await ask("history of all", "office", { do: "history", ...v, kind: "delivery" })).history.length, 200);
  const text = `Which,Customer,Goes,Step\n${Array.from({ length: 3000 }, (_, i) => `Delivery ${i + 1},,6/9/2026,Planned`).join("\n")}`; await ask("a sheet of 3,000 looked at", "owner", { do: "sheet", ...v, name: "June.xlsx", sheets: [{ name: "June", text }], picks: { delivery: "0", on_day: "2", step: "3" } });
  // a new version of it, tried and turned on over all of them
  const next = filesFor({ ...DELIVERIES, does: "Plans which truck takes which order." }), c2 = await checkedNow(store, id, v.piece, next, map); assert.deepEqual(c2.say ?? [], []); await store.addVersion(id, { piece: v.piece, was: 1, manifest: c2.manifest, files: next, at: AT }); await ask("open the draft", "owner", { do: "open", piece: v.piece, draft: true }); await ask("turn the draft on", "owner", { do: "on", piece: v.piece, n: 2 });
  assert.equal((await store.entries(id, ["delivery"])).length, 6000); console.log(`6,000 entries: ${took.map(([w, ms, n]) => `${w} ${ms} ms (${n} trips)`).join(", ")}`); const slow = took.sort((a, b) => b[1] - a[1])[0]; assert.ok(slow[1] < 10_000, slow.join(" "));
});
step("two clients whose alerts can't go out, with hundreds of older ones waiting, hold nobody else's up, and each client's own stay in their order", async () => {
  const [stuck, too, fine] = [await client("stuck"), await client("stuck-too"), await client("fine")], put = (id, n, from) => sql("insert into public.hubris_outbox (client_id, at, type, body) select $1, $2::timestamptz + n * interval '1 second', 'push', json_build_object('n', n) from generate_series(1, $3) n", [id, from, n]);
  await put(stuck, 450, "2026-06-01T08:00:00Z"); await put(too, 260, "2026-06-01T09:00:00Z"); await put(fine, 3, "2026-06-05T08:00:00Z");
  const store = supabaseStore(capped(pg.db)), got = await store.waiting("push"), of = (id) => got.filter((e) => e.client_id === id).map((e) => e.body.n);
  assert.deepEqual(of(fine), [1, 2, 3]); assert.ok(got.findIndex((e) => e.client_id === fine) < 3, "in the first turn"); for (const id of [stuck, too]) assert.deepEqual(of(id), Array.from({ length: 20 }, (_, i) => i + 1)); assert.equal(new Set(got.map((e) => e.id)).size, got.length);
  assert.equal((await store.waiting("push", stuck)).length, 200, "one client's own are read as they were"); await sql("delete from public.hubris_outbox where client_id = any($1)", [[stuck, too, fine]]);
});
