// The demo at hubricon.com/demo (docs/history/SPEC.md section 14.4; rebuilt on the founder's word of 2026-12-07, Hubris
// as their forward-deployed engineer; on his word of 2026-12-18 as the takeover pitch for owners wary of AI, and the same
// day as their own workspace: the look of an enterprise workspace, built around what they run on and the gaps they
// name, with no sample company in it). Ten screens in the Meet's order: the workspace empty, then filling with their
// words; what they keep; what Hubris checks on their records; the list their own words become; how an engineer works;
// why they can trust it; the price; when they pay; the close. Then the presenter's window with what skeptics say, and
// the discovery answers kept for the learning room. No figure is added up. Every prospect, figure and answer here is
// invented; the sample is Henderson Supply's made-up data, and only the hindsight aside shows it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BEATS, BUILT, DISCOVERY, PROSPECT, STEPS, answersOf, demoTree, figuresFor, fill, findsOf, greyRootOf, heardFor, move, prospectOf, readAnswers, sayFor, scriptVars } from "./demo.js";
import { HEARD, SCRIPT } from "./demo_script.js";
import { BUILD_STEPS, CATCH, CHARGE_LINE, CHECKS, FDE_STEPS, HINDSIGHT_TAG, KEEP, PROMISE, TRUST, TRUST_SOURCE, demoStage, heardLists, hindsightStage, leftSay, presenterStrip } from "./demo_page.js";
import { HEARD as HEARD_KEYS, INTENTS, intentsIn } from "./own_intents.js";
import { INTENTS as PROPOSED_FROM } from "./own_propose.js";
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
// everything discovery asks, answered: the three answers a list is read from among them
const FULL = { ...SAID, gaps: "Who owes me and who's stopped ordering, in a spreadsheet.", bend: "Every customer gets the same price list, so I keep special prices in my head",
  quiet: "When the driver tells me", late: "Me, when I get to it", wish: "Tell me who's slipping before they're gone" };
// what a site booking kept of a visitor's file (lib/book.js keptOf): totals and finds, never a row
const OWN = { low: 3100000, high: 4800000, accounts: 52, asOf: "2026-12-01", waitingWeeklyCents: 78000,
  finds: [{ kind: "slipping", who: "Lone Star Grill", low: 900000, high: 1800000, detail: "Ordered every 9 days for 14 months. Nothing for 18 days." }] };
const SIZE = { width: 1120, height: 773, phone: false };
const SAMPLE_F = figuresFor({}, VIEW.demo.found);
const OWN_F = figuresFor({ ...WHO, figures: OWN }, VIEW.demo.found);
const ctx = (over = {}) => ({ view: VIEW, answers: SAID, figures: SAMPLE_F, who: WHO, ...SIZE, ...over });
const at = (shows) => BEATS.findIndex((b) => b.shows === shows);
// a screen as read here: the drawn icons out, so what it says is checked word for word
const noIcons = (h) => h.replace(/<svg[\s\S]*?<\/svg>/g, "");
const stage = (...x) => noIcons(demoStage(...x));
// every account the sample names, and the sample's own name
const SAMPLE_NAMES = [...new Set([...(VIEW.demo.found?.finds ?? []).map((x) => x.who), "Henderson Supply", "Lone Star Oils", "Garland Road Tex-Mex"])].filter(Boolean);

test("ten steps in the takeover pitch's order: what they have, keep it, their business mapped, where money slips, who does it, trust, then the close", () => {
  // the founder, 2026-12-18: "talk about what they currently have, if they have it for a takeover pitch, give them the
  // reason why ours is better, and then give them an incentive, and then they transition inside"
  assert.deepEqual(STEPS.map((s) => s.title), ["Frame", "What they have today", "Keep what you have", "Your business, mapped", "Where the money slips", "What an FDE is", "Why you can trust it", "The price", "When you pay", "The close"]);
  assert.equal(STEPS.reduce((n, s) => n + (s.minutes ?? 0), 0), 20);
  assert.deepEqual(BEATS.map((b) => b.shows), ["open", "listen", "takeover", "map", "checks", "built", "fde", "trust", "price", "guarantee", "setup"]);
  assert.deepEqual(BUILT.map((r) => r.key), ["defense", "attack", "ai", "proof"], "the four things the price covers, in the order of the problems");
  // the ordering page left on 2026-12-12 (docs/build/FDE.md); nothing on the demo leads with it, or with any retired phrase
  for (let i = 0; i < BEATS.length; i++) {
    for (const answers of [SAID, FULL, {}]) {
      const words = `${demoStage(i, ctx({ answers }))} ${sayFor(i, answers, SAMPLE_F, WHO)}`;
      assert.doesNotMatch(words, /ordering page|order page|Repeat last order|takes your orders|\bRecord\b|sealed|graded|HubSpot|Choco|Cin7|Claude|ChatGPT/, `${BEATS[i].shows}: no retired phrase`);
      assert.doesNotMatch(words, /Texas|Dallas/, `${BEATS[i].shows}: nothing reads as one state's (the team sells nationwide)`);
      assert.doesNotMatch(words, /[—–]|&mdash;|&ndash;/, `${BEATS[i].shows}: no dash a person wouldn't type`);
    }
  }
  assert.equal(move(0, -1), 0, "never before the first screen");
  assert.equal(move(BEATS.length - 1, 1), BEATS.length - 1, "never past the last");
  assert.equal(move(2, 1), 3);
  assert.equal(leftSay(at("listen"), 0, 30_000), "4 min left");
  assert.equal(leftSay(0, 0, 150_000), "2 min over");
  assert.equal(leftSay(at("fde"), 0, 0), "1 min left");
});

