// Get anything out (lib/get_out.js, docs/build/OUT.md): a built list, a kind's page and a grid as a spreadsheet with
// every row, a built list as a page that prints, and the weekly report (lib/weekly_report.js). On an invented business
// bigger than any screen shows.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROLES, seatOf, veil } from "./access.js";
import { readFile } from "./formats.js";
import { fileOf, kindOut, listOut, paperOf } from "./get_out.js";
import { mapShape, ontologyOf } from "./ontology.js";
import { LIST_READINGS, MEASURES, readOwn } from "./own.js";
import { businessFile, businessParams, businessScreen } from "./owner_business.js";
import { RECIPES } from "./tool_recipes.js";
import { reportAnswer, reportOf, reportView } from "./weekly_report.js";

const day = (n) => new Date(Date.UTC(2026, 10, 27) + n * 86400000).toISOString().slice(0, 10);
const WHO = Array.from({ length: 260 }, (_, i) => `Shop ${String(i + 1).padStart(3, "0")}`);
const ROWS = WHO.flatMap((who, i) => [0, 1].map((n) => ({ line: i * 2 + n + 2, who, invoice: `${i}-${n}`, when: day(-200 + (i % 100) + n * 40), what: `Part ${i % 30}`, code: `P-${i % 30}`, qty: 2 + n, unitCents: 1000 + i, cents: (2 + n) * (1000 + i), due: day(-170 + (i % 100) + n * 40), paid: n ? null : day(-150 + (i % 100)) })));
const SETUP = { business: "Marlow Fabrication", steps: { opened_at: "2026-10-01T00:00:00Z" },
  kinds: { machine: { name: "Machine", plural: "Machines", means: "each machine on the floor", key: "name", properties: { name: { type: "text", means: "its name" }, hours: { type: "number", unit: "hours", means: "hours run" }, serviced: { type: "date", means: "its last service" } } } },
  entered: { machine: Array.from({ length: 70 }, (_, i) => ({ name: `Lathe ${i + 1}`, hours: i * 10, serviced: day(-i) })) } };
const kept = (raw) => { const r = readOwn({ asked: "What they typed", ...raw }, { rows: ROWS, map: mapShape(SETUP) }); assert.ok(r.own, r.say); return r.own; };
const EVERY = kept({ name: "Every customer", tool: { name: "x", of: "customer", filters: ["orders"], blocks: [{ id: "t", block: "table", show: ["account", "last_order", "spend_usd"], sort: [{ by: "spend_usd", dir: "desc" }], limit: 10 }] } });
const MACHINES = kept({ name: "Machines", tool: { name: "x", of: "machine", blocks: [{ id: "t", block: "table", show: ["name", "hours", "serviced"], limit: 5 }] } });
const GRID = kept({ name: "By month", tool: { name: "x", of: "order_line", blocks: [{ id: "p", block: "pivot", rows: [{ property: "account" }], column: { property: "date", bucket: "month" }, measures: [{ op: "sum", property: "amount_usd" }], limit: 20 }] } });
const LINES = kept({ name: "Every line", query: { table: "invoice_lines", limit: 200 } });
const OWN = [EVERY, MACHINES, GRID, LINES];
const INPUTS = { rows: ROWS, bills: [], files: { invoices: "sales.csv" }, setup: SETUP, own: OWN };
const FULL = seatOf({ role: "owner" });
const file = (p, seat = FULL, inputs = INPUTS) => businessFile(inputs, businessParams(new URLSearchParams({ ...p, file: p.file ?? 1 }).toString()), { seat });
const read = async (f) => Object.fromEntries((await readFile(f.bytes, { apart: true })).sheets.map((s) => [s.name, s.text.trim().split("\n")]));

