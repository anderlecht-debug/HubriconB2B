// The four text pages (the terms, the privacy policy, /your-data and /verify) say what the offer and the code are
// today, on the shared shell, and carry nothing a hard rule forbids.
//
// The overhaul of 2026-12-15: one offer (an AI forward-deployed engineer), one set of money terms (data/offer.json),
// and plain English. What this file holds:
//   - the money terms on the terms agree with data/offer.json and the code's constants, and no fee is typed by hand;
//   - the anchors other pages link to exist, and every link between these four pages lands on something;
//   - the promise appears word for word;
//   - the counting rules in the terms agree with scripts/blocks/attribution.html (the file engine/tests/test_grades.py
//     reads) and with the constants the code counts by;
//   - the privacy policy's table names exactly the providers the code uses, and no company is named anywhere else;
//   - no page carries a dash, the founder's name, a banned word, a dead-offer word or a sentence that announces an absence.
//   node --test scripts/legal-pages.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { HOLD_BACK, MEASURE_AFTER_DAYS, PRICE_DAYS, STOP_WINDOW_HOURS } from "../lib/agent.js";
import { GRADING } from "../lib/calls.js";
import { MONTHLY_FEE_USD, MONTH_DAYS, MONTH_DECIDED_DAY } from "../lib/checkout.js";
import { DEFAULT_RULES } from "../lib/house_rules.js";
import { COUNTS, promise } from "./pages-v2.mjs";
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

const FILES = ["terms.html", "privacy.html", "your-data.html", "verify.html"];
const PAGE = Object.fromEntries(FILES.map((f) => [f, read(f)]));
const terms = PAGE["terms.html"], privacy = PAGE["privacy.html"], yourData = PAGE["your-data.html"];
const offer = JSON.parse(read("data/offer.json"));
const fee = usd(offer.monthly_fee_usd), proven = usd(offer.proven_to_charge_usd);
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
  // each policy carries the day it last changed: the privacy policy on 2026-12-19, when the AI that builds a list from a gap was added
  for (const [name, day] of [["terms.html", "December 15, 2026"], ["privacy.html", "December 19, 2026"]]) {
    assert.ok(PAGE[name].includes(`<p class="text-updated">Last updated ${day}</p>`), `${name}: its date`);
  }
});

test("the pages are current with the build: the shell and every figure are the build's", () => {
  const built = figures();
  for (const [name, page] of Object.entries(PAGE)) assert.equal(build(page, built, { name }), page, `${name} is out of date: run node scripts/build-pages.mjs --only=${name}`);
});

test("the money terms on the terms agree with data/offer.json and the code, and no fee is typed by hand", () => {
  const t = visible(terms);
  assert.equal(MONTHLY_FEE_USD, offer.monthly_fee_usd);
  assert.equal(MONTH_DAYS, offer.month_days);
  assert.equal(MONTH_DECIDED_DAY, offer.month_decided_day);
  // the five terms, each once, with the offer's own figures
  for (const clause of [
    `Your card is charged ${fee} the day you sign. It pays for your first month and starts the plan. It is kept: it is not refunded, except where the law requires it.`,
    `Each month runs ${offer.month_days} days. The first starts the day you sign.`,
    `the day the moves made in a month have brought you ${proven} in sales or savings on your own numbers, your saved card is charged ${fee} for that month, once.`,
    `A month not proven once its moves are checked, and by day ${offer.month_decided_day} after it began at the latest, is not charged, ever.`,
    "You cancel online, at any time. Cancelling stops every charge after it and refunds nothing.",
    `A charged month is ${fee}, flat.`,
    "The fee is never a percentage of your revenue, of what a move brings in or saves, or of your customers' orders.",
    "If a charge fails, it is tried again over the following days, and you are emailed. If it still fails, the plan ends and nothing more is charged.",
    "When you cancel, nothing more is ever charged, a month in progress or one not yet decided included, and your saved card is removed.",
  ]) {
    assert.ok(t.includes(clause), `the terms no longer say "${clause}"`);
  }
  assert.equal(t.split("is kept: it is not refunded").length, 2, "the first payment's terms are said once");
  assert.equal(t.split("is not charged, ever").length, 2, "a short month's terms are said once");
  // no figure of the offer is typed: each stands alone in an element the build fills from data/offer.json
  const fill = figures().fill;
  for (const [name, page] of Object.entries(PAGE)) {
    const body = page.slice(page.indexOf("<body"));
    for (const [, key, text] of body.matchAll(/<[a-z0-9]+\b[^>]*\bdata-fill="([a-z_]+)"[^>]*>([^<]*)</g)) assert.equal(text, fill[key], `${name}: data-fill="${key}"`);
    const typed = visible(own(page).replace(/<([a-z0-9]+)\b[^>]*\bdata-fill="[a-z_]+"[^>]*>[^<]*<\/\1>/g, " "));
    assert.ok(!typed.includes(fee) && !typed.includes(proven), `${name}: ${fee} is typed by hand somewhere`);
  }
  // the dead terms: a free month, money back, a fee that grows
  assert.doesNotMatch(t, /money back|refunded in full|\$[\d,]+ back\b|free month|first month is free|per cent of|net seven|by ACH/i);
  assert.doesNotMatch(t, /\b(?:made|makes) you \$/, 'a month "brought you" a sum: it counts sales and savings, not profit');
});

