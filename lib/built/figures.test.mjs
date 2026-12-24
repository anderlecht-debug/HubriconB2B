// Money written into a piece's own files, and which units are money (lib/built/figures.js, manifest.js). Invented figures.
import test from "node:test";
import assert from "node:assert/strict";
import { figuresIn } from "./figures.js";
import { askedFor, unitIs } from "./manifest.js";

const BOOKS = { kinds: { supplier_bill: { name: "Bill", plural: "Bills" }, item: { name: "Item", plural: "Items" }, truck: { name: "Truck", plural: "Trucks", own: true, fields: { truck: { type: "text", means: "which" }, holds: { type: "number", unit: "pallets", means: "how many fit" } }, keyProp: "truck", titleProp: "truck" } }, propertiesOf: (k) => (k === "supplier_bill" ? { unit_cost_usd: { type: "number", unit: "$" }, qty: { type: "number", unit: "units" } } : k === "item" ? { item: { type: "text" }, last_cost_usd: { type: "number", unit: "$" }, last_price_usd: { type: "number", unit: "$" }, qty: { type: "number", unit: "units" } } : BOOKS.kinds.truck.fields),
  things: (k) => (k === "supplier_bill" ? [{ _title: "B-1", unit_cost_usd: 33.33, qty: 77.25 }] : k === "item" ? [{ _title: "Absorbent pads", last_cost_usd: 49.01, last_price_usd: 80, qty: 77.25 }, { _title: "Copper pipe", last_cost_usd: 45, last_price_usd: 61.5 }] : [{ _title: "Blue", holds: 12.75 }]) };
const found = (files, manifest = {}) => figuresIn({ "manifest.json": "{}", ...files }, { name: "x", does: "x", adds: [], not: [], today: [], ...manifest }, BOOKS);
const app = (code) => found({ "app.js": code });

