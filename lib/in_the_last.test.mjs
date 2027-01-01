// "In the last N days" and "over N days", on every list that says one, against the raw lines at both edges: N is picked so that a line of
// theirs falls on the last day that counts and on the first that doesn't. The days are lib/last_day.js inLast and firstOf, and nothing else.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask } from "./ask.js";
import { inLast, firstOf } from "./last_day.js";
import { ownResult, readOwn } from "./own.js";
import { ontologyOf } from "./ontology.js";
import { asksIn } from "./own_asks.js";
import { RECIPES } from "./tool_recipes.js";
import { COMPANIES } from "../scripts/trial/companies.mjs";
import { inputsOf, withQuote } from "../scripts/trial/ear.mjs";

const DAY = 86400000, FILES = { a: ["Hose fittings", "Threaded rod", "Hex nuts"], c: ["Reducer", "Clear sealer", "Epoxy primer"] };
const same = (got, want, at) => assert.deepEqual([...got].sort(), [...want].sort(), at);
const by = (list, of) => {
  const m = new Map();
  for (const r of list) m.set(of(r), [...(m.get(of(r)) ?? []), r]);
  return m;
};
const latest = (list) => list.map((r) => r.when).sort().at(-1), earliest = (list) => list.map((r) => r.when).sort()[0];
const cents = (list) => list.reduce((s, r) => s + r.cents, 0), who = (r) => r.who, what = (r) => r.what;

const HELD = {}, inputsAt = (at) => (HELD[at] ??= withQuote(inputsOf(COMPANIES[{ a: "ashgrove", c: "corvale" }[at]])));
for (const [key, spoken] of Object.entries(FILES)) {
  // all: every line, what came back too, for the money. rows: what was bought, which is what an order and its day are read from
  const { inputs, asOf } = inputsAt(key), all = inputs.rows.filter((r) => r.who && r.when <= asOf), rows = all.filter((r) => r.cents > 0);
  assert.ok(all.length > rows.length, "some of it came back");
  const age = (day) => (Date.parse(asOf) - Date.parse(day)) / DAY, within = (n) => (r) => age(r.when) < n;
  const found = (raw) => {
    const { own, errors } = readOwn({ asked: "x", every: "day", ...raw }, { rows: inputs.rows });
    assert.ok(own, `${raw.name ?? raw.recipe}: ${errors?.join(" ")}`);
    const r = ownResult(own, inputs, asOf, { max: 9999 });
    assert.equal(r.needs ?? null, null, raw.name);
    return r.rows;
  };
  const names = (raw) => found(raw).map((r) => r.who);
  const asked = (words) => {
    const x = asksIn(words, { inputs, items: [], accounts: [] })[0];
    assert.ok(x, words);
    return x.raw;
  };
  /** Every age some last or first day has, so both sides of each edge are tried: n = age (just out) and age + 1 (just in). */
  const edges = (days, most = 6) => {
    const ages = [...new Set(days.map(age))].filter((x) => x > 1 && x < 400).sort((x, y) => x - y), step = Math.max(1, Math.floor(ages.length / most));
    return [...new Set(ages.filter((_, i) => i % step === 0).flatMap((x) => [x, x + 1]))];
  };
  const customers = by(rows, who), items = by(rows, what), code = (short) => rows.find((r) => r.what.startsWith(short)).code;

  test(`${key}: who bought an item in the last N days, and who has none of it in over N days`, () => {
    for (const short of spoken) {
      const it = rows.filter((r) => r.code === code(short)), buyers = by(it, who), often = [...buyers].filter(([, l]) => new Set(l.map((r) => r.when)).size >= 3);
      for (const n of edges([...buyers.values()].map(latest))) {
        same(names({ name: "x", measure: "days_since_item", op: "under", value: n, item: code(short) }), by(it.filter(within(n)), who).keys(), `${short}, last ${n} days`);
        same(names({ name: "x", measure: "days_since_item", op: "over", value: n, item: code(short) }), often.filter(([, l]) => age(latest(l)) > n).map(([k]) => k), `${short}, none in over ${n} days`);
      }
    }
  });

  test(`${key}: who ordered in the last N days, who has no order in over N, and whose first order came in it`, () => {
    for (const n of edges([...customers.values()].map(latest))) {
      same(names({ name: "x", measure: "days_since_order", op: "under", value: n }), by(rows.filter(within(n)), who).keys(), `ordered, last ${n} days`);
      same(names({ name: "x", measure: "days_since_order", op: "over", value: n }), [...customers].filter(([, l]) => age(latest(l)) > n).map(([k]) => k), `no order in over ${n}`);
    }
    // a customer on the first pages of a file may have bought for years before it
    const opened = edges([...customers.values()].map(earliest), 8).filter((n) => age(earliest(rows)) - n >= 180);
    for (const n of opened) same(names({ name: "x", recipe: "opened", inputs: { days: n } }), [...customers].filter(([, l]) => age(earliest(l)) < n).map(([k]) => k), `opened, last ${n} days`);
  });

  test(`${key}: best sellers, slowest sellers and biggest customers of the last N days, and what has not sold in over N`, () => {
    for (const n of edges([...items.values()].map(latest).concat(rows.slice(-60).map((r) => r.when)), 4)) {
      const sold = [...by(all.filter(within(n)), what)].filter(([, l]) => cents(l) > 0), spent = [...by(all.filter(within(n)), who)].filter(([, l]) => cents(l) > 0).sort((x, y) => cents(y[1]) - cents(x[1]));
      same(names(asked(`best sellers in the last ${n} days`)), sold.map(([k]) => k), `best sellers, ${n} days`);
      same(names(asked(`slowest sellers in the last ${n} days`)), sold.map(([k]) => k), `slowest sellers, ${n} days`);
      same(names(asked(`what has not sold in ${n} days`)), [...items].filter(([, l]) => age(latest(l)) > n).map(([k]) => k), `not sold in ${n} days`);
      const top = found({ name: "x", recipe: "biggest", inputs: { days: n, top: 5 } });
      assert.deepEqual(top.map((r) => r.who), spent.slice(0, 5).map(([k]) => k), `biggest, ${n} days`);
      if (spent.length) assert.ok(top[0].says.startsWith(`$${Math.round(cents(spent[0][1]) / 100).toLocaleString("en-US")}`), `${top[0].says} is ${cents(spent[0][1]) / 100}`);
    }
  });

  test(`${key}: over N days past due, and over N days to pay`, () => {
    const open = rows.filter((r) => r.open && r.due && age(r.due) > 0);
    for (const n of edges(open.map((r) => r.due), 5)) same(names({ name: "x", recipe: "late_invoices", inputs: { late_by: n, by: "customer" } }), by(open.filter((r) => age(r.due) > n), who).keys(), `over ${n} days past due`);
    const took = new Map(found({ name: "x", measure: "days_to_pay", op: "over", value: 0 }).map((r) => [r.who, Number(/about (\d+) day/.exec(r.says)[1])]));
    for (const n of [...new Set(took.values())].slice(0, 5)) same(names({ name: "x", measure: "days_to_pay", op: "over", value: n }), [...took].filter(([, v]) => v > n).map(([k]) => k), `over ${n} days to pay`);
  });

  test(`${key}: the search box counts the customers their invoices do`, () => {
    for (const short of spoken) for (const n of edges([...by(rows.filter((r) => r.what.startsWith(short)), who).values()].map(latest), 2)) {
      const words = `who bought ${short.toLowerCase()} in the last ${n} days`, want = by(rows.filter((r) => r.what.startsWith(short)).filter(within(n)), who).size;   // every item of that name
      const text = JSON.stringify(ask(words, { inputs, ont: ontologyOf(inputs), day: asOf }));
      if (want) assert.match(text, new RegExp(`\\b${want} customers?\\b`), words);
    }
  });
}

