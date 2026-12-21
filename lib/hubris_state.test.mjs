// Hubris's state beside its mark, the company menu behind the person's initial, and signing out (lib/hubris_state.js,
// lib/owner_page.js topBar, assets/owner-app.js; docs/build/FDE.md, "What the signed-in screen shows").
//   node --test lib/hubris_state.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hubrisState } from "./hubris_state.js";
import { companyMenu, topBar } from "./owner_page.js";
import { MENU, NEVER_SAY, ROOMS } from "./owner.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const move = (o) => ({ id: "c1", move: "A move.", needsYes: true, lead: false, who: null, ...o });
const live = (coming = [], o = {}) => ({ business: "Henderson Supply", person: "Dale", state: "live", rooms: ROOMS, menu: MENU, calls: { coming }, ...o });

test("the state, in words: reading, waiting on a yes, acting, then quiet", () => {
  assert.deepEqual(hubrisState(live([], { state: "loading", line: "Reading your invoices: 4,210 lines." })),
    { key: "reading", count: 0, words: "Reading your invoices: 4,210 lines." });
  // the count is what waits for a yes; the account named is the one Today shows first (one that stopped buying an item)
  const waiting = [move({ id: "a", who: "Cedar Creek Café" }), move({ id: "b", who: "Acme Foods", lead: true }), move({ id: "c", needsYes: false })];
  assert.deepEqual(hubrisState(live(waiting)), { key: "waiting", count: 2, words: "2 wait for your yes. Acme Foods first." });
  assert.deepEqual(hubrisState(live([move({ who: null })])), { key: "waiting", count: 1, words: "1 waits for your yes." });
  // nothing waits, but moves go ahead inside the house rules unless stopped
  assert.deepEqual(hubrisState(live([move({ needsYes: false })])), { key: "acting", count: 0, words: "One move goes ahead unless you stop it." });
  assert.equal(hubrisState(live([move({ needsYes: false }), move({ needsYes: false })])).words, "2 moves go ahead unless you stop them.");
  assert.deepEqual(hubrisState(live()), { key: "quiet", count: 0, words: "Nothing needs you right now." });
  // a file the owner must send again comes before anything else but a read; an old one after the moves
  assert.equal(hubrisState(live(waiting, { state: "broken" })).words, "A file needs sending again.");
  assert.equal(hubrisState(live([], { state: "stale" })).words, "A newer file would help.");
  assert.equal(hubrisState(live([], { state: "empty" })).words, "Waiting for your first file.");
  assert.equal(hubrisState({ business: "Henderson Supply", state: "setup" }).words, "Hubris is on.");
  for (const v of [live(), live(waiting), live([], { state: "broken" }), live([], { state: "stale" })]) {
    assert.doesNotMatch(hubrisState(v).words, NEVER_SAY);
    assert.doesNotMatch(hubrisState(v).words, /[!—–]/);
  }
});

test("the top bar: the mark in its ring with the count, the company's own Hubris, and the state beside it", () => {
  const bar = topBar(live([move({ who: "Acme Foods" }), move({ id: "c2" })]), "home");
  assert.match(bar, /<span class="ow-pulse ow-ring is-waiting" role="img" aria-label="Hubris: 2 wait for your yes\. Acme Foods first\."><svg[^>]*>[\s\S]*?<\/svg><b class="ow-count" aria-hidden="true">2<\/b><\/span>/);
  assert.ok(bar.includes('<p class="ow-business">Henderson Supply<span class="ow-hub-n"> · Hubris</span></p>'));
  assert.ok(bar.includes('<p class="ow-state" data-state-said>2 wait for your yes. Acme Foods first.</p>'));
  // with nothing waiting there is no count on the ring
  assert.ok(!topBar(live(), "home").includes("ow-count"));
  // in setup only the mark and the name: no tab or menu leads anywhere yet
  const setup = topBar({ business: "Henderson Supply", state: "setup" });
  assert.ok(!setup.includes("ow-tabs") && !setup.includes("data-menu"));
});

test("the company menu: the person's initial opens Settings and signing out, and nothing that leads nowhere", () => {
  const menu = companyMenu(live(), "home");
  assert.match(menu, /<summary class="ow-me" aria-label="Dale, Henderson Supply: the menu"><span class="ow-me-n">Dale<\/span><span class="ow-initial" aria-hidden="true">D<\/span><\/summary>/);
  assert.deepEqual([...menu.matchAll(/<a class="ow-menu-i[^"]*" href="#([a-z]+)"/g)].map((m) => m[1]), MENU.map((m) => m.key));
  for (const m of MENU) assert.ok(["wiring"].includes(m.key), `${m.key}: a room the app draws`);
  assert.ok(menu.includes('<button type="button" class="ow-menu-out" data-sign-out>Sign out</button>'));
  // no name known: the business's initial, and no name beside it
  assert.match(companyMenu(live([], { person: null }), "home"), /<summary class="ow-me" aria-label="Henderson Supply: the menu"><span class="ow-initial" aria-hidden="true">H<\/span>/);
  // a name is escaped like everything else on the page
  assert.ok(companyMenu(live([], { person: "<b>" }), "home").includes("&lt;b&gt;"));
});

test("the app wires the menu and signing out, and the frame's style is on the design system's tokens", () => {
  const app = read("assets/owner-app.js");
  // signing out forgets any sitting on this device, has the server end the session and clear its cookie
  // (lib/sign_in_server.js), and says so on the sign-in screen
  const out = app.slice(app.indexOf('if (!e.target.closest?.("[data-sign-out]")) return;'));
  assert.ok(out.length > 100, "the sign-out handler");
  for (const step of ["sitForget();", "await signOut();", "showSignin(WORDS.signedOut);"]) assert.ok(out.slice(0, 700).includes(step), step);
  assert.match(app, /const menu = \$\("\[data-menu\]\[open\]"\);\n  if \(e\.key === "Escape" && menu\)/, "Escape closes the menu");
  // the owner app's own stylesheet is read after the design system on every page that draws it, and has no colour of its own
  for (const page of ["app.html", "demo.html", "forest.html"]) {
    assert.match(read(page), /<link rel="stylesheet" href="\/assets\/hubricon\.css">\n<link rel="stylesheet" href="\/assets\/owner\.css">/, page);
  }
  const css = read("assets/owner.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i, "tokens only");
  assert.doesNotMatch(css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, "").replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, ""), /animation/, "the ring moves only for those who have not asked for less motion");
});
