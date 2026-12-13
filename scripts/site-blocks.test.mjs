// The shared pieces, held to the honesty rules: the nav and footer on every public page,
// a planned course never presented as one that exists, an empty video slot that says so
// in the future tense, a testimonial only with consent, and a scoreboard illustration
// counted by the same rules as the terms.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { siteBlocks, counts, board, checkTestimonial, CALL, SIGN_IN } from "./site-blocks.mjs";
import { COURSES } from "../lib/learn.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const lib = json("data/library.json");
const PUBLIC = ["index.html", "case-study.html", "honesty.html", "your-data.html", "terms.html", "privacy.html", "verify.html", "manifesto.html", "learn/index.html", "learn/fee-staircase.html", "learn/price-curve.html", "learn/fee-staircase-card.html", "learn/price-curve-card.html", "learn/capital-and-cash.html", "learn/capital-and-cash-card.html", "learn/shopify-margin.html", "learn/shopify-margin-card.html", "learn/operators-math.html", "learn/operators-math-card.html", "how-it-works.html", "offer.html"];

test("every public page carries the one nav and the one footer, and the script that runs them", () => {
  const blocks = siteBlocks();
  for (const page of PUBLIC) {
    const h = read(page);
    assert.ok(h.includes(`<!-- build:nav -->${blocks.nav}<!-- /build:nav -->`), `${page}: the nav, as built`);
    assert.ok(h.includes(`<!-- build:foot -->${blocks.foot}<!-- /build:foot -->`), `${page}: the footer, as built`);
    assert.match(h, /src="\/assets\/(site|home)\.js"/, `${page}: loads the nav's script`);
    assert.equal((h.match(/<header class="nav"/g) || []).length, 1, `${page}: one bar`);
  }
  assert.match(read("assets/home.js"), /from "\.\/site\.js"/);
});

test("the library: live courses are the ones that exist; planned ones link nowhere, anywhere", () => {
  const live = lib.courses.filter((c) => c.status === "live");
  const planned = lib.courses.filter((c) => c.status === "planned");
  assert.deepEqual(live.map((c) => c.slug).sort(), Object.keys(COURSES).sort(), "live means signed up for in lib/learn.js");
  for (const c of live) assert.equal(c.path, COURSES[c.slug].path);
  for (const c of lib.courses) assert.ok(["live", "planned"].includes(c.status), `${c.slug}: live or planned, nothing in between`);
  for (const c of planned) {
    assert.equal(c.path, undefined, `${c.slug}: a planned course has no page to link to`);
    assert.ok(c.lessons.length > 0, `${c.slug}: a plan names its lessons`);
    for (const page of PUBLIC) {
      for (const [, inner] of read(page).matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) {
        assert.ok(!text(inner).includes(c.title), `${page}: "${c.title}" is planned, so no link carries it`);
      }
    }
  }
  for (const page of PUBLIC) assert.doesNotMatch(text(read(page)), /coming soon/i, page);
});

test("each live course's lessons are its page's lessons, each with its video slot", () => {
  const seen = new Set();
  for (const live of lib.courses.filter((c) => c.status === "live")) {
    const course = read(`${live.path.slice(1)}.html`);
    const ids = [...course.matchAll(/<article class="(?:lesson|ls-lesson)" id="([^"]+)"/g)].map(([, id]) => id);
    assert.deepEqual(live.lessons.map((l) => l.id), ids, live.slug);
    for (const id of ids) {
      assert.match(course, new RegExp(`<!-- build:video-${id} -->`), `${live.slug}/${id}: a slot for its video`);
      assert.ok(!seen.has(id), `lesson id ${id} is used by two courses; video slots are keyed by it`);
      seen.add(id);
    }
  }
});

