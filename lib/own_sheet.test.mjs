// A kind of the business's own filled from the sheet the owner keeps (lib/own_sheet.js): read and shown first, kept on a
// yes, and taken back out. Every business, machine and figure is invented.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkKind, ontologyOf, MAX_OWN_THINGS } from "./ontology.js";
import { readSheet, sheetView } from "./own_sheet.js";
import { actAnswer, businessScreen, ownSheetAnswer } from "./owner_business.js";
import { mayAsk, seatOf } from "./access.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { handleOwner } from "./owner_route.js";

const row = (line, who, when, what, code, cents, invoice) => ({ line, who, when, what, code, qty: 1, unitCents: cents, cents, invoice });
const ROWS = [row(2, "Ann's Diner", "2026-11-02", "Valve body 2in", "VB2", 4000, "1001"), row(3, "Bo's Grill", "2026-11-09", "Valve body 3in", "VB3", 6000, "1002")];
const MACHINE = checkKind({ name: "Machine", means: "Each machine on the shop floor.",
  properties: { machine: { type: "text", means: "its name on the floor" }, makes: { type: "text", means: "the item it makes" }, serviced: { type: "date", means: "the last day it was serviced" },
    hours: { type: "number", unit: "hours", means: "hours run since" }, state: { type: "text", means: "running or down", choices: ["running", "down"] }, leased: { type: "yes/no", means: "whether it is leased" } },
  links: [{ by: "makes", to: "item", says: "makes", back: "is made on" }] }).kind.spec;
const at = (entered = {}, more = {}) => ({ rows: ROWS, files: { invoices: "invented.csv" }, setup: { kinds: { machine: MACHINE }, entered, ...more } });
const PRESS = { machine: "Press 1", makes: "Valve body 2in", hours: 310, state: "running", day: "2026-11-01", by: "action" };
const read = (text, inputs = at(), picks = null) => readSheet(text, "machine", ontologyOf(inputs), { picks });
const OWNER = seatOf({ role: "owner" });
const ASK = { kind: "machine", name: "floor.xlsx" };
const DAY = { day: "2026-12-01", at: "2026-12-01T10:00:00Z", seat: OWNER };
const keep = (inputs, text, extra = {}) => ownSheetAnswer(inputs, { do: "keep", ...ASK, sheets: [{ text }], seal: readSheet(text, "machine", ontologyOf(inputs), { picks: extra.picks }).seal, ...extra }, DAY);

test("a sheet's own headings are read: a title above them, a unit, a word like name, and values as people write them", () => {
  const text = 'Shop floor,,,,,,\nMachine Name,Item made,Serviced date,Hours (hours),State,Leased?,Paint\nHaas VF-2,VB2,10/3/2026,"1,310 hours",Running,Y,grey\nPress 9,Valve body 3in,Nov 3 2026,n/a,DOWN,,\n';
  assert.equal(read(text).cols.makes, undefined, "a heading in other words is the owner's to say");
  const all = read(text, at(), { makes: "1" });
  assert.deepEqual(all.add.map((a) => a.row), [
    { machine: "Haas VF-2", makes: "Valve body 2in", serviced: "2026-10-03", hours: 1310, state: "running", leased: true },
    { machine: "Press 9", makes: "Valve body 3in", serviced: "2026-11-03", state: "down" }], "a code names its item, and an empty box says nothing");
  assert.deepEqual([all.blank, all.left], [[], [{ line: 1, say: "is above the headings: Shop floor" }]]);
});

test("what can't be read is left empty and said; a line with no name, a total, a repeat and a second page's headings are left out and said", () => {
  const H = "Machine,Makes,Serviced,Hours,State,Leased\n";
  const got = read(`${H}Press 1,Gear,soon,"1,5",parked,maybe\n,VB2,,,,\nPress 1,,,,,\n${H}Total,,,310,,\n`);
  assert.deepEqual(got.add.map((a) => a.row), [{ machine: "Press 1" }]);
  assert.deepEqual(got.blank.map((b) => [b.line, b.p]), [[2, "makes"], [2, "serviced"], [2, "hours"], [2, "state"], [2, "leased"]]);
  assert.match(got.blank[0].say, /not an item in your business/);
  assert.deepEqual(got.left.map((l) => l.line), [3, 4, 5, 6]);
  assert.match(got.left[1].say, /names Press 1 again, after line 2/);
});

