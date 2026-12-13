// An item gone quiet (RULES.ITEM_STOPPED, found by lib/attack.js): an account that still orders from the
// distributor but has stopped buying one item it bought again and again. Proton's "going quiet" tag does this for
// industrial distributors; Hubris finds it in the invoice file, writes the note in the owner's name, and credits only
// what comes back above the client's own come-back rate. Every row here is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { attack, itemComeBackRate, ITEM_STOPPED_MIN_CENTS } from "./attack.js";
import { measure, moveOf } from "./agent.js";
import { messageFor, subjectFor } from "./notes.js";
import { SIDE } from "./owner_calls.js";
import { RULES } from "./rules.js";

const DAY = 86400000;
const iso = (n) => new Date(Date.UTC(2026, 0, 5) + n * DAY).toISOString().slice(0, 10);
const AS_OF = iso(330);
let lineNo = 0;
const row = (who, day, code, what, cents) => ({ who, when: iso(day), invoice: `${who}-${day}`, code, what, qty: 1, unitCents: cents, cents, line: ++lineNo });

/** Joe's Grill orders every 7 days: burger buns always, fryer oil every week until day 280, then never again. */
function joes({ oilUntil = 280, until = 330, every = 7, oilCents = 4500 } = {}) {
  const rs = [];
  for (let d = 0; d <= until; d += every) {
    rs.push(row("Joe's Grill", d, "BUN", "Burger buns, 8 dozen", 3800));
    if (d <= oilUntil) rs.push(row("Joe's Grill", d, "FRY35", "Fryer oil, 35 lb jug", oilCents));
  }
  return rs;
}

test("an account still ordering every week, but six weeks without its fryer oil, is one find in plain words", () => {
  const rows = joes();
  const run = attack({ rows, asOf: AS_OF });
  const f = run.finds.filter((x) => x.kind === "item_stopped");
  assert.equal(f.length, 1, JSON.stringify(run.finds.map((x) => x.kind)));
  // its orders shrank by the oil, so the account reads as ordering less; the item says why, and is the one find
  assert.equal(run.states["Joe's Grill"], "slipping");
  assert.ok(!run.finds.some((x) => x.kind === "slipping"), "never also 'your usual order hasn't come in': it has");
  assert.equal(f[0].who, "Joe's Grill");
  assert.equal(f[0].item, "FRY35");
  assert.equal(f[0].rule, "ITEM_STOPPED");
  assert.equal(f[0].says, RULES.ITEM_STOPPED.says);
  assert.match(f[0].detail, /^Joe's Grill still orders from you, but hasn't bought fryer oil since Oct 12\. It bought it about every 7 days, about \$2,346 a year\.$/);
  assert.ok(f[0].worth.low > 0 && f[0].worth.low < f[0].worth.high, "a range, never a point");
  assert.equal(f[0].worth.low, 58600, "a quarter of what it spent on fryer oil a year, rounded down to the dollar");
  assert.ok(f[0].evidence.lines.length > 0 && f[0].evidence.lines.length <= 12, "it opens to its own invoice lines");
});

test("the note asks about the item in the owner's name, and the move contacts only that account", () => {
  const [f] = attack({ rows: joes(), asOf: AS_OF }).finds.filter((x) => x.kind === "item_stopped");
  assert.equal(messageFor(f, { business: "Henderson Supply", owner: "Dana Henderson" }),
    "Hi, it's Dana, Henderson Supply. I noticed fryer oil hasn't been on your last few orders. Is everything all right with it? Want me to add your usual to the next one?");
  assert.equal(subjectFor(f, "Joe's Grill"), "Joe's Grill: your next order");
  assert.deepEqual(moveOf(f), { kind: "message", who: "Joe's Grill" });
  assert.equal(SIDE.item_stopped, "attack");
});

test("a small item in a big order: the account still reads healthy, and the item is still found", () => {
  const rows = joes().map((r) => (r.code === "BUN" ? { ...r, cents: 30000, unitCents: 30000 } : r));
  const run = attack({ rows, asOf: AS_OF });
  assert.equal(run.states["Joe's Grill"], "healthy", "the account itself looks fine: that is why nobody noticed");
  assert.equal(run.finds.filter((x) => x.kind === "item_stopped").length, 1);
});

