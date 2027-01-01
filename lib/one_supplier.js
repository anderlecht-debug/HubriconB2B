/**
 * One supplier, one name, whichever file says it. A bill says "Keller Supply Co", a purchase order "Keller Supply Co." and a
 * stock count "KELLER SUPPLY": each reader makes one name of its own file (lib/importer.js oneSpelling), and this makes one of
 * them across files, by the same rule: a name that could be two companies (Co and Inc) is left as written and asked about.
 *
 *   heldSuppliers(inputs)          every supplier the files name, a bill's spelling first
 *   asHeld(got, inputs)            a file just read, its suppliers under the names they are held by: { rows, spelled }
 *   oneSupplier(inputs)            the purchase orders and the stock count under the names the bills use, for lib/agent_store.js
 * Pure.
 */
import { keyOfNames, oneSpelling } from "./importer.js";

const FILES = ["bills", "pos", "sheet"], KINDS = ["bills", "purchase_orders", "stock_count"];
const namesIn = (rows) => [...new Set((rows ?? []).map((r) => r.wrote ?? r.supplier).filter(Boolean))];
export const heldSuppliers = (inputs) => [...new Set(FILES.flatMap((k) => [...new Set((inputs?.[k] ?? []).map((r) => r.supplier).filter(Boolean))]))];

export function asHeld(got, inputs) {
  if (!KINDS.includes(got.kind) || !got.rows?.some((r) => r.supplier)) return { rows: got.rows, spelled: [] };
  const rows = got.rows.map((r) => ({ ...r })), spelled = [];
  oneSpelling(rows.filter((r) => r.supplier), "supplier", spelled, heldSuppliers(inputs));
  return { rows, spelled };
}

export function oneSupplier(inputs) {
  if (!inputs.pos?.length && !inputs.sheet?.length) return inputs;
  const all = heldSuppliers(inputs), keyed = keyOfNames([...all, ...FILES.flatMap((k) => namesIn(inputs[k]))]), by = new Map();
  for (const n of all) if (!by.has(keyed(n))) by.set(keyed(n), n);
  const said = (rows) => {
    if (!rows?.some((r) => r.supplier && by.get(keyed(r.wrote ?? r.supplier)) !== r.supplier)) return rows;
    return rows.map((r) => { const to = r.supplier ? by.get(keyed(r.wrote ?? r.supplier)) ?? r.wrote ?? r.supplier : null; return to == null || to === r.supplier ? r : { ...r, supplier: to }; });
  };
  return { ...inputs, ...(inputs.pos ? { pos: said(inputs.pos) } : {}), ...(inputs.sheet ? { sheet: said(inputs.sheet) } : {}) };
}