test("dates written day first are read so and said; a column that is both ways is left empty, never guessed", () => {
  const day = read("Machine,Serviced\nA,25/03/2026\nB,03/04/2026\n");
  assert.deepEqual(day.add.map((a) => a.row.serviced), ["2026-03-25", "2026-04-03"]);
  assert.match(day.notes[0], /day first/);
  const both = read("Machine,Serviced\nA,25/03/2026\nB,03/25/2026\nC,2026-03-25\n");
  assert.deepEqual(both.add.map((a) => a.row.serviced), [undefined, undefined, "2026-03-25"]);
  assert.equal(both.blank.length, 2);
});

test("with no column for the name nothing is read and it asks; two columns that fit alike are left for the owner", () => {
  const got = read("Equipment,Serviced\nHaas,2026-01-02\n");
  assert.equal(got.asks, "machine");
  assert.match(sheetView(got, "machine", ontologyOf(at()), { name: "x.csv" }), /Which column says the name of each machine\?/);
  assert.equal(read("Equipment,Serviced\nHaas,2026-01-02\n", at(), { machine: "0" }).add[0].row.machine, "Haas");
  const two = read("Machine,Serviced date,Date serviced\nHaas,2026-01-02,2026-02-02\n");
  assert.equal(two.cols.serviced, undefined);
  assert.equal(read("only one line").say, "That sheet has no lines under its headings.");
  assert.match(readSheet("a\nb", "customer", ontologyOf(at())).say, /kind of your own/);
  assert.match(readSheet("a\nb", "constructor", ontologyOf(at())).say, /kind of your own/);
});

test("a look keeps nothing; a yes keeps what was shown, each citing its line, and the sheet comes back out whole", () => {
  const inputs = at({ machine: [PRESS] }), text = "Machine,Hours,State\nPress 1,400,\nHaas,12,down\n";
  const look = ownSheetAnswer(inputs, { do: "look", ...ASK, sheets: [{ text }] }, DAY);
  assert.match(look.sheet, /1 machine to add, 1 machine already here with something different\. Nothing is kept until you say so\./);
  assert.match(look.sheet, /hours from 310 to 400/);
  assert.equal(look.setup, undefined);
  const r = keep(inputs, text);
  assert.equal(r.said, "Kept from floor.xlsx: 1 machine added, 1 machine changed. One box was empty in the sheet, so what Press 1 said there stays. Clear it on its own page.");
  assert.deepEqual([r.log.what, r.log.detail.added, r.log.detail.changes], ["sheet_kept", 1, 1]);
  const after = { ...inputs, setup: r.setup }, ont = ontologyOf(after);
  assert.deepEqual([ont.get("machine", "Press 1").hours, ont.get("machine", "Press 1").state], [400, "running"], "an empty box leaves what is kept");
  assert.deepEqual(ont.source(ont.get("machine", "Haas")).lines, [{ line: 3 }]);
  assert.equal(ont.source(ont.get("machine", "Haas")).sheet, "floor.xlsx");
  assert.match(businessScreen(after, { thing: "machine" }), /Last filled from floor\.xlsx/);
  // the database gives a kept thing back with its properties in another order
  const back = { ...after, setup: JSON.parse(JSON.stringify(r.setup), (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v)) };
  const out = ownSheetAnswer(back, { do: "out", kind: "machine", at: DAY.at }, DAY);
  assert.equal(out.said, "floor.xlsx: 1 machine taken out, 1 machine put back as before.");
  assert.deepEqual(ontologyOf({ ...inputs, setup: out.setup }).things("machine").map((m) => [m.machine, m.hours]), [["Press 1", 310]]);
  assert.equal(ownSheetAnswer({ ...inputs, setup: out.setup }, { do: "out", kind: "machine", at: DAY.at }, DAY).say, "There is no sheet here to take back out.");
});

