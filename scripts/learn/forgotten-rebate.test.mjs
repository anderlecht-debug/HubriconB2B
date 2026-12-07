// The Forgotten Rebate (/learn/forgotten-rebate), the master build plan's fifth distributor course: Henderson
// Supply runs through every lesson as the worked example, every figure is Hubris's own reading of it and says it
// is invented, the worksheet agrees with Hubris on the same bills, a rebate stays a move Hubris makes inside the
// business (it writes to no supplier), and the course ends with the line the plan gives it and the "See my
// numbers" button.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { figures } from "./forgotten_rebate.mjs";
import { RULES, WORTH } from "../../lib/rules.js";
import { MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS, moveOf } from "../../lib/agent.js";
import { GRADING } from "../../lib/calls.js";
import { messageFor } from "../../lib/outreach.js";
import { COURSES } from "../../lib/learn.js";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const bytes = (p) => readFileSync(new URL(p, root));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const shaText = (p) => sha(Buffer.from(bytes(p).toString("binary").replace(/\r\n/g, "\n"), "binary"));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const data = JSON.parse(read("data/learn-forgotten-rebate.json"));
const page = read("learn/forgotten-rebate.html");
const card = read("learn/forgotten-rebate-card.html");
const library = JSON.parse(read("data/library.json"));
const setup = JSON.parse(read("scripts/fixtures/henderson/MADE-UP-henderson-setup.json"));
const SUPPLIER = "GULF COAST POULTRY";
const quarter = (name) => data.quarters.find((q) => q.name === name);

test("the figures are Hubris's own reading of Henderson Supply's invented bills, and current", () => {
  assert.deepEqual(data, JSON.parse(JSON.stringify(figures)), "data/learn-forgotten-rebate.json is stale: run node scripts/learn/forgotten_rebate.mjs, then node scripts/build-pages.mjs");
  assert.match(data.about, /invented/);
  // the one tier the owner told Hubris about, as the setup holds it
  const t = setup.rebates[0];
  assert.deepEqual([data.tier.supplier, data.tier.threshold_cents, data.tier.rate, data.tier.since], [t.supplier, t.quarter_threshold_usd * 100, t.rate, t.since]);
  // one quarter forgotten, one credited, one still open
  assert.deepEqual(data.quarters.filter((q) => q.state === "unclaimed").map((q) => q.name), [data.forgotten]);
  assert.deepEqual(data.quarters.filter((q) => q.state === "credited").map((q) => q.name), [data.claimed]);
  const q3 = quarter(data.forgotten), q2 = quarter(data.claimed);
  assert.equal(q3.find.rule, "REBATE");
  assert.ok(q3.spent_cents >= data.tier.threshold_cents && q2.spent_cents >= data.tier.threshold_cents, "both reached the tier");
  assert.equal(q2.credit.cents, Math.round(q2.spent_cents * data.tier.rate), "the credit that came is the rate on the whole quarter");
  assert.ok(q2.credit_days <= data.rules.days, "inside the wait");
  assert.equal(data.open.state, "still open");
  assert.ok(data.open.spent_cents < data.tier.threshold_cents);
  // no deposit from the supplier, and the credit not yet taken off a payment
  assert.equal(data.deposits, 0);
  assert.ok(data.paid_since.bills > 0);
  // the yardstick: no credit in the last thirty days, so the measure credits nothing
  assert.equal(data.measured.credited_cents, 0);
  assert.equal(data.measured.landed, false);
  assert.equal(data.measured.q2_cents, q2.credit.cents, "the same measure reads the second quarter's credit");
});

