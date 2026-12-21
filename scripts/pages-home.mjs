// The home page and the engine's page, in the enterprise language of 2026-12-17 (BRAND.md v7): a full-bleed hero on
// moving footage, one statement that fills in as it is read, the three steps of the offer, the chapters of how it works
// beside their footage, the questions owners ask, the offer on the one light band, and two closing blocks.
//
// The offer they sell (docs/foundation/COMPANY.md, 2026-12-19): an AI engineer inside the owner's own business. The
// owner names their gaps in their own words; it ties into what the business runs on, finds more, and builds what that
// business is missing. No fixed menu of problems: the four problem pages of 2026-12-17 (accounts, margin, stock,
// lists) were removed on 2026-12-19 and their URLs redirect home (vercel.json).
//
// What a line here may claim is what is built (docs/foundation/COMPANY.md): Hubris reads invoice exports and
// spreadsheets the business already makes, and a statement copied from a photo (lib/importer.js,
// lib/photo_statement.js); it builds what the owner asks for as lists they keep (lib/own.js), offers what it finds the
// same way, and makes no move of its own (lib/agent.js OWN_MOVES: Hagen, 2026-12-19, "Only what owners name or keep").
// Video, stacks of paper and voice are not built and are not said. Every number on a page comes from
// data/offer.json or the code.
import { readFileSync } from "node:fs";
import { ARROW, CALL, esc } from "./site-blocks.mjs";
import { COST_EXAMPLE, costOf, homeProof, promise, promiseParts, STACK } from "./pages-v2.mjs";

