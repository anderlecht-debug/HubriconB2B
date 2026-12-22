/**
 * Argo's check of the release that is live now (docs/build/ARGO.md, step Five): the real readers, the real map and every
 * recipe, run on the server that just answered, on a small made-up business whose right answers are worked out here
 * without them. Before a release, scripts/argo.mjs checks it on whole invented companies; this says that what reached
 * production does the same job. Nothing is read, written or sent: it is arithmetic on text made in this file.
 *
 *   probeFiles()            -> { invoices, bills, truth }: two exports as an owner sends them, and what is in them
 *   probeProduct(tamper)    -> [{ key, name, ok, said }], a line a person reads for each thing a business relies on
 */
import { printOf } from "./argo.js";
import { importBills } from "./bill_import.js";
import { importInvoices } from "./importer.js";
import { ontologyOf } from "./ontology.js";
import { runTool } from "./tool.js";
import { RECIPES, recipe } from "./tool_recipes.js";

const DAY = 86400e3, START = Date.parse("2026-01-05T00:00:00Z"), WEEKS = 40;
const day = (n) => new Date(START + n * DAY).toISOString().slice(0, 10);
const usd = (cents) => (cents / 100).toFixed(2);
// made-up names. The last buyer stops ten weeks before the file ends, which gone_quiet must say
const BUYERS = ["Alder Test Works", "Birch Test Supply", "Cedar Test Foundry", "Dogwood Test Mfg", "Elm Test Fabrication", "Fir Test Machine"];
const ITEMS = [["T-100", "Hex bolt box", 1850], ["T-200", "Steel plate", 14200], ["T-300", "Cutting oil", 6400], ["T-400", "Shop gloves", 975]];
const QUIET = BUYERS.at(-1), QUIET_AFTER = WEEKS - 10;

export function probeFiles() {
  const lines = [["Invoice Date", "Invoice No", "Customer", "Item Code", "Description", "Qty", "Unit Price", "Amount", "Paid Date"]], bills = [["Bill Date", "Supplier", "Item Code", "Description", "Qty", "Unit Cost", "Amount"]];
  let cents = 0, orders = 0, last = null;
  for (let w = 0; w < WEEKS; w++) {
    BUYERS.forEach((who, b) => {
      if (w % 2 !== b % 2 || (who === QUIET && w >= QUIET_AFTER)) return;
      const no = `P-${1000 + orders++}`, when = day(w * 7 + (b % 5));
      last = last == null || when > last ? when : last;
      for (const k of [b % 4, (b + 1) % 4]) {
        const [code, what, unit] = ITEMS[k], qty = 2 + ((w + b + k) % 5);
        cents += qty * unit;
        lines.push([when, no, who, code, what, qty, usd(unit), usd(qty * unit), w < WEEKS - 4 ? day(w * 7 + (b % 5) + 21) : ""]);
      }
    });
    if (w % 4 === 0) ITEMS.forEach(([code, what, unit]) => bills.push([day(w * 7), "Test Metals Co", code, what, 40, usd(Math.round(unit * 0.6)), usd(Math.round(unit * 0.6) * 40)]));
  }
  const csv = (rows) => `${rows.map((r) => r.join(",")).join("\n")}\n`;
  return { invoices: csv(lines), bills: csv(bills), truth: { lines: lines.length - 1, bills: bills.length - 1, cents, orders, customers: BUYERS.length, items: ITEMS.length, quiet: QUIET, last } };
}

const num = (n) => Number(n).toLocaleString("en-US");
/** tamper changes one of the parts, for the test that a broken release is caught. */
export function probeProduct({ readInvoices = importInvoices, readBills = importBills, mapOf = ontologyOf, book = RECIPES } = {}) {
  const f = probeFiles(), t = f.truth, out = [];
  const say = (key, name, work) => {
    let r;
    try { r = work(); } catch (e) { r = { ok: false, said: `It fails: ${String(e?.message ?? e).slice(0, 160)}` }; }
    out.push({ key, name, ...r });
    return r;
  };
  let rows = [], bills = [], ont = null;
  say("invoices", "Reads an invoice export", () => {
    rows = readInvoices(f.invoices).rows;
    const cents = rows.reduce((n, r) => n + (r.cents ?? 0), 0), ok = rows.length === t.lines && cents === t.cents;
    return { ok, said: ok ? `${num(t.lines)} lines in, ${num(rows.length)} read, and the dollars match to the cent.` : `${num(t.lines)} lines went in and ${num(rows.length)} were read${cents === t.cents ? "" : ", and the dollars don't match"}.` };
  });
  say("bills", "Reads supplier bills", () => {
    bills = readBills(f.bills).rows;
    return { ok: bills.length === t.bills, said: bills.length === t.bills ? `${num(t.bills)} lines in, ${num(bills.length)} read.` : `${num(t.bills)} lines went in and ${num(bills.length)} were read.` };
  });
  say("map", "Maps the business", () => {
    ont = mapOf({ rows, bills });
    const n = (kind) => ont.things(kind).length, got = { customers: n("customer"), items: n("item"), orders: n("order") };
    const ok = Object.keys(got).every((k) => got[k] === t[k]);
    return { ok, said: ok ? `${got.customers} customers, ${got.items} items and ${num(got.orders)} orders found, as they are in the files.` : `The files hold ${t.customers} customers, ${t.items} items and ${num(t.orders)} orders. The map has ${got.customers}, ${got.items} and ${num(got.orders)}.` };
  });
  say("quiet", "Finds who stopped buying", () => {
    const r = recipe("gone_quiet", {}, { files: { rows, bills } });
    if (!r.tool) return { ok: false, said: r.say };
    const list = runTool(r.tool, ont).blocks.find((b) => Array.isArray(b.rows))?.rows ?? [], names = list.map((x) => x.title ?? x.key);
    const ok = names.length === 1 && JSON.stringify(list).includes(t.quiet);
    return { ok, said: ok ? "One customer in the files stopped, and it names that one and nobody else." : `One customer in the files stopped. It names ${names.length ? names.slice(0, 3).join(", ") : "nobody"}.` };
  });
  say("tools", "Builds every kind of tool", () => {
    const broke = Object.keys(book).filter((id) => {
      const need = book[id].inputs, given = { ...(need.item?.required ? { item: ITEMS[0][0] } : {}), ...(need.days?.required ? { days: 60 } : {}) };
      const r = recipe(id, given, { files: { rows, bills } });
      return !r.tool || printOf(r.tool, ont).breaks;
    });
    const all = Object.keys(book).length;
    return { ok: !broke.length, said: broke.length ? `${broke.length} of ${all} don't work: ${broke.slice(0, 4).map((x) => x.replace(/_/g, " ")).join(", ")}.` : `All ${all} built and ran.` };
  });
  return out;
}
