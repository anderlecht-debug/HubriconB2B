import test from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "./ontology.js";
import { flowCard, flowOf, stuckSaid, within } from "./flow.js";
import { everyGap } from "./map_gaps.js";
import { workOf } from "./gap_work.js";
import { ownResult, readOwn } from "./own.js";
import { runTool } from "./tool.js";
import { recipe } from "./tool_recipes.js";

const iso = (n) => new Date(Date.UTC(2026, 0, 1) + n * 86400000).toISOString().slice(0, 10);
let line = 1;
const inv = (no, who, day, paid, cents = 10000) => ({ line: ++line, invoice: String(no), when: iso(day), who, what: "Bolts", qty: 1, unitCents: cents, cents, ...(paid == null ? {} : { paid: iso(paid) }) });
/** A customer who pays in about 30 days, one invoice a week from day 0. */
const steady = (who, from, n = 12) => Array.from({ length: n }, (_, i) => inv(from + i, who, i * 7, i * 7 + 28 + (i % 5)));
/** One more invoice, on the last day of the file: the day the others are counted to. */
const last = (day = 109) => inv(999, "Zed Shop", day, null);
const po = (no, supplier, ordered, received, what = "Bar") => ({ line: ++line, po: no, supplier, what, code: what, qty: 1, ordered: iso(ordered), received: received == null ? null : iso(received) });
const map = (inputs) => ontologyOf({ rows: [], bills: [], setup: {}, ...inputs });
const step = (ont, name, of) => flowOf(ont, of).find((s) => s.step === name);

test("usual counts what is still waiting, so a step doesn't look quicker than it is", () => {
  const done = [10, 20, 30].map((days) => ({ days, done: true })), open = [40, 50, 60].map((days) => ({ days, done: false }));
  assert.equal(within(done, 0.5), 20);
  assert.equal(within([...done, ...open], 0.5), 30);
  assert.equal(within([...done, ...open], 0.9), null, "nine in ten have not finished yet");
  assert.equal(within([], 0.5), null);
});

test("an invoice past anything usual for that customer is said, against their own days", () => {
  const ont = map({ rows: [...steady("Oak Mill", 100), ...steady("Fenn Tool", 200), inv(300, "Oak Mill", 60, null, 250000), last()] });
  const s = step(ont, "paid");
  assert.equal(s.held, 1);
  assert.deepEqual([s.stuck[0].name, s.stuck[0].days, s.stuck[0].worth, s.stuck[0].self], ["Oak Mill", 49, 2500, true]);
  assert.deepEqual(stuckSaid("paid", s.stuck[0]), ["Invoice 300. Sent Mar 2, 49 days ago.", "Over the last year Oak Mill usually pays in 30 days, and 9 times in 10 within 32."]);
});

test("a customer who always takes long is not late at the same age", () => {
  const slow = Array.from({ length: 10 }, (_, i) => inv(400 + i, "Slow Co", i * 5, i * 5 + 60));
  const ont = map({ rows: [...steady("Oak Mill", 100), ...slow, inv(500, "Slow Co", 60, null)] });
  assert.equal(step(ont, "paid").held, 0);
});

test("a customer with too few paid is held to the business's own usual, and it says so", () => {
  const ont = map({ rows: [...steady("Oak Mill", 100), ...steady("Fenn Tool", 200), inv(300, "New Shop", 30, null), last()] });
  const [x] = step(ont, "paid").stuck;
  assert.deepEqual([x.name, x.self], ["New Shop", false]);
  assert.equal(stuckSaid("paid", x)[1], "9 in 10 of your invoices are paid within 32 days.");
});

test("a file with no paid dates, and one with too few to say, name nothing late", () => {
  assert.equal(step(map({ rows: steady("Oak Mill", 100).map(({ paid, ...r }) => r) }), "paid"), undefined);
  const few = step(map({ rows: [inv(1, "Oak Mill", 0, 20), inv(2, "Oak Mill", 5, null), inv(3, "Fenn Tool", 90, null)] }), "paid");
  assert.deepEqual([few.waiting, few.held, few.usual], [2, 0, null]);
});

