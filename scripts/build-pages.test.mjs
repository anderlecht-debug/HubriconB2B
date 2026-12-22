// The pages are what the build writes, and the offer's figures reach them from data/offer.json. The home page and the
// problem pages have their own tests (scripts/home.test.mjs).
//   node --test scripts/build-pages.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PAGES, build, figures, mainWords } from "./build-pages.mjs";
import { HOME, HOW_STEPS, STACK, VERSUS, homeProof, months } from "./pages-v2.mjs";
import { SYSTEMS, systemLine } from "../lib/icons.js";
import { MONTHLY_FEE_USD } from "../lib/checkout.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const offer = JSON.parse(read("data/offer.json"));
const decode = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const text = (html) => decode(html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
const main = (f) => { const s = read(f); return s.slice(s.indexOf("<main"), s.indexOf("</main>")); };

test("every page is what the build writes today", () => {
  const built = figures();
  for (const page of PAGES) assert.equal(build(read(page.file), built, { name: page.file }), read(page.file), `${page.file} is stale: run node scripts/build-pages.mjs`);
});

test("the offer's figure is the checkout's, and no page says it", () => {
  assert.equal(offer.monthly_fee_usd, MONTHLY_FEE_USD);
  // the price is first written on Stripe's card page (2026-12-21): no page the build writes carries it
  for (const page of PAGES) assert.ok(!read(page.file).includes(`$${MONTHLY_FEE_USD.toLocaleString("en-US")}`), `${page.file} shows the price`);
  assert.doesNotMatch(JSON.stringify([HOME, STACK(), VERSUS(), months()]), /\bma(?:de|kes) you\b/, "sales and savings are brought, never made");
});

test("proof is off the page until a client's own words exist, with the day they consented", () => {
  assert.equal(homeProof({ live: false, items: [] }), "");
  assert.equal(homeProof({ live: true, items: [] }), "", "live with nothing to show is still nothing");
  assert.equal(homeProof({ live: true, items: [{ client: "A", quote: "B" }] }), "", "no consent date, no proof");
  assert.match(homeProof({ live: true, head: "In their words.", items: [{ client: "A", quote: "B", consent_on: "2027-01-05" }] }), /published with their consent on 2027-01-05/);
  assert.doesNotMatch(read("index.html"), /id="proof"|<blockquote/);
  assert.equal(JSON.parse(read("data/proof.json")).live, false);
});

test("/how-it-works: the steps, what it never does and the questions, with no price (it comes at the end of the call)", () => {
  const m = main("how-it-works.html"), t = text(m.replace(read("scripts/platform-art/drawn/live-answers.html").trim(), "")); // the invented company's own orders carry money
  // 2026-12-21: the count's figures moved off the public site with the price; the terms keep the rules (#card-counts)
  assert.doesNotMatch(m, /id="counted"/);
  assert.doesNotMatch(t, /\$\d/);
  assert.doesNotMatch(t, /held back as a control|before it goes out|its moves are checked/);
  assert.equal((m.match(/class="lk-step"/g) || []).length, HOW_STEPS.length);
  assert.match(t, /It is AI: software we call Hubris/);
  // the FAQ's structured data is the questions as the page shows them
  const ld = JSON.parse(read("how-it-works.html").match(/<!-- build:faq-jsonld -->\s*<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld.mainEntity.length, (m.match(/<details class="fold"/g) || []).length);
});

test("/offer: the stack, the demo on, what it never does, straight answers, and no price", () => {
  const m = main("offer.html"), t = text(m);
  assert.equal((m.match(/<h3>/g) || []).length, STACK().length + 4 + 2, "the stack, the four moments and the two things it never does");
  assert.match(m, /class="lk-months"/);
  assert.match(t, /What does it cost\? We go through it at the end of your demo/);
  assert.match(t, /Is the engineer a person\? No\. It is AI/);
  assert.doesNotMatch(t, /\$\d/, "no price on the page (2026-12-21)");
});

test("the shading of the first brief holds on the dark site: the stack steps from darker to lighter, and the offer pops most", () => {
  const css = read("assets/hubricon.css");
  // the bar is the accent, the header under it is the darkest ground, and the hero eases from charcoal to graphite
  assert.match(css, /\.topbar \{[^}]*background: var\(--btn\)/);
  assert.match(css, /\.site \.nav\.night::before \{ background: var\(--night\); \}/);
  assert.match(css, /\.site \.hero, \.site \.text-hero \{ background: [^;]*linear-gradient\(180deg, var\(--charcoal\) 0%, var\(--graphite\) 100%\)/);
  // bands alternate, each easing one step; the close eases back to black
  assert.match(css, /section\.band:nth-of-type\(odd\):not\(\.day\):not\(\.close-band\) \{ background: linear-gradient\(180deg, var\(--charcoal\) 0%, var\(--night-2\) 100%\)/);
  assert.match(css, /\.site \.close-band \{ background: linear-gradient\(180deg, var\(--graphite\) 0%, var\(--night\) 100%\)/);
  // the promise is white, every word, and at least 20px
  assert.match(css, /\.site \.pledge \{ color: var\(--night-ink\); font-size: clamp\(1\.25rem/);
});

// Hagen, 2026-12-22: "The 1, 2, 3, 4, 5, that look, I don't care where it is on the site. It all needs to be just
// destroyed", and of the ending "See what we would build for you", in blue: "It just looks out of place".
test("no page numbers its parts, and no page carries the old ending", () => {
  const numbered = (s) => s.match(/<(\w+)[^>]*>\s*(?:\[0\d\]|\/?0\.?\d|\d\.)\s*<\/\1>|class="[^"]*\b(?:step-n|cell-n|sheet-n|sys-n|mono-n|op-n)\b[^"]*"|Fig\. ?\d/)?.[0];
  for (const old of ['<span class="step-n">01</span>', '<span class="sheet-n">/01</span>', "<span>[03]</span>", "<b>/0.2</b>"]) assert.ok(numbered(old), `${old} is caught`);
  const pages = ["", "book/"].flatMap((d) => readdirSync(new URL(`./${d}`, root)).filter((f) => f.endsWith(".html") && f !== "admin.html").map((f) => d + f));
  for (const f of pages) {
    const s = read(f);
    assert.equal(numbered(s.slice(s.indexOf("<body"))), undefined, `${f}: a number stands beside a part`);
    assert.doesNotMatch(s, /class="[^"]*\bclose-band\b|class="key"/, `${f}: the old ending, or a word picked out in blue`);
  }
  for (const f of ["lib/demo_page.js", "lib/onboarding_page.js", "lib/owner_page.js"]) assert.doesNotMatch(read(f), /<span class="[^"]*"[^>]*>\$\{i \+ 1\}<\/span>/, `${f}: a numbered step`);
  for (const f of readdirSync(new URL("assets/", root)).filter((x) => x.endsWith(".css"))) {
    assert.doesNotMatch(read(`assets/${f}`), /counter\(|counter-increment|list-style(?:-type)?:[^;}]*decimal/, `${f} numbers a list`);
  }
  for (const f of ["index", "platform", "hubris", "poneglyph", "argo", "hermes", "how-it-works", "offer", "who-we-serve", "your-data", "careers"]) {
    assert.match(main(`${f}.html`), /<section class="x-close"[^>]*>(?:(?!<section)[\s\S])*<\/section>(?:\s*(?:<!--[^>]*-->|<\/div>))*\s*$/, `${f}.html ends on the two blocks`);
  }
});

test("the four systems are told apart the same way everywhere: one mark, one colour and one job each", () => {
  const all = Object.values(SYSTEMS), page = main("platform.html");
  for (const of of [(x) => x.look[0], (x) => x.look[1], (x) => x.does]) assert.equal(new Set(all.map(of)).size, 4);
  for (const [slug, x] of Object.entries(SYSTEMS)) {
    assert.match(page, new RegExp(`href="#${slug}"><i class="lk-mark is-${x.look[1]}">.*?<b>${x.name}</b><span>${x.does}</span>`), `${x.name} on /platform`);
    assert.ok(systemLine(slug).includes(`<b>${x.name}</b> ${x.does}`), "in the app the name never stands without its job");
  }
});
