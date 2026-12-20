// The public pages' own blocks (the overhaul of 2026-12-15): the home page, /offer and /how-it-works.
//
// One offer, said the same way on every page (the founder's "Hubricon.com: full public-site overhaul"):
//   the problem     every business has its own problems, and every software company sells it the same template
//   the mechanism   Hubricon deploys an AI forward-deployed engineer (FDE); Hubris is the engine that builds
//   the outcome     time and money back
//   the terms       data/offer.json: the first fee starts it; after that, only a month that brought the amount is paid
//
// What a line here may claim is what is built (docs/foundation/RULES.md): Hubris reads the exports and spreadsheets a
// business already keeps; the owner names what is missing and it is built on their own files (lib/own_propose.js,
// lib/mcp/, lib/owner_mcp.js); it writes to no one in their name and changes nothing on its own (lib/agent.js
// OWN_MOVES: Hagen, 2026-12-19, "Only what owners name or keep"). What counts toward a month is a sale or saving that
// something it built brought in, as far as the owner's files can show it (lib/results.js: less spent with a supplier and more
// taken in on what a customer already buys), in every month it keeps paying off (Hagen's two cards, 2026-12-19). The engineer is AI and the copy says so: nothing here implies a person moves into anyone's
// office. No number is typed into a page: scripts/build-pages.mjs bakes these blocks between <!-- build:NAME -->
// markers, and the figures are data/offer.json's and the code's.
import { readFileSync } from "node:fs";
import * as V from "./visuals.mjs";
import { ARROW, CALL, esc } from "./site-blocks.mjs";
import { importInvoices } from "../lib/importer.js";
import { foundModel } from "../lib/found.js";
import { PREFIX as HENDERSON } from "./fixtures/henderson/make.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));
export const n = (v) => Math.round(v).toLocaleString("en-US");
const usd = (v) => `$${n(v)}`;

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

/* ------------------------------------------------------------------------- home ---- */
export const HOME = {
  // the hero: the outcome, its second sentence dimmed (og.png); then the mechanism in one line
  head: "An engineer inside your business. Building what it's missing.",
  key: "Building what it's missing.",
  line: "Hubricon puts an AI engineer inside your business. You name the gaps, it ties into what you run on, and it builds what your business needs.",
  // the diagnosis: the reader's own words first
  diagHead: "You bought the software. You still do the work by hand.",
  diagKey: "by hand",
  said: ["It almost does what we need.", "We'd have to change how we work.", "I'll just keep the spreadsheet."],
  diag: "Template software is built once and sold to everyone. So you pay for screens made for someone else, bend how you work to fit them, and still do the part that's yours by hand. When you ask for more, the answer is a higher plan and a builder you have no time to learn.",
  // how it works
  howHead: "An engineer that works inside your business. Ours is AI.",
  howKey: "inside your business",
  fde: "A forward-deployed engineer (FDE) is an engineer who works inside one customer's business and builds around it. Ours is AI, so every client gets one. Hubris is the engine that does the building.",
  // who is in command
  commandHead: "You give the order. It gets built.",
  commandKey: "It gets built.",
  commandLine: "Hubris builds on your own files. Say what is missing, in your own words.",
  // the offer
  offerHead: "The offer: an engineer for your business.",
  offerKey: "your business",
  whyHead: "Why a template company can't offer this.",
  why: "Its software is the same for every customer, so it can't say what it will do for you. Ours is built on your own numbers, so we can count what it brought you, and charge only when it did.",
  // the close
  closeHead: "Say what your software leaves out. We build it.",
  closeKey: "We build it.",
};
/** Template software against Hubricon, row by row. */
export const VERSUS = (offer = json("data/offer.json")) => [
  ["The same screens for every customer.", "Built around your business, on your own files."],
  ["You change how you work to fit it.", "It changes to fit how you work."],
  ["Need more? A higher plan, and a builder you run yourself.", `Need more? Say it in your own words. It's in the ${usd(offer.monthly_fee_usd)}.`],
  ["What it leaves out stays your job, by hand.", "What it leaves out is what we build."],
  ["You pay every month, whatever it did for you.", `After the first ${usd(offer.monthly_fee_usd)}, you only pay in a month it brought you ${usd(offer.proven_to_charge_usd)}.`],
];
/** What the engineer does, in three steps. */
export const STEPS = [
  ["You name the gaps.", "What your business is missing, in your own words."],
  ["It ties in.", "To what you already run on. It models the business and finds the gaps you didn't name."],
  ["It builds.", "What your business needs, built into it, on your own data."],
];
/** The stack: what the first fee buys, each line something that is built. */
export const STACK = () => [
  ["Your own AI engineer", "Deployed into your operation from day one. It learns how you run from your own files."],
  ["What you named, built first", "The gaps you named at the demo, built on your own data."],
  ["More as it finds it", "Tied into what you run on, it finds the gaps you didn't name. Ask for more in your own words. It's included."],
  ["Nothing sent in your name", "It writes to no one and changes nothing on its own. What it builds shows you where to act."],
  ["Every result on your numbers", "What it built is counted on your own invoices, bills and statements, in every month it keeps paying off."],
  ["Cancel online", "Two clicks. Nothing more is charged after."],
];

