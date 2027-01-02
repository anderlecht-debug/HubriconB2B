/**
 * The connector's two ways to read the owner's data model (lib/model.js; docs/build/FDE.md, "The connector's building
 * blocks (2026-12-12)"):
 *
 *   describe   the owner's tables in a line each (rows, days covered, fields by type), which files are missing and the
 *              lists the owner keeps; with `table`, one table's fields in full, each with its unit and meaning
 *   query      a JSON query (never SQL) on one table: filters, grouping (by week or month too), counts, sums, medians,
 *              a sort, at most 200 rows; each row cites the lines of the owner's file it comes from
 *
 * Every figure is worked out from the owner's own files, which the database hands over for the key's own client only
 * (mcp_hubris, supabase/migrations/20261221000010_mcp_hubris_no_calls.sql). Orders taken on the ordering page are not read here:
 * ordering is no longer something Hubricon sells (the founder, 2026-12-12). Nothing here writes, sends, seals or charges.
 */
import { lateSaid } from "../past_due.js";
import { aiText } from "../ai_words.js";
import { assemble } from "../agent_store.js";
import { cited, citedAll, whereSaid } from "../cite.js";
import { asOfOf, checkQuery, columnUnit, describeModel, querySaid, runQuery } from "../model.js";
import { answersSaid } from "../ai_draft.js";
import { doubtNotes } from "../line_names.js";
import { joinedList, joinedRows } from "../resolve.js";
import { ontologyOf } from "../ontology.js";
import { withDay } from "../local_time.js";
import { reachSaid } from "../waiting.js";
import { keptResult, namedLists } from "../own.js";
import { ToolError } from "./protocol.js";
import { day, join, table, usd } from "./report.js";
import { aiSaid, namedIn, quoted } from "../worked_out.js";

/** What to do where the sales tables are asked for and no sales file is in: a shop that sent only the lists it works from is told where those are read, and is never sent off for a file. */
function noSales(byKind, ctx) {
  const setup = byKind.setup?.rows ?? {}, lists = Object.keys(setup.pile ?? {}).filter((id) => Object.hasOwn(setup.kinds ?? {}, id));
  if (lists.length) return new ToolError(`No sales file is in for this business, so this has nothing to read. The lists they sent need none, and are on their map: ${lists.join(", ")}. Read those with map and objects.`);
  return new ToolError(`Nothing of this business is on file yet. The owner sends it first: ask them to sign in at ${ctx.site ?? "https://www.hubricon.com"}/app and drop in the spreadsheets they work from, and an export of their invoices if they have one, then ask again.`);
}

/** What Hubricon holds for this key's client, from the owner's own files. ownAt: which save of the owner's lists this read. */
export async function hubrisOf(ctx) {
  const d = await ctx.hubris();
  const byKind = Object.fromEntries((d?.inputs ?? []).map((r) => [r.kind, r]));
  if (!byKind.invoices?.rows?.length) throw noSales(byKind, ctx);
  const inputs = withDay(assemble(byKind, []), ctx.now());
  const asOf = asOfOf(inputs);
  const setup = inputs.setup ?? {};
  ctx.waits = reachSaid(inputs);   // said at the end of whatever is answered from these files (lib/mcp/protocol.js)
  return { inputs, asOf, setup, ownAt: byKind.own?.updated_at ?? null, file: inputs.files.invoices ?? "your invoices", business: setup.business ?? ctx.client?.company_name ?? "the business" };
}

/**
 * The same for what needs no sales file. none: no invoices are in; what else they sent, the lists they keep and their bills, is on the map all the same. Software that only keeps what people
 * type works with nothing in at all. filled: with that said, a shop with nothing on its map is told to send something.
 */
export async function businessNow(ctx, { filled = false } = {}) {
  const d = await ctx.hubris(), byKind = Object.fromEntries((d?.inputs ?? []).map((r) => [r.kind, r]));
  if (byKind.invoices?.rows?.length) return { ...(await hubrisOf(ctx)), none: false };
  const inputs = withDay(assemble(byKind, []), ctx.now());
  if (filled && !inputs.bills?.length && !Object.values(inputs.setup?.entered ?? {}).some((l) => l?.length)) throw noSales({}, ctx);
  ctx.waits = reachSaid(inputs);
  return { inputs, asOf: asOfOf(inputs) ?? inputs.today, ownAt: byKind.own?.updated_at ?? null, setup: inputs.setup ?? {}, business: inputs.setup?.business ?? ctx.client?.company_name ?? "the business", none: true };
}

/** Which of the five a kept list is made of (lib/own.js readOwn). */
export const listKind = (o) => ["recipe", "tool", "query", "reading"].find((k) => o[k]) ?? "measure";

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

