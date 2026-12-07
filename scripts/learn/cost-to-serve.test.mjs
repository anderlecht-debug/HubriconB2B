// Cost to Serve (/learn/cost-to-serve), the master build plan's sixth distributor course: Henderson Supply runs
// through every lesson as the worked example, every figure is Hubris's own reading of it (lib/defense.js
// serveLedger, the book the rule decides on) and says it is invented, the worksheet agrees with Hubris on the
// same lines, the two accounts below zero are counted once (as small drops), no costly account is invented for
// the example, and the course ends with the line the plan gives it and the "See my numbers" button.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { figures } from "./cost_to_serve.mjs";
import { RULES, WORTH } from "../../lib/rules.js";
import { MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS, moveOf } from "../../lib/agent.js";
import { messageFor } from "../../lib/outreach.js";
import { COURSES } from "../../lib/learn.js";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const bytes = (p) => readFileSync(new URL(p, root));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const shaText = (p) => sha(Buffer.from(bytes(p).toString("binary").replace(/\r\n/g, "\n"), "binary"));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const data = JSON.parse(read("data/learn-cost-to-serve.json"));
const page = read("learn/cost-to-serve.html");
const card = read("learn/cost-to-serve-card.html");
const library = JSON.parse(read("data/library.json"));
const setup = JSON.parse(read("scripts/fixtures/henderson/MADE-UP-henderson-setup.json"));
const dollars = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

test("the figures are Hubris's own reading of Henderson Supply's invented book, and current", () => {
  assert.deepEqual(data, JSON.parse(JSON.stringify(figures)), "data/learn-cost-to-serve.json is stale: run node scripts/learn/cost_to_serve.mjs, then node scripts/build-pages.mjs");
  assert.match(data.about, /invented/);
  const read_ = data.book.filter((a) => a.state !== "not read");
  assert.equal(read_.length, data.totals.read);
  // below zero: exactly the two small drops, each reported once, and no cost-to-serve call on the book
  const under = read_.filter((a) => a.net_cents < 0);
  assert.deepEqual(under.map((a) => a.name).sort(), data.under.map((u) => u.name).sort());
  for (const a of under) assert.equal(a.state, "small drop", `${a.name} is counted once, as a small drop`);
  for (const u of data.under) assert.ok(u.small_drop, `${u.name}: Hubris's small-drop find`);
  assert.equal(data.costly_calls, 0, "no costly account is made up for the example");
  assert.ok(read_.filter((a) => a.net_cents >= 0).every((a) => a.state === "pays"));
  // the closest above the line, and what would tip it
  const near = data.near;
  assert.equal(near.name, read_.filter((a) => a.net_cents >= 0).sort((x, y) => x.net_cents - y.net_cents)[0].name);
  const netAt = (n) => near.margin_cents - n * near.delivery_cents - near.wait_cents;
  assert.ok(netAt(near.tip.deliveries) < 0 && netAt(near.tip.deliveries - 1) >= 0, "the deliveries that tip it");
  // the totals add up
  for (const [k, v] of Object.entries({ margin_cents: "margin_cents", drives_cents: "drives_cents", net_cents: "net_cents", deliveries: "deliveries" })) {
    assert.ok(Math.abs(read_.reduce((s, a) => s + a[v], 0) - data.totals[k]) < 1e-6, k);
  }
  assert.deepEqual(data.not_read.map((a) => a.name), data.book.filter((a) => a.state === "not read").map((a) => a.name));
  for (const a of data.not_read) assert.ok(a.deliveries < data.rules.min_deliveries);
});

