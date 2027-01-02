// The public pages' own blocks (the overhaul of 2026-12-15): the home page, /offer and /how-it-works.
//
// One offer, said the same way on every page (the founder's "Hubricon.com: full public-site overhaul"):
//   the problem     every business has its own problems, and every software company sells it the same template
//   the mechanism   Hubricon deploys an AI forward-deployed engineer (FDE); Hubris is the engine that builds
//   the outcome     time and money back
//   the terms       data/offer.json: one monthly fee, no contract; the site names no figure (the checkout is first)
//
// What a line here may claim is what is built (docs/foundation/RULES.md): Hubris reads the exports and spreadsheets a
// business already keeps; the owner names what is missing and it is built on their own files (lib/own_propose.js,
// lib/mcp/, lib/owner_mcp.js); it writes to no one in their name and changes nothing on its own (lib/agent.js
// OWN_MOVES: Hagen, 2026-12-19, "Only what owners name or keep"). Nothing is counted toward a month: the fee is flat
// (data/offer.json). The engineer is AI and the copy says so: nothing here implies a person moves into anyone's
// office. No number is typed into a page: scripts/build-pages.mjs bakes these blocks between <!-- build:NAME -->
// markers, and the figures are data/offer.json's and the code's.
import { readFileSync } from "node:fs";
import * as V from "./visuals.mjs";
import { ARROW, CALL, closeBlocks, drawn, esc, filmed } from "./site-blocks.mjs";
import { importInvoices } from "../lib/importer.js";
import { foundModel } from "../lib/found.js";
import { PREFIX as HENDERSON } from "./fixtures/henderson/make.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));
export const n = (v) => Math.round(v).toLocaleString("en-US");
const usd = (v) => `$${n(v)}`;

/** What the public site says in the price's place (Hagen, 2026-12-21: "We need to eliminate price off of our website
 *  ... they never ever drop price until the very end. And that's after building up an insane amount of value on the
 *  call"). The price and the terms' figures come at the end of the demo; terms.html and the booked call's /start keep
 *  them, since a buyer signs on those. */
export const VALUE = "On the demo, we show you what it would build for your business, on your own numbers.";
const cta = (where, cls = "btn btn-lg") => `<a class="${cls}" href="${CALL.href}" data-cta="${where}">${esc(CALL.label)} ${ARROW}</a>`;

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
  why: "Its software is the same for every customer, so it can't say what it will do for you. Ours is built on your own numbers, so we can show you what it would build before you pay anything.",
  // the close
  closeHead: "Say what your software leaves out. We build it.",
  closeKey: "We build it.",
};
/** Template software against Hubricon, row by row. */
export const VERSUS = (offer = json("data/offer.json")) => [
  ["The same screens for every customer.", "Built around your business, on your own files."],
  ["You change how you work to fit it.", "It changes to fit how you work."],
  ["Need more? A higher plan, and a builder you run yourself.", "Need more? Say it in your own words. It's included."],
  ["What it leaves out stays your job, by hand.", "What it leaves out is what we build."],
];
/** What the engineer does, in three steps. */
export const STEPS = [
  ["You name the gaps.", "What your business is missing, in your own words."],
  ["It ties in.", "To what you already run on. It maps the business and finds the gaps you didn't name."],
  ["It builds.", "What your business needs, built into it, on your own data."],
];
/** The stack: what the first fee buys, each line something that is built. */
export const STACK = () => [
  ["Your own AI engineer", "Deployed into your operation from day one. It learns how you run from your own files."],
  ["What you named, built first", "The gaps you named at the demo, built on your own data."],
  ["More as it finds it", "Tied into what you run on, it finds the gaps you didn't name. Ask for more in your own words. It's included."],
  ["Nothing sent in your name", "It writes to no one and changes nothing on its own. What it builds shows you where to act."],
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
  const description = `${HOME.line} ${VALUE}`;
  return {
    blocks: {
      "home-jsonld": `<script type="application/ld+json">
${JSON.stringify({
        "@context": "https://schema.org", "@type": "Organization", name: "Hubricon", url: "https://www.hubricon.com/",
        logo: "https://www.hubricon.com/icon-512.png", description,
        makesOffer: { "@type": "Offer", name: "An AI forward-deployed engineer for your business", description: VALUE },
      }, null, 2)}
</script>`,
    },
    fill: { value: esc(VALUE) },
  };
}

