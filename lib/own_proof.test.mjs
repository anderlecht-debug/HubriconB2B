// What a kept list brought, read off the owner's files (lib/own_proof.js): small invented rows whose answers are
// counted by hand. The rule is told what a list showed and when, never what the owner did, so each case is an account
// or a supplier's item with its prices on its documents, and what the rule may and may not read off them. Every
// business, account and figure here is invented. scripts/trial/worth.mjs runs the same rule for six months on two
// invented companies that answer back (docs/build/PROVING.md, round four).
import { test } from "node:test";
import assert from "node:assert/strict";
import { GOING_DAYS, KEPT_BUYING, MIN_OTHERS, PRICE_COUNTS, builtMonth, builtProof, filesUpTo, firstShown, kindOf, rowsShown, shownBy } from "./own_proof.js";
import { ownResult, readOwn } from "./own.js";

const DAY = 86400000, D0 = Date.UTC(2026, 5, 1);   // day 0 is 2026-06-01, the day the lists first show their rows
const d = (n) => new Date(D0 + n * DAY).toISOString().slice(0, 10);
let n = 1, b = 1;
const inv = (who, day, code, qty, unitCents) => ({ line: ++n, who, when: d(day), what: `Item ${code}`, code, qty, unitCents, cents: qty * unitCents, invoice: `${who}-${day}` });
const bill = (supplier, day, code, qty, unitCents, credit = false) => ({ line: ++b, supplier, when: d(day), what: `Item ${code}`, code, qty, unitCents, cents: qty * unitCents, credit });
const OTHERS = ["Oak", "Pine", "Quay", "Reed"];
/** Four other accounts buying an item, ten at a time, each at the same price on the same days. */
const others = (code, path) => OTHERS.flatMap((who) => path.map(([day, unit]) => inv(who, day, code, 10, unit)));
const account = (who, code, path) => path.map(([day, qty, unit]) => inv(who, day, code, qty, unit));

const ROWS = [
  // item X: the price went from $10 to $11 before day 0, and has not moved since
  ...others("X", [[-60, 1000], [-30, 1100], [25, 1100], [50, 1100]]),
  ...account("Ames", "X", [[-60, 10, 1000], [-20, 10, 1000], [20, 10, 1100], [45, 10, 1100]]),               // left on $10; moved to $11 after day 0
  ...account("Ellis", "X", [[-40, 10, 1000], [-20, 10, 1000], [0, 10, 1000], [20, 9, 1100], [40, 10, 1100]]),   // the same, and it gave a unit up
  ...account("Ives", "X", [[-40, 10, 1000], [-20, 10, 1000], [0, 10, 1000], [20, 4, 1100], [40, 4, 1100]]),     // the same, and it buys under half of what it did
  ...account("Gray", "X", [[20, 10, 1100]]),                                                                  // never bought it before day 0
  ...account("Hale", "X", [[-20, 10, 1000], [20, 10, 1000], [45, 10, 1000]]),                                 // left on $10, and still on it
  // item Y: $10 to $11 before day 0, and everyone's price rose again, to $11.50, on day 15
  ...others("Y", [[-60, 1000], [-30, 1100], [25, 1150], [50, 1150]]),
  ...account("Burke", "Y", [[-25, 10, 1100], [20, 10, 1150]]),   // never behind: its price only rose with everyone's
  ...account("Cole", "Y", [[-20, 10, 1000], [20, 10, 1150]]),    // left on $10, moved to today's $11.50
  // item W: everyone's price rose a tenth on day 15; Dunn has always paid less than the others
  ...others("W", [[-30, 1100], [25, 1210], [50, 1210]]),
  ...account("Dunn", "W", [[-25, 10, 900], [20, 10, 990]]),
  // item Z: one other account buys it
  inv("Oak", -30, "Z", 10, 1100), inv("Oak", 25, "Z", 10, 1100),
  ...account("Frey", "Z", [[-20, 10, 1000], [20, 10, 1100]]),
];
const BILLS = [
  bill("Northgate", -40, "R", 10, 800), bill("Northgate", -10, "R", 10, 880),   // lines 2 and 3: $8.00, then up a tenth
  bill("Northgate", 5, "R", 10, 880),                                            // still up: nothing
  bill("Northgate", 35, "R", 10, 840),                                           // 40 cents under, on ten: $4
  bill("Northgate", 40, "R", 1, 100, true),                                      // a credit note is not a cost
  bill("Northgate", 50, "R", 5, 900),                                            // dearer still: nothing
  bill("Other Supply", 36, "R", 100, 700),                                       // another supplier's cost is not this one's
  bill("Northgate", 65, "R", 10, 760),                                           // under what it cost before the rise: read down to $8.00 only
];
const IN = { rows: ROWS, bills: BILLS };
const list = (raw) => { const r = readOwn({ asked: "test", every: "monday", ...raw }, { rows: ROWS }); assert.ok(r.own, r.say); return r.own; };
const PRICES = list({ name: "Prices behind cost", reading: "stale_prices" });
const COSTS = list({ name: "Suppliers that went up", reading: "supplier_rises" });
const show = (own, whos, day = 0) => firstShown([], rowsShown(own, whos.map((who) => ({ who, lines: [] })), IN), d(day));
const read = (shown, from, to, inputs = IN) => builtProof({ shown, inputs, from: d(from), to: d(to) });

