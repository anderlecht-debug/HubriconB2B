// The Stale Price (/learn/stale-price), the master build plan's section 14.5: Henderson Supply runs through
// every lesson as the worked example, every figure is Hubris's own reading of it and says it is invented,
// the worksheet agrees with Hubris on the same lines and bills, and the course ends with the line the plan
// gives it and the "See my numbers" button.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { figures } from "./stale_price.mjs";
import { RULES, WORTH } from "../../lib/rules.js";
import { DEFAULT_RULES } from "../../lib/house_rules.js";
import { COURSES } from "../../lib/learn.js";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const bytes = (p) => readFileSync(new URL(p, root));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const shaText = (p) => sha(Buffer.from(bytes(p).toString("binary").replace(/\r\n/g, "\n"), "binary"));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const data = JSON.parse(read("data/learn-stale-price.json"));
const page = read("learn/stale-price.html");
const card = read("learn/stale-price-card.html");
const library = JSON.parse(read("data/library.json"));
const NAMES = ["Cedar Creek Café", "Pecan Street Kitchen", "Trinity Taqueria"];

test("the figures are Hubris's own reading of Henderson Supply's invented invoices and bills, and current", () => {
  assert.deepEqual(data, JSON.parse(JSON.stringify(figures)), "data/learn-stale-price.json is stale: run node scripts/learn/stale_price.mjs, then node scripts/build-pages.mjs");
  assert.match(data.about, /invented/);
  assert.deepEqual(data.accounts.map((a) => a.name).sort(), [...NAMES].sort(), "the three accounts left on last year's prices");
  for (const a of data.accounts) {
    assert.equal(a.find.rule, "STALE_PRICE_COST", `${a.name}: with bills, Hubris reads it against cost`);
    assert.equal(a.by_others.rule, "STALE_PRICE", `${a.name}: and against the other accounts from invoices alone`);
    assert.deepEqual([a.find.low_cents, a.find.high_cents], [a.by_cost.low_cents, a.by_cost.high_cents]);
    assert.equal(a.house.needs_yes, true, `${a.name}: a rise over the house rule waits for the owner`);
  }
  assert.equal(data.healthy.find, null, "Joe's Diner kept up");
  assert.equal(data.total.low_cents, data.accounts.reduce((s, a) => s + a.find.low_cents, 0));
});

test("the rules the course teaches are the rules Hubris runs", () => {
  const r = data.rules;
  assert.deepEqual([r.months, r.others_rose], [RULES.STALE_PRICE.months, RULES.STALE_PRICE.othersRose]);
  assert.deepEqual([r.months, r.cost_rose], [RULES.STALE_PRICE_COST.months, RULES.STALE_PRICE_COST.costRose]);
  // the window, the year and the floor are written into the two rules' code, not into RULES: hold the course to that code
  const firstrun = read("lib/firstrun.js"), defense = read("lib/defense.js");
  assert.ok(firstrun.includes(`dayNo(end) - dayNo(r.when) < ${r.window_days});`) && defense.includes(`dayNo(end) - dayNo(r.when) < ${r.window_days});`), "the last 90 days, in both rules");
  assert.ok(firstrun.includes(`dayNo(end) - dayNo(r.when) >= ${r.year_days});`), "the others' price a year ago");
  assert.ok(firstrun.includes(`if (perMonth < ${r.min_month_cents}) continue;`) && defense.includes(`if (perMonth < ${r.min_month_cents}) continue;`), "the floor a month, in both rules");
  assert.deepEqual(r.worth, [WORTH.stale_price.low, WORTH.stale_price.high]);
  assert.deepEqual([r.house_raise_pct, r.house_top], [DEFAULT_RULES.max_raise_without_asking_pct, DEFAULT_RULES.top_accounts_heads_up], "Henderson's house rules are the defaults the owner starts from");
  // the page prints them from the data, never typed: each rule's figure is a fill
  for (const key of ["learn_sp_months", "learn_sp_others_rose", "learn_sp_cost_rose", "learn_sp_window", "learn_sp_min_month", "learn_sp_worth_lo", "learn_sp_worth_hi", "learn_sp_house_why"]) {
    assert.ok(page.includes(`data-fill="${key}"`), key);
  }
  const cedar = data.accounts.find((a) => a.name === "Cedar Creek Café");
  assert.ok(page.includes(`data-fill="learn_sp_cedar_low">${"$" + Math.floor(cedar.find.low_cents / 100).toLocaleString("en-US")}<`), "Cedar Creek's worth is the data's, rounded down as Hubris prints it");
});

