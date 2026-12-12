// The demo at hubricon.com/demo (docs/build/SPEC.md section 14.4; rebuilt on the founder's word of 2026-12-07, Hubris
// as their forward-deployed engineer): the eight steps in the Meet's order, what Hubris builds for them one thing per
// screen (their ordering page, the notes it wrote in their name), their morning once it runs, the price, the money
// back, the presenter's window, and the discovery answers kept for the learning room. No figure is added up. Every prospect, figure and answer here is invented; the sample is Henderson Supply's made-up data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { BEATS, BUILT, DISCOVERY, PROSPECT, STEPS, answersOf, demoTree, figuresFor, fill, findsOf, greyRootOf, move, prospectOf, readAnswers, sayFor, scriptVars } from "./demo.js";
import { messageFor } from "./notes.js";
import { SCRIPT } from "./demo_script.js";
import { CHARGE_LINE, CHECKED_DAYS, PROMISE, demoStage, leftSay, liveExample, liveOut, orderOnDay, presenterStrip } from "./demo_page.js";
import { personalise } from "./meet.js";
import { withPhotos } from "./hero_phone.js";
import { memoryCaller } from "./caller_data.js";
import { handleForest } from "./forest_route.js";
import { learningView } from "./forest_rooms.js";
import { FEE_CENTS, MONEY_BACK_DAYS, MONEY_BACK_LAST_DAY } from "./forest.js";
import { MONEY_BACK_LAST_DAY as CHECKOUT_LAST_DAY } from "./checkout.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SAMPLE = JSON.parse(read("assets/demo-henderson.json"));
const OFFER = JSON.parse(read("data/offer.json"));
const WHO = { business: "Trinity Produce Co.", first: "Rosa", city: "Plano" };
const VIEW = personalise(SAMPLE, WHO);
const SAID = { accounts: "60", worth: "24000", tool: "Fresho", toolMonthly: "499", who: "Maria", hours: "3", how: "Texts to my cell, mostly after 9pm." };
// what a site booking kept of a visitor's file (lib/book.js keptOf): totals and finds, never a row
const OWN = { low: 3100000, high: 4800000, accounts: 52, asOf: "2026-12-01", waitingWeeklyCents: 78000,
  finds: [{ kind: "slipping", who: "Lone Star Grill", low: 900000, high: 1800000, detail: "Ordered every 9 days for 14 months. Nothing for 18 days." }] };
const SIZE = { width: 1120, height: 773, phone: false };
const SAMPLE_F = figuresFor({}, VIEW.demo.found);
const OWN_F = figuresFor({ ...WHO, figures: OWN }, VIEW.demo.found);
const ctx = (over = {}) => ({ view: VIEW, answers: SAID, figures: SAMPLE_F, who: WHO, ...SIZE, ...over });
const at = (shows) => BEATS.findIndex((b) => b.shows === shows);

