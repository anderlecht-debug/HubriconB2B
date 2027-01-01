// The shell every page shares (scripts/site-blocks.mjs): the blue bar, the near-black header, the footer, the logo.
//   node --test scripts/site-blocks.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CALL, FIXES, FOOT, MARK, SIGN_IN, TABS, TAGLINE, barLine, foot, headShell, nav, siteBlocks } from "./site-blocks.mjs";
import { MARK_D, WORD, ico, lockupSvg, markSvg, tileSvg } from "./brand.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("the one button is Book a demo, to our own booking page", () => {
  assert.deepEqual(CALL, { label: "Book a demo", href: "/book" });
  assert.equal(SIGN_IN, "/app");
});

test("the header: the bar on top, the logo left, the tabs centred, Sign in and the button right", () => {
  const n = nav();
  assert.ok(n.indexOf('class="topbar"') < n.indexOf('<header class="nav night"'), "the blue bar sits on top of the near-black header");
  const [logo, tabs, end] = ['class="nav-mark"', 'class="nav-tabs"', 'class="nav-end"'].map((k) => n.indexOf(k));
  assert.ok(0 < logo && logo < tabs && tabs < end);
  for (const [t, h] of TABS) assert.ok(n.includes(`<a class="nav-tab" href="${h}">${t}</a>`), t);
  assert.ok(TABS.length <= 4, "few enough to read at a glance");
  assert.match(n, /<a class="nav-sign" href="\/app">Sign in<\/a>\s*<a class="btn btn-nav" href="\/book" data-cta="nav">Book a demo /);
  assert.doesNotMatch(n, /nav-fly|Education|Trust|Proof/, "no menus of pages that are gone");
  // the menu holds every problem we fix by its own page, the other tabs, the button and Sign in
  const sheet = n.slice(n.indexOf('id="nav-sheet"'));
  for (const [t, h] of FIXES) assert.ok(sheet.includes(`href="${h}"`) && sheet.includes(`${t}</a>`), t);
  for (const [t] of TABS.slice(1)) assert.ok(sheet.includes(`>${t}</a>`), t);
  assert.match(sheet, /data-cta="sheet"/);
});

test("the menu's problem names take the page's ink on the white sheet", () => {
  // hubricon.css draws .sheet-big white for the old night sheet; enterprise.css turns the sheet white, so it must set the ink too
  assert.match(read("assets/enterprise.css"), /\.site \.sheet-big \{[^}]*\bcolor: var\(--x-ink\)/);
});

test("the booking pages' header offers nothing to click away to but how it works", () => {
  const n = nav({ funnel: true });
  assert.match(n, /<div class="topbar">/);
  assert.doesNotMatch(n, /nav-tabs|data-cta|nav-sheet/);
  assert.match(n, /<a class="nav-sign" href="\/how-it-works">How it works<\/a>/);
});

test("the bar is the way in, with no price (2026-12-21: the price comes at the end of the call)", () => {
  assert.equal(barLine({ proven_to_charge_usd: 1500 }), "Tell us what your business is missing. We'll show you what we would build.");
  assert.doesNotMatch(barLine(), /\$\d/);
});

test("the footer: near-black, the logo, a line that sells the offer, live links only", () => {
  const f = foot();
  assert.match(f, /<footer class="site-foot night">/);
  assert.ok(f.includes(TAGLINE));
  assert.doesNotMatch(f, /Write the number down|manifesto|learn|Education/i);
  for (const [, links] of FOOT) for (const [t, h] of links) assert.ok(f.includes(`<a href="${h}">${t}</a>`), t);
  const css = read("assets/hubricon.css");
  assert.match(css, /\.site-foot\.night \{ background: linear-gradient\(180deg, var\(--night\) 0%, var\(--charcoal\)/, "near-black easing to charcoal");
  assert.match(css, /\.nav\.night::before \{ background: linear-gradient\(180deg, var\(--night\) 0%, var\(--charcoal\)/);
  assert.match(css, /\.topbar \{[^}]*background: var\(--btn\)/, "the bar is the accent");
});

test("the head's shell: the icons and one font request", () => {
  const h = headShell();
  for (const k of ['href="/favicon.ico"', 'href="/favicon.svg"', 'href="/apple-touch-icon.png"', 'href="/assets/hubricon.css"']) assert.ok(h.includes(k), k);
  assert.equal((h.match(/fonts\.googleapis\.com\/css2/g) || []).length, 1);
  assert.deepEqual(Object.keys(siteBlocks()).sort(), ["foot", "head-shell", "nav", "nav-funnel"]);
});

test("the logo is one path in one colour, and the files are the same drawing", () => {
  assert.ok(MARK.includes(`d="${MARK_D}"`) && MARK.includes('fill="currentColor"'));
  assert.equal((MARK.match(/<path/g) || []).length, 1);
  assert.equal(read("assets/logo/hubricon-mark.svg"), markSvg());
  assert.equal(read("assets/logo/hubricon-light.svg"), lockupSvg());
  assert.equal(read("favicon.svg"), tileSvg());
  assert.ok(read("assets/logo/hubricon-dark.svg").includes(WORD.d), "the wordmark is outlined: no file needs the font");
  assert.doesNotMatch(read("assets/logo/hubricon-light.svg"), /<text|font-family/);
  // the logo is black or white and never another colour (Hagen, 2027-01-01)
  for (const f of ["favicon.svg", "assets/app-icon.svg", ...["mark", "mark-white", "light", "dark", "com-light", "com-dark"].map((n) => `assets/logo/hubricon-${n}.svg`)])
    for (const [, c] of read(f).matchAll(/fill="([^"]+)"/g)) assert.ok(["#0a0e17", "#ffffff"].includes(c), `${f}: ${c}`);
  // an .ico that holds PNGs: the header counts them
  const file = readFileSync(new URL("favicon.ico", root));
  assert.equal(file.readUInt16LE(2), 1);
  assert.equal(file.readUInt16LE(4), 3, "16, 32 and 48");
  assert.equal(ico([{ size: 16, data: Buffer.from([1, 2, 3]) }]).length, 6 + 16 + 3);
  // the mark replaced the old one everywhere a page draws it
  for (const f of ["lib/owner_page.js", "lib/consent_page.js", "scripts/visuals.mjs"]) assert.doesNotMatch(read(f), /M13 12h5a2 2 0 0 1 2 2v15\.5h24|M8 11a3 3 0 0 1 3-3h9|mark-dot/, f);
});