/** The lines a row cites, in the file or table each is in, as many as its Where cell shows, and how many more (lib/cite.js). */
const citedOf = (cites, inputs) => (cites?.files ? citedAll(cites.files, inputs) : cites?.lines ? cited(cites, inputs) : cites);

/** Where a row's figures come from: the lines of the owner's file (each file named where the answer cites more than one). */
const whereOf = (cites, many) => (whereSaid(cites, cites?.files || many ? (from, lines) => `${from}: ${lines}` : (_, lines) => lines) || (cites?.file ?? ""));

/** The files a query's rows cite. */
const citedFiles = (rows) => [...new Set(rows.flatMap((r) => (r.cites?.files ? r.cites.files.map((c) => c.file ?? c.table) : [r.cites?.file])).filter(Boolean))];

// ===================================================================== describe --
/**
 * Short by default (2026-12-12, to save the owner's tokens: an assistant resends it with every turn after): each table
 * in a line, its fields by type, a unit only where the name does not say it, what is missing in one line, the lists
 * kept. With `table`, that one table in full: what it is, and each field's type, unit and meaning.
 */
const TYPE_SAID = [["text", "text"], ["date", "dates"], ["yes/no", "yes/no"], ["number", "numbers"]];
/** A number field's unit, where its name does not already say it (_usd dollars, _pct a percent, days in the name). */
const unitShown = (f) => (f.type === "number" && f.unit && f.unit !== "count" && f.unit !== f.field && !/_usd$|_pct$|days/.test(f.field) ? f.unit : null);
/** "Each account you invoice: how often it orders..." -> "Each account you invoice": what a table is, in a few words. */
const inWords = (xs) => xs.join(", ").replace(/, (?=[^,]*$)/, " and ");
const brief = (means) => means.split(/[:.]/)[0];

export async function describe(ctx, args = {}) {
  const h = await hubrisOf(ctx);
  const m = describeModel(joinedRows(h.inputs), h.asOf);
  const covers = (t) => (t.first ? `, ${day(t.first)} to ${day(t.last)}` : "");
  if (args.table) {
    const t = m.tables.find((x) => x.table === args.table);
    if (!t) throw new ToolError(`table is one of ${m.tables.map((x) => x.table).join(", ")}.`);
    const text = join(
      `## ${t.table} at ${h.business}, as of ${day(h.asOf)}`,
      `${t.means} ${t.rows.toLocaleString("en-US")} rows${covers(t)}.${t.needs ? ` Empty until the owner sends ${t.needs}.` : ""}`,
      t.fields.map((f) => `- ${f.field} (${f.type}${f.unit ? `, ${f.unit}` : ""}): ${f.means}`).join("\n"),
      t.estimates ? `${inWords(t.estimates)} ${t.estimates.length === 1 ? "is an estimate" : "are estimates"}: say so when you pass ${t.estimates.length === 1 ? "it" : "them"} on.` : "",
    );
    return { text, data: { as_of: h.asOf, ...t } };
  }
  // every list kept, one this release can't work out included, so the owner's AI can say so or ask to take it out
  const lists = namedLists(h.inputs.own).map((o) => {
    const r = keptResult(o, h.inputs, h.asOf);
    const said = r.held ? "It can't be worked out as it was kept, so it shows nothing. The owner can change it or take it out in the app."
      : `${r.said}${r.recalled ? " This is the version before its last change, which can't be worked out." : ""}`;
    return { name: quoted(o), kind: listKind(o), said, asked: o.asked ?? "", ...(r.held ? { held: true } : {}), ...(r.recalled ? { recalled: true } : {}) };
  });
  const yours = new Set(namedLists(h.inputs.own).filter((o) => aiSaid(o)).map(quoted));
  const tables = m.tables.map((t) => ({
    table: t.table, means: brief(t.means), rows: t.rows, ...(t.first ? { first: t.first, last: t.last } : {}),
    fields: Object.fromEntries(TYPE_SAID.map(([type, said]) => [said, t.fields.filter((f) => f.type === type).map((f) => f.field)]).filter(([, fs]) => fs.length)),
    ...(t.fields.some(unitShown) ? { units: Object.fromEntries(t.fields.filter(unitShown).map((f) => [f.field, f.unit])) } : {}),
    ...(t.estimates ? { estimates: t.estimates } : {}),
  }));
  // what they answered to what this assistant put in front of them (lib/ai_draft.js), so it never has to guess
  const answers = answersSaid(h.setup).map((a) => ({ ...a, name: a.what === "keep_list" ? aiText(a.name) : a.what === "drop_list" ? namedIn([...(h.inputs.own ?? []), ...(h.setup?.turned_off ?? []).map((x) => x.own)], a.name) : a.name }));
  const fieldsSaid = (t) => Object.entries(t.fields).map(([said, fs]) => `${said}: ${fs.map((f) => (t.units?.[f] ? `${f} (${t.units[f]})` : f)).join(", ")}`).join("; ");
  const text = join(
    `## ${h.business}, as Hubricon holds it`,
    `From the owner's own files, to ${day(h.asOf)}: ${filesSaid(h)}. A field ending _usd is dollars, _pct a percent; one naming days counts days. describe with table gives what each field means.`,
    tables.map((t) => `- **${t.table}** (${t.rows.toLocaleString("en-US")} rows${covers(t)}): ${t.means}. ${fieldsSaid(t)}.${t.estimates ? ` Estimates: ${t.estimates.join(", ")}.` : ""}`).join("\n"),
    m.missing.length ? `Missing: ${m.missing.map((x) => `${x.table} (needs ${x.needs})`).join("; ")}. The owner sends a file from Settings in the owner app, like the invoices.` : "",
    lists.length ? `### The owner's lists\n${lists.map((o) => `- ${o.name}: ${o.said} ${yours.has(o.name) ? "You named and set this one up, with the owner's yes. You said they asked" : "Asked"}: "${o.asked}"`).join("\n")}` : "",
    answers.length ? `### What the owner said to what you proposed\n${answers.map((a) => `- ${a.name} (${a.what}, ${day(a.on)}): ${a.says}.`).join("\n")}` : "",
    `A query returns at most 200 rows. What you propose waits in the app for the owner's yes.`,
  );
  const files = h.inputs.files;
  return {
    text,
    data: {
      business: h.business, as_of: h.asOf, files: [files.invoices, files.bills, files.sheet, files.pos].filter(Boolean), tables, missing: m.missing,
      lists, ...(answers.length ? { answers } : {}),
      caps: { rows_a_query_returns: 200 },
    },
  };
}

