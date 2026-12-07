// The demo at hubricon.com/demo (docs/build/SPEC.md section 14.4; built around the offer on the founder's word of
// 2026-12-07): the seven steps in the Meet's order, the offer stacked one piece per screen with what each is worth,
// the price against the whole of it, the money back, the presenter's window, and the discovery answers kept for
// the learning room. Every prospect, figure and answer here is invented; the sample is Henderson Supply's made-up data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BEATS, DISCOVERY, PROSPECT, STEPS, WAGE_USD, WORK_DAYS, answersOf, demoTree, figuresFor, fill, greyRootOf, move, prospectOf, rangeSay, readAnswers, replaceMonthly, sayFor, stackOf, waitingSay } from "./demo.js";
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

test("seven steps in the Meet's order, twenty minutes, the offer built over five screens", () => {
  assert.deepEqual(STEPS.map((s) => s.title), ["Frame", "Discovery", "The offer", "The price", "The money back", "The cost of waiting", "The close"]);
  assert.equal(STEPS.reduce((n, s) => n + (s.minutes ?? 0), 0), 20);
  assert.deepEqual(BEATS.map((b) => b.shows), ["open", "listen", "foundation", "attack", "defense", "proof", "ai", "price", "guarantee", "waiting", "setup"]);
  assert.equal(move(0, -1), 0, "never before the first screen");
  assert.equal(move(BEATS.length - 1, 1), BEATS.length - 1, "never past the last");
  assert.equal(move(2, 1), 3);
  assert.equal(leftSay(at("listen"), 0, 30_000), "5 min left");
  assert.equal(leftSay(0, 0, 150_000), "2 min over");
  assert.equal(leftSay(at("waiting"), 0, 0), "One line.");
});

test("the Foundation pays for itself from the answers just typed", () => {
  // the spec's own example: $499 for Fresho and three hours a day of typing orders is about $1,800 a month
  assert.equal(replaceMonthly(SAID), Math.round((49900 + 3 * WAGE_USD * WORK_DAYS * 100) / 10000) * 10000);
  assert.equal(replaceMonthly(SAID), 180000);
  assert.equal(replaceMonthly({ ...SAID, wage: "30" }), 250000, "Hagen can change the hourly figure");
  assert.equal(replaceMonthly({ toolMonthly: "$300" }), 30000, "a price alone is not an estimate");
  assert.equal(replaceMonthly({ tool: "Fresho" }), null);
  assert.equal(sayFor(at("foundation"), SAID, SAMPLE_F, WHO), "First, the Foundation. Your customers reorder from their phone in two taps, so nobody types an order again. You pay $499 for Fresho and Maria spends three hours a day on orders. That's about $1,800 a month this replaces.");
  assert.equal(sayFor(at("foundation"), {}, SAMPLE_F, WHO), SCRIPT.foundation.missing, "nothing typed yet: the line without the figure");
});