// The founder, 2026-12-18: "if we just give them a template ... then we are doing exactly what the offer fights against."
// So the shared window holds no ready-made company: an account is named only from the file they sent, and until then the
// place for it says it fills from their file.
test("no sample company on the shared window: an account is named only from the file they sent", () => {
  for (let i = 0; i < BEATS.length; i++) {
    for (const answers of [SAID, FULL, {}]) {
      const h = stage(i, ctx({ answers }));
      assert.ok(!h.includes("fo-demo-tag") && !/SAMPLE DATA|sample file|invented/i.test(h.replace("never from a sample", "")), `${BEATS[i].shows}: nothing of the sample's, so no tag for it`);
      for (const name of SAMPLE_NAMES) assert.ok(!h.includes(name), `${BEATS[i].shows}: never ${name}`);
      assert.ok(!/MADE-UP|undefined|NaN|\{\w+\}/.test(h), `${BEATS[i].shows}: nothing unfilled, and no file name`);
      assert.doesNotMatch(h, /pay nothing|nothing is charged until|no clients|not a client|not a result|money back|back in full|refund/i, `${BEATS[i].shows}: nothing untrue, and no money back`);
      const line = sayFor(i, answers, SAMPLE_F, WHO);
      for (const name of SAMPLE_NAMES) assert.ok(!line.includes(name), `${BEATS[i].shows}: the line never names ${name}`);
      assert.doesNotMatch(line, /\bsample\b|invented/i, `${BEATS[i].shows}: the line speaks of their business, not a sample`);
    }
  }
  // nobody typed who it's for: the workspace is still theirs to be, never the sample's
  const nameless = stage(0, ctx({ who: {} }));
  assert.match(nameless, /<p class="wk-bar-ws is-here" data-said="who-bar"><b>Your business<\/b><span>Workspace<\/span><\/p>/);
  assert.ok(!nameless.includes("Henderson"));
  // the script's variables: an account only from their own file
  const v = scriptVars(SAID, SAMPLE_F, WHO);
  assert.deepEqual([v.account, v.priced, v.late, v.source], [null, null, null, null]);
  const mine = scriptVars(SAID, OWN_F, WHO);
  assert.deepEqual([mine.account, mine.source, mine.tool, mine.worry], ["Lone Star Grill", "the file you sent", "Fresho", "It makes things up"]);
  // the places that will hold their records say so
  const checks = stage(at("checks"), ctx());
  assert.match(checks, /<p class="wk-lbl"><span>What it finds<\/span><span>From your file<\/span><\/p><div class="wk-card wk-empty"><span class="wk-ic is-ghost" aria-hidden="true"><\/span><p><b>Nothing to show yet\.<\/b> This fills from your own invoices, never from a sample\.<\/p><\/div>/);
  assert.equal((stage(at("built"), ctx()).match(/<tr><td>Fills from your file<\/td><td aria-hidden="true">·<\/td><\/tr>/g) || []).length, 4, "the list's rows are blank until their file fills them");
  // and the look is in the page's own code: demo.html loads no sample for the shared window to draw
  assert.match(read("lib/demo_page.js"), /SAMPLE DATA\$\{v\.sample\?\.city/, "the one sample screen, hindsight, wears the tag");
});

test("Hubris works on their file: what it finds is a list they keep, and it writes to nobody", () => {
  assert.deepEqual(findsOf(OWN_F, ["slipping", "lapsed"]).map((x) => x.who), ["Lone Star Grill"]);
  assert.deepEqual(findsOf(OWN_F, ["stale_price"]), [], "their own file, and only theirs");
  // on the checks screen, from their file: what it found, as a list to keep (the founder, 2026-12-19: "Only what owners
  // name or keep"); no note, no email, no yes to send one
  const mine = stage(at("checks"), ctx({ figures: OWN_F }));
  assert.match(mine, /<p class="wk-lbl"><span>Found in the file you sent<\/span><span>1 shown<\/span><\/p><div class="wk-card"><ul><li class="wk-row"><span class="wk-ic is-gold" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t">Lone Star Grill <span class="wk-tag is-line">Slipping<\/span><\/p><p class="wk-row-s">Ordered every 9 days for 14 months\. Nothing for 18 days\.<\/p>/);
  assert.match(mine, /<\/ul><p class="wk-acts" aria-hidden="true"><span class="wk-btn is-go">Keep this list<\/span><span class="wk-btn">Take it out<\/span><span class="wk-acts-k">Keeping it sends nothing\.<\/span><\/p>/);
  assert.ok(!mine.includes("wk-empty"));
  for (const k of ["open", "listen", "takeover", "map", "checks", "built", "fde", "trust", "price", "guarantee", "setup"]) {
    const html = stage(at(k), ctx({ figures: OWN_F, answers: FULL }));
    assert.doesNotMatch(html, /wk-note|in your name|[Ww]rites (the note|to them)|[Cc]hase[sd]? (it|politely)|win-back/, `${k}: Hubris makes no move of its own`);
  }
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
  // where money slips: said of their own business; accounts are named only when their file named all three
  assert.equal(sayFor(at("checks"), SAID, SAMPLE_F, WHO), fill(SCRIPT.checks.missing, {}));
  assert.match(sayFor(at("checks"), SAID, SAMPLE_F, WHO), /^Here's where money usually slips in a business like yours\. First, prices:[\s\S]*Once you send your invoices, Hubris checks all three and puts what it finds on a list for you\.$/);
  const three = figuresFor({ ...WHO, figures: { ...OWN, finds: [...OWN.finds, { kind: "stale_price", who: "Brazos Cafe", detail: "On last year's prices." }, { kind: "slow_payer", who: "Red River Deli", detail: "Pays 27 days late." }] } }, VIEW.demo.found);
  const named = sayFor(at("checks"), SAID, three, WHO);
  assert.match(named, /the file you sent/);
  for (const who of ["Lone Star Grill", "Brazos Cafe"]) assert.ok(named.includes(who), `${who}: named from their own file`);
  assert.equal(sayFor(at("price"), SAID, SAMPLE_F, WHO), "All of it is $1,000 a month.");
  // inbound or outbound: what they wrote when they booked is said back on the first screen; a cold lead gets the plain line
  assert.match(sayFor(at("open"), { gaps: "Who owes me, in a spreadsheet." }, null, WHO), /^Thanks for making the time, Rosa\. You mentioned "Who owes me, in a spreadsheet\." We'll come back to that\./);
  assert.equal(sayFor(at("open"), {}, null, {}), SCRIPT.open.missing);
  // the takeover: keep what they run on, by name, and the gap they named said back
  assert.equal(sayFor(at("takeover"), { tool: "QuickBooks", gaps: "Who owes me, in a spreadsheet." }), "So you run on QuickBooks. Keep it. I'm not here to take anything out. QuickBooks keeps your books and sends your invoices. What it doesn't do is keep watch: whose prices are behind your costs, which customer has gone quiet, who's paying late. You told me: \"Who owes me, in a spreadsheet.\" That's the work we take off your plate.");
  assert.equal(sayFor(at("takeover"), {}), SCRIPT.takeover.missing);
  assert.match(sayFor(at("fde")), /^So who does all that\? The biggest companies get an engineer sent in/);
  // built their way: the gap they named, said back; what gets built is theirs to say; ready the first morning, never "now"
  assert.match(sayFor(at("built"), FULL), /^Then there's the work nobody has time for\. You told me: "Who owes me and who's stopped ordering, in a spreadsheet\." Hubris turns that into a list, ready your first morning, from your own invoices\./);
  assert.match(sayFor(at("built"), FULL), /What gets built is up to you\.$/);
  assert.equal(sayFor(at("built"), {}), fill(SCRIPT.built.missing, scriptVars({})));
  for (const a of [FULL, {}]) assert.doesNotMatch(sayFor(at("built"), a), /built (it )?(live|now|on this call)|while we talk/i, "nothing is built on the call");
  // their worry about AI, said back on the trust screen; and never that every note waits for a yes (lib/agent.js stop window)
  assert.match(sayFor(at("trust"), SAID), /^You told me: "It makes things up\." Good\. You should ask\./);
  assert.match(sayFor(at("trust"), {}), /^Let me say what most owners are thinking\./);
  for (const k of ["trust", "checks", "built"]) assert.doesNotMatch(sayFor(at(k), SAID, SAMPLE_F, WHO), /until you (say|tap) yes|without your yes/, `${k}: the stop window is real`);
  // the risk reversal as the founder said it, as the reason to start now (Hagen, 2026-12-18: "Our terms are the incentive"),
  // with how a month is counted, for the owner burned before
  assert.equal(sayFor(at("guarantee")), "And here's why this is an easy yes. Your first $1,000 starts it. After that, you only pay in a month we've brought you $1,000 in sales or savings. You don't have to take our word for it: it's counted on your own invoices, bills and bank statement. We keep working for you no matter what, and a month that falls short, you don't pay for. No contract. Cancel online any time, and take everything with you.");
  assert.match(sayFor(at("setup")), /Your first \$1,000 today starts it, and after that you only pay in a month we've brought you \$1,000 in sales or savings\./);
  for (let i = 0; i < BEATS.length; i++) {
    for (const [a, f] of [[SAID, SAMPLE_F], [FULL, OWN_F], [{}, null]]) {
      const line = sayFor(i, a, f, WHO);
      assert.ok(line, `${BEATS[i].shows}: a line to say`);
      assert.doesNotMatch(line, /\{\w+\}|undefined|null|NaN/, `${BEATS[i].shows}: every brace filled`);
      assert.doesNotMatch(line, /pay nothing|\$0\b|nothing is charged until|your business(?! use)/i, `${BEATS[i].shows}: nothing untrue`);
      assert.doesNotMatch(line, /a year|times what|estimate/i, `${BEATS[i].shows}: no figure added up or multiplied`);
      assert.doesNotMatch(line, /money back|back in full|refund|comes back to you/i, `${BEATS[i].shows}: no money back`);
    }
  }
  // discovery's next line is the first question not yet answered
  assert.equal(sayFor(at("listen"), {}), DISCOVERY[0].q);
  assert.equal(sayFor(at("listen"), { tool: "QuickBooks", toolMonthly: "90", gaps: "Texts" }), "Where does it make you work its way instead of yours?");
  const all = Object.fromEntries(DISCOVERY.map((d) => [d.key, "x"]));
  assert.equal(sayFor(at("listen"), all), SCRIPT.listenDone);
  for (const k of Object.keys(SCRIPT)) assert.ok(k === "listenDone" || at(k) >= 0, `${k}: a line for a screen the demo has`);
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
  assert.deepEqual(heardFor(at("guarantee")).map(([t]) => t).slice(0, 3), ["Do I get the first one back?", "What's the catch?", "Is there a contract?"]);
  assert.equal(heardFor(at("guarantee")).length, 5, "and the two an owner burned before asks, about how a month is counted");
  assert.match(heardFor(at("guarantee"))[0][1], /^No\. The first payment is what starts it, and it's kept\. After that, a month that doesn't bring you \$1,000 in sales or savings is never charged/);
  assert.match(heardFor(at("guarantee"))[1][1], /within 75 days of its start/);
  assert.deepEqual(heardFor(at("checks")).map(([t]) => t), ["We raise prices when our suppliers do.", "We're doing fine.", "We know all our customers.", "Those orders would have come anyway.", "Business is slow. We're cutting back."]);
  const strip = presenterStrip(at("trust"), ctx());
  assert.match(strip, /<p class="ow-tag">IF THEY SAY<\/p><div class="dm-heard"><details><summary>\u201cAI makes stuff up\.\u201d<\/summary><p>You&#39;re right not to trust it blind\./);
  assert.ok(!presenterStrip(at("open"), ctx()).includes("IF THEY SAY") === !heardFor(at("open")).length, "nothing where the script has none");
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

// The look (BRAND.md v9; the founder, 2026-12-18, of an enterprise workspace: "that is exactly what we need to be having
// for ours ... It looks like it wasn't made by AI"): a dark bar along the top with the workspace named for their business,
// a tab for each thing opened so far, the screen's number between Back and Next; under it a light page of white cards on
// hairlines. Built from the house sheet's tokens alone.
test("the workspace frame: their business in the bar, a tab for each thing opened, Back and Next a finger can press", () => {
  const tabs = (h) => [...h.match(/<ol class="wk-tabs"[\s\S]*?<\/ol>/)[0].matchAll(/<li class="wk-tab( is-here)?"(?: aria-current="page")?><span class="wk-ic(?: is-\w+)?" aria-hidden="true"><\/span><span>([^<]+)<\/span><\/li>/g)].map((m) => `${m[2]}${m[1] ? "*" : ""}`);
  const all = ["Fresho", "Your business", "Checks", "Slow to pay", "How it works*"];
  const want = { open: [], listen: [], takeover: ["Fresho*"], map: ["Fresho", "Your business*"], checks: ["Fresho", "Your business", "Checks*"], built: ["Fresho", "Your business", "Checks", "Slow to pay*"],
    fde: all, trust: all, price: all, guarantee: all, setup: all };
  for (const [i, b] of BEATS.entries()) {
    const h = stage(i, ctx({ answers: FULL }));
    assert.match(h, new RegExp(`^<div class="is-viewing is-demo dm-stage wk" data-shows="${b.shows}" data-step="[a-z]+" data-pos="${i}"><header class="wk-bar"><p class="wk-bar-ws(?: is-here)?" data-said="who-bar"><b>Trinity Produce Co\\.</b><span>Workspace</span></p>`), `${b.shows}: the workspace, in their name`);
    assert.deepEqual(tabs(h), want[b.shows], `${b.shows}: the tabs opened so far, the one on screen marked`);
    assert.ok(h.includes(`<span><b>${String(i + 1).padStart(2, "0")}</b> / ${BEATS.length}</span>`), `${b.shows}: the screen's number`);
    assert.ok(h.includes(`<button type="button" class="wk-step" data-step-by="-1" aria-label="Back"${i === 0 ? " disabled" : ""}></button>`), `${b.shows}: Back`);
    assert.ok(h.includes(`<button type="button" class="wk-step" data-step-by="1" aria-label="Next"${i === BEATS.length - 1 ? " disabled" : ""}></button>`), `${b.shows}: Next`);
    assert.equal((h.match(/<main class="wk-main">/g) || []).length, 1);
    assert.equal((h.match(/<h1\b/g) || []).length, 1, `${b.shows}: one headline`);
  }
  // nothing typed yet: the tabs still have names
  assert.deepEqual(tabs(stage(at("built"), ctx({ answers: {} }))), ["What you run on", "Your business", "Checks", "Built your way*"]);
  assert.match(read("assets/demo-app.js"), /const next = role\(\) !== "presenter" && e\.target\.closest\?\.\("\.dm-stage \[data-step-by\]"\);\n  if \(next\) \{ hint\(false\); stepBy\(Number\(next\.dataset\.stepBy\)\); return; \}/, "the shared window's Back and Next move it as the arrow keys do");
  // one design system: the demo's sheet writes no colour of its own, and its reset never outranks a rule of its own
  const css = read("assets/demo.css");
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i, "the demo's colours are the house sheet's tokens");
  assert.match(css, /\.wk :where\(p, ul, ol, dl, dd, h1, h2, blockquote, table\) \{ margin: 0; padding: 0; \}/);
  assert.match(css, /\.wk-step \{[^}]*min-width: 44px;[^}]*\}|\.wk-step \{[^}]*width: 44px;[^}]*\}/, "a tap target a finger can hit");
  assert.match(css, /@media \(hover: none\), \(max-width: 760px\) \{ \.dm-hint \{ display: none; \} \}/, "no keyboard hint where there is no keyboard");
  assert.match(read("demo.html"), /<body class="site dm-body">/, "the light page of the house sheet");
  // the workspace's own palette (the founder, 2026-12-18: "use all the same colors"): a token in the house sheet for each
  // colour a kind of thing takes, and the demo's sheet only names them
  const house = read("assets/hubricon.css");
  for (const hue of ["navy", "indigo", "cerulean", "teal", "gold", "orange", "violet", "rose", "red", "green", "lime"]) {
    assert.match(house, new RegExp(`--ws-${hue}: #[0-9a-f]{6};`), `${hue}: a token`);
    assert.match(css, new RegExp(`\\.wk-ic\\.is-${hue} \\{ --hue: var\\(--ws-${hue}\\); \\}`), `${hue}: the demo names it`);
  }
  assert.match(css, /\.wk-bar \{[^}]*background: var\(--ws-bar\);/, "the slate bar");
});

test("each screen puts its one thing on the shared window, in their words and their name", () => {
  const html = Object.fromEntries(BEATS.map((b, i) => [b.shows, stage(i, ctx())]));
  const full = Object.fromEntries(BEATS.map((b, i) => [b.shows, stage(i, ctx({ answers: FULL }))]));
  const rows = (h, cls = "wk-rows") => [...h.matchAll(new RegExp(`<ol class="${cls}">([\\s\\S]*?)</ol>`, "g"))].map((m) => [...m[1].matchAll(/<p><b>([^<]+)<\/b>/g)].map((x) => x[1]));
  const esc = (s) => s.replace(/'/g, "&#39;");

  // 1. Frame: their workspace, empty, and how the call goes
  const empty = stage(0, ctx({ answers: {} }));
  assert.match(empty, /<h1 class="wk-hero-n" id="wk-home-h" data-said="who-hero"><span class="wk-hero-m" aria-hidden="true">T<\/span>Trinity Produce Co\.<\/h1><p class="wk-ask" aria-hidden="true"><span>Ask in your own words<\/span><\/p><p class="wk-hero-s">Nothing is built yet\. It gets built around you, from your files and your words\.<\/p>/);
  assert.deepEqual([...empty.matchAll(/<li><span class="wk-n">\d<\/span>([^<]+)<\/li>/g)].map((m) => m[1]), ["What you run on today", "Where money slips through", "Why you can trust it, and check it", "The price, and your yes or no"]);
  assert.deepEqual([...empty.matchAll(/<p class="wk-lbl"><span>([^<]+)<\/span>/g)].map((m) => m[1]), ["What it ties into", "Your gaps, in your words", "What Hubris checks"]);
  assert.match(empty, /<span data-said="heard-n">0 heard<\/span>/);
  assert.ok(!empty.includes("dm-board"), "typing redraws nothing on the cover");
  // 2. Discovery: the same workspace, filling as they talk. What they run on, kept; each gap in their own words
  assert.match(html.listen, /<section class="wk-home dm-board" aria-labelledby="wk-home-h">/);
  assert.ok(!html.listen.includes("wk-plan"), "the plan is the cover's");
  assert.match(html.listen, /<li class="wk-row" data-said="tool"><span class="wk-ic is-navy" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t">Fresho<\/p><p class="wk-row-s"><span class="ow-money">\$499<\/span> a month\. You keep it\.<\/p><\/div><span class="wk-tag is-ink">You keep it<\/span><\/li>/);
  assert.match(html.listen, /<li class="wk-row" data-said="accounts"><span class="wk-ic is-teal" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t">60 active accounts<\/p><p class="wk-row-s">A good account is worth <span class="ow-money">\$24,000<\/span> a year to you\.<\/p><\/div><span class="wk-tag is-blue">Heard<\/span><\/li>/);
  assert.equal((html.listen.match(/<span class="wk-tag is-line">Fills from your file<\/span>/g) || []).length, 4, "their records: customers, invoices, items, supplier bills");
  assert.match(html.listen, /<li class="wk-row is-said" data-said="prices"><span class="wk-ic is-violet" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t">\u201cTwo years ago, maybe\u201d<\/p><p class="wk-row-s">When your prices last moved<\/p><\/div><span class="wk-tag is-blue">Heard<\/span><\/li>/);
  assert.match(html.listen, /<li class="wk-row is-next" data-said="gaps"><span class="wk-ic is-ghost" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t"><span class="wk-q">What do you still do by hand, or in a spreadsheet, because it can&#39;t\?<\/span><\/p><p class="wk-row-s">What you still do by hand<\/p><\/div><span class="wk-tag is-line">Asking<\/span><\/li>/, "the next question, where its answer will go");
  assert.match(html.listen, /<li class="wk-row is-later" data-said="quiet"><span class="wk-ic is-ghost" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t">When you&#39;d notice a quiet account<\/p><\/div><\/li>/);
  assert.match(html.listen, /<p class="wk-lbl"><span>What worries you about AI<\/span><\/p><ul class="wk-card"><li class="wk-row is-said" data-said="ai">[\s\S]*?\u201cIt makes things up\u201d<\/p><p class="wk-row-s">Answered on this call, before the price\.<\/p>/);
  for (const k of ["toolMonthly", "worth"]) assert.ok(!html.listen.includes(`data-said="${k}"`), `${k} is said on its subject's row`);
  assert.match(full.listen, /<span data-said="heard-n">6 heard<\/span>/);
  assert.ok(!/is-next|is-later|wk-q/.test(full.listen), "everything answered: every row said, none marked next");
  // what the presenter types reaches the shared window a row at a time
  const app = read("assets/demo-app.js");
  assert.match(app, /\.dm-board/, "the board is patched in place while it is on screen");
  for (const k of [...html.listen.matchAll(/data-said="([\w-]+)"/g)].map((m) => m[1])) assert.ok(/^(who-bar|who-hero|heard-n|tool|accounts|ai)$/.test(k) || DISCOVERY.some((d) => d.key === k), `${k}: a place an answer goes`);

  // 3. Keep what you have: their tool by name, kept; what it leaves undone, and what we add, never that it's bad
  assert.match(html.takeover, /<p class="wk-crumbs"><span>Trinity Produce Co\.<\/span><i aria-hidden="true">\/<\/i><span>What you run on<\/span><i aria-hidden="true">\/<\/i><b>Fresho<\/b><\/p>/);
  assert.match(html.takeover, /<h1 class="wk-h" id="wk-keep-h">Keep Fresho\. We take on what it leaves you doing by hand\.<\/h1><p class="wk-oh-s"><span class="ow-money">\$499<\/span> a month today\. That doesn't change\.<\/p><\/div><span class="wk-tag is-ink">You keep it<\/span>/);
  assert.match(html.takeover, /<table class="wk-table is-keep"><thead><tr><th scope="col">Fresho<\/th><th scope="col">What Hubricon adds<\/th><\/tr><\/thead>/);
  assert.deepEqual([...html.takeover.matchAll(/<tr><td>([^<]+)<\/td><td><span class="wk-ic is-green" aria-hidden="true"><\/span><span>/g)].map((m) => m[1]), KEEP.map(([t]) => t));
  assert.match(html.takeover, /<td>Anything new means a bigger plan, or a consultant\.<\/td><td><span class="wk-ic is-green" aria-hidden="true"><\/span><span>Say it in your own words, and it&#39;s built for you\. No add-ons\.<\/span><\/td>/);
  assert.match(stage(at("takeover"), ctx({ answers: {} })), /Keep what you run on\. We take on what it leaves you doing by hand\./, "nothing typed yet: no empty name");
  assert.doesNotMatch(html.takeover, /bad|broken|outdated|template/i, "never that their software is bad");
  assert.ok(!html.takeover.includes("What you told us"), "nothing said yet: no empty box");
  assert.match(full.takeover, /<p class="wk-lbl"><span>What you told us<\/span><\/p><ul class="wk-card"><li class="wk-row"><span class="wk-ic is-violet" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t">\u201cWho owes me and who&#39;s stopped ordering, in a spreadsheet\u201d<\/p><p class="wk-row-s">What you still do by hand<\/p>/);
  assert.match(html.takeover, /<p class="wk-foot"><b>Nothing to switch off\.<\/b> Nothing to retype\. We read the exports you already have\.<\/p>/);

  // 4. Where money slips: the three problems research found, each a check with what it reads, catches and does. Their own
  // words under each; never a ready-made app
  assert.match(html.checks, /<h1 class="wk-h" id="wk-checks-h">Where money slips, and what Hubris checks for\.<\/h1>/);
  assert.deepEqual([...html.checks.matchAll(/<th scope="col">(?:<span class="wk-vh">)?([^<]+)/g)].map((m) => m[1]), ["Check", "It reads", "It catches", "What you get", "State"]);
  assert.deepEqual([...html.checks.matchAll(/<th scope="row"><div class="wk-th"><span class="wk-ic is-(?:red|gold|orange)" aria-hidden="true"><\/span><span><b>([^<]+)<\/b>/g)].map((m) => m[1]), CHECKS.map((c) => c.t));
  assert.deepEqual(CHECKS.map((c) => c.t), ["Prices behind your costs", "Customers going quiet", "Late invoices"]);
  assert.match(html.checks, /<b>Prices behind your costs<\/b><span class="wk-table-s">You said: \u201cTwo years ago, maybe\u201d<\/span>/);
  assert.match(full.checks, /<b>Customers going quiet<\/b><span class="wk-table-s">You said: \u201cWhen the driver tells me\u201d<\/span>[\s\S]*<b>Late invoices<\/b><span class="wk-table-s">You said: \u201cMe, when I get to it\u201d<\/span>/);
  assert.equal((html.checks.match(/<td class="is-state"><span class="wk-tag is-line">Runs on your file<\/span><\/td>/g) || []).length, 3, "a check runs on their file: none is said to be running, or to have found anything");
  assert.deepEqual(rows(html.checks)[0], CATCH.map(([t]) => t));
  assert.match(html.checks, /<b>You decide what to do\.<\/b> Call them, change the price, or leave it\. Hubris doesn&#39;t write to your customers on its own\./);
  assert.doesNotMatch(html.checks, /\$|a year|times what/, "no figure on it without their file");

  // 5. Built their way: the list their own words become, by the same word rules that propose it on their file the first
  // morning; ready then, never built on the call; and a list sends nothing
  assert.match(full.built, /<aside class="wk-side"><p class="wk-lbl"><span>Your words<\/span><span>3 heard<\/span><\/p>/);
  assert.match(full.built, /<li class="wk-side-i is-here" aria-current="true"><span class="wk-ic is-rose" aria-hidden="true"><\/span><div><p class="wk-side-t">\u201cWho owes me and who&#39;s stopped ordering, in a spreadsheet\u201d<\/p><p class="wk-side-s">Becomes: Slow to pay<\/p><\/div><\/li>/);
  assert.match(full.built, /<p class="wk-side-s">Becomes: Prices behind cost<\/p>/);
  assert.match(full.built, /<h1 class="wk-h" id="wk-built-h">Slow to pay<\/h1><p class="wk-oh-s">A list, from what you said\. It's yours to keep, change or take out\.<\/p><\/div><span class="wk-tag is-blue">Ready your first morning<\/span>/);
  assert.deepEqual([...full.built.matchAll(/<div><dt>([^<]+)<\/dt><dd>([\s\S]*?)<\/dd><\/div>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, "")]), [
    ["You said", "\u201cWho owes me and who&#39;s stopped ordering, in a spreadsheet\u201d"],
    ["It becomes", "Slow to pay. Who&#39;s paying slower than they usually do?"],
    ["It reads", "Each account against its own usual days to pay, from your invoices."],
    ["It shows", "On your screen every Friday."],
    ["It sends", "Nothing. A list sends nothing and charges nothing."]]);
  assert.deepEqual([...full.built.matchAll(/<li(?: class="is-done")?><span class="wk-n">\d?<\/span><p><b>([^<]+)<\/b>/g)].map((m) => m[1]), BUILD_STEPS.map(([t]) => t));
  assert.match(full.built, /<p class="wk-acts" aria-hidden="true"><span class="wk-btn is-go">Keep<\/span><span class="wk-btn">Take it out<\/span><span class="wk-acts-k">Keeping it sends nothing\.<\/span><\/p>/);
  // nothing said yet: the page says what it will be, with no list invented for them
  assert.match(html.built, /<h1 class="wk-h" id="wk-built-h">Built your way<\/h1><p class="wk-oh-s">Whatever you do by hand today, Hubris turns into a list, from your own invoices\.<\/p>/);
  assert.match(html.built, /<span>Your words<\/span><span>0 heard<\/span>/);
  assert.equal((html.built.match(/<p class="wk-side-s">Not asked yet<\/p>/g) || []).length, 3);
  for (const h of [html.built, full.built]) assert.doesNotMatch(h, /built (live|now|on this call)|\$/i, "ready the first morning, and no figure");
  assert.match(read("lib/own_propose.js"), /Ready on day one/, "the promise is the one lib/own_propose.js keeps");

  // 6. How an engineer works: in plain words, and that ours is AI
  assert.match(html.fde, /<nav class="wk-side wk-doc-nav" aria-label="Documentation"><p class="wk-lbl"><span>How it works<\/span><\/p><ul><li class="wk-doc-i is-here" aria-current="page">How an engineer works<\/li><li class="wk-doc-i">Inside your rules<\/li><\/ul><p class="wk-lbl"><span>The offer<\/span><\/p><ul><li class="wk-doc-i">The price<\/li><li class="wk-doc-i">When you pay<\/li><li class="wk-doc-i">Getting started<\/li><\/ul><\/nav>/);
  assert.match(html.fde, /<h1 class="wk-doc-h" id="wk-doc-h">How a forward-deployed engineer works<\/h1><p class="wk-doc-lede">The biggest companies get an engineer sent in, to work inside the business and build what it needs\. Now you can have one\.<\/p>/);
  assert.match(html.fde, /One program, for thousands of customers\.[\s\S]*One customer: you\./);
  assert.deepEqual(rows(html.fde)[0], FDE_STEPS.map(([t]) => esc(t)));
  assert.deepEqual(FDE_STEPS.map(([t]) => t), ["Reads your invoices.", "Finds what's slipping.", "Puts it on a list for you."]);
  assert.match(html.fde, /<p class="wk-callout"><b>Ours is AI, so a business your size can have one\.<\/b> It&#39;s called Hubris\.<\/p>/);

  // 7. Why they can trust it: their worry said back, the survey with its source, four rules each true today
  assert.match(html.trust, /<h1 class="wk-doc-h" id="wk-doc-h">How Hubris works inside your rules<\/h1><p class="wk-doc-lede">78% of owners don&#39;t trust AI to work on its own\. <b>Neither do we\.<\/b><\/p><p class="wk-doc-src">Bluevine small business survey, April 2026<\/p>/);
  assert.equal(TRUST_SOURCE, "Bluevine small business survey, April 2026");
  assert.match(html.trust, /<div class="wk-told"><p class="wk-lbl"><span>What you told us<\/span><\/p><p>\u201cIt makes things up\u201d<\/p><\/div>/);
  assert.deepEqual(rows(html.trust)[0], TRUST.map(([t]) => esc(t)));
  assert.match(html.trust, /Never sold, and no other business ever sees it\./);
  for (const line of ["Never sold.", "Never shown to another client."]) assert.ok(read("your-data.html").includes(line), `${line}: as your-data.html says`);
  assert.ok(!stage(at("trust"), ctx({ answers: {} })).includes("wk-told"), "no worry said: no empty box");
  assert.doesNotMatch(html.trust, /until you (say|tap) yes|without your yes/, "the stop window is real");

  // 8. The price: everything it covers, each with what it does, for one figure
  assert.deepEqual(rows(html.price)[0], BUILT.map((r) => `${r.title}.`));
  assert.match(html.price, /<p class="wk-fee-v"><span class="ow-money">\$1,000<\/span><span>a month, for all four<\/span><\/p><p class="wk-fee-back">Your first <span class="ow-money">\$1,000<\/span> starts it\. After that, you only pay in a month we&#39;ve brought you <span class="ow-money">\$1,000<\/span> in sales or savings\. Cancel online\.<\/p>/);
  // what they said a good account is worth, by the month ($24,000 over twelve), against the fee; no tool's price under it
  assert.match(html.price, /<dl class="wk-kv is-nums"><div><dt>You said one good account pays you<\/dt><dd><span class="ow-money">\$2,000<\/span> a month<\/dd><\/div><div><dt>Hubricon costs<\/dt><dd><span class="ow-money">\$1,000<\/span> a month<\/dd><\/div><\/dl><p class="wk-fee-net">One good account covers Hubricon, with about <span class="ow-money">\$1,000<\/span> a month over\.<\/p>/);
  // the line under the headline sets their figure against the price only when theirs is the larger
  assert.match(html.price, /<h1 class="wk-doc-h" id="wk-doc-h">The price<\/h1><p class="wk-doc-lede">All four, for less than one good account pays you\.<\/p>/);
  assert.match(stage(at("price"), ctx({ answers: { ...SAID, worth: "6000" } })), /<p class="wk-doc-lede">Everything Hubris does, for one price\.<\/p>/);
  assert.match(stage(at("price"), ctx({ answers: {} })), /<p class="wk-doc-lede">Everything Hubris does, for one price\.<\/p>/);
  assert.ok(!stage(at("price"), ctx({ answers: {} })).includes("is-nums"), "nothing said: nothing set against the price");
  assert.doesNotMatch(html.price.split('<article class="wk-doc">')[1], /Fresho|\$499|a year|times|estimate/i, "no figure but theirs, and no tool's price to anchor it");

  // 9. When you pay (the founder, 2026-12-12: "they don't pay that month unless we do it. We keep working for them no matter
  // what ... We don't give them money back"): the promise, then each month's two ends at the same weight
  assert.match(html.guarantee, /<h1 class="wk-doc-h" id="wk-doc-h">When you pay<\/h1><p class="wk-doc-lede">The terms are why it&#39;s an easy yes\.<\/p><p class="wk-callout is-promise">Your first <span class="ow-money">\$1,000<\/span> starts it\. After that, you only pay in a month we&#39;ve brought you <span class="ow-money">\$1,000<\/span> in sales or savings\.<\/p>/);
  assert.deepEqual([...html.guarantee.matchAll(/<tr><th scope="row">([\s\S]*?)<\/th><td><b>([\s\S]*?)<\/b><\/td>/g)].map((m) => [m[1].replace(/<[^>]+>/g, ""), m[2].replace(/<[^>]+>/g, "")]),
    [["Today", "$1,000 starts it"], ["Every month after", "We keep working for you, no matter what"], ["That month brought you $1,000 in sales or savings", "You pay $1,000 for it"], ["It didn&#39;t", "You don&#39;t pay for it, ever"]]);
  assert.match(html.guarantee, /Your lists, and whatever you ask for\. What they bring you is counted on your own invoices, bills and bank statement\./);
  assert.match(html.guarantee, /Decided by day 75 at the latest\. We keep working, and your card isn&#39;t charged again until a month brings you <span class="ow-money">\$1,000<\/span> in sales or savings\./);
  assert.match(html.guarantee, /<p class="wk-doc-p"><b>We keep working for you no matter what\.<\/b> No contract: cancel online any time, and take everything with you\.<\/p>/);
  assert.doesNotMatch(html.guarantee, /moves|sealed|graded|landed|back in full|money back|refund/i, "plain words for the terms, and no money back");
  assert.equal(at("waiting"), -1, "no cost-of-waiting screen");

  // 10. The close: their business in the welcome, their own figure over the button, the charge line, and the two parts of
  // setup with what each is for
  assert.match(html.setup, /<h1 class="wk-doc-h" id="wk-doc-h">Welcome, Trinity Produce Co\.<\/h1><p class="wk-doc-lede">You keep everything you run on today\. Nothing to switch off\.<\/p>/);
  assert.match(html.setup, /<p class="wk-pay-worth">One good account is worth <span class="ow-money">\$24,000<\/span> a year to you\.<\/p><p class="wk-pay-k">On the link I just sent you:<\/p><p aria-hidden="true"><span class="wk-btn is-go is-big">Pay \$1,000 and start<\/span><\/p><ul class="wk-terms"><li><b>Today:<\/b> <span class="ow-money">\$1,000<\/span>\. It starts it, and pays for your first month\.<\/li><li><b>Every month after:<\/b> <span class="ow-money">\$1,000<\/span>, only for a month that's brought you <span class="ow-money">\$1,000<\/span> in sales or savings\. We keep working either way\.<\/li><li><b>Cancel online,<\/b> any time\.<\/li><\/ul>/);
  assert.match(html.setup, /<h2 class="wk-doc-h2">What happens after you press<\/h2><p class="wk-doc-p">Only your invoices are needed\. We do it together, on this call\.<\/p>/);
  assert.deepEqual(rows(html.setup)[0], ["Your invoices, on this call.", "Your first morning."]);
  assert.match(html.setup, /<b>Your first morning\.<\/b> The customers going quiet, the prices behind your costs and the late invoices, each on a list, ready to keep\./);
  assert.match(html.setup, /<p class="wk-callout">What Hubris finds comes to you as a list\. You decide what&#39;s done\.<\/p>/);
  assert.match(stage(at("setup"), ctx({ who: { business: "Acme Foods" } })), /id="wk-doc-h">Welcome, Acme Foods\.<\/h1>/, "one full stop, whatever the name ends with");
});

// What an owner's own words become is read by the word rules that propose the lists on their file (lib/own_intents.js,
// which lib/own_propose.js reads too), so the demo never shows a list the first morning would not.
test("their words become a list by the rules that propose it on their own file", () => {
  assert.equal(PROPOSED_FROM, INTENTS, "one set of rules: the demo's and the first morning's");
  assert.deepEqual(HEARD_KEYS, ["bend", "gaps", "wish"]);
  assert.doesNotMatch(read("lib/own_intents.js"), /^import /m, "nothing else comes to the browser with it");
  assert.deepEqual(intentsIn("Who owes me and who's stopped ordering, in a spreadsheet").map((x) => x.intent.key), ["pay", "reorder"], "in the order the words come");
  assert.deepEqual(intentsIn("I like fishing"), []);
  const lists = heardLists(FULL);
  assert.deepEqual(lists.map((l) => [l.key, l.list?.name ?? null]), [["gaps", "Slow to pay"], ["bend", "Prices behind cost"], ["wish", null]]);
  assert.deepEqual(lists[0].list, { name: "Slow to pay", asked: "Who's paying slower than they usually do?", why: "Each account against its own usual days to pay, from your invoices.", when: "every Friday" });
  // one list a subject: the second answer to ask for the same thing gets the next thing it asks for, or none
  assert.deepEqual(heardLists({ gaps: "Who owes me", bend: "Chasing payments", wish: "Who owes me, and prices" }).map((l) => l.list?.name ?? null), ["Slow to pay", null, "Prices behind cost"]);
  assert.deepEqual(heardLists({}).map((l) => [l.words, l.list]), [["", null], ["", null], ["", null]]);
});

test("the presenter: the steps with the current one marked, the minutes, the line, who it's for, the discovery fields", () => {
  const strip = presenterStrip(at("built"), ctx({ left: "6 min left", askWho: true }));
  assert.equal((strip.match(/<li class="dm-step/g) || []).length, STEPS.length);
  assert.match(strip, /<li class="dm-step is-here" aria-current="step"><span class="mono-n">5<\/span>Where the money slips <span class="dm-beat">2 of 2<\/span><\/li>/);
  assert.equal((strip.match(/dm-step is-done/g) || []).length, 4);
  assert.match(strip, /<p class="dm-left" data-left>6 min left<\/p>/);
  assert.match(strip, /<p class="dm-say" data-say>Then there&#39;s the work nobody has time for\./);
  assert.match(presenterStrip(at("checks"), ctx()), /<p class="ow-tag">IF THEY SAY<\/p><div class="dm-heard"><details><summary>\u201cWe raise prices when our suppliers do\.\u201d<\/summary>/);
  for (const d of DISCOVERY) assert.ok(strip.includes(`name="${d.key}"`), `the ${d.label} field`);
  for (const p of PROSPECT) assert.ok(strip.includes(`name="${p.key}"`) && strip.includes("data-who"), `the ${p.label} field`);
  assert.match(strip, /name="business" value="Trinity Produce Co\."/, "who it's for stays typed");
  assert.match(strip, /name="tool" value="Fresho"/, "what was typed stays typed");
  assert.match(strip, /No file from them: the checks and their list say they fill from their file\. No sample company is on screen\./);
  assert.match(presenterStrip(0, ctx({ figures: OWN_F })), /Their own file: the accounts on screen are theirs\./);
  assert.match(strip, /On a tablet, tap the arrows in its top bar\./);
  assert.ok(!strip.includes("POINT TO"), "nothing to point at: the screen says its own parts");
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
  assert.doesNotMatch(app, /data-rosette|is-live/, "nothing on the shared window is drawn as running");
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

// The hindsight test beside the screens (lib/hindsight.js; docs/build/FDE.md, "The hindsight test"): the sample's file cut
// back 90 days, who the rules named then, and what each did after. Hagen puts it up from the presenter when a prospect asks
// how Hubris knows; the next arrow key takes it off. It is the one place the sample shows, and it says so twice.
test("hindsight beside the screens: the sample cut back 90 days, labelled as the sample's, no dollar, the screens untouched", () => {
  assert.equal(BEATS.length, 11, "no screen added");
  const h = noIcons(hindsightStage(at("checks"), ctx()));
  assert.match(h, /^<div class="is-viewing is-demo dm-stage wk" data-shows="hindsight" data-step="offer" data-pos="4"><header class="wk-bar">/, "in the workspace of the screen it was opened from");
  assert.ok(h.includes(`<span><b>05</b> / ${BEATS.length}</span>`), "the screen's own number, not a new one");
  assert.match(h, /<li class="wk-tab is-here" aria-current="page"><span class="wk-ic is-navy" aria-hidden="true"><\/span><span>Hindsight<\/span><\/li><\/ol>/, "a tab of its own, marked");
  assert.match(h, /<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA · Plano<\/p>/);
  assert.ok(h.includes(`<p class="wk-lbl"><span>${HINDSIGHT_TAG}</span></p>`));
  assert.equal(HINDSIGHT_TAG, "HINDSIGHT ON THE SAMPLE FILE · AN INVENTED EXAMPLE");
  assert.match(h, /<span class="wk-tag is-line">Sample file<\/span>/);
  assert.match(h, /<p class="wk-oh-s">Of the 2 accounts the rules named on Sep 1, 2026 \(1 slipping, 1 lapsed\), 1 \(50%\) had not ordered again by Nov 30, 2026; of the 34 steady accounts, every one ordered again\.<\/p>/);
  assert.match(h, /<tr class="is-stopped"><th scope="row">Blue Door Catering<\/th><td>Named lapsed on Sep 1: 84 days quiet, on a usual 14\.<\/td><td><span class="money">No order by Nov 30\.<\/span><\/td><\/tr>/);
  assert.match(h, /<tr class="is-back"><th scope="row">Marigold Café<\/th><td>Named slipping, late on its rhythm, on Sep 1: 29 days quiet, on a usual 10\.<\/td><td>Ordered again 41 days later: 5 orders by Nov 30\.<\/td><\/tr>/);
  assert.ok(h.includes(`<p class="wk-doc-p">${HINDSIGHT_SAYS}</p>`));
  const words = h.replace(/<[^>]+>/g, " ");
  assert.doesNotMatch(words, /\$/, "no dollar on it");
  assert.ok(!/Henderson Supply|MADE-UP|undefined|NaN/.test(h), "never the sample's name, a file name, or a hole");
  for (const rx of [ABSENCE, CLAIM, OTHERS]) assert.doesNotMatch(words, rx);
  // every trade's sample carries its own, worked out from its own file (scripts/demo-view.mjs)
  for (const [trade, { file }] of Object.entries(TRADES)) {
    const v = JSON.parse(read(file.slice(1)));
    assert.ok(v.demo.hindsight.summary.startsWith("Of the ") && v.demo.hindsight.days_after === 90, `${trade}: its hindsight`);
  }
  // the presenter puts it up and takes it off; an arrow key takes it off too
  assert.match(presenterStrip(at("checks"), ctx()), /<div class="dm-form dm-aside"><p class="ow-tag">IF THEY ASK HOW HUBRIS KNOWS<\/p><button type="button" data-aside="hindsight">Show hindsight on the sample file<\/button>/);
  assert.match(presenterStrip(at("checks"), ctx({ aside: "hindsight" })), /<button type="button" data-aside="">Back to the (slide|screen)<\/button>/);
  const app = read("assets/demo-app.js");
  assert.match(app, /\$\("#app"\)\.innerHTML = hindsightStage\(talk\.pos, c\);/);
  assert.ok(app.includes('if (talk.aside === "hindsight" && v.demo?.hindsight) {'));
  assert.ok(app.includes("if (talk.aside) { talk.aside = null; return share(); }"), "an arrow key takes it off, back to the screen");
  assert.ok(app.includes("if (aside) { talk.aside = aside.dataset.aside || null; share(); return; }"));
  // the page takes the words from a module with nothing else in it: the rules and the data model stay off the browser
  assert.match(read("lib/demo_page.js"), /import \{ SAYS as HINDSIGHT_SAYS, daySaid \} from "\.\/hindsight_words\.js";/);
  assert.doesNotMatch(read("lib/hindsight_words.js"), /^import /m);
});

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]);
// the black box opened (the founder, 2026-12-20): their business as Hubris maps it, from their own file or waiting for it
test("their business, mapped: the kinds and links the ontology has, counts only from their own file, what gets built on it, and why each business makes it better", async () => {
  const { THINGS, LINKS } = await import("./ontology.js");
  const { MAP_NODES, MAP_LINKS, MAP_BUILT, MAP_BETTER } = await import("./demo_page.js");
  for (const n of MAP_NODES) assert.equal(n.name, n.kind === "order_line" ? "Invoice lines" : THINGS[n.kind].plural, `${n.kind}: named as the ontology names it`);
  for (const [l, a, b] of MAP_LINKS) assert.ok(LINKS[l] && LINKS[l].from === a && LINKS[l].to === b, `${l}: a link of the ontology, ${a} to ${b}`);
  const empty = demoStage(at("map"), ctx());
  assert.match(empty, /Your business, mapped\./);
  assert.equal((empty.match(/class="wk-map-n is-live"/g) || []).length, 0, "no file: nothing is drawn as theirs");
  assert.match(empty, /Fills from your file/);
  for (const [t] of MAP_BUILT) assert.ok(empty.includes(esc(t)), t);
  assert.match(empty, /no menu of features/);
  assert.ok(empty.includes(esc(MAP_BETTER)));
  assert.match(MAP_BETTER, /never sold, and no other business ever sees it/, "as the terms say (terms.html, 2026-12-20)");
  const own = { ...OWN_F, map: { customer: 41, item: 120, order: 900, order_line: 3100, price: 300, payment: 0, first: "2026-01-02", last: "2026-11-30" } };
  const mine = demoStage(at("map"), ctx({ figures: own }));
  assert.match(mine, /<text x="72" y="38" class="wk-map-c">41<\/text>/, "their customers, counted");
  assert.equal((mine.match(/class="wk-map-n is-live"/g) || []).length, 5, "what their file holds is drawn as theirs; payments and suppliers wait");
  assert.match(sayFor(at("map"), {}, own, WHO), /Hubris found 41 customers, 120 items and 900 orders/);
  assert.match(sayFor(at("map"), {}, null, WHO), /^This is what's under everything we do\. Once you send your invoices/);
  // a sample's counts never show: only a file of their own
  assert.equal((demoStage(at("map"), ctx({ figures: { ...own, own: false } })).match(/class="wk-map-n is-live"/g) || []).length, 0);
});

test("no price until the close: the fee is never on a screen, a line or an answer before the price screen", () => {
  // Hagen, 2026-12-21: "they never ever drop price until the very end. And that's after building up an insane amount
  // of value on the call."
  const fee = `$${(OFFER.monthly_fee_usd).toLocaleString("en-US")}`;
  for (let i = 0; i < at("price"); i++) {
    for (const answers of [SAID, FULL]) {
      const words = `${stage(i, ctx({ answers }))} ${sayFor(i, answers, SAMPLE_F, WHO)} ${heardFor(i, answers, SAMPLE_F, WHO).flat().join(" ")}`;
      assert.ok(!words.includes(fee), `${BEATS[i].shows}: the fee before the price screen`);
    }
  }
  assert.match(heardFor(at("open")).map(([t, u]) => `${t} ${u}`).join(" "), /What does it cost\? I'll show you exactly at the end/);
});
