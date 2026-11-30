/**
 * The files a client already sent Hubricon through their upload link: a bank statement, invoices,
 * their prices. The upload page verified each and keeps it as a small CSV (the bank statement and
 * the invoices rewritten to Date, Description, Amount with long numbers masked; the prices as the
 * page's price list). A client's AI reads them here without passing the file again.
 *
 * The list comes from mcp_uploads, which takes the key's hash and returns that client's files only;
 * a path is downloaded only when it sits in that client's own folder (<client id>/<upload id>/<file>),
 * as api/intake.js writes it. Nothing here writes.
 */
import { ToolError } from "./protocol.js";
import { day } from "./report.js";

export const KINDS = { bank_statement: "bank statement", invoices: "invoices", price_list: "price list" };

/** A file as the AI may see it: never its storage path. */
export const describe = (f) => ({
  id: String(f.id).slice(0, 8), kind: KINDS[f.report_type] ?? String(f.report_type).replace(/_/g, " "), file: f.original_filename ?? null,
  rows: f.row_count ?? null, first: f.period_start ?? null, last: f.period_end ?? null, sent_on: f.uploaded_at ? String(f.uploaded_at).slice(0, 10) : null,
});

/** Where the text to read comes from: the csv given, or the newest uploaded file of this kind. */
export async function source(args, ctx, kind) {
  if (typeof args.csv === "string" && args.csv.trim()) {
    if (args.from_upload) throw new ToolError("Give csv or from_upload, not both.");
    return { csv: args.csv, name: args.file_name, origin: null, known: null };
  }
  if (!args.from_upload) {
    throw new ToolError(`Pass the file's whole text as csv, or set from_upload to true to read the ${KINDS[kind]} already sent to Hubricon. my_files lists what is on file.`);
  }
  const { files, client_id: clientId } = await ctx.uploads();
  const f = files.find((x) => x.report_type === kind);
  if (!f) throw new ToolError(`No ${KINDS[kind]} has been sent to Hubricon yet. Pass the file's text as csv, or send it through the upload link in your Hubricon email. my_files lists what is on file.`);
  if (!String(f.storage_path ?? "").startsWith(`${clientId}/`)) throw new Error(`mcp: upload ${f.id} is not in its client's folder`);
  const csv = await ctx.download(f.storage_path);
  const sent = f.uploaded_at ? ` on ${day(f.uploaded_at)}` : "";
  return {
    csv,
    known: kind,
    name: f.original_filename || `${kind}.csv`,
    origin: kind === "price_list"
      ? `Read from the prices you sent Hubricon${sent}.`
      : `Read from the ${KINDS[kind]} you sent Hubricon${sent}: the copy Hubricon keeps, with three columns (date, description, amount) and long numbers masked. Line numbers are that copy's lines, sorted oldest first: the file as you exported it can number the same row differently, so get_lines finds a row by its date and amount too.`,
    file: describe(f),
  };
}

/** The price list the upload page writes (Job, Price, Jobs a month, Parts and labor share) as size_a_raise's arguments. */
export function priceListArgs(csv, parseCsv) {
  const records = parseCsv(csv);
  const body = records.slice(1).map((r) => r.cells);
  const jobs = body.filter((c) => c[0]).map((c) => ({ name: c[0], price: Number(c[1]), jobs_a_month: Number(c[2]) }))
    .filter((j) => Number.isFinite(j.price) && Number.isFinite(j.jobs_a_month)).slice(0, 5);
  const share = body.map((c) => c[3]).find((s) => s && Number.isFinite(Number(s)));
  return { jobs, ...(share != null ? { parts_and_labor_share: Number(share) } : {}) };
}