test("only a list of costs or of prices can be read; a list of accounts gone quiet is credited nothing", () => {
  assert.equal(kindOf(COSTS), "cost");
  assert.equal(kindOf(PRICES), "price");
  assert.equal(kindOf(list({ name: "On an old sheet", query: { table: "prices", where: [{ field: "current", op: "=", value: true }], group_by: ["account"], measures: [{ op: "count" }] } })), "price");
  const quiet = list({ name: "Quiet", measure: "days_since_order", op: "over", value: 30 });
  assert.equal(kindOf(quiet), null);
  assert.deepEqual(rowsShown(quiet, [{ who: "Ames", lines: [] }], IN), []);
  assert.equal(kindOf(null), null);
  assert.equal(kindOf({ name: "Not a list" }), null);
});

test("a supplier's cost under what the list showed is read on what was bought since, in the days asked for and no others", () => {
  const shown = firstShown([], rowsShown(COSTS, [{ who: "Northgate · Item R", lines: [2, 3] }], IN), d(0));
  assert.deepEqual(shown, [{ list: "Suppliers that went up", kind: "cost", who: "Northgate · Item R", supplier: "Northgate", item: "R", floorCents: 800, day: d(0) }]);
  assert.equal(read(shown, 0, 30).cents, 0, "the cost is still up");
  const two = read(shown, 30, 60);
  assert.equal(two.cents, 400);
  assert.deepEqual(two.parts.map((p) => [p.kind, p.who, p.lines]), [["cost", "Northgate · Item R", [5]]]);
  assert.equal(two.parts[0].says, "Northgate · Item R cost you $4 less than at the cost it had gone up to, on what you bought from Jul 1 to Jul 30.");
  // $7.60 is under the $8.00 it cost before the rise: the list is credited the rise it showed, 80 cents on ten, and no more
  assert.equal(read(shown, 60, 90).cents, 800);
  // a row whose bills cannot be found is not a row that can be read
  assert.deepEqual(rowsShown(COSTS, [{ who: "Nobody · Nothing", lines: [999] }], IN), []);
  // a cost that had not gone up when the list showed it (the row points at one bill): nothing to take back
  assert.equal(read(firstShown([], rowsShown(COSTS, [{ who: "Northgate · Item R", lines: [3] }], IN), d(0)), 30, 90).cents, 0);
});

