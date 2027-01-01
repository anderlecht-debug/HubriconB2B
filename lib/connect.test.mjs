// An owner's LLM signs in (lib/connect.js), over real HTTP: an app that follows the documents from the 401 to a tool call, then everything a
// stranger could try on the way. Every business here is invented.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { CODE_MS, SAID, resetLimits } from "./connect.js";
import { askPage, noPage } from "./connect_page.js";
import { BACK, CLAUDE, CODE, DOCS, appOf, serverOf, standIn } from "./connect_fakes.mjs";
import { mcpAnswer } from "./owner_mcp.js";
import { memorySignInStore } from "./sign_in_fakes.mjs";
import { startSession } from "./sign_in_server.js";

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", SIGN_IN_SECRET: "an invented secret" };
let w, logs = [], clock = 0;
const real = console.error;

async function world({ docs = DOCS, old = false } = {}) {
  const users = [{ id: "ua", email: "a@invented.example" }, { id: "ub", email: "b@invented.example" }, { id: "us", email: "s@invented.example" }, { id: "un", email: "n@invented.example" }];
  const db = fakeDb({ clients: [{ id: A, company_name: "Harrow Test Racking", contact_name: "Ada", status: "active" }, { id: B, company_name: "Juniper Test Millwork", contact_name: "Bo", status: "active" }],
    client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }], business_people: [{ id: "p1", client_id: A, user_id: "us", email: "s@invented.example", name: "Sam", role: "manager", sees_costs: true, sees_prices: true, removed_at: null }] }, { users });
  const store = memoryStore({ clients: { [A]: {}, [B]: {} } }), signIn = memorySignInStore({ users }), now = () => new Date(Date.now() + clock), rpc = db.rpc.bind(db);
  // the connector's own reads, by the key's hash
  db.rpc = async (name, args) => {
    if (old && ["mcp_connect_key", "mcp_revoke_key"].includes(name)) return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    if (name !== "mcp_auth" && name !== "mcp_hubris") return rpc(name, args);
    const t = db.store.intake_tokens.find((k) => k.purpose === "mcp" && !k.revoked_at && k.token_hash === args.p_token_hash), c = t && db.store.clients.find((x) => x.id === t.client_id);
    if (name === "mcp_auth") { if (c) store.mcpLog.push({ client_id: c.id, at: now().toISOString(), method: args.p_method, tool: args.p_tool ?? null }); return { data: c ? [{ client_id: c.id, company_name: c.company_name, status: c.status, key_id: t.id }] : [], error: null }; }
    return { data: c ? { client_id: c.id, inputs: [], orders: [] } : null, error: null };
  };
  const as = async (userId) => (await startSession(signIn, { userId, now: now() })).cookie.split(";")[0], deps = { env: ENV, db, signIn, store, now, client: standIn(docs) };
  const one = await serverOf(deps), two = await serverOf({ ...deps, base: one.url });
  return { db, store, signIn, now, one, two, url: one.url, a: await as("ua"), b: await as("ub"), staff: await as("us"), nobody: await as("un"), keys: () => db.store.intake_tokens.filter((t) => t.purpose === "mcp"), end: async () => { await one.end(); await two.end(); } };
}
before(async () => { console.error = (...x) => logs.push(x.join(" ")); w = await world(); });
after(async () => { console.error = real; await w.end(); });
beforeEach(() => { resetLimits(); clock = 0; });
const tool = async (app, key, at) => { const r = await app.call("tools/call", { name: "describe", arguments: {} }, key, at); return { status: r.status, said: await r.text() }; };
/** Whose business the connector says it is. */
const whose = async (app, key) => (await (await app.call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }, key)).json()).result.instructions;
/** Allowed, with the code in hand. */
const allowed = async (cookie = w.a, opts) => { const app = appOf(w.url, opts); await app.begin(); const r = await app.answer(cookie); return { app, code: r.back.code, r }; };

