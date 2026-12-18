// The home page and the problem pages, in the enterprise language of 2026-12-17 (BRAND.md v7): a full-bleed hero on
// moving footage, one statement that fills in as it is read, an index of the problems we fix, the chapters of how it
// works beside their footage, the questions owners ask, the offer on the one light band, and two closing blocks.
//
// The founder, 2026-12-17: "make the site just like [the reference's] while still being a booking funnel at the end of
// the day ... I don't want boxiness. I don't want AI look ... I want it to look like an enterprise company with senior
// software engineers." What is taken from the reference is its structure and restraint; the words, the footage and the
// assets are our own (docs/foundation/RULES.md: no other company is named on the site).
//
// What a line here may claim is what is built (docs/foundation/COMPANY.md, "Built today"): Hubris reads invoice exports
// and spreadsheets the business already makes, and a statement copied from a photo (lib/importer.js,
// lib/photo_statement.js); it keeps lists (lib/own.js), finds accounts that went quiet or stopped an item
// (lib/rules.js), checks supplier bills and prices (lib/attack.js), drafts notes that show first (lib/agent.js
// STOP_WINDOW_HOURS), and writes every move down before it goes out and grades it after (MEASURE_AFTER_DAYS,
// HOLD_BACK). Video, stacks of paper and voice are not built and are not said. Every number on a page comes from
// data/offer.json or the code.
import { readFileSync } from "node:fs";
import { ARROW, CALL, esc } from "./site-blocks.mjs";
import { HOLD_BACK, MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../lib/agent.js";
import { COST_EXAMPLE, costOf, homeProof, promise, promiseParts, STACK } from "./pages-v2.mjs";

const root = new URL("../", import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const usd = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
const WORDS = ["no", "one", "two", "three", "four", "five", "six"];
const heldBack = () => { const k = Math.round(1 / HOLD_BACK.share); return `one account in ${WORDS[k] ?? k}`; };
const stopWindow = () => (STOP_WINDOW_HOURS === 24 ? "a day" : `${STOP_WINDOW_HOURS} hours`);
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

/* ------------------------------------------------------------------------------------------------------- home ---- */
export const HERO = {
  kicker: "Forward-deployed engineering for manufacturers, wholesalers and makers",
  head: "Your business isn't a template.",
  head2: "So we don't hand you one.",
  line: "Hubricon puts an AI engineer inside your business. It learns how you run from your own records, works alongside the software you already have, and builds what that software leaves out.",
  footage: "Footage generated for this site. Not a customer of ours.",
};
/** The statement that fills in as it is read: the problem, in the owner's week, then the answer. */
export const STATEMENT = [
  "Your systems keep the records.", "Nobody has time to read them.",
  "The account that went quiet.", "The supplier who raised a price.", "The price of yours that never moved.",
  "Hubricon reads them, and builds what your software leaves out.",
];
/** The problems we fix, each its own page. The lines are the work their systems leave them doing, not our features. */
export const PROBLEMS = [
  { slug: "accounts", n: "01", name: "Customers who stopped buying", line: "A regular goes quiet, and nobody notices until the month is over.", reel: "build", film: "dock" },
  { slug: "margin", n: "02", name: "Margin that leaks", line: "Supplier costs rise on the bills. Your prices stay where they were.", reel: "margin", film: "receiving" },
  { slug: "stock", n: "03", name: "What to order", line: "You order by feel, and find out what ran short when a customer calls.", reel: "stock", film: "scan" },
  { slug: "lists", n: "04", name: "Lists in your own words", line: "The report you keep in a spreadsheet, or in your head, every week.", reel: "intake", film: "owner" },
];
/** How it works, as chapters, each beside its footage. */
export const CHAPTERS = () => [
  ["intake", "Send what you have.", "Your invoice export, your price list, your supplier bills, a photo of a statement. The files your systems already make, in the shape they are in."],
  ["model", "It learns how you run.", "From them it builds one model of your business: every account, item, dated price, order, invoice, payment and supplier bill, and how they connect. Then it asks how you run, and what you still do by hand."],
  ["build", "It builds what's missing.", `The lists, answers and checks your software leaves out, and notes in your name. Every note shows on your screen first, and you have ${stopWindow()} to stop it. Ask for more in your own words.`],
  ["record", "Every move goes on the Record.", `Each move is written down and sealed before it goes out, then checked on your own numbers over the ${MEASURE_AFTER_DAYS} days after. About ${heldBack()} is held back, so only what beats them counts.`],
];
export const FDE = "A forward-deployed engineer (FDE) is an engineer who works inside one customer's business and builds around it. Ours is AI, so every business gets one. Hubris is the engine that does the building.";
/** What it sits beside. Kinds of system, never a company's name. */
export const ALONGSIDE = {
  head: "Alongside what you already run.",
  line: "It reads the exports your systems already make. Nothing to switch off, nothing to move.",
  in: ["Your ERP", "Your accounting", "Your CRM", "Your ordering site", "Your spreadsheets", "A photo of a statement"],
  out: ["Lists", "Answers", "Checks", "Notes in your name"],
};
/** The questions owners ask, answered as the terms and the code say (the sales manual's objection bank). */
export const QUESTIONS = (offer = json("data/offer.json")) => [
  ["Is my data safe?", "It's encrypted, and it's only ever read inside your own account. It's never sold, never used to train AI models, and never used to advise another business. You can export all of it, free, any day, and have it deleted when you ask."],
  ["AI makes things up. Why trust this?", "You shouldn't trust it blind. Its answers point back to the lines in your own invoices they came from, so you can check them, and nothing goes out in your name without showing on your screen first."],
  ["Who decides what counts toward a month?", "Your own numbers. Every move is written down with what we expect from it before it goes out, and sealed so it can't be changed after. Then it's checked on your own invoices, bills and statements. You can check every seal yourself."],
  ["Those orders would have come anyway.", `A lot of them would. So about ${heldBack()} we'd write to gets nothing from us, and only what beats them counts, at the cautious end.`],
  ["We already have software.", "Good. We work alongside it, with nothing to switch off. What it still leaves you doing by hand is what we build."],
  ["Do you take a cut?", `No. A charged month is a flat ${usd(offer.monthly_fee_usd)}, never a percentage of your revenue or of what a move brought in.`],
  ["Is there a contract?", "Month to month. You cancel online any time, and that stops every charge after it. The first payment is kept."],
  ["Will it replace my people?", "No. It does the watching nobody has time for. Your people decide what to do about it."],
];
export const OFFER7 = {
  head: "One engineer for your business. You only pay in a month that proves it.",
  fine: (offer) => `The first ${usd(offer.monthly_fee_usd)} is kept. A month that falls short is never charged. We keep working either way.`,
};
export const CLOSE = { a: "See what it would build around you.", aLine: "Thirty minutes with our team, on your own numbers.", b: "Read how it works.", bLine: "Intake, the model, the builds and how a month is counted." };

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

/** The featured tabs under the hero: the engine and the three problems that cost most, each with its footage. They
 *  turn on their own every few seconds, and stop the moment a visitor picks one. */
export const FEATURED = [
  { tab: "Hubris", k: "The engine", title: "One screen for what your systems leave out.", line: "What's waiting for you, where every number came from, and the Record of every move.", href: "/hubris", go: "Meet Hubris", reel: "screen" },
  { tab: "Customers who stopped buying", k: "Problem /0.1", title: "Find the account that went quiet, before the month is over.", line: "Measured against each account's own rhythm, with a note in your name ready for your yes.", href: "/accounts", go: "Read more", reel: "build" },
  { tab: "Margin that leaks", k: "Problem /0.2", title: "Catch the supplier's rise on the bill it came on.", line: "And the prices of yours that haven't moved since your costs did.", href: "/margin", go: "Read more", reel: "margin" },
  { tab: "What to order", k: "Problem /0.3", title: "Order from what actually sells.", line: "Each item's real pace, the day it runs out, and each supplier's measured lead time.", href: "/stock", go: "Read more", reel: "stock" },
];
/** Things an owner can ask it, each a list or an answer the code can give today. Examples, said to be. */
export const ASKED = [
  "Who stopped ordering in the last 30 days?", "Which of my prices haven't moved since my costs did?", "Who pays late, and by how many days?",
  "Which accounts stopped buying an item they used to buy?", "What did supplier bills go up by this quarter?", "Which rebates haven't we claimed?",
  "What should I order this week?", "Who are the biggest buyers of item 30-118?",
];
function featured() {
  return `
<section class="x-feat" id="featured" aria-label="Featured" data-tabs>
  <div class="wrap">
    <div class="x-tabs" role="tablist">${FEATURED.map((f, i) => `
      <button class="x-tab${i ? "" : " is-on"}" type="button" role="tab" id="ft-${i}" aria-controls="fp-${i}" aria-selected="${i ? "false" : "true"}"><span class="x-tab-bar" aria-hidden="true"><i></i></span>${esc(f.tab)}</button>`).join("")}
    </div>
    ${FEATURED.map((f, i) => `
    <div class="x-fp${i ? "" : " is-on"}" role="tabpanel" id="fp-${i}" aria-labelledby="ft-${i}"${i ? " hidden" : ""}>
      ${reel(f.reel, `An illustration: ${f.tab.toLowerCase()}`)}
      <div class="x-fp-t">
        <p class="x-mono">${esc(f.k)}</p>
        <h2 class="x-fp-h">${esc(f.title)}</h2>
        <p class="x-small">${esc(f.line)}</p>
        <a class="x-link" href="${f.href}">${esc(f.go)} ${ARROW}</a>
      </div>
    </div>`).join("")}
  </div>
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
  <div class="wrap">${label("05", "Asked of it")}<h2 id="asked-h" class="x-h2">Ask in your own words.</h2><p class="x-small">Examples of what owners ask it. Each one is a list or an answer worked out on your own invoices.</p></div>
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
function problems() {
  return `
<section class="x-band" id="problems" aria-labelledby="problems-h">
  <div class="wrap">
    ${label("02", "What it fixes")}
    <h2 id="problems-h" class="x-h2">Start with what costs you most.</h2>
    <ol class="x-index" data-peek>${PROBLEMS.map((p) => `
      <li><a href="/${p.slug}" data-reel-name="${p.reel}"><span class="x-index-n">/0.${Number(p.n)}</span><span class="x-index-t">${esc(p.name)}</span><span class="x-index-l">${esc(p.line)}</span><img class="x-index-img" src="/assets/broll/${p.film}.jpg" alt="" loading="lazy" width="160" height="100"><span class="x-index-a" aria-hidden="true">→</span></a></li>`).join("")}
    </ol>
    <div class="x-peek" aria-hidden="true">${reel("build", "", "x-peek-reel")}</div>
  </div>
</section>`;
}
function chapters() {
  return `
<section class="x-band x-raised" id="how" aria-labelledby="how-h">
  <div class="wrap">
    ${label("03", "How it works")}
    <div class="x-ch-head">
      <h2 id="how-h" class="x-h2">An engineer inside your business. Ours is AI.</h2>
      <p class="x-note">${esc(FDE)}</p>
    </div>
    <div class="x-ch">
      <ol class="x-ch-list">${CHAPTERS().map(([r, t, w], i) => `
        <li class="x-ch-item" data-chapter="${r}"><span class="x-ch-n">[0.${i + 1}]</span><h3>${esc(t)}</h3><p>${esc(w)}</p>${reel(r, `An illustration: ${t.replace(/\.$/, "").toLowerCase()}`, "x-ch-inline")}</li>`).join("")}
      </ol>
      <div class="x-ch-stage" aria-hidden="true">${CHAPTERS().map(([r], i) => reel(r, "", `x-ch-reel${i === 0 ? " is-on" : ""}" data-stage="${r}`)).join("")}</div>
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
        <h2 id="cost-h" class="x-h2">Put a number on it.</h2>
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
      ${label("07", "Questions owners ask")}
      <h2 id="faq-h" class="x-h2">Straight answers.</h2>
      <p class="x-small"><a href="/your-data">Your data</a> · <a href="/how-it-works#counted">How a month is counted</a> · <a href="/verify">Check a seal</a></p>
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
    ${label("08", "The offer")}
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
  <a class="x-block x-block-go" href="${CALL.href}" data-cta="close"><span class="x-mono">${esc(CALL.label)}</span><span class="x-block-t">${esc(CLOSE.a)}</span><span class="x-block-l">${esc(CLOSE.aLine)} ${esc(promise(offer))}</span><span class="x-block-a" aria-hidden="true">→</span></a>
  <a class="x-block" href="/how-it-works"><span class="x-mono">How it works</span><span class="x-block-t">${esc(CLOSE.b)}</span><span class="x-block-l">${esc(CLOSE.bLine)}</span><span class="x-block-a" aria-hidden="true">→</span></a>
</section>`;
}

export function homeBlocks7() {
  const offer = json("data/offer.json");
  return {
    "home-main": [hero(offer), featured(), statement(), problems(), imageBand(), chapters(), alongside(), marquee(), cost(), questions(offer), offerBand(offer), homeProof(), close(offer)].join("\n"),
    "home-description": `${HERO.line} ${promise(offer)}`,
  };
}

/* -------------------------------------------------------------------------------------------- problem pages ---- */
/** Each problem's own page: the title and one sentence, the problem in their week, what Hubris builds for it (each a
 *  thing the code does), the files it needs, what counts toward a month, and the way in. */
export const PROBLEM_PAGES = (offer = json("data/offer.json")) => ({
  accounts: {
    title: "Customers who stopped buying.",
    lede: "A regular account goes quiet, or stops buying one item it always bought. Nobody notices until the month is over, and by then they buy it somewhere else.",
    week: ["You find out from the sales total, weeks later.", "Your system shows what was ordered, never what wasn't.", "Someone means to call them. Nobody has the list."],
    builds: [
      "Accounts that went quiet, measured against each one's own rhythm, not a fixed number of days.",
      "Accounts that stopped buying an item they used to buy, while they still buy everything else.",
      "What each one usually buys, how often, and when they last did.",
      "Items an account's peers buy that it doesn't buy yet.",
      `A note in your name for each, written for that account. It shows on your screen first, and you have ${stopWindow()} to stop it.`,
    ],
    needs: "Your invoice export: the date, the account, the item and the amount on every line. Two years is best; one is enough to start.",
    counts: `Orders won back above what would have come anyway count as sales. About ${heldBack()} like them is held back with no note, so only what beats them counts.`,
  },
  margin: {
    title: "Margin that leaks.",
    lede: "Suppliers raise prices a little at a time, on bills nobody compares. Your own prices stay where they were set. Rebates you've earned go unclaimed.",
    week: ["Costs went up, and the price list didn't.", "Every bill gets paid. Nobody checks it against the last one.", "The rebate paperwork is a job for later."],
    builds: [
      "Every supplier price rise, item by item, caught from the bills as they come in.",
      "Your prices that haven't moved since your costs did, account by account.",
      "Rebates you've qualified for and haven't claimed.",
      "Which accounts cost you the most to serve, against what they buy.",
      "Who pays late, and what the wait costs you.",
    ],
    needs: "Your invoice export and your supplier bills. For rebates, the rebate terms; for late payers, the dates invoices were paid.",
    counts: "A supplier's rise caught, a rebate claimed, a tool you stopped paying for and a higher price actually paid all count. A slow payer's wait counts at the cost of the cash, 5% a year.",
  },
  stock: {
    title: "What to order.",
    lede: "You order by feel or by habit, and find out what ran short when a customer calls for it. Meanwhile cash sits in what doesn't move.",
    week: ["The reorder points were typed in once, years ago.", "The supplier quotes three weeks. It takes five.", "Someone walks the shelves before every order."],
    builds: [
      "Each item's real pace a week, and whether it's selling faster, slower or has stopped.",
      "What's on hand, the day each item runs out at that pace, and which are running low.",
      "Each supplier's lead time measured from your own purchase orders, beside the one it quotes.",
      "A draft order for each supplier, for you to send yourself.",
    ],
    needs: "Your invoice export, one stock count and your supplier bills. For lead times, purchase orders with the day ordered and the day received.",
    counts: `Stock work is part of the engineer you already pay for. It isn't counted toward a month's ${usd(offer.proven_to_charge_usd)}, because a shortage that didn't happen can't be measured.`,
  },
  lists: {
    title: "Lists in your own words.",
    lede: "Every business has the report it rebuilds by hand each week: in a spreadsheet, on a printout, or in someone's head.",
    week: ["Monday morning starts with an export and a spreadsheet.", "The one person who knows how it's done is out.", "The software has a report builder nobody has time to learn."],
    builds: [
      "Say the list you want in plain words, and on which days.",
      "It's worked out on your own invoices, and checked again on every file you send.",
      "Answers to questions about your numbers, pointing back to the lines they came from.",
      "Kept on your screen, ready when you are.",
    ],
    needs: "Your invoice export. Anything else a list needs, it asks for by name.",
    counts: "A list is part of the engineer you already pay for. What counts toward a month is a sale or a saving it leads to, on your own numbers.",
  },
});

function problemMain(slug, offer) {
  const p = PROBLEM_PAGES(offer)[slug], meta = PROBLEMS.find((x) => x.slug === slug);
  const others = PROBLEMS.filter((x) => x.slug !== slug);
  return `
<section class="x-band x-ptop" id="top" aria-labelledby="headline">
  <div class="wrap">
    <p class="x-crumb"><a href="/#problems">What it fixes</a><span aria-hidden="true">/</span><span>${meta.n}</span></p>
    <div class="x-ptop-in">
      <h1 id="headline">${esc(p.title)}</h1>
      <div>
        <p class="x-lede">${esc(p.lede)}</p>
        <div class="x-cta">${btn("problem-top")}</div>
      </div>
    </div>
  </div>
</section>
<section class="x-film" aria-label="Footage">${reel(meta.film, `Footage: ${meta.name.toLowerCase()}`, "x-film-reel")}<p class="wrap x-film-note">${esc(FILM_NOTE)}</p></section>
<nav class="x-sub" aria-label="On this page"><div class="wrap"><a href="#week">The problem</a><a href="#builds">What it builds</a><a href="#needs">What it needs</a><a href="#counts">What counts</a></div></nav>
<section class="x-band" id="week" aria-labelledby="week-h">
  <div class="wrap">
    ${label("01", "The problem")}
    <h2 id="week-h" class="x-h2">Your week, as it is.</h2>
    <ul class="x-said">${p.week.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>
  </div>
</section>
<section class="x-band x-raised" id="builds" aria-labelledby="builds-h">
  <div class="wrap x-two x-two-top">
    <div>
      ${label("02", "What it builds")}
      <h2 id="builds-h" class="x-h2">What your engineer builds for it.</h2>
      <ul class="x-arrows">${p.builds.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
    </div>
    <figure class="x-fig">${reel(meta.reel, `An illustration: ${meta.name.toLowerCase()}`)}<figcaption>An illustration on invented records.</figcaption></figure>
  </div>
</section>
<section class="x-band" id="needs" aria-labelledby="needs-h">
  <div class="wrap x-two x-two-top">
    <div>${label("03", "What it needs")}<h2 id="needs-h" class="x-h2">What it needs from you.</h2></div>
    <p class="x-lede">${esc(p.needs)} <a href="/your-data">How your data is kept</a></p>
  </div>
</section>
<section class="x-band x-raised" id="counts" aria-labelledby="counts-h">
  <div class="wrap x-two x-two-top">
    <div>${label("04", "What counts")}<h2 id="counts-h" class="x-h2">What counts toward a month.</h2></div>
    <div><p class="x-lede">${esc(p.counts)}</p>${pledge(offer)}</div>
  </div>
</section>
<section class="x-band" id="more" aria-labelledby="more-h">
  <div class="wrap">
    ${label("05", "Also fixed")}
    <h2 id="more-h" class="x-h2 x-sr">Other problems it fixes</h2>
    <ol class="x-index">${others.map((o) => `
      <li><a href="/${o.slug}"><span class="x-index-n">/0.${Number(o.n)}</span><span class="x-index-t">${esc(o.name)}</span><span class="x-index-l">${esc(o.line)}</span><span class="x-index-a" aria-hidden="true">→</span></a></li>`).join("")}
    </ol>
  </div>
</section>
${close(offer)}`;
}

export function problemBlocks() {
  const offer = json("data/offer.json");
  return Object.fromEntries(PROBLEMS.map((p) => [`problem-${p.slug}`, problemMain(p.slug, offer)]));
}

/* ------------------------------------------------------------------------------------------------ /hubris ---- */
/** The engine's own page, in the reference's product-page form: the name set across the page over the product, a
 *  screen with its parts marked, the engine in chapters with the footage or the details, the parts every customer's
 *  system is built from, and what the owner can order built today. */
export const SCREEN_PARTS = [
  ["A", "What's waiting for you", "Every list, note, price and check that needs you, in one column. Nothing in your name goes out without showing here first.", 18, 30],
  ["B", "Where every number came from", "Open any move and see why, the invoice and bill lines it rests on, and the draft itself.", 54, 22],
  ["C", "The Record", "Each move written down and sealed before it goes out, then graded on your own numbers.", 86, 30],
];
export const ENGINE = () => [
  ["intake", "Reads", "It reads the files your systems already make.", ["Invoice exports and spreadsheets, in the columns you have", "Supplier bills, purchase orders and payment dates, when a job needs them", "A statement copied from a photo", "Checked again on every file you send"]],
  ["model", "Models", "It builds one model of your business from them.", ["Account, buyer, item, dated price, order, invoice, payment, delivery, supplier bill, move", "Each account's own rhythm: what it buys, how often, at what price", "The same model for every customer, so what is built for one is built for all"]],
  ["build", "Builds", "It builds what your software leaves out.", ["Lists kept on your screen on the days you choose", "Answers that point back to the lines they came from", `Notes in your name that show first, with ${stopWindow()} to stop them`, "Checks on bills, prices, rebates and late payers"]],
  ["record", "Proves", "It proves each move on your own numbers.", ["Written down and sealed before it goes out.", `Graded on your invoices over the ${MEASURE_AFTER_DAYS} days after.`, `About ${heldBack()} held back, so only what beats them counts.`, "Every seal checkable by anyone, without us."]],
];
export const PARTS = ["Account", "Buyer", "Item", "Dated price", "Order", "Invoice", "Payment", "Delivery", "Supplier bill", "Move"];
function hubrisMain(offer) {
  return `
<section class="x-word" id="top" aria-labelledby="headline">
  <div class="wrap">
    <div class="x-word-meta"><p class="x-mono">The engine</p><p class="x-mono">Read time 3 min</p><p class="x-mono">Scroll to explore</p></div>
    <h1 id="headline" class="x-word-h" data-stagger>Hubris</h1>
  </div>
  <div class="wrap x-word-screen">${reel("screen", "An illustration: the owner's screen in Hubris", "x-word-reel")}</div>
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
      <div class="x-anno-fig">${reel("screen", "An illustration: the owner's screen, with three parts marked")}${SCREEN_PARTS.map(([k, , , x, y], i) => `<button class="x-beacon${i ? "" : " is-on"}" type="button" style="left:${x}%;top:${y}%" data-beacon="${k}" aria-label="Part ${k}">${k}</button>`).join("")}</div>
      <ol class="x-anno-list">${SCREEN_PARTS.map(([k, t, w], i) => `
        <li class="${i ? "" : "is-on"}" data-part="${k}"><button type="button" data-beacon="${k}"><span class="x-anno-k">${k}</span><b>${esc(t)}</b></button><p>${esc(w)}</p></li>`).join("")}
      </ol>
    </div>
    <p class="x-small">An illustration on invented records.</p>
  </div>
</section>
<section class="x-band" id="engine" aria-labelledby="engine-h">
  <div class="wrap">
    ${label("03", "How it works")}
    <h2 id="engine-h" class="x-h2">Reads. Models. Builds. Proves.</h2>
    <ol class="x-chap">${ENGINE().map(([r, k, t, d], i) => `
      <li class="x-chap-i" data-vd>
        <div class="x-chap-head"><span class="x-ch-n">[0.${i + 1}]</span><h3>${esc(k)}</h3><p>${esc(t)}</p>
          <div class="x-vd" role="group" aria-label="Show"><button type="button" class="is-on" data-show="video" aria-pressed="true">Video</button><button type="button" data-show="details" aria-pressed="false">Details</button></div></div>
        <div class="x-chap-body"><div data-pane="video">${reel(r, `An illustration: Hubris ${k.toLowerCase()}`)}</div><ul class="x-arrows" data-pane="details" hidden>${d.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
      </li>`).join("")}
    </ol>
  </div>
</section>
<section class="x-band x-raised" id="parts" aria-labelledby="parts-h">
  <div class="wrap x-two x-two-top">
    <div>${label("04", "The one rule")}<h2 id="parts-h" class="x-h2">Built for you from parts built for everyone.</h2></div>
    <div><p class="x-lede">Hubris builds every customer's system from one shared model and a fixed set of parts. A request no part can serve is built once, for every customer. So each one makes it better for the next.</p>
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
