import assert from "node:assert/strict";
import test from "node:test";
import { gapNamed, gapsNow as onScreen } from "./gaps_now.js";
import { sheetGaps } from "./sheet_gaps.js";
import { ontologyOf } from "./ontology.js";
import { keepLists } from "./pile_keep.js";
import { ownFrom, sortPile } from "./pile.js";
import { tabSays } from "./line_over.js";
import { readAnyFile } from "./owner_route.js";
import { scoreDues } from "../scripts/trial/due_bench.mjs";
import { dueSheets } from "../scripts/trial/pile/dues.mjs";

/** What each reading of a sheet says by itself: a gap on screen joins them, one a list (lib/by_hand.test.mjs). */
const gapsNow = ({ inputs, ont, today = inputs.today }) => sheetGaps({ inputs, ont, today });

/** Invented sheets, as one drop puts them on a map, with the day it is. */
const mapped = (sheets, today) => {
  const files = Object.entries(sheets).map(([name, text]) => ({ name, at: null, sheets: [{ name: "", text, marks: {} }] })), { tables } = sortPile(files, { read: readAnyFile }), ont = ontologyOf({ setup: {} });
  const { setup } = keepLists({}, ownFrom(tables, { ont }).kinds, { at: `${today}T12:00:00.000Z`, day: today }), inputs = { setup, today };
  return { inputs, ont: ontologyOf(inputs), asOf: null, today };
};
const rack = "Bolt,Fabric,Yds left,Cert good until,Notes\nB-201,Velour,62,2027-02-01,\nB-203,Velour,38,2026-05-30,\nB-208,Commando,0,2026-04-11,used up\nB-209,Muslin,12,2026-05-02,\n";

test("a last day gone by is said from the sheet itself, named by line, and one the sheet says is over is not", () => {
  const at = mapped({ "Fabric rack.csv": rack }, "2026-06-10"), [g, ...rest] = gapsNow(at);
  assert.equal(rest.length, 0);
  assert.equal(g.title, '2 fabric racks past their "cert good until" day');
  assert.equal(g.says, "B-209 (May 2, 2026), B-203 (May 30, 2026). Your own sheet says so.");
  const [one, ...more] = onScreen(at);
  assert.equal(more.length, 0, "and it is one gap on screen, the list itself"); assert.match(one.title, /tracked by hand on Fabric rack\.csv$/); assert.ok(one.says.includes(g.says));
  assert.equal(gapNamed(one.id, at)?.title, one.title);
  assert.equal(gapsNow(mapped({ "Fabric rack.csv": rack }, "2026-04-11")).length, 0, "the day itself is still good");
});

const jobs = (rows, head = "Job,For,Due,Stage") => ({ "Jobs.csv": `${head}\n${rows.join("\n")}\n` });
const said = (sheets, today = "2026-06-10", later = today) => gapsNow({ ...mapped(sheets, today), today: later }).map((g) => [g.title, g.says]);

test("a due day gone by on a line nothing says is over is said, never as late or unfinished", () => {
  assert.deepEqual(said(jobs(["J-1,Ash,2026-06-01,Not started", "J-2,Bay,2026-06-02,Sewing", "J-3,Cy,2026-06-20,Not started", "J-4,Ash,2026-06-02,Shipped"])),
    [['2 jobs past the day under "Due"', `J-1 Ash (Jun 1, 2026), J-2 Bay (Jun 2, 2026). Your sheet has 1 marked "not started", 1 marked "sewing".`]], "J-4 says it shipped in that very column, so J-2 says it has not");
  // where no line of the sheet says it is finished, one that says only "Sewing" may be
  assert.deepEqual(said(jobs(["J-1,Ash,2026-06-01,Not started", "J-2,Bay,2026-06-02,Sewing", "J-3,Cy,2026-06-20,Not started"])),
    [['2 jobs past the day under "Due"', `J-1 Ash (Jun 1, 2026), J-2 Bay (Jun 2, 2026). Your sheet has 1 marked "not started", 1 marked "sewing".`]]);
  assert.deepEqual(said(jobs(["J-1,Ash,2026-06-01,Not started", "J-3,Cy,2026-06-20,Sewing"])), [["1 job past due and not started", "J-1 Ash (Jun 1, 2026). Your own sheet says so."]]);
  assert.deepEqual(said(jobs(["J-1,Ash,2026-06-10,Sewing", "J-3,Cy,2026-06-20,Sewing"])), [], "the day itself has not gone by");
  const all = JSON.stringify(said(jobs(["J-1,Ash,2026-06-01,Sewing", "J-2,Bay,2026-06-02,Welding"]))); assert.doesNotMatch(all, /\blate\b|unfinished|not done|overdue/i);
});