test("a price moved is read above the old price, on what was bought, in every month it is still paid, and half of it is counted", () => {
  assert.equal(PRICE_COUNTS, 0.5);
  const shown = show(PRICES, ["Ames"]);
  // day 20: ten at $11, $1 over the $10 it paid before; the others paid $11 then and pay $11 now: $10 paid, $5 counted
  const one = read(shown, 0, 30);
  assert.equal(one.cents, 500);
  assert.equal(one.parts[0].paid_cents, 1000);
  assert.equal(one.parts[0].says, "Ames paid $10 more at the prices moved since this list showed it, on what it bought from Jun 2 to Jun 30. $5 of it is counted: a higher price loses some units, and one account's orders cannot show how many.");
  assert.equal(read(shown, 30, 60).cents, 500, "and again the month after, on the ten it bought on day 45");
  assert.equal(read(shown, 60, 90).cents, 0, "a month it bought nothing in reads nothing");
  assert.deepEqual(builtMonth({ shown, inputs: IN, startedAt: `${d(0)}T15:00:00Z`, k: 2 }), { k: 2, from: d(30), to: d(60), ...read(shown, 30, 60) });
});

test("an account still on its old price, one never behind, and one that only rose with everyone's, read nothing", () => {
  assert.equal(read(show(PRICES, ["Hale"]), 0, 60).cents, 0, "shown, and nothing moved");
  // Burke paid $11 like the others when the list showed it; its $11.50 is everyone's rise
  assert.equal(read(show(PRICES, ["Burke"]), 0, 60).cents, 0);
  // Dunn paid $9 against the others' $11, and its price rose a tenth when theirs did: $9.90 is the old price kept in step
  assert.equal(read(show(PRICES, ["Dunn"]), 0, 60).cents, 0);
  // Gray first bought the item after the list showed it: that is an item bought for the first time, which is not read
  assert.equal(read(show(PRICES, ["Gray"]), 0, 60).cents, 0);
  // a list that shows an account after its price had moved has not moved it
  assert.equal(read(show(PRICES, ["Ames"], 21), 0, 60).cents, 0);
});

test("a price moved while everyone's rose too is read for no more than the account was behind", () => {
  // Cole: $10 to $11.50. The others went $11 to $11.50 over the same days, so $10 kept in step is $10.45: $1.05 over
  // it, and Cole was $1 behind them: $1 on ten
  assert.equal(read(show(PRICES, ["Cole"]), 0, 30).parts[0].paid_cents, 1000);
  assert.equal(read(show(PRICES, ["Cole"]), 0, 30).cents, 500);
});

test("what an account paid extra is read on the units it bought; one that buys under half of what it did reads nothing", () => {
  // (the dollars here are what was paid extra; half of each is counted)
  assert.equal(KEPT_BUYING, 0.5);
  // Ellis bought nine where it used to buy ten: nine at $1 more, then ten at $1 more. The unit it gave up is not taken off
  const ellis = show(PRICES, ["Ellis"]);
  assert.equal(read(ellis, 0, 30).parts[0].paid_cents, 900);
  assert.equal(read(ellis, 30, 60).parts[0].paid_cents, 1000);
  // Ives, days 30 to 59: four at $1 more. Since the move on day 20 it bought 8, against 20 in the forty days before
  const ives = show(PRICES, ["Ives"]);
  assert.equal(read(ives, 30, 60).cents, 0);
  // days 0 to 29: the ten days before the move hold no order to set the ten since against, so its four are read
  assert.equal(read(ives, 0, 30).parts[0].paid_cents, 400);
});

test("an item too few others buy, and a day the others have not bought since, read nothing yet", () => {
  assert.equal(MIN_OTHERS, 3);
  assert.equal(GOING_DAYS, 180);
  assert.equal(read(show(PRICES, ["Frey"]), 0, 60).cents, 0, "one other account says nothing of what an item goes for");
  // Ames, days 30 to 59, on the files as they stood: its invoice of day 45 is not in them on day 44; on day 47 no other
  // account has bought since, so nothing says whether everyone's price rose; on day 50 four have
  const shown = show(PRICES, ["Ames"]);
  assert.equal(read(shown, 30, 60, filesUpTo(IN, d(44))).cents, 0);
  assert.equal(read(shown, 30, 60, filesUpTo(IN, d(47))).cents, 0);
  assert.equal(read(shown, 30, 60, filesUpTo(IN, d(50))).cents, 500);
});

