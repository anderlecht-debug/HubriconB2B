/**
 * GitHub, as our one GitHub App talks to it (docs/build/BUILDER.md, section 12). What is asked, and when, is lib/owner_github.js. Everything goes through
 * send(): two fixed hosts, a time limit, no redirect followed, and an error that holds a status and never what was sent or said.
 *
 *   githubOn(env)                        OWNER_GITHUB is exactly "on" and the app's four settings are all there
 *   authorizeUrl(env, { state, verifier, back }), installUrl(env)       where the owner goes. back: the page GitHub brings them back to
 *   reachable(how, { code, verifier, back })    -> null where the app is on no account of theirs, or { private: [{ installation, id, name }], public: [name], more }
 *                                        what the person who came back may write to and the app is let into. Their token lives in this one call
 *   repoOf(how, { installation, repo })  -> { id, name, url, branch, calls } as it stands now, by its number, so one that was renamed is still found.
 *                                        calls: what may be done in it with a token good for that one repository and its contents
 *       calls.head() -> { commit, tree } or null where it is empty      calls.start(text)   the first file of an empty one
 *       calls.tree(sha) -> [{ path, type, mode, sha, size }]            calls.text(sha)     one file, or null where it isn't plain text
 *       calls.write({ head, entries, message }) -> the new commit's id, or null where the branch moved meanwhile. Never forced
 *   how: { env, fetch, now, until }     until: when all of it has to be over, by performance.now()
 *   GitHubError                          why: "silent", "limited", "ours", "gone", "public", "refused", "large", "lapsed" (words for each in lib/owner_github.js)
 *
 * From GitHub's documents, read 2027-01-01 (docs.github.com): an app signs in as itself with a JWT of at most ten minutes, then asks for an installation
 * token, which can be held to one repository and one permission and lasts an hour. An installation_id in an address can be made up by anybody. About 80
 * requests a minute may write, so a save sends its files inside the tree, in one request, and not one by one.
 */
import { createHash, createSign } from "node:crypto";

const API = "https://api.github.com", WEB = "https://github.com", TOKENS = `${WEB}/login/oauth/access_token`;
const EACH_MS = 10_000, PAGES = 5, PAGE = 100;
/** How much of the files one request carries. */
const TREE_MOST = 1_500_000;
const SLUG = /^[a-z0-9][a-z0-9-]{0,60}$/i, NAME = /^[\w.-]{1,100}\/[\w.-]{1,100}$/;

export class GitHubError extends Error { constructor(why, at = "") { super(`GitHub: ${why}${at ? `, ${at}` : ""}`); this.name = "GitHubError"; this.why = why; } }
export const githubOn = (env) => env?.OWNER_GITHUB === "on" && SLUG.test(env.GITHUB_APP_SLUG ?? "") && Boolean(env.GITHUB_APP_CLIENT_ID && env.GITHUB_APP_SECRET && env.GITHUB_APP_KEY);
export const installUrl = (env) => `${WEB}/apps/${env.GITHUB_APP_SLUG}/installations/new`;
export const authorizeUrl = (env, { state, verifier, back }) => `${WEB}/login/oauth/authorize?${new URLSearchParams({ client_id: env.GITHUB_APP_CLIENT_ID, redirect_uri: back, state, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" })}`;

