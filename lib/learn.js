/**
 * /learn's server side, minus the network: which courses exist, what a sign-up
 * must look like, the one email it sends, the occasional note, and the page an
 * unsubscribe lands on. api/learn.js and scripts/learn/note.mjs wire these to
 * Supabase and Resend; lib/learn.test.mjs pins them.
 *
 * HUBRICON_SPEC.md, "Amended by the founder" (2026-10-01): every lesson and
 * spreadsheet is open to anyone, and the email is an opt-in for a little extra.
 * So the sign-up asks for nothing else; the email that follows delivers the link
 * and the spreadsheet and says what else will ever arrive (a note when Amazon
 * changes its fee cards or a new course opens: PROMISE), and one click stops it.
 */
import { renderHtml, renderText } from "./tool_email.js";

export const SITE = "https://www.hubricon.com";

/** A course is listed here only once it exists in full (no "coming soon"). */
export const COURSES = {
  "account-rhythm": {
    title: "The Account Rhythm",
    path: "/learn/account-rhythm",
    template: "/learn/files/hubricon-account-rhythm.xlsx",
    card: "/learn/account-rhythm-card",
    cardLine: "And the four rules on one page, to keep beside your invoice list:",
    first: "Start with lesson 7 if you have your invoices to hand: one row per invoice, and the worksheet names every account that is slipping or lost.",
    source: "Every figure in it is worked on Henderson Supply, an invented distributor, by the same rules Hubricon runs. If you find something wrong, reply and tell me: I fix it and say so.",
    promise: "courses",
  },
  "stale-price": {
    title: "The Stale Price",
    path: "/learn/stale-price",
    template: "/learn/files/hubricon-stale-price.xlsx",
    card: "/learn/stale-price-card",
    cardLine: "And the two checks on one page, to keep beside your price list:",
    first: "Start with lesson 7 if you have your invoice lines and supplier bills to hand: the worksheet names every account whose price fell behind, and what it costs you a month.",
    source: "Every figure in it is worked on Henderson Supply, an invented distributor, by the same rules Hubricon runs. If you find something wrong, reply and tell me: I fix it and say so.",
    promise: "courses",
  },
  "small-drop": {
    title: "The Small Drop",
    path: "/learn/small-drop",
    template: "/learn/files/hubricon-small-drop.xlsx",
    card: "/learn/small-drop-card",
    cardLine: "And the rule on one page, to keep beside your delivery routes:",
    first: "Start with lesson 7 if you have your invoice lines and supplier bills to hand: the worksheet names every account whose deliveries cost more than they earn.",
    source: "Every figure in it is worked on Henderson Supply, an invented distributor, by the same rules Hubricon runs. If you find something wrong, reply and tell me: I fix it and say so.",
    promise: "courses",
  },
  "slow-payer": {
    title: "The Slow Payer",
    path: "/learn/slow-payer",
    template: "/learn/files/hubricon-slow-payer.xlsx",
    card: "/learn/slow-payer-card",
    cardLine: "And the rule on one page, to keep beside your open invoices:",
    first: "Start with lesson 7 if you have your invoices and their paid dates to hand: the worksheet names every account that pays past its terms, and the money it keeps waiting.",
    source: "Every figure in it is worked on Henderson Supply, an invented distributor, by the same rules Hubricon runs. If you find something wrong, reply and tell me: I fix it and say so.",
    promise: "courses",
  },
  "forgotten-rebate": {
    title: "The Forgotten Rebate",
    path: "/learn/forgotten-rebate",
    template: "/learn/files/hubricon-forgotten-rebate.xlsx",
    card: "/learn/forgotten-rebate-card",
    cardLine: "And the rule on one page, to keep beside your supplier agreements:",
    first: "Start with lesson 7 if you have your supplier bills and your rebate tiers to hand: the worksheet names every quarter that passed its tier with no credit, and what each one owes.",
    source: "Every figure in it is worked on Henderson Supply, an invented distributor, by the same rules Hubricon runs. If you find something wrong, reply and tell me: I fix it and say so.",
    promise: "courses",
  },
  "cost-to-serve": {
    title: "Cost to Serve",
    path: "/learn/cost-to-serve",
    template: "/learn/files/hubricon-cost-to-serve.xlsx",
    card: "/learn/cost-to-serve-card",
    cardLine: "And the rule on one page, to keep beside your list of accounts:",
    first: "Start with lesson 7 if you have six months of invoice lines and your supplier bills to hand: the worksheet reads what every account left you after its deliveries and the wait for its money.",
    source: "Every figure in it is worked on Henderson Supply, an invented distributor, by the same rules Hubricon runs. If you find something wrong, reply and tell me: I fix it and say so.",
    promise: "courses",
  },
  "late-supplier": {
    title: "The Late Supplier",
    path: "/learn/late-supplier",
    template: "/learn/files/hubricon-late-supplier.xlsx",
    card: "/learn/late-supplier#one-page",
    cardLine: "And the six rules on one page, to keep beside your next purchase order:",
    first: "Start with lesson 5 if you have order history: three dates per order and the worksheet scores your supplier.",
    source: "Every simulated figure in it comes from Hubricon's supplier simulation, labelled as one, and its code is public. If you find something wrong, reply and tell me: I fix it and say so.",
    promise: "courses",
  },
  "fee-staircase": {
    title: "The Fee Staircase",
    path: "/learn/fee-staircase",
    template: "/learn/files/hubricon-fee-staircase.xlsx",
    card: "/learn/fee-staircase-card",
    first: "Start with lesson 2 if you want a number tonight: five figures from any product page, and the One listing sheet does the rest.",
  },
  "price-curve": {
    title: "The Price Curve",
    path: "/learn/price-curve",
    template: "/learn/files/hubricon-price-curve.xlsx",
    card: "/learn/price-curve-card",
    first: "Start with lesson 5 if you have a raise in mind: the table under Your price says how many units it can lose and still pay.",
  },
  "capital-and-cash": {
    title: "Capital & Cash",
    path: "/learn/capital-and-cash",
    template: "/learn/files/hubricon-capital-and-cash.xlsx",
    card: "/learn/capital-and-cash-card",
    first: "Start with lesson 3 if you have a reorder coming: Your wire gives the day the money leaves and how much, from your own sales.",
  },
  "shopify-margin": {
    title: "The Shopify Margin",
    path: "/learn/shopify-margin",
    template: "/learn/files/hubricon-shopify-margin.xlsx",
    card: "/learn/shopify-margin-card",
    first: "Start with lesson 2 if you ship parcels near a pound: one packed parcel on a scale tells you whether you're paying the 2 lb rate.",
  },
  "operators-math": {
    title: "The Operator's Math",
    path: "/learn/operators-math",
    template: "/learn/files/hubricon-operators-math.xlsx",
    card: "/learn/operators-math-card",
    first: "Start with lesson 2 if you run ads: your break-even ROAS is your price divided by what an order keeps before ads, and the Ad target sheet works it out.",
  },
};

