// Elm Street Grill, an invented account added to Henderson Supply's invented files for the tests and stills of "Ready on
// day one" (docs/build/FDE.md, 2026-12-13): black beans every Monday all year, fryer oil with them until Oct 12, then
// never again, while it keeps ordering every week. lib/attack.js finds it as an item stopped (RULES.ITEM_STOPPED).
const DAY = 86400000;

export const ELM_NAME = "Elm Street Grill";
export const ELM_STOPPED = "2026-10-12";

/** Its invoice lines, numbered after Henderson's, from Dec 1, 2025 to Nov 30, 2026 (Henderson's fixed day). */
export function elmStreet({ from = "2025-12-01", to = "2026-11-30", stopped = ELM_STOPPED, line = 8000, invoice = 60000 } = {}) {
  const rows = [];
  for (let t = Date.parse(`${from}T00:00:00Z`), inv = invoice; t <= Date.parse(`${to}T00:00:00Z`); t += 7 * DAY, inv++) {
    const when = new Date(t).toISOString().slice(0, 10);
    rows.push({ line: line++, who: ELM_NAME, when, what: "Black beans, #10 can, 6 ct", cents: 9000, invoice: String(inv), code: "BEN10", qty: 2, unitCents: 4500 });
    if (when <= stopped) rows.push({ line: line++, who: ELM_NAME, when, what: "Fryer oil, 35 lb jug", cents: 9000, invoice: String(inv), code: "FRY35", qty: 2, unitCents: 4500 });
  }
  return rows;
}
