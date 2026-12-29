// The verifier's own parts, with no browser: the world serves what the live site serves and nothing else, a dead link
// is seen as one, and a journey is found by its name. The journeys themselves run with `npm run verify`.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { JOURNEYS, cleanUrl, leadsSomewhere } from "./journeys.mjs";
import { fileFor, redirectFor, siteWorld } from "./world.mjs";
import { pick } from "./verify.mjs";
import { PAGES } from "../build-pages.mjs";

const world = await siteWorld();
after(() => world.close());
const get = (p) => fetch(world.url + p, { redirect: "manual" });

test("the site is served as Vercel serves it: clean URLs, its redirects, and nothing that is not the site", async () => {
  assert.equal((await get("/")).status, 200);
  assert.equal((await get("/how-it-works")).status, 200);
  const old = await get("/case-study");
  assert.deepEqual([old.status, old.headers.get("location")], [301, "/"]);
  assert.equal((await get("/learn/stale-price")).status, 301, "a whole old folder");
  assert.equal((await get("/start")).status, 301, "bare /start goes to booking");
  assert.equal((await get("/start?meet=x")).status, 200, "a booked call's own link does not");
  for (const p of ["/CLAUDE.md", "/scripts/verify/verify.mjs", "/.claude/pstack/LICENSE", "/docs/foundation/RULES.md", "/api/book", "/.git/config", "/%2e%2e/etc/passwd"]) assert.equal((await get(p)).status, 404, p);
});

test("the booking endpoint is the real one, and what it writes stays here", async () => {
  const r = await fetch(`${world.url}/api/book`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ apply: { first: "Rosa", email: "rosa@example.com", business: "Trinity Metal Works" } }) });
  assert.equal(r.status, 200);
  assert.ok((await r.json()).application.id);
  assert.equal(world.mails.length, 0);
});

test("a dead link is seen, and a live page, a redirect, a function and another site are not called dead", () => {
  const o = "http://127.0.0.1:1";
  assert.equal(leadsSomewhere("/no-such-page", o), false);
  for (const h of ["/book", "/portal", "/pay", "/#steps", "https://example.com/x"]) assert.equal(leadsSomewhere(h, o), true, h);
  assert.equal(redirectFor(new URL("/", o)), null, "the private page's host rule is for its own host");
  assert.equal(fileFor("/%"), null);
});

test("every public page has a journey, names are unique, and a name that means nothing is refused", () => {
  const ids = JOURNEYS.map((j) => `${j.surface}/${j.name}`);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of PAGES.filter((x) => x.sitemap !== false)) assert.ok(JOURNEYS.some((j) => j.says.startsWith(`${cleanUrl(p.file)} opens`)), p.file);
  assert.equal(pick(["demo"]).every((j) => j.surface === "demo"), true);
  assert.equal(pick(["app/kept-list", "app"]).filter((j) => j.name === "kept-list").length, 1);
  assert.throws(() => pick(["nothing"]), /No journey called "nothing"/);
});
