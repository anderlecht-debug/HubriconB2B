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

/** The lines a row cites, as many as its Where cell shows (CITED), and how many more: the text and the data say the same. */
const CITED = 4;
function citedOf(cites) {
  const one = (c) => ({ file: c.file, lines: c.lines.slice(0, CITED), ...(c.lines.length - CITED + (c.more ?? 0) > 0 ? { more: c.lines.length - CITED + (c.more ?? 0) } : {}) });
  return cites?.files ? { files: cites.files.map(one) } : cites?.lines ? one(cites) : cites;
}

/** Where a row's figures come from: the lines of the owner's file (each file named where a row cites more than one). */
function whereOf(cites) {
  const one = (c) => `${lines(c.lines)}${c.more ? ` and ${c.more} more` : ""}`;
  if (cites?.files) return cites.files.map((c) => `${c.file}: ${one(c)}`).join("; ");
  return cites?.lines?.length ? one(cites) : cites?.file ?? "";
}

/** The files a query's rows cite. */
const citedFiles = (rows) => [...new Set(rows.flatMap((r) => (r.cites?.files ? r.cites.files.map((c) => c.file) : [r.cites?.file])).filter(Boolean))];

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
    m.tables.map((t) => `- **${t.table}**: ${t.fields.map((f) => `${f.field} (${f.type}${unit(f)}): ${f.means}`).join("; ")}${t.estimates ? `. Estimates: ${t.estimates.join(", ")}` : ""}`).join("\n"),
    m.missing.length ? `### Missing\n${m.missing.map((x) => `- ${x.table}: needs ${x.needs}.`).join("\n")}\nThe owner sends a file from Settings in the owner app, like the invoices.` : "Every table has rows.",
    `### Readings every business gets\nreadings, with which: ${Object.keys(READINGS_SAID).map((k) => `${k} (${READINGS_SAID[k]})`).join("; ")}.`,
    `### The owner's lists (${lists.length} of ${MAX_OWN})\n${lists.length ? lists.map((o) => `- ${o.name}: ${ownSaid(o)} Asked: "${o.asked}"`).join("\n") : "None kept yet. try_list tries one; keep_list keeps it on the owner's Today."}`,
    `A query returns at most 200 rows; a list shows ${MAX_SHOWN} rows on Today; a list can be a query, a ready measure or one of the readings ${Object.keys(LIST_READINGS).join(", ")}.`,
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
export async function query(ctx, args = {}) {
  const c = checkQuery(args);
  if (c.say) throw new ToolError(c.say);
  const h = await hubrisOf(ctx);
  const q = c.query;
  const r = runQuery(q, h.inputs, h.asOf);
  const said = querySaid(q);
  // every row it returns, every column, each row's lines: the text is the whole answer (lib/mcp/protocol.js toolResult)
  const rows = r.rows.map((row) => ({ ...row, cites: citedOf(row.cites) }));
  const files = citedFiles(rows);
  const text = join(
    `## ${said[0].toUpperCase()}${said.slice(1)}`,
    `${r.total.toLocaleString("en-US")} row${r.total === 1 ? "" : "s"}${r.grouped ? ` from ${r.matched.toLocaleString("en-US")} matching` : ""}, as of ${day(h.asOf)}.${files.length === 1 ? ` Lines from ${files[0]}.` : ""}`,
    rows.length ? table([...r.columns, "Where"], rows.map((row) => [...r.columns.map((k) => cellOf(row[k], columnUnit(q, k))), whereOf(row.cites)])) : "No rows match.",
    r.total > rows.length ? `${r.total - rows.length} more past the limit of ${q.limit}: raise limit (up to 200), or narrow where.` : "",
    r.estimates ? `${r.estimates.join(" and ")} ${r.estimates.length === 1 ? "is an estimate" : "are estimates"}: say so when you pass ${r.estimates.length === 1 ? "it" : "them"} on.` : "",
  );
  return { text, data: { as_of: h.asOf, query: q, said, columns: r.columns, total: r.total, matched: r.matched, rows, ...(r.estimates ? { estimates: r.estimates } : {}) } };
}
