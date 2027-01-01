/**
 * What the map can still work out and no longer says (docs/build/GAPS.md, Hagen, 2026-12-31): whether a customer has gone quiet against their own pace, what
 * is past due, a price that moved, an item selling faster or slower. Each is read by lists a business turned on before that day, and by nothing on a screen or
 * in the connector.
 *
 *   OFF                     { [kind]: [property] }
 *   offFields(fields, kind) the same fields, with those there to be read by name and never listed: Object.keys, a spread and JSON leave them out
 *   offValues(x, kind)      one thing's own values, the same way
 * Pure.
 */
export const OFF = {
  customer: ["usual_gap_days", "longest_gap_days", "days_past_usual", "gap_this_long_pct", "stands", "usual_4_weeks_usd", "spend_change_pct"],
  price: ["change_pct"],
  order: ["days_past_due", "past_due_usd"],
  stock: ["trend"],
};
const TABLE = { accounts: "customer", prices: "price", orders: "order", stock: "stock" };
const quiet = { enumerable: false };
export function offFields(fields, table) { for (const p of OFF[TABLE[table] ?? table] ?? []) if (Object.hasOwn(fields, p)) Object.defineProperty(fields, p, quiet); return fields; }
export function offValues(x, kind) { for (const p of OFF[kind]) if (Object.hasOwn(x, p)) Object.defineProperty(x, p, quiet); return x; }
/** The papers no screen offers any more: a customer's list of what they owe is chasing a late payer. */
export const OFF_PAPERS = new Set(["statement"]);
