// The baked pages, as built: current with their data, the home page short and inside the
// Hormozi standard with one action, every section it gave up on the page under its tab,
// the attribution rules identical wherever they appear, and every page honest about what
// its figures are.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { figures, build, homeWords, PAGES, CALL_TOLERANCE, FILE_CHIPS, engineExports } from "./build-pages.mjs";
import { siteBlocks, CALL, SIGN_IN } from "./site-blocks.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));
const html = read("index.html");
const built = figures(json("ratecard.json"), json("data/montecarlo.json"), json("data/case-study.json"));
const text = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const section = (h, id) => (h.match(new RegExp(`<section[^>]*\\bid="${id}"[\\s\\S]*?</section>`)) || [""])[0];
const mainOf = (h) => h.slice(h.indexOf("<main"), h.indexOf("</main>"));
// The pages behind the tabs (HUBRICON_SPEC.md, "A short first page", 2026-10-01 evening)
const TAB_PAGES = { "/case-study": "case-study.html", "/how-it-works": "how-it-works.html", "/offer": "offer.html" };
// The home page's own words, capped. The founder, 2026-11-28: "Not eye-catching, too many words";
// the brief for v2 set "under 220 visible words outside nav, footer and mock data". Raising it is a
// decision about the page, not a fix for a test.
const HOME_WORDS_MAX = 219;
// The one button, everywhere since 2026-11-28 (scripts/site-blocks.mjs CALL): no call, no calendar.
const CALL_TEXT = `${CALL.label} →`;
const mock = (html.match(/<div class="mock"[\s\S]*?<\/figure>/) || [""])[0];

for (const page of PAGES) {
  test(`${page.file} is current with its data (node scripts/build-pages.mjs)`, () => {
    const before = read(page.file);
    assert.equal(build(before, built, { requireAllFills: page.requireAllFills, name: page.file }), before);
  });
}

