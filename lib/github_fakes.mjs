/**
 * A stand-in GitHub for the tests and the trial server (lib/github_app.js asks it what it would ask the real one): the same addresses, the same statuses
 * and bodies for what is used, a git of its own in memory, and nothing sent anywhere. Every name in it is invented.
 *
 *   fakeGitHub({ repos: [{ name, private, files, push }], installed, slug }) -> { env, fetch, asked, tokens, yes(address), repo(name), read(name), edit(name, files), commits(name), add, ... }
 *     files: null is an empty repository     installed: false until the owner puts the app on their account
 *     yes(address)     the owner says yes at the authorize page: the query GitHub brings them back with     asked: every request, [{ method, path, body }]
 *     now: the clock its tokens go by, the trial's own where there is one (scripts/trial/serve.mjs)
 *     down: "no" answers 502, "slow" never answers     before: a function run before the branch is moved, for a push that comes in between
 */
import { createHash, createVerify, generateKeyPairSync, randomBytes } from "node:crypto";

let pair = null;
const gitName = (b) => createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex"), idOf = (x) => createHash("sha1").update(JSON.stringify(x)).digest("hex");
const answer = (status, body, headers = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const bad = (status, message) => answer(status, { message, documentation_url: "https://docs.github.com/rest", status: String(status) });

export function fakeGitHub({ repos = [], installed = true, slug = "invented-app" } = {}) {
  pair ??= generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
  const env = { OWNER_GITHUB: "on", GITHUB_APP_SLUG: slug, GITHUB_APP_CLIENT_ID: "Iv1.invented", GITHUB_APP_SECRET: "invented-app-secret", GITHUB_APP_KEY: pair.privateKey.replace(/\n/g, "\\n") };
  const blobs = new Map(), trees = new Map(), commits = new Map(), codes = new Map(), tokens = { user: new Set(), app: new Map() }, all = [];
  const blob = (text) => { const b = Buffer.from(text), sha = gitName(b); blobs.set(sha, b); return sha; };
  /** A tree is every path under it; its own folders are trees too. */
  const tree = (paths) => { const sorted = Object.fromEntries(Object.entries(paths).sort(([a], [b]) => (a < b ? -1 : 1))), sha = idOf(sorted); trees.set(sha, sorted); return sha; };
  const commit = (paths, parents, message) => { const c = { tree: tree(paths), parents, message }, sha = idOf([c, commits.size]); commits.set(sha, c); return sha; };
  const gh = { env, now: () => new Date(), asked: [], tokens, down: null, before: null, blobs, suspended: false };
  const add = ({ name, private: hidden = true, files = null, push = true, branch = "main", archived = false }) => {
    const r = { id: 9000 + all.length, name, private: hidden, push, branch, archived, head: null, shut: false }; all.push(r);
    if (files) r.head = commit(Object.fromEntries(Object.entries(files).map(([p, t]) => [p, { mode: "100644", sha: blob(t) }])), [], "First"); return r;
  };
  for (const r of repos) add(r);
  const install = { id: 71, on: installed, holds: null }, inIt = () => all.filter((r) => !install.holds || install.holds.includes(r.name));
  const json = (r) => ({ id: r.id, name: r.name.split("/")[1], full_name: r.name, private: r.private, archived: r.archived, default_branch: r.branch, permissions: { admin: r.push, push: r.push, pull: true } });
  const page = (xs, url) => { const n = Number(url.searchParams.get("per_page") ?? 30), p = Number(url.searchParams.get("page") ?? 1); return xs.slice((p - 1) * n, p * n); };

  Object.assign(gh, {
    add, install, repo: (name) => all.find((r) => r.name === name),
    read: (name) => { const r = gh.repo(name); return r.head ? Object.fromEntries(Object.entries(trees.get(commits.get(r.head).tree)).map(([p, e]) => [p, blobs.get(e.sha).toString("utf8")])) : {}; },
    edit(name, files, message = "Changed by hand") { const r = gh.repo(name), paths = { ...(r.head ? trees.get(commits.get(r.head).tree) : {}) }; for (const [p, t] of Object.entries(files)) if (t === null) delete paths[p]; else paths[p] = { mode: "100644", sha: blob(t) }; r.head = commit(paths, r.head ? [r.head] : [], message); },
    commits(name) { const out = []; for (let c = gh.repo(name).head; c; c = commits.get(c).parents[0]) out.push({ sha: c, message: commits.get(c).message }); return out; },
    yes(address) {
      const u = new URL(address), q = u.searchParams; if (u.origin + u.pathname !== "https://github.com/login/oauth/authorize" || q.get("client_id") !== env.GITHUB_APP_CLIENT_ID) throw new Error("not the authorize page");
      const code = randomBytes(10).toString("hex"); codes.set(code, { challenge: q.get("code_challenge"), back: q.get("redirect_uri") }); return { code, state: q.get("state") };
    },
    async fetch(address, init = {}) {
      const url = new URL(address), method = init.method ?? "GET", body = init.body ? JSON.parse(init.body) : null, auth = String(init.headers?.authorization ?? "").replace(/^Bearer /, ""); gh.asked.push({ method, path: url.pathname, body });
      if (gh.down === "slow") return new Promise((_, lost) => { const open = setInterval(() => {}, 1000); init.signal.addEventListener("abort", () => { clearInterval(open); lost(init.signal.reason); }, { once: true }); });
      if (gh.down) return answer(502, { message: "Bad gateway" });
      if (url.origin === "https://github.com" && url.pathname === "/login/oauth/access_token" && method === "POST") {
        // GitHub answers 200 to a code it won't take, and says so inside
        if (body.client_id !== env.GITHUB_APP_CLIENT_ID || body.client_secret !== env.GITHUB_APP_SECRET) return answer(200, { error: "incorrect_client_credentials" });
        const c = codes.get(body.code); codes.delete(body.code);
        if (!c || c.back !== body.redirect_uri || createHash("sha256").update(body.code_verifier ?? "").digest("base64url") !== c.challenge) return answer(200, { error: "bad_verification_code" });
        const token = `ghu_${randomBytes(18).toString("hex")}`; tokens.user.add(token); return answer(200, { access_token: token, expires_in: 28800, refresh_token: `ghr_${randomBytes(18).toString("hex")}`, refresh_token_expires_in: 15897600, scope: "", token_type: "bearer" });
      }
      if (url.origin !== "https://api.github.com") throw new Error(`the stand-in GitHub was asked for ${url.origin}`);
      const p = url.pathname;
      if (p.startsWith("/user/")) {
        if (!tokens.user.has(auth)) return bad(401, "Bad credentials");
        if (p === "/user/installations") return answer(200, { total_count: install.on ? 1 : 0, installations: install.on ? [{ id: install.id, app_slug: slug, suspended_at: gh.suspended ? gh.now().toISOString() : null }] : [] });
        if (p === `/user/installations/${install.id}/repositories` && install.on) return answer(200, { total_count: inIt().length, repositories: page(inIt(), url).map(json) });
        return bad(404, "Not Found");
      }
      const grant = /^\/app\/installations\/(\d+)\/access_tokens$/.exec(p);
      if (grant && method === "POST") {
        const [head, claims, mark] = auth.split("."), at = gh.now().getTime() / 1000; let c = null;
        if (mark && createVerify("RSA-SHA256").update(`${head}.${claims}`).verify(pair.publicKey, mark, "base64url")) c = JSON.parse(Buffer.from(claims, "base64url").toString());
        if (!c || c.iss !== env.GITHUB_APP_CLIENT_ID || c.iat > at || c.exp < at || c.exp - c.iat > 600) return bad(401, "A JSON web token could not be decoded");
        if (Number(grant[1]) !== install.id || !install.on) return bad(404, "Not Found");
        if (gh.suspended) return bad(403, "This installation has been suspended");
        if (!body.repository_ids.every((id) => inIt().some((r) => r.id === id))) return bad(422, "There is at least one repository that does not exist or is not accessible to the parent installation.");
        const token = `ghs_${randomBytes(18).toString("hex")}`; tokens.app.set(token, body); return answer(201, { token, expires_at: new Date(gh.now().getTime() + 3600000).toISOString(), permissions: { ...body.permissions, metadata: "read" }, repository_selection: "selected" });
      }
      const held = tokens.app.get(auth); if (!held || !install.on) return bad(401, "Bad credentials");
      const mine = all.filter((r) => held.repository_ids.includes(r.id) && inIt().includes(r));
      if (p === "/installation/repositories") return answer(200, { total_count: mine.length, repositories: mine.map(json) });
      const [, name, rest] = /^\/repos\/([^/]+\/[^/]+)\/(.*)$/.exec(p) ?? [], r = mine.find((x) => x.name === name); if (!r) return bad(404, "Not Found");
      if (method !== "GET" && held.permissions.contents !== "write") return bad(403, "Resource not accessible by integration");
      const empty = () => bad(409, "Git Repository is empty.");
      if (method === "PUT" && rest === "contents/README.md") {
        if (r.head && trees.get(commits.get(r.head).tree)["README.md"]) return bad(422, "Invalid request.\n\n\"sha\" wasn't supplied.");
        gh.edit(name, { "README.md": Buffer.from(body.content, "base64").toString("utf8") }, body.message); return answer(201, { content: { path: "README.md" }, commit: { sha: r.head } });
      }
      if (rest.startsWith("git/") && !r.head) return empty();
      if (method === "GET" && rest === `git/ref/heads/${r.branch}`) return answer(200, { ref: `refs/heads/${r.branch}`, object: { type: "commit", sha: r.head } });
      const [, what, sha] = /^git\/(commits|trees|blobs)\/([0-9a-f]{40})$/.exec(rest) ?? [];
      if (method === "GET" && what === "commits" && commits.has(sha)) return answer(200, { sha, message: commits.get(sha).message, tree: { sha: commits.get(sha).tree }, parents: commits.get(sha).parents.map((x) => ({ sha: x })) });
      if (method === "GET" && what === "blobs" && blobs.has(sha)) return answer(200, { sha, size: blobs.get(sha).length, encoding: "base64", content: blobs.get(sha).toString("base64").replace(/(.{60})/g, "$1\n") });
      if (method === "GET" && what === "trees" && trees.has(sha)) {
        const paths = trees.get(sha), out = [], folders = new Map();
        for (const [path, e] of Object.entries(paths)) { const i = path.indexOf("/"); if (i < 0) out.push({ path, mode: e.mode, type: "blob", sha: e.sha, size: blobs.get(e.sha).length }); else { const f = path.slice(0, i); folders.set(f, { ...folders.get(f), [path.slice(i + 1)]: e }); } }
        for (const [path, its] of folders) out.push({ path, mode: "040000", type: "tree", sha: tree(its) });
        return answer(200, { sha, tree: out, truncated: false });
      }
      if (method === "POST" && rest === "git/trees") {
        if (!trees.has(body.base_tree)) return bad(404, "Not Found"); const paths = { ...trees.get(body.base_tree) };
        for (const e of body.tree) { if (e.sha === null) { if (!paths[e.path]) return bad(422, "GitRPC::BadObjectState"); delete paths[e.path]; } else if (typeof e.content === "string") paths[e.path] = { mode: e.mode, sha: blob(e.content) }; else return bad(422, "Invalid tree info"); }
        return answer(201, { sha: tree(paths) });
      }
      if (method === "POST" && rest === "git/commits") { if (!trees.has(body.tree) || !body.parents.every((x) => commits.has(x))) return bad(422, "Tree SHA does not exist"); const c = { tree: body.tree, parents: body.parents, message: body.message }, id = idOf([c, commits.size]); commits.set(id, c); return answer(201, { sha: id, ...c }); }
      if (method === "PATCH" && rest === `git/refs/heads/${r.branch}`) {
        const first = gh.before; gh.before = null; await first?.();
        if (r.shut) return bad(422, "Repository rule violations found"); if (body.force) throw new Error("a ref was forced");
        if (!commits.get(body.sha)?.parents.includes(r.head)) return bad(422, "Update is not a fast forward");
        r.head = body.sha; return answer(200, { ref: `refs/heads/${r.branch}`, object: { type: "commit", sha: r.head } });
      }
      return bad(404, "Not Found");
    },
  });
  return gh;
}
