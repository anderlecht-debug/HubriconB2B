// The screen where an owner sets up a kind of their own (lib/own_kind.js): read off their sheet or filled in by hand,
// kept, changed without losing what was entered, taken off and put back. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "./ontology.js";
import { guessKind, kindAnswer, kindScreen, typeFromName } from "./own_kind.js";
import { readSheet, sealOf } from "./own_sheet.js";
import { businessParams, businessScreen, ownSheetAnswer } from "./owner_business.js";
import { mayAsk, seatOf } from "./access.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { handleOwner } from "./owner_route.js";

const row = (line, who, when, what, code, cents, invoice) => ({ line, who, when, what, code, qty: 1, unitCents: cents, cents, invoice });
const ROWS = [row(2, "Ann's Diner", "2026-11-02", "Valve body 2in", "VB2", 4000, "1001"), row(3, "Bo's Grill", "2026-11-09", "Valve body 3in", "VB3", 6000, "1002")];
const at = (setup = {}, more = {}) => ({ rows: ROWS, files: { invoices: "invented.csv" }, setup, ...more });
const OWNER = seatOf({ role: "owner" }), DAY = { day: "2026-12-01", at: "2026-12-01T10:00:00Z", seat: OWNER };
const R = (name, type = "text", more = {}) => ({ name, type, means: "", ...more });
const FORM = { do: "keep", name: "Machine", plural: "", means: "Each machine on the shop floor.", rows: [R("Machine", "text", { key: true }), R("Hours", "number", { unit: "hours" }), R("State", "choices", { choices: "Running\nDown" }), R("Makes", "to:item"), R("Last serviced", "date"), R("Leased", "yes/no")] };
const keep = (inputs, asked = FORM) => kindAnswer(inputs, asked, DAY);
const kept = (r) => { assert.equal(r.say, undefined, r.say); assert.equal(r.ask, undefined, r.ask); return r.setup; };
/** The form as it is drawn for a kind already kept, ready to change. */
const asDrawn = (setup, id = "machine") => { const s = setup.kinds[id]; return { do: "keep", id, seal: sealOf(s), name: s.name, plural: s.plural, means: s.means,
  rows: s.order.map((p) => { const f = s.properties[p], l = (s.links ?? []).find((x) => x.by === p); return { was: p, name: p.replace(/_/g, " "), type: l ? `to:${l.to}` : f.choices ? "choices" : f.type, unit: f.unit, choices: f.choices?.join("\n"), means: f.means, key: p === s.key }; }) }; };
const WITH = () => ({ ...kept(keep(at())), entered: { machine: [{ machine: "Press 1", hours: 310, state: "Running", makes: "Valve body 2in", day: "2026-11-01", by: "action" }, { machine: "Press 2", day: "2026-11-01", by: "action" }] } });
const guess = (text, name = "floor.xlsx", inputs = at()) => guessKind([].concat(text).map((t, i) => (typeof t === "string" ? { name: `Sheet${i + 1}`, text: t } : t)), ontologyOf(inputs), { name });
const typesOf = (d) => Object.fromEntries(d.rows.map((r) => [r.name, r.type]));

test("a form filled in by hand is a kind on the map, with its links and its choices", () => {
  const r = keep(at()), setup = kept(r), ont = ontologyOf(at({ ...WITH() }));
  assert.equal(r.said, "Machines are on your map now.");
  assert.deepEqual(setup.kinds.machine.order, ["machine", "hours", "state", "makes", "last_serviced", "leased"]);
  assert.equal(setup.kinds.machine.key, "machine");
  assert.equal(setup.kinds.machine.properties.hours.unit, "hours");
  assert.deepEqual(setup.kinds.machine.properties.state.choices, ["Running", "Down"]);
  assert.equal(ont.linked(ont.get("machine", "press 1"), "machine__makes")[0].item, "Valve body 2in");
  assert.equal(r.log.what, "kind_added");
  assert.match(businessScreen(at(setup), { thing: "machine" }), /Change what you keep/);
});

