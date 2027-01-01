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
  assert.match(map, /class="om-node-t">Machines<\/text>/); assert.match(map, /aria-label="2 machines/, "and how many, for who cannot see the drawing");
  assert.match(map, /class="om-node-t">Molds<\/text>/);
  assert.match(map, /<span>runs on a machine<\/span>/, "and its links, in the business's own words");
  const kind = thingScreen(ont, "mold", { list: 10 });
  assert.match(kind, /<h1 class="ws-tool-t">Molds<\/h1>/);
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

test("a kind of its own shows its days and where it stands before the rest, up to eight, and never repeats the page's own thing", async () => {
  const { objectScreen, thingScreen } = await import("./ontology_page.js");
  const words = Object.fromEntries(["maker", "bay", "tooling", "operator", "voltage"].map((p) => [p, { means: `its ${p}` }]));
  const setup = defineKind({ entered: SETUP.entered }, { name: "Machine", means: "Each machine.", properties: { machine: { means: "its name" }, ...words, hours: { type: "number", unit: "hours", means: "hours run" }, next_due: { type: "date", means: "next service" }, status: { means: "how it is" } } }).setup;
  setup.entered = { ...SETUP.entered, machine: [{ machine: "Press 1", hours: 310, next_due: "2026-12-01", status: "running" }] };
  const heads = (h) => [...h.matchAll(/<th scope="col"[^>]*>(?:<a [^>]*>)?([^<]*)/g)].map((m) => m[1]);
  assert.deepEqual(heads(thingScreen(ontologyOf({ ...IN, setup }), "machine", { list: 10 })), ["Machine", "Next due", "Status", "Maker", "Bay", "Tooling", "Operator", "Voltage"]);
  assert.deepEqual(heads(objectScreen(ontologyOf(IN), "machine", "Press 1")).filter((x) => ["Mold", "On", "Owner"].includes(x)), ["Mold", "Owner"], "every mold here runs on this machine");
});

// ── one thing changed in one go, taken out and put back (lib/owner_business.js) ──
const DAY = { day: "2026-12-22", at: "2026-12-22T10:00:00Z" };
const openForm = (html, act = "change") => html.match(new RegExp(`<form class="[^"]*" data-act="${act}".*?</form>`, "s"))?.[0] ?? "";
/** The change form as the browser sends it, with what the owner typed over it. */
const sent = (inputs, key, typed = {}, kind = "machine", more = {}) => {
  const f = openForm(businessScreen(inputs, { thing: kind, key }));
  const boxes = Object.fromEntries([...f.matchAll(/<input type="[a-z]+"(?: step="any")? name="([^"]+)"(?: value="([^"]*)")?/g)].map((m) => [m[1], (m[2] ?? "").replace(/&#39;/g, "'")]));
  for (const m of f.matchAll(/<select name="([^"]+)".*?<\/select>/gs)) boxes[m[1]] = m[0].match(/value="([^"]*)" selected/)?.[1] ?? "";
  return actAnswer(inputs, { name: "change", kind, key, args: { ...boxes, ...typed } }, { ...DAY, ...more });
};
const withSetup = (r) => { assert.equal(r.say, undefined, r.say); return { ...IN, setup: r.setup }; };

test("Edit on a thing of your own opens everything kept on it, and keeps every change at once, logging only what changed", () => {
  const f = openForm(businessScreen(IN, { thing: "machine", key: "press 1" }));
  for (const has of [/name="machine" value="Press 1"/, /name="serviced" value="2026-10-01"/, /name="hours" value="310"/, /<option value="running" selected>/, /<option value="down">/, /name="makes" value="VB2"/]) assert.match(f, has);
  assert.doesNotMatch(f, /name="property"/, "no blank box to name a property in");
  const r = sent(IN, "press 1", { hours: "1,200", serviced: "12/22/26", state: "down" }), row = withSetup(r).setup.entered.machine[0];
  assert.deepEqual([row.hours, row.serviced, row.state, row.makes], [1200, "2026-12-22", "down", "VB2"]);
  assert.deepEqual(r.log.detail.args, { serviced: "2026-12-22", hours: 1200, state: "down" });
  assert.deepEqual(r.log.detail.was, { serviced: "2026-10-01", hours: 310, state: "running" });
  assert.equal(r.said, "Kept: Serviced, hours and state changed on Press 1.");
  // the other way again is the same kind of change, back to exactly what it was
  const back = sent(withSetup(r), "press 1", { serviced: "2026-10-01", hours: "310", state: "running" });
  assert.deepEqual(withSetup(back).setup.entered, SETUP.entered);
  assert.equal(sent(IN, "press 1").say, "Nothing here is different yet.");
  assert.equal(withSetup(sent(IN, "press 1", { hours: "" })).setup.entered.machine[0].hours, undefined, "an emptied box takes it off");
});

test("a day that could be two is asked about, never guessed, and every message says the property in words", () => {
  const setup = defineKind({}, { name: "Oven", means: "Each oven.", properties: { oven: { means: "its name" }, last_pm: { type: "date", means: "its last pm" }, shift_lead: { means: "who runs it", choices: ["Ana", "Bo"] }, run_hours: { type: "number", means: "hours" }, is_leased: { type: "yes/no", means: "leased" } } }).setup;
  const inputs = { rows: ROWS, files: IN.files, setup: { ...setup, entered: { oven: [{ oven: "East" }] } } }, no = (typed) => sent(inputs, "east", typed, "oven").say;
  assert.equal(no({ last_pm: "3/4/26" }), "Last pm: 3/4/26 could be Mar 4, 2026 or Apr 3, 2026. Write the month as a word, such as Mar 4, 2026.");
  assert.match(no({ last_pm: "soon" }), /^Last pm is a day, such as Dec 2, 2026\. "soon" can't be read as one\.$/);
  assert.equal(sent(inputs, "east", { last_pm: "0026-12-02" }, "oven").setup.entered.oven[0].last_pm, "2026-12-02", "a year typed as 26 in the browser's own day box");
  assert.equal(sent(inputs, "east", { last_pm: "Mar 4, 2026" }, "oven").setup.entered.oven[0].last_pm, "2026-03-04");
  assert.match(no({ shift_lead: "Jose" }), /^Shift lead is one of Ana, Bo\. To put "Jose" on that list, open Ovens and choose Change what you keep\.$/);
  const two = no({ last_pm: "soon", run_hours: "lots" });
  assert.match(two, /Last pm is a day.*Run hours is a number\. Nothing is kept yet\./);
  assert.match(openForm(businessScreen(inputs, { thing: "oven", key: "east" })), /Not on the list for shift lead\? Add it under <a href="#business\?thing=oven&amp;define=1">Change what you keep<\/a>/);
  assert.doesNotMatch([no({ last_pm: "x" }), no({ is_leased: "maybe" }), actAnswer(inputs, { name: "add", kind: "oven", args: { oven: "W", last_pm: "x" } }).say].join(" "), /last_pm|is_leased/);
  assert.match(actAnswer(inputs, { name: "add", kind: "oven", args: { oven: "W", last_pm: "2/3/26" } }).say, /could be Feb 3, 2026 or Mar 2, 2026/);
  assert.match(checkKind({ name: "Oven", means: "" }).say, /Say what an oven is/);
  assert.match(checkKind({ name: "Utility truck", means: "" }).say, /Say what a utility truck is/);
});

test("a new name goes everywhere the old one was: what is linked, what is noted, and the last sheet; one in use is refused", () => {
  const noted = withSetup(actAnswer(IN, { name: "add_note", kind: "machine", key: "press 1", args: { words: "The guard sticks when it's cold." } }, DAY));
  const inputs = { ...noted, setup: { ...noted.setup, taken_out: { mold: [{ row: { mold: "M-9", on: "press 1" }, at: DAY.at }] } } };
  assert.equal(sent(inputs, "press 1", { machine: "press 2" }).say, "You already have a machine called Press 2, so this one can't take that name.");
  assert.match(sent(inputs, "press 1", { machine: " " }).say, /Machine is what names it, so it can't be left empty/);
  const r = sent(inputs, "press 1", { machine: "Big Press", hours: "320" }), after = withSetup(r), ont = ontologyOf(after);
  assert.deepEqual(r.shown, { thing: "machine", key: "big press" });
  assert.equal(r.said, "Kept: Press 1 is called Big Press now, and so it is on the 2 molds that name it. Hours changed.");
  assert.deepEqual(ont.linked(ont.get("machine", "big press"), "mold__on").map((x) => x.mold), ["M-14", "M-15"]);
  assert.equal(after.setup.taken_out.mold[0].row.on, "Big Press", "one waiting to go back names it too");
  assert.equal(ont.get("machine", "press 1"), null);
  assert.match(businessScreen(after, r.shown), /The guard sticks when it&#39;s cold\./);
  assert.equal(withSetup(sent(inputs, "press 1", { machine: "PRESS 1" })).setup.entered.machine[0].machine, "PRESS 1", "its own name in other capitals is not taken");
  const own = [{ name: "Molds on Press 1", tool: { of: "mold", blocks: [{ where: [{ property: "on", op: "=", value: "Press 1" }] }] } }];
  assert.match(sent({ ...inputs, own }, "press 1", { machine: "Big Press" }).say, /Your list Molds on Press 1 picks out Press 1 by name/);
});

test("one taken out waits whole on its kind's page and goes back as it was; nothing is lost and no name is written over", () => {
  const page = businessScreen(IN, { thing: "machine", key: "press 1" });
  assert.match(openForm(page, "take_out"), /2 molds name it, and stay as they are/);
  const out = actAnswer(IN, { name: "take_out", kind: "machine", key: "press 1", args: {} }, DAY), after = withSetup(out);
  assert.equal(ontologyOf(after).get("machine", "press 1"), null);
  assert.deepEqual(out.log.detail.was, SETUP.entered.machine[0]);
  const kinds = businessScreen(after, out.shown), form = openForm(kinds, "put_back"), when = form.match(/name="-at" value="([^"]+)"/)[1];
  assert.match(form, /Press 1 was taken out on Dec 22, 2026\./);
  const back = (inputs, more = {}) => actAnswer(inputs, { name: "put_back", kind: "machine", key: "press 1", args: { "-at": when } }, { ...DAY, ...more });
  const again = withSetup(back(after));
  assert.deepEqual(ontologyOf(again).get("machine", "press 1").hours, 310);
  assert.equal(ontologyOf(again).linked(ontologyOf(again).get("machine", "press 1"), "mold__on").length, 2);
  assert.deepEqual(again.setup.taken_out.machine, []);
  assert.match(back(again).say, /isn't waiting/);
  // its name stays its own while it waits: a new one or a new name would mix up what names the two
  assert.match(actAnswer(after, { name: "add", kind: "machine", args: { machine: "press 1" } }, DAY).say, /A machine called Press 1 was taken out and is still kept\./);
  // a sheet can still bring one in under it, and then the one waiting stays where it is
  const taken = { ...after, setup: { ...after.setup, entered: { ...after.setup.entered, machine: [...after.setup.entered.machine, { machine: "Press 1" }] } } };
  assert.match(back(taken).say, /You have a machine called Press 1 on your map again/);
  assert.equal(taken.setup.taken_out.machine.length, 1);
  assert.match(actAnswer(IN, { name: "take_out", kind: "customer", key: "ann's diner", args: {} }, DAY).say, /Only what was entered in Hubris/);
});

test("a day, a number or a name is never read as less than what was typed", async () => {
  const { dayIn, ownValue } = await import("./ontology.js");
  assert.deepEqual(["12/20/2026 new bearings, see Joe", "2026-12-02 failed", "Dec 2, 2026, call Bob"].map((x) => dayIn(x, null)), [null, null, null]);
  assert.deepEqual(["12/20/26 8:00 AM", "2026-12-02T10:00:00Z", "Dec 2, 2026", "2 Dec 2026", "5/5/78"].map((x) => dayIn(x, null)), ["2026-12-20", "2026-12-02", "2026-12-02", "2026-12-02", "1978-05-05"]);
  const ont = ontologyOf(IN);
  for (const x of ["5 10", "0x1F", "1e3"]) assert.match(ownValue("machine", "hours", x, ont).say, /is a number/, x);
  assert.deepEqual(ownValue("machine", "hours", "1,200", ont), { v: 1200 });
});

test("a change proposed before a new name is not kept on another thing that took the old one", async () => {
  const { proposalAnswer } = await import("./owner_business.js");
  const setup = { ...SETUP, renames: [{ kind: "machine", from: "press 1", name: "Line 1", at: "2026-12-21T10:00:00Z" }] };
  const p = (created_at) => ({ id: "p1", created_at, change: { action: "edit", target: { kind: "machine", key: "press 1" }, args: { property: "hours", value: "5" } } });
  assert.match(proposalAnswer({ ...IN, setup }, p("2026-12-20T10:00:00Z"), true, { day: "2026-12-22" }).say, /proposed before Line 1 got its new name/);
  assert.equal(proposalAnswer({ ...IN, setup }, p("2026-12-22T10:00:00Z"), true, { day: "2026-12-22" }).status, "kept");
});

test("who may: a role that can't change a machine is refused, and a manager who sees no costs never takes out or clears what they can't see", async () => {
  const { seatOf } = await import("./access.js");
  const setup = { ...SETUP, kinds: { ...SETUP.kinds, machine: checkKind({ ...MACHINE, properties: { ...MACHINE.properties, bought_for: { type: "number", unit: "$", means: "what it cost" } } }).kind.spec }, entered: { ...SETUP.entered, machine: [{ ...SETUP.entered.machine[0], bought_for: 61277 }] } };
  const inputs = { ...IN, setup }, warehouse = seatOf({ role: "warehouse" }), partly = seatOf({ role: "manager", sees_prices: true });
  for (const name of ["change", "take_out", "put_back"]) assert.match(actAnswer(inputs, { name, kind: "machine", key: "press 1", args: {} }, { ...DAY, seat: warehouse }).say, /owner/i, name);
  assert.doesNotMatch(businessScreen(inputs, { thing: "machine", key: "press 1" }, { seat: warehouse }), /data-act="(change|take_out)"/);
  const page = businessScreen(inputs, { thing: "machine", key: "press 1" }, { seat: partly }), seen = page.match(/name="-seen" value="([^"]+)"/)[1];
  assert.doesNotMatch(page, /61,?277|data-act="take_out"/);
  assert.match(actAnswer(inputs, { name: "take_out", kind: "machine", key: "press 1", args: {} }, { ...DAY, seat: partly }).say, /owner/i);
  const r = actAnswer(inputs, { name: "change", kind: "machine", key: "press 1", args: { "-seen": seen, machine: "Press 1", hours: "5", bought_for: "" } }, { ...DAY, seat: partly });
  assert.deepEqual([r.setup.entered.machine[0].hours, r.setup.entered.machine[0].bought_for], [5, 61277]);
});

test("a form someone else has overtaken is refused, and one just added offers the next", () => {
  const late = withSetup(sent(IN, "press 1", { hours: "400" })), seen = openForm(businessScreen(IN, { thing: "machine", key: "press 1" })).match(/name="-seen" value="([^"]+)"/)[1];
  assert.match(actAnswer(late, { name: "change", kind: "machine", key: "press 1", args: { "-seen": seen, hours: "999" } }, DAY).say, /Someone changed Press 1 since you opened this/);
  const added = actAnswer(IN, { name: "add", kind: "machine", args: { machine: "Lathe 4" } }, DAY);
  assert.equal(added.added, true);
  const page = businessScreen(withSetup(added), { ...added.shown, added: added.added });
  assert.match(page, /Add another machine/);
  assert.match(openForm(page, "add"), /name="machine" maxlength/);
  assert.doesNotMatch(businessScreen(withSetup(added), added.shown), /Add another machine/);
});
