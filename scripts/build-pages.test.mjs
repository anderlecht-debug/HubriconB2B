// The pages are what the build writes, and the home page is the founder's section 4 (the overhaul of 2026-12-15):
// announcement bar, header, a split hero (the outcome with its key word in blue, the mechanism in one line, the one
// button, the promise set large under it; the product on the right), the diagnosis, how it works, the offer on the
// dark band, proof only when it exists, the close, the footer.
//   node --test scripts/build-pages.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAGES, build, figures, mainWords } from "./build-pages.mjs";
import { BUILDS, BUILD_LOG, CONSOLE, TRY, COST_EXAMPLE, HOME, HOW_STEPS, STACK, STEPS, VERSUS, costOf, countedRules, homeProof, months, promise, promiseParts } from "./pages-v2.mjs";
import { HOLD_BACK, MEASURE_AFTER_DAYS } from "../lib/agent.js";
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

test("the home page, top to bottom: bar, header, hero, diagnosis, how, the offer, the close, footer", () => {
  const page = read("index.html"), m = main("index.html");
  const order = ['class="topbar"', '<header class="nav night"', 'id="top"', 'id="diagnosis"', 'id="cost"', 'id="how"', 'id="command"', 'id="offer"', 'id="close"', '<footer class="site-foot night"'];
  const at = order.map((k) => page.indexOf(k));
  assert.ok(at.every((i) => i > 0), `each band is there: ${order.filter((_, i) => at[i] < 0).join(", ")}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in this order");
  // the bar is the promise, and leads to the demo
  assert.match(page, /<a class="topbar" href="\/book" data-cta="bar">/);
  assert.match(text(page), /You don't pay for month two unless we've brought you \$1,000 in sales or savings\./);
});

test("the hero states the offer in one screen: outcome, mechanism, the button, then the promise, set large", () => {
  const hero = main("index.html").split('id="diagnosis"')[0];
  assert.match(hero, /<h1 id="headline">Your business isn&#39;t a <em class="key">template<\/em>\. Stop paying for one\.<\/h1>/);
  assert.equal((hero.match(/class="key"/g) || []).length, 1, "one key word");
  assert.ok(text(hero).includes(HOME.line), "the mechanism, in one line");
  assert.match(HOME.line, /AI engineer/);
  const [btn, pledge, fig] = ['data-cta="hero"', 'class="pledge"', 'class="readout"'].map((k) => hero.indexOf(k));
  assert.ok(btn > 0 && pledge > btn && fig > pledge, "the button, the promise directly under it, then the picture");
  // one button as the page opens; the second waits, hidden, until a visitor has said their own sentence
  assert.equal((hero.match(/class="btn/g) || []).length, 2);
  assert.match(hero, /<div class="cs-next" data-try-next hidden>/);
  assert.match(hero, /<p class="pledge"><b>\$1,000 starts it\.<\/b> After that, you only pay in a month we&#39;ve brought you \$1,000 in sales or savings\.<\/p>/);
  // the promise is not small grey text, and not a box: 20px or more, its lead in white, on a blue rule
  const css = read("assets/hubricon.css");
  assert.match(css, /\.site \.pledge \{[^}]*background: none; border: 0; border-left: 3px solid var\(--night-blue\)[^}]*font-size: var\(--t-20\)/);
  assert.match(css, /\.site \.pledge b \{ color: #fff; font-size: 1\.25em; \}/);
  // the picture is the product at work, drawn: the owner gives the order in their own words, the engineer says what
  // it is doing, the tool shows. A flat readout: no window chrome, no chat bubbles, no boxes. No one is named.
  assert.ok(text(hero).includes(CONSOLE.order) && CONSOLE.log.every((l) => text(hero).includes(l)) && text(hero).includes(CONSOLE.built));
  assert.match(hero, /<p class="cs-k"><span>Hubris<\/span><span data-try-k>Illustration<\/span><\/p>/);
  assert.doesNotMatch(hero, /hf-dot|hf-bar|hf-chat|hf-win|label-box/, "no window dots, no bubbles, no boxed label");
  assert.doesNotMatch(text(hero.slice(fig)), /\$\d|\d+%|Supply|Foods|Inc\b|LLC\b/, "no customer and no result in the picture");
});

test("the diagnosis opens on the reader's own words, then sets template software against Hubricon", () => {
  const d = main("index.html").split('id="diagnosis"')[1].split('id="cost"')[0];
  for (const s of HOME.said) assert.ok(text(d).includes(s), s);
  assert.ok(d.indexOf('class="said"') < d.indexOf("<h2"), "their words come first");
  assert.equal((d.match(/class="vs-row"/g) || []).length, VERSUS().length);
  assert.match(d, /<span role="columnheader">Template software<\/span><span role="columnheader">Hubricon<\/span>/);
});

test("how it works: three steps with numbers, and FDE explained once in plain words", () => {
  const h = main("index.html").split('id="how"')[1].split('id="command"')[0];
  assert.equal((h.match(/class="step-n"/g) || []).length, 3);
  for (const [t] of STEPS) assert.ok(text(h).includes(t), t);
  assert.equal((text(main("index.html")).match(/forward-deployed engineer/g) || []).length, 1, "said once");
  assert.match(text(h), /A forward-deployed engineer \(FDE\) is an engineer who works inside one customer's business/);
  assert.match(text(h), /Hubris is the engine that does the building/);
});

test("the offer, on the dark band: the stack, the promise set large, why a template company can't offer it, the button", () => {
  const o = main("index.html").split('id="offer"')[1].split('id="close"')[0];
  // the section that must pop most is the one light band on a dark page: the highest contrast there is
  assert.match(main("index.html"), /<section class="band day offer-band" id="offer"/);
  assert.equal((main("index.html").match(/<section class="band day/g) || []).length, 1, "one light band, so it stays the loudest");
  assert.equal((o.match(/<li><b>/g) || []).length, STACK().length);
  assert.match(o, /class="pledge pledge-xl"/);
  assert.ok(text(o).includes(HOME.whyHead) && text(o).includes(HOME.why));
  assert.match(o, /data-cta="offer-band"/);
  assert.match(text(o), /The first \$1,000 is kept\. A month that falls short is never charged\./, "what the promise does not cover is said beside it");
  // what the stack says is built is what the code does
  assert.ok(STACK().some(([, w]) => w.includes(`${MEASURE_AFTER_DAYS} days`)));
});

test("proof is off the page until a client's own words exist, with the day they consented", () => {
  assert.equal(homeProof({ live: false, items: [] }), "");
  assert.equal(homeProof({ live: true, items: [] }), "", "live with nothing to show is still nothing");
  assert.equal(homeProof({ live: true, items: [{ client: "A", quote: "B" }] }), "", "no consent date, no proof");
  assert.match(homeProof({ live: true, head: "In their words.", items: [{ client: "A", quote: "B", consent_on: "2027-01-05" }] }), /published with their consent on 2027-01-05/);
  assert.doesNotMatch(read("index.html"), /id="proof"|<blockquote/);
  assert.equal(JSON.parse(read("data/proof.json")).live, false);
});

test("the close is one statement of the offer, and the button", () => {
  const c = main("index.html").split('id="close"')[1];
  assert.ok(text(c).includes(`${promise(offer)} Cancel online.`));
  assert.equal((c.match(/class="btn/g) || []).length, 1);
  assert.doesNotMatch(text(main("index.html")), /\$1,000 a month\. \$1,000 today/, "the clumsy line is gone");
});

test("the home page is short, and says nothing it had to give up", () => {
  const words = mainWords(read("index.html"));
  // longer since 2026-12-17: the founder asked for the page to make a visitor see the problem and feel in command,
  // which added the cost on their own figures and the command band
  assert.ok(words <= 950, `${words} words`);
  const t = text(read("index.html"));
  assert.doesNotMatch(t, /Keep them|Already on|what they leave out\.|Trusted by|founder|Your demo is with/i);
  assert.doesNotMatch(read("index.html"), /dm-mark|<mark\b|home-face|home-who|home-keep/);
});

test("/how-it-works says how the amount is counted, in plain English, from the code's own numbers", () => {
  const m = main("how-it-works.html"), t = text(m);
  assert.match(m, /<section class="band" id="counted"/);
  assert.match(t, /How the \$1,000 is counted\./);
  for (const [k] of countedRules(offer)) assert.ok(t.includes(k), k);
  assert.ok(t.includes(`over the ${MEASURE_AFTER_DAYS} days after`));
  assert.ok(t.includes(`About one account in ${Math.round(1 / HOLD_BACK.share) === 4 ? "four" : Math.round(1 / HOLD_BACK.share)} gets no note from us for ${HOLD_BACK.days} days`));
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

test("the cost is the visitor's own arithmetic: an example, said to be one, and nothing sent", () => {
  const c = main("index.html").split('id="cost"')[1].split('id="how"')[0], t = text(c);
  const sum = COST_EXAMPLE.software * 12 + COST_EXAMPLE.hours * 52 * COST_EXAMPLE.rate;
  assert.deepEqual(costOf(COST_EXAMPLE), { year: sum, month: Math.round(sum / 12) });
  assert.ok(t.includes(`$${sum.toLocaleString("en-US")}`), "the example's sum is the code's");
  assert.match(t, /Example figures\. Change them to yours\. Nothing is sent\./);
  assert.equal((c.match(/<input /g) || []).length, 3);
  assert.match(c, /data-cta="cost"/);
  // the script does the same sum, and posts nothing but the fact that it was used
  const js = read("assets/home.js");
  assert.match(js, /num\("software"\) \* 12 \+ num\("hours"\) \* 52 \* num\("rate"\)/);
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon/);
  // it says what their setup costs, never what Hubricon will save
  assert.doesNotMatch(t, /you(?:'ll| will) save|we(?:'ll| will) save|guarantee/i);
});

test("the terminal band: the order, what can be built today, and a build log said to be an illustration", () => {
  const c = main("index.html").split('id="command"')[1].split('id="offer"')[0], t = text(c);
  assert.match(c, /<p class="tb-cmd"><b>\$<\/b> hubris --about<\/p>/);
  assert.match(t, /You give the order\. It gets built\./);
  assert.match(c, /<i class="tb-cur" aria-hidden="true"><\/i>/, "the block cursor");
  // what can be built is what the connector does: a kept list, a question of the files, a draft
  for (const [name] of BUILDS) assert.ok(t.includes(name), name);
  const server = read("lib/mcp/server.js");
  for (const tool of ["keep_list", "query", "draft"]) assert.match(server, new RegExp(`name: "${tool}"`), `${tool} is a tool the connector has`);
  // the log is an illustration and says so; it names no one and shows no figure
  assert.match(c, /<span>build\.log<\/span><span class="tb-what">Illustration<\/span>/);
  assert.equal((c.match(/<li class="is-(?:ask|done|run|next)"/g) || []).length, BUILD_LOG.length);
  assert.doesNotMatch(BUILD_LOG.map(([, l]) => l).join(" "), /\$\d|\d+%|Supply|Foods|Inc\b|LLC\b/);
  // no red and no green: what is done is said in the accent
  assert.match(read("assets/home.css"), /\.tb-log \.is-done \{ color: var\(--blue\); \}/);
  // one button in the band, and one floating button on the page that the script shows and hides
  assert.equal((c.match(/class="btn/g) || []).length, 1);
  assert.match(read("index.html"), /<a class="float-cta" href="\/book" data-cta="float" data-float hidden>/);
  assert.match(read("assets/home.js"), /float\.hidden = !\(pastHero && seen\.size === 0\)/, "never two demo buttons in view");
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


test("a visitor can say their own sentence in the hero: nothing is claimed built, it stays in their browser, and it is waiting on /book", () => {
  const hero = main("index.html").split('id="diagnosis"')[0];
  // the form is hidden until the script runs, so a page without scripts shows no dead control
  assert.match(hero, /<form class="cs-ask" data-try-form novalidate hidden>/);
  assert.match(hero, new RegExp(`placeholder="${TRY.ask.replace("?", "\\?")}"`));
  // what comes back says where the call starts, never that something was built for them
  assert.doesNotMatch(JSON.stringify(TRY), /\bbuilt for you\b|\bwe built\b|\bis built\b/i);
  assert.ok(TRY.log.slice(1).every(([, when]) => when === "On the call"), "what needs their invoices happens on the call, and says so");
  const js = read("assets/home.js");
  assert.match(js, /sessionStorage\.setItem\("hubricon_pain", said\)/);
  assert.match(js, /track\("hero_try", \{ page: location\.pathname \}\)/, "only the fact that someone tried it is counted, never their words");
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon/);
  // and the application has it waiting in the question that asks for it
  assert.match(read("assets/book.js"), /sessionStorage\.getItem\("hubricon_pain"\)[\s\S]*textarea\[name="pain"\]/);
  // sections that arrive on scroll are hidden only by the script that reveals them
  assert.match(js, /classList\.add\("will-rise"\)/);
  assert.doesNotMatch(read("index.html"), /will-rise/);
});
