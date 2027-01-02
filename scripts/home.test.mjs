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
import { CLOSE, FILM_NOTE, FDE, FEATURED, HERO, HIRING, ENGINE, QUESTIONS, SERVED, SOFTWARE } from "./pages-home.mjs";
import { FILMS } from "./site-blocks.mjs";import { STACK, VALUE } from "./pages-v2.mjs";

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
  const order = ['class="topbar"', '<header class="nav night"', 'id="top"', 'id="featured"', 'class="x-imgband', 'id="software"', 'id="served"', 'id="hiring"', 'id="close"', '<footer class="site-foot night"'];
  const at = order.map((k) => page.indexOf(k));
  assert.ok(at.every((i) => i > 0), `each band is there: ${order.filter((_, i) => at[i] < 0).join(", ")}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in this order");
  // Hagen, 2026-12-21: "still so much fluff". The problem, the steps, the picture band, the questions and the offer band are gone
  for (const id of ["statement", "steps", "faq", "offer"]) assert.ok(!page.includes(`id="${id}"`), `no ${id} band`);
  // the model's picture band stays, words and all (Hagen: keep them "if that is easy for them to understand for what ontology is"), labelled Poneglyph (Hagen, 2026-12-22)
  assert.match(page, /Poneglyph<\/p>\s*<p class="x-imgband-h">One map of your business\. Every account, item, price, order, invoice, payment and supplier bill, connected\.<\/p>/);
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
  const h = band("hiring", "close"), t = text(h);
  assert.ok(t.includes(HIRING.head));
  assert.doesNotMatch(t, /Pull up a chair/i, "Hagen: \"I don't like pull up a chair\"");
  assert.match(h, /href="\/careers#try"/);
  assert.doesNotMatch(h, /class="btn/, "the button stays the demo's");
});

test("intake says only what is built: files the systems make, and a photo of a statement; never video, voice or paper stacks", () => {
  const t = text(main("index.html"));
  assert.doesNotMatch(t, /\bvideos?\b|\bvoice\b|stacks? of paper|any format|whatever you have/i);
});

test("the slideshow under the hero: a photo and one line each, the way the reference site does it, a tab each, and a link", () => {
  // Hagen, 2026-12-21: the steps with the app's screens ("the gaps in your words looks terrible") become photo cards
  const f = band("featured", "software"), t = text(f);
  assert.equal((f.match(/role="tab"/g) || []).length, FEATURED.length);
  assert.equal((f.match(/role="tabpanel"/g) || []).length, FEATURED.length);
  for (const x of FEATURED) {
    assert.ok(t.includes(x.title), x.title);
    assert.ok(f.includes(`href="${x.href}"`), x.href);
    assert.ok(exists(`assets/photos/${x.photo}.jpg`), `${x.photo} photo exists`);
  }
  assert.doesNotMatch(t, /Your words|You name it|It starts with what you say is missing/);
  assert.doesNotMatch(f, /class="btn/, "no second button style");
});

test("the engine's page: its name and line, the whole system in one drawing, the model, who it is for, what an owner sees", () => {
  const m = main("hubris.html"), t = text(m);
  assert.match(read("hubris.html"), /<title>Hubricon\.com<\/title>/);
  assert.ok(PAGES.some((x) => x.file === "hubris.html"));
  assert.match(m, /<h1[^>]*>Hubris<\/h1>/);
  assert.ok(t.includes(FDE));
  assert.deepEqual([...m.matchAll(/<section class="pu-[^"]*" id="([a-z]+)"/g)].map((x) => x[1]), ["top", "engine", "model", "for", "screens"]);
  assert.match(m, /<svg class="pu-art"[^>]*role="img" aria-label="Hubris: /, "the drawing says what it shows");
  assert.equal(ENGINE.length, 6);
  for (const [, title, line] of ENGINE) assert.ok(t.includes(title) && t.includes(line), title);
  assert.match(m, /<a class="x-block x-block-go" href="\/book" data-cta="close">/);
  assert.doesNotMatch(t, /\bvideos?\b(?! )|\bvoice\b|guarantee|risk-free|free trial/i);
});

test("the systems' pages: each drawn in line or glass with no invented figure on it, and each with one h1 and a close", () => {
  for (const [file, name] of [["poneglyph.html", "Poneglyph"], ["argo.html", "Argo"], ["hermes.html", "Hermes"], ["hubris.html", "Hubris"]]) {
    const m = main(file);
    assert.equal((m.match(/<h1/g) || []).length, 1, file);
    assert.match(m, new RegExp(`<h1[^>]*>${name}</h1>`));
    assert.match(m, /class="x-close" id="close"/, file);
    for (const [, label] of m.matchAll(/<text[^>]*>([^<]*)<\/text>/g)) assert.doesNotMatch(label, /\d/, `${file}: "${label}" reads as a figure`);
  }
  // the morning check and putting a list back are built (docs/build/ARGO.md, steps two to four)
  assert.match(text(main("argo.html")), /Checks the lists you keep on your own files each morning/);
  assert.doesNotMatch(text(main("hermes.html")), /Being built|draft/i, "nothing is promised ahead of being built, and nothing writes to an owner's customers");
});

test("the close is two blocks side by side: Book a demo, saying what the demo shows, then Start building", () => {
  const c = band("close"), t = text(c);
  assert.match(c, /<a class="x-block x-block-go" href="\/book" data-cta="close">/);
  assert.ok(t.includes(VALUE));
  // Hagen, 2026-12-21, on a card: "Book a demo / Start building"; building starts on the call, so both go to /book
  assert.ok(c.indexOf(">Book a demo<") < c.indexOf(`>${CLOSE.b}<`) && CLOSE.b === "Start building");
  assert.match(c, /<a class="x-block" href="\/book" data-cta="close-build">/);
  assert.equal((main("index.html").match(/class="btn/g) || []).length, 1, "the hero's");
});

test("the home page says what it needs to and no more", () => {
  const words = mainWords(read("index.html"));
  // longer than the overhaul's page: the founder asked for the education his reference gives (2026-12-17)
  assert.ok(words <= 1150, `${words} words`);
  assert.doesNotMatch(text(read("index.html")), /Trusted by|founder|Your demo is with|ordering page|Keep them/i);
});

test("the footage is ours, small, and labelled; it plays only on screen and never against a request for less motion", () => {
  const used = new Set([...PAGES.map((p) => read(p.file)).join(" ").matchAll(/\/assets\/broll\/([a-z-]+)\.mp4/g)].map(([, n]) => n));
  // the four films of the software are the ones the filming makes by pressing through it, and fails on when a screen is not there any more
  assert.deepEqual([...used].sort(), ["aisle", ...Object.keys(FILMS).sort(), "machining"]);
  const filming = read("scripts/broll/clips.mjs"); for (const n of Object.keys(FILMS)) assert.match(filming, new RegExp(`\\b${n.slice(4)}\\b`), `${n} is filmed`);
  for (const n of used) {
    assert.ok(exists(`assets/broll/${n}.jpg`), `${n} has a poster`);
    assert.ok(statSync(new URL(`assets/broll/${n}.mp4`, root)).size < 1.5e6, `${n} is under 1.5 MB`);
  }
  const js = read("assets/enterprise.js");
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /let paused = calm;/);
  assert.match(js, /IntersectionObserver/);
  // every film of the product is filmed from the signed-in app itself (scripts/broll/clips.mjs), and the product is
  // the only screen the site shows: no drawn stand-in for it is left
  for (const n of used) if (!["aisle", "machining"].includes(n)) assert.match(n, /^app-/, `${n}: a film of the product, not a drawing of it`);
  assert.match(filming, /appWorld\(\{ fresh: true, builder: true/);
  assert.ok(!exists("scripts/broll/reels.html"), "the drawn reels are gone");
});

test("who we serve: a photo each, its name and one line, with no stock label (Hagen: \"get rid of that label\")", () => {
  const s = band("served", "hiring"), t = text(s);
  for (const [img, name, line] of SERVED) {
    assert.ok(exists(`assets/photos/${img}.jpg`), img);
    assert.ok(t.includes(name) && t.includes(line), name);
  }
  assert.doesNotMatch(t, /stock|not customers/i);
  assert.match(read("assets/photos/SOURCES.md"), /Unsplash License/);
});
