// Demo mode (task 10d, docs/build/SPEC.md section 14.4): the six steps in the call's order, the one thing each
// puts on the shared screen, the presenter strip, and the discovery answers kept for the learning room. Every
// prospect, figure and answer here is invented; the sample screens are Henderson Supply's made-up data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BEATS, DISCOVERY, STEPS, WAGE_USD, WORK_DAYS, answersOf, demoTree, figuresFor, greyRootOf, move, rangeSay, readAnswers, replaceMonthly, replaceSay, replaceShown, sayFor, waitingSay } from "./demo.js";
import { demoStage, frayedOf, leftSay, presenterStrip } from "./demo_page.js";
import { personalise } from "./meet.js";
import { memoryCaller } from "./caller_data.js";
import { handleForest } from "./forest_route.js";
import { learningView } from "./forest_rooms.js";
import { FEE_CENTS, FIRST_PROVEN_CENTS, MONEY_BACK_DAYS } from "./forest.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SAMPLE = JSON.parse(read("assets/demo-henderson.json"));
const PROSPECT = { business: "Trinity Produce Co.", first: "Rosa", city: "Plano" };
const VIEW = personalise(SAMPLE, PROSPECT);
const SAID = { accounts: "60", worth: "24000", tool: "Fresho", toolMonthly: "499", who: "Maria", hours: "3", how: "Texts to my cell, mostly after 9pm." };
// what a site booking kept of a visitor's file (lib/book.js keptOf): totals and finds, never a row
const OWN = { low: 3100000, high: 4800000, accounts: 52, asOf: "2026-12-01", waitingWeeklyCents: 78000,
  finds: [{ kind: "slipping", who: "Lone Star Grill", low: 900000, high: 1800000, detail: "Ordered every 9 days for 14 months. Nothing for 18 days." }] };
const SIZE = { width: 1120, height: 773, phone: false };
const ctx = (over = {}) => ({ view: VIEW, answers: SAID, figures: figuresFor({ ...PROSPECT, figures: OWN }, VIEW.demo.found), ...SIZE, ...over });
const at = (shows) => BEATS.findIndex((b) => b.shows === shows);

test("the six steps in the call's order, their minutes the Meet's twenty, the reveal in three beats", () => {
  assert.deepEqual(STEPS.map((s) => s.title), ["Frame", "Discovery", "The reveal", "The cost of waiting", "Proof and money back", "The close"]);
  assert.deepEqual(STEPS.map((s) => s.minutes), [2, 5, 7, null, 3, 3]);
  assert.equal(STEPS.reduce((n, s) => n + (s.minutes ?? 0), 0), 20);
  assert.deepEqual(BEATS.map((b) => b.shows), ["tree", "listen", "replace", "found", "llm", "waiting", "rosette", "setup"]);
  assert.equal(move(0, -1), 0, "never before the first beat");
  assert.equal(move(BEATS.length - 1, 1), BEATS.length - 1, "never past the last");
  assert.equal(move(2, 1), 3);
  assert.equal(leftSay(0, 0, 30_000), "2 min left");
  assert.equal(leftSay(0, 0, 150_000), "1 min over");
  assert.equal(leftSay(at("waiting"), 0, 0), "One line.");
});

test("the infrastructure paying for itself, from the answers just typed", () => {
  // the spec's own example: $499 for Fresho and three hours a day of typing orders is about $1,800 a month
  assert.equal(replaceSay({ tool: "Fresho", toolMonthly: "499", hours: "3" }), "You pay $499 for Fresho and someone spends three hours a day typing orders. That's about $1,800 a month we replace.");
  assert.equal(replaceSay(SAID), "You pay $499 for Fresho and Maria spends three hours a day typing orders. That's about $1,800 a month we replace.");
  assert.equal(replaceMonthly(SAID), Math.round((49900 + 3 * WAGE_USD * WORK_DAYS * 100) / 10000) * 10000);
  assert.equal(replaceShown(SAID), "About $1,800 a month we replace");
  assert.equal(replaceShown({ ...SAID, wage: "30" }), "About $2,500 a month we replace", "Hagen can change the hourly figure");
  assert.equal(replaceSay({ hours: "2" }), "Someone spends two hours a day typing orders. That's about $900 a month we replace.");
  assert.equal(replaceSay({ tool: "Pepper", toolMonthly: "$300" }), "You pay $300 for Pepper. That's $300 a month we replace.", "a price alone is not an estimate");
  assert.equal(replaceSay({ tool: "Fresho" }), null, "nothing to say until a cost or the hours are typed");
  assert.equal(replaceShown({}), null);
});

