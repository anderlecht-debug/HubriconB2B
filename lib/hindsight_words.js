/**
 * The hindsight test's words (lib/hindsight.js), in a module with no imports, so the demo's page (lib/demo_page.js, loaded
 * in the browser) takes them without the rules and the data model coming with them (scripts/browser-graph.test.mjs).
 */
/** What the view is, said on every answer that shows it. */
export const LABEL = "Hindsight on your own file";
/** Its limit, said as what it rests on. */
export const SAYS = "Hindsight reads who ordered again after the day, from the invoices alone. It measures no win-back, and no dollar is credited or promised.";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 2026-09-01 -> Sep 1, 2026, as lib/mcp/report.js day says it. */
export const daySaid = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? "")); return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : "—"; };