test("a late account is a reminder, never an item find: it hasn't ordered at all", () => {
  const rows = joes({ until: 287 });
  const run = attack({ rows, asOf: AS_OF });
  assert.ok(["slipping", "lost"].includes(run.states["Joe's Grill"]));
  assert.equal(run.finds.filter((x) => x.kind === "item_stopped").length, 0);
});

test("counterexamples: nothing is called an item gone quiet when it isn't one", () => {
  const none = (rows, why) => assert.equal(attack({ rows, asOf: AS_OF }).finds.filter((x) => x.kind === "item_stopped").length, 0, why);
  // still within twice its gap: fryer oil every 14 days, last bought 21 days ago
  none(joes({ oilUntil: 309, every: 7 }).filter((r) => r.code !== "FRY35" || (r.when.slice(0, 10) <= iso(309) && (Date.parse(r.when) - Date.UTC(2026, 0, 5)) / DAY % 14 === 0)), "inside twice its usual gap");
  // bought twice only: not a habit
  none(joes().filter((r) => r.code !== "FRY35" || ["2026-10-05", "2026-10-12"].includes(r.when)), "two purchases are not a habit");
  // too small to be worth a note
  none(joes({ oilCents: Math.floor(ITEM_STOPPED_MIN_CENTS / 60) }), "under the floor a year");
  // the whole account went quiet: that is slipping or lapsed, never an item find on top
  none(joes({ until: 280 }), "an account that stopped ordering altogether is not an item gone quiet");
  // only one order since the item stopped: too soon to say it still orders without it
  none(joes({ oilUntil: 315, until: 322 }).concat(), "one order since is too soon");
});

test("a returning item is credited only above how often items this quiet came back on their own", () => {
  const rows = joes();
  const [f] = attack({ rows, asOf: AS_OF }).finds.filter((x) => x.kind === "item_stopped");
  // after the call on day 330 the grill buys fryer oil again on days 337 and 344, and the file runs to day 365
  const after = [];
  for (let d = 337; d <= 365; d += 7) {
    after.push(row("Joe's Grill", d, "BUN", "Burger buns, 8 dozen", 3800));
    if (d <= 344) after.push(row("Joe's Grill", d, "FRY35", "Fryer oil, 35 lb jug", 4500));
  }
  // the client's own history: Elm Fork went 60 days without its oil and came back on its own; Oak Hill never did
  const history = [];
  for (let d = 0; d <= 330; d += 7) {
    if (d <= 100 || d >= 161) history.push(row("Elm Fork", d, "FRY35", "Fryer oil, 35 lb jug", 4500));
    if (d <= 100) history.push(row("Oak Hill", d, "FRY35", "Fryer oil, 35 lb jug", 4500));
  }
  const call = { kind: "item_stopped", out_at: `${AS_OF}T12:00:00Z`, evidence: { account: "Joe's Grill" }, find: f };
  const rate = itemComeBackRate([...rows, ...history], 330 - 280, AS_OF);
  assert.deepEqual([rate.spells, rate.back], [2, 1], "one spell this long came back on its own, one never did");
  const m = measure(call, { rows: [...rows, ...history, ...after] });
  // a cohort grade (lib/agent.js cohortResult): the two jugs since, $90, less what an item this quiet buys with no note,
  // read from every such moment in the client's own files at the cautious end, as a share of the grill's usual 30 days
  assert.equal(m.actual, 9000, "the two jugs since");
  assert.equal(m.cohort, true);
  assert.equal(m.cents, m.actual - m.expected);
  assert.ok(m.expected > 0, "something might have come anyway");
  assert.equal(m.basis.basis, "history");
  assert.match(m.says, /^Joe's Grill bought fryer oil again since the call, \$90\. Accounts in its state in your own files \(\d+ times\) ordered \d+% of their usual 30 days with no note; at the cautious end, \d+% of its usual \$[\d,]+ is \$[\d,]+ it might have ordered anyway\.$/);
  // not bought since: below what would have come anyway, settled with its month's notes of the kind
  const none = measure(call, { rows: [...rows, ...history, ...after.filter((r) => r.code !== "FRY35")] });
  assert.equal(none.actual, 0);
  assert.ok(none.cents <= 0);
  assert.match(none.says, /^Joe's Grill has not bought fryer oil since the call\./);
  // the file doesn't reach 30 days after the call yet: not measured
  assert.equal(measure(call, { rows }), null);
});
