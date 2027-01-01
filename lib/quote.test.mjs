// Writing a quote (lib/quote.js, lib/owner_business.js quoteAnswer; docs/build/DOCUMENTS.md), on made-up files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { actAnswer, businessParams, businessScreen, quoteAnswer } from "./owner_business.js";
import { maxEntered, ontologyOf } from "./ontology.js";
import { readQuote } from "./quote.js";
import { oddId, oddOf, rightAnswer } from "./odd.js";
import { handleOwner } from "./owner_route.js";
import { importInvoices } from "./importer.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";

const L = (n, who, when, what, code, qty, unitCents) => ({ line: n, who, invoice: `A${n}`, when, what, code, qty, unitCents, cents: Math.round(qty * unitCents) });
const rows = [
  L(2, "Harlow Machine", "2026-09-01", "Hex bolt", "HB-8", 40, 240), L(3, "Harlow Machine", "2026-10-01", "Hex bolt", "HB-8", 40, 250),
  L(4, "Harlow Machine", "2026-10-01", "Flat washer", "FW-8", 100, 12), L(5, "Dunn Tools", "2026-11-01", "Lock nut", "LN-8", 10, 300),
];
const bills = [{ line: 2, supplier: "Steel Co", when: "2026-08-01", what: "Flat washer", code: "FW-8", qty: 100, unitCents: 15, cents: 1500 }];
const agreed = { id: "A-1", account: "Harlow Machine", item: "Hex bolt", unit_price_usd: 2.35, from: "2026-12-01", to: "2026-12-31" };
const inputs = { rows, bills, files: { invoices: "sales.csv", bills: "bills.csv" }, setup: { business: "Corvale", entered: { agreed_price: [agreed] } } };
const ask = (lines, extra = {}) => ({ do: "price", customer: "harlow machine", date: "2026-12-21", lines, ...extra });
const read = (lines, extra) => readQuote(ontologyOf(inputs), ask(lines, extra));

test("a price left empty is filled from the price agreed on that day, else the last they paid, and says which", () => {
  const q = read([{ item: "Hex bolt", qty: "10" }, { item: "FW-8", qty: "1,000" }]);
  assert.deepEqual(q.lines.map((l) => [l.price, l.amount]), [[2.35, 23.5], [0.12, 120]]);
  assert.match(q.lines[0].why, /price agreed from December 1, 2026/);
  assert.match(q.lines[1].why, /last paid, on October 1, 2026.*Below your last cost, \$0\.15/);
  assert.equal(q.total, 143.5);
  // the agreement has ended, or has not begun: what they last paid stands, not the price before it
  for (const date of ["2027-01-01", "2026-11-30"]) assert.equal(read([{ item: "Hex bolt", qty: "1" }], { date }).lines[0].price, 2.5);
});

test("a price they never paid is never guessed, and another customer is never named", () => {
  const q = read([{ item: "Lock nut", qty: "5" }]);
  assert.equal(q.lines[0].price, null);
  assert.equal(q.total, null);
  assert.match(q.lines[0].why, /never bought this\. Your last price to anyone was \$3\.00/);
  assert.doesNotMatch(JSON.stringify(q.lines), /Dunn/);
  assert.match(q.say, /Line 1 needs a price/);
});

test("the owner's own price stands, with what they pay said beside it; words that are no item print as written", () => {
  const q = read([{ item: "Hex bolt", qty: "3", price: "$2.10" }, { item: "Cut to length", qty: "0.5", price: "85.25" }]);
  assert.match(q.lines[0].why, /Your price\. \$2\.35 is the price agreed/);
  assert.equal(q.lines[1].item, null);
  assert.match(read([{ item: "Lock nut", qty: "5", price: "1" }]).lines[0].why, /Your price\. They have never bought this\. Your last price to anyone was \$3\.00/);
  assert.equal(q.lines[1].amount, 42.63);
  assert.equal(q.total, 48.93);
});

