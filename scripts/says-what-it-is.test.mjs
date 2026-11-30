// Every public page says what it is, never what it isn't, and never claims more than it is.
//
// The founder, 2026-11-29: "we have no trust by us saying that we have no clients we're losing out
// on them. Get rid of that, but do not lie to them. At no part of the website do I want to lie to the
// customers saying that anything is proven, but I also don't want to tell them that it's not."
//
// So, on every page the site serves (archive/ is never served; the signed-in Record at /portal is
// the client's own and is held by scripts/portal.test.mjs), and in the scripts and data those pages
// are built from:
//   - every proof screen names its source: a label is one of the kinds a figure can be;
//   - no page announces an absence: no "no clients", "not a client", "not a result", "Hubricon is new";
//   - no page states a client count, a client's result, a testimonial or a logo that does not exist.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));
const html = (dir = "") => readdirSync(new URL(dir || ".", root)).filter((f) => f.endsWith(".html")).map((f) => (dir ? `${dir}/${f}` : f));
const CLIENT_OWN = new Set(["portal.html"]);
const PAGES = [...html(), ...html("learn"), ...html("research")].filter((f) => !CLIENT_OWN.has(f));
const SERVED = [
  ...readdirSync(new URL("assets", root)).filter((f) => /\.m?js$/.test(f)).map((f) => `assets/${f}`),
  ...readdirSync(new URL("data", root)).filter((f) => f.endsWith(".json")).map((f) => `data/${f}`),
];
const decode = (s) => s.replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&nbsp;/g, " ");
// What a visitor reads: tags out, so a phrase split by markup is still one phrase
const words = (s) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
// What a visitor sees: the page's scripts and styles out too
const visible = (s) => words(s.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " "));

