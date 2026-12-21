/**
 * Live connections, the part that joins (docs/build/LIVE.md): what a drop folder or a read-only database has new since
 * the last read, laid over the rows a business already has. Pure: no clock, no storage, no network.
 *
 * Every row that came through a connection says where it came from, and nothing else does:
 *   src: { c: connection id, f: file or table, n: line }   a file in a drop folder
 *   src: { c: connection id, f: file or table, k: key }    a row of a database, by the table's own key
 * A row's `line` stays its one number inside its kind (lib/model.js cites by it): a row the owner uploaded keeps its
 * file's line, and a row from a connection takes the next number after the last.
 *
 *   changedFiles(listed, seen) -> the files that are new or not as they were, oldest first
 *   layer(kind, held, fresh, { src, changed, gone, whole, under }) -> { rows, added, removed }
 *   datesOf(text) -> { d, m, vague }      the order a file's slashed dates prove (31/01 or 01/31), or that they prove none
 *   isoDates(text, "d") -> the same file, each line where it was, with those dates written 2026-01-31
 *   csvOf(columns, rows) -> a database's rows as the file any importer reads, row n on line n + 2
 */
import { parseCsv } from "./bank.js";
import { businessKey } from "./importer.js";

/** The kinds a connection may fill. Never a bank statement (docs/foundation/COMPANY.md: "Never the bank"). */
export const LIVE_KINDS = { invoices: "Invoices", bills: "Supplier bills", purchase_orders: "Purchase orders", stock_count: "Stock count", receivables: "What customers owe" };

/** The number a kind's lines are gathered under, the day a line is dated and whose name is on it. */
const NUMBER = { invoices: "invoice", purchase_orders: "po", receivables: "invoice" };
const DAY = { invoices: "when", bills: "when", purchase_orders: "ordered" };
const NAME = { invoices: "who", bills: "supplier", purchase_orders: "supplier" };

export function changedFiles(listed, seen = {}) {
  return listed.filter((f) => seen[f.key]?.tag !== f.tag).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.key < b.key ? -1 : 1));
}

const owed = (r) => r.open !== false && !r.paid;
const from = (r, src) => r.src?.c === src.c && r.src?.f === src.f;
/** A line as itself, wherever it was read: everything on it but its place. */
const itself = ({ line, src, ...r }) => JSON.stringify(Object.keys(r).sort().filter((k) => r[k] != null).map((k) => [k, r[k]]));

/**
 * One read laid over what is held. The newest wins, and a line is never counted twice:
 * - a stock count replaces the one before it;
 * - an invoice or order that comes again, by its number, replaces every line it had;
 * - a line with no number is added only when the same line is not already held as many times;
 * - a file sent again under its own name also drops the lines it had on the days it covers, so a voided invoice goes
 *   and a file that only ever holds the last thirty days does not take the older ones with it;
 * - a database row replaces itself by its key (changed), and one deleted there goes (gone); whole: the table was read
 *   from the top, so every line it had is replaced;
 * - an invoice an older receivables report called open, and the newest does not name, is dropped: what is owed on it is
 *   not known any more, and is never said to be.
 * under: the read is older than what is held (a file from before the owner's own upload): it fills in what is missing
 * and changes nothing.
 */