test("an empty video slot says, in the future tense, what will play there; a full one plays it", () => {
  const blocks = siteBlocks();
  const film = lib.films.case_study;
  if (film.src) assert.match(blocks["film-case"], new RegExp(`<video[^>]*src="${film.src}"`));
  else {
    assert.match(blocks["film-case"], /will play here/);
    assert.doesNotMatch(blocks["film-case"], /<video|play-button|▶/, "nothing pretends to play");
  }
  for (const c of lib.courses.filter((x) => x.status === "live")) {
    const trailer = blocks[`trailer-${c.slug}`];
    if (c.trailer && c.trailer.src) assert.match(trailer, /<video/);
    else assert.match(trailer, /will play here/, `${c.slug}: an empty trailer slot says what will play there`);
    assert.match(read(`${c.path.slice(1)}.html`), new RegExp(`<!-- build:trailer-${c.slug} -->`), `${c.slug}: the trailer slot sits on the cover`);
    for (const l of c.lessons) {
      const slot = blocks[`video-${l.id}`];
      if (l.video) assert.match(slot, /<video/);
      else {
        assert.match(slot, /will play here/, `${c.slug}#${l.id}: an empty lesson slot says what will play there`);
        assert.doesNotMatch(slot, /<video|play-button|▶/, "nothing pretends to play");
      }
    }
  }
  for (const c of lib.courses) {
    for (const v of [c.trailer, ...(c.lessons || []).map((l) => l.video)]) {
      assert.ok(v == null || (typeof v.src === "string" && /^(\/media\/|https:\/\/)/.test(v.src)), `${c.slug}: a video is null or a real src`);
    }
  }
});

test("the results wall: a client's own words with consent, a date and a Record month, or a reserved frame", () => {
  const list = json("data/testimonials.json").testimonials;
  list.forEach(checkTestimonial);
  const wall = siteBlocks().wall;
  assert.equal((wall.match(/frame-said/g) || []).length, list.length);
  assert.equal((wall.match(/frame-reserved/g) || []).length, Math.max(0, 3 - list.length));
  assert.throws(() => checkTestimonial({ client: "A", quote: "Great.", record_month: "2026-11" }), /consent_on/);
  assert.throws(() => checkTestimonial({ client: "A", quote: "Great.", consent_on: "yes", record_month: "2026-11" }), /date/);
  // The founder, 2026-10-01 evening: a wall that reads zero "does the opposite of what we want …
  // we can add it later". Its code stays; no public page carries it, or links to it, until a
  // client's consent fills a frame.
  for (const page of PUBLIC) {
    const h = read(page);
    if (!list.length) {
      assert.doesNotMatch(h, /id="results"|data-wall/, `${page}: no results wall while it would read zero`);
      assert.doesNotMatch(h, />Results<|>The results wall</, `${page}: no link to a results wall`);
    }
    assert.doesNotMatch(text(h), /\b(\d+\+? (happy )?clients|trusted by|as seen (in|on))\b/i, `${page}: no client count or logo bar`);
  }
});

