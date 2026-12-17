// The public pages' own blocks (the overhaul of 2026-12-15): the home page, /offer and /how-it-works.
//
// One offer, said the same way on every page (the founder's "Hubricon.com: full public-site overhaul"):
//   the problem     every business has its own problems, and every software company sells it the same template
//   the mechanism   Hubricon deploys an AI forward-deployed engineer (FDE); Hubris is the engine that builds
//   the outcome     time and money back
//   the terms       data/offer.json: the first fee starts it; after that, only a month that brought the amount is paid
//
// What a line here may claim is what is built (the honesty rules, HUBRICON.md): Hubris reads the invoice export a
// business's books already make; its first lists are ready the first morning (lib/own_propose.js); an owner asks for
// more in their own words through the AI app they already use (lib/mcp/, lib/owner_mcp.js), built from shared parts on
// their own files; every note in their name shows on their Today first (lib/agent.js STOP_WINDOW_HOURS); every move is
// written down before it goes out and checked on their own numbers after (MEASURE_AFTER_DAYS); about one account in
// four is held back to see what comes back anyway (HOLD_BACK). The engineer is AI and the copy says so: nothing here
// implies a person moves into anyone's office. No number is typed into a page: scripts/build-pages.mjs bakes these
// blocks between <!-- build:NAME --> markers, and the figures are data/offer.json's and the code's.
import { readFileSync } from "node:fs";
import * as V from "./visuals.mjs";
import { ARROW, CALL, esc } from "./site-blocks.mjs";
import { HOLD_BACK, MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../lib/agent.js";
import { importInvoices } from "../lib/importer.js";
import { DEFAULT_BACK } from "../lib/hindsight.js";
import { foundModel } from "../lib/found.js";
import { PREFIX as HENDERSON } from "./fixtures/henderson/make.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));
export const n = (v) => Math.round(v).toLocaleString("en-US");
const usd = (v) => `$${n(v)}`;
const WORDS = ["no", "one", "two", "three", "four", "five", "six"];

/** The promise, as data/offer.json's figures say it: the line every page, the demo, the emails and the terms carry. */
export const promise = (offer = json("data/offer.json")) =>
  `Your first ${usd(offer.monthly_fee_usd)} starts it. After that, you only pay in a month we've brought you ${usd(offer.proven_to_charge_usd)} in sales or savings.`;
/** The promise in two parts, for where it is set large: the part a visitor pays, then the part we carry. */
export const promiseParts = (offer = json("data/offer.json")) => [
  `${usd(offer.monthly_fee_usd)} starts it.`,
  `After that, you only pay in a month we've brought you ${usd(offer.proven_to_charge_usd)} in sales or savings.`,
];
const cta = (where, cls = "btn btn-lg") => `<a class="${cls}" href="${CALL.href}" data-cta="${where}">${esc(CALL.label)} ${ARROW}</a>`;
/** The risk reversal, set large: the strongest line of the offer, never small grey text under a button. */
const pledge = (offer, cls = "") => {
  const [a, b] = promiseParts(offer);
  return `<p class="pledge${cls ? ` ${cls}` : ""}"><b>${esc(a)}</b> ${esc(b)}</p>`;
};
/** A headline with its one key word in the accent. */
const keyed = (line, key) => esc(line).replace(esc(key), `<em class="key">${esc(key)}</em>`);
const stopWindow = () => (STOP_WINDOW_HOURS === 24 ? "a day" : `${STOP_WINDOW_HOURS} hours`);
const heldBack = () => { const k = Math.round(1 / HOLD_BACK.share); return `one account in ${WORDS[k] ?? k}`; };

/* ------------------------------------------------------------------------- home ---- */
export const HOME = {
  // the hero: the outcome, its key word in blue; then the mechanism in one line
  head: "Your business isn't a template. Stop paying for one.",
  key: "template",
  line: "Hubricon puts an AI engineer inside your business. It learns how you run, then builds the tools your software never had.",
  // the diagnosis: the reader's own words first
  diagHead: "You bought the software. You still do the work by hand.",
  diagKey: "by hand",
  said: ["It almost does what we need.", "We'd have to change how we work.", "I'll just keep the spreadsheet."],
  diag: "Template software is built once and sold to everyone. So you pay for screens made for someone else, bend how you work to fit them, and still do the part that's yours by hand. When you ask for more, the answer is a higher plan and a builder you have no time to learn.",
  // how it works
  howHead: "An engineer that works inside your business. Ours is AI.",
  howKey: "inside your business",
  fde: "A forward-deployed engineer (FDE) is an engineer who works inside one customer's business and builds around it. Ours is AI, so every client gets one. Hubris is the engine that does the building.",
  // the offer
  offerHead: "The offer: an engineer for your business.",
  offerKey: "your business",
  whyHead: "Why a template company can't offer this.",
  why: "Its software is the same for every customer, so it can't say what it will do for you. Ours is built on your own numbers, so we can count what it brought you, and charge only when it did.",
  // check it yourself: proof of method a visitor can test with their own hands
  checkHead: "Don't take our word for it. Check it.",
  checkKey: "Check it.",
  // the close
  closeHead: "Say what your software leaves out. We build it.",
  closeKey: "We build it.",
};
/** Template software against Hubricon, row by row. */
export const VERSUS = (offer = json("data/offer.json")) => [
  ["The same screens for every customer.", "Built from your own invoices: your accounts, your items, your prices."],
  ["You change how you work to fit it.", "It changes to fit how you work."],
  ["Need more? A higher plan, and a builder you run yourself.", `Need more? Say it in your own words. It's in the ${usd(offer.monthly_fee_usd)}.`],
  ["What it leaves out stays your job, by hand.", "What it leaves out is what we build."],
  ["You pay every month, whatever it did for you.", `After the first ${usd(offer.monthly_fee_usd)}, you only pay in a month it brought you ${usd(offer.proven_to_charge_usd)}.`],
];
/** What the engineer does, in three steps. */
export const STEPS = [
  ["It moves in.", "It reads your invoices: your accounts, your items, your prices, who buys what and when."],
  ["It finds the work that should run itself.", "Where your software makes you work its way, or leaves you doing it by hand."],
  ["It builds it.", "Around you, on your own numbers. Ask for more any time, in your own words."],
];
/** The stack: what the first fee buys, each line something that is built. */
export const STACK = () => [
  ["Your own AI engineer", "Deployed in your business from day one. It learns how you run from your own invoices."],
  ["Your first tools, the first morning", "The lists you asked for at the demo, worked out on your numbers with today's names."],
  ["New builds whenever you ask", "Say what you need in your own words. It's in the price."],
  ["Nothing sent without you", `Every note in your name shows on your screen first. You have ${stopWindow()} to stop it, or it waits for your yes.`],
  ["A Record of every dollar", `Each move is written down before it goes out, then checked on your own numbers over the ${MEASURE_AFTER_DAYS} days after.`],
  ["Cancel online", "Two clicks. Nothing more is charged after."],
];

/** Check it yourself: what a visitor can test with their own hands, each card something built today.
 *  Its own history (lib/hindsight.js: the invoices cut back DEFAULT_BACK days, the rules' names that day, then what the
 *  file shows after) and the Record checked without us (/verify, which also runs on an invented example). The rules in
 *  writing are already linked from the offer band (/how-it-works#counted). Proof of method: each card is something a
 *  visitor can run, and the home page stays under its word cap. */
export const CHECKS = () => [
  ["Test it on your own history.", `Your engineer can read your invoices as they stood ${DEFAULT_BACK} days ago, and show what each account it flagged did next.`, null],
  ["Check a Record without us.", "Your own browser checks every entry again. Try the example.", ["/verify", "Check a Record"]],
];

/** The hero's picture: the engineer asks, the owner answers in their own words, and the tool it builds shows. An
 *  illustration, labelled so: no customer is named and no result is shown. */
export function heroFigure() {
  const row = (w1, w2) => `<li><span class="sk" style="width:${w1}%"></span><span class="sk sk-2" style="width:${w2}%"></span></li>`;
  return `
<figure class="hero-fig" aria-label="An illustration: the engineer asks how you work, and builds the tool you describe">
  <div class="hf-win">
    <p class="hf-bar"><span class="hf-dot"></span><span class="hf-dot"></span><span class="hf-dot"></span><span class="mono">Your engineer</span></p>
    <div class="hf-chat">
      <p class="hf-q"><span class="hf-who">Hubricon</span>What do you still do by hand every week?</p>
      <p class="hf-a"><span class="hf-who">You</span>Every Monday I go through invoices to see who stopped ordering fryer oil.</p>
      <p class="hf-q"><span class="hf-who">Hubricon</span>Built. It is on your screen every Monday, worked out from your invoices.</p>
    </div>
    <div class="hf-tool">
      <p class="hf-tool-k"><span class="mono">Built for you</span><span class="hf-new">New</span></p>
      <p class="hf-tool-t">Fryer oil: who stopped ordering</p>
      <ul class="hf-rows" aria-hidden="true">${row(46, 22)}${row(58, 18)}${row(38, 26)}</ul>
      <p class="hf-tool-f"><span>Account</span><span>Last order</span></p>
    </div>
  </div>
  <figcaption><span class="label label-box">Illustration</span></figcaption>
</figure>`;
}

/** Proof, kept off the page until it exists: data/proof.json's `live` and at least one item a client consented to,
 *  with its date. Until then the block is empty and nothing on the page speaks of it. */
export function homeProof(proof = json("data/proof.json")) {
  const items = (proof.items ?? []).filter((i) => i.client && i.quote && /^\d{4}-\d{2}-\d{2}$/.test(i.consent_on ?? ""));
  if (!proof.live || !items.length) return "";
  return `
<section class="band band-light" id="proof" aria-labelledby="proof-h">
  <div class="wrap">
    <h2 id="proof-h">${esc(proof.head)}</h2>
    <div class="proof-grid">${items.map((i) => `
      <figure class="proof-card"><blockquote>${esc(i.quote)}</blockquote><figcaption><b>${esc(i.client)}</b>${i.role ? `, ${esc(i.role)}` : ""}<span>Their words, published with their consent on ${esc(i.consent_on)}.</span></figcaption></figure>`).join("")}
    </div>
  </div>
</section>`;
}

export function homeBlocks() {
  const offer = json("data/offer.json");
  const fee = usd(offer.monthly_fee_usd);
  const description = `${HOME.line} ${promise(offer)}`;
  return {
    blocks: {
      "home-hero": `
<div class="wrap hero-grid">
  <div class="hero-copy">
    <h1 id="headline">${keyed(HOME.head, HOME.key)}</h1>
    <p class="lede">${esc(HOME.line)}</p>
    <div class="cta">${cta("hero")}</div>
    ${pledge(offer)}
  </div>${heroFigure()}
</div>`,
      "home-diagnosis": `
<section class="band band-white" id="diagnosis" aria-labelledby="diagnosis-h">
  <div class="wrap">
    <div class="diag-head">
      <ul class="said" aria-label="What you have said about your software">${HOME.said.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      <h2 id="diagnosis-h">${keyed(HOME.diagHead, HOME.diagKey)}</h2>
      <p class="lede">${esc(HOME.diag)}</p>
    </div>
    <div class="vs" role="table" aria-label="Template software against Hubricon">
      <div class="vs-head" role="row"><span role="columnheader">Template software</span><span role="columnheader">Hubricon</span></div>${VERSUS(offer).map(([t, u]) => `
      <div class="vs-row" role="row"><span role="cell">${esc(t)}</span><span role="cell">${esc(u)}</span></div>`).join("")}
    </div>
  </div>
</section>`,
      "home-how": `
<section class="band band-light" id="how" aria-labelledby="how-h">
  <div class="wrap">
    <h2 id="how-h">${keyed(HOME.howHead, HOME.howKey)}</h2>
    <ol class="steps">${STEPS.map(([t, w], i) => `
      <li><span class="step-n" aria-hidden="true">${i + 1}</span><h3>${esc(t)}</h3><p>${esc(w)}</p></li>`).join("")}
    </ol>
    <p class="fde-note">${esc(HOME.fde)} <a href="/how-it-works">How it works ${ARROW}</a></p>
  </div>
</section>`,
      "home-offer": `
<section class="band night offer-band" id="offer" aria-labelledby="offer-h">
  <div class="wrap">
    <h2 id="offer-h">${keyed(HOME.offerHead, HOME.offerKey)}</h2>
    <div class="offer-grid">
      <ul class="stack">${STACK().map(([t, w]) => `
        <li><b>${esc(t)}</b><span>${esc(w)}</span></li>`).join("")}
      </ul>
      <div class="offer-side">
        <p class="offer-k mono">What it costs</p>
        ${pledge(offer, "pledge-xl")}
        <div class="cta">${cta("offer-band")}</div>
        <p class="offer-fine">The first ${fee} is kept. A month that falls short is never charged. <a href="/how-it-works#counted">How the ${usd(offer.proven_to_charge_usd)} is counted</a></p>
      </div>
    </div>
    <div class="why">
      <h3>${esc(HOME.whyHead)}</h3>
      <p>${esc(HOME.why)}</p>
    </div>
  </div>
</section>`,
      "home-check": `
<section class="band band-white" id="check" aria-labelledby="check-h">
  <div class="wrap">
    <h2 id="check-h">${keyed(HOME.checkHead, HOME.checkKey)}</h2>
    <ul class="checks">${CHECKS().map(([t, w, a]) => `
      <li><h3>${esc(t)}</h3><p>${esc(w)}</p>${a ? `<a href="${a[0]}">${esc(a[1])} ${ARROW}</a>` : ""}</li>`).join("")}
    </ul>
  </div>
</section>`,
      "home-proof": homeProof(),
      "home-close": `
<section class="band band-light close-band" id="close" aria-labelledby="close-h">
  <div class="wrap">
    <h2 id="close-h">${keyed(HOME.closeHead, HOME.closeKey)}</h2>
    <p class="lede">${esc(promise(offer))} Cancel online.</p>
    <div class="cta">${cta("close")}</div>
  </div>
</section>`,
      "home-jsonld": `<script type="application/ld+json">
${JSON.stringify({
        "@context": "https://schema.org", "@type": "Organization", name: "Hubricon", url: "https://www.hubricon.com/",
        logo: "https://www.hubricon.com/icon-512.png", description,
        makesOffer: { "@type": "Offer", name: "An AI forward-deployed engineer for your business", price: String(offer.monthly_fee_usd), priceCurrency: "USD", description: promise(offer) },
      }, null, 2)}
</script>`,
    },
    fill: { offer_fee: fee, charge_line: esc(offer.charge_line), promise: esc(promise(offer)), proven: usd(offer.proven_to_charge_usd) },
  };
}

/* ----------------------------------------------------------------------- /offer ---- */
export const OFFER = {
  head: "One offer. An engineer for your business.",
  key: "your business",
  line: "An AI engineer that learns how you run and builds the tools your software never had. You pay to start. After that, you pay only when it pays.",
  monthsHead: "What you pay, month by month.",
  neverHead: "What it never does.",
  close: "See what we would build for you.",
  closeKey: "for you",
};
/** What it never does, each as the terms say it. */
export const NEVER = () => [
  ["Change your books.", "It has no sign-in to your bank or your accounting. It reads the files you send."],
  ["Send in your name without showing you.", `Every note waits on your screen. Outside the rules you set, it waits for your yes. Inside them, you have ${stopWindow()} to stop it.`],
  ["Charge for a month that fell short.", "A month that has not brought you the amount is not charged, then or later."],
];
/** The price, month by month: what happens today, each month after, and the two ways a month can end. */
export function months(offer = json("data/offer.json")) {
  const fee = usd(offer.monthly_fee_usd), proven = usd(offer.proven_to_charge_usd);
  return [
    ["Today", `You pay ${fee}. It starts everything, and it is kept.`],
    [`Every ${offer.month_days} days after`, "Your engineer builds and makes its moves. Each one is checked on your own numbers."],
    [`A month reaches ${proven}`, `You pay ${fee} for that month, once.`],
    [`A month falls short`, "You pay nothing for it. Not then, not later."],
  ];
}
export function offerFaq(offer = json("data/offer.json")) {
  const fee = usd(offer.monthly_fee_usd), proven = usd(offer.proven_to_charge_usd);
  return [
    ["cost", "What does it cost?", `${fee} when you sign. That starts it, and it is kept. After that, a month is charged ${fee} only once the moves made in it have brought you ${proven} in sales or savings on your own numbers. <a href="/terms">The terms</a>.`],
    ["short", "What if a month falls short?", `You are not charged for it. A month is decided once its moves are checked, and by day ${offer.month_decided_day} after it began at the latest. We keep working either way.`],
    ["refund", "Is the first payment refunded?", `No. The first ${fee} pays for the first month and is kept. Every month after it is paid only when it has brought you ${proven}.`],
    ["cancel", "How do I cancel?", "Online, under Your plan in your app, in two clicks. Nothing more is charged after."],
    ["switch", "Do I have to switch everything at once?", "No. It starts from one file: the invoice export your books already make. Nothing else has to change on day one. You drop a tool when what we built does its job."],
    ["ai", "Is the engineer a person?", "No. It is AI: software we call Hubris. Our team runs your demo and answers when you write. The building is done by Hubris."],
  ];
}
const folds = (qs, open) => qs.map(([k, q, a]) => `
      <details class="fold" data-q="${k}"${k === open ? " open" : ""}><summary>${q}</summary>
        <div class="fold-body"><p>${a}</p></div></details>`).join("") + "\n    ";
const neverBlock = (id) => `
    <h2 id="${id}">${esc(OFFER.neverHead)}</h2>
    <ul class="never">${NEVER().map(([t, w]) => `
      <li><b>${esc(t)}</b><span>${esc(w)}</span></li>`).join("")}
    </ul>`;
const closeBlock = (where, offer, head = OFFER.close, key = OFFER.closeKey) => `
    <h2 id="close-h">${keyed(head, key)}</h2>
    <p class="lede">${esc(promise(offer))} Cancel online.</p>
    <div class="cta">${cta(where)}</div>`;

export function offerBlocks() {
  const offer = json("data/offer.json");
  return {
    "offer-hero": `
<div class="wrap hero-solo">
  <p class="eyebrow mono">The offer</p>
  <h1 id="offer-h">${keyed(OFFER.head, OFFER.key)}</h1>
  <p class="lede">${esc(OFFER.line)}</p>
  ${pledge(offer)}
  <div class="cta">${cta("offer")}</div>
</div>`,
    "offer-gets": `
    <h2 id="included-h">What you get.</h2>
    <ul class="stack stack-light">${STACK().map(([t, w]) => `
      <li><b>${esc(t)}</b><span>${esc(w)}</span></li>`).join("")}
    </ul>`,
    "offer-months": `
    <h2 id="months-h">${esc(OFFER.monthsHead)}</h2>
    <ol class="months">${months(offer).map(([k, t], i) => `
      <li${i > 1 ? ' class="is-fork"' : ""}><span class="mono">${esc(k)}</span><b>${esc(t)}</b></li>`).join("")}
    </ol>
    <p class="offer-fine"><a href="/how-it-works#counted">How the ${usd(offer.proven_to_charge_usd)} is counted ${ARROW}</a></p>`,
    "offer-never": neverBlock("never-h"),
    "offer-faq": folds(offerFaq(offer), "cost"),
    "offer-close": closeBlock("offer-close", offer),
  };
}

/* --------------------------------------------------------------- /how-it-works ---- */
export const HOW = {
  head: "How your engineer gets to work.",
  key: "your engineer",
  line: "It starts from one file you already have, and it is working by the first morning.",
  countedHead: "How the $1,000 is counted.",
  close: "See what we would build for you.",
};
/** From the demo to what you keep: each step says only what is built. */
export const HOW_STEPS = [
  ["The demo, with our team.", "Twenty minutes. You say how you run and what your software leaves out. We show the first thing we would build for you."],
  ["You send one file.", "The invoice export your books already make. Your engineer reads it: every account, every item, every price."],
  ["Your first tools, the first morning.", "The lists you asked for, worked out on your own numbers with today's names. Keep the ones you want with a tap."],
  ["You ask for more, in your own words.", "Connect the AI app you already use and say what you need. Hubris builds it on your invoices. Keep it, or take it out."],
];
/** What counts toward a month's amount, as the terms say it (terms.html, "What counts toward a month"). */
export const COUNTS = {
  sales: ["Orders won back, above what would have come anyway.", "An item a customer starts buying again.", "A product sold to an account that did not buy it before.", "A higher price a customer actually paid."],
  savings: ["A supplier's price rise caught.", "A rebate claimed.", "A tool you cancelled.", "A delivery that costs less to make.", "Cash a slow payer kept waiting, paid sooner. Its cost is counted at 5% a year."],
};
export function countedRules(offer = json("data/offer.json")) {
  return [
    ["Written down first.", "Every move is written into your Record, with what we expect from it, before it goes out."],
    ["Checked on your own numbers.", `We read your invoices again over the ${MEASURE_AFTER_DAYS} days after. What happened is what counts, not what we expected.`],
    ["Only what we caused.", `About ${heldBack()} gets no note from us for ${HOLD_BACK.days} days. What those accounts do on their own is taken off what we count.`],
    ["Counted once, at the low end.", "One invoice line counts toward one move. When the figure is a range, we count the low end."],
    ["Yours to check.", `Your Record shows every move and its numbers. You can <a href="/verify">check it yourself</a>, without us.`],
  ];
}
export function howFaq(offer = json("data/offer.json")) {
  return [
    ["file", "What do you need from me?", `One file to start: the invoice export your books already make. No sign-in to your bank or your accounting. <a href="/your-data">What we can see, and what we can't</a>.`],
    ["ai", "Do I need an AI app of my own?", "No. Your first lists are ready the first morning without one, and you keep them with a tap. If you use an AI app, you connect it and ask for more in your own words."],
    ["build", "What can I ask it to build?", "What your software leaves out. For example: a list every Monday of anyone who buys fryer oil and hasn't in two weeks. It is worked out fresh from your files each time."],
    ["person", "Is the engineer a person?", "No. It is AI: software we call Hubris. Our team runs your demo and answers when you write."],
    ["wrong", "What if it gets something wrong?", `Nothing goes out in your name without showing on your screen first. And a month that has not brought you ${usd(offer.proven_to_charge_usd)} is not charged.`],
  ];
}
export function howBlocks() {
  const offer = json("data/offer.json");
  const list = (items) => `<ul>${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
  return {
    "how-hero": `
<div class="wrap hero-solo">
  <p class="eyebrow mono">How it works</p>
  <h1 id="hw-h">${keyed(HOW.head, HOW.key)}</h1>
  <p class="lede">${esc(HOW.line)} ${esc(HOME.fde)}</p>
  <div class="cta">${cta("how-hero")}</div>
  ${pledge(offer)}
</div>`,
    "how-steps": `
    <h2 id="steps-h">From the demo to your first tools.</h2>
    <ol class="steps steps-4">${HOW_STEPS.map(([t, w], i) => `
      <li><span class="step-n" aria-hidden="true">${i + 1}</span><h3>${esc(t)}</h3><p>${esc(w)}</p></li>`).join("")}
    </ol>`,
    "how-never": neverBlock("never-h"),
    "how-counted": `
    <p class="eyebrow mono">Behind the promise</p>
    <h2 id="counted-h">${esc(HOW.countedHead.replace("$1,000", usd(offer.proven_to_charge_usd)))}</h2>
    <p class="lede">${esc(promise(offer))} Here is exactly what "brought you" means.</p>
    <div class="counts">
      <div class="counts-col"><h3>A sale counts when it is</h3>${list(COUNTS.sales)}</div>
      <div class="counts-col"><h3>A saving counts when it is</h3>${list(COUNTS.savings)}</div>
    </div>
    <ol class="rules">${countedRules(offer).map(([t, w]) => `
      <li><b>${esc(t)}</b><span>${w}</span></li>`).join("")}
    </ol>
    <p class="offer-fine">A month is decided once its moves are checked, and by day ${offer.month_decided_day} after it began at the latest. Reached ${usd(offer.proven_to_charge_usd)}: you pay ${usd(offer.monthly_fee_usd)} for it, once. Short: you pay nothing for it. <a href="/terms#card-counts">The same rules, in the terms</a>.</p>`,
    "how-faq": folds(howFaq(offer), "file"),
    "how-close": closeBlock("how", offer, HOW.close, OFFER.closeKey),
  };
}

/* ----------------------------------------------------------------------- /start ---- */
// /start is no longer a page a visitor finds: bare /start redirects to /book (vercel.json). It stays for one thing,
// the link in a booked call's invite that adds an invoice export to that call (/start?meet=<token>), so its first
// screen keeps its picture of what an export becomes, on the invented sample file.
const START_CHIP = { slipping: "late", lapsed: "quiet", stale_price: "price", slow_payer: "terms" };
export function startExample() {
  const rows = importInvoices(read(`scripts/fixtures/henderson/${HENDERSON}invoice-lines.csv`)).rows;
  const found = foundModel(rows, { file: "henderson-invoices.csv" });
  const span = Math.round((Date.parse(rows.at(-1).when) - Date.parse(rows[0].when)) / 864e5 / (365.25 / 12));
  return { rows, found, months: span };
}
export function startBlocks() {
  const { rows, found, months: span } = startExample();
  if (found.top.length < 3) throw new Error("start example: the sample invoice export shows fewer than three finds");
  const plain = (tag) => tag.charAt(0) + tag.slice(1).toLowerCase();
  return {
    "start-visual": V.frame({ url: "Hubris · reading an invoice export", label: "An invented example", fig: "Fig. 01",
      screen: { kind: "flow", cols: ["Your file", "Read here", "Found"],
        source: { glyph: "file", title: "henderson-invoices.csv", sub: `${span} months · ${n(rows.length)} lines` },
        targets: found.top.map((f) => ({ title: plain(f.tag), sub: `${f.who}: ${f.near} a year`, chip: START_CHIP[f.kind] })),
        caption: ["Every account, line by line.", "Who's slipping, and what it's worth."] } }),
  };
}
