// An order is an invoice, wherever a list says how many: the counts of every list beside the raw lines, on an invented company where nearly
// every item comes in two sizes, some invoices list one item twice and some customers have two invoices in a day; with numbers on the
// invoices and without (then a customer's day is an order).
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask } from "./ask.js";
import { traceOf } from "./build_trace.js";
import { tablesOf } from "./model.js";
import { proposeForGaps } from "./own_propose.js";
import { ontologyOf } from "./ontology.js";
import { asksIn } from "./own_asks.js";
import { ownResult, readOwn, toolOf } from "./own.js";
import { EACH } from "./tool.js";
import { custom } from "./thing_top.js";

const THINGS = ["Epoxy primer", "Alkyd enamel", "Clear sealer", "Floor coating", "Rust converter", "Zinc primer"], SIZES = [["5 gal pail", "P", 11000], ["55 gal drum", "D", 98000]];
const ITEMS = THINGS.flatMap((t, i) => SIZES.map(([size, s, each]) => ({ code: `${t.split(" ").map((w) => w[0]).join("")}${i}-${s}`, what: `${t}, ${size}`, each: each + i * 700 }))), both = (t) => ITEMS.filter((x) => x.what.startsWith(t));
const day = (n) => new Date(Date.UTC(2025, 5, 1) + n * 864e5).toISOString().slice(0, 10);
/** The same company every time, from a small run of numbers of its own. */
function company(numbered) {
  let s = 77; const u = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const rows = [], pos = []; let line = 1, no = 5000;
  for (let c = 0; c < 26; c++) {
    const who = `${["Pellam", "Sefton", "Trewin", "Bexley", "Halcyon", "Corran", "Marlow", "Ashby", "Linton", "Wexham", "Dunmore", "Orford", "Kelby"][c % 13]} ${c < 13 ? "Tank" : "Trailer"} Works`, likes = THINGS.filter(() => u() < 0.45), stops = u() < 0.3 ? 200 : 365;
    for (let d = Math.floor(u() * 20); d < stops; d += 6 + Math.floor(u() * 30)) for (let twice = u() < 0.2 ? 2 : 1; twice; twice--) {
      const invoice = numbered ? `INV-${no++}` : null, on = likes.filter(() => u() < 0.6).flatMap((t) => (u() < 0.5 ? both(t) : [both(t)[u() < 0.5 ? 0 : 1]])).flatMap((it) => (u() < 0.15 ? [it, it] : [it]));
      for (const it of on) { const qty = 1 + Math.floor(u() * 4); rows.push({ line: line++, who, whoNo: null, when: day(d), what: it.what, code: it.code, qty, unitCents: it.each, cents: it.each * qty, ...(invoice ? { invoice } : {}), due: day(d + 30) }); }
    }
  }
  for (let p = 0; p < 24; p++) for (const it of ITEMS.slice(p % 5, (p % 5) + 3)) pos.push({ line: pos.length + 1, po: `PO-${100 + p}`, supplier: ["Tesson Coatings", "Ostler Chemical"][p % 2], what: it.what, code: it.code, qty: 10, ordered: day(p * 14), received: p > 20 ? null : day(p * 14 + 9) });
  return { rows, bills: null, pos, setup: {} };
}
const orderOf = (r) => `${r.who}|${r.invoice ?? r.when}`, many = (rows) => new Set(rows.map(orderOf)).size;