test("the rule the course teaches is the rule Hubris runs, and a rebate stays inside the business", () => {
  const r = data.rules;
  assert.equal(r.days, RULES.REBATE.days);
  assert.equal(r.says, RULES.REBATE.says);
  assert.deepEqual(r.worth, [WORTH.rebate.low, WORTH.rebate.high]);
  assert.equal(r.assumption, WORTH.rebate.assumption);
  assert.deepEqual([r.measure_days, r.stop_hours, r.floor_cents], [MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS, GRADING.floorCents]);
  // what the tier owes is written into the rule's code, not into RULES: hold the course to that code
  const defense = read("lib/defense.js");
  assert.ok(defense.includes("if (spent < t.quarter_threshold_usd * 100) continue;"), "a quarter under its tier owes nothing");
  assert.ok(defense.includes("const owed = Math.round(spent * t.rate);"), "the rate on the whole quarter");
  // Hubris writes to no supplier and no buyer about a rebate: the course says the claim is the owner's to send
  assert.equal(moveOf({ kind: "rebate", who: SUPPLIER }).kind, "internal");
  assert.equal(messageFor({ kind: "rebate", who: SUPPLIER }, { business: "Henderson Supply" }), null);
  assert.equal(data.call.kind, "internal");
  assert.match(text(page), /The claim itself is the owner's to send\./);
  assert.doesNotMatch(text(page), /Hubris(?:'s)? (?:writes|sends|emails|calls) (?:to )?(?:the )?(?:supplier|rep)\b/);
  // the page prints the figures from the data, never typed: each rule's figure is a fill
  for (const key of ["learn_fr_days", "learn_fr_rate", "learn_fr_tier", "learn_fr_stop_hours", "learn_fr_measure_days", "learn_fr_assumption"]) {
    assert.ok(page.includes(`data-fill="${key}"`), key);
  }
  const q3 = quarter(data.forgotten);
  assert.ok(page.includes(`data-fill="learn_fr_q3_worth">${"$" + Math.floor(q3.find.low_cents / 100).toLocaleString("en-US")}<`), "the worth is the data's, rounded down as Hubris prints it");
  assert.ok(page.includes(`data-fill="learn_fr_q3_detail">${q3.find.detail}<`), "Hubris's own line for the find");
  assert.ok(page.includes(`data-fill="learn_fr_feed_out">${data.call.feed_out}<`), "the feed's own line once the call is out");
});

test("the worksheet was checked against Hubris on the same bills, and has not moved since", () => {
  const stamp = JSON.parse(read("scripts/learn/forgotten-rebate.stamp.json"));
  const rerun = "run: uv run --no-project --with openpyxl --with formulas python scripts/learn/forgotten_rebate_template.py";
  assert.equal(stamp.file, "learn/files/hubricon-forgotten-rebate.xlsx");
  assert.ok(existsSync(new URL(stamp.file, root)));
  assert.equal(stamp.file_sha256, sha(bytes(stamp.file)), `the worksheet changed without being re-checked; ${rerun}`);
  assert.equal(stamp.generator_sha256, shaText("scripts/learn/forgotten_rebate_template.py"), `the generator changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.data_sha256, shaText("data/learn-forgotten-rebate.json"), `the example changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.bills, shaText("scripts/fixtures/henderson/MADE-UP-henderson-supplier-bills.csv"), `the bills changed; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.setup, shaText("scripts/fixtures/henderson/MADE-UP-henderson-setup.json"), `the setup changed; ${rerun}`);
  assert.deepEqual(stamp.rules, data.rules, "the worksheet's rule cell is Hubris's rule");
  assert.deepEqual(stamp.tier, data.tier, "the worksheet's example tier is the setup's");
  // what the recalculated sheet said, against Hubris's reading
  const rows = stamp.checked.filter((g) => g.supplier === SUPPLIER);
  assert.deepEqual(rows.map((g) => g.starts), data.quarters.map((q) => q.start));
  const STATE = { "before the tier": "Before the tier", credited: "Credited", unclaimed: "No credit", "still open": "Still open" };
  rows.forEach((g, i) => {
    const q = data.quarters[i];
    assert.equal(g.state, STATE[q.state], q.name);
    assert.equal(Math.round(g.bought * 100), q.spent_cents, `${q.name}: bought`);
  });
  const q3 = rows[data.quarters.findIndex((q) => q.name === data.forgotten)];
  assert.equal(Math.round(q3.worth * 100), quarter(data.forgotten).find.low_cents, "the worth");
  assert.equal(Math.round(q3.owed * 100), quarter(data.forgotten).owed_cents, "what the tier owes");
  const q2 = rows[data.quarters.findIndex((q) => q.name === data.claimed)];
  assert.equal(Math.round(q2.credit * 100), quarter(data.claimed).credit.cents, "the credit that came");
  for (const s of data.suppliers.filter((x) => !x.tier)) {
    const g = stamp.checked.find((x) => x.supplier === s.name);
    assert.equal(g.state, "No tier told", s.name);
    assert.equal(Math.round(g.bought * 100), s.spent_cents, s.name);
  }
  const course = page.slice(page.indexOf('<div class="course-wrap'), page.indexOf("<!-- build:foot -->"));
  const links = [...course.matchAll(/href="(\/learn\/files\/[^"]+)"/g)].map(([, h]) => h);
  assert.ok(links.length >= 9, "the worksheet under every lesson and in the lesson list");
  for (const href of links) assert.equal(href, `/${stamp.file}`, "every link in the course is the checked worksheet");
});

test("Henderson Supply runs through every lesson, and every figure says it is invented", () => {
  const lessons = [...page.matchAll(/<article class="lesson" id="([^"]+)"[\s\S]*?<\/article>/g)];
  const entry = library.courses.find((c) => c.slug === "forgotten-rebate");
  assert.deepEqual(lessons.map(([, id]) => id), entry.lessons.map((l) => l.id), "the page's lessons are the library's");
  assert.equal(lessons.length, 8);
  assert.equal(entry.status, "live");
  assert.equal(entry.fees, false);
  assert.equal(library.courses.findIndex((c) => c.slug === "forgotten-rebate"), 4, "fifth on the shelf");
  // a lesson's id is unique across every course, so a link to one never lands on another
  const ids = library.courses.flatMap((c) => (c.lessons ?? []).map((l) => l.id).filter(Boolean));
  assert.equal(new Set(ids).size, ids.length, "lesson ids are unique across the shelf");
  for (const [whole, id] of lessons) {
    // each lesson answers one question: its lede asks it
    const lede = text(whole.match(/<p class="lede">[\s\S]*?<\/p>/)[0]);
    assert.match(lede, /\?/, `${id}: the lede asks the lesson's question`);
    assert.ok(lede.startsWith(entry.lessons.find((l) => l.id === id).question), `${id}: the lede asks the library's question`);
    assert.match(whole, /class="tpl"[\s\S]*href="\/learn\/files\/hubricon-forgotten-rebate\.xlsx"/, `${id}: the worksheet under the lesson's head`);
    assert.match(whole, /Henderson|Gulf Coast Poultry/, `${id}: the worked example runs through it`);
  }
  assert.ok(entry.lessons.some((l) => /^Do it tonight: your own rebate tiers$/.test(l.title)), "the do-it-tonight lesson");
  assert.match(entry.lessons.at(-1).title, /^Claiming the rebate from the supplier/, "the last lesson is the claim");
  for (const [f] of page.matchAll(/<figure[\s\S]*?<\/figure>/g)) assert.match(f, /<span class="label label-box">An invented example<\/span>/);
  for (const [w] of page.matchAll(/<div class="worked">[\s\S]*?<\/div>/g)) assert.match(w, /<p class="source">An invented example/);
  // no dollar figure or percentage of the example is typed: each is a fill (the generic check answers aside)
  const prose = text(page.replace(/<div class="check">[\s\S]*?<\/div>/g, "").replace(/<(\w+)\b[^>]*\bdata-fill="[^"]*"[^>]*>[^<]*<\/\1>/g, "FILL").replace(/<svg[\s\S]*?<\/svg>/g, ""));
  for (const [m] of prose.matchAll(/\$\d(?:[\d,]*\d)?(?:\.\d+)?/g)) assert.equal(m, "$1,000", `${m} is typed; it must be a fill`);
  for (const [m] of prose.matchAll(/\d[\d.]*%/g)) assert.fail(`${m} is typed; it must be a fill`);
  // the chart draws the quarters in ink, the forgotten one blue and the open one in outline, nothing red or green
  const charts = [...page.matchAll(/<svg class="chart rebates"[\s\S]*?<\/svg>/g)].map(([s]) => s);
  assert.equal(charts.length, 2, "the supplier's quarters, wide and narrow");
  for (const s of charts) {
    assert.equal([...s.matchAll(/<rect class="ink fade"/g)].length, data.quarters.filter((q) => !["unclaimed", "still open"].includes(q.state)).length, "the quarters in ink");
    assert.equal([...s.matchAll(/class="bar-leak fade"/g)].length, 1, "the forgotten quarter, blue");
    assert.equal([...s.matchAll(/class="bar-open fade"/g)].length, 1, "the open quarter, in outline");
    // whole words: "credit" and "credited" are not colours
    assert.doesNotMatch(s, /\b(?:red|green)\b|#(?:e5|d9|dc|c0)[0-9a-f]{4}/i);
  }
});

test("the course ends with the plan's line and the See my numbers button; the rest of it sells nothing", () => {
  const end = page.match(/<section class="course-end"[\s\S]*?<\/section>/)[0];
  assert.equal(end, read("learn/account-rhythm.html").match(/<section class="course-end"[\s\S]*?<\/section>/)[0], "the same close as the first course");
  assert.equal(text(end).replace(" →", ""), "That's how to do it by hand. Or drop your file and Hubris does it in seconds. See my numbers");
  assert.ok(page.indexOf(end) > page.lastIndexOf("</article>"), "after the last lesson");
  assert.match(page, /<\/article>\s*<section class="course-end"/, "it follows the last lesson directly, so the sibling rule finds it");
  const lessons = page.slice(page.indexOf('<article class="lesson"'), page.lastIndexOf("</article>"));
  assert.doesNotMatch(lessons, /href="\/(apply|start|book)"|See my numbers|Book a Meet/, "nothing inside a lesson sells");
  const invite = page.match(/<aside class="invite"[\s\S]*?<\/aside>/)[0];
  assert.equal([...invite.matchAll(/<a\b/g)].length, 1);
  assert.match(text(invite), /reads your supplier bills this way/, "the invitation speaks of supplier bills");
});

test("the one page prints what the course prints, and the cover is the course's own rosette", () => {
  for (const [, key, shown] of card.matchAll(/data-fill="([a-z0-9_]+)">([^<]*)</g)) {
    const onCourse = page.match(new RegExp(`data-fill="${key}"[^>]*>([^<]*)<`));
    assert.ok(onCourse, `${key} is a figure the course prints`);
    assert.equal(shown, onCourse[1], key);
  }
  assert.equal(COURSES["forgotten-rebate"].card, "/learn/forgotten-rebate-card");
  const c = library.courses.find((x) => x.slug === "forgotten-rebate");
  assert.equal(c.cover, "rosette:forgotten-rebate");
  const rosette = page.match(/<path class="cv-engrave draw"[^>]*d="([^"]+)"/);
  assert.ok(rosette, "the trailer slot's cover is an engraved rosette");
  assert.ok(card.includes(rosette[1]), "the same rosette on the one page");
  for (const other of ["learn/account-rhythm.html", "learn/stale-price.html", "learn/small-drop.html", "learn/slow-payer.html"]) assert.ok(!read(other).includes(rosette[1]), `its own rosette, not ${other}'s`);
});
