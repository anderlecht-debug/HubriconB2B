// A gap is a list the business keeps by hand, one for each (docs/build/GAPS.md). Every sheet and name here is invented.
import assert from "node:assert/strict";
import test from "node:test";
import { cellsOf } from "./built/held.js";
import { askedOf, gapNamed, gapsNow, requestOf } from "./gaps_now.js";
import { ontologyOf } from "./ontology.js";
import { keepLists } from "./pile_keep.js";
import { ownFrom, sortPile } from "./pile.js";
import { readAnyFile } from "./owner_route.js";
import { nounOf, partsOf } from "./pile_names.js";

const TODAY = "2026-06-10", WHO = ["Ash Mill", "Bay Dairy", "Cy Farms"];
const rows = Array.from({ length: 12 }, (_, i) => ({ when: `2026-0${1 + (i % 5)}-1${i % 9}`, order: `${900 + i}`, who: WHO[i % 3], what: "Gear", qty: 2, unitCents: 5000, cents: 10000, kind: null, status: i % 2 ? "open" : "paid", due: `2026-0${1 + (i % 5)}-2${i % 9}` }));
const shop = (sheets, sales = rows) => {
  const files = Object.entries(sheets).map(([name, text]) => ({ name, at: null, sheets: [{ name: "", text, marks: {} }] })), { tables } = sortPile(files, { read: readAnyFile }), was = ontologyOf({ rows: sales, setup: {} });
  const { setup } = keepLists({}, ownFrom(tables, { ont: was }).kinds, { at: `${TODAY}T12:00:00.000Z`, day: TODAY }), inputs = { rows: sales, setup, today: TODAY };
  return { inputs, ont: ontologyOf(inputs), today: TODAY };
};
const RAMPS = `Ramp no,Customer,Promised,Shipped,Stage\n${["R-1,Ash Mill,2026-05-01,2026-05-01,Out", "R-2,Bay Dairy,2026-05-02,2026-05-03,Out", "R-3,Cy Farms,2026-05-04,2026-05-04,Out", "R-4,Ash Mill,2026-06-01,,Welding", "R-5,Bay Dairy,2026-06-30,,Cutting"].join("\n")}\n`;

test("a list kept by hand is one gap: the work, the file, what the sheet proves and what on the map it names", () => {
  const at = shop({ "Ramp board.csv": RAMPS }), [g, ...more] = gapsNow(at);
  assert.equal(more.length, 0);
  assert.equal(g.title, "Jobs are tracked by hand on Ramp board.csv"); assert.equal(g.brief, '5 lines, 1 past "Promised"');
  assert.match(g.says, /^5 lines\. 1 past the day under "Promised": R-4 Ash Mill \(Jun 1, 2026\)\./); assert.match(g.says, /It names 3 of your customers\.$/);
  assert.doesNotMatch(g.says, /\$|hour|save|cost/i, "no cost and no time saved is made up");
  assert.equal(g.hits.length, 1);
  assert.deepEqual(g.facts.map(([name]) => name).filter((x) => /Lines|names|Kept/.test(x)), ["Lines on it", "It names", "Kept on"]);
});

test("four readings of one sheet are one gap, not four", () => {
  const bins = `Bin,Item,On hand,Min,Good until\n${["B-1,Gear,2,5,2026-05-01", "B-2,Gear,1,5,2026-05-02", "B-3,Gear,9,5,2026-12-01", "B-4,Gear,8,5,2026-12-02"].join("\n")}\n`, gs = gapsNow(shop({ "Bin sheet.csv": bins }));
  assert.equal(gs[0].brief, '4 lines, 2 under their own min, 2 past their "good until" day', "the row says how many, and nothing else of it");
  assert.equal(gs.length, 1); assert.match(gs[0].says, /under their own/); assert.match(gs[0].says, /past their "good until" day/);
});