test("what is missing or not a number is said by its line, and nothing is kept", () => {
  for (const [lines, said, extra] of [[[], /Add a line/], [[{ item: "Hex bolt", qty: "" }], /Line 1 needs how many/], [[{ item: "Hex bolt", qty: "-4" }], /over 0/], [[{ item: "", qty: "4", price: "1" }], /needs what it is/],
    [[{ item: "Hex bolt", qty: "4", price: "1e9x" }], /price is a number/], [[{ item: "Hex bolt", qty: "4" }], /quote's day/, { date: "2026-02-31" }], [Array(41).fill({ item: "Hex bolt", qty: "1" }), /at most 40/]]) {
    const r = quoteAnswer(inputs, ask(lines, { do: "keep", ...extra }), { day: "2026-12-21" });
    assert.match(r.said, said);
    assert.equal(r.setup, undefined);
  }
  assert.match(quoteAnswer(inputs, ask([], { customer: "nobody" })).say, /isn't in your files/);
  assert.match(quoteAnswer({ rows: [] }, ask([])).say, /Send your invoices/);
});

test("a price filled just now goes back to the owner before it is kept; kept, the quote prints every line and adds up", () => {
  const first = quoteAnswer(inputs, ask([{ item: "Hex bolt", qty: "10" }], { do: "keep" }), { day: "2026-12-21" });
  assert.equal(first.setup, undefined);
  assert.match(first.said, /Look it over/);
  assert.match(first.html, /name="price"[^>]*value="2\.35"/);
  const lines = [{ item: "Hex bolt", qty: "10", price: "2.35" }, { item: "Cut to <b>length</b>", qty: "2", price: "0.0425" }, { item: "", qty: "", price: "" }];
  // the code it prints with is seen before it is kept, even with every price typed
  const seen = quoteAnswer(inputs, ask(lines, { do: "keep" }), { day: "2026-12-21" });
  assert.equal(seen.setup, undefined);
  assert.match(seen.html, /Prints with your code HB-8\./);
  const r = quoteAnswer(inputs, ask(again(seen.html).map(({ was }, i) => ({ ...lines[i], was })), { do: "keep" }), { day: "2026-12-21" });
  assert.equal(r.go, "#business?thing=quote&key=Q-1&doc=quote");
  assert.deepEqual(r.setup.entered.quote_line.map((l) => [l.id, l.quote, l.account, l.amount_usd]), [["L-1", "Q-1", "Harlow Machine", 23.5], ["L-2", "Q-1", "Harlow Machine", 0.09]]);
  assert.equal(r.setup.entered.quote[0].total_usd, 23.59);
  assert.equal(r.setup.entered.agreed_price.length, 1, "what was entered before stays");
  assert.equal(r.log.detail.action, "write_quote");
  const html = businessScreen({ ...inputs, setup: r.setup }, businessParams(r.go)), paper = html.slice(html.indexOf("<article"), html.indexOf("</article>"));
  assert.match(paper, /HB-8<\/td><td class="dc-name">Hex bolt<\/td><td class="ws-num" data-l="Quantity">10<\/td><td class="ws-num" data-l="Each">\$2\.35<\/td><td class="ws-num" data-l="Amount">\$23\.50/);
  assert.match(paper, /Cut to &lt;b&gt;length&lt;\/b&gt;.*\$0\.0425.*\$0\.09/s);
  assert.match(paper, /Total<\/th><td class="ws-num"><b>\$23\.59/);
  assert.doesNotMatch(paper, /last cost|price agreed|last paid/i);
});

test("a quote's day is within a year of today, so a mistyped year is asked about and not kept", () => {
  const say = (date) => quoteAnswer(inputs, ask([{ item: "Cut to length", qty: "1", price: "5" }], { date }), { day: "2026-12-21" }).said;
  for (const date of ["0202-12-21", "2099-01-01", "2025-12-01"]) assert.match(say(date), /more than a year from today/, date);
  for (const date of ["2026-01-05", "2027-12-21"]) assert.match(say(date), /Every line has a price/, date);
});

test("below the last cost is said only where the cent a bill is kept to can't be why", () => {
  const given = { ...inputs, bills: [{ ...bills[0], unitCents: 5, cents: 475 }] };
  const why = (price) => readQuote(ontologyOf(given), ask([{ item: "FW-8", qty: "1", price }])).lines[0].why;
  for (const price of ["0.0475", "0.048", "0.05"]) assert.doesNotMatch(why(price), /Below/, price);
  for (const price of ["0.044", "0.04"]) assert.match(why(price), /Below your last cost, \$0\.05/, price);
});

test("past what the map holds, a quote is refused whole and nothing is cut", () => {
  const full = { ...inputs, setup: { entered: { quote_line: Array.from({ length: maxEntered("quote_line") }, (_, i) => ({ id: `L-${i + 1}`, quote: "Q-0", qty: 1 })) } } };
  const r = quoteAnswer(full, ask([{ item: "Hex bolt", qty: "1", price: "1" }], { do: "keep" }), { day: "2026-12-21" });
  assert.match(r.said, /goes past that/);
  assert.equal(r.setup, undefined);
});

test("no customer's page offers the form (Hagen, 2026-12-31); opened by its address it has the owner's own day, and nowhere else opens it", () => {
  const at = (a) => businessScreen(inputs, businessParams(a), { day: "2026-12-21" });
  assert.doesNotMatch(at("thing=customer&key=harlow%20machine"), /write_quote|Write a quote/);
  assert.match(at("thing=customer&key=harlow%20machine&doc=write_quote"), /Quote for Harlow Machine.*value="2026-12-21"/s);
  assert.match(at("thing=item&key=HB-8&doc=write_quote"), /written from a customer's page/);
});

test("the route: prices given back and nothing kept, then kept and logged for that owner alone; another owner's customer is refused", async () => {
  const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222", at = new Date("2026-12-21T15:00:00Z");
  const store = memoryStore({ clients: { [A]: { setup: inputs.setup, invoices: { name: "sales.csv", rows, at: at.toISOString() } }, [B]: { setup: { business: "Other" }, invoices: { name: "b.csv", rows: [rows[3]], at: at.toISOString() } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Corvale" }, { id: B, company_name: "Other" }], client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }] }, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
  const deps = { env: { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" }, db, makeStore: () => store, now: () => at };
  const post = (token, quote) => handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ quote }) }), deps);
  const entered = async (id) => (await store.inputs(id)).setup?.entered ?? (await store.inputs(id)).setup?.rows?.entered;
  const filled = await (await post("tok-a", ask([{ item: "Hex bolt", qty: "10" }]))).json();
  assert.match(filled.html, /value="2\.35"/);
  assert.equal((await entered(A)).quote, undefined);
  const kept = await (await post("tok-a", ask(again(filled.html), { do: "keep" }))).json();
  assert.equal(kept.go, "#business?thing=quote&key=Q-1&doc=quote");
  assert.equal((await entered(A)).quote_line.length, 1);
  assert.deepEqual(store.logs.filter((l) => l.what === "action_taken").map((l) => [l.client_id, l.detail.action]), [[A, "write_quote"]]);
  const other = await post("tok-b", ask([{ item: "Hex bolt", qty: "10", price: "2.35" }], { do: "keep" }));
  assert.equal(other.status, 400);
  assert.match((await other.json()).say, /isn't in your files/);
  assert.equal(await entered(B), undefined);
});

/** The prices the form came back with, as the browser would send them again. */
const again = (html) => [...html.matchAll(/<tr data-quote-line>.*?<\/tr>/gs)].map(([t]) => Object.fromEntries([...t.matchAll(/name="(\w+)"[^>]*?value="([^"]*)"/g)].map((m) => [m[1], m[2]])));

test("a price shown for one item or day is never kept for another: it is looked up again and goes back to the owner", () => {
  const [bolt] = again(quoteAnswer(inputs, ask([{ item: "Hex bolt", qty: "10" }])).html);
  assert.equal(bolt.price, "2.35");
  const moved = quoteAnswer(inputs, ask([{ ...bolt, item: "Flat washer" }], { do: "keep" }));
  assert.equal(moved.setup, undefined);
  assert.match(moved.html, /value="0\.12"/);
  // the agreement starts December 1: on November 30 it is what they last paid
  const earlier = quoteAnswer(inputs, ask([bolt], { do: "keep", date: "2026-11-30" }));
  assert.equal(earlier.setup, undefined);
  assert.equal(again(earlier.html)[0].price, "2.50");
  // the owner's own price is for that item only, but stands on any day
  const [own] = again(quoteAnswer(inputs, ask([{ item: "Hex bolt", qty: "10", price: "9" }])).html);
  assert.equal(quoteAnswer(inputs, ask([{ ...own, item: "Lock nut" }], { do: "keep" })).setup, undefined);
  assert.ok(quoteAnswer(inputs, ask([own], { do: "keep", date: "2026-11-30" })).setup);
  // only the quantity changed: the price is still that item's
  assert.equal(quoteAnswer(inputs, ask([{ ...bolt, qty: "20" }], { do: "keep" })).setup.entered.quote[0].total_usd, 47);
});

test("another customer's wording for an item never prints: it reads as this customer's own invoices call it", () => {
  const with2 = { ...inputs, rows: [L(2, "Harlow Machine", "2026-09-01", "Bracket", "BR-1", 4, 900), L(3, "Dunn Tools", "2026-11-01", "Bracket, Dunn Tools spec @ $7.10", "BR-1", 4, 710)] };
  for (const typed of ["BR-1", "bracket"]) {
    const r = quoteAnswer(with2, ask([{ item: typed, qty: "1" }]));
    assert.equal(again(r.html)[0].price, "9.00", typed);
    assert.doesNotMatch(r.html, /Dunn/);
    const kept = quoteAnswer(with2, ask(again(r.html), { do: "keep" })), html = businessScreen({ ...with2, setup: kept.setup }, businessParams(kept.go));
    assert.doesNotMatch(html.slice(html.indexOf("<article"), html.indexOf("</article>")), /Dunn|7\.10/);
  }
});

test("a name two items bear is asked about, never picked; its agreed price is not used, and it is offered by its code", () => {
  const two = { ...inputs, rows: [L(2, "Harlow Machine", "2026-09-01", "Bracket", "BR-L", 4, 1000), L(3, "Harlow Machine", "2026-09-02", "Bracket", "BR-S", 4, 200)], setup: { entered: { agreed_price: [{ ...agreed, item: "Bracket", unit_price_usd: 9 }] } } };
  const r = quoteAnswer(two, ask([{ item: "Bracket", qty: "1" }]));
  assert.match(r.said, /more than one of your items is called "Bracket"\. Write its code/);
  assert.match(r.html, /BR-L, BR-S/);
  assert.match(r.html, /<option value="BR-L">Bracket/);
  const q = readQuote(ontologyOf(two), ask([{ item: "BR-L", qty: "1" }, { item: "BR-S", qty: "1" }]));
  assert.deepEqual(q.lines.map((l) => l.price), [10, 2]);
  assert.match(q.lines[0].why, /more than one of your items has that name, so it was not used/);
});

test("what they last paid is a sale: never a credit, a return or a free sample, and never rounded off its own line", () => {
  const at = (later) => readQuote(ontologyOf({ ...inputs, rows: [L(2, "Harlow Machine", "2026-09-01", "Washer", "W-1", 10, 300), ...later] }), ask([{ item: "W-1", qty: "10000" }])).lines[0].price;
  assert.equal(at([{ ...L(3, "Harlow Machine", "2026-10-01", "Washer", "W-1", 5, -250) }]), 3);
  assert.equal(at([{ ...L(3, "Harlow Machine", "2026-10-01", "Washer", "W-1", -5, 100) }]), 3);
  assert.equal(at([{ ...L(3, "Harlow Machine", "2026-10-01", "Washer", "W-1", 5, 0) }]), 3);
  assert.equal(at([{ ...L(3, "Harlow Machine", "2026-10-01", "Washer", "W-1", 10000, 4), cents: 42500 }]), 0.0425);
  assert.equal(at([{ ...L(3, "Harlow Machine", "2026-10-01", "Washer", "W-1", 10, 300), cents: 2700 }]), 2.7, "with a discount on the line, what they paid is what it came to");
});

test("a comma is read only where thousands take one, and a quote past its limit comes back whole", () => {
  for (const bad of ["2,50", "1.000,50", "1,2,3", "12 34", "0.0000004", "1e3", "."]) assert.match(read([{ item: "Hex bolt", qty: "1", price: bad }]).say, /price is a number/, bad);
  assert.equal(read([{ item: "Hex bolt", qty: "1,250", price: "$1,234.50" }]).lines[0].amount, 1543125);
  const r = quoteAnswer(inputs, ask(Array(42).fill({ item: "Hex bolt", qty: "1", price: "1" }), { do: "keep" }));
  assert.match(r.said, /this one has 42\. Clear 2/);
  assert.equal(again(r.html).filter((l) => l.item).length, 42);
});

test("what the line came to is what they paid, and it is said: a price per hundred, no unit price, no count", () => {
  const at = (l) => readQuote(ontologyOf({ ...inputs, rows: [{ line: 2, who: "Harlow Machine", invoice: "A2", when: "2026-10-01", what: "Washer", code: "W-1", ...l }] }), ask([{ item: "W-1", qty: "10000" }])).lines[0];
  const hundred = at({ qty: 10000, unitCents: 3333, cents: 33330 });
  assert.equal(hundred.amount, 333.3);
  assert.match(hundred.why, /Worked out from that line's total, \$333\.30 for 10,000, where its unit price reads \$33\.33/);
  assert.equal(at({ qty: 30000, cents: 100000 }).price, 0.033333);
  const none = at({ cents: 50000 });
  assert.equal(none.price, null);
  assert.match(none.why, /They bought it for \$500\.00, with no count on the line/);
});

test("a price agreed on an item stays with it by its code, whatever other invoices come to call it", () => {
  const base = { rows: [L(2, "Harlow Machine", "2026-09-01", "Bolt", "HB-8", 4, 300)], bills: [], setup: {} };
  const day = "2026-12-21", set = (given, item) => actAnswer(given, { name: "set_agreed_price", kind: "customer", key: "harlow machine", args: { item, unit_price_usd: 2.5, from: "2026-09-02" } }, { day });
  const kept = set(base, "HB-8");
  assert.equal(kept.setup.entered.agreed_price[0].code, "HB-8");
  const later = { ...base, setup: kept.setup, rows: [...base.rows, L(3, "Dunn Tools", "2026-10-01", "Hex bolt 8mm", "HB-8", 4, 300), L(4, "Dunn Tools", "2026-10-01", "Bolt", "XX-1", 1, 4000)] };
  assert.deepEqual(readQuote(ontologyOf(later), ask([{ item: "HB-8", qty: "1" }, { item: "XX-1", qty: "1" }])).lines.map((l) => l.price), [2.5, null]);
  // two of one name: agreeing on the name asks for the code, and by its code it holds for that one
  const two = { ...base, rows: [...base.rows, L(3, "Harlow Machine", "2026-09-01", "Bolt", "HB-9", 4, 900)] };
  assert.match(set(two, "Bolt").say, /called "Bolt": HB-8, HB-9\. Write the code/);
  assert.deepEqual(readQuote(ontologyOf({ ...two, setup: set(two, "HB-9").setup }), ask([{ item: "HB-8", qty: "1" }, { item: "HB-9", qty: "1" }])).lines.map((l) => l.price), [3, 2.5]);
});

test("items with no code: the same name in other capitals is one item, and one beside a coded namesake can still be quoted", () => {
  const bare = (n, who, what, cents, code) => ({ line: n, who, invoice: `A${n}`, when: "2026-09-01", what, ...(code ? { code } : {}), qty: 1, unitCents: cents, cents });
  const q = (rows, item) => readQuote(ontologyOf({ rows, bills: [], setup: {} }), ask([{ item, qty: "1" }])).lines[0];
  assert.equal(q([bare(2, "Harlow Machine", "Hex bolt", 300), bare(3, "Dunn Tools", "HEX BOLT", 400)], "hex bolt").price, 3);
  const both = [bare(2, "Harlow Machine", "Bracket", 300), bare(3, "Harlow Machine", "Bracket", 900, "BR")];
  assert.equal(q(both, "Bracket").price, 3);
  assert.match(q(both, "Bracket").why, /The one with no code\. For another of that name, write its code: BR/);
  assert.equal(q(both, "BR").price, 9);
});

test("an item this customer never bought is shown as it will print before it is kept, and the owner's own price moves with a second look", () => {
  const with2 = { ...inputs, rows: [L(2, "Harlow Machine", "2026-09-01", "Hex bolt", "HB-8", 4, 250), L(3, "Dunn Tools", "2026-11-01", "Bracket, Dunn spec", "BR", 4, 710), { ...L(4, "Harlow Machine", "2026-11-02", "Credit for bad bolts", "HB-8", -1, 250) }] };
  const first = quoteAnswer(with2, ask([{ item: "BR", qty: "1", price: "9" }], { do: "keep" }));
  assert.equal(first.setup, undefined);
  assert.match(first.html, /Prints as &quot;Bracket, Dunn spec&quot;, the name on other customers&#39; invoices/);
  assert.ok(quoteAnswer(with2, ask(again(first.html), { do: "keep" })).setup);
  assert.match(readQuote(ontologyOf(with2), ask([{ item: "HB-8", qty: "1" }])).lines[0].why, /Prints as "Hex bolt"/, "never a credit's wording");
  const [own] = again(quoteAnswer(with2, ask([{ item: "Cut to lenth", qty: "1", price: "85" }])).html);
  assert.ok(quoteAnswer(with2, ask([{ ...own, item: "Cut to length" }], { do: "keep" })).setup, "a spelling put right keeps its price");
  const moved = quoteAnswer(with2, ask([{ ...own, item: "Hex bolt" }], { do: "keep" }));
  assert.match(moved.html, /This price was set for something else.*value="85"/s);
  assert.ok(quoteAnswer(with2, ask(again(moved.html), { do: "keep" })).setup);
});

/** Keep pressed, then pressed again on what came back: { first, kept, paper }. */
const press = (given, lines) => {
  const first = quoteAnswer(given, ask(lines, { do: "keep" })), kept = first.setup ? first : quoteAnswer(given, ask(again(first.html), { do: "keep" }));
  const html = kept.setup ? businessScreen({ ...given, setup: kept.setup }, businessParams(kept.go)) : "";
  return { first, kept, paper: html.slice(html.indexOf("<article"), html.indexOf("</article>")) };
};

test("a price under a cent is quoted as the file wrote it, on any size of line", () => {
  for (const [qty, unit, amount] of [[1, "0.125", "0.13"], [1, "0.0425", "0.04"], [2, "0.0425", "0.09"], [100, "0.0425", "4.25"], [4, "2.50", "10.00"]]) {
    const { rows: read2 } = importInvoices(`Customer,Invoice No,Invoice Date,Product,Product Code,Qty,Unit Price,Amount\nHarlow Machine,A1,2026-09-01,Washer,W-1,${qty},${unit},${amount}\nDunn Tools,A2,2026-09-02,Lock nut,LN-8,1,3.00,3.00\n`);
    const l = readQuote(ontologyOf({ rows: read2, bills: [], setup: {} }), ask([{ item: "Washer", qty: "10000" }])).lines[0];
    assert.equal(l.price, Number(unit));
    assert.doesNotMatch(l.why, /Worked out/);
  }
});

test("whatever is typed as a code is shown as it will print before it is kept: a supplier's wording, or another item's code", () => {
  const given = { ...inputs, rows: [L(2, "Harlow Machine", "2026-09-01", "Clamp", "C1", 1, 500), L(3, "Harlow Machine", "2026-09-01", "Pipe wrench", "CLAMP", 1, 5000)], bills: [{ ...bills[0], what: "WSHR Steel Co net $0.15" }], setup: {} };
  const washer = press(given, [{ item: "FW-8", qty: "100", price: "0.40" }]);
  assert.equal(washer.first.setup, undefined);
  assert.match(washer.first.html, /Prints as &quot;WSHR Steel Co net \$0\.15&quot;, the name on your supplier&#39;s bill/);
  const clamp = press(given, [{ item: "Clamp", qty: "1", price: "5" }]);
  assert.equal(clamp.first.setup, undefined);
  assert.match(clamp.first.html, /Read as a code\. Another of your items has this for its name: C1\. Prints as &quot;Pipe wrench&quot;|Prints as &quot;Pipe wrench&quot;.*Read as a code/s);
  assert.match(clamp.paper, /Pipe wrench/);
});

test("sold with no code and billed with one is one item: its cost is known, and no code is asked for", () => {
  const l = readQuote(ontologyOf({ rows: [{ line: 2, who: "Harlow Machine", invoice: "A1", when: "2026-09-01", what: "Flat washer", qty: 1, unitCents: 10, cents: 10 }], bills, setup: {} }), ask([{ item: "Flat washer", qty: "1" }])).lines[0];
  assert.match(l.why, /Below your last cost, \$0\.15/);
  assert.doesNotMatch(l.why, /no code/);
});

test("an agreed price for a name a coded and an uncoded item share is said beside the coded one, and a long one can be kept", () => {
  const rows2 = [L(2, "Harlow Machine", "2026-09-01", "Bracket", "BR", 1, 900), { line: 3, who: "Dunn Tools", invoice: "A3", when: "2026-09-01", what: "Bracket", qty: 1, unitCents: 700, cents: 700 }];
  const set = actAnswer({ rows: rows2, bills: [], setup: {} }, { name: "set_agreed_price", kind: "customer", key: "harlow machine", args: { item: "Bracket", unit_price_usd: 0.33333333, from: "2026-09-02" } }, { day: "2026-12-21" });
  const given = { rows: rows2, bills: [], setup: set.setup };
  assert.match(readQuote(ontologyOf(given), ask([{ item: "BR", qty: "1" }])).lines[0].why, /A price is agreed for "Bracket", and more than one of your items has that name, so it was not used here/);
  assert.equal(press(given, [{ item: "Bracket", qty: "3" }]).kept.setup.entered.quote_line[0].unit_price_usd, 0.333333);
});

test("an agreement made while the form was open is seen before the old price is kept, and an old line never lands on a new quote", () => {
  const [bolt] = again(quoteAnswer({ ...inputs, setup: {} }, ask([{ item: "Hex bolt", qty: "1" }])).html);
  assert.equal(bolt.price, "2.50");
  const late = quoteAnswer(inputs, ask([bolt], { do: "keep" }));
  assert.equal(late.setup, undefined);
  assert.equal(again(late.html)[0].price, "2.35");
  const stray = { ...inputs, setup: { entered: { quote_line: [{ id: "L-1", quote: "Q-2", account: "Harlow Machine", what: "Old", qty: 1, unit_price_usd: 99, amount_usd: 99 }] } } };
  const two = quoteAnswer({ ...inputs, setup: { entered: { quote: [{ quote: "Q-1", account: "Harlow Machine" }], quote_line: [1, 2, 3].map((n) => ({ id: `L-${n}`, quote: "Q-1", qty: 1 })) } } }, ask([{ item: "Cut", qty: "1", price: "5" }], { do: "keep" }));
  assert.match(two.go, /key=Q-2&/, "the next number, however many lines came before");
  assert.doesNotMatch(press(stray, [{ item: "Hex bolt", qty: "1" }]).paper, /Old|99/);
});

test("a count and a price with their unit written after them are read; an item half named is asked about, never filled in", () => {
  const q = read([{ item: "FW-8", qty: "12 boxes", price: "$44.5 ea" }]);
  assert.deepEqual([q.lines[0].qty, q.lines[0].price], [12, 44.5]);
  for (const qty of ["2k", "a dozen", "2 x 4"]) assert.match(read([{ item: "FW-8", qty, price: "5" }]).say, /needs how many/, qty);
  const near = read([{ item: "washer", qty: "2" }]);
  assert.match(near.lines[0].why, /Not one of your items, so it prints as you wrote it\. Did you mean Flat washer \(FW-8\)\?/);
  assert.equal(near.lines[0].price, null);
});

// ── a price shown under Worth a look is not filled ──
const PAID = ["2026-05-01", "2026-06-01", "2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01"];
const drum = (n, who, when, unit, qty = 1) => L(n, who, when, "Alkyd enamel, 55 gal", "ALK-55", qty, unit);
const slipped = (last, extra = []) => ({ rows: [...PAID.map((d, i) => drum(i + 2, "Pell Tank", d, 164570)), ...extra, ...last], bills: [], files: { invoices: "sales.csv" }, setup: {} });
const priced = (given, customer = "pell tank", opts) => readQuote(ontologyOf(given), ask([{ item: "ALK-55", qty: "2" }], { customer }), opts).lines[0];

test("a slipped decimal is passed over for the last price before it, and the line says which and why", () => {
  const given = slipped([drum(20, "Pell Tank", "2026-11-02", 16457)], [drum(21, "Reed Co", "2026-03-01", 100)]), l = priced(given);
  assert.equal(l.price, 1645.7);
  assert.match(l.why, /Filled from what they paid on October 1, 2026\. Their line of November 2, 2026 says \$164\.57 each, where they paid \$1,645\.70 the last 6 times\. That reads like a slipped decimal, so it was not used\./);
  assert.doesNotMatch(l.why, /last paid/, "what they last paid is the price that was passed over");
  assert.doesNotMatch(l.why, /[\u2013\u2014]|\brecords?\b/i);
  // two slips on one day: the latest is said, the other counted
  assert.match(priced(slipped([drum(20, "Pell Tank", "2026-11-02", 16457), drum(22, "Pell Tank", "2026-11-03", 16457)])).why, /Their line of November 3, 2026[^]*One more line before it was passed over too\./);
  // the last price to anyone, said to a customer who never bought it, is not the slip either
  assert.match(priced({ ...given, rows: [...given.rows, L(30, "New Shop", "2026-10-02", "Hex bolt", "HB-8", 1, 240)] }, "new shop").why, /Your last price to anyone was \$1,645\.70/);
});

test("a slip with no price before it leaves the box to the owner, and one the owner said is right is filled", () => {
  const others = PAID.map((d, i) => drum(i + 40, "Reed Co", d, 164570)), l = priced(slipped([], [...others, drum(50, "New Shop", "2026-10-20", 16457)]), "new shop");
  assert.equal(l.price, null);
  assert.match(l.why, /others paid \$1,645\.70 the last 12 times\. That reads like a slipped decimal, so it was not used\. Set a price\./);
  const given = slipped([drum(20, "Pell Tank", "2026-11-02", 16457)]), ont = ontologyOf(given), [r] = oddOf(ont);
  const { setup } = rightAnswer(ont, {}, `odd|${JSON.stringify([oddId(ont, r), "", ""])}`);
  assert.equal(priced(given, "pell tank", { right: setup.right }).price, 164.57);
});

test("a box counted for pieces, and a line that doesn't add up, are not prices to fill; a quantity's extra zero is", () => {
  const many = PAID.map((d, i) => drum(i + 2, "Pell Tank", d, 4200, 100 + i)), given = (last) => ({ ...slipped([]), rows: [...many, last] });
  const box = priced(given(drum(20, "Pell Tank", "2026-11-02", 42000, 10)));
  assert.deepEqual([box.price, /may be counted another way/.test(box.why)], [42, true]);
  const sum = priced(given({ ...drum(20, "Pell Tank", "2026-11-02", 4200, 100), cents: 430000 }));
  assert.equal(sum.price, 42);
  assert.match(sum.why, /doesn't add up: 100 at \$42\.00 comes to \$4,200\.00, and it says \$4,300\.00\. So its price was not used\./);
  const zero = priced(given(drum(20, "Pell Tank", "2026-11-02", 4300, 1020)));
  assert.deepEqual([zero.price, /last paid, on November 2/.test(zero.why)], [43, true]);
});

test("a slipped decimal is no truer for being old; a new price they went on paying is their price", () => {
  const later = L(60, "Reed Co", "2027-02-20", "Thinner", "TH-1", 1, 100), old = slipped([drum(20, "Pell Tank", "2026-11-02", 16457)], [later]);
  assert.deepEqual(oddOf(ontologyOf(old)), [], "Worth a look keeps to 4 weeks");
  assert.equal(priced(old).price, 1645.7);
  assert.match(priced(old).why, /slipped decimal, so it was not used/);
  const went = (cents, days) => priced(slipped(days.map((d, i) => drum(20 + i, "Pell Tank", d, cents)), [later])).price;
  assert.equal(went(230000, ["2026-11-02", "2026-12-02"]), 2300);
  assert.equal(went(16457, ["2026-11-02", "2026-11-03"]), 1645.7, "typed wrong twice");
  assert.equal(went(16457, ["2026-11-02", "2026-12-02", "2027-01-02"]), 164.57, "paid three times over, it is the price");
});
