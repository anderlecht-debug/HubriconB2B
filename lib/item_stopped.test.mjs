// An item gone quiet (RULES.ITEM_STOPPED, found by lib/attack.js): an account that still orders from the
// distributor but has stopped buying one item it bought again and again. Proton's "going quiet" tag does this for
// industrial distributors; Hubris finds it in the invoice file, and offers it as a list to keep. Every row here is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { attack, ITEM_STOPPED_MIN_CENTS } from "./attack.js";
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