test("a list people work from is a gap though nothing on it is wrong; one to look things up on is not", () => {
  const one = (name, text) => gapsNow(shop({ [name]: text })).map((g) => g.title);
  assert.deepEqual(one("Loaner carts.csv", "Cart,Customer,Went out,Came back\nC-1,Ash Mill,2026-05-01,2026-05-03\nC-2,Bay Dairy,2026-05-02,2026-05-05\nC-3,Cy Farms,2026-05-04,2026-05-09\n").length, 1);
  assert.deepEqual(one("Customer list.csv", "Customer,Contact,Phone,Terms\nAsh Mill,Ann,555-0101,Net 30\nBay Dairy,Bo,555-0102,Net 30\nCy Farms,Cy,555-0103,Net 15\n"), []);
  assert.deepEqual(one("Price list.csv", "Part,Description,Price\nG-1,Gear,50\nG-2,Shaft,70\nG-3,Key,3\n"), []);
});

test("with sales alone nothing is claimed, however late or quiet a customer is", () => assert.deepEqual(gapsNow(shop({})), []));

test("Build it hands over the whole of it, its columns included, and the words are kept under it", () => {
  const at = shop({ "Ramp board.csv": RAMPS }), [g] = gapsNow(at), words = requestOf(g);
  for (const said of ["Ramp board.csv", "Ramp no", "Customer", "Promised", "Shipped", "Stage", "R-4"]) assert.ok(words.toLowerCase().includes(said.toLowerCase()), `${said} in: ${words}`);
  assert.equal(gapNamed(g.id, at).title, g.title); assert.equal(gapNamed("unpaid:customer:ash mill", at), null, "one of the old kind is nothing any more");
  const kept = { ...at, inputs: { ...at.inputs, setup: { ...at.inputs.setup, gaps: [{ id: "g1", of: g.id, words }] } } };
  assert.equal(gapsNow(kept)[0].asked, "g1"); assert.equal(askedOf(kept.inputs.setup).get(g.id), "g1");
});

test("a piece that is on and keeps what the list held closes the gap; one that keeps something else doesn't", () => {
  const at = shop({ "Ramp board.csv": RAMPS }), names = ["r-1", "r-2", "r-3", "r-4", "r-5"];
  assert.deepEqual(gapsNow({ ...at, held: [{ kind: "ramp_job", name: "Ramp job", plural: "Ramp jobs", piece: "p1", names, from: {} }] }), []);
  assert.deepEqual(gapsNow({ ...at, held: [{ kind: "ramp_job", name: "Ramp job", plural: "Ramp jobs", piece: "p1", names: [], from: { "Ramp board.csv": 5 } }] }), [], "known by the lines it took off that very file");
  assert.equal(gapsNow({ ...at, held: [{ kind: "truck", name: "Truck", plural: "Trucks", piece: "p1", names: ["t-1", "t-2", "t-3"], from: {} }] }).length, 1);
});

const BOARD = `Job,Customer,Promised,Stage,Price\n${["1101,Ash Mill,2026-07-01,Cut,500", "1102,Bay Dairy,2026-07-02,Sew,600", "1103,Cy Farms,2026-05-04,Done,700", "1104,Ash Mill,2026-07-09,Cut,800"].join("\n")}\n`;
const PERMITS = `Job,Customer,City,Permit,Applied,Expires\n${["1101,Ash Mill,Elm,P-1,2026-04-01,2026-12-01", "1102,Bay Dairy,Oak,P-2,2026-04-02,2026-12-02", "1103,Cy Farms,Elm,P-3,2026-04-03,2026-12-03", "1104,Ash Mill,Oak,P-4,2026-04-04,2026-12-04"].join("\n")}\n`;
/** A board somebody's software keeps, with what stands on each line. */
const keeps = (at, more = {}) => { const entries = at.ont.things("own_job").map((x) => ({ name: x._title, row: { job: x._title, customer: x.customer, due: x.promised, stage: x.stage, price: x.price } })); return { kind: "board", name: "Board job", plural: "Board jobs", piece: "p1", names: entries.map((e) => e.name), from: {}, cells: cellsOf(entries), ...more }; };