test("the rule the course teaches is the rule Hubris runs, and its note is the small drop's", () => {
  const r = data.rules;
  assert.equal(r.months, RULES.COST_TO_SERVE.months);
  assert.equal(r.money_rate, RULES.COST_TO_SERVE.moneyRate);
  assert.equal(r.says, RULES.COST_TO_SERVE.says);
  assert.deepEqual(r.worth, [WORTH.cost_to_serve.low, WORTH.cost_to_serve.high]);
  assert.equal(r.assumption, WORTH.cost_to_serve.assumption);
  assert.deepEqual([r.measure_days, r.stop_hours], [MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS]);
  assert.deepEqual([r.per_minute_usd, r.round_trip], [setup.delivery.cost_per_drive_minute_usd, setup.delivery.round_trip]);
  assert.deepEqual([r.small_drop_of, r.small_drop_under], [RULES.SMALL_DROP.of, RULES.SMALL_DROP.under]);
  // what is in the rule's code, not in RULES: hold the course to that code
  const defense = read("lib/defense.js");
  assert.ok(defense.includes("if (recent.length >= 3) {"), "read from three deliveries");
  assert.equal(r.min_deliveries, 3);
  assert.ok(defense.includes("dayNo(end) - dayNo(o.when) < C.months * 30.4"), "a month is 30.4 days");
  assert.ok(defense.includes('if (net < 0 && !finds.some((f) => f.kind === "small_drop" && f.who === who)) {'), "a small drop is not reported twice");
  assert.ok(defense.includes("worth: range(-net * 2, WORTH.cost_to_serve)"), "a year is twice the six months");
  assert.ok(defense.includes("move: `Look at ${who}'s minimum order, delivery fee or price.`"));
  // the move is a price move, and the note it sends is the small drop's
  assert.equal(moveOf({ kind: "cost_to_serve", who: data.near.name }).kind, "price");
  assert.equal(messageFor({ kind: "cost_to_serve", who: data.near.name }, { business: "Henderson Supply" }), messageFor({ kind: "small_drop", who: data.near.name }, { business: "Henderson Supply" }));
  assert.equal(data.call.note, messageFor({ kind: "cost_to_serve", who: data.near.name }, { business: "Henderson Supply" }));
  // the page prints the figures from the data, never typed: each rule's figure is a fill
  for (const key of ["learn_cts_says", "learn_cts_rate", "learn_cts_per_minute", "learn_cts_min_deliveries", "learn_cts_assumption", "learn_cts_stop_hours", "learn_cts_measure_days", "learn_cts_note"]) {
    assert.ok(page.includes(`data-fill="${key}"`), key);
  }
  assert.ok(page.includes(`data-fill="learn_cts_near_net">${dollars(data.near.net_cents)}<`), "the closest account's figure is the data's");
  // the example has no costly account, so it has no cost-to-serve call to show: the page says so
  assert.match(text(page), /Henderson's book has no account costly to serve, so this example has no such call to show or to judge\./);
});

test("the worksheet was checked against Hubris on the same lines, and has not moved since", () => {
  const stamp = JSON.parse(read("scripts/learn/cost-to-serve.stamp.json"));
  const rerun = "run: uv run --no-project --with openpyxl --with formulas python scripts/learn/cost_to_serve_template.py";
  assert.equal(stamp.file, "learn/files/hubricon-cost-to-serve.xlsx");
  assert.ok(existsSync(new URL(stamp.file, root)));
  assert.equal(stamp.file_sha256, sha(bytes(stamp.file)), `the worksheet changed without being re-checked; ${rerun}`);
  assert.equal(stamp.generator_sha256, shaText("scripts/learn/cost_to_serve_template.py"), `the generator changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.data_sha256, shaText("data/learn-cost-to-serve.json"), `the example changed since the worksheet was built; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.invoices, shaText("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv"), `the invoices changed; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.bills, shaText("scripts/fixtures/henderson/MADE-UP-henderson-supplier-bills.csv"), `the bills changed; ${rerun}`);
  assert.equal(stamp.fixtures_sha256.setup, shaText("scripts/fixtures/henderson/MADE-UP-henderson-setup.json"), `the setup changed; ${rerun}`);
  assert.deepEqual(stamp.rules, data.rules, "the worksheet's rule cells are Hubris's rule");
  // what the recalculated sheet said, against Hubris's reading, account by account
  const STATE = { pays: "Pays its way", "small drop": "Costs more than it pays", costly: "Costs more than it pays", "not read": "Too few deliveries" };
  for (const a of data.book) {
    const g = stamp.checked[a.name];
    assert.ok(g, `${a.name} is on the sheet`);
    assert.equal(g.state, STATE[a.state], a.name);
    assert.equal(g.deliveries, a.deliveries, `${a.name}: deliveries`);
    if (a.state === "not read") continue;
    assert.ok(Math.abs(g.left * 100 - a.net_cents) < 0.01, `${a.name}: left`);
  }
  for (const u of data.under) {
    const g = stamp.checked[u.name];
    assert.deepEqual([Math.round(g.low * 100), Math.round(g.high * 100)], [u.as_cost_to_serve.low_cents, u.as_cost_to_serve.high_cents], `${u.name}: worth`);
  }
  assert.equal(stamp.checked[data.near.name].tip, data.near.tip.deliveries);
  assert.ok(Math.abs(stamp.checked[data.near.name].pays * 100 - data.near.pays_cents) < 0.01);
  const course = page.slice(page.indexOf('<div class="course-wrap'), page.indexOf("<!-- build:foot -->"));
  const links = [...course.matchAll(/href="(\/learn\/files\/[^"]+)"/g)].map(([, h]) => h);
  assert.ok(links.length >= 9, "the worksheet under every lesson and in the lesson list");
  for (const href of links) assert.equal(href, `/${stamp.file}`, "every link in the course is the checked worksheet");
});

test("Henderson Supply runs through every lesson, and every figure says it is invented", () => {
  const lessons = [...page.matchAll(/<article class="lesson" id="([^"]+)"[\s\S]*?<\/article>/g)];
  const entry = library.courses.find((c) => c.slug === "cost-to-serve");
  assert.deepEqual(lessons.map(([, id]) => id), entry.lessons.map((l) => l.id), "the page's lessons are the library's");
  assert.equal(lessons.length, 8);
  assert.equal(entry.status, "live");
  assert.equal(entry.fees, false);
  assert.equal(library.courses.findIndex((c) => c.slug === "cost-to-serve"), 5, "sixth on the shelf");
  const ids = library.courses.flatMap((c) => (c.lessons ?? []).map((l) => l.id).filter(Boolean));
  assert.equal(new Set(ids).size, ids.length, "lesson ids are unique across the shelf");
  for (const [whole, id] of lessons) {
    const lede = text(whole.match(/<p class="lede">[\s\S]*?<\/p>/)[0]);
    assert.match(lede, /\?/, `${id}: the lede asks the lesson's question`);
    assert.ok(lede.startsWith(entry.lessons.find((l) => l.id === id).question), `${id}: the lede asks the library's question`);
    assert.match(whole, /class="tpl"[\s\S]*href="\/learn\/files\/hubricon-cost-to-serve\.xlsx"/, `${id}: the worksheet under the lesson's head`);
    assert.match(whole, /Henderson|Joe's Diner/, `${id}: the worked example runs through it`);
  }
  assert.ok(entry.lessons.some((l) => /^Do it tonight: your own book$/.test(l.title)), "the do-it-tonight lesson");
  for (const [f] of page.matchAll(/<figure[\s\S]*?<\/figure>/g)) assert.match(f, /<span class="label label-box">An invented example<\/span>/);
  for (const [w] of page.matchAll(/<div class="worked">[\s\S]*?<\/div>/g)) assert.match(w, /<p class="source">An invented example/);
  // no dollar figure or percentage of the example is typed: each is a fill (the generic check answers aside)
  const prose = text(page.replace(/<div class="check">[\s\S]*?<\/div>/g, "").replace(/<(\w+)\b[^>]*\bdata-fill="[^"]*"[^>]*>[^<]*<\/\1>/g, "FILL").replace(/<svg[\s\S]*?<\/svg>/g, ""));
  for (const [m] of prose.matchAll(/\$\d(?:[\d,]*\d)?(?:\.\d+)?/g)) assert.equal(m, "$1,000", `${m} is typed; it must be a fill`);
  for (const [m] of prose.matchAll(/\d[\d.]*%/g)) assert.fail(`${m} is typed; it must be a fill`);
  // the chart draws every account read in ink and the two below zero in blue, nothing red or green
  const charts = [...page.matchAll(/<svg class="chart serve"[\s\S]*?<\/svg>/g)].map(([s]) => s);
  assert.equal(charts.length, 2, "the book, wide and narrow");
  for (const s of charts) {
    assert.equal([...s.matchAll(/<rect class="ink fade"/g)].length, data.totals.read - data.under.length, "the accounts above the line, in ink");
    assert.equal([...s.matchAll(/<rect class="bar-leak fade"/g)].length, data.under.length, "the two below zero, blue");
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
  assert.match(text(invite), /reads every account's six months this way/, "the invitation speaks of the book");
});

test("the one page prints what the course prints, and the cover is the course's own rosette", () => {
  for (const [, key, shown] of card.matchAll(/data-fill="([a-z0-9_]+)">([^<]*)</g)) {
    const onCourse = page.match(new RegExp(`data-fill="${key}"[^>]*>([^<]*)<`));
    assert.ok(onCourse, `${key} is a figure the course prints`);
    assert.equal(shown, onCourse[1], key);
  }
  assert.equal(COURSES["cost-to-serve"].card, "/learn/cost-to-serve-card");
  const c = library.courses.find((x) => x.slug === "cost-to-serve");
  assert.equal(c.cover, "rosette:cost-to-serve");
  const rosette = page.match(/<path class="cv-engrave draw"[^>]*d="([^"]+)"/);
  assert.ok(rosette, "the trailer slot's cover is an engraved rosette");
  assert.ok(card.includes(rosette[1]), "the same rosette on the one page");
  for (const other of ["learn/account-rhythm.html", "learn/stale-price.html", "learn/small-drop.html", "learn/slow-payer.html", "learn/forgotten-rebate.html"]) assert.ok(!read(other).includes(rosette[1]), `its own rosette, not ${other}'s`);
});
