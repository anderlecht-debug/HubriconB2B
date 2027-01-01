/**
 * Live connections, the part that joins (docs/build/LIVE.md). Everything a business sends is kept as it was read, one
 * source at a time: the owner's own upload, each file of a drop folder, each table of a database. What Hubris works
 * from is worked out from all of them again whenever one changes, so the answer never depends on the order they
 * arrived in, a pass that died half way, or a connection that was down. Pure: no clock, no storage, no network.
 *
 * Every row that came through a connection says where from, and a row the owner uploaded says nothing:
 *   src: { c: connection id, f: bucket/file, n: line, o?: when the older version of the file it was on was there }
 *   src: { c: connection id, f: database.table, k: key }        t: what the owner calls it, where the key is not ("invoice 1024")
 * A row's `line` is its one number inside its kind (lib/model.js cites by it): an uploaded row keeps its file's line.
 *
 *   compose(kind, sources, pairs) -> { rows, left: [{ source, say, pair? }] }      source: { id, at, rows, table?, upload? }
 *                        pairs: what the owner said of two invoices under one number, { "102|dell works|2026-05-06|2026-05-14": true }
 *   nextVersion(kind, before, fresh, at) -> rows         a file sent again under its own name
 *   difference(before, after) -> { added, removed, same }
 *   datesOf(text) -> { d, m, vague }      the order a file's slashed dates prove (31/01 or 01/31), or that they prove none
 *   isoDates(text, "d") -> the same file, each line where it was, with those dates written 2026-01-31
 *   csvOf(columns, rows) -> a table's rows as the file any importer reads, row n on line n + 2
 */
import { parseCsv } from "./bank.js";
import { businessKey, businessOf } from "./importer.js";
import { ANOTHER_YEAR, daysApart } from "./number_said.js";

/** The kinds a connection may fill. Never a bank statement (docs/foundation/COMPANY.md: "Never the bank"). */
export const LIVE_KINDS = { invoices: "Invoices", bills: "Supplier bills", purchase_orders: "Purchase orders", stock_count: "Stock count", receivables: "What customers owe" };

/** What a kind's lines are gathered under (its number), dated by and named for. */
const FIELDS = { invoices: ["invoice", "when", "who"], bills: ["bill", "when", "supplier"], purchase_orders: ["po", "ordered", "supplier"], receivables: ["invoice"], stock_count: [] };
/** This much of an older file, on the days a newer one covers, said again: the newer one is the same export run again. */
const SAME_EXPORT = 0.8;
/** An invoice under a clear number, dated again this near its old day, is still that invoice (as lib/file_history.js has it). */
const NEAR = 7;

const numberOf = (no) => (no == null ? null : String(no).toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^(invoice|inv|bill|po|no)(?=\d)/, "").replace(/^0+(?=.)/, "") || null);
const low = (x) => String(x ?? "").toLowerCase(), product = (r) => low(r.code ?? r.what);

/** One source, with what the others are compared by. */
function indexOf(kind, rows) {
  const [no, day, name] = FIELDS[kind], groups = new Map(), byNumber = new Map(), loose = new Set(), of = new Map();
  let lo = "9999", hi = "", credits = false, first = null, last = null;
  for (const r of rows) {
    if (r[day] < lo) lo = r[day];
    if (r[day] > hi) hi = r[day];
    if (r.cents < 0) credits = true;
    const who = businessKey(r[name]), number = numberOf(r[no]);
    loose.add(`${who}|${r[day]}|${product(r)}`).add(`${r[day]}|${product(r)}|${r.qty}|${r.cents}`);
    if (number == null) continue;
    const k = `${number}|${who}|${r[day]}`;
    let g = groups.get(k);
    if (!g) { groups.set(k, g = { number, who, whoNo: r.whoNo ?? null, day: r[day], sum: 0, products: new Set() }); byNumber.set(number, [...(byNumber.get(number) ?? []), g]); }
    g.sum += r.cents ?? 0; g.products.add(product(r)); g.weak ||= Boolean(r.marked); g.name ??= r[name]; g.no ??= r[no]; of.set(r, g);
    const at = r.src?.n ?? (r.src ? null : r.line);
    if (at != null) { if (!first || at < first.at) first = { at, g }; if (!last || at > last.at) last = { at, g }; }
  }
  // the invoice a file begins or ends on may go on in the next file, where an export is cut into parts
  if (groups.size > 1) { if (first) first.g.edge = true; if (last) last.g.edge = true; }
  return { rows, lo, hi, credits, byNumber, loose, of };
}

