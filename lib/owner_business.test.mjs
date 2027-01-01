// Your business in the owner app (lib/owner_business.js; docs/build/ONTOLOGY.md, "In the owner app"): the map on the
// owner's own files, one kind, one thing, search, and the owner's yes or no to a join the map offers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { actAnswer, actionForms, businessHref, businessParams, businessScreen, joinAnswer, mapFor } from "./owner_business.js";
import { ownResult, readOwn } from "./own.js";
import { apartKey, MAX_ALIASES, ontologyOf } from "./ontology.js";
import { mayAsk, ROLES, seatOf } from "./access.js";
import { importInvoices, invoicesCsv } from "./importer.js";
import { sharesOf } from "./sort_text.js";

const day = (n) => new Date(Date.UTC(2026, 9, 1 + n)).toISOString().slice(0, 10);
const rows = [
  ...[0, 7, 14, 21, 28].map((n, i) => ({ line: i + 2, who: "Harlow Machine", invoice: `A${i}`, when: day(n), what: "Hex bolt", code: "HB-8", cents: 10000 })),
  ...[2, 9].map((n, i) => ({ line: i + 10, who: "Harow Machine", invoice: `B${i}`, when: day(n), what: "Hex bolt", code: "HB-8", cents: 5000 })),
];
const inputs = { rows, bills: [], files: { invoices: "sales.csv" }, setup: {} };

test("the screen asked for is read from the address, and nothing else", () => {
  assert.deepEqual(businessParams("thing=customer&key=Harlow%20Machine"), { thing: "customer", key: "Harlow Machine", q: null });
  assert.deepEqual(businessParams("thing=Not%20a%20kind!&key=x"), { thing: null, key: null, q: null });
  // shaped like a kind of the business's own: read, then checked against its map, where a kind it lacks opens the map
  assert.deepEqual(businessParams("thing=machine&key=x"), { thing: "machine", key: "x", q: null });
  assert.match(businessScreen(inputs, businessParams("thing=machine&key=x")), /Your map/);
  assert.deepEqual(businessParams("q=bolt"), { thing: null, key: null, q: "bolt" });
  assert.equal(businessHref({ thing: "item" }), "#business?thing=item");
  assert.equal(businessHref({}), "#business");
});

test("the map on the owner's own files, with the close calls offered; one kind, one thing and search open from it", () => {
  const html = businessScreen(inputs, {});
  assert.match(html, /Your map/);
  assert.match(html, /Are these the same\? · 1/);
  assert.match(html, /Harow Machine/);
  assert.match(businessScreen(inputs, { thing: "customer" }), /Customer/);
  assert.match(businessScreen(inputs, { thing: "customer", key: "Harlow Machine" }), /Harlow Machine/);
  assert.match(businessScreen(inputs, { q: "harlow" }), /Harlow Machine/);
  assert.match(businessScreen({ rows: [] }, {}), /Your map fills from your files/);
});

