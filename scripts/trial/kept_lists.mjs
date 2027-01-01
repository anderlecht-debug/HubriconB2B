// The lists an invented owner keeps when the trial is asked for some (scripts/trial/serve.mjs): plain facts of their own files, as somebody would ask for them.
// Until 2026-12-31 these were the lists Hubris made of what was said on the call: who was late on their usual, past due, behind on price. Nobody was ever a
// client then, so no business has one, and only the tests of the code that still reads them ask for those ("before").
import { readOwn } from "../../lib/own.js";

const P = (property, op, value) => ({ property, op, value });
const table = (columns, by, dir = "desc") => ({ id: "rows", block: "table", show: columns, sort: [{ by, dir }], limit: 20 });
const ITEM = { ashgrove: ["CTF-5", "Cutting fluid"], corvale: ["ZRP-5G", "Zinc-rich primer"] };

export function plainLists(key, at, inputs) {
  const [item, called] = ITEM[key] ?? ITEM.ashgrove, details = { id: "one", block: "details", actions: ["add_note"] };
  return [
    { name: `${called} prices`, asked: `What does each customer pay us for ${called.toLowerCase()}?`, every: "monday", tool: { of: "price", where: [P("code", "=", item), P("to", ">=", "89 days ago")], filters: ["account"], blocks: [table(["account", "item", "unit_price_usd", "to"], "unit_price_usd"), details] } },
    { name: "Customers this quarter", asked: "Who bought from us this quarter, and how much?", every: "friday", tool: { of: "customer", where: [P("quarter_usd", ">", 0)], filters: ["kind"],
      blocks: [{ id: "q", block: "calculation", name: "quarter_usd", unit: "$", formula: { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", "89 days ago")] } } }, table(["account", "last_order", "quarter_usd"], "quarter_usd"), details] } },
    { name: "Open invoices", asked: "Which invoices are not paid yet?", every: "friday", tool: { of: "order", where: [P("open", "=", true)], filters: ["account"],
      blocks: [{ id: "figs", block: "figures", figures: [{ label: "Invoices", measure: { op: "count" } }, { label: "Left to pay", measure: { op: "sum", property: "left_usd" } }] }, table(["order", "account", "left_usd", "due"], "due", "asc"), details] } },
{ name: `${called} buyers`, asked: `Who buys ${called.toLowerCase()} from us, and how much of it?`, every: "day", tool: { of: "customer", where: [P("bought", ">", 0)], filters: ["kind"],
      blocks: [{ id: "b", block: "calculation", name: "bought", unit: "units", formula: { sum: { path: ["places", "has_line"], property: "qty", where: [P("code", "=", item)] } } }, table(["account", "bought", "last_order"], "bought"), details] } },
    { name: "Jobs to finish", asked: "Which jobs are still open?", every: "day", tool: { of: "job", where: [P("status", "=", "open")], filters: ["account"], blocks: [table(["job", "account", "what", "due"], "due", "asc"), details] } },
  ].map((l) => { const o = l.tool ? { ...l, tool: { name: l.name, ...l.tool } } : l, r = readOwn(o, { rows: inputs.rows }); if (!r.own) throw new Error(`${o.name}: ${r.say}`); return { ...r.own, made_at: at }; });
}

/** Three jobs written in by hand, for the last customers on their invoices: what "Jobs to finish" holds, each with its one press. */
export function openJobs(inputs, at) {
  const day = (n) => new Date(Date.parse(at) + n * 864e5).toISOString().slice(0, 10), who = [...new Set(inputs.rows.toReversed().map((r) => r.who))].slice(0, 3);
  return who.map((account, i) => ({ id: `kept-job-${i + 1}`, job: `J-${i + 1}`, account, what: ["Cut to length", "Brackets, bent", "Rail, drilled"][i], due: day([2, 5, 12][i]), status: "open", by: "typed", day: day(-3) }));
}