test("the order things were set up in holds when the database gives them back in another", () => {
  const s = kept(keep(at())), shuffled = { ...s, kinds: { machine: { ...s.kinds.machine, properties: Object.fromEntries(Object.entries(s.kinds.machine.properties).reverse()) } } };
  assert.deepEqual(Object.keys(ontologyOf(at(shuffled)).kinds.machine.fields), s.kinds.machine.order);
  assert.equal(keep(at(shuffled), asDrawn(s)).say, "Nothing here is different yet.");
});

test("what the form leaves out is asked for in the owner's words", () => {
  const no = (more, says) => assert.match(keep(at(), { ...FORM, ...more }).say, says);
  no({ name: "" }, /what you call one/);
  no({ means: " " }, /what a machine is/);
  no({ rows: [] }, /at least one thing/);
  no({ rows: [R("Machine")] }, /which line names each machine/);
  no({ rows: [R("", "text", { key: true })] }, /what names each machine/);
  no({ rows: [R("Hours", "number", { key: true })] }, /is words/);
  no({ rows: [...FORM.rows, R("hours")] }, /both called hours/);
  no({ rows: [...FORM.rows, R("Shift", "choices", { choices: "Day" })] }, /Write the list shift/);
  no({ rows: [...FORM.rows, R("", "number", { unit: "tons" })] }, /has no name/);
  no({ rows: [...FORM.rows, R("Mold", "to:mold")] }, /Mold names something that isn't on your map any more/);
  no({ rows: [...FORM.rows, R("Day")] }, /something fuller/);
  no({ name: "Customer" }, /already/);
  no({ name: "Buyer", plural: "customers" }, /Customers are already on your map/);
  no({ rows: Array.from({ length: 41 }, (_, i) => R(`p${i}`)) }, /at most 40/);
  for (const bad of [{ rows: null }, { rows: [null, 3, []] }, { name: {}, rows: "x" }, { rows: [{ name: ["a"], type: {} }] }, { id: "constructor" }, { rows: [R("constructor", "text", { key: true })] }, { rows: [R("Machine", "toString", { key: true })] }]) assert.equal(typeof keep(at(), { ...FORM, ...bad }).say, "string", JSON.stringify(bad));
  assert.match(keep(at(kept(keep(at())))).say, /You already keep machines/, "a second of the same name never writes over the first");
});

test("a sheet becomes the form: what goes in each column is told from its values", () => {
  const rows = Array.from({ length: 10 }, (_, i) => `Haas ${i + 1},${i % 2 ? "VB2" : "Valve body 3in"},1/${i + 13}/2026,"1,${300 + i}",${i % 3 ? "Running" : "Down"},${i % 2 ? "Y" : "N"},$${40 + i}.50,00${i},bay ${i},`);
  const { draft: d } = guess(`Shop floor\nMachine name,Item made,Last serviced,Hours (hrs),State,Leased,Rate,Serial no,Where,Notes\n${rows.join("\n")}\nTotal,,,9999,,,,,,\n`);
  assert.deepEqual(typesOf(d), { "Machine name": "text", "Item made": "to:item", "Last serviced": "date", Hours: "number", State: "choices", Leased: "yes/no", Rate: "number", "Serial no": "text", Where: "text" });
  assert.deepEqual([d.name, d.plural, d.key], ["Machine", "Machines", 0]);
  assert.deepEqual([d.rows[3].unit, d.rows[6].unit], ["hrs", "$"]);
  assert.deepEqual(d.notes, ["Line 2 was read as the headings.", "Nothing is under Notes, so it is left out."]);
  assert.equal(d.from.lines, 10, "the total is not one of them");
});

test("a sheet with no headings, or nothing under them, is said", () => {
  assert.match(guess("12,14\n15,16\n").say, /line of headings/);
  assert.match(guess("Machine,Hours\n").say, /line of headings/);
  assert.match(guess("Machine,Hours\n,\nTotal,\n").say, /nothing under them/);
  assert.match(guess("").say, /line of headings/);
});

test("the name comes from the headings, the tab or the file, never from a word like Sheet1", () => {
  assert.equal(guess("Name,Miles\nBig red,120\nBlue,90\n", "trucks.xlsx").draft.name, "Truck");
  assert.equal(guess([{ name: "Delivery routes", text: "Name,Miles\nNorth,120\nSouth,90\n" }], "book1.xlsx").draft.name, "Delivery route");
  assert.equal(guess("Name,Miles\nBig red,120\nBlue,90\n", "Book1.xlsx").draft.name, "");
  assert.equal(guess("Day,Truck number\n1/14/2026,14\n1/14/2026,15\n").draft.rows[0].name, "Truck day", "a word Hubris keeps for itself is said more fully");
});

test("kept from a sheet, the same sheet then fills it, column for column", () => {
  const text = "Machine name,Hours (hrs),Where\nPress 1,310,bay 1\nPress 2,95,bay 2\n", { draft: d } = guess(text);
  const r = keep(at(), { do: "keep", name: d.name, plural: d.plural, means: "Each machine.", rows: d.rows.map((x, i) => ({ ...x, name: i === 2 ? "Bay" : x.name, choices: "", key: i === d.key })) });
  const got = readSheet(text, "machine", ontologyOf(at(kept(r))), { picks: r.picks });
  assert.equal(got.add.length, 2);
  assert.deepEqual(got.add[0].row, { machine_name: "Press 1", hours: 310, bay: "bay 1" });
  assert.deepEqual(got.blank, []);
});

test("a new name takes what was entered along, and a sheet kept under the old one still comes back out", () => {
  const setup0 = kept(keep(at())), text = "Machine,Hours\nPress 1,310\nPress 2,95\n", ask = { kind: "machine", name: "floor.csv", sheets: [{ text }] };
  const setup = ownSheetAnswer(at(setup0), { do: "keep", ...ask, seal: readSheet(text, "machine", ontologyOf(at(setup0))).seal }, DAY).setup;
  const f = asDrawn(setup);
  f.rows[0].name = "Tag"; f.rows[1].name = "Run hours"; f.name = "Press";
  const next = kept(keep(at(setup), f));
  assert.deepEqual(next.entered.machine.map((x) => [x.tag, x.run_hours, x.hours, x.machine]), [["Press 1", 310, undefined, undefined], ["Press 2", 95, undefined, undefined]]);
  assert.equal(next.kinds.machine.key, "tag");
  assert.deepEqual([next.kinds.machine.name, next.kinds.machine.plural], ["Press", "Presses"]);
  const out = ownSheetAnswer(at(next), { do: "out", kind: "machine", at: next.own_sheets.machine.at }, DAY);
  assert.equal(out.setup.entered.machine.length, 0, out.said);
  assert.doesNotMatch(kindScreen(at(next), ontologyOf(at(next)), { thing: "machine" }), /value="its /, "a meaning Hubris filled in is not shown as the owner's words");
  // the name the kind had first is free for another
  const other = kept(keep(at(next)));
  assert.deepEqual(Object.keys(other.kinds), ["machine", "machine_2"]);
});

test("two names swapped swap their values", () => {
  const setup = kept(keep(at(), { ...FORM, rows: [R("Machine", "text", { key: true }), R("Bay"), R("Shift")] }));
  setup.entered = { machine: [{ machine: "Press 1", bay: "2", shift: "night" }] };
  const f = asDrawn(setup);
  f.rows[1].name = "Shift"; f.rows[2].name = "Bay";
  assert.deepEqual(kept(keep(at(setup), f)).entered.machine, [{ machine: "Press 1", shift: "2", bay: "night" }]);
});

test("taking off something that is filled in asks first, keeps it out of sight, and gives it back", () => {
  const setup = WITH(), f = asDrawn(setup), less = { ...f, rows: f.rows.filter((r) => r.was !== "hours") };
  const r = keep(at(setup), less);
  assert.match(r.ask, /^Hours is filled in on 1 machine\. Take it off\?/);
  const gone = kept(keep(at(setup), { ...less, drops: r.drops }));
  assert.equal(ontologyOf(at(gone)).get("machine", "press 1").hours, undefined);
  const g = asDrawn(gone);
  assert.match(keep(at(gone), { ...g, rows: [...g.rows, R("Hours")] }).say, /What hours held before is still kept, and it doesn't read as words/);
  const back = kept(keep(at(gone), { ...g, rows: [...g.rows, R("Hours", "number", { unit: "hours" })] }));
  assert.equal(ontologyOf(at(back)).get("machine", "press 1").hours, 310);
  // and nothing else is written over it by taking its name
  g.rows.find((x) => x.was === "state").name = "Hours";
  assert.match(keep(at(gone), g).say, /What hours held is still kept under that name/);
});

test("what is filled in holds its type and what names it; a form someone else has overtaken is refused", () => {
  const setup = WITH(), change = (i, more) => { const f = asDrawn(setup); f.rows[i] = { ...f.rows[i], ...more }; return keep(at(setup), f); };
  assert.match(change(1, { type: "date" }).say, /Hours is already filled in with numbers, so it can't become days/);
  const f = asDrawn(setup);
  f.rows[0].key = false; f.rows[2].key = true;
  assert.match(keep(at(setup), f).say, /Machine is what names each machine you have kept/);
  assert.match(keep(at(setup), { ...asDrawn(setup), seal: "old" }).say, /Someone changed machines/);
  assert.match(keep(at(setup), asDrawn(setup)).say, /Nothing here is different/);
  assert.match(keep(at({}), { ...asDrawn(setup) }).say, /isn't on your map any more/);
});

test("a change that would stop a list the owner keeps is refused with the list's name", () => {
  const setup = WITH(), own = [{ name: "Busy machines", tool: { name: "Busy machines", of: "machine", where: [{ property: "hours", op: ">", value: 100 }], blocks: [{ id: "t", block: "table", show: ["machine", "hours"] }] } }];
  const f = asDrawn(setup), less = { ...f, rows: f.rows.filter((r) => r.was !== "hours") };
  assert.match(keep(at(setup, { own }), less).say, /^Your list Busy machines is built on this and would stop working or show something else, so nothing was changed\./);
  assert.match(kindAnswer(at(setup, { own }), { do: "off", id: "machine" }, DAY).say, /Busy machines/);
  f.rows[2].name = "Status";
  kept(keep(at(setup, { own }), f));
  // it would still run, and show other machines
  const swap = asDrawn(setup);
  swap.rows[1].name = "Hours run"; swap.rows.push(R("Hours", "number", { unit: "hours" }));
  assert.match(keep(at(setup, { own }), swap).say, /Busy machines/);
  const down = [{ name: "Down now", tool: { name: "Down now", of: "machine", where: [{ property: "state", op: "=", value: "Down" }], blocks: [{ id: "t", block: "table", show: ["machine"] }] } }];
  const g = asDrawn(setup);
  g.rows[2].choices = "Running\nParked";
  assert.match(keep(at(setup, { own: down }), g).say, /Down now/);
  kept(keep(at(setup, { own }), g));
});

test("a kind taken off the map comes back with everything on it", () => {
  const setup = WITH(), off = kindAnswer(at(setup), { do: "off", id: "machine" }, DAY);
  assert.equal(ontologyOf(at(off.setup)).kinds.machine, undefined);
  assert.match(kindScreen(at(off.setup), ontologyOf(at(off.setup))), /Machines \(2 kept\) came off your map/);
  const back = kindAnswer(at(off.setup), { do: "back", id: "machine" }, DAY);
  assert.equal(back.said, "Machines are back on your map, with 2 machines.");
  assert.deepEqual(back.setup.kinds, setup.kinds);
  assert.deepEqual(back.setup.kinds_off, {});
  const mold = kept(keep(at(setup), { ...FORM, name: "Mold", means: "Each mold.", rows: [R("Mold", "text", { key: true }), R("Runs on", "to:machine")] }));
  assert.match(kindAnswer(at(mold), { do: "off", id: "machine" }, DAY).say, /Molds name machines/);
});

test("a kind off the map is never written over by a new one, and goes back after what it names", () => {
  const setup = WITH(), off = (s, id) => kindAnswer(at(s), { do: "off", id }, DAY).setup;
  assert.match(keep(at(off(setup, "machine"))).say, /^You took machines off your map, and 2 machines are still kept\. Put them back/);
  // called something else before it came off: the new one is its own, empty
  const f = asDrawn(setup);
  f.name = "Press";
  const gone = off(kept(keep(at(setup), f)), "machine"), fresh = kept(keep(at(gone)));
  assert.equal(ontologyOf(at(fresh)).things("machine_2").length, 0);
  assert.equal(kindAnswer(at(fresh), { do: "back", id: "machine" }, DAY).said, "Presses are back on your map, with 2 presses.");
  const both = kept(keep(at(setup), { ...FORM, name: "Mold", means: "Each mold.", rows: [R("Mold", "text", { key: true }), R("Runs on", "to:machine")] })), away = off(off(both, "mold"), "machine");
  assert.match(kindAnswer(at(away), { do: "back", id: "mold" }, DAY).say, /Put machines back first/);
});

test("more links than a kind holds are refused, never dropped", () => {
  assert.match(keep(at(), { ...FORM, rows: [FORM.rows[0], ...Array.from({ length: 11 }, (_, i) => R(`Item ${i}`, "to:item"))] }).say, /At most 10/);
});

// [what it is, the sheet, what it is called, what names each one, { a column: what goes in it }, a note it must give]
const SHEETS = [
  ["a serial beside the name", "Machine,Serial number,Hours\nPress 1,S1,10\nPress 2,S2,20\n", "Machine", "Machine", { "Serial number": "text", Hours: "number" }],
  ["a phone and a city", "Shop,Phone,City\nNorth,555-1212,Elgin\nSouth,555-1313,Aurora\n", "Shop", "Shop", { Phone: "text" }],
  ["ids and a zip", "Mold,Part,Zip\nM1,45012,60120\nM2,45013,60505\n", "Mold", "Mold", { Part: "text", Zip: "text" }],
  ["years all different", "Machine,Year,Bought\nPress 1,1998,1999\nPress 2,2004,2005\n", "Machine", "Machine", { Year: "text", Bought: "text" }],
  ["lines counted down the side", "#,Machine,Hours\n1,Press 1,310\n2,Press 2,95\n", "Machine", "Machine", { Hours: "number" }, /# only counts the lines/],
  ["no heading over the names", ",Hours\nPress 1,310\nPress 2,95\n", "Floor", "Name", { Hours: "number" }],
  ["an average and a total under it", `Mold,Shots,Cost\n${Array.from({ length: 12 }, (_, i) => `M${i},${1000 + i},$4${i}`).join("\n")}\nAverage,1005,$45\n,12066,$546\n`, "Mold", "Mold", { Shots: "number", Cost: "number" }],
  ["headings over two rows", "Machine,Last,Hours\n,Serviced,Run\nPress 1,1/14/2026,310\nPress 2,2/20/2026,95\n", "Machine", "Machine", { "Last Serviced": "date", "Hours Run": "number" }],
  ["years for headings", "Machine,2024,2025\nPress 1,310,320\nPress 2,95,99\n", "Machine", "Machine", { "In 2024": "number" }],
  ["a word among the days", "Machine,Last serviced\nP1,1/14/2026\nP2,never\nP3,2/20/2026\n", "Machine", "Machine", { "Last serviced": "date" }, /"never" can't be read as a day, so it would be left empty\. Choose Words to keep it/],
  ["days that read either way", "Machine,Last serviced\nP1,04/01/2026\nP2,03/02/2026\n", "Machine", "Machine", { "Last serviced": "date" }, /read month first: 04\/01\/2026 is Apr 1, 2026/],
  ["a point for thousands", "Maschine,Gewicht\nP1,1.200\nP2,1.450\n", "Maschine", "Maschine", { Gewicht: "number" }, /1\.200 was read as 1\.2, not 1,200/],
  ["a loss in brackets", 'Machine,Balance\nP1,"$1,200.00"\nP2,"($300.00)"\n', "Machine", "Machine", { Balance: "number" }],
  ["a rate that is not money", "Press,Feed rate\nP1,120\nP2,140\n", "Press", "Press", { "Feed rate": "number" }],
  ["a log, one machine many times", "Machine,Date,Work\nP1,1/14/2026,Belt\nP1,2/14/2026,Oil\nP2,2/20/2026,Belt\n", "Machine", "Machine", { Date: "date" }, /Some lines have the same machine/],
  ["letters the map's names can't hold", "Máquina,Größe\nA,4\nB,5\n", "Máquina", "Máquina", { Größe: "number" }],
];
test("sheets the way shops keep them: what names each one, what goes in each column, and what it isn't sure of", () => {
  for (const [what, text, name, names, types, note] of SHEETS) {
    const { draft: d, say } = guess(text);
    assert.ok(d, `${what}: ${say}`);
    assert.deepEqual([d.name, d.rows[d.key].name], [name, names], what);
    for (const [c, t] of Object.entries(types)) assert.equal(d.rows.find((r) => r.name === c)?.type, t, `${what}: ${c}`);
    if (note) assert.match(d.notes.join(" "), note, what);
  }
  assert.equal(guess(SHEETS[13][1]).draft.rows[1].unit, "");
});

test("the line the form read as headings is the line the sheet is filled from", () => {
  const text = "ACME Tooling,Rev B,\nNbr,Hrs,Loc\nP1,4,b1\nP2,5,b2\n", { draft: d } = guess(text), names = ["Press", "Run time", "Bay"];
  const r = keep(at(), { do: "keep", name: "Press", means: "Each press.", rows: d.rows.map((x, i) => ({ ...x, name: names[i], choices: "", key: i === d.key })) });
  const got = readSheet(text, "press", ontologyOf(at(kept(r))), { picks: r.picks, head: d.from.head });
  assert.deepEqual(got.add.map((x) => x.row), [{ press: "P1", run_time: 4, bay: "b1" }, { press: "P2", run_time: 5, bay: "b2" }]);
});

test("only the owner and a manager who sees costs and prices sets one up", () => {
  const sales = seatOf({ role: "sales", sees_prices: true });
  assert.ok(kindAnswer(at(), FORM, { ...DAY, seat: sales }).say);
  assert.equal(mayAsk(sales, "POST", "https://x.test/api/owner", { define: FORM }), false);
  assert.equal(mayAsk(seatOf({ role: "manager", sees_costs: true, sees_prices: true }), "POST", "https://x.test/api/owner", { define: FORM }), true);
  assert.doesNotMatch(businessScreen(at(), {}, { seat: sales }), /Add a kind of your own/);
  assert.doesNotMatch(businessScreen(at(), businessParams("#business?define=1"), { seat: sales }), /data-kind-form/);
  assert.match(businessScreen(at(), businessParams("#business?define=1"), { seat: OWNER }), /data-kind-form/);
});

test("a sheet's and an owner's words are shown as words, and the screen names no word it shouldn't", () => {
  const evil = '<img src=x onerror=alert(1)>', { draft } = guess(`${evil},Hours\n"${evil}",3\nb,4\n`, `${evil}.csv`);
  const html = kindScreen(at(), ontologyOf(at()), { draft });
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(kindScreen(at(), ontologyOf(at())) + html, /\brecords?\b|[–—]/i);
});

const A = "c0000000-0000-4000-8000-00000000000a";
/** One business's door: its store, and a post as its owner. */
function door() {
  const file = (rows) => ({ name: "invented.csv", rows, at: "2026-12-01T09:00:00Z" });
  const store = memoryStore({ clients: { [A]: { setup: {}, invoices: file(ROWS) } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow", contact_name: "Ada" }], client_users: [{ user_id: "ua", client_id: A }], business_people: [] },
    { users: [{ id: "ua", email: "ada@marlow.example" }], sessions: { "tok-ua": { id: "ua", email: "ada@marlow.example" } } });
  const post = async (body) => {
    const r = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-ua", "content-type": "application/json" }, body: JSON.stringify(body) }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => new Date("2026-12-01T10:00:00Z") });
    return { status: r.status, data: await r.json() };
  };
  return { store, post };
}

test("the whole way through the owner's page: read, set up and filled", async () => {
  const { store, post } = door();
  const text = "Machine name,Hours (hrs)\nPress 1,310\nPress 2,95\n";
  const look = await post({ define: { do: "look", file: "floor.csv", sheets: [{ name: "floor", text }] } });
  assert.equal(look.status, 200, look.data.say);
  assert.match(look.data.html, /value="Machine"/);
  assert.equal((await store.inputs(A)).setup.kinds, undefined, "looking keeps nothing");
  const done = await post({ define: { do: "keep", name: "Machine", means: "Each machine.", rows: [R("Machine name", "text", { key: true, col: 0 }), R("Hours", "number", { unit: "hrs", col: 1 })] } });
  assert.deepEqual([done.status, done.data.thing, done.data.picks], [200, "machine", { machine_name: 0, hours: 1 }]);
  const fill = await post({ sheet: { do: "look", kind: "machine", name: "floor.csv", sheets: [{ text }], picks: done.data.picks } });
  assert.match(fill.data.sheet, /Add 2 machines/);
  assert.equal((await post({ define: { do: "keep", name: "" } })).status, 422);
  assert.equal((await store.recent(A)).filter((l) => l.what === "kind_added").length, 1);
});

test("a type changed after it was filled in converts every value, or says which don't read and changes nothing", () => {
  const base = kept(keep(at(), { ...FORM, rows: [R("Machine", "text", { key: true }), R("Last cleaned"), R("Hours"), R("Leased")] }));
  const rows = [["Press 1", "12/22/26", "1,200 hours", "yes"], ["Press 2", "Nov 3, 2026", "95", "no"], ["Press 3", "", "", ""]].map(([machine, last_cleaned, hours, leased]) => Object.fromEntries(Object.entries({ machine, last_cleaned, hours, leased, day: "2026-11-01", by: "action" }).filter(([, v]) => v)));
  const setup = { ...base, entered: { machine: rows } };
  const change = (types, s = setup, more = {}) => { const f = asDrawn(s); for (const [i, t] of Object.entries(types)) f.rows[i] = { ...f.rows[i], ...(typeof t === "string" ? { type: t } : t) }; return keep(at(s), { ...f, ...more }); };
  const r = change({ 1: "date", 2: { type: "number", unit: "hours" }, 3: "yes/no" }), got = kept(r).entered.machine;
  assert.deepEqual(got.map((m) => [m.last_cleaned, m.hours, m.leased]), [["2026-12-22", 1200, true], ["2026-11-03", 95, false], [undefined, undefined, undefined]]);
  assert.equal(ontologyOf(at(r.setup)).get("machine", "press 1").last_cleaned, "2026-12-22");
  // back to words is always a yes: a day is written out
  assert.deepEqual(kept(change({ 1: "text", 2: "text" }, r.setup)).entered.machine[0].last_cleaned, "Dec 22, 2026");
  // some that don't read: how many, up to three by name, and nothing changed
  const odd = { ...setup, entered: { machine: [...rows, ...["soon", "ask Jo", "never", "n/a"].map((last_cleaned, i) => ({ machine: `P${i}`, last_cleaned }))] } };
  assert.equal(change({ 1: "date" }, odd).say, 'Last cleaned is already filled in with words, so it can\'t become days: 4 of 6 can\'t be read as a day ("soon" on P0, "ask Jo" on P1 and "never" on P2, and 1 more). Nothing was changed. Correct them first, or add another with a new name instead.');
  // days that read either way are asked about, and a yes keeps them
  const either = { ...setup, entered: { machine: [{ machine: "Press 1", last_cleaned: "3/4/26" }] } }, asks = change({ 1: "date" }, either);
  assert.match(asks.ask, /Last cleaned would become days, read month first: 3\/4\/26 is Mar 4, 2026\. Is that right\?/);
  assert.equal(kept(change({ 1: "date" }, either, { drops: asks.drops })).entered.machine[0].last_cleaned, "2026-03-04");
  // one taken out is held to it too, and goes back as the new type
  const out = { ...setup, taken_out: { machine: [{ row: { machine: "Old", last_cleaned: "1/20/26" }, at: "2026-11-02" }] } };
  assert.equal(kept(change({ 1: "date" }, out)).taken_out.machine[0].row.last_cleaned, "2026-01-20");
  assert.equal(kept(change({ 1: { name: "Cleaned on" } }, out)).taken_out.machine[0].row.cleaned_on, "1/20/26", "and to a new name");
});

test("what goes in a property is told by its name where the name says it, and left open where it doesn't", () => {
  const says = { date: ["Last cleaned", "last serviced", "Permit expires", "next due", "Last PM", "Calibration due", "Date bought", "Date of last service", "Warranty ends", "Good until", "Last oil change"],
    number: ["hours run", "Miles", "cost", "Unit cost", "Monthly rent", "How many cavities", "Days since service", "Hours at last service", "Weight"], "yes/no": ["Leased?", "Is leased", "Leased", "Has a lift gate"] };
  for (const [type, names] of Object.entries(says)) for (const x of names) assert.equal(typeFromName(x), type, x);
  for (const x of ["Machine", "Status", "Last operator", "Last serviced by", "Last name", "Last order", "Next job", "Runs on", "Mounted on", "Cost center", "Price list", "Part number", "Date code", "Shop hours", "Hours of operation", "Rent due", "Update", "Up to date", "Year", "Paid", "Location", "", null, {}, "Permit"]) assert.equal(typeFromName(x), null, String(x));
  // a row that says no type is read by its name; one the owner chose is theirs, and what names each one is words
  const s = kept(keep(at(), { ...FORM, rows: [{ name: "Hours", key: true }, { name: "Last cleaned" }, { name: "Miles", type: "text" }, { name: "Notes" }] })).kinds.machine.properties;
  assert.deepEqual(Object.values(s).map((f) => f.type), ["text", "date", "text", "text"]);
});

test("a column of people is never closed into a list, by its heading or by the names under it", () => {
  const sheet = (heading, xs) => guess(`Machine,${heading}\n${Array.from({ length: 12 }, (_, i) => `M${i},${xs[i % xs.length]}`).join("\n")}\n`).draft.rows[1].type;
  assert.equal(sheet("State", ["Running", "Down", "Waiting"]), "choices");
  assert.equal(sheet("Operator", ["A crew", "B crew"]), "text");
  assert.equal(sheet("Serviced by", ["Acme", "Beta"]), "text");
  assert.equal(sheet("On it", ["Jose", "Maria", "Dwayne"]), "text");
  assert.equal(sheet("On it", ["J. Smith", "R. Patel"]), "text");
  assert.equal(sheet("Bay", ["North", "South"]), "choices");
});

test("the form says a or an as people do", () => {
  assert.match(keep(at(), { ...FORM, name: "Oven", means: "" }).say, /Say what an oven is/);
  assert.match(keep(at(), { ...FORM, name: "Unit", means: "" }).say, /Say what a unit is/);
});

test("through the owner's own door: a change is kept once, says where the thing is now, and a second person's save is not lost", async () => {
  const { store, post } = door();
  await post({ define: FORM });
  const add = await post({ act: { name: "add", kind: "machine", args: { machine: "Press 1" } } });
  assert.match(add.data.html, /Add another machine/);
  assert.equal(add.data.at, "#business?thing=machine&key=press+1");
  const seen = add.data.html.match(/name="-seen" value="([^"]+)"/)[1];
  const named = await post({ act: { name: "change", kind: "machine", key: "press 1", args: { "-seen": seen, machine: "Press A", hours: "12" } } });
  assert.deepEqual([named.status, named.data.at], [200, "#business?thing=machine&key=press+a"]);
  assert.deepEqual([(await store.inputs(A)).setup.entered.machine[0].machine, (await store.recent(A)).filter((l) => l.what === "action_taken").length], ["Press A", 2]);
  // two at once: both are kept
  await Promise.all(["Lathe", "Mill"].map((machine) => post({ act: { name: "add", kind: "machine", args: { machine } } })));
  assert.deepEqual((await store.inputs(A)).setup.entered.machine.map((m) => m.machine).sort(), ["Lathe", "Mill", "Press A"]);
});