// Sentences whose job is to announce an absence. Not caught, on purpose: what we promise and do not
// promise ("We do not promise a result"), whose data advises whom ("informs no other client"), and
// the rules a dollar is counted by ("nothing found but not yet measured counts").
const ABSENCE = /\bno (?:paying |real )?(?:clients?|customers)\b|\bnot a client\b|\bnone (?:is|are) (?:a )?client\b|\bnot a result\b|\bno (?:measured|published|client) results?\b|\bzero (?:paying )?(?:clients|customers|published results)\b|\bhubricon is new\b|\bnew[.,:] no\b|\b(?:we )?says? (?:that|it|so) first\b|\bsaid first\b|\bnone will appear\b|\bwho else uses (?:this|it)\b|\bnobody yet\b|\b(?:clients|customers|results) yet\b|\bno (?:testimonials?|logos?)\b|\bwhy are there no\b|\b(?:isn't|is not|not) true yet\b|\bwhat is not true\b|\bnot real orders\b|\bnothing has been sealed on hubricon\b|\bcannot (?:prove )?yet\b|data-proof-pending/i;

// Claims of clients, results or proof the site does not have.
const CLAIM = /\btrusted by\b|\bas seen (?:in|on)\b|\bour (?:clients|customers)\b|\b\d[\d,]*\+? (?:happy |paying |active |satisfied )?clients\b|\bclients (?:say|love|saw|see|got|gained|made|saved|earned)\b|\b(?:proven|real|guaranteed|our) results\b|\bresults (?:speak|guaranteed)\b|\bproven (?:method|track record|to (?:work|save|earn|grow))\b|\bpaid on proof\b/i;

// Claims about what no one else does or has (red team N8, 29 Nov 2026): a claim about every report,
// tool or firm on sale needs a search behind it, and the site says what it does instead.
const OTHERS = /\bno report (?:anyone sells|shows you|will say)\b|\banyone sells\b|\bnobody (?:tracks|writes|sees|sells|else|around you|can locate|asks)\b|\bno one (?:else|tracks|sells|writes)\b|\bno (?:other )?tool (?:does|shows|tracks)\b|\bnone of them (?:decides|is graded|is the result)\b|\balmost (?:nobody|none of it)\b/i;

// What a figure can be, said on its own screen. A new kind of figure adds its source here.
const SOURCE = /^(?:Modeled (?:from public|on published) data|Modeled estimate|Estimate|Simulated|Monte Carlo · Simulated|An invented example|Invented example|USPS's published rates · An invented parcel|Amazon's schedule|Sample Record · invented for this page|An invented example · a made-up A\/C shop's bank file)$/;

const hits = (rx, s) => {
  const g = new RegExp(rx.source, "gi");
  return [...s.matchAll(g)].map((m) => s.slice(Math.max(0, m.index - 50), m.index + m[0].length + 30).trim());
};

test("the checks catch what the founder named, and leave the terms alone", () => {
  for (const bad of ["New, no clients yet.", "No client results yet.", "Not a client · Not a result", "not a client, not a result",
    "No paying client and no measured result on a real brand yet.", "Hubricon has no paying clients and has published no results. We say that first.",
    "Zero paying clients, zero published results", "None will appear until it is real.", "New. No clients or results yet.", "Hubricon is new.",
    "Who else uses this?", "Why are there no testimonials?", "No client results are published yet.", "What is not true yet.", "Nobody yet.",
    '<span data-proof-pending>', "Simulated · 60 suppliers · Not real orders", "What the Seal proves, and what it cannot yet.",
    "None is a client result."]) {
    assert.match(bad, ABSENCE, `"${bad}" announces an absence`);
  }
  for (const good of ["We do not promise a result.", "your data calibrates nothing and informs no other client", "Never used to advise another client.",
    "nothing found but not yet measured counts", "Modeled from public data", "An invented example.", "Simulated", "Show a testimonial nobody gave us.",
    "and nothing has been sealed since.", "Card payment is not switched on yet. Nothing was charged."]) {
    assert.doesNotMatch(good, ABSENCE, `"${good}" is a term or a description, not an absence`);
  }
  for (const bad of ["Trusted by 40 brands", "120+ happy clients", "Our clients saved $2M", "Proven results", "Hubricon · Paid on proof."]) assert.match(bad, CLAIM, bad);
  assert.ok(PAGES.includes("index.html") && PAGES.includes("learn/late-supplier.html") && PAGES.includes("research/fee-cliffs-2026.html") && PAGES.length >= 25, "every served page is read");
});

test("no page, script or data file announces an absence", () => {
  for (const f of [...PAGES, ...SERVED]) {
    const s = read(f);
    const found = [...hits(ABSENCE, s), ...hits(ABSENCE, words(s))];
    assert.deepEqual(found, [], `${f} says what it isn't: ${found.join(" | ")}`);
  }
});

test("no page, script or data file claims what no one else does (N8)", () => {
  for (const bad of ["No report anyone sells contains one.", "Nobody tracks your supplier.", "The part nobody tracks",
    "Why nobody around you sees it", "Nobody writes it down first.", "None of them decides anything.",
    "Almost nobody it pays writes down what those decisions should earn", "the unit costs no report shows you"]) assert.match(bad, OTHERS, bad);
  for (const good of ["a move nobody answers lapses after 21 days", "Nobody has ever paid your compare-at price.",
    "none of them has reviewed or endorsed this page", "Your P&L does not show one."]) assert.doesNotMatch(good, OTHERS, good);
  for (const f of [...PAGES, ...SERVED]) {
    const s = read(f);
    const found = [...hits(OTHERS, s), ...hits(OTHERS, words(s))];
    assert.deepEqual(found, [], `${f} claims what no one else does: ${found.join(" | ")}`);
  }
});

test("no page claims a client, a client's result, proof billing, a testimonial or a logo", () => {
  const testimonials = json("data/testimonials.json").testimonials;
  for (const f of [...PAGES, ...SERVED]) {
    const s = read(f);
    const found = [...hits(CLAIM, s), ...hits(CLAIM, words(s))];
    assert.deepEqual(found, [], `${f} claims more than is true: ${found.join(" | ")}`);
  }
  for (const f of PAGES) {
    const s = read(f);
    // no client's words until a client gives them, with consent (scripts/site-blocks.mjs checkTestimonial)
    if (!testimonials.length) assert.doesNotMatch(s, /<blockquote\b|frame-said|data-wall/, `${f}: no testimonial or results wall while none is given`);
    assert.doesNotMatch(s, /<h[1-6][^>]*>[^<]*testimonial/i, `${f}: no testimonial heading`);
    // no logo strip: Hubricon's own mark is an inline SVG, and no client's, customer's or partner's is shown
    // (the research page's trademark notice, that no third party's logos are reproduced, is a term)
    assert.doesNotMatch(visible(s), /\b(?:client|customer|partner|brand)s?'? logos?\b|\blogo (?:strip|wall|bar|row)\b/i, `${f}: no logo strip`);
    for (const [tag] of s.matchAll(/<img\b[^>]*>/g)) assert.doesNotMatch(tag, /logo|client|customer|testimonial|trusted|partner/i, `${f}: ${tag}`);
  }
});

test("the lateness page and the late-supplier course show only figures the repo's own simulation makes (N3, N4)", () => {
  // The pooled forecast (5.7 to 4.5 days, "+20 brands 4.0 days", 60 suppliers, 16,000 orders, −21%, the
  // 0.67 correlation) was typed in from a simulation outside the repo, and 5.7 to 4.0 is the figure
  // docs/agents/CONTEXT.md never quotes. assets/lateness-sim.mjs has no forecast and no pooling.
  const banned = /\b5\.7\b|\b4\.5 ?d|\b4\.0 ?d|\b4\.2 ?d|\b6\.5 ?d|21%|16,000|60 (?:simulated )?suppliers|\b0\.67\b|\bpool(?:s|ed|ing)?\b/i;
  for (const page of ["lateness.html", "learn/late-supplier.html"]) {
    const v = visible(read(page));
    assert.doesNotMatch(v, banned, `${page}: ${(v.match(banned) || [""])[0]}`);
  }
  assert.doesNotMatch(read("lateness.html"), /Fig\. 3|Forecast error per order/, "/lateness's pooled Fig. 3 is gone");
  const js = read("assets/lateness.js");
  assert.doesNotMatch(js, /MISS_SEASON|MISS_POOLED|o-free/, "the calculator rests only on the simulation's own lateness");
  assert.doesNotMatch(read("data/learn-late-supplier.json"), /pool|forecast_error|miss/i, "the course's data holds no forecast error");
  // N4: the page says what its report does: lateness against the promise, by order and by month
  const l = visible(read("lateness.html"));
  for (const said of ["each supplier's real ready date against the date it promised, by order and by month",
    "Send opens an email to Hagen with your rows in it.", "Figures on this page are Simulated"]) assert.ok(l.includes(said), said);
  assert.doesNotMatch(l, /pooled reading|tested on 60|how well the engine would have called it|prove it with your numbers/i);
  // N5: no claim about what nobody does, and no chips naming an absence
  assert.doesNotMatch(l, /\bnobody\b|No tracker|No index|No insurance/);
});

test("every proof screen names its source, and says nothing else", () => {
  let labels = 0;
  for (const f of PAGES) {
    const s = read(f);
    for (const [, raw] of s.matchAll(/<(?:span|p)\b[^>]*class="(?:[^"]*\s)?(?:label-box|ls-tag)(?:\s[^"]*)?"[^>]*>([\s\S]*?)<\/(?:span|p)>/g)) {
      const label = words(raw).trim();
      labels++;
      assert.match(label, SOURCE, `${f}: the label "${label}" does not name what its figure is`);
    }
    // a figure shown as an exhibit always wears its label
    for (const [fig] of s.matchAll(/<figure class="exhibit"[\s\S]*?<\/figure>/g)) assert.match(fig, /label-box/, `${f}: an exhibit without its label`);
  }
  assert.ok(labels >= 30, `labels read: ${labels}`);
  // the data the proof is built from says what it is too
  assert.equal(json("data/case-study.json").label, "Modeled from public data.");
  assert.equal(json("data/store-study.json").label, "Modeled on published data.");
  assert.match(json("data/learn-late-supplier.json").about, /^Simulated by /);
});