/** What their current setup costs a year, on their own figures: the software they pay for, and the hours it still
 *  leaves them doing by hand. The page opens on an example, said to be one, and every figure is theirs to change.
 *  Nothing is sent: the sum is done in their browser (assets/home.js). */
export const COST_EXAMPLE = { software: 600, hours: 10, rate: 30 };
export const costOf = ({ software, hours, rate }) => ({ year: Math.round(software * 12 + hours * 52 * rate), month: Math.round((software * 12 + hours * 52 * rate) / 12) });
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
  line: "An AI engineer inside your business, building what it's missing. Priced on results.",
  monthsHead: "What you pay, month by month.",
  neverHead: "What it never does.",
  close: "See what we would build for you.",
  closeKey: "for you",
};
/** What it never does, each as the terms say it. */
export const NEVER = () => [
  ["Change your books.", "It has no sign-in to your bank or your accounting. It reads the files you send."],
  ["Write to anyone in your name.", "It sends no message to a customer or a supplier, and changes no price. What to do with what it shows you is yours."],
  ["Charge for a month that fell short.", "A month that has not brought you the amount is not charged, then or later."],
];
/** The price, month by month: what happens today, each month after, and the two ways a month can end. */
export function months(offer = json("data/offer.json")) {
  const fee = usd(offer.monthly_fee_usd), proven = usd(offer.proven_to_charge_usd);
  return [
    ["Today", `You pay ${fee}. It starts everything, and it is kept.`],
    [`Every ${offer.month_days} days after`, "Your engineer builds what you named and what it finds. What it built is checked on your own numbers."],
    [`A month reaches ${proven}`, `You pay ${fee} for that month, once.`],
    [`A month falls short`, "You pay nothing for it. Not then, not later."],
  ];
}
export function offerFaq(offer = json("data/offer.json")) {
  const fee = usd(offer.monthly_fee_usd), proven = usd(offer.proven_to_charge_usd);
  return [
    ["cost", "What does it cost?", `${fee} when you sign. That starts it, and it is kept. After that, a month is charged ${fee} only once what was built and done in it has brought you ${proven} in sales or savings on your own numbers. <a href="/terms">The terms</a>.`],
    ["short", "What if a month falls short?", `You are not charged for it. A month is decided once what was built in it is read, and by day ${offer.month_decided_day} after it began at the latest. We keep working either way.`],
    ["refund", "Is the first payment refunded?", `No. The first ${fee} pays for the first month and is kept. Every month after it is paid only when it has brought you ${proven}.`],
    ["cancel", "How do I cancel?", "Online, under Your plan in your app, in two clicks. Nothing more is charged after."],
    ["switch", "Do I have to switch everything at once?", "No. It starts from what you say is missing and the files you already keep. Everything you run today keeps running. You drop a tool when what we built does its job."],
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
    <ul class="gets">${STACK().map(([t, w]) => `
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
  line: "It starts from what you say is missing, and ties into what you already run on.",
  countedHead: "How the $1,000 is counted.",
  close: "See what we would build for you.",
};
/** From the demo to what you keep: each step says only what is built. */
export const HOW_STEPS = [
  ["The demo, with our team.", "Twenty minutes. You say how you run and what your business is missing, in your own words. That list is where it starts."],
  ["It ties in.", "To the files and systems you already run on, starting with an export they already make. It models the business and finds the gaps you didn't name."],
  ["It builds what's missing.", "On your own data, around how you run. You see each thing before it goes live, and keep what works."],
  ["You ask for more, in your own words.", "Connect the AI app you already use, or tell our team. Hubris builds it into your business. Keep it, or take it out."],
];
/** What counts toward a month's amount, as the terms say it (terms.html, "What counts toward a month"). Everything
 *  built names the result it brings (lib/results.js); only two of them count today, less spent with a supplier and
 *  more taken in on what a customer already buys. Hagen, 2026-12-19: counted by result, in full, and never framed as a
 *  raised price. The others are shown on Built and counted once the owner's files can prove them. */
export const COUNTS = {
  lead: "Everything Hubris builds names what it brings on your numbers. It counts toward a month once your own files show it beyond what would have come anyway. Today that's less spent with a supplier, and more taken in on what a customer already buys.",
  sales: ["More taken in on what a customer already buys, beyond what your other customers paid more over the same days."],
  savings: ["Less spent with a supplier, back down to where a cost was before it rose."],
  later: "Other results, such as a customer buying again, are shown on Built and counted once your files can prove them.",
};
export function countedRules(offer = json("data/offer.json")) {
  return [
    ["Written down when it is shown.", "The day a list first shows you an account or an item, that row is written down and sealed, with the day."],
    ["Checked on your own numbers.", "What follows is read on your own invoices and bills. What happened is what counts."],
    ["Only what it caused.", "More taken in counts only beyond what your other customers paid more over the same days. Less spent counts only back down to where a cost was before it rose."],
    ["Every month it keeps paying off.", "A result counts in each month it still shows on your numbers, not only the month it began."],
    ["Counted once.", "One line on your invoices or bills counts toward one thing built, the oldest."],
  ];
}
export function howFaq(offer = json("data/offer.json")) {
  return [
    ["file", "What do you need from me?", `What your business is missing, in your own words. Then the files that needs, starting with an export your systems already make. No sign-in to your bank or your accounting. <a href="/your-data">What we can see, and what we can't</a>.`],
    ["ai", "Do I need an AI app of my own?", "No. Most of what you name is built without one. If you use an AI app, you connect it and ask for more in your own words."],
    ["build", "What can I ask it to build?", "Whatever your business is missing. You name it, and it finds more once it's tied into what you run on. Each thing is built on your own data."],
    ["person", "Is the engineer a person?", "No. It is AI: software we call Hubris. Our team runs your demo and answers when you write."],
    ["wrong", "What if it gets something wrong?", `It writes to no one in your name, so nothing it gets wrong reaches a customer. And a month that has not brought you ${usd(offer.proven_to_charge_usd)} is not charged.`],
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
    <h2 id="steps-h">From the demo to what you're missing, built.</h2>
    <ol class="cells cells-4">${HOW_STEPS.map(([t, w], i) => `
      <li><span class="step-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><h3>${esc(t)}</h3><p>${esc(w)}</p></li>`).join("")}
    </ol>`,
    "how-never": neverBlock("never-h"),
    "how-counted": `
    <p class="eyebrow mono">Behind the promise</p>
    <h2 id="counted-h">${esc(HOW.countedHead.replace("$1,000", usd(offer.proven_to_charge_usd)))}</h2>
    <p class="lede">${esc(promise(offer))} ${esc(COUNTS.lead)}</p>
    <div class="counts">
      <div class="counts-col"><h3>More taken in</h3>${list(COUNTS.sales)}</div>
      <div class="counts-col"><h3>Less spent</h3>${list(COUNTS.savings)}</div>
      <p class="counts-later">${esc(COUNTS.later)}</p>
    </div>
    <ol class="rules">${countedRules(offer).map(([t, w]) => `
      <li><b>${esc(t)}</b><span>${w}</span></li>`).join("")}
    </ol>
    <p class="offer-fine">A month is decided by day ${offer.month_decided_day} after it began at the latest. Reached ${usd(offer.proven_to_charge_usd)}: you pay ${usd(offer.monthly_fee_usd)} for it, once. Short: you pay nothing for it. <a href="/terms#card-counts">The same rules, in the terms</a>.</p>`,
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