test("software that keeps the jobs takes the job board off the list of what is missing, and nothing else that names the same jobs", () => {
  const at = shop({ "Job board.csv": BOARD, "Permit log.csv": PERMITS }), names = (held) => gapsNow({ ...at, held }).map((g) => g.about.title);
  assert.equal(names([]).length, 2);
  for (const held of [keeps(at), keeps(at, { from: { "Job board.csv": 4 } }), keeps(at, { cells: undefined })]) assert.deepEqual(names([held]), names([]).filter((x) => /permit/i.test(x)), "the permit log is still kept by hand");
  // and with the board never sent, jobs in software are still no permits
  const alone = shop({ "Permit log.csv": PERMITS }); assert.equal(gapsNow({ ...alone, held: [keeps(at)] }).length, 1);
});

test("a list is work when a day on it moves, whatever it is called and however the day is written", () => {
  const one = (name, text) => gapsNow(shop({ [name]: text })).length;
  assert.equal(one("Cleaning plan customers.csv", "Customer,Units,Last cleaned,Every (months)\nAsh Mill,2,2026-01-05,6\nBay Dairy,1,2025-11-20,12\nCy Farms,4,2026-03-02,6\n"), 1);
  assert.equal(one("plating OUT-BACK.csv", "Job,Pcs,Out,Back\n1101,4,5/17,5/29\n1102,9,5/26,6/2\n1103,2,6/1,\n"), 1);
  assert.equal(one("Customer list.csv", "Customer,Contact,Since,Last order\nAsh Mill,Ann,2019-01-05,2026-05-01\nBay Dairy,Bo,2020-01-05,2026-05-02\nCy Farms,Cy,2021-01-05,2026-05-03\n"), 0);
});

// ── an awning shop: what it keeps by hand, whatever it called the tab or the file ──
const book = (files, sales = rows) => {
  const { tables } = sortPile(files.map(([name, tab, text]) => ({ name, at: null, sheets: [{ name: tab, text, marks: {} }] })), { read: readAnyFile }), was = ontologyOf({ rows: sales, setup: {} });
  const { setup } = keepLists({}, ownFrom(tables, { ont: was }).kinds, { at: `${TODAY}T12:00:00.000Z`, day: TODAY }), inputs = { rows: sales, setup, today: TODAY }; return { inputs, ont: ontologyOf(inputs), today: TODAY };
};
const CREWS = "Crew,Mon 6/8,Tue 6/9,Wed 6/10,Thu 6/11\nCrew 1 - Nell,Ash Mill frames,Ash Mill frames,Bay Dairy,shop\nCrew 2 - Omar,Cy Farms,shop - sewing,Cy Farms,\nCrew 3 - Pia (lift),Bay Dairy,Bay Dairy,Ash Mill skins,OFF\n";

test("who goes where each day is kept by hand, so it is offered, by the file's name where the tab only says when", () => {
  for (const tab of ["This week", "Next week", "Today", "Week of 6/8"]) {
    const at = book([["Crew board.xlsx", tab, CREWS]]), [g, ...more] = gapsNow(at);
    assert.equal(more.length, 0); assert.equal(g?.title, "Crew board is tracked by hand on Crew board.xlsx", tab);
    assert.equal(at.ont.kinds[g.about.kind].name, "Crew board line"); assert.match(requestOf(g), /Its columns: crew, weekday/);
  }
});

