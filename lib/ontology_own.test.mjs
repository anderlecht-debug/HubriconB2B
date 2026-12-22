// The business's own kinds (lib/ontology.js checkKind, ownKindsOf, checkEntry): a kind no other business has, defined
// for one, filled by what is entered, linked to the shared kinds and to another of its own, and walked like any other.
// Every customer, item, machine and mold here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { THINGS, applyAction, checkAction, checkEntry, checkKind, defineKind, kindId, mapShape, ontologyOf, ownKindsOf } from "./ontology.js";
import { checkTool, runTool, toolSaid } from "./tool.js";
import { searchAll } from "./ontology_search.js";
import { actAnswer, businessParams, businessScreen } from "./owner_business.js";

const row = (line, who, when, what, code, cents, invoice) => ({ line, who, when, what, code, qty: 1, unitCents: cents, cents, invoice });
const ROWS = [
  row(2, "Ann's Diner", "2026-11-02", "Valve body 2in", "VB2", 4000, "1001"),
  row(3, "Bo's Grill", "2026-11-09", "Valve body 3in", "VB3", 6000, "1002"),
];
const MACHINE = {
  name: "Machine", means: "Each machine on the shop floor: what it makes and when it was last serviced.",
  properties: { machine: { type: "text", means: "its name on the floor" }, makes: { type: "text", means: "the item it makes" },
    serviced: { type: "date", means: "the last day it was serviced" }, hours: { type: "number", unit: "hours", means: "hours run since" },
    state: { type: "text", means: "running or down", choices: ["running", "down"] } },
  links: [{ by: "makes", to: "item", says: "makes", back: "is made on" }],
};
const MOLD = {
  name: "Mold", means: "Each mold: which machine it runs on and which customer owns it.",
  properties: { mold: { type: "text", means: "its tag" }, on: { type: "text", means: "the machine it runs on" }, owner: { type: "text", means: "the customer who owns it" } },
  links: [{ by: "on", to: "machine", says: "runs on", back: "runs" }, { by: "owner", to: "customer", says: "is owned by", back: "owns" }],
};
const SETUP = {
  kinds: { machine: checkKind(MACHINE).kind.spec, mold: checkKind(MOLD, { machine: {} }).kind.spec },
  entered: {
    machine: [{ machine: "Press 1", makes: "VB2", serviced: "2026-10-01", hours: 310, state: "running" }, { machine: "Press 2", makes: "Valve body 3in", state: "down" }],
    mold: [{ mold: "M-14", on: "Press 1", owner: "ann's diner" }, { mold: "M-15", on: "Press 1" }, { mold: "M-16", on: "Press 2", owner: "Bo's Grill" }],
  },
};
const IN = { rows: ROWS, files: { invoices: "invented.csv" }, setup: SETUP };

test("a kind is checked before it is kept: a name, what it means, a text key, and links only to what can be named", () => {
  assert.equal(kindId("Work center"), "work_center");
  const ok = checkKind(MACHINE);
  assert.equal(ok.kind.id, "machine");
  assert.equal(ok.kind.spec.key, "machine");
  assert.equal(ok.kind.spec.plural, "Machines");
  assert.match(checkKind({ ...MACHINE, name: "Customer" }).say, /already on every map/);
  assert.match(checkKind({ ...MACHINE, means: "" }).say, /Say what a machine is/);
  assert.match(checkKind({ ...MACHINE, key: "hours" }).say, /is text/);
  assert.match(checkKind({ ...MACHINE, properties: { a: { type: "money", means: "x" } } }).say, /is one of text/);
  assert.match(checkKind({ ...MACHINE, links: [{ by: "makes", to: "order" }] }).say, /links to a customer, a supplier, an item/);
  assert.match(checkKind(MOLD).say, /not machine/, "a link to an own kind not yet defined is refused");
  assert.match(checkKind({ ...MACHINE, name: "Line" }).say, /Production line/, "line, party and deal name the shapes kinds share");
  assert.match(checkKind({ ...MACHINE, name: "Builder", means: "x", key: "toString" }).say, /key names one/);
  assert.match(checkKind({ ...MACHINE, properties: { ...MACHINE.properties, day: { type: "date", means: "x" } } }).say, /something fuller, such as machine_day/);
  assert.match(checkKind({ ...MACHINE, properties: { "Run hours": { means: "a" }, run_hours: { means: "b" } } }).say, /both called run_hours/);
  assert.equal(Object.keys(THINGS).includes("machine"), false, "nothing is added to the shared kinds");
});