test("one place says what \"in the last N days\" is, and no list says it any other way", () => {
  assert.deepEqual([inLast(30), firstOf(30, "2026-11-30"), firstOf(1, "2026-11-30")], ["29 days ago", "2026-11-01", "2026-11-30"]);
  // each condition that starts a stretch starts it where inLast does for a stretch an owner would say. One that also ends before
  // the last day ("5 to 3 months back") is not the last of anything
  const said = new Set([7, 14, 21, 28, 30, 45, 60, 84, 90, 168, 180, 364, 365]), out = [];
  const walk = (x, id) => {
    if (Array.isArray(x) && x.some((w) => w?.op === "<" && / days ago$/.test(w.value ?? ""))) return;
    if (!x || typeof x !== "object") return;
    const m = /^(\d+) days ago$/.exec(x.value ?? "");
    if (m && x.op === ">=" && !said.has(Number(m[1]) + 1)) out.push(`${id}: ${x.property} ${x.op} ${x.value}`);
    if (/^days_since_/.test(x.property ?? "") && x.op === "<=" && id !== "gone_quiet") out.push(`${id}: ${x.property} <= ${x.value}`);
    for (const y of Object.values(x)) walk(y, id);
  };
  for (const [id, r] of Object.entries(RECIPES)) walk(r.build({ item: "X", kind: null }), id);
  const { inputs } = inputsAt("a");
  for (const words of ["who only buys one thing", "best sellers", "slowest sellers", "margin on each item", "what has not sold"]) for (const x of asksIn(words, { inputs, items: [], accounts: [] })) walk(x.raw.tool, words);
  assert.deepEqual(out, []);
});
