// The demo at hubricon.com/demo (docs/build/SPEC.md section 14.4; rebuilt on the founder's word of 2026-12-07, Hubris
// as their forward-deployed engineer): the eight steps in the Meet's order, what Hubris builds for them one thing per
// screen (their ordering page, the notes it wrote in their name), their morning once it runs, the price, the money
// back, the presenter's window, and the discovery answers kept for the learning room. No figure is added up. Every prospect, figure and answer here is invented; the sample is Henderson Supply's made-up data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BEATS, BUILT, DISCOVERY, PROSPECT, STEPS, answersOf, demoTree, figuresFor, fill, findsOf, greyRootOf, move, prospectOf, readAnswers, sayFor, scriptVars } from "./demo.js";
import { messageFor } from "./notes.js";
import { SCRIPT } from "./demo_script.js";
import { CHARGE_LINE, PROMISE, demoStage, frayedOf, leftSay, presenterStrip } from "./demo_page.js";
import { personalise } from "./meet.js";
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

test("eight steps in the Meet's order, twenty minutes, what Hubris builds over five screens, then their morning", () => {
  assert.deepEqual(STEPS.map((s) => s.title), ["Frame", "Discovery", "What Hubris builds", "Your morning", "The price", "The money back", "The cost of waiting", "The close"]);
  assert.equal(STEPS.reduce((n, s) => n + (s.minutes ?? 0), 0), 20);
  assert.deepEqual(BEATS.map((b) => b.shows), ["open", "listen", "foundation", "attack", "defense", "proof", "ai", "morning", "price", "guarantee", "waiting", "setup"]);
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
  assert.equal(sayFor(at("foundation"), SAID, SAMPLE_F, WHO), "First, your ordering page, already built with your name on it. Your customers open it and tap Repeat last order, and Maria never types an order again. And see the box above the button: it offers each customer what places like theirs buy and they don't.");
  assert.equal(sayFor(at("foundation"), {}, SAMPLE_F, WHO), SCRIPT.foundation.missing, "nobody named yet: the line without the name");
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
  assert.equal(sayFor(at("morning"), SAID, SAMPLE_F, WHO), "So here's what you're buying, Rosa: a morning like this one. Orders came in overnight and nobody typed them. Acme Foods heard from you. You check one screen with your coffee, and Hubris did the rest.");
  assert.equal(sayFor(at("price"), SAID, SAMPLE_F, WHO), "All of it is $1,000 a month.");
  assert.equal(sayFor(at("waiting"), SAID, OWN_F, WHO), "Every week without it, Maria spends three hours a day typing orders, and the accounts going quiet stay quiet.");
  assert.equal(sayFor(at("waiting"), {}, null, WHO), SCRIPT.waiting.missing);
  // the money back is said as the terms say it (docs/build/SPEC.md section 0.6), never as "pay nothing"
  assert.equal(sayFor(at("guarantee")), `And here's the part I like best. If our first ${MONEY_BACK_DAYS} days don't make you $1,000, you get your $1,000 back. Automatically. You don't have to ask. Leave any time, and take everything with you.`);
  assert.match(sayFor(at("setup")), /The first \$1,000 is charged today, and if our first 30 days don't prove \$1,000 on your own numbers, it comes back to you automatically\.$/);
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

test("the money back and the charge line say what data/offer.json and the checkout say", () => {
  assert.equal(CHARGE_LINE, OFFER.charge_line);
  assert.equal(PROMISE, "If our first 30 days don't make you $1,000, you get your $1,000 back.");
  assert.equal(MONEY_BACK_LAST_DAY, CHECKOUT_LAST_DAY);
  assert.equal(MONEY_BACK_DAYS, OFFER.money_back_days);
  assert.equal(FEE_CENTS, OFFER.monthly_fee_usd * 100);
});

test("each screen puts its one thing on the shared window, under SAMPLE DATA, in the prospect's name", () => {
  const html = Object.fromEntries(BEATS.map((b, i) => [b.shows, demoStage(i, ctx())]));
  for (const [shows, h] of Object.entries(html)) {
    assert.match(h, /<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA · Plano<\/p>/, `${shows}: the tag`);
    assert.ok(!h.includes("Henderson Supply"), `${shows}: never the sample's name`);
    assert.ok(!/MADE-UP|<td\b/.test(h), `${shows}: no file name and no row`);
    assert.ok(!/undefined|NaN|\{\w+\}/.test(h.replace(/<svg[\s\S]*?<\/svg>/g, "")), `${shows}: nothing unfilled`);
  }
  // Frame: the owner app's tree, the prospect's name across the top
  assert.match(html.open, /<p class="ow-business">Trinity Produce Co\.<\/p>/);
  // Discovery: their words on the board, an empty field left empty
  assert.match(html.listen, /<h1 class="dm-h" id="dm-board-h">Your business, in your words\.<\/h1>/);
  assert.match(html.listen, /<div class="dm-said-i is-said" data-said="tool"><dt>Ordering tool<\/dt><dd>Fresho<\/dd><\/div>/);
  assert.match(html.listen, /<div class="dm-said-i is-said" data-said="toolMonthly"><dt>The tool, a month<\/dt><dd>\$499<\/dd><\/div>/);
  assert.match(html.listen, /<div class="dm-said-i" data-said="lost"><dt>[^<]+<\/dt><dd><span class="dm-said-q">When did you last lose one without noticing\?<\/span><\/dd><\/div>/);
  // What Hubris builds: one more thing per screen, the newest marked, and no figure anywhere on it
  const rows = (h) => (h.match(/<li class="dm-row/g) || []).length;
  const offer = ["foundation", "attack", "defense", "proof", "ai"];
  assert.deepEqual(offer.map((k) => rows(html[k])), [1, 2, 3, 4, 5]);
  assert.match(html.foundation, /<p class="ow-tag">BUILT FOR TRINITY PRODUCE CO\.<\/p>[\s\S]*<li class="dm-row is-new" data-row="foundation">[\s\S]*Your ordering page/);
  for (const k of offer) assert.doesNotMatch(html[k], /a year|WORTH|data-count|times what/, `${k}: no figure added up`);
  // their ordering page, with what they said about today above what their customers do tomorrow
  assert.match(html.foundation, /<figure class="dm-phone">[\s\S]*class="or"[\s\S]*<span class="dm-was">Today: \u201cTexts to my cell, mostly after 9pm\u201d<\/span>Tomorrow: your customers open this and tap Repeat last order\./);
  assert.match(html.foundation, /An invented example, with your name on it/);
  // three lines of the last order and "and 2 more", so the one suggestion fits the phone's window above the button
  // (assets/hubricon.css pins both; `node scripts/demo-still.mjs --names` measures them in every trade)
  assert.equal((html.foundation.match(/<ul class="or-lines">([\s\S]*?)<\/ul>/)[1].match(/<li/g) || []).length, 3);
  assert.match(html.foundation, /data-more>and 2 more<\/button>/);
  assert.match(html.foundation, /class="or-suggest">Places like yours also order fryer oil\./);
  // the glide to the slipping branch, and the note Hubris wrote to it, signed in their name
  assert.equal(frayedOf(VIEW.tree), "Acme Foods");
  assert.match(html.attack, /data-glide data-w="694" data-h="603" data-to="[\d.]+ [\d.]+ [\d.]+ [\d.]+"/);
  assert.match(html.attack, /<figcaption class="dm-glide-note"><article class="dm-note"><p class="ow-tag">ACCOUNT SLIPPING<\/p><p class="dm-note-to">To Acme Foods<\/p>/);
  assert.match(html.attack, /<blockquote class="dm-note-w">Hi, it&#39;s Rosa, Trinity Produce Co\. Your usual order hasn&#39;t come in yet this week\./);
  assert.match(html.attack, /IN THE SAMPLE FILE · AN INVENTED EXAMPLE/);
  // the old price and the late payer, each with its note
  assert.match(html.defense, /IN THE SAMPLE FILE · AN INVENTED EXAMPLE[\s\S]*To Cedar Creek Café[\s\S]*your prices are still last year&#39;s[\s\S]*To Northside Grill[\s\S]*past their terms/);
  assert.match(html.defense, /It goes out from your own email address, inside the rules you set\./);
  assert.equal((html.proof.match(/<svg/g) || []).length, 2, "the rosette in ink, and again with its blue thread");
  assert.match(html.proof, /When a call lands, its rosette gains the blue thread\./, "the sample's calls are still waiting: said as what landing looks like");
  assert.match(html.ai, /<h2 id="dm-llm-h">Ask from ChatGPT or Claude<\/h2><ul class="dm-chips"><li>Claude<\/li><li>ChatGPT<\/li><li>and others<\/li><\/ul>/);
  assert.doesNotMatch(html.ai, /When it's ready|will be able|hbr_mcp_|claude mcp add/);
  // their own file: the notes to their own accounts, said as theirs
  const mine = demoStage(at("attack"), ctx({ figures: OWN_F }));
  assert.match(mine, /IN THE FILE YOU SENT[\s\S]*To Lone Star Grill[\s\S]*<blockquote class="dm-note-w">Hi, it&#39;s Rosa/);
  assert.ok(!mine.includes("AN INVENTED EXAMPLE"));
  // Their morning: in their names, said as a picture of the sample
  assert.match(html.morning, /<h1 class="dm-h" id="dm-morning-h">Rosa, here&#39;s your morning\.<\/h1>/);
  assert.deepEqual([...html.morning.matchAll(/<li style="--i:\d">([^<]+)<\/li>/g)].map((m) => m[1]), [
    "Orders came in overnight. Your customers typed them, on their phones.",
    "Acme Foods heard from you before they were gone.",
    "Cedar Creek Café&#39;s next invoice has this year&#39;s prices.",
    "Maria gets three hours a day back.",
    "You check one screen with your coffee. Hubris did the rest.",
  ]);
  assert.match(html.morning, /A picture of a morning with Hubris running, on the sample file · An invented example/);
  assert.doesNotMatch(demoStage(at("morning"), ctx({ answers: {} })), /gets .* a day back/, "nobody named: no line about them");
  // The price: everything it builds, for one figure
  assert.match(html.price, /EVERYTHING HUBRIS BUILDS FOR YOU[\s\S]*Your ordering page[\s\S]*Your AI/);
  assert.match(html.price, /<p class="dm-price-v">\$1,000<\/p><p class="dm-price-u">a month<\/p>/);
  assert.doesNotMatch(html.price, /a year|times|estimate/i);
  // The money back: the promise in the band, then the four stops of the terms
  assert.match(html.guarantee, /<div class="hb-band dm-promise">[\s\S]*If our first 30 days don&#39;t make you <span class="ow-money">\$1,000<\/span>, you get your <span class="ow-money">\$1,000<\/span> back\./);
  assert.deepEqual([...html.guarantee.matchAll(/<li style="--i:\d"><span class="dm-time-dot" aria-hidden="true"><\/span><p class="ow-tag">([^<]+)<\/p>/g)].map((m) => m[1]), ["TODAY", "DAYS 1 TO 30", "30 DAYS AFTER EACH", "BY DAY 75"]);
  // the cost of waiting: the one line, alone, from what they said
  assert.equal(html.waiting.replace(/^[\s\S]*?(<div class="dm-alone">)/, "$1").replace(/<\/div>$/, ""), `<div class="dm-alone"><p>Every week without it, Maria spends three hours a day typing orders, and the accounts going quiet stay quiet.</p></div>`);
  // the close: their business in the welcome, the three steps, the charge line, and their setup screen
  assert.match(html.setup, /<h1 class="dm-h" id="dm-close-h">Welcome, Trinity Produce Co\.<\/h1>/);
  assert.match(html.setup, /<h1 class="ow-welcome">Welcome, Trinity Produce Co\.<\/h1>/);
  assert.match(demoStage(at("setup"), ctx({ who: { business: "Acme Foods" } })), /id="dm-close-h">Welcome, Acme Foods\.<\/h1>/, "one full stop, whatever the name ends with");
  assert.ok(html.setup.includes(`<p class="dm-charge">`), "the charge line under the price");
  for (const [shows, h] of Object.entries(html)) assert.doesNotMatch(h, /pay nothing|nothing is charged until|no clients|not a client|not a result/i, `${shows}: nothing untrue`);
});

test("the presenter: the steps with the current one marked, the minutes, the line, who it's for, the discovery fields", () => {
  const strip = presenterStrip(at("attack"), ctx({ left: "6 min left", askWho: true }));
  assert.equal((strip.match(/<li class="dm-step/g) || []).length, STEPS.length);
  assert.match(strip, /<li class="dm-step is-here" aria-current="step"><span class="mono-n">3<\/span>What Hubris builds <span class="dm-beat">2 of 5<\/span><\/li>/);
  assert.equal((strip.match(/dm-step is-done/g) || []).length, 2);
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
  for (const c of ["data-answer", "data-who", "data-step-by", "data-save-answers", "data-clear", "data-glide", "data-rosette", "data-say", "data-left", "data-saved"]) assert.ok(app.includes(`[${c}]`) || app.includes(`"${c}"`) || app.includes(c), `assets/demo-app.js handles ${c}`);
  assert.match(app, /if \(calm \|\| !arrived\) svg\.setAttribute\("viewBox"/, "less motion asked for: the camera cuts");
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
