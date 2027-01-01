/**
 * What each line of an owner's table is (docs/build/BUILDER.md, section 9): one of its entries, a heading that stands over the lines under it, or
 * neither. It is worked out here once, for everybody who counts or reads the lines of a sheet, so no two of them say different numbers.
 *
 *   sortLines(table, { flat, heads, as })  the table with its entries alone in `body`, and besides them
 *       left: [{ line, say, sort }]     every other line under the headings, and what it is. sort: total, heads, page, over, note, units, setting
 *       settings: [{ line, words, pairs: [{ label, value }] }]   lines that are no entry and hold what the work goes by: "setup $45, smallest order 100"
 *       over: [{ line, words, n }]      the headings over lines, and how many lines each is over. What it says is said nowhere else on the sheet, so it is
 *                                       put on each of those lines, in a column of its own that can fill a property like any other: OVER, and UPPER
 *                                       where a heading has another over it
 *       unsure: [{ line, words, n }]    lines with a name alone that may be headings, and are read as entries until the owner says
 *       raw, last                       the table as it was, and its last line
 *   countOf(place, table)               { lines, rest: ["the headings", "2 totals", ..] }: how many entries, and what every other filled line is. The one count
 *                                       that the page, the panel and the owner's Claude are all given; they add up to the lines of the sheet
 *   sumsOff(table)                      [{ line, tab, column, says, adds }]: a total of the sheet's own that none of the lines it can stand for add up to
 *     as: { line: "entry" | "heading" }, what the owner says of one line, before anything worked out here
 *     flat: the owner says no line is a heading: each is read like the others. heads: they say the unsure ones are
 * Pure.
 */
import { dayIn, fold } from "../ontology.js";
import { ABOUT, TOTAL } from "../own_sheet.js";
import { settingsIn } from "./sheet_parts.js";

export const OVER = "The heading above each line", UPPER = "The heading over that one";
const oneLine = (c) => String(c ?? "").replace(/\s+/g, " ").trim(), filled = (r) => r.cells.filter(Boolean), n = (x) => x.toLocaleString("en-US");
export const PAGE = /\bpage\s*\d+(?:\s*(?:of|\/)\s*\d+)?\s*$/i;
const FIGURE = /^[-$(]*\d[\d,./:\s-]*%?\)?$/, MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAYS = new RegExp(`^(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\b[\\s,.]*[\\w\\s,./-]{0,20}|${MONTH}\\.?(?:[\\s,'-]*\\d[\\d\\s,]*)?|(?:week|wk|month)\\b.{0,24}\\d.*|q[1-4]\\b.{0,8}|(?:19|20)\\d\\d)$`, "i");
/** A day, a week or a month: what a list is often parted by. */
const ofTime = (s) => DAYS.test(s) || Boolean(dayIn(s, null));
/** What a line with nothing beside it says, or null. "Plant:" and its name in the next box are one thing. */
const alone = (r) => { const f = filled(r); const s = f.length === 1 ? oneLine(f[0]) : f.length === 2 && /:$/.test(f[0]) ? `${oneLine(f[0])} ${oneLine(f[1])}` : null; return s && !(FIGURE.test(s) && !ofTime(s)) ? s : null; };
/** "* rush in red", "1 shift = 8 hrs", "Note: call first": said of the list, wherever it stands. */
export const NOTE = /^\*|\s=\s|^(?:note|n\.?b|p\.?s|key|legend)\b\s*[:.-]|^\(.+\)$/i;
const stem = (s) => fold(s).split(/[^\p{L}]+/u).find((w) => w.length > 1) ?? "", kin = (a, b) => (ofTime(a) && ofTime(b)) || (stem(a) !== "" && stem(a) === stem(b));
const short = (s) => (s.length > 200 ? `${s.slice(0, 199).trimEnd()}\u2026` : s);

