// The home page and /hubris (BRAND.md v7, the founder's direction of 2026-12-17; the offer of 2026-12-19; made short on
// 2026-12-21, BRAND.md v11): a full-bleed hero on footage, the featured tabs, the statement, the three steps, the image
// band, our software (the four systems), hiring, the questions answered, the offer on the one light band, and two
// closing blocks.
// The command band lives on /hubris. Every claim is what is built.
//   node --test scripts/home.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { PAGES, mainWords } from "./build-pages.mjs";
import { APP_NOTE, CLOSE, FILM_NOTE, FDE, FEATURED, HERO, HIRING, OFFER_STEPS, PARTS, QUESTIONS, SOFTWARE, STATEMENT } from "./pages-home.mjs";
import { STACK, VALUE } from "./pages-v2.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const exists = (p) => existsSync(new URL(p, root));
const offer = JSON.parse(read("data/offer.json"));
const decode = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const text = (html) => decode(html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
const main = (f) => { const s = read(f); return s.slice(s.indexOf("<main"), s.indexOf("</main>")); };
const band = (id, next) => { const m = main("index.html"); return m.slice(m.indexOf(`id="${id}"`), next ? m.indexOf(`id="${next}"`) : undefined); };

test("the home page, top to bottom", () => {
  const page = read("index.html");
  const order = ['class="topbar"', '<header class="nav night"', 'id="top"', 'id="featured"', 'id="statement"', 'id="steps"', 'id="software"', 'id="hiring"', 'id="faq"', 'id="offer"', 'id="close"', '<footer class="site-foot night"'];
  const at = order.map((k) => page.indexOf(k));
  assert.ok(at.every((i) => i > 0), `each band is there: ${order.filter((_, i) => at[i] < 0).join(", ")}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in this order");
  assert.match(page, /<a class="topbar" href="\/book" data-cta="bar">/);
  assert.match(page, /<body class="site night x-home">/);
  assert.match(page, /<link rel="stylesheet" href="\/assets\/enterprise\.css">/);
});

test("the hero: one statement over footage, the mechanism, the one button, a way to the engine, and a way to stop the motion", () => {
  const h = band("top", "featured"), t = text(h);
  assert.match(h, /<h1 id="headline"><span>An engineer inside your business\.<\/span> <span class="x-dim">Building what it&#39;s missing\.<\/span><\/h1>/);
  assert.ok(t.includes(HERO.line) && /AI engineer/.test(HERO.line) && /ties into what you already run on/.test(HERO.line) && /in your own words/.test(HERO.line));
  assert.equal((h.match(/class="btn/g) || []).length, 1, "one button");
  assert.ok(h.indexOf('data-cta="hero"') < h.indexOf('href="/hubris"'), "the button first, then the engine");
  // the bar above every page is the way in, with no price (2026-12-21: the price comes at the end of the call)
  assert.match(read("index.html"), /<a class="topbar" href="\/book" data-cta="bar"><span class="topbar-t">Tell us what your business is missing\. We&#39;ll show you what we would build\.<\/span>/);
  assert.doesNotMatch(text(read("index.html")), /\$\d/, "no price anywhere on the home page");
  // the footage: muted, inline, never autoplayed by the markup; its poster stands in; it says what it is
  assert.match(h, /<video class="x-reel x-hero-reel" data-reel muted loop playsinline preload="none" poster="\/assets\/broll\/aisle\.jpg"/);
  assert.doesNotMatch(main("index.html"), /\bautoplay\b/);
  // the footage is generated, and says so: it shows no customer (RULES.md, nothing untrue on a customer surface)
  assert.ok(t.includes(FILM_NOTE));
  assert.match(h, /<button class="x-pause" type="button" data-pause aria-pressed="false">/);
});

test("the statement is the problem in the owner's week, and it ends on the answer", () => {
  const s = band("statement", "steps"), t = text(s);
  for (const line of STATEMENT) assert.ok(t.includes(line), line);
  assert.match(s, /<p class="x-st" data-fill-words>/);
  // the words are all on the page without scripts; only the script greys the ones not yet read
  assert.match(read("assets/enterprise.css"), /\.motion \.x-st \.x-w \{ color: var\(--x-ink4\)/);
});

test("the three steps: the owner names the gaps, it ties in, it builds; no menu of problems", () => {
  const s = band("steps", "software"), t = text(s);
  assert.equal((s.match(/<li><a href="\/how-it-works"/g) || []).length, OFFER_STEPS.length);
  for (const p of OFFER_STEPS) {
    assert.ok(t.includes(p.name) && t.includes(p.line), p.name);
    assert.ok(exists(`assets/broll/${p.reel}.mp4`), `${p.reel} footage exists`);
    assert.ok(exists(`assets/broll/${p.film}.jpg`), `${p.film} still exists`);
  }
  // the four problem pages of 2026-12-17 are gone, and their URLs go home (docs/foundation/COMPANY.md, "Not the offer")
  const vercel = JSON.parse(read("vercel.json"));
  for (const slug of ["accounts", "margin", "stock", "lists"]) {
    assert.ok(!exists(`${slug}.html`) && !PAGES.some((x) => x.file === `${slug}.html`), `${slug}.html is gone`);
    assert.ok(vercel.redirects.some((r) => r.source === `/${slug}` && r.destination === "/" && r.statusCode === 301), `/${slug} goes home`);
  }
  assert.doesNotMatch(text(main("index.html")), /Account retention|Margin protection|Inventory planning|Custom reporting|rebate|win.?back/i);
});

test("our software: the four systems, a large name each with its line, each opening its own page; FDE said once", () => {
  const s = band("software", "hiring"), t = text(s);
  assert.equal((s.match(/<li><a href="\/[a-z]+"><span class="x-sw-t">/g) || []).length, SOFTWARE.length);
  for (const [name, href, line] of SOFTWARE) {
    assert.ok(s.includes(`<a href="${href}"><span class="x-sw-t">${name}</span>`), name);
    assert.ok(t.includes(line), line);
    assert.ok(PAGES.some((x) => `/${x.file.replace(/\.html$/, "")}` === href), `${href} is a page`);
  }
  assert.ok(t.includes(FDE));
  assert.equal((text(main("index.html")).match(/forward-deployed engineer/g) || []).length, 1, "said once");
});

test("hiring, right under the software: callers on commission, as docs/foundation/SALES.md has them, and a way to write", () => {
  const h = band("hiring", "faq"), t = text(h);
  assert.ok(t.includes(HIRING.head) && t.includes(HIRING.line));
  assert.match(HIRING.line, /independent, paid on commission/);
  assert.match(h, /href="\/careers"/);
  assert.ok(exists("assets/platform/seat.jpg"));
  assert.doesNotMatch(h, /class="btn/, "the button stays the demo's");
});

test("intake says only what is built: files the systems make, and a photo of a statement; never video, voice or paper stacks", () => {
  const t = text(main("index.html"));
  assert.doesNotMatch(t, /\bvideos?\b|\bvoice\b|stacks? of paper|any format|whatever you have/i);
});

test("the slideshow under the hero: each step of the value it builds, a tab each, its footage or its drawing, and a link", () => {
  const f = band("featured", "statement"), t = text(f);
  assert.equal((f.match(/role="tab"/g) || []).length, FEATURED.length);
  assert.equal((f.match(/role="tabpanel"/g) || []).length, FEATURED.length);
  for (const x of FEATURED) {
    assert.ok(t.includes(x.title), x.title);
    assert.ok(f.includes(`href="${x.href}"`), x.href);
    if (x.reel) assert.ok(exists(`assets/broll/${x.reel}.mp4`), `${x.reel} footage exists`);
    else assert.ok(x.mark && t.includes(x.mark.lead) && t.includes(x.mark.end), `${x.tab}: a drawn slide says its columns`);
  }
  // each footage slide is a film of the signed-in product itself, and says so
  for (const x of FEATURED.filter((f) => f.reel)) assert.match(x.reel, /^app-/, x.tab);
  assert.ok(t.includes(APP_NOTE), "the films say what they are");
  assert.doesNotMatch(f, /class="btn/, "no second button style");
});

test("the engine's page: the wordmark over its screen, the screen explained, the chapters, the parts", () => {
  const m = main("hubris.html"), t = text(m);
  assert.match(read("hubris.html"), /<title>Hubricon\.com<\/title>/);
  assert.ok(PAGES.some((x) => x.file === "hubris.html"));
  assert.match(m, /<h1[^>]*>Hubris<\/h1>/);
  assert.ok(t.includes(FDE));
  assert.equal((m.match(/class="x-beacon/g) || []).length, 3, "the screen's three parts, A to C");
  assert.equal((m.match(/class="x-chap-i"/g) || []).length, 4);
  for (const p of PARTS) assert.ok(t.includes(p), p);
  assert.match(m, /<a class="x-block x-block-go" href="\/book" data-cta="close">/);
  assert.doesNotMatch(t, /\bvideos?\b(?! )|\bvoice\b|guarantee|risk-free|free trial/i);
});

test("the questions owners ask, answered as the terms say", () => {
  const f = band("faq", "offer"), t = text(f);
  const qs = QUESTIONS(offer);
  assert.equal((f.match(/<details class="x-q" data-q=/g) || []).length, qs.length);
  for (const [q, a] of qs) assert.ok(t.includes(q) && t.includes(a), q);
  assert.match(t, /never sold\. We use it to make Hubris better for every business, but no other business ever sees it\./);
  assert.match(t, /No contract\. You cancel online any time\./);
  assert.match(t, /Do you take a cut\? No\. One flat monthly price, never a percentage/);
  assert.doesNotMatch(t, /guarantee|risk-free|free trial|refund/i);
  // nothing is counted toward a month (2026-12-21): no question asks what would have happened anyway
  assert.doesNotMatch(t, /happened anyway|counts? toward|keeps paying off/i);
});

test("the offer is the one light band, the loudest on the page: what you get, and the demo, with no price", () => {
  const o = band("offer", "close"), t = text(o);
  assert.match(main("index.html"), /<section class="x-band day x-offer" id="offer"/);
  assert.equal((main("index.html").match(/class="[^"]*\bday\b/g) || []).length, 1, "one light band");
  assert.equal((o.match(/<li><span class="x-stack-n">/g) || []).length, STACK().length);
  assert.match(o, /class="pledge pledge-xl"/);
  assert.match(o, /data-cta="offer-band"/);
  assert.ok(t.includes(VALUE));
  assert.doesNotMatch(t, /\$\d|first payment/);
});

test("the close is two blocks side by side: Book a demo, saying what the demo shows, then Start building", () => {
  const c = band("close"), t = text(c);
  assert.match(c, /<a class="x-block x-block-go" href="\/book" data-cta="close">/);
  assert.ok(t.includes(VALUE));
  // Hagen, 2026-12-21, on a card: "Book a demo / Start building"; building starts on the call, so both go to /book
  assert.ok(c.indexOf(">Book a demo<") < c.indexOf(`>${CLOSE.b}<`) && CLOSE.b === "Start building");
  assert.match(c, /<a class="x-block" href="\/book" data-cta="close-build">/);
  assert.equal((main("index.html").match(/class="btn/g) || []).length, 2, "the hero's and the offer's");
});

test("the home page says what it needs to and no more", () => {
  const words = mainWords(read("index.html"));
  // longer than the overhaul's page: the founder asked for the education his reference gives (2026-12-17)
  assert.ok(words <= 1150, `${words} words`);
  assert.doesNotMatch(text(read("index.html")), /Trusted by|founder|Your demo is with|ordering page|Keep them/i);
});

test("the footage is ours, small, and labelled; it plays only on screen and never against a request for less motion", () => {
  const used = new Set([...PAGES.map((p) => read(p.file)).join(" ").matchAll(/\/assets\/broll\/([a-z-]+)\.mp4/g)].map(([, n]) => n));
  assert.ok(used.size >= 6);
  for (const n of used) {
    assert.ok(exists(`assets/broll/${n}.jpg`), `${n} has a poster`);
    assert.ok(statSync(new URL(`assets/broll/${n}.mp4`, root)).size < 1.5e6, `${n} is under 1.5 MB`);
  }
  const js = read("assets/enterprise.js");
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /let paused = calm;/);
  assert.match(js, /IntersectionObserver/);
  // every film of the product is filmed from the signed-in app itself (scripts/broll/film-app.cjs), and the product is
  // the only screen the site shows: no drawn stand-in for it is left
  for (const n of used) if (!["aisle", "machining"].includes(n)) assert.match(n, /^app-/, `${n}: a film of the product, not a drawing of it`);
  assert.match(read("scripts/broll/film-app.cjs"), /scripts\/trial\/serve\.mjs/);
  assert.ok(!exists("scripts/broll/reels.html"), "the drawn reels are gone");
});
