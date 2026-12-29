// lib/build_trace.js: one row of a build followed back to its file lines. The rule it holds is that a figure is shown only where it is
// the very figure in the sentence under it, so every recipe in the book is put to it here on two invented companies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../scripts/trial/serve.mjs";
import { factsIn, traceOf } from "./build_trace.js";
import { fold, ontologyOf } from "./ontology.js";
import { ownResult, readOwn } from "./own.js";
import { RECIPES } from "./tool_recipes.js";

const last = (rows) => rows.reduce((m, r) => (r.when > m ? r.when : m), "");
const back = (iso, n) => new Date(Date.parse(iso) - n * 86400000).toISOString().slice(0, 10);

/** An invented company's files, with what neither has of its own: a stock count, quotes, and what one item is made of. */
const shops = new Map(), shop = (key) => shops.get(key) ?? shops.set(key, made(key)).get(key);
async function made(key) {
  const app = await appOf({ key, lists: true, gaps: true, slips: true }), was = await app.store.inputs(app.id), asOf = last(was.rows);
  const item = (code) => was.rows.find((r) => r.code === code), codes = [...new Set(was.rows.filter((r) => r.when > back(asOf, 60) && r.code).map((r) => r.code))];
  const sheet = codes.slice(0, 12).map((code, i) => ({ line: i + 2, code, what: item(code).what, onHand: i % 2 ? 1 + i : 150, counted: back(asOf, i % 2 ? 1 : 45), casePack: null, minOrder: null, quotedLead: null }));
  const quote = [["Q1", 1250.5, "won"], ["Q2", 480, "open"]].map(([id, total_usd, status], i) => ({ quote: id, account: was.rows[i].who, date: back(asOf, 9 - i), what: "A mixed order", total_usd, status }));
  // an order nobody billed, and one billed for half of what was asked for: a bill says goods came (lib/came.js)
  const got = was.pos?.filter((p) => p.received && p.qty > 1) ?? [], from = was.bills.find((b) => !b.credit && b.code), pos = [...(was.pos ?? []), ...[[9001, "PO-9001", 40], [9002, "PO-9002", 60]].map(([line, po, qty]) => ({ ...(got[0] ?? {}), line, po, supplier: from.supplier, code: from.code, what: from.what, qty, ordered: back(asOf, 90), received: null }))];
  // something they sell made of something whose cost has gone up
  const inputs = { ...was, sheet, pos, files: { ...was.files, sheet: "count.csv" } }, rises = ownResult(own("supplier_rises", inputs), inputs, asOf, { files: true, max: 1 }).rows[0]?.on?.key;
  const ont = ontologyOf(inputs, asOf), up = rises && ont.get("item", rises), sold = codes.map(item).find((r) => r.what !== up?.item);
  const material = up ? [{ id: "M1", made: sold.what, item: up.item, qty_per: 2 }] : [];
  return { ...inputs, setup: { ...was.setup, entered: { ...was.setup?.entered, quote, material } } };
}
function own(id, inputs) {
  const code = inputs.rows.find((r) => r.code)?.code, need = Object.fromEntries(Object.entries(RECIPES[id].inputs).filter(([, i]) => i.required).map(([k, i]) => [k, i.type === "number" ? 30 : code]));
  const r = readOwn({ name: `Try ${id}`, asked: "What is on it?", recipe: id, inputs: need, every: 1 }, { rows: inputs.rows, inputs });
  assert.ok(r.own, `${id}: ${r.say}`);
  return r.own;
}
const cents = (figure) => Math.round(Number(String(figure).replace(/[$,]| units?$/g, "")) * 100);
const TABLE = { supplier_bill: "bills", order_line: "rows", order: "rows", payment: "rows", purchase_order: "pos", stock: "sheet" };

