// The three text pages (the terms, the privacy policy and /your-data) say what the offer and the code are
// today, on the shared shell, and carry nothing a hard rule forbids.
//
// The overhaul of 2026-12-15: one offer (an AI forward-deployed engineer), one set of money terms (data/offer.json),
// and plain English. What this file holds:
//   - the money terms on the terms agree with data/offer.json and the code's constants, and no fee is typed by hand;
//   - the anchors other pages link to exist, and every link between these three pages lands on something;
//   - the risk reversal, No contract, is said, and no page carries the price;
//   - nothing is counted toward a month, graded or sealed (the counting rules and /verify left on 2026-12-21);
//   - the privacy policy's table names exactly the providers the code uses, and no company is named anywhere else;
//   - no page carries a dash, the founder's name, a banned word, a dead-offer word or a sentence that announces an absence.
//   node --test scripts/legal-pages.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { MONTHLY_FEE_USD } from "../lib/checkout.js";
import { build, figures } from "./build-pages.mjs";
import { ABSENCE, CLAIM } from "./lib/says-what-it-is.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const decode = (s) => s.replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&nbsp;/g, " ");
// tags out: an inline tag (a figure the build fills, a bold title, a link) leaves no gap, so "$1,000</span>," reads "$1,000,"
const words = (s) => decode(s.replace(/<\/?(?:span|b|em|a|i|strong)\b[^>]*>/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
/** What a visitor reads: the body, without scripts or styles. */
const visible = (s) => words(s.slice(s.indexOf("<body")).replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " "));
/** A page's own part: the shared bar, header and footer are the shell's, and held by its own tests. */
const own = (s) => s.replace(/<!-- build:(head-shell|nav|foot) -->[\s\S]*?<!-- \/build:\1 -->/g, " ");
const usd = (v) => `$${Math.round(v).toLocaleString("en-US")}`;

const FILES = ["terms.html", "privacy.html", "your-data.html"];
const PAGE = Object.fromEntries(FILES.map((f) => [f, read(f)]));
const terms = PAGE["terms.html"], privacy = PAGE["privacy.html"], yourData = PAGE["your-data.html"];
const offer = JSON.parse(read("data/offer.json"));
const fee = usd(offer.monthly_fee_usd);
const idsOf = (html) => new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id));

test("each page is on the shared shell: the one title, the shell's markers, a hero and a text column", () => {
  for (const [name, page] of Object.entries(PAGE)) {
    assert.match(page, /<title>Hubricon\.com<\/title>/, `${name}: the tab says Hubricon.com`);
    for (const tag of ['property="og:title"', 'name="twitter:title"', 'property="og:site_name"']) {
      assert.match(page, new RegExp(`<meta ${tag} content="Hubricon\\.com">`), `${name}: ${tag}`);
    }
    const [, description] = page.match(/<meta name="description" content="([^"]+)">/);
    assert.ok(description.length > 60, `${name}: the pitch is in the description`);
    for (const tag of ['property="og:description"', 'name="twitter:description"']) {
      assert.ok(page.includes(`<meta ${tag} content="${description}">`), `${name}: ${tag} says what the description says`);
    }
    assert.deepEqual([...page.matchAll(/<!-- build:([a-z-]+) -->/g)].map(([, b]) => b), ["head-shell", "nav", "foot"], `${name}: the shell's three blocks, and no other`);
    assert.match(page, /<!-- \/build:head-shell -->\n<link rel="stylesheet" href="\/assets\/home\.css">/, `${name}: the design system, then the public pages' layout`);
    assert.match(page, /<section class="text-hero"[^>]*>\s*<div class="wrap">\s*<h1[^>]*>[\s\S]+?<\/h1>\s*<p class="lede">[^<]+<\/p>/, `${name}: a hero with its headline and one line`);
    assert.match(page, /<section class="text-page">\s*<div class="wrap">/, `${name}: the text column`);
    // the only comments are the build's markers: a note for the team is never in a served page
    for (const [, body] of page.matchAll(/<!--([\s\S]*?)-->/g)) assert.match(body.trim(), /^\/?build:[a-z-]+$/, `${name} has a comment a visitor can read: ${body.trim().slice(0, 60)}`);
    assert.doesNotMatch(page, /FOR LAWYER REVIEW|DRAFT|[Aa]ttorney|[Ll]egal advice/, `${name}: review notes are never served`);
  }
  // each policy carries the day it last changed: the terms on 2026-12-21, when the plan became one monthly fee with no
  // contract; the privacy policy on 2026-12-20, when it stopped naming AI jobs and emails to customers that no longer exist
  for (const [name, day] of [["terms.html", "December 21, 2026"], ["privacy.html", "December 21, 2026"]]) {
    assert.ok(PAGE[name].includes(`<p class="text-updated">Last updated ${day}</p>`), `${name}: its date`);
  }
});

