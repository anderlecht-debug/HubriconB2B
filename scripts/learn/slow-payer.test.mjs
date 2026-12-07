// The Slow Payer (/learn/slow-payer), the master build plan's fourth distributor course: Henderson Supply runs
// through every lesson as the worked example, every figure is Hubris's own reading of it and says it is
// invented, the worksheet agrees with Hubris on the same invoices, the note it quotes is the one Hubris writes,
// and the course ends with the line the plan gives it and the "See my numbers" button.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { figures } from "./slow_payer.mjs";
import { RULES, WORTH } from "../../lib/rules.js";
import { DEFAULT_RULES } from "../../lib/house_rules.js";
import { MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../../lib/agent.js";
import { GRADING } from "../../lib/calls.js";
import { messageFor } from "../../lib/outreach.js";
import { COURSES } from "../../lib/learn.js";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const bytes = (p) => readFileSync(new URL(p, root));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const shaText = (p) => sha(Buffer.from(bytes(p).toString("binary").replace(/\r\n/g, "\n"), "binary"));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const data = JSON.parse(read("data/learn-slow-payer.json"));
const page = read("learn/slow-payer.html");
const card = read("learn/slow-payer-card.html");
const library = JSON.parse(read("data/library.json"));
const NAME = "Northside Grill";

test("the figures are Hubris's own reading of Henderson Supply's invented invoices, and current", () => {
  assert.deepEqual(data, JSON.parse(JSON.stringify(figures)), "data/learn-slow-payer.json is stale: run node scripts/learn/slow_payer.mjs, then node scripts/build-pages.mjs");
  assert.match(data.about, /invented/);
  const n = data.account;
  assert.equal(n.name, NAME);
  assert.equal(n.find.rule, "SLOW_PAYER");
  assert.ok(n.past >= RULES.SLOW_PAYER.daysPastTerms, "past the rule's line");
  assert.equal(n.house.go, true, "no house rule holds it, so it waits under Coming up");
  assert.ok(n.rank > data.rules.house_top, "not one of the top accounts");
  assert.equal(data.contrast.find, null, "Joe's Diner pays near its terms");
  // the one slow payer in the book, every other account inside its terms
  assert.deepEqual(data.book.filter((b) => b.past >= RULES.SLOW_PAYER.daysPastTerms).map((b) => b.name), [NAME]);
  assert.ok(data.book.filter((b) => b.name !== NAME).every((b) => b.past <= 0));
  // the bank statement's deposits say what the invoice file says
  assert.deepEqual(data.deposits.map((x) => x.date), n.last6.map((x) => x.paid));
  // the yardstick: nothing changed in the last thirty days, so the measure credits nothing
  assert.equal(data.measured.credited_cents, 0);
  assert.equal(data.measured.landed, false);
});

test("the rules the course teaches are the rules Hubris runs, and the note is the one it writes", () => {
  const r = data.rules;
  assert.deepEqual([r.invoices, r.days_past_terms, r.default_terms], [RULES.SLOW_PAYER.invoices, RULES.SLOW_PAYER.daysPastTerms, RULES.SLOW_PAYER.defaultTerms]);
  assert.equal(r.says, RULES.SLOW_PAYER.says);
  assert.deepEqual(r.worth, [WORTH.slow_payer.low, WORTH.slow_payer.high]);
  assert.equal(r.assumption, WORTH.slow_payer.assumption);
  assert.deepEqual([r.measure_days, r.stop_hours, r.floor_cents], [MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS, GRADING.floorCents]);
  assert.deepEqual([r.house_top, r.house_messages_per_week], [DEFAULT_RULES.top_accounts_heads_up, DEFAULT_RULES.max_messages_per_buyer_per_week], "Henderson's house rules are the defaults the owner starts from");
  // the money waiting is written into the rule's code, not into RULES: hold the course to that code
  const firstrun = read("lib/firstrun.js");
  assert.ok(firstrun.includes("const tied = (yearCents / 365) * (toPay - terms);"), "money waiting: a day of a year's invoices, times the days past terms");
  assert.ok(firstrun.includes("const terms = median(paid.map((o) => (o.due ? dayNo(o.due) - dayNo(o.when) : P.defaultTerms)));"), "terms: the due date, or the default");
  // the note the course quotes is messageFor's, word for word
  assert.equal(data.note, messageFor({ kind: "slow_payer", who: NAME }, { business: "Henderson Supply" }));
  assert.ok(page.includes(`data-fill="learn_spay_note">${data.note}<`));
  // the page prints them from the data, never typed: each rule's figure is a fill
  for (const key of ["learn_spay_of", "learn_spay_past_line", "learn_spay_terms", "learn_spay_worth_lo", "learn_spay_worth_hi", "learn_spay_house_top", "learn_spay_house_week", "learn_spay_stop_hours", "learn_spay_measure_days", "learn_spay_floor"]) {
    assert.ok(page.includes(`data-fill="${key}"`), key);
  }
  assert.ok(page.includes(`data-fill="learn_spay_n_low">${"$" + Math.floor(data.account.find.low_cents / 100).toLocaleString("en-US")}<`), "the worth is the data's, rounded down as Hubris prints it");
  assert.ok(page.includes(`data-fill="learn_spay_n_detail">${data.account.find.detail}<`), "Hubris's own line for the find");
});

test("the worksheet was checked against Hubris on the same invoices, and has not moved since", () => {
  const stamp = JSON.parse(read("scripts/learn/slow-payer.stamp.json"));
  const rerun = "run: uv run --no-project --with openpyxl --with formulas python scripts/learn/slow_payer_template.py";
  assert.equal(stamp.file, "learn/files/hubricon-slow-payer.xlsx");
  assert.ok(existsSync(new URL(stamp.file, root)));
  assert.equal(stamp.file_sha256, sha(bytes(stamp.file)), `the worksheet changed without being re-checked; ${rerun}`);
  assert.equal(stamp.generator_sha256, shaText("scripts/learn/slow_payer_template.py"), `the generator changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.data_sha256, shaText("data/learn-slow-payer.json"), `the example changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.invoices, shaText("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv"), `the invoices changed; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.setup, shaText("scripts/fixtures/henderson/MADE-UP-henderson-setup.json"), `the setup changed; ${rerun}`);
  assert.deepEqual(stamp.rules, data.rules, "the worksheet's rule cells are Hubris's rules");
  // what the recalculated sheet said, against Hubris's reading
  const n = data.account, got = stamp.checked[NAME];
  assert.equal(got.state, "Slow payer");
  assert.deepEqual([got.to_pay, got.terms, got.past], [n.to_pay, n.terms, n.past]);
  assert.equal(Math.round(got.year * 100), n.year.cents);
  assert.deepEqual([Math.round(got.low * 100), Math.round(got.high * 100)], [n.find.low_cents, n.find.high_cents], "the worth");
  assert.deepEqual([got.open, got.past_due, Math.round(got.past_due_amount * 100)], [n.open.length, n.past_due.length, n.past_due_cents], "the open invoices");
  assert.equal(stamp.checked[data.contrast.name].state, "Pays near its terms");
  assert.equal(stamp.checked[data.contrast.name].waiting, 0, "an account inside its terms keeps none waiting");
  const course = page.slice(page.indexOf('<div class="course-wrap'), page.indexOf("<!-- build:foot -->"));
  const links = [...course.matchAll(/href="(\/learn\/files\/[^"]+)"/g)].map(([, h]) => h);
  assert.ok(links.length >= 9, "the worksheet under every lesson and in the lesson list");
  for (const href of links) assert.equal(href, `/${stamp.file}`, "every link in the course is the checked worksheet");
});

test("Henderson Supply runs through every lesson, and every figure says it is invented", () => {
  const lessons = [...page.matchAll(/<article class="lesson" id="([^"]+)"[\s\S]*?<\/article>/g)];
  const entry = library.courses.find((c) => c.slug === "slow-payer");
  assert.deepEqual(lessons.map(([, id]) => id), entry.lessons.map((l) => l.id), "the page's lessons are the library's");
  assert.equal(lessons.length, 8);
  assert.equal(entry.status, "live");
  assert.equal(entry.fees, false);
  assert.equal(library.courses.findIndex((c) => c.slug === "slow-payer"), 3, "fourth on the shelf");
  // a lesson's id is unique across every course, so a link to one never lands on another
  const ids = library.courses.flatMap((c) => (c.lessons ?? []).map((l) => l.id).filter(Boolean));
  assert.equal(new Set(ids).size, ids.length, "lesson ids are unique across the shelf");
  for (const [whole, id] of lessons) {
    // each lesson answers one question: its lede asks it
    const lede = text(whole.match(/<p class="lede">[\s\S]*?<\/p>/)[0]);
    assert.match(lede, /\?/, `${id}: the lede asks the lesson's question`);
    assert.ok(lede.startsWith(entry.lessons.find((l) => l.id === id).question), `${id}: the lede asks the library's question`);
    assert.match(whole, /class="tpl"[\s\S]*href="\/learn\/files\/hubricon-slow-payer\.xlsx"/, `${id}: the worksheet under the lesson's head`);
    assert.match(whole, /Henderson|Northside|Joe's Diner/, `${id}: the worked example runs through it`);
  }
  assert.ok(entry.lessons.some((l) => /^Do it tonight: your own slow payers$/.test(l.title)), "the do-it-tonight lesson");
  assert.match(entry.lessons.at(-1).title, /^The call to an account that pays late/, "the last lesson is the call");
  for (const [f] of page.matchAll(/<figure[\s\S]*?<\/figure>/g)) assert.match(f, /<span class="label label-box">An invented example<\/span>/);
  for (const [w] of page.matchAll(/<div class="worked">[\s\S]*?<\/div>/g)) assert.match(w, /<p class="source">An invented example/);
  // no dollar figure or percentage of the example is typed: each is a fill (the generic check answers aside)
  const prose = text(page.replace(/<div class="check">[\s\S]*?<\/div>/g, "").replace(/<(\w+)\b[^>]*\bdata-fill="[^"]*"[^>]*>[^<]*<\/\1>/g, "FILL").replace(/<svg[\s\S]*?<\/svg>/g, ""));
  for (const [m] of prose.matchAll(/\$\d(?:[\d,]*\d)?(?:\.\d+)?/g)) assert.equal(m, "$1,000", `${m} is typed; it must be a fill`);
  for (const [m] of prose.matchAll(/\d[\d.]*%/g)) assert.fail(`${m} is typed; it must be a fill`);
  // the charts draw the days inside terms in ink and the days past them in blue, and nothing in red or green
  const days = [...page.matchAll(/<svg class="chart paydays"[\s\S]*?<\/svg>/g)].map(([s]) => s);
  const book = [...page.matchAll(/<svg class="chart paybook"[\s\S]*?<\/svg>/g)].map(([s]) => s);
  assert.equal(days.length, 2, "Northside's six invoices, wide and narrow");
  assert.equal(book.length, 2, "every account's days to pay, wide and narrow");
  for (const s of days) {
    assert.match(s, /<rect class="ink fade"/, "the days inside terms, ink");
    assert.equal([...s.matchAll(/class="bar-leak"/g)].length, data.account.last6.filter((x) => x.past > 0).length, "the days past terms, blue");
  }
  for (const s of book) {
    assert.equal([...s.matchAll(/class="bar-leak fade"/g)].length, 1, "the one slow payer, blue");
    assert.ok(s.includes(NAME), `${NAME} is named`);
  }
  for (const s of [...days, ...book]) assert.doesNotMatch(s, /red|green|#(?:e5|d9|dc|c0)[0-9a-f]{4}/i);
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
  assert.match(text(invite), /reads every invoice this way/, "the invitation speaks of invoices");
});

test("the one page prints what the course prints, and the cover is the course's own rosette", () => {
  for (const [, key, shown] of card.matchAll(/data-fill="([a-z0-9_]+)">([^<]*)</g)) {
    const onCourse = page.match(new RegExp(`data-fill="${key}"[^>]*>([^<]*)<`));
    assert.ok(onCourse, `${key} is a figure the course prints`);
    assert.equal(shown, onCourse[1], key);
  }
  assert.equal(COURSES["slow-payer"].card, "/learn/slow-payer-card");
  const c = library.courses.find((x) => x.slug === "slow-payer");
  assert.equal(c.cover, "rosette:slow-payer");
  const rosette = page.match(/<path class="cv-engrave draw"[^>]*d="([^"]+)"/);
  assert.ok(rosette, "the trailer slot's cover is an engraved rosette");
  assert.ok(card.includes(rosette[1]), "the same rosette on the one page");
  for (const other of ["learn/account-rhythm.html", "learn/stale-price.html", "learn/small-drop.html"]) assert.ok(!read(other).includes(rosette[1]), `its own rosette, not ${other}'s`);
});