test("open over a year is said apart, never as late, and never moves the usual", () => {
  const rows = [...steady("Oak Mill", 100), ...steady("Fenn Tool", 200)].map((r) => ({ ...r }));
  const ont = map({ rows: [...rows, inv(1, "Oak Mill", -400, null), last()] }), s = step(ont, "paid");
  assert.deepEqual([s.old.length, s.held, s.waiting, s.usual], [1, 0, 1, 29]);
  assert.match(flowCard(ont), /1 more, \$100, has been open over a year\. It may be paid and not marked\. It is <a [^>]*>invoice 1<\/a>, Oak Mill\./);
});

test("days are counted to the file's last day, so an old export is not a stall", () => {
  const rows = [...steady("Oak Mill", 100), inv(300, "Oak Mill", 100, null)];
  const ont = ontologyOf({ rows, bills: [{ line: 2, when: iso(300), supplier: "Bar Co", what: "Bar", qty: 1, unitCents: 1, cents: 1 }], setup: {} });
  assert.equal(step(ont, "paid").held, 0);
});

test("a credit or an invoice of nothing waits for nobody", () => {
  const ont = map({ rows: [...steady("Oak Mill", 100), inv(300, "Oak Mill", 20, null, -5000), inv(301, "Oak Mill", 20, null, 0), last()] });
  assert.equal(step(ont, "paid").waiting, 1, "only the last day's");
});

test("a purchase order is one thing, and waits until its last line is in", () => {
  const usual = Array.from({ length: 8 }, (_, i) => [po(`P${i}`, "Bar Co", i * 7, i * 7 + 10), po(`P${i}`, "Bar Co", i * 7, i * 7 + 11, "Rod")]).flat();
  const ont = map({ rows: steady("Oak Mill", 100), pos: [...usual, po("P99", "Bar Co", 20, 30), po("P99", "Bar Co", 20, null, "Rod")] });
  const s = step(ont, "arrived");
  assert.deepEqual([s.waiting, s.held, s.usual], [1, 1, 11]);
  assert.equal(stuckSaid("arrived", s.stuck[0])[0], "Purchase order P99. Sent Jan 21, 57 days ago. 1 of its 2 lines still to come.");
  assert.equal(ont.get("purchase_order", s.stuck[0].things[0].key).item, "Rod", "it opens the line still to come");
});

test("a job past its day is late; one not yet due is not", () => {
  const entered = { job: [{ job: "J1", account: "Oak Mill", what: "Frame", due: iso(80), status: "open" }, { job: "J2", account: "Oak Mill", what: "Frame", due: iso(200), status: "open" }] };
  const ont = map({ rows: steady("Oak Mill", 100, 13), setup: { entered } }), s = step(ont, "made");
  assert.deepEqual([s.waiting, s.held, s.stuck[0].things[0].no], [2, 1, "J1"]);
  assert.match(stuckSaid("made", s.stuck[0])[0], /^Job J1\. Was due Mar 22, \d+ days ago\.$/);
});

test("a step that slowed for every customer is said once, and more work from a slow payer is not that", () => {
  const who = ["A Co", "B Co", "C Co", "D Co"], weeks = Array.from({ length: 52 }, (_, i) => i), jitter = (i, k) => ((i * 7 + k * 3) % 5) - 2;
  const rows = (lag) => weeks.flatMap((w) => who.map((n, k) => { const d = w * 7, p = d + lag(w, k) + jitter(w, k); return inv(`${n}${w}`, n, d, p <= 364 ? p : null); }));
  const slow = step(map({ rows: rows((w) => (w < 36 ? 30 : 42)) }), "paid").slower;
  assert.deepEqual(slow, { days: 12 });
  assert.equal(step(map({ rows: rows(() => 30) }), "paid").slower, null);
  const mix = weeks.flatMap((w) => who.flatMap((n, k) => Array.from({ length: k === 3 && w > 36 ? 4 : 1 }, (_, j) => { const d = w * 7, p = d + (k === 3 ? 60 : 30) + jitter(w + j, k); return inv(`${n}${w}${j}`, n, d, p <= 364 ? p : null); })));
  assert.equal(step(map({ rows: mix }), "paid").slower, null);
});

