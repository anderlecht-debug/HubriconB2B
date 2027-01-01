// Trends and what's next (lib/trend.js): each figure here is worked out by hand from the lines above it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "./ontology.js";
import { forecast, trendCard, trendHead, trendOf, trendSaid } from "./trend.js";
import { businessScreen } from "./owner_business.js";

const END = Date.parse("2025-12-31T00:00:00Z") / 86400000;
const on = (ago) => new Date((END - ago) * 86400000).toISOString().slice(0, 10);
let line = 1;
/** One sale a 4-week stretch, newest first: units at $10, the last day of its stretch. null is a stretch with none. */
const sales = (who, units, { code = "B", what = "Bracket", each = 10, qty = true } = {}) => units.flatMap((u, k) => (u == null ? [] : [{ line: ++line, who, invoice: `I${line}`, when: on(k * 28), code, what, qty: qty ? u : null, unitCents: qty ? each * 100 : null, cents: Math.round(u * each * 100) }]));
/** The line that starts a thing's files, so the oldest stretch above is a whole one. */
const opening = (who, stretches, o = {}) => { const [r] = sales(who, [1], o); return { ...r, when: on(stretches * 28 - 1) }; };
const mapOf = (rows, bills = []) => ontologyOf({ rows, bills, files: { invoices: "sales.csv", bills: "bills.csv" }, setup: {} });
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} is not ${b}`);

// steady buyers the file is never empty with, and enough past stretches to learn a range from
const wobble = [100, 110, 90, 105, 95, 100, 108, 92, 100, 104, 96, 100, 100];
const base = [...sales("Oak Mill", wobble), ...sales("Fenn Tool", [...wobble].reverse()), ...sales("Hale Works", wobble.map((v) => v * 3))];

test("up: the last 12 weeks against the weeks before, by the lines' own dollars", () => {
  const r = trendOf(mapOf([...base, ...sales("Pike Iron", [150, 160, 155, 100, 102, 98, 100, 101, 99, 100, 100, 100, 100])]), "customer", "Pike Iron");
  near(r.recent, 1550);      // (1500 + 1600 + 1550) / 3
  near(r.before, 1000);
  assert.equal(r.way, "up");
  assert.equal(r.before_weeks, 36);   // its first line is on the last day of the oldest stretch, so that one isn't whole
  assert.equal(trendHead(r), "Buying more");
  assert.match(trendSaid(r)[0], /^\$1,550 every 4 weeks over the last 12 weeks, against \$1,000 over the 36 weeks before: up 55%\.$/);
});

test("the same size of move on a customer that always swings is not called a trend, and the page says why", () => {
  const r = trendOf(mapOf([...base, ...sales("Pike Iron", [160, 90, 130, 20, 200, 60, 150, 10, 190, 40, 120, 30, 100])]), "customer", "Pike Iron");
  assert.ok(r.change > 0.3);
  assert.equal(r.way, "steady");
  assert.equal(trendHead(r), "No clear trend");
  assert.match(trendSaid(r)[1], /within its usual ups and downs/);
});

test("a move under a tenth is not a trend, however even the weeks before were", () => {
  const r = trendOf(mapOf([...base, ...sales("Pike Iron", [105, 105, 105, 100, 100, 100, 100, 100, 100, 100])]), "customer", "Pike Iron");
  assert.equal(r.way, "steady");
  assert.match(trendSaid(r)[1], /less than a tenth/);
});

test("a regular customer with nothing in 12 weeks has stopped, and gets no range", () => {
  const r = trendOf(mapOf([...base, ...sales("Pike Iron", [null, null, null, 100, 100, 100, 100, 100, 100])]), "customer", "Pike Iron");
  assert.equal(r.way, "stopped");
  assert.equal(r.next, null);
  assert.deepEqual(trendSaid(r), ["It came to $1,000 every 4 weeks over the 20 weeks before that."]);
});

test("a customer that buys now and then gets no range, and the page says how seldom", () => {
  const r = trendOf(mapOf([...base, opening("Pike Iron", 12), ...sales("Pike Iron", [null, 100])]), "customer", "Pike Iron");
  assert.equal(r.next, null);
  assert.match(trendSaid(r).at(-1), /only 2 of the last 12 stretches of 4 weeks/);
});

test("too new: under 12 weeks no reading, under 24 no trend, but a range as soon as it can be read", () => {
  const ont = mapOf([...base, opening("Pike Iron", 2), ...sales("Pike Iron", [50]), opening("Reed Co", 4), ...sales("Reed Co", [50, 50, 50, 50])]);
  assert.match(trendOf(ont, "customer", "Pike Iron").say, /Too new/);
  const r = trendOf(ont, "customer", "Reed Co");
  assert.equal(r.way, null);
  assert.ok(r.next);
  assert.match(trendSaid(r)[0], /takes 24 full weeks/);
});

test("the forecast counts each stretch 0.7 of the one after it", () => {
  near(forecast([100, 0]).mid, 100 / 1.7);
  near(forecast([80, 80, 80]).mid, 80);
});

test("the range is dated, holds the level things run at, and says how often such ranges held", () => {
  const ont = mapOf(base), r = trendOf(ont, "customer", "Oak Mill");
  assert.deepEqual([r.next.from, r.next.to], ["2026-01-01", "2026-01-28"]);
  assert.ok(r.next.lo < 1000 && r.next.hi > 1000 && r.next.lo > 800 && r.next.hi < 1250, JSON.stringify(r.next));
  assert.ok(r.held.of >= 20 && r.held.held <= r.held.of);
  // nothing after the files' last day, and nothing about the last stretch, is needed to make it
  assert.equal(r.through, "2025-12-31");
});

test("an item counts units, a credit takes them back, and dollars stand in when a line has no quantity", () => {
  const credit = { line: ++line, who: "Oak Mill", invoice: "C1", when: on(3), code: "B", what: "Bracket", qty: 30, unitCents: -1000, cents: -30000 };
  const r = trendOf(mapOf([...base, credit]), "item", "B");
  assert.equal(r.unit, "units");
  near(r.weeks.at(-1).value, 100 + 100 + 300 - 30);
  const d = trendOf(mapOf([...base, ...sales("Oak Mill", [20], { qty: false })]), "item", "B");
  assert.equal(d.unit, "$");
  near(d.weeks.at(-1).value, 5200);
});

test("a supplier is read from its bills, through the bills' own last day", () => {
  const bills = wobble.map((v, k) => ({ line: ++line, supplier: "Dale Metals", when: on(k * 28 + 40), code: "B", what: "Bracket", qty: v, unitCents: 500, cents: v * 500, credit: false }));
  const r = trendOf(mapOf(base, bills), "supplier", "Dale Metals");
  assert.equal(r.through, on(40));
  near(r.weeks.at(-1).value, 500);
  assert.equal(r.way, "steady");
});

// eight buyers, so a stretch with no line at all is a hole in the file
const busy = [...base, ...["A1", "A2", "A3", "A4", "A5"].flatMap((w) => sales(w, wobble))];

test("a month missing from the whole file is not read as a drop, and the page says it is missing", () => {
  const without = (from, to) => mapOf(busy.filter((x) => !(x.when <= on(from * 28) && x.when > on(to * 28))));
  const r = trendOf(without(6, 8), "customer", "Oak Mill");
  assert.equal(r.weeks.length, 6);
  assert.equal(r.way, "steady");
  assert.match(trendSaid(r)[0], /^Your files hold no invoices from /);
  // so soon that nothing can be read since: said as that, never as a new customer
  const say = trendOf(without(1, 2), "customer", "Oak Mill").say;
  assert.match(say, /hold no invoices from .* not yet 12 full weeks since/);
});

test("a small file's empty stretch is a quiet one, not a hole", () => {
  const bills = [0, 42, 84, 126, 168, 210, 252, 294].map((ago) => ({ line: ++line, supplier: "Dale Metals", when: on(ago), code: "B", what: "Bracket", qty: 10, unitCents: 500, cents: 5000, credit: false }));
  const r = trendOf(mapOf(base, bills), "supplier", "Dale Metals");
  assert.equal(r.weeks.length, 10);
  assert.equal(r.gap, null);
});

/** Every reading's words, on a file busy enough to give a range. */
const saidOf = (units, o = {}) => { const r = trendOf(mapOf([...busy, ...sales("Pike Iron", units, o)]), "customer", "Pike Iron"); return { r, said: [trendHead(r), ...trendSaid(r)].join(" ") }; };

test("after a clean drop the range is read off the new level and off others that dropped, or not given", () => {
  const { r, said } = saidOf([50, 50, 50, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]);
  assert.equal(r.way, "down");
  assert.equal(r.next, null);
  assert.match(said, /Too few customers in your files have gone down like this/);
  const f = forecast([50, 50, 50, 100, 100, 100, 100, 100]);
  assert.deepEqual([f.mid, f.way], [50, "down"]);
});

test("a move just under a tenth is never printed as a tenth", () => {
  const { said } = saidOf([109.7, 109.7, 109.7, 100, 100, 100, 100, 100, 100, 100]);
  assert.match(said, /up 9%\. That is less than a tenth/);
});

test("small averages keep a decimal, so two that differ never read the same", () => {
  const ont = mapOf([...busy, ...sales("Pike Iron", [1, 2, 1, 1, 1, 1, 1, 1, 1], { code: "Z", what: "Gate" })]), r = trendOf(ont, "item", "Z");
  assert.match(trendSaid(r)[0], /^1\.3 units every 4 weeks over the last 12 weeks, against 1 unit over/);
});

test("credits are said as credits, never as nothing", () => {
  assert.match(saidOf([-10, -20, -30, 100, 100, 100, 100, 100]).said, /-\$200 every 4 weeks .* Credits came to more than what was charged/);
  const even = saidOf([100, -100, null, 100, 100, 100, 100, 100]);
  assert.equal(even.r.way, "down");
  assert.doesNotMatch(even.said, /[Nn]othing in/);
  assert.match(saidOf([100, 100, 100, -50, -50, -50, 100]).said, /After credits, the 12 weeks before came to nothing or less/);
});

test("bills that stop months before the invoices are read as of their last day, with no range for weeks gone by", () => {
  const bills = wobble.flatMap((v, k) => ["D1", "D2", "D3"].map((w) => ({ line: ++line, supplier: w, when: on(k * 28 + 120), code: "B", what: "Bracket", qty: v, unitCents: 500, cents: v * 500, credit: false })));
  const r = trendOf(mapOf(base, bills), "supplier", "D1");
  assert.equal(r.next, null);
  assert.equal(trendHead(r), "No clear trend, as of Sep 2, 2025");
  assert.match(trendSaid(r)[0], /^Your supplier bills stop at Sep 2, 2025/);
});

test("the trend and the range for the next weeks are on no page (Hagen, 2026-12-31), and a material that is never sold has none to draw", () => {
  const inputs = { rows: base, bills: [{ line: 2, supplier: "Dale Metals", when: on(5), code: "S", what: "Steel", qty: 5, unitCents: 100, cents: 500, credit: false }], files: {}, setup: {} };
  const html = businessScreen(inputs, { thing: "customer", key: "Oak Mill" });
  assert.match(html, /om-obj-acts[\s\S]*Details/); assert.doesNotMatch(html, /Trend|next 4 weeks|how the range is made/);
  assert.match(trendCard(ontologyOf(inputs), "customer", "Oak Mill"), /Trend and next 4 weeks/, "the code that draws it is kept, or this proves nothing");
  assert.equal(trendCard(ontologyOf(inputs), "item", "S"), "");
  assert.equal(trendCard(ontologyOf(inputs), "order", "I2"), "");
});

test("one old order and nothing since is said as nothing since", () => {
  const { r, said } = saidOf([null, null, null, null, null, null, null, null, null, null, null, null, null, null, 50]);
  assert.equal(r.next, null);
  assert.match(said, /^Nothing in the last 52 weeks Its last line in your files is older/);
});