test("the pages are current with the build: the shell and every figure are the build's", () => {
  const built = figures();
  for (const [name, page] of Object.entries(PAGE)) assert.equal(build(page, built, { name }), page, `${name} is out of date: run node scripts/build-pages.mjs --only=${name}`);
});

test("the money terms: one monthly fee, no contract, and no page names the figure", () => {
  const t = visible(terms);
  assert.equal(MONTHLY_FEE_USD, offer.monthly_fee_usd);
  assert.equal(offer.month_days, undefined, "no month length: nothing is counted toward a month");
  // the plan's terms, each once (the founder, 2026-12-21: $2,500 every month, the proof step dropped, No contract)
  for (const clause of [
    "No contract. One monthly fee, charged every month until you cancel online.",
    "No contract. The plan runs month to month. There is no term to sign up for and nothing to pay to leave",
    "The monthly fee is the one shown on our payment processor's page before you pay, and on every receipt.",
    "Your card is charged it the day you sign, and again on the same day each month after.",
    "Each month runs from the day it is charged to the day before the next charge.",
    "You cancel online, at any time. Cancelling stops every charge after the month already paid and refunds nothing.",
    "The fee is flat. It is never a percentage of your revenue or of your customers' orders.",
    "If a charge fails, it is tried again over the following days, and you are emailed. If it still fails, the plan ends and nothing more is charged.",
  ]) {
    assert.ok(t.includes(clause), `the terms no longer say "${clause}"`);
  }
  assert.ok(decode(terms.match(/<meta name="description" content="([^"]+)">/)[1]).includes("no contract"), "the terms' description says it");
  // the price is first written on the payment processor's page: no figure on any of these pages, filled or typed
  for (const [name, page] of Object.entries(PAGE)) {
    assert.ok(!visible(page).includes(fee), `${name} shows the price`);
    assert.doesNotMatch(page, /data-fill="(?:promise|proven|fee)"/, `${name}: a price filled by the build`);
  }
  // the dead terms: a free month, money back, a fee that grows, a month charged only once proven, a first payment that starts it
  assert.doesNotMatch(t, /money back|refunded in full|\$[\d,]+ back\b|free month|first month is free|per cent of|net seven|by ACH/i);
  assert.doesNotMatch(t, /starts it|starts the plan|only pay in a month|not proven by day|is not charged, ever|month not yet decided|saved card is charged/i);
  assert.doesNotMatch(t, /\b(?:made|makes) you \$/, 'a month "brought you" a sum: it counts sales and savings, not profit');
});

test("the word contract is the risk reversal's alone on these pages", () => {
  // Hagen, 2026-12-21: "No contract. People don't like that word": it is said as the risk reversal, nowhere else
  for (const [name, page] of Object.entries(PAGE)) {
    for (const s of visible(page).split(/(?<=[.!?])\s+/)) {
      if (/\bcontracts?\b/i.test(s)) assert.match(s, /\bNo contract\b/, `${name}: "${s}"`);
    }
  }
});

test("the anchors other pages link to exist, and every link between these pages lands", () => {
  const ids = Object.fromEntries(FILES.map((f) => [f.replace(".html", ""), idsOf(PAGE[f])]));
  for (const id of ["card-plan", "card-cancel", "card-data", "confidentiality"]) {
    assert.ok(ids.terms.has(id), `terms.html#${id}`);
  }
  for (const id of ["card-counts", "how-a-dollar-counts"]) assert.ok(!ids.terms.has(id), `terms.html#${id} went with the month's count`);
  for (const id of ["llm", "book", "processors"]) assert.ok(ids.privacy.has(id), `privacy.html#${id}`);
  for (const [name, page] of Object.entries(PAGE)) {
    const here = name.replace(".html", "");
    for (const [, path, hash] of own(page).matchAll(/href="(\/(?:terms|privacy|your-data))?#([^"]+)"/g)) {
      const target = path ? path.slice(1) : here;
      assert.ok(ids[target].has(hash), `${name} links to ${target}#${hash}, which is not there`);
    }
  }
});