/** { status, data }. Anything but an answer of GitHub's is "silent". */
async function send(how, method, address, { token = null, body = null } = {}) {
  const at = new URL(address); if (address !== TOKENS && at.origin !== API) throw new Error("not sent: that isn't GitHub");
  const left = Math.min(EACH_MS, Math.floor((how.until ?? Infinity) - performance.now())); if (left <= 0) throw new GitHubError("silent", "out of time");
  let status, data;
  try {
    const r = await (how.fetch ?? fetch)(address, { method, redirect: "manual", signal: AbortSignal.timeout(left),
      headers: { accept: at.origin === API ? "application/vnd.github+json" : "application/json", "user-agent": "Hubricon", ...(at.origin === API ? { "x-github-api-version": "2022-11-28" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    ({ status } = r); if (status === 429 || (status === 403 && (r.headers.get("retry-after") || r.headers.get("x-ratelimit-remaining") === "0"))) throw new GitHubError("limited");
    data = await r.json().catch(() => null);
  } catch (err) { throw err instanceof GitHubError ? err : new GitHubError("silent"); }
  if (status >= 500) throw new GitHubError("silent", String(status));
  return { status, data };
}
const good = ({ status, data }, what) => { if (status < 200 || status > 299 || !data) throw new GitHubError([403, 404, 410].includes(status) ? "gone" : status === 401 ? "ours" : "refused", `${what} ${status}`); return data; };

/** The app's own word for itself, good for nine minutes. */
function signed({ env, now }) {
  const at = Math.floor(now().getTime() / 1000), part = (x) => Buffer.from(JSON.stringify(x)).toString("base64url"), text = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iat: at - 60, exp: at + 480, iss: env.GITHUB_APP_CLIENT_ID })}`;
  // a key that can't be read says nothing of itself
  try { return `${text}.${createSign("RSA-SHA256").update(text).sign(env.GITHUB_APP_KEY.replace(/\\n/g, "\n"), "base64url")}`; } catch { throw new GitHubError("ours", "the app's key can't be read"); }
}

/** Every page of a list, and whether there was more than is read. */
async function every(how, token, path, key) {
  const out = [];
  for (let page = 1; page <= PAGES; page += 1) { const xs = good(await send(how, "GET", `${API}${path}?per_page=${PAGE}&page=${page}`, { token }), key)[key] ?? []; out.push(...xs); if (xs.length < PAGE) return { out, more: false }; }
  return { out, more: true };
}

export async function reachable(how, { code, verifier, back }) {
  const { env } = how, { data } = await send(how, "POST", TOKENS, { body: { client_id: env.GITHUB_APP_CLIENT_ID, client_secret: env.GITHUB_APP_SECRET, code, redirect_uri: back, code_verifier: verifier } }), token = data?.access_token;
  if (typeof token !== "string" || !token) throw new GitHubError(data?.error === "incorrect_client_credentials" ? "ours" : "lapsed");
  const mine = (await every(how, token, "/user/installations", "installations")).out.filter((i) => i.app_slug === env.GITHUB_APP_SLUG && Number.isInteger(i.id) && !i.suspended_at);
  if (!mine.length) return null;
  const found = { private: [], public: [], more: false };
  for (const i of mine) {
    const { out, more } = await every(how, token, `/user/installations/${i.id}/repositories`, "repositories"); found.more ||= more;
    // one they may only read isn't theirs to have written in
    for (const r of out) if (Number.isInteger(r.id) && NAME.test(r.full_name ?? "") && !r.archived && r.permissions?.push === true) { if (r.private === true) found.private.push({ installation: i.id, id: r.id, name: r.full_name }); else found.public.push(r.full_name); }
  }
  return found;
}

export async function repoOf(how, { installation, repo }) {
  const got = await send(how, "POST", `${API}/app/installations/${Number(installation)}/access_tokens`, { token: signed(how), body: { repository_ids: [repo], permissions: { contents: "write" } } });
  // 422: the app is on the account still, and no longer let into this repository
  if (got.status === 422) throw new GitHubError("gone", "token 422");
  const { token } = good(got, "token"), r = (good(await send(how, "GET", `${API}/installation/repositories?per_page=${PAGE}`, { token }), "repository").repositories ?? []).find((x) => x.id === repo);
  if (!r || !NAME.test(r.full_name ?? "") || typeof r.default_branch !== "string") throw new GitHubError("gone", "not among them");
  if (r.private !== true) throw new GitHubError("public");
  const at = `${API}/repos/${r.full_name}`, branch = r.default_branch.split("/").map(encodeURIComponent).join("/"), ask = (method, path, body) => send(how, method, `${at}${path}`, { token, body });
  const calls = {
    async head() {
      const ref = await ask("GET", `/git/ref/heads/${branch}`);
      // an empty repository has no branch yet: GitHub says 409 of it, and 404 of a branch that isn't there
      if ([404, 409].includes(ref.status)) return null;
      const commit = good(ref, "ref").object.sha; return { commit, tree: good(await ask("GET", `/git/commits/${commit}`), "commit").tree.sha };
    },
    async start(text) { const r_ = await ask("PUT", "/contents/README.md", { message: "Start", content: Buffer.from(text).toString("base64"), branch: r.default_branch }); if (![409, 422].includes(r_.status)) good(r_, "first file"); },
    async tree(sha) { const t = good(await ask("GET", `/git/trees/${sha}`), "tree"); if (t.truncated) throw new GitHubError("large"); return t.tree; },
    async text(sha) { const b = good(await ask("GET", `/git/blobs/${sha}`), "file"); try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(Buffer.from(b.content, "base64")); } catch { return null; } },
    async write({ head, entries, message }) {
      const parts = [[]]; let size = 0, tree = head.tree;
      for (const e of entries) { const n = e.content?.length ?? 0; if (size && size + n > TREE_MOST) { parts.push([]); size = 0; } parts.at(-1).push(e); size += n; }
      for (const part of parts) tree = good(await ask("POST", "/git/trees", { base_tree: tree, tree: part }), "new tree").sha;
      const { sha } = good(await ask("POST", "/git/commits", { message, tree, parents: [head.commit] }), "new commit"), moved = await ask("PATCH", `/git/refs/heads/${branch}`, { sha, force: false });
      if (moved.status === 409 || moved.status === 422) { if ((await calls.head())?.commit === head.commit) throw new GitHubError("refused", "its own rules"); return null; }
      good(moved, "branch"); return sha;
    },
  };
  return { id: r.id, name: r.full_name, url: `${WEB}/${r.full_name}`, branch: r.default_branch, calls };
}
