/**
 * An invented list kept by hand, put in a shop's setup the way a dropped file is, for a test that needs something missing (docs/build/GAPS.md).
 *   handKept(setup, { rows, day, name, text })   -> the setup with the list in it
 *   LOANS, LOANED                                 the list used where none is given, and what its gap is called
 */
import { ontologyOf } from "../../lib/ontology.js";
import { keepLists } from "../../lib/pile_keep.js";
import { ownFrom, sortPile } from "../../lib/pile.js";
import { readAnyFile } from "../../lib/owner_route.js";

export const LOANS = "Gauge no,Went out,Due back,Came back\nG-1,2025-03-02,2025-03-16,2025-03-15\nG-2,2025-04-06,2025-04-20,\nG-3,2025-04-09,2025-04-23,\nG-4,2025-05-01,2025-05-08,2025-05-08\n";
export const LOANED = "Loaned gauges are tracked by hand on Loaned gauges.csv";
export function handKept(setup, { rows = [], bills = [], day = "2026-06-10", name = "Loaned gauges.csv", text = LOANS } = {}) {
  const { tables } = sortPile([{ name, at: null, sheets: [{ name: "", text, marks: {} }] }], { read: readAnyFile });
  return keepLists(setup ?? {}, ownFrom(tables, { ont: ontologyOf({ rows, bills, setup: setup ?? {} }) }).kinds, { at: `${day}T12:00:00.000Z`, day }).setup;
}