for (const numbered of [true, false]) {
  const inputs = company(numbered), rows = inputs.rows, asOf = rows.reduce((m, r) => (r.when > m ? r.when : m), ""), by = Map.groupBy(rows, (r) => r.who), age = (r) => (Date.parse(asOf) - Date.parse(r.when)) / 864e5;
  const run = (raw) => { const r = readOwn({ asked: "x", every: "day", ...raw }, { rows }); assert.ok(r.own, r.say); return { own: r.own, got: ownResult(r.own, inputs, asOf, { max: 9999, files: true }) }; };
  const said = (row, re) => Number(re.exec(row.says)?.[1].replace(/,/g, ""));
  const of = (who, codes, within = Infinity) => by.get(who).filter((r) => codes.includes(r.code) && age(r) < within), tag = numbered ? "numbered" : "no invoice numbers";

  test(`${tag}: the company is one where lines and orders differ`, () => {
    const primer = rows.filter((r) => /^Epoxy/.test(r.what));
    assert.ok(primer.length > many(primer) * 1.3, `${primer.length} lines on ${many(primer)} orders`);
    assert.ok(rows.some((r, i) => rows[i + 1] && orderOf(r) === orderOf(rows[i + 1]) && r.code === rows[i + 1].code), "one item twice on one");
  });

  test(`${tag}: who buys it, who buys one and not another, who went quiet on it: each count, who is on it and the order they are in`, () => {
    for (const t of THINGS) for (const list of [both(t), both(t).slice(0, 1)]) {
      const codes = list.map((x) => x.code), item = { code: codes.join(EACH), what: t }, other = THINGS[(THINGS.indexOf(t) + 1) % THINGS.length], not = both(other).map((x) => x.code);
      const [buys] = asksIn("who buys it", { inputs, items: [item] }), a = run(buys.raw).got, want = [...by.keys()].map((who) => [who, many(of(who, codes, 365))]).filter(([, n]) => n);
      assert.deepEqual(a.rows.map((r) => [r.who, said(r, /^Orders with [^:]+: ([\d,]+)/)]).sort(), want.sort(), t);
      const ns = a.rows.map((r) => said(r, /: ([\d,]+)/)); assert.deepEqual(ns, [...ns].sort((x, y) => y - x), "the most orders of it first");
      const [but] = asksIn("who buys this but not that", { inputs, items: [item, { code: not.join(EACH), what: other }] }), b = run(but.raw).got;
      assert.deepEqual(b.rows.map((r) => [r.who, said(r, /^Orders with [^:]+: ([\d,]+)/)]).sort(), [...by.keys()].filter((who) => of(who, codes).length && !of(who, not).length && Math.min(...by.get(who).map(age)) < 180).map((who) => [who, many(of(who, codes))]).sort(), `${t}, no ${other}`);
      const gone = run({ name: "Gone", recipe: "item_lapsed", inputs: { item: item.code, days: 40 } }).got, last = (who) => Math.min(...of(who, codes).map(age));
      assert.deepEqual(gone.rows.map((r) => [r.who, said(r, /after ([\d,]+) orders? of it/)]).sort(), [...by.keys()].filter((who) => many(of(who, codes)) >= 2 && last(who) > 40).map((who) => [who, many(of(who, codes))]).sort(), `${t}, gone`);
      for (const [op, least] of [["over", 3], ["under", 1]]) {
        const w = run({ name: "Watch", measure: "days_since_item", op, value: 30, item: item.code }).got;
        assert.deepEqual(w.rows.map((r) => [r.who, said(r, /\. ([\d,]+) orders? of it/)]).sort(), [...by.keys()].filter((who) => many(of(who, codes)) >= least && (op === "over" ? last(who) > 30 : last(who) < 30)).map((who) => [who, many(of(who, codes))]).sort(), `${t}, ${op}`);
      }
      const never = run({ name: "Never", recipe: "never_bought", inputs: { item: item.code } }).got;
      assert.deepEqual(never.rows.map((r) => r.who).sort(), [...by.keys()].filter((who) => !of(who, codes).length && Math.min(...by.get(who).map(age)) < 90).sort(), `${t}, never`);
    }
  });

  test(`${tag}: orders in all, invoices past due, orders by month and what the search box says`, () => {
    for (const r of run({ name: "New", recipe: "opened", inputs: { days: 365 } }).got.rows) assert.equal(said(r, /; ([\d,]+) orders? since/), many(by.get(r.who)), r.who);
    for (const [who, n] of run({ name: "All", query: { table: "accounts", fields: ["account", "orders"] } }).got.rows.map((r) => [r.who, said(r, /orders:? ([\d,]+)/i)])) assert.equal(n, many(by.get(who)), who);
    const late = run({ name: "Late", recipe: "late_invoices", inputs: { by: "customer" } }).got;
    if (late.total) for (const r of late.rows) assert.equal(said(r, /past due on ([\d,]+) invoices?/), many(by.get(r.who).filter((x) => x.due < asOf)), r.who);
    const [month] = asksIn("how much did we sell by month", { inputs }), m = run(month.raw).got;
    for (const [mon, list] of Map.groupBy(rows, (r) => r.when.slice(0, 7))) { const [y, k] = mon.split("-"), name = `${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[k - 1]} ${y}`; assert.equal(said(m.rows.find((r) => r.who.startsWith(name)), /Orders: ([\d,]+)/), many(list), name); }
    const got = ask("how many orders in the last 30 days", { inputs, ont: ontologyOf(inputs), day: asOf }); assert.match(got.say.map((x) => x.text ?? x).join(""), new RegExp(`\\b${many(rows.filter((r) => age(r) < 30))} orders`));
  });

  test(`${tag}: a price is on so many invoices, and purchase orders to come are orders`, () => {
    for (const p of tablesOf(inputs, asOf).rows("prices")) assert.equal(p.times, many(rows.filter((r) => r.who === p.account && r.code === p.code && r.when >= p.from && r.when <= p.to && r.unitCents === Math.round(p.unit_price_usd * 100))), `${p.account}: ${p.item}`);
    for (const x of ontologyOf(inputs).things("supplier")) assert.equal(x.open_orders, new Set(inputs.pos.filter((p) => p.supplier === x.supplier && !p.received).map((p) => p.po)).size, x.supplier);
  });

  test(`${tag}: what a count rests on is shown as many times as it counts`, () => {
    const ont = ontologyOf(inputs), { own, got } = run({ name: "Gone", recipe: "item_lapsed", inputs: { item: both("Epoxy primer").map((x) => x.code).join(EACH), days: 20 } });
    let seen = 0;
    for (const row of got.rows) for (const l of traceOf(own, row, { inputs, ont, tool: toolOf(own, inputs) })?.lines ?? []) if (l.how === "count") { seen++; assert.equal(l.n, said(row, /after ([\d,]+) orders?/), row.who); }
    assert.ok(seen, "at least one count is traced");
  });
}

test("how often: two sizes on one invoice are once, and two invoices in a day are twice", () => {
  assert.equal(custom(["2026-01-05", "2026-01-05"], "2026-02-01", ["A1", "A1"]).times, 1);
  assert.equal(custom(["2026-01-05", "2026-01-05"], "2026-02-01", ["A1", "A2"]).times, 2);
});

test("two sizes of an item under one name, asked for as an owner would, are counted by the order", () => {
  const inputs = company(true), asOf = inputs.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), x = proposeForGaps({ inputs, asOf, gaps: [{ id: "g", words: "who buys epoxy primer" }] })[0], codes = both("Epoxy primer").map((i) => i.code);
  const n = (who) => many(inputs.rows.filter((r) => r.who === who && codes.includes(r.code)));
  const most = Math.max(...new Set(inputs.rows.map((r) => r.who)).values().map(n)); assert.equal(n(x.rows[0].who), most);
});
