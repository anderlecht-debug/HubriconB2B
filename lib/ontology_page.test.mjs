// lib/ontology_page.js: the map of a business and one kind's page, on Henderson's made-up files. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { ontologyOf, THINGS } from "./ontology.js";
import { lineOf, mapScreen, objectScreen, onCurve, placeWords, thingScreen } from "./ontology_page.js";

const H = { href: (p) => `#${new URLSearchParams(p)}` };
const { files } = build();
const o = ontologyOf({ rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, bills: importBills(files[`${PREFIX}supplier-bills.csv`]).rows });

test("the map: every kind down the side, each one with something in it drawn, each link in use a line with its word, and the rest said to be missing", () => {
  const html = mapScreen(o, { ...H, software: [{ name: "Late jobs", href: "#x", reads: ["order", "customer"] }], build: "#built" }), d = o.describe();
  for (const k of Object.keys(THINGS)) assert.ok(html.includes(`href="#thing=${k}"`), k);
  const live = d.links.filter((l) => l.pairs > 0);
  assert.equal((html.match(/class="om-edge"/g) ?? []).length, live.length, "every link in use, and no other");
  assert.equal((html.match(/class="om-word"[^>]*>[^<]+</g) ?? []).length, live.length, "each says its own word");
  assert.match(html, /<title>Customer places order: 1,750 pairs<\/title>/);
  assert.match(html, />places<\/text>/);
  const missing = /<ul class="om-gaps-l">[\s\S]*?<\/ul>/.exec(html)[0];
  assert.match(missing, /Waiting for a file/, "stock is waiting: no count was sent here");
  // a kind that only fills once somebody uses it is no gap: it is down the side with the rest, and not said to be missing
  const idle = d.kinds.filter((k) => !k.count && k.state === "ready");
  assert.ok(idle.length > 0); for (const k of idle) assert.doesNotMatch(missing, new RegExp(`thing=${k.kind}"`), k.kind);
  assert.doesNotMatch(missing, /thing=customer"/);
  assert.match(html, /href="#x" data-reads="order customer"/, "what is built says what it stands on");
  assert.match(mapScreen(o, { ...H, software: [] }), /Nothing yet\./);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b|ontology/i, "no dashes, no 'records', and plain words on the screen");
});

test("no box of the drawing covers another, and no word covers a box or another word", () => {
  const svg = /<svg class="om-graph"[\s\S]*<\/svg>/.exec(mapScreen(o, H))[0], num = (re) => [...svg.matchAll(re)].map((m) => m.slice(1));
  const boxes = num(/class="om-node-b" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g).map((b) => b.map(Number));
  const words = num(/<text x="([\d.]+)" y="([\d.]+)" class="om-word"[^>]*>([^<]*)</g).map(([x, y, w]) => { const wide = w.length * 5.9; return [x - wide / 2, y - 10, wide, 12]; });
  const over = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3], all = [...boxes, ...words];
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) assert.ok(!over(all[i], all[j]), `${all[i]} over ${all[j]}`);
});

test("no line runs through another's word where there is a spot clear of every line, on a drawing of thirteen kinds that are joined", () => {
  const at = Array.from({ length: 15 }, (_, i) => ({ x: 105 + (i % 5) * 262, y: 53 + Math.floor(i / 5) * 106 })), h = 66, row = 106, box = (p) => ({ ...p, w: 178, h: 74 });
  const joins = [[0, 1, "places"], [0, 6, "pays"], [1, 2, "has"], [2, 3, "is for"], [6, 3, "is for"], [3, 4, "is bought from"], [10, 0, "names"], [11, 0, "names"], [12, 0, "who has it"], [11, 3, "pump in it"], [12, 3, "names"], [13, 3, "names"], [13, 4, "vendor"], [14, 0, "names"]];
  const lines = joins.map(([a, b, word]) => ({ c: lineOf(at[a], at[b], at.filter((_, i) => i !== a && i !== b), { h, row }), word })); placeWords(lines, at.map(box));
  const under = lines.flatMap((x, i) => lines.flatMap((y, j) => (i !== j && Array.from({ length: 401 }, (_, k) => onCurve(y.c, k / 400)).some(([px, py]) => Math.abs(px - x.at[0]) < x.word.length * 2.95 && Math.abs(py - x.at[1]) < 7) ? [`${x.word} (${joins[i].slice(0, 2)}) by ${joins[j].slice(0, 2)}`] : [])));
  assert.deepEqual(under, []);
  for (const x of lines) for (const p of at) assert.ok(!(Math.abs(x.at[0] - p.x) < 85 + x.word.length * 2.95 && Math.abs(x.at[1] - p.y) < 33 + 6), `${x.word} on a box`);
});