/** All in capitals, as headings often are in a list that isn't. */
export const loud = (s) => /\p{L}{2}/u.test(s) && s === s.toUpperCase();
export function sortLines(t, { flat = false, heads: said = false, as = {} } = {}) {
  const width = Math.max(t.heads.length, ...t.body.map((r) => r.cells.length)), left = [], put = (r, sort, say) => left.push({ line: r.line, sort, say });
  const less = (r) => filled(r).map((c) => fold(oneLine(c)).replace(/\d+/g, "#")).join(" "), words = (r) => filled(r).map((c) => fold(oneLine(c))).join(" "), top = new Set(t.above.map(words)), tops = new Set(t.above.map(less).filter((x) => /[a-z]{2}/.test(x)));
  const again = (r) => !t.bare && t.heads.some(Boolean) && t.heads.every((h, i) => oneLine(r.cells[i]) === h), about = (r) => ABOUT.test(oneLine(filled(r)[0])), shown = (r) => short(filled(r).map(oneLine).join(", "));
  // the top or the foot of a page: what stands above the first headings, once more, or with nothing but a number moved in a line about the page
  const paged = (r) => top.has(words(r)) || (tops.has(less(r)) && about(r)) || (filled(r).length < 3 && filled(r).some((c) => PAGE.test(oneLine(c))));
  if (t.units) put(t.units, "units", `gives the units: ${filled(t.units).join(", ")}`);
  for (const x of t.again ?? []) left.push({ line: x, sort: "heads", say: "is the headings again" });
  let rows = [];
  const settings = t.above.flatMap((r) => { const pairs = settingsIn(r.cells); return pairs ? [{ line: r.line, words: shown(r), pairs, above: true }] : []; }), many = t.body.map((r) => filled(r).length).filter((x) => x > 1).sort((a, b) => a - b), usual = many[Math.floor(many.length / 2)] ?? 1, sums = summing(usual);
  t.body.forEach((r, i) => {
    const pairs = as[r.line] ? null : usual > 2 || filled(r).length === 1 ? settingsIn(r.cells) : null;
    if (as[r.line] === "entry") { sums.add(r); rows.push({ r, w: width > 1 ? alone(r) : null, named: false, i }); return; }
    if (pairs && filled(r).length < Math.max(usual, 2)) { settings.push({ line: r.line, words: shown(r), pairs }); put(r, "setting", "holds what the work goes by, and is no line of the list"); }
    else if (sums.total(r)) put(r, "total", "is a total");
    else if (filled(r).some((c) => TOTAL.test(c))) put(r, "total", "is a total");
    else if (again(r)) put(r, "heads", "is the headings again");
    else if (paged(r)) put(r, "page", `is the top or the foot of a page: ${shown(r)}`);
    else { sums.add(r); const w = width > 1 ? alone(r) : null; rows.push({ r, w, named: Boolean(w && t.body[i + 1] && again(t.body[i + 1])), i }); }
  });
  const others = rows.filter((x) => !x.w), lone = rows.filter((x) => x.w), tabOf = (l) => t.from?.get(l)?.tab ?? null, lineOf = (l) => t.from?.get(l)?.line ?? l;
  const done = (body, over = [], unsure = []) => ({ ...t, raw: t, last: t.body.at(-1)?.line ?? t.head, body, left: left.sort((a, b) => a.line - b.line), over, unsure, settings });
  if (!lone.length || !others.some((x) => filled(x.r).length > 1)) return done(rows.map((x) => x.r));

  // ── is a name alone on a line a heading, or an entry nobody filled in? ──
  const dense = others.filter((x) => filled(x.r).length > 2).length >= others.length * 0.9, col = (x) => x.r.cells.findIndex(Boolean), column = new Map();
  const under = (c) => { if (!column.has(c)) { const vs = others.map((x) => oneLine(x.r.cells[c])).filter(Boolean); column.set(c, { few: vs.length < others.length * 0.2, coded: vs.filter((v) => /\d/.test(v)).length >= vs.length * 0.8, days: vs.some(ofTime), loud: vs.some((v) => /\p{L}{2}/u.test(v) && v === v.toUpperCase()), stems: new Set(vs.map(stem)) }); } return column.get(c); };
  // the first line of all is one, and there are more: every line has a heading. Three or more, each with lines right under it: a list in sections
  const end = rows.findLastIndex((x) => !x.w), inner = rows.filter((x, i) => x.w && i < end && !NOTE.test(x.w)), spread = rows[0].w === null || lone.length < 2 ? 0 : inner.length > 2 && inner.every((x) => !rows[rows.indexOf(x) + 1].w) ? 2 : 1;
  const stems = new Map(); for (const x of lone) stems.set(stem(x.w), (stems.get(stem(x.w)) ?? 0) + 1);
  const gap = (x) => { const before = x.i ? t.body[x.i - 1].line : t.head; return before != null && tabOf(before) === tabOf(x.r.line) && lineOf(x.r.line) - lineOf(before) > 1; };
  const signs = (x) => { const c = under(col(x)); return (dense ? 1 : 0) + spread + (gap(x) ? 1 : 0) + (/:$/.test(x.w) || /: /.test(x.w) ? 2 : 0) + (!c.loud && /\p{L}{2}/u.test(x.w) && x.w === x.w.toUpperCase() ? 1 : 0) + (c.few || (c.coded && !/\d/.test(x.w)) || (ofTime(x.w) && !c.days) ? 2 : 0) + (stem(x.w) && stems.get(stem(x.w)) > 1 && !c.stems.has(stem(x.w)) ? 2 : 0); };
  // where most of them are in capitals, "Rafferty (new)" among them is somebody nobody filled in yet, and no heading
  const caps = lone.filter((x) => loud(x.w)).length, odd = (x) => caps > 1 && caps * 2 >= lone.length && !loud(x.w) && !x.named && !/:$/.test(x.w) && !ofTime(x.w);
  const last = rows.findLastIndex((x) => !x.w), unsure = [], runs = [], body = []; let run = null;
  rows.forEach((x, at) => {
    if (!x.w) { run = null; body.push(x); return; }
    const theirs = as[x.r.line]; if (theirs === "entry") { run = null; body.push(x); return; }
    if (theirs === "heading") { if (!run) runs.push(run = []); run.push(x); return; }
    const foot = at > last, no = odd(x), sure = !no && (x.named || signs(x) > 1);
    if (NOTE.test(x.w) || (foot && !no && (about(x.r) || (sure && !flat) || gap(x) || x.w.split(" ").length > 3))) { put(x.r, "note", `${foot ? "stands alone under the list" : "reads like a note"}: ${short(x.w)}`); return; }
    if (foot || flat || !(sure || (said && !no))) { body.push(x); if (!foot && !flat && !no) unsure.push(x); run = null; return; }
    if (!run) runs.push(run = []); run.push(x);
  });

  // ── a heading over a heading: "Plant 2", then "Press 4" ──
  const deep = runs.filter((g) => g.length > 1), nested = deep.length > 0 && !deep.some((g) => kin(g.at(-2).w, g.at(-1).w)) && (deep.length > 1 || runs.some((g) => g.length === 1 && kin(g[0].w, deep[0].at(-1).w) && !kin(g[0].w, deep[0].at(-2).w)));
  // the name above the first headings goes with those that stand above the same headings further down, or are named like it
  const over = [], title = t.above.at(-1), first = title && t.head != null && !t.from && alone(title) && !PAGE.test(alone(title)) && !(title.line < t.head - (t.under ? 3 : 2)) && runs.some((g) => g[0].named || kin(g[0].w, alone(title))) ? { line: title.line, words: alone(title), n: 0, above: true } : null;
  if (!runs.length) return done(body.map((x) => x.r), [], counted(unsure, body));
  const names = [...(first ? [first.words] : []), ...runs.flat().map((x) => x.w)].map(fold), totalOf = (r) => filled(r).some((c) => { const s = fold(oneLine(c)), bare = s.replace(/\b(?:sub ?-?|grand )?totals?\b(?: (?:for|of))?:?/g, " ").replace(/\s+/g, " ").trim(); return bare !== s && names.includes(bare); });
  if (first) over.push(first);
  let at = first, upper = null, tab = null; const starts = new Map(runs.map((g) => [g.at(-1), g])), all = [...body, ...runs.map((g) => g.at(-1))].sort((a, b) => a.i - b.i), out = [];
  for (const x of all) {
    if (tabOf(x.r.line) !== tab) { if (tab !== null) at = upper = null; tab = tabOf(x.r.line); }
    const g = starts.get(x);
    if (g) { if (nested && g.length > 1) { upper = { line: g[0].r.line, words: g.slice(0, -1).map((y) => y.w).join(", "), n: 0, upper: true }; over.push(upper); for (const y of g.slice(1, -1)) put(y.r, "over", `stands over the heading under it: ${short(y.w)}`); } else for (const y of g.slice(0, -1)) put(y.r, "over", `is a heading with nothing under it: ${short(y.w)}`); at = { line: x.r.line, words: x.w, n: 0 }; over.push(at); continue; }
    if (as[x.r.line] !== "entry" && totalOf(x.r)) { put(x.r, "total", "is a total"); continue; }
    if (at) at.n += 1; if (upper) upper.n += 1;
    out.push({ line: x.r.line, cells: [...Array.from({ length: width }, (_, i) => x.r.cells[i] ?? ""), at?.words ?? "", ...(nested ? [upper?.words ?? ""] : [])] });
  }
  for (const o of over) if (!o.above) put({ line: o.line }, "over", o.n ? `stands over ${o.n === 1 ? "the line" : `the ${n(o.n)} lines`} under it: ${short(o.words)}` : `is a heading with nothing under it: ${short(o.words)}`);
  if (!out.length) return done(rows.map((x) => x.r));
  return { ...done(out, over.filter((o) => o.n), counted(unsure, body)), heads: [...Array.from({ length: width }, (_, i) => t.heads[i] ?? ""), OVER, ...(nested ? [UPPER] : [])], place: { over: width, ...(nested ? { upper: width + 1 } : {}) } };
}
const SORTS = { setting: ["line of settings", "lines of settings"], units: ["line of units", "lines of units"], none: ["line with nothing in its boxes", "lines with nothing in their boxes"], over: ["heading over lines", "headings over lines"], total: ["total", "totals"], note: ["note", "notes"], page: ["top or foot of a page", "tops and feet of pages"], above: ["line above the headings", "lines above the headings"], other: ["line of another table", "lines of other tables"], odd: ["line that couldn't be placed", "lines that couldn't be placed"] };
export function countOf(place, t = place.table) {
  const raw = t.raw ?? t, by = { setting: 0, units: 0, none: 0, over: 0, total: 0, note: 0, page: 0, above: 0, other: 0, odd: 0 }, seen = new Set(t.way === "boxes" ? [...t.from.values()].map((x) => x.line) : t.way ? [] : t.body.map((r) => r.line)), add = (line, k) => { if (!seen.has(line)) { seen.add(line); if (k) by[k] += 1; } };
  if (t.way === "columns") return { lines: t.body.length, columns: true, filled: t.turned.lines.length, rest: [`the headings in column ${LETTER(Math.min(...[...t.from.values()].map((x) => x.col)) - 1)}`] };
  const boxes = t.boxes?.lines, heads = t.head == null ? [] : [t.head, ...(t.under ? [t.head - 1] : [])]; for (const x of heads) add(x);
  for (const o of t.over ?? []) if (o.above) add(o.line, "over"); for (const r of t.above) add(r.line, "above");
  for (const x of t.left ?? []) { if (x.sort === "heads") heads.push(x.line); add(x.line, x.sort === "heads" ? null : x.sort); }
  for (const x of place.others ?? []) for (const line of [...x.above.map((r) => r.line), ...(x.head == null ? [] : [x.head, ...(x.under ? [x.head - 1] : [])]), ...(x.raw ?? x).body.map((r) => r.line)]) add(line, "other");
  for (const line of [...(t.way && raw === t ? [] : raw.body.map((r) => r.line)), ...(place.lines ?? [])]) add(line, "odd");   // a box is no line of the sheet
  return { lines: t.body.length, ...(boxes ? { boxes } : {}), filled: seen.size, rest: [...(heads.length ? ["the headings"] : []), ...Object.entries(by).filter(([, x]) => x).map(([k, x]) => `${n(x)} ${SORTS[k][x === 1 ? 0 : 1]}`)] };
}
const LETTER = (i) => (i >= 26 ? LETTER(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26)), TOTALED = /^(?:.{1,60}\s)(?:sub-?\s?)?totals?:?$|^(?:sub-?\s?)?totals?\b.{1,60}$|^(?:carried|brought)\s+(?:forward|fwd|over)\b.*$|^[cb]\/f$/i, valueOf = (c) => { const x = /^\(?-?\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\)?$/.exec(c ?? ""); return x ? Number(x[1].replace(/,/g, "")) * (/^[(-]/.test(c) ? -1 : 1) : null; };
/** A line that adds up the ones above it, whatever it is called: it has less in it than they have, one name at most, and says it is a total or is their sum. */
function summing(usual) {
  let since = []; const all = [], adds = (rows, c, v) => { const vs = rows.map((r) => valueOf(r.cells[c])).filter((x) => x != null); return vs.length > 1 && Math.abs(vs.reduce((a, b) => a + b, 0) - v) < 0.005; };
  return { add: (r) => { since.push(r); all.push(r); }, total: (r) => {
    const f = filled(r), names = f.filter((c) => !FIGURE.test(c)), figures = r.cells.flatMap((c, i) => (c && FIGURE.test(c) ? [[i, valueOf(c)]] : [])); if (f.length >= usual || names.length > 1 || !figures.length) return false;
    const is = TOTALED.test(names[0] ?? "") || figures.every(([c, v]) => v != null && (adds(since, c, v) || adds(all, c, v))); if (is) since = []; return is;
  } };
}
/**
 * A total its own lines don't add up to: says, as it is written there; adds, what the lines above it come to. Every way it could be right is let through: the lines
 * since the total before it, since any heading over it, all of them, with or without the lines read as something else; and a count or an average of them.
 */
export function sumsOff(t) {
  if (t.way || t.reads === "columns" || !t.left?.some((x) => x.sort === "total")) return [];
  const sort = new Map(t.left.map((x) => [x.line, x.sort])), entry = new Set(t.body.map((r) => r.line)), tabOf = (l) => t.from?.get(l)?.tab ?? null, out = [], near = (a, b) => Math.abs(a - b) < 0.006, sum = (vs) => vs.reduce((a, b) => a + b, 0), raw = (t.raw ?? t).body;
  raw.forEach((r, at) => {
    const names = filled(r).map(oneLine).filter((c) => !FIGURE.test(c)); if (sort.get(r.line) !== "total" || names.length !== 1 || !/\b(?:sub-?)?totals?\b/i.test(names[0]) || /\b(?:av|avg|average|mean|count|carried|brought|balance|no\.?|number)\b/i.test(names[0])) return;
    const above = raw.slice(0, at).filter((x) => tabOf(x.line) === tabOf(r.line)), totals = above.flatMap((x, i) => (sort.get(x.line) === "total" ? [i + 1] : [])), starts = [0, ...totals, ...above.flatMap((x, i) => (sort.get(x.line) === "over" ? [i + 1] : []))];
    r.cells.forEach((c, i) => {
      const says = valueOf(c), of = (from, all) => above.slice(from).filter((x) => entry.has(x.line) || (all && sort.get(x.line) !== "total")).map((x) => valueOf(x.cells[i])).filter((v) => v != null), mine = above.filter((x) => entry.has(x.line) && x.cells[i]);
      if (says == null || of(0).length < 2 || mine.some((x) => valueOf(x.cells[i]) == null)) return;   // a box that can't be read may be the difference
      if ([sum(above.slice(0).filter((_, k) => totals.includes(k + 1)).map((x) => valueOf(x.cells[i]) ?? 0)), ...starts.flatMap((s) => [false, true].flatMap((all) => { const vs = of(s, all); return vs.length ? [sum(vs), vs.length, sum(vs) / vs.length] : []; }))].some((x) => near(x, says)) || Math.abs(says - sum(of(0)) / of(0).length) < 0.06) return;
      const grand = /\b(?:grand|overall|all)\b/i.test(names[0]) || !totals.length, vs = of(grand ? 0 : totals.at(-1)); if (vs.length < 2) return;
      out.push({ line: t.from?.get(r.line)?.line ?? r.line, tab: tabOf(r.line), column: oneLine(t.heads[i]) || null, says: oneLine(c), adds: (Math.round(sum(vs) * 100) / 100).toLocaleString("en-US") });
    });
  });
  return out;
}
/** How many lines stand under each of the unsure ones, up to the next. */
function counted(unsure, body) { return unsure.map((x, k) => { const to = unsure[k + 1]?.i ?? Infinity; return { line: x.r.line, words: x.w, n: body.filter((y) => y.i > x.i && y.i < to).length }; }).filter((x) => x.n); }
