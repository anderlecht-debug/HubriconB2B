// The Account Rhythm (/learn/account-rhythm), the master build plan's section 14.5: Henderson Supply runs
// through every lesson as the worked example, every figure is Hubris's own reading of it and says it is
// invented, the worksheet agrees with Hubris on the same orders, and the course ends with the line the
// plan gives it and the "See my numbers" button.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { figures } from "./account_rhythm.mjs";
import { RULES, WORTH } from "../../lib/rules.js";
import { COURSES } from "../../lib/learn.js";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const bytes = (p) => readFileSync(new URL(p, root));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const shaText = (p) => sha(Buffer.from(bytes(p).toString("binary").replace(/\r\n/g, "\n"), "binary"));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const data = JSON.parse(read("data/learn-account-rhythm.json"));
const page = read("learn/account-rhythm.html");
const card = read("learn/account-rhythm-card.html");
const library = JSON.parse(read("data/library.json"));

test("the figures are Hubris's own reading of Henderson Supply's invented invoices, and current", () => {
  assert.deepEqual(data, JSON.parse(JSON.stringify(figures)), "data/learn-account-rhythm.json is stale: run node scripts/learn/account_rhythm.mjs, then node scripts/build-pages.mjs");
  assert.match(data.about, /invented/);
  assert.deepEqual([data.joe.state, data.acme.state, data.blue.state, data.marigold.state], ["healthy", "slipping", "lost", "won back"], "each lesson's account still shows what it teaches");
  assert.equal(data.acme.find.rule, "SLIPPING_LATE");
  assert.equal(data.blue.find.rule, "LAPSED");
  assert.equal(data.joe.find, null);
});

test("the rules the course teaches are the rules Hubris runs", () => {
  const r = data.rules;
  assert.deepEqual([r.late_times_gap, r.late_min_orders], [RULES.SLIPPING_LATE.lateTimesGap, RULES.SLIPPING_LATE.minOrdersInYear]);
  assert.deepEqual([r.less_recent, r.less_before, r.less_under], [RULES.SLIPPING_LESS.recent, RULES.SLIPPING_LESS.before, RULES.SLIPPING_LESS.under]);
  assert.deepEqual([r.lost_times_gap, r.lost_min_days], [RULES.LAPSED.timesGap, RULES.LAPSED.minDays]);
  assert.deepEqual([r.worth_slipping, r.worth_lost], [[WORTH.slipping.low, WORTH.slipping.high], [WORTH.lapsed.low, WORTH.lapsed.high]]);
  // the page prints them from the data, never typed: each rule's figure is a fill
  for (const key of ["learn_ar_late_x", "learn_ar_late_min", "learn_ar_less_under", "learn_ar_lost_x", "learn_ar_lost_days", "learn_ar_worth_lo", "learn_ar_lost_lo"]) {
    assert.ok(page.includes(`data-fill="${key}"`), key);
  }
  assert.ok(page.includes(`data-fill="learn_ar_acme_low">${"$" + Math.floor(data.acme.find.low_cents / 100).toLocaleString("en-US")}<`), "Acme's worth is the data's, rounded down as Hubris prints it");
});

test("the worksheet was checked against Hubris on the same orders, and has not moved since", () => {
  const stamp = JSON.parse(read("scripts/learn/account-rhythm.stamp.json"));
  const rerun = "run: uv run --no-project --with openpyxl --with formulas python scripts/learn/account_rhythm_template.py";
  assert.equal(stamp.file, "learn/files/hubricon-account-rhythm.xlsx");
  assert.ok(existsSync(new URL(stamp.file, root)));
  assert.equal(stamp.file_sha256, sha(bytes(stamp.file)), `the worksheet changed without being re-checked; ${rerun}`);
  assert.equal(stamp.generator_sha256, shaText("scripts/learn/account_rhythm_template.py"), `the generator changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.data_sha256, shaText("data/learn-account-rhythm.json"), `the example changed since the worksheet was built; ${rerun}`);
  assert.deepEqual(stamp.rules, data.rules, "the worksheet's rule cells are Hubris's rules");
  // what the recalculated sheet said, against Hubris's reading
  const state = { healthy: "On its rhythm", "won back": "On its rhythm", slipping: "Slipping", lost: "Lost" };
  for (const a of [data.joe, data.acme, data.blue, data.marigold]) {
    const got = stamp.checked[a.name];
    assert.ok(got, a.name);
    assert.deepEqual([got.orders, got.gap, got.quiet, got.state], [a.orders, a.gap, a.since, state[a.state]], a.name);
    if (a.find) assert.deepEqual([Math.round(got.low * 100), Math.round(got.high * 100)], [a.find.low_cents, a.find.high_cents], `${a.name}'s worth`);
  }
  const course = page.slice(page.indexOf('<div class="course-wrap'), page.indexOf("<!-- build:foot -->"));
  const links = [...course.matchAll(/href="(\/learn\/files\/[^"]+)"/g)].map(([, h]) => h);
  assert.ok(links.length >= 9, "the worksheet under every lesson and in the lesson list");
  for (const href of links) assert.equal(href, `/${stamp.file}`, "every link in the course is the checked worksheet");
});

