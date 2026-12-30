import assert from "node:assert/strict";
import test from "node:test";
import { gapNamed, gapsNow } from "./gaps_now.js";
import { ontologyOf } from "./ontology.js";
import { keepLists } from "./pile_keep.js";
import { ownFrom, sortPile } from "./pile.js";
import { tabSays } from "./line_over.js";
import { readAnyFile } from "./owner_route.js";
import { scoreDues } from "../scripts/trial/due_bench.mjs";
import { dueSheets } from "../scripts/trial/pile/dues.mjs";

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
  assert.equal(gapNamed(g.id, at)?.title, g.title);
  assert.equal(gapsNow(mapped({ "Fabric rack.csv": rack }, "2026-04-11")).length, 0, "the day itself is still good");
});

const jobs = (rows, head = "Job,For,Due,Stage") => ({ "Jobs.csv": `${head}\n${rows.join("\n")}\n` });
const said = (sheets, today = "2026-06-10", later = today) => gapsNow({ ...mapped(sheets, today), today: later }).map((g) => [g.title, g.says]);

test("a due day gone by on a line nothing says is over is said, never as late or unfinished", () => {
  assert.deepEqual(said(jobs(["J-1,Ash,2026-06-01,Not started", "J-2,Bay,2026-06-02,Sewing", "J-3,Cy,2026-06-20,Not started", "J-4,Ash,2026-06-02,Shipped"])),
    [['2 jobs past the day under "Due"', `J-1 Ash (Jun 1, 2026), J-2 Bay (Jun 2, 2026). Your sheet has 1 marked "not started" and doesn't say whether the other one is finished.`]]);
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
  assert.match(says, /Your sheet has 2 marked "in progress" and doesn't say whether the rest are finished\.$/);
  assert.match(SAYS(mapped(jobs(["J-1,Ash,2026-06-01,Open"], "Kiln load,For,Due,Status"), "2026-06-10"))[0][1], /Your sheet has it marked "open"\.$/);
});

test("which names of a tab say so, and which only look like it", () => {
  assert.deepEqual(["Open jobs", "Finished 2026", "Jobs - closed", "Not finished", "WIP", "Kilns shipped"].map(tabSays), ["open", "over", "over", "open", "open", "over"]);
  assert.deepEqual(["Finished goods", "Past due", "Old Town", "Bench", "Dec 2026", "Read me", "Closed Loop Farm", ""].map(tabSays), Array(8).fill(null));
});

test("a count under the figure its own line says to order at is said, and never where the sheet may know of an order", () => {
  const count = (head, rows) => ({ "Rack count.csv": `${head}\n${rows.join("\n")}\n` }), rows = ["Black wire,back wall,410,300", "Nylon .040,back wall,85,150", "Core tube,by the door,9,20", "Steel stem,by the door,0,10"];
  assert.deepEqual(said(count("Material,Rack,On hand,Reorder at", rows)), [['3 rack count lines under their own "reorder at"', "Steel stem (0, reorder at 10), Core tube (9, reorder at 20), Nylon .040 (85, reorder at 150). Your own sheet says so."]]);
  assert.match(said(count("Material,Rack,On hand,Reorder at", rows), "2026-06-10", "2026-06-30")[0][1], /Your sheet came in on Jun 10, 2026, so what came since isn't in it\.$/);
  assert.match(said(count("Material,Rack,On hand,Reorder at", ["Black wire,A1,410,300", "Nylon .040,A2,85,150", "Core tube,C1,30,20"]))[0][1], /^Nylon \.040 \(85, reorder at 150\)/, "named by what it is, not by its shelf");
  assert.deepEqual(said(count("Material,Rack,On hand,Reorder at", ["Black wire,back wall,300,300", "Nylon .040,back wall,151,150", "Core tube,by the door,900,20"])), [], "at the figure is not under it");
  assert.deepEqual(said(count("Material,Rack,On hand,Reorder at,On order", rows.map((r) => `${r},50`))), [], "an order may be on its way");
  assert.deepEqual(said(count("Material,Rack,On hand,Last week", rows)), [], "a figure nobody called a least");
  assert.deepEqual(said(count("Material,Day,On hand,Reorder at", ["Nylon .040,2026-06-01,85,150", "Nylon .040,2026-06-08,300,150", "Core tube,2026-06-08,90,20"])), [], "a later line may be the newer count");
});

test("a sheet that came in a while ago says when it did", () => {
  const sheet = jobs(["J-1,Ash,2026-06-01,Sewing", "J-2,Bay,2026-06-12,Sewing"]);
  assert.equal(said(sheet, "2026-06-10", "2026-06-14")[0][1], "J-1 Ash (Jun 1, 2026), J-2 Bay (Jun 12, 2026). Your sheet doesn't say whether they are finished.");
  assert.equal(said(sheet, "2026-06-10", "2026-06-20")[0][1], "J-1 Ash (Jun 1, 2026), J-2 Bay (Jun 12, 2026). Your sheet came in on Jun 10, 2026 and doesn't say whether they are finished.");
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
