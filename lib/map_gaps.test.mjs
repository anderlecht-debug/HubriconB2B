// Gaps on the map (docs/build/GAPS.md): each true to the files, each with something to do, and a list offered only when
// that list shows the very thing the gap is about. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gapsCard } from "./gaps_card.js";
import { EACH, HANDLED, MOST, buildsOf, gapsOf, handleGap, proven, restingOf } from "./map_gaps.js";
import { joinAnswer } from "./owner_business.js";
import { ownResult, readOwn } from "./own.js";
import { importBills } from "./bill_import.js";
import { importInvoices } from "./importer.js";
import { World } from "../scripts/trial/world.mjs";
import { COMPANIES } from "../scripts/trial/companies.mjs";
import { runGaps } from "../scripts/trial/gaps_bench.mjs";

const company = Object.values(COMPANIES).find((c) => c.key === "ashgrove"), world = new World(company, { seed: 101 });
world.advanceTo(55);
const f = world.files(56, "full"), INPUTS = { rows: importInvoices(f.invoices).rows, bills: importBills(f.bills).rows, setup: {} }, GAPS = gapsOf({ inputs: INPUTS });

test("each gap names one thing, says what to do and what is at stake, and no kind crowds the rest out", () => {
  assert.ok(GAPS.length >= 4 && GAPS.length <= MOST, `${GAPS.length}`);
  for (const g of GAPS) {
    assert.ok(g.title && g.says && g.act && g.stake && g.worth > 0, JSON.stringify(g).slice(0, 300));
    assert.doesNotMatch([g.title, g.says, g.act, g.before, g.stake, g.build?.said].join(" "), /undefined|null|NaN|[\u2013\u2014!]|\brecords?\b/i);
  }
  for (const [k, l] of Map.groupBy(GAPS, (g) => g.kind)) assert.ok(l.length <= EACH, k);
  assert.equal(new Set(GAPS.map((g) => g.id)).size, GAPS.length, "two gaps on one supplier or customer are told apart");
  const calls = GAPS.filter((g) => ["unpaid", "quiet", "dropped"].includes(g.kind)).map((g) => g.on.key);
  assert.equal(new Set(calls).size, calls.length, "one call for one customer");
});

test("a list is offered only when, worked out on these files, it shows what the gap is about", () => {
  const offered = GAPS.filter((g) => g.build);
  assert.ok(offered.length);
  for (const g of offered) assert.ok(ownResult(g.build.own, INPUTS, INPUTS.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), { max: 1000 }).total > 0, g.title);
  const shown = { total: 2, rows: [{ who: "Acme Foods · Valve", lines: [4] }, { who: "Bo's Grill · Hose", lines: [9] }] };
  assert.deepEqual([proven(shown, "Acme Foods"), proven(shown, "Somebody Else"), proven(shown, "Acme Foods", [9]), proven(shown, "Acme Foods", [4, 5]), proven(null, "Acme Foods")], [true, false, false, true, false], "the name, on one of the lines it stands on");
  const keys = buildsOf(GAPS).map((b) => b.key);
  assert.equal(new Set(keys).size, keys.length, "one list however many gaps ask for it");
  assert.ok(buildsOf(GAPS).every((b) => b.when && readOwn(b.own, { rows: INPUTS.rows }).own), "and Keep can take each");
});

test("a list already kept is said, not offered again", () => {
  const b = buildsOf(GAPS)[0], after = gapsOf({ inputs: INPUTS, kept: [b.own] });
  assert.ok(!buildsOf(after).some((x) => x.key === b.key));
  assert.ok(after.some((g) => g.built === b.name));
});

