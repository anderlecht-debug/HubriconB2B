/**
 * An owner's own LLM connects by signing in (docs/build/SIGN_IN.md, "Their LLM signs in"): they paste one address into it, it opens
 * /connect here, and they press Allow. It follows the MCP authorization specification of 2026-07-28 and what Anthropic documents for Claude
 * (claude.com/docs/connectors/building/authentication). Only what those need is here: no refresh token, no scopes, no registering.
 *
 *   handleConnect(request, { env, db, signIn, store, who, client, now })   api/connect.js; vercel.json sends each address here as ?at=
 *     GET  resource   /.well-known/oauth-protected-resource[/mcp]    what /mcp is, and who signs people in to it: we do
 *     GET  server     /.well-known/oauth-authorization-server        where to ask, and how
 *     GET  ask        what the page says: { state: "ask" | "signin" | "no", ... }. Nothing is fetched for anyone signed out
 *     POST answer     { do: "allow" | "no", asked, seal }            from our own page, by the signed-in owner: { to }
 *     POST token      an allowed app swaps its code for its key
 *     POST revoke     an app gives its key back
 *
 * A code is one row of sign_in_challenges, taken once in one statement, so it holds on any number of servers. The row keeps the code's
 * hash and what it was given for (the app, the address it went back to, the business, the app's own challenge), and is good for two minutes. Its
 * purpose is "login", which nothing but its own id takes, and what it holds is no passkey challenge, so it opens nothing else.
 *
 * What an app gets is a connector key of its own (lib/mcp/keys.js), kept as its hash in the same table as every other, so each tool,
 * limit, log line and "turn off" works on it unchanged. It is worked out from the code and SIGN_IN_SECRET, so a code shown twice names the key
 * to turn off without that key ever being kept.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { siteBase } from "./checkout.js";
import { ClientError, knownClient, returnsTo } from "./client_document.js";
import { hashKey, signedInKey } from "./mcp/keys.js";
import { SlidingWindow, clientIp } from "./ratelimit.js";
import { fromOurPage } from "./sign_in_server.js";
import { isMissingFunction } from "./token.js";

export const CODE_MS = 2 * 60e3;
/** As long as a key made by hand lasts (mcp_issue_key). Turning it off holds from the next call, so nothing waits for this. */
export const KEY_DAYS = 400;
const MAX_ASKED = 6000, MAX_FORM = 8000, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, CODE = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/;

const LIMITS = { page: new SlidingWindow({ limit: 60, windowMs: 15 * 60e3 }), app: new SlidingWindow({ limit: 600, windowMs: 60e3 }) };
export const resetLimits = () => { for (const l of Object.values(LIMITS)) l.hits.clear(); };

export const SAID = {
  bad: "That link is not one Hubricon can use. Go back to your LLM and connect again.",
  back: "That app asked to be sent somewhere it isn't allowed to be. Nothing was connected.",
  staff: "Only the owner can connect an LLM. Ask them to do it from their own sign-in.",
  none: "There is no business on this sign-in.",
  other: "You are signed in to another business now. Open the link from your LLM again.",
  busy: "Your business has an LLM connected with a key. Turn that off in Hubricon, under Your LLM, then connect this one.",
  many: "Too many tries from here. Wait a few minutes and try again.",
  off: "Connecting an LLM isn't switched on here yet.",
  didnt: "That didn't go through. Try it again in a minute.",
};

