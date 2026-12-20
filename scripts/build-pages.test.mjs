// The pages are what the build writes, and the offer's figures reach them from data/offer.json. The home page and the
// problem pages have their own tests (scripts/home.test.mjs).
//   node --test scripts/build-pages.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAGES, build, figures, mainWords } from "./build-pages.mjs";
import { HOME, HOW_STEPS, STACK, VERSUS, countedRules, homeProof, months, promise, promiseParts } from "./pages-v2.mjs";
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

test("the offer's figures are the checkout's, and the promise is said from them", () => {
  assert.equal(offer.monthly_fee_usd, MONTHLY_FEE_USD);
  assert.equal(promise(offer), "Your first $1,000 starts it. After that, you only pay in a month we've brought you $1,000 in sales or savings.");
  assert.equal(promiseParts(offer).join(" "), promise(offer).replace(/^Your first /, ""));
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

test("/how-it-works says how the amount is counted, in plain English, from the code's own numbers", () => {
  const m = main("how-it-works.html"), t = text(m);
  assert.match(m, /<section class="band" id="counted"/);
  assert.match(t, /How the \$1,000 is counted\./);
  for (const [k] of countedRules(offer)) assert.ok(t.includes(k), k);
  // a result counts in every month it keeps paying off, and nothing is said of moves or a held-back control
  assert.ok(t.includes("A result counts in each month it still shows on your numbers, not only the month it began."));
  assert.doesNotMatch(t, /held back as a control|before it goes out|its moves are checked/);
  assert.ok(t.includes(`by day ${offer.month_decided_day} after it began at the latest`));
  assert.equal((m.match(/class="step-n"/g) || []).length, HOW_STEPS.length);
  assert.match(t, /It is AI: software we call Hubris/);
  // the FAQ's structured data is the questions as the page shows them
  const ld = JSON.parse(read("how-it-works.html").match(/<!-- build:faq-jsonld -->\s*<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld.mainEntity.length, (m.match(/<details class="fold"/g) || []).length);
});

test("/offer: the stack, the price month by month from data/offer.json, what it never does, straight answers", () => {
  const m = main("offer.html"), t = text(m);
  assert.equal((m.match(/<li><b>/g) || []).length, STACK().length + 3, "the stack and the three things it never does");
  assert.equal((m.match(/<ol class="months">[\s\S]*?<\/ol>/)[0].match(/<li/g) || []).length, 4);
  assert.ok(t.includes(`Every ${offer.month_days} days after`));
  assert.match(t, /Is the first payment refunded\? No\. The first \$1,000 pays for the first month and is kept\./, "the term a buyer would otherwise miss is said plainly");
  assert.match(t, /Is the engineer a person\? No\. It is AI/);
  assert.ok(t.includes(promise(offer)));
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


