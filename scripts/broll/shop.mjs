/**
 * The invented shop the demo's clips are filmed on (scripts/broll/clips.mjs): Larkfield Machine, a job shop of eleven people, with the files such a
 * shop has: what its books export, and the spreadsheets it keeps by hand. Every name, part and figure is made up, and the clips say so.
 *
 *   shopFiles()      -> [{ name, mimeType, buffer }], as a file box takes them
 *   TODAY, OWNER     the day it is filmed on, and who signs in
 *   ASK              what the owner says is missing, in their words
 */
import { xlsxOf } from "../fixtures/xlsx.mjs";

export const TODAY = "2027-01-11", BUSINESS = "Larkfield Machine", OWNER = "Dana";
export const ASK = "Our job board is a spreadsheet only one person can follow. Show me every job by machine and day, let me drag a job when things move, and tell me which ones won't make their due date.";

const DAY = 86400000, plus = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Who they make for: [name, what it buys, orders a month] */
const CUSTOMERS = [
  ["Brightwater Pump", [0, 1, 2, 9], 5], ["Tamarack Conveyor", [3, 4, 5, 10], 4], ["Osprey Lift", [1, 6, 7], 4], ["Fenwick Packaging", [3, 8, 11], 3], ["Redfern Agri Equipment", [4, 5, 12], 3],
  ["Stonebridge Hydraulics", [0, 2, 9, 13], 3], ["Calloway Trailer", [6, 7, 12], 2], ["Ironvale Mining Supply", [5, 10, 13], 2], ["Northgate Printing", [8, 11], 2], ["Thistle Marine", [1, 9], 1],
];
/** [code, name, price] */
const PARTS = [
  ["LM-1040", "Pump shaft, 1-1/4 x 14", 86], ["LM-1052", "Bearing housing, 6 in", 142], ["LM-1066", "Seal plate, 304 stainless", 58], ["LM-2010", "Idler roller, 24 in", 118], ["LM-2024", "Drive sprocket hub", 74],
  ["LM-2031", "Take-up bracket", 39], ["LM-3005", "Pivot pin, 2 x 9", 31], ["LM-3012", "Lift arm bushing", 22], ["LM-4001", "Guide rail, 36 in", 97], ["LM-1071", "Impeller spacer", 27],
  ["LM-2048", "Tail pulley shaft", 164], ["LM-4013", "Cam follower block", 68], ["LM-3020", "Hitch plate, 1/2 in", 53], ["LM-1088", "Valve body, 4140", 211],
];
const SUPPLIERS = [["Pell Steel", [["Bar stock, 4140, per ft", 11.4], ["Round bar, 1018, per ft", 6.2], ["Plate, A36, per sq ft", 18.5]]], ["Corbin Tool", [["Carbide inserts, box of 10", 74], ["End mills, 1/2 in", 38]]], ["Wexford Stainless", [["Plate, 304, per sq ft", 46]]], ["Alder Heat Treat", [["Heat treat, per lot", 165]]]];
/** By what the shop calls them: the films are on the public site, which names no other company. */
const MACHINES = [["Mill 1", "Mill", "2016"], ["Lathe 1", "Lathe", "2018"], ["Lathe 2", "Lathe", "2014"], ["Lathe 3", "Lathe", "2011"], ["Hand mill", "Manual mill", "1989"]];