const json = (body, status = 200, more = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff", ...more } });
const refuse = (error, error_description, status = 400) => json({ error, error_description }, status, { pragma: "no-cache" });
const sha = (s) => createHash("sha256").update(s).digest();
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export const resourceOf = (env) => `${siteBase(env)}/mcp`;
export const resourceDocument = (env) => ({ resource: resourceOf(env), authorization_servers: [siteBase(env)], bearer_methods_supported: ["header"], resource_name: "Hubricon" });
export const serverDocument = (env, at = siteBase(env)) => ({
  issuer: at, authorization_endpoint: `${at}/connect`, token_endpoint: `${at}/connect/token`, revocation_endpoint: `${at}/connect/revoke`,
  response_types_supported: ["code"], response_modes_supported: ["query"], grant_types_supported: ["authorization_code"], code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"], revocation_endpoint_auth_methods_supported: ["none"],
  client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
});

/** Each named word once, as OAuth has it: a request that says one twice is refused. */
function once(params, names) {
  const out = {};
  for (const n of names) { const all = params.getAll(n); if (all.length > 1) return null; if (all.length && all[0] !== "") out[n] = all[0]; }
  return out;
}
/** Our own address for the connector, however its host is written. */
const ours = (resource, env) => { try { const u = new URL(resource); return !u.hash && !u.username && !u.password && u.href === new URL(resourceOf(env)).href; } catch { return false; } };

/** What the app asked for, all of it checked: { client, back, asked } or it throws ClientError. */
async function askOf(text, { env, client }) {
  if (typeof text !== "string" || text.length > MAX_ASKED) throw new ClientError(SAID.bad);
  const a = once(new URLSearchParams(text), ["response_type", "client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "resource"]);
  if (!a?.client_id || !a.redirect_uri) throw new ClientError(SAID.bad);
  const c = await client(a.client_id), back = returnsTo(c, a.redirect_uri);
  if (!back) throw new ClientError(SAID.back);
  // S256 always, and said: "plain", or no challenge at all, goes no further
  if (a.response_type !== "code" || a.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(a.code_challenge ?? "") || (a.resource && !ours(a.resource, env))) throw new ClientError(SAID.bad);
  return { client: c, back, asked: a };
}

const goBack = (asked, env, said) => {
  const u = new URL(asked.redirect_uri);
  for (const [k, v] of Object.entries({ ...said, ...(asked.state != null ? { state: asked.state } : {}), iss: siteBase(env) })) u.searchParams.set(k, v);
  return u.href;
};

/**
 * A key of its own for this app. Nothing else that is connected is touched (mcp_connect_key, 20261229000001). Before that step is in the
 * database, the older function would turn off what is on, so it is used only where nothing is.
 */
async function giveKey(db, { clientId, hash, app, on, at }) {
  let r = await db.rpc("mcp_connect_key", { p_client_id: clientId, p_token_hash: hash, p_app: app, p_expires_at: new Date(at.getTime() + KEY_DAYS * 864e5).toISOString() });
  if (isMissingFunction(r.error)) {
    if (on) return false;
    r = await db.rpc("mcp_issue_key", { p_client_id: clientId, p_token_hash: hash, p_label: `signed in: ${app}`.slice(0, 200) });
  }
  if (r.error) throw new Error(`keeping the key: ${r.error.message}`);
  return true;
}
const giveBack = async (db, hash) => { const { error } = await db.rpc("mcp_revoke_key", { p_token_hash: hash }); if (error && !isMissingFunction(error)) throw new Error(`mcp_revoke_key: ${error.message}`); return !error; };
/** Something is on, and connecting one more would turn it off. */
const wouldCut = async (db, store, clientId) => Boolean((await store.llmState(clientId))?.on) && !(await giveBack(db, "0".repeat(64)));

export async function handleConnect(request, { env = {}, db = null, signIn = null, store = null, who, client = (id) => knownClient(id), now = () => new Date() } = {}) {
  const url = new URL(request.url), at = url.searchParams.get("at"), get = request.method === "GET", post = request.method === "POST";
  if (get && at === "resource") return json(resourceDocument(env), 200, { "access-control-allow-origin": "*", "cache-control": "public, max-age=300" });
  if (get && at === "server") return json(serverDocument(env), 200, { "access-control-allow-origin": "*", "cache-control": "public, max-age=300" });
  const app = at === "token" || at === "revoke";
  if (!(get && at === "ask") && !(post && (app || at === "answer"))) return json({ say: "Not here." }, 404);
  if (!db || !signIn || !store || !env.SIGN_IN_SECRET) return app ? refuse("temporarily_unavailable", "Not switched on.", 503) : json({ state: "no", say: SAID.off }, 503);
  const time = now();
  if (!LIMITS[app ? "app" : "page"].hit(clientIp(request.headers), time.getTime()).ok) return app ? refuse("temporarily_unavailable", "Too many requests. Try again in a minute.", 429) : json({ state: "no", say: SAID.many }, 429);
  try {
    if (app) return await (at === "token" ? token : revoke)(request, { env, db, signIn, store, time });
    if (post && !fromOurPage(request)) return json({ state: "no", say: "Not from here." }, 403);
    const p = await who(request, time);
    if (!p) return json({ state: "signin" }, 401);
    if (!p.clientId) return json({ state: "no", say: SAID.none }, 403);
    if (p.seat?.role !== "owner") return json({ state: "no", say: SAID.staff }, 403);
    // the business the page named, so an answer pressed after signing in to another one is not taken for it
    const seal = createHmac("sha256", env.SIGN_IN_SECRET).update(`connect:${p.userId}:${p.clientId}`).digest("base64url");
    let body = null;
    if (post) { try { const t = await request.text(); body = t.length <= MAX_FORM ? JSON.parse(t) : null; } catch { body = null; } if (!body || !["allow", "no"].includes(body.do)) return json({ state: "no", say: SAID.bad }, 400); }
    if (post && !same(body.seal, seal)) return json({ state: "no", say: SAID.other }, 409);
    const { client: c, back, asked } = await askOf(post ? body.asked : url.searchParams.get("asked"), { env, client });
    if (body?.do === "no") return json({ to: goBack(asked, env, { error: "access_denied" }) });
    if (await wouldCut(db, store, p.clientId)) return json({ state: "no", say: SAID.busy }, 409);
    if (get) return json({ state: "ask", host: c.host, name: c.name, back: back.host, here: back.here, business: p.owner?.business || "your business", seal });
    const secret = randomBytes(32).toString("base64url");
    const id = await signIn.saveChallenge({ purpose: "login", user_id: p.userId, created_at: time.toISOString(), expires_at: new Date(time.getTime() + CODE_MS).toISOString(),
      challenge: JSON.stringify({ connect: 1, code: sha(secret).toString("hex"), app: c.id, back: asked.redirect_uri, s256: asked.code_challenge, business: p.clientId }) });
    return json({ to: goBack(asked, env, { code: `${id}.${secret}` }) });
  } catch (err) {
    if (err instanceof ClientError) return json({ state: "no", say: err.message }, 400);
    // never what was sent: a code or a key would be in it
    console.error(`connect: ${at}: ${err?.message ?? err}`);
    return app ? refuse("server_error", "That didn't go through. Try again in a minute.", 500) : json({ state: "no", say: SAID.didnt }, 500);
  }
}

/** The form an app posts, or the refusal. */
async function formOf(request, names) {
  if (!/^application\/x-www-form-urlencoded\b/i.test(request.headers.get("content-type") ?? "")) return null;
  const text = await request.text();
  return text.length <= MAX_FORM ? once(new URLSearchParams(text), names) : null;
}

async function token(request, { env, db, signIn, store, time }) {
  const f = await formOf(request, ["grant_type", "code", "redirect_uri", "client_id", "code_verifier", "resource"]);
  if (!f) return refuse("invalid_request", "Send each field once, form-encoded.");
  if (f.grant_type !== "authorization_code") return refuse("unsupported_grant_type", "Only authorization_code.");
  if (!f.code || !f.client_id || !f.code_verifier) return refuse("invalid_request", "code, client_id and code_verifier are needed.");
  if (f.resource && !ours(f.resource, env)) return refuse("invalid_target", `The resource is ${resourceOf(env)}.`);
  const gone = refuse("invalid_grant", "That code can't be used. Connect again."), [, id, secret] = CODE.exec(f.code) ?? [];
  if (!UUID.test(id ?? "")) return gone;
  const row = await signIn.challengeById(id);
  let g = null;
  try { g = JSON.parse(row?.challenge ?? "null"); } catch { /* a passkey's challenge, not one of ours */ }
  if (row?.purpose !== "login" || g?.connect !== 1 || !same(g.code, sha(secret).toString("hex"))) return gone;
  const key = signedInKey(env.SIGN_IN_SECRET, secret), hash = hashKey(key);
  // shown a second time: somebody else has it, so what it gave is turned off too (OAuth 2.1, 4.1.3)
  if (row.used_at) { await giveBack(db, hash); return gone; }
  // taken before it is looked at any closer: a wrong guess spends it
  if (!(await signIn.takeChallenge(id, "login", time.toISOString()))) return gone;
  const right = f.client_id === g.app && (f.redirect_uri == null || f.redirect_uri === g.back) && /^[A-Za-z0-9._~-]{43,128}$/.test(f.code_verifier) && same(sha(f.code_verifier).toString("base64url"), g.s256);
  if (!right) return gone;
  const on = Boolean((await store.llmState(g.business))?.on), u = new URL(g.app);
  if (!(await giveKey(db, { clientId: g.business, hash, app: u.hostname + u.pathname, on, at: time }))) return gone;
  // the line that says one is on, from which the open panel waits for its first call (lib/agent_store.js llmState)
  if (!on) await store.log({ client_id: g.business, at: time.toISOString(), trigger: "owner", what: "mcp_key", detail: { app: u.hostname } });
  // a second one beside it: which app it is, so software is never said to be written by the first (lib/agent_store.js llmApp)
  else await store.log({ client_id: g.business, at: time.toISOString(), trigger: "owner", what: "mcp_app", detail: { app: u.hostname } });
  return json({ access_token: key, token_type: "Bearer", expires_in: KEY_DAYS * 86400 }, 200, { pragma: "no-cache" });
}

/** RFC 7009: the same answer whether or not there was such a key. */
async function revoke(request, { db }) {
  const f = await formOf(request, ["token"]);
  if (!f?.token) return refuse("invalid_request", "Send the token, form-encoded.");
  if (!(await giveBack(db, hashKey(f.token)))) return refuse("temporarily_unavailable", "Not switched on.", 503);
  return json({});
}