test("a line runs into the box it is for and behind no other, however full the drawing is", () => {
  const h = 66, row = 106, at = Array.from({ length: 25 }, (_, i) => ({ x: 105 + (i % 5) * 262, y: 53 + Math.floor(i / 5) * row }));
  for (const a of at) for (const b of at) {
    if (a === b) continue;
    const others = at.filter((o) => o !== a && o !== b), c = lineOf(a, b, others, { h, row });
    for (let i = 0; i <= 200; i++) { const [x, y] = onCurve(c, i / 200); assert.ok(y >= 0 && y <= 4 * row + h + 40 && !others.some((o) => Math.abs(x - o.x) < 85 && Math.abs(y - o.y) < h / 2), `${a.x},${a.y} to ${b.x},${b.y} at ${x},${y}`); }
    for (const [end, box] of [[c[0], a], [c.at(-1), b]]) assert.ok(Math.abs(Math.abs(end[0] - box.x) - 85) < 0.01 || Math.abs(Math.abs(end[1] - box.y) - h / 2) < 0.01, "it starts and stops at an edge of its own two");
  }
});

test("a column of their own that nobody has described is its name, not \"its\" and the name again", () => {
  const f = { type: "text", means: "its what it is" }, ont = { ...o, propertiesOf: (k) => ({ ...o.propertiesOf(k), ...(k === "customer" ? { what_it_is: f } : {}) }) };
  assert.doesNotMatch(thingScreen(ont, "customer", H), /its what it is/);
});

test("one kind's page: its properties with the one that names it, its actions, its links with their counts", () => {
  const html = thingScreen(o, "customer", { href: (p) => `#${new URLSearchParams(p)}` });
  assert.match(html, /Name <span class="om-tag">Names it<\/span>/);
  assert.match(html, /Log quote/);
  assert.match(html, /Places orders<\/span><span class="ws-num">1,750</);
  assert.match(html, /href="#thing=order"/);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b/i);
});

test("one thing's own page: its properties, where it comes from, its actions, and every linked kind newest first", () => {
  const html = objectScreen(o, "customer", "Elm Fork Barbecue", { href: (p) => `#${new URLSearchParams(p)}` });
  assert.match(html, /<h1 class="ws-tool-t">Elm Fork Barbecue<\/h1>/);
  assert.match(html, /Where this comes from<\/h2>/);
  assert.match(html, /data-action="log_quote"/);
  assert.match(html, /Places orders <span class="om-count">\d/);
  const dates = [...html.matchAll(/<td [^>]*data-l="Date"[^>]*>([A-Z][a-z]{2} \d{1,2}, \d{4})<\/td>/g)].slice(0, 3).map((m) => Date.parse(m[1]));
  assert.ok(dates[0] >= dates[1] && dates[1] >= dates[2], "newest first");
  assert.match(objectScreen(o, "customer", "Nobody"), /No customer "Nobody" in your business/);
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b/i);
});

test("one thing's page shows where it comes from: the lines of the owner's own file, newest first", () => {
  const html = objectScreen(o, "customer", "Elm Fork Barbecue");
  assert.match(html, /Where this comes from<\/h2><span class="om-card-n">Your invoices/);
  const lines = [...html.matchAll(/om-lineage[\s\S]*?<\/section>/g)][0][0].match(/data-l="Line" class="ws-num">(\d+)<\/td>/g).map((m) => +m.match(/\d+/)[0]);
  assert.ok(lines.length > 1 && lines[0] > lines[1], "newest line first");
});

