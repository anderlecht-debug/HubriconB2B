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
import { talkFor, BEATS, DISCOVERY, GETS, PROSPECT, STEPS, answersOf, figuresFor, fill, heardFor, move, prospectOf, readAnswers, sayFor, scriptVars } from "./demo.js";
import { HEARD, SCRIPT } from "./demo_script.js";
import { BETTER, BUILD_STEPS, BUILD_WAYS, BUILT_ACTS, BUILT_READS, FDE_STEPS, KEEP, MAP_IS, MAP_LINKS, MAP_NODES, OBJECT_ACTS, OBJECT_KIND, OBJECT_LINKS, OBJECT_PROPS, PLAN, TRUST, TRUST_SOURCE, demoStage, heardLists, leftSay, presenterStrip } from "./demo_page.js";
import { HEARD as HEARD_KEYS, INTENTS, intentsIn } from "./own_intents.js";
import { INTENTS as PROPOSED_FROM } from "./own_propose.js";
import { ACTIONS, LINKS, THINGS } from "./ontology.js";
import { TABLES } from "./model.js";
import { personalise } from "./meet.js";
import { memoryCaller } from "./caller_data.js";
import { handleForest } from "./forest_route.js";
import { learningView } from "./forest_rooms.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SAMPLE = JSON.parse(read("assets/demo-henderson.json"));
const OFFER = JSON.parse(read("data/offer.json"));
const WHO = { business: "Trinity Produce Co.", first: "Rosa", city: "Plano" };
const VIEW = personalise(SAMPLE, WHO);
const SAID = { tool: "Fresho", toolMonthly: "499", ai: "It makes things up" };
// everything discovery asks, answered: the three answers a list is read from among them
const FULL = { ...SAID, gaps: "Who owes me and who's stopped ordering, in a spreadsheet.", bend: "Every customer gets the same price list, so I keep special prices in my head",
  wish: "Track my quotes and tell me which ones turned into orders" };
// what a site booking keeps of a visitor's file (lib/book.js keptOf): counts only, never a row and never a dollar finding
const OWN = { accounts: 52, asOf: "2026-12-01",
  map: { customer: 41, item: 120, order: 900, order_line: 3100, price: 300, payment: 0, first: "2026-01-02", last: "2026-11-30" } };
const SIZE = { width: 1120, height: 773, phone: false };
const SAMPLE_F = figuresFor({});
const OWN_F = figuresFor({ ...WHO, figures: OWN });
const ctx = (over = {}) => ({ view: VIEW, answers: SAID, figures: SAMPLE_F, who: WHO, ...SIZE, ...over });
const at = (shows) => BEATS.findIndex((b) => b.shows === shows);
// a screen as read here: the drawn icons out, so what it says is checked word for word
const noIcons = (h) => h.replace(/<svg[\s\S]*?<\/svg>/g, "");
const stage = (...x) => noIcons(demoStage(...x));
// every account the sample names, and the sample's own name
const SAMPLE_NAMES = ["Henderson Supply", "Lone Star Oils", "Garland Road Tex-Mex", "Lone Star Grill"];

test("ten steps: what they have, keep it, then the value in three acts (mapped, built, better), who does it, trust, what they get, the close", () => {
  // Hagen, 2026-12-21: first their business mapped into the ontology; second, they say what they want and see it built on
  // it; third, every client makes Hubris better
  assert.deepEqual(STEPS.map((s) => s.title), ["Frame", "What they have today", "Keep what you have", "Your business, mapped", "Built for what you ask", "Every business makes it better", "What an FDE is", "Why you can trust it", "What you get", "The close"]);
  assert.equal(STEPS.reduce((n, s) => n + (s.minutes ?? 0), 0), 20);
  assert.deepEqual(BEATS.map((b) => b.shows), ["open", "listen", "takeover", "map", "object", "built", "better", "fde", "trust", ...GETS.map(() => "gets"), "setup"]);
  assert.deepEqual(PLAN, ["What you run on today", "Your business, mapped", "Built for what you ask", "How every business makes it better", "What you get, and your yes or no"]);
  for (let i = 0; i < BEATS.length; i++) {
    for (const answers of [SAID, FULL, {}]) {
      const words = `${demoStage(i, ctx({ answers }))} ${sayFor(i, answers, SAMPLE_F, WHO)}`;
      assert.doesNotMatch(words, /ordering page|order page|Repeat last order|takes your orders|\bRecord\b|\brecords\b|sealed|graded|HubSpot|Choco|Cin7|Claude|Palantir|Foundry|Workshop|Ontology/, `${BEATS[i].shows}: no retired phrase, and no one else's product name`);
      assert.doesNotMatch(words, /Texas|Dallas/, `${BEATS[i].shows}: nothing reads as one state's (the team sells nationwide)`);
      assert.doesNotMatch(words, /[—–]|&mdash;|&ndash;/, `${BEATS[i].shows}: no dash a person wouldn't type`);
    }
  }
  assert.equal(move(0, -1), 0, "never before the first screen");
  assert.equal(move(BEATS.length - 1, 1), BEATS.length - 1, "never past the last");
  assert.equal(move(2, 1), 3);
  assert.equal(leftSay(at("listen"), 0, 30_000), "3 min left");
  assert.equal(leftSay(0, 0, 150_000), "2 min over");
  assert.equal(leftSay(at("fde"), 0, 0), "1 min left");
});