/** One trace, held to its sentence, to its own parts, and to the raw lines of the files. */
function holds(t, inputs, at) {
  assert.ok(t.lines.length <= 9, `${at}: short enough to read`);
  const said = t.lines.filter((l) => typeof l.line === "number").map((l) => `${l.file} ${l.line}`);
  assert.equal(new Set(said).size, said.length, `${at}: no file line twice`);
  if (t.lines.length > 1) assert.ok(!t.lines.some((l, i) => !l.figure && !l.how && t.lines.some((x, j) => j !== i && !x.how && x.kind === l.kind && x.day === l.day && x.who === l.who)), `${at}: one thing is said once`);
  let parts = [];
  for (const l of t.lines) {
    if (l.part) { parts.push(l); continue; }
    if (l.figure) assert.ok(t.says.includes(l.figure), `${at}: ${l.figure} is in "${t.says}"`);
    if (parts.length) {
      assert.equal(l.how, "sum", `${at}: parts are followed by what they come to`);
      const total = parts.reduce((a, p) => a + cents(p.figure), 0);
      assert.ok(l.figure.includes(".") ? total === cents(l.figure) : Math.round(total / 100) * 100 === cents(l.figure), `${at}: ${parts.map((p) => p.figure)} come to ${l.figure}`);
      parts = [];
    }
  }
  assert.equal(parts.length, 0, `${at}: no part without its total`);
  // a line named by its number is that line of that file: its day and its figure are the ones written there
  for (const l of t.lines.filter((x) => typeof x.line === "number" && TABLE[x.kind] && !x.how)) {
    const raw = inputs[TABLE[l.kind]].filter((r) => r.line === l.line), days = (r) => [r.when, r.paid, r.due, r.ordered, r.counted, r.received];
    const hit = raw.find((r) => (!l.day || days(r).includes(l.day)) && (!l.figure || !l.figure.startsWith("$") || [r.cents, r.unitCents].filter((c) => typeof c === "number").some((c) => [Math.abs(c), Math.round(Math.abs(c) / 100) * 100].includes(cents(l.figure)))));
    assert.ok(hit, `${at}: ${l.file} line ${l.line} says ${l.day} ${l.figure}`);
  }
  // an average is worked out again from the bills themselves
  for (const l of t.lines.filter((x) => x.kind === "supplier_bill" && x.how === "avg")) {
    const on = inputs.bills.filter((b) => !b.credit && b.when >= l.day && b.when <= l.to && b.what === t.on.title && typeof b.unitCents === "number");
    const by = [on, ...[...new Set(on.map((b) => b.supplier))].map((s) => on.filter((b) => b.supplier === s))].filter((x) => x.length === l.n);
    assert.ok(by.some((x) => Math.abs(x.reduce((a, b) => a + b.unitCents, 0) / x.length - cents(l.figure)) <= (l.figure.includes(".") ? 0.51 : 51)), `${at}: the average of those bills is ${l.figure}`);
  }
}

test("every recipe's trace says the figures its sentence says, and nothing else", async () => {
  const rowsOf = new Set(), traced = new Set();
  for (const key of ["ashgrove", "corvale"]) {
    const inputs = await shop(key), asOf = last(inputs.rows), ont = ontologyOf(inputs, asOf);
    for (const id of Object.keys(RECIPES)) {
      const o = own(id, inputs), r = ownResult(o, inputs, asOf, { files: true, max: 12 });
      if (r.rows.length) rowsOf.add(id);
      for (const row of r.rows) {
        const t = traceOf(o, row, { inputs, ont });
        if (!t) continue;
        traced.add(id);
        assert.equal(t.says, row.says);
        holds(t, inputs, `${key}, ${id}, ${row.who}`);
      }
    }
  }
  assert.deepEqual(Object.keys(RECIPES).filter((id) => !rowsOf.has(id)), [], "the invented files put something on every recipe, so none goes unchecked");
  // a list of months is about no one thing, so it has no trace; every other can be followed
  assert.deepEqual([...rowsOf].filter((id) => !traced.has(id)), ["month_by_month"]);
});

test("what is on hand is the count, what came in since and what went out, each worked out again here from the files", async () => {
  const inputs = await shop("ashgrove"), asOf = last(inputs.rows), ont = ontologyOf(inputs, asOf), o = own("running_low", inputs);
  // one item goes back to its supplier too, and one order is marked in with no bill for it yet
  const [a, b] = inputs.sheet.filter((s) => s.counted === back(asOf, 45) && inputs.bills.some((x) => x.code === s.code && x.when > s.counted)), bill = inputs.bills.find((x) => x.code === a.code);
  const more = { ...inputs, bills: [...inputs.bills, { ...bill, line: 9100, bill: "CR-1", when: back(asOf, 5), qty: -3, cents: -3 * bill.unitCents, credit: true }],
    pos: [...inputs.pos, { ...inputs.pos[0], line: 9101, po: "PO-9101", supplier: "Someone New", code: b.code, what: b.what, qty: 7, ordered: back(asOf, 20), received: back(asOf, 4) }] }, map = ontologyOf(more, asOf);
  let came = 0, summed = 0;
  for (const s of more.sheet) {
    const x = map.things("stock").find((t) => t.code === s.code), row = { who: s.what, says: `${x.on_hand.toLocaleString("en-US")} units on hand.`, on: { kind: "stock", key: x._key } }, t = traceOf(o, row, { inputs: more, ont: map });
    assert.ok(t, `${s.what}: ${row.says}`);
    holds(t, more, s.what);
    const [m] = more.setup.entered.material, sold = more.rows.filter((r) => r.when > s.counted && (r.code === s.code || (m.item === s.what && r.what === m.made))).reduce((n, r) => n + r.qty * (r.code === s.code ? 1 : m.qty_per), 0), // a bill entered twice is one delivery
      billed = [...new Map(more.bills.filter((r) => r.code === s.code && r.when > s.counted).map((r) => [`${r.bill}|${r.qty}`, r.qty])).values()].reduce((n, q) => n + q, 0), marked = s.code === b.code ? 7 : 0;
    assert.equal(s.onHand + billed + marked - sold, x.on_hand, `${s.what}: the files come to what the sentence says`);
    assert.equal(cents(t.lines[0].figure) / 100, t.lines.length === 1 ? x.on_hand : s.onHand); assert.equal(t.lines[0].line, s.line);
    if (t.lines.some((l) => l.called === "Came in since")) came++;
    if (t.lines.length > 1) summed++;
  }
  assert.ok(came >= 3 && summed >= 6, `${came} with goods in, ${summed} added up`);
  assert.equal(traceOf(o, { who: a.what, says: "999,999 units on hand.", on: { kind: "stock", key: map.things("stock")[0]._key } }, { inputs: more, ont: map }), null, "a figure the files don't come to is not shown");
});

