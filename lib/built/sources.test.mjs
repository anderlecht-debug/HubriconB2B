import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { ontologyOf } from "../ontology.js";
import { AMOUNTS } from "../order_amounts.js";
import { FROM, KIND_FROM, sourcesOf } from "./sources.js";

AMOUNTS.on = true;
// a business with all four files: the invented one's invoices and bills, and a stock count and purchase orders made from its bills, one for every bill: what is on its
// way is known only from a supplier whose orders are kept. The amount to order is off for customers (lib/order_amounts.js) and on here, so its files are held too
const app = await appOf({ key: "ashgrove" }), given = await app.store.inputs(app.id), END = "2026-06-05";
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
// one item sold and counted, with no bill for it
const SOLD = given.rows.map((r) => r.code).filter(Boolean).at(-1); given.bills = given.bills.filter((b) => b.code !== SOLD);
const items = [...new Map(given.bills.filter((b) => b.code && !b.credit).map((b) => [b.code, b])).values()];
const pos = given.bills.filter((b) => b.code && !b.credit && b.qty > 0).map((b, i, all) => ({ line: i + 2, po: `PO ${i}`, supplier: b.supplier, code: b.code, what: b.what, qty: b.qty, ordered: shift(b.when, -(6 + (i % 5))), received: i < all.length - 160 || i % 9 ? b.when : null }));
pos.push(...["Only On Orders Co", "Only On Orders Co"].map((supplier, i) => ({ line: 90000 + i, po: `PO 9${i}`, supplier, code: "ZZ-1", what: "A part never billed", qty: 5, ordered: shift(END, -(20 + i)), received: shift(END, -10) })));
pos.push({ line: 90010, po: "PO 91", supplier: items[1].supplier, code: "ZZ-2", what: "Ordered and never billed", qty: 5, ordered: shift(END, -20), received: null });
const sheet = [...items.map((b, i) => ({ line: i + 2, code: b.code, what: b.what, onHand: 40 + i * 7, counted: shift(END, -30), ...(i % 3 ? { supplier: b.supplier } : {}) })), { line: 990, code: "YY-1", what: "Counted only", onHand: 3, counted: shift(END, -30), supplier: "Only On The Count" }];
// third on the sheet, where the count of another supplier (others, below) names one in its place and leaves its code
sheet.splice(2, 0, { line: 991, code: SOLD, what: "Counted and never billed", onHand: 3, counted: shift(END, -30), supplier: items[1].supplier });
const FULL = { ...given, pos, sheet, today: END, files: { ...given.files, invoices: "sales.csv", bills: "bills.csv", sheet: "count.csv", pos: "pos.csv" }, setup: { ...given.setup, accounts: [{ name: given.rows[0].who, kind: "Shop", terms: 30 }] } };
const KEY = { sales: "rows", bills: "bills", count: "sheet", orders: "pos" };
/** The same file from another supplier, for other things: who and what in it, and not how much or when. */
const others = (xs) => xs.map((r, i) => (i % 2 ? r : { ...r, ...(r.supplier ? { supplier: `${r.supplier} Two` } : {}), ...(i % 4 ? {} : { code: `X-${i}`, what: `Another ${i}` }) }));
const changed = (xs) => xs.map((r, i) => { const o = { ...r }; for (const k of Object.keys(o)) if (k !== "line" && typeof o[k] === "number") o[k] = Math.round(o[k] * (1.3 + (i % 3) / 3)); else if (["when", "paid", "ordered", "received", "counted", "due"].includes(k) && o[k]) o[k] = shift(o[k], -(1 + (i % 5))); return o; });

test("every property of every kind says the file it comes from: held to what moves when each file is taken away or changed", () => {
  const base = ontologyOf(FULL, END), moves = {};
  for (const k of Object.keys(KIND_FROM)) assert.ok(base.things(k).length, `the business has ${k}`);
  for (const [s, at] of Object.entries(KEY)) for (const to of [s === "count" || s === "orders" ? null : [], changed(FULL[at]), ...(s === "sales" ? [] : [others(FULL[at])])]) {
    const o = ontologyOf({ ...FULL, [at]: to }, END);
    for (const k of Object.keys(KIND_FROM)) { const now = new Map(o.things(k).map((x) => [x._key, x])); for (const x of base.things(k)) { const y = now.get(x._key); if (y) for (const p of Object.keys(base.propertiesOf(k))) if (JSON.stringify(x[p] ?? null) !== JSON.stringify(y[p] ?? null)) ((moves[k] ??= {})[p] ??= new Set()).add(s); } }
  }
  const said = (k, p) => FROM[k]?.[p] ?? [KIND_FROM[k]], wrong = [];
  for (const [k, ps] of Object.entries(moves)) for (const [p, ss] of Object.entries(ps)) for (const s of ss) if (!said(k, p).includes(s)) wrong.push(`${k}.${p} moves with ${s}, and says ${said(k, p).join(", ")}`);
  assert.deepEqual(wrong, []);
  // and nothing is said to come from a file that never moves it. A name is what a thing is found by here, so it can't be seen to move
  const idle = Object.entries(FROM).flatMap(([k, ps]) => Object.entries(ps).flatMap(([p, ss]) => ss.filter((s) => s !== "here" && p !== k && !moves[k]?.[p]?.has(s)).map((s) => `${k}.${p} never moves with ${s}`)));
  assert.deepEqual(idle, []);
});
test("said by the file's own name, only of files they have, and one name for all of a read only when it is true of all of it", () => {
  const all = ontologyOf(FULL, END), two = ontologyOf({ ...FULL, sheet: null, pos: null }, END);
  assert.deepEqual(sourcesOf(all, "item", ["item", "units", "last_cost_usd", "margin_pct"]), { file: null, of: { item: "sales.csv", units: "sales.csv", last_cost_usd: "bills.csv", margin_pct: "sales.csv and bills.csv" } });
  assert.deepEqual(sourcesOf(all, "order", ["order", "total_usd"]), { file: "sales.csv", of: { order: "sales.csv", total_usd: "sales.csv" } });
  assert.equal(sourcesOf(two, "item", ["supplier"]).file, "bills.csv"); assert.equal(sourcesOf(all, "stock", ["on_hand"]).file, "count.csv, bills.csv, sales.csv and pos.csv");
  assert.equal(sourcesOf(all, "customer", ["terms_days"]).file, "set in Hubricon");
});
test("a list of theirs that came in a file says which one, and what was typed in too is said beside it", () => {
  const kind = { name: "Mold", plural: "Molds", means: "a mold", key: "mold", properties: { mold: { type: "text", means: "its number" } } }, row = (mold, sheet) => ({ mold, day: END, ...(sheet ? { by: "sheet", line: 2, sheet } : {}) });
  const said = (...rows) => sourcesOf(ontologyOf({ ...FULL, setup: { ...FULL.setup, kinds: { mold: kind }, entered: { mold: rows } } }, END), "mold", ["mold"]).file;
  assert.equal(said(row("M-1", "Molds.csv"), row("M-2", "Molds.csv")), "Molds.csv");
  assert.equal(said(row("M-1", "Molds.csv"), row("M-2", "Molds.csv"), row("M-3")), "Molds.csv and entered in Hubricon"); assert.equal(said(row("M-3")), "entered in Hubricon");
});