const root = new URL("../", import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const usd = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
const btn = (where, cls = "btn btn-lg") => `<a class="${cls}" href="${CALL.href}" data-cta="${where}">${esc(CALL.label)} ${ARROW}</a>`;
const pledge = (offer, cls = "") => { const [a, b] = promiseParts(offer); return `<p class="pledge${cls ? ` ${cls}` : ""}"><b>${esc(a)}</b> ${esc(b)}</p>`; };
/** A section's label: an index in brackets and its name in mono capitals, then a hairline to the edge. */
const label = (n, name) => `<p class="x-k"><span class="x-n">[${n}]</span><span>${esc(name)}</span></p>`;
/** A looping reel of B-roll (assets/broll/, filmed by scripts/broll/record.mjs). Muted, inline, and only played when
 *  it is on the screen and motion is welcome (assets/enterprise.js); the poster stands in otherwise. */
export const reel = (name, alt, cls = "") =>
  `<video class="x-reel${cls ? ` ${cls}` : ""}" data-reel muted loop playsinline preload="none" poster="/assets/broll/${name}.jpg" aria-label="${esc(alt)}"><source src="/assets/broll/${name}.mp4" type="video/mp4"></video>`;

/** What every piece of real-world footage says under it: it was generated for the site, and shows no customer
 *  (RULES.md: nothing untrue on a customer surface). */
export const FILM_NOTE = "Footage generated for this site. Not a customer of ours.";
/** What every film of the product says under it: it is the signed-in product itself, filmed on a company we invented
 *  (scripts/broll/film-app.cjs, on the proving ground's test company), never a customer's screen. */
export const APP_NOTE = "The signed-in product, filmed on an invented company. Not a customer of ours.";

/* ------------------------------------------------------------------------------------------------------- home ---- */
export const HERO = {
  kicker: "Forward-deployed AI for manufacturers, wholesalers and makers",
  head: "An engineer inside your business.",
  head2: "Building what it's missing.",
  line: "Tell us what your business is missing, in your own words. Hubricon's AI engineer ties into what you already run on, finds the gaps you didn't name, and builds what your business needs.",
  footage: "Footage generated for this site. Not a customer of ours.",
};
/** The statement that fills in as it is read: the problem, in the owner's week, then the answer. */
export const STATEMENT = [
  "Your business runs on software built for someone else.", "And on the work it leaves you doing by hand.",
  "The report rebuilt every Monday.", "The step that lives in one person's head.", "The check nobody has time for.",
  "Hubricon builds what's missing, inside your business.",
];
/** The offer in three steps, in the order the engineer works. */
export const OFFER_STEPS = [
  { n: "01", name: "You name the gaps", line: "What your business is missing, in your own words. That list is where it starts.", reel: "app-gaps", film: "app-gaps" },
  { n: "02", name: "It ties in", line: "It reads the files and exports you already keep, models the business, and finds the gaps you didn't name.", reel: "app-tiein", film: "app-tiein" },
  { n: "03", name: "It builds", line: "What your business needs, built into it, on your own data. You keep what works.", reel: "app-build", film: "app-build" },
];
/** How it works, as chapters, each beside its footage. */
export const CHAPTERS = () => [
  ["app-gaps", "Listen.", "You tell us what your business is missing, in your own words. The demo with our team starts that list, and you add to it any time."],
  ["app-tiein", "Tie in.", "It reads the files and exports you already keep: spreadsheets, invoices, supplier bills. It models the business as one connected picture and finds the gaps you didn't name."],
  ["app-build", "Build.", "It builds what your business needs, on your own data, and becomes the foundation under how you run. It writes to no one in your name: you decide what to do with what it shows you."],
  ["app-record", "Measure.", "Everything it built for you is in Built, in your words, with the day you kept it, and checked on your own numbers. A month is charged only when what it built shows results on your own numbers."],
];
export const FDE = "A forward-deployed engineer (FDE) works inside one customer's operation and builds around it. Ours is AI, so every business can have one. Hubris is the engine it runs on.";
/** What it sits beside. Kinds of system, never a company's name. */
export const ALONGSIDE = {
  head: "Works with the systems you already run.",
  line: "Hubris reads the exports your ERP, accounting and other systems already produce, and builds on top of them. Everything you run today keeps running.",
  in: ["Your ERP", "Your accounting", "Your CRM", "Your spreadsheets", "A photo of a statement"],
  out: ["What you said was missing", "What it found", "Answers from your own files"],
};
/** The questions owners ask, answered as the terms and the code say (the sales manual's objection bank). */
export const QUESTIONS = (offer = json("data/offer.json")) => [
  ["Is my data safe?", "It's encrypted, and it's only ever read inside your own account. It's never sold, never used to train AI models, and never used to advise another business. You can export all of it, free, any day, and have it deleted when you ask."],
  ["AI makes things up. Why trust this?", "Every answer traces back to the invoice and bill lines it came from, so you can check it. It writes to no one in your name: you decide what to do with what it shows you."],
  ["Who decides what counts toward a month?", "Your own numbers. What it built is counted on your invoices, bills and statements, in every month it keeps paying off."],
  ["What will it build for us?", "What you tell us is missing, and what it finds once it's tied into what you run. It's decided with you, from your own business."],
  ["What if it would have happened anyway?", "Then it doesn't count. Only a change your own numbers trace back to what was built counts toward a month."],
  ["We already have software.", "Good. Hubricon runs alongside it, with nothing to replace. What it still leaves you doing by hand is what we build."],
  ["Do you take a cut?", `No. A charged month is a flat ${usd(offer.monthly_fee_usd)}, never a percentage of your revenue or of what an action brought in.`],
  ["Is there a contract?", "Month to month. You cancel online any time, and that stops every charge after it. The first payment is kept."],
  ["Will it replace my people?", "No. It builds what your people are missing. They make the calls."],
];
export const OFFER7 = {
  head: "Priced on results.",
  fine: (offer) => `The first ${usd(offer.monthly_fee_usd)} is kept. A month that falls short is never charged. We keep working either way.`,
};
export const CLOSE = { a: CALL.label, aLine: "With our team, on your own numbers.", b: "Start building", bLine: "Building starts on the call: say what's missing, send the export your books already make, and Hubris gets to work." };

/** Our software (2026-12-21, Hagen: the reference's home page lists its software as large names in a row each, "make
 *  it look like that"): the four systems, each a name, a line and its own page. Replaces the chapters of how it works. */
export const SOFTWARE = [
  ["Hubris", "/hubris", "Builds what your software leaves out, from what you say is missing"],
  ["Poneglyph", "/poneglyph", "One map of your whole business, every number traced to its line"],
  ["Argo", "/argo", "Every change checked before it reaches your business"],
  ["Hermes", "/hermes", "Your own AI, connected to your business and only yours"],
];
/** Hiring, in our own words (2026-12-21): the callers who sell, on commission (docs/foundation/SALES.md). */
export const HIRING = {
  head: "Pull up a chair.",
  line: "Hubris does the engineering. The phone calls are people. We're looking for callers: independent, paid on commission, on your own hours and your own phone. If you've worked a shop floor or run a warehouse, owners will hear it.",
  link: "Write to us about a seat",
  mail: "hagen.simmons@hubricon.com",
};

function hero(offer) {
  return `
<section class="x-hero x-dark" id="top" aria-labelledby="headline">
  ${reel("aisle", "Footage: a distribution warehouse aisle", "x-hero-reel")}
  <div class="x-hero-shade" aria-hidden="true"></div>
  <div class="wrap x-hero-in">
    <p class="x-kicker">${esc(HERO.kicker)}</p>
    <h1 id="headline"><span>${esc(HERO.head)}</span> <span class="x-dim">${esc(HERO.head2)}</span></h1>
    <p class="x-lede">${esc(HERO.line)}</p>
    <div class="x-cta">${btn("hero")}<a class="x-link" href="/hubris">Meet Hubris ${ARROW}</a></div>
  </div>
  <div class="wrap x-hero-foot">
    <a class="x-scroll" href="#featured" aria-label="Scroll to explore"><span aria-hidden="true">↓</span></a>
    <p>${esc(HERO.footage)}</p>
    <button class="x-pause" type="button" data-pause aria-pressed="false"><span class="x-pause-i" aria-hidden="true"></span><span data-pause-t>Pause</span></button>
  </div>
</section>`;
}

/** The featured tabs under the hero: the engine and the three steps of the offer, each with its footage. They turn on
 *  their own every few seconds, and stop the moment a visitor picks one. */
/** The slideshow under the hero: how the engineer builds value for an owner, one slide a step, in order. A slide
 *  either runs its footage (generated, never a customer's) under its words, or is drawn: its words, three short
 *  columns and its name set very large. The reference sets its own slideshow in the same place, under its hero. */
export const FEATURED = [
  { tab: "You name it", k: "Your words", title: "It starts with what you say is missing.", href: "/how-it-works", reel: "app-gaps" },
  { tab: "It ties in", k: "What you run on", title: "It ties into the files you already keep.", href: "/how-it-works", reel: "app-tiein" },
  { tab: "Hubris", k: "Hubris", title: "One model of your whole business.", href: "/hubris",
    mark: { word: "Hubris", list: ["Accounts", "Orders", "Suppliers"], lead: "The engine under every deployment.",
      onK: "Built on:", on: ["Your own files", "One model", "A log of every action"], endK: "Hubris", end: "Finds the gaps you didn't name." } },
  { tab: "It finds more", k: "What you didn't name", title: "Then it finds the gaps you didn't name.", href: "/how-it-works", reel: "app-finds" },
  { tab: "It builds", k: "Built for you", title: "It builds what your business is missing.", href: "/how-it-works", reel: "app-build" },
  { tab: "On results", k: "The offer", title: "After it starts, you pay only for months that show results.", href: "/offer",
    mark: { word: "Results", list: ["Prices", "Costs", "Your numbers"], lead: "Your first payment starts it.",
      onK: "Counted:", on: ["A price a customer now pays", "A supplier's cost that came down", "Each month it keeps paying off"], endK: "A short month", end: "Is never charged." } },
];
/** What owners say is missing: invented examples of the kind of gap an owner names, said to be. */
export const ASKED = [
  "I keep a spreadsheet of who hasn't ordered lately.", "I chase late invoices by phone on Fridays.", "Suppliers raise prices and I find out at month end.",
  "Two big accounts stretch me to sixty days.", "Some customers are still on last year's prices.", "I don't know who should be buying our new line.",
  "Every Monday I rebuild the same report.", "Nobody knows what's in the back until someone counts.",
];
const STAR = '<svg class="x-star" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 0v100M0 50h100M15 15l70 70M85 15l-70 70" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>';
function slide(f, i) {
  const head = `<p class="x-slide-k">${esc(f.k)}</p><h2 class="x-slide-h">${esc(f.title)} <span class="x-ne" aria-hidden="true">↗</span></h2>`;
  const inner = f.mark ? `
        <div class="x-slide-head">${head}</div>
        <ul class="x-slide-list">${f.mark.list.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>
        <div class="x-slide-cols">
          <p>${esc(f.mark.lead)}</p>
          <p><span>${esc(f.mark.onK)}</span><span>${f.mark.on.map((w) => `<i>→ ${esc(w)}</i>`).join("")}</span></p>
          <p><span>${esc(f.mark.endK)} →</span><span>${esc(f.mark.end)}</span></p>
        </div>
        <p class="x-slide-word" aria-hidden="true">${esc(f.mark.word)}${STAR}</p>` : `
        ${reel(f.reel, `The signed-in product: ${f.tab.toLowerCase()}`)}
        <div class="x-slide-box">${head}</div>`;
  return `
    <div class="x-slide${f.mark ? " x-slide-mark" : ""}${i ? "" : " is-on"}" role="tabpanel" id="fp-${i}" aria-labelledby="ft-${i}">
      <a class="x-slide-a" href="${f.href}">${inner}
      </a>
    </div>`;
}
function featured() {
  return `
<section class="x-feat x-slides" id="featured" aria-label="How it builds value" data-slides>
  <div class="x-slides-top">
    <div class="x-tabs" role="tablist" aria-label="How it builds value">${FEATURED.map((f, i) => `
      <button class="x-tab${i ? "" : " is-on"}" type="button" role="tab" id="ft-${i}" aria-controls="fp-${i}" aria-selected="${i ? "false" : "true"}">${esc(f.tab)}</button>`).join("")}
    </div>
    <a class="x-see" href="/how-it-works">See all</a>
  </div>
  <div class="x-stage">
    <div class="x-track" data-track>${FEATURED.map(slide).join("")}
    </div>
    <button class="x-slide-go x-slide-prev" type="button" data-go="-1" aria-label="Previous slide">←</button>
    <button class="x-slide-go x-slide-next" type="button" data-go="1" aria-label="Next slide">→</button>
  </div>
  <p class="x-slides-note">${esc(APP_NOTE)}</p>
</section>`;
}
function imageBand() {
  return `
<section class="x-imgband x-dark" aria-label="One model of your business">
  ${reel("machining", "Footage: a machine shop finishing a part", "x-imgband-reel")}
  <div class="wrap x-imgband-t">
    <p class="x-mono">The model</p>
    <p class="x-imgband-h">One model of your business. Every account, item, price, order, invoice, payment and supplier bill, connected.</p>
    <p class="x-film-note x-imgband-note">${esc(FILM_NOTE)}</p>
  </div>
</section>`;
}
function marquee() {
  const row = ASKED.map((q) => `<li>${esc(q)}</li>`).join("");
  return `
<section class="x-band x-marq-band" id="asked" aria-labelledby="asked-h">
  <div class="wrap">${label("05", "Your words")}<h2 id="asked-h" class="x-h2">Say what's missing, your way.</h2><p class="x-small">Invented examples of the gaps an owner names. Yours start the list.</p></div>
  <div class="x-marq" aria-hidden="true"><ul>${row}</ul><ul>${row}</ul></div>
  <ul class="x-sr">${row}</ul>
</section>`;
}
function statement() {
  const words = STATEMENT.map((s, i) => `<span class="x-st-s${i === STATEMENT.length - 1 ? " x-st-last" : ""}">${s.split(" ").map((w) => `<span class="x-w">${esc(w)}</span>`).join(" ")}</span>`).join(" ");
  return `
<section class="x-band x-statement" id="statement" aria-label="The problem">
  <div class="wrap">
    ${label("01", "The problem")}
    <p class="x-st" data-fill-words>${words}</p>
  </div>
</section>`;
}
function steps() {
  return `
<section class="x-band" id="steps" aria-labelledby="steps-h">
  <div class="wrap">
    ${label("02", "How it starts")}
    <h2 id="steps-h" class="x-h2">Your gaps, in your words.</h2>
    <ol class="x-index" data-peek>${OFFER_STEPS.map((p) => `
      <li><a href="/how-it-works" data-reel-name="${p.reel}"><span class="x-index-n">/0.${Number(p.n)}</span><span class="x-index-t">${esc(p.name)}</span><span class="x-index-l">${esc(p.line)}</span><img class="x-index-img" src="/assets/broll/${p.film}.jpg" alt="" loading="lazy" width="160" height="100"><span class="x-index-a" aria-hidden="true">→</span></a></li>`).join("")}
    </ol>
    <div class="x-peek" aria-hidden="true">${reel("app-build", "", "x-peek-reel")}</div>
  </div>
</section>`;
}
function software() {
  return `
<section class="x-band" id="software" aria-labelledby="software-h">
  <div class="wrap">
    ${label("03", "Our software")}
    <h2 id="software-h" class="sr-only">Our software</h2>
    <ol class="x-sw">${SOFTWARE.map(([name, href, line], i) => `
      <li><a href="${href}"><span class="x-sw-t">${esc(name)}</span><span class="x-sw-l">${esc(line)}</span><span class="x-sw-n">/0.${i + 1}</span></a></li>`).join("")}
    </ol>
    <p class="x-note x-sw-note">${esc(FDE)}</p>
  </div>
</section>`;
}
function hiring() {
  return `
<section class="x-band x-raised x-hire" id="hiring" aria-labelledby="hiring-h">
  <div class="wrap x-hire-grid">
    <img class="x-hire-img" src="/assets/platform/seat.jpg" alt="" width="1400" height="760" loading="lazy" decoding="async">
    <div class="x-hire-card">
      ${label("04", "Hiring")}
      <h2 id="hiring-h" class="x-h2">${esc(HIRING.head)}</h2>
      <p class="x-lede">${esc(HIRING.line)}</p>
      <a class="x-link" href="mailto:${HIRING.mail}?subject=A%20seat%20at%20Hubricon">${esc(HIRING.link)} <span class="arrow" aria-hidden="true">→</span></a>
    </div>
  </div>
</section>`;
}
function alongside() {
  const a = ALONGSIDE;
  return `
<section class="x-band" id="alongside" aria-labelledby="alongside-h">
  <div class="wrap">
    ${label("04", "Alongside")}
    <div class="x-two">
      <h2 id="alongside-h" class="x-h2">${esc(a.head)}</h2>
      <p class="x-lede">${esc(a.line)}</p>
    </div>
    <div class="x-flow" role="img" aria-label="What it reads, Hubris in the middle, and what it builds">
      <ul class="x-flow-in">${a.in.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      <div class="x-flow-mid"><span class="x-flow-line" aria-hidden="true"></span><b>Hubris</b><span class="x-flow-line" aria-hidden="true"></span></div>
      <ul class="x-flow-out">${a.out.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
    </div>
  </div>
</section>`;
}
function cost() {
  const e = COST_EXAMPLE, c = costOf(e);
  const field = (id, lbl, unit, v, step) => `
        <label class="x-field" for="calc-${id}"><span>${esc(lbl)}</span><span class="x-in">${unit === "$" ? '<i aria-hidden="true">$</i>' : ""}<input id="calc-${id}" name="${id}" type="number" inputmode="decimal" min="0" step="${step}" value="${v}">${unit === "h" ? '<i aria-hidden="true">hrs</i>' : ""}</span></label>`;
  return `
<section class="x-band x-raised" id="cost" aria-labelledby="cost-h">
  <div class="wrap">
    ${label("06", "What it costs you")}
    <div class="x-calc" data-calc>
      <div>
        <h2 id="cost-h" class="x-h2">The cost of standing still.</h2>
        <form class="x-form" novalidate>${field("software", "Software you pay for, a month", "$", e.software, 50)}${field("hours", "Hours a week your team works by hand", "h", e.hours, 1)}${field("rate", "What an hour of that work costs you", "$", e.rate, 1)}
        </form>
        <p class="x-small" data-calc-note>Example figures. Change them to yours. Nothing is sent.</p>
      </div>
      <div class="x-calc-out" aria-live="polite">
        <p class="x-mono">Your current setup, a year</p>
        <p class="x-big"><span data-calc-year>${usd(c.year)}</span></p>
        <p class="x-small">About <b data-calc-month>${usd(c.month)}</b> every month nothing changes: software built for someone else, and the work it leaves you doing by hand.</p>
      </div>
    </div>
  </div>
</section>`;
}
function questions(offer) {
  return `
<section class="x-band" id="faq" aria-labelledby="faq-h">
  <div class="wrap x-two x-two-top">
    <div>
      ${label("05", "Questions owners ask")}
      <h2 id="faq-h" class="x-h2">Straight answers.</h2>
      <p class="x-small"><a href="/your-data">Your data</a> · <a href="/how-it-works#counted">How a month is counted</a> · <a href="/verify">Verify results</a></p>
    </div>
    <div class="x-qs">${QUESTIONS(offer).map(([q, a]) => `
      <details class="x-q" data-q="${esc(q)}"><summary>${esc(q)}<span class="x-q-i" aria-hidden="true"></span></summary><p>${esc(a)}</p></details>`).join("")}
    </div>
  </div>
</section>`;
}
function offerBand(offer) {
  return `
<section class="x-band day x-offer" id="offer" aria-labelledby="offer-h">
  <div class="wrap">
    ${label("06", "The offer")}
    <h2 id="offer-h" class="x-h2">${esc(OFFER7.head)}</h2>
    <div class="x-offer-grid">
      <ol class="x-stack">${STACK().map(([t, w], i) => `
        <li><span class="x-stack-n">${String(i + 1).padStart(2, "0")}</span><b>${esc(t)}</b><span>${esc(w)}</span></li>`).join("")}
      </ol>
      <div class="x-offer-side">
        <p class="x-mono">What it costs</p>
        ${pledge(offer, "pledge-xl")}
        <div class="x-cta">${btn("offer-band")}</div>
        <p class="x-small">${esc(OFFER7.fine(offer))} <a href="/how-it-works#counted">How the ${usd(offer.proven_to_charge_usd)} is counted</a></p>
      </div>
    </div>
  </div>
</section>`;
}
function close(offer) {
  return `
<section class="x-close" id="close" aria-label="Next step">
  <a class="x-block x-block-go" href="${CALL.href}" data-cta="close"><span class="x-block-t">${esc(CLOSE.a)}</span><span class="x-block-l">${esc(CLOSE.aLine)} ${esc(promise(offer))}</span><span class="x-block-a" aria-hidden="true">→</span></a>
  <a class="x-block" href="${CALL.href}" data-cta="close-build"><span class="x-block-t">${esc(CLOSE.b)}</span><span class="x-block-l">${esc(CLOSE.bLine)}</span><span class="x-block-a" aria-hidden="true">→</span></a>
</section>`;
}

export function homeBlocks7() {
  const offer = json("data/offer.json");
  return {
    "home-main": [hero(offer), featured(), statement(), steps(), imageBand(), software(), hiring(), questions(offer), offerBand(offer), close(offer)].join("\n"),
    "home-description": `${HERO.line} ${promise(offer)}`,
  };
}

/* ------------------------------------------------------------------------------------------------ /hubris ---- */
/** The engine's own page, in the reference's product-page form: the name set across the page over the product, a
 *  screen with its parts marked, the engine in chapters with the footage or the details, and the one model every
 *  business shares underneath. */
export const SCREEN_PARTS = [
  ["A", "What needs you", "The top of Today says what needs you, if anything: a list of yours with names on it, or one ready to keep.", 6, 12],
  ["B", "What you asked for", "Every list you kept, in your own words, worked out again on every file you send.", 6, 30],
  ["C", "Your stock", "What's selling most, and once you send a count, what's low and the order to write.", 50, 30],
];
export const ENGINE = () => [
  ["app-tiein", "Ties in", "It ties into what your business already runs on.", ["Exports and spreadsheets, in the columns you have", "The files a gap needs, from the kinds it reads today", "A statement copied from a photo", "Checked again on every file you send"]],
  ["app-finds", "Models", "It builds one model of your business from them.", ["Account, buyer, item, dated price, order, invoice, payment, delivery, supplier bill, action", "How the business actually runs: who buys what, from whom, at what price, and when", "Where the work is still done by hand"]],
  ["app-build", "Builds", "It builds what your business is missing.", ["What you said was missing, built on your own data", "What it found that you didn't name, shown to you first", "Answers that trace back to the lines they came from", "Nothing sent in your name: you decide what to do with it"]],
  ["app-record", "Measures", "It shows what each thing it built has brought in.", ["Each thing built, with the day you kept it", "In your words, from the call or the app", "What each one shows on your latest files", "Counted toward a month on your own numbers"]],
];
export const PARTS = ["Account", "Buyer", "Item", "Dated price", "Order", "Invoice", "Payment", "Delivery", "Supplier bill", "Action"];
function hubrisMain(offer) {
  return `
<section class="x-word" id="top" aria-labelledby="headline">
  <div class="wrap">
    <div class="x-word-meta"><p class="x-mono">The engine</p><p class="x-mono">Read time 3 min</p><p class="x-mono">Scroll to explore</p></div>
    <h1 id="headline" class="x-word-h" data-stagger>Hubris</h1>
  </div>
  <div class="wrap x-word-screen">${reel("app-today", "The signed-in product: the owner's Today in Hubris", "x-word-reel")}</div>
</section>
<section class="x-band" id="about" aria-labelledby="about-h">
  <div class="wrap x-two x-two-top">
    <div>${label("01", "What it is")}<h2 id="about-h" class="x-h2">The engine your engineer runs on.</h2></div>
    <div><p class="x-lede">${esc(FDE)}</p><div class="x-cta">${btn("hubris-top")}</div></div>
  </div>
</section>
<section class="x-band x-raised" id="screen" aria-labelledby="screen-h">
  <div class="wrap">
    ${label("02", "The screen")}
    <h2 id="screen-h" class="x-h2">One screen. Everything it found, and why.</h2>
    <div class="x-anno" data-anno>
      <div class="x-anno-fig"><img class="x-reel" src="/assets/broll/app-today-still.jpg" alt="The signed-in product: the owner's Today, with three parts marked" width="1600" height="1000" loading="lazy">${SCREEN_PARTS.map(([k, , , x, y], i) => `<button class="x-beacon${i ? "" : " is-on"}" type="button" style="left:${x}%;top:${y}%" data-beacon="${k}" aria-label="Part ${k}">${k}</button>`).join("")}</div>
      <ol class="x-anno-list">${SCREEN_PARTS.map(([k, t, w], i) => `
        <li class="${i ? "" : "is-on"}" data-part="${k}"><button type="button" data-beacon="${k}"><span class="x-anno-k">${k}</span><b>${esc(t)}</b></button><p>${esc(w)}</p></li>`).join("")}
      </ol>
    </div>
    <p class="x-small">${esc(APP_NOTE)}</p>
  </div>
</section>
<section class="x-band" id="engine" aria-labelledby="engine-h">
  <div class="wrap">
    ${label("03", "How it works")}
    <h2 id="engine-h" class="x-h2">Connect. Model. Build. Measure.</h2>
    <ol class="x-chap">${ENGINE().map(([r, k, t, d], i) => `
      <li class="x-chap-i" data-vd>
        <div class="x-chap-head"><span class="x-ch-n">[0.${i + 1}]</span><h3>${esc(k)}</h3><p>${esc(t)}</p>
          <div class="x-vd" role="group" aria-label="Show"><button type="button" class="is-on" data-show="video" aria-pressed="true">Video</button><button type="button" data-show="details" aria-pressed="false">Details</button></div></div>
        <div class="x-chap-body"><div data-pane="video">${reel(r, `The signed-in product: Hubris ${k.toLowerCase()}`)}</div><ul class="x-arrows" data-pane="details" hidden>${d.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
      </li>`).join("")}
    </ol>
  </div>
</section>
<section class="x-band x-raised" id="parts" aria-labelledby="parts-h">
  <div class="wrap x-two x-two-top">
    <div>${label("04", "Underneath")}<h2 id="parts-h" class="x-h2">One platform underneath. Built to fit on top.</h2></div>
    <div><p class="x-lede">What you get is built around how your business runs. Underneath, every business shares one model, so what is built for one is ready for the next, and each customer makes Hubris better for the one after.</p>
    <ul class="x-parts">${PARTS.map((p, i) => `<li><span class="x-index-n">${String(i + 1).padStart(2, "0")}</span>${esc(p)}</li>`).join("")}</ul></div>
  </div>
</section>
<section class="x-band" id="data" aria-labelledby="data-h">
  <div class="wrap x-two x-two-top">
    <div>${label("05", "Your data")}<h2 id="data-h" class="x-h2">Yours. Read only inside your account.</h2></div>
    <div><p class="x-lede">${esc(QUESTIONS(offer)[0][1])} <a href="/your-data">Your data</a></p></div>
  </div>
</section>
${close(offer)}`;
}
export function hubrisBlocks() { return { "hubris-main": hubrisMain(json("data/offer.json")) }; }