test("what was changed by hand after the sheet stays when the sheet comes out", () => {
  const r = keep(at({ machine: [PRESS] }), "Machine,Hours,State\nPress 1,400,down\nHaas,12,down\nMazak,5,down\n");
  let inputs = { ...at(), setup: r.setup };
  for (const [key, value] of [["press 1", "running"], ["haas", "running"]]) inputs = { ...inputs, setup: actAnswer(inputs, { name: "edit", kind: "machine", key, args: { property: "state", value } }, DAY).setup };
  const out = ownSheetAnswer(inputs, { do: "out", kind: "machine", at: DAY.at }, DAY);
  assert.deepEqual(ontologyOf({ ...inputs, setup: out.setup }).things("machine").map((m) => [m.machine, m.hours, m.state]), [["Press 1", 310, "running"], ["Haas", 12, "running"]]);
  assert.match(out.said, /1 machine taken out, 2 machines changed by hand since, where your change stays/);
});

test("a yes keeps only what the owner saw, and the changes only while they are ticked", () => {
  const inputs = at({ machine: [PRESS] }), text = "Machine,Hours\nPress 1,400\nHaas,12\n";
  const seal = read(text, inputs).seal;
  const moved = at({ machine: [{ ...PRESS, hours: 350 }] });
  const r = ownSheetAnswer(moved, { do: "keep", ...ASK, sheets: [{ text }], seal }, DAY);
  assert.match(r.say, /Something changed since/);
  assert.match(r.sheet, /from 350 to 400/);
  assert.equal(r.setup, undefined);
  assert.deepEqual(keep(inputs, text, { change: false }).setup.entered.machine.map((m) => m.hours), [310, 12]);
  assert.match(keep(inputs, "Machine,Hours\nPress 1,400\n", { change: false }).say, /nothing here to keep/);
});

