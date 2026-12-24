// What an order is (lib/orders.js): a return or a credit is never one, and every sum still takes it off. Held on an invented
// company whose customers send a lot back (lib/returns_company.mjs), whose lines say themselves what each one is: every count and
// every day beside the raw lines, and every list beside the same company with nothing ever sent back. With and without product
// codes, and with and without invoice numbers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask } from "./ask.js";
import { mapOf as bookedMap } from "./book.js";
import { attack } from "./attack.js";
import { firstRun } from "./firstrun.js";
import { everyGap } from "./map_gaps.js";
import { tablesOf } from "./model.js";
import { nearestTo } from "./nearest.js";
import { ontologyOf } from "./ontology.js";
import { mapOf as setupMap } from "./onboarding.js";
import { isBought, isCharge, offSaid, papersOf } from "./orders.js";
import { ownResult } from "./own.js";
import { saleRows } from "./qbo.js";
import { returnsCompany } from "./returns_company.mjs";
import { productSales } from "./stock.js";
import { thingTop } from "./thing_top.js";
import { treeFrom } from "./tree_data.js";

const cents = (xs, f = (r) => r.cents) => xs.reduce((t, x) => t + f(x), 0), usd = (c) => Math.round(c) / 100;
const max = (xs) => xs.reduce((m, x) => (x > m ? x : m), ""), min = (xs) => xs.reduce((m, x) => (!m || x < m ? x : m), "");
const plain = (html) => String(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

for (const codes of [true, false]) for (const numbers of [true, false]) {
  const tag = `${codes ? "codes" : "no codes"}, ${numbers ? "invoice numbers" : "no invoice numbers"}`;
  const c = returnsCompany({ codes, numbers }), { raw, rows, asOf } = c, inputs = { rows, bills: null, pos: null, setup: {} }, ont = ontologyOf(inputs);
  const bought = raw.filter((r) => r.is === "bought"), back = raw.filter((r) => r.is === "back"), many = (rs) => new Set(rs.map((r) => r.order)).size, age = (r) => (Date.parse(asOf) - Date.parse(r.when)) / 864e5;
  const by = Map.groupBy(raw, (r) => r.who), ordersOf = (who) => by.get(who).filter((r) => r.is === "bought");
  /** The same company with nothing ever sent back: the lines that are bought, or beside what was. */
  const never = { ...inputs, rows: rows.filter((_, i) => raw[i].is !== "back") };

  test(`${tag}: the company is one where a return would be seen counted as an order`, () => {
    assert.ok(back.length > bought.length / 10, `${back.length} lines back beside ${bought.length} bought`);
    const hidden = [...by.values()].filter((rs) => max(rs.map((r) => r.when)) > max(rs.filter((r) => r.is === "bought").map((r) => r.when)));
    assert.ok(hidden.length >= 4, `${hidden.length} customers whose last paper is a credit`);
  });

  test(`${tag}: each customer's orders and days are what they bought, and what they spent is less what came back`, () => {
    assert.equal(ont.things("customer").length, by.size);
    for (const x of ont.things("customer")) {
      const mine = by.get(x.account), os = ordersOf(x.account), days = os.map((r) => r.when);
      assert.deepEqual([x.orders, x.first_order, x.last_order], [many(os), min(days) || null, max(days) || null], x.account);
      assert.equal(x.days_since_order, os.length ? Math.min(...os.map(age)) : null, x.account);
      assert.equal(x.spend_usd, usd(cents(mine)), `${x.account}: every line, what came back too`);
      assert.equal(ont.linked(x, "places").length, many(os));
      assert.equal(ont.linked(x, "gave_back").length, mine.filter((r) => r.is === "back").length);
    }
    assert.equal(ont.things("order").length, many(bought));
    assert.equal(ont.things("order_line").length, bought.length);
    assert.equal(ont.things("return").length, back.length);
    for (const r of ont.things("return")) assert.ok(r.amount_usd > 0 && ont.linked(r, "return_item").length === 1, `${r._key} is of an item`);
    const all = [...ont.things("order"), ...ont.back("order")];
    assert.equal(usd(all.reduce((t, o) => t + Math.round(o.total_usd * 100), 0)), usd(cents(raw)), "every dollar is on one paper");
  });

  test(`${tag}: each item's buyers and days are what was bought, and what it sold is less what came back`, () => {
    for (const x of ont.things("item").filter((i) => !isCharge(i.item))) {
      const mine = raw.filter((r) => r.item === x.item), sold = mine.filter((r) => r.is === "bought");
      assert.deepEqual([x.accounts, x.last_sold, x.lines], [new Set(sold.map((r) => r.who)).size, max(sold.map((r) => r.when)), sold.length], x.item);
      assert.deepEqual([x.sales_usd, x.units], [usd(cents(mine)), mine.reduce((t, r) => t + (r.qty ?? 0), 0)], x.item);
    }
    // a price paid is read where something was bought, never where it was sent back
    for (const p of ont.things("price")) { const mine = bought.filter((r) => r.who === p.account && r.item === p.item).map((r) => r.when); assert.ok(mine.includes(p.to) && mine.includes(p.from), `${p.account}, ${p.item}`); }
  });

  test(`${tag}: every list says the same of orders as if nothing had ever come back`, () => {
    const ones = ["customers who ordered once", "customers with no orders in 45 days", "who is late on their usual order", "who stopped buying hand soap", "who buys hand soap", "who buys hand soap but not trash liners", "new customers in the last 90 days", "who has gone quiet",
      "items nobody buys anymore", "who ordered in the last 30 days", "customers who used to buy a lot and stopped"];
    // only money moves with a return: with it left out, the row is the same; and what a row says came off is its money
    const bare = (s) => s.replace(/,? ?after \$[\d,]+ (?:returned|credited)/g, "").replace(/-?\$[\d,.]*\d/g, "$").replace(/[\d,]+ units/g, "units").replace(/[+-]?\d+%/g, "%");
    let seen = 0;
    for (const words of ones) for (const x of nearestTo({ id: "g", words }, { inputs, asOf })) {
      // what a list of dollars holds, and in what order, does move with what came back
      if (/^(?:Biggest|Top|Spending|Sales|Buying|Item sales|Going faster|Going slower|Running)/.test(x.name)) continue;
      const a = ownResult(x.own, inputs, asOf, { max: 9999 }), b = ownResult(x.own, never, asOf, { max: 9999 });
      const say = (r) => r.rows.map((y) => `${y.who}: ${bare(y.says)}`).sort();
      assert.deepEqual(say(a), say(b), `${words}: ${x.name}`);
      seen += a.rows.length;
    }
    assert.ok(seen > 60, `${seen} rows compared`);
  });

  test(`${tag}: the ones a return hid or counted twice`, () => {
    const list = (words, name) => { const x = nearestTo({ id: "g", words }, { inputs, asOf }).find((l) => name.test(l.name)); assert.ok(x, words); return ownResult(x.own, inputs, asOf, { max: 9999 }).rows; };
    // last bought 100 days ago, sent something back 5 days ago
    for (const [words, name] of [["customers with no orders in 45 days", /^No order/], ["who is late on their usual order", /^Late on/], ["who stopped buying hand soap", /watch$/]]) assert.ok(list(words, name).some((r) => r.who === "Return Street Diner" && /100 days|80 days/.test(r.says)), words);
    assert.ok(everyGap({ inputs, ont }).list.some((g) => g.kind === "quiet" && g.on.title === "Return Street Diner"), "Today knows of it");
    assert.deepEqual(list("customers who ordered once", /^Ordered once/).map((r) => r.who).sort(), ["Closing Day Co", "Once Back Bakery"]);
    assert.match(list("customers who ordered once", /^Ordered once/).find((r) => r.who === "Once Back Bakery").says, /Spend: \$52, after \$52 returned/);
    assert.match(list("customers with no orders in 45 days", /^No order/).find((r) => r.who === "Return Street Diner").says, /with you in the last year, after \$[\d,]+ returned\.$/, "the year's money says what came off it");
    // "once" is how they ask, not the customer called Once Back Bakery; written as a name, it is
    const left = (words) => nearestTo({ id: "g", words }, { inputs, asOf }).find((x) => /^Ordered once/.test(x.name))?.left ?? [];
    assert.deepEqual([left("customers who ordered just once"), left("Customers who ordered once")], [[], []]);
    assert.ok(!list("who has bought in the last 40 days", /./).some((r) => r.who === "Credit Only Cafe"), "a credit is nothing bought");
    // no row anywhere says a last order below zero
    for (const words of ["customers with no orders in 10 days", "who ordered in the last 30 days"]) for (const x of nearestTo({ id: "g", words }, { inputs, asOf })) for (const r of ownResult(x.own, inputs, asOf, { max: 9999 }).rows) assert.doesNotMatch(r.says, /-\$|\$-/, `${x.name}: ${r.who}`);
  });

  test(`${tag}: search, a customer's page and an item's page count and date as the lines do`, () => {
    const say = (words) => { const a = ask(words, { inputs, ont, today: asOf, seat: { full: true } }); return { said: (a.say ?? []).map((p) => (typeof p === "string" ? p : p.t)).join(""), ...a }; };
    for (const who of ["Return Street Diner", "Pellam Inn", "Kelby Dental"]) {
      const os = ordersOf(who).filter((r) => age(r) < 365), a = say(`how many orders from ${who}`);
      assert.match(a.said, new RegExp(`placed ${many(os)} orders`), who);
      assert.equal(a.figures.find((f) => f.label === "Invoiced").value, usd(cents(by.get(who).filter((r) => age(r) < 365))), who);
      const last = max(ordersOf(who).map((r) => r.when)), [y, m, d] = last.split("-").map(Number), said = `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${d}, ${y}`;
      assert.ok(say(`when did ${who} last order`).said.includes(said), `${who}: ${said}`);
      const page = plain(JSON.stringify(thingTop(ont, ont, "customer", ont.same("customer", who), {})));
      assert.ok(page.includes(`Last ordered ${said}`), `${who}: ${page.slice(0, 200)}`);
      assert.ok(page.includes(`${many(os)} orders, usually`), `${who}: ${page.slice(0, 300)}`);
    }
    assert.match(say("how many orders in the last 30 days").said, new RegExp(`had ${many(bought.filter((r) => age(r) < 30))} orders`));
    assert.match(plain(JSON.stringify(thingTop(ont, ont, "customer", "credit only cafe", {}))), /Last ordered Never 1 credit and no order in your files/);
    if (numbers) assert.match(say("CM700").said, /^Credit CM700 went to /);
  });

  test(`${tag}: the setup page, the demo's map, the rules and the tree read the same orders`, () => {
    const kinds = Object.fromEntries(setupMap(inputs).kinds.map((k) => [k.kind, k.count])), booked = bookedMap(rows);
    assert.deepEqual([kinds.order, kinds.order_line, kinds.return], [many(bought), bought.length, back.length]);
    assert.deepEqual([booked.order, booked.order_line], [many(bought), bought.length]);
    const finds = (r) => r.finds.map((f) => `${f.kind}: ${f.who}`).sort();
    const quiet = (i) => firstRun(i.rows, { asOf }).finds.filter((f) => ["slipping", "lapsed"].includes(f.kind) && f.rule !== "SLIPPING_LESS").map((f) => `${f.kind}: ${f.who}: ${f.detail.replace(/, about \$[\d,]+ each time| Its last three .*/g, "")}`).sort();
    assert.deepEqual(quiet(inputs), quiet(never));
    assert.ok(quiet(inputs).some((f) => f.includes("Return Street Diner")));
    assert.ok(finds(attack({ rows, asOf })).some((f) => f.endsWith("Return Street Diner")));
    const at = treeFrom({ rows, asOf }).accounts, was = treeFrom({ rows: never.rows, asOf }).accounts;
    assert.deepEqual(at.map((a) => [a.name, a.first, a.last, a.gap, a.orders.length]).sort(), was.map((a) => [a.name, a.first, a.last, a.gap, a.orders.length]).sort());
    const mine = by.get("Pellam Inn").filter((r) => age(r) < 365);
    assert.equal(at.find((a) => a.name === "Pellam Inn").yearCents, cents(mine), "and the year's money is less what came back");
  });
}

/** Lines as a file gives them, for one customer. */
const L = (when, invoice, what, qty, amount, more = {}) => ({ when, invoice, what, qty, unitCents: qty ? Math.abs(Math.round((amount * 100) / qty)) : null, cents: Math.round(amount * 100), ...more });
const read = (...xs) => { const rows = xs.map((r, i) => ({ line: i + 2, who: "Ann's Diner", whoNo: null, ...r, ...(r.invoice ? {} : { invoice: undefined }) })), p = papersOf(rows); return { rows, orders: p.orders.get("Ann's Diner") ?? [], credits: p.credits.get("Ann's Diner") ?? [], is: rows.map(p.kindOf) }; };

test("the hard ones: what is an order, on what day, and what it comes to", () => {
  let r = read(L("2026-03-02", "10", "Flour", 4, 100), L("2026-03-02", "10", "Yeast", -1, -20));
  assert.deepEqual([r.orders.length, r.credits.length, r.orders[0].cents, r.orders[0].returned, r.is], [1, 0, 8000, 2000, ["bought", "back"]], "bought and returned on one invoice: one order, at what it comes to");

  r = read(L("2026-03-02", "10", "Flour", 1, 25), L("2026-03-02", "10", "Yeast", -2, -40));
  assert.deepEqual([r.orders.length, r.orders[0].cents], [1, -1500], "an invoice that comes to less than nothing is still an order when something was bought on it");

  r = read(L("2026-03-02", "10", "Flour", 1, 25), L("2026-04-20", "10", "Flour", -1, -25));
  assert.deepEqual([r.orders.length, r.orders[0].when], [1, "2026-03-02"], "a credit written on the invoice's own number later does not move its day");

  r = read(L("2026-03-02", "10", "Flour", 4, 100), L("2026-03-03", "CM10", "Flour", -4, -100), L("2026-03-03", "11", "Flour", 4, 90));
  assert.deepEqual([r.orders.map((o) => o.number), r.credits.map((o) => o.number)], [["10", "11"], ["CM10"]], "billed again: two invoices are two orders, the credit between them is none");

  r = read(L("2026-03-02", null, "Flour", 4, 100), L("2026-03-02", null, "Yeast", -1, -20));
  assert.deepEqual([r.orders.length, r.orders[0].cents, r.credits.length, r.credits[0].cents], [1, 10000, 1, -2000], "a credit with no invoice number is tied to nothing, even on an order's day");

  r = read(L("2026-03-02", "10", "Flour", 4, 100), L("2026-03-02", "10", "Less: 10% trade discount", null, -10), L("2026-03-02", "10", "Freight", null, -5));
  assert.deepEqual([r.orders[0].cents, r.orders[0].returned, r.is], [8500, 0, ["bought", "beside", "beside"]], "a discount or freight below zero comes off its invoice, and nothing was returned");
  r = read(L("2026-03-02", "12", "Volume rebate", null, -50));
  assert.deepEqual([r.orders.length, r.credits.length, r.credits[0].goods], [0, 1, false], "alone, it is a credit, and no goods came back");

  r = read(L("2026-03-02", "CM12", "Flour", -2, -50), L("2026-03-02", "CM12", "Restocking fee", 1, 8));
  assert.deepEqual([r.orders.length, r.credits.length, r.credits[0].cents], [0, 1, -4200], "a restocking fee on a credit is part of the credit");
  assert.equal(read(L("2026-03-02", "13", "Freight", 1, 18)).orders.length, 1, "freight billed alone is something bought");
  assert.equal(read(L("2026-03-02", "14", "Finance charge", 1, 18)).orders.length, 0, "a finance charge is not");

  r = read(L("2026-03-02", "15", "Flour", 0, 0), L("2026-03-05", "16", "Sample", 1, 0), L("2026-03-09", "17", "Flour", 0, 40));
  assert.deepEqual([r.orders.map((o) => o.number), r.credits.length], [["17"], 0], "a quantity of 0 or a free sample is nothing bought and nothing returned; a line with money on it is");
  assert.ok(!isBought({ cents: 0, qty: 3 }) && isBought({ cents: 500 }) && !isBought({ cents: 500, qty: -1 }));
  assert.deepEqual([offSaid(5200), offSaid(5200, false), offSaid(20)], ["after $52 returned", "after $52 credited", ""]);
});

test("what is on the shelf still counts what came back, and an item sent back is not one sold that day", () => {
  const rows = [L("2026-10-01", "1", "Flour", 10, 100), L("2026-11-01", "2", "Flour", 10, 100), L("2026-11-20", "CM1", "Flour", -4, -40), L("2026-11-25", "3", "Yeast", 1, 5)].map((r, i) => ({ line: i + 2, who: "Ann's Diner", ...r }));
  const got = productSales(rows, { asOf: "2026-11-25" }).find((x) => x.what === "Flour");
  assert.deepEqual([got.lastSold, got.lines.length], ["2026-11-01", 3]);
});

test("QuickBooks: a credit memo and a refund come in as returns, and never as orders", () => {
  const items = new Map([["1", { Id: "1", Name: "Bolt", Sku: "B1" }]]), ref = (value, name) => ({ value: String(value), name });
  const line = (n, qty, each) => ({ Id: String(n), Amount: qty * each, DetailType: "SalesItemLineDetail", SalesItemLineDetail: { ItemRef: ref(1, "Bolt"), Qty: qty, UnitPrice: each } });
  const paper = (entity, id, day, lines) => saleRows(entity, { Id: String(id), DocNumber: String(id), TxnDate: day, CustomerRef: ref(5, "Acme Fabrication"), Line: lines }, items, {});
  const off = { Id: "9", Amount: 1, DetailType: "DiscountLineDetail", DiscountLineDetail: {} };
  const rows = [...paper("Invoice", 1001, "2026-08-01", [line(1, 10, 4)]), ...paper("Invoice", 1002, "2026-08-20", [line(1, 5, 4), off]), ...paper("CreditMemo", 1003, "2026-11-10", [line(1, 2, 4), off]), ...paper("RefundReceipt", 1004, "2026-11-12", [line(1, 1, 4)])].map((r, i) => ({ ...r, line: i + 2 }));
  assert.deepEqual(rows.map((r) => r.cents), [4000, 2000, -100, -800, 100, -400], "as they come: a credit's own discount is above zero");
  const p = papersOf(rows), t = tablesOf({ rows }, "2026-11-30"), [acme] = t.rows("accounts");
  assert.deepEqual([p.orders.get("Acme Fabrication").map((o) => o.number), p.credits.get("Acme Fabrication").map((o) => o.number)], [["1001", "1002"], ["1003", "1004"]]);
  assert.deepEqual([acme.orders, acme.last_order, acme.spend_usd], [2, "2026-08-20", 48]);
  assert.equal(p.orders.get("Acme Fabrication")[1].returned, 0, "a discount on an invoice is no return");
});