export const pairOf = (a, b) => [a.number, a.who, ...[a.day, b.day].sort()].join("|");
/**
 * Is this the invoice a newer source says again? The number, the customer and the day are the same, or under a clear heading the day
 * moved by a week. Farther off, with a product in common, nobody can tell it from a second one: the owner is asked (null).
 */
function sameInvoice(a, b, pairs, moves) {
  if (a.who !== b.who && !(a.whoNo && a.whoNo === b.whoNo)) return false;
  // a credit that names the invoice it credits is its own document
  if ((a.sum < 0) !== (b.sum < 0)) return false;
  const away = daysApart(a.day, b.day), shares = [...a.products].some((p) => b.products.has(p));
  if (away === 0) return shares || !(a.edge && b.edge);
  if (!shares || away > ANOTHER_YEAR) return false;
  return away <= NEAR && !a.weak && !b.weak && !moves ? true : pairs[pairOf(a, b)] ?? null;
}
/** Most of a source's invoices a few days off the ones they would replace: its column is not the number it says it is. */
function moved(index, said) {
  let n = 0;
  for (const [no, gs] of index.byNumber) if (gs.some((g) => (said.get(no) ?? []).some((x) => x.who === g.who && x.day !== g.day && daysApart(x.day, g.day) <= NEAR)) && !gs.some((g) => (said.get(no) ?? []).some((x) => x.day === g.day))) n++;
  return n >= 3 && n * 2 > index.byNumber.size;
}
const saidAgain = (g, byNumber, pairs = {}, moves = false, ask = null) => { let open = null; for (const x of byNumber.get(g.number) ?? []) { const is = sameInvoice(g, x, pairs, moves); if (is) return true; if (is === null) open ??= x; } if (open) ask?.(g, open); return false; };

/** What an older source still says once a newer one has been read. */
function after(kind, older, rows, newer) {
  const [, day, name] = FIELDS[kind];
  if (older.lo > newer.hi || older.hi < newer.lo) return rows;
  const inside = (r) => r[day] >= newer.lo && r[day] <= newer.hi && (newer.credits || !(r.cents < 0));
  const there = rows.filter(inside);
  if (!there.length) return rows;
  // two lines alike under two numbers are two invoices; only where one side has no numbers are lines compared themselves
  const again = (r) => older.of.has(r) && newer.byNumber.size ? saidAgain(older.of.get(r), newer.byNumber) : newer.loose.has(`${businessKey(r[name])}|${r[day]}|${product(r)}`) || newer.loose.has(`${r[day]}|${product(r)}|${r.qty}|${r.cents}`);
  return there.filter(again).length >= SAME_EXPORT * there.length ? rows.filter((r) => !inside(r)) : rows;
}

/**
 * What an older source still says beside the owner's own upload, which may be many files joined (one customer's, one
 * week's), with gaps between them: a line it lacks proves nothing and stays. A line with no number to go by, for the
 * same customer, day and product, goes one for one: the upload says it again, or corrects it. The owner's upload stands
 * beside a table (QuickBooks) the same way, the table being the one that is right.
 */
function beside(kind, older, rows, upload) {
  // the books give an item its code and a file may give only its name, so beside a table either is enough
  const [no, day, name] = FIELDS[kind], key = (r) => `${businessKey(r[name])}|${r[day]}${upload.table ? "" : `|${product(r)}`}`, item = (r, u) => !upload.table || product(r) === product(u) || (r.what && low(r.what) === low(u.what)), left = new Map(), gone = new Set();
  for (const r of upload.rows) left.set(key(r), [...(left.get(key(r)) ?? []), r]);
  // the books' own number under other letters ("SO102" in another system's file, "102" in the books) is that number
  const digits = (r) => numberOf(r[no])?.replace(/^[a-z]+(?=\d)/, ""), numbered = (r) => older.of.has(r) && upload.byNumber.size, one = (r, u) => item(r, u) && (!numbered(r) || digits(r) === digits(u));
  let open = rows.filter((r) => left.has(key(r)) && (!numbered(r) || upload.table));
  // the very same line first, which compose() counts as often as the source that has it most; then the same figures
  for (const [same, goes] of [[(a, b) => content(a) === content(b), false], [(a, b) => a.qty === b.qty && a.cents === b.cents, true], [() => true, true]]) {
    open = open.filter((r) => {
      const has = left.get(key(r)), i = has.findIndex((u) => one(r, u) && same(r, u));
      if (i < 0) return true;
      has.splice(i, 1);
      if (goes) gone.add(r);
      return false;
    });
  }
  return rows.filter((r) => !gone.has(r));
}