// one invented customer who pays in about 30 days, orders weekly, and what is late set by hand
const D = (n) => new Date(Date.parse("2026-01-05") + n * 86400000).toISOString().slice(0, 10);
const shop = (late, { upTo = 200, who = "Acme Foods", setup = {}, extra = [] } = {}) => {
  const rows = [], add = (name, n, k, what, cents, paid) => rows.push({ line: rows.length + 2, who: name, when: D(n), what, code: what, qty: 1, unitCents: cents, cents, invoice: `${k}${n}`, due: D(n + 30), ...(paid == null ? {} : { paid: D(paid) }) });
  for (let n = 0; n <= upTo; n += 7) { if (!late.length || n < Math.min(...late) || late.includes(n)) add(who, n, "A", "Valve", 40000, late.includes(n) || n + 30 > upTo ? null : n + 30); for (const x of ["Bo's Grill", "Cy's Cafe", "Di's Deli"]) add(x, n, x[0], "Valve", 30000, n + 30 > upTo ? null : n + 30); }
  return { rows: [...rows, ...extra], bills: [], setup };
};
const unpaid = (inputs, today) => gapsOf({ inputs, today }).find((g) => g.kind === "unpaid");
const put = (inputs, g, today) => joinAnswer(inputs, { key: HANDLED(g.id), yes: true }, today);

test("one handled is put away for four weeks of the calendar, whatever the files' last day, and comes back when asked", () => {
  const inputs = shop([133, 140, 147]), g = unpaid(inputs, D(201)), r = put(inputs, g, D(201)), after = { ...inputs, setup: r.setup };
  assert.deepEqual([r.log.what, r.log.detail.on, r.log.detail.act], ["gap_handled", "Acme Foods", g.act], "what was decided is in the log");
  assert.deepEqual([unpaid(after, D(201)), unpaid(after, D(228))], [undefined, undefined]);
  assert.ok(unpaid(after, D(229)), "four weeks on, with no newer file");
  assert.ok(unpaid({ ...after, setup: joinAnswer(after, { key: HANDLED("again"), yes: true }, D(202)).setup }, D(202)));
  for (const bad of ["again", "", "x", "__proto__", "y".repeat(20000)]) assert.ok(handleGap(inputs, HANDLED(bad), D(201)).say, bad.slice(0, 20));
  assert.deepEqual(restingOf({ handled: [null, 5, {}, { kind: "unpaid", who: "x", at: D(201) }] }, D(201)), []);
});

test("one handled comes back at once for something new in it, and not because part of it was put right", () => {
  const was = shop([133, 140, 147]), setup = put(was, unpaid(was, D(201)), D(201)).setup;
  assert.equal(unpaid(shop([140, 147], { setup }), D(203)), undefined, "the oldest was paid");
  assert.ok(unpaid(shop([133, 140, 147, 154], { setup, upTo: 207 }), D(208)), "another went late");
  const joined = { ...was, rows: was.rows.map((r) => (r.who === "Acme Foods" && r.invoice === "A147" ? { ...r, who: "ACME FOODS INC" } : r)), setup: { ...setup, aliases: { customer: { "acme foods": "ACME FOODS INC" } } } };
  assert.equal(unpaid(joined, D(203)), undefined, "a name joined since is the same customer");
});

test("a small thing put away never hides money that customer owes", () => {
  const inputs = shop([133, 140, 147]), setup = { handled: [{ kind: "dropped", of: "customer", who: "acme foods", part: null, seen: [], weight: 10, at: D(200) }] };
  assert.ok(unpaid({ ...inputs, setup }, D(201)));
});

test("a customer with too few paid invoices to have a usual is not called late inside what it has taken before", () => {
  const rows = shop([]).rows.filter((r) => r.who !== "Acme Foods"), mine = [[40, 105], [60, 122], [138, null]].map(([n, paid], i) => ({ line: 9000 + i, who: "Ironvale", when: D(n), what: "Valve", code: "Valve", qty: 1, unitCents: 50000, cents: 50000, invoice: `I${n}`, due: D(n + 30), ...(paid ? { paid: D(paid) } : {}) }));
  assert.equal(unpaid({ rows: [...rows, ...mine], bills: [], setup: {} }, D(201)), undefined);
});