test("their tool grows in as the grey root, in place of the sample's", () => {
  assert.deepEqual(SAMPLE.tree.grey.map((g) => g.label), ["FRESHO · $499/MO"], "the sample's own");
  assert.deepEqual(greyRootOf({ tool: "Pepper", toolMonthly: "300" }), { key: "tool:Pepper", label: "PEPPER · $300/MO", monthly: 300 });
  assert.deepEqual(demoTree(SAMPLE.tree, {}).grey, [], "no grey root until Hagen types it");
  assert.equal(demoTree(SAMPLE.tree, { tool: "Pepper", toolMonthly: "300" }).grey[0].label, "PEPPER · $300/MO");
  assert.equal(greyRootOf({ tool: "Pepper" }), null, "a tool without its cost is not a root yet");
});

test("the prospect's own file figures when they booked from the site, else the sample's", () => {
  const own = figuresFor({ ...PROSPECT, figures: OWN }, VIEW.demo.found);
  assert.equal(own.own, true);
  assert.equal(rangeSay(own), "$31,000 to $48,000 a year");
  assert.equal(waitingSay(own), "Each week these accounts stay quiet, about $780 in orders doesn't come back.");
  const sample = figuresFor({ ...PROSPECT, figures: null }, VIEW.demo.found);
  assert.equal(sample.own, false);
  assert.equal(rangeSay(sample), "$28,000 to $61,000 a year", "Henderson's invented invoices through the first run");
  assert.equal(sayFor(at("found"), SAID, own), "And that's the bonus. From the file you sent: $31,000 to $48,000 a year in accounts slipping and money left on the table.");
  // no file from them: the range is the sample's and the line says so, and asks for theirs
  const noFile = sayFor(at("found"), SAID, sample);
  assert.match(noFile, /^And that's the bonus\. This one is the sample's, an invented distributor: \$28,000 to \$61,000 a year/);
  assert.match(noFile, /Drop your export on the link I sent and we'll see yours\.$/);
  assert.doesNotMatch(noFile, /like yours|your business/i, "the sample's figure is never said as theirs");
});

test("each beat puts its one thing on the shared screen, under SAMPLE DATA, in the prospect's name", () => {
  const html = Object.fromEntries(BEATS.map((b, i) => [b.shows, demoStage(i, ctx())]));
  for (const [shows, h] of Object.entries(html)) {
    assert.match(h, /<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA · Plano<\/p>/, `${shows}: the tag`);
    assert.ok(!h.includes("Henderson Supply"), `${shows}: never the sample's name`);
    assert.ok(!/MADE-UP|<td\b/.test(h), `${shows}: no file name and no row`);
  }
  // Frame and Discovery: the owner app's tree, the prospect's name across the top
  assert.match(html.tree, /<p class="ow-business">Trinity Produce Co\.<\/p>/);
  assert.ok(html.tree.includes("<svg"));
  // the reveal's first beat: their grey root, and the line in the blue
  assert.match(html.replace, /<p class="dm-replace" data-replace><span class="ow-money">About \$1,800 a month we replace<\/span><\/p>/);
  assert.ok(html.replace.includes("FRESHO · $499/MO"), "the grey root, labelled with their tool and its cost");
  assert.ok(!demoStage(at("replace"), ctx({ answers: {} })).includes("dm-replace"), "no line before the answers");
  // the second: the camera's target is the frayed branch, and their own range inside the Hubricon band
  assert.equal(frayedOf(VIEW.tree), "Acme Foods");
  assert.match(html.found, /data-glide data-w="1120" data-h="773" data-to="[\d.]+ [\d.]+ [\d.]+ [\d.]+"/);
  assert.match(html.found, /<div class="hb-band dm-range"><p class="ow-tag">FOUND IN THE FILE YOU SENT<\/p><p class="dm-big"><span class="ow-money">\$31,000 to \$48,000 a year<\/span>/);
  assert.match(demoStage(at("found"), ctx({ figures: figuresFor({}, VIEW.demo.found) })), /FOUND IN THE SAMPLE FILE[\s\S]*\$28,000 to \$61,000 a year/);
  // the third: "Connect your LLM", in the present tense since task 13 gives each client their own key in The Wiring
  assert.match(html.llm, /<p class="ow-tag">ONCE YOU'RE SET UP<\/p><h2 id="dm-llm-h">Connect your LLM<\/h2><p class="dm-small">Claude, ChatGPT, and others\.<\/p>/);
  assert.match(html.llm, /Your own AI reads your tree through one address and one key that reaches only your business/);
  assert.doesNotMatch(html.llm, /When it's ready|will be able|BEING BUILT/);
  assert.doesNotMatch(html.llm, /hbr_mcp_|\bis live\b|claude mcp add/);
  assert.equal(sayFor(at("llm")), "And if you or your team use AI, it can build anything you want on top of this.");
  // the cost of waiting: the one line, alone
  assert.match(html.waiting, /<div class="dm-alone"><p>Each week these accounts stay quiet, about <span class="ow-money">\$780<\/span> in orders doesn&#39;t come back\.<\/p><\/div>/);
  // proof: one rosette drawn large, in ink, and again with its blue thread over it
  assert.equal((html.rosette.match(/<svg/g) || []).length, 2);
  assert.match(html.rosette, /class="dm-ros-ink"[\s\S]*class="dm-ros-thread"/);
  // the money back (the founder, 2026-12-06): the first month charged at signing, back in full if the first 30 days'
  // calls don't prove $1,000 once graded
  const usd = (cents) => `\\$${(cents / 100).toLocaleString("en-US")}`;
  assert.match(sayFor(at("rosette")), new RegExp(`graded on your own invoices over the 30 days after it\\. If the calls of our first ${MONEY_BACK_DAYS} days don't make you ${usd(FIRST_PROVEN_CENTS)}, you get your ${usd(FEE_CENTS)} back\\. Leave any time, and take everything with you\\.`));
  // the close: the setup screen, their business in the welcome line, and the call script's close said aloud
  assert.match(html.setup, /<h1 class="ow-welcome">Welcome, Trinity Produce Co\.<\/h1>/);
  assert.equal(sayFor(at("setup")), "Let's set it up now. It's $1,000 a month. The first $1,000 is charged today. If the moves Hubris makes in your first 30 days don't prove $1,000 on your own numbers, you get the $1,000 back, automatically. You don't have to ask.");
  assert.doesNotMatch(`${sayFor(at("rosette"))} ${sayFor(at("setup"))}`, /pay nothing|\$0|nothing is charged until/);
});

test("the presenter strip: the six steps with the current one marked, the minutes left, the next line, the discovery fields", () => {
  const strip = presenterStrip(at("replace"), ctx({ left: "6 min left" }));
  assert.equal((strip.match(/<li class="dm-step/g) || []).length, 6);
  assert.match(strip, /<li class="dm-step is-here" aria-current="step"><span class="mono-n">3<\/span>The reveal <span class="dm-beat">1 of 3<\/span><\/li>/);
  assert.equal((strip.match(/dm-step is-done/g) || []).length, 2);
  assert.match(strip, /<p class="dm-left" data-left>6 min left<\/p>/);
  assert.match(strip, /<p class="dm-say" data-say>You pay \$499 for Fresho and Maria spends three hours a day typing orders\. That&#39;s about \$1,800 a month we replace\.<\/p>/);
  for (const d of DISCOVERY) assert.ok(strip.includes(`name="${d.key}"`), `the ${d.label} field`);
  for (const k of ["accounts", "worth", "tool", "toolMonthly", "who", "hours"]) assert.ok(DISCOVERY.some((d) => d.key === k), k);
  assert.match(strip, /name="tool" value="Fresho"/, "what was typed stays typed");
  assert.match(strip, /Their own file: \$31,000 to \$48,000 a year\./);
  assert.match(strip, /Hours at \$20 an hour over 22 working days a month\./);
  assert.match(strip, /data-step-by="-1"[\s\S]*data-step-by="1"/);
  assert.match(presenterStrip(0, ctx()), /data-step-by="-1" disabled/);
  // discovery's next line is the first question not yet answered
  assert.equal(sayFor(at("listen"), {}), DISCOVERY[0].q);
  assert.equal(sayFor(at("listen"), { accounts: "60", lost: "In March", how: "Texts" }), "How's that working for you?");
});

test("the browser moves both windows by the arrow keys, and the strip's typing reaches the shared screen", () => {
  const app = read("assets/forest-app.js");
  assert.match(app, /h\.get\("present"\)\) return \{ forestRoom: "present"/);
  assert.match(app, /new BroadcastChannel\(TALK_KEY\(id\)\)/);
  assert.match(app, /ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1/);
  assert.match(app, /typing\(e\.target\)/, "never while a field is being typed in");
  for (const c of ["data-answer", "data-step-by", "data-save-answers", "data-glide", "data-rosette", "data-say", "data-left", "data-saved", "data-discovery"]) assert.ok(app.includes(`[${c}]`), `assets/forest-app.js handles ${c}`);
  assert.match(app, /if \(calm \|\| glided === talk\.pos\)/, "less motion asked for: the camera cuts");
  assert.match(read("lib/caller_page.js"), /#present=[\s\S]*Open the presenter/);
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
  assert.ok(learned.some((d) => d.who === "Trinity Produce Co." && d.question === "How do your restaurants place orders today?" && d.answer === "Texts to my cell, mostly after 9pm."));

  assert.equal((await post({ demoDone: { meet: meet.id, answers: [{ question: "What's your bank password?", answer: "no" }] } })).status, 422);
  assert.equal((await post({ demoDone: { meet: meet.id, answers: [answers[0], answers[0]] } })).status, 422, "each question once");
  assert.equal((await post({ demoDone: { meet: meet.id, answers: [{ ...answers[0], answer: "x".repeat(301) }] } })).status, 422);
  assert.equal((await post({ demoDone: { meet: "00000000-0000-4000-a000-000000000999", answers } })).status, 404);
  assert.equal(store.state.events.filter((e) => e.kind === "demo_done").length, 1, "a refused save writes nothing");
  assert.equal(readAnswers([]), null);
});
