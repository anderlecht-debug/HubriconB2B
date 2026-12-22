// Many edits at once (lib/bulk_edit.js): the sheet, and its changes kept all together or not at all. Every business
// here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesAnswer, keepEdits, MAX_CHANGES, SHEET_ROWS } from "./bulk_edit.js";
import { actAnswer, businessParams, businessScreen, joinAnswer, sheetAnswer } from "./owner_business.js";
import { apartKey, MAX_EDITS, ontologyOf } from "./ontology.js";
import { recipe } from "./tool_recipes.js";
import { runTool } from "./tool.js";

const NAMES = ["Harlow Machine", "Borden Tool", "Cask & Co", "Delta <b>Pumps</b>"];
const row = (line, who, code, cents) => ({ line, who, invoice: `A${line}`, when: `2026-10-${String(1 + (line % 27)).padStart(2, "0")}`, what: code, code, qty: 1, unitCents: cents, cents });
const rows = NAMES.flatMap((w, i) => [row(i * 2 + 2, w, "HB-8", 90000 - i * 10000), row(i * 2 + 3, w, "WASH", 500)]);
const bills = [{ line: 2, when: "2026-10-02", supplier: "Norden", what: "HB-8", code: "HB-8", qty: 10, unitCents: 500, cents: 5000 }];
const base = { rows, bills, files: { invoices: "sales.csv", bills: "bills.csv" }, setup: { business: "Invented Supply" } };
const K = (inputs, name, kind = "customer") => ontologyOf(inputs).get(kind, name)._key;
const ch = (key, property, value, was = "") => ({ key, property, value, was });
const save = (inputs, changes, kind = "customer", day = "2026-12-21") => sheetAnswer(inputs, { kind, changes }, { day });
const after = (inputs, r) => ({ ...inputs, setup: r.setup });

test("many changes are kept in one save, in one line of the log, and every list reads them", () => {
  const r = save(base, NAMES.slice(0, 3).map((x) => ch(K(base, x), "kind", "machine shop")).concat(ch(K(base, "Borden Tool"), "terms_days", "45")));
  assert.equal(r.said, "Saved: 4 changes on 3 customers.");
  assert.equal(r.log.what, "edits_kept");
  assert.equal(r.log.detail.changes.length, 4);
  assert.deepEqual(r.log.detail.changes[0], { key: K(base, "Harlow Machine"), title: "Harlow Machine", property: "kind", from: "", to: "machine shop" });
  assert.equal(r.setup.business, "Invented Supply", "the rest of the setup stays");
  const o = ontologyOf(after(base, r));
  assert.equal(o.get("customer", "Borden Tool").terms_days, 45);
  // the list that needs to know which customers are machine shops
  const list = runTool(recipe("never_bought", { item: "NEW", kind: "machine shop" }).tool, o);
  assert.equal(list.count, 3);
  assert.equal(base.setup.edits, undefined, "what was passed in is not changed");
});

test("one bad box and nothing is kept: each wrong one says why", () => {
  const h = K(base, "Harlow Machine");
  const r = save(base, [ch(h, "kind", "machine shop"), ch(h, "terms_days", "soon"), ch("nobody", "kind", "x"), ch(h, "spend_usd", "1"), ch(h, "kind", "again"), ch(K(base, "Borden Tool"), "terms_days", "30", "60")]);
  assert.equal(r.setup, undefined);
  assert.equal(r.say, "Nothing is saved yet. 5 boxes need a look.");
  assert.deepEqual(r.wrong.map((w) => w.say), ["No customer by that name any more.", "That can't be filled in here.", "This one is in the list twice.", "This changed since you opened the sheet: it is empty now.", "This is a number, such as 30."]);
});