const money = (c) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
/** What a line says, without where it stands or which upload brought it (from, last, over: lib/file_history.js). */
const content = ({ line, src, from, last, marked, over, in: _in, ...r }) => JSON.stringify(Object.keys(r).sort().filter((k) => r[k] != null).map((k) => [k, r[k]]));

/**
 * The rows a business has, from everything it sent:
 * - tables are what the software says today, so every row of every table counts, and they stand over any file;
 * - then files and the owner's upload, newest first. An invoice, bill or order said again by its number (the same
 *   customer and day) counts as the newest says it. One farther off that may be the same counts beside it until they say. An export run again replaces the older one on the days
 *   it covers, so a voided invoice or a corrected line with no number goes. The owner's upload only adds and corrects:
 *   it may be one customer's lines, or many files with gaps between, so a line it lacks stays.
 *   A line with no number counts as many times as the source that has it most;
 * - what customers owe is the newest report; an older one adds only invoices it showed as paid;
 * - one stock count is held at a time, the newest. Another of the same day, or a second table, is said, not mixed in.
 */
export function compose(kind, sources, pairs = {}) {
  // what a file said before it was sent again under its own name is an older source of its own
  const versions = (s) => { const by = new Map(); for (const r of s.rows) { const o = r.src?.o ?? ""; (by.get(o) ?? by.set(o, []).get(o)).push(r); } return [...by].map(([o, rows]) => ({ ...s, rows, ...(o ? { at: `${o.slice(0, 10)}T${o.slice(11, 16)}:00Z` } : {}) })); };
  const files = sources.filter((s) => !s.table && s.rows.length).flatMap((s) => (FIELDS[kind][1] ? versions(s) : [s])).sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (a.id < b.id ? 1 : -1));
  const tables = sources.filter((s) => s.table && s.rows.length).sort((a, b) => (a.id < b.id ? -1 : 1));
  const left = [];
  let out = [];
  if (kind === "stock_count") {
    const [use, ...rest] = [...tables, ...files], latest = (s) => s.rows.reduce((m, r) => (r.counted > m ? r.counted : m), "");
    out = use?.rows ?? [];
    for (const s of rest) if (s.table || (!use.table && !s.upload && latest(s) === latest(use))) left.push({ source: s.id, say: "I hold one stock count at a time, so I used the other one and left this one out. Send them as one count." });
  } else if (kind === "receivables") {
    const said = new Set();
    [...(tables.length ? [tables.flatMap((s) => s.rows)] : []), ...files.map((s) => s.rows)].forEach((rows, i) => {
      const fresh = rows.filter((r) => !said.has(numberOf(r.invoice)) && (i === 0 || r.paid));
      for (const r of fresh) said.add(numberOf(r.invoice));
      out = out.concat(fresh);
    });
  } else {
    const said = new Map(), count = new Map(), newer = [];
    const take = (rows, index) => {
      out = out.concat(rows);
      const mine = new Map();
      for (const r of rows) {
        const g = index.of.get(r);
        if (g) { if (!g.taken) { g.taken = true; said.set(g.number, [...(said.get(g.number) ?? []), g]); } continue; }
        const k = line(r); mine.set(k, (mine.get(k) ?? 0) + 1);
      }
      for (const [k, n] of mine) count.set(k, (count.get(k) ?? 0) + n);
    };
    const [, , name] = FIELDS[kind], line = (r) => content({ ...r, [name]: businessKey(r[name]) });
    if (tables.length) { const all = indexOf(kind, tables.flatMap((s) => s.rows)); take(all.rows, all); newer.push(Object.assign(all, { table: true })); }
    for (const s of files) {
      const index = indexOf(kind, s.rows);
      let rows = s.rows;
      for (const n of newer) {
        rows = n.upload ? beside(kind, index, rows, n) : after(kind, index, rows, n);
        // an upload that is not the books' own export: a line of it the books have goes, number or none, so no sale counts twice
        if (n.table && s.upload && rows.length) rows = beside(kind, index, rows, n);
        if (!rows.length) break;
      }
      const met = new Map(), moves = moved(index, said);
      const ask = (g, x) => left.push({ source: s.id, pair: { kind, key: pairOf(g, x) }, say: `${g.name}, ${g.no}: ${[g, x].map((y) => `${kind === "purchase_orders" ? "" : `${money(y.sum)} on `}${dayOf(y.day)}`).join(" and ")}. One, or two?` });
      rows = rows.filter((r) => {
        const g = index.of.get(r);
        if (g) return !(g.again ??= saidAgain(g, said, pairs, moves, ask));
        const k = line(r), n = (met.get(k) ?? 0) + 1;
        met.set(k, n);
        return n > (count.get(k) ?? 0);
      });
      take(rows, index);
      newer.push(Object.assign(index, { upload: !!s.upload }));
    }
  }
  const [, day, name] = FIELDS[kind];
  let next = out.reduce((m, r) => (!r.src && r.line > m ? r.line : m), 1);
  out = oneSpelling(out.map((r) => (r.src ? { ...r, line: ++next } : r)), name);
  if (day) out.sort((a, b) => (a[day] < b[day] ? -1 : a[day] > b[day] ? 1 : a.line - b.line));
  return { rows: out, left };
}

