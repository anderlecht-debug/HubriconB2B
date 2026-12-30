/** The names an owner writes short in their own sheets: joined where they can be one name only, asked where they could be another (lib/short_names.js, lib/resolve.js sheetNames). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { appOf } from "../scripts/trial/serve.mjs";
import { ontologyOf } from "./ontology.js";
import { askedOnce, resolveInputs } from "./resolve.js";
import { EITHER, shortNames } from "./short_names.js";

const of = (full, ...said) => { const r = shortNames(full, new Map(said.map((s) => [s, 1]))); return { joined: Object.fromEntries(r.joined.map((j) => [j.from, j.to])), asked: r.asks.map((a) => `${a.from}: ${a.to}`) }; };

test("a short name that can be one name only joins: the start of it, words cut short, first letters, what sort of place it is left off", () => {
  const full = ["Belmont Orchard Supply Inc", "Corwin Institute of Baking", "Lathrop Community Kitchens", "St. Alban's Market", "City of Merrow", "Fallon & Reyes Catering", "Juniper Mill Bakery - Eastside", "Juniper Mill Bakery - Harbor"];
  assert.deepEqual(of(full, "Belmont", "Corwin Inst", "Lathrop CK", "St Albans", "Merrow", "Fallon Reyes", "Juniper Harbor"), { asked: [], joined: {
    Belmont: "Belmont Orchard Supply Inc", "Corwin Inst": "Corwin Institute of Baking", "Lathrop CK": "Lathrop Community Kitchens", "St Albans": "St. Alban's Market", Merrow: "City of Merrow", "Fallon Reyes": "Fallon & Reyes Catering", "Juniper Harbor": "Juniper Mill Bakery - Harbor" } });
});

test("one that could be two is asked, and one that says too little is asked, never joined", () => {
  assert.deepEqual(of(["Juniper Mill Bakery - Eastside", "Juniper Mill Bakery - Harbor"], "Juniper Mill"), { joined: {}, asked: ["Juniper Mill: Juniper Mill Bakery - Eastside", "Juniper Mill: Juniper Mill Bakery - Harbor"] });
  // the same word starts another name, or stands inside one
  assert.deepEqual(of(["Mill Creek Dairy", "Millstone Bakery"], "Mill").joined, {});
  assert.deepEqual(of(["Dorsey Foods", "Ann Dorsey"], "Dorsey").joined, {});
  // a first name, a common word, first letters alone, a last name after a first one, a slip
  assert.deepEqual(of(["John Harker", "American Flour Co", "Old Town Coffee", "Priya Nandan", "Kessler Dairy"], "John", "American", "OTC", "Nandan", "Kesler"), { joined: {}, asked: ["John: John Harker", "American: American Flour Co", "OTC: Old Town Coffee", "Nandan: Priya Nandan", "Kesler: Kessler Dairy"] });
  // a number it has and the full name hasn't
  assert.deepEqual(of(["Wexler Diner 4"], "Wexler Diner 7", "Wexler"), { joined: {}, asked: ["Wexler: Wexler Diner 4"] });
});

test("a name five customers share is asked with all five, and one that more share than a question holds is left as written", () => {
  const five = ["Eastside", "Harbor", "Hillcrest", "Station", "Wharf"].map((x) => `Juniper Mill Bakery - ${x}`);
  assert.deepEqual(of(five, "Juniper Mill"), { joined: {}, asked: five.map((x) => `Juniper Mill: ${x}`) });
  const nine = [...five, "Juniper Mill Bakery - Annex", "Juniper Mill Bakery - Depot", "Juniper Mill Bakery - Quay", "Juniper Mill Bakery - Ridge"];
  assert.equal(nine.length, EITHER + 1);
  assert.deepEqual(of(nine, "Juniper Mill"), { joined: {}, asked: [] });
});

test("another name on the same sheets that is nobody in the files makes a question of what would have joined", () => {
  assert.deepEqual(of(["Hadley Food Service"], "Hadley").joined, { Hadley: "Hadley Food Service" });
  assert.deepEqual(of(["Hadley Food Service"], "Hadley", "Hadley Hospital"), { joined: {}, asked: ["Hadley: Hadley Food Service"] });
  // words that are nobody's are left as written, and nothing is asked
  assert.deepEqual(of(["Hadley Food Service"], "Hadley Hospital", "Walk in", "12", ""), { joined: {}, asked: [] });
});

const kind = (to, by = "from") => ({ name: "Order board line", plural: "Order board", means: "x", key: "line", title: "line", properties: { line: { type: "text", means: "x" }, [by]: { type: "text", means: "x" } }, links: [{ by, to, says: "names", back: "is on" }] });
const board = (names, by = "from") => names.map((v, i) => ({ line: `L${i + 1}`, [by]: v }));
const ROWS = ["Pell Marine Engines", "Trask Boatyard - North", "Trask Boatyard - South"].flatMap((who, i) => [0, 1].map((k) => ({ when: `2026-0${k + 1}-1${i}`, who, code: `P${i}`, what: ["Prop shaft 1 in", "Cutless bearing 1 in", "Rudder stock 2 in"][i], cents: 5000, qty: 1, invoice: `${i}${k}`, line: i * 2 + k + 2 })));

test("suppliers join the same way, an item is only ever asked about, and what the owner said stands", () => {
  const bills = [{ when: "2026-01-05", supplier: "Norwick Bronze Foundry", code: "B1", what: "Bronze bar", cents: 900, qty: 1 }];
  const inputs = { rows: ROWS, bills, setup: { kinds: { a: kind("supplier"), b: kind("item"), c: kind("customer") }, entered: { a: board(["Norwick"]), b: board(["Prop shaft"]), c: board(["Pell"]) } } };
  const got = resolveInputs(inputs);
  assert.deepEqual(got.joined.map((j) => [j.kind, j.from, j.to]), [["customer", "Pell", "Pell Marine Engines"], ["supplier", "Norwick", "Norwick Bronze Foundry"]]);
  assert.deepEqual(got.proposals.filter((p) => p.short).map((p) => [p.kind, p.from, p.to]), [["item", "Prop shaft", "P0"]]);
  // a no holds, and a yes to another name stands over what would have joined
  assert.deepEqual(resolveInputs({ ...inputs, setup: { ...inputs.setup, apart: ["customer|pell|pell marine engines"] } }).joined.map((j) => j.from), ["Norwick"]);
  const said = ontologyOf({ ...inputs, setup: { ...inputs.setup, aliases: { customer: { Pell: "Trask Boatyard - North" } } } });
  assert.equal(said.same("customer", "Pell"), "trask boatyard - north");
  assert.equal(inputs.setup.aliases, undefined, "nothing is written into what they keep");
});

test("a second customer of that name in a later file makes a question of what was joined", () => {
  const setup = { kinds: { c: kind("customer") }, entered: { c: board(["Pell"]) } };
  assert.equal(resolveInputs({ rows: ROWS, setup }).joined.length, 1);
  const later = resolveInputs({ rows: [...ROWS, { ...ROWS[0], who: "Pell Yacht Club", invoice: "90" }], setup });
  assert.equal(later.joined.length, 0);
  assert.deepEqual(askedOnce(later.proposals.filter((p) => p.short)).map((p) => [p.from, p.tos.map((t) => t.to), p.key]), [["Pell", ["Pell Marine Engines", "Pell Yacht Club"], "customer|pell|*"]]);
});

const csv = (rows) => rows.map((r) => r.join(",")).join("\n");
const file = (name, rows) => ({ name, at: null, sheets: [{ name: "", text: csv(rows), marks: {} }] });
const WHO = ["Tillman Fabrication", "Oakes Brewing Company", "Ridgeline Transit - Depot", "Ridgeline Transit - Yard"];
const SALES = file("sales.csv", [["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + (i % 18)}`, WHO[i % 4], "Bracket", 2, 40, 80])]);
const JOBS = (more = []) => file("Job book.csv", [["Job #", "Customer", "What it is", "Promised"], ["J-1", "Tillman", "Hopper repair", "2026-06-01"], ["J-2", "Oakes", "Tank legs", "2026-06-02"], ["J-3", "Ridgeline", "Bus step", "2026-06-03"], ["J-4", "Ridgeline", "Guard rail", "2026-06-04"], ["J-5", "Tillman", "Chute", "2026-06-05"], ...more]);

test("through the running product: the job book names nobody in full, joins who it can, asks the rest once, and the answer holds for the next file", async () => {
  const app = await appOf({ fresh: true }), at = "http://127.0.0.1", cookie = (await app.fetch(new Request(`${at}/`))).headers.get("set-cookie").split(";")[0];
  const ask = async (body) => { const r = await app.fetch(new Request(`${at}/api/owner`, { method: body ? "POST" : "GET", headers: { cookie, origin: at, host: "127.0.0.1", "sec-fetch-site": "same-origin", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
  const drop = (...files) => ask({ drop: { do: "in", files } });
  const jobs = async () => { const ont = ontologyOf(await app.store.inputs(app.id)), id = Object.keys(ont.kinds).find((k) => ont.kinds[k].own); return { ont, who: Object.fromEntries(ont.things(id).map((j) => [j._title, ont.linked(j, `${id}__customer`)[0]?._title ?? null])) }; };
  const r = await drop(SALES, JOBS());
  assert.equal(r.status, 200, r.data.say);
  assert.deepEqual((await jobs()).who, { "J-1": "Tillman Fabrication", "J-2": "Oakes Brewing Company", "J-3": null, "J-4": null, "J-5": "Tillman Fabrication" });
  // asked once, with a press for each it could be and one for none, where the files' other questions are
  const map = r.data.view.path.map;
  assert.equal(map.split("Which customer is Ridgeline?").length, 2);
  for (const words of ["Ridgeline Transit - Depot</button>", "Ridgeline Transit - Yard</button>", "None of these</button>", "2 lines on your sheets say &quot;Ridgeline&quot;"]) assert.ok(map.includes(words), words);
  const yes = await ask({ join: { key: "customer|ridgeline|ridgeline transit - yard", yes: true, today: true } });
  assert.equal(yes.data.said, "Joined: Ridgeline is Ridgeline Transit - Yard on your map and in your lists now.");
  assert.equal((await jobs()).who["J-3"], "Ridgeline Transit - Yard");
  await drop(JOBS([["J-6", "Ridgeline", "Door track", "2026-06-06"]]));
  const next = await jobs();
  assert.equal(next.who["J-6"], "Ridgeline Transit - Yard");
  assert.deepEqual(next.ont.proposals.filter((p) => p.short), []);
  // one it joined by itself is taken back with one press, and stays apart
  const no = await ask({ join: { key: "customer|oakes|oakes brewing company", yes: false } });
  assert.equal(no.status, 200, no.data.say);
  assert.equal((await jobs()).who["J-2"], null);
});

test("none of these is one press, and the name stays as it was written", async () => {
  const { joinAnswer } = await import("./owner_business.js");
  const inputs = { rows: ROWS, setup: { kinds: { c: kind("customer") }, entered: { c: board(["Trask", "Pell"]) } } };
  const r = joinAnswer(inputs, { key: "customer|trask|*", yes: false });
  assert.equal(r.said, "Kept as you wrote it: Trask. Hubris won't ask about it again.");
  assert.equal(r.setup.apart.length, 2);
  const after = ontologyOf({ ...inputs, setup: r.setup });
  assert.deepEqual([after.proposals.filter((p) => p.short), after.joined.map((j) => j.from)], [[], ["Pell"]]);
});