test("the stack: each piece with what it's worth a year, the sample's figures said as the sample's, rounded down", () => {
  const st = stackOf(SAID, SAMPLE_F);
  assert.deepEqual(st.rows.map((r) => r.key), ["foundation", "attack", "defense", "proof", "ai"]);
  assert.deepEqual(st.rows.map((r) => r.at), [0, 1, 2, 3, 4]);
  assert.deepEqual(st.rows[0].yearly, { low: 2160000, high: 2160000 }, "$1,800 a month is $21,600 a year");
  assert.equal(st.rows[0].from, "From what you told me");
  assert.equal(rangeSay(st.rows[1].yearly), "$24,300 to $54,000 a year", "the sample's slipping and lapsed accounts");
  assert.equal(rangeSay(st.rows[2].yearly), "$3,900 to $7,800 a year", "the sample's stale prices and slow payer");
  for (const r of st.rows.slice(1, 3)) assert.equal(r.from, "In the sample file · An invented example");
  for (const r of st.rows) if (r.yearly) assert.ok(r.yearly.low % 10000 === 0 && r.yearly.high % 10000 === 0, `${r.key} on whole $100s`);
  assert.equal(st.rows[3].yearly, null, "the proof carries no figure");
  assert.equal(rangeSay(st.worth), "$49,800 to $83,400 a year", "the whole is exactly the rows shown");
  assert.equal(st.times, 4, "$49,800 is about four times $12,000");
  assert.equal(st.own, false);
  // their own file: its finds, and what its total holds past them as one more row, with the defense row shown
  const own = stackOf(SAID, OWN_F);
  assert.deepEqual(own.rows.map((r) => r.key), ["foundation", "attack", "defense", "more", "proof", "ai"]);
  assert.equal(own.rows.find((r) => r.key === "more").at, 2, "the rest of the file arrives with defense");
  assert.equal(rangeSay(own.rows[1].yearly), "$9,000 to $18,000 a year");
  assert.equal(own.rows[1].from, "In the file you sent");
  assert.equal(rangeSay(own.worth), "$52,600 to $69,600 a year");
  // nothing typed and no file: the pieces, no figure, and no multiple claimed
  const none = stackOf({}, null);
  assert.equal(none.worth, null);
  assert.equal(none.times, null);
  assert.equal(stackOf({ toolMonthly: "499" }, null).times, null, "under twice the price, no multiple is said");
});

test("their tool grows in as the grey root, in place of the sample's", () => {
  assert.deepEqual(SAMPLE.tree.grey.map((g) => g.label), ["FRESHO · $499/MO"], "the sample's own");
  assert.deepEqual(greyRootOf({ tool: "Pepper", toolMonthly: "300" }), { key: "tool:Pepper", label: "PEPPER · $300/MO", monthly: 300 });
  assert.deepEqual(demoTree(SAMPLE.tree, {}).grey, [], "no grey root until Hagen types it");
  assert.equal(greyRootOf({ tool: "Pepper" }), null, "a tool without its cost is not a root yet");
});

