// The Small Drop (/learn/small-drop), the master build plan's third distributor course: Henderson Supply runs
// through every lesson as the worked example, every figure is Hubris's own reading of it and says it is
// invented, the worksheet agrees with Hubris on the same lines, bills and drive times, and the course ends
// with the line the plan gives it and the "See my numbers" button.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { figures } from "./small_drop.mjs";
import { RULES, WORTH } from "../../lib/rules.js";
import { DEFAULT_RULES } from "../../lib/house_rules.js";
import { MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../../lib/agent.js";
import { COURSES } from "../../lib/learn.js";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const bytes = (p) => readFileSync(new URL(p, root));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const shaText = (p) => sha(Buffer.from(bytes(p).toString("binary").replace(/\r\n/g, "\n"), "binary"));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const data = JSON.parse(read("data/learn-small-drop.json"));
const page = read("learn/small-drop.html");
const card = read("learn/small-drop-card.html");
const library = JSON.parse(read("data/library.json"));
const NAMES = ["Lakeview Snack Bar", "Rowlett Bait & Grill"];

test("the figures are Hubris's own reading of Henderson Supply's invented invoices, bills and drive times, and current", () => {
  assert.deepEqual(data, JSON.parse(JSON.stringify(figures)), "data/learn-small-drop.json is stale: run node scripts/learn/small_drop.mjs, then node scripts/build-pages.mjs");
  assert.match(data.about, /invented/);
  assert.deepEqual(data.accounts.map((a) => a.name), NAMES, "the two accounts whose drops cost more than they earn");
  for (const a of data.accounts) {
    assert.equal(a.find.rule, "SMALL_DROP");
    assert.equal(a.short, RULES.SMALL_DROP.of, `${a.name}: every one of its last six short`);
    assert.equal(a.house.go, true, `${a.name}: no house rule holds it, so it waits under Coming up`);
    assert.ok(a.rank > data.rules.house_top, `${a.name}: not one of the top accounts`);
  }
  assert.equal(data.contrast.find, null, "Joe's Diner pays its way");
  assert.equal(data.contrast.short, 0);
  assert.equal(data.total.low_cents, data.accounts.reduce((s, a) => s + a.find.low_cents, 0));
  // every other account's last six drops each earned more than its drive: the example is two small drops and no near miss
  assert.deepEqual(data.book.filter((b) => b.short > 0).map((b) => b.name).sort(), [...NAMES].sort());
  // the yardstick: nothing changed in the last thirty days, so the measure credits nothing
  assert.equal(data.measured.credited_cents, 0);
  assert.equal(data.measured.landed, false);
});

test("the rules the course teaches are the rules Hubris runs", () => {
  const r = data.rules;
  assert.deepEqual([r.of, r.under], [RULES.SMALL_DROP.of, RULES.SMALL_DROP.under]);
  assert.deepEqual(r.worth, [WORTH.small_drop.low, WORTH.small_drop.high]);
  assert.deepEqual([r.measure_days, r.stop_hours], [MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS]);
  assert.deepEqual([r.house_raise_pct, r.house_top], [DEFAULT_RULES.max_raise_without_asking_pct, DEFAULT_RULES.top_accounts_heads_up], "Henderson's house rules are the defaults the owner starts from");
  // a drive, a year and the shortfall are written into the rule's code, not into RULES: hold the course to that code
  const defense = read("lib/defense.js");
  assert.ok(defense.includes("const delivery = Math.round(a.drive_minutes * (setup.delivery.round_trip ? 2 : 1) * perMinute * 100);"), "a drive: minutes, there and back, at the minute's cost");
  assert.ok(defense.includes("const perYear = 365 / Math.max(1, median(os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when))));"), "deliveries a year: 365 over the middle gap");
  assert.ok(defense.includes("range(shortfall * perYear * (short.length / D.of), WORTH.small_drop)"), "worth: the shortfall, a year of drops, the share short");
  // the page prints them from the data, never typed: each rule's figure is a fill
  for (const key of ["learn_sd_of", "learn_sd_under", "learn_sd_per_minute", "learn_sd_worth_lo", "learn_sd_worth_hi", "learn_sd_house_top", "learn_sd_stop_hours", "learn_sd_measure_days"]) {
    assert.ok(page.includes(`data-fill="${key}"`), key);
  }
  const lake = data.accounts.find((a) => a.name === "Lakeview Snack Bar");
  assert.ok(page.includes(`data-fill="learn_sd_lake_low">${"$" + Math.floor(lake.find.low_cents / 100).toLocaleString("en-US")}<`), "Lakeview's worth is the data's, rounded down as Hubris prints it");
  assert.ok(page.includes(`data-fill="learn_sd_lake_detail">${lake.find.detail.replace(/&/g, "&amp;")}<`), "Hubris's own line for the find");
});

test("the worksheet was checked against Hubris on the same lines, bills and drive times, and has not moved since", () => {
  const stamp = JSON.parse(read("scripts/learn/small-drop.stamp.json"));
  const rerun = "run: uv run --no-project --with openpyxl --with formulas python scripts/learn/small_drop_template.py";
  assert.equal(stamp.file, "learn/files/hubricon-small-drop.xlsx");
  assert.ok(existsSync(new URL(stamp.file, root)));
  assert.equal(stamp.file_sha256, sha(bytes(stamp.file)), `the worksheet changed without being re-checked; ${rerun}`);
  assert.equal(stamp.generator_sha256, shaText("scripts/learn/small_drop_template.py"), `the generator changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.data_sha256, shaText("data/learn-small-drop.json"), `the example changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.invoices, shaText("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv"), `the invoices changed; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.bills, shaText("scripts/fixtures/henderson/MADE-UP-henderson-supplier-bills.csv"), `the bills changed; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.setup, shaText("scripts/fixtures/henderson/MADE-UP-henderson-setup.json"), `the setup changed; ${rerun}`);
  assert.deepEqual(stamp.rules, data.rules, "the worksheet's rule cells are Hubris's rules");
  // what the recalculated sheet said, against Hubris's reading
  for (const a of data.accounts) {
    const got = stamp.checked[a.name];
    assert.ok(got, a.name);
    assert.equal(got.state, "Small drop", a.name);
    assert.equal(got.short, a.short, a.name);
    assert.equal(Math.round(got.drive * 100), a.delivery_cents, `${a.name}'s drive`);
    assert.deepEqual([Math.round(got.low * 100), Math.round(got.high * 100)], [a.find.low_cents, a.find.high_cents], `${a.name}'s worth`);
    assert.deepEqual(got.margins.map((m) => Math.round(m * 100)), [...a.last6].reverse().map((x) => x.margin_cents), `${a.name}'s last six drops`);
  }
  assert.equal(stamp.checked[data.contrast.name].state, "Pays its way");
  const course = page.slice(page.indexOf('<div class="course-wrap'), page.indexOf("<!-- build:foot -->"));
  const links = [...course.matchAll(/href="(\/learn\/files\/[^"]+)"/g)].map(([, h]) => h);
  assert.ok(links.length >= 9, "the worksheet under every lesson and in the lesson list");
  for (const href of links) assert.equal(href, `/${stamp.file}`, "every link in the course is the checked worksheet");
});

test("Henderson Supply runs through every lesson, and every figure says it is invented", () => {
  const lessons = [...page.matchAll(/<article class="lesson" id="([^"]+)"[\s\S]*?<\/article>/g)];
  const entry = library.courses.find((c) => c.slug === "small-drop");
  assert.deepEqual(lessons.map(([, id]) => id), entry.lessons.map((l) => l.id), "the page's lessons are the library's");
  assert.equal(lessons.length, 8);
  assert.equal(entry.status, "live");
  assert.equal(entry.fees, false);
  assert.equal(library.courses.findIndex((c) => c.slug === "small-drop"), 2, "third on the shelf");
  // a lesson's id is unique across every course, so a link to one never lands on another
  const ids = library.courses.flatMap((c) => (c.lessons ?? []).map((l) => l.id).filter(Boolean));
  assert.equal(new Set(ids).size, ids.length, "lesson ids are unique across the shelf");
  for (const [whole, id] of lessons) {
    // each lesson answers one question: its lede asks it
    const lede = text(whole.match(/<p class="lede">[\s\S]*?<\/p>/)[0]);
    assert.match(lede, /\?/, `${id}: the lede asks the lesson's question`);
    assert.ok(lede.startsWith(entry.lessons.find((l) => l.id === id).question), `${id}: the lede asks the library's question`);
    assert.match(whole, /class="tpl"[\s\S]*href="\/learn\/files\/hubricon-small-drop\.xlsx"/, `${id}: the worksheet under the lesson's head`);
    assert.match(whole, /Henderson|Lakeview|Rowlett|Joe's Diner/, `${id}: the worked example runs through it`);
  }
  assert.ok(entry.lessons.some((l) => /^Do it tonight: your own small drops$/.test(l.title)), "the do-it-tonight lesson");
  assert.match(entry.lessons.at(-1).title, /^Telling an account about a minimum/, "the last lesson tells the account");
  for (const [f] of page.matchAll(/<figure[\s\S]*?<\/figure>/g)) assert.match(f, /<span class="label label-box">An invented example<\/span>/);
  for (const [w] of page.matchAll(/<div class="worked">[\s\S]*?<\/div>/g)) assert.match(w, /<p class="source">An invented example/);
  // no dollar figure or percentage of the example is typed: each is a fill (the generic check answers aside)
  const prose = text(page.replace(/<div class="check">[\s\S]*?<\/div>/g, "").replace(/<(\w+)\b[^>]*\bdata-fill="[^"]*"[^>]*>[^<]*<\/\1>/g, "FILL").replace(/<svg[\s\S]*?<\/svg>/g, ""));
  for (const [m] of prose.matchAll(/\$\d(?:[\d,]*\d)?(?:\.\d+)?/g)) assert.equal(m, "$1,000", `${m} is typed; it must be a fill`);
  for (const [m] of prose.matchAll(/\d[\d.]*%/g)) assert.fail(`${m} is typed; it must be a fill`);
  // the charts draw what a drop earns in ink and the shortfall in blue, and nothing in red or green
  const drops = [...page.matchAll(/<svg class="chart drops"[\s\S]*?<\/svg>/g)].map(([s]) => s);
  const book = [...page.matchAll(/<svg class="chart book"[\s\S]*?<\/svg>/g)].map(([s]) => s);
  assert.equal(drops.length, 2, "Lakeview's six drops, wide and narrow");
  assert.equal(book.length, 2, "every account after its drive, wide and narrow");
  for (const s of drops) {
    assert.match(s, /<rect class="ink fade"/, "what a drop earned, ink");
    assert.match(s, /class="gap-band"/, "the shortfall, blue");
    assert.match(s, /class="leak"/, "the drive, the blue line");
  }
  for (const s of book) {
    assert.equal([...s.matchAll(/class="bar-leak fade"/g)].length, data.accounts.length, "the two small drops, blue");
    for (const n of NAMES) assert.ok(s.includes(n.replace(/&/g, "&amp;")), `${n} is named`);
  }
  for (const s of [...drops, ...book]) assert.doesNotMatch(s, /red|green|#(?:e5|d9|dc|c0)[0-9a-f]{4}/i);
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
  assert.match(text(invite), /reads every delivery this way/, "the invitation speaks of deliveries");
});

test("the one page prints what the course prints, and the cover is the course's own rosette", () => {
  for (const [, key, shown] of card.matchAll(/data-fill="([a-z0-9_]+)">([^<]*)</g)) {
    const onCourse = page.match(new RegExp(`data-fill="${key}"[^>]*>([^<]*)<`));
    assert.ok(onCourse, `${key} is a figure the course prints`);
    assert.equal(shown, onCourse[1], key);
  }
  assert.equal(COURSES["small-drop"].card, "/learn/small-drop-card");
  const c = library.courses.find((x) => x.slug === "small-drop");
  assert.equal(c.cover, "rosette:small-drop");
  const rosette = page.match(/<path class="cv-engrave draw"[^>]*d="([^"]+)"/);
  assert.ok(rosette, "the trailer slot's cover is an engraved rosette");
  assert.ok(card.includes(rosette[1]), "the same rosette on the one page");
  for (const other of ["learn/account-rhythm.html", "learn/stale-price.html"]) assert.ok(!read(other).includes(rosette[1]), `its own rosette, not ${other}'s`);
});
