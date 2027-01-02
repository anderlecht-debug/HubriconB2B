/**
 * Which line of a newer sheet is a line from before, changed, where no column names each one: used when a sheet comes into software of theirs (lib/built/sheet.js) and onto the map
 * (lib/pile_keep.js).
 *
 *   likeLines(news, olds, { ps, codes, lines })   -> { [place in news]: { of: [places in olds, the likest first], number, share, sure } }
 *       news: the lines that were found nowhere, olds: the ones that are gone, each { [column]: what it says, in letters that compare }; ps: the columns both have; codes: those that
 *       may hold a number of a line's own; lines: { news, olds }, every line of the sheet and every one from before, for how often a thing is said
 *
 * What two lines share counts by how rarely it is said: an order's number nearly settles it, a driver says little. sure: the same number of its own, said once in the sheet and once
 * before, half of all else the same, and no other line as like it. A number on several lines, or none at all, only makes one worth asking about. Pure.
 */
/** A number of a thing's own, as people write one: "4479", "S-203", "26-1180". A size, a clock time, a day and an amount with cents are none. */
const CODE = /^(?=.{3,20}$)#?(?:[a-z]{0,6}[-#.]?|[a-z]{1,3} )\d+(?:[-/][a-z\d]+)*[a-z]?$/i, DAY = /^\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?$/;
const full = (v) => v != null && v !== "", tally = (rows, p) => { const m = new Map(); for (const r of rows) if (full(r[p])) m.set(r[p], (m.get(r[p]) ?? 0) + 1); return m; };
/** Whether a column holds the lines' own numbers: nearly every box says one, and most say one that few others do. */
function numbers(rows, p) { const vs = rows.map((r) => r[p]).filter(full); return vs.length > 2 && vs.length >= rows.length * 0.8 && vs.filter((v) => CODE.test(v) && !DAY.test(v)).length >= vs.length * 0.9 && new Set(vs).size >= vs.length * 0.5; }

/** same: how much of the two lines has to be one for asking, by whether they share a number of their own. */
export function likeLines(news, olds, { ps, codes, lines, same = { number: 0.25, none: 0.6 } }) {
  const out = {}; if (!news.length || !olds.length) return out;
  const own = codes.filter((p) => numbers(lines.news, p) && numbers(lines.olds, p)), all = lines.news.length + lines.olds.length, of = new Map(ps.map((p) => [p, [tally(lines.news, p), tally(lines.olds, p)]]));
  const often = (p, v) => of.get(p).map((m) => m.get(v) ?? 0), most = Math.log2(Math.max(4, all) / 2), weight = (p, v) => { const [a, b] = often(p, v); return Math.max(0.2, Math.min(most, Math.log2(Math.max(4, all) / Math.max(1, a + b)))); };
  const held = (x, e) => {
    let shared = 0, apart = 0, n = 0;
    for (const p of ps) { const a = x[p], b = e[p]; if (!full(a) && !full(b)) continue; if (a === b) { shared += weight(p, a); n += 1; } else apart += full(a) && full(b) ? (weight(p, a) + weight(p, b)) / 2 : weight(p, full(a) ? a : b); }
    const number = own.filter((p) => full(x[p]) && x[p] === e[p]); return { share: shared / (shared + apart || 1), n, number: number.length > 0, once: number.some((p) => often(p, x[p]).every((c) => c === 1)) };
  };
  // thousands new beside thousands gone: only those that share a number are held side by side
  const many = news.length * olds.length > 250_000, by = new Map(); if (many) for (const p of own) olds.forEach((e, j) => { if (full(e[p])) { const k = `${p} ${e[p]}`; (by.get(k) ?? by.set(k, []).get(k)).push(j); } });
  const beside = (x) => (many ? [...new Set(own.flatMap((p) => (by.get(`${p} ${x[p]}`) ?? []).slice(0, 50)))] : olds.map((_, j) => j));
  news.forEach((x, i) => {
    const got = beside(x).map((j) => ({ j, ...held(x, olds[j]) })).filter((h) => h.n > 1 && h.share >= (h.number ? same.number : same.none)).sort((a, b) => Number(b.number) - Number(a.number) || b.share - a.share); if (!got.length) return;
    const [best] = got, near = got.filter((h) => h.number === best.number && h.share >= best.share * 0.8); out[i] = { of: near.map((h) => h.j), number: best.number, share: best.share, sure: best.once && best.share >= 0.5 && near.length === 1 };
  });
  return out;
}