test("Henderson Supply runs through every lesson, and every figure says it is invented", () => {
  const lessons = [...page.matchAll(/<article class="lesson" id="([^"]+)"[\s\S]*?<\/article>/g)];
  assert.deepEqual(lessons.map(([, id]) => id), library.courses.find((c) => c.slug === "account-rhythm").lessons.map((l) => l.id), "the page's lessons are the library's");
  assert.equal(lessons.length, 8);
  for (const [whole, id] of lessons) {
    // each lesson answers one question: its lede asks it
    assert.match(text(whole.match(/<p class="lede">[\s\S]*?<\/p>/)[0]), /\?/, `${id}: the lede asks the lesson's question`);
    assert.match(whole, /class="tpl"[\s\S]*href="\/learn\/files\/hubricon-account-rhythm\.xlsx"/, `${id}: the worksheet under the lesson's head`);
  }
  const worked = lessons.filter(([w]) => /Henderson|Acme|Joe's|Blue Door|Marigold/.test(w)).length;
  assert.ok(worked >= 7, "the worked example runs through the lessons");
  for (const [f] of page.matchAll(/<figure[\s\S]*?<\/figure>/g)) assert.match(f, /<span class="label label-box">An invented example<\/span>/);
  for (const [w] of page.matchAll(/<div class="worked">[\s\S]*?<\/div>/g)) assert.match(w, /<p class="source">An invented example/);
  // no dollar figure or percentage of the example is typed: each is a fill (the rules' generic check answers aside)
  const prose = text(page.replace(/<div class="check">[\s\S]*?<\/div>/g, "").replace(/<(\w+)\b[^>]*\bdata-fill="[^"]*"[^>]*>[^<]*<\/\1>/g, "FILL").replace(/<svg[\s\S]*?<\/svg>/g, ""));
  for (const [m] of prose.matchAll(/\$\d(?:[\d,]*\d)?/g)) assert.equal(m, "$1,000", `${m} is typed; it must be a fill`);
});

test("the course ends with the plan's line and the See my numbers button; the rest of it sells nothing", () => {
  const end = page.match(/<section class="course-end"[\s\S]*?<\/section>/)[0];
  assert.equal(text(end).replace(" →", ""), "That's how to do it by hand. Or drop your file and Hubris does it in seconds. See my numbers");
  assert.match(end, /<a class="btn" href="\/start"[^>]*>See my numbers/);
  assert.ok(page.indexOf(end) > page.lastIndexOf("</article>"), "after the last lesson");
  const lessons = page.slice(page.indexOf('<article class="lesson"'), page.lastIndexOf("</article>"));
  assert.doesNotMatch(lessons, /href="\/(apply|start|book)"|See my numbers|Book a Meet/, "nothing inside a lesson sells");
  // one lesson shows at a time: the last word shows with the last lesson only, not under every lesson
  const css = read("assets/hubricon.css");
  assert.ok(css.includes(".js .course-page .course-end { display: none; }"), "hidden while another lesson is open");
  assert.ok(css.includes(".js .course-page article.lesson.current + .course-end { display: block; }"), "shown under the last lesson");
  assert.match(page, /<\/article>\s*<section class="course-end"/, "it follows the last lesson directly, so the sibling rule finds it");
});

test("the one page prints what the course prints, and the cover is the course's own rosette", () => {
  for (const [, key, shown] of card.matchAll(/data-fill="([a-z0-9_]+)">([^<]*)</g)) {
    const onCourse = page.match(new RegExp(`data-fill="${key}"[^>]*>([^<]*)<`));
    assert.ok(onCourse, `${key} is a figure the course prints`);
    assert.equal(shown, onCourse[1], key);
  }
  assert.equal(COURSES["account-rhythm"].card, "/learn/account-rhythm-card");
  const c = library.courses.find((x) => x.slug === "account-rhythm");
  assert.equal(c.cover, "rosette:account-rhythm");
  assert.equal(library.courses.find((x) => x.status === "live").slug, "account-rhythm", "the featured course: the guide Hagen offers on calls");
  const rosette = page.match(/<path class="cv-engrave draw"[^>]*d="([^"]+)"/);
  assert.ok(rosette, "the trailer slot's cover is an engraved rosette");
  assert.ok(card.includes(rosette[1]), "the same rosette on the one page");
});
