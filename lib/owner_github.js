/**
 * The code of the owner's own software, kept in their own GitHub (docs/build/BUILDER.md, section 12), behind /api/owner (lib/owner_route.js) and drawn at the
 * foot of Your software (assets/own-github.js). Nothing here is offered or answered unless OWNER_GITHUB is "on" and the app's settings are all there.
 *
 *   githubAnswer({ body, env, built, store, clientId, userId, me, now, reach, keep, load }) -> { status, body }
 *     body.do "connect": { go }, GitHub's own page, where the owner says yes. What they carry there and back is signed, and good for ten minutes, for this
 *       person and this business alone
 *     body.do "back": body { state, code } or { state, error }. What they may write to is read with their own token, which lives in that one call. One private
 *       repository is the one, and what is on is saved there at once. Several: { picks, seal }. The app is on no account of theirs: { go }, where it is put on
 *     body.do "pick": body { seal, repo }, one of those that were offered
 *     body.do "save": every piece that is on      "bring": what was changed there, each as a draft      "off": forgotten here
 *     Every answer has github, what the row shows (githubShown)
 *   savedAfter(how)      the same save once a version was turned on: over in a few seconds, and it never throws
 *   githubShown(setup, env) -> null while it is off, or { to: null } or { to, url, at, wrong }
 *   folderOf(clientId, pid, name), codeOf(files)      a piece's folder, and what of it goes there
 *
 * Kept, in the business's setup: github { installation, repo, name, at, by, saved: { at, versions, url }, wrong }. No secret is.
 * Only the code goes: never answers.json, which has the owner's own request in it, nothing that was entered, and nothing of their files.
 * What comes back is somebody's typing: it is measured before it is read, and goes through every check their own Claude's writing does (lib/mcp/software.js).
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { ACCOUNT } from "./built/asked.js";
import { writeVersion } from "./built/door.js";
import { FILES, MAX_FILES } from "./built/manifest.js";
import { Changed } from "./built/store.js";
import { siteBase } from "./checkout.js";
import { GitHubError, authorizeUrl, githubOn, installUrl, reachable, repoOf } from "./github_app.js";
import { heldToAll } from "./mcp/software.js";

export { githubOn } from "./github_app.js";
/** How long an owner has at GitHub, and to pick. */
export const AWAY_MS = 10 * 60_000;
/** How long turning something on waits for GitHub at the most, and a press that is about GitHub. */
export const AFTER_MS = 5000, PRESS_MS = 60_000;
/** How often a save is worked out again when the branch moves under it, and how far back a version is looked for. */
const TRIES = 4, LOOK_BACK = 30;
const SETTINGS = "https://github.com/settings/installations", NEW = "https://github.com/new";
export const CODE = FILES.filter((f) => f !== ACCOUNT);

const said = (words, more = {}, status = 200) => ({ status, body: { said: words, ...more } }), no = (words, more = {}, status = 422) => ({ status, body: { say: words, ...more } });
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");

// ── what goes there and back in the owner's hands: signed with a key made from the app's secret, for one use, one person and one business ──
const keyOf = (env) => createHmac("sha256", env.GITHUB_APP_SECRET).update("hubricon:own-github").digest();
const markOf = (env, use, who, text) => createHmac("sha256", keyOf(env)).update(JSON.stringify([use, String(who.userId), String(who.clientId), text])).digest("base64url");
function sealed(env, use, who, now, held = null) {
  const text = Buffer.from(JSON.stringify({ until: now.getTime() + AWAY_MS, once: randomBytes(12).toString("base64url"), held })).toString("base64url");
  return `gh.${text}.${markOf(env, use, who, text)}`;
}
function opened(env, use, who, now, token) {
  const [, text, mark] = (typeof token === "string" && token.length < 100_000 && /^gh\.([\w-]+)\.([\w-]{43})$/.exec(token)) || []; if (!mark) return null;
  if (!timingSafeEqual(Buffer.from(mark), Buffer.from(markOf(env, use, who, text)))) return null;
  const x = JSON.parse(Buffer.from(text, "base64url").toString("utf8")); return x.until > now.getTime() ? x : null;
}
/** The word only the one who began can give with the code (PKCE). Worked out from the state again, so it is kept nowhere. */
const verifierOf = (env, state) => createHmac("sha256", keyOf(env)).update(`verifier|${state}`).digest("base64url");