test("own kinds sit on the map beside the shared ones, filled by what was entered", () => {
  const ont = ontologyOf(IN);
  assert.ok(ont.kinds.machine.own && ont.kinds.customer && !ont.kinds.customer.own);
  assert.deepEqual(ont.things("machine").map((r) => r._key), ["press 1", "press 2"]);
  assert.equal(ont.things("machine")[0].hours, 310);
  assert.equal(ont.things("machine")[0]._title, "Press 1");
  const d = ont.describe(), m = d.kinds.find((k) => k.kind === "machine");
  assert.equal(m.count, 2); assert.equal(m.state, "entered"); assert.equal(m.own, true);
  assert.deepEqual(m.links, ["makes an item", "runs molds"]);
  assert.equal(d.kinds.find((k) => k.kind === "customer").links.includes("owns molds"), true, "a shared kind shows the business's own links to it");
  const ownLinks = d.links.filter((l) => l.own);
  assert.deepEqual(ownLinks.map((l) => [l.link, l.pairs]), [["machine__makes", 2], ["mold__on", 3], ["mold__owner", 2]]);
  assert.equal(ontologyOf({ rows: ROWS }).kinds.machine, undefined, "another business's map has none of them");
});

test("own links walk both ways, by code or name, through the crosswalk, and between two own kinds", () => {
  const ont = ontologyOf(IN);
  const press1 = ont.get("machine", "Press 1"), press2 = ont.get("machine", "press 2");
  assert.equal(ont.linked(press1, "machine__makes")[0]._key, "vb2", "by the item's code");
  assert.equal(ont.linked(press2, "machine__makes")[0]._key, "vb3", "by the item's name");
  assert.deepEqual(ont.linked(press1, "mold__on").map((r) => r._key), ["m-14", "m-15"], "read backwards: what runs on it");
  assert.deepEqual(ont.walk({ kind: "customer", keys: ["ann's diner"] }, ["mold__owner", "mold__on", "machine__makes"]).map((r) => r._key), ["vb2"],
    "a customer's molds, the machines they run on, and what those make");
});

test("an own thing is entered checked: its key free, its values typed, a linked value naming one of the business's own", () => {
  const ont = ontologyOf(IN);
  const ok = checkEntry("machine", { machine: "Lathe 4", makes: "vb3", hours: "1,200", state: "running" }, ont, { day: "2026-12-21" });
  assert.deepEqual(ok.entry, { kind: "machine", row: { machine: "Lathe 4", makes: "Valve body 3in", hours: 1200, state: "running", day: "2026-12-21", by: "action" } });
  assert.match(checkEntry("machine", { machine: "Press 1" }, ont).say, /already a machine "Press 1"/);
  assert.match(checkEntry("machine", { makes: "VB2" }, ont).say, /A machine needs machine/);
  assert.match(checkEntry("machine", { machine: "X", makes: "Widget" }, ont).say, /No item "Widget"/);
  assert.match(checkEntry("machine", { machine: "X", state: "idle" }, ont).say, /running, down/);
  assert.match(checkEntry("machine", { machine: "X", colour: "red" }, ont).say, /not colour/);
  assert.match(checkEntry("quote", { quote: "Q9" }, ont).say, /their own forms/);
  assert.match(checkEntry("machine", { machine: "X", hours: "lots" }, ont).say, /hours is a number/);
  assert.match(checkEntry("constructor", {}, ont).say, /no kind "constructor"/);
  // what checkEntry writes, kept, is on the map next time
  const next = { ...IN, setup: { ...SETUP, entered: { ...SETUP.entered, machine: [...SETUP.entered.machine, ok.entry.row] } } };
  assert.equal(ontologyOf(next).get("machine", "lathe 4").makes, "Valve body 3in");
});

test("the shared actions reach an own thing; the ones made for a shared kind do not", () => {
  const ont = ontologyOf(IN);
  const note = checkAction("add_note", { kind: "machine", key: "Press 2" }, { words: "Waiting on a seal." }, ont);
  assert.equal(note.action.target.title, "Press 2");
  assert.equal(applyAction(note.action, { day: "2026-12-21" }).hand.to, "notes");
  assert.match(checkAction("draft_note", { kind: "machine", key: "Press 2" }, { words: "x" }, ont).say, /acts on a customer, not a machine/);
  assert.match(checkAction("add_note", { kind: "machine", key: "Press 9" }, { words: "x" }, ont).say, /No machine "Press 9"/);
});