/* ----------------------------------------------------------------------- /offer ---- */
export const OFFER = {
  head: "One offer. An engineer for your business.",
  line: "An AI engineer inside your business, building what it's missing.",
  monthsHead: "From the demo on",
  neverHead: "What it never does",
};
/** What it never does, each as the terms say it. */
export const NEVER = () => [
  ["Change your books.", "It has no sign-in to your bank or your accounting. It reads the files you send."],
  ["Write to anyone in your name.", "It sends no message to a customer or a supplier, and changes no price. What to do with what it shows you is yours."],
];
/** The price, month by month: what happens today, each month after, and the two ways a month can end. */
export function months(offer = json("data/offer.json")) {
  return [
    ["The demo", "You say what your business is missing. We show you what it would build, on your own numbers."],
    ["The first morning", "Your engineer has tied into the export you sent and built the first of what you named."],
    ["Every month after", "It builds what you named and what it finds. What it built is checked on your own numbers."],
    ["Any day", "Cancel online, in two clicks."],
  ];
}
export function offerFaq(offer = json("data/offer.json")) {
  return [
    ["cost", "What does it cost?", "We go through it at the end of your demo, once you have seen what it would build for your business."],
    ["cancel", "How do I cancel?", "Online, under Your plan in your app, in two clicks. Nothing more is charged after."],
    ["switch", "Do I have to switch everything at once?", "No. It starts from what you say is missing and the files you already keep. Everything you run today keeps running. You drop a tool when what we built does its job."],
    ["ai", "Is the engineer a person?", "No. It is AI: software we call Hubris. Our team runs your demo and answers when you write. The building is done by Hubris."],
  ];
}
const folds = (qs, open) => qs.map(([k, q, a]) => `
      <details class="fold" data-q="${k}"${k === open ? " open" : ""}><summary>${q}</summary>
        <div class="fold-body"><p>${a}</p></div></details>`).join("") + "\n    ";
/** The parts /offer and /how-it-works are made of (.lk in assets/enterprise.css). */
const jump = (name, links) => `<nav class="sys-sub" aria-label="${name}">${links.map(([id, t]) => `<a href="#${id}">${esc(t)}</a>`).join("")}</nav>`;
const heroOf = (id, head, line, where) => `
<section class="lk-hero pa-in" id="top" aria-labelledby="${id}">
  <h1 id="${id}">${esc(head)}</h1>
  <div><p>${esc(line)}</p>${cta(where, "btn")}</div>
</section>`;
const cardsOf = (items, cls) => `<ul class="lk-cards ${cls}">${items.map(([t, w]) => `<li><h3>${esc(t)}</h3><p>${esc(w)}</p></li>`).join("")}</ul>`;
const neverOf = () => `
<section class="lk-band pa-in" id="never" aria-labelledby="never-h">
  <h2 id="never-h">${esc(OFFER.neverHead)}</h2>
  ${cardsOf(NEVER(), "lk-two")}
</section>`;
const faqOf = (head, qs, open) => `
<section class="lk-faq pa-in" id="faq" aria-labelledby="faq-h">
  <h2 id="faq-h">${esc(head)}</h2>
  <div>${folds(qs, open)}</div>
</section>`;

/** A photo of the trade (assets/photos/SOURCES.md), decoration beside the words. */
const photo = (name) => `<img src="/assets/photos/${name}.jpg" alt="" width="1400" height="900" loading="lazy" decoding="async">`;

export function offerBlocks() {
  const offer = json("data/offer.json"), [first, ...rest] = STACK();
  return {
    "offer-main": `
<div class="sys lk">
${jump("The offer", [["included", "What you get"], ["months", "From the demo on"], ["never", "What it never does"], ["faq", "Straight answers"]])}
${heroOf("offer-h", OFFER.head, OFFER.line, "offer")}
<section class="lk-band pa-in" id="included" aria-labelledby="included-h">
  <h2 id="included-h">What you get</h2>
  <div class="lk-lead"><div><h3>${esc(first[0])}</h3><p>${esc(first[1])}</p></div>
    ${filmed("app-day")}</div>
  ${cardsOf(rest, "lk-four")}
</section>
<section class="lk-band pa-in" id="months" aria-labelledby="months-h">
  <h2 id="months-h">${esc(OFFER.monthsHead)}</h2>
  <ul class="lk-months">${months(offer).map(([k, t]) => `<li><h3>${esc(k)}</h3><p>${esc(t)}</p></li>`).join("")}</ul>
</section>
${neverOf()}
${faqOf("Straight answers", offerFaq(offer), "cost")}
</div>
${closeBlocks(VALUE, "offer")}
`,
  };
}