/** The job board as the shop keeps it: [job, customer, part, qty, machine, runs: days from today, due: days from today, status] */
const JOBS = [
  ["5180", 0, 0, 40, 1, 0, 1, "Running"], ["5181", 2, 6, 120, 2, 0, 2, "Running"], ["5182", 1, 3, 24, 3, 0, 3, "Running"], ["5183", 3, 8, 18, 0, 0, 2, "Running"], ["5184", 5, 13, 12, 0, 1, 4, "Material in"],
  ["5185", 4, 5, 60, 4, 1, 4, "Material in"], ["5186", 6, 12, 36, 0, 3, 2, "Material in"], ["5187", 1, 10, 8, 1, 2, 7, "Material in"], ["5188", 0, 2, 50, 0, 2, 8, "Waiting on stock"], ["5189", 7, 4, 30, 2, 2, 7, "Material in"],
  ["5190", 2, 7, 200, 3, 2, 8, "Material in"], ["5191", 9, 9, 75, 1, 3, 9, "Waiting on stock"], ["5192", 8, 11, 20, 4, 3, 9, "Waiting on stock"], ["5193", 5, 0, 32, 2, 4, 10, "Waiting on stock"], ["5194", 3, 3, 16, 3, 4, 10, "Waiting on stock"],
  ["5195", 4, 12, 48, 0, 4, 11, "Waiting on stock"],
];

const csv = (rows) => Buffer.from(rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : v)).join(",")).join("\n") + "\n");
const book = (name, rows) => ({ name: `${name}.xlsx`, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(xlsxOf({ [name]: rows })) });
const sheet = (name, rows) => ({ name: `${name}.csv`, mimeType: "text/csv", buffer: csv(rows) });
const d = (iso) => ({ day: iso });

export function shopFiles() {
  const r = rng(11), int = (a, b) => a + Math.floor(r() * (b - a + 1)), sales = [], bills = [];
  for (let m = 364; m >= 3; m -= 1) for (const [name, buys, often] of CUSTOMERS) if (r() < often / 30) for (const p of buys.filter(() => r() < 0.55).slice(0, 3)) sales.push([plus(TODAY, -m), name, ...PARTS[p]]);
  let no = 7400, last = ""; const invoices = sales.map(([date, name, code, part, price]) => { if (`${date}${name}` !== last) { no += 1; last = `${date}${name}`; } const qty = int(2, 16) * 5; return [no, date, name, code, part, qty, price.toFixed(2), (qty * price).toFixed(2)]; });
  for (let m = 350; m >= 4; m -= 7) { const [name, sells] = SUPPLIERS[int(0, SUPPLIERS.length - 1)]; for (const [what, cost] of sells.filter((_, i) => i === 0 || r() < 0.6)) { const qty = int(2, 40); bills.push([`B-${2000 + m}`, plus(TODAY, -m), name, what, qty, cost.toFixed(2), (qty * cost).toFixed(2)]); } }
  return [
    sheet("Invoices 2026", [["Invoice", "Date", "Customer", "Item code", "Item", "Qty", "Price", "Amount"], ...invoices]),
    sheet("Supplier bills 2026", [["Bill", "Date", "Supplier", "Item", "Qty", "Cost", "Amount"], ...bills]),
    sheet("Customer list", [["Customer", "Contact", "Phone", "Terms"], ...CUSTOMERS.map(([name], i) => [name, ["Ray", "Priya", "Tom", "Alicia", "Ken", "Joan", "Luis", "Meg", "Owen", "Faye"][i], `555-01${10 + i}`, i % 3 ? "Net 30" : "Net 45"])]),
    book("Job board", [["Job", "Customer", "Part", "Qty", "Machine", "Runs", "Due", "Status"], ...JOBS.map(([job, c, p, qty, m, runs, due, status]) => [job, CUSTOMERS[c][0], PARTS[p][1], qty, MACHINES[m][0], d(plus(TODAY, runs)), d(plus(TODAY, due)), status])]),
    book("Machines", [["Machine", "Kind", "Year", "Next service"], ...MACHINES.map(([name, kind, year], i) => [name, kind, year, d(plus(TODAY, [18, 44, 9, 71, 30][i]))])]),
    book("Tool crib", [["Tool", "Bin", "On hand", "Reorder at"], ["1/2 end mill", "A1", 14, 6], ["3/8 end mill", "A2", 9, 6], ["CNMG 432 insert", "B1", 40, 20], ["DNMG 431 insert", "B2", 25, 20], ["3/8-16 tap", "C1", 7, 4], ["No. 7 drill", "C2", 12, 5], ["2 in face mill", "D1", 3, 1]]),
  ];
}