test("from the 401 to a tool call, as the documents have it, with no key seen on the way", async () => {
  const app = appOf(w.url), first = await app.begin();
  assert.equal(first.status, 401);
  assert.equal(first.resource.resource, `${w.url}/mcp`);
  assert.deepEqual(await (await fetch(`${w.url}/.well-known/oauth-protected-resource`)).json(), first.resource);
  const m = first.meta;
  assert.equal(m.issuer, w.url);
  assert.deepEqual([m.code_challenge_methods_supported, m.token_endpoint_auth_methods_supported, m.client_id_metadata_document_supported, m.registration_endpoint, m.scopes_supported], [["S256"], ["none"], true, undefined, undefined]);
  assert.equal((await app.look(null)).state, "signin", "signed out, the page asks them to sign in, and says nothing of who asks");
  const page = await app.look(w.a);
  assert.deepEqual([page.state, page.host, page.name, page.back, page.here, page.business], ["ask", "claude.ai", "Claude", "claude.ai", false, "Harrow Test Racking"]);
  const r = await app.answer(w.a);
  assert.ok(r.to.startsWith(`${BACK}?`));
  assert.deepEqual([r.back.state, r.back.iss], [app.state, m.issuer]);
  const got = await app.swap(r.back.code);
  assert.deepEqual([got.status, got.token_type, got.refresh_token, got.headers.get("cache-control")], [200, "Bearer", undefined, "no-store"]);
  assert.match(got.access_token, /^hbr_app_[A-Za-z0-9_-]{32}$/);
  assert.equal((await w.store.llmState(A)).seen, null, "allowed, and not used yet");
  const used = await tool(app, got.access_token);
  assert.equal(used.status, 200); assert.match(await whose(app, got.access_token), /connected to Harrow Test Racking/);
  assert.ok((await w.store.llmState(A)).seen, "its first call is what the open panel waits for");
  const kept = JSON.stringify([w.db.store, w.signIn.t, await w.store.recent(A)]);
  assert.ok(!kept.includes(got.access_token) && !kept.includes(r.back.code.split(".")[1]), "neither the key nor the code is kept, only their hashes");
});

test("allowed on one server and swapped on another that shares only the database", async () => {
  const { app, code } = await allowed(), got = await app.swap(code, {}, `${w.two.url}/connect/token`);
  assert.equal(got.status, 200);
  assert.equal((await tool(app, got.access_token, `${w.two.url}/mcp`)).status, 200);
});

test("the app is said by the name it signed in with, and by none once a key is made by hand or two different ones are on", async () => {
  const x = await world(), name = () => x.store.llmApp(A); assert.equal(await name(), null);
  const claude = appOf(x.url), code = appOf(x.url, { id: CODE, back: "http://localhost:51234/callback" });
  await claude.connect(x.a); assert.equal(await name(), "Claude"); await code.connect(x.a); assert.equal(await name(), "Claude"); assert.equal(await x.store.llmApp(B), null);
  await x.store.log({ client_id: B, at: x.now().toISOString(), trigger: "owner", what: "mcp_key", detail: { app: "chatgpt.com" } }); assert.equal(await x.store.llmApp(B), "ChatGPT");
  await claude.connect(x.b); assert.equal(await x.store.llmApp(B), null, "either may have written it");
  await mcpAnswer({ db: x.db, store: x.store, clientId: A, body: { do: "key" }, now: x.now() }); assert.equal(await name(), null, "a link says nothing of who uses it"); await x.end();
});

test("Claude and Claude Code are both connected, neither turns the other off, a key made by hand stays, and one press turns off all", async () => {
  await mcpAnswer({ db: w.db, store: w.store, clientId: A, body: { do: "off" }, now: w.now() });
  const made = (await mcpAnswer({ db: w.db, store: w.store, clientId: A, body: { do: "key" }, now: w.now() })).body.mcp.link.split("/mcp/")[1];
  const claude = appOf(w.url), code = appOf(w.url, { id: CODE, back: "http://localhost:51234/callback" });
  const k1 = await claude.connect(w.a), k2 = await code.connect(w.a);
  for (const k of [made, k1, k2]) assert.equal((await tool(claude, k)).status, 200);
  assert.equal((await tool(claude, null, `${w.url}/mcp/${made}`)).status, 200, "an old link goes on working");
  const again = (await mcpAnswer({ db: w.db, store: w.store, clientId: A, body: { do: "key" }, now: w.now() })).body.mcp.link.split("/mcp/")[1];
  assert.deepEqual([(await tool(claude, made)).status, (await tool(claude, again)).status, (await tool(claude, k1)).status], [401, 200, 200], "a new key by hand replaces only the old one by hand");
  assert.equal((await claude.giveBack(k1)).status, 200);
  assert.deepEqual([(await tool(claude, k1)).status, (await tool(claude, k2)).status], [401, 200], "an app that disconnects gives back its own");
  await mcpAnswer({ db: w.db, store: w.store, clientId: A, body: { do: "off" }, now: w.now() });
  for (const k of [again, k2]) assert.equal((await tool(claude, k)).status, 401);
});