/**
 * What a sign-up is told it will receive, recorded with it (funnel_events, beside the
 * learner's id) so a note goes only to people who were told it would come. Before
 * 2026-10-01 the forms promised only "a note when a new course is out".
 */
export const PROMISE = "fee-cards+courses";
/** What a sign-up for one course is told: a course with no fee card behind it promises only new courses. */
export const promiseFor = (course) => (COURSES[course] && COURSES[course].promise) || PROMISE;
/** A note's kind decides who may get it: a fee-card note only those told it would come. */
export const NOTE_KINDS = { "fee-cards": "fee-cards+courses", course: null };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const TOKEN = /^[a-f0-9]{32}$/;

/** The sign-up, cleaned. A bot that fills the hidden field gets { bot: true } and nothing is kept. */
export function parseSignup(body) {
  if (!body || typeof body !== "object") return { error: "bad request" };
  if (String(body.website || "").trim()) return { bot: true };
  const email = String(body.email || "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) return { error: "That doesn't look like an email address. Check it and try again." };
  const course = String(body.course || "");
  if (!Object.hasOwn(COURSES, course)) return { error: "No such course." };
  const source = String(body.source || "").replace(/[^\w.:/-]/g, "").slice(0, 64) || null;
  return { email, course, source };
}

/**
 * The one email a sign-up sends: the link back, the spreadsheet, and what else will ever come.
 * `told` is what the sign-up was promised; a sign-up from before the fee-card notes existed
 * (no PROMISE recorded) is told only what it was promised then.
 */
export function composeLearnEmail({ course, unsubscribeUrl, postalAddress, site = SITE, told }) {
  const c = COURSES[course];
  if (!c) throw new Error(`no course ${course}`);
  if (told === undefined) told = promiseFor(course);
  const blocks = [
    { p: `Here is ${c.title}, every lesson, for whenever you want to come back to it.` },
    { button: "Open the course", url: `${site}${c.path}` },
    { p: "And the spreadsheet, to keep on your own machine:" },
    { button: "Download the template", url: `${site}${c.template}` },
    { p: c.cardLine || "And every rule and formula on one page, to print and keep beside Seller Central:" },
    { button: "The course on one page", url: `${site}${c.card}` },
    { p: c.first },
    { p: c.source || "Every fee in it comes from Amazon's published 2026 schedules. If you find one that is wrong, reply and tell me: I fix it and say so." },
    {
      small: `You asked for this on hubricon.com. We write again only when ${told === PROMISE ? "a fee card the courses use changes or " : ""}a new course is out${postalAddress ? `. Hubricon · ${postalAddress}` : ""}.`,
      link: { text: "Unsubscribe", url: unsubscribeUrl },
    },
  ];
  return {
    subject: `${c.title}: your link`,
    text: renderText({ greeting: null, blocks }),
    html: renderHtml({ greeting: null, blocks }),
    // RFC 8058 one-click unsubscribe, which the large inboxes ask bulk senders for.
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/**
 * One note to the list: { id, kind: "fee-cards" | "course", subject, blocks } (scripts/learn/notes/).
 * It teaches or tells; it never sells. Same footer, same one-click unsubscribe as the first email.
 */
export function composeLearnNote({ note, unsubscribeUrl, postalAddress }) {
  if (!note || !/^[a-z0-9-]+$/.test(note.id || "")) throw new Error("a note needs an id");
  if (!Object.hasOwn(NOTE_KINDS, note.kind)) throw new Error(`no note kind ${note.kind}`);
  if (!String(note.subject || "").trim() || !Array.isArray(note.blocks) || !note.blocks.length) throw new Error("a note needs a subject and a body");
  const said = JSON.stringify(note);
  if (/\/apply|book (a|your) call|managed profit|\boffer\b/i.test(said)) throw new Error("a note teaches or tells; it never sells");
  const why = note.kind === "fee-cards" ? "a fee card the courses use changed" : "a new course is out";
  const blocks = [
    ...note.blocks,
    {
      small: `You get this because you asked for course notes on hubricon.com and ${why}. We write only when a fee card the courses use changes or a new course is out${postalAddress ? `. Hubricon · ${postalAddress}` : ""}.`,
      link: { text: "Unsubscribe", url: unsubscribeUrl },
    },
  ];
  return {
    subject: note.subject,
    text: renderText({ greeting: null, blocks }),
    html: renderHtml({ greeting: null, blocks }),
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

export const unsubscribeUrl = (token, site = SITE) => `${site}/api/learn?unsubscribe=${token}`;

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

/** The page an unsubscribe link opens: a sentence, in the house style, and the way back. */
export function unsubscribePage(ok) {
  const head = ok ? "You're off the list." : "That link didn't match anything.";
  const body = ok
    ? "No more emails about courses. Every course you opened stays open."
    : "It may already have been used. Reply to any email from us and we'll take you off by hand.";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(head)} — Hubricon</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600&display=swap">
<link rel="stylesheet" href="/assets/hubricon.css">
</head><body><main class="wrap section"><span class="label">Hubricon</span>
<h1 style="margin-top: var(--s-3); font-size: var(--t-display-s)">${esc(head)}</h1>
<p class="lede" style="margin-top: var(--s-4)">${esc(body)}</p>
<p style="margin-top: var(--s-6)"><a href="/learn">Back to the courses</a></p></main></body></html>`;
}
