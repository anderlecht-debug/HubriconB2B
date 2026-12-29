// Stand-ins for the tests of an LLM signing in (lib/connect.js): our servers over real HTTP, behind the addresses vercel.json gives them, and
// an app that follows the documents from the 401 to a tool call, as Claude does. Nothing here reaches past this machine.
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { handleConnect } from "./connect.js";
import { ClientError, checked } from "./client_document.js";
import { handleMcp } from "./mcp/routes.js";
import { ownerOfSession } from "./owner_route.js";
import { SlidingWindow } from "./ratelimit.js";

const VERCEL = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
export const CLAUDE = "https://claude.ai/oauth/mcp-oauth-client-metadata", CODE = "https://claude.ai/oauth/claude-code-client-metadata", BACK = "https://claude.ai/api/mcp/auth_callback";
/** The two files as claude.ai served them on 2026-12-29, and an app that is somebody else's. */
export const DOCS = {
  [CLAUDE]: { client_id: CLAUDE, client_name: "Claude", client_uri: "https://claude.ai", redirect_uris: [BACK], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" },
  [CODE]: { client_id: CODE, client_name: "Claude Code", client_uri: "https://claude.ai", redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], application_type: "native", token_endpoint_auth_method: "none" },
  "https://other.example/app.json": { client_id: "https://other.example/app.json", client_name: "Other", redirect_uris: ["https://other.example/back"] },
};
export const standIn = (docs = DOCS) => async (id) => { if (!docs[id]) throw new ClientError("Hubricon couldn't check who that is."); return checked(id, new URL(id), docs[id]); };

/** One of our servers, with nothing in it another one shares but the database it is handed. */
export async function serverOf({ env, db, signIn, store, now = () => new Date(), client = standIn(), mcp = {}, base = null }) {
  const at = {}, wide = () => new SlidingWindow({ limit: 1e6, windowMs: 1000 });
  const server = http.createServer(async (req, res) => {
    const parts = []; for await (const c of req) parts.push(c);
    const u = new URL(req.url, at.url), to = VERCEL.rewrites.find((r) => r.source === u.pathname)?.destination, link = /^\/mcp\/(.+)$/.exec(u.pathname);
    const path = link ? `/api/mcp?k=${link[1]}` : to ? to + (u.search ? (to.includes("?") ? "&" : "?") + u.search.slice(1) : "") : req.url;
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
    const r = new Request(at.url + path, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(parts) }), e = { ...env, INTAKE_BASE_URL: base ?? at.url };
    const out = path.startsWith("/api/connect") ? await handleConnect(r, { env: e, db, signIn, store, who: (q, t) => ownerOfSession(db, signIn, q, t), client, now })
      : path.startsWith("/api/mcp") ? await handleMcp(r, { env: e, makeDb: () => db, now, limiter: wide(), ipLimiter: wide(), ...mcp }) : new Response("Not here.", { status: 404 });
    res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  at.url = `http://127.0.0.1:${server.address().port}`;
  return { url: at.url, end: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}

const form = (o) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o) });
/** An app: begin() finds its way from the 401, answer() is the owner pressing on our page, swap() its code for a key, call() a tool. */
export function appOf(url, { id = CLAUDE, back = BACK } = {}) {
  const verifier = randomBytes(32).toString("base64url"), state = randomBytes(12).toString("base64url"), a = { verifier, state, id, back, meta: null };
  a.call = (method, params, key, at = `${url}/mcp`) => fetch(at, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  a.begin = async (more = {}) => {
    const first = await a.call("initialize", {});
    const where = /resource_metadata="([^"]+)"/.exec(first.headers.get("www-authenticate"))[1];
    a.resource = await (await fetch(where)).json();
    a.meta = await (await fetch(`${a.resource.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
    a.asked = new URLSearchParams({ response_type: "code", client_id: id, redirect_uri: back, state, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", resource: a.resource.resource, ...more }).toString();
    return { status: first.status, ...a };
  };
  a.look = async (cookie, asked = a.asked) => { const r = await fetch(`${url}/api/connect?${new URLSearchParams({ at: "ask", asked })}`, { headers: cookie ? { cookie } : {} }); return { status: r.status, ...(await r.json()) }; };
  a.answer = async (cookie, { asked = a.asked, seal, how = "allow", headers = {} } = {}) => {
    const r = await fetch(`${url}/api/connect?at=answer`, { method: "POST", headers: { "content-type": "application/json", origin: url, ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify({ do: how, asked, seal: seal ?? (await a.look(cookie, asked)).seal }) }), said = await r.json();
    return { status: r.status, ...said, back: said.to ? Object.fromEntries(new URL(said.to).searchParams) : null };
  };
  a.swap = async (code, more = {}, at = a.meta.token_endpoint) => {
    const o = { grant_type: "authorization_code", code, redirect_uri: back, client_id: id, code_verifier: verifier, resource: a.resource.resource, ...more };
    const r = await fetch(at, form(Object.fromEntries(Object.entries(o).filter(([, v]) => v != null))));
    return { status: r.status, headers: r.headers, ...(await r.json()) };
  };
  a.giveBack = (key) => fetch(a.meta.revocation_endpoint, form({ token: key }));
  /** All of it: the key an owner's Allow gives this app. */
  a.connect = async (cookie) => { await a.begin(); const { back: b } = await a.answer(cookie); return (await a.swap(b.code)).access_token; };
  return a;
}
