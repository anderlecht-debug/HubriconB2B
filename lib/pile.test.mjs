/** What each table of a pile is (lib/pile.js, lib/pile_known.js, lib/pile_own.js, lib/pile_names.js). The bench, scripts/trial/pile_bench.mjs, holds it to whole invented shops. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { pileShops } from "../scripts/trial/pile/shops.mjs";
import { readShop } from "../scripts/trial/pile/judge.mjs";
import { needsOf } from "./access.js";
import { ontologyOf } from "./ontology.js";
import { readAnyFile } from "./owner_route.js";
import { ownFrom, sortPile } from "./pile.js";
import { nounOf, partsOf, timeOrder } from "./pile_names.js";

const csv = (rows) => rows.map((r) => r.map((c) => (/,/.test(String(c)) ? `"${c}"` : c)).join(",")).join("\n"), tab = (name, rows) => ({ name, text: csv(rows), marks: {} });
const read = (...files) => { const s = sortPile(files.map(([name, ...sheets]) => ({ name, at: null, sheets })), { read: readAnyFile }); const own = ownFrom(s.tables, { ont: ontologyOf({ setup: {} }) }); return { ...s, kinds: own.kinds, asks: [...s.asks, ...own.asks] }; };
const PRESS = [["Press", "Tonnage", "Bay"], ["P-1", 120, "North"], ["P-2", 200, "South"], ["P-3", 85, "North"], ["P-4", 300, "East"]];

test("a list is called what its owner calls it", () => {
  const called = (n) => { const x = nounOf(partsOf(n).base); return x && x.many; };
  assert.equal(called("Copy of Press list 2026 (2).xlsx"), "Presses");
  assert.equal(called("maintenance_log.csv"), "Maintenance log lines");
  assert.equal(called("reels on the floor.xlsx"), "Reels on the floor");
  assert.equal(called("castings quoted.xlsx"), "Castings quoted");
  assert.equal(called("reorder when.xlsx"), "Reorder when");
  assert.equal(called("powder coat out-back.xlsx"), "Powder coat out-back");
  // and where no line has a name of its own, each is what the list says, never "hoists out lines"
  const { kinds: [out] } = read(["Loaner hoists out.csv", tab("", [["Out to", "Went out", "Back by"], ["Pine Mill", "2026-03-02", "2026-03-09"], ["Ash Works", "2026-03-04", "2026-03-20"], ["Pine Mill", "2026-04-02", "2026-04-09"]])]);
  assert.deepEqual([out.spec.name, out.spec.plural], ["Loaner hoist out", "Loaner hoists out"]);
  const { kinds: [who] } = read(["Who goes where.csv", tab("", [["Show", "Goes", "Back by"], ["Pine Mill", "2026-03-02", "2026-03-09"], ["Ash Works", "2026-03-04", "2026-03-20"], ["Pine Mill", "2026-04-02", "2026-04-09"]])]);
  assert.equal(who.spec.name, "Who goes where line");
  assert.equal(called("a_r_aging.csv"), "AR agings");
  assert.equal(called("BINS"), "Bins");
  assert.equal(partsOf("Sheet1").base, "");
  assert.ok(timeOrder("Feb 2026") > timeOrder("Jan 2026"));
});

test("tabs a month of one table are one list, a copy and an empty tab are left out and said", () => {
  const log = (m, k) => [["Job", "Press", "Hours"], ...[1, 2, 3, 4].map((i) => [`J-${k}${i}`, `P-${i}`, i * 1.5])];
  const r = read(["jobs.xlsx", tab("Jan", log("Jan", 1)), tab("Feb", log("Feb", 2)), tab("Sheet3", [])], ["presses.csv", tab("", PRESS)], ["Copy of presses.csv", tab("", PRESS)]);
  assert.equal(r.kinds.length, 2, r.kinds.map((k) => k.spec.name).join());
  assert.equal(r.kinds.find((k) => /job/i.test(k.spec.name)).rows.length, 8);
  assert.equal(r.tables.filter((t) => t.is === "copy").length, 1);
  assert.ok(r.tables.filter((t) => ["copy", "nothing"].includes(t.is)).every((t) => t.say));
});

test("a title over the headings, a total under them and a box that can't be read: none of them becomes a figure", () => {
  const r = read(["molds.csv", tab("", [["Mold inventory, spring"], [], ["Mold no", "Cavities", "Shots so far", "Last serviced"], ["M-1", 4, 12000, "2026-02-01"], ["M-2", 2, 800, "2026-03-04"], ["M-3", 8, "ask Ray", "2026-03-20"], ["M-4", 1, 4400, "2026-04-02"], ["Total", "", 17200, ""]])]);
  const [k] = r.kinds; assert.equal(k.rows.length, 4);
  const sheet = JSON.stringify(k); assert.ok(!sheet.includes("17200")); assert.ok(/ask Ray/.test(JSON.stringify(k.notes)) || /ask Ray/.test(JSON.stringify(k.rows)), sheet.slice(0, 600));
});

test("a column that names another of their lists is a link, and a price break is a bare number", () => {
  const r = read(["presses.csv", tab("", PRESS)], ["jobs.csv", tab("", [["Job", "Press", "Due"], ["J-1", "P-1", "2026-05-01"], ["J-2", "P-3", "2026-05-02"], ["J-3", "P-2", "2026-05-13"], ["J-4", "P-4", "2026-05-20"], ["J-5", "P-1", "2026-05-21"]])],
    ["hose price breaks.csv", tab("", [["Hose", "Under 100 ft", "100-499 ft", "500 ft up"], ["H-4", "8.00", "7.30", "6.60"], ["H-6", "10.10", "9.40", "8.70"], ["H-8", "12.20", "11.50", "10.80"], ["H-9", "13.20", "12.50", "11.80"]])]);
  const jobs = r.kinds.find((k) => /job/i.test(k.spec.name)); assert.equal(jobs.spec.links?.length, 1);
  const grid = r.kinds.find((k) => /hose/i.test(k.spec.name)), shape = ontologyOf({ setup: { kinds: { [grid.id]: { ...grid.spec } } } });
  for (const [p, f] of Object.entries(grid.spec.properties)) if (f.type === "number") assert.deepEqual(needsOf(grid.id, p, shape), ["costs", "prices"], p);
});

test("six whole invented shops: no table wrong without saying", async () => {
  for (const s of pileShops().slice(0, 6)) { const got = await readShop(s); assert.ok(got.asks.length <= 5, s.name); assert.ok(got.tables.every((t) => t.is !== "nothing" || t.say), s.name); }
});

test("tabs that say how far along a line is are kept on it, and what a color or a tick says of it", () => {
  const h = ["Job", "For", "Due", "Shipped"], r = read(["jobs.xlsx", tab("Open", [["green = picked up"], [], h, ["J-1", "Ash", "2026-06-01", ""], ["J-2", "Bay", "2026-06-04", "6/3/2026"]]), tab("Done", [h, ["J-3", "Ash", "2026-05-01", "x"], ["J-4", "Cy", "2026-05-02", "5/2/2026"]])]), [k] = r.kinds;
  assert.deepEqual(k.rows.map(({ row }) => [row.job, row.tab, row.shipped ?? null]), [["J-1", "Open", null], ["J-2", "Open", "6/3/2026"], ["J-3", "Done", "x"], ["J-4", "Done", "5/2/2026"]]);
  assert.equal(k.color_over, true);
});

test("a count whose day is only in its name is read as stock on that day, and its own least stays on a list", () => {
  const rows = [["Item", "Description", "On hand", "Min", "Bin"], ["PN-4", "Paint brush 4 in", "14", "10", "A1"], ["PN-6", "Paint brush 6 in", "3", "6", "A2"], ["RL-9", "Roller 9 in", "31", "20", "A3"]], saved = Date.parse("2027-01-04T15:00:00Z");
  const drop = (name, at, lines = rows) => { const s = sortPile([{ name, at, sheets: [tab("Count", lines)] }], { read: readAnyFile }); return { t: s.tables[0], known: s.known, own: ownFrom(s.tables, { ont: ontologyOf({ setup: {} }) }).kinds }; };
  const { t, known, own } = drop("Shop count Dec 21.xlsx", saved);
  assert.deepEqual(known.map((k) => [k.kind, k.rows.map((r) => [r.code, r.onHand, r.counted])]), [["stock_count", [["PN-4", 14, "2026-12-21"], ["PN-6", 3, "2026-12-21"], ["RL-9", 31, "2026-12-21"]]]]);
  assert.deepEqual([t.is, t.on, t.unread ?? null], ["own", "2026-12-21", null]); assert.deepEqual(own[0].rows.map((r) => r.row.min), [10, 6, 20]);
  // no least on it: a stock count and nothing else
  const bare = drop("Shop count Dec 21.xlsx", saved, rows.map((r) => r.slice(0, 3))); assert.deepEqual([bare.t.is, bare.known.length, bare.own.length], ["known", 1, 0]);
  // no day at all, a day half a year gone, or no word of when it was saved: nobody can say what day it was
  for (const [name, at] of [["Shop count.xlsx", saved], ["Shop count Feb 3.xlsx", saved], ["Shop count Dec 21.xlsx", null]]) { const x = drop(name, at); assert.equal(x.known.length, 0, name); assert.match(x.t.unread, /stock count/); }
});

test("a count headed by where things stand is a count, and one that can't be read says which heading is missing or which two could be it", () => {
  const drop = (name, lines) => { const s = sortPile([{ name, at: null, sheets: [tab("Sheet1", lines)] }], { read: readAnyFile }); return { t: s.tables[0], known: s.known, own: ownFrom(s.tables, { ont: ontologyOf({ setup: {} }) }).kinds }; };
  const rows = (...heads) => [["Part", "Drawer", ...heads], ["Reed plate alto", "A1", "3", "4", "12/18/2026"], ["Reed plate tenor", "A2", "14", "8", "12/18/2026"], ["Bellows tape", "B1", "1", "2", "12/18/2026"]];
  for (const where of ["On shelf", "In the drawers", "Left"]) {
    const { t, known, own } = drop("reed parts shelf count.xlsx", rows(where, "Reorder at", "Counted")); assert.equal(t.unread ?? null, null, where);
    assert.deepEqual(known.map((k) => [k.kind, k.rows.map((r) => [r.onHand, r.counted])]), [["stock_count", [[3, "2026-12-18"], [14, "2026-12-18"], [1, "2026-12-18"]]]], where); assert.equal(own.length, 1, "its own least is kept with it");
  }
  // two places side by side: nobody can say which is the count, and the line names both
  const two = drop("reed parts shelf count.xlsx", rows("On shelf", "In the van", "Counted")); assert.equal(two.known.length, 0); assert.match(two.t.unread, /stock count.*"On shelf" and "In the van" could each be how many there are\.$/);
  // on order is not here, and nothing else says how many
  const none = drop("reed parts shelf count.xlsx", rows("On order", "Reorder at", "Counted")); assert.equal(none.known.length, 0); assert.match(none.t.unread, /No heading on it says how many there are\.$/);
  const day = drop("reed parts shelf count.xlsx", rows("On shelf", "Reorder at", "Counted").map((r) => r.slice(0, 4))); assert.equal(day.known.length, 0); assert.match(day.t.unread, /No heading on it says the day it was counted\.$/);
});