// Hagen, 2026-12-21: "Your file shows X amount of like money you're slipping. All that is the old part of the business."
// No screen, line or answer finds money: no dollar range, no list of underpriced items, quiet customers or late invoices.
test("the old offer is gone: no dollar finding, no leak list, on any screen, line or answer", () => {
  for (let i = 0; i < BEATS.length; i++) {
    for (const [answers, figures] of [[SAID, SAMPLE_F], [FULL, OWN_F], [{}, null]]) {
      const h = stage(i, ctx({ answers, figures }));
      const words = `${h.replace(/<[^>]+>/g, " ")} ${sayFor(i, answers, figures, WHO)} ${heardFor(i, answers, figures, WHO).flat().join(" ")}`;
      assert.doesNotMatch(words, /slip|a year|estimate|leak|money you|going quiet|gone quiet|paying late|late invoices?|behind your costs?|last year's prices|every week it waits|worth to you|found \$|Lone Star Grill/i, `${BEATS[i].shows}: no dollar finding or leak list`);
      // the one dollar figure the demo shows is what they said they pay for their own system today
      for (const m of h.matchAll(/\$[\d,]+/g)) assert.equal(m[0], "$499", `${BEATS[i].shows}: only what they pay today`);
    }
  }
  assert.ok(!DISCOVERY.some((d) => ["prices", "quiet", "late", "accounts", "worth"].includes(d.key)), "discovery asks nothing of money slipping");
  for (const gone of ["checks", "worth", "hindsight"]) assert.ok(!BEATS.some((b) => b.shows === gone), `${gone}: gone`);
  const page = read("lib/demo_page.js"), app = read("assets/demo-app.js");
  assert.doesNotMatch(page, /hindsight(Stage|Beat)|HINDSIGHT|findsOf|CHECKS|worthBeat/, "nothing of the old offer left in the page's code");
  assert.doesNotMatch(app, /hindsight|aside/i, "the presenter puts no sample's slipping accounts up");
});

// The founder, 2026-12-18: "if we just give them a template ... then we are doing exactly what the offer fights against."
// So the shared window holds no ready-made company: a count shows only from the file they sent.
test("no sample company on the shared window: a count shows only from the file they sent", () => {
  for (let i = 0; i < BEATS.length; i++) {
    for (const answers of [SAID, FULL, {}]) {
      const h = stage(i, ctx({ answers }));
      assert.ok(!h.includes("fo-demo-tag") && !/SAMPLE DATA|sample file|invented/i.test(h), `${BEATS[i].shows}: nothing of the sample's, so no tag for it`);
      for (const name of SAMPLE_NAMES) assert.ok(!h.includes(name), `${BEATS[i].shows}: never ${name}`);
      assert.ok(!/MADE-UP|undefined|NaN|\{\w+\}/.test(h), `${BEATS[i].shows}: nothing unfilled, and no file name`);
      assert.doesNotMatch(h, /pay nothing|nothing is charged until|no clients|not a client|money back|back in full|refund/i, `${BEATS[i].shows}: nothing untrue, and no money back`);
      const line = sayFor(i, answers, SAMPLE_F, WHO);
      for (const name of SAMPLE_NAMES) assert.ok(!line.includes(name), `${BEATS[i].shows}: the line never names ${name}`);
      assert.doesNotMatch(line, /\bsample\b|invented/i, `${BEATS[i].shows}: the line speaks of their business, not a sample`);
    }
  }
  const nameless = stage(0, ctx({ who: {} }));
  assert.match(nameless, /<p class="wk-bar-ws is-here" data-said="who-bar"><b>Your business<\/b><span>Workspace<\/span><\/p>/);
  assert.ok(!nameless.includes("Henderson"));
  // the script's counts: only from their own file
  const v = scriptVars(SAID, SAMPLE_F, WHO);
  assert.deepEqual([v.customers, v.items, v.orders, v.source], [null, null, null, null]);
  const mine = scriptVars(SAID, OWN_F, WHO);
  assert.deepEqual([mine.customers, mine.items, mine.orders, mine.source, mine.tool, mine.worry], ["41", "120", "900", "the file you sent", "Fresho", "It makes things up"]);
  assert.equal(SAMPLE_F, null, "no file, no figures: a sample's never stand in for theirs");
  assert.equal(figuresFor({ figures: { low: 1, high: 2 } }), null, "figures without the map's counts are not theirs to show");
});

test("Hubris makes no move of its own: what it builds is theirs to keep, and a note goes only on their tap", () => {
  for (let i = 0; i < BEATS.length; i++) {
    const html = stage(i, ctx({ figures: OWN_F, answers: FULL }));
    assert.doesNotMatch(html, /wk-note|in your name|[Ww]rites (the note|to them)|[Cc]hase[sd]? (it|politely)|win-back/, `${BEATS[i].shows}: Hubris makes no move of its own`);
    for (const a of [FULL, {}]) assert.doesNotMatch(sayFor(i, a, OWN_F, WHO), /until you (say|tap) yes|without your yes/, `${BEATS[i].shows}: the stop window is real`);
  }
  for (const [action] of BUILT_ACTS) assert.ok(ACTIONS[action], `${action}: an action the ontology has`);
  assert.equal(ACTIONS.draft_note.writes, "draft", "a note is a draft until tapped");
  assert.match(stage(at("built"), ctx({ answers: FULL })), /Draft a note to a customer<\/p><p class="wk-row-s">Nothing goes until you tap it\./);
});
test("the script's lines are filled from what was typed and found, and fall back when a figure is missing", () => {
  assert.equal(fill("Hi {first}.", { first: "Rosa" }), "Hi Rosa.");
  assert.equal(fill({ say: "In {source}: {customers}.", missing: "No file." }, { source: "x" }), "No file.");
  assert.equal(fill("Hi {first}.", {}), null);
  // inbound or outbound: what they wrote when they booked is said back on the first screen; a cold lead gets the plain line
  assert.match(sayFor(at("open"), { gaps: "Who owes me, in a spreadsheet." }, null, WHO), /^Thanks for making the time, Rosa\. You mentioned "Who owes me, in a spreadsheet\." We'll come back to that\. Here's how this goes: I ask what you run on today\. Then I show you your business the way Hubris sees it, what gets built on it for you, and why it gets better every month\./);
  assert.equal(sayFor(at("open"), {}, null, {}), SCRIPT.open.missing);
  // the takeover: keep what they run on, by name, and the gap they named said back
  assert.equal(sayFor(at("takeover"), { tool: "QuickBooks", gaps: "Who owes me, in a spreadsheet." }), "So you run on QuickBooks. Keep it. I'm not here to take anything out. QuickBooks keeps your books and sends your invoices. What it can't do is show you your whole business in one place, or build what you need around the way you work. You told me: \"Who owes me, in a spreadsheet.\" That's where we come in.");
  assert.equal(sayFor(at("takeover"), {}), SCRIPT.takeover.missing);
  // act one: their map, counted from their own file
  assert.match(sayFor(at("map"), {}, OWN_F, WHO), /In the file you sent, Hubris found 41 customers, 120 items and 900 orders/);
  assert.match(sayFor(at("map"), {}, null, WHO), /^This is what's under everything we do\. Once you send your invoices/);
  assert.match(sayFor(at("object")), /^Let's open one\. This is a customer, the way Hubris keeps it/);
  // act two: the gap they named, built on their map, by our engineers or their own AI app; never built on the call
  assert.match(sayFor(at("built"), FULL), /^Now the part that's yours\. You told me: "Who owes me and who's stopped ordering, in a spreadsheet\." You don't pick from a menu\./);
  assert.match(sayFor(at("built"), FULL), /Our engineers build it with you, or you ask the AI app you already use, and it reads your map\./);
  assert.equal(sayFor(at("built"), {}), fill(SCRIPT.built.missing, scriptVars({})));
  for (const a of [FULL, {}]) assert.doesNotMatch(sayFor(at("built"), a), /built (it )?(live|now|on this call)|while we talk/i, "nothing is built on the call");
  // act three: the flywheel, and what is never shared
  assert.match(sayFor(at("better")), /Every business Hubris reads teaches it\.[\s\S]*What it never shares is what's in your files\./);
  assert.match(sayFor(at("fde")), /^So who does all that\? The biggest companies get an engineer sent in/);
  assert.match(sayFor(at("trust"), SAID), /^You told me: "It makes things up\." Good\. You should ask\./);
  assert.match(sayFor(at("trust"), {}), /^Let me say what most owners are thinking\./);
  // what they get, one thing a screen, a line for each; what they asked for, and what they'd have built, said back
  assert.equal(SCRIPT.gets.length, GETS.length, "a line for each thing they get");
  assert.match(sayFor(at("gets")), /^So here's everything you get\. These aren't options to pick from\. You get all of it, from day one\. First, your business, mapped\./);
  assert.match(sayFor(at("gets") + 2, FULL), /^Third, whatever you ask for, built\. You told me: "Who owes me and who's stopped ordering, in a spreadsheet\."/);
  assert.match(sayFor(at("gets") + GETS.length - 1, FULL), /You said if it were built just for you, it would "Track my quotes and tell me which ones turned into orders\." That's what this is\. And there's no contract\.$/);
  assert.match(sayFor(at("gets") + GETS.length - 1, {}), /And there's no contract\.$/);
  assert.match(sayFor(at("setup")), /^\(Say the price here, out loud, for the first time, then stop talking\.\) No contract\. Month to month, and you cancel online any time\. [\s\S]*The payment page shows it before you pay\./);
  for (let i = 0; i < BEATS.length; i++) {
    for (const [a, f] of [[SAID, SAMPLE_F], [FULL, OWN_F], [{}, null]]) {
      const line = sayFor(i, a, f, WHO);
      assert.ok(line, `${BEATS[i].shows}: a line to say`);
      assert.doesNotMatch(line, /\{\w+\}|undefined|null|NaN/, `${BEATS[i].shows}: every brace filled`);
      assert.doesNotMatch(line, /pay nothing|\$0\b|nothing is charged until|times what/i, `${BEATS[i].shows}: nothing untrue, and nothing multiplied`);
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
  assert.deepEqual(heardFor(at("better")).map(([t]) => t), ["So my data helps my competitors?", "Do you sell my data?", "What do I get from the others?"]);
  assert.deepEqual(heardFor(at("built")).map(([t]) => t), ["So what do I pick?", "We don't use AI.", "Can't I just ask ChatGPT?", "What if I need something else later?"]);
  assert.deepEqual(heardFor(at("setup")).map(([t]) => t).slice(0, 3), ["That's too much.", "Is there a contract?", "So you take a cut?"]);
  const strip = presenterStrip(at("trust"), ctx());
  assert.match(strip, /<p class="ow-tag">IF THEY SAY<\/p><div class="dm-heard"><details><summary>\u201cAI makes stuff up\.\u201d<\/summary><p>You&#39;re right not to trust it blind\./);
});

test("the terms as they stand: one monthly fee, no contract, and no pay-only-when-proven left anywhere in the demo", () => {
  // Hagen, 2026-12-21, on a card: the guarantee is dropped, one fee every month, cancel online
  for (let i = 0; i < BEATS.length; i++) {
    for (const answers of [SAID, {}]) {
      const words = `${stage(i, ctx({ answers }))} ${sayFor(i, answers, SAMPLE_F, WHO)} ${heardFor(i, answers, SAMPLE_F, WHO).flat().join(" ")}`;
      assert.doesNotMatch(words, /only pay (for|in) a month|isn't proven|is never charged|don't pay for it|back in full|refund|money back/i, `${BEATS[i].shows}: no guarantee left`);
    }
  }
});

// The look (BRAND.md v9; the founder, 2026-12-18, of an enterprise workspace: "that is exactly what we need to be having
// for ours ... It looks like it wasn't made by AI"): a dark bar along the top with the workspace named for their business,
// a tab for each thing opened so far, the screen's number between Back and Next; under it a light page of white cards on
// hairlines. Built from the house sheet's tokens alone.
test("the workspace frame: their business in the bar, a tab for each thing opened, Back and Next a finger can press", () => {
  const tabs = (h) => [...h.match(/<ol class="wk-tabs"[\s\S]*?<\/ol>/)[0].matchAll(/<li class="wk-tab( is-here)?"(?: aria-current="page")?><span class="wk-ic(?: is-\w+)?" aria-hidden="true"><\/span><span>([^<]+)<\/span><\/li>/g)].map((m) => `${m[2]}${m[1] ? "*" : ""}`);
  const docs = ["Fresho", "Your business", "Slow to pay", "How it gets better", "How it works*"];
  const all = ["Fresho", "Your business", "Slow to pay", "How it gets better", "How it works", "What you get*"];
  const want = { open: [], listen: [], takeover: ["Fresho*"], map: ["Fresho", "Your business*"], object: ["Fresho", "Your business*"], built: ["Fresho", "Your business", "Slow to pay*"],
    better: ["Fresho", "Your business", "Slow to pay", "How it gets better*"], fde: docs, trust: docs, gets: all, setup: all };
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
  assert.deepEqual(tabs(stage(at("built"), ctx({ answers: {} }))), ["What you run on", "Your business", "Built for you*"]);
  assert.match(read("assets/demo-app.js"), /const next = role\(\) !== "presenter" && e\.target\.closest\?\.\("\.dm-stage \[data-step-by\]"\);\n  if \(next\) \{ hint\(false\); stepBy\(Number\(next\.dataset\.stepBy\)\); return; \}/, "the shared window's Back and Next move it as the arrow keys do");
  // one design system: the demo's sheet writes no colour of its own, and its reset never outranks a rule of its own
  const css = read("assets/demo.css");
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i, "the demo's colours are the house sheet's tokens");
  assert.match(css, /\.wk :where\(p, ul, ol, dl, dd, h1, h2, blockquote, table\) \{ margin: 0; padding: 0; \}/);
  assert.match(css, /\.wk-step \{[^}]*min-width: 44px;[^}]*\}|\.wk-step \{[^}]*width: 44px;[^}]*\}/, "a tap target a finger can hit");
  assert.match(css, /@media \(hover: none\), \(max-width: 760px\) \{ \.dm-hint \{ display: none; \} \}/, "no keyboard hint where there is no keyboard");
  assert.match(read("demo.html"), /<body class="site dm-body">/, "the light page of the house sheet");
  const house = read("assets/hubricon.css");
  for (const hue of ["navy", "indigo", "cerulean", "teal", "gold", "orange", "violet", "rose", "red", "green", "lime"]) {
    assert.match(house, new RegExp(`--ws-${hue}: #[0-9a-f]{6};`), `${hue}: a token`);
    assert.match(css, new RegExp(`\\.wk-ic\\.is-${hue} \\{ --hue: var\\(--ws-${hue}\\); \\}`), `${hue}: the demo names it`);
  }
  assert.match(css, /\.wk-bar \{[^}]*background: var\(--ws-bar\);/, "the slate bar");
});

test("the open and discovery: their workspace, filling as they talk, and what each gap becomes on their map", () => {
  const empty = stage(0, ctx({ answers: {} }));
  assert.match(empty, /<h1 class="wk-hero-n" id="wk-home-h" data-said="who-hero"><span class="wk-hero-m" aria-hidden="true">T<\/span>Trinity Produce Co\.<\/h1><p class="wk-ask" aria-hidden="true"><span>Ask in your own words<\/span><\/p><p class="wk-hero-s">Nothing is built yet\. It gets built around you, from your files and your words\.<\/p>/);
  assert.deepEqual([...empty.matchAll(/<li><span class="wk-n">\d<\/span>([^<]+)<\/li>/g)].map((m) => m[1]), PLAN);
  assert.deepEqual([...empty.matchAll(/<p class="wk-lbl"><span>([^<]+)<\/span>/g)].map((m) => m[1]), ["What it ties into", "Your gaps, in your words", "What gets built for you"]);
  assert.match(empty, /<span data-said="heard-n">0 heard<\/span>/);
  assert.ok(!empty.includes("dm-board"), "typing redraws nothing on the cover");
  const listen = stage(at("listen"), ctx());
  assert.match(listen, /<section class="wk-home dm-board" aria-labelledby="wk-home-h">/);
  assert.ok(!listen.includes("wk-plan"), "the plan is the cover's");
  assert.match(listen, /<li class="wk-row" data-said="tool"><span class="wk-ic is-navy" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t">Fresho<\/p><p class="wk-row-s"><span class="ow-money">\$499<\/span> a month\. You keep it\.<\/p><\/div><span class="wk-tag is-ink">You keep it<\/span><\/li>/);
  assert.equal((listen.match(/<span class="wk-tag is-line">Fills from your file<\/span>/g) || []).length, 4, "what it reads: customers, invoices, items, supplier bills");
  assert.match(listen, /<li class="wk-row is-next" data-said="gaps"><span class="wk-ic is-ghost" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t"><span class="wk-q">What do you still do by hand, or in a spreadsheet, because it can&#39;t\?<\/span><\/p><p class="wk-row-s">What you still do by hand<\/p><\/div><span class="wk-tag is-line">Asking<\/span><\/li>/, "the next question, where its answer will go");
  assert.match(listen, /<p class="wk-lbl"><span>What worries you about AI<\/span><\/p><ul class="wk-card"><li class="wk-row is-said" data-said="ai">[\s\S]*?\u201cIt makes things up\u201d<\/p><p class="wk-row-s">Answered on this call\.<\/p>/);
  const full = stage(at("listen"), ctx({ answers: FULL, figures: OWN_F }));
  assert.match(full, /<span data-said="heard-n">3 heard<\/span>/);
  assert.ok(!/is-next|wk-q/.test(full), "everything answered: none marked next");
  assert.match(full, /<span class="wk-tag is-ink">41 in your file<\/span>/, "their customers, counted from their own file");
  // what each gap becomes, as they say it: the first morning's list, or built with our engineers
  assert.deepEqual([...full.matchAll(/<ul class="wk-card" data-said="built">([\s\S]*?)<\/ul>/g)].flatMap((m) => [...m[1].matchAll(/<p class="wk-row-t">([^<]+)<\/p>/g)].map((x) => x[1])), ["Slow to pay", "Prices behind cost", "Built with our engineers"]);
  // what the presenter types reaches the shared window a row at a time
  assert.match(read("assets/demo-app.js"), /\.dm-board/, "the board is patched in place while it is on screen");
  for (const k of [...listen.matchAll(/data-said="([\w-]+)"/g)].map((m) => m[1])) assert.ok(/^(who-bar|who-hero|heard-n|tool|ai|built)$/.test(k) || DISCOVERY.some((d) => d.key === k), `${k}: a place an answer goes`);
});

test("keep what you have: their tool by name, kept; what we add, never that it's bad", () => {
  const html = stage(at("takeover"), ctx()), full = stage(at("takeover"), ctx({ answers: FULL }));
  assert.match(html, /<p class="wk-crumbs"><span>Trinity Produce Co\.<\/span><i aria-hidden="true">\/<\/i><span>What you run on<\/span><i aria-hidden="true">\/<\/i><b>Fresho<\/b><\/p>/);
  assert.match(html, /<h1 class="wk-h" id="wk-keep-h">Keep Fresho\. We take on what it leaves you doing by hand\.<\/h1><p class="wk-oh-s"><span class="ow-money">\$499<\/span> a month today\. That doesn't change\.<\/p>/);
  assert.deepEqual([...html.matchAll(/<tr><td>([^<]+)<\/td><td><span class="wk-ic is-green" aria-hidden="true"><\/span><span>/g)].map((m) => m[1]), KEEP.map(([t]) => t));
  assert.deepEqual(KEEP.map(([, u]) => u), ["Reads them, and maps your whole business from them.", "All of it connected, the way you really run.", "Built around the way you work.", "Say it in your own words, and it's built for you. No add-ons.", "Better every month, with every business Hubris reads."]);
  assert.match(stage(at("takeover"), ctx({ answers: {} })), /Keep what you run on\. We take on what it leaves you doing by hand\./, "nothing typed yet: no empty name");
  assert.doesNotMatch(html, /bad|broken|outdated|template/i, "never that their software is bad");
  assert.match(full, /<p class="wk-lbl"><span>What you told us<\/span><\/p><ul class="wk-card"><li class="wk-row"><span class="wk-ic is-violet" aria-hidden="true"><\/span><div class="wk-row-b"><p class="wk-row-t">\u201cWho owes me and who&#39;s stopped ordering, in a spreadsheet\u201d<\/p>/);
  assert.match(html, /<p class="wk-foot"><b>Nothing to switch off\.<\/b> Nothing to retype\. We read the exports you already have\.<\/p>/);
});

// act one, the black box opened (the founder, 2026-12-20): their business as Hubris maps it, then one kind opened, each
// held to what lib/ontology.js truly has
test("act one: their business mapped, and a customer opened, each as the ontology has it, counted only from their file", () => {
  for (const n of MAP_NODES) assert.equal(n.name, n.kind === "order_line" ? "Invoice lines" : THINGS[n.kind].plural, `${n.kind}: named as the ontology names it`);
  for (const [l, a, b, says] of MAP_LINKS) assert.ok(LINKS[l] && LINKS[l].from === a && LINKS[l].to === b && LINKS[l].says === says, `${l}: a link of the ontology, ${a} to ${b}`);
  const empty = stage(at("map"), ctx());
  assert.match(empty, /<h1 class="wk-h" id="wk-map-h">Your business, mapped\.<\/h1>/);
  assert.equal((empty.match(/class="wk-map-n is-live"/g) || []).length, 0, "no file: nothing is drawn as theirs");
  assert.ok(!empty.includes("wk-kpis"), "no file: no counts along the top");
  assert.deepEqual([...empty.matchAll(/<li><span class="wk-n">\d<\/span><p><b>([^<]+)<\/b>/g)].map((m) => m[1]), MAP_IS.map(([t]) => t));
  const mine = demoStage(at("map"), ctx({ figures: OWN_F }));
  assert.match(mine, /<text x="54" y="43" class="wk-map-c">41<\/text>/, "their customers, counted");
  assert.equal((mine.match(/class="wk-map-n is-live"/g) || []).length, 5, "what their file holds is drawn as theirs; payments and suppliers wait");
  assert.match(mine, /<ul class="wk-kpis"><li><span>Customers<\/span><b>41<\/b><\/li><li><span>Items<\/span><b>120<\/b><\/li><li><span>Orders<\/span><b>900<\/b><\/li><\/ul>/);
  // the customer, opened: its properties, links and actions, each the ontology's own
  assert.equal(OBJECT_KIND, "customer");
  for (const [field] of OBJECT_PROPS) assert.ok(TABLES.accounts.fields[field], `${field}: a property a customer has`);
  for (const [l, , kind] of OBJECT_LINKS) assert.ok(LINKS[l] && LINKS[l].from === "customer" && LINKS[l].to === kind && THINGS[kind], `${l}: a link from a customer to ${kind}`);
  for (const [a] of OBJECT_ACTS) assert.ok(ACTIONS[a] && (ACTIONS[a].on === "customer" || ACTIONS[a].on === "*"), `${a}: an action on a customer`);
  const obj = stage(at("object"), ctx({ figures: OWN_F }));
  assert.match(obj, /<h1 class="wk-h" id="wk-obj-h">Customers<\/h1><p class="wk-oh-s">Each account you invoice: how often it orders, what it spends, how it pays\.<\/p><\/div><span class="wk-tag is-blue">41 in your file<\/span>/);
  assert.deepEqual([...obj.matchAll(/<tr><th scope="row">([^<]+)<\/th>/g)].map((m) => m[1]), OBJECT_PROPS.map(([, n]) => n));
  assert.match(obj, /Places <b>orders<\/b><\/p><\/div><span class="wk-num">900<\/span>/);
  assert.match(obj, /<b>Every value checkable\.<\/b> Each one points back to the line in your file it came from\./);
  assert.match(stage(at("object"), ctx()), /<span class="wk-tag is-line">Fills from your file<\/span>/);
});

// act two (Hagen, 2026-12-21: "they say what they want, and the demo shows software built on that ontology for it, by our
// engineers or through the MCP"): the list their words become is the one the first morning proposes; it reads kinds on
// their map; it is built by our engineers or their own AI app
test("act two: what they asked for, built on their map, two ways, by the rules that propose it the first morning", () => {
  const full = stage(at("built"), ctx({ answers: FULL, figures: OWN_F })), html = stage(at("built"), ctx());
  assert.match(full, /<aside class="wk-side"><p class="wk-lbl"><span>Your words<\/span><span>3 heard<\/span><\/p>/);
  assert.match(full, /<li class="wk-side-i is-here" aria-current="true"><span class="wk-ic is-rose" aria-hidden="true"><\/span><div><p class="wk-side-t">\u201cWho owes me and who&#39;s stopped ordering, in a spreadsheet\u201d<\/p><p class="wk-side-s">Becomes: Slow to pay<\/p><\/div><\/li>/);
  assert.match(full, /<p class="wk-side-s">Built with our engineers<\/p>/, "a gap the rules have no list for is still built");
  assert.match(full, /<h1 class="wk-h" id="wk-built-h">Slow to pay<\/h1><p class="wk-oh-s">Built on your map, from what you said\. It's yours to keep, change or take out\.<\/p><\/div><span class="wk-tag is-blue">Built on your map<\/span>/);
  assert.deepEqual([...full.matchAll(/<div><dt>([^<]+)<\/dt><dd>([\s\S]*?)<\/dd><\/div>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, "")]), [
    ["You said", "\u201cWho owes me and who&#39;s stopped ordering, in a spreadsheet\u201d"],
    ["It becomes", "Slow to pay. Who&#39;s paying slower than they usually do?"],
    ["It reads", "Each account against its own usual days to pay, from your invoices."],
    ["It shows", "On your screen every Friday."],
    ["It sends", "Nothing on its own. A note to a customer goes only when you tap it."]]);
  assert.deepEqual([...full.matchAll(/<li class="wk-chip"><span class="wk-ic[^"]*" aria-hidden="true"><\/span><span>([^<]+)<\/span>(?:<b>([^<]+)<\/b>)?<\/li>/g)].map((m) => [m[1], m[2] ?? null]), [["Customers", "41"], ["Orders", "900"], ["Payments", null]], "the kinds it reads, counted from their file");
  for (const [intent, kinds] of Object.entries(BUILT_READS)) {
    assert.ok(INTENTS.some((x) => x.key === intent), `${intent}: an intent the rules have`);
    for (const k of kinds) assert.ok(MAP_NODES.some((n) => n.kind === k), `${intent}: ${k} is on the map`);
  }
  assert.deepEqual(BUILD_WAYS.map(([, t]) => t), ["With our engineers", "From the AI app you already use"]);
  assert.deepEqual([...full.matchAll(/<li(?: class="is-done")?><span class="wk-n">\d?<\/span><p><b>([^<]+)<\/b>/g)].map((m) => m[1]), BUILD_STEPS.map(([t]) => t.replace(/'/g, "&#39;")));
  // nothing said yet: the page says what it will be, with no list invented for them
  assert.match(html, /<h1 class="wk-h" id="wk-built-h">Built for what you ask<\/h1><p class="wk-oh-s">Say what you want, in your own words, and it's built on your map\.<\/p>/);
  assert.equal((html.match(/<p class="wk-side-s">Not asked yet<\/p>/g) || []).length, 3);
  for (const h of [html, full]) assert.doesNotMatch(h, /built (live|now|on this call)|\$/i, "ready the first morning, and no figure");
  assert.match(read("lib/own_propose.js"), /Ready on day one/, "the promise is the one lib/own_propose.js keeps");
});

// act three (the founder, 2026-12-20: "how our alpha helps them with their alpha"): what is learned, each true today
test("act three: every business makes Hubris better, by what it learns, never by what's in anyone's files", () => {
  const html = stage(at("better"), ctx());
  assert.match(html, /<h1 class="wk-h" id="wk-better-h">Every business makes Hubris better\.<\/h1>/);
  assert.deepEqual([...html.matchAll(/<li><span class="wk-n">\d<\/span><p><b>([^<]+)<\/b>/g)].map((m) => m[1]), BETTER.map(([t]) => t.replace(/'/g, "&#39;")));
  assert.match(BETTER[2][1], /Never sold, and no other business ever sees them\./, "as the terms say");
  assert.match(read("lib/layouts.js"), /The layout book/, "the layout book is real");
  assert.match(read("lib/tool_recipes.js"), /export function recipe\(/, "the recipe book is real");
  assert.match(demoStage(at("better"), ctx()), /<svg class="wk-ring" viewBox="0 0 320 220" role="img" aria-label="Every business Hubris reads teaches it, and every business gets what it learns">/);
});

test("what an engineer is, why they can trust it, everything they get stacked one at a time, and the close, with no price", () => {
  const html = Object.fromEntries(["fde", "trust", "setup"].map((k) => [k, stage(at(k), ctx())]));
  const rows = (h) => [...h.matchAll(/<ol class="wk-rows">([\s\S]*?)<\/ol>/g)].map((m) => [...m[1].matchAll(/<p><b>([^<]+)<\/b>/g)].map((x) => x[1]));
  const esc = (s) => s.replace(/'/g, "&#39;");
  assert.match(html.fde, /<nav class="wk-side wk-doc-nav" aria-label="Documentation"><p class="wk-lbl"><span>How it works<\/span><\/p><ul><li class="wk-doc-i is-here" aria-current="page">How an engineer works<\/li><li class="wk-doc-i">Inside your rules<\/li><\/ul><p class="wk-lbl"><span>Start<\/span><\/p><ul><li class="wk-doc-i">Getting started<\/li><\/ul><\/nav>/);
  assert.match(html.fde, /One program, for thousands of customers\.[\s\S]*One customer: you\./);
  assert.deepEqual(FDE_STEPS.map(([t]) => t), ["Ties into what you run on.", "Maps your business.", "Builds what you ask for."]);
  assert.deepEqual(rows(html.fde)[0], FDE_STEPS.map(([t]) => esc(t)));
  assert.match(html.trust, /<h1 class="wk-doc-h" id="wk-doc-h">How Hubris works inside your rules<\/h1><p class="wk-doc-lede">78% of owners don&#39;t trust AI to work on its own\. <b>Neither do we\.<\/b><\/p><p class="wk-doc-src">Bluevine small business survey, April 2026<\/p>/);
  assert.equal(TRUST_SOURCE, "Bluevine small business survey, April 2026");
  assert.deepEqual(rows(html.trust)[0], TRUST.map(([t]) => esc(t)));
  for (const line of ["Never sold.", "Never shown to another client."]) assert.ok(read("your-data.html").includes(line), `${line}: as your-data.html says`);
  assert.ok(!stage(at("trust"), ctx({ answers: {} })).includes("wk-told"), "no worry said: no empty box");
  // what you get: one thing a screen, stacked, each included; never an option, never a price or a finding
  for (const [n, g] of GETS.entries()) {
    const h = stage(at("gets") + n, ctx({ answers: FULL, figures: OWN_F }));
    assert.match(h, new RegExp(`<p class="wk-lbl"><span>What you get</span><span>${n + 1} of ${GETS.length}</span></p>`));
    assert.equal((h.match(/<li class="wk-side-i/g) || []).length, n + 1, `${g.key}: the stack so far, nothing ahead of it`);
    assert.equal((h.match(/<p class="wk-side-s">Included<\/p>/g) || []).length, n + 1, `${g.key}: each included`);
    assert.ok(h.includes(`<h1 class="wk-h" id="wk-gets-h">${g.title.replace(/'/g, "&#39;")}</h1>`), `${g.key}: the one being said`);
    assert.ok(h.includes('<span class="wk-tag is-blue">Included</span>'), `${g.key}: included, not an option`);
    assert.equal(h.includes("All of it, included."), n === GETS.length - 1, `${g.key}: all of it, on the last`);
  }
  assert.deepEqual(GETS.map((g) => g.key), ["map", "engineer", "built", "ai", "better", "yours"]);
  assert.match(stage(at("gets"), ctx({ figures: OWN_F })), /41 customers, 120 items, 900 orders, from the file you sent\./, "their map, counted from their own file");
  assert.match(stage(at("gets") + 2, ctx({ answers: FULL })), /Slow to pay, from \u201cWho owes me and who&#39;s stopped ordering, in a\u2026\u201d/, "what they asked for, said back");
  assert.match(stage(at("gets") + 2, ctx({ answers: {} })), /No menu of features to pick from\./);
  // the close: the button and the terms in words; the price is said out loud and first written on the payment page
  assert.match(html.setup, /<h1 class="wk-doc-h" id="wk-doc-h">Welcome, Trinity Produce Co\.<\/h1><p class="wk-doc-lede">You keep everything you run on today\. Nothing to switch off\.<\/p>/);
  assert.match(html.setup, /<p class="wk-pay-k">On the link I just sent you:<\/p><p aria-hidden="true"><span class="wk-btn is-go is-big">Start<\/span><\/p><ul class="wk-terms"><li><b>One monthly fee,<\/b> shown on the payment page before you pay\.<\/li><li><b>No contract\.<\/b> Cancel online, any time\.<\/li><li><b>Your data is yours\.<\/b> Take all of it with you, any day\.<\/li><\/ul>/);
  assert.deepEqual(rows(html.setup)[0], ["Your invoices, on this call.", "Your first morning."]);
  assert.match(html.setup, /<p class="wk-callout">What Hubris builds comes to you to keep\. You decide what&#39;s done\.<\/p>/);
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
  assert.deepEqual(lists[0].list, { intent: "pay", name: "Slow to pay", asked: "Who's paying slower than they usually do?", why: "Each account against its own usual days to pay, from your invoices.", when: "every Friday" });
  // one list a subject: the second answer to ask for the same thing gets the next thing it asks for, or none
  assert.deepEqual(heardLists({ gaps: "Who owes me", bend: "Chasing payments", wish: "Who owes me, and prices" }).map((l) => l.list?.name ?? null), ["Slow to pay", null, "Prices behind cost"]);
  assert.deepEqual(heardLists({}).map((l) => [l.words, l.list]), [["", null], ["", null], ["", null]]);
});

test("the presenter: the steps with the current one marked, the minutes, the line, who it's for, the discovery fields", () => {
  const strip = presenterStrip(at("built"), ctx({ left: "3 min left", askWho: true }));
  assert.equal((strip.match(/<li class="dm-step/g) || []).length, STEPS.length);
  assert.match(strip, /<li class="dm-step is-here" aria-current="step"><span class="mono-n">5<\/span>Built for what you ask<\/li>/);
  assert.equal((strip.match(/dm-step is-done/g) || []).length, 4);
  assert.match(presenterStrip(at("object"), ctx()), /<span class="mono-n">4<\/span>Your business, mapped <span class="dm-beat">2 of 2<\/span>/);
  assert.match(strip, /<p class="dm-left" data-left>3 min left<\/p>/);
  assert.match(strip, /<p class="dm-say" data-say>Now the part that&#39;s yours\./);
  for (const d of DISCOVERY) assert.ok(strip.includes(`name="${d.key}"`), `the ${d.label} field`);
  for (const p of PROSPECT) assert.ok(strip.includes(`name="${p.key}"`) && strip.includes("data-who"), `the ${p.label} field`);
  assert.match(strip, /name="business" value="Trinity Produce Co\."/, "who it's for stays typed");
  assert.match(strip, /name="tool" value="Fresho"/, "what was typed stays typed");
  assert.match(strip, /No file from them: their map says it fills from their file\. No sample company is on screen\./);
  assert.match(presenterStrip(0, ctx({ figures: OWN_F })), /Their own file: the counts on their map are theirs\./);
  assert.ok(!strip.includes("data-aside") && !strip.includes("HINDSIGHT"), "no sample screen to put up");
  assert.match(strip, /On a tablet, tap the arrows in its top bar\./);
  assert.match(strip, /data-step-by="-1"[\s\S]*data-step-by="1"/);
  assert.match(presenterStrip(0, ctx()), /data-step-by="-1" disabled/);
  assert.ok(!strip.includes("data-save-answers"), "nothing to save to without a booked Meet");
  assert.match(presenterStrip(0, ctx({ canSave: true })), /data-save-answers/);
  assert.ok(!presenterStrip(0, ctx()).includes("data-who"), "a booked Meet already says who it's for");
  assert.match(strip, /data-clear/);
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

test("no price on any screen: the rep says it at the close, and the payment page is the first place it is written", () => {
  // Hagen, 2026-12-21: "they never ever drop price until the very end. And that's after building up an insane amount
  // of value on the call."; the price is said out loud at the close and first written at the checkout
  const fee = `$${OFFER.monthly_fee_usd.toLocaleString("en-US")}`;
  for (let i = 0; i < BEATS.length; i++) {
    for (const answers of [SAID, FULL, {}]) {
      assert.ok(!stage(i, ctx({ answers })).includes(fee), `${BEATS[i].shows}: no fee on the shared screen`);
      assert.ok(!`${sayFor(i, answers, SAMPLE_F, WHO)} ${heardFor(i, answers, SAMPLE_F, WHO).flat().join(" ")}`.includes(fee), `${BEATS[i].shows}: no fee in the rep's lines`);
    }
  }
  assert.ok(!BEATS.some((b) => b.shows === "price"), "no price screen");
  assert.match(heardFor(at("open")).map(([t, u]) => `${t} ${u}`).join(" "), /What does it cost\? I'll tell you exactly at the end/);
});

test("a new prospect's demo never opens on the last one's words; the same address keeps its place", () => {
  const kept = { pos: 7, startedAt: 1, answers: { gaps: "Who owes me" }, who: { business: "Trinity Metal" }, saved: "", from: { business: "Trinity Metl", first: "Rosa" } };
  assert.equal(talkFor(kept, { business: "Trinity Metl", first: "Rosa" }, 9), kept, "a reload keeps the place, the answers and the name as corrected");
  assert.equal(talkFor(kept, {}, 9), kept, "an address with no name picks up the talk there is");
  const next = talkFor(kept, { business: "Lone Star Molds" }, 9);
  assert.deepEqual(next, { pos: 0, startedAt: 9, answers: {}, who: { business: "Lone Star Molds" }, saved: "", from: { business: "Lone Star Molds" } });
  assert.deepEqual(talkFor({ pos: 3, answers: { gaps: "x" }, who: {} }, { business: "Lone Star Molds" }, 9).answers, {}, "words kept with no name are nobody's to show");
});