test("a kept spec that no longer checks, or a link to a kind removed, leaves the map whole", () => {
  const broken = { kinds: { machine: { ...SETUP.kinds.machine, means: "" }, mold: SETUP.kinds.mold }, entered: SETUP.entered };
  const own = ownKindsOf(broken);
  assert.deepEqual(Object.keys(own.kinds), ["mold"], "the mold stays");
  assert.deepEqual(Object.keys(own.links), ["mold__owner"], "its link to a machine that no longer checks is left off");
  const ont = ontologyOf({ rows: ROWS, setup: broken });
  assert.equal(ont.kinds.machine, undefined);
  assert.ok(ont.describe().kinds.length >= 14);
});

test("the owner sees them as the shared kinds: a group of their own on the map, a kind's page, one thing's page", async () => {
  const { mapScreen, thingScreen, objectScreen } = await import("./ontology_page.js");
  const ont = ontologyOf(IN);
  const map = mapScreen(ont);
  assert.match(map, /Your own/);
  assert.match(map, /<p class="om-card-t">Machine<\/p><p class="om-card-n">2 machines/);
  assert.match(map, /class="om-node-t">Mold<\/text>/);
  const kind = thingScreen(ont, "mold", { list: 10 });
  assert.match(kind, /<h1 class="ws-tool-t">Mold<\/h1>/);
  assert.match(kind, /Runs on a machine/);
  assert.match(kind, /Every mold/);
  const one = objectScreen(ont, "machine", "Press 1");
  assert.match(one, /<h1 class="ws-tool-t">Press 1<\/h1>/);
  assert.match(one, /Runs molds/);
  assert.match(one, /M-14/);
  assert.match(one, /Entered in Hubris/);
});

test("a link to an own kind shown by another property still holds: what is kept is the name it is found by", () => {
  const setup = defineKind(defineKind({}, { name: "Truck", means: "Each truck.", key: "plate", title: "nickname", properties: { plate: { means: "its plate" }, nickname: { means: "what the crew calls it" } } }).setup,
    { name: "Route", means: "Each delivery route.", properties: { route: { means: "its name" }, truck: { means: "the truck that runs it" } }, links: [{ by: "truck", to: "truck", says: "is run by", back: "runs" }] }).setup;
  setup.entered = { truck: [{ plate: "TX-114", nickname: "Big Red" }] };
  const e = checkEntry("route", { route: "North loop", truck: "tx-114" }, ontologyOf({ rows: ROWS, setup }));
  assert.equal(e.entry.row.truck, "TX-114");
  const ont = ontologyOf({ rows: ROWS, setup: { ...setup, entered: { ...setup.entered, route: [e.entry.row] } } });
  assert.equal(ont.linked(ont.get("route", "north loop"), "route__truck")[0]._title, "Big Red");
});

test("a kind is changed in place, but not what names each one once some are entered", () => {
  const more = defineKind(SETUP, { ...MACHINE, properties: { ...MACHINE.properties, tonnage: { type: "number", unit: "tons", means: "its press force" } } });
  assert.equal(more.kind, "machine");
  assert.ok(ontologyOf({ ...IN, setup: more.setup }).propertiesOf("machine").tonnage);
  assert.equal(SETUP.kinds.machine.properties.tonnage, undefined, "the setup given is not changed");
  assert.match(defineKind(SETUP, { ...MACHINE, key: "makes" }).say, /found by its machine/);
});

test("a tool stands on an own kind: checked against that business's map, run on it, and refused on any other", () => {
  const spec = { name: "Due for service", of: "machine", where: [{ property: "since", op: ">", value: 30 }], blocks: [
    { id: "since", block: "calculation", name: "since", unit: "days", formula: { days_since: { property: "serviced" } } },
    { id: "molds", block: "calculation", name: "molds", formula: { count: { path: ["mold__on"] } } },
    { id: "all", block: "table", show: ["machine", "since", "molds"] }, { id: "watch", block: "check", days: "Monday", then: "add_note" } ] };
  assert.match(checkTool(spec).say, /"machine" is not a kind of thing/);
  const c = checkTool(spec, mapShape(SETUP));
  assert.equal(c.say, undefined);
  const r = runTool(c.tool, ontologyOf(IN));
  assert.deepEqual(r.blocks[2].rows.map((x) => x.values), [["Press 1", 39, 2]], "39 days from Oct 1 to the files' last day, Nov 9; two molds on it");
  assert.match(toolSaid(c.tool, mapShape(SETUP))[0], /Built on your machines where since over 30/);
});

