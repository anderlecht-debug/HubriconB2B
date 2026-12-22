// Your business in the owner app (lib/owner_business.js; docs/build/ONTOLOGY.md, "In the owner app"): the map on the
// owner's own files, one kind, one thing, search, and the owner's yes or no to a join the map offers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { actAnswer, actionForms, businessHref, businessParams, businessScreen, joinAnswer } from "./owner_business.js";
import { ownResult, readOwn } from "./own.js";
import { apartKey, MAX_ALIASES, ontologyOf } from "./ontology.js";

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
  assert.match(businessScreen(inputs, businessParams("thing=machine&key=x")), /Your business, mapped/);
  assert.deepEqual(businessParams("q=bolt"), { thing: null, key: null, q: "bolt" });
  assert.equal(businessHref({ thing: "item" }), "#business?thing=item");
  assert.equal(businessHref({}), "#business");
});

test("the map on the owner's own files, with the close calls offered; one kind, one thing and search open from it", () => {
  const html = businessScreen(inputs, {});
  assert.match(html, /Your business, mapped/);
  assert.match(html, /Are these the same\? · 1/);
  assert.match(html, /Harow Machine/);
  assert.match(businessScreen(inputs, { thing: "customer" }), /Customer/);
  assert.match(businessScreen(inputs, { thing: "customer", key: "Harlow Machine" }), /Harlow Machine/);
  assert.match(businessScreen(inputs, { q: "harlow" }), /Harlow Machine/);
  assert.match(businessScreen({ rows: [] }, {}), /fills from your first file/);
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
  assert.match(actAnswer(inputs, { name: "log_quote", kind: "customer", key: "Harlow Machine", args: { date: "tomorrow", total_usd: "5" } }).say, /YYYY-MM-DD/);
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