/** One workbook of an invented shop, its tabs as they are named. */
const book = (name, tabs, today) => {
  const { tables } = sortPile([{ name, at: null, sheets: Object.entries(tabs).map(([tab, rows]) => ({ name: tab, text: rows.join("\n"), marks: {} })) }], { read: readAnyFile });
  const { setup } = keepLists({}, ownFrom(tables, { ont: ontologyOf({ setup: {} }) }).kinds, { at: `${today}T12:00:00.000Z`, day: today }), inputs = { setup, today };
  return { inputs, ont: ontologyOf(inputs), asOf: null, today };
};
const SAYS = (at) => gapsNow(at).map((g) => [g.title, g.says]);

test("the tab a line came from says whether it is finished, whatever the tabs are called", () => {
  const sofas = ["Ticket,Customer,Piece,Promised", "501,Ada Lind,Wing chair,2026-05-20", "502,Hart Hotel,Bench seat,2026-05-28", "503,Bo Reyes,Settee,2026-07-01"], gone = ["Ticket,Customer,Piece,Promised", "480,Ada Lind,Ottoman,2026-04-02", "481,Hart Hotel,Booth,2026-04-09"];
  for (const [open, done] of [["Open tickets", "Finished 2026"], ["In progress", "Tickets done"], ["WIP", "Closed"]]) assert.deepEqual(SAYS(book("Repairs.xlsx", { [open]: sofas, [done]: gone }, "2026-06-10")),
    [['2 repairs past the day under "Promised"', `501 Ada Lind (May 20, 2026), 502 Hart Hotel (May 28, 2026). Your sheet has them on its "${open}" tab.`]], open);
  // the open tab sent with nothing beside it but a page of notes
  assert.match(SAYS(book("Repairs.xlsx", { "Open tickets": sofas, "Read me": ["Ask Ada before moving a ticket"] }, "2026-06-10"))[0][1], /Your sheet has them on its "Open tickets" tab\.$/);
  // tabs that say nothing of it leave it unsaid
  assert.match(SAYS(book("Repairs.xlsx", { "Front room": sofas, "Back room": gone }, "2026-06-10"))[0][1], /Your sheet doesn't say whether they are finished\.$/);
});

test("where a sheet marks how far along some of them are, that is what is said, and only the rest are left open", () => {
  const says = SAYS(mapped(jobs(["J-1,Ash,2026-06-01,In progress", "J-2,Bay,2026-06-02,In progress", "J-3,Cy,2026-06-03,", "J-4,Dov,2026-06-04,Glazing"], "Kiln load,For,Due,Status"), "2026-06-10"))[0][1];
  assert.match(says, /Your sheet has 2 marked "in progress", 1 marked "glazing" and doesn't say whether the other one is finished\.$/);
  assert.match(SAYS(mapped(jobs(["J-1,Ash,2026-06-01,Open"], "Kiln load,For,Due,Status"), "2026-06-10"))[0][1], /Your sheet has it marked "open"\.$/);
});

test("a file called what its lines are says so, and a line marked not started says so under any heading", () => {
  const pos = "PO,Vendor,What,Due\nP-1,Hide Co,Leather,2026-06-01\nP-2,Thread Mart,Thread,2026-06-03\n";
  assert.match(said({ "PO open.csv": pos })[0][1], /Your sheet is called "PO open"\.$/);
  assert.match(said({ "Material orders.csv": pos })[0][1], /Your sheet doesn't say whether they came in\.$/);
  assert.match(said(jobs(["J-1,Ash,2026-06-01,not started", "J-2,Bay,2026-06-02,"], "Knife,For,Due,Heat treat"))[0][1], /Your sheet has 1 marked "not started" and doesn't say whether the other one is finished\.$/);
});

test("which names of a tab say so, and which only look like it", () => {
  assert.deepEqual(["Open jobs", "Finished 2026", "Jobs - closed", "Not finished", "WIP", "Kilns shipped"].map(tabSays), ["open", "over", "over", "open", "open", "over"]);
  assert.deepEqual(["Finished goods", "Past due", "Old Town", "Bench", "Dec 2026", "Read me", "Closed Loop Farm", ""].map(tabSays), Array(8).fill(null));
});

test("a count under the figure its own line says to order at is said, and never where the sheet may know of an order", () => {
  const count = (head, rows) => ({ "Rack count.csv": `${head}\n${rows.join("\n")}\n` }), rows = ["Black wire,back wall,410,300", "Nylon .040,back wall,85,150", "Core tube,by the door,9,20", "Steel stem,by the door,0,10"];
  assert.deepEqual(said(count("Material,Rack,On hand,Reorder at", rows)), [['3 rack counts under their own "reorder at"', "Steel stem (0, reorder at 10), Core tube (9, reorder at 20), Nylon .040 (85, reorder at 150). Your own sheet says so."]]);
  assert.match(said(count("Material,Rack,On hand,Reorder at", rows), "2026-06-10", "2026-06-30")[0][1], /Your sheet came in on Jun 10, 2026, so what came since isn't in it\.$/);
  assert.match(said(count("Material,Rack,On hand,Reorder at", ["Black wire,A1,410,300", "Nylon .040,A2,85,150", "Core tube,C1,30,20"]))[0][1], /^Nylon \.040 \(85, reorder at 150\)/, "named by what it is, not by its shelf");
  // at the figure it says to order at is the day to order; at the least there is to be is not under it yet
  const at = ["Black wire,back wall,300,300", "Nylon .040,back wall,151,150", "Core tube,by the door,900,20"];
  assert.deepEqual(said(count("Material,Rack,On hand,Reorder at", at)), [['1 rack count at or under its own "reorder at"', "Black wire (300, reorder at 300). Your own sheet says so."]]);
  assert.deepEqual(said(count("Material,Rack,On hand,Min", at)), []);
  assert.deepEqual(said(count("Material,Rack,On hand,Par", at)), []);
  assert.deepEqual(said(count("Material,Rack,On hand,Reorder at,On order", rows.map((r) => `${r},50`))), [], "an order may be on its way");
  assert.deepEqual(said(count("Material,Rack,On hand,Last week", rows)), [], "a figure nobody called a least");
  assert.deepEqual(said(count("Material,Day,On hand,Reorder at", ["Nylon .040,2026-06-01,85,150", "Nylon .040,2026-06-08,300,150", "Core tube,2026-06-08,90,20"])), [], "a later line may be the newer count");
});

test("a sheet that came in a while ago says when it did", () => {
  const sheet = jobs(["J-1,Ash,2026-06-01,Sewing", "J-2,Bay,2026-06-12,Sewing"]);
  assert.equal(said(sheet, "2026-06-10", "2026-06-14")[0][1], 'J-1 Ash (Jun 1, 2026), J-2 Bay (Jun 12, 2026). Your sheet has them marked "sewing".');
  assert.equal(said(sheet, "2026-06-10", "2026-06-20")[0][1], 'J-1 Ash (Jun 1, 2026), J-2 Bay (Jun 12, 2026). Your sheet came in on Jun 10, 2026 and has them marked "sewing".');
});

test("each list is asked about in its own words, and a list of what is over is left alone", () => {
  assert.match(said({ "Outside work.csv": "Batch,Job,Back by\nT-1,Rail,2026-06-01\nT-2,Gate,2026-07-01\n" })[0][1], /whether it is back\./);
  assert.match(said({ "Scales we look after.csv": "Scale,Site,Next due\nS-1,Ash,2026-06-01\nS-2,Bay,2026-06-02\n" })[0][1], /whether they have been done since\./);
  assert.deepEqual(said({ "Finished jobs.csv": "Job,For,Due\nJ-1,Ash,2026-06-01\nJ-2,Bay,2026-06-02\n" }), []);
});

test("an old log nobody marks is left alone, and one where finished lines are marked is not", () => {
  const day = (k) => new Date(Date.UTC(2026, 0, 5 + k * 9)).toISOString().slice(0, 10), log = (stage) => Array.from({ length: 18 }, (_, k) => `J-${k + 1},Ash,${day(k)},${stage(k)}`);
  assert.deepEqual(said(jobs(log(() => ""))), []);
  assert.equal(said(jobs(log((k) => (k < 15 ? "Shipped" : "Sewing"))))[0][0], '3 jobs past the day under "Due"');
});

test("the bench of days gone by: no line said that is over, no old log spoken of, none missed", async () => {
  for (const set of ["a", "b"]) { const s = await scoreDues(dueSheets({ set, count: 68 })); assert.deepEqual([s.wrong, s.missed, s.unread], [0, 0, 0], set); assert.ok(s.true > 100); }
});

test("nothing is said of a quote that ran out, a day that is only a day, or two lines on one truck", () => {
  assert.deepEqual(gapsNow(mapped({
    "Quotes.csv": "Quote,Customer,Expires,Amount\nQ-1,Ash,2026-01-02,100\nQ-2,Bay,2026-02-02,200\n",
    "Machines.csv": "Machine,Make,Last serviced\nPress 1,Aro,2025-01-02\nPress 2,Aro,2025-03-02\n",
    "Certs.csv": "Welder,Process,Good until\nRuthie,TIG,2026-01-02\nRuthie,TIG,2027-01-02\nOtto,TIG,2026-01-02\n",
    "Install calendar.csv": "Install date,Site,Truck\n2026-06-01,Ash,T1\n2026-06-01,Bay,T1\n",
  }, "2026-06-10")), []);
});

test("a count is read under the heading a shop gives it, and told from its neighbors by its sizes", () => {
  // a sign shop's vinyl: the heading ends in where it is kept, no column names a line, and it was all counted one day
  const vinyl = ["Vinyl,Width in,Rolls on shelf,Reorder at,Shelf,Counted", "Matte white,30,6,4,S1,2026-06-08", "Matte white,54,2,4,S1,2026-06-08", "Gloss clear,30,3,3,S2,2026-06-08", "Gloss clear,54,9,3,S2,2026-06-08"].join("\n");
  assert.deepEqual(said({ "Vinyl count.csv": vinyl }), [['2 vinyl count lines at or under their own "reorder at"', "Matte white, width 54 in (2, reorder at 4); Gloss clear, width 30 in (3, reorder at 3). Your own sheet says so."]]);
  // a brewery's grain, under other words again
  assert.deepEqual(said({ "Grain.csv": "Malt,Sacks in stock,Order at\nPilsner,14,10\nMunich,3,6\nRoasted barley,2,1\n" }).map(([t]) => t), ['1 grain under its own "order at"']);
  // counted again on another day, the same roll has a newer figure further down
  assert.deepEqual(said({ "Vinyl count.csv": vinyl.replace("Gloss clear,54,9,3,S2,2026-06-08", "Matte white,54,9,4,S1,2026-06-09") }), []);
  // the same size on two shelves may be enough together
  assert.deepEqual(said({ "Vinyl count.csv": vinyl.replace("Gloss clear,54,9,3,S2", "Matte white,54,9,4,S2") }).map(([t]) => t), []);
  // hours left are no count of a thing, and how many to order is no figure to order at
  assert.deepEqual(said({ "Blades.csv": "Blade,Hours left,Reorder at\nBandsaw,3,8\nTable saw,20,8\n" }), []);
  assert.deepEqual(said({ "Grain.csv": "Malt,Sacks in stock,Reorder qty\nPilsner,14,20\nMunich,3,20\n" }), []);
});

/** A bindery's jobs: twelve finished, the ones named here with nothing under their invoice. */
const bindery = (missing, { head = "Invoice #", price = "Price agreed", note = {}, n = 12, value = (i) => `${7000 + i}`, prices = {} } = {}) => ({ "Binding jobs.csv": [`Job,For,What it is,Finished,${price},${head},Notes`, ...Array.from({ length: n }, (_, i) => `${100 + i},${["Ash Press", "Bay College", "Cy Moran"][i % 3]},Case binding,2026-05-${String(i + 1).padStart(2, "0")},$${prices[i] ?? 100 + i},${missing.includes(i) ? "" : value(i)},${note[i] ?? ""}`), `${100 + n},Ash Press,Slipcase,,$90,,`].join("\n") });
const unbilled = (sheets) => gapsNow(mapped(sheets, "2026-06-10")).filter((g) => /invoice|Billed|bill/i.test(g.title));

test("finished lines with nothing under the sheet's own invoice column are said, each by name, with what their prices come to", () => {
  const [g, ...rest] = unbilled(bindery([2, 7]));
  assert.equal(rest.length, 0);
  assert.equal(g.title, "2 finished binding jobs have no invoice number");
  assert.equal(g.says, '102 Cy Moran ($102), 107 Bay College ($107). The "price agreed" on them comes to $209. The other 10 finished on your sheet have one.');
  assert.deepEqual(g.facts, [["No invoice number", "2 of 12 finished"], ["Price agreed", "$209"], ["Read from", "Binding jobs.csv"]]);
  // a job still open has no invoice yet, and is not one of them; none missing, nothing said
  assert.deepEqual(unbilled(bindery([])), []);
  // no price on the sheet, no sum
  assert.doesNotMatch(unbilled(bindery([2], { price: "Pages" }))[0].says, /\$|comes to/);
});

test("a repair shop that marks what it billed by the day, on a tab of what is finished, is read the same way", () => {
  const rows = ["Tag,Owner,Bike,Billed", ...Array.from({ length: 8 }, (_, i) => `T-${i + 1},${["Ola Dahl", "Pia Voss"][i % 2]},Wheel build,${i === 5 ? "" : `2026-05-${10 + i}`}`)], at = book("Bench repairs.xlsx", { "In progress": ["Tag,Owner,Bike,Billed", "T-20,Ola Dahl,Fork swap,", "T-21,Pia Voss,Tune,"], "Done 2026": rows }, "2026-06-10");
  assert.deepEqual(SAYS(at), [['1 finished bench repair has nothing under "Billed"', "T-6 Pia Voss. The other 7 finished on your sheet have it filled in."]]);
});

test("nothing is said of an invoice where the sheet seldom has one, or says why there is none", () => {
  assert.deepEqual(unbilled(bindery([0, 1, 2, 3, 4, 5])), [], "half of them have none: the column is not kept up");
  assert.deepEqual(unbilled(bindery([1], { n: 4 })), [], "too few to say what is usual");
  for (const why of ["warranty", "no charge", "cancelled by customer", "paid cash", "sample for the show"]) assert.deepEqual(unbilled(bindery([2], { note: { 2: why } })), [], why);
  assert.deepEqual(unbilled(bindery([2], { prices: { 2: 0 } })), [], "priced at nothing");
  assert.deepEqual(unbilled(bindery([], { value: (i) => (i === 2 ? "n/a" : `${7000 + i}`) })), [], "n/a is an answer");
  assert.equal(unbilled(bindery([], { value: (i) => (i === 2 ? "waiting" : `${7000 + i}`) })).length, 1, "waiting is not an invoice");
  // what they bought: the invoice there is the supplier's
  assert.deepEqual(unbilled({ "Material orders.csv": ["PO,Vendor,What,Delivered,Invoice #", ...Array.from({ length: 10 }, (_, i) => `P-${i},Hide Co,Leather,2026-05-1${i},${i === 4 ? "" : 500 + i}`)].join("\n") }), []);
});

test("finished work nobody billed stands first, and nothing about a customer stands beside it", () => {
  const day = (i) => new Date(Date.UTC(2026, 0, 5) + i * 864e5).toISOString().slice(0, 10), T = 100;
  const jobs = ["Ticket,Customer,Finished,Price agreed,Invoice no", ...Array.from({ length: 12 }, (_, i) => [700 + i, "Dunn Hall", day(20 + i * 5), 200 + i, i === 3 || i === 8 ? "" : `D${i}`].join(","))];
  const { inputs } = book("Tickets.xlsx", { "Finished tickets": jobs }, day(T)), rows = Array.from({ length: 14 }, (_, i) => ({ when: day(i * 2), due: day(i * 2 + 5), order: `D${i}`, who: "Dunn Hall", what: "Gear", qty: 2, unitCents: 5000, cents: 10000, kind: null, status: i > 9 ? "open" : "paid" }));
  const at = { ...inputs, rows, today: day(T) }, gs = onScreen({ inputs: at, ont: ontologyOf(at), today: day(T) });
  assert.equal(gs.length, 1); assert.match(gs[0].title, /tracked by hand on Tickets\.xlsx$/); assert.match(gs[0].says, /\b2 (?:finished tickets (?:lines )?)?have no invoice number/);
  assert.equal(gs[0].short[0].says, "Not invoiced"); assert.ok(!("unbilled" in gs[0]) && gs.every((g) => g.id.startsWith("hand:")));
});

test("a job past its day is said by what the sheet marks it and the box its finished lines have filled", () => {
  const done = ["J-1,Ash,2026-05-01,2026-05-01,Out", "J-2,Bay,2026-05-02,2026-05-02,Out", "J-3,Cy,2026-05-03,2026-05-04,Out"];
  assert.deepEqual(said(jobs([...done, "J-4,Ash,2026-06-01,,Glued", "J-5,Bay,2026-06-02,,Glued", "J-6,Cy,2026-06-03,,Not started", "J-7,Cy,2026-06-30,,Glued"], "Job,For,Due,Shipped,Status"))[0][1],
    'J-4 Ash (Jun 1, 2026), J-5 Bay (Jun 2, 2026), J-6 Cy (Jun 3, 2026). Your sheet has 2 marked "glued", 1 marked "not started", and nothing under "Shipped" on any of them.');
  assert.match(said(jobs([...done.map((r) => r.replace(/,Out$/, "")), "J-4,Ash,2026-06-01,"], "Job,For,Due,Shipped"))[0][1], /Your sheet has nothing under "Shipped" on that line\.$/);
  // one line marked done is the sheet saying what done looks like: the rest are not "doesn't say"
  assert.match(said(jobs(["J-1,Ash,2026-06-01,Yes", "J-2,Bay,2026-06-02,", "J-3,Cy,2026-06-03,", "J-4,Cy,2026-06-30,"], "Job,For,Due,Done"))[0][1], /Your sheet has nothing under "Done" on any of them\.$/);
  // with nobody marked done yet, the sheet has not said what it does with that box
  assert.match(said(jobs(["J-2,Bay,2026-06-02,", "J-3,Cy,2026-06-03,"], "Job,For,Due,Done"))?.[0]?.[1] ?? "doesn't say", /doesn't say/);
  // the same box filled on another line is why it says which line it means
  const lent = said({ "Loaners.csv": "Loaner,Who has it,Went out,Due back,Came back\nL1,Ash,2026-05-01,2026-05-10,\nL2,Bay,2026-05-02,2026-05-12,2026-05-11\nL3,Cy,2026-06-01,2026-06-30,\n" });
  assert.match(lent[0][1], /Your sheet has nothing under "Came back" on that line\.$/);
});

test("what was lent and is past the day it is wanted back is said, whatever the day is called, and what came back is not", () => {
  const rows = ["K-1,Floor sander,Ash,2026-05-01,2026-05-10,2026-05-09", "K-2,Floor sander,Bay,2026-05-20,2026-06-01,", "K-3,Edger,Cy,2026-06-01,2026-06-30,", "K-1,Floor sander,Dov,2026-05-25,2026-06-05,"];
  for (const by of ["Back by", "Due back", "Return by", "Expected back", "Out until"]) for (const back of ["Came back", "Returned", "Back in"]) {
    const got = said({ "Tools lent.csv": `Tool,What,Customer,Out,${by},${back}\n${rows.join("\n")}\n` });
    assert.equal(got.length, 1, `${by}, ${back}: ${JSON.stringify(got)}`); assert.match(got[0][0], /^2 .* past the day under /);
    assert.match(got[0][1], /Jun 1, 2026.*Jun 5, 2026/s); assert.match(got[0][1], new RegExp(`Your sheet has nothing under "${back}" on any of them\\.$`));
  }
  // on a repair board the customer wants it back too, and "Out" ends it
  assert.deepEqual(said({ "Repairs.csv": "Ticket,Customer,In,Due back,Out\n1,Ash,2026-05-01,2026-05-10,2026-05-09\n2,Bay,2026-05-02,2026-05-12,2026-05-14\n" }), []);
});

test("every finished line is counted, and a word such as none or stock takes a line out only where the sheet says how it is billed", () => {
  const parts = ["none", "photo eye", "", "stock panel", "cables"], log = (billed, extra = () => "") => ({ "Service calls.csv": ["Date,Customer,What's wrong,Who went,Parts used,Done,Billed,Notes", ...Array.from({ length: 40 }, (_, i) => `2026-05-${String((i % 28) + 1).padStart(2, "0")},${["Cash Hardware", "Free State Dairy", "Ash Press"][i % 3]},spring broke,Bo,${parts[i % 5]},Y,${billed(i) ? "Y" : ""},${extra(i)}`), "2026-06-01,Ash Press,off track,Bo,,,,"].join("\n") });
  const [g] = unbilled(log((i) => i % 10 !== 0));
  assert.match(g.title, /^4 finished service calls are not marked "billed"$/); assert.match(g.says, / The other 36 finished on your sheet are\.$/); assert.deepEqual(g.facts[0], ['Not under "Billed"', "4 of 40 finished"]);
  // one that does say there is nothing to bill is no gap, and the counts still come to all of them
  const [h] = unbilled(log((i) => i % 10 !== 0, (i) => (i === 10 ? "n/c, our fault" : i === 20 ? "warranty" : "")));
  assert.match(h.title, /^2 finished/); assert.match(h.says, / The other 36 finished on your sheet are, and 2 more say there is nothing to bill\.$/); assert.deepEqual(h.facts[0], ['Not under "Billed"', "2 of 40 finished"]);
  // work for the shop itself has nobody to bill
  assert.deepEqual(unbilled({ "Jobs.csv": ["Job,Customer,Finished,Invoice #", ...Array.from({ length: 10 }, (_, i) => `J-${i},${i === 4 ? "Shop stock" : "Ash Press"},2026-05-1${i},${i === 4 ? "" : 500 + i}`)].join("\n") }), []);
});

test("what a sheet has a column for is never said to be missing from it: what came in, and when it was last done", () => {
  const due = (sheets) => gapsNow(mapped(sheets, "2026-06-10")).map((g) => g.says);
  const orders = ["PO,Ordered,Maker,For,What,Qty,Promised,Came in", ...Array.from({ length: 9 }, (_, i) => `22${80 + i},2026-04-0${i + 1},Blue Giant,Ash Press,leveler,1,2026-05-1${i},${i < 7 ? `2026-05-2${i}` : ""}`)];
  assert.deepEqual(due({ "Doors on order.csv": orders.join("\n") }).map((s) => s.match(/Your sheet .*/)[0]), ['Your sheet has nothing under "Came in" on any of them.']);
  const checks = (rows) => due({ "Yearly checks.csv": ["Customer,Town,Doors,Last checked,Next due", ...rows].join("\n") });
  const [one] = checks(["Ash Press,Hope,3,2025-05-01,2026-05-01", "Bay Farms,Hope,2,2025-05-20,2026-05-20", "Cy Foods,Hope,2,2025-09-20,2026-09-20"]);
  assert.match(one, /^Ash Press \(May 1, 2026\), Bay Farms \(May 20, 2026\)\. Your sheet has an earlier day under "Last checked" on all of them\.$/);
  // one checked since is done, whatever the next day still says
  assert.match(checks(["Ash Press,Hope,3,2026-05-09,2026-05-01", "Bay Farms,Hope,2,2025-05-20,2026-05-20"])[0], /^Bay Farms \(May 20, 2026\)\. Your sheet has an earlier day under "Last checked" on it\.$/);
});

test("a log of what comes round again: a day a later line has answered is past nothing, and what came in on an order isn't late", () => {
  const due = (sheets) => gapsNow(mapped(sheets, "2026-12-30")), service = (rows) => ({ "Loom service.csv": ["Date,Machine,What was done,By,Next due", ...rows].join("\n") });
  const rows = ["2026-02-10,Loom 4,oil,Ed,2026-08-10", "2026-03-02,Carder,belts,Ed,", "2026-04-20,Winder,bearings,Flo,2026-10-20", "2026-08-14,Loom 4,oil,Ed,2027-02-14", "2026-10-22,Winder,oil,Flo,2027-04-20", "2026-11-01,Carder,oil,Ed,2027-05-01"];
  assert.deepEqual(due(service(rows)), []);
  // the one nobody came back to is still past its day, alone
  const [g] = due(service(rows.filter((r) => !r.startsWith("2026-10-22")))); assert.match(g.title, /^1 .* past the day under "Next due"$/); assert.match(g.says, /Oct 20, 2026/);
  // bought in, with no vendor column of the usual name: some of it came, and the sheet says how many
  const bought = (came) => ({ "Yarn coming.csv": ["Ordered,Mill town,Yarn,Ordered qty,Came in,Due,For", "2026-09-02,Hale,wool 2/8,200,,2027-03-08,stock", `2026-09-15,Orr,cotton 10/2,150,${came},2026-11-02,stock`, "2026-10-01,Orr,linen,300,275,2026-10-20,stock"].join("\n") });
  assert.deepEqual(due(bought(150)), []); assert.match(due(bought(""))[0].title, /^1 /);
});
