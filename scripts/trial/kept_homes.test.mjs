// The kept Home on a real, throwaway Postgres (lib/home_kept.js, supabase/migrations/20261223000001_kept_homes.sql): made on one
// server and shown by another, left alone by an hourly pass with nothing to do, and gone with a person or a file. The stores in
// memory keep the order things were written in and Postgres does not, so only this shows that a copy still fits.
//   node --test scripts/trial/kept_homes.test.mjs        (about 5 seconds)
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { openTestDatabase } from "./pg_db.mjs";
import { bigFiles } from "./big_bench.mjs";
import { supabaseStore } from "../../lib/agent_store.js";
import { handleOwner, homeReady } from "../../lib/owner_route.js";
import { readyHomes } from "../../lib/home_kept.js";
import { peopleAnswer } from "../../lib/people.js";
import { memorySignInStore } from "../../lib/sign_in_fakes.mjs";
import { startSession } from "../../lib/sign_in_server.js";

const env = { SUPABASE_URL: "in-memory", SUPABASE_SERVICE_ROLE_KEY: "in-memory" };
let clock = Date.parse("2026-12-14T16:00:00Z"), pg, clientId, owner;
const now = () => new Date(clock);
/** A server of its own: its own client and its own copies, over the one database. */
function server() {
  const db = { from: pg.db.from, rpc: pg.db.rpc, auth: pg.db.auth }, store = supabaseStore(db), read = store.inputs.bind(store), srv = { db, store, reads: 0 };
  store.homesFrom = 1;
  store.inputs = (id, o) => { if (!o?.held?.has(id)) srv.reads += 1; return read(id, o); };
  return srv;
}
async function ask(srv, user, body = null, store = srv.store) {
  const signIn = memorySignInStore({ users: [user] }), cookie = (await startSession(signIn, { userId: user.id, now: now() })).cookie.split(";")[0];
  srv.reads = 0;
  const r = await handleOwner(new Request("https://hubricon.com/api/owner", { method: body ? "POST" : "GET", headers: { cookie, origin: "https://hubricon.com", "sec-fetch-site": "same-origin", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }), { env, now, db: srv.db, makeStore: () => store, signIn: () => signIn });
  const data = await r.json();
  return { status: r.status, data, kept: srv.reads === 0 };
}
/** What this server shows is what would be worked out from nothing; kept: whether it had to be. */
async function shows(what, srv, kept, user = owner) {
  const got = await ask(srv, user), want = await ask(server(), user, null, { ...server().store, homes: null });
  assert.equal(got.status, 200, what);
  assert.deepEqual(got.data, want.data, `${what}: not the screen that would be worked out`);
  assert.equal(got.kept, kept, `${what}: ${kept ? "worked out again for nothing" : "an old screen could have been shown"}`);
}
const pass = async () => { const srv = server(); const said = await readyHomes({ store: srv.store, open: homeReady({ store: srv.store, now }), now }); assert.deepEqual(said.failed, []); return { ...said, reads: srv.reads }; };
const rows = () => pg.sql("select who, key from public.hubris_homes where client_id = $1 order by who", [clientId]);

before(async () => {
  pg = await openTestDatabase();
  const files = bigFiles({ lines: 1200 });
  [{ id: clientId }] = await pg.sql("insert into public.clients (company_name, contact_name, contact_email, status) values ('Invented Supply','Marcus','owner@invented.example','active') returning id");
  ({ data: { user: owner } } = await pg.db.auth.admin.createUser({ email: "owner@invented.example" }));
  await pg.sql("insert into public.client_users (user_id, client_id, role) values ($1,$2,'owner')", [owner.id, clientId]);
  const a = server();
  // both files, so the order their arrivals are kept in is there to be changed
  for (const [name, text] of [["invoices.csv", files.invoices], ["bills.csv", files.bills]]) assert.equal((await ask(a, owner, { file: { name, text } })).status, 200);
  assert.equal((await ask(a, owner, { open: true })).status, 200);
});
after(() => pg?.close());

test("a Home one server made is the one a fresh server shows, without reading the files", async () => {
  await shows("the server that made it", server(), true);
  await shows("another", server(), true);
});

test("an hourly pass with nothing to do reads no file and leaves the copy as it was; the next morning's makes the day's", async () => {
  const was = await rows();
  clock += 3600000;
  assert.deepEqual([(await pass()).reads, await rows()], [0, was]);
  await shows("after the pass", server(), true);
  clock += 86400000;
  assert.ok((await pass()).reads > 0, "a new day is worked out");
  await shows("the first look of the day", server(), true);
  assert.equal((await pass()).reads, 0);
});

test("somebody whose seat changes, or who is taken off the list, leaves no kept Home, and no pass makes them one", async () => {
  const srv = server(), people = (body) => peopleAnswer({ db: srv.db, clientId, body, now: now() });
  const added = await people({ do: "add", name: "Ray", email: "ray@invented.example", role: "warehouse" });
  assert.equal(added.status, 200, JSON.stringify(added.body));
  const [ray] = await pg.sql("select id, user_id from public.business_people where client_id = $1", [clientId]), user = { id: ray.user_id, email: "ray@invented.example" };
  await ask(server(), user);
  await shows("theirs, on another server", server(), true, user);
  assert.equal((await people({ do: "change", id: ray.id, role: "office" })).status, 200);
  assert.ok(!(await rows()).some((r) => r.who === ray.user_id), "a changed seat");
  await shows("with the new seat", server(), false, user);
  const old = (await pg.sql("select * from public.hubris_homes where who = $1", [ray.user_id]))[0];
  assert.equal((await people({ do: "remove", id: ray.id })).status, 200);
  assert.ok(!(await rows()).some((r) => r.who === ray.user_id), "taken off the list");
  // one written a moment late, by a pass that began before
  await pg.sql("insert into public.hubris_homes (client_id, who, key, basis, view, made_at, opened_at) values ($1,$2,'late',$3::jsonb,$4,$5,$5)", [clientId, ray.user_id, JSON.stringify(old.basis), old.view, now().toISOString()]);
  await pass();
  assert.equal((await rows()).find((r) => r.who === ray.user_id).key, "late", "no pass works one out for them");
  assert.equal((await ask(server(), user)).status, 403);
});

test("a morning's word to an owner is written once, by two passes at one moment", async () => {
  const say = () => server().store.emitOnce({ client_id: clientId, at: now().toISOString(), type: "push", body: { title: "Your lists this week", kind: "monday_lists" } }, "lists 2026-12-21");
  assert.deepEqual((await Promise.all([say(), say(), say()])).sort(), [false, false, true]);
  assert.equal((await pg.sql("select count(*)::int as n from public.hubris_outbox where body->>'kind' = 'monday_lists'"))[0].n, 1);
});

test("when a file is deleted, no screen worked out from it stays", async () => {
  assert.ok((await rows()).length);
  await pg.sql("delete from public.hubris_inputs where client_id = $1 and kind = 'bills'", [clientId]);
  assert.deepEqual(await rows(), []);
  await shows("without that file", server(), false);
});

test("nobody signed in can read, change or empty it, only the server", async () => {
  const [t] = await pg.sql("select relrowsecurity as on from pg_class where oid = 'public.hubris_homes'::regclass");
  assert.equal(t.on, true);
  for (const role of ["anon", "authenticated"]) for (const what of ["select", "insert", "update", "delete"]) assert.equal((await pg.sql(`select has_table_privilege('${role}', 'public.hubris_homes', '${what}') as may`))[0].may, false, `${role} ${what}`);
});

test("two businesses may be told the same thing the same morning", async () => {
  const [{ id: other }] = await pg.sql("insert into public.clients (company_name, contact_name, contact_email, status) values ('Invented Two','Ann','two@invented.example','active') returning id");
  const say = (id) => server().store.emitOnce({ client_id: id, at: now().toISOString(), type: "push", body: { kind: "monday_lists" } }, "lists 2026-12-28");
  assert.deepEqual([await say(clientId), await say(other), await say(clientId)], [true, true, false]);
});

test("were the table ever taken away, a file and a business can still be deleted", async () => {
  await pg.sql("drop table public.hubris_homes");
  await pg.sql("delete from public.hubris_inputs where client_id = $1 and kind = 'invoices'", [clientId]);
  assert.equal((await pg.sql("select count(*)::int as n from public.hubris_inputs where client_id = $1 and kind = 'invoices'", [clientId]))[0].n, 0);
});