test("the card: the map names customers, a customer's page names their invoices, and one with nothing late has no card", () => {
  const ont = map({ rows: [...steady("Oak <Mill>", 100), ...steady("Fenn Tool", 200), inv(300, "Oak <Mill>", 40, null), inv(301, "Oak <Mill>", 41, null), last()] });
  const href = ({ thing, key }) => `#${thing}=${key}`, all = flowCard(ont, {}, { href });
  assert.match(all, /href="#customer=oak &lt;mill&gt;">Oak &lt;Mill&gt;<\/a> <span>\$200<\/span>/);
  const key = ont.things("customer").find((c) => /Oak/.test(c.account))._key, own = flowCard(ont, { thing: "customer", key }, { href });
  assert.match(own, />Invoice 300<\/a>[\s\S]*>Invoice 301<\/a>/);
  assert.match(own, /Oak &lt;Mill&gt; usually pays in 30 days/);
  assert.equal(flowCard(ont, { thing: "customer", key: ont.things("customer").find((c) => c.account === "Fenn Tool")._key }), "");
  assert.equal(flowCard(map({})), "");
});

// ── what an office never marked is not late ──
const WHO = ["A Co", "B Co", "C Co", "D Co"];
/** Four customers, an invoice each a week for a year, paid in about 30 days; alter(row, week, customer) changes one. */
const year = (alter = (r) => r) => Array.from({ length: 52 }, (_, w) => WHO.map((n, k) => { const p = w * 7 + 28 + ((w * 7 + k * 3) % 5); return alter(inv(`${n[0]}${w}`, n, w * 7, p <= 357 ? p : null), w, k); })).flat();
const unpaid = ({ paid, ...r }) => r;

test("ones that later ones have overtaken, where it happens often, are said apart and not called late", () => {
  const ont = map({ rows: year((r, w, k) => ((w * 4 + k) % 13 === 0 && w < 40 ? unpaid(r) : r)) }), s = step(ont, "paid");
  assert.equal(s.held, 0);
  assert.equal(s.skipped.length, 13);
  assert.match(flowCard(ont), /13 are past the usual while later ones have gone through\. They may be paid and not marked, or missed\. The largest: <a [^>]*>invoice A39<\/a>, A Co; /);
  const one = step(map({ rows: year((r, w, k) => (w === 30 && k === 1 ? unpaid(r) : r)) }), "paid");
  assert.deepEqual([one.held, one.skipped.length, one.stuck[0].things[0].no], [1, 0, "B30"], "a single one is worth a row of its own");
});

test("weeks before the office began marking payments are left out, and one large customer who stops is not such a week", () => {
  const began = map({ rows: year((r) => (r.paid && r.paid < iso(250) ? unpaid(r) : r)) }), s = step(began, "paid");
  assert.equal(s.held, 0);
  assert.ok(s.dark > 80, String(s.dark));
  assert.equal(s.usual, 30);
  const big = Array.from({ length: 300 }, (_, i) => inv(`Z${i}`, "Big Co", i, i < 150 ? i + 30 : null));
  const stopped = step(map({ rows: [...year(), ...big] }), "paid");
  assert.equal(stopped.dark, 0);
  assert.equal(stopped.stuck[0].name, "Big Co");
});

test("a customer with nothing marked at all is named as that", () => {
  const ont = map({ rows: year((r, w, k) => (k === 2 ? unpaid(r) : r)) }), s = step(ont, "paid");
  assert.deepEqual([s.held, s.never.map((x) => x.name), s.usual], [0, ["C Co"], 30]);
  assert.match(flowCard(ont), /No invoice for <a [^>]*>C Co<\/a> is marked paid, and several wait past the usual: \$4,200\./);
});

test("a paid date typed a year ahead is not a payment, and doesn't move the day everything is counted to", () => {
  const plain = step(map({ rows: year() }), "paid"), typed = step(map({ rows: year((r, w, k) => (w === 47 && k === 0 ? { ...r, paid: iso(700) } : r)) }), "paid");
  assert.deepEqual([typed.end, typed.held], [plain.end, 0]);
});