/* --------------------------------------------------------------- /how-it-works ---- */
export const HOW = {
  head: "How your engineer gets to work.",
  line: "It starts from what you say is missing, and ties into what you already run on.",
};
/** From the demo to what you keep: a photo beside each step, its name and its line. Each says only what
 *  is built. The last is the working piece of Hermes (scripts/platform-art/live.mjs). */
export const HOW_STEPS = [
  ["team", "The demo, with our team", "Twenty minutes. You say how you run and what your business is missing, in your own words. That list is where it starts."],
  ["app-files", "It ties in", "To the files and systems you already run on, starting with an export they already make. It maps the business and finds the gaps you didn't name."],
  ["app-build", "It builds what's missing", "On your own data, around how you run. You see each thing before it goes live, and keep what works."],
  ["answers", "You ask for more, in your own words", "Connect the AI app you already use, or tell our team. Hubris builds it into your business. Keep it, or take it out."],
];
export function howFaq(offer = json("data/offer.json")) {
  return [
    ["file", "What do you need from me?", `What your business is missing, in your own words. Then the files that needs, starting with an export your systems already make. No sign-in to your bank or your accounting. <a href="/your-data">What we can see, and what we can't</a>.`],
    ["ai", "Do I need an AI app of my own?", "No. Most of what you name is built without one. If you use an AI app, you connect it and ask for more in your own words."],
    ["build", "What can I ask it to build?", "Whatever your business is missing. You name it, and it finds more once it's tied into what you run on. Each thing is built on your own data."],
    ["person", "Is the engineer a person?", "No. It is AI: software we call Hubris. Our team runs your demo and answers when you write."],
    ["wrong", "What if it gets something wrong?", `It writes to no one in your name, so nothing it gets wrong reaches a customer.`],
  ];
}
export function howBlocks() {
  const offer = json("data/offer.json");
  const show = (film) => film === "answers" ? drawn("live-answers.html") : film.startsWith("app-") ? filmed(film) : `<figure>${photo(film)}</figure>`;
  return {
    "how-main": `
<div class="sys lk">
${jump("How it works", [["steps", "From the demo on"], ["never", "What it never does"], ["faq", "Before you book"]])}
${heroOf("hw-h", HOW.head, HOW.line, "how-hero")}
<section class="lk-steps pa-in" id="steps" aria-label="From the demo to what you're missing, built">${HOW_STEPS.map(([film, t, w]) => `
  <div class="lk-step"><div><h2>${esc(t)}</h2><p>${esc(w)}</p></div>${show(film)}</div>`).join("")}
</section>
<section class="lk-say pa-in" aria-label="What the engineer is"><p>${esc(HOME.fde)}</p><a class="pu-link" href="/hubris">Meet Hubris ${ARROW}</a></section>
${neverOf()}
${faqOf("Before you book", howFaq(offer), "file")}
</div>
${closeBlocks(VALUE, "how")}
`,
  };
}

/* ----------------------------------------------------------------------- /start ---- */
// /start is no longer a page a visitor finds: bare /start redirects to /book (vercel.json). It stays for one thing,
// the link in a booked call's invite that adds an invoice export to that call (/start?meet=<token>), so its first
// screen keeps its picture of what an export becomes, on the invented sample file.
export function startExample() {
  const rows = importInvoices(read(`scripts/fixtures/henderson/${HENDERSON}invoice-lines.csv`)).rows;
  const found = foundModel(rows, { file: "henderson-invoices.csv" });
  const span = Math.round((Date.parse(rows.at(-1).when) - Date.parse(rows[0].when)) / 864e5 / (365.25 / 12));
  return { rows, found, months: span };
}
export function startBlocks() {
  const { rows, found, months: span } = startExample();
  const map = found.kept.map;
  return {
    "start-visual": V.frame({ url: "Hubris · reading an invoice export", label: "An invented example",
      screen: { kind: "flow", cols: ["Your file", "Read here", "Read"],
        source: { glyph: "file", title: "henderson-invoices.csv", sub: `${span} months · ${n(rows.length)} lines` },
        targets: [{ title: "Accounts", sub: `${n(map.customer)} accounts, each with what it buys` },
          { title: "Items", sub: `${n(map.item)} items, each with who buys it` },
          { title: "Orders", sub: `${n(map.order)} orders, by day` }],
        caption: ["Every account, line by line.", "Read in your browser, before any card."] } }),
  };
}