test("a money figure is found with its file, its line and the words round it, whatever way it is written", () => {
  for (const [code, words] of [["a = 1;\nconst t = 'It is $12 a day';", "$12"], ["const wage = 31;", "31"], ["const UNIT_COST = { pads: 12 };", "12"], ["say('31 pesos')", "31 pesos"], ["say('£4.50')", "£4.50"], ["say('90¢')", "90¢"], ["say('₹400')", "₹400"], ["const priceOf = { a: '1,250' };", "1,250"], ["say('USD 40')", "USD 40"]]) { const f = app(code); assert.equal(f.length, 1, code); assert.equal(f[0].file, "app.js"); assert.ok(f[0].words.includes(words), f[0].words); }
  assert.equal(app("a = 1;\nconst t = 'It is $12 a day';")[0].line, 2); assert.deepEqual(found({ "style.css": "p { color: red }\np::after { content: '$9.75 each' }" }).map((f) => [f.file, f.line]), [["style.css", 2]]);
  assert.deepEqual(found({}, { does: "Pads are $49.01 a bale.", adds: [{ id: "a", name: "A", plural: "As", means: "one", properties: { a: { type: "text", means: "costs 45 to make", choices: ["$61.50", "None"] } } }] }).map((f) => [f.file, f.same.join()]), [["manifest.json", "last cost"], ["manifest.json", "last cost"], ["manifest.json", "last price"]]);
});
test("a figure that is a cost or a price in the books is found with nothing beside it that says money: with cents, beside the thing's name, or counted in cents", () => {
  for (const code of ["const rows = [['x', 49.01]];", "const rows = [['x', '49.01']];", "const rows = [['Copper pipe', 45]];", "const cost = 4901;", "const rows = { 'Absorbent pads': 4901 };"]) { const f = app(code); assert.equal(f.length, 1, code); assert.ok(f[0].of.includes("costs:item.last_cost_usd"), code); }
  assert.deepEqual(app("const x = [61.50];")[0].of, ["prices:item.last_price_usd"]);
});
test("numbers that are only numbers are let be", () => {
  assert.deepEqual(app("const x = [33.33];")[0].of, ["costs:supplier_bill.unit_cost_usd"]); assert.deepEqual(app("const x = [77.25];"), [], "how many there are on a bill is no cost");
  for (const code of ["for (let i = 0; i < 45; i += 1) {}", "const pad = 80;", "el.style.margin = '12px';", "const w = 'margin:0 auto;padding:12px'", "kit.money(r.last_cost_usd, 2)", "t.replace(/(a)(b)/, '$2$1')", "const a = `${x} of 45`;", "const x = 77.25; const y = 12.75;", "const opacity = 0.85, line = 1.5;", "// step 45 of the plan", "const h = '61.50px';", "rows.map((r) => r.price > 0)"]) assert.deepEqual(app(code), [], code);
  assert.deepEqual(found({ "style.css": "p { margin: 49.01px; line-height: 1.45; width: 45% }" }), []);
});
test("a cost counted in cents, or rounded beside the thing or a unit, is asked about and closes nothing by itself", () => {
  for (const [code, like] of [["const x = 4901;", "the last cost, in cents"], ["const PAD_CENTS = 4901;", "the last cost, in cents"], ["const pads = 4901 / 100;", "the last cost, in cents"], ["say('Pads run us about 49 a bale')", "about the last cost"], ["say('33 each')", "about the unit cost"], ["say('Absorbent pads: 49')", "about the last cost"]]) { const f = app(code); assert.equal(f.length, 1, code); assert.deepEqual([f[0].same, f[0].of, f[0].like], [[], [], like], code); }
  for (const code of ["const LIMIT = 4900;", "const x = 49;", "say('49 a page')", "say('Job 49 of 80')"]) assert.deepEqual(app(code), [], code);
});
test("a share made into a percent and a number of minutes aren't money, and a round hundred beside a word that is as often a percent closes nothing", () => {
  const books = { ...BOOKS, things: (k) => (k === "item" ? [{ _title: "Clip", last_cost_usd: 100, last_price_usd: 1.25 }] : []) }, at = (code) => figuresIn({ "app.js": code }, { name: "x", does: "x", adds: [] }, books);
  for (const code of ["const rate = (r) => r.checked ? r.bad / r.checked * 100 : 0;", "const rate = 100 * r.bad / r.checked;", "const rate = pct / 100;", "const chargeCycle = 45; // minutes a battery takes to charge", "say('Pay after 45 minutes')"]) assert.deepEqual(at(code), [], code);
  for (const code of ["const p = 'Pay stub form 100';", "const x = rate(r).toFixed(1) + '%, aim for 100';", "say('Takes 1.25 hours')"]) assert.deepEqual(at(code).map((f) => f.of), [[]], code);
  for (const code of ["const cost = 100;", "say('$100 a clip')", "const wage = { pay: 100.00, hours: 8 };", "const x = [1.25];"]) assert.ok(at(code)[0].of.length, code);
  assert.ok(app("const wage = { amount: 31, hours: 8 };").length, "a wage beside its hours is a wage");
});
test("which units are money, which aren't, and which only the owner can say", () => {
  const is = (unit, means = "how many of them", id = "x") => unitIs(id, { type: "number", unit, means });
  for (const u of ["$", "¢", "₹", "MXN", "mxn a day", "pesos", "$/hr", "USD each", "bucks", "US Dollars", "£", "GBP", "euros", "cents", "rupees", "pounds sterling", "kr", "C$"]) assert.equal(is(u), "money", u);
  for (const u of ["hours", "pieces", "pallets", "lb", "lbs", "pounds", "kg", "boxes", "sq ft", "miles", "%", "pieces per hour", "ft of pipe", "°F", "hives", "days", "gallons", "2x4 boards", "cubes", "place", "models", "trailers", "tons", "boards", "kits", "turns of the drum", "%"]) assert.equal(is(u), "no", u);
  assert.equal(is("%", "moisture in the load"), "no");
  for (const [u, means, id] of [["per hour", "what each person is paid"], ["k", "what each person is paid"], ["%", "our margin on it"], ["%", "what we add", "markup"], ["pieces", "what each person is paid"], ["units", "the cost of one"], ["credits", "what goes on the slip"], ["each", "what we charge"], ["value", "what is in the rack"], ["cubes", "the price of a load"]]) assert.equal(is(u, means, id ?? "x"), "unsure", u);
});
test("a size turned into another, how many a read brings, how many of something and a hint for another box are no money, on a line that speaks of it too", () => {
  for (const code of ["const price = area(w * h / 144) * r.rate;", "const feet = (r.length_in) / 12, cost = feet * r.rate;", "const rows = await hub.read({ kind: 'price_list', limit: 500 });", "// price breaks: ask again past 24 bundles", "say('One price covers 12 sq ft')", "say('The rate is for a box of 48')", "fields: [{ name: 'price', label: 'Price' }, { name: 'pieces', label: 'Pieces', hint: '12' }]"]) assert.deepEqual(app(code), [], code);
});
test("what is money stays money beside all of that", () => {
  for (const code of ["say('12 sq ft at $31')", "say('$144')", "const cost = 144;", "const customer = { limit: 500, price: 35 };", "// we pay 31 an hour", "const cost = 12 * n;", "fields: [{ name: 'price', label: 'Price', hint: 'usually 31' }]", "say('48 dollars')", "const price = { oak: 38, elm: 27 };", "say('Price: 38')"]) assert.ok(app(code).length, code);
  // a count that is a cost in their books is still asked about
  assert.equal(app("say('Cost for 45 boards')")[0].like, "the last cost"); assert.equal(app("say('49.01 units')")[0].like, "the last cost");
});
test("a number that is asked about because of a word says which word", () => {
  assert.equal(askedFor("floor", { unit: "sq ft", means: "the floor one price covers" }), "price"); assert.equal(askedFor("unit_costs", { unit: "in", means: "how wide" }), "costs"); assert.equal(askedFor("x", { unit: "k", means: "what is in it" }), null); assert.equal(askedFor("fee_share", { unit: "%", means: "the share of it" }), "fee");
});
