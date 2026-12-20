/**
 * An invoice report copied out of a photo (docs/history/DECISIONS.md, 2026-12-02 2a), used only when its lines tie to
 * the report's printed total, to the cent. Apart from lib/importer.js so /start's first screen does not carry it. Pure.
 *   importPhotoCopy(text, { printedTotal }) -> importInvoices' answer, or an ask when the lines do not tie
 */
import { parseCents } from "./bank.js";
import { importInvoices } from "./importer.js";

export function importPhotoCopy(text, { printedTotal } = {}) {
  const got = importInvoices(text);
  if (got.ask) return got;
  const want = parseCents(printedTotal);
  if (want == null) return { ...got, rows: [], ask: "I need the total printed at the foot of the report, to check the copy against it." };
  const sum = got.rows.reduce((s, r) => s + r.cents, 0);
  if (sum !== want) {
    const off = (Math.abs(sum - want) / 100).toFixed(2);
    return { ...got, rows: [], ask: `The copied lines come to $${(sum / 100).toFixed(2)}, $${off} ${sum > want ? "over" : "short of"} the printed total of $${(want / 100).toFixed(2)}. A line is missing or misread: check the photo again.` };
  }
  return { ...got, notes: [...got.notes, `The copied lines tie to the printed total of $${(want / 100).toFixed(2)}.`] };
}