test("a yes joins the two everywhere and is logged; a no keeps them apart and is not asked again; a key not offered today is refused", () => {
  const p = ontologyOf(inputs).proposals[0];
  const yes = joinAnswer(inputs, { key: apartKey(p), yes: true });
  assert.deepEqual(yes.setup.aliases, { customer: { "Harow Machine": "Harlow Machine" } });
  assert.equal(yes.log.what, "join_kept");
  assert.equal(ontologyOf({ ...inputs, setup: yes.setup }).things("customer").length, 1);
  const no = joinAnswer(inputs, { key: apartKey(p), yes: false });
  assert.deepEqual(no.setup.apart, [apartKey(p)]);
  assert.equal(ontologyOf({ ...inputs, setup: no.setup }).proposals.length, 0);
  assert.match(joinAnswer(inputs, { key: "customer|anyone|someone", yes: true }).say, /isn't waiting/);
});

test("a kind's page lists every one of them, biggest first, each opening its own page", () => {
  const html = businessScreen(inputs, { thing: "customer" });
  assert.match(html, /Every customer <span class="om-count">2<\/span>/);
  const order = [...html.matchAll(/href="#business\?thing=customer&amp;key=([^"]+)"/g)].map((m) => decodeURIComponent(m[1].replace(/\+/g, " ")));
  assert.deepEqual(order.slice(0, 2), ["harlow machine", "harow machine"], "by spend: $500 before $100");
});

test("an action is a form on the thing's page; kept, it shows on the map, is logged with who and when, and a bad answer says what to fix", () => {
  const ont = ontologyOf(inputs), x = ont.get("customer", "Harlow Machine");
  const forms = actionForms("customer", x, ont);
  assert.match(forms, /data-act="log_quote"/);
  assert.match(forms, /<select name="property"[^>]*><option value="kind">/, "an edit offers only what a file cannot say");
  assert.match(forms, /data-act="add_note"/, "a note is kept in lib/memory.js");
  assert.doesNotMatch(forms, /draft_note|keep_watch/, "nothing offered that this screen cannot keep");
  const q = actAnswer(inputs, { name: "log_quote", kind: "customer", key: "Harlow Machine", args: { date: day(30), total_usd: "1,200", what: "Bolts for the spring run", item: "" } }, { day: day(31) });
  assert.equal(q.setup.entered.quote.length, 1);
  assert.equal(q.setup.entered.quote[0].quote, "Q-1");
  assert.equal(q.setup.entered.quote[0].account, "Harlow Machine");
  assert.equal(q.log.what, "action_taken");
  assert.equal(q.log.detail.who, "owner");
  assert.equal(q.log.detail.day, day(31));
  const after = { ...inputs, setup: q.setup };
  assert.equal(ontologyOf(after).things("quote").length, 1);
  assert.match(businessScreen(after, q.shown), /Was given quotes <span class="om-count">1<\/span>.*Q-1/s, "back on the customer, the quote among what is linked");
  // marking it won sets the entered quote; marking it again is refused by its guard
  const won = actAnswer(after, { name: "mark_quote", kind: "quote", key: "Q-1", args: { status: "won", decided: day(32) } });
  assert.equal(won.setup.entered.quote[0].status, "won");
  assert.match(actAnswer({ ...inputs, setup: won.setup }, { name: "mark_quote", kind: "quote", key: "Q-1", args: { status: "lost", decided: day(33) } }).say, /already won/);
  // an edit is kept over the file's value
  const e = actAnswer(inputs, { name: "edit", kind: "customer", key: "Harlow Machine", args: { property: "kind", value: "Machine shop" } });
  assert.equal(e.setup.edits.at(-1).value, "Machine shop");
  // what to fix, in plain words; and nothing this screen cannot keep
  assert.match(actAnswer(inputs, { name: "log_quote", kind: "customer", key: "Harlow Machine", args: { date: "whenever", total_usd: "5" } }, { day: day(31) }).say, /couldn't read "whenever" as a day/);
  assert.match(actAnswer(inputs, { name: "draft_note", kind: "customer", key: "Harlow Machine", args: { words: "hi" } }).say, /can't|isn't/);
  assert.match(actAnswer({ rows: [] }, { name: "log_quote" }).say, /Send your invoices first/);
});

test("a join the owner makes reaches their kept lists, and a list kept on the old name still finds its customer", () => {
  const setup = joinAnswer(inputs, { key: apartKey(ontologyOf(inputs).proposals[0]), yes: true }).setup;
  const list = { name: "Quiet", measure: "days_since_order", op: "over", value: -1, every: "day" };
  const names = (inp, o = list) => ownResult(o, inp, day(30)).rows.map((r) => r.who);
  assert.deepEqual(names(inputs).sort(), ["Harlow Machine", "Harow Machine"]);
  assert.deepEqual(names({ ...inputs, setup }), ["Harlow Machine"]);
  assert.deepEqual(names({ ...inputs, setup }, { ...list, accounts: ["Harow Machine"] }), ["Harlow Machine"]);
});

test("one item under two codes: the owner's yes makes them one item, with the sales and the cost of both", () => {
  const l = (line, no, code, what, when) => ({ line, no, who: "Harlow Machine", when, code, what, qty: 2, unitCents: 2000, cents: 4000 });
  const files = { rows: [l(2, "1", "HB8", "Hex bolts gr 8, bx 100", "2026-01-05"), l(3, "2", "BX-100", "Hex bolt, grade 8, box of 100", "2026-03-01")],
    bills: [{ line: 2, supplier: "NORDEN", when: "2026-02-01", code: "N-7731", what: "HX BLT GR8 100/BX", qty: 5, unitCents: 1200, cents: 6000 }], setup: {} };
  const yes = (inputs) => ({ ...inputs, setup: joinAnswer(inputs, { key: apartKey(ontologyOf(inputs).proposals[0]), yes: true }).setup });
  assert.ok(businessScreen(files, {}).includes("Maybe one item under two names"));
  // the bill is as near to both, so it is asked about once the two are one
  assert.equal(ontologyOf(files).proposals.length, 1);
  const one = yes(files);
  assert.ok(businessScreen(one, {}).includes("HX BLT GR8 100/BX (N-7731 from NORDEN)"));
  const inputs = yes(one);
  const o = ontologyOf(inputs), items = o.things("item");
  assert.deepEqual(items.map((x) => [x.code, x.units, x.last_cost_usd]), [["BX-100", 4, 12]]);
  assert.equal(o.proposals.length, 0);
});

test("a yes to one supplier's part number leaves another supplier's product under the same number alone", () => {
  const l = (line, code, what, cents) => ({ line, no: String(line), who: "Harlow Machine", when: "2026-03-01", code, what, qty: 1, unitCents: cents, cents });
  const b = (line, supplier, what, unitCents) => ({ line, supplier, when: "2026-02-01", code: "1001", what, qty: 1, unitCents, cents: unitCents });
  const inputs = { rows: [l(2, "SCR-8", "Hex cap screw, grade 8, box of 100", 2000)], bills: [b(2, "Fastco", "HX CAP SCR GR8 100/BX", 1200), b(3, "Paintco", "Masking tape, 2 inch", 7500)], setup: {} };
  const [p] = ontologyOf(inputs).proposals;
  assert.equal(p.from, "1001 from Fastco");
  const after = ontologyOf({ ...inputs, setup: joinAnswer(inputs, { key: apartKey(p), yes: true }).setup });
  assert.equal(after.things("item").find((x) => x.code === "SCR-8").last_cost_usd, 12);
  assert.ok(after.things("item").some((x) => x.item === "Masking tape, 2 inch"));
});

test("a no holds whichever way round the two come back, and stops a later join of the same two", () => {
  const l = (no, what, code = null) => ({ line: Number(no) + 1, no, who: "Harlow Machine", when: "2026-03-01", code, what, qty: 1, unitCents: 2000, cents: 2000 });
  const a = "Hex bolts grade 8, box of 100", b = "HX BLT GR8 100/BX";
  const inputs = { rows: [l("1", a), l("2", a), l("3", b)], bills: [], setup: {} };
  const [p] = ontologyOf(inputs).proposals;
  assert.deepEqual([p.from, p.to], [b, a]);
  const { setup } = joinAnswer(inputs, { key: apartKey(p), yes: false });
  assert.equal(ontologyOf({ rows: [...inputs.rows, l("4", b), l("5", b)], bills: [], setup }).proposals.length, 0);
  const bill = [{ line: 2, supplier: "NORDEN", when: "2026-02-01", code: null, what: "hex bolt gr 8 bx 100", qty: 1, unitCents: 1200, cents: 1200 }];
  const coded = [l("1", "Hex bolt, grade 8, box of 100", "BX-100")];
  assert.equal(ontologyOf({ rows: coded, bills: bill, setup: {} }).joined.length, 1);
  assert.equal(ontologyOf({ rows: coded, bills: bill, setup: { apart: [apartKey({ kind: "item", from: bill[0].what, to: "BX-100" })] } }).joined.length, 0);
});

test("past what the map reads, an answer is refused in words rather than kept and ignored", () => {
  const rows = ["Harlow Machine", "Harlow Machine", "Harow Machine"].map((who, i) => ({ line: i + 2, no: String(i), who, when: "2026-03-01", what: "Hex bolt", qty: 1, unitCents: 100, cents: 100 }));
  const full = Object.fromEntries(Array.from({ length: MAX_ALIASES }, (_, i) => [`Old name ${i}`, `New name ${i}`]));
  const inputs = { rows, bills: [], setup: { aliases: { customer: full } } }, [p] = ontologyOf(inputs).proposals;
  assert.match(joinAnswer(inputs, { key: apartKey(p), yes: true }).say, /as many as Hubris keeps/);
});

test("nobody is offered a kind guessed from a name; a group an owner kept before goes on, comes off again, and one set by hand stands", () => {
  const l = (line, code, what) => ({ line, no: String(line), who: "Ottawa County Feeders", when: "2026-03-01", code, what, qty: 1, unitCents: 1000, cents: 1000 });
  const inputs = { rows: [l(2, "N1", "Hex nuts, 1/2-13"), l(3, "B1", "Hex bolts, 1/2-13"), l(4, "F1", "Flap discs, 60 grit"), l(5, "R1", "Volume rebate")], bills: [], setup: {} };
  const lines = (i) => Object.fromEntries(ontologyOf(i).things("item").map((x) => [x.code, x.product_line]));
  for (const page of [businessScreen(inputs, {}), businessScreen(inputs, { thing: "item" }), businessScreen(inputs, { thing: "customer" })]) assert.doesNotMatch(page, /Keep all|Sorted, waiting|sorted into|by product line|by kind of business|group\|/);
  assert.match(joinAnswer(inputs, { key: "group|item|*", yes: true }).say, /isn't waiting/);
  const kept = { ...inputs, setup: { groups: { item: { yes: ["Fasteners", "Abrasives"], no: [], shares: { Fasteners: 2, Abrasives: 1 } } } } };
  assert.deepEqual(lines(kept), { N1: "Fasteners", B1: "Fasteners", F1: "Abrasives", R1: null });
  assert.ok(businessScreen(kept, { thing: "item" }).includes("Your items by product line"));
  const byHand = { ...kept, setup: { ...kept.setup, edits: [{ kind: "item", key: "b1", property: "product_line", value: "House brand", day: "2026-03-02" }] } };
  assert.equal(lines(byHand).B1, "House brand");
  const off = joinAnswer(kept, { key: "group|item|Fasteners", yes: false });
  assert.equal(off.log.what, "group_taken_off");
  assert.deepEqual(lines({ ...inputs, setup: off.setup }), { N1: null, B1: null, F1: "Abrasives", R1: null });
  assert.match(joinAnswer(inputs, { key: "group|order|*", yes: true }).say, /isn't waiting/);
  assert.match(joinAnswer(inputs, { key: "group|constructor|*", yes: true }).say, /isn't waiting/);
});

test("the category their own sales file gives an item is on the item as they wrote it, the latest one, and over a group kept before", () => {
  const csv = (rows) => importInvoices(["Date,Num,Customer,Product/Service,Product/Service Category,Qty,Sales Price,Amount", ...rows].join("\n"));
  const got = csv(["03/01/2026,1,Ash Mill,Hex nuts,Hardware - small,1,10,10", "03/02/2026,2,Ash Mill,Restitch a seam,Labor,1,60,60", "03/09/2026,3,Bay Dairy,Hex nuts,Hardware,1,10,10", "03/10/2026,4,Bay Dairy,Hex nuts,,1,10,10", "03/10/2026,4,Bay Dairy,Thread,,1,5,5"]);
  const inputs = { rows: got.rows, bills: [], setup: { groups: { item: { yes: ["Fasteners"], no: [] } } } }, lines = Object.fromEntries(ontologyOf(inputs).things("item").map((x) => [x.item, x.product_line]));
  assert.deepEqual(lines, { "Hex nuts": "Hardware", "Restitch a seam": "Labor", Thread: null });
  assert.ok(businessScreen(inputs, { thing: "item", key: "hex nuts" }).includes("Hardware"));
  assert.deepEqual(importInvoices(invoicesCsv(got.rows)).rows.map((r) => r.category ?? null), got.rows.map((r) => r.category ?? null), "and it is kept when the file is read again");
});

test("what is kept stays in its group when the list grows", () => {
  const l = (what, i) => ({ line: i + 2, no: String(i), who: "Harlow Machine", when: "2026-03-01", code: null, what, qty: 1, unitCents: 1000, cents: 1000 });
  const bar = ["Lager, 24 cans", "Vodka, 1 L", "Rose, 12 ct"], shop = ["Carnations, 100 stems", "Tulips, 50 stems", "Hydrangeas, 12 ct", "Bouquet, mixed", "Orchids, 6 ct"];
  const setup = { groups: { item: { yes: ["Drinks"], no: [], shares: sharesOf("item", bar) } } };
  const rose = (rows) => ontologyOf({ rows, bills: [], setup }).things("item").find((x) => x.item.startsWith("Rose")).product_line;
  assert.equal(rose(bar.map(l)), "Drinks");
  assert.equal(rose([...bar, ...shop].map(l)), "Drinks");
});

test("a group kept is the owner's and a full manager's to take off: a sales or warehouse seat sees what was kept, and no buttons", () => {
  const l = (line, code, what) => ({ line, no: String(line), who: "Harlow Machine", when: "2026-03-01", code, what, qty: 1, unitCents: 1000, cents: 1000 });
  const inputs = { rows: [l(2, "N1", "Hex nuts, 1/2-13"), l(3, "F1", "Flap discs, 60 grit")], bills: [], setup: {} };
  const kept = { ...inputs, setup: { groups: { item: { yes: ["Fasteners"], no: [] } } } };
  for (const role of ["sales", "office", "warehouse"]) {
    const seat = seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices });
    assert.ok(!businessScreen(inputs, {}, { seat }).includes("Sorted, waiting"), role);
    assert.ok(!businessScreen(kept, { thing: "item" }, { seat }).includes("group|item"), role);
    assert.ok(businessScreen(kept, { thing: "item", key: "n1" }, { seat }).includes("Fasteners"), role);
    assert.equal(mayAsk(seat, "POST", "https://x/api/owner", { join: { key: "group|item|*", yes: true } }), false, role);
  }
  const manager = seatOf({ role: "manager", sees_costs: true, sees_prices: true });
  assert.ok(businessScreen(kept, { thing: "item" }, { seat: manager }).includes("group|item|Fasteners"));
  assert.equal(mayAsk(manager, "POST", "https://x/api/owner", { join: { key: "group|item|*", yes: true } }), true);
});

test("a list that watches an item, or names a code, follows the item to the code the owner joined it to", () => {
  const l = (line, who, code, what, n) => ({ line, no: String(line), who, when: day(n), code, what, qty: 1, unitCents: 2000, cents: 2000 });
  const files = { rows: [1, 3, 5].flatMap((n) => [l(n * 2, "Harlow Machine", "HB8", "Hex bolts gr 8, bx 100", n), l(n * 2 + 1, "Dunn Tools", "BX-100", "Hex bolt, grade 8, box of 100", n)]), bills: [], setup: {} };
  const joined = { ...files, setup: { aliases: { item: { HB8: "BX-100" } } } };
  const names = (o, inp) => ownResult(o, inp, day(30)).rows.map((r) => r.who).sort();
  const lapsed = { name: "Bolts", measure: "days_since_item", op: "over", value: 5, every: "day", item: { code: "HB8", what: "Hex bolts gr 8, bx 100" } };
  assert.deepEqual(names(lapsed, files), ["Harlow Machine"]);
  assert.deepEqual(names(lapsed, joined), ["Dunn Tools", "Harlow Machine"]);
  const query = { name: "Who buys them", every: "day", query: { table: "invoice_lines", where: [{ field: "code", op: "=", value: "HB8" }], fields: null, group_by: ["account"], measures: [{ op: "count" }], sort: [], limit: 50 } };
  assert.deepEqual(names(query, files), ["Harlow Machine"]);
  assert.deepEqual(names(query, joined), ["Dunn Tools", "Harlow Machine"]);
  // a tool composed for the owner names the code in its own filter, and opens on the screen the same way
  const tool = readOwn({ name: "Their lines", asked: "What do they buy?", tool: { name: "Their lines", of: "order_line", where: [{ property: "code", op: "=", value: "HB8" }], blocks: [{ id: "rows", block: "table", show: ["account", "amount_usd"] }] } }).own;
  assert.deepEqual([...new Set(names(tool, files))], ["Harlow Machine"]);
  assert.deepEqual([...new Set(names(tool, joined))], ["Dunn Tools", "Harlow Machine"]);
  assert.match(businessScreen({ ...joined, own: [tool] }, { tool: "Their lines" }), /Dunn Tools/);
});

test("a customer renamed twice is one customer: a yes on top of a yes carries the first along", () => {
  const l = (line, who) => ({ line, no: String(line), who, when: day(line), code: "RAG1", what: "Shop rags", qty: 1, unitCents: 100, cents: 100 });
  const inp = { rows: [l(2, "Harow Machine"), l(3, "Harlow Machine"), l(4, "Harlow Industrial")], bills: [], setup: { aliases: { customer: { "Harow Machine": "Harlow Machine", "Harlow Machine": "Harlow Industrial" } } } };
  const o = ontologyOf(inp);
  assert.deepEqual(o.things("customer").map((x) => [x.account, x.orders]), [["Harlow Industrial", 3]]);
  assert.equal(o.get("customer", "Harow Machine").account, "Harlow Industrial");
  assert.deepEqual(ownResult({ name: "Quiet", measure: "days_since_order", op: "over", value: -1, every: "day", accounts: ["Harow Machine"] }, inp, day(30)).rows.map((r) => r.who), ["Harlow Industrial"]);
});

test("a yes reaches the stock count and the purchase orders too, so a list about them never goes empty", () => {
  const l = (line, code, what, n, qty = 10) => ({ line, no: String(line), who: "Dunn Tools", when: day(n), code, what, qty, unitCents: 500, cents: 500 * qty });
  const files = { rows: [0, 5, 10, 15, 20].flatMap((n) => [l(n + 2, "VB2", "Valve body 2in", n), l(n + 3, "VB2-A", "Valve body 2in brass", n)]), files: {},
    bills: [{ line: 2, supplier: "Harow Foundry", when: day(0), code: "VB2", what: "Valve body 2in", qty: 100, unitCents: 200, cents: 20000 }],
    sheet: [{ line: 2, code: "VB2", what: "Valve body 2in", supplier: "Harow Foundry", onHand: 40, counted: day(10) }],
    pos: [{ line: 2, po: "P1", supplier: "Harow Foundry", code: "VB2", what: "Valve body 2in", qty: 50, ordered: day(12), received: null }], setup: {} };
  const joined = { ...files, setup: { aliases: { item: { VB2: "VB2-A" }, supplier: { "Harow Foundry": "Harlow Foundry" } } } };
  const q = (table, where) => ({ name: "x", every: "day", query: { table, where, fields: null, group_by: [], measures: [{ op: "count" }], sort: [], limit: 50 } });
  const count = (o, inp) => ownResult(o, inp, day(20)).rows[0]?.value ?? 0;
  const onOrder = q("purchase_orders", [{ field: "supplier", op: "=", value: "Harow Foundry" }]), held = q("stock", [{ field: "code", op: "=", value: "VB2" }]);
  assert.deepEqual([count(onOrder, files), count(held, files)], [1, 1]);
  assert.deepEqual([count(onOrder, joined), count(held, joined)], [1, 1]);
  // on hand is the count, less what both codes sold since: 40 less 4 sales of 10
  const o = ontologyOf(joined);
  assert.deepEqual(o.things("stock").map((x) => [x.code, x.supplier, x.on_hand]), [["VB2-A", "Harlow Foundry", 0]]);
  // counted under both codes on two days: the older is brought forward (30 less its 10 sold by day 15), then added
  const both = { ...joined, sheet: [{ ...files.sheet[0], onHand: 30 }, { ...files.sheet[0], line: 3, code: "VB2-A", onHand: 50, counted: day(15) }] };
  assert.deepEqual(ontologyOf(both).things("stock").map((x) => x.on_hand), [50]);
});

test("a list's condition written before a join still finds what it named, however it named it", () => {
  const l = (line, who, code, what) => ({ line, no: String(line), who, when: day(line), code, what, qty: 1, unitCents: 100, cents: 100 });
  const files = { rows: [l(2, "Bo", "HB8", "Hex bolt 1/2"), l(3, "Ann", "HB12", "Hex bolt, half inch"), l(4, "Ann", "RAG1", "Shop rags")], files: {},
    bills: [{ line: 2, supplier: "Fastco", when: day(1), code: "1001", what: "HX BLT", qty: 1, unitCents: 50, cents: 50 }], setup: {} };
  const joined = { ...files, setup: { aliases: { customer: { Bo: "Ann" }, item: { HB8: "HB12", "1001 from Fastco": "HB12" } } } };
  const count = (table, field, op, value, inp) => ownResult({ name: "x", every: "day", query: { table, where: [{ field, op, value }], fields: null, group_by: [], measures: [{ op: "count" }], sort: [], limit: 50 } }, inp, day(30)).rows[0]?.value ?? 0;
  for (const c of [["invoice_lines", "item", "=", "Hex bolt 1/2"], ["items", "item", "=", "Hex bolt 1/2"], ["bills", "code", "=", "1001"], ["orders", "account", "contains", "Bo"], ["invoice_lines", "item", "starts_with", "Hex bolt 1"]]) {
    assert.ok(count(...c, files) > 0, `${c} before`);
    assert.ok(count(...c, joined) > 0, `${c} after`);
  }
  assert.equal(count("invoice_lines", "account", "!=", "Bo", files), 2);
  assert.equal(count("invoice_lines", "account", "!=", "Bo", joined), 0, "leaving Bo out leaves out who Bo is");
});

test("a note kept on an order stays on it, and never shows on another customer's order of the same number", () => {
  const l = (line, who, no) => ({ line, invoice: no, no, who, when: day(line), what: "Rags", qty: 1, unitCents: 100, cents: 100 });
  const note = (key, words) => ({ memory: { notes: [{ id: `n${key.length}`, words, at: day(3), about: { kind: "order", key, title: key.split("|").at(-1) } }], documents: [] } });
  const inp = (setup) => ({ rows: [l(2, "Ann", "1001"), l(3, "Bo", "1001"), l(4, "Bo", "1003")], bills: [], setup });
  const page = (setup, key) => businessScreen(inp(setup), { thing: "order", key });
  assert.match(page(note("1003", "On a pallet, please."), "bo|1003"), /On a pallet, please/, "kept when an order went by its number alone");
  const held = note("ann|1001", "Hold 1001 until the lawyer calls.");
  assert.match(page(held, "ann|1001"), /until the lawyer calls/);
  assert.doesNotMatch(page(held, "bo|1001"), /until the lawyer calls/);
});

test("a hand-made request is refused in words, never thrown on", () => {
  const odd = { toString: 1 };
  for (const asked of [{ name: odd }, { name: "edit", kind: odd, key: odd }, { name: "log_quote", kind: "customer", key: "harlow machine", args: { date: odd, total_usd: odd } }, { name: "add", kind: "constructor" }, { name: "log_quote", kind: "customer", key: "harlow machine", args: { ["x".repeat(1e6)]: "1" } }]) {
    const r = actAnswer(inputs, asked, { day: day(30) });
    assert.ok(typeof r.say === "string" && r.say.length < 1000);
  }
});

test("a box that wants one of the owner's items offers them, and a number box asks for the number keys", () => {
  const ont = ontologyOf(inputs), forms = actionForms("customer", ont.get("customer", "Harlow Machine"), ont);
  assert.match(forms, /data-act="log_job"[\s\S]*<input type="text" name="item"[^>]* list="ob-items"/);
  const offered = [...forms.match(/<datalist id="ob-items">(.*?)<\/datalist>/s)[1].matchAll(/value="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(offered.length, ont.things("item").length);
  assert.ok(offered.every((v) => ont.itemByName(v)), "every one offered is one the form keeps");
  assert.doesNotMatch(forms, /<input type="number"/, "a browser's own number box drops what it can't read without a word");
  assert.match(forms, /<input type="text" inputmode="decimal" name="unit_price_usd"/);
});

test("the map two people share in one request keeps each one's own role", () => {
  const whole = ontologyOf({ rows: [{ line: 2, who: "Harlow Machine", when: "2026-11-01", what: "Hex bolt", code: "HB", qty: 1, unitCents: 100, cents: 100, invoice: "1" }], setup: {} });
  const owner = mapFor(whole, seatOf({ role: "owner" })), manager = mapFor(whole, { ...seatOf({ role: "owner" }), role: "manager" });
  assert.deepEqual([owner.seat.role, manager.seat.role, whole.seat], ["owner", "manager", undefined]);
  assert.equal(owner.things("item"), manager.things("item"));
});

test("a customer's page says which of two lists is the older one, folds it under the newer, and cuts no column at the side", () => {
  // a list of their own as wide as people let one grow: each boat they haul out, for whom
  const words = ["yard", "trailer", "cradle", "paint", "who"], spec = { name: "Haul out", plural: "Haul outs", means: "Each boat hauled out.", key: "boat", properties: { boat: { type: "text", means: "its name" }, customer: { type: "text", means: "whose" }, hauled: { type: "date", means: "the day" }, due: { type: "date", means: "the next" }, ...Object.fromEntries(words.map((w) => [w, { type: "text", means: `the ${w}` }])) }, links: [{ by: "customer", to: "customer", says: "is for", back: "has" }] };
  const mine = { ...inputs, setup: { kinds: { haul_out: spec }, entered: { haul_out: [0, 1].map((i) => ({ boat: `Tern ${i}`, customer: "Harlow Machine", hauled: "2026-04-02", due: "2026-10-02", ...Object.fromEntries(words.map((w) => [w, `${w} ${i}`])), by: "sheet", line: i + 2, sheet: "hauls.csv" })) } } };
  const at = (q, on) => businessScreen(mine, businessParams(q), { on, day: "2026-11-01" }), page = "thing=customer&key=harlow machine", all = /all=([a-z_]+)/;
  const bare = at(page, null), part = bare.slice(bare.indexOf("Tern 0") - 3000, bare.indexOf("Tern 0") + 3000); assert.match(part, /\d more columns<\/a>/, "what has no room beside the details is a press away"); assert.doesNotMatch(bare, /older list/);
  const link = all.exec(/<p class="om-cols"><a href="([^"]*)"/.exec(bare)[1].replace(/&amp;/g, "&"))[1], full = at(`${page}&all=${link}`, null); for (const w of words) assert.match(full, new RegExp(`${w} 1`), `${w} is there in full`); assert.doesNotMatch(full, /more columns?</);
  // the list itself is as wide as the sheet: eight of its nine stand there, the rest one press away, and none without a word
  const list = at("thing=haul_out", null), lists = at("thing=haul_out&all=1", null); assert.match(list, /1 more column<\/a>/); assert.doesNotMatch(lists, /more columns?</); for (const w of words) assert.match(lists, new RegExp(`${w} 1`));
  const copy = { kind: "haul_out", live: "haul", plural: "Hauls", piece: "p1", name: "Yard book", more: 0 }, soft = { pieces: [{ id: "p1", name: "Yard book", reads: [], keeps: ["haul"] }], copies: [copy], kinds: [], about: () => [] };
  const old = at(page, soft); assert.match(old, /the older list/); assert.match(old, /Yard book keeps these now, so what stands here is how the sheet had it\. <a href="[^"]*piece=p1[^"]*">Open Yard book<\/a>/);
  const both = at(page, { ...soft, about: () => [{ kind: "haul", plural: "Hauls", piece: "p1", name: "Yard book", total: 1, lines: [{ key: "haul_1", title: "Tern 0", why: "next due Mar 1" }] }] }); assert.match(both, /<details class="om-older-d"><summary>See how it was<\/summary>/); assert.match(both, /at=haul%2Fhaul_1/, "the line opens that very one");
  // whoever may not open the software is told it is the older list and nothing of the software
  const shut = at(page, { pieces: [], copies: [], kinds: [], about: () => [], away: [{ kind: "haul_out" }] }); assert.match(shut, /This is the older list\. The newest is in the owner&#39;s software|This is the older list\. The newest is in the owner's software/); assert.doesNotMatch(shut, /Yard book/);
});