test("every line that looks wrong is on Today, a cost and an invoice there twice included, with its own answer", () => {
  const slip = (change) => { const inputs = { ...INPUTS, rows: INPUTS.rows.map((r) => ({ ...r })), bills: INPUTS.bills.map((b) => ({ ...b })) }; change(inputs); return gapsOf({ inputs, all: true }); };
  const had = new Set(GAPS.map((g) => g.id)), fresh = (gaps, kind) => gaps.filter((g) => g.kind === kind && !had.has(g.id));
  assert.ok(fresh(slip((i) => { const b = i.bills.filter((x) => x.qty > 1).at(-1); b.unitCents *= 10; b.cents *= 10; }), "cost_off").length, "a cost with a slipped decimal");
  const twice = fresh(slip((i) => { const no = i.rows.findLast((x) => x.cents > 0).invoice; for (const r of i.rows.filter((x) => x.invoice === no)) i.rows.push({ ...r, line: 90000 + i.rows.length }); }), "invoiced_twice");
  assert.ok(twice.length && twice[0].answer.yes === "Not a repeat");
  assert.ok(gapsOf({ inputs: INPUTS, all: true }).every((g) => g.kind !== "far_off" || !/quantity/.test(g.title) || !g.build), "a list of prices is never offered for a quantity");
});

test("an order partly in says how much of it is missing, two orders from one supplier are told apart, and an old one is not called late", () => {
  const pos = [], po = (no, on, items, got) => items.forEach((what, i) => pos.push({ line: pos.length + 2, po: no, supplier: "Norden", what, code: what, qty: 2, ordered: D(on), received: got[i] == null ? null : D(got[i]) }));
  for (let n = 0; n < 190; n += 6) po(`P${n}`, n, ["Bolt"], [n + 8]);
  po("P900", 100, ["Bolt", "Nut", "Pin", "Cap"], [108, 108, 108, null]); po("P901", 120, ["Cap"], [null]); po("P001", -420, ["Bolt"], [null]);
  const bills = ["Bolt", "Nut", "Pin", "Cap"].map((what, i) => ({ line: i + 2, when: D(20), supplier: "Norden", who: "Norden", what, code: what, qty: 1, unitCents: 5000, cents: 5000, bill: `B${i}` }));
  const all = gapsOf({ inputs: { ...shop([]), pos, bills }, all: true }).filter((g) => g.kind === "not_arrived");
  assert.deepEqual(all.map((g) => g.title).sort(), ["1 of 4 items on P900 from Norden never came", "P901 from Norden never came"]);
  assert.equal(new Set(all.map((g) => g.id)).size, 2);
  assert.ok(all.every((g) => g.build), "and the list holds each");
});

test("the card draws every word as words, and offers no answer to somebody who can't give one", () => {
  const html = gapsCard(GAPS.map((g, i) => (i ? g : { ...g, title: "<script>x</script>" })), { handled: 2 });
  assert.ok(html.includes("&lt;script&gt;x") && !html.includes("<script>"));
  assert.ok(html.includes("You've handled 2") && html.includes("Show them again"));
  assert.ok(!gapsCard(GAPS, { handled: 2, may: false }).includes("I've handled this") && !gapsCard(GAPS, { handled: 2, may: false }).includes("gap|again"));
  assert.match(gapsCard([], { handled: 1 }), /Handled for now/);
  assert.equal(gapsCard([]), "");
});

test("no invoices, no gaps", () => assert.deepEqual([gapsOf({}), gapsOf({ inputs: { rows: [] } })], [[], []]));

// what gaps_bench.mjs reads over more companies and mornings, held here on one of each. Floors under what it measured on
// 2026-12-22 (quiet 84%, dropped 90%, costs 82%); a list that misses its own gap is never let through
test("the gaps are true in the invented world, and every list offered holds its gap", () => {
  const all = Object.values(COMPANIES).flatMap((c) => runGaps({ company: c, seed: 202, days: [28, 112] })), judged = all.filter((g) => g.truth != null);
  assert.ok(judged.length >= 10);
  assert.ok(judged.filter((g) => g.truth).length / judged.length >= 0.75, `${judged.filter((g) => g.truth).length} of ${judged.length}`);
  assert.ok(all.filter((g) => g.offered).every((g) => g.holds));
});