test("payments nobody has entered for weeks are not stalls: the card says when marking stopped", () => {
  const ont = map({ rows: year((r) => (r.paid > iso(270) ? unpaid(r) : r)) }), s = step(ont, "paid");
  assert.deepEqual([s.held, s.quiet, s.slower], [0, true, null]);
  assert.match(flowCard(ont), /Nothing is marked paid after Sep 2\d, so one since then may still show here\./);
  assert.doesNotMatch(flowCard(ont), /None past/, "what nobody marked is not said to be on time");
});

test("an invoice is never called late before its due date", () => {
  const rows = year(), slow = { ...inv("L1", "A Co", 250, null), due: iso(340) };
  assert.equal(step(map({ rows: [...rows, slow] }), "paid").held, 0);
  assert.equal(step(map({ rows: [...rows, { ...slow, due: iso(280) }] }), "paid").held, 1);
});

test("a quote for someone with no invoice yet opens the quote; one answered with no day is left out", () => {
  const quote = Array.from({ length: 20 }, (_, i) => ({ quote: `Q${i}`, account: WHO[i % 4], date: iso(i * 14), total_usd: 100, status: "won", decided: iso(i * 14 + 10) }));
  const entered = { quote: [...quote, { quote: "Q90", account: "New Prospect", date: iso(200), total_usd: 5, status: "open" }, { quote: "Q91", account: "A Co", date: iso(300), total_usd: 5, status: "lost" }] };
  const ont = map({ rows: year(), setup: { entered } }), s = step(ont, "decided");
  assert.deepEqual([s.waiting, s.usual, s.stuck[0].known], [1, 10, false]);
  assert.match(flowCard(ont, {}, { href: ({ thing, key }) => `#${thing}=${key}` }), /href="#quote=Q90">New Prospect<\/a>/);
});

test("a large new customer who has paid nothing is never missed: who holds the money, and the longest wait, are said", () => {
  const big = [0, 1, 2].map((i) => inv(`N${i}`, "Newco", 300 + i * 7, null, 90000000)), html = flowCard(map({ rows: [...year(), ...big] }));
  assert.match(html, /The longest wait is <a [^>]*>invoice N0<\/a>, Newco: \d+ days\./);
  assert.match(html, /Newco<\/a> has \$2,700,000 of the \$2,70\d,\d00 waiting\./);
  assert.doesNotMatch(html, /None past/, "nobody can say so of one with no usual yet");
  assert.doesNotMatch(flowCard(map({ rows: [...year(), ...big] }), {}, { sees: (kind, prop) => prop == null }), /\$|has .* of the/);
});

test("nothing is said to be in time beside something open for over a year", () => {
  const entered = { job: [{ job: "J1", account: "A Co", due: iso(-100), status: "open" }, { job: "J2", account: "A Co", due: iso(500), status: "open" }] };
  const html = flowCard(map({ rows: year(), setup: { entered } }));
  assert.match(html, /1 more has been open over a year\. It may be done and not marked\./);
  assert.doesNotMatch(html, /None late/);
});

test("past due is one count: the map says what the Past due list says, to one day, and says that day, whatever was paid after it", () => {
  const due = (r, n) => ({ ...r, due: iso(n) });
  const rows = (paid) => [...steady("Oak Mill", 100).map((r) => due(r, 60)), due(inv(300, "Oak Mill", 40, null), 70), due(inv(301, "Oak Mill", 90, null), 110), due(inv(302, "Oak Mill", 90, null), 111), last(), due(inv(303, "Fenn Tool", 80, paid), 130)];
  const listed = (ont) => runTool(recipe("late_invoices", {}).tool, ont).count;
  // the last invoice is Apr 20. A payment two days after it, or none since the 15th, moves nothing: one day for every screen
  for (const paid of [111, 104]) {
    const on = map({ rows: rows(paid) }), s = step(on, "paid");
    assert.deepEqual([s.overdue, listed(on), s.end], [1, 1, iso(109)]);
    assert.match(flowCard(on), /1 past due[,<]/);
    assert.match(flowCard(on), /As of Apr 20/);
    assert.deepEqual(ownResult({ recipe: "late_invoices", inputs: {}, name: "x", asked: "x" }, { rows: rows(paid) }, iso(109)).rows.map((r) => r.says), ["$100, due Mar 12: 39 days late on Apr 20."]);
    assert.equal(stuckSaid("paid", s.stuck[0])[0], "Invoice 300. Sent Feb 10, 69 days ago, and due Mar 12.");
  }
  // days since it was sent and days past due are two counts: the longest wait gives its due day too
  const one = map({ rows: [...steady("Oak Mill", 100), due(inv(300, "Oak Mill", 80, null), 100), last()] });
  assert.match(flowCard(one), /The longest wait is <a [^>]*>invoice 300<\/a>, Oak Mill: 29 days\. It was due Apr 11\./);
});