test("a row is stamped with the first day a list showed it, and a line is read for one list only", () => {
  const old = list({ name: "On an old sheet", query: { table: "prices", where: [{ field: "current", op: "=", value: true }], group_by: ["account"], measures: [{ op: "count" }] } });
  let shown = show(PRICES, ["Ames", "Cole"]);
  shown = firstShown(shown, rowsShown(PRICES, [{ who: "Ames" }, { who: "Ellis" }], IN), d(7));
  shown = firstShown(shown, rowsShown(old, [{ who: "Ames" }], IN), d(7));
  assert.deepEqual(shown.map((s) => [s.list, s.who, s.day]), [["Prices behind cost", "Ames", d(0)], ["Prices behind cost", "Cole", d(0)], ["Prices behind cost", "Ellis", d(7)], ["On an old sheet", "Ames", d(7)]]);
  const one = read(shown, 0, 30);
  assert.deepEqual(one.parts.map((p) => [p.list, p.who, p.cents]), [["Prices behind cost", "Ames", 500], ["Prices behind cost", "Cole", 500], ["Prices behind cost", "Ellis", 450]]);
  assert.equal(one.cents, 1450);
  assert.deepEqual(builtProof(), { cents: 0, parts: [] });
  assert.equal(read([{ list: "L", kind: "price", who: "Ames", day: d(60) }], 0, 60).cents, 0, "shown after the days asked for");
});

test("from the product's own lists: what each showed on the files of a day, and what the files read a month on", () => {
  const rows = [...others("X", [[-60, 1000], [-30, 1100], [-3, 1100], [25, 1100], [50, 1100]]), ...account("Ames", "X", [[-60, 10, 1000], [-40, 10, 1000], [-20, 10, 1000], [-2, 10, 1000], [20, 10, 1100], [45, 10, 1100]])];
  const bills = [bill("Northgate", -70, "X", 100, 700), bill("Northgate", -35, "X", 100, 770), bill("Northgate", -5, "X", 100, 770), bill("Northgate", 35, "X", 100, 735), bill("Northgate", 65, "X", 100, 650)];
  const inputs = { rows, bills };
  const make = (raw) => { const r = readOwn({ asked: "test", every: "monday", ...raw }, { rows }); assert.ok(r.own, r.say); return r.own; };
  const kept = [
    make({ name: "Suppliers that went up", reading: "supplier_rises" }),
    // an account still paying, after the day the new prices went out, a price that began before it
    { ...make({ name: "On an old price", query: { table: "prices", where: [{ field: "current", op: "=", value: true }, { field: "from", op: "<", value: d(-30) }, { field: "to", op: ">=", value: d(-30) }], group_by: ["account"], measures: [{ op: "count" }] } }), made_at: `${d(-1)}T12:00:00Z` },
    make({ name: "Quiet", measure: "days_since_order", op: "over", value: 30 }),
  ];
  assert.deepEqual(ownResult(kept[1], filesUpTo(inputs, d(0)), d(-2)).rows.map((r) => r.who), ["Ames"]);
  assert.deepEqual(shownBy(kept, inputs, d(-2)).map((s) => s.list), ["Suppliers that went up"], "a list shows nothing before the day it was made");
  const shown = firstShown([], shownBy(kept, inputs, d(0)), d(0));
  assert.deepEqual(shown, [
    { list: "Suppliers that went up", kind: "cost", who: "Northgate · Item X", supplier: "Northgate", item: "X", floorCents: 700, day: d(0) },
    { list: "On an old price", kind: "price", who: "Ames", day: d(0) },
  ]);
  assert.deepEqual(shownBy(kept, inputs, d(0), { max: 0 }), []);
  assert.deepEqual(shownBy(null, inputs, d(0)), []);
  assert.deepEqual(shownBy(kept, { rows: [], bills }, d(0)), []);
  // days 30 to 59: a hundred bought at $7.35 against the $7.70 it had gone up to, counted whole; and Ames's ten at $1 more, at half
  assert.deepEqual(builtProof({ shown, inputs, from: d(30), to: d(60) }).parts.map((p) => [p.kind, p.cents]), [["cost", 3500], ["price", 500]]);
  // days 60 to 89: $6.50 is under the $7.00 it cost before the rise: 70 cents on a hundred
  assert.equal(builtProof({ shown, inputs, from: d(60), to: d(90) }).cents, 7000);
});
