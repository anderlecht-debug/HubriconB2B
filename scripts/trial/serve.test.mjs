// The signed-in product, live, on a proving-ground company (scripts/trial/serve.mjs): the real page asking the real
// route, from the trial's own store. It is what the site's films of the product are shot from, so these hold the
// click-through a film makes: signed in as the invented owner, a gap said, its list made ready, kept, and built.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { appOf, listen } from "./serve.mjs";

const app = await appOf({ key: "ashgrove", day: 12, lists: true, built: null });   // software their Claude writes is switched off, as it is until it is released
const { server, url } = await listen(app, 0);
after(() => server.close());
const at = (p) => url.slice(0, -1) + p;
// the door sets the invented owner's session cookie (Hubricon's own sign-in, lib/sign_in_server.js), as a passkey would
const door = await fetch(url);
const cookie = door.headers.get("set-cookie").split(";")[0];
const origin = url.slice(0, -1);
const owner = (body) => fetch(at("/api/owner"), { method: body ? "POST" : "GET", headers: { cookie, ...(body ? { "content-type": "application/json", origin } : {}) }, body: body ? JSON.stringify(body) : undefined });
/** A request with its path sent exactly as written: fetch would tidy "/lib/../x" before it left. */
const raw = (p) => new Promise((done, failed) => http.get({ host: "127.0.0.1", port: new URL(url).port, path: p }, (res) => { res.resume(); res.on("end", () => done(res.statusCode)); }).on("error", failed));

test("the address signs the browser in as the invented owner and hands it the real page", async () => {
  assert.match(cookie, /^__Host-hubricon_session=[A-Za-z0-9_-]{43}$/);
  assert.match(door.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Strict/);
  assert.match(await door.text(), /location\.replace\("\/app"/);
  const page = await fetch(at("/app"));
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<script type="module" src="\/assets\/owner-app\.js"><\/script>/);
  for (const [p, type] of [["/assets/owner-app.js", "text/javascript"], ["/lib/owner_page.js", "text/javascript"], ["/assets/hubricon.css", "text/css"], ["/favicon.svg", "image/svg+xml"]]) {
    const r = await fetch(at(p));
    assert.equal(r.status, 200, p);
    assert.ok(r.headers.get("content-type").startsWith(type), p);
  }
});

test("it serves the page, /assets and /lib, and nothing else of the repo", async () => {
  for (const p of ["/package.json", "/CLAUDE.md", "/scripts/trial/serve.mjs", "/lib/../package.json", "/lib/%2e%2e/package.json", "/lib/%2e%2e%2fpackage.json", "/assets/..%2f.env", "/lib/", "/sw.js", "/api/billing"]) assert.equal(await raw(p), 404, p);
  assert.equal((await fetch(at("/lib/owner_page.js"), { method: "POST" })).status, 404);
});

test("the route is the real one: no session is a 401, and the owner's sees their own business on the trial's day", async () => {
  assert.equal((await fetch(at("/api/owner"))).status, 401);
  assert.equal((await fetch(at("/api/owner"), { headers: { authorization: "Bearer somebody-else" } })).status, 401);
  assert.equal((await fetch(at("/api/owner"), { headers: { cookie: "__Host-hubricon_session=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" } })).status, 401);
  const r = await owner();
  assert.equal(r.status, 200);
  const { view } = await r.json();
  assert.equal(view.business, "Ashgrove Industrial Supply");
  // after the call: its three answers wait to be built, and the plain lists they keep are theirs to open
  assert.deepEqual(view.yours.gaps.list.map((g) => [g.when, g.state, g.name]), [["On the call", "heard", null], ["On the call", "heard", null], ["On the call", "heard", null]]);
  assert.deepEqual(view.yours.lists.map((l) => l.name), ["Cutting fluid prices", "Customers this quarter", "Open invoices", "Cutting fluid buyers", "Jobs to finish"]);
});

test("the click-through a film makes: a gap said is kept in their words, waits in Hubris with Build it, and no ready-made list answers it", async () => {
  const words = "Norden put fasteners up again and I only saw it when the bill came. Which suppliers went up on me, and on what?", said = await owner({ gap: { do: "say", words } });
  assert.equal(said.status, 200);
  const a = await said.json(), gap = a.view.yours.gaps.list.at(-1);
  assert.deepEqual([gap.mine, gap.state, gap.words, gap.name ?? null], [true, "heard", words, null]);
  const { html } = await (await fetch(at(`/api/owner?business=${encodeURIComponent(`build=gap:${gap.id}`)}`), { headers: { cookie } })).json();
  assert.match(html, new RegExp(`data-give="${gap.id}"`)); assert.doesNotMatch(html, /data-gap-open|data-own-keep/);
  assert.equal((await owner({ own: { do: "keep", key: `g:${gap.id}` } })).status, 409, "there is no list of it to keep");
  // the plan has no Stripe behind it here, and says so rather than breaking
  assert.equal((await (await fetch(at("/api/owner?plan=1"), { headers: { cookie } })).json()).plan, null);
});

test("--new: an owner who has sent nothing starts on the first step, with the company's own exports there to send", async () => {
  const first = await appOf({ key: "ashgrove", day: 12, fresh: true });
  const get = (p, init = {}) => first.fetch(new Request(`http://127.0.0.1${p}`, init));
  const c = (await get("/")).headers.get("set-cookie").split(";")[0];
  const ask = async (body) => (await get("/api/owner", { method: body ? "POST" : "GET", headers: { cookie: c, host: "127.0.0.1", origin: "http://127.0.0.1", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined })).json();
  assert.equal((await ask()).view.path.stage, "file");
  const text = await (await get("/files/invoices.csv")).text();
  assert.equal((await ask({ file: { name: "invoices.csv", text } })).view.path.stage, "map");
  assert.equal((await get("/files/setup.csv")).status, 404);
  assert.equal((await app.fetch(new Request("http://127.0.0.1/files/invoices.csv"))).status, 404, "only with --new");
});

test("the company as it opens now: no list of Hubris's, and one piece its owner's LLM wrote, on, with today's drops on Today", async () => {
  const now = await appOf({ key: "ashgrove", day: 12, piece: true });
  const cookie = (await now.fetch(new Request("http://127.0.0.1/"))).headers.get("set-cookie").split(";")[0];
  const { view } = await (await now.fetch(new Request("http://127.0.0.1/api/owner", { headers: { cookie } }))).json();
  assert.deepEqual(view.yours.lists, []);
  assert.equal(view.lists?.length ?? 0, 0);
  const { pieces } = await (await now.fetch(new Request("http://127.0.0.1/api/owner", { method: "POST", headers: { cookie, origin: "http://127.0.0.1", "content-type": "application/json" }, body: JSON.stringify({ made: { do: "list" } }) }))).json();
  assert.deepEqual(pieces.map((p) => p.name), ["Deliveries"]);
});