test("a row that is itself a line of a file shows its own lines, and one whose thing is gone shows nothing", async () => {
  const inputs = await shop("ashgrove"), asOf = last(inputs.rows), ont = ontologyOf(inputs, asOf), o = own("late_invoices", inputs);
  const r = ownResult(o, inputs, asOf, { files: true, max: 12 }), t = traceOf(o, r.rows[0], { inputs, ont });
  assert.equal(t.on.kind, "order");
  const lines = inputs.rows.filter((x) => x.invoice === t.on.title);
  assert.equal(t.lines.filter((l) => (l.part && !l.called) || t.lines.length === 1).length, lines.length, "each of the invoice's own lines");
  // it is past due by less than it came to: the credits they have not used are a line of their own, and it all adds up to the figure said
  const dollars = (l) => Number(l.figure.replace(/[$,]/g, "")), [off] = t.lines.filter((l) => l.called);
  assert.equal(off.called, "Credits not used yet");
  assert.equal(Math.round(t.lines.filter((l) => l.part).reduce((a, l) => a + dollars(l), 0)), Math.round(dollars(t.lines.at(-1))));
  assert.match(r.rows[0].says, new RegExp(`^\\${t.lines.at(-1).figure},`));
  assert.equal(traceOf(o, { who: "Nobody", says: "$1, due Jan 1.", on: { kind: "order", key: "no such" } }, { inputs, ont }), null);
  assert.equal(traceOf(o, { ...r.rows[0], says: "Nothing with a figure." }, { inputs, ont })?.lines.some((l) => l.figure && !l.part) ?? false, false, "a figure the sentence does not say is not shown");
});

test("an item a customer stopped buying is followed to the last line of it and to what a year of it came to", async () => {
  const inputs = await shop("ashgrove"), asOf = last(inputs.rows), ont = ontologyOf(inputs, asOf);
  const o = readOwn({ name: "Dropped an item", asked: "Who stopped buying something?", reading: "dropped", every: 1 }, { rows: inputs.rows, inputs }).own;
  const rows = ownResult(o, inputs, asOf, { files: true, max: 40 }).rows;
  assert.ok(rows.length > 5);
  for (const r of rows) {
    const t = traceOf(o, { ...r, on: { kind: "customer", key: fold(r.who) } }, { inputs, ont }), end = t?.lines.find((l) => l.kind === "order_line" && !l.how), year = t?.lines.find((l) => l.kind === "order_line" && l.how === "sum");
    assert.ok(end && year, `${r.says} ${JSON.stringify(t?.lines)}`);
    holds(t, inputs, r.who);
    const its = inputs.rows.filter((x) => x.who === r.who && x.what === end.who && x.when > back(asOf, 365));
    assert.equal(end.day, last(its.filter((x) => x.cents > 0)), "the last line of it they bought");
    assert.equal(cents(year.figure), Math.floor(its.reduce((a, x) => a + x.cents, 0) / 100) * 100, "the year's lines of it, added up");
    assert.equal(year.n, its.length);
  }
});

test("what a sentence says is read with its commas and cents, and never the comma after", () => {
  const f = factsIn("$1,421, due Apr 29: 39 days late. $13.91 then, 1,200 units on 3 orders since Jan 2, 2025.");
  assert.deepEqual(f.money, ["$1,421", "$13.91"]);
  assert.deepEqual(f.counts, [["39", "days"], ["1,200", "units"], ["3", "orders"]]);
  assert.deepEqual(f.days, ["Apr 29", "Jan 2, 2025"]);
});
