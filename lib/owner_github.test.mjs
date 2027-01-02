// The code of an owner's software in their own GitHub (lib/owner_github.js), over the real route, against a stand-in GitHub (lib/github_fakes.mjs).
// Every shop, name, repository and figure is the test's own, and nothing is sent anywhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeGitHub } from "./github_fakes.mjs";
import { githubOn, repoOf } from "./github_app.js";
import { codeOf, folderOf, githubAnswer } from "./owner_github.js";
import { ontologyOf } from "./ontology.js";
import { checkFiles } from "./built/check.js";
import { writeVersion } from "./built/door.js";
import { keptShop } from "../scripts/trial/kept_shop.mjs";

const SHOP = "larkfield/shop-software", JOBS = "Job,Customer,Due\nJ-1,Wexcombe Invented Farm,2026-12-01\nJ-2,Ostler Invented Mill,2026-12-04\n";
const files = (name, more = "", kind = "slot") => ({
  "manifest.json": JSON.stringify({ name, does: "Keeps the week.", reads: {}, open_to: [], changes: [{ kind, may: ["add", "edit", "remove"], roles: [] }], adds: [{ id: kind, name: "Slot", plural: "Slots", means: "A place in the week", key: "no", title: "what", properties: { no: { type: "text", means: "Its number" }, what: { type: "text", means: "What goes there" } } }] }, null, 2),
  "index.html": "<main id=\"m\"></main>", "style.css": "#m { color: inherit; }", "app.js": `// draws the week\nhub.changed(() => {});${more}\n`, "answers.json": JSON.stringify({ asked: [{ words: "the words of the invented owner", how: "done" }] }),
});

/** A shop with one piece on, something entered in it, and a stand-in GitHub. */
async function shop({ repos = [{ name: SHOP }], github = {}, on = true, env = {} } = {}) {
  const gh = fakeGitHub({ repos, ...github }); Object.assign(gh.env, env);
  const s = await keptShop({ "jobs.csv": JOBS }, { github: gh });
  const put = async (all, pid = null) => {
    const piece = pid ? await s.store.piece(s.app.id, pid) : null, inputs = await s.app.store.inputs(s.app.id), c = checkFiles(all, { map: ontologyOf(inputs, s.today) }); assert.equal(c.say, undefined, String(c.say));
    return (await writeVersion(s.store, s.app.id, { piece: pid, was: piece?.latest ?? null, manifest: c.manifest, files: all, said: "", at: s.app.now().toISOString() })).piece;
  };
  const turnOn = (p) => s.made({ do: "on", piece: p.id, n: p.latest, keep: true });
  const github_ = (body, as) => s.ask({ github: body }, as), connect = async () => { const { go } = await github_({ do: "connect" }); return github_({ do: "back", ...gh.yes(go) }); };
  const row = async () => (await s.made({ do: "list" })).github, of = async (pid) => s.store.piece(s.app.id, pid);
  const board = await put(files("Week board")); if (on) await turnOn(board);
  return { ...s, gh, put, turnOn, github: github_, connect, row, of, board, folder: folderOf(s.app.id, board.id, "Week board") };
}
const quiet = (t) => { const was = console.error, said = []; console.error = (...xs) => said.push(xs.join(" ")); t.after(() => { console.error = was; }); return said; };

test("off means nothing is offered and nothing answers, whichever setting is missing", async (t) => {
  quiet(t); const s = await shop();
  for (const k of ["OWNER_GITHUB", "GITHUB_APP_SLUG", "GITHUB_APP_CLIENT_ID", "GITHUB_APP_SECRET", "GITHUB_APP_KEY"]) assert.equal(githubOn({ ...s.gh.env, [k]: undefined }), false, k);
  assert.equal(githubOn({ ...s.gh.env, OWNER_GITHUB: "yes" }), false); assert.equal(githubOn(s.gh.env), true);
  const off = await shop({ env: { OWNER_GITHUB: "" } });
  assert.equal("github" in (await off.made({ do: "list" })), false);
  for (const what of ["connect", "back", "pick", "save", "bring", "off"]) assert.equal((await off.github({ do: what })).status, 404, what);
  assert.equal(off.gh.asked.length, 0);
});

