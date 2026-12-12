// The baked pages, as built: current with their data, the home page as section 14.1 of the master build
// plan lays it out (the pitch, two buttons, the live sample tree), every section it gave up on the page under its tab,
// the attribution rules identical wherever they appear, and every page honest about what
// its figures are.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { existsSync, statSync } from "node:fs";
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
// The home page since the master build plan of 2 Dec 2026, section 14.1, which replaced the v4 page and its
// caps (section 0.5; the v4 page and its tests are in archive/): the pitch in full (in plain ink since
// 2026-12-07: it names what Hubris builds, and blue is money alone), the promise under it, "See my numbers →" and a quieter "Book a Meet", a live sample tree of
// Henderson Supply (an invented example), and the close on the one blue band.
const PITCH = 'We build the system that takes your orders and keeps your accounts.';
// the page's text with its escaped apostrophes read back
const plain = (h) => text(h).replace(/&#39;/g, "'");
// Words an owner fresh off a cold call does not know yet: never unexplained above the fold
const JARGON = /\b(seal(ed)?|grade[ds]?|graded|Record|called)\b/;
// The main button, everywhere (scripts/site-blocks.mjs CALL), and the quieter one beside it in the hero
const CALL_TEXT = `${CALL.label} →`;
const BOOK = { label: "Book a Meet", href: "/book" };
// The live sample tree, and the stops under it
const treeFig = (html.match(/<figure class="ht"[\s\S]*?<\/figure>/) || [""])[0];

for (const page of PAGES) {
  test(`${page.file} is current with its data (node scripts/build-pages.mjs)`, () => {
    const before = read(page.file);
    assert.equal(build(before, built, { requireAllFills: page.requireAllFills, name: page.file }), before);
  });
}

test("the home page, section 14.1: the pitch, the promise, two buttons, the tree, the close", async () => {
  const { pitchText } = await import("./pages-v2.mjs");
  const offer = json("data/offer.json");
  assert.match(html, /<section class="vhero hero" id="top"/);
  const order = [...mainOf(html).matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].map(([, id]) => id).filter((id) => id !== "result");
  assert.deepEqual(order, ["top", "works", "morning", "after", "tree", "close"], "the promise, what it reads, the morning they are buying, the steps after yes, the live sample tree, then the button again on the blue");
  // 1a · what it reads (Hagen, 2026-12-11: "put QuickBooks, Shopify, Amazon FBA, and Xero. Trust markers"): the exports
  // the code reads today, named in our type, no logo, and no word that claims a live connection none of them has yet
  const works = html.match(/<section class="home-works" id="works"[\s\S]*?<\/section>/)?.[0] ?? "";
  const names = [...works.matchAll(/<li>(<svg class="hw-mark"[^>]*aria-hidden="true">[\s\S]*?<\/svg>)?([^<]+)<\/li>/g)].map(([, m, n]) => `${n}${m ? " (mark)" : ""}`);
  assert.deepEqual(names, ["QuickBooks (mark)", "Xero", "Shopify (mark)", "Amazon FBA"], "a mark only where Hagen holds the program that lets a member show it");
  assert.match(works, /<p class="hw-k">Reads what you already export from<\/p>/);
  assert.doesNotMatch(works, /<img|connect|integrat|partner|certified|official/i, "nothing it is not");
  const { COLUMN_NAMES } = await import("../lib/importer.js");
  assert.ok(COLUMN_NAMES.who.includes("customer") && read("lib/importer.js").includes("QuickBooks, Xero"), "the importer reads QuickBooks' and Xero's invoice exports");
  for (const f of ["shopify_orders.py", "fba_inventory.py"]) assert.ok(existsSync(new URL(`../engine/src/hubricon_engine/ingest/${f}`, import.meta.url)), `the engine reads ${f}`);
  // 1 · the headline is the pitch in full, in plain ink
  assert.equal((html.match(/<h1 id="headline">([\s\S]*?)<\/h1>/) || [, ""])[1], PITCH);
  assert.equal(plain(PITCH), pitchText());
  assert.match(html, /<title>Hubricon — We build the system that takes your orders and keeps your accounts\.<\/title>/);
  // the founder, 2026-12-07: "become the FDE instead of the CFO": the page builds, it does not claim to find money
  assert.doesNotMatch(text(mainOf(html)), /money you(?:'|&#39;)re losing|finds? the money/i);
  // 3 · the morning they are buying, on the sample, labelled, each account one the sample's own file names
  const morning = section(html, "morning");
  const { homeMorning } = await import("./pages-v2.mjs");
  assert.ok(html.includes(homeMorning().trim()), "built from the sample, not typed");
  assert.match(morning, /<h2 id="morning-h">Your morning, once it&#39;s built\.<\/h2>/);
  assert.match(morning, /Hubris, Hubricon&#39;s software, works like an engineer deployed inside your business\./);
  assert.match(morning, /<li>Acme Foods heard from you before it slipped away\.<\/li>/);
  assert.match(morning, /<li>Cedar Creek Café&#39;s next invoice has this year&#39;s prices\.<\/li>/);
  // three lines since 2026-12-11 (the founder: "it's too much going on"): the orders, the account, the price
  assert.equal((morning.match(/<ol class="hm-day">([\s\S]*?)<\/ol>/)[1].match(/<li>/g) || []).length, 3);
  assert.match(morning, /<span class="label label-box">An invented example<\/span>/, "the sample says what it is");
  // the owner's first screen of the day, the sample's own waiting moves (2026-12-08), inert and labelled
  const { homeToday } = await import("./pages-v2.mjs");
  assert.ok(morning.includes(homeToday()), "the morning's screen is the sample's, not typed");
  assert.match(morning, /<div class="hm-screen" inert>/, "a picture: nothing on it can be pressed");
  assert.doesNotMatch(morning, /<(?:form|h1|h3)\b/, "no form, and the page keeps its one h1");
  // 2 · under it, the promise: the founder's one offer (2026-12-12), its amounts the card's own
  // (data/offer.json, held to the engine and the checkout below)
  const top = section(html, "top");
  const usd = (v) => `$${v.toLocaleString("en-US")}`;
  assert.equal(plain((top.match(/<p class="lede">([\s\S]*?)<\/p>/) || [, ""])[1]),
    `Your first ${usd(offer.monthly_fee_usd)} starts it. After that, you only pay in a month we've made you ${usd(offer.proven_to_charge_usd)}.`);
  assert.doesNotMatch(plain(mainOf(html)), /pay nothing until/i, "the old promise is gone: the first month is charged at signing");
  assert.doesNotMatch(plain(mainOf(html)), /back in full|you get your \$[\d,]+ back|money back|refund/i, "no refund is promised (the founder, 2026-12-12)");
  // 3b · after you say yes (2026-12-08): three steps, the days and dollars data/offer.json's, then the button and the price
  const after = section(html, "after");
  const { homeAfter } = await import("./pages-v2.mjs");
  assert.ok(html.includes(homeAfter().trim()), "built from data/offer.json, not typed");
  assert.equal((after.match(/<li\b/g) || []).length, 3, "three steps");
  assert.ok(plain(after).includes(`After the first ${usd(offer.monthly_fee_usd)}, you only pay in a month we've made you ${usd(offer.proven_to_charge_usd)}.`), "the promise, as the hero says it");
  assert.match(after, /data-fill="charge_line"/, "the price line every close carries");
  // the hero since 2026-12-11 (the founder: "Just name the offer, name what you do, book a demo, something just sweet
  // and simple"): who it is for, the headline, the promise and the two buttons, and not a sentence more; and it is for a
  // maker as much as a distributor ("Serves both people."), so the phone beside it shows the ordering page, and since
  // the same day ("the food, the metals, chemicals in one spot when there's obviously more than that") it holds every
  // trade a sample exists for; Henderson's is drawn first and stands without a script, each an invented example of the
  // page the code draws
  const copy = top.slice(top.indexOf('<div class="home-copy">'), top.indexOf("<figure"));
  assert.match(copy, /^<div class="home-copy">\s*<span class="label">For distributors and makers<\/span>\s*<h1 /);
  assert.equal((copy.match(/<p\b/g) || []).length, 1, "one line under the headline: the promise");
  const { homePhone, PHONE_TRADES, phoneScreen, phoneOrders, phoneSkus } = await import("./pages-v2.mjs");
  const { TRADES } = await import("../lib/trades.js");
  assert.ok(top.includes(homePhone()), "the phone is built from the samples, not typed");
  assert.deepEqual(PHONE_TRADES, ["food", "metals", "chemicals", "castings"]);
  assert.deepEqual([...top.matchAll(/<div class="or( is-on)?" data-trade="([a-z]+)" inert><div class="hp-step"><div class="or-head"><p class="or-biz">([^<]+)</g)].map(([, on, t, b]) => `${t} ${b}${on ? " (on)" : ""}`),
    PHONE_TRADES.map((t, i) => `${t} ${json(TRADES[t].file.slice(1)).business.replace(/&/g, "&amp;")}${i ? "" : " (on)"}`), "each trade's own sample, the first one showing, every one still until the script wakes it");
  // the same evening ("I would rather go by SKUs ... That's a big part of my business") a visitor finds a product they
  // sell, any of every sample's, by its name: no trade to pick, so no cap by the kind of business
  const pick = top.match(/<label class="hp-pick"><span>Find a product you sell<\/span><input type="search" list="hp-skus" [^>]*data-sku-pick><\/label><datalist id="hp-skus">([\s\S]*?)<\/datalist>/)?.[1] ?? "";
  const unesc = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const every = Object.keys(TRADES).flatMap((t) => { const o = json(TRADES[t].file.slice(1)).demo.order; return [...o.usuals, ...(o.suggestion ? [o.suggestion] : [])].map((u) => u.name); });
  assert.ok(every.length >= 150, `every sample's products: ${every.length}`);
  assert.deepEqual([...pick.matchAll(/<option value="([^"]+)"><\/option>/g)].map(([, n]) => unesc(n)).sort(), every.sort(), "every product of every sample, none left out");
  assert.doesNotMatch(top, /data-trade-pick|<optgroup|<span>Your trade</, "no trade to pick");
  // every product has its photo, made once for the samples and kept small; a client's own page draws its pack instead
  for (const k of phoneSkus()) {
    const f = `assets/sku/${k.trade}-${k.item.toLowerCase()}.webp`;
    assert.ok(existsSync(new URL(f, root)), `${k.name}: ${f}`);
    assert.ok(statSync(new URL(f, root)).size < 12000, `${f} stays small`);
  }
  assert.match(phoneScreen("food"), /<span class="or-pic or-photo" aria-hidden="true"><img src="\/assets\/sku\/food-sal04\.webp" alt="" width="64" height="64" loading="lazy"><\/span><span>Salsa, 1 gal, 4 ct<\/span>/);
  assert.equal(read("assets/phone-orders.json"), phoneOrders(), "the samples a visitor's product is drawn from are built, not typed, and current");
  assert.ok(!existsSync(new URL("assets/phone-trades.json", root)), "the old trades file is gone");
  // the phone can be tried: Repeat last order, Confirm order, placed (no order number: none was placed), and the order as
  // it lands on the owner's side beside it, typed and priced
  const food = phoneScreen("food");
  assert.match(food, /class="or-go" data-repeat>Repeat last order</);
  assert.match(food, /<template data-step="review">[\s\S]*data-confirm>Confirm order</);
  assert.match(food, /<template data-step="done">[\s\S]*Order placed\.[\s\S]*Arrives Thursday 3 December\./);
  assert.doesNotMatch(food, /or-number/, "no order number on an order nobody placed");
  assert.match(top, /<div class="hp-in" aria-live="polite"><p class="hp-in-k">In your orders, a moment later<\/p><p class="hp-in-h"><span>Joe&#39;s Diner<\/span><b class="ow-money">\$577\.20<\/b><\/p><p class="hp-in-n">5 lines, typed and priced\.<\/p><\/div>/);
  assert.match(top, /<figcaption><span class="hp-try">Tap Repeat last order to try it\.<\/span><span class="label label-box">An invented example<\/span><\/figcaption><\/figure>/, "the phone says what it is, and how to try it");
  assert.match(read("assets/order.css"), /\.home-phone \.hp-try \{ display: none;[^}]*\}\n\.home-phone\.is-live \.hp-try \{ display: block; \}/, "the cue shows only when the script is there to answer");
  const script = read("assets/site.js");
  assert.match(script, /for \(const fig of document\.querySelectorAll\("\[data-turn\]"\)\)[\s\S]*prefers-reduced-motion: reduce/, "the script turns it, and not for a visitor who asks for less motion");
  assert.match(script, /fig\.addEventListener\("pointerenter", hold\);\s*fig\.addEventListener\("focusin", hold\);/, "and stops turning once a visitor reaches for it");
  assert.match(read("assets/order.css"), /\.home-phone \.or \{[^}]*visibility: hidden;[^}]*\}\n\.home-phone \.or\.is-on \{ opacity: 1; visibility: visible;/, "one page in the window at a time");
  // 4 · the main button to /start, and a quieter "Book a Meet" to the booking page
  assert.match(top, new RegExp(`<a class="btn btn-lg" href="${CALL.href}" data-cta="hero">${CALL.label} <span class="arrow"`));
  assert.match(top, new RegExp(`<a class="btn-ghost" href="${BOOK.href}" data-cta="book">${BOOK.label}</a>`));
  assert.ok(top.indexOf('data-cta="hero"') < top.indexOf('data-cta="book"'), "the main button first");
  assert.ok(existsSync(new URL("book.html", root)), "/book is a page");
  // above the fold the words are an owner's: nothing he must look up
  assert.doesNotMatch(text(top), JARGON, `no unexplained word above the fold: "${(text(top).match(JARGON) || [])[0]}"`);
  // 5 · the close: the headline, the main button and the price line on the one blue band
  const close = section(html, "close");
  assert.equal(plain((close.match(/<h2>([\s\S]*?)<\/h2>/) || [, ""])[1]), pitchText());
  // what the page must never say, because each would be untrue for us today
  const seen = text(mainOf(html).replace(/<script[\s\S]*?<\/script>/g, " "));
  assert.doesNotMatch(seen, /countdown|days left|hrs left|hours left|spots left|ends soon|black friday|act now/i, "no countdown, no invented urgency");
  // an image only where it is a product on the hero's phone (the founder, 2026-12-11: "Just use Higgsfield and generate
  // something that makes sense for each one"), an invented example's goods, never a logo
  assert.doesNotMatch(mainOf(html), /<blockquote|frame-said|data-wall|<img\b(?! src="\/assets\/sku\/[a-z]+-[a-z0-9]+\.webp" alt="" width="64" height="64" loading="lazy">)/, "no testimonial, no wall, no logos");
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
  for (const id of ["steps", "record", "who", "faq"]) assert.ok(section(how, id), `/how-it-works has #${id}`);
  assert.match(how, /"@type": "FAQPage"/, "the questions carry their structured data where they are");
  for (const id of ["customers", "slipping", "demand", "method", "problem", "staircase", "case-study"]) assert.ok(section(cs, id), `/case-study has #${id}`);
});

test("the live sample tree: Henderson Supply's own made-up files on a fixed day, labelled, whole before it moves, and its stops true to the drawing", async () => {
  const { homeTour, TREE } = await import("./pages-v2.mjs");
  const { drawTapestry, treeList, focusOn, CLOSE_ZOOM } = await import("../lib/tree.js");
  const demo = json("assets/demo-henderson.json"), t = demo.tree;
  // no number typed: the drawing is lib/tree.js on the tree scripts/demo-view.mjs made from the made-up files
  // (scripts/demo-view.test or the Forest's own test holds assets/demo-henderson.json fresh)
  assert.ok(treeFig.includes(drawTapestry(t, { level: "far", ...TREE })), "the whole tree, finished, in the HTML");
  assert.ok(treeFig.includes(treeList(t)), "and the same accounts as a list, for a screen reader");
  assert.equal(t.label, "An invented example");
  assert.match(treeFig, /<span class="label label-box">An invented example<\/span>/, "the example says what it is, on the frame itself");
  assert.equal(t.business, "Henderson Supply");
  assert.equal(t.asOf, "2026-11-30", "a fixed day: the page does not change by itself");
  // the stops: the whole tree, a slipping branch, a stitched-back one, a grey root (section 14.1)
  const stops = [...treeFig.matchAll(/<button type="button" class="ht-stop" data-stop="([^"]*)" aria-pressed="(true|false)"><span class="mono-n" aria-hidden="true">\d+<\/span>([^<]+)<\/button><p>([^<]+)<\/p>/g)]
    .map(([, stop, pressed, k, line]) => ({ stop, pressed, k, line: line.replace(/&#39;/g, "'") }));
  const tour = homeTour(demo);
  assert.deepEqual(stops.map(({ stop, k, line }) => ({ stop, k, line })), tour.map(({ stop, k, line }) => ({ stop, k, line })));
  assert.deepEqual(stops.map((x) => x.pressed), ["true", "false", "false", "false"], "the whole tree is where it starts");
  assert.deepEqual(stops.map((x) => x.k), ["The whole tree", "Slipping", "Won back", "Still paid for"]);
  const acc = (name) => t.accounts.find((a) => a.name === name);
  assert.equal(acc("Acme Foods").state, "slipping");
  assert.equal(acc("Marigold Café").state, "won_back");
  assert.equal(t.grey[0].key, "tool:Fresho");
  assert.equal(stops[1].line, "Acme Foods orders every 9 days. Its last order came 18 days ago.");
  assert.equal(stops[2].line, "Marigold Café stopped for ten weeks, and has ordered again since October 12. Its branch is marked in blue.");
  assert.equal(stops[3].line, "Fresho, the app its buyers order through, costs $499 a month. The ordering page Hubricon builds does the same job, so it is drawn in grey.");
  // each stop's camera finds its thing, inside the frame, on a desktop and a phone
  for (const size of [TREE, { width: 390, height: 560, phone: true }]) {
    for (const s of tour.slice(1)) {
      const v = focusOn(t, s.stop, size);
      assert.ok(v && v.zoom === CLOSE_ZOOM && v.x >= 0 && v.y >= 0 && v.x + size.width / v.zoom <= size.width + 1 && v.y + size.height / v.zoom <= size.height + 1, `${s.stop}: ${JSON.stringify(v)}`);
    }
  }
  assert.equal(focusOn(t, "Nobody Here", TREE), null);
  // the script moves the camera only: it reads the same tree, sends nothing, and cuts when asked for less motion
  const js = read("assets/home-tree.js");
  assert.match(html, /<script type="module" src="\/assets\/home-tree\.js"><\/script>/);
  assert.match(js, /import \{ CLOSE_ZOOM, drawTapestry, focusOn \} from "\/lib\/tree\.js";/);
  assert.deepEqual([...js.matchAll(/fetch\(([^)]*)\)/g)].map(([, a]) => a), ['"/assets/demo-henderson.json"']);
  // asked for less motion (lib/motion.js calmNow), the camera cuts and the pulse up the trunk never travels: the
  // glide is the owner app's own (lib/motion.js, whose calm path lib/motion.test.mjs holds), not a copy of it
  assert.match(js, /import \{ boxOf, breathe, calmNow, glide \} from "\/lib\/motion\.js";/);
  assert.match(js, /const calm = calmNow\(\);\s*breathe\(fig, \{ calm \}\);/);
  assert.match(js, /glide\(box\.querySelector\("svg"\), boxOf\(v, size\), \{ calm \}\);/);
  assert.doesNotMatch(js, /requestAnimationFrame\(step\)|MS = \d/, "no glide of its own");
  assert.match(read("lib/motion.js"), /\(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(treeFig, /\shidden[\s>]|\barmed\b/, "nothing in the figure waits for a script");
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
  assert.equal(offer.charge_line, "$1,000 today starts it. After that, $1,000 only for a month that's made you $1,000. Cancel online.",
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
  // the close is on the page's one blue band, the price under the button
  assert.match(close, /^<section class="fullbleed fb-close" id="close" data-dock-hide>/);
  assert.equal((html.match(/<section class="fullbleed/g) || []).length, 1, "one blue band");
});

test("one main action on the home page and in the bar: \"See my numbers →\" to /start, and in the hero a quieter \"Book a Meet\"", () => {
  // The main button in the bar, the hero, under the steps after yes and under the sample tree (2026-12-08: what it
  // draws is what the button shows),
  // the close and the dock; since section 14.1 (2 Dec 2026) the hero also carries a quieter "Book a Meet", to the
  // booking page on Hubricon's own site (never a third-party calendar).
  const ctas = [...html.matchAll(/<a\b[^>]*data-cta="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.deepEqual(ctas.map(([, w]) => w), ["nav", "hero", "book", "after", "tree", "close", "dock"]);
  const book = ctas.find(([, w]) => w === "book");
  assert.match(book[0], new RegExp(`^<a class="btn-ghost" href="${BOOK.href}"`), "quieter: the ghost, not the solid button");
  assert.equal(text(book[2]), BOOK.label);
  for (const [tag, , inner] of ctas.filter(([, w]) => w !== "book")) {
    assert.match(tag, new RegExp(`href="${CALL.href}"`));
    assert.equal(inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), CALL_TEXT);
  }
  for (const [tag] of html.matchAll(/<a\b[^>]*class="btn[\s"][^>]*>/g)) assert.match(tag, new RegExp(`href="${CALL.href}"`), "only the call is a button");
  for (const x of [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, h]) => h).filter((h) => h !== CALL.href && h !== BOOK.href)) {
    if (x.startsWith("#")) { assert.ok(html.includes(`id="${x.slice(1)}"`), `${x}: an anchor to a band on this page`); continue; }
    assert.match(x, /^\/(#[a-z-]+|start\?(platform=(shopify|amazon)|kind=(trades|owner|store))|app|learn(\/[a-z-]+(#[a-z-]+)?|\/files\/[a-z-]+\.xlsx)?|honesty|your-data|verify|manifesto|case-study(#[a-z-]+)?|how-it-works(#[a-z-]+)?|offer(#[a-z-]+)?|privacy(#[a-z-]+)?|terms(#[a-z-]+)?)?$/, `${x}: every other link is the site's own page, a section of one, a free course, or where an owner starts`);
  }
  // the blue band holds the one button again and nothing else that links: no routing cards since 2026-11-30
  const band = section(html, "close");
  assert.deepEqual([...band.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, h]) => h), [CALL.href], "the band's one link is the button");
  assert.doesNotMatch(band, /class="bcard/);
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
test("one action on the pages behind the tabs: the same button, to /start", { todo: pendingApply.length ? `waiting on the companion branch for ${pendingApply.join(", ")}` : false }, () => {
  const SOURCES = /^https:\/\/(archive\.ics\.uci\.edu\/dataset\/502\/online\+retail\+ii|doi\.org\/10\.24432\/C5CG6D)$/;   // the store study's data, cited
  for (const file of Object.values(TAB_PAGES)) {
    const h = read(file);
    const ctas = [...h.matchAll(/<a\b[^>]*data-cta="[^"]+"[^>]*>([\s\S]*?)<\/a>/g)];
    assert.ok(ctas.length >= 2, `${file}: the button repeats`);
    for (const [tag, inner] of ctas) {
      // the quieter way forward the home page has (section 14.1), a link and never a button: "Book a Meet", to
      // Hubricon's own booking page (docs/build/SPEC.md section 0.8, note of 2026-12-09)
      if (/data-cta="book"/.test(tag)) {
        assert.match(tag, /^<a class="btn-ghost" href="\/book" data-cta="book">/, `${file}: Book a Meet is the quiet link`);
        assert.equal(inner.trim(), "Book a Meet", file);
        continue;
      }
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
  // the live sample tree is drawn whole in the HTML; the script only moves the camera
  assert.match(treeFig, /<div class="ht-svg" data-ht-svg aria-live="polite"><svg /, "the tree is there before any script runs");
  assert.doesNotMatch(html, /data-play="load"/, "nothing is held at its start from the first paint");
});

test("the case studies say what they are on their own screens", () => {
  assert.match(treeFig, /<span class="label label-box">An invented example<\/span>/, "the home page's example says what it is, on the frame itself");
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
  // since 2026-12-09 the stack is what Hubris builds, by the demo's own titles (lib/demo.js BUILT), each in one line
  const { OFFER_STACK } = await import("./pages-v2.mjs");
  const { BUILT } = await import("../lib/demo.js");
  const stack = (read("offer.html").match(/<!-- build:offer-stack -->([\s\S]*?)<!-- \/build:offer-stack -->/) || [, ""])[1];
  assert.deepEqual([...stack.matchAll(/<b>([^<]+)<\/b><span>([^<]+)<\/span>/g)].map(([, t, l]) => [t, l]), BUILT.map((x) => [x.title, OFFER_STACK[x.key].line]));
  assert.doesNotMatch(stack, /class="flag|Status|\$\d/, "no status and no figure: everything listed is what it builds");
});

test("/how-it-works tells a distributor's story: invoices in, an ordering system out, Henderson's moves written down and labelled, and only the grades its moves carry", async () => {
  // Rebuilt on 2026-12-09 for a wholesale distributor (SPEC 0.6 to 0.8); the referee's page is archive/how-it-works-2026-12-09.html.
  const { HOW, GRADES } = await import("./pages-v2.mjs");
  const how = read("how-it-works.html"), o = json("data/offer.json"), demo = json("assets/demo-henderson.json");
  const usd = (x) => `$${x.toLocaleString("en-US")}`;
  const hero = section(how, "top");
  assert.ok(hero.includes(`<h1 id="hw-h">${HOW.head} <span class="then">${HOW.then}</span></h1>`), "the outcome is the headline");
  assert.ok(hero.includes(`Your first ${usd(o.monthly_fee_usd)} starts it. After that, you only pay in a month we&#39;ve made you ${usd(o.proven_to_charge_usd)}.`), "the promise, data/offer.json's");
  assert.match(hero, /href="\/start"[^>]*data-cta="how-hero"/);
  assert.match(hero, /href="\/book"/, "the quieter way forward is Hubricon's own booking page");
  assert.match(hero, /<figure class="dm-phone home-phone" data-turn>[\s\S]*<span class="label label-box">An invented example<\/span>/, "the ordering page on a phone, labelled");
  // the Record: Henderson's own moves, as Today shows them, labelled, and none says what it made
  const rec = section(how, "record");
  const moves = [...rec.matchAll(/<p class="hr-move">([^<]+)<\/p><p class="hr-exp">Hubris expects <b class="money">([^<]+)<\/b>/g)].map(([, m, r]) => [m, r]);
  assert.ok(moves.length >= 3, "three moves or more");
  const said = (s) => s.replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  for (const [m, r] of moves) assert.ok(demo.calls.coming.some((c) => c.move === said(m) && c.range === said(r)), `${m}: Henderson's own move and range`);
  // the grades shown are the ones Hubris's finds are sealed with, by the Scorecard's names
  const used = new Set(["lib/attack.js", "lib/defense.js", "lib/firstrun.js"].flatMap((f) => [...read(f).matchAll(/\bgrade: "([a-z_]+)"/g)].map(([, g]) => g)));
  assert.deepEqual(GRADES.map((g) => g.key).sort(), [...used].sort(), "the page names every grade a distributor's move carries, and no other");
  const grades = section(how, "grades");
  for (const g of GRADES) assert.ok(grades.includes(`<span>${g.k}</span>`), g.k);
  // the referee's page is gone from here: no layer stack, no A/C shop, no terminal, no sealed or graded jargon
  assert.doesNotMatch(how, /class="iso"|class="terminal|verify-record|Tune-up|A\/C|Shopify|Amazon|See which one|Called before|\bsealed\b|\bgraded\b|\bjobs?\b/i);
  // every figure in the questions is data/offer.json's
  const faq = section(how, "faq");
  assert.ok(faq.includes(`${usd(o.monthly_fee_usd)} when you sign`) && faq.includes(`proven ${usd(o.proven_to_charge_usd)} on your own numbers`));
  assert.match(faq, /href="\/your-data"/, "where data access is asked, it links where it is written");
  assert.doesNotMatch(how, /\(\d{3}\)|\d{3}[-.]\d{3}[-.]\d{4}/, "no phone number");
});

test("/offer, the offer as it stands: under 180 words of its own, the five things beside the price, the month-by-month price on the blue", async () => {
  // The founder, 2026-11-30: "There's still so many words that people don't want to read." Counted the way the home
  // page's are (homeWords: <main> on load, less what is drawn for the eye alone). Rebuilt on 2026-12-09 for the offer
  // of SPEC 0.6 and 0.7: the outcome and the price beside the five things built, what the button does under it, the
  // money back on the one blue band (its first stop says your part), three trust tiles that each answer in one line,
  // and the close.
  const offer = read("offer.html");
  const words = homeWords(offer);
  assert.ok(words <= 180, `/offer's own words: ${words}, capped at 180`);
  assert.doesNotMatch(offer, /<p class="lede">/, "no lede: each band is its headline and its piece");
  assert.ok(!section(offer, "grades"), "the kinds of grade live on /how-it-works");
  assert.ok(section(read("how-it-works.html"), "grades") || read("how-it-works.html").includes("<!-- build:how-grades -->"), "and /how-it-works has them");
  // the hero: the outcome, the price and the promise, every figure data/offer.json's, and the two ways forward
  const o = json("data/offer.json"), usd = (x) => `$${x.toLocaleString("en-US")}`;
  const hero = section(offer, "offer");
  assert.match(hero, new RegExp(`<h1 id="offer-h">Orders taken\\. Accounts kept\\. <span class="then">\\${usd(o.monthly_fee_usd)} a month\\.</span></h1>`));
  assert.ok(hero.includes(`<p class="offer-promise">Your first ${usd(o.monthly_fee_usd)} starts it. After that, you only pay in a month we&#39;ve made you ${usd(o.proven_to_charge_usd)}.</p>`));
  assert.match(hero, /href="\/start" data-cta="offer">See my numbers [\s\S]*href="\/book" data-cta="book">Book a Meet</);
  // and nothing under the buttons since 2026-12-11 (the founder: "name the offer, name what you do, book a demo"); what
  // the main button does is /start's to say
  assert.equal((hero.slice(0, hero.indexOf("<figure")).match(/<p\b/g) || []).length, 1, "one line under the headline: the promise");
  assert.match(read("start.html"), /in this browser|in your browser/i, "/start says where the file is read");
  // after today, as the terms say it (SPEC 0.10): today, each month's moves, and a month's two outcomes
  const back = section(offer, "back");
  assert.match(back, /^<section class="fullbleed" id="back">/, "the page's one blue band");
  assert.equal((offer.match(/class="fullbleed/g) || []).length, 1, "one blue band");
  assert.deepEqual([...back.matchAll(/<span class="mono">([^<]+)<\/span><b>([^<]+)<\/b>/g)].map(([, k, t]) => `${k}: ${t}`), [
    `Today: You pay ${usd(o.monthly_fee_usd)} and send your invoices.`,
    "Each month after: Notes and new prices go out, each checked on your invoices.",
    `Made you ${usd(o.proven_to_charge_usd)}: ${usd(o.monthly_fee_usd)} for that month.`,
    `Short of ${usd(o.proven_to_charge_usd)}: You don&#39;t pay for it.`,
  ]);
  assert.match(back, new RegExp(`<h2>After today, you only pay in a month we&#39;ve made you \\${usd(o.proven_to_charge_usd)}\\.</h2>`));
  assert.doesNotMatch(offer, /back in full|comes back|money back|refund/i, "no refund is promised (the founder, 2026-12-12)");
  // your part is the band's first stop since 2026-12-09 (the connector the stack's fifth line), so no band of steps
  assert.ok(!section(offer, "part"), "your part is said in the band's first stop");
  // the hero's picture is the ordering page Hubris builds, the home page's phone on Henderson's sample, labelled; its
  // drawn screen is left out of the count above, its label is not
  const { homePhone } = await import("./pages-v2.mjs");
  assert.ok(hero.includes(homePhone()), "the ordering page, as the home page draws it");
  assert.match(hero, /<span class="label label-box">An invented example<\/span><\/figcaption><\/figure>/);
  assert.match(hero, /<div class="or is-on" data-trade="food" inert>/, "without the script a picture: nothing on it answers a click");
  assert.doesNotMatch(hero, /<div class="or(?: is-on)?" data-trade="[a-z]+">/, "nor on any of the trades it turns through");
  // the close: the promise under its button, then the three places it is written down, each a link
  const close = section(offer, "close");
  assert.ok(close.includes(`<p class="cta-note">Your first ${usd(o.monthly_fee_usd)} starts it. After that, you only pay in a month we&#39;ve made you ${usd(o.proven_to_charge_usd)}.</p>`), "the promise beside the button");
  assert.deepEqual([...close.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(([, h, t]) => `${t} ${h}`), ["The terms /terms#card-plan", "Your data /your-data", "Check our work /verify"]);
  assert.ok(!section(offer, "trust"), "no band of tiles: the three places are under the close's promise");
});

test("/offer states the price and the promise as data/offer.json says them, and nothing more; /apply redirects to /start", () => {
  // Since 2026-12-12 (SPEC 0.10) the first $1,000 is charged at signing and starts it, and a month after it is paid
  // only once Hubris has made the client $1,000 in it. The page says that, from data/offer.json, and no older promise:
  // no money back, no guarantee layers, no free month, no start without a card.
  const offer = read("offer.html");
  assert.match(text(section(offer, "offer")), /\$1,000 a month/, "/offer states the price");
  assert.match(section(offer, "close"), /<p class="cta-note">Your first \$[\d,]+ starts it\. After that, you only pay in a month we&#39;ve made you \$[\d,]+\.<\/p>/, "the close says the promise beside its button");
  assert.match(read("terms.html"), /cancel/i, "and the terms say how to leave");
  assert.doesNotMatch(offer, /<div class="layer"|proven or void|first month is free|free month|no card/i, "/offer promises nothing the terms don't say");
  assert.match(section(offer, "close"), /<p class="cc-links"><a href="\/terms#card-plan">The terms<\/a>/, "/offer says where every promise is written down");
  const redirect = json("vercel.json").redirects.find((r) => r.source === "/apply");
  assert.deepEqual(redirect, { source: "/apply", destination: "/start", permanent: true }, "/apply is retired and redirects to /start");
});