test("no more than there is room for, and the owner is told how many did not fit", () => {
  const full = at({ machine: Array.from({ length: MAX_OWN_THINGS - 2 }, (_, i) => ({ machine: `M${i}`, day: "2026-11-01" })) });
  const got = read("Machine\nA\nB\nC\nM1\n", full);
  assert.deepEqual([got.add.length, got.over, got.same], [2, 1, 1]);
  assert.match(sheetView(got, "machine", ontologyOf(full), { name: "x" }), /<p class="fs-say">1 more won&#39;t fit/);
});

test("a name typed in the sheet is words on the page, never a tag", () => {
  const text = 'Machine,Makes,<b>x</b>\n<img src=x onerror=1>,<i>gear</i>,1\n';
  const html = ownSheetAnswer(at(), { do: "look", kind: "machine", name: "<u>f</u>", sheets: [{ text }] }, DAY).sheet;
  assert.doesNotMatch(html, /<img|<u>|<i>gear|<b>x/);
});

test("only a seat that sees everything fills from a sheet; another is refused and shown no button", () => {
  const sales = seatOf({ role: "sales", sees_prices: true }), blind = seatOf({ role: "manager", sees_prices: true });
  const url = "https://www.hubricon.com/api/owner";
  assert.equal(mayAsk(sales, "POST", url, { sheet: {} }), false);
  assert.equal(mayAsk(blind, "POST", url, { sheet: {} }), false);
  assert.equal(mayAsk(seatOf({ role: "manager", sees_prices: true, sees_costs: true }), "POST", url, { sheet: {} }), true);
  for (const seat of [sales, blind]) {
    assert.ok(ownSheetAnswer(at(), { do: "look", ...ASK, sheets: [{ text: "Machine\nA\n" }] }, { ...DAY, seat }).say);
    assert.doesNotMatch(businessScreen(at(), { thing: "machine" }, { seat }), /data-own-sheet/);
  }
  assert.match(businessScreen(at(), { thing: "machine" }), /data-own-sheet="machine"/);
});

// what a second reader found by trying to break it, 2026-12-22
test("a heading that only holds the word is never taken: hours down is not hours, not leased is not leased", () => {
  const got = read("Machine,Not leased,Hours down,Machine type\nHaas,yes,3,Mill\n");
  assert.deepEqual(got.cols, { machine: 0 });
  const html = sheetView(got, "machine", ontologyOf(at()), { name: "x" });
  assert.match(html, /Not used: Not leased, Hours down, Machine type\. If one of them is the makes, the serviced, the hours, the state or the leased, say so here\./);
  assert.match(html, /<details class="fs-cols" open>/);
  assert.match(sheetView(read("Machine,Run\nHaas,3\n", at(), { hours: "1" }), "machine", ontologyOf(at()), { name: "x" }), /Hours <span class="fs-from">from Run<\/span>/, "the sheet's own heading shows beside the property it fills");
});

test("no line goes missing without a word: those above the headings, a second table, a sheet with no headings", () => {
  const two = read("Machine,Hours\nHaas,3\nMazak,4\n\nMachine,Hours,State\nOkuma,5,down\n");
  assert.deepEqual([two.add.map((a) => a.row.machine), two.left.map((l) => l.line), two.lines], [["Okuma"], [1, 2, 3], 4]);
  const none = read("Haas,3\nMazak,4\n", at(), { machine: "0", hours: "1" });
  assert.match(none.notes[0], /Line 1 was read as the headings: Haas, 3\./);
  const title = read("Machine,,\nMachine,Run,Status\nHaas,3,up\n");
  assert.deepEqual([title.headings, title.add.map((a) => a.row.machine)], [["Machine", "Run", "Status"], ["Haas"]], "a title that is the kind's own name is not the headings");
});

test("a line with only a name, or that reads like a total or a note, waits for the owner's tick, and every line can be read before the yes", () => {
  const text = `Machine,Hours\nBAY 1,\n${Array.from({ length: 40 }, (_, i) => `Lathe ${i},${i}`).join("\n")}\nTotal hours,780\nPrinted by Sam on 3/1/2026,\n`;
  const got = read(text);
  assert.deepEqual([got.add.length, got.maybe.map((m) => m.row.machine)], [40, ["BAY 1", "Total hours", "Printed by Sam on 3/1/2026"]]);
  const look = (more) => ownSheetAnswer(at(), { do: "look", ...ASK, sheets: [{ text }], ...more }, DAY).sheet;
  assert.match(look(), /Add 40 machines</);
  assert.match(look({ maybe: true }), /Add 43 machines</);
  for (let i = 0; i < 40; i++) assert.ok(look().includes(`<td>Lathe ${i}</td>`), `Lathe ${i} can be read`);
  assert.equal(keep(at(), text).setup.entered.machine.length, 40);
  assert.equal(keep(at(), text, { maybe: true }).setup.entered.machine.length, 43);
});

test("a workbook's sheets: the one that names the most of the kind is read, the others are named, and the owner can turn to them", () => {
  const sheets = [{ name: "Repairs", text: "Date,Vendor,Amount\n2026-01-02,Bob,3\n2026-01-03,Bob,4\n" }, { name: "Floor", text: "Machine,Hours\nHaas,3\n" }];
  const ask = (more) => ownSheetAnswer(at(), { kind: "machine", name: "shop.xlsx", sheets, ...more }, DAY);
  const html = ask({ do: "look" }).sheet;
  assert.match(html, /This file has 2 sheets, and only this one is read/);
  assert.match(html, /<option value="0">Repairs<\/option><option value="1" selected>Floor<\/option>/);
  assert.match(html, /1 machine to add/);
  assert.match(ask({ do: "look", which: 0 }).sheet, /Which column says the name/);
  const seal = html.match(/data-seal="([^"]+)"/)[1];
  assert.equal(ask({ do: "keep", seal }).said, "Kept from shop.xlsx, Floor: 1 machine added.");
});

test("a year of two digits is read as Excel reads it; a number nobody can be sure of is left empty, and one in brackets is a loss; a stray line does not turn the dates round", () => {
  assert.deepEqual(read("Machine,Serviced\nA,3/4/98\nB,3/4/26\nC,5-Jun-85\nD,1972-02-29\n").add.map((a) => a.row.serviced), ["1998-03-04", "2026-03-04", "1985-06-05", "1972-02-29"]);
  const odd = read('Machine,Hours\nA,5 10\nB,1e3\nC,0x1F\nD,12%\nE,(45)\nF,"1,310.5"\nG,-3\n');
  assert.deepEqual([odd.blank.length, odd.add.map((a) => a.row.hours).filter((x) => x != null)], [4, [-45, 1310.5, -3]]);
  assert.deepEqual(read("Machine,Serviced\nA,3/4/2026\n,31/12/2026\nTotal by,31/12/2026\n").add.map((a) => a.row.serviced), ["2026-03-04"]);
});

test("a very long sheet is read, and only what fits is offered", () => {
  const got = read(`Machine\n${Array.from({ length: 140000 }, (_, i) => `M${i}`).join("\n")}\n`);
  assert.deepEqual([got.add.length, got.over], [MAX_OWN_THINGS, 140000 - MAX_OWN_THINGS]);
});

