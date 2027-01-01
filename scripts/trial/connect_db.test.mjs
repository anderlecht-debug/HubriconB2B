// An LLM signs in on the production database's own shape (scripts/trial/pg_db.mjs), on two servers with a connection each: what the
// in-memory tables of lib/connect.test.mjs would let by, this refuses. Skipped where there is no Postgres.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { supabaseStore } from "../../lib/agent_store.js";
import { SAID, resetLimits } from "../../lib/connect.js";
import { CODE, appOf, serverOf } from "../../lib/connect_fakes.mjs";
import { mcpAnswer } from "../../lib/owner_mcp.js";
import { startSession, supabaseSignInStore } from "../../lib/sign_in_server.js";
import { noPostgres, openTestDatabase } from "./pg_db.mjs";

const skip = noPostgres(), ENV = { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x", SIGN_IN_SECRET: "an invented secret" };
let pg, other, one, two, id, cookie;
const live = async () => (await pg.sql("select label from private.intake_tokens where purpose = 'mcp' and revoked_at is null order by created_at")).map((r) => r.label);
const works = async (app, key) => (await app.call("tools/call", { name: "describe", arguments: {} }, key)).status;
const byHand = async (what) => (await mcpAnswer({ db: pg.db, store: supabaseStore(pg.db), clientId: id, body: { do: what } })).body.mcp;
before(async () => {
  if (skip) return;
  pg = await openTestDatabase(); other = await pg.server();
  // CI runs this 400 days ahead (scripts/fast/shift-clock.mjs), which the database's own clock doesn't follow: what it dates itself is put on the same day
  const [{ now }] = await pg.sql("select now() as now"), ahead = Math.round((Date.now() - new Date(now).getTime()) / 86400000);
  if (ahead) await pg.sql(`alter table public.mcp_log alter column at set default now() + interval '${ahead} days'`);
  [{ id }] = await pg.sql("insert into public.clients (company_name, contact_email, status) values ('Harrow Test Racking', 'a@invented.example', 'active') returning id");
  const [{ id: user }] = await pg.sql("insert into auth.users (email) values ('a@invented.example') returning id");
  await pg.sql("insert into public.client_users (user_id, client_id) values ($1, $2)", [user, id]);
  const on = (db) => ({ env: ENV, db, signIn: supabaseSignInStore(db), store: supabaseStore(db) });
  one = await serverOf(on(pg.db)); two = await serverOf({ ...on(other.db), base: one.url });
  const [{ id: key }] = await pg.sql("insert into public.sign_in_passkeys (user_id, credential_id, public_key) values ($1, 'invented-credential', 'invented') returning id", [user]);
  cookie = (await startSession(supabaseSignInStore(pg.db), { userId: user, passkeyId: key })).cookie.split(";")[0];
});
after(async () => { await one?.end(); await two?.end(); await other?.end(); await pg?.close(); });

test("allowed on one server and swapped on the other, with only hashes kept; the panel's state follows", { skip }, async () => {
  const app = appOf(one.url); await app.begin();
  const { code } = (await app.answer(cookie)).back, tries = await Promise.all([0, 1, 2, 3].map((i) => app.swap(code, {}, `${i % 2 ? two.url : one.url}/connect/token`)));
  assert.equal(tries.filter((r) => r.access_token).length, 1, "swapped four times at once on two servers, one key is given");
  const next = appOf(one.url), key = await next.connect(cookie);
  assert.equal(await works(next, key), 200);
  assert.ok((await supabaseStore(pg.db).llmState(id)).seen);
  const kept = JSON.stringify(await pg.sql("select to_json(c) from public.sign_in_challenges c union all select to_json(t) from private.intake_tokens t union all select to_json(l) from public.hubris_log l union all select to_json(m) from public.mcp_log m"));
  assert.ok(!kept.includes(key) && !kept.includes(code.split(".")[1]));
});

test("one app never turns another off; twenty at most; a second use of a code turns off what it gave", { skip }, async () => {
  await byHand("off"); assert.deepEqual(await live(), []);
  const hand = (await byHand("key")).link.split("/mcp/")[1], claude = appOf(one.url), code = appOf(one.url, { id: CODE, back: "http://127.0.0.1:5000/callback" });
  const k1 = await claude.connect(cookie), k2 = await code.connect(cookie);
  assert.deepEqual(await live(), ["owner app", "signed in: claude.ai/oauth/mcp-oauth-client-metadata", "signed in: claude.ai/oauth/claude-code-client-metadata"]);
  await byHand("key"); assert.deepEqual([await works(claude, hand), await works(claude, k1), await works(code, k2)], [401, 200, 200]);
  assert.equal((await claude.giveBack(k1)).status, 200); assert.deepEqual([await works(claude, k1), await works(code, k2)], [401, 200]);
  const app = appOf(one.url); await app.begin(); const got = (await app.answer(cookie)).back.code, k = (await app.swap(got)).access_token;
  assert.equal(await works(app, k), 200); assert.equal((await app.swap(got, {}, `${two.url}/connect/token`)).error, "invalid_grant"); assert.equal(await works(app, k), 401);
  for (let i = 0; i < 21; i++) await pg.db.rpc("mcp_connect_key", { p_client_id: id, p_token_hash: String(i).padStart(64, "0"), p_app: "many", p_expires_at: "2099-01-01T00:00:00Z" });
  assert.equal((await live()).filter((l) => l.startsWith("signed in: ")).length, 20);
  await byHand("off"); assert.deepEqual(await live(), []);
});

test("only the server may call the new functions", { skip }, async () => {
  for (const [fn, args] of [["mcp_connect_key", "uuid, text, text, timestamptz"], ["mcp_revoke_key", "text"], ["mcp_issue_key", "uuid, text, text, timestamptz"]]) for (const [role, may] of [["anon", false], ["authenticated", false], ["service_role", true]])
    assert.equal((await pg.sql(`select has_function_privilege('${role}', 'public.${fn}(${args})', 'execute') as may`))[0].may, may, `${role} ${fn}`);
});

test("without the step (20261229000001) the first connects, and a second is refused rather than cutting it off", { skip }, async () => {
  resetLimits(); await pg.sql("drop function public.mcp_connect_key(uuid, text, text, timestamptz)"); await pg.sql("drop function public.mcp_revoke_key(text)");
  const app = appOf(one.url), key = await app.connect(cookie); assert.equal(await works(app, key), 200);
  const more = appOf(two.url); await more.begin(); assert.equal((await more.look(cookie)).say, SAID.busy); assert.equal(await works(app, key), 200);
});