test("the script's lines are filled from what was typed and found, and fall back when a figure is missing", () => {
  assert.equal(fill("Hi {first}.", { first: "Rosa" }), "Hi Rosa.");
  assert.equal(fill({ say: "In {source}: {attack}.", missing: "No figure." }, { source: "x" }), "No figure.");
  assert.equal(fill("Hi {first}.", {}), null);
  assert.equal(sayFor(at("attack"), SAID, SAMPLE_F, WHO), "Second, attack. Hubris learns how often each account orders, flags the one that's slipping, and goes after the ones that went quiet. In the sample, an invented distributor: $24,300 to $54,000 a year.");
  assert.equal(sayFor(at("attack"), SAID, OWN_F, WHO).endsWith("In the file you sent: $9,000 to $18,000 a year."), true);
  assert.equal(sayFor(at("defense"), SAID, OWN_F, WHO), SCRIPT.defense.missing, "no defense find in their file: no figure said");
  assert.equal(sayFor(at("price"), SAID, SAMPLE_F, WHO), "Add it up: $49,800 to $83,400 a year, and that's an estimate from the sample, an invented distributor. It's $1,000 a month.");
  assert.equal(sayFor(at("price"), {}, null, WHO), "It's $1,000 a month.");
  assert.equal(sayFor(at("waiting"), SAID, OWN_F, WHO), "Each week these accounts stay quiet, about $780 in orders doesn't come back.");
  assert.equal(waitingSay(OWN_F), "Each week these accounts stay quiet, about $780 in orders doesn't come back.");
  // the money back is said as the terms say it (docs/build/SPEC.md section 0.6), never as "pay nothing"
  assert.equal(sayFor(at("guarantee")), `And here's the part I like best. If our first ${MONEY_BACK_DAYS} days don't make you $1,000, you get your $1,000 back. Automatically. You don't have to ask. Leave any time, and take everything with you.`);
  assert.match(sayFor(at("setup")), /The first \$1,000 is charged today, and if our first 30 days don't prove \$1,000 on your own numbers, it comes back to you automatically\.$/);
  for (let i = 0; i < BEATS.length; i++) {
    const line = sayFor(i, SAID, SAMPLE_F, WHO);
    assert.ok(line, `${BEATS[i].shows}: a line to say`);
    assert.doesNotMatch(line, /\{\w+\}|undefined|null|NaN/, `${BEATS[i].shows}: every brace filled`);
    assert.doesNotMatch(line, /pay nothing|\$0\b|nothing is charged until|your business(?! use)/i, `${BEATS[i].shows}: nothing untrue`);
  }
  // discovery's next line is the first question not yet answered; the hourly figure has a default and is never asked
  assert.equal(sayFor(at("listen"), {}), DISCOVERY[0].q);
  assert.equal(sayFor(at("listen"), { accounts: "60", worth: "24000", lost: "In March", how: "Texts" }), "How's that working for you?");
  const all = Object.fromEntries(DISCOVERY.filter((d) => d.key !== "wage").map((d) => [d.key, "x"]));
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
  assert.match(html.listen, /<div class="dm-said-i is-said" data-said="toolMonthly"><dt>Its cost a month<\/dt><dd>\$499<\/dd><\/div>/);
  assert.match(html.listen, /<div class="dm-said-i" data-said="lost"><dt>[^<]+<\/dt><dd><\/dd><\/div>/);
  assert.ok(!html.listen.includes('data-said="wage"'), "the hourly figure is Hagen's, not theirs");
  // The offer: one more row per screen, the newest marked, and the running total counting up from the one before
  const rows = (h) => (h.match(/<li class="dm-row/g) || []).length;
  assert.deepEqual(["foundation", "attack", "defense", "proof", "ai"].map((k) => rows(html[k])), [1, 2, 3, 4, 5]);
  assert.match(html.foundation, /<li class="dm-row is-new" data-row="foundation">[\s\S]*<span class="ow-money">about \$1,800<\/span><small>a month · \$21,600 a year<\/small>/);
  assert.match(html.attack, /data-count data-to="4590000 7560000" data-from="2160000 2160000">\$45,900 to \$75,600<\/span>/);
  assert.match(html.defense, /\$49,800 to \$83,400<\/span>/);
  assert.match(html.proof, /<li class="dm-row is-new" data-row="proof">[\s\S]*<p class="dm-row-v is-included">Included<\/p>/);
  assert.match(html.attack, /An estimate, from what you told me and the sample file, an invented example\./);
  assert.match(html.foundation, /An estimate, from what you told me\./);
  // their pictures: the ordering page in a phone, the glide to the slipping branch, the finds, the rosette, their AI
  assert.match(html.foundation, /<figure class="dm-phone">[\s\S]*class="or"[\s\S]*An invented example, with your name on it/);
  assert.equal(frayedOf(VIEW.tree), "Acme Foods");
  assert.match(html.attack, /data-glide data-w="694" data-h="603" data-to="[\d.]+ [\d.]+ [\d.]+ [\d.]+"/);
  assert.match(html.attack, /ACCOUNT SLIPPING · AN INVENTED EXAMPLE/);
  assert.match(html.defense, /IN THE SAMPLE FILE · AN INVENTED EXAMPLE[\s\S]*PRICE LEFT BEHIND/);
  assert.equal((html.proof.match(/<svg/g) || []).length, 2, "the rosette in ink, and again with its blue thread");
  assert.match(html.proof, /When a call lands, its rosette gains the blue thread\./, "the sample's calls are still waiting: said as what landing looks like");
  assert.match(html.ai, /<h2 id="dm-llm-h">Connect your LLM<\/h2><ul class="dm-chips"><li>Claude<\/li><li>ChatGPT<\/li><li>and others<\/li><\/ul>/);
  assert.doesNotMatch(html.ai, /When it's ready|will be able|hbr_mcp_|claude mcp add/);
  // their own file: its finds, said as theirs
  const mine = demoStage(at("attack"), ctx({ figures: OWN_F }));
  assert.match(mine, /IN THE FILE YOU SENT[\s\S]*Lone Star Grill/);
  assert.ok(!mine.includes("AN INVENTED EXAMPLE"));
  // The price: the whole against $1,000 a month, and the multiple at the low end
  assert.match(html.price, /data-count data-to="4980000 8340000">\$49,800 to \$83,400<\/span>/);
  assert.match(html.price, /<p class="dm-price-v">\$1,000<\/p><p class="dm-price-u">a month<\/p>/);
  assert.match(html.price, /At the low end, about <b>4 times<\/b> what it costs\./);
  // The money back: the promise in the band, then the four stops of the terms
  assert.match(html.guarantee, /<div class="hb-band dm-promise">[\s\S]*If our first 30 days don&#39;t make you <span class="ow-money">\$1,000<\/span>, you get your <span class="ow-money">\$1,000<\/span> back\./);
  assert.deepEqual([...html.guarantee.matchAll(/<li style="--i:\d"><span class="dm-time-dot" aria-hidden="true"><\/span><p class="ow-tag">([^<]+)<\/p>/g)].map((m) => m[1]), ["TODAY", "DAYS 1 TO 30", "30 DAYS AFTER EACH", "BY DAY 75"]);
  // the cost of waiting: the one line, alone, and whose figure it is
  assert.match(html.waiting, /<div class="dm-alone"><p>Each week these accounts stay quiet, about <span class="ow-money">\$1,620<\/span> in orders doesn&#39;t come back\.<\/p><p class="dm-src">In the sample file · An invented example<\/p><\/div>/);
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
  assert.match(strip, /<li class="dm-step is-here" aria-current="step"><span class="mono-n">3<\/span>The offer <span class="dm-beat">2 of 5<\/span><\/li>/);
  assert.equal((strip.match(/dm-step is-done/g) || []).length, 2);
  assert.match(strip, /<p class="dm-left" data-left>6 min left<\/p>/);
  assert.match(strip, /<p class="dm-say" data-say>Second, attack\./);
  for (const d of DISCOVERY) assert.ok(strip.includes(`name="${d.key}"`), `the ${d.label} field`);
  for (const p of PROSPECT) assert.ok(strip.includes(`name="${p.key}"`) && strip.includes("data-who"), `the ${p.label} field`);
  assert.match(strip, /name="business" value="Trinity Produce Co\."/, "who it's for stays typed");
  assert.match(strip, /name="tool" value="Fresho"/, "what was typed stays typed");
  assert.match(strip, /No file from them: the sample&#39;s figures, \$28,000 to \$61,000 a year, an invented distributor\./);
  assert.match(presenterStrip(0, ctx({ figures: OWN_F })), /Their own file: \$31,000 to \$48,000 a year\./);
  assert.match(strip, /Hours at \$20 an hour over 22 working days a month\./);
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
  assert.ok(learned.some((d) => d.who === "Trinity Produce Co." && d.question === "How do your restaurants place orders today?" && d.answer === "Texts to my cell, mostly after 9pm."));

  assert.equal((await post({ demoDone: { meet: meet.id, answers: [{ question: "What's your bank password?", answer: "no" }] } })).status, 422);
  assert.equal((await post({ demoDone: { meet: meet.id, answers: [answers[0], answers[0]] } })).status, 422, "each question once");
  assert.equal((await post({ demoDone: { meet: meet.id, answers: [{ ...answers[0], answer: "x".repeat(301) }] } })).status, 422);
  assert.equal((await post({ demoDone: { meet: "00000000-0000-4000-a000-000000000999", answers } })).status, 404);
  assert.equal(store.state.events.filter((e) => e.kind === "demo_done").length, 1, "a refused save writes nothing");
  assert.equal(readAnswers([]), null);
});