test("two old invoices paid late don't excuse the rest of the same late spell: their usual is how they paid before it", () => {
  const due = (r) => ({ ...r, due: iso(Math.round((Date.parse(r.when) - Date.UTC(2026, 0, 1)) / 86400000) + 30) });
  // twelve paid in about 30 days, then six not: at day 175 the two oldest are paid, about 90 days late, and four are still out
  const spell = [84, 91, 98, 105, 112, 119], rows = (paid) => [...steady("Oak Mill", 100), ...steady("Fenn Tool", 200, 24), ...spell.map((d, i) => inv(300 + i, "Oak Mill", d, i < paid ? 172 : null)), last(175)].map(due);
  const owes = (n) => step(map({ rows: rows(n) }), "paid").stuck.find((s) => s.name === "Oak Mill");
  assert.equal(owes(0).count, 6);
  const two = owes(2);
  assert.ok(two, "still 56 to 77 days out, and gone from the list"); assert.deepEqual([two.count, two.usual, two.most], [4, 30, 32]);
  assert.equal(owes(6), undefined, "all paid, nothing is said");
  // Today says so too, for what is past its day
  const g = everyGap({ inputs: { rows: rows(2), bills: [], setup: {} }, ont: map({ rows: rows(2) }) }).list.find((x) => x.kind === "unpaid");
  assert.equal(g.on.title, "Oak Mill"); assert.match(g.says, /^4 invoices past due, the oldest by 47 days\. Before these they usually took 30 days to pay/);
  // one who has always paid at 80 days is no later than ever
  const slow = Array.from({ length: 14 }, (_, i) => due(inv(400 + i, "Slow Co", i * 5, i * 5 + 80))), out = [90, 97].map((d, i) => due(inv(500 + i, "Slow Co", d, null)));
  assert.equal(step(map({ rows: [...steady("Fenn Tool", 200, 24).map(due), ...slow, ...out, due(last(175))] }), "paid").stuck.find((s) => s.name === "Slow Co"), undefined);
});

test("the last year is 365 days, the last day in the files one of them: a day more is not in it, whichever list says it", () => {
  const rows = [inv(1, "Oak Mill", 0, 20, 700000), ...Array.from({ length: 31 }, (_, i) => inv(2 + i, "Oak Mill", 1 + i * 9, 30 + i * 9, 10000)), inv(99, "Zed Shop", 365, null)], ont = map({ rows });
  const t = runTool(recipe("gone_quiet", { days: 7 }).tool, ont); assert.equal(t.blocks.find((b) => b.rows)?.rows[0].values.at(-1), 3100, JSON.stringify(t).slice(0, 400));
  assert.match(ownResult(readOwn({ name: "Quiet", asked: "who is quiet", measure: "days_since_order", op: "over", value: 60 }, { rows }).own, { rows }, iso(365)).rows[0].says, /\$3,100 with you in the last year/);
});

const dues = (r) => ({ ...r, due: iso(Math.round((Date.parse(r.when) - Date.UTC(2026, 0, 1)) / 86400000) + 30) });
const today = (rows, kind) => { const inputs = { rows: rows.map(dues), bills: [], setup: {} }; return everyGap({ inputs, ont: map(inputs) }).list.filter((g) => g.kind === kind); };
/** Three who always pay at 80 days: what everybody takes, slow ones included, is then far past anybody's terms. */
const SLOW = [0, 1, 2].flatMap((k) => Array.from({ length: 20 }, (_, i) => inv(700 + k * 50 + i, `Slow ${k}`, i * 10, i * 10 + 80)));

