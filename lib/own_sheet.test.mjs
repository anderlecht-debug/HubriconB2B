// A kind of the business's own filled from the sheet the owner keeps (lib/own_sheet.js): read and shown first, kept on a
// yes, and taken back out. Every business, machine and figure is invented.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkKind, ontologyOf, MAX_OWN_THINGS } from "./ontology.js";
import { readSheet, sheetView } from "./own_sheet.js";
import { actAnswer, businessScreen, sheetAnswer } from "./owner_business.js";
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
const keep = (inputs, text, extra = {}) => sheetAnswer(inputs, { do: "keep", ...ASK, text, seal: readSheet(text, "machine", ontologyOf(inputs), { picks: extra.picks }).seal, ...extra }, DAY);

test("a sheet's own headings are read: a title above them, a unit, a word like name, and values as people write them", () => {
  const got = read('Shop floor,,,,,\nMachine Name,Item made,Last Serviced,Run Hours (hours),State,Leased?,Paint\nHaas VF-2,VB2,10/3/2026,"1,310 hours",Running,Y,grey\nPress 9,Valve body 3in,Nov 3 2026,n/a,DOWN,,\n');
  assert.deepEqual(got.headings.filter((_, i) => !Object.values(got.cols).includes(i)), ["Item made", "Paint"]);
  const all = read('Machine Name,Item made,Last Serviced,Run Hours (hours),State,Leased?\nHaas VF-2,VB2,10/3/2026,"1,310 hours",Running,Y\nPress 9,Valve body 3in,Nov 3 2026,n/a,DOWN,\n', at(), { makes: "1" });
  assert.deepEqual(all.add.map((a) => a.row), [
    { machine: "Haas VF-2", makes: "Valve body 2in", serviced: "2026-10-03", hours: 1310, state: "running", leased: true },
    { machine: "Press 9", makes: "Valve body 3in", serviced: "2026-11-03", state: "down" }], "a code names its item, and an empty box says nothing");
  assert.deepEqual([all.blank, all.left], [[], []]);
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
  const two = read("Machine,Serviced by us,Serviced by them\nHaas,2026-01-02,2026-02-02\n");
  assert.equal(two.cols.serviced, undefined);
  assert.equal(read("only one line").say, "That sheet has no lines under its headings.");
  assert.match(readSheet("a\nb", "customer", ontologyOf(at())).say, /kind of your own/);
  assert.match(readSheet("a\nb", "constructor", ontologyOf(at())).say, /kind of your own/);
});

test("a look keeps nothing; a yes keeps what was shown, each citing its line, and the sheet comes back out whole", () => {
  const inputs = at({ machine: [PRESS] }), text = "Machine,Hours,State\nPress 1,400,\nHaas,12,down\n";
  const look = sheetAnswer(inputs, { do: "look", ...ASK, text }, DAY);
  assert.match(look.sheet, /1 machine to add, 1 machine already here with something different\. Nothing is kept until you say so\./);
  assert.match(look.sheet, /hours from 310 to 400/);
  assert.equal(look.setup, undefined);
  const r = keep(inputs, text);
  assert.equal(r.said, "Kept from floor.xlsx: 1 machine added, 1 machine changed.");
  assert.deepEqual([r.log.what, r.log.detail.added, r.log.detail.changes], ["sheet_kept", 1, 1]);
  const after = { ...inputs, setup: r.setup }, ont = ontologyOf(after);
  assert.deepEqual([ont.get("machine", "Press 1").hours, ont.get("machine", "Press 1").state], [400, "running"], "an empty box leaves what is kept");
  assert.deepEqual(ont.source(ont.get("machine", "Haas")).lines, [{ line: 3 }]);
  assert.equal(ont.source(ont.get("machine", "Haas")).sheet, "floor.xlsx");
  assert.match(businessScreen(after, { thing: "machine" }), /Last filled from floor\.xlsx/);
  // the database gives a kept thing back with its properties in another order
  const back = { ...after, setup: JSON.parse(JSON.stringify(r.setup), (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v)) };
  const out = sheetAnswer(back, { do: "out", kind: "machine" }, DAY);
  assert.equal(out.said, "floor.xlsx: 1 machine taken out, 1 machine put back as before.");
  assert.deepEqual(ontologyOf({ ...inputs, setup: out.setup }).things("machine").map((m) => [m.machine, m.hours]), [["Press 1", 310]]);
  assert.equal(sheetAnswer({ ...inputs, setup: out.setup }, { do: "out", kind: "machine" }, DAY).say, "There is no sheet here to take back out.");
});

