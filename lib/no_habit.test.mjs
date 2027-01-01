// "About every N days" is said only of a customer who keeps a pace, and of an item bought at one (lib/rhythm.js). Of the rest each screen
// says the longest they had gone before and how long it is now, and every screen says the same. Two made-up shops, a sign maker and a feed mill.
import assert from "node:assert/strict";
import { test } from "node:test";
import { apart, saysOf } from "../scripts/trial/agree.mjs";
import { accountView } from "./owner_account.js";
import { ask } from "./ask.js";
import { attack } from "./attack.js";
import { customersTable } from "./customers_table.js";
import { firstRun } from "./firstrun.js";
import { gapsOf } from "./map_gaps.js";
import { ontologyOf } from "./ontology.js";
import { ownResult, readOwn } from "./own.js";
import { thingTop } from "./thing_top.js";
import { treeFrom } from "./tree_data.js";
import { drawPic, picOf } from "./unseen_pic.js";

const on = (n) => new Date(Date.UTC(2026, 0, 5) + n * 86400000).toISOString().slice(0, 10), plain = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
/** What an owner sees without asking: none of it says how often anybody orders, or that they are late (docs/build/GAPS.md). */
const SCREENS = ["page", "table", "drawn"], silent = (said) => { for (const w of SCREENS) assert.doesNotMatch(JSON.stringify(said[w]), /usually (?:order|buy|every)|usual gap|longest|steady|quiet|late\b|every \d+ days/i, w); };
const HABIT = /about every|usually (?:order )?every|orders? every|ordered every|Usually every/i;
/** Each customer's orders, by the days between them, ending so long before the files do; others order every week to the last day. */
function shop({ end, uneven, steady, item, price = 40000 }) {
  const rows = [], add = (who, n, what = item, cents = price) => rows.push({ line: rows.length + 2, who, when: on(n), what, code: what.toUpperCase(), qty: 1, unitCents: cents, cents, invoice: `${1000 + rows.length}` });
  const back = (gaps, quiet) => { const last = end - quiet; let at = last - gaps.reduce((a, b) => a + b, 0); return [at, ...gaps.map((g) => (at += g))]; };
  for (const n of back(uneven.gaps, uneven.quiet)) add(uneven.who, n);
  for (const n of back(steady.gaps, steady.quiet)) add(steady.who, n);
  for (const who of ["Ashby Works", "Dunmore Print", "Quill and Co"]) for (let n = end - 210; n <= end; n += 7) add(who, n);
  return { rows, bills: [], setup: {} };
}
const SHOPS = [
  { trade: "a sign maker", end: 340, item: "Channel letters", uneven: { who: "Harbor Lofts", gaps: [37, 77, 1, 10, 10, 22, 7, 26, 26, 4], quiet: 126 }, steady: { who: "Oak Street Dental", gaps: [28, 30, 27, 29, 28, 31], quiet: 95 }, longest: 77 },
  { trade: "a feed mill", end: 300, item: "Layer mash, 50 lb", uneven: { who: "Bell Hatchery", gaps: [3, 40, 5, 2, 28, 9, 51, 4], quiet: 88 }, steady: { who: "Rowan Dairy", gaps: [14, 14, 13, 15, 14, 14, 14], quiet: 60 }, longest: 51 },
];

