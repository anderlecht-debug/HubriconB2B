/**
 * The layout book: what Hubris has learned, across every client, about how files are laid out (docs/build/ONTOLOGY.md,
 * "The pipeline learns"). A software's export names its columns its own way. The importer knows the names the common
 * systems use (lib/importer.js COLUMN_NAMES); a file whose columns go by other names is asked, once, which column is
 * which. The answer teaches the book the names, and every file after, of that client or any other, is read by them
 * with no question. The terms allow it: "We do use your data to improve Hubris, and what it learns improves it for
 * every client" (terms.html, "Confidentiality, and how your data improves Hubris").
 *
 * The book holds a column's name and what it is, never a value from a file: a name is taken only when it is short
 * and made of letters (no digit, so no number, amount, date or account number can ride in as a "name"), and never
 * when it is one of the file's own values. Pure; the store keeps it (lib/agent_store.js layouts / putLayouts).
 *
 *   headerOf(text)                    -> { row, cells } | null, the row a file's columns are named in
 *   teach(book, cells, picks, client) -> { book, learned: [{ key, name }] }   picks: { who: "Bill-to party", ... }
 *   namesOf(book)                     -> { who: ["billtoparty", ...], ... }, for importInvoices(text, { names })
 */
import { numberAsked } from "./headings.js";
import { parseCsv } from "./bank.js";
import { mayBeOne } from "./one_name.js";
import { examplesOf, headerOf, suggest } from "./columns.js";
import { askFor, COLUMN_NAMES, columnsOf, importInvoices, NEEDED, norm } from "./importer.js";

export { headerOf };

/** At most this many names a key, and this many clients counted a name (the book stays small and its own). */
export const MAX_NAMES = 200;
export const MAX_CLIENTS = 25;

export const emptyBook = () => ({ v: 1, names: {} });

/** A name the book may keep: two to thirty letters once folded, no digit, and not one of the file's own values. */
export function keepable(name, values = new Set()) {
  const n = norm(name);
  return n.length >= 2 && n.length <= 30 && /^[a-z]+$/.test(n) && !values.has(n);
}

/**
 * What the owner said each column is, taught to the book. picks names a column by its heading, as the file has it;
 * a heading the file does not have, a key the importer does not read, or a name the importer already knows for that
 * key teaches nothing. values: the file's own cells, folded, so a heading that is also a value is never kept.
 */
export function teach(book, cells, picks, client, { values = new Set() } = {}) {
  const next = { v: 1, names: structuredClone(book?.names ?? {}) }, learned = [];
  const heads = new Set((cells ?? []).map((c) => String(c ?? "").trim()).filter(Boolean));
  for (const [key, heading] of Object.entries(picks ?? {})) {
    if (!COLUMN_NAMES[key] || !heads.has(String(heading ?? "").trim())) continue;
    const name = norm(heading);
    if (!keepable(heading, values) || COLUMN_NAMES[key].includes(name)) continue;
    const at = (next.names[key] ??= {});
    if (!at[name] && Object.keys(at).length >= MAX_NAMES) continue;
    const who = new Set(at[name]?.clients ?? []);
    const fresh = !who.has(String(client));
    if (client != null) who.add(String(client));
    at[name] = { clients: [...who].slice(-MAX_CLIENTS) };
    if (fresh) learned.push({ key, name });
  }
  return { book: next, learned };
}

/** The names the book has learned, for the importer: each key's, the most-taught first. */
export function namesOf(book) {
  const out = {};
  for (const [key, at] of Object.entries(book?.names ?? {})) {
    if (!COLUMN_NAMES[key]) continue;
    out[key] = Object.entries(at).filter(([n]) => /^[a-z]{2,30}$/.test(n)).sort((a, b) => (b[1].clients?.length ?? 0) - (a[1].clients?.length ?? 0)).map(([n]) => n);
  }
  return out;
}

/** A file's own cells, folded, so teach() can refuse a heading that is also one of its values. */
export function valuesOf(text, header) {
  const records = parseCsv(String(text ?? "")), out = new Set();
  for (const r of records.slice((header?.row ?? 0) + 1, (header?.row ?? 0) + 2001)) for (const c of r.cells) { const n = norm(c); if (n) out.add(n); }
  return out;
}

/**
 * An invoice export read with the book: by the names every client has taught it and, where the owner just said which
 * column is which, by their answer, which then teaches the book. -> importInvoices' answer, plus
 *   learned  the names this file taught (empty when it taught nothing new), and book, the book after
 *   pick     on a file whose columns were not all found, for the app to ask which column each is, with what the values
 *            say already filled in (lib/columns.js): { missing, headings, suggest: { who: heading, ... }, examples,
 *            also: { qty, unitCents }, placed: [headings read by name] }. A suggestion reads nothing and teaches nothing until the owner sends it back
 */
export function readInvoices(text, book, { picks = null, client = null, said = {}, saidBills = {}, days = null } = {}) {
  const names = namesOf(book), got = importInvoices(text, { names, picks, said, saidBills, days, alike: mayBeOne });
  if (got.rows.length && picks) {
    const header = headerOf(text);
    const t = header ? teach(book, header.cells, picks, client, { values: valuesOf(text, header) }) : { book, learned: [] };
    return { ...got, book: t.book, learned: t.learned };
  }
  if (got.missing?.length) {
    const header = headerOf(text), headings = (header?.cells ?? []).filter(Boolean);
    if (headings.length >= 3) {
      // what the row of headings itself lacks: a title above it is not where the columns are named
      const cols = columnsOf(header.cells, { names, picks }), lacks = Object.keys(NEEDED).filter((k) => cols[k] == null);
      const missing = lacks.length ? lacks : got.missing;
      const s = suggest(text, missing, { placed: Object.values(cols) });
      const also = Object.fromEntries(Object.entries(s.also).filter(([k]) => cols[k] == null));
      // a column that looks like the invoice's number is asked about with the rest, so they answer once
      const taken = new Set([...Object.values(s.picks), ...Object.values(also), ...Object.values(cols).map((i) => header.cells[i])]), number = cols.invoice == null ? numberAsked(text, "invoices", headings.filter((x) => !taken.has(x)).map((x) => ["", x]), [], said) : null;
      if (number) Object.assign(also, number.also);
      return { ...got, ask: askFor(missing), missing, book, learned: [], pick: { missing, headings, suggest: s.picks, also, ...(number ? { numbers: true } : {}), examples: examplesOf(s.held), placed: Object.values(cols).map((i) => header.cells[i]) } };
    }
  }
  return { ...got, book, learned: [] };
}