// A maker selling to businesses is in the plan too (docs/build/SPEC.md section 0.5): its sample is an invented maker,
// and the presenter says so, never "distributor".
test("the sample says what it is: an invented distributor, or what a maker's sample is", () => {
  assert.equal(SAMPLE_F.is, "distributor");
  assert.match(sayFor(at("attack"), SAID, SAMPLE_F, WHO), /In the sample, an invented distributor, /);
  const maker = figuresFor({}, VIEW.demo.found, { ...VIEW.demo.made, is: "print shop" });
  assert.match(sayFor(at("attack"), SAID, maker, WHO), /In the sample, an invented print shop, /);
  assert.match(presenterStrip(at("attack"), ctx({ figures: maker })), /the accounts on screen are the sample&#39;s, an invented print shop\./);
  assert.equal(figuresFor({ figures: OWN }, VIEW.demo.found, { is: "print shop" }).is, undefined, "their own file is theirs");
});

test("eight steps in the Meet's order, twenty minutes: their morning first, then what Hubris builds, with an order they type", () => {
  assert.deepEqual(STEPS.map((s) => s.title), ["Frame", "Discovery", "Your morning", "What Hubris builds", "The price", "Only when it pays", "The cost of waiting", "The close"]);
  assert.equal(STEPS.reduce((n, s) => n + (s.minutes ?? 0), 0), 20);
  assert.deepEqual(BEATS.map((b) => b.shows), ["open", "listen", "morning", "foundation", "live", "attack", "defense", "proof", "ai", "price", "guarantee", "waiting", "setup"]);
  assert.deepEqual(BUILT.map((r) => r.key), ["foundation", "attack", "defense", "proof", "ai"], "one thing built per screen of the offer");
  assert.equal(move(0, -1), 0, "never before the first screen");
  assert.equal(move(BEATS.length - 1, 1), BEATS.length - 1, "never past the last");
  assert.equal(move(2, 1), 3);
  assert.equal(leftSay(at("listen"), 0, 30_000), "5 min left");
  assert.equal(leftSay(0, 0, 150_000), "2 min over");
  assert.equal(leftSay(at("waiting"), 0, 0), "One line.");
});

test("Hubris works on their file: the notes it wrote, in their name, are the very words it sends", () => {
  // the finds each screen acts on: the slipping and quiet accounts, then the old price and the late payer
  assert.deepEqual(findsOf(SAMPLE_F, ["slipping", "lapsed"]).map((x) => x.who), ["Acme Foods", "Blue Door Catering"]);
  assert.deepEqual(findsOf(OWN_F, ["stale_price"]), [], "their own file, and only theirs");
  // the sign-off is theirs, and a name ending in a full stop never signs off with two
  assert.equal(messageFor({ kind: "slipping" }, { business: "Trinity Produce Co.", owner: "Rosa Ruiz" }),
    "Hi, it's Rosa, Trinity Produce Co. Your usual order hasn't come in yet this week. Want me to send the same as last time?");
  const v = scriptVars(SAID, SAMPLE_F, WHO);
  assert.deepEqual([v.account, v.priced, v.late, v.who, v.hours], ["Acme Foods", "Cedar Creek Café", "Northside Grill", "Maria", "three hours"]);
  assert.equal(scriptVars({ who: "the whole front office team" }, null, {}).who, null, "not a name: the line without it");
  assert.equal(sayFor(at("foundation"), SAID, SAMPLE_F, WHO), "First, your ordering page, already built with your name on it. Your customers open it and tap Repeat last order, and Maria can stop typing orders. And see the box above the button: it offers each customer what places like theirs buy and they don't.");
  assert.equal(sayFor(at("foundation"), {}, SAMPLE_F, WHO), SCRIPT.foundation.missing, "nobody named yet: the line without the name");
  // who takes the orders, said back to them: "me and Maria" is "you and Maria", and two people take a plural verb
  assert.deepEqual([scriptVars({ who: "Me and Maria" }).who, scriptVars({ who: "Me and Maria" }).many], ["you and Maria", true]);
  assert.deepEqual([scriptVars({ who: "me" }).who, scriptVars({ who: "Maria" }).many], ["you", false]);
  assert.match(sayFor(at("waiting"), { who: "Me and Maria", hours: "3" }), /^Every week without Hubricon, you and Maria will spend three hours a day typing orders/);
});

test("their tool grows in as the grey root, in place of the sample's", () => {
  assert.deepEqual(SAMPLE.tree.grey.map((g) => g.label), ["FRESHO · $499/MO"], "the sample's own");
  assert.deepEqual(greyRootOf({ tool: "Pepper", toolMonthly: "300" }), { key: "tool:Pepper", label: "PEPPER · $300/MO", monthly: 300 });
  assert.deepEqual(demoTree(SAMPLE.tree, {}).grey, [], "no grey root until Hagen types it");
  assert.equal(greyRootOf({ tool: "Pepper" }), null, "a tool without its cost is not a root yet");
});

test("the script's lines are filled from what was typed and found, and fall back when a figure is missing", () => {
  assert.equal(fill("Hi {first}.", { first: "Rosa" }), "Hi Rosa.");
  assert.equal(fill({ say: "In {source}: {account}.", missing: "No account." }, { source: "x" }), "No account.");
  assert.equal(fill("Hi {first}.", {}), null);
  assert.equal(sayFor(at("attack"), SAID, SAMPLE_F, WHO), "Second, the accounts that are slipping. In the sample, an invented distributor, Acme Foods has gone quiet. Hubris has already written the note, in your name, so they hear from you before they're gone.");
  assert.match(sayFor(at("attack"), SAID, OWN_F, WHO), /In the file you sent, Lone Star Grill has gone quiet\./);
  assert.equal(sayFor(at("defense"), SAID, OWN_F, WHO), SCRIPT.defense.missing, "no old price or late payer in their file: none named");
  assert.equal(sayFor(at("morning"), SAID, SAMPLE_F, WHO), "Before I show you how, Rosa, here's where you end up: a morning like this one. Orders came in overnight and nobody typed them. Acme Foods heard from you. You check one screen with your coffee, and Hubris did the rest.");
  assert.equal(sayFor(at("price"), SAID, SAMPLE_F, WHO), "All of it is $1,000 a month.");
  assert.equal(sayFor(at("waiting"), SAID, OWN_F, WHO), "Every week without Hubricon, Maria will spend three hours a day typing orders, and the accounts going quiet stay quiet.");
  assert.equal(sayFor(at("waiting"), {}, null, WHO), SCRIPT.waiting.missing);
  // the risk reversal in the founder's words (2026-12-12): the first fee starts it, then only a month that made them the
  // fee is paid; never "pay nothing", since the first fee is paid today
  assert.equal(sayFor(at("guarantee")), "And here's the part I like best. Your first $1,000 starts it. After that, you only pay in a month we've made you $1,000, on your own invoices. A month we don't, you don't pay. Leave any time, and take everything with you.");
  assert.match(sayFor(at("setup")), /\$1,000 today starts it\. After that, you're only charged for a month Hubris has made you \$1,000\.$/);
  assert.match(sayFor(at("live")), /^Now you try\. Type an order in the chat/);
  for (let i = 0; i < BEATS.length; i++) {
    const line = sayFor(i, SAID, SAMPLE_F, WHO);
    assert.ok(line, `${BEATS[i].shows}: a line to say`);
    assert.doesNotMatch(line, /\{\w+\}|undefined|null|NaN/, `${BEATS[i].shows}: every brace filled`);
    assert.doesNotMatch(line, /pay nothing|\$0\b|nothing is charged until|your business(?! use)/i, `${BEATS[i].shows}: nothing untrue`);
    assert.doesNotMatch(line, /a year|times what|estimate/i, `${BEATS[i].shows}: no figure added up or multiplied`);
  }
  // discovery's next line is the first question not yet answered
  assert.equal(sayFor(at("listen"), {}), DISCOVERY[0].q);
  assert.equal(sayFor(at("listen"), { accounts: "60", worth: "24000", lost: "In March", how: "Texts" }), "How's that working for you?");
  const all = Object.fromEntries(DISCOVERY.map((d) => [d.key, "x"]));
  assert.equal(sayFor(at("listen"), all), SCRIPT.listenDone);
});

test("the risk reversal and the charge line say the founder's terms, from data/offer.json's fee", () => {
  // Hagen, 2026-12-12: "after their first $1,000 charge, which is their initiation. They will never be charged again until
  // that $1,000 is proven every single month." The site's charge_line follows on his word (the demo first, for Saturday).
  assert.equal(PROMISE, "After today, you only pay in a month we've made you $1,000.");
  assert.equal(CHARGE_LINE, "$1,000 today starts it. After that, $1,000 only for a month that's made you $1,000. Cancel online.");
  for (const line of [PROMISE, CHARGE_LINE]) assert.doesNotMatch(line, /back in full|refund|money back/i, "one risk reversal, his");
  assert.equal(MONEY_BACK_LAST_DAY, CHECKOUT_LAST_DAY);
  assert.equal(MONEY_BACK_DAYS, OFFER.money_back_days);
  assert.equal(FEE_CENTS, OFFER.monthly_fee_usd * 100);
});

test("each screen puts its one thing on the shared window, the sample's under SAMPLE DATA, in the prospect's name", () => {
  const html = Object.fromEntries(BEATS.map((b, i) => [b.shows, demoStage(i, ctx())]));
  // the tag where the sample shows; discovery, the price, the money back, the cost of waiting and the close are their
  // own words and the terms
  const sampled = ["open", "foundation", "live", "attack", "defense", "proof", "ai", "morning"];
  for (const [shows, h] of Object.entries(html)) {
    if (sampled.includes(shows)) assert.match(h, /<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA · Plano<\/p>/, `${shows}: the tag`);
    else assert.ok(!h.includes("fo-demo-tag"), `${shows}: no tag`);
    assert.ok(!h.includes("Henderson Supply"), `${shows}: never the sample's name`);
    assert.ok(!/MADE-UP|<td\b/.test(h), `${shows}: no file name and no row`);
    assert.ok(!/undefined|NaN|\{\w+\}/.test(h.replace(/<svg[\s\S]*?<\/svg>/g, "")), `${shows}: nothing unfilled`);
  }
  // Frame: the owner app's tree, the prospect's name across the top
  assert.match(html.open, /<p class="ow-business">Trinity Produce Co\.<\/p>/);
  // what the screen is, over the greeting, and the app's words made plain: drafts, and who expects what
  assert.match(html.open, /<p class="ow-tag dm-open-cap">Your morning, once Hubris is built<\/p><h1 class="ow-greeting">/);
  assert.match(html.open, /\d+ drafts wait for your yes\./);
  assert.doesNotMatch(html.open, /moves? waits? for your yes|>I expect /);
  assert.match(html.open, /class="ow-move-exp">Hubris expects /);
  // Discovery: their words on the board, an empty field left empty
  assert.match(html.listen, /<h1 class="dm-h" id="dm-board-h">Your business, in your words\.<\/h1>/);
  // six cards, one per subject: how orders come in with how that's working and what it costs, the tool with its price,
  // who takes the orders with the hours; each its subject, what they said, then the question still to ask; the next card
  // to ask marked, the ones after it quieter
  assert.equal((html.listen.match(/<div class="dm-said-i/g) || []).length, 6);
  assert.match(html.listen, /<div class="dm-said-i is-said" data-said="tool"><dt>Ordering tool<\/dt><dd>Fresho<\/dd><dd><span class="ow-money">\$499<\/span> a month<\/dd><\/div>/);
  assert.match(html.listen, /<div class="dm-said-i is-said" data-said="who"><dt>Who takes orders<\/dt><dd>Maria<\/dd><dd>3 hours a day<\/dd><\/div>/);
  for (const k of ["toolMonthly", "hours", "working", "costing"]) assert.ok(!html.listen.includes(`data-said="${k}"`), `${k} is asked on its subject's card`);
  assert.match(html.listen, /<div class="dm-said-i is-next" data-said="lost"><dt>Last lost one without noticing<\/dt><dd class="dm-said-q">When did you last lose one without noticing\?<\/dd><\/div>/);
  assert.match(html.listen, /<div class="dm-said-i is-later" data-said="how"><dt>How orders come in<\/dt><dd>Texts to my cell, mostly after 9pm\.<\/dd><dd class="dm-said-q">How&#39;s that working for you\?<\/dd><\/div>/);
  const all = demoStage(at("listen"), ctx({ answers: { ...SAID, lost: "In March", working: "Badly", costing: "Two orders a week" } }));
  assert.equal((all.match(/is-said/g) || []).length, 6, "everything answered: every card said, none marked next");
  assert.ok(!/is-next|is-later|dm-said-q/.test(all));
  // What Hubris builds: each screen's point as its headline, then all five pieces as progress (the ones shown, the one on
  // screen, the ones to come), the label saying which of five; and no figure anywhere on it
  const offer = ["foundation", "attack", "defense", "proof", "ai"];
  for (const [i, k] of offer.entries()) {
    const states = [...html[k].matchAll(/<li class="dm-row is-(\w+)" data-row="(\w+)">/g)].map((m) => `${m[2]}:${m[1]}`);
    assert.deepEqual(states, offer.map((r, j) => `${r}:${j < i ? "done" : j === i ? "new" : "next"}`), `${k}: the progress`);
    assert.match(html[k], new RegExp(`<p class="ow-tag">${i + 1} of 5 · Built by Hubris for Trinity Produce Co\\.</p><div class="dm-side">`), `${k}: the label`);
    assert.match(html[k], /<\/div><ol class="dm-stack" aria-label="What Hubris builds">/, `${k}: the headline above the progress`);
    assert.equal((html[k].match(/<h2 class="dm-side-t">/g) || []).length, 1, `${k}: one headline`);
    // each names where it goes: the ordering page to the order they type, the last of five to the price; Back beside each
    const forward = `Next: ${{ foundation: "Try it with an order", ai: "The price, all five" }[k] ?? BUILT[i + 1].title}`;
    assert.ok(html[k].includes(`<div class="dm-go"><button type="button" class="dm-next" data-step-by="1">${forward} <span aria-hidden="true">→</span></button><button type="button" class="dm-back" data-step-by="-1">← Back</button></div>${k === "proof" || k === "ai" ? '<p class="dm-terms dm-lead">' : "</div>"}`), `${k}: the way forward, and back`);
  }
  assert.match(read("assets/demo-app.js"), /const next = role\(\) !== "presenter" && e\.target\.closest\?\.\("\.dm-stage \[data-step-by\]"\);\n  if \(next\) \{ hint\(false\); stepBy\(Number\(next\.dataset\.stepBy\)\); return; \}/, "the shared window's Next moves it as the arrow keys do");
  assert.match(html.foundation, /<li class="dm-row is-new" data-row="foundation"><span class="dm-n">01<\/span><p class="dm-row-t">Your ordering page<\/p><\/li>/);
  // what the file shows, in words over the headline (the cards carry the figures, so none is said twice), then what
  // changes, as 03 and 04 say theirs; no claim about their business today
  assert.ok(html.defense.includes('<div class="dm-side"><p class="dm-was">In the sample file: one account still on last year&#39;s prices, and one paying late.</p><h2 class="dm-side-t">From now on: this year&#39;s prices, and every late invoice chased.</h2></div>'), "defense: what the file shows, in words, then the outcome");
  assert.doesNotMatch(html.defense.match(/<p class="dm-was">[\s\S]*?<\/p>/)[0], /\$/, "no figure over the headline: the cards say them");
  assert.equal((html.defense.match(/<p class="dm-yes-k">Your yes sends it from your email\.<\/p><\/div>/g) || []).length, 2, "defense: what a yes does, beside each Yes");
  assert.match(html.defense, /still on last year&#39;s prices: about <span class="ow-money">\$235<\/span> a month left on the table.[\s\S]*about <span class="ow-money">\$3,356<\/span> tied up/, "the same figures the cards say");
  // the Record's screen: what the owner will see as the headline; the terms, whole and in ink, right under the card
  // that counts toward them, its lead line a quiet label
  assert.ok(html.proof.includes('<div class="dm-side"><p class="dm-was">In the sample file: one reorder reminder, worked through to day 30.</p><h2 class="dm-side-t">You&#39;ll see what every note and price made you, on your own invoices.</h2></div>'), "proof: what the entry is drawn from, as 03 to 05 open, then what the owner will see");
  for (const [k, lead] of [["proof", "This is how every month is counted."], ["ai", "All five, on these terms."]]) assert.ok(html[k].includes(`</div><p class="dm-terms dm-lead"><span class="dm-band-k">${lead}</span>$1,000 today starts it. After that, $1,000 only for a month that&#39;s made you $1,000. Cancel online.</p></div>`), `${k}: the terms with their lead line, in ink`);
  for (const k of offer.filter((x) => x !== "proof" && x !== "ai")) assert.doesNotMatch(html[k], /dm-lead|dm-band-k/, `${k}: the lead line is on the Record's screen and the last piece's`);
  // the last piece's button is the last word before the morning: the same terms with it, above it on every width
  for (const k of offer.filter((x) => x !== "ai" && x !== "proof")) assert.doesNotMatch(html[k], /class="dm-terms"/, `${k}: the terms on the Record's screen and the last one only`);
  for (const k of offer) assert.doesNotMatch(html[k], /a year|WORTH|data-count|times what/, `${k}: no figure added up`);
  // their ordering page; what they said about today above what their customers do tomorrow, as the headline
  assert.match(html.foundation, /<div class="dm-side"><p class="dm-was">Today, in your words: \u201cTexts to my cell, mostly after 9pm\.\u201d The sample file has about <b>\d+ orders a week<\/b>\.<\/p><h2 class="dm-side-t">Tomorrow: every order reaches you already typed and priced\.<\/h2><p class="dm-src">An invented example, with your name on it<\/p><\/div><ol class="dm-stack"[\s\S]*<div class="dm-visual" data-visual="foundation"><figure class="dm-phone">[\s\S]*class="or"/);
  // and the same order as it lands on the owner's side, the screen's point: who tapped, the heading, every line of it, its
  // total, priced, and that every order on the page lands so
  assert.match(html.foundation, /<\/div><\/div><\/div><div class="dm-arrive"><p class="dm-arrive-k">([^<]+) taps Repeat\. In your orders:<\/p><p class="dm-arrive-h">Typed and priced\. Ready to pick\.<\/p><ul class="dm-arrive-l">(<li><span>\d+<\/span><span>[^<]+<\/span><\/li>){5}<\/ul><p class="dm-arrive-t"><span>\1<\/span><span class="ow-money">\$[\d,]+\.\d\d<\/span><\/p><p class="dm-arrive-n">The sample file has about <b>\d+ orders a week<\/b>\. Each one placed on your page lands like this, with nothing for you to type\.<\/p><\/div><\/figure>/);
  assert.match(html.foundation, /<li><span>3<\/span><span>Salsa, 1 gal, 4 ct<\/span><\/li>/, "the lines the phone shows, all five");
  // three lines of the last order and "and 2 more", so the one suggestion fits the phone's window above the button
  // (assets/hubricon.css pins both; `node scripts/demo-still.mjs --names` measures them in every trade)
  assert.equal((html.foundation.match(/<ul class="or-lines">([\s\S]*?)<\/ul>/)[1].match(/<li/g) || []).length, 3);
  assert.match(html.foundation, /data-more>and 2 more<\/button>/);
  assert.match(html.foundation, /class="or-suggest"><span class="or-pic" aria-hidden="true"><svg[^>]*><path d="[^"]+"\/><\/svg><\/span><span class="or-suggest-t">Places like yours also order fryer oil\./);
  // the slipping account on one card: why, its usual rhythm and the days since, and the note Hubris wrote, in their name
  assert.match(html.attack, /<div class="dm-visual" data-visual="attack"><article class="dm-note dm-acct"><div class="dm-note-top"><p class="ow-tag">Acme Foods · slipping<\/p><p class="dm-rec-st">Waiting for your yes<\/p><\/div>/);
  assert.match(read("lib/owner_verdict.js"), /needs_yes: "Waiting for your yes"/, "the state is the app's own word");
  // its story in one line read from the find's own sentence (18 days quiet, about $2,095 every 9 days), so the sentence
  // itself is not said twice; money in the blue
  assert.match(html.attack, /<\/div><figure class="dm-rh"><p class="dm-rh-big"><span class="money">18 days quiet\.<\/span> It usually orders about <span class="ow-money">\$2,095<\/span> every 9 days\.<\/p><svg viewBox="0 0 560 40" role="img" aria-label="Acme Foods: an order every 9 days, then 18 days without one">/);
  assert.ok(!html.attack.includes("dm-note-why"));
  // what they said about the last one lost, and what happens next time, as the headline
  assert.match(html.attack, /<div class="dm-side"><h2 class="dm-side-t">Next time: the account that&#39;s slipping hears from you while it&#39;s still yours\.<\/h2><\/div><ol class="dm-stack"/);
  assert.match(demoStage(at("attack"), ctx({ answers: { ...SAID, lost: "Back in August. A cafe we'd had six years" } })), /<div class="dm-side"><p class="dm-was">Last time, in your words: \u201cBack in August\. A cafe we&#39;d had six years\.\u201d<\/p>/);
  // six orders at its gap, the one that was due, and the days since in the blue
  const rh = html.attack.match(/<figure class="dm-rh">[\s\S]*?<\/figure>/)[0];
  assert.equal((rh.match(/<circle cx="[\d.]+" cy="20" r="6" fill="currentColor"\/>/g) || []).length, 6);
  assert.match(rh, /<circle class="dm-rh-due"/);
  assert.match(rh, /<g class="money"><line/);
  assert.match(html.attack, /<figcaption><span>● An order<\/span><span>○ The one that didn't come<\/span><span class="money">━ Days quiet<\/span><\/figcaption><\/figure><div class="dm-mail"><dl class="dm-mail-h"><div><dt>From<\/dt><dd>Rosa, Trinity Produce Co\.<\/dd><\/div><div><dt>To<\/dt><dd>Acme Foods<\/dd><\/div><div><dt>Subject<\/dt><dd>Trinity Produce Co\.: your next order<\/dd><\/div><\/dl><blockquote class="dm-note-w">/, "on its own, the note as the email the account opens");
  assert.match(read("lib/outreach.js"), /subject: subjectFor\(find, business\),/, "the subject the demo shows is the one the email goes out with");
  assert.match(html.attack, /<\/blockquote><\/div><div class="dm-yes"><div class="ow-row" aria-hidden="true"><span class="ow-yes">Yes<\/span><span class="ow-save">No<\/span><\/div><p class="dm-yes-k">Your yes sends it from your email\.<\/p><\/div><p class="dm-note-src">In the sample file · An\u00a0invented\u00a0example<\/p><\/article><\/div>/, "the app's Yes and No under the draft, the source on the card's own edge");
  assert.match(read("lib/owner_page.js"), /data-answer="yes"[^>]*>Yes<\/button><button class="ow-save" type="button" data-answer="no"[^>]*>No<\/button>/, "the drawn Yes and No are the app's own");
  assert.doesNotMatch(html.attack, /data-glide|<svg[^>]*class="tree/, "no crop of the tree");
  assert.match(html.attack, /<blockquote class="dm-note-w">Hi, it&#39;s Rosa, Trinity Produce Co\. Your usual order hasn&#39;t come in yet this week\./);
  assert.match(html.attack, /In the sample file · An\u00a0invented\u00a0example/);
  // the old price leads with its note open; the late payer folded under it, a row that opens its note in place
  assert.match(html.defense, /Cedar Creek Café · on old prices[\s\S]*your prices are still last year&#39;s[\s\S]*<p class="dm-note-src">In the sample file · An\u00a0invented\u00a0example<\/p><\/article>[\s\S]*Northside Grill · pays late[\s\S]*past their terms/);
  // each said money first, from its find's own sentence, so the sentence is not said twice
  // set out as the sentence says it: the account on last year's prices, your other accounts on this year's, the gap a
  // bracket in the blue, named
  assert.ok(html.defense.includes('<figure class="dm-rh"><p class="dm-rh-big">Cedar Creek Café is still on last year&#39;s prices: about <span class="ow-money">$235</span> a month left on the table.</p></figure><div class="dm-mail"><dl class="dm-mail-h">'), "the gap said once, large, then the note as the email the account opens, as on 04");
  assert.match(html.defense, /<figure class="dm-rh"><p class="dm-rh-big">It usually pays <span class="money">27 days late<\/span>: about <span class="ow-money">\$3,356<\/span> tied up\.<\/p><svg viewBox="0 0 560 40" role="img" aria-label="Northside Grill: due in 30 days, paid in 57">/);
  // the days past terms in the blue, and each point named under the line where it sits: invoiced at its start, due on
  // the terms' day (294.2 of the drawing's 560: 52.5%), paid at its end
  assert.match(html.defense, /<g class="money"><line x1="[\d.]+" y1="20" x2="550" y2="20"[^>]*\/><\/g>[\s\S]*<figcaption class="dm-rh-at"><span style="left:1\.8%">Invoiced<\/span><span style="left:52\.5%">Due, day 30<\/span><span style="left:98\.2%">Paid, day 57<\/span><\/figcaption><\/figure><blockquote/, "the days past terms in the blue, to the day it was paid");
  assert.ok(!html.defense.includes("dm-note-why"));
  assert.equal((html.defense.match(/<p class="dm-rec-st">Waiting for your yes<\/p>/g) || []).length, 2, "each draft waits for their yes");
  assert.ok(!html.defense.includes("dm-sub") && !html.defense.includes('<p class="dm-small">Written by Hubris'), "how it goes out is said once, beside the yes");
  assert.equal((html.defense.match(/<div class="dm-yes">/g) || []).length, 2, "a Yes and No under each draft");
  assert.equal((html.defense.match(/<div class="dm-yes"><div class="ow-row" aria-hidden="true">/g) || []).length, 2, "the Yes and No under each note");
  assert.equal((html.defense.match(/class="dm-yes-k/g) || []).length, 2, "what a yes does, beside each Yes");
  assert.ok(!html.defense.includes("dm-yes-all"), "said on each card, not under both");
  assert.ok(html.defense.includes('<div class="dm-visual" data-visual="defense"><div class="dm-notes is-lead"><article class="dm-note dm-acct"><div class="dm-note-top"><p class="ow-tag">Cedar Creek Café · on old prices</p>'), "the old price leads, open");
  assert.match(html.defense, /<\/article><details class="dm-fold"><summary><span class="ow-tag">Northside Grill · pays late<\/span><span class="dm-fold-w">It usually pays <span class="money">27 days late<\/span>: about <span class="ow-money">\$3,356<\/span> tied up\.<\/span><span class="dm-fold-go">Show the note Hubris wrote<\/span><\/summary><article class="dm-note">/, "the late payer folded to its one line, its note a tap away");
  assert.match(read("assets/demo.css"), /\.dm-fold\[open\] > summary \{ display: none; \}/, "opened, the row becomes the whole card");
  assert.equal((html.proof.match(/<svg/g) || []).length, 0, "the scale is drawn in the page, not a picture; the seal is a line of text");
  assert.match(html.proof, /<\/ul><\/div><\/div><\/dl><p class="dm-rec-k dm-rec-src">An invented example<\/p><\/div><\/figure>/, "the rows, step 3's picture and its key, then the label, last in the card");
  // one entry of the Record: the move the first screen shows waiting, its state still the app's own word; then its path
  // worked once, in round figures: sealed with its range before it goes out (the seal said beside it), what the invoices
  // show 30 days after, and what of that counts toward the $1,000, by the low end of the range (lib/calls.js)
  assert.ok(html.proof.includes('Your Record · one entry</p></div><p class="dm-rec-if">A reorder reminder to Acme Foods, with its usual order attached. If you say yes:</p>'), "the entry, and that what follows waits on a yes");
  assert.ok(html.proof.includes('<dl class="dm-rec-dl"><div><dt>1 · Estimate, written before it goes out</dt><dd><span class="ow-money">$1,695</span> to <span class="ow-money">$3,390</span> more in orders</dd></div><div><dt>2 · Counted on day 30</dt><dd><span class="ow-money">$2,500</span> more than Acme Foods would have ordered on its own</dd><p class="dm-rec-seal">\u201cOn its own\u201d: how often a quiet account came back without a note, read from your own invoices.</p></div><div><dt>3 · Against your $1,000</dt><dd>Covered: this one entry, <span class="ow-money">$2,500</span>, is more than your $1,000.</dd><div class="dm-rec-fig">'), "three rows in time order: written down, counted, what counts (lib/calls.js: inside the range, all of it)");
  // one track from $0 to the estimate's top, the $1,000 marked, day 30 inside the band: 1,000 / 3,390 and 2,500 / 3,390
  assert.ok(html.proof.includes('<div class="dm-rec-fig"><div class="dm-scale-bar" role="img" aria-label="Day 30: $2,500, inside the estimate of $1,695 to $3,390, past the $1,000"><i class="dm-scale-band" style="left:50%;right:0"></i><i class="dm-scale-fee" style="left:29.5%"></i><span class="dm-scale-feek" style="left:29.5%">$1,000</span><i class="dm-scale-at" style="left:73.7%"></i><span class="dm-scale-end is-0">$0</span><span class="dm-scale-end is-hi">$3,390</span></div><ul class="dm-scale-key"><li><i class="is-at" aria-hidden="true"></i><span><span class="ow-money">$2,500</span>: counted on day 30</span></li><li><i class="is-band" aria-hidden="true"></i>$1,695 to $3,390: the estimate, written first</li><li><i class="is-fee" aria-hidden="true"></i>$1,000: your first month</li></ul></div></div></dl>'), "one bar from $0: what was counted, the estimate's ends and name, and the $1,000, each in its own tier");
  assert.equal((html.proof.match(/class="dm-scale-bar"/g) || []).length, 1, "one bar, not the range drawn twice");
  assert.doesNotMatch(html.proof, /anyway/, "the baseline said in plain words");
  assert.match(read("assets/demo.css"), /\.dm-scale-end\.is-0 \{ left: 0; \}/, "the track starts at $0, said at its start");
  assert.ok(!html.proof.includes("dm-rec-st"), "the worked entry shows what day 30 would bring: no state pill to say it's unsent and graded at once");
  assert.ok(!html.proof.includes("dm-ledger"), "one scale, not a ledger beside it");
  assert.ok(!html.proof.includes('class="dm-yes"'), "the Yes and No are on the notes; the Record shows what follows");
  // what counts (lib/calls.js grade, and the proven total sums landed calls only, lib/forest.js): at least the low end
  // to land, then what it made, never above the high end; said in the pay line, the steps and the footnote, no bar
  assert.ok(!html.proof.includes("dm-rec-band") && !html.proof.includes("dm-rec-steps"), "the rule said in the ledger, once");
  assert.doesNotMatch(html.proof, /dm-rec-bar|dm-rec-line|dm-rec-cap|Below the range/, "the rule drawn, not said beside it too");
  assert.doesNotMatch(html.proof, /dm-rec-ticks|dm-rec-rows|dm-rec-check/, "one style per figure: no tick row, no second table");
  // blue for the range written down and the worked $2,500, said and counted; the rule and the cap in ink
  assert.equal((html.proof.match(/class="ow-money"/g) || []).length, 5, "proof: the estimate and the worked figure on their rows, the figure again in step 3 and in the key, in blue; the bar's ends, the rule and the fee in ink");
  // the worked figure is the rule's own arithmetic: inside the range, what it made counts in full
  assert.ok(2500 >= 1695 && Math.min(2500, 3390) === 2500);
  assert.match(read("lib/calls.js"), /let credited = Math\.min\(Math\.max\(0, measuredCents\), promise\);/, "what it made, never above the promise");
  assert.match(read("lib/forest.js"), /const landed = calls\.filter\(\(c\) => c\.state === "landed"\);\n\s*const provenCents = landed\./, "only landed calls add to what is proven");
  assert.equal(CHECKED_DAYS, Number(/export const MEASURE_AFTER_DAYS = (\d+);/.exec(read("lib/agent.js"))[1]), "the days the entry names are the agent's");
  assert.doesNotMatch(html.proof, /NOV 30|2026/, "no date on the entry to disagree with another screen's day");
  assert.match(read("lib/calls.js"), /const landed = measuredCents >= Math\.round\(d\.band\[0\] \* 100\)/, "landed is the low end of the range, as the entry says");
  assert.ok(!/It landed|WENT OUT/.test(html.proof), "the sample's calls are still waiting: none is said to have landed or gone out");
  assert.match(html.ai, /<h2 class="dm-side-t">Ask \u201cwho&#39;s slipping\?\u201d and get the answer from your own invoices\.<\/h2>/);
  assert.match(html.ai, /<section class="dm-llm" aria-label="In Claude or ChatGPT"><p class="ow-tag">In Claude or ChatGPT, once you're set up<\/p><div class="dm-win"><p class="dm-win-bar" aria-hidden="true"><i><\/i><i><\/i><i><\/i><span>Your assistant, with Hubricon connected<\/span><\/p><div class="dm-chat"><p class="dm-chat-you">Which of my accounts are slipping or gone quiet\?<\/p><p class="dm-chat-tool">Checked your invoices in Hubricon<\/p>/, "drawn as an assistant's window, no one product's");
  assert.doesNotMatch(html.ai, /When it's ready|will be able|hbr_mcp_|claude mcp add|dm-chips/);
  // one question asked from their AI, and the answer from the file's slipping and quiet accounts (the connector's
  // slipping_accounts), each said as what it is
  assert.match(html.ai, /<p class="dm-chat-you">Which of my accounts are slipping or gone quiet\?<\/p>[\s\S]*<li><b>Acme Foods<\/b>, slipping\. It orders every 9 days[\s\S]*<li><b>Blue Door Catering<\/b>, gone quiet\. It ordered every 14 days\. Nothing in <span class="money">174 days<\/span>\.[\s\S]*Nothing goes out until you say yes\.[\s\S]*An invented example/);
  assert.match(read("lib/mcp/server.js"), /name: "slipping_accounts"/, "the answer is one the connector gives");
  // their own file: the notes to their own accounts, said as theirs
  const mine = demoStage(at("attack"), ctx({ figures: OWN_F }));
  assert.match(mine, /In the file you sent[\s\S]*Lone Star Grill · [\s\S]*<blockquote class="dm-note-w">Hi, it&#39;s Rosa/);
  assert.ok(!mine.includes("An invented example"));
  // Their morning: in their names, said as a picture of the sample
  assert.match(html.morning, /<h1 class="dm-h" id="dm-morning-h">Rosa, here&#39;s your morning\.<\/h1>/);
  // a picture of the Today screen: each line under its kind; the coffee line closes the words beside it
  // each row under its kind, with what it opens; the order is the sample's own last one, its account and total
  const rows = [...html.morning.matchAll(/<li style="--i:\d"><p class="dm-day-k"><span class="ow-tag">([^<]+)<\/span>(?:<span class="dm-day-go">([^<]+)<\/span>)?<\/p><p>([\s\S]*?)<\/p><\/li>/g)].map((m) => [m[1], m[2] ?? null, m[3]]);
  assert.deepEqual(rows.map((r) => [r[0], r[1]]), [["Orders", "Ready to pick ›"], ["Win-back", "Read the note ›"], ["Prices", "See the invoice ›"], ["Your time", "See the orders it typed ›"]]);
  assert.match(rows[0][2], /^[^<]+ tapped in its order overnight: <span class="ow-money">\$[\d,]+\.\d\d<\/span>, typed and priced\.<span class="dm-day-lines">(<span><b>[^<]+<\/b> [^<]+<\/span>){1,3}<\/span>$/);
  assert.deepEqual(rows.slice(1).map((r) => r[2].replace(/<span class="dm-day-sub">[\s\S]*?<\/span>$/, "")), ["Acme Foods had gone quiet. Hubris sent them your note.", "Cedar Creek Café’s next invoice has this year&#39;s prices.", "Maria gets three hours a day back."]);
  // under the win-back, its note's subject; under the prices, the gap from the find's own sentence, in blue
  assert.match(rows[1][2], /<span class="dm-day-sub">Subject: \u201c[^<]+\u201d<\/span>$/);
  assert.match(rows[2][2], /<span class="dm-day-sub">About <span class="ow-money">\$[\d,]+<\/span> a month more, from this invoice on\.<\/span>$/);
  assert.match(html.morning, /<p class="dm-morning-end">You check one screen with your coffee\. Hubris did the rest\.<\/p>[\s\S]*<figure class="dm-today"><p class="dm-today-bar"><span class="dm-today-dots" aria-hidden="true"><i><\/i><i><\/i><i><\/i><\/span>Today · Trinity Produce Co\.<\/p><ol class="dm-day">/);
  assert.match(html.morning, /<p class="dm-src">On the sample file · An invented example<\/p>/);
  assert.doesNotMatch(demoStage(at("morning"), ctx({ answers: {} })), /gets .* a day back/, "nobody named: no line about them");
  assert.match(demoStage(at("morning"), ctx({ answers: { ...SAID, who: "Me and Maria" } })), /<li style="--i:3"><p class="dm-day-k"><span class="ow-tag">Your time<\/span><span class="dm-day-go">See the orders it typed ›<\/span><\/p><p>You and Maria get three hours a day back\.<\/p><\/li>/);
  // The price: everything it builds, each with what it does, for one figure
  assert.match(html.price, /Everything Hubris builds for you[\s\S]*<span class="dm-price-i"><b>Your ordering page<\/b><span>Your customers reorder from their phone in two taps\.[\s\S]*Your AI/);
  assert.match(html.price, /<p class="dm-price-v"><span class="ow-money">\$1,000<\/span><\/p><p class="dm-price-u">a month, for all five<\/p>/);
  assert.match(html.price, /<p class="dm-price-back"><span class="ow-money">\$1,000<\/span> today starts it\. After that, <span class="ow-money">\$1,000<\/span> only for a month that&#39;s made you <span class="ow-money">\$1,000<\/span>\. Cancel online\.<\/p><div class="dm-vs">/);
  // what they said a good account is worth, by the month ($24,000 over twelve), against the fee; no tool's price under it
  assert.match(html.price, /<div class="dm-vs"><p class="ow-tag">Your numbers<\/p><p><span>You said one good account pays you<\/span><b><span class="ow-money">\$2,000<\/span> a month<\/b><\/p><p><span>Hubricon costs<\/span><b><span class="ow-money">\$1,000<\/span> a month<\/b><\/p><\/div><p class="dm-vs-net">One good account covers Hubricon, with about <span class="ow-money">\$1,000<\/span> a month over\.<\/p>/);
  // the headline sets their figure against the price only when theirs is the larger
  assert.match(html.price, /<h1 class="dm-h dm-price-h" id="dm-price-h">All five, for less than one good account pays you\.<\/h1>/);
  assert.match(demoStage(at("price"), ctx({ answers: { ...SAID, worth: "6000" } })), /id="dm-price-h">Everything Hubris builds, for one price\.<\/h1>/);
  assert.match(demoStage(at("price"), ctx({ answers: {} })), /id="dm-price-h">Everything Hubris builds, for one price\.<\/h1>/);
  assert.ok(!demoStage(at("price"), ctx({ answers: {} })).includes("dm-vs"), "nothing said: nothing set against the price");
  assert.doesNotMatch(html.price, /Fresho|\$499|a year|times|estimate/i, "no figure but theirs, and no tool's price to anchor it");
  // Only when it pays: the founder's risk reversal in the band, then the three stops, then each month's two ends
  assert.match(html.guarantee, /<div class="hb-band dm-promise"><p class="ow-tag">Only when it pays<\/p><h1 class="dm-promise-t" id="dm-g-h">After today, you only pay in a month we&#39;ve made you <span class="ow-money">\$1,000<\/span>\.<\/h1>/);
  assert.match(html.guarantee, /<p class="dm-small">Your first <span class="ow-money">\$1,000<\/span> starts it\. After that, a month that doesn&#39;t make you <span class="ow-money">\$1,000<\/span> on your own invoices costs you nothing\.<\/p>/);
  assert.deepEqual([...html.guarantee.matchAll(/<li style="--i:\d"><span class="dm-time-dot" aria-hidden="true"><\/span><p class="ow-tag">([^<]+)<\/p>/g)].map((m) => m[1]), ["Today", "Every day after", "30 days after each"]);
  assert.deepEqual([...html.guarantee.matchAll(/<div style="--i:\d"><p class="ow-tag">([\s\S]*?)<\/p><p class="dm-time-what">([\s\S]*?)<\/p>/g)].map((m) => [m[1], m[2]].map((x) => x.replace(/<[^>]+>/g, ""))),
    [["Each month it made you $1,000", "$1,000 for that month"], ["Each month it didn&#39;t", "You don&#39;t pay for that month"]]);
  assert.doesNotMatch(html.guarantee, /moves|sealed|graded|landed|back in full|refund|day 75/i, "plain words, and one risk reversal");
  // the cost of waiting, from what they said: their own figure for a good account by the week one sits quiet ($24,000
  // over 52 weeks), then the line
  assert.equal(html.waiting.replace(/^[\s\S]*?(<div class="dm-alone[^"]*">)/, "$1").replace(/<\/div>$/, ""), `<div class="dm-alone is-wait"><p>Rosa, a good account that sits quiet costs you about <span class="ow-money">$462</span> a week.</p>`
    + `<div class="dm-told"><p class="ow-tag">You told us</p><p>You said a good account is worth <span class="ow-money">$24,000</span> a year: about <span class="ow-money">$2,000</span> a month, <span class="ow-money">$462</span> a week.</p></div>`
    + `<div class="dm-bars"><p class="dm-bar-note">Each block is about <span class="ow-money">$462</span>: a week of one quiet account.</p><div class="dm-bar"><div class="dm-bar-k"><span>One quiet account</span><b>about <span class="ow-money">$2,000</span> a month</b></div><i class="is-acct" style="width:100%;--wk:23.1%"></i></div>`
    + `<div class="dm-bar"><div class="dm-bar-k"><span>Hubricon</span><b>$1,000 a month</b></div><i class="is-fee" style="width:50%;--wk:46.2%"></i></div></div>`
    + `<p class="dm-wait-so">One quiet account costs you more than Hubricon does.</p>`
    + `<p class="dm-alone-then">Every week without Hubricon, Maria will spend three hours a day typing orders, and the accounts going quiet stay quiet.</p>`
    + `</div>`);
  assert.match(demoStage(at("waiting"), ctx({ answers: { ...SAID, lost: "In March." } })), /<p>The last one you lost without noticing: \u201cIn March\.\u201d<\/p>/);
  assert.match(demoStage(at("waiting"), ctx({ answers: { ...SAID, worth: "" } })), /<div class="dm-alone"><p>Every week without Hubricon, Maria/, "no figure from them: the line alone");
  // the close: their business in the welcome, their own figure over the button, the charge line, and the three parts of
  // setup with what each is for
  assert.match(html.setup, /<h1 class="dm-h" id="dm-close-h">Welcome, Trinity Produce Co\.<\/h1><p class="dm-pay-why">Your ordering page is ready the first time you sign in\.<\/p><div class="dm-pay"><p class="dm-pay-worth">One good account is worth <span class="ow-money">\$24,000<\/span> a year to you\.<\/p><p class="dm-pay-k">/);
  assert.match(html.setup, /What happens after you press[\s\S]*Only your invoices are needed\. We do it together, on this call\.<\/p><ol class="dm-close-steps"><li><span class="dm-n">01<\/span><div><p><b>Your invoices, on this call\.<\/b> Drop your invoice export\. It's read in seconds\.<\/p><\/div><\/li><li><span class="dm-n">02<\/span><div><p><b>Your ordering pages\.<\/b> Hubris builds one for every customer from it\.<\/p><figure[\s\S]*?<\/figure><\/div><\/li><\/ol><p class="dm-after-end">Once your invoices are in, Hubris starts work, inside your rules\./);
  assert.equal((html.setup.match(/<li>/g) || []).length, 3 + 2 + 3, "the three terms, the two steps, and the three lines of the order drawn under the second");
  // the ordering page that step builds, drawn from the sample's own order, a picture labelled as one
  assert.match(html.setup, /<figure class="dm-after-pic" inert><figcaption class="dm-src"><span>What [^<]+ sees<\/span><span>On the sample file<\/span><span>An invented example<\/span><\/figcaption><div class="dm-after-or"><p class="dm-after-or-k">Your last order<\/p><ul>(<li><span>[^<]+<\/span><span>\d+<\/span><\/li>){1,3}<\/ul><p class="dm-after-or-t"><span>Total<\/span><span class="ow-money">\$[\d,]+\.\d\d<\/span><\/p><span class="dm-after-or-go">Repeat last order<\/span><\/div><\/figure><\/div><\/li>/);
  assert.match(demoStage(at("setup"), ctx({ who: { business: "Acme Foods" } })), /id="dm-close-h">Welcome, Acme Foods\.<\/h1>/, "one full stop, whatever the name ends with");
  assert.match(html.setup, /<p class="dm-pay-k">On the link I texted you:<\/p><span class="dm-pay-btn">Pay \$1,000 and start<\/span><ul class="dm-terms"><li><b>Today:<\/b> <span class="ow-money">\$1,000<\/span>\. It starts everything\.<\/li><li><b>After that:<\/b> <span class="ow-money">\$1,000<\/span> only for a month Hubris has made you <span class="ow-money">\$1,000<\/span>, on your own invoices\.<\/li><li><b>A month it doesn't:<\/b> you don't pay for it\. Cancel online\.<\/li><\/ul>/, "the button to press, the terms under it: today, each month after, a month it doesn't");
  for (const [shows, h] of Object.entries(html)) assert.doesNotMatch(h, /pay nothing|nothing is charged until|no clients|not a client|not a result/i, `${shows}: nothing untrue`);
});

test("the presenter: the steps with the current one marked, the minutes, the line, who it's for, the discovery fields", () => {
  const strip = presenterStrip(at("attack"), ctx({ left: "6 min left", askWho: true }));
  assert.equal((strip.match(/<li class="dm-step/g) || []).length, STEPS.length);
  assert.match(strip, /<li class="dm-step is-here" aria-current="step"><span class="mono-n">4<\/span>What Hubris builds <span class="dm-beat">3 of 6<\/span><\/li>/);
  assert.equal((strip.match(/dm-step is-done/g) || []).length, 3);
  assert.match(strip, /<p class="dm-left" data-left>6 min left<\/p>/);
  assert.match(strip, /<p class="dm-say" data-say>Second, the accounts that are slipping\./);
  for (const d of DISCOVERY) assert.ok(strip.includes(`name="${d.key}"`), `the ${d.label} field`);
  for (const p of PROSPECT) assert.ok(strip.includes(`name="${p.key}"`) && strip.includes("data-who"), `the ${p.label} field`);
  assert.match(strip, /name="business" value="Trinity Produce Co\."/, "who it's for stays typed");
  assert.match(strip, /name="tool" value="Fresho"/, "what was typed stays typed");
  assert.match(strip, /No file from them: the accounts on screen are the sample&#39;s, an invented distributor\./);
  assert.match(presenterStrip(0, ctx({ figures: OWN_F })), /Their own file: the accounts on screen are theirs\./);
  assert.match(strip, /data-step-by="-1"[\s\S]*data-step-by="1"/);
  assert.match(presenterStrip(0, ctx()), /data-step-by="-1" disabled/);
  assert.ok(!strip.includes("data-save-answers"), "nothing to save to without a booked Meet");
  assert.match(presenterStrip(0, ctx({ canSave: true })), /data-save-answers/);
  assert.ok(!presenterStrip(0, ctx()).includes("data-who"), "a booked Meet already says who it's for");
  assert.match(strip, /data-clear/);
  // who it's for, trimmed and cut to length
  assert.deepEqual(prospectOf({ business: "  Trinity   Produce  ", first: "", city: "x".repeat(60), other: "no" }), { business: "Trinity Produce", city: "x".repeat(40) });
});

test("hubricon.com/demo: no sign-in, both windows on the arrow keys, typing reaches the shared screen", () => {
  const html = read("demo.html");
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<link rel="stylesheet" href="\/assets\/hubricon\.css">/);
  assert.match(html, /<script type="module" src="\/assets\/demo-app\.js"><\/script>/);
  const app = read("assets/demo-app.js");
  assert.match(app, /location\.hash === "#presenter" \? "presenter" : "stage"/);
  assert.match(app, /new BroadcastChannel\(KEY\)/);
  assert.match(app, /ArrowRight: 1, ArrowDown: 1, PageDown: 1, " ": 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1/);
  assert.match(app, /typing\(e\.target\)/, "never while a field is being typed in");
  assert.match(app, /e\.key === "p" \|\| e\.key === "P"/, "P opens the presenter");
  assert.match(app, /requestFullscreen/, "F goes full screen");
  assert.match(app, /params\.get\("for"\)[\s\S]*params\.get\("first"\)[\s\S]*params\.get\("city"\)/, "who it's for from the address");
  assert.match(app, /forestApi\(`\?demo=\$\{encodeURIComponent\(MEET\)\}`\)/, "a booked Meet's own figures, with the Forest's session");
  for (const c of ["data-answer", "data-who", "data-step-by", "data-save-answers", "data-clear", "data-say", "data-left", "data-saved"]) assert.ok(app.includes(`[${c}]`) || app.includes(`"${c}"`) || app.includes(c), `assets/demo-app.js handles ${c}`);
  assert.doesNotMatch(app, /data-rosette|is-live/, "the Record's seal is drawn still: no thread on an entry still waiting for a yes");
  assert.doesNotMatch(app, /from "[^"]*scripts\//, "deployed code never imports scripts/");
  // the booked panel and older Forest links reach it
  assert.match(read("lib/caller_data.js"), /demo: `\/demo\?meet=\$\{meet\.id\}`/);
  assert.match(read("lib/caller_page.js"), /#presenter/);
  assert.match(read("assets/forest-app.js"), /location\.replace\(`\/demo\?meet=/);
});

test("the discovery answers are kept for the learning room, and only answers to these questions", async () => {
  const meet = { id: "00000000-0000-4000-a000-000000000001", business: "Trinity Produce Co.", first_name: "Rosa", city: "Plano", starts_at: "2026-12-04T20:00:00.000Z" };
  const store = memoryCaller({ meets: [meet] });
  const NOW = new Date("2026-12-04T20:25:00Z");
  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" }, access: async () => "ok", caller: store, now: () => NOW };
  const post = (body) => handleForest(new Request("https://www.hubricon.com/api/forest", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify(body) }), deps);

  const answers = answersOf(SAID);
  assert.deepEqual(answers.map((a) => a.question), DISCOVERY.filter((d) => SAID[d.key]).map((d) => d.q), "the empty ones left out");
  const res = await post({ demoDone: { meet: meet.id, answers } });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { saved: answers.length });
  const ev = store.state.events.find((e) => e.kind === "demo_done");
  assert.deepEqual(ev.payload, { business: "Trinity Produce Co.", city: "Plano", meet: meet.id, answers });
  assert.equal(ev.occurred_at, NOW.toISOString());
  const learned = learningView({ events: [ev] }).discovery;
  assert.ok(learned.some((d) => d.who === "Trinity Produce Co." && d.question === "How do your customers place orders today?" && d.answer === "Texts to my cell, mostly after 9pm."));

  assert.equal((await post({ demoDone: { meet: meet.id, answers: [{ question: "What's your bank password?", answer: "no" }] } })).status, 422);
  assert.equal((await post({ demoDone: { meet: meet.id, answers: [answers[0], answers[0]] } })).status, 422, "each question once");
  assert.equal((await post({ demoDone: { meet: meet.id, answers: [{ ...answers[0], answer: "x".repeat(301) }] } })).status, 422);
  assert.equal((await post({ demoDone: { meet: "00000000-0000-4000-a000-000000000999", answers } })).status, 404);
  assert.equal(store.state.events.filter((e) => e.kind === "demo_done").length, 1, "a refused save writes nothing");
  assert.equal(readAnswers([]), null);
});

test("the sample's order arrives on a day still ahead, whatever day the demo runs", () => {
  const order = VIEW.demo.order;
  const on = (iso) => orderOnDay(order, Date.parse(`${iso}T15:00:00Z`));
  // the sample's own week: the same days, said short so a line never wraps on the phone
  assert.deepEqual([on("2026-12-01").delivery.date, on("2026-12-01").delivery.words, on("2026-12-01").last.when], ["2026-12-03", "Thu 3 Dec", "2026-11-30"]);
  // a call on Tuesday 8 December: moved on one week, its weekdays kept
  assert.equal(on("2026-12-08").delivery.date, "2026-12-10");
  assert.equal(on("2026-12-08").delivery.words, "Thu 10 Dec");
  assert.equal(on("2026-12-08").last.when, "2026-12-07");
  // months on: still the next Thursday at the latest
  const later = on("2027-03-02");
  assert.ok(Date.parse(`${later.delivery.date}T12:00:00Z`) > Date.parse("2027-03-02T15:00:00Z"));
  assert.equal(new Date(`${later.delivery.date}T12:00:00Z`).getUTCDay(), 4);
  assert.match(demoStage(BEATS.findIndex((b) => b.shows === "foundation"), { ...ctx(), now: Date.parse("2026-12-08T15:00:00Z") }), /Arrives Thu 10 Dec/);
});

test("the sample's products are photographed on the demo as on the home page's phone; its own lines without one draw none", () => {
  // assets/demo-app.js gives the sample's order its photos (lib/hero_phone.js withPhotos), from assets/sku/
  assert.match(read("assets/demo-app.js"), /sample\.demo\.order = withPhotos\(sample\.demo\.order, /);
  const shot = { ...VIEW, demo: { ...VIEW.demo, order: withPhotos(VIEW.demo.order, "food") } };
  for (const src of Object.values(shot.demo.order.photos)) assert.ok(existsSync(new URL(`..${src}`, import.meta.url)), `${src} is served`);
  const html = (shows, view) => demoStage(at(shows), ctx({ view }));
  // the phone, and the order as it lands beside it; the morning's order; the close's last order
  assert.match(html("foundation", shot), /<span class="or-pic or-photo" aria-hidden="true"><img src="\/assets\/sku\/food-[a-z0-9]+\.webp"/);
  for (const s of ["foundation", "morning", "setup"]) {
    assert.match(html(s, shot), /<img class="dm-thumb" src="\/assets\/sku\/food-[a-z0-9]+\.webp" alt="" width="64" height="64" loading="lazy">/, `${s}: the photo beside the line`);
    assert.ok(!html(s, VIEW).includes("<img"), `${s}: no photo where the order brings none`);
  }
});

test("a screen taller than the shared window is drawn smaller to fit it, and centred; a phone scrolls", () => {
  const app = read("assets/demo-app.js");
  assert.match(app, /function fit\(\) \{[\s\S]*if \(innerWidth <= 760\) return;[\s\S]*z = Math\.max\(0\.7, [\s\S]*st\.style\.zoom = String\(z\);[\s\S]*st\.style\.marginLeft = /);
  assert.match(app, /document\.title = `\$\{v\.sample\.business\} · Hubricon`;\n  fit\(\);/, "every drawing of the shared window fits it");
});

test("try it: what the prospect types lands as an order, typed and priced at the sample buyer's prices, with the reply", () => {
  const live = at("live");
  // before anything is typed, an example in the buyer's own usual items, read the same way: never blank before it plays
  const say = VIEW.demo.say;
  assert.equal(say.account, "Joe's Diner");
  assert.equal(liveExample(say), "hey it's Joe's Diner. need 3 black beans, 3 eggs and some flour tortillas. thx");
  const first = demoStage(live, ctx());
  assert.match(first, /<h1 class="dm-h" id="dm-live-h">Text an order the way Joe&#39;s Diner would\.<\/h1>/);
  assert.match(first, /<textarea data-live rows="4" maxlength="600" spellcheck="false" placeholder="hey it&#39;s Joe&#39;s Diner\. need 3 black beans/);
  assert.match(first, /<p class="dm-arrive-k">Joe&#39;s Diner · an example<\/p><p class="dm-arrive-h">Typed and priced\. Ready to pick\.<\/p>/);
  assert.equal((first.match(/<li>/g) || []).length, 3, "the example's three lines");
  assert.match(first, /Flour tortillas, 12 in, 120 ct<small>Their usual count<\/small>/, "\u201csome\u201d takes the usual count, and says so");
  // the reply in the prospect's name (lib/meet.js personalise swaps the sample's), sent from their own phone
  assert.match(first, /<p class="dm-live-bubble">Got it, thanks: 3 × black beans, 3 × eggs, 2 × flour tortillas\. It comes [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}\.<br>Rosa, Trinity Produce Co\.<\/p><p class="dm-small">You send it from your own phone\.<\/p>/);
  assert.match(first, /Next: Your win-back notes/);
  // what they type: an item the buyer never ordered is priced at the last price paid and marked; a word it can't place
  // is said, and the reply says it will be checked; nothing is guessed silently
  const typed = liveOut(VIEW, { live: "hey its maria, need 3 salsa and some fryer oil. also a box of unicorns" });
  assert.match(typed, /Joe&#39;s Diner · just now/);
  assert.match(typed, /<span class="dm-live-q">3<\/span><span class="dm-live-n">Salsa, 1 gal, 4 ct<\/span>/);
  assert.match(typed, /Fryer oil, 35 lb jug<small>New for them<\/small>/);
  assert.match(typed, /<p class="dm-live-un">Couldn't place \u201cunicorns\u201d\. Your reply says you'll check\.<\/p>/);
  assert.match(typed, /Unicorns: I&#39;ll check on that and come back to you\./);
  assert.match(liveOut(VIEW, { live: "hello there" }), /is-empty[\s\S]*Name an item they buy, and it lands here, priced\./, "nothing to read: what to type, never an empty card");
  // the presenter has the same box on this screen only, for what they typed in the Meet's chat
  assert.match(presenterStrip(live, ctx({ live: "2 salsa" })), /<label class="dm-field"><span>Their order, pasted from the chat<\/span><textarea data-live rows="4" maxlength="600">2 salsa<\/textarea><\/label>/);
  assert.doesNotMatch(presenterStrip(at("attack"), ctx()), /data-live/);
  // every trade's sample reads its own example back clean: three lines, nothing asked, nothing unplaced
  for (const f of readdirSync(new URL("../assets/", import.meta.url)).filter((x) => /^demo-[a-z]+\.json$/.test(x))) {
    const v = JSON.parse(read(`assets/${f}`));
    const out = liveOut(v, { live: "" });
    assert.equal((out.match(/<li>/g) || []).length, 3, `${f}: three lines`);
    assert.doesNotMatch(out, /dm-live-ask|dm-live-un/, `${f}: the example reads clean`);
  }
  // the box takes typing on the shared window: the order redraws, the box keeps its caret, and either window's box reaches the other
  const app = read("assets/demo-app.js");
  assert.match(app, /\$\("\.dm-live-out"\)\.innerHTML = liveOut\(v, c\);/);
  assert.match(app, /if \(e\.target\.matches\?\.\("\[data-live\]"\)\) \{\n    talk\.live = e\.target\.value\.slice\(0, 600\);/);
  assert.match(app, /if \(e\.key === "Escape" && typing\(e\.target\)\) \{ e\.target\.blur\(\); return; \}/, "Escape gives the arrow keys back");
});