test("a built list's file has every row where its screen stops, numbers and dates as they are, and says what it is", async () => {
  const f = file({ tool: "Every customer" });
  assert.equal(f.name, `Marlow Fabrication Every customer ${ROWS.reduce((m, r) => (r.when > m ? r.when : m), "")}.xlsx`);
  const sheets = await read(f);
  assert.equal(sheets["Every customer"].length, 261, "a heading and every customer");
  assert.match(sheets["Every customer"][0], /Account.*Last order.*Spend/);
  assert.match(sheets["Every customer"][1], /^Shop 260,2026-\d\d-\d\d,62\.95$/);
  assert.match(sheets["About this file"].join("\n"), /Marlow Fabrication[\s\S]*Every customer[\s\S]*260[\s\S]*last day/);
  // a query stops at 200 rows on a screen; each of its columns is its own here
  const lines = (await read(file({ tool: "Every line" })))["Every line"];
  assert.equal(lines.length, 521);
  assert.ok(lines[0].split(",").length > 6, lines[0]);
});

test("a board or a calendar with no table beside it comes out as rows: every card, its name, where it stands and what it shows", async () => {
  for (const [name, block, head] of [["Board", { block: "board", by: "name", show: ["hours"], limit: 5 }, "Name,Hours"], ["Diary", { block: "calendar", date: "serviced", show: ["hours"] }, "Machine,Serviced,Hours"]]) {
    const own = kept({ name, tool: { name: "x", of: "machine", blocks: [{ id: "b", ...block }] } });
    const rows = (await read(file({ tool: name }, FULL, { ...INPUTS, own: [own] })))[name];
    assert.equal(rows.length, 71, `${name}: a heading and every machine`);
    assert.match(rows[0], new RegExp(`^${head}`, "i"));
    assert.ok(rows.some((r) => r.startsWith("Lathe 70,") && r.endsWith("690")), rows[1]);
  }
});

test("a grid's file has every group and every period, and no total among its rows", async () => {
  const rows = (await read(file({ tool: "By month" })))["By month"];
  assert.equal(rows.length, 261);
  assert.doesNotMatch(rows.join("\n"), /more|^Total/m);
  const sum = rows.slice(1).reduce((s, r) => s + Number(r.split(",").at(-1)), 0);
  assert.ok(Math.abs(sum - ROWS.reduce((s, r) => s + r.cents, 0) / 100) < 0.01, "the rows add up to the invoices");
});

test("every recipe, measure and reading has a file with the rows its list counts", () => {
  const bills = ROWS.slice(0, 60).map((r, i) => ({ line: i + 2, supplier: "Corvid Steel", when: day(-60 + i), what: r.what, code: r.code, qty: 5, unitCents: 500 + i * 9, cents: 5 * (500 + i * 9) }));
  const inputs = { ...INPUTS, bills, sheet: [{ line: 2, code: "P-1", what: "Part 1", onHand: 2, counted: day(-1) }] };
  const lists = [...Object.entries(RECIPES).map(([id, r]) => ({ recipe: id, inputs: Object.fromEntries(Object.entries(r.inputs).filter(([, i]) => i.required).map(([k, i]) => [k, i.type === "number" ? 30 : "P-1"])) })),
    ...Object.entries(MEASURES).map(([measure, m]) => ({ measure, op: "over", value: 1, ...(/item/.test(measure) && m.needs === "item" ? { item: "P-1" } : {}) })), ...Object.keys(LIST_READINGS).map((reading) => ({ reading }))];
  let whole = 0;
  for (const raw of lists) {
    const own = kept({ name: "One", ...raw }), out = listOut({ ...inputs, own: [own] }, { tool: "One" }, { seat: FULL });
    if (out.say) { assert.match(out.say, /need|file/i); continue; }
    for (const t of out.tables) for (const r of t.rows) assert.equal(r.length, t.columns.length, JSON.stringify(raw));
    assert.ok(out.tables.length, JSON.stringify(raw));
    assert.ok(fileOf(out).bytes.length > 500); whole++;
  }
  assert.ok(whole > 15, `${whole} lists with a file`);
});

