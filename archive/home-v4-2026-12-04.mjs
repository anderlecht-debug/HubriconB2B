// Retired 2026-12-04 with the home page v4 (archive/index-2026-12-04.html): the master build plan's section
// 14.1 replaces the three-screen reel and the card-saved band with a live sample tree. These were
// scripts/pages-v2.mjs's builders for the two bands; they are kept as they were and are not run. Their
// helpers (V, json, read, usd, n, rangeText, priceLedger, refereeCalls, readExport, bankModel, paidModel)
// stayed in scripts/pages-v2.mjs and lib/start.js.

/** The price move as two lines of arithmetic, for the home page's first screen: its count times its raise,
    and the jobs it assumes are lost, at the new price. The same sums priceLedger checks. */
function priceSums(pm) {
  const most = pm.per_month * (pm.to - pm.from), lost = pm.assumed_lost * pm.to;
  priceLedger(pm);   // throws unless the range is exactly these two sums
  return [
    { glyph: "plus", what: `${pm.per_month} jobs × ${usd(pm.to - pm.from)}`, eff: `+${usd(most)}`, money: true },
    { glyph: "users", what: `${pm.assumed_lost} fewer booked × ${usd(pm.to)}`, eff: `−${usd(lost)}`, money: true },
  ];
}

/** The referee at work on the invented shop, three screens a contractor reads in seconds (the founder,
    2026-11-30: "I want it to be painfully obvious"): BEFORE, a raise sized in dollars before the price
    changes; AFTER, what each move made beside what we said, the miss kept; FOUND, the bill in his bank
    file that crept up. Each is labelled "An invented example"; every figure is the example's own
    arithmetic; the still frame is the first. No sub-labels, so each row is one line on a phone. */
export function refereeReel({ id = "reel-referee", ex = json("data/referee-example.json"), still = 0 } = {}) {
  const b = ex.bank, pm = ex.price_move, R = refereeCalls(ex);
  const up = b.crept.to - b.crept.from;
  if (!ex.calls.every((x) => x.short)) throw new Error("referee example: every call needs its short name for the reel");
  return V.reel({
    id, label: ex.label, fig: "Fig. 01", still,
    screens: [
      { kind: "ledger", step: "Before", url: "hubricon.com/app",
        title: `${pm.job} · ${usd(pm.from)} → ${usd(pm.to)}`,
        figure: { value: rangeText(pm.range), from: 0, money: true, k: "a month" },
        lines: priceSums(pm),
        caption: ["Sized in dollars,", "in writing before a price changes."] },
      { kind: "table", step: "After", url: "hubricon.com/app", head: ["Move", "We said", "It made", "Landed?"], money: true, oneLine: true,
        rows: R.rows.map((r) => ({ what: r.short, a: rangeText(r.range), b: `+${usd(r.graded)}`, mark: r.hit ? "hit" : "miss", gap: "" })),
        marks: { hit: "Landed in its range", miss: "Missed its range" }, legend: "✓ landed in its range · ✗ missed it",
        caption: ["Checked on your own numbers.", `The miss${R.misses === 1 ? "" : "es"} stay${R.misses === 1 ? "s" : ""}.`] },
      { kind: "chain", step: "Found", url: "hubricon.com/start",
        links: [
          { glyph: "file", title: b.file, sub: `${b.months} months` },
          { glyph: "receipt", title: b.crept.vendor, sub: `${usd(b.crept.from)} → ${usd(b.crept.to)}` },
        ],
        figure: { value: `+${usd(up)}`, from: 0, money: true, k: "a month" },
        caption: ["From its bank file:", `one bill crept up ${usd(up)}.`] },
    ],
  });
}

/* ------------------------------------------------- the home page: the card-saved screen ---- */
// The founder, 2026-11-30 ("yes follow the recommendation"): between the promise and the close, a still
// of what /start shows the second a card is saved. Every figure is lib/start.js run, at build time, on the
// made-up A/C shop's bank file the tests already read; the day the card is saved is fixed, so the page
// changes only when the code or the file does (the stale-page test catches either).
export const SAVED_EXAMPLE = {
  file: "scripts/fixtures/bank/MADE-UP-chase-checking.csv",
  savedAt: "2026-11-30T15:00:00Z",
  timeZone: "America/Chicago",
  label: "An invented example · a made-up A/C shop's bank file",
  head: "The second your card is saved.",
  line: "Your own bank file, read back: what goes out, where we start.",
};
/** What /start's State C reads back on the made-up shop's file: lib/start.js paidModel, nothing typed. */
export function savedModel(ex = SAVED_EXAMPLE) {
  const name = ex.file.split("/").pop();
  const { parsed } = readExport(name, read(ex.file));
  const bank = bankModel({ name, parsed });
  const at = Date.parse(ex.savedAt);
  const w = paidModel({ bank, today: new Date(at) });
  if (!w || !w.year) throw new Error("the card-saved example: the made-up file no longer leads with a yearly figure; choose the band again");
  return w;
}
/** The card-saved screen, still and finished, in a browser frame: the flag, the yearly figure, the first
    call as a card, the rail's four steps (their titles; the lines under them are /start's own). */
export function savedBand(ex = SAVED_EXAMPLE) {
  const w = savedModel(ex);
  return `
<section class="vsec saved" id="saved" aria-labelledby="saved-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="saved-h">${esc(ex.head)}</h2>
      <p class="lede">${esc(ex.line)}</p>
    </div>
    <figure class="pframe saved-frame"><div class="app">${V.wbar({ url: "hubricon.com/start · card saved", right: '<span class="wbar-tag">Fig. 02</span>' })}
      <div class="pw pw-mock" data-v-play>
        <p class="pw-flag"><span class="pw-tick" aria-hidden="true">✓</span><span>${esc(w.flag)}</span></p>
        <div class="pw-year">
          <p class="pw-num"><span class="money" data-v-count data-from="0">${esc(w.year.figure)}</span></p>
          <p class="pw-unit">${esc(w.year.unit)}</p>
        </div>
        <div class="pw-call">
          <p class="pw-call-k"><span>First call</span><span>Draft</span></p>
          <p class="pw-call-what">${esc(w.first.what)}</p>${w.first.worth ? `
          <p class="pw-call-worth"><span class="money">${esc(w.first.worth)}</span></p>` : ""}
          <p class="pw-call-move">${esc(w.first.move)}</p>
        </div>
        <ol class="pw-rail">${w.rail.map((r, i) => `
          <li${r.done ? ' class="done"' : ""}><span class="n">${r.done ? "✓" : `0${i + 1}`}</span><span><b>${esc(r.k)}</b></span></li>`).join("")}
        </ol>
      </div>
      <div class="reel-foot"><span class="label label-box">${esc(ex.label)}</span></div>
    </div></figure>
  </div>
</section>`;
}


// ---- scripts/build-pages.test.mjs's tests of the v4 home page, retired with it (not run) ----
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