// ── a piece as it stands in a repository ──
/** What of a piece goes there: its code, each file that has anything in it. */
export const codeOf = (files) => Object.fromEntries(CODE.filter((f) => typeof files[f] === "string" && files[f]).map((f) => [f, files[f].toWellFormed()]));
/** The name git has for a file's content, so what is there is compared without reading it. */
const gitName = (text) => { const b = Buffer.from(text); return createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex"); };
const same = (code, there) => CODE.every((f) => (code[f] === undefined ? null : gitName(code[f])) === (there[f]?.sha ?? null));
const shortOf = (clientId, pid) => createHash("sha256").update(`${clientId}|${pid}`).digest("hex").slice(0, 8);
export const folderOf = (clientId, pid, name) => `${String(name).normalize("NFKD").replace(/[^\w\s-]/g, "").trim().toLowerCase().replace(/[\s_-]+/g, "-").slice(0, 40).replace(/^-+|-+$/g, "") || "software"}-${shortOf(clientId, pid)}`;
const line = (x) => String(x ?? "").replace(/\s+/g, " ").trim();
const FIRST = `# Software from Hubricon

The code of the software you use in Hubricon, with a folder for each piece. Hubricon saves a folder again each time you turn on a newer version of it, and writes only in those folders.
`;
const readme = (name, does) => `# ${line(name)}

${line(does)}

This folder holds its code. What you enter in it, and your files, stay in Hubricon.

- \`manifest.json\`: what it reads, what it keeps and what it may change
- \`index.html\` and \`style.css\`: how it looks
- \`app.js\`: what it does
- \`checks.js\`: how it is tested

After a change here, press Bring in changes in Hubricon. It comes in as a draft, and you turn it on when you are ready.
`;

/** Each piece that is on, with its code and where it stands in the repository: folder, and there: { [file]: { sha, size } }, or null where it has none yet. */
async function standing({ built, clientId }, calls, head) {
  const pieces = (await built.store.pieces(clientId)).filter((p) => p.on), root = head ? (await calls.tree(head.tree)).filter((e) => e.type === "tree") : [];
  return Promise.all(pieces.map(async (p) => {
    // found by its own number, so it keeps its folder when it is called something else
    const made = folderOf(clientId, p.id, p.name), short = `-${shortOf(clientId, p.id)}`, at = root.find((e) => e.path === made) ?? root.find((e) => e.path.endsWith(short)), { files } = await built.store.version(clientId, p.id, p.on);
    const its = at ? await calls.tree(at.sha) : [];
    return { piece: p, files, code: codeOf(files), folder: at?.path ?? made, taken: new Set(its.map((e) => e.path)), there: at ? Object.fromEntries(its.filter((e) => CODE.includes(e.path) && e.type === "blob" && e.mode !== "120000" && e.size !== 0).map((e) => [e.path, { sha: e.sha, size: e.size }])) : null };
  }));
}
/** Whether what stands there is a version we have: then writing over it loses nothing of theirs. */
async function known({ built, clientId }, { piece, there }) {
  if (!Object.keys(there).length) return true;
  for (let n = piece.latest; n > 0 && n > piece.latest - LOOK_BACK; n -= 1) { const v = await built.store.version(clientId, piece.id, n); if (v && same(codeOf(v.files), there)) return true; }
  return false;
}

/** Every piece that is on, in one commit: { versions, url } with url null where nothing had changed, and left, the ones somebody changed there. */
async function save(how, repo) {
  for (let turn = 0; turn < TRIES; turn += 1) {
    let head = await repo.calls.head(); const all = await standing(how, repo.calls, head); if (!all.length) return { versions: {}, url: null, left: [], none: true };
    if (!head) { await repo.calls.start(FIRST); head = await repo.calls.head(); if (!head) continue; }
    const entries = [], went = [], left = [], versions = {};
    for (const x of all) {
      if (x.there && !same(x.code, x.there) && !(await known(how, x))) { left.push(x.piece.name); continue; }
      versions[x.piece.id] = x.piece.on; if (x.there && same(x.code, x.there)) continue;
      const put = { ...x.code, "README.md": readme(x.piece.name, x.piece.does) }, file = (path, more) => ({ path: `${x.folder}/${path}`, mode: "100644", type: "blob", ...more });
      entries.push(...Object.entries(put).map(([f, content]) => file(f, { content })), ...CODE.filter((f) => x.code[f] === undefined && x.taken.has(f)).map((f) => file(f, { sha: null }))); went.push(`${line(x.piece.name)}, version ${x.piece.on}`);
    }
    if (!entries.length) return { versions, url: null, left };
    const sha = await repo.calls.write({ head, entries, message: went.length > 1 ? `${went.length} pieces of software\n\n${went.join("\n")}` : went[0] });
    if (sha) return { versions, url: `${repo.url}/commit/${sha}`, left };
  }
  throw new GitHubError("refused", "it kept moving");
}

// ── what the owner is told ──
const WHY = (why, name) => ({
  silent: "GitHub isn't answering right now. Press Save now in a few minutes.",
  limited: "GitHub asked me to slow down. Press Save now in an hour.",
  ours: "GitHub didn't accept Hubricon's own sign-in. That is ours to put right: write to us.",
  gone: `GitHub no longer lets Hubricon into ${name}. Press Disconnect, then Connect GitHub to let it in again.`,
  public: `${name} is public now, so anyone could read your code there. Make it private in GitHub, then press Save now.`,
  large: `${name} holds more than I can look through. Connect one that is for this alone.`,
  refused: `GitHub didn't let me write to ${name}. A rule set on it there may be why.`,
}[why]);
const leftSaid = (left) => `${list(left)} ${left.length === 1 ? "was" : "were"} changed in GitHub, so I left ${left.length === 1 ? "it" : "them"} as ${left.length === 1 ? "it is" : "they are"} there. Press Bring in changes.`;
export const githubShown = (setup, env) => { if (!githubOn(env)) return null; const g = setup?.github; return g ? { to: g.name, url: `https://github.com/${g.name}`, at: g.saved?.at ?? null, wrong: g.wrong?.say ?? null } : { to: null }; };

const hubOf = ({ env, reach, now }, ms) => ({ env, now, ...(reach?.github ? { fetch: reach.github } : {}), until: performance.now() + ms });
/** Saves, and keeps how it went with the connection: unless it was taken off, or changed for another, meanwhile. */
async function keepSaved(how, g, ms) {
  const at = how.now().toISOString(); let got = null, wrong = null, name = g.name;
  try { const repo = await repoOf(hubOf(how, ms), g); ({ name } = repo); got = await save(how, repo); if (got.left.length) wrong = { at, say: leftSaid(got.left) }; } catch (err) {
    // what went wrong is in the log by its kind, and in words with the owner. Nothing GitHub said is
    console.error(`owner github: ${err instanceof GitHubError ? err.message : err?.name}`); wrong = { at, say: err instanceof GitHubError ? WHY(err.why, name) : "Saving to GitHub didn't go through. Press Save now to try again." };
  }
  await how.keep((s) => {
    if (s.github?.repo !== g.repo || s.github.at !== g.at) return s;
    const { wrong: _, ...was } = s.github, fresh = got && Object.entries(got.versions).some(([p, n]) => got.url || was.saved?.versions?.[p] !== n);
    return { ...s, github: { ...was, name, ...(got && !got.none ? { saved: fresh ? { at, versions: { ...was.saved?.versions, ...got.versions }, url: got.url } : { ...was.saved, versions: { ...was.saved?.versions, ...got.versions } } } : {}), ...(wrong ? { wrong } : {}) } };
  });
  return { got, wrong };
}
const setupOf = async ({ store, clientId }) => (await store.input(clientId, "setup"))?.rows ?? {};
const shown = async (how) => githubShown(await setupOf(how), how.env);

export async function savedAfter(how) {
  try { if (!githubOn(how.env)) return; const g = (await setupOf(how)).github; if (g) await keepSaved(how, g, AFTER_MS); } catch (err) { console.error(`owner github: not saved: ${err?.name}`); }
}

async function choose(how, { installation, id, name }) {
  const at = how.now().toISOString(), g = { installation, repo: id, name, at, by: how.me.id };
  const repo = await repoOf(hubOf(how, PRESS_MS), g); g.name = repo.name;
  await how.keep((s) => ({ ...s, github: g }));
  await how.store.log({ client_id: how.clientId, at, trigger: "owner", what: "github_on", detail: { to: g.name } });
  const { wrong } = await keepSaved(how, g, PRESS_MS);
  return said(wrong ? "" : "Each version you turn on from now on is saved there too.", { github: await shown(how) });
}

/** They are back from GitHub. Nothing is asked of GitHub until what they carried proves it was they who left. */
async function cameBack(how, { state, code, error }) {
  const { env, now } = how;
  if (!opened(env, "state", how, now(), state)) return no("That way back from GitHub ran out. Press Connect GitHub again.");
  if (error || typeof code !== "string" || !code || code.length > 500) return no("GitHub says you didn't connect it. You can press Connect GitHub any time.");
  const found = await reachable(hubOf(how, PRESS_MS), { code, verifier: verifierOf(env, state), back: backTo(env) });
  if (!found) return { status: 200, body: { go: installUrl(env) } };
  const links = { links: [{ name: "Make one in GitHub", to: NEW }, { name: "Let Hubricon into it", to: installUrl(env) }] }, mine = found.private;
  if (!mine.length) return no(found.public.length ? `${list(found.public.slice(0, 3))} ${found.public.length === 1 ? "is" : "are"} public, so anyone could read your code there. Make an empty private repository in GitHub, let Hubricon into it, and you come back here.` : "Hubricon has no private repository of yours to save to. Make an empty private one in GitHub, let Hubricon into it, and you come back here.", links);
  if (mine.length === 1) return choose(how, mine[0]);
  const offered = mine.slice(0, 200);
  return { status: 200, body: { said: `Which repository should it go in?${found.more || mine.length > offered.length ? " You have more than are listed here. Let Hubricon into only the one you want, and it is used at once." : ""}`, picks: offered.map(({ id, name }) => ({ id, name })), seal: sealed(env, "pick", how, now(), offered), ...(found.more || mine.length > offered.length ? { links: [links.links[1]] } : {}) } };
}
const backTo = (env) => `${siteBase(env)}/app`;

/** What was changed there, each as a draft, held to what their own Claude's writing is held to. */
async function bring(how, g) {
  const { built, clientId, now } = how, ctx = { built: built.store, client: { client_id: clientId }, now }, repo = await repoOf(hubOf(how, PRESS_MS), g), head = await repo.calls.head(), all = await standing(how, repo.calls, head), came = [];
  if (!all.some((x) => x.there)) return no("Nothing of yours is saved there yet. Press Save now first.", { github: await shown(how) });
  const { map } = await how.load();
  for (const x of all) {
    const { piece, there } = x, tell = (say, draft = false) => came.push({ piece: piece.id, name: piece.name, say, draft }); if (!there || same(x.code, there)) continue;
    // as we saved it last: it is what is on here that is newer, and nobody changed anything there
    const was = g.saved?.versions?.[piece.id], had = was && was !== piece.on ? await built.store.version(clientId, piece.id, was) : null; if (had && same(codeOf(had.files), there)) continue;
    const draft = piece.draft ? await built.store.version(clientId, piece.id, piece.draft) : null; if (draft && same(codeOf(draft.files), there)) { tell("This change is in already, and waits for you to try it.", true); continue; }
    // measured before any of it is read: a character is never more than three bytes
    if (Object.values(there).reduce((n, f) => n + f.size, 0) > MAX_FILES * 3) { tell(`Its files are too long. ${MAX_FILES.toLocaleString("en-US")} characters together is the most.`); continue; }
    const got = await Promise.all(Object.entries(there).map(async ([f, { sha }]) => [f, await repo.calls.text(sha)])), odd = got.find(([, t]) => t === null); if (odd) { tell(`${odd[0]} isn't plain text.`); continue; }
    const next = { ...Object.fromEntries(got), ...(x.files[ACCOUNT] ? { [ACCOUNT]: x.files[ACCOUNT] } : {}) }, c = await heldToAll(ctx, { pid: piece.id, next, map }); if (c.say) { tell(c.say.join(" ")); continue; }
    try { await writeVersion(built.store, clientId, { piece: piece.id, was: piece.latest, manifest: c.manifest, files: next, said: "Changed in your GitHub", at: now().toISOString() }); } catch (err) { if (!(err instanceof Changed)) throw err; tell("Another version was written at the same moment. Press Bring in changes again."); continue; }
    tell(`A new version is in, as a draft. Open it to try it.${draft ? " It takes the place of the draft that was waiting." : ""}`, true);
  }
  return said(came.length ? "" : "Nothing was changed there since it was saved.", { came, github: await shown(how) });
}

export async function githubAnswer(how) {
  const { body, env, now } = how, NOT_ON = "Connect GitHub first.";
  try {
    if (body.do === "connect") { const state = sealed(env, "state", how, now()); return { status: 200, body: { go: authorizeUrl(env, { state, verifier: verifierOf(env, state), back: backTo(env) }) } }; }
    if (body.do === "back") return await cameBack(how, body);
    if (body.do === "pick") {
      const one = opened(env, "pick", how, now(), body.seal)?.held?.find((r) => r.id === body.repo);
      return one ? await choose(how, one) : no("That took too long, so nothing was connected. Press Connect GitHub again.");
    }
    const g = (await setupOf(how)).github;
    if (body.do === "off") {
      await how.keep(({ github: _, ...s }) => s);
      if (g) await how.store.log({ client_id: how.clientId, at: now().toISOString(), trigger: "owner", what: "github_off", detail: { to: g.name } });
      return said("Disconnected. What is saved there stays yours. You can also take Hubricon off in GitHub's own settings.", { github: await shown(how), links: [{ name: "Open GitHub's settings", to: SETTINGS }] });
    }
    if (body.do === "save") {
      if (!g) return no(NOT_ON, { github: await shown(how) });
      const { got, wrong } = await keepSaved(how, g, PRESS_MS);
      return said(wrong ? "" : got.none ? "Nothing is turned on yet, so there is nothing to save." : got.url ? "Saved just now." : "Nothing has changed since it was saved.", { github: await shown(how) });
    }
    if (body.do === "bring") return g ? await bring(how, g) : no(NOT_ON, { github: await shown(how) });
    return no("Not here.", {}, 400);
  } catch (err) {
    if (!(err instanceof GitHubError)) throw err;
    console.error(`owner github: ${err.message}`);
    const g = (await setupOf(how)).github, connecting = ["back", "pick"].includes(body.do), nots = { lapsed: "GitHub wouldn't take that yes.", gone: "GitHub didn't let Hubricon into that repository.", public: "That repository is public now, so nothing was connected." };
    return no(connecting && nots[err.why] ? `${nots[err.why]} Press Connect GitHub again.` : WHY(err.why, g?.name ?? "that repository").replace(/ Press Save now (in [^.]+)\./, " Try again $1."), { github: await shown(how) });
  }
}
