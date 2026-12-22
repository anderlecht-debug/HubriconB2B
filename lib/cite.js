/**
 * Where a figure comes from, said so the owner can find it. The maths cites a line by its number among the rows Hubris
 * holds (lib/model.js _cite, a find's evidence). Where the owner sent one file, that is the line in it. A line a newer
 * file added (lib/file_history.js), or a live connection brought (lib/live.js), sits in a file or a table of its own, so
 * its number is looked up here (so is one read off a paper, lib/paper_rows.js, which is cited by the paper's own number), where the citation leaves for the owner's assistant (lib/mcp), and never inside the maths.
 *
 *   cited(cite, inputs) -> { file, lines, more? }      as it always was, where every line is from the one file the owner sent
 *                       -> { files: [{ file, lines } | { table, rows }], more? }      once a newer file or a connection has
 *                          brought any of that kind: more is how many more there are, whichever of the files they are in
 *   citedAll([cite], inputs) -> { files, more? }      whereSaid(cited) -> "lines 3, 4 of jan.csv; row 88 of public.invoices"
 *   srcSaid(src) -> "jan.csv, line 3", or "public.invoices, row 88"
 *
 * Pure: it reads the rows it is given and nothing else.
 */
import { firstFile } from "./file_history.js";

/** The most lines a row names: the text and the data say the same ones. */
export const CITED = 4;

const HELD = { invoices: "rows", bills: "bills", sheet: "sheet", pos: "pos" };
const seen = new WeakMap();
/** A kind's rows by their number, worked out once; null where they are all one file's. */
function broughtIn(rows) {
  if (!rows?.length) return null;
  if (!seen.has(rows)) seen.set(rows, rows.some((r) => r.src || r.from) ? new Map(rows.map((r) => [r.line, r.src ?? (r.from ? { f: r.from.file, n: r.from.line } : null)])) : null);
  return seen.get(rows);
}

/** The lines read off the owner's papers, whatever kind they are: no paper's line shares a number with another's. */
const offPaper = new WeakMap();
function papersIn(inputs) {
  if (!inputs) return new Map();
  if (!offPaper.has(inputs)) offPaper.set(inputs, new Map([inputs.rows, inputs.bills, inputs.pos].flatMap((rows) => (rows ?? []).filter((r) => r.paper).map((r) => [r.line, { f: r.paper, n: r.at }]))));
  return offPaper.get(inputs);
}

/** A file read again under its own name keeps what only its older version said: that version is named by when it was there. */
export const nameOf = (src) => `${src.f}${src.o ? ` as it was at ${src.o}` : ""}`;
export const srcSaid = (src) => `${nameOf(src)}, ${src.t ?? (src.k != null ? `row ${src.k}` : `line ${src.n}`)}`;

export function cited(cite, inputs = null) {
  const nums = [...new Set((cite?.lines ?? []).filter((l) => typeof l === "number"))].sort((a, b) => a - b);
  const lines = nums.slice(0, CITED), over = nums.length - lines.length + (cite?.more ?? 0), more = over > 0 ? { more: over } : {};
  const kind = Object.keys(HELD).find((k) => cite?.file && inputs?.files?.[k] === cite.file);
  const by = kind && broughtIn(inputs[HELD[kind]]), papers = papersIn(inputs);
  if (!by && !lines.some((l) => papers.has(l))) return { file: cite?.file ?? null, lines, ...more };
  const files = new Map();
  for (const l of lines) {
    const src = papers.get(l) ?? by?.get(l), table = src?.k != null, from = src ? nameOf(src) : firstFile(cite.file), id = `${table}|${from}`;
    const f = files.get(id) ?? files.set(id, table ? { table: from, rows: [] } : { file: from, lines: [] }).get(id);
    (f.rows ?? f.lines).push(table ? src.t ?? src.k : src ? src.n : l);
  }
  return { files: [...files.values()], ...more };
}

/** Many citations as one, each file or table once: a query's row, or a find with what else it rests on. */
export function citedAll(cites, inputs = null) {
  const xs = cites.map((c) => cited(c, inputs)), more = xs.reduce((n, x) => n + (x.files ? x.more ?? 0 : 0), 0);
  return { files: xs.flatMap((x) => x.files ?? [x]), ...(more ? { more } : {}) };
}

const many = (word, xs) => `${word}${xs.length === 1 ? "" : "s"} ${xs.join(", ")}`;
const placeSaid = (f) => `${f.rows ? many("row", f.rows) : many("line", f.lines)}${f.more ? ` and ${f.more} more` : ""}`;
/** "lines 3, 4 of jan.csv; row 88 of public.invoices; and 6 more". say: how one place reads, from its file and its lines. */
export function whereSaid(c, say = (from, lines) => `${lines} of ${from}`) {
  const places = (c?.files ?? [c]).filter((f) => (f?.rows ?? f?.lines)?.length).map((f) => say(f.table ?? f.file, placeSaid(f)));
  return places.join("; ") + (c?.files && c.more ? `; and ${c.more} more` : "");
}
