// Hubris's state beside its mark, the company menu behind the person's initial, and signing out (lib/hubris_state.js,
// lib/owner_page.js topBar, assets/owner-app.js; docs/build/FDE.md, "What the signed-in screen shows").
//   node --test lib/hubris_state.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hubrisState, nothingOpen } from "./hubris_state.js";
import { companyMenu, topBar } from "./owner_page.js";
import { MENU, NEVER_SAY, ROOMS } from "./owner.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const live = (o = {}) => ({ business: "Henderson Supply", person: "Dale", state: "live", rooms: ROOMS, menu: MENU, ...o });

test("the state, in words: reading, a file to send again, the owner's own lists, then quiet", () => {
  assert.deepEqual(hubrisState(live({ state: "loading", line: "Reading your invoices: 4,210 lines." })),
    { key: "reading", words: "Reading your invoices: 4,210 lines." });
  assert.deepEqual(hubrisState(live()), { key: "quiet", words: "Nothing needs you right now." });
  // what the owner keeps or can keep: Hubris makes no move of its own (Hagen, 2026-12-19: "Only what owners name or keep")
  assert.deepEqual(hubrisState(live({ own: { due: [{ total: 3 }, { total: 0 }] } })), { key: "waiting", words: "One of your lists has names today." });
  assert.equal(hubrisState(live({ own: { due: [{ total: 3 }, { total: 2 }] } })).words, "2 of your lists have names today.");
  // nothing the map used to find about a customer is counted (Hagen, 2026-12-31); what is missing is never sat beside "nothing needs you"
  assert.deepEqual(hubrisState(live({ gaps: [{}, {}], moreGaps: 3 })), { key: "quiet", words: "Nothing needs you right now." });
  assert.deepEqual(hubrisState(live({ missing: { said: [{ id: "g1" }], gaps: [{ id: "hand:a" }, { id: "hand:b", asked: "g2" }] } })), { key: "waiting", words: "3 things stand under What's missing." });
  assert.equal(hubrisState(live({ missing: { said: [], gaps: [{ id: "hand:a" }, { id: "hand:b", asked: "g2" }] }, answers: [{ gap: "g2", on: true }] })).words, "One thing stands under What's missing.");
  // a file the owner must send again comes before anything else but a read
  assert.equal(hubrisState(live({ state: "broken", own: { due: [{ total: 3 }] } })).words, "A file needs sending again.");
  assert.equal(hubrisState(live({ state: "stale" })).words, "A newer file would help.");
  assert.equal(hubrisState(live({ state: "empty" })).words, "Waiting for your first file.");
  assert.equal(hubrisState({ business: "Henderson Supply", state: "setup" }).words, "Hubris is on.");
  for (const v of [live(), live({ state: "broken" }), live({ state: "stale" })]) {
    assert.doesNotMatch(hubrisState(v).words, NEVER_SAY);
    assert.doesNotMatch(hubrisState(v).words, /[!—–]/);
  }
});

test("the top bar: the mark in its ring, the company's own Hubris, and the state beside it", () => {
  const bar = topBar(live({ own: { due: [{ total: 3 }] } }), "home");
  assert.match(bar, /<span class="ow-pulse ow-ring is-waiting" role="img" aria-label="Hubris: One of your lists has names today\."><svg[^>]*>[\s\S]*?<\/svg><\/span>/);
  assert.ok(bar.includes('<p class="ow-business">Henderson Supply<span class="ow-hub-n"> · Hubris</span></p>'));
  assert.ok(bar.includes('<p class="ow-state" data-state-said>One of your lists has names today.</p>'));
  assert.ok(!bar.includes("ow-count"), "no count on the ring");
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
  assert.match(companyMenu(live({ person: null }), "home"), /<summary class="ow-me" aria-label="Henderson Supply: the menu"><span class="ow-initial" aria-hidden="true">H<\/span>/);
  // a name is escaped like everything else on the page
  assert.ok(companyMenu(live({ person: "<b>" }), "home").includes("&lt;b&gt;"));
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
  for (const page of ["app.html", "demo.html", "admin.html"]) {
    assert.match(read(page), /<link rel="stylesheet" href="\/assets\/hubricon\.css">\n<link rel="stylesheet" href="\/assets\/owner\.css">/, page);
  }
  const css = read("assets/owner.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i, "tokens only");
  assert.doesNotMatch(css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, "").replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, ""), /animation/, "the ring moves only for those who have not asked for less motion");
});

test("a list of theirs with something on it, not due today, is never sat beside 'nothing needs you'", () => {
  const v = live({ lists: [{ name: "Who owes you past due", left: 1 }], software: { on: [] } });
  assert.deepEqual(hubrisState(v), { key: "waiting", words: "Who owes you past due has 1." });
  assert.equal(nothingOpen({ ...v, line: "Nothing needs you right now." }), "Nothing else needs you right now. Who owes you past due has 1 on it.");
  assert.equal(nothingOpen({ line: "Nothing needs you right now.", lists: [{ name: "x", left: 0 }] }), "Nothing needs you right now.");
  assert.equal(nothingOpen({ line: "Nothing is waiting on you today.", lists: [{ name: "Who owes you past due", left: 3 }] }), "Nothing else is waiting on you today. Who owes you past due has 3 on it.", "nor on the Today of their people");
});