test("a code used twice: refused, and what it gave is turned off", async () => {
  const { app, code } = await allowed(), first = await app.swap(code);
  assert.equal((await tool(app, first.access_token)).status, 200);
  const again = await app.swap(code, {}, `${w.two.url}/connect/token`);
  assert.deepEqual([again.status, again.error, again.access_token], [400, "invalid_grant", undefined]);
  assert.equal((await tool(app, first.access_token)).status, 401);
});

test("a code used many times in the same moment gives one key", async () => {
  const { app, code } = await allowed(), all = await Promise.all([...Array(8)].map((_, i) => app.swap(code, {}, `${i % 2 ? w.two.url : w.url}/connect/token`)));
  assert.equal(all.filter((r) => r.access_token).length, 1);
});

test("a code used late, by another app, with a wrong, missing or short verifier, or sent back elsewhere", async () => {
  const wrong = [["late", {}, CODE_MS + 1000], ["another app", { client_id: CODE }], ["a wrong verifier", { code_verifier: "x".repeat(43) }], ["a missing verifier", { code_verifier: null }], ["a short verifier", { code_verifier: "short" }],
    ["the challenge as the verifier", { code_verifier: "challenge" }], ["another address", { redirect_uri: "https://claude.ai/elsewhere" }], ["another resource", { resource: "https://other.example/mcp" }], ["no such grant", { grant_type: "client_credentials" }], ["a code of nobody's", { code: `${A}.${"x".repeat(43)}` }], ["no code", { code: "nonsense" }]];
  for (const [what, more, late = 0] of wrong) {
    const before = w.keys().length, { app, code } = await allowed();
    if (more.code_verifier === "challenge") more.code_verifier = new URLSearchParams(app.asked).get("code_challenge");
    clock = late;
    const r = await app.swap(code, more);
    clock = 0;
    assert.equal(r.status, 400, what); assert.equal(r.access_token, undefined, what);
    assert.match(r.error, /^(invalid_grant|invalid_request|invalid_target|unsupported_grant_type)$/, what);
    assert.equal(w.keys().length, before, what);
  }
  const { app, code } = await allowed();
  await app.swap(code, { code_verifier: "x".repeat(43) });
  assert.equal((await app.swap(code)).error, "invalid_grant", "a wrong guess spends the code");
  const twice = await fetch(app.meta.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=authorization_code&code=a&code=b&client_id=c&code_verifier=d" });
  assert.equal((await twice.json()).error, "invalid_request", "a field said twice");
  assert.equal((await (await fetch(app.meta.token_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).json()).error, "invalid_request");
});

test("plain, no challenge, another resource, or a word said twice: the page says no, and nobody is sent anywhere", async () => {
  for (const more of [{ code_challenge_method: "plain" }, { code_challenge_method: "" }, { code_challenge: "" }, { code_challenge: "short" }, { response_type: "token" }, { resource: "https://other.example/mcp" }]) {
    const app = appOf(w.url); await app.begin(more);
    const r = await app.look(w.a), p = await app.answer(w.a, { seal: (await allowedSeal()) });
    assert.deepEqual([r.state, r.say, p.status, p.to], ["no", SAID.bad, 400, undefined], JSON.stringify(more));
  }
  const app = appOf(w.url); await app.begin();
  assert.equal((await app.look(w.a, `${app.asked}&redirect_uri=${encodeURIComponent("https://evil.example/")}`)).say, SAID.bad);
  assert.equal((await app.look(w.a, "x".repeat(7000))).say, SAID.bad);
});
const allowedSeal = async () => { const app = appOf(w.url); await app.begin(); return (await app.look(w.a)).seal; };

test("sent back only to exactly an address in the app's own file", async () => {
  const no = [`${BACK}/`, `${BACK}/more`, `${BACK}?next=https://evil.example`, `${BACK}#x`, "https://claude.ai/api/mcp/../mcp/auth_callback", "https://claude.ai:8443/api/mcp/auth_callback", "https://claude.ai@evil.example/api/mcp/auth_callback", "https://user@claude.ai/api/mcp/auth_callback",
    "https://evil.example/api/mcp/auth_callback", "https://claude.ai.evil.example/api/mcp/auth_callback", "http://claude.ai/api/mcp/auth_callback", "//claude.ai/api/mcp/auth_callback", "javascript:alert(1)", "data:text/html,x", "/app", "http://localhost/callback", `${BACK}\\@evil.example`, `${BACK}%0d%0aLocation:x`, "HTTPS://CLAUDE.AI/api/mcp/auth_callback"];
  for (const back of no) { const app = appOf(w.url, { back }); await app.begin(); const r = await app.answer(w.a, { seal: await allowedSeal() }); assert.deepEqual([r.status, r.say, r.to], [400, SAID.back, undefined], back); }
  for (const back of ["http://localhost:1/callback", "http://localhost/callback", "http://127.0.0.1:65535/callback"]) { const app = appOf(w.url, { id: CODE, back }); await app.begin(); const p = await app.look(w.a); assert.deepEqual([p.state, p.here, p.name], ["ask", true, "Claude Code"], back); }
  for (const back of ["http://localhost:3000/callback/x", "http://localhost:3000/", "http://localhost:3000/callback?x=1", "http://localhost:99999/callback", "http://localhost:0/callback", "http://localhost.evil.example/callback", "http://localhost:80@evil.example/callback", "http://user@localhost:3000/callback", "http://127.0.0.2:3000/callback", "http://[::1]:3000/callback", "https://localhost:3000/callback", "http://0.0.0.0:3000/callback", "http://127.1:3000/callback", "http://192.168.0.1:3000/callback"]) {
    const app = appOf(w.url, { id: CODE, back }); await app.begin(); assert.equal((await app.look(w.a)).state, "no", back);
  }
});

test("an answer pressed from another site, from a frame's origin, signed out, by staff, or meant for another business gives nothing", async () => {
  const app = appOf(w.url); await app.begin();
  const { seal } = await app.look(w.a), before = w.signIn.t.challenges.length;
  for (const [what, cookie, more, status] of [["another site's form", w.a, { origin: "https://evil.example" }, 403], ["no origin", w.a, { origin: "" }, 403], ["an opaque frame", w.a, { origin: "null" }, 403], ["said to be cross-site", w.a, { "sec-fetch-site": "cross-site" }, 403],
    ["signed out", null, {}, 401], ["staff", w.staff, {}, 403], ["a sign-in with no business", w.nobody, {}, 403], ["another owner, on this owner's page", w.b, {}, 409]]) {
    const r = await app.answer(cookie, { seal, headers: more });
    assert.deepEqual([r.status, r.to], [status, undefined], what);
  }
  assert.equal((await app.answer(w.a, { seal: "" })).status, 409, "a page that never asked");
  assert.equal((await app.look(w.staff)).say, SAID.staff);
  assert.equal(w.signIn.t.challenges.length, before);
  assert.equal((await fetch(`${w.url}/api/connect?${new URLSearchParams({ at: "answer", do: "allow", asked: app.asked, seal })}`, { headers: { cookie: w.a } })).status, 404, "nothing is given to a link followed");
});

test("the page cannot be put in a frame, and leaves its opener able to hear it finish", () => {
  const h = Object.fromEntries(JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).headers.find((x) => x.source === "/connect").headers.map((x) => [x.key, x.value]));
  assert.match(h["Content-Security-Policy"], /frame-ancestors 'none'/); assert.match(h["Content-Security-Policy"], /script-src 'self';/); assert.equal(h["X-Frame-Options"], "DENY"); assert.equal(h["Referrer-Policy"], "no-referrer");
  // Claude opens this page in a window of its own and waits for it to come back: this header would cut the two apart
  assert.equal(h["Cross-Origin-Opener-Policy"], undefined);
});

test("No goes back as a no, and the app's own state goes back unchanged, or not at all when it sent none", async () => {
  const app = appOf(w.url); await app.begin();
  const r = await app.answer(w.a, { how: "no" });
  assert.deepEqual([r.back.error, r.back.state, r.back.code], ["access_denied", app.state, undefined]);
  const odd = "a&code=stolen#x\r\nSet-Cookie: y=<b>"; await app.begin({ state: odd });
  const o = await app.answer(w.a); assert.equal(o.back.state, odd); assert.equal(new URL(o.to).searchParams.getAll("code").length, 1); assert.match(o.back.code, /^[0-9a-f-]{36}\./);
  await app.begin({ state: "" }); assert.equal((await app.answer(w.a)).back.state, undefined);
});

test("one business's key reads that business and no other, and one owner's code is not another's", async () => {
  const mine = appOf(w.url), theirs = appOf(w.url), a = await mine.connect(w.a), b = await theirs.connect(w.b);
  const [x, y] = [await whose(mine, a), await whose(theirs, b)];
  assert.match(x, /Harrow Test Racking/); assert.doesNotMatch(x, /Juniper/); assert.match(y, /Juniper Test Millwork/); assert.doesNotMatch(y, /Harrow/);
  const code = (await allowed(w.a)).code; assert.equal((await theirs.swap(code)).error, "invalid_grant", "one app's code with another's verifier");
});

test("a key given by signing in is refused in an address, and a made-up one anywhere", async () => {
  const app = appOf(w.url), key = await app.connect(w.a);
  for (const at of [`${w.url}/mcp/${key}`, `${w.url}/api/mcp?k=${key}`]) assert.equal((await tool(app, null, at)).status, 401, at);
  assert.equal((await tool(app, key)).status, 200);
  assert.equal((await tool(app, `hbr_app_${"x".repeat(32)}`)).status, 401);
});

test("a name made to look like ours or to carry HTML is not shown, and nothing from the app is ever markup", async () => {
  const named = (client_name, host = "other.example") => { const id = `https://${host}/app.json`; return { id, docs: { [id]: { client_id: id, client_name, redirect_uris: [`https://${host}/back`] } }, back: `https://${host}/back` }; };
  for (const name of ["Hubricon", "HUBRIC0N Support", "Hubr1con", "H u b r i c o n", "Hubrlcon", "<b>Claude</b>", "Claude\u202Eevil", "Сlaude", "Claude\nAllow", "x".repeat(60), 7, null]) {
    const n = named(name); assert.equal((await standIn(n.docs)(n.id)).name, null, String(name));
  }
  const html = askPage({ host: "a.example<script>", name: "\"><img src=x onerror=1>", back: "<i>", business: "Nuts & <b>Bolts</b>", here: false }) + noPage("<script>");
  assert.doesNotMatch(html, /<script|<img|<i>|<b>/);
  assert.match(askPage({ host: "evil.example", name: "Claude", back: "evil.example", business: "Harrow" }), /Connect <span class="cn-host">evil\.example<\/span> to Harrow[\s\S]*It calls itself “Claude”/, "its address is what it is known by");
  assert.match(askPage({ host: "claude.ai", name: "Claude Code", back: "localhost", here: true, business: "Harrow" }), /a program on this computer \(localhost\)\. Press it only if you started this yourself just now/);
  for (const text of [html, askPage({ host: "claude.ai", name: "Claude", back: "localhost", here: true, business: "Harrow" })]) assert.doesNotMatch(text.replace(/<[^>]+>/g, " "), /[–—!]|\brecords?\b/i);
});

test("no code, key, verifier or secret is ever written to a log", async () => {
  const { app, code } = await allowed(), rpc = w.db.rpc;
  w.db.rpc = async (name, args) => (name === "mcp_connect_key" ? { data: null, error: { message: "the database is down" } } : rpc(name, args));
  const r = await app.swap(code); w.db.rpc = rpc;
  assert.deepEqual([r.status, r.error], [500, "server_error"]);
  assert.ok(logs.some((l) => /the database is down/.test(l)));
  const all = logs.join("\n") + JSON.stringify(await w.store.recent(A));
  for (const x of [code, code.split(".")[1], app.verifier, "hbr_app_", ENV.SIGN_IN_SECRET]) assert.ok(!all.includes(x));
});

test("before the database step: the first LLM connects, and a second is told plainly instead of cutting it off", async () => {
  const o = await world({ old: true });
  try {
    const one = appOf(o.url), k = await one.connect(o.a);
    assert.equal((await tool(one, k)).status, 200);
    const two = appOf(o.url, { id: CODE, back: "http://localhost:4000/callback" }); await two.begin();
    assert.deepEqual([(await two.look(o.a)).say, (await two.answer(o.a, { seal: (await one.look(o.b)).seal })).to], [SAID.busy, undefined]);
    assert.equal((await tool(one, k)).status, 200, "the first is still on");
  } finally { await o.end(); }
});

test("switched off, or asked too often, it says so", async () => {
  const off = await serverOf({ env: {}, db: null, signIn: null, store: null });
  try { assert.equal((await (await fetch(`${off.url}/api/connect?at=ask`)).json()).say, SAID.off); } finally { await off.end(); }
  const app = appOf(w.url); await app.begin();
  let last; for (let i = 0; i < 61; i++) last = await app.look(w.a);
  assert.deepEqual([last.status, last.say], [429, SAID.many]);
});