test("a new customer is held to the due day on the invoice, however slowly the others pay", () => {
  const rows = [...steady("Oak Mill", 100, 37), ...SLOW, inv(900, "Newly Weld", 215, null, 900000), inv(901, "Just Sent", 260, null, 500000), last(295)], g = today(rows, "unpaid");
  assert.deepEqual(g.map((x) => [x.on.title, x.worth]), [["Newly Weld", 9000], ["Just Sent", 5000]], "50 days past due, then one 5 days past it");
  assert.equal(g[0].title, "Newly Weld hasn't paid you"); assert.equal(g[1].title, "Just Sent is past due"); assert.match(g[1].says, /^1 invoice, 5 days past due\. Not paid as of your files/);
  assert.match(g[0].says, /^1 invoice, 50 days past due\. No payment from them is in your files yet, so this goes by the due day; by /);
  assert.equal(stuckSaid("paid", step(map({ rows: rows.map(dues) }), "paid").stuck[0])[1], "Too few of theirs are paid to say what is usual for them, so this goes by the due day.");
  // three unpaid and nothing ever marked: new, it is said; one for whom nothing was marked all year is one whose payments are kept elsewhere
  const three = (from, step_) => [0, 1, 2].map((i) => inv(910 + i, "Big First", from + i * step_, null, 400000));
  assert.deepEqual(today([...steady("Oak Mill", 100, 37), ...three(180, 14), last(295)], "unpaid").map((x) => x.on.title), ["Big First"]);
  assert.deepEqual(step(map({ rows: [...steady("Oak Mill", 100, 37), ...three(20, 100), last(295)].map(dues) }), "paid").never.map((x) => x.name), ["Big First"]);
});

test("a customer who used to pay slowly and got better is held to how they pay now, and one who still pays slowly is past due but not behind", () => {
  const got = (n) => [...Array.from({ length: 10 }, (_, i) => inv(800 + i, "Better Paint", i * 10, i * 10 + 80)), ...Array.from({ length: n }, (_, i) => inv(820 + i, "Better Paint", 105 + i * 13, 105 + i * 13 + 28))];
  const out = [inv(850, "Better Paint", 227, null, 710000), inv(851, "Slow 0", 227, null, 710000), last(295)], g = today([...steady("Oak Mill", 100, 37), ...SLOW, ...got(9), ...out], "unpaid");
  assert.deepEqual(g.map((x) => [x.on.title, x.worth]), [["Better Paint", 7100], ["Slow 0", 7100]]);
  assert.match(g[0].says, /They usually take 28 days to pay/); assert.equal(g[0].title, "Better Paint is behind on paying you");
  // past its day, so it is said, after the rest and as their way: never as behind
  assert.equal(g[1].title, "Slow 0 is past due"); assert.ok(g[1].way); assert.match(g[1].says, /none of these has waited longer than they have taken before/);
});

test("a customer who went quiet and owes past-due money: the row says so, and no note is written to win them back", () => {
  const rows = [...["Oak Mill", "Fenn Tool", "Dell Mill"].flatMap((who, k) => steady(who, 100 + k * 50, 40)).map((r) => (r.paid > iso(280) ? { ...r, paid: undefined } : r)), ...Array.from({ length: 14 }, (_, i) => inv(600 + i, "Late Steel", i * 14, i * 14 + 70)), inv(640, "Late Steel", 210, null, 250000), inv(641, "Late Steel", 224, null, 260000), last(280)];
  const [g] = today(rows, "quiet"), ont = map({ rows: rows.map(dues) });
  assert.equal(g.on.title, "Late Steel"); assert.match(g.says, /They also owe you \$5,100 past due\.$/);
  assert.equal(workOf(g, { inputs: { setup: {} }, ont, person: null, business: null }).note, undefined);
  const paid = today(rows.map((r) => (r.paid || r.who !== "Late Steel" ? r : { ...r, paid: iso(275) })), "quiet")[0];
  assert.doesNotMatch(paid.says, /owe/, "nothing owed, nothing said");
});