test("the button takes out the sheet it was drawn for, never one kept since", () => {
  const first = keep(at(), "Machine\nHaas\n"), after = { ...at(), setup: first.setup };
  const text = "Machine\nMazak\n", second = ownSheetAnswer(after, { do: "keep", kind: "machine", name: "b.csv", sheets: [{ text }], seal: read(text, after).seal }, { ...DAY, at: "2026-12-01T11:00:00Z" });
  const now = { ...at(), setup: second.setup };
  assert.match(ownSheetAnswer(now, { do: "out", kind: "machine", at: DAY.at }, DAY).say, /b\.csv was kept since you opened this page/);
  assert.match(businessScreen(now, { thing: "machine" }), /data-at="2026-12-01T11:00:00Z"/);
});

test("the browser script answers every control the sheet draws", () => {
  const script = readFileSync(new URL("../assets/own-sheet.js", import.meta.url), "utf8");
  const inputs = at({ machine: [PRESS] }), text = "Machine,Hours\nPress 1,400\nHaas,12\n";
  const drawn = ownSheetAnswer(inputs, { do: "look", ...ASK, sheets: [{ text }] }, DAY).sheet + businessScreen({ ...inputs, setup: keep(inputs, text).setup }, { thing: "machine" });
  const controls = new Set([...drawn.matchAll(/data-own-sheet[a-z-]*/g)].map((m) => m[0]));
  assert.ok(controls.size >= 8);
  for (const c of controls) assert.ok(script.includes(`[${c}]`), c);
});

test("through the owner's own door: looked at, kept, logged once, and a business never touches another's", async () => {
  const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
  const file = (rows) => ({ name: "sales.csv", rows, at: "2026-11-30T08:00:00Z" });
  const setup = { ...at().setup, business: "Marlow", steps: { opened_at: "2026-10-01T00:00:00Z" } };
  const store = memoryStore({ clients: { [A]: { setup, invoices: file(ROWS) }, [B]: { setup, invoices: file(ROWS) } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow", contact_name: "Ada" }, { id: B, company_name: "Other", contact_name: "Olu" }], client_users: [{ user_id: "ua", client_id: A }], business_people: [] },
    { users: [{ id: "ua", email: "ada@marlow.example" }], sessions: { "tok-ua": { id: "ua", email: "ada@marlow.example" } } });
  const post = async (sheet) => {
    const r = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-ua", "content-type": "application/json" }, body: JSON.stringify({ sheet }) }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => new Date("2026-12-01T10:00:00Z") });
    return { status: r.status, body: await r.json() };
  };
  const text = "Machine,Hours\nHaas,12\n", look = await post({ do: "look", ...ASK, sheets: [{ text }] });
  assert.equal(look.status, 200);
  assert.equal((await store.inputs(A)).setup.entered.machine, undefined);
  const seal = look.body.sheet.match(/data-seal="([^"]+)"/)[1];
  assert.equal((await post({ do: "keep", ...ASK, sheets: [{ text }], seal: "other" })).status, 409);
  const kept = await post({ do: "keep", ...ASK, sheets: [{ text }], seal });
  assert.deepEqual([kept.status, kept.body.said], [200, "Kept from floor.xlsx: 1 machine added."]);
  assert.equal((await store.inputs(A)).setup.entered.machine[0].hours, 12);
  assert.equal((await store.inputs(B)).setup.entered.machine, undefined);
  assert.deepEqual((await store.recent(A)).filter((l) => l.what === "sheet_kept").length, 1);
  assert.equal((await post({ do: "keep", ...ASK, sheets: [{ text }], seal })).status, 409, "the same yes twice is not kept twice");
  assert.equal((await post({ do: "look", kind: { a: 1 }, sheets: [1, null] })).status, 422);
});

test("words a list doesn't have yet are named and offered in one tick, off until it is ticked, and only what is kept goes on the list", () => {
  const text = "Machine,State\nHaas,waiting on parts\nMazak,Down\nLathe,waiting on parts\nTotal,odd\n", inputs = at({ machine: [PRESS] });
  const look = (more = {}) => ownSheetAnswer(inputs, { do: "look", ...ASK, sheets: [{ text }], ...more }, DAY).sheet;
  assert.match(look(), /<input type="checkbox" data-own-sheet-grow> Add &quot;waiting on parts&quot; to the list for state/);
  assert.match(look(), /Line 2, state: "waiting on parts" is not one of running, down/);
  assert.match(look({ grow: true }), /data-own-sheet-grow checked/);
  assert.doesNotMatch(look({ grow: true }), /is not one of/);
  const seal = look({ grow: true }).match(/data-seal="([^"]+)"/)[1], yes = ownSheetAnswer(inputs, { do: "keep", ...ASK, sheets: [{ text }], seal, grow: true }, DAY);
  assert.deepEqual(yes.setup.kinds.machine.properties.state.choices, ["running", "down", "waiting on parts"]);
  assert.deepEqual(yes.setup.entered.machine.map((m) => m.state), ["running", "waiting on parts", "down", "waiting on parts"]);
  assert.equal(yes.said, "Kept from floor.xlsx: 3 machines added. \"waiting on parts\" is on the list for state now.");
  assert.deepEqual(yes.log.detail.listed, { state: ["waiting on parts"] });
  // not ticked, the list stays as it was and the box is left empty; a yes to one is no yes to the other
  const no = keep(inputs, text);
  assert.deepEqual(no.setup.kinds, inputs.setup.kinds);
  assert.equal(no.setup.entered.machine[1].state, undefined);
  assert.match(ownSheetAnswer(inputs, { do: "keep", ...ASK, sheets: [{ text }], seal }, DAY).say, /Something changed/);
  // more new words than a list holds are not a list
  const many = `Machine,State\n${Array.from({ length: 25 }, (_, i) => `M${i},note ${i}`).join("\n")}\n`;
  assert.doesNotMatch(ownSheetAnswer(inputs, { do: "look", ...ASK, sheets: [{ text: many }] }, DAY).sheet, /data-own-sheet-grow/);
});