test("every one of a kind, the business's own kinds too, and a view of the fill-in sheet", async () => {
  assert.equal((await read(file({ thing: "customer" }))).Customers.length, 261);
  const machines = (await read(file({ thing: "machine" }))).Machines;
  assert.equal(machines.length, 71);
  assert.deepEqual([machines[0], machines[1]], ["Name,Hours,Serviced", `Lathe 1,0,${day(0)}`]);
  assert.equal((await read(file({ tool: "Machines" }))).Machines.length, 71);
  const sheet = (await read(file({ thing: "customer", sheet: "kind" })))["Customers to fill in"];
  assert.equal(sheet.length, 261, "past the 100 a screen of it shows");
  assert.match(file({ thing: "customer", sheet: "kind" }).name, /Customers to fill in, no kind 2026/, "a view's file is told from the whole one by its name");
  const heads = (await read(file({ thing: "customer" }))).Customers[0].split(",");
  assert.equal(new Set(heads).size, heads.length, `no two columns of one name: ${heads}`);
  for (const p of [{ thing: "customer" }, { thing: "machine" }, { thing: "customer", sheet: 1 }]) assert.match(businessScreen(INPUTS, businessParams(new URLSearchParams(p).toString())), /data-download="[^"]*file=1"/, JSON.stringify(p));
  assert.equal(file({ thing: "customer", key: "Shop 001" }), null);
  assert.equal(file({ tool: "No such list" }), null);
});

test("more lines than one download holds come in parts, none left out and none twice", async () => {
  const rows = Array.from({ length: 90_000 }, (_, i) => [i, "a", "b", "c", "d"]), out = { name: "Big", said: "x", tables: [{ columns: ["n", "a", "b", "c", "d"].map((label) => ({ label })), rows }] };
  const one = fileOf(out), two = fileOf(out, { part: 2 });
  assert.equal(one.parts, 2); assert.match(two.name, /, part 2 of 2\.xlsx$/);
  assert.equal((await read(one)).Big.length - 1 + (await read(two)).Big.length - 1, 90_000);
  assert.equal(fileOf(out, { part: 3 }).bytes, undefined);
});

test("a part stays under what one answer may carry however long the words, with every row in one of them", async () => {
  // words nothing packs well: a line's own description, a hundred letters of it, no two alike
  let s = 7; const letter = () => { s = (s * 16807) % 2147483647; return String.fromCharCode(97 + (s % 26)); };
  const long = (i) => `${i} ${Array.from({ length: 100 }, letter).join("")}`, columns = ["n", "what", "who"].map((label) => ({ label }));
  const out = { name: "Long", said: "x", tables: [{ columns, rows: Array.from({ length: 80_000 }, (_, i) => [i, long(i), "Shop"]) }, { columns, name: "After", rows: [[1, "a", "b"]] }] };
  const first = fileOf(out); let rows = 0;
  assert.ok(first.parts > 1);
  for (let part = 1; part <= first.parts; part++) {
    const f = part === 1 ? first : fileOf(out, { part }); assert.ok(f.bytes.length < 4_300_000, `part ${part}: ${f.bytes.length}`);
    rows += ((await read(f)).Long?.length ?? 1) - 1;
  }
  assert.equal(rows, 80_000);
});