test("the promise appears word for word, as every other page says it", () => {
  const said = promise(offer);
  assert.equal(said, `Your first ${fee} starts it. After that, you only pay in a month we've brought you ${proven} in sales or savings.`);
  assert.ok(visible(terms).includes(said), "the terms carry the promise");
  assert.match(terms, /<p class="plain" data-fill="promise">/, "set apart, and filled by the build");
  assert.ok(visible(yourData).includes(said), "/your-data closes on it");
  assert.ok(decode(terms.match(/<meta name="description" content="([^"]+)">/)[1]).includes(said), "and the terms' description");
});

test("the anchors other pages link to exist, and every link between these pages lands", () => {
  const ids = Object.fromEntries(FILES.map((f) => [f.replace(".html", ""), idsOf(PAGE[f])]));
  for (const id of ["card-plan", "card-counts", "how-a-dollar-counts", "card-held-back", "card-cancel", "card-data", "confidentiality"]) {
    assert.ok(ids.terms.has(id), `terms.html#${id}`);
  }
  for (const id of ["llm", "book", "processors"]) assert.ok(ids.privacy.has(id), `privacy.html#${id}`);
  for (const [name, page] of Object.entries(PAGE)) {
    const here = name.replace(".html", "");
    for (const [, path, hash] of own(page).matchAll(/href="(\/(?:terms|privacy|your-data|verify))?#([^"]+)"/g)) {
      const target = path ? path.slice(1) : here;
      assert.ok(ids[target].has(hash), `${name} links to ${target}#${hash}, which is not there`);
    }
  }
});