test("the home page, v2: six bands on the Hyros pattern, its own words capped, nothing it cannot back", () => {
  // The founder, 2026-11-28: "Not eye-catching, too many words … Do exactly what Hyros .com does …
  // and put the Hubricon twist on it." The promise beside the proof, the files, four numbers, the
  // giant words, where you sell, the button again. Every other section is on the page under its tab.
  assert.match(html, /<section class="hero"/, "1 · the promise, with the proof beside it");
  const order = [...mainOf(html).matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].map(([, id]) => id).filter((id) => id !== "result");
  assert.deepEqual(order, ["files", "numbers", "method", "start", "close"], "the files, the numbers, the Record, where you sell, the button");
  const words = homeWords(html);
  assert.ok(words <= HOME_WORDS_MAX, `the home page's own words: ${words}, capped at ${HOME_WORDS_MAX}`);
  assert.ok(mock, "the hero's picture is the product: a page of the Profit Record");
  // the bar names a page that exists, the one the mock's figures come from
  assert.match(mock, /<span class="mock-url">hubricon\.com\/case-study<\/span>/);
  assert.ok(PAGES.some((p) => p.file === "case-study.html"), "hubricon.com/case-study is a page the build writes");
  assert.match(mock, /<span class="label label-box">Modeled from public data<\/span>/, "the mock names its source, on the mock: CLAUDE.md's label");
  assert.doesNotMatch(html, /<figure class="exhibit"/, "no exhibit on the home page: the proof's figures are on /case-study");
  assert.doesNotMatch(html, /<svg class="chart /, "no chart: the mock is the hero's picture");
  // what the Hyros pattern has and we must not, because each would be untrue for us today
  const seen = text(mainOf(html).replace(/<script[\s\S]*?<\/script>/g, " "));
  assert.doesNotMatch(seen, /countdown|days left|hrs left|hours left|spots left|ends soon|black friday|act now/i, "no countdown, no invented urgency");
  assert.doesNotMatch(mainOf(html), /<blockquote|frame-said|data-wall|<img\b/, "no testimonial, no wall, no logos");
  assert.doesNotMatch(seen, /trusted by|\bclients? (include|like)|\d[\d,]*\+? (brands|clients|customers) (use|trust)|tracking \$|\+ ?[\d,]+ more (brands|clients)/i, "no client count, no logo strip, no tracked-dollars counter");
  assert.doesNotMatch(seen, /guarantee|or you don't pay|money back|risk[- ]free/i, "no guarantee: none is on offer at this price until the founder says yes");
  // under the button, the link that shows how a Record is checked: the page says what it is, never what it lacks
  assert.match(html, /<p class="hero-note"><a href="\/verify">See how a Record is checked →<\/a><\/p>/);
  // a card client makes every move themselves (terms, the card plan): nothing on the page goes live on its own
  assert.doesNotMatch(html, /goes live|went live/i, "every move is called before the owner makes it, never before it goes live");
  // the Amazon card names the two files the first read waits for (engine onboarding.CORE_FILES)
  const core = (read("engine/src/hubricon_engine/onboarding.py").match(/"amazon": \(([^)]*)\)/) || [])[1] || "";
  assert.match(core, /"business_report", "sku_economics"/, "the engine's Amazon core files");
  assert.match(section(html, "start"), /<span class="route-s">Your Business Report and SKU Economics\.<\/span>/, "the Amazon card names them");
  assert.doesNotMatch(html, /<form\b/, "no form on the home page: the button is the only thing it asks for");
  assert.doesNotMatch(html, /calendly|\/apply\b|Book your call/i, "no call to book and no calendar, anywhere on it");
  // the pages behind the tabs keep the sections the short first page moved there
  const how = read("how-it-works.html"), cs = read("case-study.html");
  for (const id of ["steps", "record", "who", "faq"]) assert.ok(section(how, id), `/how-it-works has #${id}`);
  assert.match(how, /"@type": "FAQPage"/, "the questions carry their structured data where they are");
  for (const id of ["customers", "slipping", "demand", "method", "problem", "staircase", "case-study"]) assert.ok(section(cs, id), `/case-study has #${id}`);
});

test("the mock is real: each row is the store study's call against what was measured, every miss marked and kept", () => {
  const ss = json("data/store-study.json");
  const rows = [...mock.matchAll(/<tr class="fade"[^>]*><td>[\s\S]*?<\/td><td>([\d,]+)<\/td><td class="measured">([\d,]+)<\/td><td><span class="verdict (hit|miss)"/g)]
    .map(([, called, measured, mark]) => ({ called: Number(called.replace(/,/g, "")), measured: Number(measured.replace(/,/g, "")), mark }));
  const truth = [ss.customers, ...ss.demand.calls, ss.demand.quarter].map((x) => ({ called: x.called, measured: x.measured }));
  assert.deepEqual(rows.map(({ called, measured }) => ({ called, measured })), truth, "the customers' call, each month's, then the quarter: the data's own figures");
  for (const r of rows) assert.equal(r.mark, Math.abs(r.measured / r.called - 1) <= CALL_TOLERANCE ? "hit" : "miss", `${r.called}: marked by the stated rule`);
  assert.ok(rows.some((r) => r.mark === "miss"), "a miss is shown, never hidden");
  assert.match(mock, new RegExp(`✓ sold within ${Math.round(CALL_TOLERANCE * 100)}% of the call · ✗ missed by more`), "the rule is printed beside the marks, and says what it measures against");
  assert.match(mock, /<a href="\/case-study">Online Retail II · UCI · CC BY 4\.0 →<\/a>/, "the data is credited as its licence asks, and opens the whole study");
  // the quarter the caption leans on is the figure /case-study prints
  const q = (k) => (read("case-study.html").match(new RegExp(`data-fill="${k}"[^>]*>([^<]*)<`)) || [])[1];
  assert.ok(mock.includes(`<td>${q("store_q_called")}</td><td class="measured">${q("store_q_happened")}</td>`));
  assert.match(mock, new RegExp(`Summed, the quarter landed <b>within ${q("store_q_off").replace(".", "\\.")}</b>\\.`));
  // a summed hit never stands alone: the caption says how far each product missed, from the data's own
  // per-month mean absolute error, as a share of what the average product sold
  const perProduct = ss.demand.calls.map((x) => x.mae.engine / (x.measured / x.products));
  const lo = Math.round(Math.min(...perProduct) * 100), hi = Math.round(Math.max(...perProduct) * 100);
  assert.ok(lo > 0 && hi >= lo);
  assert.match(mock, new RegExp(`Per product, misses averaged <b>${lo === hi ? `${lo}%` : `${lo}–${hi}%`}</b>\\.`), "the per-product truth sits beside the summed one");
});

test("the strip names only exports the engine reads, and counts the rest", () => {
  const exports = engineExports();
  assert.ok(exports.includes("shopify_orders") && exports.includes("business_report"), "Shopify and Amazon, at least");
  for (const [label, keys] of FILE_CHIPS) {
    for (const k of keys) assert.ok(exports.includes(k), `${label}: the engine has no parser called ${k}`);
    assert.ok(section(html, "files").includes(`<span class="chip">${label}</span>`), `${label} is on the strip`);
  }
  const more = exports.filter((k) => !FILE_CHIPS.some(([, keys]) => keys.includes(k))).length;
  assert.ok(section(html, "files").includes(`+ ${more} more`), `the rest, counted: ${more}`);
});

test("the four counters are the store study's own figures, and none counts clients or dollars earned", () => {
  const ss = json("data/store-study.json");
  const figs = [...section(html, "numbers").matchAll(/<b data-count>([^<]+)<\/b>/g)].map(([, f]) => f);
  const worst = Math.max(...ss.demand.calls.map((x) => Math.abs(x.measured / x.called - 1)));
  assert.deepEqual(figs, [ss.store.order_lines.toLocaleString("en-US"), ss.customers.customers_at_cut.toLocaleString("en-US"),
    String(ss.demand.top_n * ss.demand.calls.length), `${(Math.floor(worst * 1000) / 10).toFixed(1)}%`]);
  assert.doesNotMatch(text(section(html, "numbers")), /client|revenue|profit|\$/i);
});

test("the price on the page is the checkout's, and blue sits on money alone", () => {
  const offer = json("data/offer.json");
  assert.match(section(html, "close"), new RegExp(`<span data-fill="offer_fee">\\$${offer.monthly_fee_usd.toLocaleString("en-US")}</span> a month\\. Pay on the page\\. Cancel any time, online\\.`));
  if (existsSync(new URL("lib/checkout.js", root))) {
    assert.equal(Number((read("lib/checkout.js").match(/MONTHLY_FEE_USD = (\d+)/) || [])[1]), offer.monthly_fee_usd, "data/offer.json and the checkout charge the same fee");
  }
  assert.ok(html.includes(`"priceRange": "$${offer.monthly_fee_usd.toLocaleString("en-US")}/month"`), "the structured data states the same price");
  // the accent, in the page's own words, is only ever the money word
  for (const [, inner] of mainOf(html).matchAll(/class="(?:money|chip-money)"[^>]*>([^<]*)</g)) assert.equal(inner.trim(), "keeps.", "blue on the money word, nothing else");
});

test("one action on the home page and in the bar: every button says \"See my numbers →\" and goes to /start", () => {
  // The founder, 2026-11-28: "get rid of Calendly. It does not have a place on our site anymore."
  // One button, three times, as Hyros has it: the bar, the hero, the close. Each beside a softer "show me".
  const ctas = [...html.matchAll(/<a\b[^>]*data-cta="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.deepEqual(ctas.map(([, w]) => w), ["nav", "hero", "close"]);
  for (const [tag, , inner] of ctas) {
    assert.match(tag, new RegExp(`href="${CALL.href}"`));
    assert.equal(inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), CALL_TEXT);
  }
  for (const [tag] of html.matchAll(/<a\b[^>]*class="btn[\s"][^>]*>/g)) assert.match(tag, new RegExp(`href="${CALL.href}"`), "only the call is a button");
  for (const x of [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, h]) => h).filter((h) => h !== CALL.href)) {
    if (x.startsWith("#")) { assert.ok(html.includes(`id="${x.slice(1)}"`), `${x}: an anchor to a band on this page`); continue; }
    assert.match(x, /^\/(#[a-z-]+|start\?platform=(shopify|amazon)|portal|learn(\/[a-z-]+(#[a-z-]+)?|\/files\/[a-z-]+\.xlsx)?|honesty|your-data|verify|manifesto|case-study(#[a-z-]+)?|how-it-works(#[a-z-]+)?|offer(#[a-z-]+)?|privacy(#[a-z-]+)?|terms(#[a-z-]+)?)?$/, `${x}: every other link is the site's own page, a section of one, a free course, or where a seller starts`);
  }
  const route = section(html, "start");
  assert.deepEqual([...route.matchAll(/<a class="route-card" href="([^"]+)"/g)].map(([, h]) => h), ["/start?platform=shopify", "/start?platform=amazon"], "a card for each platform, each to where it starts");
  // The bar: the mark, the tabs, Sign in, and the button. Built once, the same on every page.
  const nav = siteBlocks().nav;
  assert.match(nav, new RegExp(`<a class="nav-sign" href="${SIGN_IN}">Sign in</a>\\s*<a class="btn btn-nav" href="${CALL.href}" data-cta="nav">${CALL.label} <span class="arrow"`));
  const tabs = nav.match(/<nav class="nav-tabs"[\s\S]*?<\/nav>/)[0];
  assert.deepEqual([...tabs.matchAll(/<a class="nav-tab" href="[^"]+"[^>]*>([^<]+)/g)].map(([, t]) => t), ["Proof", "How it works", "The offer", "Education", "Trust"]);
  assert.doesNotMatch(tabs, />Results</);
  assert.doesNotMatch(tabs, /class="btn/);
  assert.doesNotMatch(nav, /\/apply|Book your call|The guarantee/, "no call to book from the bar, and no guarantee it cannot honour");
  for (const [path, file] of Object.entries(TAB_PAGES)) {
    assert.match(tabs, new RegExp(`<a class="nav-tab" href="${path}"`), `the tab for ${path}`);
    assert.ok(read(file).includes("<main>"), `${path} is a page`);
  }
  assert.match(tabs, /href="\/learn"[^>]*>Education/);
  // no redirect may stand in front of a page the build writes (Vercel runs redirects first)
  const sources = new Set(JSON.parse(read("vercel.json")).redirects.map((r) => r.source));
  for (const page of PAGES) {
    const url = "/" + page.file.replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "");
    assert.ok(!sources.has(url.replace(/\/$/, "") || "/"), `${url}: a redirect would hide this page`);
  }
});

// The pages behind the tabs take /apply off on the companion branch (the brief of 2026-11-28: "Another
// agent is removing Calendly and /apply from the other pages at the same time"). Until that lands this
// is reported as a todo, not passed; the moment no tab page links /apply it enforces like any test.
const pendingApply = Object.values(TAB_PAGES).filter((f) => /href="\/apply"/.test(read(f)));
test("one action on the pages behind the tabs: the same button, to /start", { todo: pendingApply.length ? `waiting on the companion branch for ${pendingApply.join(", ")}` : false }, () => {
  const SOURCES = /^https:\/\/(archive\.ics\.uci\.edu\/dataset\/502\/online\+retail\+ii|doi\.org\/10\.24432\/C5CG6D)$/;   // the store study's data, cited
  for (const file of Object.values(TAB_PAGES)) {
    const h = read(file);
    const ctas = [...h.matchAll(/<a\b[^>]*data-cta="[^"]+"[^>]*>([\s\S]*?)<\/a>/g)];
    assert.ok(ctas.length >= 2, `${file}: the button repeats`);
    for (const [tag, inner] of ctas) {
      assert.match(tag, new RegExp(`href="${CALL.href}"`), file);
      assert.equal(inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), CALL_TEXT, file);
    }
    for (const [tag] of h.matchAll(/<a\b[^>]*class="btn[\s"][^>]*>/g)) assert.match(tag, new RegExp(`href="${CALL.href}"`), `${file}: only the call is a button`);
    for (const x of [...h.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, y]) => y).filter((y) => y !== CALL.href)) {
      if (file === "case-study.html" && SOURCES.test(x)) continue;
      assert.match(x, /^\/(#[a-z-]+|start(\?platform=(shopify|amazon))?|portal|learn(\/[a-z-]+(#[a-z-]+)?|\/files\/[a-z-]+\.xlsx)?|honesty|your-data|verify|manifesto|case-study(#[a-z-]+)?|how-it-works(#[a-z-]+)?|offer(#[a-z-]+)?|privacy(#[a-z-]+)?|terms(#[a-z-]+)?)?$/, `${file}: ${x}`);
    }
  }
});

test("the home page has no form; the course's optional email lives on /learn, and looks like the field's, not the call's", () => {
  // Every lesson is open (the founder's call, 2026-10-01), and the home page is short (the same
  // evening): the opt-in is on /learn's featured course and on each course, never on the home page.
  assert.doesNotMatch(html, /<form\b/, "no form on the home page: the call is the only thing it asks for");
  const hub = read("learn/index.html");
  const forms = [...hub.matchAll(/<form\b[\s\S]*?<\/form>/g)].map(([f]) => f);
  assert.equal(forms.length, 1, "one form on /learn");
  const f = forms[0];
  assert.match(f, /data-join="late-supplier"/, "the featured course is the first live one: The Late Supplier since 2026-11-22");
  assert.deepEqual([...f.matchAll(/<input\b[^>]*name="([^"]+)"/g)].map(([, n]) => n), ["email", "website"], "the address, and the field bots fill");
  assert.doesNotMatch(f, /class="btn/, "the submit is not styled as the call");
  assert.match(f, /href="\/privacy#learn"/);
  assert.match(f, /One click unsubscribes/);
  assert.match(f, /No email is needed to read it/);
  assert.match(f, /Optional/);
  assert.match(hub, /<a class="hf-start" href="\/learn\/late-supplier#promise" data-resume>Start lesson 1, no email needed/, "the card opens lesson 1 itself");
  const js = read("assets/site.js");
  assert.match(js, /fetch\("\/api\/learn"/);
  assert.match(js, /email, course: form\.dataset\.join, website: form\.website\.value, source:/, "it sends what the course page sends, nothing more");
  assert.doesNotMatch(js, /location\.href\s*=/, "the reader stays where they are");
  assert.match(js, /body\.emailed\)/, "it says an email was sent only when the server says it was");
});

test("the proof has its own page and the home page opens it; the sitemap and robots name the public site", () => {
  // the mock's figures are held to the data and to /case-study by "the mock is real" above
  assert.match(mock, /href="\/case-study"/, "the mock links to the whole study");
  assert.match(section(html, "numbers"), /href="\/case-study"/, "and so do the numbers");
  const map = read("sitemap.xml");
  for (const p of ["/", "/case-study", "/how-it-works", "/offer", "/learn", "/learn/capital-and-cash", "/verify", "/manifesto"]) assert.ok(map.includes(`<loc>https://www.hubricon.com${p}</loc>`), `sitemap: ${p}`);
  for (const p of ["/portal", "/apply", "/call", "/intake", "/welcome"]) assert.ok(!map.includes(`hubricon.com${p}<`), `sitemap leaves out ${p}`);
  const robots = read("robots.txt");
  assert.match(robots, /Sitemap: https:\/\/www\.hubricon\.com\/sitemap\.xml/);
  assert.match(robots, /Disallow: \/portal/);
  assert.match(read(".vercelignore"), /^hagen\.jpg$/m, "the founder is off camera");
});

test("every chart a reader studies can be scrubbed, and asking for less motion gets a dissolve, not nothing", () => {
  // The founder, 2026-10-01: "the animations still need to actually be animated … making the site more interactive"
  const charts = (page) => [...read(page).matchAll(/<svg class="chart ([a-z]+)[^"]*"[^>]*>/g)];
  for (const page of ["index.html", "case-study.html", "learn/fee-staircase.html", "learn/price-curve.html", "learn/capital-and-cash.html"]) {
    for (const [tag, kind] of charts(page)) {
      if (/mc--mood|aging|strip|chart order/.test(tag)) continue;   // the hero's mood, the age bands and the labelled bars carry no values to read
      const m = tag.match(/data-scrub="([^"]+)"/);
      assert.ok(m, `${page}: a ${kind} chart without a readout`);
      const data = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
      assert.ok(data.p.length > 3 && data.p.every(([x, ys, lines]) => Number.isFinite(x) && ys.length && lines.length), `${page}: ${kind} readout`);
    }
  }
  const js = read("assets/site.js"), css = read("assets/hubricon.css");
  assert.match(js, /svg\.chart\[data-scrub\]/);
  assert.match(read("scripts/site-blocks.mjs"), /prefers-reduced-motion: reduce\)"\)\.matches\) \{ d\.classList\.add\("calm"\)/);
  assert.match(css, /\.calm \.armed\[data-reveal\] \{ opacity: 0; transform: none;/);
  assert.match(js, /if \(calm && !el\.hasAttribute\("data-reveal"\)\) return;/, "charts and numbers keep their finished frame when motion is reduced");
});

test("nothing is blank for want of a scroll: only an armed element or the hero's chart starts hidden", () => {
  // HUBRICON_SPEC.md, the Monte Carlo's contract: before it fires, show the finished still frame.
  const css = read("assets/hubricon.css");
  for (const rule of css.match(/[^{}]+\{[^}]*(opacity:\s*0(?![.\d])|stroke-dashoffset:\s*1(?![.\d])|scaleX\(0\))[^}]*\}/g) || []) {
    const sel = rule.slice(0, rule.indexOf("{"));
    if (/@keyframes|^\s*(from|to)\b/.test(sel) || /nav|fly|sheet|scrim|motion \.nav|drop input/.test(sel)) continue;
    assert.match(sel, /\.armed|data-play="load"/, `"${sel.trim()}" hides content without being armed`);
  }
  assert.match(html, /<figure class="hero-fig" data-play="load">/, "the hero's mock fills in as the page opens");
  assert.equal((html.match(/data-play="load"/g) || []).length, 1);
});

test("the case studies say what they are on their own screens", () => {
  assert.match(mock, /<span class="label label-box">Modeled from public data<\/span>/, "the home page's proof names its source, on the mock itself");
  const cs = read("case-study.html");
  assert.match(cs.slice(cs.indexOf("<main>"), cs.indexOf('id="customers"')), /<span class="label label-box">Modeled on published data<\/span>/, "the store study's head names its source");
  for (const [f] of cs.matchAll(/<figure class="exhibit"[\s\S]*?<\/figure>/g)) assert.match(f, /class="label-box"/, "every exhibit carries its label");
  const listing = section(cs, "case-study");
  assert.match(listing, /<span class="label label-box">Modeled from public data<\/span>/);
  assert.match(listing, /class="est">estimate</);
  // the store study cites its source as the licence asks, and says what it cannot show
  assert.match(cs, /CC BY 4\.0/);
  assert.match(cs, /doi\.org\/10\.24432\/C5CG6D/);
  assert.match(text(section(cs, "method")), /What this cannot show: profit/);
  assert.match(text(section(cs, "demand")), /the ranges were too narrow, and we say so/, "a miss is said where it happened");
});

test("nothing from the retired funnel or the retired look", () => {
  for (const page of ["index.html", "case-study.html", "how-it-works.html", "offer.html", "honesty.html", "your-data.html", "portal.html", "intake.html", "welcome.html", "learn/index.html", "learn/fee-staircase.html", "learn/price-curve.html", "manifesto.html", "verify.html"]) {
    const h = read(page);
    for (const gone of ["Teardown", "Anton", "Fraunces", "Iowan", "#FFC000", "Demo data", "Start your free Proving Month"]) {
      assert.ok(!h.includes(gone), `"${gone}" is still on ${page}`);
    }
  }
});

test("no page on the design system keeps a palette of its own", () => {
  for (const page of ["index.html", "honesty.html", "your-data.html", "portal.html", "terms.html", "privacy.html", "intake.html", "welcome.html", "learn/index.html", "learn/late-supplier.html", "learn/fee-staircase.html", "call.html", "learn/price-curve.html", "manifesto.html", "verify.html"]) {
    const style = (read(page).match(/<style>([\s\S]*?)<\/style>/) || [, ""])[1];
    assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, `${page}: colours belong in /assets/hubricon.css`);
    assert.match(read(page), /href="\/assets\/hubricon\.css"/);
  }
});

test("the education pages' own stylesheet keeps no palette either: layout only, every colour a token", () => {
  const css = read("assets/learn.css");
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "assets/learn.css: colours belong in /assets/hubricon.css");
  for (const page of ["learn/index.html", "learn/late-supplier.html"]) assert.match(read(page), /href="\/assets\/hubricon\.css">\n<link rel="stylesheet" href="\/assets\/learn\.css"/, `${page}: the design system first, then the education layout`);
});

test("the terms and /honesty carry the attribution rules word for word", () => {
  const block = text(read("scripts/blocks/attribution.html"));
  for (const page of ["terms.html", "honesty.html", "portal.html"]) assert.ok(text(read(page)).includes(block), `${page} has drifted`);
});

test("the rules claim only the guards the engine enforces", () => {
  const block = text(read("scripts/blocks/attribution.html"));
  // measurement.py enforces the cap, the $25 floor and one dollar, one move; monthly.py re-measures
  // every move on each month's own exports, which is what makes "it has to last" a rule.
  assert.match(block, /Four rules apply to every dollar/);
  assert.match(block, /Nothing under \$25/);
  assert.match(block, /It has to last/);
  const engine = read("engine/src/hubricon_engine/measurement.py");
  assert.match(engine, /^MEASURE_MIN_USD = 25\.0/m);
  assert.match(engine, /^MEASUREMENT_HORIZON_DAYS = 30/m);
  assert.match(read("engine/src/hubricon_engine/monthly.py"), /^def measure_month\(/m);
});

test("/honesty leads with how every number on the site is made, and names each kind", () => {
  // The founder, 2026-11-29: "I also don't want to tell them that it's not." The page opens on what
  // each figure is; the wall's script swaps in a results headline only when consented rows exist.
  const h = read("honesty.html");
  const firstHeading = h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1];
  assert.equal(firstHeading.trim(), "How every number here is made.");
  const lede = text(h.match(/<p class="lede" id="lede">([\s\S]*?)<\/p>/)[1]);
  for (const kind of ["our price", "a published fee card", "your own file", "a real store's own orders", "a simulation", "an invented example"]) assert.ok(lede.includes(kind), `the lede names ${kind}`);
  assert.match(h, /document\.getElementById\("headline"\)\.textContent = "Every result here was measured on a client's own reports\."/, "a real result, when one is published, takes the headline");
  const silent = json("data/case-study.json").selection;
  assert.ok(text(h).includes(`${silent.brands_silent.toLocaleString("en-US")} of ${silent.brands_modeled.toLocaleString("en-US")}`));
});

test("/offer states the $1,000 price and promises nothing else; /apply is retired and redirects to /start", () => {
  // The guarantee's four layers came off /offer on 2026-11-28 with the booked call: the offer is
  // $1,000 a month, paid on the page, and a guarantee at that price waits for Hagen.
  const offer = read("offer.html");
  assert.match(text(section(offer, "offer")), /\$1,000 a month/, "/offer states the price");
  assert.doesNotMatch(offer, /<div class="layer"|proven or void|refund|first month is free|no card/i, "/offer promises no guarantee, refund or free month");
  assert.ok(section(offer, "trust"), "/offer has where every promise is written down");
  const redirect = json("vercel.json").redirects.find((r) => r.source === "/apply");
  assert.deepEqual(redirect, { source: "/apply", destination: "/start", permanent: true }, "/apply is retired and redirects to /start");
});
