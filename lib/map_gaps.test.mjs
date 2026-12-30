// Gaps on the map (docs/build/GAPS.md): each true to the files, each with something to do, and a list offered only when
// that list shows the very thing the gap is about. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EACH, HANDLED, MOST, gapsOf, handleGap, restingOf } from "./map_gaps.js";
import { joinAnswer } from "./owner_business.js";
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

test("a gap offers no list of its own: what is built for it is their own LLM's work", () => {
  assert.ok(GAPS.every((g) => !g.build && !g.built));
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
});

test("an order partly in says how much of it is missing, two orders from one supplier are told apart, and an old one is not called late", () => {
  const pos = [], po = (no, on, items, got) => items.forEach((what, i) => pos.push({ line: pos.length + 2, po: no, supplier: "Norden", what, code: what, qty: 2, ordered: D(on), received: got[i] == null ? null : D(got[i]) }));
  for (let n = 0; n < 190; n += 6) po(`P${n}`, n, ["Bolt"], [n + 8]);
  po("P900", 100, ["Bolt", "Nut", "Pin", "Cap"], [108, 108, 108, null]); po("P901", 120, ["Cap"], [null]); po("P001", -420, ["Bolt"], [null]);
  const bills = ["Bolt", "Nut", "Pin", "Cap"].map((what, i) => ({ line: i + 2, when: D(20), supplier: "Norden", who: "Norden", what, code: what, qty: 1, unitCents: 5000, cents: 5000, bill: `B${i}` }));
  const all = gapsOf({ inputs: { ...shop([]), pos, bills }, all: true }).filter((g) => g.kind === "not_arrived");
  assert.deepEqual(all.map((g) => g.title).sort(), ["1 of 4 items on P900 from Norden never came", "P901 from Norden never came"]);
  assert.equal(new Set(all.map((g) => g.id)).size, 2);
});

test("an unpaid invoice past its due day is a gap with no paid history to go by, counted to the last day they speak for, and says what the files can't know", () => {
  // three sold to once, no paid day anywhere: only the open invoices file says who owes
  const plain = (who, n, due, more = {}) => ({ line: 900 + n, who, when: D(n), what: "Pump", code: "Pump", qty: 1, unitCents: 90000, cents: 90000, invoice: `N${n}`, due: D(due), ...more });
  const told = { open: true, left: 90000 }, unpaidOf = (rows, today) => gapsOf({ inputs: { rows, bills: [], setup: {}, today }, today }).filter((g) => g.kind === "unpaid");
  const rows = [plain("New Mill", 150, 180, told), plain("Late Since", 180, 205, told), plain("Not Yet", 190, 260, told), plain("Paid Up", 160, 190, { open: false }), plain("Last Sale", 200, 230, { open: false })];
  // "Late Since" fell due 5 days after the files end: by D(212) it may have been paid, and nobody can know, so it is not called late
  const now = unpaidOf(rows, D(212));
  assert.deepEqual(now.map((g) => [g.on.title, g.worth]), [["New Mill", 900]]);
  assert.match(now[0].says, /^1 invoice, 20 days past due\. Not paid as of your files, which end Jul 24\.$/);
  // a list of open invoices that speaks for a later day than the sales is the file that says so, and is counted to
  const list = (to, day) => unpaidOf(rows.map((r) => (r.open ? { ...r, told: D(to) } : r)), D(day));
  assert.deepEqual(list(212, 220).map((g) => g.on.title).sort(), ["Late Since", "New Mill"]);
  assert.match(list(212, 220).find((x) => x.on.title === "Late Since").says, /^1 invoice, 7 days past due\. Not paid as of Aug 5, the last day on your list of open invoices\.$/);
  assert.match(list(190, 220)[0].says, /^1 invoice, 10 days past due\. Not paid as of Jul 14, the last day on your list of open invoices\.$/, "and one older than the sales speaks only for its own days");
  const credit = { ...plain("New Mill", 195, 195), cents: -90000, unitCents: -90000, qty: 1, open: true, left: -90000, invoice: "C1", due: null };
  assert.deepEqual(unpaidOf([...rows, credit].map((r) => (r.open ? { ...r, told: D(212) } : r)), D(212)).map((x) => x.on.title), ["Late Since"], "a credit that covers it");
});

test("a blank paid day in weeks nobody marked is never called unpaid outright", () => {
  // everybody's last ten weeks carry no paid day at all: the file is behind, not the customers
  const inputs = shop([]), rows = inputs.rows.map((r) => (r.when > D(120) ? { ...r, paid: undefined } : r));
  const all = gapsOf({ inputs: { ...inputs, rows, today: D(215) }, today: D(215), all: true }).filter((g) => g.kind === "unpaid");
  for (const g of all) { assert.doesNotMatch(g.title, /is past due$/); assert.match(g.says, /if they have paid, your file doesn't say so/); }
  // one who once took 70 days: past the due day now, no longer than they have taken, and nobody marked anybody since. Nothing says they are late
  const once = rows.map((r) => (r.who === "Di's Deli" && r.when === D(28) ? { ...r, paid: D(98) } : r)).map((r) => (r.when > D(126) ? { ...r, paid: undefined } : r.when > D(120) ? { ...r, paid: D(156) } : r));
  const said = gapsOf({ inputs: { ...inputs, rows: once, today: D(202) }, today: D(202), all: true }).filter((g) => g.kind === "unpaid").map((g) => g.on.title);
  assert.ok(said.length > 0 && !said.includes("Di's Deli"), said.join(", "));
});

test("no invoices, no gaps", () => assert.deepEqual([gapsOf({}), gapsOf({ inputs: { rows: [] } })], [[], []]));

// what gaps_bench.mjs reads over more companies and mornings, held here on one of each. Floors under what it measured on
// 2026-12-22 (quiet 84%, dropped 90%, costs 82%)
test("the gaps are true in the invented world", () => {
  const all = Object.values(COMPANIES).flatMap((c) => runGaps({ company: c, seed: 202, days: [28, 112] })), judged = all.filter((g) => g.truth != null);
  assert.ok(judged.length >= 10);
  assert.ok(judged.filter((g) => g.truth).length / judged.length >= 0.75, `${judged.filter((g) => g.truth).length} of ${judged.length}`);
});
