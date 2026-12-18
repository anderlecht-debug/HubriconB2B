// The demo at hubricon.com/demo (docs/history/SPEC.md section 14.4; rebuilt on the founder's word of 2026-12-07, Hubris
// as their forward-deployed engineer; rebuilt again on his word of 2026-12-18 as the takeover pitch for owners wary of
// AI): the ten steps in the Meet's order, what Hubris does for them one thing per screen (the notes it wrote in their
// name), why they can trust it, their morning once it runs, the price, when they pay, the presenter's window with what
// skeptics say, and the discovery answers kept for the learning room. No figure is added up. Every prospect, figure and answer here is invented; the sample is Henderson Supply's made-up data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BEATS, BUILT, DISCOVERY, PROSPECT, STEPS, answersOf, demoTree, figuresFor, fill, findsOf, greyRootOf, heardFor, move, prospectOf, readAnswers, sayFor, scriptVars } from "./demo.js";
import { messageFor } from "./notes.js";
import { HEARD, SCRIPT } from "./demo_script.js";
import { CHARGE_LINE, CHECKED_DAYS, HINDSIGHT_TAG, PROMISE, TRUST, demoStage, guideOf, hindsightStage, leftSay, presenterStrip } from "./demo_page.js";
import { SAYS as HINDSIGHT_SAYS } from "./hindsight.js";
import { TRADES } from "./trades.js";
import { ABSENCE, CLAIM, OTHERS } from "../scripts/lib/says-what-it-is.mjs";
import { personalise } from "./meet.js";
import { memoryCaller } from "./caller_data.js";
import { handleForest } from "./forest_route.js";
import { learningView } from "./forest_rooms.js";
import { FEE_CENTS, MONTH_DAYS, MONTH_DECIDED_DAY } from "./forest.js";
import { MONTH_DECIDED_DAY as CHECKOUT_LAST_DAY } from "./checkout.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SAMPLE = JSON.parse(read("assets/demo-henderson.json"));
const OFFER = JSON.parse(read("data/offer.json"));
const WHO = { business: "Trinity Produce Co.", first: "Rosa", city: "Plano" };
const VIEW = personalise(SAMPLE, WHO);
const SAID = { accounts: "60", worth: "24000", tool: "Fresho", toolMonthly: "499", prices: "Two years ago, maybe", ai: "It makes things up" };
// what a site booking kept of a visitor's file (lib/book.js keptOf): totals and finds, never a row
const OWN = { low: 3100000, high: 4800000, accounts: 52, asOf: "2026-12-01", waitingWeeklyCents: 78000,
  finds: [{ kind: "slipping", who: "Lone Star Grill", low: 900000, high: 1800000, detail: "Ordered every 9 days for 14 months. Nothing for 18 days." }] };
const SIZE = { width: 1120, height: 773, phone: false };
const SAMPLE_F = figuresFor({}, VIEW.demo.found);
const OWN_F = figuresFor({ ...WHO, figures: OWN }, VIEW.demo.found);
const ctx = (over = {}) => ({ view: VIEW, answers: SAID, figures: SAMPLE_F, who: WHO, ...SIZE, ...over });
const at = (shows) => BEATS.findIndex((b) => b.shows === shows);

