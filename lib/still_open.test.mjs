// A customer with an order still open on the shop's own board has not gone quiet, and has not stopped buying what it is for (lib/still_open.js).
// A brush maker, invented: its invoices, and the board its orders are made on.
import assert from "node:assert/strict";
import test from "node:test";
import { findAll } from "./agent.js";
import { gapsOf } from "./map_gaps.js";
import { ontologyOf } from "./ontology.js";
import { keepLists } from "./pile_keep.js";
import { ownFrom, sortPile } from "./pile.js";
import { stillOpen } from "./still_open.js";
import { ON_ORDER } from "./rhythm.js";
import { textOf } from "../scripts/fixtures/read_screen.mjs";
import { trailOf } from "./together.js";
import { trailScreen } from "./passage_page.js";
import { seatOf } from "./access.js";
import { businessScreen, businessParams } from "./owner_business.js";

const D = (n) => new Date(Date.parse("2026-01-05") + n * 864e5).toISOString().slice(0, 10), END = 300, TODAY = D(END + 2);
/** Ash and Bay buy handles every week; both bought the wire wheel every 20 days until day 120. Cy bought every 10 days until day 200, then nothing. */
const rows = (() => {
  const out = [], add = (who, n, code, what, qty, each) => out.push({ line: out.length + 2, who, when: D(n), code, what, qty, unitCents: each, cents: qty * each, invoice: `${who.slice(0, 2)}${n}` });
  for (let n = 0; n <= END; n += 5) for (const who of ["Ash Mill", "Bay Foundry", "Dee Works", "Eli Castings"]) add(who, n, "HND-1", "Handle, ash", 4, 500);
  for (const who of ["Ash Mill", "Bay Foundry"]) for (let n = 0; n <= 120; n += 20) add(who, n, "WHL-6", "Wire wheel 6 in", 10, 2000);
  for (let n = 0; n <= 200; n += 10) add("Cy Forge", n, "CUP-3", "Cup brush 3 in", 5, 1000);
  return out;
})();
const withSheet = (name, text) => {
  const base = { rows, bills: [], files: { invoices: "sales.csv" }, setup: { steps: { opened_at: `${D(0)}T00:00:00Z` } }, own: [], today: TODAY }, { tables } = sortPile([{ name, at: null, sheets: [{ name: "", text, marks: {} }] }]);
  return { ...base, setup: keepLists(base.setup, ownFrom(tables, { ont: ontologyOf(base) }).kinds, { at: `${TODAY}T12:00:00.000Z`, day: TODAY }).setup };
};
const board = (lines) => withSheet("Order board.csv", `Order,In,Customer,Item,Qty,Due,Shipped,Status\n${lines.join("\n")}\n`);
const calls = (inputs) => gapsOf({ inputs, today: TODAY }).filter((g) => ["quiet", "dropped"].includes(g.kind)).map((g) => `${g.kind} ${g.on.title}`).sort();
const DONE = ["70,,Dee Works,HND-1,4,,,", ...[60, 90, 110].map((n, i) => `7${i + 1},${D(n)},Dee Works,HND-1,4,${D(n + 9)},${D(n + 8)},Shipped`)].slice(1);

test("with no board, both stopped buying the wheel and Cy has gone quiet", () => assert.deepEqual(calls(board(DONE)), ["dropped Ash Mill", "dropped Bay Foundry", "quiet Cy Forge"]));

test("an open order for the item, or for anything from one gone quiet, says otherwise", () => {
  const inputs = board([...DONE, `80,${D(290)},Ash Mill,WHL-6,10,${D(310)},,Cut`, `81,${D(291)},Cy Forge,CUP-3,5,${D(312)},,Not started`]);
  assert.deepEqual(calls(inputs), ["dropped Bay Foundry"]);
  const ont = ontologyOf(inputs), cy = ont.things("customer").find((c) => c.account === "Cy Forge");
  assert.deepEqual([cy.stands, cy.days_past_usual], [ON_ORDER, null]);
  assert.equal(stillOpen(ont).of("ash mill", "whl-6", D(120)).title, "80");
  // the same in every list and on every page that says it
  const { finds, states } = findAll(inputs, D(END)); assert.deepEqual(finds.filter((f) => ["item_stopped", "slipping", "lapsed"].includes(f.kind)).map((f) => f.who), ["Bay Foundry"]); assert.equal(states["Cy Forge"], "healthy");
  const page = (q) => textOf(businessScreen(inputs, businessParams(q), { seat: seatOf({ role: "owner" }) }));
  assert.doesNotMatch(page("thing=customer&key=ash+mill"), /Used to buy, and stopped/); assert.match(page("thing=customer&key=bay+foundry"), /Used to buy, and stopped 1/);
  assert.match(page("thing=item&key=whl-6"), /Who stopped buying it 1 .*Bay Foundry/); assert.match(page("thing=customer&key=cy+forge"), /On your invoices, 100 days before your files end\. \S+ 81 of theirs is still open\./);
});

test("a finished line, one from before they last bought it, and one for another item say nothing", () => {
  assert.deepEqual(calls(board([...DONE, `80,${D(290)},Ash Mill,WHL-6,10,${D(295)},${D(296)},Shipped`, `81,${D(100)},Bay Foundry,WHL-6,10,${D(118)},,Cut`, `82,${D(290)},Bay Foundry,HND-1,10,${D(310)},,Cut`])), ["dropped Ash Mill", "dropped Bay Foundry", "quiet Cy Forge"]);
});

test("a line nobody closed does not hide for ever that a customer has left", () => {
  // Cy last bought on day 200. In on day 205: due 40 days ago it is only late; due 91 days ago, or with no due day and in 97 days ago, it was forgotten
  const cy = (due) => calls(board([...DONE, `81,${D(205)},Cy Forge,CUP-3,5,${due},,Cut`])).includes("quiet Cy Forge");
  assert.deepEqual([cy(D(END + 2 - 40)), cy(D(END + 2 - 91)), cy("")], [false, true, true]);
});

test("a log of inspections and a list of customers hold no order", () => {
  const log = withSheet("Yearly checks.csv", `Tag,Customer,Item,Last checked,Next due,Condition\nT1,Ash Mill,WHL-6,${D(290)},${D(655)},Good\nT2,Cy Forge,CUP-3,${D(280)},${D(645)},Good\nT3,Bay Foundry,WHL-6,${D(270)},${D(635)},Worn\n`);
  const list = withSheet("Customers.csv", "Customer,City,Status,Since\nAsh Mill,Duluth,Active,2026-10-20\nBay Foundry,Superior,Active,2026-10-21\nCy Forge,Cloquet,Active,2026-10-22\n");
  for (const inputs of [log, list]) assert.deepEqual(calls(inputs), ["dropped Ash Mill", "dropped Bay Foundry", "quiet Cy Forge"]);
});

test("followed back, the lines the claim stands on come first, each of them for that item", () => {
  const inputs = board(DONE), ont = ontologyOf(inputs), t = trailOf({ inputs, whole: ont, ont, seat: seatOf({ role: "owner" }), kind: "customer", key: "ash mill" });
  assert.equal(t.rests.lines.length, 7); assert.ok(t.rests.lines.every((l) => l.what === "Wire wheel 6 in")); assert.equal(t.rests.lines[0].day, D(120));
  assert.match(textOf(trailScreen(t)), /Ash Mill stopped buying wire wheel 6 in from you\. It stands on these 7 lines:/i);
});
