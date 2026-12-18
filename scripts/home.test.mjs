// The home page, the problem pages and /hubris (BRAND.md v7, the founder's direction of 2026-12-17): a full-bleed hero
// on footage, the featured tabs, the statement, the index of problems, the chapters of how it works, alongside, the
// questions owners ask, the cost, the questions answered, the offer on the one light band, and two closing blocks.
// The command band lives on /hubris. Every claim is what is built.
//   node --test scripts/home.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { PAGES, mainWords } from "./build-pages.mjs";
import { ALONGSIDE, ASKED, FILM_NOTE, CHAPTERS, FDE, FEATURED, HERO, PARTS, PROBLEMS, PROBLEM_PAGES, QUESTIONS, STATEMENT } from "./pages-home.mjs";
import { COST_EXAMPLE, STACK, costOf, promise } from "./pages-v2.mjs";
import { HOLD_BACK, MEASURE_AFTER_DAYS } from "../lib/agent.js";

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
  const order = ['class="topbar"', '<header class="nav night"', 'id="top"', 'id="featured"', 'id="statement"', 'id="problems"', 'id="how"', 'id="alongside"', 'id="asked"', 'id="cost"', 'id="faq"', 'id="offer"', 'id="close"', '<footer class="site-foot night"'];
  const at = order.map((k) => page.indexOf(k));
  assert.ok(at.every((i) => i > 0), `each band is there: ${order.filter((_, i) => at[i] < 0).join(", ")}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in this order");
  assert.match(page, /<a class="topbar" href="\/book" data-cta="bar">/);
  assert.match(page, /<body class="site night x-home">/);
  assert.match(page, /<link rel="stylesheet" href="\/assets\/enterprise\.css">/);
});

test("the hero: one statement over footage, the mechanism, the one button, a way to the engine, and a way to stop the motion", () => {
  const h = band("top", "featured"), t = text(h);
  assert.match(h, /<h1 id="headline"><span>Your business isn&#39;t a template\.<\/span> <span class="x-dim">So we don&#39;t hand you one\.<\/span><\/h1>/);
  assert.ok(t.includes(HERO.line) && /AI engineer/.test(HERO.line) && /alongside the software you already have/.test(HERO.line));
  assert.equal((h.match(/class="btn/g) || []).length, 1, "one button");
  assert.ok(h.indexOf('data-cta="hero"') < h.indexOf('href="/hubris"'), "the button first, then the engine");
  // the promise rides the bar above every page, so the hero can stay one statement
  assert.match(read("index.html"), /<a class="topbar" href="\/book" data-cta="bar"><span class="topbar-t">You don&#39;t pay for month two unless we&#39;ve brought you \$1,000 in sales or savings\.<\/span>/);
  // the footage: muted, inline, never autoplayed by the markup; its poster stands in; it says what it is
  assert.match(h, /<video class="x-reel x-hero-reel" data-reel muted loop playsinline preload="none" poster="\/assets\/broll\/aisle\.jpg"/);
  assert.doesNotMatch(main("index.html"), /\bautoplay\b/);
  // the footage is generated, and says so: it shows no customer (RULES.md, nothing untrue on a customer surface)
  assert.ok(t.includes(FILM_NOTE));
  assert.match(h, /<button class="x-pause" type="button" data-pause aria-pressed="false">/);
});

test("the statement is the problem in the owner's week, and it ends on the answer", () => {
  const s = band("statement", "problems"), t = text(s);
  for (const line of STATEMENT) assert.ok(t.includes(line), line);
  assert.match(s, /<p class="x-st" data-fill-words>/);
  // the words are all on the page without scripts; only the script greys the ones not yet read
  assert.match(read("assets/enterprise.css"), /\.motion \.x-st \.x-w \{ color: var\(--x-ink4\)/);
});

test("the index of problems leads to a page for each, and each page is built", () => {
  const s = band("problems", "how");
  assert.equal((s.match(/<li><a href="\/[a-z]+"/g) || []).length, PROBLEMS.length);
  for (const p of PROBLEMS) {
    assert.ok(s.includes(`href="/${p.slug}"`), p.slug);
    assert.ok(PAGES.some((x) => x.file === `${p.slug}.html`), `${p.slug}.html is in the build`);
    assert.ok(exists(`assets/broll/${p.reel}.mp4`), `${p.reel} footage exists`);
    assert.ok(exists(`assets/broll/${p.film}.mp4`), `${p.film} film exists`);
    assert.ok(text(main(`${p.slug}.html`)).includes(FILM_NOTE), `${p.slug}: its film says it was generated`);
  }
});

test("how it works: four chapters, each beside its footage, and FDE said once in plain words", () => {
  const s = band("how", "alongside"), t = text(s);
  const ch = CHAPTERS();
  assert.equal((s.match(/class="x-ch-item" data-chapter=/g) || []).length, ch.length);
  for (const [r, title] of ch) { assert.ok(t.includes(title), title); assert.match(s, new RegExp(`data-stage="${r}"`)); }
  assert.ok(t.includes(FDE));
  assert.equal((text(main("index.html")).match(/forward-deployed engineer/g) || []).length, 1, "said once");
  // the record chapter says what the code does
  assert.ok(t.includes(`over the ${MEASURE_AFTER_DAYS} days after`));
  assert.ok(t.includes(`About one account in ${["", "one", "two", "three", "four"][Math.round(1 / HOLD_BACK.share)]} is held back`));
});

test("intake says only what is built: files the systems make, and a photo of a statement; never video, voice or paper stacks", () => {
  const t = text(main("index.html")) + text(PROBLEMS.map((p) => main(`${p.slug}.html`)).join(" "));
  assert.doesNotMatch(t, /\bvideos?\b|\bvoice\b|stacks? of paper|any format|whatever you have/i);
  assert.ok(ALONGSIDE.in.includes("A photo of a statement"));
  assert.ok(exists("lib/photo_statement.js"));
  // kinds of system, never a company's name
  assert.ok(ALONGSIDE.in.every((s) => /^(Your |A photo)/.test(s)));
});

test("the cost is the visitor's own arithmetic: an example, said to be one, and nothing sent", () => {
  const c = band("cost", "faq"), t = text(c);
  const sum = COST_EXAMPLE.software * 12 + COST_EXAMPLE.hours * 52 * COST_EXAMPLE.rate;
  assert.deepEqual(costOf(COST_EXAMPLE), { year: sum, month: Math.round(sum / 12) });
  assert.ok(t.includes(`$${sum.toLocaleString("en-US")}`));
  assert.match(t, /Example figures\. Change them to yours\. Nothing is sent\./);
  assert.equal((c.match(/<input /g) || []).length, 3);
  const js = read("assets/home.js");
  assert.match(js, /num\("software"\) \* 12 \+ num\("hours"\) \* 52 \* num\("rate"\)/);
  assert.doesNotMatch(js + read("assets/enterprise.js"), /fetch\(|XMLHttpRequest|sendBeacon/);
  assert.doesNotMatch(t, /you(?:'ll| will) save|we(?:'ll| will) save|guarantee/i);
});

test("the featured tabs: four, each a problem or the engine, each with its footage and a link", () => {
  const f = band("featured", "statement"), t = text(f);
  assert.equal((f.match(/role="tab"/g) || []).length, FEATURED.length);
  assert.equal((f.match(/role="tabpanel"/g) || []).length, FEATURED.length);
  for (const x of FEATURED) {
    assert.ok(t.includes(x.title), x.title);
    assert.ok(f.includes(`href="${x.href}"`), x.href);
    assert.ok(exists(`assets/broll/${x.reel}.mp4`), `${x.reel} footage exists`);
  }
  assert.doesNotMatch(f, /class="btn/, "no second button style");
});

test("the questions owners ask: examples, said to be examples, each one a build", () => {
  const a = band("asked", "cost"), t = text(a);
  for (const q of ASKED) assert.ok(t.includes(q), q);
  assert.match(t, /Examples of what owners ask/);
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
  assert.match(t, /never used to train AI models/);
  assert.match(t, /The first payment is kept\./, "the term a buyer would otherwise miss is said plainly");
  assert.match(t, /flat \$1,000, never a percentage/);
  assert.doesNotMatch(t, /guarantee|risk-free|free trial|refund/i);
});

test("the offer is the one light band, the loudest on the page", () => {
  const o = band("offer", "close"), t = text(o);
  assert.match(main("index.html"), /<section class="x-band day x-offer" id="offer"/);
  assert.equal((main("index.html").match(/class="[^"]*\bday\b/g) || []).length, 1, "one light band");
  assert.equal((o.match(/<li><span class="x-stack-n">/g) || []).length, STACK().length);
  assert.match(o, /class="pledge pledge-xl"/);
  assert.match(o, /data-cta="offer-band"/);
  assert.match(t, /The first \$1,000 is kept\. A month that falls short is never charged\. We keep working either way\./);
});

test("the close is two blocks: the demo first, carrying the promise, then how it works", () => {
  const c = band("close"), t = text(c);
  assert.match(c, /<a class="x-block x-block-go" href="\/book" data-cta="close">/);
  assert.ok(t.includes(promise(offer)));
  assert.ok(c.indexOf('href="/book"') < c.indexOf('href="/how-it-works"'));
  assert.equal((main("index.html").match(/class="btn/g) || []).length, 2, "the hero's and the offer's");
});

test("the home page says what it needs to and no more", () => {
  const words = mainWords(read("index.html"));
  // longer than the overhaul's page: the founder asked for the education his reference gives (2026-12-17)
  assert.ok(words <= 1150, `${words} words`);
  assert.doesNotMatch(text(read("index.html")), /Trusted by|founder|Your demo is with|ordering page|Keep them/i);
});

test("each problem's page: the title and one sentence, the problem, what it builds, what it needs, what counts, the way in", () => {
  const pages = PROBLEM_PAGES(offer);
  for (const p of PROBLEMS) {
    const f = `${p.slug}.html`, m = main(f), t = text(m), page = pages[p.slug];
    assert.match(read(f), /<title>Hubricon\.com<\/title>/);
    assert.match(m, new RegExp(`<h1 id="headline">${page.title.replace(/[.']/g, (c) => (c === "." ? "\\." : "&#39;"))}</h1>`), f);
    for (const id of ["week", "builds", "needs", "counts", "close"]) assert.match(m, new RegExp(`id="${id}"`), `${f}: #${id}`);
    for (const b of page.builds) assert.ok(t.includes(b), `${f}: ${b}`);
    assert.match(m, /data-cta="problem-top"/);
    assert.match(m, /<a class="x-block x-block-go" href="\/book" data-cta="close">/);
    assert.match(t, /An illustration on invented records\./);
    assert.doesNotMatch(t, /guarantee|risk-free|free trial/i);
  }
  // stock is never billed: an avoided shortage can't be observed (docs/build/STOCK.md)
  assert.match(text(main("stock.html")), /isn't counted toward a month's \$1,000/);
});

test("the footage is ours, small, and labelled; it plays only on screen and never against a request for less motion", () => {
  const used = new Set([...PAGES.map((p) => read(p.file)).join(" ").matchAll(/\/assets\/broll\/([a-z]+)\.mp4/g)].map(([, n]) => n));
  assert.ok(used.size >= 6);
  for (const n of used) {
    assert.ok(exists(`assets/broll/${n}.jpg`), `${n} has a poster`);
    assert.ok(statSync(new URL(`assets/broll/${n}.mp4`, root)).size < 1.5e6, `${n} is under 1.5 MB`);
  }
  const js = read("assets/enterprise.js");
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /let paused = calm;/);
  assert.match(js, /IntersectionObserver/);
  // the reels are drawn by code on invented records (scripts/broll/reels.html) and say so in their corners
  const reels = read("scripts/broll/reels.html");
  assert.match(reels, /"ILLUSTRATION"/);
  assert.doesNotMatch(reels, /Supply\b|Foods\b|\bInc\b|\bLLC\b/);
});