test("a file and a page say what their screen says: the filter on, what a grid counts, how many lines more, an older version", async () => {
  // Lines can be narrowed by item; with nothing picked, no filter is said, and picked, it is in the file's name too
  const own = [kept({ name: "Lines", tool: { name: "x", of: "order_line", filters: ["item"], blocks: [{ id: "t", block: "table", show: ["item", "qty"] }] } }), kept({ name: "By shop", query: { table: "invoice_lines", group_by: ["item"], measures: [{ op: "sum", field: "qty" }] } }), GRID];
  const inputs = { ...INPUTS, own }, about = async (p) => (await read(file(p, FULL, inputs)))["About this file"].join("\n");
  assert.doesNotMatch(await about({ tool: "Lines" }), /filtered by/);
  assert.match(await about({ tool: "Lines", "f.item": "Part 3" }), /Only,item: Part 3/);
  assert.match(file({ tool: "Lines", "f.item": "Part 3" }, FULL, inputs).name, /Lines, item Part 3 2026/);
  assert.match(await about({ tool: "By month" }), /Total amount by account and month\./);
  assert.match((await read(file({ tool: "By shop" }, FULL, inputs)))["By shop"][1], /and \d+ more"?$/, "at most twelve lines are named, and the rest counted");
  // the newest version can't be worked out on this map, so the one before it is what is shown, and what goes out says so
  const old = { ...MACHINES, tool: { ...MACHINES.tool, blocks: [{ ...MACHINES.tool.blocks[0], show: ["name", "gone_since"] }] }, versions: [MACHINES] };
  const back = { ...INPUTS, own: [old] }, out = listOut(back, { tool: "Machines" }, { seat: FULL });
  if (out.tables) { assert.match(out.notes?.join() ?? "", /version from before it/); assert.match((await read(file({ tool: "Machines" }, FULL, back)))["About this file"].join(), /version from before it/); assert.match(businessScreen(back, businessParams("tool=Machines&print=1")), /dc-said[^<]*>[^<]*version from before it/); }
  else assert.fail(`no older version was shown: ${out.say}`);
});

test("a business's name never breaks its file's: a character cut in half is dropped", () => {
  const f = businessFile({ ...INPUTS, setup: { ...SETUP, business: `${"a".repeat(139)}🚀 Works` } }, businessParams("thing=customer&file=1"), { seat: FULL });
  assert.doesNotThrow(() => encodeURIComponent(f.name));
});

test("a role's file holds what its screen does: no hidden column, no hidden row, and a list that is shut has none", async () => {
  const seat = seatOf({ role: "warehouse", sees_costs: ROLES.warehouse.costs, sees_prices: ROLES.warehouse.prices });
  const customers = await read(file({ thing: "customer" }, seat)), list = await read(file({ tool: "Every customer" }, seat));
  assert.doesNotMatch(customers.Customers[0], /spend|order usd|open/i);
  assert.equal(list["Every customer"][0], "Account,Last order");
  assert.equal(list["Every customer"].length, 261);
  assert.equal(file({ thing: "price" }, seat), null);
  assert.equal(file({ tool: "By month" }, seat), null);
  assert.equal(file({ report: 1 }, seat, { ...INPUTS, setup: { ...SETUP, report: { lists: ["Every customer"], day: 1 } } }), null);
  assert.deepEqual(kindOut(veil(ontologyOf(INPUTS), seat), "customer").tables[0].columns.filter((c) => c.unit === "$" || c.unit === "%" && !/gap/i.test(c.label)), []);
});

test("a built list prints with the business's name, the files' last day and every row; past what a page holds it says so", async () => {
  const html = businessScreen(INPUTS, businessParams("tool=Machines&print=1"));
  assert.match(html, /<p class="dc-biz">Marlow Fabrication<\/p>/); assert.match(html, /Through [A-Z][a-z]+ \d+, 2026/);
  assert.equal((html.match(/Lathe \d+/g) ?? []).length, 70);
  assert.match(html, /data-doc-print/);
  assert.match(businessScreen(INPUTS, businessParams("tool=By month&print=1")), /<tbody class="dc-foot"><tr><td class="dc-name"[^>]*>Total<\/td>/);
  // more columns than a page holds upright: it prints on its side
  const weeks = { ...INPUTS, own: [kept({ name: "By week", tool: { ...GRID.tool, blocks: [{ ...GRID.tool.blocks[0], column: { property: "date", bucket: "week" } }] } })] };
  assert.match(businessScreen(weeks, businessParams("tool=By week&print=1")), /class="dc-paper is-wide"/);
  // and what no sheet holds across comes in several tables, each naming its rows, with every week on one of them
  const wide = businessScreen(weeks, businessParams("tool=By week&print=1")), heads = [...wide.matchAll(/<table class="dc-table"><thead><tr>(.*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<th[^>]*>([^<]*)/g)].map((x) => x[1]));
  const all = (await read(businessFile(weeks, businessParams("tool=By week&file=1"), { seat: FULL })))["By week"][0].match(/"[^"]*"|[^,]+/g).length;   // a week is said with its year, a comma in it
  assert.ok(heads.length > 1 && heads.every((h) => h.length <= 9 && h[0] === "Account"), JSON.stringify(heads));
  assert.equal(heads.reduce((n, h) => n + h.length - 1, 1), all, "every column of the file, its total too");
  assert.match(businessScreen(INPUTS, businessParams("tool=Every line&print=1")), /The first 500 of 520\.[\s\S]*The spreadsheet has every one/);
  // a filter on the screen is on the page and in the file
  const only = { ...INPUTS, own: [kept({ name: "Lines", tool: { name: "x", of: "order_line", filters: ["item"], blocks: [{ id: "t", block: "table", show: ["item", "qty"] }] } })] };
  assert.match(businessScreen(only, businessParams("tool=Lines&f.item=Part 3&print=1")), /Only item: Part 3\./);
  assert.match(businessScreen(only, businessParams("tool=Lines&f.item=Part 3")), /data-download="tool=Lines&amp;f\.item=Part\+3&amp;file=1"/);
});

test("the weekly report: lists the owner keeps and a day, one page and one file, and nothing it can't make", async () => {
  const at = "2026-12-22T15:00:00Z", save = (asked, inputs = INPUTS) => reportAnswer(inputs, { do: "save", ...asked }, { at });
  assert.match(save({ lists: [], day: 1 }).say, /at least one/); assert.match(save({ lists: ["Nobody's"], day: 1 }).say, /at least one/);
  assert.match(save({ lists: ["Machines"], day: 8 }).say, /day/); assert.match(save({ lists: ["Machines"], day: 1 }, { ...INPUTS, own: [] }).say, /Turn on a list/);
  const r = save({ lists: ["machines", "Every customer"], day: 1 });
  assert.deepEqual(r.setup.report, { lists: ["Every customer", "Machines"], day: 1, at });
  assert.equal(r.setup.business, "Marlow Fabrication", "the rest of the setup is as it was");
  const inputs = { ...INPUTS, setup: r.setup };
  // Tuesday 22 December: the next Monday is the 28th, and that day it is ready
  assert.deepEqual(reportView(inputs, "2026-12-22"), { lists: ["Every customer", "Machines"], day: 1, name: "Monday", ready: false, next: "2026-12-28" });
  assert.equal(reportView(inputs, "2026-12-28").ready, true);
  assert.deepEqual(Object.keys(await read(file({ report: 1 }, FULL, inputs))), ["Every customer", "Machines", "About this file"]);
  const html = businessScreen(inputs, businessParams("report=1"), { day: "2026-12-28" });
  assert.match(html, /Today(&#39;|')s is below/); assert.match(html, /<h3>Machines<\/h3>/); assert.match(html, /The first 50 of 260/);
  assert.match(businessScreen(inputs, businessParams("report=1"), { seat: seatOf({ role: "sales", sees_prices: true }) }), /hidden for your role/);
  // a list taken out of Hubris leaves the report; with none left there is no report
  assert.deepEqual(reportOf({ ...inputs, own: [MACHINES] }).lists, ["Machines"]);
  assert.equal(reportOf({ ...inputs, own: [] }), null);
  assert.equal(reportAnswer(inputs, { do: "stop" }, { at }).setup.report, undefined);
});

test("a list that prints is headed as its screen is, while its file keeps the field's own name", () => {
  const out = listOut(INPUTS, { tool: "Every customer" }, { seat: FULL }), paper = paperOf([out], { title: "Every customer" });
  assert.deepEqual(paper.blocks[0].tables[0].columns.map((c) => c.label), ["Name", "Last ordered", "Bought, all time"]);
  assert.deepEqual(out.tables[0].columns.map((c) => c.label), ["Account", "Last order", "Spend"]);
});