test("what was changed by hand after the sheet stays when the sheet comes out", () => {
  const r = keep(at({ machine: [PRESS] }), "Machine,Hours,State\nPress 1,400,down\nHaas,12,down\nMazak,5,down\n");
  let inputs = { ...at(), setup: r.setup };
  for (const [key, value] of [["press 1", "running"], ["haas", "running"]]) inputs = { ...inputs, setup: actAnswer(inputs, { name: "edit", kind: "machine", key, args: { property: "state", value } }, DAY).setup };
  const out = sheetAnswer(inputs, { do: "out", kind: "machine" }, DAY);
  assert.deepEqual(ontologyOf({ ...inputs, setup: out.setup }).things("machine").map((m) => [m.machine, m.hours, m.state]), [["Press 1", 310, "running"], ["Haas", 12, "running"]]);
  assert.match(out.said, /1 machine taken out, 2 machines changed by hand since, and left as now/);
});

test("a yes keeps only what the owner saw, and the changes only while they are ticked", () => {
  const inputs = at({ machine: [PRESS] }), text = "Machine,Hours\nPress 1,400\nHaas,12\n";
  const seal = read(text, inputs).seal;
  const moved = at({ machine: [{ ...PRESS, hours: 350 }] });
  const r = sheetAnswer(moved, { do: "keep", ...ASK, text, seal }, DAY);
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
  const html = sheetAnswer(at(), { do: "look", kind: "machine", name: "<u>f</u>", text }, DAY).sheet;
  assert.doesNotMatch(html, /<img|<u>|<i>gear|<b>x/);
});

test("only a seat that sees everything fills from a sheet; another is refused and shown no button", () => {
  const sales = seatOf({ role: "sales", sees_prices: true }), blind = seatOf({ role: "manager", sees_prices: true });
  const url = "https://www.hubricon.com/api/owner";
  assert.equal(mayAsk(sales, "POST", url, { sheet: {} }), false);
  assert.equal(mayAsk(blind, "POST", url, { sheet: {} }), false);
  assert.equal(mayAsk(seatOf({ role: "manager", sees_prices: true, sees_costs: true }), "POST", url, { sheet: {} }), true);
  for (const seat of [sales, blind]) {
    assert.ok(sheetAnswer(at(), { do: "look", ...ASK, text: "Machine\nA\n" }, { ...DAY, seat }).say);
    assert.doesNotMatch(businessScreen(at(), { thing: "machine" }, { seat }), /data-own-sheet/);
  }
  assert.match(businessScreen(at(), { thing: "machine" }), /data-own-sheet="machine"/);
});

test("the browser script answers every control the sheet draws", () => {
  const script = readFileSync(new URL("../assets/own-sheet.js", import.meta.url), "utf8");
  const inputs = at({ machine: [PRESS] }), text = "Machine,Hours\nPress 1,400\nHaas,12\n";
  const drawn = sheetAnswer(inputs, { do: "look", ...ASK, text }, DAY).sheet + businessScreen({ ...inputs, setup: keep(inputs, text).setup }, { thing: "machine" });
  const controls = new Set([...drawn.matchAll(/data-own-sheet[a-z-]*/g)].map((m) => m[0]));
  assert.equal(controls.size, 8);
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
  const text = "Machine,Hours\nHaas,12\n", look = await post({ do: "look", ...ASK, text });
  assert.equal(look.status, 200);
  assert.equal((await store.inputs(A)).setup.entered.machine, undefined);
  const seal = look.body.sheet.match(/data-seal="([^"]+)"/)[1];
  assert.equal((await post({ do: "keep", ...ASK, text, seal: "other" })).status, 409);
  const kept = await post({ do: "keep", ...ASK, text, seal });
  assert.deepEqual([kept.status, kept.body.said], [200, "Kept from floor.xlsx: 1 machine added."]);
  assert.equal((await store.inputs(A)).setup.entered.machine[0].hours, 12);
  assert.equal((await store.inputs(B)).setup.entered.machine, undefined);
  assert.deepEqual((await store.recent(A)).filter((l) => l.what === "sheet_kept").length, 1);
  assert.equal((await post({ do: "keep", ...ASK, text, seal })).status, 409, "the same yes twice is not kept twice");
  assert.equal((await post({ do: "look", kind: { a: 1 }, text: [1] })).status, 422);
});
