/**
 * Supplier bills (docs/build/ONTOLOGY.md, "The pipeline, measured"): any bill export to { line, supplier, when, code,
 * what, qty, unitCents, unitExact?, cents, credit, bill? } a line (unitExact: the unit cost in dollars, where it has a part
 * of a cent, lib/unit_cost.js; bill: its number, where the file has one; unit, pack: what it is counted in and how many one
 * holds, where the file says, lib/unit_words.js), one supplier however its name was typed. Apart from lib/importer.js so
 * /start's first screen, which reads only invoices, does not carry it. Pure.
 *   importBills(text) -> { rows, ask, headings, saw, left, spelled }   the last four what lib/passage.js shows of the reading
 *   billsFrom(bought) -> rows, from a purchases report lib/importer.js read
 */
import { parseCents, parseCsv, parseDate, parseDollars } from "./bank.js";
import { businessKey, headingsRead, norm, onceEach } from "./importer.js";
import { partOfCent } from "./unit_cost.js";
import { PACK_COLUMN, qtyOf, unitColumn } from "./unit_words.js";

const BILL_NAMES = {
  supplier: ["supplier", "vendor", "vendorname", "suppliername", "payee", "from"],
  when: ["billdate", "date", "invoicedate", "txndate", "transactiondate", "docdate"],
  code: ["productcode", "itemcode", "sku", "itemno", "partno"],
  what: ["product", "item", "description", "itemdescription", "memo"],
  qty: ["qty", "quantity", "units"],
  unitCents: ["unitcost", "cost", "rate", "price", "unitprice"],
  cents: ["amount", "lineamount", "total", "linetotal", "extendedcost"],
  bill: ["billno", "billnumber", "supplierinvoiceno", "vendorinvoiceno", "invoiceno", "invoicenumber", "refno", "refnumber", "docnumber", "documentnumber", "num"],
};

export function importBills(text) {
  const parsed = parseCsv(text);
  if (!parsed.length) return { rows: [], ask: "This file is empty." };
  const colsOf = (cells) => {
    const h = cells.map(norm), taken = new Set(), cols = {};
    for (const key of ["code", "supplier", "when", "what", "qty", "unitCents", "cents", "bill"]) {
      for (const name of BILL_NAMES[key]) { const i = h.findIndex((x, j) => x === name && !taken.has(j)); if (i >= 0) { cols[key] = i; taken.add(i); break; } }
    }
    return cols;
  };
  const lacks = (cols) => ["supplier", "when", "cents"].filter((k) => cols[k] == null);
  // a report's title and dates sit above its columns
  const at = Math.max(0, parsed.slice(0, 15).findIndex((r) => !lacks(colsOf(r.cells)).length));
  const cols = colsOf(parsed[at].cells), missing = lacks(cols);
  if (missing.length) {
    const names = { supplier: "the supplier", when: "the bill date", cents: "the amount" };
    const list = missing.map((k) => names[k]);
    return { rows: [], ask: `I can't read these bills yet. I need ${list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`} on each line.` };
  }
  const rows = [], spelled = [], under = parsed.slice(at + 1).map((r) => r.cells), unitAt = unitColumn(parsed[at].cells, under, Object.values(cols)), packAt = parsed[at].cells.findIndex((h, i) => PACK_COLUMN.includes(norm(h)) && !Object.values(cols).includes(i));
  for (const rec of parsed.slice(at + 1)) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const when = parseDate(cell("when")), { qty, unit: beside } = qtyOf(cell("qty")), unit = parseDollars(cell("unitCents"));
    // an amount left blank beside a quantity: the goods came all the same, at its price or at none
    const written = parseCents(cell("cents")), cents = written ?? (!cell("cents") && qty && (cell("code") || cell("what")) ? Math.round(qty * (unit ?? 0) * 100) : null);
    if (!when || cents == null || !cell("supplier")) continue;
    const said = (unitAt < 0 ? "" : String(rec.cells[unitAt] ?? "").trim()) || beside, pack = packAt < 0 ? 0 : Number(rec.cells[packAt]);
    rows.push({ line: rec.line, supplier: cell("supplier").toUpperCase().replace(/\s+/g, " "), when, code: cell("code") || null, what: cell("what") || cell("code"),
      qty, unitCents: parseCents(cell("unitCents")), ...(partOfCent(unit) ? { unitExact: unit } : {}), cents, ...(written == null ? { worked: true } : {}), credit: cents < 0, ...(cell("bill") ? { bill: cell("bill") } : {}), ...(said ? { unit: said.slice(0, 30) } : {}), ...(pack > 1 ? { pack } : {}) });
  }
  oneSupplier(rows, spelled);
  const saw = parsed.length - at - 1;
  return { rows, headings: headingsRead({ ...cols, ...(unitAt < 0 ? {} : { unit: unitAt }), ...(packAt < 0 ? {} : { pack: packAt }) }, parsed[at].cells), saw, left: saw - rows.length, spelled, ask: rows.length ? null : "I found no bill line with a supplier, a date and an amount." };
}

/** A report of purchases, whose lines lib/importer.js read and would not take for sales (its bought), as supplier bills. */
export const billsFrom = (bought) => oneSupplier(bought.map((r) => ({ line: r.line, supplier: r.who.toUpperCase(), when: r.when, code: r.code ?? null, what: r.what,
  qty: r.qty ?? null, unitCents: r.unitCents ?? null, ...(r.unitExact != null ? { unitExact: r.unitExact } : {}), cents: r.cents, credit: r.cents < 0, ...(r.invoice ? { bill: r.invoice } : {}), ...(r.unit ? { unit: r.unit } : {}) })));

function oneSupplier(rows, spelled = null) {
  // one supplier under two spellings ("NORDEN FASTENER", "Norden Fastener Co."): one supplier, its commonest spelling
  const by = new Map(), keyed = onceEach(businessKey);
  for (const r of rows) { const k = keyed(r.supplier), m = by.get(k) ?? by.set(k, new Map()).get(k); m.set(r.supplier, (m.get(r.supplier) ?? 0) + 1); }
  const pick = new Map([...by].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]]));
  if (spelled) for (const [k, m] of by) for (const from of m.keys()) if (from !== pick.get(k)) spelled.push([from, pick.get(k)]);
  for (const r of rows) r.supplier = pick.get(keyed(r.supplier));
  return rows.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
}