test("nothing is counted toward a month, graded, sealed or proven: the terms promise the work, not a dollar", () => {
  const t = visible(terms);
  assert.doesNotMatch(t, /How results are counted|How a dollar is checked|counts? toward|counted|the proof|sealed?|Direct\.|Unmeasurable\.|Nothing under \$|\bproven\b|slipping|only pay/i);
  assert.doesNotMatch(t, /\bRecord\b/, 'the word Record is gone (Hagen, 2026-12-19: "record owner record just ai slop")');
  assert.ok(t.includes("We promise the work: what you name, built on your own files, and what Hubris finds there shown to you with the lines it rests on."));
  assert.ok(t.includes("Your data is yours to take. Its export is free, any day."));
  assert.ok(!existsSync(new URL("verify.html", root)) && !existsSync(new URL("scripts/blocks/attribution.html", root)), "/verify and the attribution block are gone");
});

test("what Hubricon does and never does, as the offer page says the terms say it", () => {
  const t = visible(terms);
  assert.ok(t.includes("Hubricon has no sign-in to your bank, your invoicing software or any other account of yours, and changes nothing in them."));
  // it writes to no one in the owner's name (lib/agent.js OWN_MOVES)
  assert.ok(t.includes("Hubris sends no message, changes no price and contacts no customer or supplier on its own."));
  assert.ok(t.includes("Hubricon's software sends nothing to your customers or your suppliers."));
  assert.ok(t.includes("We never contact your customers, for you or for ourselves, sell their details or use them for another client."));
  assert.doesNotMatch(t, /house rules?|Stop this|planned move|unsubscribe link/i);
  // the engineer is AI, and the terms say so
  assert.ok(t.includes("Hubris is our software. It is an AI engineer"));
  assert.ok(t.includes("We promise the work") && t.includes("We do not promise a result."));
  // what an owner's own AI app can do through the connector (lib/owner_mcp.js)
  assert.ok(t.includes("Nothing it sends reaches a customer or a supplier, charges anything or changes your books."));
  // leaving
  assert.ok(t.includes("Pause or cancel at any time, online, under Your plan in your app, in two clicks, with no call."));
  assert.ok(t.includes("Your bank statements and invoicing exports are deleted 30 days after you cancel, or at once if you ask."));
});

test("data and consent: one client's data never advises another without the one consent the terms name", () => {
  const t = visible(terms), p = visible(privacy), yd = visible(yourData);
  assert.match(terms, /<h3 id="confidentiality">/);
  assert.ok(t.includes("We never use one client's data to advise another."));
  assert.ok(t.includes("Nothing at checkout asks for it, ticks it for you or bundles it into the payment. Without it, your data informs no other client."));
  assert.ok(t.includes("what your account adds is outcomes only: what a kind of list brought, as a share or a rate, such as how often an account that went quiet came back."));
  assert.ok(t.includes("The consent lasts only while we work for you. It ends the day our work for you ends, or sooner if you untick it on your private page."));
  assert.ok(p.includes("what a kind of list brought, as a share or a rate, such as how often an account that went quiet came back"));
  assert.ok(yd.includes("Never used to advise another client."));
  for (const [name, w] of [["privacy", p], ["your-data", yd]]) assert.match(w, /[Nn]ever used? .*to train AI models|never use your data to train AI models/, `${name}: never trains AI models`);
});