/**
 * A file sent again under its own name: what it says now, and from before only what is older than anything in it (a file
 * that always holds the last thirty days does not take last year with it). A month run again out of order replaces
 * that month alone. An invoice in both is settled by compose(), so what it replaced is never thrown away.
 */
export function nextVersion(kind, before, fresh, at) {
  const [, day] = FIELDS[kind], old = (r) => ({ ...r, src: { ...r.src, o: r.src.o ?? `${at.slice(0, 10)} ${at.slice(11, 16)} UTC` } });
  if (kind === "receivables") { const said = new Set(fresh.map((r) => numberOf(r.invoice))); return [...before.filter((r) => r.paid && !said.has(numberOf(r.invoice))).map(old), ...fresh]; }
  if (!day || !fresh.length || !before.length) return fresh;
  const now = indexOf(kind, fresh), last = before.filter((r) => !r.src.o).reduce((m, r) => (r[day] < m ? r[day] : m), "9999");
  const outOfOrder = now.hi < last;
  return [...before.filter((r) => (r[day] < now.lo || (outOfOrder && r[day] > now.hi))).map(old), ...fresh];
}

/** How many lines are new and how many are gone, whatever their place; same: nothing is different, their place included. */
export function difference(before, after_) {
  const count = new Map(), key = (r) => content(r);
  for (const r of before) count.set(key(r), (count.get(key(r)) ?? 0) + 1);
  let added = 0;
  for (const r of after_) { const k = key(r), n = count.get(k) ?? 0; if (n) count.set(k, n - 1); else added++; }
  const removed = before.length - (after_.length - added);
  const place = (rows) => rows.map((r) => `${JSON.stringify(r.src ?? r.line)}${key(r)}`).sort().join("\n");
  return { added, removed, same: !added && !removed && place(before) === place(after_) };
}

/** One business under two spellings across two files: one name, its commonest (the importers do this inside one file). */
function oneSpelling(rows, field) {
  if (!field) return rows;
  const key = businessOf(rows, field), by = new Map();
  for (const r of rows) { const k = key(r), m = by.get(k) ?? by.set(k, new Map()).get(k); m.set(r[field], (m.get(r[field]) ?? 0) + 1); }
  const pick = new Map([...by].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]]));
  return rows.map((r) => (r[field] === pick.get(key(r)) ? r : { ...r, [field]: pick.get(key(r)) }));
}

// ------------------------------------------------------------------------------------------------ dates --
const SLASHED = /^(\d\d?)([/-])(\d\d?)\2(\d{4}|\d{2})(?=$|\s)/;
const DATED = /date|^due|^paid|received|ordered|expir|^day/i;

/** A file's cells, with the columns that hold dates by their heading: a code such as 10-12-20 is never read as one. */
function dated(text) {
  const recs = parseCsv(text), cols = new Set();
  let head = -1;
  for (let i = 0; i < Math.min(recs.length, 15) && head < 0; i++) {
    // a title of the report ("All Dates") stands alone on its line; a heading has others beside it
    if (recs[i].cells.filter((c) => c.trim()).length < 2) continue;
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

export const csvOf = (columns, rows) => [columns, ...rows].map((r) => r.map(quoted).join(",")).join("\n");