test("one press: GitHub's own page, and back with the one private repository saved to", async (t) => {
  quiet(t); const s = await shop(); assert.deepEqual(await s.row(), { to: null });
  const { go } = await s.github({ do: "connect" }), q = new URL(go).searchParams;
  assert.ok(go.startsWith("https://github.com/login/oauth/authorize?")); assert.equal(q.get("redirect_uri").endsWith("/app"), true); assert.equal(q.get("code_challenge_method"), "S256");
  const back = await s.github({ do: "back", ...s.gh.yes(go) }); assert.equal(back.status, 200, back.say); assert.match(back.said, /from now on is saved there too/); assert.equal(back.github.to, SHOP);
  const there = s.gh.read(SHOP); assert.deepEqual(Object.keys(there).sort(), ["README.md", ...["README.md", "app.js", "index.html", "manifest.json", "style.css"].map((f) => `${s.folder}/${f}`)].sort());
  assert.equal(there[`${s.folder}/app.js`], files("Week board")["app.js"]);
  const kept = (await s.setup()).github; assert.deepEqual(Object.keys(kept).sort(), ["at", "by", "installation", "name", "repo", "saved"]); assert.deepEqual(kept.saved.versions, { [s.board.id]: 1 }); assert.match(kept.saved.url, /^https:\/\/github\.com\/larkfield\/shop-software\/commit\/[0-9a-f]{40}$/);
  const grant = [...s.gh.tokens.app.values()]; assert.ok(grant.length && grant.every((g) => g.repository_ids.length === 1 && JSON.stringify(g.permissions) === "{\"contents\":\"write\"}"));
});

test("a way back that is another person's, another business's, used for something else or eleven minutes old is refused before GitHub is asked anything", async (t) => {
  quiet(t); const s = await shop(), { go } = await s.github({ do: "connect" }), came = s.gh.yes(go), asked = s.gh.asked.length;
  const how = (who) => ({ body: { do: "back", ...came }, env: s.gh.env, store: s.app.store, now: () => s.app.now(), reach: { github: s.gh.fetch }, me: { id: "owner" }, ...who });
  const mine = { clientId: s.app.id, userId: "0f6d5a7e-1c2b-4d3e-8f90-a1b2c3d4e5f6" };
  for (const who of [{ ...mine, userId: "somebody-else" }, { ...mine, clientId: "another-business" }]) { const r = await githubAnswer(how(who)); assert.equal(r.status, 422); assert.match(r.body.say, /ran out/); }
  for (const state of [undefined, "", "gh.x.y", came.state.slice(0, -2), `${came.state.slice(0, -1)}${came.state.endsWith("A") ? "B" : "A"}`]) assert.equal((await s.github({ ...came, do: "back", state })).status, 422);
  assert.equal((await s.github({ do: "pick", seal: came.state, repo: 9000 })).status, 422);
  s.app.later(11 * 60000); const late = await s.github({ do: "back", ...came }); assert.equal(late.status, 422); assert.match(late.say, /ran out/);
  assert.equal(s.gh.asked.length, asked); assert.equal((await s.setup()).github, undefined);
});

test("an installation id from the address is never used", async (t) => {
  quiet(t); const s = await shop(), { go } = await s.github({ do: "connect" });
  const r = await s.github({ do: "back", ...s.gh.yes(go), installation_id: 4242, installation: 4242, repo: 4242 }); assert.equal(r.status, 200);
  assert.equal(s.gh.asked.some((a) => a.path.includes("4242") || JSON.stringify(a.body ?? "").includes("4242")), false); assert.equal((await s.setup()).github.installation, 71);
});

test("their own token is in no store, no log and no answer", async (t) => {
  const logged = quiet(t), s = await shop({ repos: [{ name: SHOP }, { name: "larkfield/other" }] }), first = await s.connect(), second = await s.github({ do: "pick", seal: first.seal, repo: first.picks[0].id }), third = await s.github({ do: "save" });
  const secrets = [...s.gh.tokens.user, ...s.gh.tokens.app.keys(), s.gh.env.GITHUB_APP_SECRET, s.gh.env.GITHUB_APP_KEY.slice(40, 90)]; assert.ok(secrets.length >= 4);
  const everything = JSON.stringify([first, second, third, await s.setup(), await s.app.store.recent(s.app.id, 500), await s.store.all(s.app.id), logged, s.gh.read(SHOP)]);
  for (const x of secrets) assert.equal(everything.includes(x), false); assert.equal(/gh[usr]_[0-9a-f]{10}/.test(everything), false);
});