test("the privacy policy says what the booking application takes, why, and how to have it deleted", () => {
  const p = visible(privacy);
  const book = words(privacy.slice(privacy.indexOf('<h3 id="book">'), privacy.indexOf('<h3 id="start">')));
  for (const field of ["your name", "your work email", "your mobile number", "your business", "its website", "your industry", "your revenue range", "your team size", "your answers"]) {
    assert.ok(book.includes(field), `the booking section names ${field}`);
  }
  assert.ok(book.includes("to arrange the call and to prepare for it"));
  assert.ok(book.includes("We send emails about that call: a confirmation and reminders. We text a reminder only if you tick the box that asks for one."));
  assert.ok(book.includes("To have your application deleted, write to hagen.simmons@hubricon.com."));
  assert.match(privacy, /<a href="mailto:hagen\.simmons@hubricon\.com">hagen\.simmons@hubricon\.com<\/a>/);
  // what a booking keeps of a file read before the call (lib/book.js keptOf): counts and two dates, no name, no amount
  assert.match(read("lib/book.js"), /export function keptOf\(rows = \[\]\) \{\s*const map = mapOf\(rows\);\s*return \{ accounts: map\?\.customer \?\? 0, asOf: map\?\.last \?\? null, map \};/);
  assert.ok(p.includes("how many accounts, items, orders, invoice lines, prices and payments it holds, and the first and last day it covers. No account's name, no amount and no line of the file is kept."));
  // connecting an owner's own AI app
  assert.match(privacy, /<h3 id="llm">/);
  assert.ok(p.includes("we keep the key's fingerprint (its SHA-256), so we can recognise it, and not the key itself"));
  assert.match(read("lib/mcp/keys.js"), /createHash\("sha256"\)/);
  assert.ok(p.includes("we keep the time, the kind of request and the name of the tool it used"));
  assert.ok(p.includes("Nothing in a draft is sent unless you tap it in your app."));
});

test("/your-data says what the privacy policy and the terms say, in fewer words, and ends on the button", () => {
  const yd = visible(yourData), p = visible(privacy), t = visible(terms);
  for (const [mine, theirs, where] of [
    ["From each line we keep the customer, the product, the amount and the date.", "for each line, the customer it was sold to, the product, the amount and the date", p],
    ["masks every run of six or more digits to its last four", "masks every run of six or more digits in each description to its last four", p],
    ["Your original file stays on your computer.", "Your original file stays on your computer.", p],
    ["We store the lines read from the file, not the file itself.", "what we store is the lines read from it, not the file itself", p],
    ["One person on our team holds access to production.", "One person on our team holds access to production.", p],
    ["we tell you within seventy-two hours of confirming it", "we tell you within seventy-two hours of confirming it", p],
    ["you get an answer within seven days", "you get an answer within seven days", p],
    ["Bank statements and invoicing exports go 30 days after you cancel, or at once if you ask.", "Bank statements and invoicing exports are deleted 30 days after you cancel, or at once if you ask", p],
    ["Anything else goes within thirty days of asking.", "we delete your other reports, uploads and model outputs within thirty days", p],
    ["within one working day", "An export you request is delivered within one working day.", t],
    ["No sign-in to your bank or your accounting software.", "Hubricon has no sign-in to your bank", t],
    ["Nothing in a draft is sent unless you tap it in your app.", "Nothing in a draft is sent unless you tap it in your app.", p],
  ]) {
    assert.ok(yd.includes(mine), `/your-data: "${mine}"`);
    assert.ok(where.includes(theirs), `the binding page: "${theirs}"`);
  }
  assert.ok(yd.split(" ").length < 900, "short enough to read before a demo");
  const main = yourData.slice(yourData.indexOf("<main"), yourData.indexOf("</main>"));
  const buttons = [...main.matchAll(/<a class="btn[^>]*>[\s\S]*?<\/a>/g)].map(([a]) => a);
  assert.deepEqual(buttons, ['<a class="btn btn-lg" href="/book" data-cta="your-data">Book a demo <span class="arrow" aria-hidden="true">→</span></a>'], "one button, the last thing on the page");
  assert.ok(main.lastIndexOf("<h2") < main.indexOf(buttons[0]), "the page ends on it");
});

// The providers the privacy policy names, each with the place in the code that uses it. A provider leaves this list
// when the code that uses it leaves the repo, and joins it when code that uses it arrives.
const PROVIDERS = {
  Supabase: ["lib/owner_route.js", /supabase/i],
  Vercel: ["vercel.json", /./],
  Google: ["scripts/site-blocks.mjs", /fonts\.googleapis\.com/, "lib/meet.js", /meet\.google\.com|calendar\.google\.com/, "lib/sign_in.js", /id: "google"/],
  Microsoft: ["lib/sign_in.js", /id: "azure"/],
  Resend: ["lib/tool_email.js", /api\.resend\.com/],
  "Your browser's push service": ["lib/push.js", /./],
  Stripe: ["lib/checkout.js", /stripe/i],
  Anthropic: ["lib/ai_build.js", /anthropic|claude-/i, "api/owner.js", /@anthropic-ai\/sdk/],
  GitHub: [".github/workflows/operator.yml", /cron/],
};
/** Companies a page could name by habit. None may appear outside the policy's table. */
const COMPANIES = /\b(?:Supabase|Vercel|Google|Gmail|Resend|Stripe|Anthropic|Claude|GitHub|Loom|ElevenLabs|Instantly|Calendly|ChatGPT|OpenAI|Gemini|QuickBooks|Xero|NetSuite|Sage|Cin7|HubSpot|Choco|Palantir|Shopify|Amazon|Apple|Mozilla|Microsoft|Twilio|Zoom|Meta)\b/;

test("the privacy policy's table names exactly the providers the code uses, and no company is named anywhere else", () => {
  const table = privacy.match(/<table id="processor-table">[\s\S]*?<\/table>/)[0];
  const named = [...table.matchAll(/<tr><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].map(([, who, what]) => [decode(who), what]);
  assert.deepEqual(named.map(([who]) => who).sort(), Object.keys(PROVIDERS).sort(), "the table and the code's providers are the same list");
  for (const [who, what] of named) {
    assert.ok(what.trim().length > 20, `${who}: the table says what it is for`);
    const uses = PROVIDERS[who];
    for (let i = 0; i < uses.length; i += 2) {
      assert.ok(existsSync(new URL(uses[i], root)), `${who}: ${uses[i]} is gone, so the provider leaves the table`);
      assert.match(read(uses[i]), uses[i + 1], `${who}: ${uses[i]} no longer uses it`);
    }
  }
  assert.doesNotMatch(table, /Calendly/, "nothing has been sent to a scheduler since 28 November 2026, and no code reads one");
  // outside that table, no page names a company: its words, its description and its links' addresses
  for (const [name, page] of Object.entries(PAGE)) {
    const rest = own(page).replace(table, " ").replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ");
    const said = `${words(rest)} ${[...rest.matchAll(/\bcontent="([^"]*)"/g)].map(([, c]) => decode(c)).join(" ")}`;
    assert.doesNotMatch(said, COMPANIES, `${name} names a company outside the privacy policy's table`);
  }
});

// The hard rules of 2026-12-15. The founder's name is spelled from character codes; the one place it may appear, on a
// page or here, is inside the contact mailbox, the address that receives mail (the founder, 2026-12-15).
const NAME = [[72, 97, 103, 101, 110], [83, 105, 109, 109, 111, 110, 115]].map((c) => String.fromCharCode(...c));
const MAILBOX = `${NAME[0]}.${NAME[1]}@hubricon.com`.toLowerCase();
const DASH = /[‒–—―]/;
const BANNED = /\b(?:revolutionary|seamless(?:ly)?|best-in-class|cutting-edge|game-changing|next-generation|innovative|world-class|powerful|robust|leverag(?:e|es|ed|ing)|unlock(?:s|ed|ing)?|empower(?:s|ed|ing)?|streamlin(?:e|es|ed|ing))\b/i;
const DEAD = /\b(?:Amazon|Shopify|courses?|case stud(?:y|ies)|teardowns?|ordering (?:page|link)s?|Managed Profit|Profit Record|Profit Briefs?|Proving Month|Recovery Only|Seller Central|ASINs?|SKUs?|reimbursements?|Buy Box|standing mandate)\b|\$6,000/i;

test("no page carries a dash, the founder's name, a banned word, a dead-offer word or an announced absence", () => {
  for (const [name, page] of Object.entries(PAGE)) {
    assert.doesNotMatch(page, DASH, `${name}: a dash. Use a period, a comma or a colon`);
    // the contact mailbox is an address that receives mail (the founder, 2026-12-15); the name stays off the page
    const lessMailbox = page.split(MAILBOX).join("").toLowerCase();
    for (const part of NAME) assert.ok(!lessMailbox.includes(part.toLowerCase()), `${name} names the founder`);
    assert.doesNotMatch(page, /\bfounder\b/i, `${name}: Hubricon speaks as a company: "we", "our team"`);
    assert.doesNotMatch(page, BANNED, `${name}: a banned word`);
    assert.doesNotMatch(page, DEAD, `${name}: a word from an offer that is gone`);
    const seen = visible(page);
    assert.doesNotMatch(seen, ABSENCE, `${name} announces an absence`);
    assert.doesNotMatch(seen, CLAIM, `${name} claims proof that does not exist`);
    assert.doesNotMatch(seen, /\b(?:LLM|tokens?)\b/, `${name}: plain words for the AI`);
  }
});