test("undo puts back exactly what was there: the owner's earlier value, or the file's own", () => {
  const h = K(base, "Harlow Machine"), it = K(base, "HB-8", "item");
  const one = after(base, save(base, [ch(h, "kind", "fabricator")]));
  const r = save(one, [ch(h, "kind", "machine shop", "fabricator"), ch(h, "terms_days", "30")]), two = after(one, r);
  const back = sheetAnswer(two, r.undo, { day: "2026-12-22" });
  const x = ontologyOf(after(two, back)).get("customer", h);
  assert.deepEqual([x.kind, x.terms_days], ["fabricator", null]);
  // a supplier the bills gave: changed, then put back to what the bills say
  const s = save(base, [ch(it, "supplier", "Other Metals", "Norden")], "item"), three = after(base, s);
  assert.equal(ontologyOf(three).get("item", it).supplier, "Other Metals");
  const un = after(three, sheetAnswer(three, s.undo));
  assert.equal(ontologyOf(un).get("item", it).supplier, "Norden");
  assert.deepEqual(un.setup.edits, []);
  // a second undo finds the value moved on, and writes nothing
  assert.match(sheetAnswer(un, s.undo).wrong[0].say, /changed since/);
});

test("an emptied box takes back the owner's own value, and never one from a file", () => {
  const h = K(base, "Harlow Machine"), one = after(base, save(base, [ch(h, "kind", "fabricator")]));
  assert.equal(ontologyOf(after(one, save(one, [ch(h, "kind", " ", "fabricator")]))).get("customer", h).kind, null);
  assert.match(save(base, [ch(K(base, "HB-8", "item"), "supplier", "", "Norden")], "item").wrong[0].say, /comes from your files/);
});

test("a kind typed in other capitals takes the spelling in use, and every one of a kind can still be respelled", () => {
  const [h, b] = NAMES.map((x) => K(base, x)), one = after(base, save(base, [ch(h, "kind", "Machine shop")]));
  assert.equal(ontologyOf(after(one, save(one, [ch(b, "kind", "machine SHOP")]))).get("customer", b).kind, "Machine shop");
  assert.equal(ontologyOf(after(one, save(one, [ch(h, "kind", "machine shop", "Machine shop")]))).get("customer", h).kind, "machine shop");
});

test("a number is read as people type one, and never guessed at", () => {
  const h = K(base, "Harlow Machine"), as = (v) => { const r = save(base, [ch(h, "terms_days", v)]); return r.setup ? ontologyOf(after(base, r)).get("customer", h).terms_days : r.wrong[0].say; };
  assert.deepEqual(["45", "$45", "1,200.5", "30 days", " 0 "].map(as), [45, 45, 1200.5, 30, 0]);
  for (const v of ["$", ",", "30 60", "1,5", "0x10", "1e3", "-5", "soon"]) assert.equal(as(v), "This is a number, such as 30.", v);
});

test("emptying a value set over a file's, then putting it back; undo keeps the spelling it had", () => {
  const it = K(base, "HB-8", "item"), one = after(base, save(base, [ch(it, "supplier", "Acme", "Norden")], "item"));
  const cleared = save(one, [ch(it, "supplier", "", "Acme")], "item");
  assert.deepEqual(cleared.undo.changes, [{ key: it, property: "supplier", value: "Acme", was: "Norden" }]);
  assert.equal(ontologyOf(after(one, sheetAnswer(after(one, cleared), cleared.undo))).get("item", it).supplier, "Acme");
  const [h, b] = NAMES.map((x) => K(base, x));
  const two = after(base, save(base, [ch(h, "kind", "Machine shop")])), three = { ...two, setup: { edits: [...two.setup.edits, { kind: "customer", key: b, property: "kind", value: "machine SHOP" }] } };
  const r = save(three, [ch(b, "kind", "fabricator", "machine SHOP")]);
  assert.equal(ontologyOf(after(three, sheetAnswer(after(three, r), r.undo))).get("customer", b).kind, "machine SHOP");
});

test("two names joined keep what was filled in on either; the name kept wins where both have one", () => {
  const two = { ...base, rows: [...rows, row(40, "Harlow Machin", "HB-8", 5000), row(41, "Harlow Machin", "WASH", 500)] };
  const p = ontologyOf(two).proposals.find((x) => x.kind === "customer");
  const one = after(two, save(two, [ch(K(two, p.from), "kind", "machine shop"), ch(K(two, p.from), "terms_days", "60"), ch(K(two, p.to), "terms_days", "30")]));
  const x = ontologyOf(after(one, joinAnswer(one, { key: apartKey(p), yes: true }))).get("customer", p.to);
  assert.deepEqual([x.kind, x.terms_days], ["machine shop", 30]);
});

