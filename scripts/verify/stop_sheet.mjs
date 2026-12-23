/**
 * An invented dispatcher's stop sheet, as they keep it in Excel, and the software their Claude writes to hold it: for the journeys that bring a sheet in and
 * print one (journeys_made.mjs). A title above, a box drawn over two lines, headings shortened, a unit typed after a number, a day that can't be read,
 * a customer's name spelled two ways, a total at the foot and a second table below it. No business's data.
 */
import { zipOf } from "../../lib/xlsx.js";

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"), AT = "ABCDEFGH";
/** rows of cells -> an .xlsx the way a hand-kept one is, boxes drawn over several cells included. */
export const book = (name, rows, merges = []) => zipOf({ "[Content_Types].xml": "<Types/>", "xl/workbook.xml": `<workbook xmlns:r="r"><sheets><sheet name="${esc(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((c, k) => (c === "" ? "" : typeof c === "number" ? `<c r="${AT[k]}${i + 1}"><v>${c}</v></c>` : `<c r="${AT[k]}${i + 1}" t="inlineStr"><is><t>${esc(c)}</t></is></c>`)).join("")}</row>`).join("")}</sheetData><mergeCells>${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells></worksheet>` });

const SHOPS = ["Thistle Machine", "Corbin Machine", "Larkin Machine", "Kettle Brothers Brewing"], BRINGS = ["Bronze bushings", "Deburred brackets", "Shaft blanks", "Pump housings", "Spacer plates"], DAYS = ["6/8/2026", "2026-06-09", "June 10, 2026"];
/** 40 stops. moved: the same sheet a day later, one count changed and one stop more. */
export function stopRows({ moved = false } = {}) {
  const stops = Array.from({ length: 40 }, (_, i) => [SHOPS[i % 4], DAYS[i % 3], `${BRINGS[i % 5]}, lot ${i + 1}`, i === 4 ? "3 ea" : (i % 9) + 1, i % 7 === 3 ? `Dock ${i + 1}, ring first` : ""]);
  stops[9][0] = "Corbin Machne"; stops[12][1] = "when ready"; stops[21][3] = "a few";
  if (moved) { stops[2][3] = 12; stops.push(["Thistle Machine", "6/11/2026", "Shaft blanks, lot 41", 5, ""]); }
  return [["Stop sheet, week of June 8", "", "", "", ""], [], ["Cust.", "Ship date", "What", "Pcs", ""], ...stops, ["Total", "", "", moved ? 214 : 199, ""], [], ["Our trucks", ""], ["Truck", "Plts"], ["Blue", 12], ["Red box truck", 8]];
}
export const stopBook = (o) => book("Week 24", stopRows(o), ["A1:E1"]);

export const STOP_FILES = {
  "manifest.json": JSON.stringify({
    name: "Stop sheet", does: "Holds every stop of the week, and prints the driver's sheet.",
    adds: [{ id: "stop", name: "Stop", plural: "Stops", means: "one drop at one customer", key: "stop", links: { customer: "customer" }, sheet: { customer: "Cust.", goes: "Ship date", brings: "What", pieces: "Pcs" },
      properties: { stop: { type: "text", means: "which stop, named by Hubricon" }, customer: { type: "text", means: "who it goes to" }, goes: { type: "date", means: "the day it goes" }, brings: { type: "text", means: "what is on it" }, pieces: { type: "number", unit: "pieces", means: "how many pieces" }, note: { type: "text", means: "what the driver should know" }, step: { type: "text", means: "where it stands", choices: ["Planned", "Delivered"] } } }],
    reads: { customer: ["account"] }, changes: [{ kind: "stop", may: ["add", "edit", "remove"], roles: ["office"] }], open_to: ["office", "warehouse"], checks: ["a stop shows"] }, null, 2),
  "index.html": '<main>\n  <header class="k-top"><p class="k-quiet" id="sum"></p><div class="k-acts" id="acts"></div></header>\n  <div id="list"></div>\n</main>',
  "style.css": "#list { max-width: 1100px; }",
  "app.js": `const me = await hub.me();
const COLUMNS = [{ name: "Customer", of: "customer" }, { name: "Day", of: "goes", type: "date" }, { name: "What", of: "brings" }, { name: "Pieces", of: "pieces", type: "number" }, { name: "Note", of: "note" }];
let stops = [];
async function load() { stops = (await hub.read({ kind: "stop", sort: "stop", limit: 2000 })).rows; draw(); }
function draw() {
  document.querySelector("#sum").textContent = stops.length ? stops.length + " stops, " + kit.number(stops.reduce((n, s) => n + (s.pieces ?? 0), 0)) + " pieces" : "No stops yet";
  document.querySelector("#acts").replaceChildren(kit.button("Print the stop sheet", driver), kit.button("Save as a spreadsheet", () => hub.sheet(stops, { name: "Stops", columns: COLUMNS })), kit.button("Add a stop", add));
  if (!stops.length) return document.querySelector("#list").replaceChildren(kit.nothing("No stops yet. Bring in the sheet you keep, or add the first one."));
  kit.table("#list", { rows: stops, columns: COLUMNS });
}
function driver() {
  const page = kit.h("section", {}, kit.h("h1", {}, "Stops for the driver"), kit.h("p", {}, stops.length + " stops, printed " + kit.day(me.today, true)), kit.h("div", { class: "rows" }), kit.h("p", { "data-sign": "Driver" }));
  kit.table(page.querySelector(".rows"), { rows: stops, columns: COLUMNS });
  return hub.print(page);
}
function add() {
  const side = kit.open({ title: "A stop", fill: (el) => kit.form(el, { fields: [{ id: "customer", label: "Customer", required: true }, { id: "goes", label: "Day", type: "date", value: me.today }, { id: "pieces", label: "Pieces", type: "number" }],
    onSave: async (values) => { await hub.save([{ do: "add", kind: "stop", values }]); side.close(); await load(); } }) });
}
hub.changed(load);
await load();
`,
  "checks.js": `check("a stop shows", async (t) => { await hub.save([{ do: "add", kind: "stop", values: { customer: "A test customer", pieces: 2 } }]); await t.still(); t.is((await hub.read({ kind: "stop" })).total, 1, "stops"); });\n`,
};
