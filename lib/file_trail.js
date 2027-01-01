/**
 * Which file said what, kept on the lines themselves (docs/build/TOGETHER.md, "Worked out afresh"). Where a column only may be
 * the number, their answer can change what replaced what, and the only sound way to follow it is to lay the files down again.
 * So each line kept carries, h, every line of every file that says it, and how that one differed from the line as it stands:
 *
 *   h: [[2, 14], [3, 9, { paid: null }], [4, 1, 0, { name, fixes, back }]]     file 2's line 14 said just this; file 3's line 9 had
 *                        no paid date; line 1 is file 4's first, and carries what is known of file 4 itself
 *
 * File 0 is what was here before lines carried this, or was folded in since. A line with no h is of file 0. What stood under the
 * columns is kept whole, which of them was read as the number is not: that is worked out again each time.
 *
 *   said(raw, n, about) -> h                    a line's first
 *   again(row, was, raw, n, about) -> h         the line as it stands now, said again by file n. was: the line before this file
 *   moved(h, was, row) -> h                     the same files' lines, told from the line as it is now
 *   filesIn(rows) -> { base, files: [{ n, name, rows, fixes, back, voids }] }      every file as it was sent, oldest first
 *   lastOf(rows) -> n                           the newest file any line carries, 0 where none does
 * Pure.
 */
const OWN = new Set(["h", "last", "line", "void", "out", "one"]), PLACE = new Set(["over", "in", "from"]);
const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const same = (a, b) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Everything that stood under its columns, whichever is read as the number. */
const under = (m) => (m ? JSON.stringify(Object.entries({ ...(m.under ? { [m.under]: m.no } : {}), ...m.also }).filter(([, v]) => v).map(([k, v]) => [norm(k), v]).sort()) : null);
/** What a file's line said that the kept one doesn't, or 0. whole: a line of file 0, kept with what it had taken the place of. */
function apart(raw, row, whole) {
  let d = null;
  for (const k of new Set([...Object.keys(raw), ...Object.keys(row)])) {
    if (OWN.has(k) || (!whole && (PLACE.has(k) || (raw.marked && (k === "invoice" || k === "bill"))))) continue;
    if (k === "marked" && !whole ? under(raw.marked) === under(row.marked) : same(raw[k], row[k])) continue;
    (d ??= {})[k] = raw[k] ?? null;
  }
  return d ?? 0;
}
function put(row, [n, line, d]) {
  const out = { line };
  for (const k of Object.keys(row)) if (!OWN.has(k) && (n === 0 || !PLACE.has(k))) out[k] = row[k];
  for (const [k, v] of Object.entries(d || {})) if (v == null) delete out[k]; else out[k] = v;
  return out;
}
const entry = (n, line, d, about) => (about ? [n, line, d, about] : d ? [n, line, d] : [n, line]);

export const said = (raw, row, n, about) => [entry(n, raw.line, apart(raw, row), about)];
export const moved = (h, was, row) => h.map((e) => entry(e[0], e[1], apart(put(was, e), row, e[0] === 0), e[3]));
export const again = (row, was, raw, n, about) => [...moved(was.h ?? [[0, was.line]], was, row), entry(n, raw.line, apart(raw, row), about)];

export function filesIn(rows) {
  const base = [], files = new Map(), voids = [];
  const visit = (row) => {
    if (!row.h) { const { last: _last, one: _one, ...r } = row; base.push(r); return; }
    for (const e of row.h) {
      if (e[0] === 0) { base.push(put(row, e)); continue; }
      const f = files.get(e[0]) ?? files.set(e[0], { n: e[0], rows: [], voids: [] }).get(e[0]);
      f.rows.push(put(row, e));
      if (e[3]) Object.assign(f, e[3]);
    }
    if (row.void) voids.push([row.void, `${row.h[0][0]}|${row.h[0][1]}`]);
    if (row.over && row.h[0][0] !== 0) visit(row.over.row);
    // lines a file with no numbers took out (lib/whole_set.js, lib/file_picture.js), kept on that file's first line, and those they
    // said were one bill with this one (lib/one_bill.js)
    for (const r of row.out ?? []) visit(r);
  };
  for (const r of rows) visit(r);
  for (const [n, at] of voids) files.get(n)?.voids.push(at);
  const list = [...files.values()].sort((a, b) => a.n - b.n);
  for (const f of list) f.rows.sort((a, b) => a.line - b.line);
  return { base, files: list };
}
export const lastOf = (rows) => rows.reduce((m, r) => (r.h ? r.h.reduce((x, e) => Math.max(x, e[0]), m) : m), 0);