test("what counts toward a month: the kinds /how-it-works names, each counted as the code counts it", () => {
  const t = visible(terms);
  assert.match(terms, /<h2 id="card-counts">What counts toward a month's <span data-fill="proven">[^<]+<\/span><\/h2>/);
  assert.ok(t.includes("Every dollar that counts is one or the other. None of it is profit after your costs: a sale counts as the sale."));
  // every kind the marketing page lists (scripts/pages-v2.mjs COUNTS) is a kind the terms count
  const SAID = {
    "Orders won back, above what would have come anyway.": "An account won back, or an item bought again.",
    "An item a customer starts buying again.": "An account won back, or an item bought again.",
    "A product sold to an account that did not buy it before.": "A product sold to an account that did not buy it before.",
    "A higher price a customer actually paid.": "A higher price a customer actually paid.",
    "A supplier's price rise caught.": "A supplier's price rise caught, or a rebate claimed.",
    "A rebate claimed.": "A supplier's price rise caught, or a rebate claimed.",
    "A tool you cancelled.": "A tool you cancelled.",
    "A delivery that costs less to make.": "A delivery that costs less.",
    "Cash a slow payer kept waiting, paid sooner. Its cost is counted at 5% a year.": "A slow payer paying sooner.",
  };
  for (const kind of [...COUNTS.sales, ...COUNTS.savings]) {
    assert.ok(SAID[kind], `/how-it-works counts "${kind}", and this test does not know the terms' words for it`);
    assert.ok(t.includes(SAID[kind]), `the terms no longer count "${SAID[kind]}"`);
  }
  assert.ok(t.includes("5% a year, for one month"), "the cost of waiting, at the rate /how-it-works says");
  // the windows and the held-back draw, from the constants the code counts by (lib/agent.js)
  const weeks = PRICE_DAYS / 7, k = Math.round(1 / HOLD_BACK.share);
  const WORDS = ["no", "one", "two", "three", "four", "five", "six"];
  assert.ok(t.includes(`What the account orders in the ${MEASURE_AFTER_DAYS} days after the move, less what an account in its state orders in ${MEASURE_AFTER_DAYS} days with no note from us.`));
  assert.ok(t.includes(`It is checked over the ${MEASURE_AFTER_DAYS} days after it goes out (a price, over the ${weeks} weeks after it).`));
  assert.ok(t.includes(`over the ${weeks} weeks after it goes out, the new price less the price paid before, times the units bought, less the units that went away against the ${weeks} weeks before, at the old price.`));
  assert.ok(t.includes(`about one in ${WORDS[k]} of the accounts Hubris would write to is held back: no note of any kind goes to it for ${HOLD_BACK.days} days, so you only pay for what beats them.`));
  assert.ok(t.includes(`Once at least ${WORDS[HOLD_BACK.minHeld]} accounts of a kind have been held back and measured, a win of that kind counts only above what they ordered with no note, taken at the cautious end.`));
  assert.deepEqual(HOLD_BACK.kinds, ["slipping", "lapsed", "item_stopped", "slow_payer"]);
  assert.ok(t.includes("This applies to an account that is late, one that has gone quiet, one that stopped buying an item it bought again and again, and one that is slow to pay."));
  assert.ok(t.includes("The draw and every account held back are written on your Record"));
  assert.ok(t.includes("say so and we turn holding back off as one of your house rules."));
  // counted together, at the cautious end, once
  assert.ok(t.includes("The notes of one kind sent in a month (reminders, win-backs, notes about an item, offers) are counted together, never one by one"));
  assert.ok(t.includes("The total is never less than nothing, and it is counted only once all of them are measured."));
  assert.ok(t.includes("Each rate and share above is taken at the top of its 90% range, so one read from only a few cases is taken high, and less is credited, never more."));
  assert.ok(t.includes("With no history to read it from, nothing is credited."));
  assert.ok(t.includes("One line on your invoices counts toward one move only, the oldest, whatever kinds of move both are."));
  assert.ok(t.includes("A note to an account that is only late on its usual order is written down with no dollar range, because most late orders come anyway. It counts at most that account's usual 30 days."));
  assert.ok(t.includes("A move that lost money or could not be measured adds nothing. Writing a move down charges nothing."));
  assert.ok(t.includes(`a month is decided once its moves are checked, and by day ${offer.month_decided_day} after it began at the latest`));
});

test("how a dollar counts: the terms and the attribution block agree, and both hold what the code enforces", () => {
  const t = visible(terms), block = words(read("scripts/blocks/attribution.html"));
  assert.match(terms, /<h2 id="how-a-dollar-counts">How your Record counts a dollar<\/h2>/);
  assert.ok(block.includes("How your Record counts a dollar"));
  // the one list of labels the engine writes (engine/src/hubricon_engine/grades.py KINDS), named in both
  const py = read("engine/src/hubricon_engine/grades.py");
  const kinds = [...py.match(/^KINDS: dict\[str, str\] = \{([\s\S]*?)^\}/m)[1].matchAll(/"[a-z_]+": "([a-z ]+)"/g)].map((m) => m[1]);
  assert.deepEqual(kinds, ["direct", "price realised", "forecast check", "isolated", "attributable", "unmeasurable"]);
  for (const kind of kinds) {
    const title = `${kind.charAt(0).toUpperCase()}${kind.slice(1)}.`;
    assert.ok(block.includes(title), `the attribution block names "${title}"`);
    assert.ok(t.includes(title), `the terms name "${title}"`);
  }
  // every rule the block states is a rule of the terms. The two that work month by month belonged to a monthly
  // true-up the terms never applied to this plan: here a month is decided by the moves made in it.
  const MONTHLY = ["It has to last.", "Every month stands on its own."];
  const rules = [...read("scripts/blocks/attribution.html").matchAll(/<b>([^<]+)<\/b>/g)].map(([, r]) => r).filter((r) => r !== "Four rules apply to every dollar.");
  assert.ok(MONTHLY.every((r) => rules.includes(r)) && rules.length >= 13, "the block is the one this test knows");
  for (const rule of rules.filter((r) => !MONTHLY.includes(r))) assert.ok(t.includes(rule), `the terms no longer state "${rule}"`);
  for (const rule of MONTHLY) assert.ok(!t.includes(rule), `"${rule}" is not a rule of this plan`);
  // sentences the two share, word for word
  for (const same of [
    "They are agreed before any number is on it, so neither of us can bend them once one is.",
    `in the ${PRICE_DAYS / 7} weeks after the change against the ${PRICE_DAYS / 7} weeks before. Orders that went away count against it. The season is not taken out`,
    "Your own later numbers, set beside the sealed range",
    "Counted in full.",
    "Where we cannot separate our move from everything else, nothing is counted, and the Record says so.",
    "A smaller result is noise: the move closes and counts nothing.",
    "The same movement on the same account or product in the same period is credited to one move only, the oldest.",
    "If you question one, we open that record together. If it does not settle the question, the dollar comes off your Record.",
  ]) {
    assert.ok(block.includes(same), `the attribution block: "${same}"`);
    assert.ok(t.includes(same), `the terms: "${same}"`);
  }
  // the floor and the cap, as lib/calls.js grade() keeps them
  assert.equal(GRADING.floorCents, 2500);
  for (const side of [t, block]) assert.ok(side.includes(`Nothing under ${usd(GRADING.floorCents / 100)}.`) && side.includes("Never above the promise."));
  // what engine/tests/test_grades.py reads in both files
  for (const file of ["terms.html", "scripts/blocks/attribution.html"]) {
    const text = read(file).split(/\s+/).join(" ");
    assert.ok(text.includes("6 weeks after") && text.includes("6 weeks before") && text.includes("season"), file);
  }
});

test("what Hubricon does and never does, as the offer page says the terms say it", () => {
  const t = visible(terms);
  assert.ok(t.includes("Hubricon has no sign-in to your bank, your invoicing software or any other account of yours, and changes nothing in them."));
  assert.equal(STOP_WINDOW_HOURS, 24);
  assert.ok(t.includes(`a planned move shows in your app for ${STOP_WINDOW_HOURS} hours before it goes out, with a "Stop this" button. A move outside them waits for your yes. Silence never widens your rules.`));
  assert.equal(DEFAULT_RULES.max_messages_per_buyer_per_week, 1);
  assert.ok(t.includes("at most one message to any one customer a week unless you set fewer, and never to your top accounts without a heads-up to you first"));
  assert.ok(t.includes("Every such email carries your business's postal address and an unsubscribe link, and a customer who unsubscribes gets no more of them."));
  assert.ok(t.includes("Hubricon's software sends no text messages."));
  assert.ok(t.includes("We never contact your customers for ourselves, sell their details or use them for another client."));
  // the engineer is AI, and the terms say so
  assert.ok(t.includes("Hubris is our software. It is an AI engineer"));
  assert.ok(t.includes("We promise the method") && t.includes("We do not promise a result."));
  // what an owner's own AI app can do through the connector (lib/owner_mcp.js)
  assert.ok(t.includes("Nothing it sends reaches a customer or a supplier, charges anything, writes a move on your Record or changes your books."));
  // leaving
  assert.ok(t.includes("Pause or cancel at any time, online, under Your plan in your app, in two clicks, with no call."));
  assert.ok(t.includes("Your bank statements and invoicing exports are deleted 30 days after you cancel, or at once if you ask."));
});

test("data and consent: one client's data never advises another without the one consent the terms name", () => {
  const t = visible(terms), p = visible(privacy), yd = visible(yourData);
  assert.match(terms, /<h3 id="confidentiality">/);
  assert.ok(t.includes("We never use one client's data to advise another."));
  assert.ok(t.includes("Nothing at checkout asks for it, ticks it for you or bundles it into the payment. Without it, your data informs no other client."));
  assert.ok(t.includes("what your account adds is outcomes only: what a kind of move did, as a share or a rate, such as how often an account that went quiet came back."));
  assert.ok(t.includes("The consent lasts only while we work for you. It ends the day our work for you ends, or sooner if you untick it on your private page."));
  assert.ok(p.includes("what a kind of move did, as a share or a rate, such as how often an account that went quiet came back"));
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
  // what a booking keeps of a file read before the call (lib/book.js readKept): the finds carry the account's name
  assert.match(read("lib/book.js"), /finds: r\.finds\.slice\(0, 11\)\.map\(\(f\) => \(\{ kind: f\.kind, who: f\.who,/);
  assert.ok(p.includes("up to eleven findings, each with the account's name, what kind of finding it is and a dollar range"));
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
  Anthropic: ["engine/src/hubricon_engine/narrate.py", /anthropic/i, "lib/ai_build.js", /anthropic|claude-/i, "api/owner.js", /@anthropic-ai\/sdk/],
  GitHub: [".github/workflows/operator.yml", /cron/],
  Loom: ["engine/src/hubricon_engine/briefing.py", /loom\.com/],
  ElevenLabs: ["engine/src/hubricon_engine/tts.py", /elevenlabs/i],
  Instantly: ["engine/src/hubricon_engine/instantly.py", /instantly/i],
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
  // the checker's own page script draws what a visitor reads on /verify
  const js = read("assets/verify.js");
  assert.doesNotMatch(js.replace(/^\s*\/\/.*$/gm, ""), DASH, "assets/verify.js draws a dash on the page");
  for (const part of NAME) assert.ok(!js.includes(part), "assets/verify.js names the founder");
});