test("a thing read from the owner's sheet says which sheet and line it came from", async () => {
  const { ontologyOf } = await import("./ontology.js");
  const { objectScreen } = await import("./ontology_page.js");
  const o = ontologyOf({ rows: [{ line: 2, who: "Ann's Diner", when: "2026-11-01", what: "Flour", cents: 1000 }], setup: { entered: { quote: [{ quote: "Q7", account: "Ann's Diner", date: "2026-11-01", total_usd: 10, line: 4, sheet: "quotes.csv" }] } } }, "2026-11-20");
  const html = objectScreen(o, "quote", o.things("quote")[0]._key);
  assert.match(html, /quotes\.csv, line 4\./);
  assert.doesNotMatch(html, /Where this comes from/);
});

test("on a phone: every value wears its column's name, and what folds is in the page once", () => {
  const html = objectScreen(o, "customer", "Elm Fork Barbecue");
  const orders = html.split("Places orders")[1].split("</section>")[0], row = orders.match(/<tbody.*?<\/tr>/)[0];
  assert.deepEqual([...row.matchAll(/data-l="([^"]+)"/g)].map((m) => m[1]), ["Date", "Total", "Still to be paid"]);
  assert.match(row, /role="row"><th scope="row" role="rowheader">/, "a stacked row is still a row to a screen reader");
  const without = (html.match(/class="is-without"/g) ?? []).length;
  assert.ok(without > 0);
  assert.equal((html.match(/No value<\/span><\/dd>/g) ?? []).length, without, "every empty property folds, and no other");
  assert.ok(html.includes(`for="om-fold-facts">${without} with no value</label>`), "and the fold says how many");
  for (const [, id] of html.matchAll(/for="([^"]+)"/g)) assert.equal(html.split(`id="${id}"`).length, 2, id);
  assert.ok(html.indexOf("Places orders") < html.indexOf("Where this comes from"), "the orders are read before the file lines");
});

test("every box of the drawing is a link to its kind, named for a screen reader", () => {
  const svg = /<svg class="om-graph"[\s\S]*<\/svg>/.exec(mapScreen(o, H))[0];
  const boxes = [...svg.matchAll(/<a class="om-node[^"]*" href="#thing=([a-z_]+)" aria-label="([^"]+)"/g)];
  assert.deepEqual(boxes.map((b) => b[1]).sort(), o.describe().kinds.filter((k) => k.count > 0).map((k) => k.kind).sort());
  assert.equal(boxes.find((b) => b[1] === "customer")[2], "40 customers, from your files");
  assert.match(svg, /^<svg[^>]*role="group"/, "an image would hide the links inside it");
});

test("a linked table that says only the page's own thing says the other side in its place, and opens it", () => {
  const html = objectScreen(o, "item", o.things("item").find((x) => x.last_cost_usd != null)._key, H);
  const heads = (h, name) => [...new RegExp(`${name}[\\s\\S]*?<thead[^>]*>([\\s\\S]*?)</thead>`).exec(h)[1].matchAll(/<th[^>]*>([^<]*)/g)].map((m) => m[1]);
  assert.deepEqual(heads(html, "Is on order lines"), ["Date", "Account", "Qty", "Amount"]);
  assert.deepEqual(heads(html, "Is billed on supplier bills"), ["Date", "Supplier", "Unit cost", "Amount"]);
  assert.match(html, /<td[^>]*class="om-name"><a href="#thing=supplier&amp;key=/);
  assert.deepEqual(heads(objectScreen(o, "customer", "Elm Fork Barbecue", H), "Pays prices"), ["Item", "Unit price", "From", "Current"], "nothing repeats there");
});

test("a table that stops short says how to see the rest, and that page shows every one", () => {
  const x = o.get("customer", "Elm Fork Barbecue"), many = o.linked(x, "places").length;
  const html = objectScreen(o, "customer", x._key, H);
  assert.match(html, new RegExp(`8 of ${many}, newest first · <a href="#thing=customer&amp;key=elm\\+fork\\+barbecue&amp;all=places">See all</a>`));
  const all = objectScreen(o, "customer", x._key, { ...H, all: "places" });
  assert.equal((all.match(/<th scope="row"[^>]*>/g) ?? []).length, many);
  assert.doesNotMatch(all, /See all|Properties<\/h2>/);
  assert.equal(objectScreen(o, "customer", x._key, { ...H, all: "nothing" }), html, "a link that is not there shows the page");
  assert.doesNotMatch(objectScreen(o, "customer", x._key, { ...H, instead: ["pays"] }), /Pays prices/);
});

test("a kind's list: dated ones newest first and whose each is, and all of them when asked", () => {
  const days = (h) => [...h.matchAll(/<td[^>]*>([A-Z][a-z]{2} \d{1,2}, \d{4})<\/td>/g)].map((m) => Date.parse(m[1]));
  const some = thingScreen(o, "order", { ...H, list: 50 }), total = o.things("order").length;
  assert.ok(days(some).every((d, i, a) => !i || a[i - 1] >= d));
  assert.equal(days(some)[0], Math.max(...o.things("order").map((x) => Date.parse(`${x.date} 00:00`))));
  assert.match(some, new RegExp(`50 of ${total.toLocaleString("en-US")}, newest first · <a href="#thing=order&amp;all=1">See all</a>`));
  assert.match(some, /<th scope="col"[^>]*>Customer<\/th>/);
  assert.equal((thingScreen(o, "order", { ...H, all: true }).match(/<th scope="row"[^>]*>/g) ?? []).length, total);
  const lines = thingScreen(o, "order_line", { ...H, list: 50 }), n = o.things("order_line").length;
  assert.match(lines, n > 2000 ? />See 2,000</ : />See all</, "it never says all where it is not");
  assert.match(thingScreen(o, "customer", { ...H, list: 5 }), /5 of 40, by spend/, "the rest stay biggest first");
});

test("a line that goes round the last column, and its word, stand inside the drawing", () => {
  const kinds = { reel: { name: "Reel", plural: "Reels", means: "a reel", key: "reel", properties: { reel: { type: "text", means: "which" }, supplier: { type: "text", means: "who from" } }, links: [{ by: "supplier", to: "supplier", says: "is bought from", back: "sent" }] } };
  const bills = importBills(files[`${PREFIX}supplier-bills.csv`]).rows, own = ontologyOf({ rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, bills, setup: { kinds, entered: { reel: [{ reel: "R1", supplier: bills[0].supplier }] } } });
  const svg = /<svg class="om-graph"[\s\S]*<\/svg>/.exec(mapScreen(own, H))[0], [x0, , w] = /viewBox="([^"]+)"/.exec(svg)[1].split(" ").map(Number);
  assert.match(svg, /data-a="reel" data-b="supplier"/);
  for (const [, d] of svg.matchAll(/<path d="([^"]+)" class="om-edge"/g)) { const v = d.match(/-?[\d.]+/g).map(Number), c = v.flatMap((x, i) => (i % 2 ? [] : [[x, v[i + 1]]])); for (let i = 0; i <= 40; i += 1) { const [x] = onCurve(c, i / 40); assert.ok(x >= x0 && x <= x0 + w, `${x} in ${x0} to ${x0 + w}`); } }
  for (const [, x, word] of svg.matchAll(/<text x="([\d.-]+)" y="[\d.-]+" class="om-word"[^>]*>([^<]*)</g)) assert.ok(+x - word.length * 3 >= x0 && +x + word.length * 3 <= x0 + w, word);
});

test("a supplier is written as the file writes it, and the lines of its bills are called lines, not bills", () => {
  const csv = ["Supplier,Bill Number,Date,Item,Quantity,Unit Cost,Amount", "Harbor Canvas Co,B-1,2026-05-04,Canvas roll,2,40.00,80.00", "Harbor Canvas Co,B-1,2026-05-04,Thread,5,3.00,15.00", "Harbor Canvas Co,B-2,2026-06-04,Canvas roll,1,40.00,40.00"].join("\n");
  const ont = ontologyOf({ bills: importBills(csv).rows }), [s] = ont.things("supplier");
  assert.equal(s._title, "Harbor Canvas Co");
  const html = objectScreen(ont, "supplier", s._key, H);
  assert.match(html, /<dt>Name<\/dt><dd>Harbor Canvas Co<\/dd>/); assert.doesNotMatch(html, /HARBOR/);
  assert.match(html, />Sent supplier bill lines <span class="om-count">3</); assert.doesNotMatch(html, /supplier bills <span class="om-count">3</);
});