test("a grid can stand on a business's own kind", () => {
  const c = checkTool({ name: "Molds by machine", of: "mold", blocks: [{ id: "g", block: "pivot", rows: ["on"] }] }, mapShape(SETUP));
  assert.equal(c.say, undefined);
  assert.deepEqual(runTool(c.tool, ontologyOf(IN)).blocks[0].groups.map((g) => [g.at, g.values]), [["Press 1", [2]], ["Press 2", [1]]]);
});

test("search finds an own thing by name and by its kind", () => {
  const ont = ontologyOf(IN);
  assert.equal(searchAll(ont, "press 2").kinds.find((k) => k.kind === "machine").things[0].title, "Press 2");
  assert.equal(searchAll(ont, "molds").kinds[0].total, 3);
});

test("the owner adds one and changes it from its page, each kept, logged and shown on the map", () => {
  const page = businessScreen(IN, businessParams("thing=machine"));
  assert.match(page, /Add a machine/);
  assert.match(page, /data-act="add" data-kind="machine"/);
  assert.match(page, /<option value="running">/);
  const kept = actAnswer(IN, { name: "add", kind: "machine", key: "", args: { machine: "Lathe 4", makes: "VB3", state: "running", hours: "" } }, { day: "2026-12-21" });
  assert.deepEqual(kept.shown, { thing: "machine", key: "lathe 4" });
  assert.equal(kept.log.detail.action, "add");
  const next = { ...IN, setup: kept.setup };
  assert.match(businessScreen(next, kept.shown), /<h1 class="ws-tool-t">Lathe 4<\/h1>/);
  const down = actAnswer(next, { name: "edit", kind: "machine", key: "lathe 4", args: { property: "state", value: "Down" } }, { day: "2026-12-22" });
  const ont = ontologyOf({ ...IN, setup: down.setup });
  assert.equal(ont.get("machine", "lathe 4").state, "down");
  assert.equal(ont.things("machine").length, 3);
  assert.match(actAnswer(next, { name: "edit", kind: "machine", key: "lathe 4", args: { property: "machine", value: "X" } }).say, /you can set makes, serviced, hours, state/);
  assert.match(actAnswer(next, { name: "add", kind: "customer", key: "", args: { account: "X" } }).say, /come from your files/);
  assert.match(businessScreen(IN, businessParams("thing=constructor")), /Your business, mapped/);
});

test("a note kept on an own thing shows on its page, quoted, and on no other", () => {
  const kept = actAnswer(IN, { name: "add_note", kind: "machine", key: "press 1", args: { words: "The guard sticks when it's cold." } }, { day: "2026-11-09" });
  assert.equal(kept.say, undefined);
  const page = (key) => businessScreen({ ...IN, setup: kept.setup }, businessParams(`thing=machine&key=${key}`));
  assert.match(page("press 1"), /The guard sticks when it&#39;s cold\./);
  assert.doesNotMatch(page("press 2"), /guard sticks/);
});

test("a spec that would break a page is refused, and one already kept is left off the map", () => {
  for (const g of [{ ...MACHINE, name: "Constructor" }, { ...MACHINE, properties: { ...MACHINE.properties, constructor: { type: "text", means: "x" } } }, { ...MACHINE, name: { toString: 1 } }, { ...MACHINE, means: { toString: 1 } }, { ...MACHINE, links: [{ by: "makes", to: "machine" }] }]) {
    assert.equal(typeof checkKind(g).say, "string");
  }
  const bad = { machine: SETUP.kinds.machine, press: { name: { toString: 1 }, means: "x", properties: { a: { means: "x" } } } };
  assert.deepEqual(Object.keys(ownKindsOf({ kinds: bad }).kinds), ["machine"]);
  assert.match(defineKind(SETUP, { ...MACHINE, properties: { ...MACHINE.properties, state: { type: "number", means: "x" } } }).say, /already filled in with words, so it can't become numbers/);
  assert.match(checkEntry("machine", { machine: "Press 9", hours: "1,5" }, ontologyOf(IN)).say, /only between thousands/);
  assert.equal(checkEntry("machine", { machine: "Press 9", hours: "1,500.5" }, ontologyOf(IN)).entry.row.hours, 1500.5);
});

test("a \"|\" in a name keeps two customers' orders apart", () => {
  const o = ontologyOf({ rows: [{ ...ROWS[0], who: "Ann|7", invoice: "1" }, { ...ROWS[0], line: 9, who: "Ann", invoice: "7|1" }], files: {} });
  assert.deepEqual(o.things("order").map((x) => o.linked(x, "has_line").length), [1, 1]);
});