test("what is asked wrongly is refused in words", () => {
  assert.match(save(base, []).say, /no box was changed/);
  assert.match(save(base, [ch(K(base, "Borden Tool"), "kind", "")]).say, /every box says what it said/);
  assert.match(save(base, [ch("x", "y", "z")], "order").say, /can't be filled in/);
  assert.match(save(base, [ch("x", "y", "z")], "constructor").say, /can't be filled in/);
  assert.match(save(base, Array(MAX_CHANGES + 1).fill(ch("x", "kind", "y"))).say, /Save up to 2,000/);
  const odd = { toString: 1, valueOf: 1 };
  assert.match(sheetAnswer(base, { kind: odd, changes: [odd] }).say, /can't be filled in/);
  assert.match(save(base, [{ key: odd, property: odd, value: odd, was: odd }, null, 5]).say, /3 boxes/);
  assert.match(save({ rows: [] }, [ch("x", "kind", "y")]).say, /invoices first/);
  assert.match(changesAnswer(base, { kind: "customer", changes: "all" }, { ontology: ontologyOf }).say, /no box/);
  assert.match(save(base, [ch(K(base, "HB-8", "item"), "units", "5", "4")], "item").wrong[0].say, /can't be filled in/, "a count from the invoices is not typed over");
});

test("at the most edits kept, only replaced ones make room; a value still in use is never dropped unseen", () => {
  const e = (key, value) => ({ kind: "customer", key, property: "kind", value });
  const full = Array.from({ length: MAX_EDITS }, (_, i) => e(`c${i}`, "a"));
  assert.equal(keepEdits(full, [e("one more", "a")]), null);
  const again = keepEdits(full, [e("c0", "b")]);
  assert.equal(again.length, MAX_EDITS);
  assert.equal(again.at(-1).value, "b");
  const h = K(base, "Harlow Machine"), inputs = { ...base, setup: { edits: full } };
  assert.match(save(inputs, [ch(h, "kind", "x")]).say, /Write to us to keep more/);
  assert.match(actAnswer(inputs, { name: "edit", kind: "customer", key: h, args: { property: "kind", value: "x" } }).say, /Write to us to keep more/);
});

test("the sheet: every one with its boxes, the ones still empty, pages, names from files escaped", () => {
  assert.deepEqual(businessParams("thing=customer&sheet=kind&from=100").sheet, { blank: "kind", from: 100 });
  assert.equal(businessParams("thing=order&sheet=1").sheet, undefined);
  assert.match(businessScreen(base, { thing: "customer" }), /href="#business\?thing=customer&amp;sheet=1">Fill in many at once/);
  assert.doesNotMatch(businessScreen(base, { thing: "order" }), /Fill in many/);
  const h = K(base, "Harlow Machine"), one = after(base, save(base, [ch(h, "kind", "Machine shop")]));
  const html = businessScreen(one, businessParams("thing=customer&sheet=1"));
  assert.equal(html.match(/class="bs-in"/g).length, 8);
  for (const part of ["No kind: 3", "No terms days: 4", 'value="Machine shop" aria-label="Kind of Harlow Machine"', "You set this on 2026-12-21", '<option value="Machine shop">', "Delta &lt;b&gt;Pumps"]) assert.ok(html.includes(part), part);
  assert.doesNotMatch(html, /<b>Pumps|[\u2013\u2014]|undefined|null/);
  assert.equal(businessScreen(one, businessParams("thing=customer&sheet=kind")).match(/data-tick aria/g).length, 3);
  const many = { ...base, rows: Array.from({ length: SHEET_ROWS + 20 }, (_, i) => row(i + 2, `Shop ${i}`, "HB-8", 1000 + i)) };
  const p2 = businessScreen(many, businessParams(`thing=customer&sheet=1&from=${SHEET_ROWS}`));
  assert.match(p2, /101 to 120 of 120/);
  assert.equal(p2.match(/data-tick aria/g).length, 20);
});