for (const s of SHOPS) {
  const inputs = shop(s), asOf = on(s.end), ont = ontologyOf(inputs), tree = treeFrom({ rows: inputs.rows, setup: {}, asOf }), key = (who) => ont.things("customer").find((c) => c.account === who)._key;
  const quiet = (who) => gapsOf({ inputs, ont, today: asOf }).find((g) => g.kind === "quiet" && g.on.title === who);
  const all = (who) => {
    const g = quiet(who), row = customersTable(tree).split("<tr").find((r) => r.includes(who)), own = ownResult(readOwn({ name: "Late", asked: "Who is late?", measure: "days_past_usual", op: "over", value: 7, every: "day" }).own, inputs, asOf).rows.find((r) => r.who === who);
    return { gap: g.says, bars: g.pic, page: plain(thingTop(ont, ont, "customer", key(who)).top ?? thingTop(ont, ont, "customer", key(who))), table: plain(row), list: own.says, drawn: accountView({ name: who, inputs, tree }).see,
      search: [ask(`when did ${who} last order`, { inputs, ont, day: asOf }).say].flat().map((p) => p?.t ?? p).join(""), find: firstRun(inputs.rows, { asOf }).finds.find((f) => f.who === who).detail };
  };

  test(`${s.trade}: a customer with no steady pace is never said to order every so many days, on any screen`, () => {
    const said = all(s.uneven.who), c = ont.get("customer", key(s.uneven.who));
    assert.deepEqual([c.usual_gap_days, c.longest_gap_days, c.days_past_usual], [null, s.longest, s.uneven.quiet - s.longest]);
    for (const [where, x] of Object.entries(said)) { assert.doesNotMatch(JSON.stringify(x), HABIT, where); if (!SCREENS.includes(where)) assert.match(JSON.stringify(x), new RegExp(`\\b${s.longest}\\b`), where); }
    silent(said);
    assert.deepEqual(said.bars.map((b) => [b[0].replace(/^By .*/, "By"), b[2]]), [["The longest before", s.longest], ["By", s.uneven.quiet]]);
    assert.match(said.gap, new RegExp(`They order at no steady pace: the longest they had gone before was ${s.longest} days, and by .*, when your files end, it had been ${s.uneven.quiet} days\\.`));
  });

  test(`${s.trade}: a customer who keeps a pace is still said to where it is asked outright, and on no screen`, () => {
    const said = all(s.steady.who);
    for (const [where, x] of Object.entries(said)) if (!SCREENS.includes(where)) assert.match(JSON.stringify(x), /every|days/i, where);
    silent(said);
    assert.equal(said.bars[0][0], "Usually every"); assert.match(said.gap, /They order about every \d+ days/); assert.match(said.search, /usually order about every \d+ days/);
  });

  test(`${s.trade}: what is asked outright gives the map's longest, and no screen a pace`, async () => {
    const says = await saysOf({ invoices: { kind: "invoices", name: "sales.csv", rows: inputs.rows }, setup: { kind: "setup", name: "setup", rows: {} } }), one = says.find((x) => x.who === s.uneven.who);
    assert.deepEqual(apart(says), []);
    assert.ok(Object.keys(one.longest).length >= 2 && Object.values(one.longest).every((v) => v === s.longest), JSON.stringify(one.longest));
    assert.ok(Object.values(one.usual).every((v) => v == null), JSON.stringify(one.usual));
  });

  test(`${s.trade}: an item bought at uneven times is never said to be bought about every so many days`, () => {
    const extra = (days, what) => days.map((n, i) => ({ line: 9000 + n + what.length * 1000, who: "Ashby Works", when: on(n), what, code: what, qty: 1, unitCents: 60000, cents: 60000, invoice: `X${what.length}${i}` }));
    const of = (days) => { const rows = [...inputs.rows, ...extra(days, "Rush setup kit")]; return { inputs: { ...inputs, rows }, find: attack({ rows, asOf }).finds.find((f) => f.kind === "item_stopped") }; };
    const e = s.end - 147, no = of([e - 47, e - 40, e - 35, e]), yes = of([e - 21, e - 14, e - 7, e]);
    assert.doesNotMatch(no.find.detail, HABIT); assert.match(no.find.detail, /The longest it had gone without it before was 35 days\. It bought \$2,400 of it/);
    assert.match(yes.find.detail, /It bought it about every 7 days/);
    const g = gapsOf({ inputs: no.inputs, today: asOf }).find((x) => x.kind === "dropped");
    assert.deepEqual(g.pic.map((b) => b[2]), [35, 147]); assert.equal(g.pic[0][0], "The longest before"); assert.doesNotMatch(g.says, HABIT);
    const row = { who: "Ashby Works", says: no.find.detail, lines: no.find.evidence.lines };
    assert.match(plain(drawPic(picOf("dropped", row, no.inputs, asOf))), /The longest before 35 days This time 147 days/);
  });
}
