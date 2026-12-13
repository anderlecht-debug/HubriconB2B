/**
 * The connector's two ways to read the owner's data model (lib/model.js; docs/build/FDE.md, "The connector's building
 * blocks (2026-12-12)"):
 *
 *   describe   the owner's objects, their fields and units, how many rows each holds, the days they cover, which files
 *              are missing, the shared readings and the lists the owner keeps
 *   query      a JSON query (never SQL) on one table: filters, grouping (by week or month too), counts, sums, medians,
 *              a sort, at most 200 rows; each row cites the lines of the owner's file it comes from
 *
 * Every figure is worked out from the owner's own files, which the database hands over for the key's own client only
 * (mcp_hubris, supabase/migrations/20261204000010_mcp_hubris.sql). Orders taken on the ordering page are not read here:
 * ordering is no longer something Hubricon sells (the founder, 2026-12-12). Nothing here writes, sends, seals or charges.
 */
import { assemble } from "../agent_store.js";
import { asOfOf, checkQuery, columnUnit, describeModel, querySaid, runQuery } from "../model.js";
import { LIST_READINGS, MAX_OWN, MAX_SHOWN, isList, ownSaid } from "../own.js";
import { ToolError } from "./protocol.js";
import { day, join, lines, table, usd } from "./report.js";

/** What Hubricon holds for this key's client, from the owner's own files. */
export async function hubrisOf(ctx) {
  const d = await ctx.hubris();
  const byKind = Object.fromEntries((d?.inputs ?? []).map((r) => [r.kind, r]));
  if (!byKind.invoices?.rows?.length) {
    throw new ToolError("Hubricon builds a business from its invoice export, and none is on file for this business yet. The owner sends it from the owner app (Settings), then ask again.");
  }
  const inputs = assemble(byKind, []);
  const asOf = asOfOf(inputs);
  const setup = inputs.setup ?? {};
  return { inputs, calls: d?.calls ?? [], asOf, setup, file: inputs.files.invoices ?? "your invoices", business: setup.business ?? ctx.client?.company_name ?? "the business" };
}

/** The files on hand, said once: "henderson-invoices.csv, henderson-bills.csv and the stock count". */
function filesSaid(h) {
  const f = h.inputs.files;
  const names = [f.invoices, f.bills, f.sheet, f.pos].filter(Boolean);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** A cell as an owner reads it: dollars, a percent, a day, yes or no. */
export function cellOf(v, unit) {
  if (v == null || v === "") return "";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "number") return unit === "$" ? usd(v) : unit === "%" ? `${v}%` : v.toLocaleString("en-US");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? day(v) : String(v);
}

/** Where a row's figures come from: the lines of the owner's file. */
function whereOf(cites) {
  const one = (c) => { const rest = c.lines.length - 4 + (c.more ?? 0); return `${lines(c.lines.slice(0, 4))}${rest > 0 ? ` and ${rest} more` : ""}`; };
  if (cites?.files) return cites.files.map((c) => `${c.file}: ${one(c)}`).join("; ");
  return cites?.lines?.length ? one(cites) : cites?.file ?? "";
}

// ===================================================================== describe --
export async function describe(ctx) {
  const h = await hubrisOf(ctx);
  const m = describeModel(h.inputs, h.asOf);
  const lists = (h.inputs.own ?? []).filter(isList);
  const unit = (f) => (f.unit ? `, ${f.unit}` : "");
  const text = join(
    `## ${h.business}, as Hubricon holds it`,
    `Built from the owner's own files, to ${day(h.asOf)}: ${filesSaid(h)}. Every table below is worked out from them; query reads any one of them.`,
    table(["Table", "What it is", "Rows", "Covers"], m.tables.map((t) => [t.table, t.means, t.rows.toLocaleString("en-US"), t.first ? `${day(t.first)} to ${day(t.last)}` : ""]), 20),
    "### Fields",
    m.tables.map((t) => `- **${t.table}**: ${t.fields.map((f) => `${f.field} (${f.type}${unit(f)})`).join(", ")}`).join("\n"),
    "What each field means is in the structured answer. A field marked as an estimate says so there.",
    m.missing.length ? `### Missing\n${m.missing.map((x) => `- ${x.table}: needs ${x.needs}.`).join("\n")}\nThe owner sends a file from Settings in the owner app, like the invoices.` : "Every table has rows.",
    `### Readings every business gets\nreadings, with which: ${Object.keys(READINGS_SAID).map((k) => `${k} (${READINGS_SAID[k]})`).join("; ")}.`,
    `### The owner's lists (${lists.length} of ${MAX_OWN})\n${lists.length ? lists.map((o) => `- ${o.name}: ${ownSaid(o)}`).join("\n") : "None kept yet. try_list tries one; keep_list keeps it on the owner's Today."}`,
  );
  return {
    text,
    data: {
      business: h.business, as_of: h.asOf, files: m.files, tables: m.tables, missing: m.missing,
      readings: Object.entries(READINGS_SAID).map(([which, means]) => ({ which, means })),
      lists: lists.map((o) => ({ name: o.name, said: ownSaid(o), asked: o.asked })),
      caps: { lists: MAX_OWN, rows_a_list_shows: MAX_SHOWN, rows_a_query_returns: 200, list_readings: Object.keys(LIST_READINGS) },
    },
  };
}

/** The shared readings, as describe names them (lib/mcp/readings.js works each one out). */
export const READINGS_SAID = {
  slipping: "accounts late on their own usual gap between orders, or ordering less",
  lapsed: "accounts quiet far longer than they have ever been",
  stale_prices: "accounts whose prices have not moved while your costs rose",
  slow_payers: "accounts paying slower than their own usual",
  stock: "what each item sells, what's running low, supplier lead times and a draft order per supplier",
  account: "one account in full: its rhythm, its orders, its calls",
};

// ======================================================================== query --
const SHOWN = 25;
const TEXT_COLUMNS = 8;

export async function query(ctx, args = {}) {
  const c = checkQuery(args);
  if (c.say) throw new ToolError(c.say);
  const h = await hubrisOf(ctx);
  const q = c.query;
  const r = runQuery(q, h.inputs, h.asOf);
  const said = querySaid(q);
  const cols = r.columns.slice(0, TEXT_COLUMNS);
  const text = join(
    `## ${said[0].toUpperCase()}${said.slice(1)}`,
    `${r.total.toLocaleString("en-US")} row${r.total === 1 ? "" : "s"}${r.grouped ? ` from ${r.matched.toLocaleString("en-US")} matching` : ""}, as of ${day(h.asOf)}. From your files: ${filesSaid(h)}.`,
    r.rows.length ? table([...cols, "Where"], r.rows.map((row) => [...cols.map((k) => cellOf(row[k], columnUnit(q, k))), whereOf(row.cites)]), SHOWN) : "No rows match.",
    r.columns.length > cols.length ? `Every column (${r.columns.join(", ")}) is in the structured answer; fields picks the ones to show.` : "",
    r.total > r.rows.length ? `${r.total - r.rows.length} more past the limit of ${q.limit}: raise limit (up to 200), or narrow where.` : "",
    r.estimates ? `${r.estimates.join(" and ")} ${r.estimates.length === 1 ? "is an estimate" : "are estimates"}: say so when you pass ${r.estimates.length === 1 ? "it" : "them"} on.` : "",
  );
  return { text, data: { business: h.business, as_of: h.asOf, query: q, said, columns: r.columns, total: r.total, matched: r.matched, rows: r.rows, ...(r.estimates ? { estimates: r.estimates } : {}) } };
}