export function layer(kind, held = [], fresh = [], { src, changed = null, gone = null, whole = false, under = false }) {
  const no = NUMBER[kind], day = DAY[kind], db = changed != null;
  const numbersOf = (rows) => new Set(no ? rows.map((r) => r[no]).filter((x) => x != null) : []);
  if (under) {
    const have = numbersOf(held);
    fresh = kind === "stock_count" && held.length ? [] : fresh.filter((r) => !(no && have.has(r[no])) && !(kind === "receivables" && held.length && owed(r)));
  }
  const days = day && fresh.length ? [fresh.reduce((m, r) => (r[day] < m ? r[day] : m), "9999"), fresh.reduce((m, r) => (r[day] > m ? r[day] : m), "")] : null;
  const numbers = numbersOf(fresh);
  let kept = under ? [...held] : held.filter((r) => {
    // a table's own lines change by their keys and nothing else
    if (db && from(r, src)) return !(whole || changed.has(r.src.k) || gone?.has(r.src.k));
    if (!fresh.length) return true;
    if (kind === "stock_count" || (kind === "receivables" && owed(r))) return false;
    if (days && from(r, src) && r[day] >= days[0] && r[day] <= days[1]) return false;
    return !(no && numbers.has(r[no]));
  });
  // the lines with no number, against every line held from anywhere else, as many times as it is there
  const count = new Map();
  for (const r of kept) if ((!no || r[no] == null) && !(db && from(r, src))) { const k = itself(r); count.set(k, (count.get(k) ?? 0) + 1); }
  let next = held.reduce((m, r) => (r.line > m ? r.line : m), 1);
  const added = [];
  for (const r of fresh) {
    if (!no || r[no] == null) { const k = itself(r), n = count.get(k) ?? 0; if (n) { count.set(k, n - 1); continue; } }
    added.push({ ...r, line: ++next });
  }
  const removed = held.length - kept.length;
  kept = oneSpelling([...kept, ...added], NAME[kind]);
  if (day) kept.sort((a, b) => (a[day] < b[day] ? -1 : a[day] > b[day] ? 1 : a.line - b.line));
  return { rows: kept, added: added.length, removed };
}

/** One business under two spellings across two files: one name, its commonest (the importers do this inside one file). */
function oneSpelling(rows, field) {
  if (!field) return rows;
  const key = (r) => (field === "who" && r.whoNo ? `#${r.whoNo}` : `=${businessKey(r[field])}`), by = new Map();
  for (const r of rows) { const k = key(r), m = by.get(k) ?? by.set(k, new Map()).get(k); m.set(r[field], (m.get(r[field]) ?? 0) + 1); }
  const pick = new Map([...by].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]]));
  return rows.map((r) => (r[field] === pick.get(key(r)) ? r : { ...r, [field]: pick.get(key(r)) }));
}

/** The lines this connection brought taken back out, but for those of the files named in `but` (no longer there to read again). */
export const without = (rows, c, but = new Set()) => rows.filter((r) => r.src?.c !== c || but.has(r.src.f));

// ------------------------------------------------------------------------------------------------ dates --
const SLASHED = /^(\d\d?)([/-])(\d\d?)\2(\d{4}|\d{2})(?=$|\s)/;
const DATED = /date|^due|^paid|received|ordered|expir|^day/i;

/** A file's cells, with the columns that hold dates by their heading: a code such as 10-12-20 is never read as one. */
function dated(text) {
  const recs = parseCsv(text), cols = new Set();
  let head = -1;
  for (let i = 0; i < Math.min(recs.length, 15) && head < 0; i++) {
    recs[i].cells.forEach((c, j) => { if (DATED.test(c.trim()) && !/\d/.test(c)) cols.add(j); });
    if (cols.size) head = i;
  }
  return { recs, cols, head };
}

export function datesOf(text) {
  const { recs, cols, head } = dated(text), out = { d: false, m: false, vague: false };
  let slashed = false;
  for (const { cells } of recs.slice(head + 1)) for (const j of cols) {
    const x = cells[j]?.match(SLASHED);
    if (x) { slashed = true; out.d ||= +x[1] > 12; out.m ||= +x[3] > 12; }
  }
  out.vague = slashed && !out.d && !out.m;
  return out;
}

const quoted = (s) => `"${String(s ?? "").replace(/\s*[\r\n]+\s*/g, " ").replace(/"/g, '""')}"`;

export function isoDates(text, order) {
  if (order !== "d") return text;
  const { recs, cols, head } = dated(text), out = [];
  recs.forEach(({ line, cells }, i) => {
    while (out.length < line - 1) out.push("");
    out.push(cells.map((c, j) => {
      const x = i > head && cols.has(j) && c.match(SLASHED);
      return quoted(x ? `${x[4].length === 2 ? `20${x[4]}` : x[4]}-${x[3].padStart(2, "0")}-${x[1].padStart(2, "0")}` : c);
    }).join(","));
  });
  return out.join("\n");
}

/** Which way round a date nothing proves is read: the way the rest of the connection's files are; null when they differ. */
export const orderOf = ({ d, m }) => (d && m ? null : d ? "d" : "m");

export const csvOf = (columns, rows) => [columns, ...rows].map((r) => r.map(quoted).join(",")).join("\n");