test("the scoreboard illustration is counted by the terms' rules and labelled as an illustration", () => {
  assert.equal(counts({ grade: "isolated", expected: 1200, measured: 1340 }), 1200, "never above the promise");
  assert.equal(counts({ grade: "attributable", expected: 800, measured: 610 }), 610, "a miss stays at what it earned");
  assert.equal(counts({ grade: "direct", expected: 310, measured: 350 }), 350, "a direct dollar counts what was paid");
  assert.equal(counts({ grade: "isolated", expected: 90, measured: 18 }), 0, "nothing under $25");
  assert.equal(counts({ grade: "unmeasurable", expected: 500, measured: 500 }), 0, "unmeasurable banks nothing");
  const il = json("data/scoreboard-illustration.json");
  const month = il.moves.reduce((t, m) => t + counts(m), 0);
  const b = board(il);
  assert.ok(b.includes(`$${month.toLocaleString("en-US")}`));
  assert.ok(b.includes(`$${(il.proven_before_this_month + month).toLocaleString("en-US")}`));
  const rules = text(read("scripts/blocks/attribution.html"));
  for (const r of ["Never above the promise", "Nothing under $25", "Misses stay"]) assert.ok(rules.includes(r), `the terms still say "${r}"`);
  const sb = read("how-it-works.html").match(/<section[^>]*id="record"[\s\S]*?<\/section>/)[0];
  // since 2026-12-09 the example Record is Henderson Supply's moves, written down and not yet checked
  // (assets/demo-henderson.json; the A/C shop's Record of 2026-11-30 is in archive/how-it-works-2026-12-09.html)
  assert.match(sb, /<span class="label label-box">An invented example<\/span>/, "the example Record is labelled where it is shown");
  assert.doesNotMatch(sb, /You're up|is free|went live|\blanded\b|\bmissed\b/i, "the example claims no result");
  // its dollars are invented, so no line on it says what anyone gained, or that a month was free
  assert.doesNotMatch(b, /You're up|is free|went live/, "the example claims no result");
  assert.match(b, /<p class="board-line">Your Record shows what it counted beside our bill\.<\/p>/);
});

test("every place /offer says a promise is written points at the paragraph that says it", () => {
  const terms = read("terms.html");
  // since 2026-12-09 the three places are links under the close's promise, not a band of tiles
  const trust = read("offer.html").match(/<p class="cc-links">[\s\S]*?<\/p>/)[0];
  assert.equal((trust.match(/<a href=/g) || []).length, 3);
  for (const [, page, anchor] of trust.matchAll(/href="\/(terms|your-data|honesty)(?:#([a-z-]+))?"/g)) {
    if (anchor) assert.match(page === "terms" ? terms : read(`${page}.html`), new RegExp(`id="${anchor}"`), `/${page}#${anchor}`);
  }
  assert.match(terms, /<h2 id="invoicing">[\s\S]*?We keep no card on file/);
  assert.match(terms, /<h2 id="proving-month">[\s\S]*?never a percentage of your\s+ad spend/);
  assert.match(read("your-data.html"), /Never used to advise another client/);
});

test("the course strip links every live course on the shelf, and only those; since v2 it lives behind the Education tab", () => {
  const lib = json("data/library.json");
  const shelf = lib.courses.filter((c) => c.shelf !== "archive");
  const strip = siteBlocks()["library-strip"];
  const hrefs = [...strip.matchAll(/<a class="strip-tile" href="([^"]+)"/g)].map(([, h]) => h);
  assert.deepEqual(hrefs, shelf.filter((c) => c.status === "live").map((c) => c.path));
  for (const c of lib.courses.filter((x) => x.status !== "live" || x.shelf === "archive")) assert.ok(!strip.includes(`>${c.title}<`), `${c.title} is planned or archived: not on the strip`);
  // The brief of 2026-11-28: "The library strip leaves the home page (Hyros keeps deep content behind
  // the nav); Education stays a tab." Every live course is still one click from the bar.
  const home = read("index.html");
  assert.ok(!home.includes('class="lib-strip"'), "the home page carries no library strip");
  const nav = siteBlocks().nav;
  for (const c of shelf.filter((x) => x.status === "live")) assert.ok(nav.includes(`href="${c.path}"`), `${c.title}: one click from the bar`);
});

test("the bar since v2: the mark, the tabs, Sign in and the one button; the footer claims only what is true at this price", () => {
  // The founder, 2026-11-28: the nav "keeps the mark, the tabs and gains 'Sign in' plus the ink button".
  const { nav, foot } = siteBlocks();
  // the one button since the founder's call of 2026-12-12 (evening): "It should literally only be book a demo"
  assert.equal(CALL.href, "/book");
  assert.equal(CALL.label, "Book a demo");
  assert.match(nav, /<a class="nav-mark" href="\/"/);
  assert.match(nav, new RegExp(`<a class="nav-sign" href="${SIGN_IN}">Sign in</a>`));
  assert.match(nav, new RegExp(`<a class="sheet-mid" href="${SIGN_IN}">Sign in</a>`), "and on a phone, in the menu");
  assert.equal((nav.match(/class="btn /g) || []).length, 1, "one button in the bar");
  assert.match(nav, /<a class="btn btn-nav" href="\/book" data-cta="nav">Book a demo <span class="arrow" aria-hidden="true">→<\/span><\/a>/);
  // "Paid on proof." and "The guarantee" were true of the $6,000 offer, invoiced only when its Record
  // cleared the fee. At $1,000 a month, paid on the page, neither is on offer until the founder says yes.
  for (const gone of ["Paid on proof", "The guarantee", "/apply", "Book your call", "calendly"]) {
    assert.ok(!nav.includes(gone) && !foot.toLowerCase().includes(gone.toLowerCase()), `"${gone}" is off the bar and the footer`);
  }
  // the manifesto's headline since 2026-11-28, and true today: every move is written down with its dollars before it goes live
  assert.match(foot, /<p class="foot-motto">Write the number down first\.<\/p>/);
  // the small print says what each kind of figure is: the case studies modeled from public data,
  // the Record on How it works invented. It announces no absence (the founder, 2026-11-29: "we have
  // no trust by us saying that we have no clients"), and names no scoreboard the site lacks
  assert.match(foot, /<p class="foot-legal">Case studies are modeled from public data; the Record on How it works is an invented example\. © 2026 Hubricon<\/p>/);
  assert.doesNotMatch(foot, /data-proof-pending|no clients?\b|client results|\byet\b/i);
  assert.doesNotMatch(foot, /scoreboard|estimates modeled from public pages/i);
});
