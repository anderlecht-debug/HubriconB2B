/** Any shop's job board is its jobs: every line of it on the map, never sales, a bank statement or a question about an invoice's date (lib/job_board.js). */
import test from "node:test";
import assert from "node:assert/strict";
import { BOARDS, MORE_BOARDS } from "../scripts/trial/pile/boards.mjs";
import { filesOf } from "../scripts/trial/pile/judge.mjs";
import { fromStages, isBoard, withHeads, withYears } from "./job_board.js";
import { readAnyFile } from "./owner_route.js";
import { ownFrom, sortPile } from "./pile.js";
import { goesIn, isTheirWork } from "./pile_door.js";

for (const b of [...BOARDS, ...MORE_BOARDS]) test(`${b.trade}: ${b.file.name} is ${b.jobs} jobs`, async () => {
  const [f] = await filesOf({ files: [b.file] }), sorted = sortPile([f], { read: readAnyFile }), own = ownFrom(sorted.tables, {}), k = own.kinds.find((x) => x.spec.plural === b.called);
  assert.deepEqual([sorted.known.length, sorted.asks.length + own.asks.length], [0, 0]);
  assert.equal(k?.rows.length, b.jobs, own.kinds.map((x) => `${x.spec.plural} ${x.rows.length}`).join());
  for (const v of b.kept) assert.ok(Object.values(k.rows[0].row).some((x) => x === v || String(x).startsWith(String(v))), `${v} isn't on ${JSON.stringify(k.rows[0].row)}`);
  if (b.customers) { const by = k.cols.find((c) => /^(?:for|who|cust(?:omer)?|client|hunter|name|column b)$/i.test(c.said)); assert.equal(new Set(k.rows.map((r) => r.row[by.p])).size, b.customers); }
  if (f.sheets.length > 1) return;
  // the same file by itself: whatever its importers make of it, it goes in as a list of theirs
  const text = f.sheets[0].text, got = readAnyFile(text, {});
  assert.ok(got.kind ? isTheirWork(f.name, text, got.kind) : goesIn(f.name, text, got.pick ? got.pick.missing ?? [] : null, readAnyFile), `${got.kind} ${got.ask}`);
});

test("sales, a bank statement, quotes and orders to a supplier are no job board", () => {
  const is = (heads, said) => isBoard({ heads: heads.split(","), said });
  assert.equal(is("Invoice,Date,Customer,Item,Qty,Amount", "Sales 2026"), false);
  assert.equal(is("Invoice No,Customer,Job,Due,Amount,Status", "Jobs billed"), false);
  assert.equal(is("PO,Vendor,Item,Qty,Due", "Floor stock on order"), false);
  assert.equal(is("Quote,Customer,Needed,Status", "Quotes 2026"), false);
  assert.equal(is("Customer,Item,Qty,Due", "Open orders"), false);
  assert.equal(isTheirWork("sales.csv", "Date,Customer,Item,Qty,Amount\n2026-05-04,Ash,Hinge,2,12.50\n2026-05-05,Bay,Bolt,4,40.00\n", "invoices"), false);
  assert.equal(isTheirWork("export.csv", "Date,Description,Status,Amount,Balance\n2026-05-04,Fuel,Posted,-40.00,960.00\n2026-05-05,Deposit,Posted,100.00,1060.00\n2026-05-06,Rent,Posted,-500.00,560.00\n", "statement"), false);
});

test("a list with headings keeps them, and one without loses no line", () => {
  const t = (rows) => ({ bare: false, heads: rows[0], head: 1, above: [], body: rows.slice(1).map((cells, i) => ({ line: i + 2, cells })) });
  const named = t([["Job", "For", "Due"], ["Gate", "Ash", "2026-08-01"], ["Rail", "Bay", "2026-08-02"], ["Stair", "Cy", "2026-08-03"]]); assert.equal(withHeads(named), named);
  const sizes = t([["Size", "100", "250"], ["2x3", "0.10", "0.08"], ["4x6", "0.20", "0.15"], ["5x7", "0.30", "0.25"]]); assert.equal(withHeads(sizes), sizes);
  const none = withHeads(t([["Gate", "Ash", "2026-08-01"], ["Rail", "Bay", "2026-08-02"], ["Stair", "Cy", "2026-08-03"]])); assert.deepEqual([none.heads, none.body.length, none.body[0].line], [["Column A", "Column B", "Day"], 3, 1]);
});

test("a column a stage is a job a box; ticks under stages are not", () => {
  const t = (heads, ...rows) => ({ bare: false, heads, head: 1, above: [], body: rows.map((cells, i) => ({ line: i + 2, cells })) });
  assert.deepEqual(fromStages(t(["To cut", "Welding", "Ready"], ["Gate Ash", "Rail Bay", "Stair Cy"], ["Fence Dee", "", ""])).body.map((r) => r.cells.join(": ")), ["Gate Ash: To cut", "Fence Dee: To cut", "Rail Bay: Welding", "Stair Cy: Ready"]);
  const ticks = t(["Cutting", "Welding", "Ready"], ["x", "x", ""], ["x", "", ""], ["x", "x", "x"]); assert.equal(fromStages(ticks), ticks);
});

test("a day with no year takes the one all the others say, and none where they don't agree", () => {
  assert.deepEqual(withYears(["8/21/26", "Aug 28", "", "2026-10-02", "9/4"]), ["8/21/26", "Aug 28, 2026", "", "2026-10-02", "9/4/2026"]);
  assert.equal(withYears(["Dec 28", "2026-12-20", "2027-01-04"]), null); assert.equal(withYears(["Aug 28", "Sept 4"]), null); assert.equal(withYears(["1/2", "3/4", "0.5"]), null);
});

test("a log of theirs sent alone, with no product and no money on it, goes in as a list; sales under odd headings are still asked about", () => {
  const goes = (name, text) => { const got = readAnyFile(text, {}); return got.kind ? got.kind : goesIn(name, text, got.pick ? got.pick.missing ?? [] : null, readAnyFile); };
  const log = (heads, rows) => `${heads}\n${rows.join("\n")}\n`;
  assert.equal(goes("callbacks.csv", log("Date,Customer,Problem,Who went,Hours,Fixed,What we did", ["2/3/2026,Ash Mill,drips at wall,Tom,2,Y,new flashing", "2/13/2026,Bay Foundry,loose bolt,Ana,1,Y,tightened", "2/24/2026,Cy Forge,rust at weld,Tom,3,N,"])), true);
  assert.equal(goes("visits.csv", log("Date,Customer,Who went,Miles,Job #,Notes", ["2/3/2026,Ash Mill,Tom,140,2201,left samples", "2/13/2026,Bay Foundry,Ana,212,2207,new buyer"])), true);
  // a number that could be what it came to, whatever it is called
  assert.equal(goes("export.csv", log("Date,Customer,Widget,Sum", ["2/3/2026,Ash Mill,Hinge,140", "2/13/2026,Bay Foundry,Bolt,90"])), false);
  assert.equal(goes("export.csv", log("Date,Customer,Widget,Worth", ["2/3/2026,Ash Mill,Hinge,$14", "2/13/2026,Bay Foundry,Bolt,$9"])), false);
  assert.equal(goes("export.csv", log("Date,Customer,Widget,N,Each,Ext", ["2/3/2026,Ash Mill,Hinge,2,7,14", "2/13/2026,Bay Foundry,Bolt,3,3,9"])), false);
});
