// The baked pages, as built: current with their data, the home page as the founder laid it out on 2026-12-12 (evening:
// Hubricon as the forward-deployed engineer, one button, "Book a demo", and white space on the pattern of
// acquisition.com's main page), every section it gave up on the page under its tab, the attribution rules identical
// wherever they appear, and every page honest about what its figures are.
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
// The home page since the founder's call of 2026-12-12 (evening): "Your business isn't a template, so we don't hand you
// one. Hubricon is your forward deployed engineer. We mold ourselves to how you run, and you get the creative freedom to
// build what your current systems leave out. And then that's what it should be." One button, "Book a demo"; no "See my
// numbers", no phone, no morning, no math, no offer stack, no steps after yes, no tree, no band.
const PITCH = 'Your business isn&#39;t a template. <span class="then">So we don&#39;t hand you one.</span>';
// the page's text with its escaped apostrophes read back
const plain = (h) => text(h).replace(/&#39;/g, "'");
// Words an owner fresh off a cold call does not know yet: never unexplained above the fold
const JARGON = /\b(seal(ed)?|grade[ds]?|graded|Record|called)\b/;
// The one button, everywhere (scripts/site-blocks.mjs CALL)
const CALL_TEXT = `${CALL.label} →`;

for (const page of PAGES) {
  test(`${page.file} is current with its data (node scripts/build-pages.mjs)`, () => {
    const before = read(page.file);
    assert.equal(build(before, built, { requireAllFills: page.requireAllFills, name: page.file }), before);
  });
}

test("the home page, the founder's call of 2026-12-12: the FDE promise, one button, template software against Hubricon, what an FDE does, creative freedom", async () => {
  const { pitchText, homeVersus, homeFde, homeClose } = await import("./pages-v2.mjs");
  const { VERSUS, FDE_STEPS, FDE_SOURCE, COVER_FIG } = await import("../lib/demo_page.js");
  const offer = json("data/offer.json");
  const usd = (v) => `$${v.toLocaleString("en-US")}`;
  assert.match(html, /<section class="vhero hero home-hero" id="top"/);
  const order = [...mainOf(html).matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].map(([, id]) => id).filter((id) => id !== "result");
  assert.deepEqual(order, ["top", "versus", "fde", "close"], "the promise, template software against Hubricon, what an FDE does, then creative freedom and the button again: nothing else");
  // 1 · the headline and the line under it are the founder's words, creative freedom on the marker
  assert.equal((html.match(/<h1 id="headline">([\s\S]*?)<\/h1>/) || [, ""])[1], PITCH);
  assert.equal(pitchText(), "Your business isn't a template. So we don't hand you one.");
  assert.match(html, /<title>Hubricon — Your business isn&#39;t a template\. So we don&#39;t hand you one\.<\/title>/);
  const top = section(html, "top");
  assert.equal(plain((top.match(/<p class="lede">([\s\S]*?)<\/p>/) || [, ""])[1]),
    "Hubricon is your forward-deployed engineer. We mold ourselves to how you run, and you get the creative freedom to build what your current systems leave out.");
  assert.match(top, /<mark class="dm-mark">creative freedom<\/mark>/, "creative freedom, in so many words, on the marker");
  // 2 · one button, "Book a demo →", to Hubricon's own booking page; the terms under it, data/offer.json's; who the demo is with
  assert.deepEqual(CALL, { label: "Book a demo", href: "/book" });
  assert.equal((top.match(/<a\b/g) || []).length, 1, "the hero's one link is the button");
  assert.match(top, /<a class="btn btn-lg" href="\/book" data-cta="hero">Book a demo <span class="arrow"/);
  assert.ok(existsSync(new URL("book.html", root)), "/book is a page");
  assert.equal(plain((top.match(/<p class="home-terms">([\s\S]*?)<\/p>/) || [, ""])[1]),
    `Your first ${usd(offer.monthly_fee_usd)} starts it. After that, you only pay in a month we've brought you ${usd(offer.proven_to_charge_usd)} in sales or savings.`);
  assert.doesNotMatch(plain(mainOf(html)), /pay nothing until/i, "the old promise is gone: the first month is charged at signing");
  assert.doesNotMatch(plain(mainOf(html)), /back in full|you get your \$[\d,]+ back|money back|refund/i, "no refund is promised (the founder, 2026-12-12)");
  assert.match(top, /<b>Hagen Simmons<\/b>, founder · Dallas, Texas\. Your demo is with him\./, "who the demo is with");
  assert.doesNotMatch(text(top), JARGON, `no unexplained word above the fold: "${(text(top).match(JARGON) || [])[0]}"`);
  // under it, the founder's pick for the white space (2026-12-12): the tools they run on, kept, as a sentence. Not
  // "Trusted by users of ...": no business uses Hubricon yet, and a row of names would read as a logo strip.
  assert.equal(plain((top.match(/<p class="home-keep">([\s\S]*?)<\/p>/) || [, ""])[1]).replace(/ \?/g, "?"), "Already on Cin7, Shopify, HubSpot or Choco? Keep them. We build what they leave out.");
  assert.doesNotMatch(top, /<img\b|trusted|used by|loved by/i, "no logos, and no claim about who uses Hubricon");
  // 3 · template software against Hubricon, and what an FDE does: the demo's own words and drawing, so the page and the
  // call say the same thing
  const vs = section(html, "versus"), fde = section(html, "fde");
  assert.ok(html.includes(homeVersus().trim()), "built from the demo's words, not typed");
  assert.ok(html.includes(homeFde().trim()), "built from the demo's words, not typed");
  assert.ok(vs.includes(COVER_FIG), "the demo's drawing: the same template for everyone, against yours, built around you");
  for (const [them, us] of VERSUS) { assert.ok(plain(vs).includes(them), them); assert.ok(plain(vs).includes(us), us); }
  for (const [t, w] of FDE_STEPS) assert.ok(plain(fde).includes(`${t} ${w}`), t);
  assert.ok(plain(fde).includes(FDE_SOURCE), "where the role comes from is said beside it");
  // 4 · the close: creative freedom, the one button again, and the price line every close carries
  const close = section(html, "close");
  assert.ok(html.includes(homeClose(offer).trim()), "built from data/offer.json, not typed");
  assert.match(close, /<h2 id="close-h" class="hc-free"><mark class="dm-mark">Creative freedom\.<\/mark>/);
  assert.match(close, /data-fill="charge_line"/);
  // nothing here is money, so nothing is blue; and the page is white space to its last line: no band
  assert.doesNotMatch(mainOf(html), /ow-money|chip-money|class="money|--blue/, "nothing on the home page is money, so nothing on it is blue");
  assert.doesNotMatch(html, /<section class="fullbleed/, "no band: the page is the paper to its last line");
  // what the founder took off (2026-12-12, evening), each by name
  for (const gone of ["We build the system that takes your orders", "See my numbers", "Book a Meet", "Your morning, once it's built",
    "Our math, in plain sight", "Every problem between you and orders", "After you say yes", "Every customer, one branch", "Henderson Supply"]) {
    assert.ok(!plain(html).includes(gone), `"${gone}" is off the home page`);
  }
  assert.doesNotMatch(html, /dm-phone|data-home-tree|home-tree\.js|visuals\.js|href="\/start"/, "no phone, no tree, nothing that plays, nothing to /start");
  // short: the words a visitor reads on load, capped so the page stays the point and nothing else
  const words = homeWords(html);
  assert.ok(words <= 320, `the home page's own words: ${words}, capped at 320`);
  // what the page must never say, because each would be untrue for us today
  const seen = text(mainOf(html).replace(/<script[\s\S]*?<\/script>/g, " "));
  assert.doesNotMatch(seen, /countdown|days left|hrs left|hours left|spots left|ends soon|black friday|act now/i, "no countdown, no invented urgency");
  assert.doesNotMatch(mainOf(html), /<blockquote|frame-said|data-wall|<img\b/, "no testimonial, no wall, no logos");
  assert.doesNotMatch(seen, /trusted by|\bclients? (include|like)|\d[\d,]*\+? (brands|clients|customers|shops|owners|distributors) (use|trust)|tracking \$|\+ ?[\d,]+ more (brands|clients|shops)/i, "no client count, no logo strip, no tracked-dollars counter");
  // the one promise about money is the term itself, the $1,000 back (the founder, 2026-12-06), said in its own
  // words: no "guarantee", no "risk-free", nothing a visitor would read as more than the term
  assert.doesNotMatch(seen, /guarantee|or you don't pay|money back|risk[- ]free|refund/i, "no guarantee beyond the term");
  // "proven" appears only as the charge term, never as a result
  assert.doesNotMatch(seen.replace(/\$1,000 isn(?:'|&#39;)t proven on your own numbers/g, ""), /\bproven\b|paid on proof/i);
  assert.doesNotMatch(html, /goes live|went live/i, "every move is the owner's");
  assert.doesNotMatch(html, /<form\b/, "no form on the home page: the buttons are what it asks for");
  assert.doesNotMatch(html, /calendly|\/apply\b|Book your call/i, "a Meet is booked on Hubricon's own page, never a third-party calendar");
  assert.doesNotMatch(html, /<figure class="reel"|id="saved"/, "the reel and the card-saved band are retired (archive/index-2026-12-04.html)");
  // the pages behind the tabs keep the sections the short first page moved there
  const how = read("how-it-works.html"), cs = read("case-study.html");
  for (const id of ["steps", "never", "record", "faq"]) assert.ok(section(how, id), `/how-it-works has #${id}`);
  assert.match(how, /"@type": "FAQPage"/, "the questions carry their structured data where they are");
  for (const id of ["customers", "slipping", "demand", "method", "problem", "staircase", "case-study"]) assert.ok(section(cs, id), `/case-study has #${id}`);
});

test("the invented shop says only what the code does: its calls count, its range adds up, its check runs (R10, R12 to R15)", async () => {
  const { exampleFirstCalls, RECORD_FILE, CHECK_OK } = await import("./pages-v2.mjs");
  const start = await import("../lib/start.js");
  const ex = json("data/referee-example.json");
  const pages = ["index.html", "how-it-works.html", "offer.html", "verify.html", "manifesto.html"].map((p) => [p, read(p)]);
  // R10: a card rate is graded as the rate realised, times card sales, never "direct"
  const card = ex.calls.find((x) => /^Card processing/.test(x.call));
  assert.equal(card.kind, "Isolated");
  assert.match(card.basis, /rate × card sales/);
  assert.ok(text(read("scripts/blocks/attribution.html")).includes("Isolated."), "a grade name the rules already define");
  for (const [p, h] of pages) assert.doesNotMatch(h, /Card processing, new rate<small>Direct/, p);
  // R12: the sealed range is its count times its raise, less the jobs it assumes lost at the new price
  const pm = ex.price_move;
  assert.equal(pm.per_month * (pm.to - pm.from) - pm.assumed_lost * pm.to, pm.range[0]);
  for (const [p, h] of pages) assert.doesNotMatch(h, /customers say no|at worst/, p);
  // R13: every line of the bank file's screen is a kind of thing lib/bank.js finds; no duplicate-plan finder exists
  for (const [p, h] of pages) assert.doesNotMatch(h, /GPS|beside the first/, p);
  assert.equal(ex.bank.duplicate, undefined);
  // R14: the calls to make first are /start's own, counted by its code; the home page's reel names no count
  // it has not made (since 2026-11-30 it shows the one bill that crept up, not the list)
  const first = exampleFirstCalls(ex);
  assert.equal(first.length, start.MAX_FIRST_CALLS);
  for (const [p, h] of pages) {
    const said = h.match(/(\d+) calls to make first/);
    if (said) assert.equal(Number(said[1]), first.length, `${p}: the count is /start's own`);
  }
  // R15: no example file is named that does not exist; the command copied is the one every export answers
  for (const [p, h] of pages) assert.doesNotMatch(h, /record-ac-shop/, p);
  assert.equal(ex.record_export, undefined);
  // the check as a terminal (its copied command and its OK line) left /how-it-works on 2026-12-09 for the distributor's
  // page; it is in archive/how-it-works-2026-12-09.html, and /verify stays in the Trust menu. The OK line still has to
  // be the one the checker prints, and the export's README still names the file.
  const how = read("how-it-works.html");
  const checker = read("scripts/verify-record.mjs");
  assert.ok(checker.includes(`"${CHECK_OK.slice(0, -1)}"`) && checker.includes(`: "."`), "the OK line is the one the checker prints");
  assert.doesNotMatch(how, /landed in range, \d+ missed, all kept/, "the checker prints no count of calls that landed");
  assert.match(read("engine/src/hubricon_engine/cli.py"), new RegExp(`node verify-record\\.mjs ${RECORD_FILE.replace(".", "\\.")}`), "the export's own README names the same file");
});

test("what an owner can hand over names only what works today: the engine's parsers for its exports", async () => {
  // The strip left the home page on 2026-11-30 (the founder: "so many words that people don't want to
  // read"); data/inputs.json stays, and still names only exports the engine reads.
  const { inputChips } = await import("./pages-v2.mjs");
  const exports = engineExports();
  const inputs = json("data/inputs.json").inputs;
  for (const i of inputs) if (i.read_by === "engine") for (const k of i.parsers) assert.ok(exports.includes(k), `${i.chip}: the engine has no parser called ${k}`);
  assert.equal([...inputChips(inputs).matchAll(/<span class="chip[ "]/g)].length, inputs.length, "the chips are the data's, nothing else");
  assert.ok(!section(html, "files"), "no files strip on the home page");
});

// A file /start reads in the browser (the bank statement, the invoice export) is on the strip by the
// coordinator's brief for the referee (2026-11-29); the reader is built on its own branch. Until
// assets/start.js reads it, this is reported as a todo, not passed.
const startReads = (marker) => new RegExp(marker, "i").test(read("assets/start.js") + read("lib/start.js"));
const pendingInputs = json("data/inputs.json").inputs.filter((i) => i.read_by === "start" && !startReads(i.marker)).map((i) => i.chip);
test("every file on the strip that /start reads in the browser, /start reads", { todo: pendingInputs.length ? `waiting on the referee /start for: ${pendingInputs.join("; ")}` : false }, () => {
  for (const i of json("data/inputs.json").inputs.filter((x) => x.read_by === "start")) assert.ok(startReads(i.marker), `${i.chip}: /start reads it`);
});

test("the store study lives on /case-study: the home page carries no counter of it, and counts no clients or dollars earned", () => {
  // The counters band left the home page on 2026-11-30 (the founder: "it's kind of confusing to see what
  // exactly Hubricon does"); the study, its source and its misses stay on the Proof tab.
  const ss = json("data/store-study.json"), cs = read("case-study.html");
  assert.ok(!section(html, "numbers"), "no counters band on the home page");
  assert.doesNotMatch(text(mainOf(html)), /order lines|held-out weeks|Modeled from public data/, "no store-study figure on the home page");
  assert.ok(text(cs).includes(ss.store.order_lines.toLocaleString("en-US")), "/case-study still states the study's size");
  assert.match(cs, /<span class="label label-box">Modeled from public data<\/span>/, "and names its source");
});

test("the price on the page is the checkout's, said as the checkout charges it today, and blue sits on money alone", () => {
  const offer = json("data/offer.json");
  const close = section(html, "close");
  assert.match(close, new RegExp(`<span data-fill="offer_fee">\\$${offer.monthly_fee_usd.toLocaleString("en-US")}</span> a month\\. <span data-fill="charge_line">${offer.charge_line.replace(/[.$]/g, "\\$&").replace(/'/g, "&#39;")}</span>`));
  // the first $1,000 is charged at signing and starts it; after that a month is charged only once its moves prove
  // $1,000 (engine golive.py), and the page says so in those words
  assert.equal(offer.charge_line, "$1,000 today starts it. After that, $1,000 only for a month that's brought you $1,000 in sales or savings. Cancel online.",
    "the line says what is charged today and what charges after");
  assert.equal(offer.month_days, 30, "a month is thirty days");
  assert.equal(offer.month_decided_day, 75, "a month is decided by day 75 after it began at the latest");
  if (existsSync(new URL("lib/checkout.js", root))) {
    assert.equal(Number((read("lib/checkout.js").match(/MONTHLY_FEE_USD = (\d+)/) || [])[1]), offer.monthly_fee_usd, "data/offer.json and the checkout charge the same fee");
    assert.equal(Number((read("lib/checkout.js").match(/MONTH_DAYS = (\d+)/) || [])[1]), offer.month_days,
      "data/offer.json and the checkout give the same days whose moves decide it");
    assert.equal(Number((read("lib/checkout.js").match(/MONTH_DECIDED_DAY = (\d+)/) || [])[1]), offer.month_decided_day,
      "data/offer.json and the checkout name the same last day");
  }
  // the terms name the same last day
  assert.ok(read("terms.html").includes(`by day ${offer.month_decided_day}\n    after it began`) || read("terms.html").includes(`by day ${offer.month_decided_day} after it began`), "terms.html names the last day");
  assert.ok(html.includes(`"priceRange": "$${offer.monthly_fee_usd.toLocaleString("en-US")}/month"`), "the structured data states the same price");
  // the amount the promise names is the one that charges a month, in the engine and in the Forest, and the
  // engine decides a month on the day the page names
  assert.equal(Number((read("engine/src/hubricon_engine/golive.py").match(/^PROVEN_TO_CHARGE_USD = ([\d.]+)/m) || [])[1]), offer.proven_to_charge_usd);
  assert.equal(Number((read("engine/src/hubricon_engine/golive.py").match(/^MONTH_DAYS = (\d+)/m) || [])[1]), offer.month_days,
    "the engine's thirty days are the page's");
  assert.equal(Number((read("engine/src/hubricon_engine/golive.py").match(/^MONTH_DECIDED_DAY = (\d+)/m) || [])[1]), offer.month_decided_day,
    "the engine's last day is the page's");
  assert.match(read("lib/forest.js"), new RegExp(`FIRST_PROVEN_CENTS = ${offer.proven_to_charge_usd * 100 / 1000}_000;`));
  // the accent is only ever money: the money word, a dollar figure in the example, or a caption's point
  // that names a sum of money (the bill that crept up)
  for (const [tag, inner] of mainOf(html).matchAll(/<[a-z0-9]+ class="(?:money|chip-money|[^"]* money)[^"]*"[^>]*>([^<]*)</g)) {
    if (/^<b class="money">/.test(tag)) { assert.match(inner, /[$£][\d,]+/, `a money point names its money: "${inner}"`); continue; }
    assert.match(inner.trim(), /^(paid\.|money|dollars|[+−-]?[$£][\d,]+(–[\d,]+)?( at most| at worst| a month)?)$/, `blue on money alone: "${inner.trim()}"`);
  }
  // the close carries the price under the button, on the paper: the home page has no band since 2026-12-12
  assert.match(close, /^<section class="vsec home-close" id="close" aria-labelledby="close-h" data-dock-hide>/);
});

test("one action on the home page and in the bar: \"Book a demo →\" to /book (the founder, 2026-12-12)", () => {
  // The founder, 2026-12-12 (evening): "get rid of see my numbers. It should literally only be book a demo." The bar, the
  // hero, the close and the dock carry it, to the booking page on Hubricon's own site (never a third-party calendar).
  const ctas = [...html.matchAll(/<a\b[^>]*data-cta="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.deepEqual(ctas.map(([, w]) => w), ["nav", "hero", "close", "dock"]);
  for (const [tag, , inner] of ctas) {
    assert.match(tag, new RegExp(`href="${CALL.href}"`));
    assert.equal(inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), CALL_TEXT);
  }
  assert.doesNotMatch(html, /Book a Meet|See my numbers|class="btn-ghost"/, "one way forward, said one way");
  for (const [tag] of html.matchAll(/<a\b[^>]*class="btn[\s"][^>]*>/g)) assert.match(tag, new RegExp(`href="${CALL.href}"`), "only the call is a button");
  for (const x of [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, h]) => h).filter((h) => h !== CALL.href)) {
    if (x.startsWith("#")) { assert.ok(html.includes(`id="${x.slice(1)}"`), `${x}: an anchor to a band on this page`); continue; }
    assert.match(x, /^\/(#[a-z-]+|start\?(platform=(shopify|amazon)|kind=(trades|owner|store))|app|learn(\/[a-z-]+(#[a-z-]+)?|\/files\/[a-z-]+\.xlsx)?|honesty|your-data|verify|manifesto|case-study(#[a-z-]+)?|how-it-works(#[a-z-]+)?|offer(#[a-z-]+)?|privacy(#[a-z-]+)?|terms(#[a-z-]+)?)?$/, `${x}: every other link is the site's own page, a section of one, a free course, or where an owner starts`);
  }
  // the close holds the one button again and nothing else that links
  const band = section(html, "close");
  assert.deepEqual([...band.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, h]) => h), [CALL.href], "the close's one link is the button");
  // on a phone the bar holds the button: the dock never floats over the page there
  assert.match(read("assets/hubricon.css"), /@media \(max-width: 560px\) \{ \.dock \{ display: none; \} \}/);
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
  // no redirect may stand in front of a page the build writes (Vercel runs redirects first); one held
  // to another host (forest.hubricon.com's "/" is the Forest) never runs on www.hubricon.com
  const sources = new Set(JSON.parse(read("vercel.json")).redirects.filter((r) => !r.has?.some((h) => h.type === "host" && !/^(www\.)?hubricon\.com$/.test(h.value))).map((r) => r.source));
  for (const page of PAGES) {
    const url = "/" + page.file.replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "");
    assert.ok(!sources.has(url.replace(/\/$/, "") || "/"), `${url}: a redirect would hide this page`);
  }
});

// The pages behind the tabs take /apply off on the companion branch (the brief of 2026-11-28: "Another
// agent is removing Calendly and /apply from the other pages at the same time"). Until that lands this
// is reported as a todo, not passed; the moment no tab page links /apply it enforces like any test.
const pendingApply = Object.values(TAB_PAGES).filter((f) => /href="\/apply"/.test(read(f)));
test("one action on the pages behind the tabs: the same button, to /book", { todo: pendingApply.length ? `waiting on the companion branch for ${pendingApply.join(", ")}` : false }, () => {
  const SOURCES = /^https:\/\/(archive\.ics\.uci\.edu\/dataset\/502\/online\+retail\+ii|doi\.org\/10\.24432\/C5CG6D)$/;   // the store study's data, cited
  for (const file of Object.values(TAB_PAGES)) {
    const h = read(file);
    const ctas = [...h.matchAll(/<a\b[^>]*data-cta="[^"]+"[^>]*>([\s\S]*?)<\/a>/g)];
    assert.ok(ctas.length >= 2, `${file}: the button repeats`);
    assert.doesNotMatch(h, /Book a Meet|See my numbers|cta-or/, `${file}: one way forward, said one way (the founder, 2026-12-12)`);
    for (const [tag, inner] of ctas) {
      assert.match(tag, new RegExp(`href="${CALL.href}"`), file);
      assert.equal(inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), CALL_TEXT, file);
    }
    for (const [tag] of h.matchAll(/<a\b[^>]*class="btn[\s"][^>]*>/g)) assert.match(tag, new RegExp(`href="${CALL.href}"`), `${file}: only the call is a button`);
    for (const x of [...h.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, y]) => y).filter((y) => y !== CALL.href)) {
      if (file === "case-study.html" && SOURCES.test(x)) continue;
      if (x.startsWith("#")) { assert.ok(h.includes(`id="${x.slice(1)}"`), `${file}: ${x} is an anchor to a section on this page`); continue; }
      assert.match(x, /^\/(#[a-z-]+|start(\?platform=(shopify|amazon))?|app|book|learn(\/[a-z-]+(#[a-z-]+)?|\/files\/[a-z-]+\.xlsx)?|honesty|your-data|verify|manifesto|case-study(#[a-z-]+)?|how-it-works(#[a-z-]+)?|offer(#[a-z-]+)?|privacy(#[a-z-]+)?|terms(#[a-z-]+)?)?$/, `${file}: ${x}`);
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
  assert.match(f, /data-join="account-rhythm"/, "the featured course is the first live one: The Account Rhythm since 2026-12-04 (the master build plan's section 14.5: the guide Hagen offers on calls)");
  assert.deepEqual([...f.matchAll(/<input\b[^>]*name="([^"]+)"/g)].map(([, n]) => n), ["email", "website"], "the address, and the field bots fill");
  assert.doesNotMatch(f, /class="btn/, "the submit is not styled as the call");
  assert.match(f, /href="\/privacy#learn"/);
  assert.match(f, /One click unsubscribes/);
  assert.match(f, /No email is needed to read it/);
  assert.match(f, /Optional/);
  assert.match(hub, /<a class="hf-start" href="\/learn\/account-rhythm#rhythm" data-resume>Start lesson 1, no email needed/, "the card opens lesson 1 itself");
  const js = read("assets/site.js");
  assert.match(js, /fetch\("\/api\/learn"/);
  assert.match(js, /email, course: form\.dataset\.join, website: form\.website\.value, source:/, "it sends what the course page sends, nothing more");
  assert.doesNotMatch(js, /location\.href\s*=/, "the reader stays where they are");
  assert.match(js, /body\.emailed\)/, "it says an email was sent only when the server says it was");
});

test("the proof has its own page and the home page opens it; the sitemap and robots name the public site", () => {
  // the hero's example is invented and says so; the whole store study is one click away, under the Proof tab
  assert.match(html, /<a class="nav-tab" href="\/case-study">Proof<\/a>/, "the bar opens the whole study");
  const map = read("sitemap.xml");
  for (const p of ["/", "/case-study", "/how-it-works", "/offer", "/learn", "/learn/capital-and-cash", "/verify", "/manifesto"]) assert.ok(map.includes(`<loc>https://www.hubricon.com${p}</loc>`), `sitemap: ${p}`);
  for (const p of ["/app", "/forest", "/portal", "/apply", "/call", "/intake", "/welcome"]) assert.ok(!map.includes(`hubricon.com${p}<`), `sitemap leaves out ${p}`);
  const robots = read("robots.txt");
  assert.match(robots, /Sitemap: https:\/\/www\.hubricon\.com\/sitemap\.xml/);
  assert.match(robots, /Disallow: \/app/);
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
  assert.doesNotMatch(html, /data-play="load"/, "nothing is held at its start from the first paint");
});

test("the case studies say what they are on their own screens", () => {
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
  for (const page of ["index.html", "case-study.html", "how-it-works.html", "offer.html", "honesty.html", "your-data.html", "app.html", "intake.html", "welcome.html", "learn/index.html", "learn/fee-staircase.html", "learn/price-curve.html", "manifesto.html", "verify.html"]) {
    const h = read(page);
    for (const gone of ["Teardown", "Anton", "Fraunces", "Iowan", "#FFC000", "Demo data", "Start your free Proving Month"]) {
      assert.ok(!h.includes(gone), `"${gone}" is still on ${page}`);
    }
  }
});

test("no page on the design system keeps a palette of its own", () => {
  for (const page of ["index.html", "honesty.html", "your-data.html", "app.html", "terms.html", "privacy.html", "intake.html", "welcome.html", "learn/index.html", "learn/late-supplier.html", "learn/fee-staircase.html", "call.html", "learn/price-curve.html", "manifesto.html", "verify.html"]) {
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
  for (const page of ["terms.html", "honesty.html"]) assert.ok(text(read(page)).includes(block), `${page} has drifted`);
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

test("the manifesto names every grade kind, says what the terms say about re-measuring, and quotes no one unsourced", () => {
  const m = text(read("manifesto.html")).replace(/ ([.,:;])/g, "$1");
  // N9: the kinds from engine/src/hubricon_engine/grades.py, and the rules by name, not a rule the card plan drops
  assert.ok(m.includes("Every dollar is graded by how we know it: direct, price realised, forecast check, isolated or attributable. Or unmeasurable"));
  assert.ok(m.includes("by the rules in How a dollar counts. Each call is graded on what it says the grade rests on, by the day the call names. Managed Profit, agreed before 28 November 2026, measures every move again each month."));
  assert.doesNotMatch(m, /it has to last: every move is measured again each month/);
  const terms = text(read("terms.html"));
  assert.ok(terms.includes(`except the two that work month by month, "It has to last" and "Every month stands on its own"`), "the terms still say the card plan drops the monthly rules");
  // N10, and CONTEXT.md's quote policy: a quote on any page names its source with a year
  for (const page of ["manifesto.html", "index.html", "offer.html", "how-it-works.html", "case-study.html", "honesty.html"]) {
    for (const [fig] of read(page).matchAll(/<figure class="quote"[\s\S]*?<\/figure>/g)) {
      assert.match(fig, /<cite>[^<]*\b(19|20)\d\d\b[^<]*<\/cite>/, `${page}: a quote without a dated source: ${text(fig).slice(0, 80)}`);
    }
  }
  assert.doesNotMatch(m, /Munger|Show me the incentive/);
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

test("the offer promises the moves we find and the ones you send, never every decision (R32)", async () => {
  for (const page of ["offer.html", "index.html", "start.html", "how-it-works.html", "manifesto.html"]) {
    assert.doesNotMatch(read(page), /every price change|every money decision|referee for every|Every move called/i, `${page} promises no more than is called`);
  }
  // since 2026-12-12 (evening) /offer lists what the owner gets from their FDE, four lines and nothing about ordering
  // (Hagen: "Get rid of the whole ordering thing"); the demo's stack of five (lib/demo.js BUILT) is the demo's alone
  const { OFFER } = await import("./pages-v2.mjs");
  const gets = section(read("offer.html"), "included");
  assert.deepEqual([...gets.matchAll(/<p><b>([^<]+)<\/b> ([^<]+)<\/p>/g)].map(([, t, l]) => [t, l.replace(/&#39;/g, "'")]), OFFER.gets);
  assert.doesNotMatch(gets, /class="flag|Status|\$\d/, "no status and no figure: everything listed is what it does");
});

// Hagen, 2026-12-12 (evening): "Get rid of we build the system that takes your orders and keeps your accounts. We are no
// longer doing that." and "Get rid of the whole ordering thing. That's not what they're paying for." Neither tab page
// sells an ordering page, a reorder, an order typed up or a phone showing one.
const ORDERING = /\border(?:s|ing|ed)?\b|\breorder|two taps|standing order|types? up|typed up|ordering page/i;
test("the pages behind the tabs sell no ordering: no ordering page, no reorder, no phone (the founder, 2026-12-12)", () => {
  for (const file of ["offer.html", "how-it-works.html"]) {
    const h = read(file);
    const seen = plain(mainOf(h));
    assert.doesNotMatch(seen, ORDERING, `${file}: "${(seen.match(ORDERING) || [])[0]}"`);
    assert.doesNotMatch(h, /dm-phone|home-phone|class="or"|Orders taken|ordering system|Your ordering page/, `${file}: no phone and no ordering page`);
    const head = h.slice(0, h.indexOf("<body"));
    assert.doesNotMatch(head.replace(/<style>[\s\S]*?<\/style>/, ""), /ordering|reorder/i, `${file}: the description sells no ordering either`);
  }
});

test("/how-it-works, the FDE from the demo on: three steps, what it never does, what makes a month's $1,000 on Henderson's moves, the questions", async () => {
  // Rebuilt on 2026-12-12 (evening) for the FDE offer (CLAUDE.md, "Amended by the founder, 2026-12-12 (evening)"); the
  // distributor's page of 2026-12-09 (invoices in, an ordering system out, the phone) is in git history.
  const { HOW, HOW_STEPS, HOW_NEVER } = await import("./pages-v2.mjs");
  const { STOP_WINDOW_HOURS, MEASURE_AFTER_DAYS } = await import("../lib/agent.js");
  const how = read("how-it-works.html"), o = json("data/offer.json"), demo = json("assets/demo-henderson.json");
  const usd = (x) => `$${x.toLocaleString("en-US")}`;
  // the hero, centred on the home page's white space: the headline, what happens in a sentence, the one button, the terms
  const hero = section(how, "top");
  assert.match(hero, /^<section class="home-hero" id="top"/);
  assert.ok(hero.includes(`<h1 id="hw-h">${HOW.head}</h1>`), "the headline");
  assert.ok(hero.includes(`Your first ${usd(o.monthly_fee_usd)} starts it. After that, you only pay in a month we&#39;ve brought you ${usd(o.proven_to_charge_usd)} in sales or savings.`), "the promise, data/offer.json's");
  assert.match(hero, /href="\/book"[^>]*data-cta="how-hero">Book a demo /, "the one way forward, Hubricon's own booking page");
  assert.equal((hero.match(/<a\b/g) || []).length, 1, "the hero's one link is the button");
  assert.doesNotMatch(hero, /Book a Meet|cta-or|<figure/);
  // three steps from the demo on: the demo with Hagen, their lists ready the first morning, more asked for through their own
  // AI if they use one; then the month. Nothing needs an AI (Hagen, 2026-12-13: "Works without AI; the owner's AI amplifies")
  const steps = plain(section(how, "steps"));
  assert.equal(HOW_STEPS.length, 3);
  for (const [t, w] of HOW_STEPS) assert.ok(steps.includes(`${t} ${w}`), t);
  assert.match(steps, /Your lists, ready the first morning\./, "ready without an AI");
  assert.match(steps, /Ask for more, if you use an AI\. Connect Claude, ChatGPT, Gemini or another AI app/, "their own AI, by name, if they use one");
  assert.doesNotMatch(plain(how), /Ask box/, "the app has no Ask box since 2026-12-12");
  assert.doesNotMatch(plain(how), /You connect your own AI|To build your own, yes/, "no AI is required");
  assert.ok(steps.includes(`After your first ${usd(o.monthly_fee_usd)}, a month is paid only once it has brought you ${usd(o.proven_to_charge_usd)} in sales or savings, on your own numbers.`), "a month is paid only once it has brought them the amount in sales or savings");
  // what it never does, each as the terms say it; the stop window is the agent's own
  const never = plain(section(how, "never"));
  for (const [t, w] of HOW_NEVER()) assert.ok(never.includes(`${t} ${w}`), t);
  assert.equal(STOP_WINDOW_HOURS, 24, "\"a day\" is the agent's stop window");
  assert.match(never, /Change your books\. It has no sign-in to your bank or your accounting software\./);
  assert.match(read("terms.html"), /Hubricon has no sign-in to your bank, your invoicing software or any other account of yours/, "the terms say it too");
  assert.match(read("terms.html"), /Anything your AI app\s+sends Hubricon is a proposal for the founder to read/, "and that what an owner's AI sends is a proposal");
  // what makes a month's amount: Henderson's own moves, as Today shows them, labelled, none about an order, none says what it made
  const rec = section(how, "record");
  const moves = [...rec.matchAll(/<p class="hr-move">([^<]+)<\/p><p class="hr-exp">Hubris expects <b class="money">([^<]+)<\/b> from it in its (\d+) days\./g)].map(([, m, r, d]) => [m, r, Number(d)]);
  assert.equal(moves.length, 3, "three moves");
  const said = (s) => s.replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  for (const [m, r, d] of moves) {
    assert.ok(demo.calls.coming.some((c) => c.move === said(m) && c.range === said(r)), `${m}: Henderson's own move and range`);
    assert.equal(d, MEASURE_AFTER_DAYS);
  }
  assert.match(rec, /<span class="label label-box">An invented example<\/span>/);
  assert.match(rec, /href="\/terms#card-counts"/, "what counts toward a month, where the terms say it");
  // no layer stack, no A/C shop, no terminal, no sealed or graded jargon
  assert.doesNotMatch(how, /class="iso"|class="terminal|verify-record|Tune-up|A\/C|Shopify|Amazon|See which one|Called before|\bsealed\b|\bgraded\b|\bjobs?\b/i);
  // every figure in the questions is data/offer.json's, and each question about data links where it is written
  const faq = section(how, "faq");
  assert.ok(faq.includes(`${usd(o.monthly_fee_usd)} when you sign`) && faq.includes(`proven ${usd(o.proven_to_charge_usd)} on your own numbers`));
  assert.match(faq, /href="\/your-data"/, "where data access is asked, it links where it is written");
  assert.match(faq, /href="\/privacy#llm"/, "what is kept when their AI asks, where the privacy policy says it");
  assert.match(read("privacy.html"), /<h3 id="llm">/);
  assert.deepEqual([...faq.matchAll(/data-q="([^"]+)"/g)].map(([, k]) => k), ["software", "ai", "build", "no-ai", "cost", "cancel"]);
  assert.doesNotMatch(how, /\(\d{3}\)|\d{3}[-.]\d{3}[-.]\d{4}/, "no phone number");
  // the close: the button again and the promise under it, on the paper
  const close = section(how, "book");
  assert.match(close, /^<section class="vsec home-close" id="book"/);
  assert.ok(close.includes(`<p class="cta-note">${`Your first ${usd(o.monthly_fee_usd)} starts it. After that, you only pay in a month we&#39;ve brought you ${usd(o.proven_to_charge_usd)} in sales or savings.`}</p>`));
});

test("/offer, the FDE offer: under 180 words of its own, what you get in four lines, the month-by-month price on the blue", async () => {
  // The founder, 2026-11-30: "There's still so many words that people don't want to read." Counted the way the home
  // page's are (homeWords: <main> on load, less what is drawn for the eye alone). Rebuilt on 2026-12-12 (evening) for the
  // FDE offer, on the home page's white space: the promise and the price, the one button and what it does, what the owner
  // gets, the month-by-month price on the one blue band, and the close with where each promise is written.
  const offer = read("offer.html");
  const words = homeWords(offer);
  assert.ok(words <= 180, `/offer's own words: ${words}, capped at 180`);
  assert.ok(!section(offer, "grades"), "the kinds of grade live in the terms");
  // the hero: the founder's words, the price and the promise, every figure data/offer.json's, and the one way forward
  const { OFFER, OFFER_NEXT } = await import("./pages-v2.mjs");
  const o = json("data/offer.json"), usd = (x) => `$${x.toLocaleString("en-US")}`;
  const hero = section(offer, "offer");
  assert.match(hero, /^<section class="home-hero" id="offer"/);
  assert.equal(OFFER.head, "Hubricon is your forward-deployed engineer.", "the founder's words (2026-12-12, evening)");
  const h1 = (hero.match(/<h1 id="offer-h">([\s\S]*?)<\/h1>/) || [, ""])[1];
  assert.equal(plain(h1), `${OFFER.head} ${usd(o.monthly_fee_usd)} a month.`, "the founder's words, then the price");
  assert.match(h1, /<span class="then">\$[\d,]+ a month\.<\/span>$/);
  assert.ok(hero.includes(`<p class="offer-promise">Your first ${usd(o.monthly_fee_usd)} starts it. After that, you only pay in a month we&#39;ve brought you ${usd(o.proven_to_charge_usd)} in sales or savings.</p>`));
  assert.match(hero, /href="\/book" data-cta="offer">Book a demo /);
  assert.equal((hero.match(/<a\b/g) || []).length, 1, "the hero's one link is the button");
  assert.doesNotMatch(hero, /Book a Meet|cta-or|<figure/);
  // what the main button does, said under it: a time for the Meet (/book)
  assert.ok(hero.includes(`<p class="offer-next">${OFFER_NEXT}</p>`));
  // what you get: their invoices read, their lists ready the first morning, what their systems leave out built from shared
  // parts (through their own AI if they use one: nothing needs an AI, 2026-12-13), shown first
  const gets = plain(section(offer, "included"));
  assert.equal(OFFER.gets.length, 4);
  for (const [t, w] of OFFER.gets) assert.ok(gets.includes(`${t} ${w}`), t);
  assert.match(gets, /Your lists, ready the first morning\./);
  assert.match(gets, /Ask your AI, if you use one\./);
  assert.doesNotMatch(plain(offer), /You connect your own AI|you connect your own AI/, "no AI is required");
  assert.match(gets, /from shared parts/, "built from parts every owner shares, never code for one (docs/build/FDE.md)");
  // after today, as the terms say it (SPEC 0.11): today, each month's moves, and a month's two outcomes
  const back = section(offer, "back");
  assert.match(back, /^<section class="fullbleed" id="back">/, "the page's one blue band");
  assert.equal((offer.match(/class="fullbleed/g) || []).length, 1, "one blue band");
  assert.deepEqual([...back.matchAll(/<span class="mono">([^<]+)<\/span><b>([^<]+)<\/b>/g)].map(([, k, t]) => `${k}: ${t}`), [
    `Today: You pay ${usd(o.monthly_fee_usd)} and send your invoices.`,
    "Each month after: Notes and new prices go out, checked on your invoices.",
    `Reached ${usd(o.proven_to_charge_usd)}: ${usd(o.monthly_fee_usd)} for that month.`,
    `Short of ${usd(o.proven_to_charge_usd)}: You don&#39;t pay for it.`,
  ]);
  assert.match(back, new RegExp(`<h2>After today, you only pay in a month we&#39;ve brought you \\${usd(o.proven_to_charge_usd)} in sales or savings\\.</h2>`));
  assert.doesNotMatch(offer, /back in full|comes back|money back|refund/i, "no refund is promised (the founder, 2026-12-12)");
  assert.match(read("start.html"), /in this browser|in your browser/i, "/start says where the file is read");
  // the close: the button again, then the three places its promises are written down, each a link
  const close = section(offer, "close");
  assert.match(close, /^<section class="vsec home-close" id="close"/);
  assert.match(close, /href="\/book" data-cta="offer-close">Book a demo /);
  assert.deepEqual([...close.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(([, h, t]) => `${t} ${h}`), ["The terms /terms#card-plan", "Your data /your-data", "Check our work /verify"]);
  assert.ok(!section(offer, "trust"), "no band of tiles: the three places are under the close's button");
});

test("/offer states the price and the promise as data/offer.json says them, and nothing more; /apply redirects to /start", () => {
  // Since 2026-12-12 (SPEC 0.11) the first $1,000 is charged at signing and starts it, and a month after it is paid
  // only once Hubris has made the client $1,000 in it. The page says that, from data/offer.json, and no older promise:
  // no money back, no guarantee layers, no free month, no start without a card.
  const offer = read("offer.html");
  assert.match(text(section(offer, "offer")), /\$1,000 a month/, "/offer states the price");
  assert.match(section(offer, "offer"), /<p class="offer-promise">Your first \$[\d,]+ starts it\. After that, you only pay in a month we&#39;ve brought you \$[\d,]+ in sales or savings\.<\/p>/, "the hero says the promise above its button");
  assert.match(read("terms.html"), /cancel/i, "and the terms say how to leave");
  assert.doesNotMatch(offer, /<div class="layer"|proven or void|first month is free|free month|no card/i, "/offer promises nothing the terms don't say");
  assert.match(section(offer, "close"), /<p class="cc-links"><a href="\/terms#card-plan">The terms<\/a>/, "/offer says where every promise is written down");
  const redirect = json("vercel.json").redirects.find((r) => r.source === "/apply");
  assert.deepEqual(redirect, { source: "/apply", destination: "/start", permanent: true }, "/apply is retired and redirects to /start");
});