test("several: the owner picks one, and only one that was offered", async (t) => {
  quiet(t); const s = await shop({ repos: [{ name: "larkfield/site", private: false }, { name: SHOP }, { name: "larkfield/other" }, { name: "larkfield/reads-only", push: false }] }), r = await s.connect();
  assert.deepEqual(r.picks.map((p) => p.name), [SHOP, "larkfield/other"]); assert.equal((await s.setup()).github, undefined);
  for (const bad of [{ repo: s.gh.repo("larkfield/site").id }, { repo: s.gh.repo("larkfield/reads-only").id }, { repo: 1 }, { seal: `${r.seal.slice(0, 40)}x${r.seal.slice(41)}` }]) assert.equal((await s.github({ do: "pick", seal: r.seal, repo: r.picks[1].id, ...bad })).status, 422);
  const done = await s.github({ do: "pick", seal: r.seal, repo: r.picks[1].id }); assert.equal(done.github.to, "larkfield/other"); assert.ok(s.gh.read("larkfield/other")[`${s.folder}/app.js`]); assert.deepEqual(s.gh.read(SHOP), {});
});

test("not put on their account yet, only a public one, none at all, or a no: each is said, and nothing is kept", async (t) => {
  quiet(t); const away = await shop({ github: { installed: false } }); assert.equal((await away.connect()).go, "https://github.com/apps/invented-app/installations/new");
  const open = await (await shop({ repos: [{ name: "larkfield/site", private: false }] })).connect(); assert.equal(open.status, 422); assert.match(open.say, /^larkfield\/site is public, so anyone could read your code there\./); assert.equal(open.links[0].to, "https://github.com/new");
  const s = await shop({ repos: [] }), none = await s.connect(); assert.equal(none.status, 422); assert.match(none.say, /Make an empty private one/);
  const { go } = await s.github({ do: "connect" }); assert.match((await s.github({ do: "back", state: s.gh.yes(go).state, error: "access_denied" })).say, /you didn't connect it/); assert.equal((await s.setup()).github, undefined);
  // a code that isn't GitHub's, or that was used
  const again = await s.github({ do: "connect" }); assert.match((await s.github({ do: "back", state: s.gh.yes(again.go).state, code: "made-up" })).say, /wouldn't take that yes/);
});

test("a save holds the code and nothing else: no customer, nothing entered, not what the owner asked for", async (t) => {
  quiet(t); const s = await shop(); await s.made({ do: "save", piece: s.board.id, n: 1, ops: [{ do: "add", kind: "slot", values: { no: "S-1", what: "Quillfeather order, ring first" } }] });
  assert.equal((await s.rows("slot")).length, 1); await s.connect();
  const bytes = [...s.gh.blobs.values()].map(String).join("\n") + JSON.stringify(s.gh.asked) + JSON.stringify(s.gh.commits(SHOP));
  for (const word of ["Wexcombe", "Ostler", "Quillfeather", "the words of the invented owner", "answers.json", "jobs.csv"]) assert.equal(bytes.includes(word), false, word);
  assert.ok(bytes.includes("draws the week"));
});

test("a second save with nothing changed makes no commit, and the next version makes one", async (t) => {
  quiet(t); const s = await shop(); await s.connect(); const n = s.gh.commits(SHOP).length, r = await s.github({ do: "save" }); assert.equal(r.said, "Nothing has changed since it was saved."); assert.equal(s.gh.commits(SHOP).length, n);
  // one that drops a file, under another name: the same folder, and the file goes from it
  const { "style.css": _, ...less } = files("Week plan", " // two"); await s.turnOn(await s.put(less, s.board.id));
  assert.equal(s.gh.commits(SHOP).length, n + 1); assert.equal(s.gh.commits(SHOP)[0].message, "Week plan, version 2"); const there = s.gh.read(SHOP); assert.match(there[`${s.folder}/app.js`], /two/); assert.equal(there[`${s.folder}/style.css`], undefined); assert.deepEqual((await s.setup()).github.saved.versions, { [s.board.id]: 2 });
  // and the version before, put back
  await s.made({ do: "back", piece: s.board.id, look: true }); assert.equal(s.gh.commits(SHOP).length, n + 1); await s.made({ do: "back", piece: s.board.id }); assert.doesNotMatch(s.gh.read(SHOP)[`${s.folder}/app.js`], /two/); assert.equal(s.gh.commits(SHOP).length, n + 2);
});

test("two pieces of one name keep a folder each, and go in one commit", async (t) => {
  quiet(t); const s = await shop(), two = await s.put(files("Week board", "", "slot_b")); await s.turnOn(two); await s.connect();
  const folders = new Set(Object.keys(s.gh.read(SHOP)).filter((p) => p.includes("/")).map((p) => p.split("/")[0])); assert.equal(folders.size, 2); assert.equal(s.gh.commits(SHOP).length, 2);
});

test("turning on works when GitHub is down and when it never answers, what went wrong is kept, and the next save puts it right", async (t) => {
  quiet(t); const s = await shop(); await s.connect();
  for (const [i, down] of ["no", "slow"].entries()) {
    s.gh.down = down; const began = Date.now(), r = await s.turnOn(await s.put(files("Week board", ` // v${i + 2}`), s.board.id)); assert.match(r.said, /^Week board is on\./); assert.ok(Date.now() - began < 7000); assert.equal((await s.of(s.board.id)).on, i + 2);
    const row = await s.row(); assert.match(row.wrong, /isn't answering/); assert.ok(row.at);
  }
  s.gh.down = null; const r = await s.github({ do: "save" }); assert.equal(r.said, "Saved just now."); assert.equal(r.github.wrong, null); assert.match(s.gh.read(SHOP)[`${s.folder}/app.js`], /v3/);
});

test("a branch that moved is read again, and what came in between stands; a file outside our folders is never touched", async (t) => {
  quiet(t); const s = await shop({ repos: [{ name: SHOP, files: { "README.md": "Ours, the shop's.", "notes/week.md": "Call the mill." } }] }); await s.connect(); assert.equal(s.gh.read(SHOP)["README.md"], "Ours, the shop's.");
  s.gh.before = () => s.gh.edit(SHOP, { "notes/more.md": "Pushed in between." }); await s.turnOn(await s.put(files("Week board", " // two"), s.board.id));
  const there = s.gh.read(SHOP); assert.equal(there["notes/more.md"], "Pushed in between."); assert.equal(there["notes/week.md"], "Call the mill."); assert.equal(there["README.md"], "Ours, the shop's."); assert.match(there[`${s.folder}/app.js`], /two/);
  // a rule on the branch: said, and not tried for ever
  s.gh.repo(SHOP).shut = true; await s.turnOn(await s.put(files("Week board", " // three"), s.board.id)); assert.match((await s.row()).wrong, /didn't let me write/);
});

test("taken off in GitHub, paused, made public or called something else since", async (t) => {
  quiet(t); const s = await shop(); await s.connect(); const more = async () => (await s.github({ do: "save" })).github;
  s.gh.repo(SHOP).name = "larkfield/renamed"; assert.equal((await more()).to, "larkfield/renamed");
  s.gh.repo("larkfield/renamed").private = false; assert.match((await more()).wrong, /is public now/); s.gh.repo("larkfield/renamed").private = true;
  s.gh.suspended = true; assert.match((await more()).wrong, /no longer lets Hubricon into larkfield\/renamed/); s.gh.suspended = false;
  s.gh.install.holds = []; assert.match((await more()).wrong, /no longer lets/); s.gh.install.holds = null;
  s.gh.install.on = false; assert.match((await more()).wrong, /no longer lets/); assert.match((await s.github({ do: "bring" })).say, /no longer lets/);
});

test("a key of ours that can't be read is ours to put right, and none of it is said", async () => {
  const gh = fakeGitHub({ repos: [{ name: SHOP }] }); await assert.rejects(repoOf({ env: { ...gh.env, GITHUB_APP_KEY: "half a key" }, fetch: gh.fetch, now: () => new Date() }, { installation: 71, repo: 9000 }), (err) => err.why === "ours" && !/half/.test(err.message)); assert.equal(gh.asked.length, 0);
});

test("a change made there comes back as a draft that is not on, once", async (t) => {
  quiet(t); const s = await shop(); await s.connect(); assert.equal((await s.github({ do: "bring" })).said, "Nothing was changed there since it was saved.");
  s.gh.edit(SHOP, { [`${s.folder}/app.js`]: files("Week board", " // by hand")["app.js"] }); const r = await s.github({ do: "bring" }); assert.equal(r.came.length, 1); assert.equal(r.came[0].draft, true); assert.match(r.came[0].say, /as a draft/);
  const p = await s.of(s.board.id); assert.deepEqual([p.on, p.draft, p.latest], [1, 2, 2]); const v = await s.store.version(s.app.id, p.id, 2); assert.match(v.files["app.js"], /by hand/); assert.equal(v.files["answers.json"], files("x")["answers.json"]);
  const again = await s.github({ do: "bring" }); assert.match(again.came[0].say, /in already/); assert.equal((await s.of(p.id)).latest, 2);
  const n = s.gh.commits(SHOP).length; await s.turnOn(p); assert.equal((await s.of(p.id)).on, 2); assert.equal(s.gh.commits(SHOP).length, n); assert.equal((await s.row()).wrong, null);
});

test("a change there that isn't in yet is never saved over", async (t) => {
  quiet(t); const s = await shop(); await s.connect(); s.gh.edit(SHOP, { [`${s.folder}/app.js`]: "// theirs, by hand\n" });
  await s.turnOn(await s.put(files("Week board", " // two"), s.board.id)); assert.equal(s.gh.read(SHOP)[`${s.folder}/app.js`], "// theirs, by hand\n"); assert.match((await s.row()).wrong, /^Week board was changed in GitHub/);
  await s.github({ do: "bring" }); await s.github({ do: "save" }); assert.match(s.gh.read(SHOP)[`${s.folder}/app.js`], /two/); assert.equal((await s.row()).wrong, null);
});

test("an older version there, where a save never went through, isn't taken for a change", async (t) => {
  quiet(t); const s = await shop(); await s.connect(); s.gh.down = "no"; await s.turnOn(await s.put(files("Week board", " // two"), s.board.id)); s.gh.down = null;
  assert.equal((await s.github({ do: "bring" })).came.length, 0); assert.equal((await s.of(s.board.id)).latest, 2);
});

test("what fails the checks is refused in their words, and nothing is written", async (t) => {
  quiet(t); const s = await shop(); await s.connect(); const at = (f) => `${s.folder}/${f}`, bring = async (more) => { s.gh.edit(SHOP, more); const r = await s.github({ do: "bring" }); assert.equal(r.came.length, 1); assert.equal(r.came[0].draft, false); assert.equal((await s.of(s.board.id)).latest, 1); return r.came[0].say; };
  assert.match(await bring({ [at("app.js")]: "const a = ;" }), /app\.js doesn't compile/);
  assert.match(await bring({ [at("app.js")]: "// fine", [at("index.html")]: "<script src='https://invented.example/x.js'></script>" }), /index\.html is markup only/);
  assert.match(await bring({ [at("index.html")]: "<main></main>", [at("manifest.json")]: "{" }), /isn't JSON/);
  assert.match(await bring({ [at("manifest.json")]: null }), /manifest\.json is missing/);
  // measured before it is read
  const read = () => s.gh.asked.filter((a) => a.path.includes("/git/blobs/")).length, was = read(); assert.match(await bring({ [at("app.js")]: "x".repeat(700_000) }), /too long/); assert.equal(read(), was);
  assert.match(await bring({ [at("manifest.json")]: files("Week board")["manifest.json"], [at("app.js")]: "x".repeat(300_000) }), /200000 is the most/);
});

test("Disconnect forgets it here, and what is saved there stays", async (t) => {
  quiet(t); const s = await shop(); await s.connect(); const there = s.gh.read(SHOP), r = await s.github({ do: "off" }); assert.deepEqual(r.github, { to: null }); assert.equal(r.links[0].to, "https://github.com/settings/installations"); assert.equal((await s.setup()).github, undefined); assert.deepEqual(s.gh.read(SHOP), there);
  const n = s.gh.asked.length; await s.turnOn(await s.put(files("Week board", " // two"), s.board.id)); assert.equal(s.gh.asked.length, n); assert.equal((await s.github({ do: "save" })).status, 422);
  // the same one again: what is there is known for ours
  const back = await s.connect(); assert.equal(back.github.wrong, null); assert.match(s.gh.read(SHOP)[`${s.folder}/app.js`], /two/);
});

test("nobody but the owner: no role of theirs, no setup sitting, and nothing from another page", async (t) => {
  quiet(t); const s = await shop();
  for (const role of ["manager", "sales", "office", "warehouse"]) { for (const what of ["connect", "back", "pick", "save", "bring", "off"]) assert.equal((await s.github({ do: what }, role)).status, 403, `${role} ${what}`); assert.equal("github" in (await s.ask({ made: { do: "list" } }, role)), false); }
  const { mayInSitting } = await import("./sitting.js"); assert.equal(mayInSitting("POST", "http://127.0.0.1/api/owner", { github: { do: "connect" } }), false);
  const cookie = (await s.app.fetch(new Request("http://127.0.0.1/"))).headers.get("set-cookie").split(";")[0];
  const r = await s.app.fetch(new Request("http://127.0.0.1/api/owner", { method: "POST", headers: { cookie, origin: "https://invented.example", host: "127.0.0.1", "content-type": "application/json", "sec-fetch-site": "cross-site" }, body: JSON.stringify({ github: { do: "off" } }) })); assert.equal(r.status, 403);
  assert.equal(s.gh.asked.length, 0);
});

test("what of a piece goes there", () => { assert.deepEqual(Object.keys(codeOf({ "answers.json": "{}", "app.js": "1", "style.css": "", "other.txt": "x" })), ["app.js"]); assert.match(folderOf("c", "p1", "Café / Jobs & Rings!"), /^cafe-jobs-rings-[0-9a-f]{8}$/); assert.match(folderOf("c", "p1", "***"), /^software-/); });