// ======================================================================== query --
const ON_TABLE = { __proto__: null, accounts: { orders: true, back: true }, orders: { orders: true }, items: { sold: true }, invoice_lines: { sold: true }, returns: { back: true } };
export async function query(ctx, args = {}) {
  const c = checkQuery(args);
  if (c.say) throw new ToolError(c.say);
  const h = await hubrisOf(ctx);
  const q = c.query;
  // names the owner said are one count as one, as on every screen, and one asked for by its old name is still found
  const as = joinedRows(h.inputs), r = runQuery(joinedList({ query: q }, h.inputs, as).query, as, h.asOf);
  const said = querySaid(q);
  // every row it returns, every column, each row's lines: the text is the whole answer (lib/mcp/protocol.js toolResult)
  const rows = r.rows.map((row) => ({ ...row, cites: citedOf(row.cites, h.inputs) }));
  const files = citedFiles(rows);
  // what these figures rest on that the owner has not said yet (lib/line_names.js)
  const ont = ontologyOf(h.inputs, h.asOf), doubts = doubtNotes(ont, ON_TABLE[q.table] && !/"(?:open|past_due_usd)"/.test(JSON.stringify(q.where)) ? ON_TABLE[q.table] : {}).map((x) => x.text);
  const text = join(
    `## ${said[0].toUpperCase()}${said.slice(1)}`,
    `${r.total.toLocaleString("en-US")} row${r.total === 1 ? "" : "s"}${r.grouped ? ` from ${r.matched.toLocaleString("en-US")} matching` : ""}, as of ${day(h.asOf)}.${files.length === 1 && !rows.some((r) => r.cites?.files) ? ` Lines from ${files[0]}.` : ""}`,
    rows.length ? table([...r.columns, "Where"], rows.map((row) => [...r.columns.map((k) => cellOf(row[k], columnUnit(q, k))), whereOf(row.cites, files.length > 1)])) : "No rows match.",
    lateSaid(ont, [q, r.columns], day) ?? "",
    doubts.length ? `Not sure yet, so say it with these figures: ${doubts.join(" ")} The owner can say what it is in the app, on Today.` : "",
    r.total > rows.length ? `${r.total - rows.length} more past the limit of ${q.limit}: raise limit (up to 200), or narrow where.` : "",
    r.estimates ? `${inWords(r.estimates)} ${r.estimates.length === 1 ? "is an estimate" : "are estimates"}: say so when you pass ${r.estimates.length === 1 ? "it" : "them"} on.` : "",
  );
  return { text, data: { as_of: h.asOf, query: q, said, columns: r.columns, total: r.total, matched: r.matched, rows, ...(doubts.length ? { doubts } : {}), ...(r.estimates ? { estimates: r.estimates } : {}) } };
}