test("one taken out by hand that the sheet still lists is said before it is added again", () => {
  const inputs = at({ machine: [PRESS] }), out = actAnswer(inputs, { name: "take_out", kind: "machine", key: "press 1", args: {} }, DAY);
  const { sheet } = ownSheetAnswer({ ...inputs, setup: out.setup }, { do: "look", ...ASK, sheets: [{ text: "Machine,Hours\nPress 1,400\n" }] }, DAY);
  assert.match(sheet, /Press 1 is in this sheet and was taken out here before\./);
});

test("a sheet still comes back out after one of its things is named again", () => {
  const first = { ...at(), setup: keep(at(), "Machine,Hours\nHaas,12\nMazak,9\n").setup };
  const page = businessScreen(first, { thing: "machine", key: "haas" }), seen = page.match(/name="-seen" value="([^"]+)"/)[1];
  const named = actAnswer(first, { name: "change", kind: "machine", key: "haas", args: { "-seen": seen, machine: "Haas VF-2" } }, DAY);
  const out = ownSheetAnswer({ ...first, setup: named.setup }, { do: "out", kind: "machine", at: DAY.at }, DAY);
  assert.deepEqual(out.setup.entered.machine.map((m) => m.machine), ["Haas VF-2"], "changed by hand, so it stays");
  assert.match(out.said, /1 machine taken out, 1 machine changed by hand since/);
});

test("a box left empty in the sheet clears nothing, and both the look and the yes say which stayed as they were", () => {
  const inputs = at({ machine: [PRESS] }), text = "Machine,Makes,Hours,State\nPress 1,,,down\nPress 2,VB2,,running\n";
  assert.deepEqual(read(text, inputs).stays, [{ line: 2, title: "Press 1", ps: [{ p: "makes", v: "Valve body 2in" }, { p: "hours", v: 310 }] }], "a new one has nothing that could stay");
  const look = ownSheetAnswer(inputs, { do: "look", ...ASK, sheets: [{ text }] }, DAY); assert.match(look.sheet, /Empty in this sheet, so what is kept stays/); assert.match(look.sheet, /<b>Press 1<\/b>: makes stays Valve body 2in; hours stays 310/);
  const yes = keep(inputs, text); assert.match(yes.said, /2 boxes were empty in the sheet, so what Press 1 said there stays\./); assert.equal(yes.setup.entered.machine[0].hours, 310); assert.equal(yes.setup.entered.machine[0].state, "down");
  assert.doesNotMatch(keep(at(), "Machine,Hours\nPress 3,\nPress 4,12\n", { maybe: true }).said, /empty/);
});
