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
// The home page's own words, capped, the reel's still screen included. The founder, 2026-11-28: "Not
// eye-catching, too many words" (the cap was 219); and 2026-11-30: "There's still so many words that
// people don't want to read, and it's kind of confusing to see what exactly Hubricon does. I want it to
// be painfully obvious." The product designer's brief that day set 120. Raising it is a decision about
// the page, not a fix for a test.
const HOME_WORDS_MAX = 120;
// The card-saved band (the founder, 2026-11-30: "yes follow the recommendation") is capped on its own, so
// the 120 still holds the rest of the page: the cap rises by exactly this band's words and no more.
const SAVED_WORDS_MAX = 77, SAVED_HEAD_MAX = 8, SAVED_LINE_MAX = 12;
const savedBandOf = (h) => (h.match(/<!-- build:home-saved -->([\s\S]*?)<!-- \/build:home-saved -->/) || [, ""])[1];
// The hero's own lines, capped the same day: a headline a contractor reads in one look, one plain line under it
const HEADLINE_WORDS_MAX = 8, SUB_WORDS_MAX = 13;
// Words a contractor fresh off a cold call does not know yet: never unexplained above the fold
const JARGON = /\b(seal(ed)?|grade[ds]?|graded|Record|called)\b/;
// The one button, everywhere since 2026-11-28 (scripts/site-blocks.mjs CALL): no call, no calendar.
const CALL_TEXT = `${CALL.label} →`;
// The hero's picture since 2026-11-30: the referee's sequence, on an invented A/C shop's Record
const reel = (html.match(/<figure class="reel"[\s\S]*?<\/figure>/) || [""])[0];
const onScreen = (r) => (r.match(/<section class="reel-screen [^"]*is-on"[\s\S]*?<\/section>/) || [""])[0];

for (const page of PAGES) {
  test(`${page.file} is current with its data (node scripts/build-pages.mjs)`, () => {
    const before = read(page.file);
    assert.equal(build(before, built, { requireAllFills: page.requireAllFills, name: page.file }), before);
  });
}

test("the home page, v4: painfully obvious, two bands, its own words capped, nothing it cannot back", () => {
  // The founder, 2026-11-30: "the visuals are not quite what they are on Hyros yet. It looks a lot better,
  // but it needs one more run through. There's still so many words that people don't want to read, and it's
  // kind of confusing to see what exactly Hubricon does. I want it to be painfully obvious." (BRAND.md, v4.)
  // The promise (headline, one line, the reel, the button), then the close on the one blue band.
  assert.match(html, /<section class="vhero hero" id="top"/, "1 · the promise, with the referee at work in it");
  const order = [...mainOf(html).matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].map(([, id]) => id).filter((id) => id !== "result" && !id.startsWith("reel"));
  assert.deepEqual(order, ["top", "saved", "close"], "the promise, the card-saved screen, then the button again on the blue");
  const band = savedBandOf(html), bandWords = homeWords(`<main>${band}</main>`);
  const words = homeWords(html.replace(band, ""));
  assert.ok(words <= HOME_WORDS_MAX, `the home page's own words, the card-saved band aside: ${words}, capped at ${HOME_WORDS_MAX}`);
  assert.ok(bandWords > 0 && bandWords <= SAVED_WORDS_MAX, `the card-saved band's own words: ${bandWords}, capped at ${SAVED_WORDS_MAX}`);
  assert.ok(homeWords(html) <= HOME_WORDS_MAX + SAVED_WORDS_MAX, "and the whole page under both");
  // the headline says what Hubricon does in one look, its money word in the blue; the line under it says how
  const h1 = (html.match(/<h1 id="headline">([\s\S]*?)<\/h1>/) || [, ""])[1];
  assert.equal(h1, 'See the <span class="money">dollars</span> before you raise a price.', "the headline, its money word in the blue");
  assert.ok(text(h1).split(" ").length <= HEADLINE_WORDS_MAX, `the headline: ${text(h1).split(" ").length} words, capped at ${HEADLINE_WORDS_MAX}`);
  // the whole hero band: from its own tag to the next band (its reel's screens are sections of their own)
  const top = html.slice(html.indexOf('<section class="vhero hero" id="top"'), html.indexOf('<section class="section" id="result"'));
  const sub = text((top.match(/<p class="lede">([\s\S]*?)<\/p>/) || [, ""])[1]);
  assert.ok(sub && sub.split(" ").length <= SUB_WORDS_MAX, `the line under it: ${sub.split(" ").length} words, capped at ${SUB_WORDS_MAX}`);
  // nothing between the visitor and the point: no eyebrow, no side link, no strip, no counters, no giant words, no routing cards
  assert.doesNotMatch(top, /<span class="label">|class="vhero-note"/, "no eyebrow and no second link in the hero");
  assert.doesNotMatch(mainOf(html), /class="(chips|counters|giants|bcard)\b/, "the files, the counters, the giant words and the routing cards are off the home page");
  // above the fold the words are a contractor's: what he reads before he scrolls carries no word he must look up
  const fold = text(top.replace(/<section class="reel-screen[^"]*"[^>]*aria-hidden="true" inert>[\s\S]*?<\/section>/g, " ").replace(/<[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/[a-z]+>/g, " "));
  assert.doesNotMatch(fold, JARGON, `no unexplained word above the fold: "${(fold.match(JARGON) || [])[0]}"`);
  // on a phone the reel sits between the line and the button: in the HTML the words, the reel, then the button
  assert.ok(top.indexOf('class="lede"') < top.indexOf('<figure class="reel"') && top.indexOf('<figure class="reel"') < top.indexOf('data-cta="hero"'), "the words, the reel, the button, in that order");
  assert.ok(reel, "the hero's picture is the product at work: an invented shop's figures");
  // every address in the frame is a page the site serves
  for (const [, u] of reel.matchAll(/data-url="hubricon\.com\/([a-z-]*)[^"]*"/g)) assert.ok(existsSync(new URL(`${u || "index"}.html`, root)), `hubricon.com/${u} is a page`);
  assert.match(reel, /<span class="label label-box">An invented example<\/span>/, "the example says what it is, on the frame itself");
  assert.doesNotMatch(html, /<figure class="exhibit"/, "no exhibit on the home page: the proof's figures are on /case-study");
  assert.doesNotMatch(html, /<svg class="chart /, "no chart: the sequence is the hero's picture");
  // what the Hyros pattern has and we must not, because each would be untrue for us today
  const seen = text(mainOf(html).replace(/<script[\s\S]*?<\/script>/g, " "));
  assert.doesNotMatch(seen, /countdown|days left|hrs left|hours left|spots left|ends soon|black friday|act now/i, "no countdown, no invented urgency");
  assert.doesNotMatch(mainOf(html), /<blockquote|frame-said|data-wall|<img\b/, "no testimonial, no wall, no logos");
  assert.doesNotMatch(seen, /trusted by|\bclients? (include|like)|\d[\d,]*\+? (brands|clients|customers|shops|owners) (use|trust)|tracking \$|\+ ?[\d,]+ more (brands|clients|shops)/i, "no client count, no logo strip, no tracked-dollars counter");
  assert.doesNotMatch(seen, /guarantee|or you don't pay|money back|risk[- ]free|refund/i, "no guarantee: the founder said no, for now (REFEREE.md)");
  // "proven" appears only as the charge term ("once $1,000 is proven": when the card is charged), never as a result
  assert.doesNotMatch(seen.replace(/once \$1,000 is proven/g, ""), /\bproven\b|nobody (else )?grades|paid on proof/i, "a grade says what it rests on; nothing claims more (referee-copy.md, kept off every page)");
  // every move is the owner's: nothing on the page goes live on its own
  assert.doesNotMatch(html, /goes live|went live/i, "every move is sized before the owner makes it");
  assert.doesNotMatch(html, /<form\b/, "no form on the home page: the button is the only thing it asks for");
  assert.doesNotMatch(html, /calendly|\/apply\b|Book your call/i, "no call to book and no calendar, anywhere on it");
  // the pages behind the tabs keep the sections the short first page moved there
  const how = read("how-it-works.html"), cs = read("case-study.html");
  for (const id of ["steps", "record", "who", "faq"]) assert.ok(section(how, id), `/how-it-works has #${id}`);
  assert.match(how, /"@type": "FAQPage"/, "the questions carry their structured data where they are");
  for (const id of ["customers", "slipping", "demand", "method", "problem", "staircase", "case-study"]) assert.ok(section(cs, id), `/case-study has #${id}`);
});

test("the hero sequence is the invented shop's own arithmetic, three screens, one line a row: every miss marked and kept", () => {
  const ex = json("data/referee-example.json"), pm = ex.price_move, b = ex.bank;
  const usd = (v) => `$${v.toLocaleString("en-US")}`;
  const range = ([lo, hi]) => (lo === hi ? `+${usd(lo)}` : `+${usd(lo)}–${hi.toLocaleString("en-US")}`);
  assert.equal(ex.label, "An invented example");
  // three screens: BEFORE (a raise sized), AFTER (what each move made beside what we said), FOUND (the bill that crept up)
  const screens = [...reel.matchAll(/<section class="reel-screen rs-k-([a-z]+)[^"]*"[^>]*aria-label="([^"]+)"[\s\S]*?<\/section>/g)];
  assert.deepEqual(screens.map(([, k, step]) => `${k}:${step}`), ["ledger:Before", "table:After", "chain:Found"]);
  assert.doesNotMatch(reel, /<small>/, "no sub-labels: every row one line on a phone");
  // the still frame a visitor reads without scripts, or after asking for less motion, is BEFORE
  const before = onScreen(reel);
  assert.ok(before.includes('aria-label="Before"'), "the still frame is the first screen");
  assert.ok(before.includes(`<p class="rs-figt">${pm.job} · ${usd(pm.from)} → ${usd(pm.to)}</p>`), "the raise, from the data");
  assert.ok(before.includes(`<p class="rs-big money" data-v-count data-from="0">${range(pm.range)}</p><p class="rs-bigk">a month</p>`), "the range, giant, in the blue");
  // the price move adds up: its top is its count times its raise, its bottom that less the jobs it assumes lost, at the new price
  const most = pm.per_month * (pm.to - pm.from), lost = pm.assumed_lost * pm.to;
  assert.equal(most, pm.range[1]);
  assert.equal(most - lost, pm.range[0]);
  assert.match(before, new RegExp(`${pm.per_month} jobs × \\${usd(pm.to - pm.from)}</td><td class="money">\\+\\${usd(most)}</td>`));
  assert.match(before, new RegExp(`${pm.assumed_lost} fewer booked × \\${usd(pm.to)}</td><td class="money">−\\${usd(lost)}</td>`));
  assert.match(before, /<p class="reel-cap">Sized in dollars, <b>in writing before a price changes\.<\/b><\/p>/);
  // AFTER: one row a move, what we said beside what it made, both in the blue, a mark on each, the miss kept
  const after = screens[1][0];
  const rows = [...after.matchAll(/<tr data-step[^>]*><td>([^<]+)<\/td><td class="money">([^<]+)<\/td><td class="rs-ours money">\+\$([\d,]+)<\/td><td><span class="verdict (hit|miss)"/g)]
    .map(([, what, said, made, mark]) => ({ what, said, made: Number(made.replace(/,/g, "")), mark }));
  assert.deepEqual(rows.map((r) => r.what), ex.calls.map((x) => x.short), "the data's moves, by their short names, in its order");
  for (const [i, x] of ex.calls.entries()) {
    assert.equal(rows[i].said, range(x.range));
    assert.equal(rows[i].made, x.graded);
    assert.equal(rows[i].mark, x.graded >= x.range[0] && x.graded <= x.range[1] ? "hit" : "miss", `${x.call}: marked by its own range`);
  }
  assert.ok(rows.some((r) => r.mark === "miss"), "a miss is shown, never hidden");
  assert.match(after, /<th scope="col">We said<\/th><th scope="col" class="rs-ours">It made<\/th>/);
  assert.match(after, /<p class="reel-cap">Checked on your own numbers\. <b>The miss stays\.<\/b><\/p>/);
  // FOUND: the bank file, the bill that crept up, what it costs a month
  const found = screens[2][0], up = b.crept.to - b.crept.from;
  assert.ok(found.includes(`<b>${b.file}</b>`) && found.includes(`<b>${b.crept.vendor}</b><span>${usd(b.crept.from)} → ${usd(b.crept.to)}</span>`), "the file and the bill, from the data");
  assert.ok(found.includes(`<p class="rs-big money" data-v-count data-from="0">+${usd(up)}</p>`));
  assert.ok(found.includes(`<p class="reel-cap">From its bank file: <b class="money">one bill crept up ${usd(up)}.</b></p>`), "a point that names money is set in the money chip");
});

test("the card-saved band is /start's own screen, run at build time on the made-up file: nothing typed, nothing that moves by itself", async () => {
  // The founder, 2026-11-30: "yes follow the recommendation". Between the promise and the close, a still of
  // what /start shows the second a card is saved, built by lib/start.js from the made-up A/C shop's bank file
  // on a fixed day, so the stale-page test above fails the page the moment the code or the file changes.
  const { SAVED_EXAMPLE } = await import("./pages-v2.mjs");
  const start = await import("../lib/start.js");
  const ex = SAVED_EXAMPLE, name = ex.file.split("/").pop();
  assert.match(name, /^MADE-UP-/, "the file is the made-up one the tests read, never a client's");
  const bank = start.bankModel({ name, parsed: start.readExport(name, read(ex.file)).parsed });
  const at = Date.parse(ex.savedAt);
  assert.equal(new Date(at).toISOString(), "2026-11-30T15:00:00.000Z", "a fixed day: the page does not change by itself");
  const w = start.paidModel({ bank, today: new Date(at) });
  const band = savedBandOf(html);
  // every figure and line on it is the model's, in the screen's own pieces
  assert.ok(band.includes(`<span>${w.flag}</span>`), "the flag");
  assert.ok(band.includes(`<span class="money" data-v-count data-from="0">${w.year.figure}</span></p>\n          <p class="pw-unit">${w.year.unit}</p>`), "the yearly figure, giant, in the blue");
  assert.ok(band.includes(`<p class="pw-call-what">${w.first.what}</p>`) && band.includes(`<span class="money">${w.first.worth}</span>`) && band.includes(`<p class="pw-call-move">${w.first.move}</p>`), "the first call");
  // the rail's four steps, /start's own words; no deadline and no date that goes stale
  assert.deepEqual([...band.matchAll(/<li[^>]*><span class="n">[^<]+<\/span><span><b>([^<]+)<\/b>/g)].map(([, k]) => k),
    w.rail.map((r) => r.k), "the rail's four steps");
  assert.doesNotMatch(band, /First sealed call (by|within) /, "no deadline on the home page: the card waits for $1,000 proven");
  // what it is, on the frame; never the reader's own figure
  assert.match(band, /<span class="wbar-url">hubricon\.com\/start · card saved<\/span>/);
  assert.match(band, /<span class="label label-box">An invented example · a made-up A\/C shop&#39;s bank file<\/span>/);
  // (the rail's step titles are /start's own process words; the figures, the flag and the call never say "your")
  const figures = band.slice(band.indexOf('<p class="pw-flag">'), band.indexOf('<ol class="pw-rail">'));
  assert.ok(figures.length > 200);
  assert.doesNotMatch(text(figures), /\byour\b/i, "the mock's figures are a made-up shop's: none of them says \"your\"");
  // its head: a headline of at most 8 words and one line of at most 12
  const head = text((band.match(/<h2 id="saved-h">([\s\S]*?)<\/h2>/) || [, ""])[1]), line = text((band.match(/<p class="lede">([\s\S]*?)<\/p>/) || [, ""])[1]);
  assert.ok(head && head.split(" ").length <= SAVED_HEAD_MAX, `the band's headline: ${head.split(" ").length} words`);
  assert.ok(line && line.split(" ").length <= SAVED_LINE_MAX, `the line under it: ${line.split(" ").length} words`);
  // finished in the HTML; the tick pops and the year counts only in a state the script sets
  assert.match(band, /<div class="pw pw-mock" data-v-play>/);
  assert.doesNotMatch(band, /\bis-live\b|\barmed\b|\shidden[\s>]/, "nothing in the markup waits for a script");
  const css = read("assets/hubricon.css");
  assert.match(css, /\.v-motion \.armed\.pw \.pw-tick \{ transform: scale\(0\); \}/);
  assert.match(css, /\.v-motion \.v-play\.pw \.pw-tick \{ animation: pw-pop/);
  // on a desktop the year and the call sit side by side, as on /start; one column on a phone
  assert.match(css, /@media \(min-width: 900px\) \{\s*\.pw \{ grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);/);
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
  assert.match(reel, new RegExp(`${pm.assumed_lost} fewer booked × \\$${pm.to}</td><td class="money">−\\$${pm.assumed_lost * pm.to}</td>`));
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
  const how = read("how-it-works.html");
  assert.ok(how.includes(`data-copy="node verify-record.mjs ${RECORD_FILE}"`));
  const checker = read("scripts/verify-record.mjs");
  assert.ok(checker.includes(`"${CHECK_OK.slice(0, -1)}"`) && checker.includes(`: "."`), "the terminal's OK line is the one the checker prints");
  assert.ok(how.includes(CHECK_OK));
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

// A file /start reads in the browser (the bank statement, the five prices) is on the strip by the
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
  assert.match(close, new RegExp(`<span data-fill="offer_fee">\\$${offer.monthly_fee_usd.toLocaleString("en-US")}</span> a month\\. <span data-fill="charge_line">${offer.charge_line.replace(/[.$]/g, "\\$&")}</span>`));
  // the card is charged once $1,000 is proven (engine golive.py), and the page says so in those words
  assert.equal(offer.charge_line, "Charged once $1,000 is proven on your own numbers. Cancel online.", "the line says when go-live charges");
  if (existsSync(new URL("lib/checkout.js", root))) {
    assert.equal(Number((read("lib/checkout.js").match(/MONTHLY_FEE_USD = (\d+)/) || [])[1]), offer.monthly_fee_usd, "data/offer.json and the checkout charge the same fee");
  }
  assert.ok(html.includes(`"priceRange": "$${offer.monthly_fee_usd.toLocaleString("en-US")}/month"`), "the structured data states the same price");
  // the accent is only ever money: the money word, a dollar figure in the example, or a caption's point
  // that names a sum of money (the bill that crept up)
  for (const [tag, inner] of mainOf(html).matchAll(/<[a-z0-9]+ class="(?:money|chip-money|[^"]* money)[^"]*"[^>]*>([^<]*)</g)) {
    if (/^<b class="money">/.test(tag)) { assert.match(inner, /[$£][\d,]+/, `a money point names its money: "${inner}"`); continue; }
    assert.match(inner.trim(), /^(paid\.|dollars|[+−-]?[$£][\d,]+(–[\d,]+)?( at most| at worst| a month)?)$/, `blue on money alone: "${inner.trim()}"`);
  }
  // the close is on the page's one blue band, the price under the button
  assert.match(close, /^<section class="fullbleed fb-close" id="close" data-dock-hide>/);
  assert.equal((html.match(/<section class="fullbleed/g) || []).length, 1, "one blue band");
});

test("one action on the home page and in the bar: every button says \"See my numbers →\" and goes to /start", () => {
  // The founder, 2026-11-28: "get rid of Calendly. It does not have a place on our site anymore."
  // One button, three times, as Hyros has it: the bar, the hero, the close, each beside a softer "show me";
  // and since v3 the same button docked at the window's foot once the hero has gone by, as Hyros docks its own.
  const ctas = [...html.matchAll(/<a\b[^>]*data-cta="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.deepEqual(ctas.map(([, w]) => w), ["nav", "hero", "close", "dock"]);
  for (const [tag, , inner] of ctas) {
    assert.match(tag, new RegExp(`href="${CALL.href}"`));
    assert.equal(inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), CALL_TEXT);
  }
  for (const [tag] of html.matchAll(/<a\b[^>]*class="btn[\s"][^>]*>/g)) assert.match(tag, new RegExp(`href="${CALL.href}"`), "only the call is a button");
  for (const x of [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, h]) => h).filter((h) => h !== CALL.href)) {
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
      assert.match(tag, new RegExp(`href="${CALL.href}"`), file);
      assert.equal(inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), CALL_TEXT, file);
    }
    for (const [tag] of h.matchAll(/<a\b[^>]*class="btn[\s"][^>]*>/g)) assert.match(tag, new RegExp(`href="${CALL.href}"`), `${file}: only the call is a button`);
    for (const x of [...h.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, y]) => y).filter((y) => y !== CALL.href)) {
      if (file === "case-study.html" && SOURCES.test(x)) continue;
      if (x.startsWith("#")) { assert.ok(h.includes(`id="${x.slice(1)}"`), `${file}: ${x} is an anchor to a section on this page`); continue; }
      assert.match(x, /^\/(#[a-z-]+|start(\?platform=(shopify|amazon))?|app|learn(\/[a-z-]+(#[a-z-]+)?|\/files\/[a-z-]+\.xlsx)?|honesty|your-data|verify|manifesto|case-study(#[a-z-]+)?|how-it-works(#[a-z-]+)?|offer(#[a-z-]+)?|privacy(#[a-z-]+)?|terms(#[a-z-]+)?)?$/, `${file}: ${x}`);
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
  // the hero's sequence: its still frame, one screen finished, is in the HTML; the others wait their turn
  assert.equal((reel.match(/class="reel-screen [^"]*is-on"/g) || []).length, 1, "one screen is the still frame");
  assert.match(onScreen(reel), /<p class="reel-cap">/, "with its caption");
  assert.doesNotMatch(html, /data-play="load"/, "nothing is held at its start from the first paint");
});

test("the case studies say what they are on their own screens", () => {
  assert.match(reel, /<span class="label label-box">An invented example<\/span>/, "the home page's example says what it is, on the frame itself");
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

test("the offer promises the moves we find and the ones you send, never every decision (R32)", () => {
  for (const page of ["offer.html", "index.html", "start.html", "how-it-works.html", "manifesto.html"]) {
    assert.doesNotMatch(read(page), /every price change|every money decision|referee for every|Every move called/i, `${page} promises no more than is called`);
  }
  // since 2026-11-30 the value stack says it in four lines: each move, ours or yours, never every move
  const offer = read("offer.html");
  const buys = (offer.match(/<div class="worklist buys"[\s\S]*?<\/div>\s*<!-- \/build:offer-buys -->/) || [""])[0];
  assert.deepEqual([...buys.matchAll(/<p class="wl-t">([^<]+)<\/p>/g)].map(([, t]) => t),
    ["Every call checked by the founder", "Each move, ours or yours, in dollars first", "Each one checked on your own numbers", "Export your Record free, any day"]);
  assert.doesNotMatch(buys, /class="flag|Status/, "no status column: everything listed is what it buys");
});

test("/offer, cut to its value stack: its own words cut by two thirds, one call beside the price, nothing said twice", () => {
  // The founder, 2026-11-30: "There's still so many words that people don't want to read." Counted the way
  // the home page's are (homeWords: <main> on load, less the frames' bars and tables and what is drawn for
  // the eye alone), the page went from 550 words to under 180: no lede under a headline, one call card in
  // place of the hero's grade table, four lines of what it buys, the first moves' two lines, your part's
  // three titles, three trust tiles by title, and the kinds of grade left to /how-it-works, which carries them.
  const offer = read("offer.html");
  const words = homeWords(offer);
  assert.ok(words <= 180, `/offer's own words: ${words}, capped at 180`);
  assert.doesNotMatch(offer, /<p class="lede">/, "no lede: each band is its headline and its piece");
  assert.ok(!section(offer, "grades"), "the kinds of grade live on /how-it-works");
  assert.ok(section(read("how-it-works.html"), "grades") || read("how-it-works.html").includes("<!-- build:how-grades -->"), "and /how-it-works has them");
  // the hero's picture is one call of the invented shop, labelled so, its figures the example's own
  const ex = json("data/referee-example.json"), pm = ex.price_move, call = ex.calls[0];
  const card = (offer.match(/<!-- build:offer-record -->([\s\S]*?)<!-- \/build:offer-record -->/) || [, ""])[1];
  assert.match(card, /<span class="label label-box">An invented example<\/span>/);
  assert.doesNotMatch(card, /<table class="rs-table/, "one call, not the table of every call");
  assert.ok(card.includes(`${pm.job} · $${pm.from} → $${pm.to}`) && card.includes(`+$${pm.range[0]}–${pm.range[1].toLocaleString("en-US")}`) && card.includes(`+$${call.graded.toLocaleString("en-US")}`));
  // the first moves say how each is checked, and nothing more
  const first = section(offer, "first");
  assert.deepEqual([...first.matchAll(/<span class="bc-t"><b>[^<]+<\/b><span>([^<]+)<\/span>/g)].map(([, s]) => s), ["Checked on 4–8 weeks of invoices.", "Checked on your next statement."]);
  // your part: three titles, no paragraphs; the trust band: three tiles, titles only
  const part = section(offer, "part");
  assert.deepEqual([...part.matchAll(/<h3>([^<]+)<\/h3>/g)].map(([, t]) => t), ["Text a photo of your statement.", "Make the move, or say no.", "Read your Record."]);
  assert.doesNotMatch(part, /<li[^>]*>[\s\S]*?<p>/, "no paragraph under a step");
  const trust = section(offer, "trust");
  assert.deepEqual([...trust.matchAll(/<a class="go-card trust-tile" href="([^"]+)"[^>]*>[\s\S]*?<h3>([^<]+)<\/h3><\/a>/g)].map(([, h, t]) => `${t} ${h}`), ["The terms /terms#card-plan", "Your data /your-data", "Check a Record /verify"]);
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