test("the worksheet was checked against Hubris on the same lines and bills, and has not moved since", () => {
  const stamp = JSON.parse(read("scripts/learn/stale-price.stamp.json"));
  const rerun = "run: uv run --no-project --with openpyxl --with formulas python scripts/learn/stale_price_template.py";
  assert.equal(stamp.file, "learn/files/hubricon-stale-price.xlsx");
  assert.ok(existsSync(new URL(stamp.file, root)));
  assert.equal(stamp.file_sha256, sha(bytes(stamp.file)), `the worksheet changed without being re-checked; ${rerun}`);
  assert.equal(stamp.generator_sha256, shaText("scripts/learn/stale_price_template.py"), `the generator changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.data_sha256, shaText("data/learn-stale-price.json"), `the example changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.invoices, shaText("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv"), `the invoices changed; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.bills, shaText("scripts/fixtures/henderson/MADE-UP-henderson-supplier-bills.csv"), `the bills changed; ${rerun}`);
  assert.deepEqual(stamp.rules, data.rules, "the worksheet's rule cells are Hubris's rules");
  // what the recalculated sheet said, against Hubris's reading
  for (const a of data.accounts) {
    const got = stamp.checked.accounts[a.name];
    assert.ok(got, a.name);
    assert.equal(got.against, "Your cost", a.name);
    assert.deepEqual([Math.round(got.low * 100), Math.round(got.high * 100)], [a.find.low_cents, a.find.high_cents], `${a.name}'s worth`);
    assert.ok(Math.abs(got.month_cost * 100 - a.by_cost.month_cents) < 1, `${a.name}: a month behind its cost`);
    assert.ok(Math.abs(got.month_others * 100 - a.by_others.month_cents) < 1, `${a.name}: a month behind the others`);
    for (const p of a.products) {
      const row = stamp.checked.prices[`${a.name} | ${p.code}`];
      assert.ok(row, `${a.name} | ${p.code}`);
      assert.equal(Math.round(row.price * 100), p.price_cents);
      assert.equal(row.state, "Behind both", `${a.name} | ${p.code}`);
    }
  }
  assert.equal(stamp.checked.accounts[data.healthy.name].against, "Kept up");
  const course = page.slice(page.indexOf('<div class="course-wrap'), page.indexOf("<!-- build:foot -->"));
  const links = [...course.matchAll(/href="(\/learn\/files\/[^"]+)"/g)].map(([, h]) => h);
  assert.ok(links.length >= 9, "the worksheet under every lesson and in the lesson list");
  for (const href of links) assert.equal(href, `/${stamp.file}`, "every link in the course is the checked worksheet");
});

test("Henderson Supply runs through every lesson, and every figure says it is invented", () => {
  const lessons = [...page.matchAll(/<article class="lesson" id="([^"]+)"[\s\S]*?<\/article>/g)];
  const entry = library.courses.find((c) => c.slug === "stale-price");
  assert.deepEqual(lessons.map(([, id]) => id), entry.lessons.map((l) => l.id), "the page's lessons are the library's");
  assert.equal(lessons.length, 8);
  assert.equal(entry.status, "live");
  assert.equal(library.courses.findIndex((c) => c.slug === "stale-price"), 1, "second on the shelf");
  for (const [whole, id] of lessons) {
    // each lesson answers one question: its lede asks it
    const lede = text(whole.match(/<p class="lede">[\s\S]*?<\/p>/)[0]);
    assert.match(lede, /\?/, `${id}: the lede asks the lesson's question`);
    assert.ok(lede.startsWith(entry.lessons.find((l) => l.id === id).question), `${id}: the lede asks the library's question`);
    assert.match(whole, /class="tpl"[\s\S]*href="\/learn\/files\/hubricon-stale-price\.xlsx"/, `${id}: the worksheet under the lesson's head`);
    assert.match(whole, /Henderson|Cedar Creek|Pecan Street|Trinity|Joe's Diner/, `${id}: the worked example runs through it`);
  }
  for (const [f] of page.matchAll(/<figure[\s\S]*?<\/figure>/g)) assert.match(f, /<span class="label label-box">An invented example<\/span>/);
  for (const [w] of page.matchAll(/<div class="worked">[\s\S]*?<\/div>/g)) assert.match(w, /<p class="source">An invented example/);
  // no dollar figure or percentage of the example is typed: each is a fill (the generic check answers aside)
  const prose = text(page.replace(/<div class="check">[\s\S]*?<\/div>/g, "").replace(/<(\w+)\b[^>]*\bdata-fill="[^"]*"[^>]*>[^<]*<\/\1>/g, "FILL").replace(/<svg[\s\S]*?<\/svg>/g, ""));
  for (const [m] of prose.matchAll(/\$\d(?:[\d,]*\d)?(?:\.\d+)?/g)) assert.equal(m, "$1,000", `${m} is typed; it must be a fill`);
  for (const [m] of prose.matchAll(/\d[\d.]*%/g)) assert.fail(`${m} is typed; it must be a fill`);
  // the charts draw the account's price in ink and the gap in blue, and nothing in red or green
  const svgs = [...page.matchAll(/<svg class="chart price"[\s\S]*?<\/svg>/g)].map(([s]) => s);
  assert.equal(svgs.length, 4, "the flour and the oil, wide and narrow");
  for (const s of svgs) {
    assert.match(s, /class="step draw"/, "the account's price, ink");
    assert.match(s, /class="leak"/, "the gap on the last day, blue");
    assert.doesNotMatch(s, /red|green|#(?:e5|d9|dc|c0)[0-9a-f]{4}/i);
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
  assert.match(text(invite), /reads every price this way/, "the invitation speaks of prices");
});

test("the one page prints what the course prints, and the cover is the course's own rosette", () => {
  for (const [, key, shown] of card.matchAll(/data-fill="([a-z0-9_]+)">([^<]*)</g)) {
    const onCourse = page.match(new RegExp(`data-fill="${key}"[^>]*>([^<]*)<`));
    assert.ok(onCourse, `${key} is a figure the course prints`);
    assert.equal(shown, onCourse[1], key);
  }
  assert.equal(COURSES["stale-price"].card, "/learn/stale-price-card");
  const c = library.courses.find((x) => x.slug === "stale-price");
  assert.equal(c.cover, "rosette:stale-price");
  const rosette = page.match(/<path class="cv-engrave draw"[^>]*d="([^"]+)"/);
  assert.ok(rosette, "the trailer slot's cover is an engraved rosette");
  assert.ok(card.includes(rosette[1]), "the same rosette on the one page");
  assert.ok(!read("learn/account-rhythm.html").includes(rosette[1]), "its own rosette, not the first course's");
});