test("every list is offered whatever its tab and file are called; only what the books print, prices, and lists of phones are not", () => {
  const titles = (name, tab, text) => gapsNow(book([[name, tab, text]])).map((g) => g.title), n = (...a) => titles(...a).length;
  const KEPT = [
    ["customers.xlsx", "Sheet1", "Customer,Wants,Who knows\nAsh Mill,Call before noon,Nell\nBay Dairy,No trucks at the front,Omar\nCy Farms,Gate is locked,Pia\n"], ["Daily report.xlsx", "Sheet1", "Machine,Yards sewn,Hands on it\nSinger 1,40,2\nSinger 2,55,1\nHot knife,18,1\n"],
    ["items.csv", "", "Frame,Bends,Bay\nF-1,4,North\nF-2,2,South\nF-3,6,North\n"], ["bank.xlsx", "Sheet1", "Fabric bank,Rolls,Shelf\nRed stripe,4,A\nGreen stripe,2,B\nSand,9,A\n"], ["stuff.xlsx", "Misc", "Ladder,Feet,Van\nL-1,24,1\nL-2,32,2\nL-3,16,1\n"],
  ];
  for (const k of KEPT) assert.equal(n(...k), 1, k[0]);
  assert.equal(n("who is behind.xlsx", "Sheet1", "Customer,Current,1 - 30,31 - 60,61 - 90,Over 90\nAsh Mill,10,0,0,5,0\nBay Dairy,0,4,0,0,0\nCy Farms,0,0,9,0,1\n"), 0, "never who is late to pay, whatever it is called");
  assert.equal(n("awning prices.xlsx", "Sheet1", "Width,6 ft out,8 ft out,10 ft out\n10 ft,800,900,1000\n12 ft,900,1000,1100\n14 ft,1000,1150,1300\n"), 0);
  assert.equal(n("numbers.xlsx", "Sheet1", "Vendor,Contact,Phone,Terms\nTrivet Cloth,Ann,555-0101,Net 30\nPell Steel,Bo,555-0102,Net 30\nRook Dye,Cy,555-0103,Net 15\n"), 0);
});

test("a list made from a tab's name reads the way a shop says it", () => {
  const named = (name, tab, text) => { const at = book([[name, tab, text]]), [k] = Object.entries(at.ont.kinds).filter(([, d]) => d.own).map(([, d]) => d); return [k.name, k.plural]; };
  assert.deepEqual(named("frame parts count.xlsx", "Shelf", "Part,Bin,On shelf,Reorder at\nElbow,A1,3,4\nTee,A2,14,8\nEnd cap,A3,2,2\n"), ["Part", "Parts"]);
  assert.deepEqual(named("shelves.xlsx", "Shelf", "Shelf,Holds,Aisle\nA1,Elbows,1\nA2,Tees,1\nA3,Caps,2\n"), ["Shelf", "Shelves"]);
  const LADDERS = (who) => `Ladder,Taken by,Out,Back,${who}\nL-1,Nell,2026-05-01,2026-05-02,Ash Mill\nL-1,Nell,2026-05-04,2026-05-05,Bay Dairy\nL-2,Omar,2026-05-06,2026-05-06,Cy Farms\nL-1,Nell,2026-05-08,2026-05-09,Ash Mill\n`;
  assert.deepEqual(named("Ladders sign out.xlsx", "Ladders", LADDERS("Job")), ["Ladder sign-out", "Ladder sign-outs"]);
  assert.deepEqual(named("ladders.xlsx", "Ladders", LADDERS("Job")), ["Ladder log line", "Ladder log lines"], "a ladder on four lines is no ladder line");
  assert.deepEqual([nounOf(partsOf("Foremen").base).one, nounOf("knife list").many, partsOf("This week").base, partsOf("Tuesday").base, partsOf("Crews this fall").base], ["Foreman", "Knives", "", "", "Crews"]);
});

test("the jobs stand before a longer list that says no more is wrong", () => {
  const more = `Kit,Customer,Went out,Back\n${Array.from({ length: 9 }, (_, i) => `K-${i},${WHO[i % 3]},2026-05-0${i + 1},2026-05-1${i}`).join("\n")}\n`, at = shop({ "Loan kits.csv": more, "Ramp board.csv": RAMPS.replace("2026-06-01", "2026-06-20") }), got = gapsNow(at);
  assert.equal(got.length, 2); assert.equal(got[0].about.kind, "own_job"); assert.ok(got[1].lines > got[0].lines);
});