// A maker selling to businesses is in the plan too (docs/history/SPEC.md section 0.5): its sample is an invented maker,
// and the presenter says so, never "distributor".
test("the sample says what it is: an invented distributor, or what a maker's sample is", () => {
  assert.equal(SAMPLE_F.is, "distributor");
  assert.match(sayFor(at("attack"), SAID, SAMPLE_F, WHO), /In the sample, an invented distributor, /);
  const maker = figuresFor({}, VIEW.demo.found, { ...VIEW.demo.made, is: "print shop" });
  assert.match(sayFor(at("attack"), SAID, maker, WHO), /In the sample, an invented print shop, /);
  assert.match(presenterStrip(at("attack"), ctx({ figures: maker })), /the accounts on screen are the sample&#39;s, an invented print shop\./);
  assert.equal(figuresFor({ figures: OWN }, VIEW.demo.found, { is: "print shop" }).is, undefined, "their own file is theirs");
});

test("ten steps in the takeover pitch's order: what they have, keep it, who keeps watch, where money slips, trust, then the close", () => {
  // the founder, 2026-12-18: "talk about what they currently have, if they have it for a takeover pitch, give them the
  // reason why ours is better, and then give them an incentive, and then they transition inside"
  assert.deepEqual(STEPS.map((s) => s.title), ["Frame", "What they have today", "Keep what you have", "What an FDE is", "Where the money slips", "Why you can trust it", "Your morning", "The price", "When you pay", "The close"]);
  assert.equal(STEPS.reduce((n, s) => n + (s.minutes ?? 0), 0), 21);
  assert.deepEqual(BEATS.map((b) => b.shows), ["open", "listen", "takeover", "fde", "defense", "attack", "ai", "proof", "trust", "morning", "price", "guarantee", "setup"]);
  assert.deepEqual(BUILT.map((r) => r.key), ["defense", "attack", "ai", "proof"], "one thing per screen of the offer, in the order of the problems");
  // the ordering page left on 2026-12-12 (docs/build/FDE.md); nothing on the demo leads with it, or with any retired phrase
  for (let i = 0; i < BEATS.length; i++) {
    const words = `${demoStage(i, { view: VIEW, answers: SAID, figures: figuresFor({}, VIEW.demo.found), who: WHO, width: 1120, height: 773 })} ${sayFor(i, SAID, figuresFor({}, VIEW.demo.found), WHO)}`;
    assert.doesNotMatch(words, /ordering page|order page|Repeat last order|takes your orders|\bRecord\b|sealed|graded|HubSpot|Choco|Cin7|Claude|ChatGPT/, `${BEATS[i].shows}: no retired phrase`);
  }
  assert.equal(move(0, -1), 0, "never before the first screen");
  assert.equal(move(BEATS.length - 1, 1), BEATS.length - 1, "never past the last");
  assert.equal(move(2, 1), 3);
  assert.equal(leftSay(at("listen"), 0, 30_000), "5 min left");
  assert.equal(leftSay(0, 0, 150_000), "2 min over");
  assert.equal(leftSay(at("fde"), 0, 0), "1 min left");
});

test("Hubris works on their file: the notes it wrote, in their name, are the very words it sends", () => {
  // the finds each screen acts on: the slipping and quiet accounts, then the old price and the late payer
  assert.deepEqual(findsOf(SAMPLE_F, ["slipping", "lapsed"]).map((x) => x.who), ["Acme Foods", "Blue Door Catering"]);
  assert.deepEqual(findsOf(OWN_F, ["stale_price"]), [], "their own file, and only theirs");
  // the sign-off is theirs, and a name ending in a full stop never signs off with two
  assert.equal(messageFor({ kind: "slipping" }, { business: "Trinity Produce Co.", owner: "Rosa Ruiz" }),
    "Hi, it's Rosa, Trinity Produce Co. Your usual order hasn't come in yet this week. Want me to send the same as last time?");
  const v = scriptVars(SAID, SAMPLE_F, WHO);
  assert.deepEqual([v.account, v.priced, v.late, v.tool, v.worry], ["Acme Foods", "Cedar Creek Café", "Northside Grill", "Fresho", "It makes things up"]);
  assert.equal(sayFor(at("defense"), SAID, SAMPLE_F, WHO), "Here's the first place money slips. In September the Dallas Fed asked Texas businesses: they expect their costs to go up 4.6% over the next twelve months, and their own prices only 3.5%. That gap comes out of your pocket. In the sample, an invented distributor, Cedar Creek Café is still on last year's prices, and Northside Grill pays late. Hubris found both and wrote both notes, and you see them before they go.");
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
  assert.equal(sayFor(at("attack"), SAID, SAMPLE_F, WHO), "Second: orders. The Dallas Fed says new orders at Texas factories turned down in November. When orders slow, a regular customer who quietly stops buying hurts more. In the sample, an invented distributor, Acme Foods has gone quiet. Hubris caught it from the invoices and already wrote the note, in your name.");
  assert.match(sayFor(at("attack"), SAID, OWN_F, WHO), /In the file you sent, Lone Star Grill has gone quiet\./);
  assert.equal(sayFor(at("defense"), SAID, OWN_F, WHO), fill(SCRIPT.defense.missing, {}), "no old price or late payer in their file: none named");
  assert.equal(sayFor(at("morning"), SAID, SAMPLE_F, WHO), "So here's what you're buying, Rosa: a morning like this one. Acme Foods heard from you. Cedar Creek Café's next invoice has this year's prices. You check one screen with your coffee, and Hubris did the rest.");
  assert.equal(sayFor(at("price"), SAID, SAMPLE_F, WHO), "All of it is $1,000 a month.");
  // inbound or outbound: what they wrote when they booked is said back on the first screen; a cold lead gets the plain line
  assert.match(sayFor(at("open"), { gaps: "Who owes me, in a spreadsheet." }, null, WHO), /^Thanks for making the time, Rosa\. You mentioned "Who owes me, in a spreadsheet\." We'll come back to that\./);
  assert.equal(sayFor(at("open"), {}, null, {}), SCRIPT.open.missing);
  // the takeover: keep what they run on, by name, and the gap they named said back
  assert.equal(sayFor(at("takeover"), { tool: "QuickBooks", gaps: "Who owes me, in a spreadsheet." }), "So you run on QuickBooks. Keep it. I'm not here to take anything out. QuickBooks keeps your books and sends your invoices. What it doesn't do is keep watch: whose prices are behind your costs, which customer has gone quiet, who's paying late. You told me: \"Who owes me, in a spreadsheet.\" That's the work we take off your plate.");
  assert.equal(sayFor(at("takeover"), {}), SCRIPT.takeover.missing);
  assert.match(sayFor(at("fde")), /^So who keeps watch\? The biggest companies get an engineer sent in/);
  assert.match(sayFor(at("ai"), SAID), /creative freedom/, "the founder's words");
  // their worry about AI, said back on the trust screen; and never that every note waits for a yes (lib/agent.js stop window)
  assert.match(sayFor(at("trust"), SAID), /^You told me: "It makes things up\." Good\. You should ask\./);
  assert.match(sayFor(at("trust"), {}), /^Let me say what most owners are thinking\./);
  for (const k of ["trust", "defense"]) assert.doesNotMatch(sayFor(at(k), SAID, SAMPLE_F, WHO), /until you (say|tap) yes|without your yes/, `${k}: the stop window is real`);
  // the risk reversal as the founder said it, as the reason to start now (Hagen, 2026-12-18: "Our terms are the incentive")
  assert.equal(sayFor(at("guarantee")), "And here's why this is an easy yes. Your first $1,000 starts it. After that, you only pay in a month we've brought you $1,000 in sales or savings, counted on your own numbers. We keep working for you no matter what, and a month that falls short, you don't pay for. No contract. Cancel online any time, and take everything with you.");
  assert.match(sayFor(at("setup")), /Your first \$1,000 today starts it, and after that you only pay in a month we've brought you \$1,000 in sales or savings\./);
  for (let i = 0; i < BEATS.length; i++) assert.doesNotMatch(sayFor(i, SAID, SAMPLE_F, WHO), /money back|back in full|refund|comes back to you/i, `${BEATS[i].shows}: no money back`);
  for (let i = 0; i < BEATS.length; i++) {
    const line = sayFor(i, SAID, SAMPLE_F, WHO);
    assert.ok(line, `${BEATS[i].shows}: a line to say`);
    assert.doesNotMatch(line, /\{\w+\}|undefined|null|NaN/, `${BEATS[i].shows}: every brace filled`);
    assert.doesNotMatch(line, /pay nothing|\$0\b|nothing is charged until|your business(?! use)/i, `${BEATS[i].shows}: nothing untrue`);
    assert.doesNotMatch(line, /a year|times what|estimate/i, `${BEATS[i].shows}: no figure added up or multiplied`);
  }
  // discovery's next line is the first question not yet answered
  assert.equal(sayFor(at("listen"), {}), DISCOVERY[0].q);
  assert.equal(sayFor(at("listen"), { tool: "QuickBooks", toolMonthly: "90", gaps: "Texts" }), "Where does it make you work its way instead of yours?");
  const all = Object.fromEntries(DISCOVERY.map((d) => [d.key, "x"]));
  assert.equal(sayFor(at("listen"), all), SCRIPT.listenDone);
});

test("what skeptics say at each screen, with the answer, for any closer on the team (the training manual, section 5)", () => {
  for (const shows of Object.keys(HEARD)) assert.ok(BEATS.some((b) => b.shows === shows), `${shows}: a screen of the demo`);
  for (let i = 0; i < BEATS.length; i++) {
    for (const [they, us] of heardFor(i, SAID, SAMPLE_F, WHO)) {
      assert.ok(they && us, `${BEATS[i].shows}: an objection and its answer`);
      assert.doesNotMatch(us, /\{\w+\}|undefined|null/, `${BEATS[i].shows}: every brace filled`);
      assert.doesNotMatch(us, /guaranteed|risk-free|free trial|made you|until you (say|tap) yes|without your yes|sealed/i, `${BEATS[i].shows}: the offer in its own words`);
    }
  }
  assert.deepEqual(heardFor(at("guarantee")).map(([t]) => t), ["Do I get the first one back?", "What's the catch?", "Is there a contract?"]);
  assert.match(heardFor(at("guarantee"))[0][1], /^No\. The first payment is what starts it, and it's kept\. After that, a month that doesn't bring you \$1,000 in sales or savings is never charged/);
  assert.match(heardFor(at("guarantee"))[1][1], /within 75 days of its start/);
  const strip = presenterStrip(at("trust"), ctx());
  assert.match(strip, /<p class="ow-tag">IF THEY SAY<\/p><div class="dm-heard"><details><summary>\u201cAI makes stuff up\.\u201d<\/summary><p>You&#39;re right not to trust it blind\./);
  assert.ok(!presenterStrip(at("morning"), ctx()).includes("IF THEY SAY"), "nothing where the script has none");
});

test("the risk reversal and the charge line say the founder's terms, from data/offer.json's fee", () => {
  // Hagen, 2026-12-12: "after their first $1,000 charge, which is their initiation. They will never be charged again until
  // that $1,000 is proven every single month." The site's charge_line follows on his word (the demo first, for Saturday).
  assert.equal(PROMISE, "Your first $1,000 starts it. After that, you only pay in a month we've brought you $1,000 in sales or savings.");
  assert.equal(CHARGE_LINE, "$1,000 today starts it. After that, $1,000 only for a month that's brought you $1,000 in sales or savings. Cancel online.");
  for (const line of [PROMISE, CHARGE_LINE]) assert.doesNotMatch(line, /back in full|refund|money back/i, "one risk reversal, his");
  assert.equal(MONTH_DECIDED_DAY, CHECKOUT_LAST_DAY);
  assert.equal(MONTH_DAYS, OFFER.month_days);
  assert.equal(FEE_CENTS, OFFER.monthly_fee_usd * 100);
});

test("each screen puts its one thing on the shared window, the sample's under SAMPLE DATA, in the prospect's name", () => {
  // each screen as drawn, and as read here: without its marker pins and its marked phrase (the slideshow layer, tested
  // on its own below), so what the screen says is checked word for word
  const plain = (h) => h.replace(/<i class="dm-pin[^"]*"[^>]*>\d+<\/i>/g, "").replace(/<mark class="dm-mark">([\s\S]*?)<\/mark>/g, "$1")
    .replace(/<span class="dm-circled">([\s\S]*?)<svg class="dm-circle"[\s\S]*?<\/svg><\/span>/g, "$1");
  const html = Object.fromEntries(BEATS.map((b, i) => [b.shows, plain(demoStage(i, ctx()))]));
  const stage = (...x) => plain(demoStage(...x));
  // the tag where the sample shows; the cover, discovery, the FDE, the template, the price, when they pay and the close are
  // the idea, their own words and the terms
  const sampled = ["foundation", "attack", "defense", "proof", "ai", "morning"];
  for (const [shows, h] of Object.entries(html)) {
    if (sampled.includes(shows)) assert.match(h, /<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA · Plano<\/p>/, `${shows}: the tag`);
    else assert.ok(!h.includes("fo-demo-tag"), `${shows}: no tag`);
    assert.ok(!h.includes("Henderson Supply"), `${shows}: never the sample's name`);
    assert.ok(!/MADE-UP|<td\b/.test(h), `${shows}: no file name and no row`);
    assert.ok(!/undefined|NaN|\{\w+\}/.test(h.replace(/<svg[\s\S]*?<\/svg>/g, "")), `${shows}: nothing unfilled`);
  }
  // Frame: the problems they already feel, in plain words, and how the call goes
  assert.match(html.open, /<p class="ow-tag">HUBRICON · FOR TRINITY PRODUCE CO\.<\/p><h1 class="dm-cover-h" id="dm-cover-h">Costs went up\. Orders slowed\.<span>Who&#39;s keeping watch\?<\/span><\/h1>/);
  assert.match(html.open, /You keep everything you have, and at the end you tell us yes or no\./);
  assert.deepEqual([...html.open.matchAll(/<li><span class="dm-n">\d<\/span>([^<]+)<\/li>/g)].map((m) => m[1]), ["What you run on today", "Where money slips through", "Why you can trust it, and check it", "The price, and your yes or no"]);
  // Discovery: what they have today, on the board as they say it, one card per subject in the talk's order
  assert.match(html.listen, /<h1 class="dm-h" id="dm-board-h">What you have today, in your words\.<\/h1>/);
  assert.equal((html.listen.match(/<div class="dm-said-i/g) || []).length, 9);
  assert.match(html.listen, /<div class="dm-said-i is-said" data-said="tool"><dt>What you run on<\/dt><dd>Fresho<\/dd><dd><span class="ow-money">\$499<\/span> a month<\/dd><\/div>/);
  assert.match(html.listen, /<div class="dm-said-i is-said" data-said="prices"><dt>When your prices last moved<\/dt><dd>Two years ago, maybe\.<\/dd><\/div>/);
  for (const k of ["toolMonthly", "worth"]) assert.ok(!html.listen.includes(`data-said="${k}"`), `${k} is asked on its subject's card`);
  assert.match(html.listen, /<div class="dm-said-i is-next" data-said="gaps"><dt>What you still do by hand<\/dt><dd class="dm-said-q">What do you still do by hand, or in a spreadsheet, because it can&#39;t\?<\/dd><\/div>/);
  assert.match(html.listen, /<div class="dm-said-i is-later" data-said="quiet"><dt>When you&#39;d notice a quiet account<\/dt><dd class="dm-said-q">If a regular account stopped ordering, how soon would you notice\?<\/dd><\/div>/);
  const all = stage(at("listen"), ctx({ answers: Object.fromEntries(DISCOVERY.map((d) => [d.key, d.kind === "text" ? "Some words" : "10"])) }));
  assert.equal((all.match(/is-said/g) || []).length, 9, "everything answered: every card said, none marked next");
  assert.ok(!/is-next|is-later|dm-said-q/.test(all));
  // Keep what you have: their tool by name, kept; what it leaves undone, and what we add, never that it's bad
  assert.match(html.takeover, /<h1 class="dm-h" id="dm-tpl-h">Keep Fresho\. We take on what it leaves you doing by hand\.<\/h1>/);
  assert.match(html.takeover, /<div class="dm-tpl-row is-head"><p class="is-them">Fresho<\/p><p class="is-us">What Hubricon adds<\/p><\/div>/);
  assert.equal((html.takeover.match(/<div class="dm-tpl-row" style/g) || []).length, 5);
  assert.match(html.takeover, /<p class="is-them">Anything new means a bigger plan, or a consultant\.<\/p><p class="is-us">Say it in your own words\. It&#39;s in the \$1,000\.<\/p>/);
  assert.match(stage(at("takeover"), ctx({ answers: {} })), /Keep what you run on\. We take on what it leaves you doing by hand\./, "nothing typed yet: no empty name");
  assert.doesNotMatch(html.takeover, /bad|broken|outdated|template/i, "never that their software is bad");
  const gaps = stage(at("takeover"), ctx({ answers: { ...SAID, gaps: "Who owes me, in a spreadsheet." } }));
  assert.match(gaps, /<p class="ow-tag">WHAT YOU TOLD US<\/p><ul><li><span>What you still do by hand<\/span><q>Who owes me, in a spreadsheet<\/q><\/li><\/ul>/);
  assert.ok(!html.takeover.includes("dm-tpl-gaps"), "nothing said yet: no empty box");
  // Who keeps watch: the engineer, in plain words, and that ours is AI
  assert.match(html.fde, /<h1 class="dm-h" id="dm-fde-h">The biggest companies get an engineer sent in\. Now you can have one\.<\/h1>/);
  assert.match(html.fde, /One program, for thousands of customers\.[\s\S]*One customer: you\./);
  assert.deepEqual([...html.fde.matchAll(/<li><span class="dm-n">\d<\/span><p><b>([^<]+)<\/b>/g)].map((m) => m[1]), ["Reads your invoices.", "Finds what&#39;s slipping.", "Does something about it."]);
  assert.match(html.fde, /<b>Ours is AI, so a business your size can have one\.<\/b> It&#39;s called Hubris\./);
  // Why they can trust it: their worry said back, the survey with its source, four answers each true today
  assert.match(html.trust, /<h1 class="dm-h" id="dm-trust-h">78% of owners don&#39;t trust AI to work on its own\. Neither do we\.<\/h1><p class="dm-src">Bluevine small business survey, April 2026<\/p>/);
  assert.match(html.trust, /<li><span>What worries you about AI<\/span><q>It makes things up<\/q><\/li>/);
  assert.deepEqual([...html.trust.matchAll(/<li><span class="dm-n">\d<\/span><p><b>([^<]+)<\/b>/g)].map((m) => m[1]), TRUST.map(([t]) => t.replace(/'/g, "&#39;")));
  assert.match(html.trust, /Never sold, never used to train AI, never used to help anybody else\./);
  for (const line of ["Never sold.", "Never used to train AI models."]) assert.ok(read("your-data.html").includes(line), `${line}: as your-data.html says`);
  assert.ok(!stage(at("trust"), ctx({ answers: {} })).includes("dm-tpl-gaps"), "no worry said: no empty box");
  // What Hubris builds: each screen's point as its headline, then all five pieces as progress (the ones shown, the one on
  // screen, the ones to come), the label saying which of five; and no figure anywhere on it
  const offer = ["defense", "attack", "ai", "proof"];
  for (const [i, k] of offer.entries()) {
    // the progress is the deck's: the five as numbers under "What we build", the ones seen filled, this one marked
    const sub = html[k].match(/<span class="dm-deck-sub" aria-hidden="true">([\s\S]*?)<\/span>/)[1];
    assert.deepEqual([...sub.matchAll(/<i(?: class="([^"]*)")?>(\d)<\/i>/g)].map((m) => m[1] ?? ""), offer.map((r, j) => (j < i ? "is-on" : j === i ? "is-on is-at" : "")), `${k}: the progress`);
    assert.match(html[k], new RegExp(`<p class="dm-kick"><span class="dm-kick-n">${i + 1}<svg class="dm-circle"[\\s\\S]*?</svg></span><span class="dm-kick-t">${BUILT[i].title}</span><span class="dm-kick-of">${i + 1} of 4 things Hubris does for you</span></p><div class="dm-side">`), `${k}: the label`);
    assert.match(html[k], /<\/div><div class="dm-guide-w"><svg class="dm-arrow"/, `${k}: the headline above what you're looking at`);
    assert.equal((html[k].match(/<h2 class="dm-side-t">/g) || []).length, 1, `${k}: one headline`);
    // the last one names where it goes: then why they can trust it; Back beside each
    const forward = `Next: ${BUILT[i + 1]?.title ?? "Why you can trust it"}`;
    assert.ok(html[k].includes(`<div class="dm-go"><button type="button" class="dm-next" data-step-by="1">${forward} <span aria-hidden="true">→</span></button><button type="button" class="dm-back" data-step-by="-1">← Back</button></div>${k === "proof" ? '<p class="dm-terms dm-lead">' : "</div>"}`), `${k}: the way forward, and back`);
  }
  assert.match(read("assets/demo-app.js"), /const next = role\(\) !== "presenter" && e\.target\.closest\?\.\("\.dm-stage \[data-step-by\]"\);\n  if \(next\) \{ hint\(false\); stepBy\(Number\(next\.dataset\.stepBy\)\); return; \}/, "the shared window's Next moves it as the arrow keys do");
  // what the file shows, in words over the headline (the cards carry the figures, so none is said twice), then what
  // changes, as 03 and 04 say theirs; no claim about their business today
  // the problem first: their own words when they said it, else what research found, with its source under the headline
  assert.ok(html.defense.includes('<div class="dm-side"><p class="dm-was">Your prices, in your words: \u201cTwo years ago, maybe.\u201d</p><h2 class="dm-side-t">Hubris checks every customer&#39;s prices against your costs, and chases late invoices politely, in your name.</h2></div>'), "defense: their words, then what Hubris does");
  assert.ok(stage(at("defense"), ctx({ answers: {} })).includes('<p class="dm-was">Costs are up. Texas businesses expect their costs to rise 4.6% over the next twelve months, and their own prices only 3.5%.</p><h2 class="dm-side-t">Hubris checks every customer&#39;s prices against your costs, and chases late invoices politely, in your name.</h2><p class="dm-src">Dallas Fed, Texas Business Outlook Surveys, September 2026</p></div>'), "defense: the research, with its source");
  assert.doesNotMatch(html.defense.match(/<p class="dm-was">[\s\S]*?<\/p>/)[0], /\$/, "no figure over the headline: the cards say them");
  assert.equal((html.defense.match(/<p class="dm-yes-k">Your yes sends it from your email\.<\/p><\/div>/g) || []).length, 2, "defense: what a yes does, beside each Yes");
  assert.match(html.defense, /still on last year&#39;s prices: about <span class="ow-money">\$235<\/span> a month left on the table.[\s\S]*about <span class="ow-money">\$3,356<\/span> tied up/, "the same figures the cards say");
  // the results screen, last of the four: for owners burned before, then what the owner will see; the terms, whole and in
  // ink, right under the card that counts toward them, its lead line a quiet label
  assert.ok(html.proof.includes('<div class="dm-side"><p class="dm-was">Burned by software before? Don&#39;t take our word for it.</p><h2 class="dm-side-t">Every note and price, and what it brought you, counted on your own invoices.</h2><p class="dm-src">In the sample file: one entry, worked through to day 30.</p></div>'), "proof: the worry, then what the owner will see");
  assert.ok(html.proof.includes(`</div><p class="dm-terms dm-lead"><span class="dm-band-k">This is how each month is counted.</span>Your first $1,000 starts it. After that, you only pay in a month we&#39;ve brought you $1,000 in sales or savings.</p></div>`), "proof: the promise with its lead line, in ink");
  for (const k of offer.filter((x) => x !== "proof")) assert.doesNotMatch(html[k], /dm-lead|dm-band-k|class="dm-terms"/, `${k}: the terms on the last piece's screen only`);
  for (const k of offer) assert.doesNotMatch(html[k], /a year|WORTH|data-count|times what/, `${k}: no figure added up`);
  // the slipping account on one card: why, its usual rhythm and the days since, and the note Hubris wrote, in their name
  assert.match(html.attack, /<div class="dm-visual" data-visual="attack"><article class="dm-note dm-acct"><div class="dm-note-top"><p class="ow-tag">ACME FOODS · SLIPPING<\/p><p class="dm-rec-st">Waiting for your yes<\/p><\/div>/);
  assert.match(read("lib/owner_verdict.js"), /needs_yes: "Waiting for your yes"/, "the state is the app's own word");
  // its story in one line read from the find's own sentence (18 days quiet, about $2,095 every 9 days), so the sentence
  // itself is not said twice; money in the blue
  assert.match(html.attack, /<\/div><figure class="dm-rh"><p class="dm-rh-big"><span class="money">18 days quiet\.<\/span> It usually orders about <span class="ow-money">\$2,095<\/span> every 9 days\.<\/p><svg viewBox="0 0 560 40" role="img" aria-label="Acme Foods: an order every 9 days, then 18 days without one">/);
  assert.ok(!html.attack.includes("dm-note-why"));
  // the problem research found, with its source, then what Hubris does about it, as the headline
  assert.match(html.attack, /<div class="dm-side"><p class="dm-was">Orders are slowing\. New orders at Texas factories turned down in November\.<\/p><h2 class="dm-side-t">Hubris knows how often each customer orders, and writes to the one going quiet, in your name\.<\/h2><p class="dm-src">Dallas Fed, Texas Manufacturing Outlook Survey, November 2026<\/p><\/div><div class="dm-guide-w">/);
  assert.match(stage(at("attack"), ctx({ answers: { quiet: "When the driver tells me" } })), /<p class="dm-was">A quiet customer, in your words: \u201cWhen the driver tells me\.\u201d<\/p>/);
  // six orders at its gap, the one that was due, and the days since in the blue
  const rh = html.attack.match(/<figure class="dm-rh">[\s\S]*?<\/figure>/)[0];
  assert.equal((rh.match(/<circle cx="[\d.]+" cy="20" r="6" fill="currentColor"\/>/g) || []).length, 6);
  assert.match(rh, /<circle class="dm-rh-due"/);
  assert.match(rh, /<g class="money"><line/);
  assert.match(html.attack, /<figcaption><span>● An order<\/span><span>○ The one that didn't come<\/span><span class="money">━ Days quiet<\/span><\/figcaption><\/figure><div class="dm-mail"><dl class="dm-mail-h"><div><dt>From<\/dt><dd>Rosa, Trinity Produce Co\.<\/dd><\/div><div><dt>To<\/dt><dd>Acme Foods<\/dd><\/div><div><dt>Subject<\/dt><dd>Trinity Produce Co\.: your next order<\/dd><\/div><\/dl><blockquote class="dm-note-w">/, "on its own, the note as the email the account opens");
  assert.match(read("lib/outreach.js"), /subject: subjectFor\(find, business\),/, "the subject the demo shows is the one the email goes out with");
  assert.match(html.attack, /<\/blockquote><\/div><div class="dm-yes"><div class="ow-row" aria-hidden="true"><span class="ow-yes">Yes<\/span><span class="ow-save">Not now<\/span><\/div><p class="dm-yes-k">Your yes sends it from your email\.<\/p><\/div><p class="dm-note-src">IN THE SAMPLE FILE · AN\u00a0INVENTED\u00a0EXAMPLE<\/p><\/article><\/div>/, "the app's Yes and Not now under the draft, the source on the card's own edge");
  assert.match(read("lib/owner_page.js"), /data-answer="yes"[^>]*>Yes<\/button><button class="ow-save" type="button" data-answer="no"[^>]*>Not now<\/button>/, "the drawn Yes and Not now are the app's own");
  assert.doesNotMatch(html.attack, /data-glide|<svg[^>]*class="tree/, "no crop of the tree");
  assert.match(html.attack, /<blockquote class="dm-note-w">Hi, it&#39;s Rosa, Trinity Produce Co\. Your usual order hasn&#39;t come in yet this week\./);
  assert.match(html.attack, /IN THE SAMPLE FILE · AN\u00a0INVENTED\u00a0EXAMPLE/);
  // the old price leads with its note open; the late payer folded under it, a row that opens its note in place
  assert.match(html.defense, /CEDAR CREEK CAFÉ · ON OLD PRICES[\s\S]*your prices are still last year&#39;s[\s\S]*<p class="dm-note-src">IN THE SAMPLE FILE · AN\u00a0INVENTED\u00a0EXAMPLE<\/p><\/article>[\s\S]*NORTHSIDE GRILL · PAYS LATE[\s\S]*past their terms/);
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
  assert.ok(html.defense.includes('<div class="dm-visual" data-visual="defense"><div class="dm-notes is-lead"><article class="dm-note dm-acct"><div class="dm-note-top"><p class="ow-tag">CEDAR CREEK CAFÉ · ON OLD PRICES</p>'), "the old price leads, open");
  assert.match(html.defense, /<\/article><details class="dm-fold"><summary><span class="ow-tag">NORTHSIDE GRILL · PAYS LATE<\/span><span class="dm-fold-w">It usually pays <span class="money">27 days late<\/span>: about <span class="ow-money">\$3,356<\/span> tied up\.<\/span><span class="dm-fold-go">Show the note Hubris wrote<\/span><\/summary><article class="dm-note">/, "the late payer folded to its one line, its note a tap away");
  assert.match(read("assets/demo.css"), /\.dm-fold\[open\] > summary \{ display: none; \}/, "opened, the row becomes the whole card");
  assert.equal((html.proof.split('data-visual="proof"')[1].replace(/<p class="dm-terms[\s\S]*$/, "").match(/<svg/g) || []).length, 0, "the scale is drawn in the page, not a picture; the seal is a line of text");
  assert.match(html.proof, /<\/ul><\/div><\/div><\/dl><p class="dm-rec-k dm-rec-src">AN INVENTED EXAMPLE<\/p><\/div><\/figure>/, "the rows, step 3's picture and its key, then the label, last in the card");
  // one entry of the Record, worked once in round figures: a move with a range that is graded on its own. Since
  // 2026-12-13 a reminder to a late account has no range and a come-back note is counted with its month's notes of the
  // kind, never alone, and a price is graded over 6 weeks, so the entry is the first waiting move that is none of those:
  // sealed with its range before it goes out, what the files show 30 days after, and what of that counts toward the $1,000
  assert.ok(html.proof.includes('YOUR RESULTS · ONE ENTRY</p></div><p class="dm-rec-if">Ask Lone Star Oils to hold the old price on fryer oil, or get one other quote. If you say yes:</p>'), "the entry, and that what follows waits on a yes");
  assert.ok(!/Acme Foods|reorder reminder/.test(html.proof.split('data-visual="proof"')[1]), "never a reminder: it has no range to work through");
  assert.ok(html.proof.includes('<dl class="dm-rec-dl"><div><dt>1 · Estimate, written before it goes out</dt><dd><span class="ow-money">$340</span> to <span class="ow-money">$681</span></dd></div><div><dt>2 · Counted on day 30</dt><dd><span class="ow-money">$500</span> less on your supplier&#39;s bills than the raised price</dd></div>'));
  assert.ok(html.proof.includes('<div><dt>3 · Against your $1,000</dt><dd>This one entry, <span class="ow-money">$500</span>, toward your $1,000: a month adds up all its moves.</dd>'), "short of the fee on its own, and said so");
  // one track from $0 to the larger of the estimate's top and the $1,000: 340 and 681 of 1,000, day 30 at 500
  assert.ok(html.proof.includes('<div class="dm-rec-fig"><div class="dm-scale-bar" role="img" aria-label="Day 30: $500, inside the estimate of $340 to $681, short of the $1,000"><i class="dm-scale-band" style="left:34%;right:31.9%"></i><i class="dm-scale-fee" style="left:100%"></i><span class="dm-scale-feek" style="left:100%">$1,000</span><i class="dm-scale-at" style="left:50%"></i>'));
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
  // blue for the range written down and the worked $500, said and counted; the rule and the cap in ink
  assert.equal((html.proof.match(/class="ow-money"/g) || []).length, 5, "proof: the estimate and the worked figure on their rows, the figure again in step 3 and in the key, in blue; the bar's ends, the rule and the fee in ink");
  // the worked figure is the rule's own arithmetic: inside the range, what it made counts in full, never above the high end
  assert.ok(500 >= 340 && Math.min(500, 681) === 500);
  assert.match(read("lib/calls.js"), /let credited = Math\.min\(Math\.max\(0, measuredCents\), promise\);/, "what it made, never above the promise");
  assert.match(read("lib/forest.js"), /const landed = calls\.filter\(\(c\) => c\.state === "landed"\);\n\s*const provenCents = landed\./, "only landed calls add to what is proven");
  assert.equal(CHECKED_DAYS, Number(/export const MEASURE_AFTER_DAYS = (\d+);/.exec(read("lib/agent.js"))[1]), "the days the entry names are the agent's");
  assert.doesNotMatch(html.proof, /NOV 30|2026/, "no date on the entry to disagree with another screen's day");
  assert.match(read("lib/calls.js"), /const landed = ranged \? measuredCents >= Math\.round\(d\.band\[0\] \* 100\)/, "landed is the low end of the range, as the entry says");
  assert.ok(!/It landed|WENT OUT/.test(html.proof), "the sample's calls are still waiting: none is said to have landed or gone out");
  // Built your way (task 18b): one ask in the owner's words, tried and kept through the connector's try_list and keep_list, every
  // row lib/own.js's on the sample (scripts/demo-view.mjs ownAsks); then two more anyone could ask, each with its count
  // the founder's words, said in so many words: creative freedom; and the gap they named, when they named one
  assert.match(html.ai, /<p class="dm-was">There&#39;s nobody spare to do the watching\.<\/p><h2 class="dm-side-t">Creative freedom: tell us what you do by hand, and Hubris builds it from your invoices\.<\/h2>/);
  assert.match(stage(at("ai"), ctx({ answers: { ...SAID, gaps: "Who owes me, in a spreadsheet" } })), /<p class="dm-was">By hand today: \u201cWho owes me, in a spreadsheet\.\u201d<\/p>/);
  assert.match(html.ai, /<section class="dm-llm dm-own" aria-label="In your own AI app"><p class="ow-tag">IF YOU USE AN AI APP<\/p><div class="dm-win"><p class="dm-win-bar" aria-hidden="true"><span>Your assistant, with Hubricon connected<\/span><\/p>/, "drawn as an assistant's window, no one product's");
  const own = ctx().view.demo.own;
  assert.equal(own[0].asked, "Every Monday, show me anyone who buys fryer oil and hasn't in two weeks.");
  assert.ok(html.ai.includes(`<p class="dm-own-said">${own[0].said}</p><p>Today that's three:</p>`));
  assert.match(html.ai, /<li><b>Blue Door Catering<\/b>, none in <span class="money">174 days<\/span><\/li><li><b>Acme Foods<\/b>, none in <span class="money">18 days<\/span><\/li><li><b>Garland Road Tex-Mex<\/b>, none in <span class="money">17 days<\/span><\/li>/);
  assert.match(html.ai, /<p class="dm-chat-tool">Saved in Hubricon<\/p><div class="dm-chat-ai"><p>Done\. It's on your Today every Monday\.<\/p>/);
  assert.match(html.ai, /OR WHATEVER YOUR BUSINESS NEEDS[\s\S]*<q>Tell me when an account spends 20% less than usual\.<\/q><span>5 today<\/span>[\s\S]*<q>Every Friday, who&#39;s taking more than 45 days to pay\?<\/q><span>1 today<\/span>/);
  assert.match(html.ai, /On the sample file · An invented example/);
  assert.doesNotMatch(html.ai, /When it's ready|will be able|hbr_mcp_|claude mcp add/);
  for (const t of ["try_list", "keep_list"]) assert.match(read("lib/mcp/server.js"), new RegExp(`name: "${t}"`), "what the screen shows is what the connector does");
  // and their morning shows it, on its day
  assert.match(html.morning, /YOURS · MONDAY[\s\S]*Fryer oil watch, the one you asked for: 3 today\.[\s\S]*Blue Door Catering, Acme Foods and Garland Road Tex-Mex\./);
  // their own file: the notes to their own accounts, said as theirs
  const mine = stage(at("attack"), ctx({ figures: OWN_F }));
  assert.match(mine, /IN THE FILE YOU SENT[\s\S]*LONE STAR GRILL · [\s\S]*<blockquote class="dm-note-w">Hi, it&#39;s Rosa/);
  assert.ok(!mine.includes("AN INVENTED EXAMPLE"));
  // Their morning: in their names, said as a picture of the sample
  assert.match(html.morning, /<h1 class="dm-h" id="dm-morning-h">Rosa, here&#39;s your morning\.<\/h1>/);
  // a picture of the Today screen: each line under its kind; the coffee line closes the words beside it
  // each row under its kind, with what it opens; the order is the sample's own last one, its account and total
  const rows = [...html.morning.matchAll(/<li style="--i:\d"><p class="dm-day-k"><span class="ow-tag">([^<]+)<\/span>(?:<span class="dm-day-go">([^<]+)<\/span>)?<\/p><p>([\s\S]*?)<\/p><\/li>/g)].map((m) => [m[1], m[2] ?? null, m[3]]);
  assert.deepEqual(rows.map((r) => [r[0], r[1]]), [["WIN-BACK", "Read the note ›"], ["PRICES", "See the invoice ›"], ["PAYMENTS", "Read the reminder ›"], ["YOURS · MONDAY", "Open it ›"]]);
  assert.deepEqual(rows.map((r) => r[2].replace(/<span class="dm-day-sub">[\s\S]*?<\/span><\/span>$|<span class="dm-day-sub">[\s\S]*?<\/span>$/, "")), ["Acme Foods had gone quiet. Hubris sent them your note.", "Cedar Creek Café’s next invoice has this year&#39;s prices.", "Northside Grill got your polite reminder about its late invoice.", "Fryer oil watch, the one you asked for: 3 today."]);
  // under the win-back, its note's subject; under the prices, the gap from the find's own sentence, in blue
  assert.match(rows[0][2], /<span class="dm-day-sub">Subject: \u201c[^<]+\u201d<\/span>$/);
  assert.match(rows[1][2], /<span class="dm-day-sub">About <span class="ow-money">\$[\d,]+<\/span> a month more, from this invoice on\.<\/span>$/);
  assert.match(rows[2][2], /<span class="dm-day-sub">It usually pays <span class="money">27 days late<\/span>/);
  assert.match(html.morning, /<p class="dm-morning-end">You check one screen with your coffee\. Hubris did the rest\.<\/p>[\s\S]*<figure class="dm-today"><p class="dm-today-bar"><span class="dm-today-dots" aria-hidden="true"><i><\/i><i><\/i><i><\/i><\/span>Today · Trinity Produce Co\.<\/p><ol class="dm-day">/);
  assert.match(html.morning, /<p class="dm-src">On the sample file · An invented example<\/p>/);
  assert.doesNotMatch(html.morning, /ORDERS|typed and priced|a day back/, "no ordering page, and no hours typing orders");
  // The price: everything it builds, each with what it does, for one figure
  assert.match(html.price, /EVERYTHING HUBRIS DOES FOR YOU[\s\S]*<span class="dm-price-i"><b>Your prices and payments<\/b><span>Prices that lag your costs brought up to date[\s\S]*Built your way[\s\S]*Your results/);
  assert.match(html.price, /<p class="dm-price-v"><span class="ow-money">\$1,000<\/span><\/p><p class="dm-price-u">a month, for all four<\/p>/);
  assert.match(html.price, /<p class="dm-price-back">Your first <span class="ow-money">\$1,000<\/span> starts it\. After that, you only pay in a month we&#39;ve brought you <span class="ow-money">\$1,000<\/span> in sales or savings\. Cancel online\.<\/p><div class="dm-vs">/);
  // what they said a good account is worth, by the month ($24,000 over twelve), against the fee; no tool's price under it
  assert.match(html.price, /<div class="dm-vs"><p class="ow-tag">YOUR NUMBERS<\/p><p><span>You said one good account pays you<\/span><b><span class="ow-money">\$2,000<\/span> a month<\/b><\/p><p><span>Hubricon costs<\/span><b><span class="ow-money">\$1,000<\/span> a month<\/b><\/p><\/div><p class="dm-vs-net">One good account covers Hubricon, with about <span class="ow-money">\$1,000<\/span> a month over\.<\/p>/);
  // the headline sets their figure against the price only when theirs is the larger
  assert.match(html.price, /<h1 class="dm-h dm-price-h" id="dm-price-h">All four, for less than one good account pays you\.<\/h1>/);
  assert.match(stage(at("price"), ctx({ answers: { ...SAID, worth: "6000" } })), /id="dm-price-h">Everything Hubris does, for one price\.<\/h1>/);
  assert.match(stage(at("price"), ctx({ answers: {} })), /id="dm-price-h">Everything Hubris does, for one price\.<\/h1>/);
  assert.ok(!stage(at("price"), ctx({ answers: {} })).includes("dm-vs"), "nothing said: nothing set against the price");
  assert.doesNotMatch(html.price, /Fresho|\$499|a year|times|estimate/i, "no figure but theirs, and no tool's price to anchor it");
  // When you pay (the founder, 2026-12-12: "they don't pay that month unless we do it. We keep working for them no matter
  // what ... We don't give them money back"): the promise in the band, the work that never stops, then each month after
  assert.match(html.guarantee, /<div class="hb-band dm-promise"><p class="ow-tag">WHY IT&#39;S AN EASY YES<\/p><h1 class="dm-promise-t" id="dm-g-h">Your first <span class="ow-money">\$1,000<\/span> starts it\. After that, you only pay in a month we&#39;ve brought you <span class="ow-money">\$1,000<\/span> in sales or savings\.<\/h1><p class="dm-small">We keep working for you no matter what\. No contract: cancel online any time/);
  assert.deepEqual([...html.guarantee.matchAll(/<li style="--i:\d"><span class="dm-time-dot" aria-hidden="true"><\/span><p class="ow-tag">([^<]+)<\/p><p class="dm-time-what">([\s\S]*?)<\/p>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, "")]),
    [["TODAY", "$1,000 starts it"], ["EVERY MONTH AFTER", "We keep working for you, no matter what"]]);
  // then the two ways a month ends, at the same weight: paid once it's brought them $1,000 in sales or savings, or not paid, ever
  assert.deepEqual([...html.guarantee.matchAll(/<div style="--i:\d"><p class="ow-tag">([\s\S]*?)<\/p><p class="dm-time-what">([\s\S]*?)<\/p>/g)].map((m) => [m[1].replace(/<[^>]+>/g, ""), m[2].replace(/<[^>]+>/g, "")]),
    [["THAT MONTH BROUGHT YOU $1,000 IN SALES OR SAVINGS", "You pay $1,000 for it"], ["IT DIDN&#39;T", "You don&#39;t pay for it, ever"]]);
  assert.match(html.guarantee, /Decided by day 75 at the latest\. We keep working, and your card isn&#39;t charged again until a month brings you <span class="ow-money">\$1,000<\/span> in sales or savings\./);
  assert.doesNotMatch(html.guarantee, /moves|sealed|graded|landed|back in full|money back|refund/i, "plain words for the terms, and no money back");
  assert.equal(at("waiting"), -1, "no cost-of-waiting screen");
  // the close: their business in the welcome, their own figure over the button, the charge line, and the three parts of
  // setup with what each is for
  assert.match(html.setup, /<h1 class="dm-h" id="dm-close-h">Welcome, Trinity Produce Co\.<\/h1><p class="dm-pay-why">You keep everything you run on today\. Nothing to switch off\.<\/p><div class="dm-pay"><p class="dm-pay-worth">One good account is worth <span class="ow-money">\$24,000<\/span> a year to you\.<\/p><p class="dm-pay-k">/);
  assert.match(html.setup, /WHAT HAPPENS AFTER YOU PRESS[\s\S]*Only your invoices are needed\. We do it together, on this call\.<\/p><ol class="dm-close-steps"><li><span class="dm-n">1<\/span><div><p><b>Your invoices, on this call\.<\/b> Send your invoice export\. It's read in seconds\.<\/p><\/div><\/li><li><span class="dm-n">2<\/span><div><p><b>Your first morning\.<\/b> The customers going quiet, the prices behind your costs and the late invoices, each note written and waiting for your yes\.<\/p><\/div><\/li><\/ol><p class="dm-after-end">Nothing goes out in your name without showing on your screen first\./);
  assert.equal((html.setup.match(/<li>/g) || []).length, 3 + 2, "the three terms and the two steps");
  assert.match(stage(at("setup"), ctx({ who: { business: "Acme Foods" } })), /id="dm-close-h">Welcome, Acme Foods\.<\/h1>/, "one full stop, whatever the name ends with");
  assert.match(html.setup, /<p class="dm-pay-k">On the link I just sent you:<\/p><span class="dm-pay-btn">Pay \$1,000 and start<\/span><ul class="dm-terms"><li><b>Today:<\/b> <span class="ow-money">\$1,000<\/span>\. It starts it, and pays for your first month\.<\/li><li><b>Every month after:<\/b> <span class="ow-money">\$1,000<\/span>, only for a month that's brought you <span class="ow-money">\$1,000<\/span> in sales or savings\. We keep working either way\.<\/li><li><b>Cancel online,<\/b> any time\.<\/li><\/ul>/, "the button to press, the terms under it: today, each month after, cancel");
  for (const [shows, h] of Object.entries(html)) assert.doesNotMatch(h, /pay nothing|nothing is charged until|no clients|not a client|not a result|money back|back in full|refund/i, `${shows}: nothing untrue, and no money back`);
});

test("the presenter: the steps with the current one marked, the minutes, the line, who it's for, the discovery fields", () => {
  const strip = presenterStrip(at("attack"), ctx({ left: "6 min left", askWho: true }));
  assert.equal((strip.match(/<li class="dm-step/g) || []).length, STEPS.length);
  assert.match(strip, /<li class="dm-step is-here" aria-current="step"><span class="mono-n">5<\/span>Where the money slips <span class="dm-beat">2 of 4<\/span><\/li>/);
  assert.equal((strip.match(/dm-step is-done/g) || []).length, 4);
  assert.match(strip, /<p class="dm-left" data-left>6 min left<\/p>/);
  assert.match(strip, /<p class="dm-say" data-say>Second: orders\./);
  assert.match(strip, /<p class="ow-tag">IF THEY SAY<\/p><div class="dm-heard"><details><summary>\u201cWe know all our customers\.\u201d<\/summary>/);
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
  assert.ok(learned.some((d) => d.who === "Trinity Produce Co." && d.question === "What have you heard about AI? What would worry you about it?" && d.answer === "It makes things up"));

  assert.equal((await post({ demoDone: { meet: meet.id, answers: [{ question: "What's your bank password?", answer: "no" }] } })).status, 422);
  assert.equal((await post({ demoDone: { meet: meet.id, answers: [answers[0], answers[0]] } })).status, 422, "each question once");
  assert.equal((await post({ demoDone: { meet: meet.id, answers: [{ ...answers[0], answer: "x".repeat(301) }] } })).status, 422);
  assert.equal((await post({ demoDone: { meet: "00000000-0000-4000-a000-000000000999", answers } })).status, 404);
  assert.equal(store.state.events.filter((e) => e.kind === "demo_done").length, 1, "a refused save writes nothing");
  assert.equal(readAnswers([]), null);
});

test("the slideshow layer: the deck on every screen, numbered pins on what each screen shows, and the same numbers said beside it", () => {
  // Hagen, 2026-12-12: "go as a slideshow and actually explain things to them ... this is what this does, this is what that does"
  const html = BEATS.map((b, i) => demoStage(i, ctx()));
  const pins = (h) => [...h.matchAll(/<i class="dm-pin is-(?!list)\w+" style="--n:(\d+)" aria-hidden="true">\1<\/i>/g)].map((m) => Number(m[1])).sort((x, y) => x - y);
  const said = (h) => [...h.matchAll(/<li style="--n:(\d+)"><i class="dm-pin is-list" aria-hidden="true">\1<\/i><p><b>([^<]+)<\/b>/g)].map((m) => m[2]);
  const COUNT = { attack: 3, defense: 3, proof: 3, ai: 4, morning: 4 };
  for (const [i, h] of html.entries()) {
    const shows = BEATS[i].shows;
    // the deck: who it's for, every chapter, the one on screen underlined, and the slide's number of all of them
    assert.match(h, /<header class="dm-deck"><p class="dm-deck-for">[\s\S]*<span>For Trinity Produce Co\.<\/span><\/p>/, `${shows}: who it's for`);
    assert.equal((h.match(/<ol class="dm-deck-ch"[\s\S]*?<\/ol>/)[0].match(/<li /g) || []).length, STEPS.length, `${shows}: every chapter`);
    assert.equal((h.match(/aria-current="step"/g) || []).length, 1, `${shows}: one chapter on screen`);
    assert.match(h, /<li class="is-here" aria-current="step"><span class="dm-deck-t">[^<]+<svg class="dm-scribble"/, `${shows}: underlined by hand`);
    assert.ok(h.includes(`<p class="dm-deck-n"><b>${String(i + 1).padStart(2, "0")}</b><span>/ ${BEATS.length}</span></p>`), `${shows}: the slide's number`);
    // the pins and the guide agree: as many pins as lines, numbered from 1 in order
    const n = COUNT[shows] ?? 0;
    assert.deepEqual(pins(h), Array.from({ length: n }, (_, j) => j + 1), `${shows}: pins`);
    assert.equal(said(h).length, n, `${shows}: what each pin is`);
    assert.deepEqual(guideOf(i, ctx()).map((g) => g.t.replace(/'/g, "&#39;")), said(h), `${shows}: the presenter points at the same parts`);
    // the marker points; it never sits on a figure, which stays blue
    for (const m of h.match(/<mark class="dm-mark">[\s\S]*?<\/mark>/g) ?? []) assert.doesNotMatch(m, /ow-money|\$\d/, `${shows}: no money marked`);
  }
  // what each pin on the win-back screen points at, said from the sample's own find, in the presenter's window too
  const attack = BEATS.findIndex((b) => b.shows === "attack");
  assert.deepEqual(said(html[attack]), ["Caught while it&#39;s slipping.", "The note, already written.", "This one waits for your yes."]);
  assert.ok(html[attack].includes("Acme Foods usually orders every 9 days. It&#39;s been 18."));
  const strip = presenterStrip(attack, ctx());
  assert.match(strip, /<p class="ow-tag">POINT TO<\/p><ol class="dm-point"><li><span class="mono-n">1<\/span><span><b>Caught while it&#39;s slipping\.<\/b> Acme Foods usually orders every 9 days\. It&#39;s been 18\.<\/span><\/li>/);
  // the point of each offer slide marked in its headline
  const ai = html[BEATS.findIndex((b) => b.shows === "ai")];
  assert.match(ai, /<h2 class="dm-side-t"><mark class="dm-mark">Creative freedom<\/mark>: tell us what you do by hand, and Hubris builds it from your invoices\.<\/h2>/);
  // the cover marks what they keep, and the takeover slide its point
  assert.match(html[0], /You <mark class="dm-mark">keep everything you have<\/mark>, and at the end/);
  assert.match(html[at("takeover")], /We take on <mark class="dm-mark">what it leaves you doing by hand<\/mark>\./);
  // the marker is a token of the house sheet, and the demo's sheet writes no colour of its own
  assert.match(read("assets/hubricon.css"), /--mark: rgb\(11 95 255 \/ 0\.14\);/, "the marker is a wash of the one accent, never yellow");
  const layer = read("assets/demo.css").split("The slideshow layer")[1];
  assert.doesNotMatch(layer.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "the slideshow's colours are the house sheet's tokens");
});

// The hindsight test beside the slides (lib/hindsight.js; docs/build/FDE.md, "The hindsight test"): the sample's file cut
// back 90 days, who the rules named then, and what each did after. Hagen puts it up from the presenter when a prospect asks
// how Hubris knows; the next arrow key takes it off. The slides, their order and their count are as they were.
test("hindsight beside the slides: the sample cut back 90 days, labelled as the sample's, no dollar, the slides untouched", () => {
  assert.equal(BEATS.length, 13, "no slide added");
  const h = hindsightStage(at("attack"), ctx());
  assert.match(h, /^<div class="is-viewing is-demo dm-stage" data-shows="hindsight" data-step="offer" data-pos="5"><header class="dm-deck">/, "in the deck of the slide it was opened from");
  assert.ok(h.includes(`<p class="dm-deck-n"><b>06</b><span>/ ${BEATS.length}</span></p>`), "the slide's own number, not a new one");
  assert.match(h, /<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA · Plano<\/p>/);
  assert.ok(h.includes(`<p class="ow-tag">${HINDSIGHT_TAG}</p>`));
  assert.equal(HINDSIGHT_TAG, "HINDSIGHT ON THE SAMPLE FILE · AN INVENTED EXAMPLE");
  assert.match(h, /<p class="dm-hs-sum">Of the 2 accounts the rules named on Sep 1, 2026 \(1 slipping, 1 lapsed\), 1 \(50%\) had not ordered again by Nov 30, 2026; of the 34 steady accounts, every one ordered again\.<\/p>/);
  assert.match(h, /<li class="is-stopped"><p class="dm-hs-who">Blue Door Catering<\/p><p class="dm-hs-then">Named lapsed on Sep 1: 84 days quiet, on a usual 14\.<\/p><p class="dm-hs-after"><span class="money">No order by Nov 30\.<\/span><\/p><\/li>/);
  assert.match(h, /<li class="is-back"><p class="dm-hs-who">Marigold Café<\/p><p class="dm-hs-then">Named slipping, late on its rhythm, on Sep 1: 29 days quiet, on a usual 10\.<\/p><p class="dm-hs-after">Ordered again 41 days later: 5 orders by Nov 30\.<\/p><\/li>/);
  assert.ok(h.includes(`<p class="dm-small">${HINDSIGHT_SAYS}</p><p class="dm-src">On the sample file · An invented example</p>`));
  const words = h.replace(/<[^>]+>/g, " ");
  assert.doesNotMatch(words, /\$/, "no dollar on it");
  assert.ok(!/Henderson Supply|MADE-UP|<td\b|undefined|NaN/.test(h), "never the sample's name, a file name, a row, or a hole");
  for (const rx of [ABSENCE, CLAIM, OTHERS]) assert.doesNotMatch(words, rx);
  // every trade's sample carries its own, worked out from its own file (scripts/demo-view.mjs)
  for (const [trade, { file }] of Object.entries(TRADES)) {
    const v = JSON.parse(read(file.slice(1)));
    assert.ok(v.demo.hindsight.summary.startsWith("Of the ") && v.demo.hindsight.days_after === 90, `${trade}: its hindsight`);
  }
  // the presenter puts it up and takes it off; an arrow key takes it off too
  assert.match(presenterStrip(at("attack"), ctx()), /<div class="dm-form dm-aside"><p class="ow-tag">IF THEY ASK HOW HUBRIS KNOWS<\/p><button type="button" data-aside="hindsight">Show hindsight on the sample file<\/button>/);
  assert.match(presenterStrip(at("attack"), ctx({ aside: "hindsight" })), /<button type="button" data-aside="">Back to the slide<\/button>/);
  const app = read("assets/demo-app.js");
  assert.match(app, /\$\("#app"\)\.innerHTML = hindsightStage\(talk\.pos, c\);/);
  assert.ok(app.includes('if (talk.aside === "hindsight" && v.demo?.hindsight) {'));
  assert.ok(app.includes("if (talk.aside) { talk.aside = null; return share(); }"), "an arrow key takes it off, back to the slide");
  assert.ok(app.includes("if (aside) { talk.aside = aside.dataset.aside || null; share(); return; }"));
  // the page takes the words from a module with nothing else in it: the rules and the data model stay off the browser
  assert.match(read("lib/demo_page.js"), /import \{ SAYS as HINDSIGHT_SAYS, daySaid \} from "\.\/hindsight_words\.js";/);
  assert.doesNotMatch(read("lib/hindsight_words.js"), /^import /m);
});
