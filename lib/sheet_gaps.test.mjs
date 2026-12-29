import assert from "node:assert/strict";
import test from "node:test";
import { gapNamed, gapsNow } from "./gaps_now.js";
import { ontologyOf } from "./ontology.js";
import { keepLists } from "./pile_keep.js";
import { ownFrom, sortPile } from "./pile.js";

/** Invented sheets, as one drop puts them on a map, with the day it is. */
const mapped = (sheets, today) => {
  const files = Object.entries(sheets).map(([name, text]) => ({ name, at: null, sheets: [{ name: "", text, marks: {} }] })), { tables } = sortPile(files), ont = ontologyOf({ setup: {} });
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

test("a due day gone by is only said where the line's own words are that nothing has started", () => {
  const jobs = "Job,For,Due,Stage\nJ-1,Ash,2026-06-01,Not started\nJ-2,Bay,2026-06-01,Sewing\nJ-3,Cy,2026-06-20,Not started\nJ-4,Ash,2026-06-02,Shipped\n";
  assert.deepEqual(gapsNow(mapped({ "Jobs.csv": jobs }, "2026-06-10")).map((g) => [g.title, g.says]), [["1 job past due and not started", "J-1 (Jun 1, 2026). Your own sheet says so."]]);
});

test("nothing is said of a quote that ran out, a day that is only a day, or two lines on one truck", () => {
  assert.deepEqual(gapsNow(mapped({
    "Quotes.csv": "Quote,Customer,Expires,Amount\nQ-1,Ash,2026-01-02,100\nQ-2,Bay,2026-02-02,200\n",
    "Machines.csv": "Machine,Make,Last serviced\nPress 1,Aro,2025-01-02\nPress 2,Aro,2025-03-02\n",
    "Certs.csv": "Welder,Process,Good until\nRuthie,TIG,2026-01-02\nRuthie,TIG,2027-01-02\nOtto,TIG,2026-01-02\n",
    "Install calendar.csv": "Install date,Site,Truck\n2026-06-01,Ash,T1\n2026-06-01,Bay,T1\n",
  }, "2026-06-10")), []);
});
