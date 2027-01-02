/**
 * The spreadsheet an owner already keeps, as the first things in a piece of software (docs/build/BUILDER.md, section 9). It comes as text, a sheet
 * at a time, whatever file it was (lib/formats.js opens it in the browser). It is read once to show line by line what would be kept, and again when
 * they say yes; what is kept goes through the bridge's own save (lib/built/bridge.js), so no rule of hub.save is passed by.
 *
 *   tablesOf, placesOf          the separate tables of a sheet and of a workbook (lib/built/sheet_tables.js): one is read, the others are named
 *   lookAt({ ... })             what bringing one in would do, for the owner to read: nothing is kept
 *   keepFrom(look, world)       what they said yes to, saved on the bridge's copy: { said, added, changed }
 *   oddOf(handed)               [{ sheet, id, tab, line, heading, words, why }]: every box of those sheets that says something the rest of its column doesn't
 *                               (lib/built/sheet_odd.js), for their Claude to settle one by one in answers.json
 *   shapeText(handed, map)      what the owner's Claude is told of a sheet: headings, what each column holds, how many lines. Never a line of it
 *
 * Nothing is guessed. What can't be read is left empty and said, a total or a second page's headings are left out and said, a name that isn't on the
 * map is kept as written and said. Each line is matched to what is already here by the property that names it, or, where the sheet has no such
 * column, by all its words and days together; so a sheet sent again changes and adds, and never doubles. A number that may be one from before, written
 * another way (lib/built/sheet_keys.js), is asked about, and so is one far above the rest before the numbering follows it. A thing somebody changed here since the
 * sheet last came keeps their change. Where the sheet says something new there as well, that one waits for their own tick: change[].waits, and on, which says
 * whether the one press changes it.
 * Pure: no clock, no storage, no network.
 */
import { needsOf } from "../access.js";
import { article, dayFirst, dayIn, fold } from "../ontology.js";
import { kindOfValues } from "../own_kind.js";
import { ABOUT, NOTHING, TOTAL, readCell, readSheet, sealOf, wordsOf } from "../own_sheet.js";
import { isTime, timeOf } from "./time.js";
import { CLEAR, OFFER, likeness, nearest, readName } from "../same_item.js";
import { meansName, mid, plainName } from "./words.js";
import { alike, farOff, spoiled } from "./sheet_keys.js";
import { likeLines } from "../line_pairs.js";
import { ACROSS, CELL, LETTER, gridOf, looksTurned, marksFor, ownName, turnedOf } from "./sheet_ways.js";
import { oddIn } from "./sheet_odd.js";
import { NOTE, OVER, UPPER, countOf, loud, sortLines, sumsOff } from "./sheet_lines.js";
import { SIZES, endOf, dayAfter, halfDay, letterOf, pairsIn, placeSaid, settingsIn, unitOf } from "./sheet_parts.js";
import { BREAK, besides, filled, linesIn, nameOf, namedOver, oneLine, placesOf, spanOf, tablesOf } from "./sheet_tables.js";
export { countOf, placesOf, tablesOf };
import { dayAndTime, dayWords, isStamp, stampOf } from "../day_time.js";
import { headsMoney, holdsFigures, plainlyCounts, saysMoney } from "./figures.js";
import { headMark, inWords, isMoney, mayDo, shapeOf } from "./manifest.js";

/** lines: the most one sheet brings in; the rest in characters. */
export const MOST = { lines: 5000, chars: 8_000_000, handed: 5, handed_chars: 3_000_000 };
const n = (x) => x.toLocaleString("en-US"), count = (x, one, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`, cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`), own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k);
const same = (a, b) => a === b || (typeof a === "string" && typeof b === "string" && fold(a) === fold(b));

// ── one table read for one kind ──
const quoted = (c) => `"${String(c ?? "").replace(/[\n\u2028]+/g, BREAK).replace(/[^\S\u2028]+/g, " ").replace(/"/g, '""')}"`;
/** The table alone as text, each line where it stood, so what is said of line 14 is line 14 of the owner's sheet. mark: a last column that names each line. */
function textOf(t, width, mark) {
  const rows = [], push = t.bare ? 1 : 0, wide = (cells, end) => [...Array.from({ length: width }, (_, i) => cells[i] ?? ""), ...(mark ? [end] : [])].map(quoted).join(",");
  rows[(t.head ?? 0) + push - 1] = wide(t.bare ? Array.from({ length: width }, (_, i) => `Column ${i + 1}`) : t.heads, mark);
  for (const r of t.body) rows[r.line + push - 1] = wide(r.cells, `${mark} ${r.line}`);
  return Array.from(rows, (x) => x ?? "").join("\n");
}
const MARK = "\u2063";   // a heading no sheet has, and no word: said as "line", a piece that keeps its own lines took it for one of theirs

/** What names things of another kind on the map, as this person may see it: the item's own name for a code, the one name of a customer whose other spelling the map joined to it, and what is nearly it. */
function namesIn({ map, shape, seat, entries }) {
  const near = new Map(), titles = new Map(), hid = (to) => needsOf(to, null, shape).some((x) => !seat[x]);
  const titlesOf = (to) => { if (!titles.has(to)) titles.set(to, new Map(hid(to) ? [] : shape.kinds[to].built ? entries.filter((e) => e.kind === to).map((e) => [fold(e.name), e.name]) : map.things(to).map((x) => [fold(x._title), x._title]))); return titles.get(to); };
  return {
    find(to, v) { const hit = titlesOf(to).get(fold(v)); if (hit || hid(to) || shape.kinds[to].built) return hit ?? null; const key = to === "item" ? map.itemByName(v) : map.same(to, v); return (key && map.get(to, key)?._title) ?? null; },
    /** The one name on the map this is nearly: told to the owner, and used only where they say so. */
    nearly(to, v) { if (!near.has(to)) near.set(to, nearest([...titlesOf(to).values()].map(readName))); const r = near.get(to)(readName(v)); return r.best && r.score >= OFFER && r.score - r.next >= CLEAR ? r.best.name : null; },
  };
}

const CLOCK = /[\sT,]*\b\d{1,2}(?::\d\d){1,2}(?:\s*[ap]\.?m\.?)?$|[\s,]+\d{1,2}\s*[ap]\.?m\.?$/i, DAY = { kinds: { x: { name: "x", fields: { v: { type: "date", unit: null, means: "" } } } }, links: {} };
/** A day and a clock time in one box. One without the other says so: which day, or what time, is not for us to guess. */
function timeIn(v, zone, way) {
  if (isTime(v)) return { v };
  const clock = CLOCK.exec(v)?.[0] ?? null, date = clock ? v.slice(0, -clock.length).trim() : v.trim(), d = date ? readCell(date, "x", "v", DAY, way).v ?? null : null;
  if (!d) return { say: clock && !date ? "has no day with it" : "is not a time I can read" };
  if (!clock) return { say: "is a day with no time" };
  const at = timeOf(clock.replace(/^[\sT,]+/, "").replace(/^(\d{1,2}:\d\d):\d\d/, "$1"), { zone, day: d });
  return typeof at === "string" ? { v: at } : { say: at?.say ? "is a time the clocks skipped that day" : "is not a time I can read" };
}

/** Headings that say one thing: "Qty" is Quantity, "Cust. name" is Customer, and "Order #" is Order where it names each one. */
const SHORT = { qty: "quantity", qnty: "quantity", quant: "quantity", cust: "customer", amt: "amount", desc: "description", descr: "description", addr: "address", tel: "phone", telephone: "phone", dept: "department", inv: "invoice", pc: "piece", pcs: "piece", wt: "weight", ord: "order", loc: "location", emp: "employee", deliv: "delivery", mach: "machine", no: "number" };
const plainly = (h, names) => { const all = [...new Set(wordsOf(h).map((w) => SHORT[w] ?? w))], out = all.filter((w) => w !== "name" && !(names && ["number", "id", "code"].includes(w))); return (out.length ? out : all).sort().join(" "); };
const ERROR = /^#(n\/a|[a-z/0]+[!?])$/i, DITTO = /^(?:(?:["\u201c\u201d\u2033\u3003]\s*)+|''|\u2019\u2019|[-\u2013]\s*["\u201d]\s*[-\u2013]|ditto|do\.|(?:same )?as above)$/i;
const THOUSAND = /^\d{1,3}\.\d{3}$/, WHOLE = /^\d{1,3}(?:,\d{3})+$|^\d+$/;
const COMMAED = /^\D*\d{1,3}(?:\.\d{3})*,\d{1,2}\D*$/, DOTTED = /^\D*\d{1,3}(?:\.\d{3})+\D*$/;

const SMALL_WORDS = new Set(["the", "its", "our", "and", "for", "was", "are", "how", "many", "what", "which", "who", "when", "with", "from", "each", "one"]);
/** What each column fills, before a line is read: by the headings the piece was written to, by what they say, and by the same thing in other words. */
function columnsOf(t, width, kind, find, numbers, only = false) {
  const names = Array.from({ length: width }, (_, i) => [t.heads[i] ?? "", t.under?.[i] || t.aka?.[i] || ""]), unsure = new Map();
  /** The one column headed so: as written, by the second of two rows of headings, then in other words. Two: neither, and it is said. */
  const at = (h, p, taken = new Set()) => { const is = plainly(h, p === kind.key); for (const fits of [(x) => fold(x[0]) === fold(h), (x) => fold(x[1]) === fold(h), (x) => plainly(x[0], p === kind.key) === is, (x) => plainly(x[1], p === kind.key) === is]) { const hits = names.flatMap((x, i) => (!taken.has(i) && (x[0] || x[1]) && fits(x) ? [i] : [])); if (hits.length === 1) return hits[0]; if (hits.length > 1) { unsure.set(p, hits); return null; } } return null; };
  /** Named by where it stands ("column 7"), as one with no heading has to be. */
  const byPlace = (h) => { const i = placeSaid(h); return i != null && i < width ? i : null; };
  const cols = {}, off = Object.entries(kind.properties).filter(([p, f]) => f.numbered && !numbers).map(([p]) => p), picks = () => ({ ...Object.fromEntries(off.map((p) => [p, ""])), ...Object.fromEntries(Object.entries(cols).map(([p, i]) => [p, String(i)])) });
  for (const [p, h] of Object.entries(kind.sheet ?? {})) { const i = off.includes(p) ? null : at(ownName(h), p) ?? (unsure.has(p) ? null : byPlace(h)); if (i != null) cols[p] = i; }
  if (t.bare || only) return { cols, unsure };   // only: by the headings the piece names, and nothing else
  Object.assign(cols, Object.fromEntries(Object.entries(find(picks())).filter(([, i]) => i < width)));
  for (const p of Object.keys(kind.properties)) if (cols[p] == null && !off.includes(p)) { const i = at(inWords(p), p, new Set(Object.values(cols))); if (i != null) cols[p] = i; }
  // and by what it means, in the piece's own words: "Last day" fills "its last day", whatever heading the piece was written to
  for (const p of Object.keys(kind.properties)) if (cols[p] == null && !unsure.has(p) && !off.includes(p)) { const h = meansName(kind, p), i = h ? at(h, p, new Set(Object.values(cols))) : null; if (i != null) cols[p] = i; }
  for (const p of unsure.keys()) if (cols[p] != null) unsure.delete(p);
  if (t.way === "boxes") for (const i of [t.heads.length - 1, t.heads.length - 2]) if (!Object.values(cols).includes(i)) {
    // what a grid holds in its boxes and says at its top has no heading of its own: it fills the one property of its sort that nothing else does
    const vs = t.body.map((r) => r.cells[i]).filter(Boolean), most = (is) => vs.filter(is).length * 2 > vs.length, sort = most((v) => /^\(?-?\$/.test(v)) ? "money" : most((v) => /^[\d.,]+$/.test(v)) ? "number" : "text", open = Object.entries(kind.properties).filter(([p, f]) => cols[p] == null && !f.numbered && !unsure.has(p) && p !== kind.key);
    const fit = open.filter(([, f]) => (sort === "text" ? f.type === "text" : f.type === "number" && (f.unit === "$") === (sort === "money"))); if (fit.length === 1) cols[fit[0][0]] = i;
  }
  return { cols, unsure };
}

/** opt: { numbers: the owner's own numbers may fill a numbered property; each: one box over several lines is on each of them; marks: placesOf(..).marks } */
function readTable(t, kind, shape, names, picks, zone, { numbers = false, each = false, marks = {}, L = (x) => `line ${n(x)}`, month = "first", year = true, letters = {}, units = false, hand = {}, tab = null } = {}) {
  let width = Math.max(t.heads.length, ...t.body.map((r) => r.cells.length)); const left = t.above.map((r) => ({ line: r.line, say: `is above the headings: ${filled(r).map(oneLine).join(", ").slice(0, 200)}` }));
  let body = t.body; left.push(...(t.left ?? []));
  const heads = Array.from({ length: width }, (_, i) => t.heads[i] ?? ""), F = kind.properties, given = Object.keys(F).filter((p) => F[p].numbered);
  const def = { own: true, name: kind.name, plural: kind.plural, keyProp: kind.key, fields: Object.fromEntries(Object.entries(F).map(([p, f]) => [p, f.type === "time" ? { ...f, type: "text" } : f])), required: [], longest: 4000, choices: Object.fromEntries(Object.entries(F).filter(([, f]) => f.choices).map(([p, f]) => [p, f.choices])), called: {} }, links = kind.links ?? {};
  // one of its own kind that a line names is looked for as any other thing is, and not as another line of the same name
  const SELF = `${kind.id} `, self = (to) => (to === kind.id ? SELF : to);
  const ont = { kinds: { ...Object.fromEntries(Object.values(links).map((to) => [self(to), { name: shape.kinds[to].name }])), [kind.id]: def }, links: Object.fromEntries(Object.entries(links).map(([p, to]) => [`${kind.id}__${p}`, { to: self(to) }])),
    itemByName: (v) => v, get: (to, v) => (to === kind.id || v == null ? null : ((x) => ({ _title: x, item: x }))(names.find(to === SELF ? kind.id : to, v) ?? v)), things: () => [] };
  /**
   * Read by the reader of values, which gives a column to one property. A column that fills two, and one whose boxes are read another way for a property
   * (swap: property -> line -> what is read there), is put beside the others once more. named: each line's own mark is what names it.
   */
  const ask = (rows, asked, { swap = new Map(), named = false } = {}) => {
    const used = new Set(), more = [], to = { ...asked }; for (const [p, i] of Object.entries(asked)) if (i !== "") { if (used.has(i) || swap.has(p)) { to[p] = String(width + more.length); more.push({ p, i: +i }); } else used.add(i); }
    const wide = width + more.length, t_ = more.length ? { ...t, heads: [...Array.from({ length: width }, (_, i) => t.heads[i] ?? ""), ...more.map((m) => t.heads[m.i] ?? "")], body: rows.map((r) => ({ line: r.line, cells: [...Array.from({ length: width }, (_, i) => r.cells[i] ?? ""), ...more.map((m) => swap.get(m.p)?.get(r.line) ?? r.cells[m.i] ?? "")] })) } : { ...t, body: rows };
    // an entry that is a box or a column of the sheet stands on no line of it, and one they pulled in from over the headings stands on the wrong side of
    // them: the entries are handed on as a short list then, and told by their own numbers again after
    const near = t.way || t_.body.some((r) => r.line <= (t.head ?? 0)) ? new Map(t_.body.map((r, i) => [i + 2, r.line])) : null, told = (xs) => xs?.map((x) => ({ ...x, line: near.get(x.line) ?? x.line, ...(x.say ? { say: x.say.replace(/(after )line ([\d,]+)$/, (w, a, l) => { const at = near.get(Number(l.replace(/,/g, ""))); return at ? `${a}${L(at)}` : w; }) } : {}) }));
    const read_ = readSheet(textOf(near ? { ...t_, head: 1, above: [], body: t_.body.map((r, i) => ({ line: i + 2, cells: r.cells })) } : t_, wide, MARK), kind.id, ont, { picks: named ? { ...to, [kind.key]: String(wide) } : to, head: near ? 1 : (t.head ?? 0) + (t.bare ? 1 : 0) }), got = near && read_.cols ? { ...read_, add: told(read_.add), maybe: told(read_.maybe), blank: told(read_.blank), left: told(read_.left) } : read_;
    return got.cols ? { ...got, cols: Object.fromEntries(Object.entries(got.cols).map(([p, i]) => [p, i >= width && i < wide ? more[i - width].i : i])) } : got;
  };
  const place = (v) => (/^\d{1,4}$/.test(String(v ?? "")) && +v < width ? +v : null), found = picks ? { cols: Object.fromEntries(Object.keys(F).filter((p) => (numbers || !F[p].numbered) && place(picks[p]) != null).map((p) => [p, place(picks[p])])), unsure: new Map() } : columnsOf(t, width, kind, (asked) => (body.length ? ask(body.slice(0, 1), asked).cols ?? {} : {}), numbers), { cols } = found, wide = width;
  // what the owner typed for a line of theirs is all there is of it: its own boxes may stand under other headings. A property no column fills gets one, for those lines alone
  if (Object.keys(hand).length) {
    for (const row of Object.values(hand)) for (const p of Object.keys(row)) if (own(F, p) && cols[p] == null && (numbers || !F[p].numbered)) { cols[p] = width; width += 1; heads.push(""); }
    body = body.map((r) => (hand[r.line] ? { line: r.line, cells: Array.from({ length: width }, (_, i) => { const p = Object.keys(hand[r.line]).find((q) => cols[q] === i); return p ? hand[r.line][p] : ""; }) } : r));
  }
  def.called = Object.fromEntries(Object.keys(F).map((p) => [p, heads[cols[p]] || plainName(kind, p)]));

  // ── what a box shows that isn't a value: each is left empty and said, by line ──
  const wrong = new Map(), at = (line, c) => `${line}:${c}`, by = new Map(body.map((r) => [r.line, r]));
  for (const [line, c] of marks.unworked ?? []) if (by.has(line) && !hand[line]) wrong.set(at(line, c), { given: "a formula", say: "was never worked out. Open the sheet, save it and choose it again" });
  for (const [line, c] of marks.struck_cells ?? []) if (by.get(line)?.cells[c] && !hand[line]) wrong.set(at(line, c), { given: by.get(line).cells[c], say: "is struck through in your spreadsheet" });
  let boxed = 0;
  for (const b of marks.boxes ?? []) { const rows = body.filter((r) => r.line >= b.line && r.line <= b.to && !hand[r.line]), v = by.get(b.line)?.cells[b.col]; if (rows.length < 2 || !v || !Object.values(cols).includes(b.col)) continue; boxed += 1; for (const r of rows) if (each) r.fill = { ...r.fill, [b.col]: v }; else wrong.set(at(r.line, b.col), { given: v, say: `is one box over ${L(b.line).replace(/^line /, "lines ")} to ${L(b.to).replace(/^line /, "")}, so there is no telling whose it is` }); }
  const commas = body.some((r) => Object.entries(cols).some(([p, i]) => F[p].type === "number" && COMMAED.test(r.cells[i] ?? ""))), dittos = []; let over = [];
  body = body.map((r) => {
    const cells = Array.from({ length: width }, (_, i) => { let c = r.fill?.[i] ?? r.cells[i] ?? ""; if (DITTO.test(c)) { const up = wrong.get(at(over.line, i)), v = over.cells?.[i]; if (up) wrong.set(at(r.line, i), { ...up, given: c }); else if (v) { if (Object.values(cols).includes(i)) dittos.push(r.line); return v; } else wrong.set(at(r.line, i), { given: c, say: "is a ditto mark with nothing above it" }); }
      if (ERROR.test(c) && !wrong.has(at(r.line, i))) wrong.set(at(r.line, i), { given: c, say: "is an error in your spreadsheet, so there is nothing to read" });
      return c; });
    over = { line: r.line, cells }; return { line: r.line, cells };
  });
  if (commas) for (const [p, i] of Object.entries(cols)) if (F[p].type === "number") for (const r of body) if (DOTTED.test(r.cells[i])) wrong.set(`${at(r.line, i)}:${p}`, { keep: true, given: r.cells[i], say: `could be ${Number(r.cells[i].replace(/[^\d.]/g, "").replace(/\.(?=.*\.)/g, ""))} or ${n(Number(r.cells[i].replace(/\D/g, "")))}, since this sheet writes its decimals with a comma` });
  // 1.200 among whole numbers: another country's one thousand two hundred, or a little over one
  if (!commas) for (const [p, i] of Object.entries(cols)) if (F[p].type === "number" && F[p].unit !== "$") { const vs = body.map((r) => r.cells[i]).filter(Boolean); if (vs.filter((v) => WHOLE.test(v)).length > 1 && !vs.some((v) => /^\d*\.\d+$/.test(v) && !THOUSAND.test(v))) for (const r of body) if (THOUSAND.test(r.cells[i])) wrong.set(`${at(r.line, i)}:${p}`, { keep: true, given: r.cells[i], say: `could be ${Number(r.cells[i])} or ${n(Number(r.cells[i].replace(".", "")))}, since the other lines are whole numbers` }); }
  const swap = new Map(), read_ = (p, line, v) => (swap.get(p) ?? swap.set(p, new Map()).get(p)).set(line, v), half = [], sizes = new Map();
  // ── what is only half said: a month, a day with no year, a letter for a size ──
  const days = Object.entries(cols).filter(([p]) => F[p].type === "date"), worded = (v) => (v && !dayIn(v, null) ? dayAfter(v) : null), bare_ = (v) => worded(v)?.rest ?? v ?? "", dated = (cells) => [...new Set(cells.map((c) => dayIn(bare_(c), null)?.slice(0, 4)).filter(Boolean))].sort();
  const dated_ = [];   // for each column of days: the lines that say their year, where another of them doesn't
  for (const [p, i] of days) {
    const way = dayFirst(body.map((r) => bare_(r.cells[i]))), mine = dated(body.map((r) => r.cells[i])), years = mine.length ? mine : dated(body.flatMap((r) => r.cells));
    for (const r of body) { const v = r.cells[i], word_ = v && !wrong.has(at(r.line, i)) ? worded(v) : null, day_ = word_ && !(way === "both" && /^\d+[/.-]\d+[/.-]/.test(word_.rest)) ? dayIn(word_.rest, way === "both" ? null : way) : null; if (day_) { read_(p, r.line, day_); half.push({ line: r.line, p, given: v, v: day_, how: "word" }); continue; } const h = v && !wrong.has(at(r.line, i)) && !NOTHING.test(v) && !dayIn(v, way === "both" ? null : way) ? halfDay(bare_(v), { way, years }) : null; if (!h) continue; const took = h.month ? (month === "none" ? null : endOf(h.month, month)) : year ? h.day : null;
      if (took) { read_(p, r.line, took); half.push({ line: r.line, p, given: v, v: took, how: h.month ? "month" : "year", ...(word_ ? { word: true } : {}) }); } else { wrong.set(`${at(r.line, i)}:${p}`, { keep: true, given: v, say: h.say ?? (h.month ? "is a month with no day" : "has no year") }); if (h.month || h.day) half.push({ line: r.line, p, given: v, v: null, how: h.month ? "month" : "year", would: h.day ?? null }); } }
    if (half.some((x) => x.p === p && x.how === "year")) dated_.push({ p, whole: body.filter((r) => dayIn(bare_(r.cells[i]), null)).map((r) => r.line) });
  }
  for (const [p, i] of Object.entries(cols)) if (F[p].type === "number") for (const r of body) { const v = r.cells[i], l = v && !wrong.has(at(r.line, i)) ? letterOf(v) : null; if (!l || !readCell(v, kind.id, p, ont, null).say) continue; (sizes.get(l.letter) ?? sizes.set(l.letter, []).get(l.letter)).push({ line: r.line, given: oneLine(v) }); const by_ = SIZES[l.letter].includes(letters[l.letter]) ? letters[l.letter] : null; if (by_) { const took = Math.round(l.n * by_ * 1e6) / 1e6; read_(p, r.line, String(took)); half.push({ line: r.line, p, given: v, v: took, how: "letter" }); } else wrong.set(`${at(r.line, i)}:${p}`, { keep: true, given: v, say: `has a letter for its size, and ${l.letter} is read only once you say what it stands for` }); }
  // "2 cans" in a column of pieces: the number is read only on their word, and the words stay beside it
  const cans = []; for (const [p, i] of Object.entries(cols)) if (F[p].type === "number" && !F[p].numbered && F[p].unit !== "$") for (const r of body) { const v = r.cells[i], u = v && !wrong.has(at(r.line, i)) && !letterOf(v) ? unitOf(v) : null; if (!u || !readCell(v, kind.id, p, ont, null).say) continue; cans.push({ line: r.line, given: oneLine(v), n: u.n }); if (units) { read_(p, r.line, String(u.n)); half.push({ line: r.line, p, given: v, v: u.n, how: "unit" }); } }
  const boxes = (r) => r.cells.map((c, i) => (wrong.has(at(r.line, i)) ? "" : c)), clean = wrong.size ? body.map((r) => ({ line: r.line, cells: boxes(r) })) : body, blanked = new Map(body.map((r) => [r.line, new Set()])), cant = [];
  for (const [p, i] of Object.entries(cols)) for (const r of body) { const w = wrong.get(at(r.line, i)) ?? wrong.get(`${at(r.line, i)}:${p}`); if (w) { cant.push({ line: r.line, p, given: oneLine(w.given).slice(0, 60), say: w.say, lost: !w.keep }); blanked.get(r.line).add(p); if (!wrong.has(at(r.line, i))) read_(p, r.line, ""); } }

  // the numbers Hubricon gives are read here, as they stand, and never by the reader of values
  const own_ = given.filter((p) => cols[p] != null), keyed = cols[kind.key] != null, byLine = !keyed || F[kind.key].numbered;
  const asked = Object.fromEntries(Object.keys(F).map((p) => [p, own_.includes(p) || cols[p] == null ? "" : String(cols[p])]));
  const got = body.length ? ask(clean, asked, { swap, named: byLine }) : { add: [], maybe: [], blank: [], left: [], notes: [] };
  const off = t.bare ? 1 : 0, back = (xs) => xs.map((x) => ({ ...x, line: x.line - off })), first = new Map(body.map((r) => [r.line, filled(r)[0] ?? ""])), lineOf = new Map(clean.map((r) => [r.line, r]));
  let rows = [...back(got.add ?? []), ...back(got.maybe ?? [])].sort((a, b) => a.line - b.line);
  if (byLine) for (const r of rows) delete r.row[kind.key];
  // a number that stands on a line above as well is still a line of theirs: it stays, its number is left for Hubricon to give, and both are said
  const twice = []; for (const p of own_) { const had = new Map(); for (const r of rows) { const v = oneLine(lineOf.get(r.line).cells[cols[p]]); if (!v || NOTHING.test(v)) continue; if (had.has(fold(v))) { twice.push({ line: r.line, p, given: v, after: had.get(fold(v)) }); continue; } had.set(fold(v), r.line); r.row = { [p]: v, ...r.row }; } }
  const times = Object.keys(cols).filter((p) => F[p]?.type === "time");
  for (const p of times) { const way = dayFirst(rows.map((r) => String(r.row[p] ?? "").replace(CLOCK, "").trim())); for (const r of rows) if (r.row[p] != null) { const v = timeIn(String(r.row[p]), zone, way); if (v.v) r.row[p] = v.v; else { cant.push({ line: r.line, p, given: oneLine(r.row[p]).slice(0, 60), say: v.say }); delete r.row[p]; } } }
  const blank = [...back(got.blank ?? []), ...cant].sort((a, b) => a.line - b.line); for (const b of blank) blanked.get(b.line)?.add(b.p);
  // what they wrote is kept beside a box that couldn't be read, or was read as more than it says
  const wrote = new Map(), says = (line, p) => { const v = String(by.get(line)?.fill?.[cols[p]] ?? by.get(line)?.cells[cols[p]] ?? "").replace(/[\n\u2028]+/g, "\n").trim(); if (v) (wrote.get(line) ?? wrote.set(line, {}).get(line))[p] = v.slice(0, 4000); };
  for (const b of blank) if (!b.lost) says(b.line, b.p); for (const x of twice) says(x.line, x.p); for (const x of half) if (x.v != null) says(x.line, x.p);
  // a day that had a time with it, in a property that holds a day: the time is not dropped. One off a workbook is written as a person writes it
  const clocked = (r, p) => stampOf(r.row[p], by.get(r.line)?.cells[cols[p]]), dayed = Object.keys(cols).filter((p) => F[p].type === "date");
  for (const r of rows) for (const p of dayed) if (r.row[p] != null && !wrote.get(r.line)?.[p] && clocked(r, p)) { says(r.line, p); const w = wrote.get(r.line); if (w && isStamp(w[p].replace(/^(\S{10})T/, "$1 "))) w[p] = dayAndTime(clocked(r, p)); }
  // "n/a" is not the same as nobody having filled it in: the box is empty, and the word stands beside it
  for (const [p, i] of Object.entries(cols)) if (!F[p].numbered && p !== kind.key) for (const r of rows) if (r.row[p] == null && NOTHING.test(by.get(r.line)?.cells[i] ?? "") && !ERROR.test(by.get(r.line).cells[i])) says(r.line, p);
  for (const r of rows) if (wrote.has(r.line)) r.wrote = wrote.get(r.line);
  for (const r of rows) r.empty = Object.keys(cols).filter((p) => r.row[p] == null && !blanked.get(r.line)?.has(p));
  // Money in a property nobody said is money (./figures.js). Where the heading says so, over it, under it, beside it on a sheet that runs across, or as the
  // name of a whole price list, all of it is. Otherwise only the boxes whose own words say it, or that the spreadsheet shows as money. vals: what those hold
  const shown = new Set((marks.money_cells ?? []).map(([line, c]) => at(line, c))), took = new Map(rows.map((r) => [r.line, r])), cash = Object.entries(cols).filter(([p]) => !isMoney(F[p])).flatMap(([p, i]) => {
    const all = [...by.values()].map((r) => ({ line: r.line, v: oneLine(r.fill?.[i] ?? r.cells[i] ?? ""), r: took.get(r.line) })).filter((x) => x.r && x.v && !NOTHING.test(x.v)), vs = all.map((x) => x.v), named_ = [inWords(p), kind.sheet?.[p] ?? ""], own_ = [heads[i], t.aka?.[i], t.units?.cells[i]].filter((h) => h && !across_(h));
    // a number they said is none of money stays that under its own heading
    const read = (sure) => ((!t.heads[i] || ownName(t.heads[i]) === CELL) && [t.title, tab].some((h) => headsMoney(h, vs, { over: true, sure }))) || (F[p].plain ? own_.filter((h) => !named_.some((x) => fold(x) === fold(h))) : [...own_, named_[0]]).some((h) => headsMoney(h, vs, { sure })), says = read(false), whole = says && read(true);
    const eg_ = (xs) => xs.map(({ line, v }) => ({ line, v: v.slice(0, 60), ...(saysMoney(v) ? {} : { shown: true }) })); if (whole && F[p].cash === undefined) return [{ p, words: false, col: true, at: eg_(all.filter((x) => /\d/.test(x.v))) }];
    const hits = all.filter((x) => /\d/.test(x.v) && (says || saysMoney(x.v) || shown.has(at(x.line, i)))), of = (words) => hits.filter((x) => (words ? x.r.row[p] == null && x.r.wrote?.[p] : x.r.row[p] != null));
    const out = [false, true].map((words) => ({ p, words, at: eg_(of(words)), vals: new Set(of(words).map((x) => String(words ? x.r.wrote[p] : x.r.row[p]).trim())) })).filter((x) => x.at.length);
    // Any other column of figures: plainly a count, a size, a day or the number of something, or else the owner is asked, and it is hidden until they answer
    const f = F[p], figs = all.filter((x) => /\d/.test(x.v) && x.r.row[p] != null); if (says || p === kind.key || f.numbered || kind.links?.[p] || !["number", "text"].includes(f.type) || !figs.length || !holdsFigures(vs)) return out;
    const own_h = own_[0] && ownName(own_[0]) !== CELL ? own_[0] : "", same = (h) => named_.some((x) => x && !across_(x) && plainly(x) === plainly(h)), tops = [t.title, tab].filter(Boolean), counts = f.type === "number" && Boolean(f.unit), ours = own_h ? same(own_h) : ownName(kind.sheet?.[p] ?? "") === CELL;
    const plain = own_h ? (f.plain && same(own_h)) || own_.some((h) => plainlyCounts(h, { counts: counts && same(h), of: tops })) : ((ours && counts) || tops.some((x) => plainlyCounts(x))) && tops.every((x) => plainlyCounts(x, { counts: true }));
    if (plain && out.length) return out; const rest = { p, words: false, ...(plain ? { count: true } : { maybe: true }), head: headMark(own_h || tops[0]), at: figs.map(({ line, v }) => ({ line, v: v.slice(0, 60) })), vals: new Set(figs.map((x) => String(x.r.row[p]).trim())) };
    return [rest, ...out.filter((x) => x.words)];
  });
  const eg = (i) => body.map((r) => r.cells[i]).find((c) => c && !NOTHING.test(c)) ?? "", stood = new Set(rows.map((r) => r.line));
  // "-" and "n/a" where a figure or a day goes: nothing is kept for them, and how many there are is said
  const dashes = Object.entries(cols).filter(([p]) => p !== kind.key && !F[p].numbered).map(([p, i]) => ({ p, at: body.filter((x) => NOTHING.test(x.cells[i] ?? "") && !blanked.get(x.line)?.has(p) && rows.some((r) => r.line === x.line && r.row[p] == null) && !ERROR.test(x.cells[i])).map((x) => ({ line: x.line, given: x.cells[i] })) })).filter((x) => x.at.length);
  return { cols, cash, dashes, half, twice, dated: dated_, sizes, units: cans, called: def.called, unsure: found.unsure, keyed, rows, first, blank, dittos: [...new Set(dittos)], boxed, left: [...left, ...back(got.left ?? [])].sort((a, b) => a.line - b.line), notes: got.notes ?? [], over: got.over ?? 0, maybe: new Set(back(got.maybe ?? []).map((r) => r.line).filter((l) => stood.has(l))), headings: heads.map((h, i) => (i >= wide ? { name: "What you typed", eg: "", bare: false, typed: true } : { name: h || `Column ${i + 1}, no heading`, ...(t.aka?.[i] ? { aka: t.aka[i] } : {}), eg: oneLine(eg(i)).slice(0, 40), bare: !h })), lines: body.length };
}

/** What each thing said when a sheet last filled it, by its key, from what was kept then and not taken back since. */
export function saidBefore(saves, kind, draft = false) {
  const out = new Map();
  for (const s of [...sheetSaves(saves, { tried: draft })].reverse()) if (s.sheet.kind === kind) for (const [key, row] of Object.entries(s.sheet.said)) if (!s.only || s.only.has(`${kind}/${key}`)) out.set(key, { ...out.get(key), ...row });
  return out;
}
/**
 * The sheets that still stand, newest first. saves: newest first. One brought into a draft stands while the draft does; turned on, only what of it was
 * kept then counts (`only`), and cleared, none of it. tried: with those of the draft; alone: only those.
 */
export function sheetSaves(saves, { tried = false, alone = false } = {}) {
  const gone = new Set(saves.filter((s) => ["undo", "sheet_out"].includes(s.what)).map((s) => s.of)), real = []; let trying = [];
  for (const s of [...saves].reverse()) {
    if (s.what === "sheet") (s.tried ? trying : real).push(s);
    if (s.what === "clear") trying = s.sheet?.cleared ? trying.filter((t) => !s.sheet.cleared.includes(t.sheet.name)) : [];
    if (s.what === "on") { const kept = new Set(s.changes.map((c) => `${c.kind}/${c.key}`)); for (const t of trying) { const changes = t.changes.filter((c) => kept.has(`${c.kind}/${c.key}`)); if (changes.length) real.push({ ...t, changes, only: kept }); } trying = []; }
  }
  return [...(alone ? [] : real), ...(tried ? trying : [])].filter((s) => !gone.has(s.id)).reverse();
}

/** The kinds of a piece this person may fill from a sheet: what it brought, where hub.save would let them add. */
export const fillable = (manifest, seat) => manifest.adds.filter((k) => !mayDo(manifest, seat, "add", k.id));

/** What the look can be asked for besides which table and which columns, each a tick of theirs and off until then. */
const ASKED = { near: false, bare: false, maybe: false, clear: false, drop: false, hidden: false, struck: false, each: false, far: false, again: false, removed: false, flat: false, heads: false, units: false, change: false, year: true };
/**
 * places: placesOf(sheets). entries: what stands now, of every kind pieces brought. saves: the piece's saves, newest first; gave: those that may have given a number, with what each said. picks: { property: column }
 * the owner chose, "" for none. name: the sheet's, as it was kept under before. draft: what was brought into it counts too. next(kind, property, numbers):
 * the next number Hubricon would give after those. Their ticks: near: the map's own name for those nearly on it; change, maybe, hidden, struck: keep those;
 * far: a number far above the rest is right; again: it is the list from before under another name;
 * removed: add what somebody removed here again; clear: empty here what was emptied in the sheet, ticked from the start (./sheet_door.js); drop: take out what is no longer in it; each: one box over several lines is said on each.
 * took: "kind/key" -> { by, at } of what a sheet brought and somebody removed here by hand since. today: the day where the business is.
 * fromList: the list of theirs on the map that is being looked at, where it is one. whose: which list of theirs on the map a sheet is ({ list, name, of } -> its id, or null where that can't be told): what another list brought is not missing from this one.
 * pairs: { [line]: a key, or "new" }, all: "same" | "new" for the rest: whether a line is one from before, changed.
 */
export function lookAt({ places, which = null, kind: kid = null, picks = null, pairs = {}, name = null, map, seat, manifest, others = [], entries, saves = [], gave = [], draft = false, zone = "America/Chicago", next = () => null, took = new Map(), today = null, fromList = null, whose = () => null, skip = [], also = [], as: said_ = {}, hand = {}, way: way_ = null, month = "first", letters = {}, ...ticks }) {
  const on = Object.fromEntries(Object.entries(ASKED).map(([k, off]) => [k, ticks[k] ?? off]));
  // money this person isn't shown is no part of the kind from here on: it is never read, held against anything, counted or said
  const shape = shapeOf(map, [...others, manifest]), whole = fillable(manifest, seat), hidden = (k) => Object.keys(k.properties).filter((p) => shape.hides(seat, k.id, p));
  const kinds = whole.map((k) => { const off = new Set(hidden(k)), less = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([p]) => !off.has(p))); return off.size ? { ...k, properties: less(k.properties), sheet: less(k.sheet) } : k; }), names = namesIn({ map, shape, seat, entries });
  if (!kinds.length) return { say: "Nothing in this one is filled from a spreadsheet by your role." };
  if (!places.length) return { say: "There are no lines in that sheet." };
  if (Array.isArray(which)) { const [s, j] = which, i = places.findIndex((x) => x.sheet === s && (x.said ? x.table.area : 0) === j); which = i < 0 ? null : i; }
  const called_ = { ...Object.fromEntries(Object.keys(hand).map((l) => [l, "entry"])), ...said_ };
  const numbers = seat.role === "owner", L = (t) => (line) => { const f = t.from?.get(line); return f ? f.said ?? `${f.tab}, line ${n(f.line)}` : `line ${n(line)}`; };
  // the software says that a name over lines fills something: then what may be one is one, until they say it isn't
  const over = (k) => ticks.heads ?? Object.values(k.sheet ?? {}).some((h) => ownName(h) === OVER);
  const sorted = new Map(), linesAt = (i, k) => { const heads = over(k); if (!(on.bare || on.flat || heads || Object.keys(called_).length)) return places[i].table; const id = `${i} ${heads}`; if (!sorted.has(id)) { const raw = withLines(places[i], called_), t = namedOver(sortLines(on.bare ? noHeads(raw) : raw, { flat: on.flat, heads, as: called_ })); sorted.set(id, heads ? titled(t) : t); } return sorted.get(id); };
  const ways = new Map(), tableAt = (i, k, w = "lines") => { const id = `${i} ${over(k)} ${w}`; if (!ways.has(id)) { const t = linesAt(i, k); ways.set(id, w === "boxes" ? gridOf(t, { asked: true }) : w === "columns" ? turnedOf(t) : t); } return ways.get(id); };
  const half_ = { month: ["first", "last", "none"].includes(month) ? month : "first", year: on.year, letters, units: on.units }, read = (i, k, cols = null, w = "lines") => { const t = tableAt(i, k, w); return readTable(t, k, shape, names, cols, zone, { numbers, each: on.each, marks: marksFor(t, places[i].marks), L: L(t), hand, tab: places[i].tab, ...half_ }); };
  /** How an entry stands on the sheet: as they said, or whichever fits the kind best. A line each, unless a box or a column each fills more of it. */
  const reading = (i, k) => {
    const said = (which === i || !Number.isInteger(which) ? way_ : null) ?? places[i].table.reads ?? null; if (said && tableAt(i, k, said)) { const r = read(i, k, null, said); return { w: said, r, fit: Object.keys(r.cols).length }; }
    const r = read(i, k), fit = Object.keys(r.cols).length, out = { w: "lines", r, fit }; if (on.bare) return out;
    if (gridOf(linesAt(i, k), { asked: Object.values(k.sheet ?? {}).some((h) => [ACROSS, CELL].includes(ownName(h))) })) { const g = read(i, k, null, "boxes"), of = Object.keys(g.cols).length, named = g.cols[k.key], once = named == null || new Set(tableAt(i, k, "boxes").body.map((b) => fold(b.cells[named] ?? ""))).size === g.lines; if (once && of > fit) return { w: "boxes", r: g, fit: of }; }
    const t = tableAt(i, k).raw ?? tableAt(i, k); if (!t.from && t.body.length < 60 && turnedOf(t)) { const c = read(i, k, null, "columns"), of = Object.keys(c.cols).length; if (of > Math.max(2, fit + 1)) return { w: "columns", r: c, fit: of }; }
    return out;
  };
  // the kind and the table that fit each other best: the most columns, then the longest
  let best = null;
  for (const k of kid ? kinds.filter((x) => x.id === kid) : kinds) places.forEach((x, i) => { if (Number.isInteger(which) && which !== i) return; const { w, r, fit } = reading(i, k);
    // the two sides of an empty column are one list where the software names every column on both
    if (x.one && !Number.isInteger(which) && !(k.sheet && r.headings.every((h, c) => h.bare || Object.values(r.cols).includes(c)))) return; if (!best || fit > best.fit || (fit === best.fit && !x.one && r.lines > best.r.lines)) best = { k, i, r, fit, w }; });
  if (!best) return { say: "This one doesn't keep that any more." };
  const { k: kind, i: at, w: reads } = best, place = places[at], table = tableAt(at, kind, reads), marks = marksFor(table, place.marks), r = picks ? read(at, kind, picks, reads) : best.r, links = kind.links ?? {}, F = kind.properties, line = L(table), from = () => table.from, Line = (x) => cap(line(x)), notes = [...place.notes, ...r.notes];
  /** "Lines 3, 4 and 9", or "Jan, line 3 and Feb, line 2" where tabs were read as one. */
  const lineList = (xs, most = 8) => { const all = xs.slice(0, most), more = xs.length > most ? ` and ${n(xs.length - most)} more` : ""; return from(at) ? `${(more || table.way ? all.map(Line).join("; ") : andList(all.map(Line)))}${more}` : `${xs.length === 1 ? "Line" : "Lines"} ${more ? all.map(n).join(", ") : andList(all.map(n))}${more}`; };
  const props = Object.keys(F).filter((p) => r.cols[p] != null), word = (p) => mid(across_(r.called[p] ?? "") ? plainName(kind, p) : r.called[p]), bareWord = (p) => word(p).replace(/^the /i, ""), things = (x) => count(x, kind.name.toLowerCase(), kind.plural.toLowerCase());
  const out = { places: places.map((p) => p.name), which: at, kind: kind.id, kinds: kinds.map((k) => ({ id: k.id, name: k.plural })), one: kind.name.toLowerCase(), a: article(kind.name.toLowerCase()), many: kind.plural.toLowerCase(), headings: r.headings, cols: r.cols, bare: table.bare,
    props: Object.entries(F).filter(([, f]) => !f.numbered || numbers).map(([p, f]) => ({ id: p, name: plainName(kind, p), says: across_(r.called[p] ?? "") ? plainName(kind, p) : r.called[p], word: word(p), type: f.type, unit: f.unit ?? null, key: p === kind.key, ...(f.numbered ? { given: true } : {}) })), lines: r.lines, left: [...r.left], blank: [], add: [], maybe: [], aside: [], far: [], removed: [], skipped: [], over: [], unsure: [], half: [], sizes: [], units: [], ask: [], change: [], clear: [], missing: [], same: 0, stays: [], off: [], cash: [], notes, on, seal: "" };
  // which table of a file this is: what another table of the same file brought in isn't missing from this one
  const markOf = (x) => fold([x.tab ?? "", ...(x.table.raw ?? x.table).heads.filter(Boolean)].join(" | ")).slice(0, 400); out.of = markOf(place); const beside_ = new Set(places.filter((x, i) => i !== at && !x.all && !x.one).map(markOf));
  on.heads = over(kind); out.way = reads; // what is money to somebody it is hidden from could stand in any box with a figure in it, so whoever isn't shown all of it is told only the words of a line
  const shy = seat.role !== "owner" && !(seat.costs && seat.prices), told_of = (r) => ({ ...r, cells: r.cells.map((c) => (shy && /\d/.test(c) ? "" : c)) });
  out.odd = oddIn(table, marks, new Map(props.filter((p) => F[p].choices).map((p) => [r.cols[p], new Set(F[p].choices.map(fold))]))).filter((o) => !hand[o.line] && (!shy || !/\d/.test(o.words))).slice(0, 200);
  out.settings = shy ? [] : settingsAt(place, table); out.tables = places.map((x, i) => tableSaid(x, i, i === at ? table : null, told_of));
  if (from(at)) out.where = Object.fromEntries([...from(at)].map(([x]) => [x, Line(x)]));
  // a table under this one is left out by its lines; one beside it stands on the same lines, so it is named
  if (place.one && !Number.isInteger(which)) notes.push(`An empty column stands in the middle of this list. Both sides of it are read as one, since every column of both fills something here.`);
  const beside = place.others.filter((x) => besides(place.table, x)), one_ = (x) => nameOf(x).replace(/, (?=lines? [\d,]+(?: to [\d,]+)?$)/, ", on ");
  if (beside.length) notes.push(`Beside it on the sheet ${beside.length === 1 ? "is another table" : "are other tables"}: ${beside.map(one_).join("; ")}. Nothing of ${beside.length === 1 ? "it" : "them"} is read here. To read ${beside.length === 1 ? "it" : "one"}, press it above.${place.either ? " If it is all one list, press that one." : ""}`);
  // names over the lines under them: what they say is on no line, so it has to fill something to be kept
  out.over = (table.over ?? []).map((o) => ({ line: o.line, words: o.words, n: o.n })); out.unsure = table.unsure ?? []; out.notes_ = r.left.some((x) => x.sort === "note"); out.month = half_.month; out.count = countOf(place, table); out.sums = place.all ? [] : sumsOff(table);
  const loose_ = Object.entries(table.place ?? {}).filter(([, i]) => !Object.values(r.cols).includes(i)).map(([k]) => (k === "over" ? OVER : UPPER)), over_ = table.over?.filter((o) => (loose_.includes(OVER) && !o.upper) || (loose_.includes(UPPER) && o.upper)) ?? [];
  if (over_.length) notes.push(`${over_.length === 1 ? "One line stands" : `${n(over_.length)} lines stand`} over the lines under ${over_.length === 1 ? "it" : "them"}: ${andList([...new Set(over_.map((o) => `"${o.words.slice(0, 60)}"`))].slice(0, 5))}${new Set(over_.map((o) => o.words)).size > 5 ? " and more" : ""}. What ${over_.length === 1 ? "it says" : "they say"} is kept only if it fills something: under Which column is which, pick ${loose_.map((x) => `"${x}"`).join(" or ")}.`);
  const lone = beside.length || place.one || place.said || table.bare || from(at) ? null : gapped(table.raw ?? table); if (lone != null) notes.push(`${r.headings[lone].name} stands after an empty column, and is read as part of the list.`);
  const tabs = [...new Map(places.filter((x) => !x.all).map((x) => [x.sheet, x.tab]))], mine_ = new Set(from(at) && !table.way ? [...from(at).values()].map((x) => x.tab) : [place.tab]), rest_ = tabs.map(([, x]) => x).filter((x) => !mine_.has(x) && !place.notes.some((y) => y.includes(x)));
  if (rest_.length) notes.push(`${rest_.length === 1 ? `The sheet ${rest_[0]} isn't` : `The sheets ${rest_.length > 8 ? `${rest_.slice(0, 7).join(", ")} and ${n(rest_.length - 7)} more` : andList(rest_)} aren't`} read here.`);
  for (const x of place.loose) if (!table.body.some((b) => b.line === x.line)) out.left.push({ line: x.line, sort: "loose", say: "is in none of the tables", words: filled(told_of(x)).map(oneLine).join(", ").slice(0, 200) });
  for (const x of place.others) if (!beside.includes(x)) out.left.push({ line: Math.min(...linesIn(x)), to: spanOf(x).to, say: `${Math.min(...linesIn(x)) === spanOf(x).to ? "is" : "are"} another table${x.title ? `, ${x.title}` : x.heads.filter(Boolean).length ? `: ${x.heads.filter(Boolean).slice(0, 4).join(", ")}` : ""}` });

  // ── what stands in the sheet and is no value, said once ──
  const whole_ = whole.find((k) => k.id === kind.id), unseen = hidden(whole_), { cols: theirs } = unseen.length ? readTable({ ...table, body: table.body.slice(0, 3) }, whole_, shape, names, null, zone) : { cols: {} };
  for (const p of unseen) if (theirs[p] != null) notes.push(`The column ${r.headings[theirs[p]].name} is left out: your role isn't shown it.`);
  for (const x of marks.hidden_sheets ?? []) notes.push(`The sheet ${x.name} is hidden in your spreadsheet, so its ${count(x.lines, "line")} ${x.lines === 1 ? "isn't" : "aren't"} read. Unhide it there and choose the file again to bring it in.`);
  const under = new Set(table.body.map((b) => b.line)), dim = props.filter((p) => (marks.hidden_cols ?? []).includes(r.cols[p]));
  const again_n = r.left.filter((x) => /^names .* again, after /.test(x.say)).length; if (r.keyed && again_n && again_n * 3 < r.lines) notes.push(`${lineList(r.left.filter((x) => /^names .* again, after /.test(x.say)).map((x) => x.line))} ${again_n === 1 ? "names" : "name"} ${out.a} that a line above names too, so ${again_n === 1 ? "it isn't" : "they aren't"} read. Give ${again_n === 1 ? "it" : "each"} a name of its own in your spreadsheet, or ask your LLM to tell them apart another way.`);
  if (r.keyed && again_n && again_n * 3 >= r.lines) { out.repeats = { p: kind.key, n: again_n }; notes.push(`${cap(word(kind.key))} is what tells one ${out.one} from another, and here ${count(again_n, "line")} ${again_n === 1 ? "says" : "say"} one again, so ${again_n === 1 ? "it isn't" : "they aren't"} read. Ask your LLM to give each ${out.one} a name of its own.`); }
  if (dim.length) notes.push(`${dim.length === 1 ? "The column" : "The columns"} ${andList(dim.map((p) => r.headings[r.cols[p]].name))} ${dim.length === 1 ? "is" : "are"} hidden in your spreadsheet, and ${dim.length === 1 ? "is" : "are"} read like the others.`);
  const colored = (marks.colored ?? []).filter((x) => under.has(x)); if (colored.length && colored.length < table.body.length) notes.push(`${lineList(colored)} ${colored.length === 1 ? "is" : "are"} colored in your spreadsheet. A color isn't read: if it says something, give it a column.`);
  if (r.dittos.length) notes.push(`${lineList(r.dittos)} ${r.dittos.length === 1 ? "has a ditto mark, which is" : "have ditto marks, which are"} read as what stands above.`);
  const runs = new Map(); for (const [a, b] of place.ran) if (under.has(a)) runs.set(a, b);
  if (runs.size) notes.push(`${[...runs].slice(0, 5).map(([a, b]) => `Lines ${n(a)} to ${n(b)}`).join("; ")}${runs.size > 5 ? ` and ${n(runs.size - 5)} more` : ""} ${runs.size === 1 ? "are" : "are each"} read as one, because a box there has line breaks in it.`);
  out.boxed = r.boxed;
  if (reads === "boxes") { const { tops, totals, lines } = table.boxes; notes.unshift(`This is read across: each filled box is one ${out.one}, ${n(table.body.length)} of them from ${count(lines, "line")}. ${cap(oneLine((tops.length > 3 ? [linesAt(at, kind).heads[tops[0]], linesAt(at, kind).heads[tops.at(-1)]] : tops.map((i) => linesAt(at, kind).heads[i])).join(tops.length > 3 ? " to " : ", ")))} ${tops.length > 1 ? "stand" : "stands"} at the top.${totals.length ? ` ${andList(totals.map((i) => linesAt(at, kind).heads[i]))} ${totals.length === 1 ? "adds up the others and is" : "add up the others and are"} left out.` : ""}`); }
  if (reads === "columns") notes.unshift(`The headings run down the side here, so each column is read as one ${out.one}.`);
  // what is written beside a line, in a column with no heading that fills nothing
  out.remarks = table.way ? [] : r.headings.flatMap((h, i) => (h.bare && !Object.values(r.cols).includes(i) ? table.body.filter((b) => /\p{L}{2}/u.test(b.cells[i] ?? "")).map((b) => ({ line: b.line, i, words: oneLine(b.cells[i]).slice(0, 200) })).filter((b) => !shy || !/\d/.test(b.words)) : [])).sort((a, b) => a.line - b.line).slice(0, 200);
  const headed = (is) => { const xs = is.map((i) => r.headings[i].name); return new Set(xs.map(fold)).size === 1 ? `${xs.length} columns are headed ${xs[0]}` : `${andList(xs)} could each be it`; };
  const unsaid = notes.length;   // which columns weren't found is said here, once it is known what already stands here
  if (!props.length) for (const [p, is] of r.unsure) notes.push(`${headed(is)}, so ${word(p)} stays empty until you say which one it is.`);
  if (!props.length) return { ...out, asks: true };
  const spare = r.headings.filter((h, i) => !h.typed && (!h.bare || h.eg) && !Object.values(r.cols).includes(i) && !Object.values(theirs).includes(i)), short = Object.keys(F).filter((p) => r.cols[p] == null && !F[p].numbered && !r.unsure.has(p) && p !== kind.key);
  out.unfilled = Boolean(spare.length && short.length);
  const days = spare.filter((x) => /^(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b/i.test(x.name)).map((x) => x.name);
  if (days.length > 2) notes.push(`${andList(days)} stand across the top, a column each. This one takes a line for each ${out.one}, so nothing under them is read. Ask your LLM to make it fit a week laid out that way.`);
  if (!table.bare && Object.keys(r.cols).length < 2) notes.push(`${Line(table.head)} was read as the headings: ${table.heads.filter(Boolean).slice(0, 6).join(", ")}.`);

  // a word that isn't one of the choices says which, once, and what to do about it
  const unlisted = new Map(), blanks = new Map();
  for (const b of r.blank) { const put = { line: b.line, p: word(b.p), given: oneLine(b.given), say: b.say, ...(b.lost ? { lost: true } : {}) }; out.blank.push(put); blanks.set(`${b.line}:${b.p}`, put); if (F[b.p].choices && /^is not one of/.test(b.say)) (unlisted.get(b.p) ?? unlisted.set(b.p, new Map()).get(b.p)).set(fold(b.given), oneLine(b.given)); }
  for (const [p, xs] of unlisted) notes.push(`${andList([...xs.values()].slice(0, 5).map((x) => `"${x}"`))} ${xs.size === 1 ? "isn't" : "aren't"} on the list for ${word(p)}. Your LLM can add ${xs.size === 1 ? "it" : "them"}.`);

  out.half = r.half.map((h) => ({ line: h.line, p: word(h.p), type: F[h.p].type, unit: F[h.p].unit ?? null, given: oneLine(h.given), v: h.v, how: h.how, would: h.would ?? null })); out.units = r.units; out.sizes = [...r.sizes].map(([letter, xs]) => ({ letter, n: xs.length, eg: xs[0].given, sizes: SIZES[letter], now: SIZES[letter].includes(letters[letter]) ? letters[letter] : null }));
  // which dates said a year and which got one, by line: whoever wrote the software tells the owner exactly this
  out.years = r.dated.map(({ p, whole: said }) => { const less = r.half.filter((h) => h.p === p && h.how === "year"), took = less.filter((h) => h.v != null), later = today ? took.filter((h) => h.v > today).map((h) => h.line) : []; return { p, word: word(p), said, took: took.map((h) => h.line), none: less.filter((h) => h.v == null).map((h) => h.line), year: took[0]?.v.slice(0, 4) ?? null, later, ...(r.rows.some((x) => x.wrote?.[p] && said.includes(x.line)) ? { timed: true } : {}) }; });
  for (const y of out.years) { const k = y.took.length + y.none.length, at_ = (xs) => lineList(xs).replace(/^Line/, "line"); notes.push(`${n(y.said.length)} of the ${n(y.said.length + k)} dates under ${r.called[y.p]} ${y.said.length === 1 ? "says its" : "say their"} year. ${y.took.length ? `The other ${n(k)} ${k === 1 ? "doesn't, and is" : "don't, and are"} read as ${y.year}: ${at_(y.took)}.${y.later.length ? ` That puts ${y.later.length === y.took.length ? (k === 1 ? "it" : "all of them") : at_(y.later)} after today.` : ""}` : `The other ${n(k)} ${k === 1 ? "doesn't, and stays" : "don't, and stay"} empty: ${at_(y.none)}.`}`); }
  for (const [i, ps] of Map.groupBy ? Map.groupBy(props, (p) => r.cols[p]) : [...new Set(props.map((p) => r.cols[p]))].map((i) => [i, props.filter((p) => r.cols[p] === i)])) if (ps.length > 1) notes.push(`${r.headings[i].name} fills ${ps.length === 2 ? "both " : ""}${andList(ps.map((p) => `"${plainName(kind, p)}"`))}.`);

  // names that are not on the map stay as written; one that is nearly one there is offered, and used only on their tick
  const nearly = new Map(), inIt = new Set(r.rows.map((x) => fold(String(x.row[kind.key] ?? ""))));   // a part of another part that comes in with it
  for (const x of r.rows) for (const [p, to] of Object.entries(links)) {
    const v = x.row[p]; if (v == null || names.find(to, v) || (to === kind.id && inIt.has(fold(v)))) continue;
    const id = `${p} ${fold(v)}`; if (!nearly.has(id)) nearly.set(id, names.nearly(to, v));
    const is = nearly.get(id); out.off.push({ line: x.line, p: word(p), given: v, of: shape.kinds[to].name.toLowerCase(), near: is });
    if (is && on.near) { x.raw ??= { ...x.row }; x.row[p] = is; }   // raw: as the sheet has it, which is what the next one is held against
  }
  const seenAs = (p, v) => (own(links, p) && typeof v === "string" ? names.find(links[p], v) ?? nearly.get(`${p} ${fold(v)}`) ?? v : v);
  // two ways of writing one name inside the sheet
  for (const p of new Set([...Object.keys(links), kind.key])) { const xs = [...new Map(r.rows.filter((x) => x.row[p] != null && !F[p]?.numbered && (p === kind.key || !names.find(links[p], x.row[p]))).map((x) => [fold(x.row[p]), x.row[p]])).values()]; if (xs.length > 150) continue; const read = xs.map(readName); let said = 0; read.forEach((x, i) => read.slice(i + 1).forEach((y) => { if (said < 5 && (likeness(x, y) >= 0.8 || (p === kind.key && alike(x.name, y.name)))) { said += 1; notes.push(`"${x.name}" and "${y.name}" read alike. Both are kept as written.`); } })); }

  // ── which one here each line is ──
  const mine = entries.filter((e) => e.kind === kind.id), before = saidBefore(saves, kind.id, draft), held_ = (p, e) => shape.hides(seat, kind.id, p, e), G = Object.keys(F).filter((p) => F[p].numbered);
  // hidden on one that stands here is held against nothing, so neither a match nor a count gives it away
  const steady = props.filter((p) => !mine.some((e) => held_(p, e))), wordy = props.filter((p) => (F[p].type === "text" && !F[p].choices) || F[p].type === "date" || F[p].type === "time" || r.called[p] === ACROSS), telling = r.keyed ? [kind.key] : wordy.length ? wordy : steady;
  const as = (p, v) => (v == null ? null : typeof v === "string" ? fold(seenAs(p, v)) : v), idOf = (row, ps) => { const vs = ps.map((p) => as(p, row?.[p])); return vs.every((v) => v == null) ? null : JSON.stringify(vs); };
  const lined = [];
  for (const x of r.rows) if (idOf(x.row, telling) || (r.keyed && F[kind.key].numbered && Object.keys(x.row).length)) lined.push(x); else out.left.push({ line: x.line, say: Object.keys(x.row).length ? `has only its ${andList(Object.keys(x.row).map(word))}, so there is no telling which ${out.one} it is` : "has nothing in the columns that are used" });
  const had = sheetSaves(saves, { tried: draft }).find((s) => s.sheet.kind === kind.id)?.sheet.cols ?? null;   // the columns the sheet before was read by
  const met = new Set(), left_ = () => mine.filter((e) => !met.has(e.key)), take = (x, e) => { x.is = e; met.add(e.key); };
  /** Each line that has no match yet with the first of those here that says the same, by what the sheet said of it last or by what it says now. */
  const match = (ps, rowOf, only = () => true) => { if (!ps.length) return; const bag = new Map(); for (const e of left_()) { const row = rowOf(e), id = row ? idOf(row, ps) : null; if (id && only(e)) bag.set(id, [...(bag.get(id) ?? []), e]); } for (const x of lined) if (!x.is) { const e = bag.get(idOf(x.row, ps))?.shift(); if (e) take(x, e); } };
  const last = (e) => before.get(e.key), now = (e) => e.row;
  if (r.keyed) {
    // everything a sheet named before is met first, so a line is never taken for another that was renamed here since
    match([kind.key], last); match([kind.key], now);
    // the same sheet as before, now with the owner's own numbers beside its lines: those already here keep the number Hubricon gave
    if (F[kind.key].numbered) match(steady.filter((p) => p !== kind.key), last, (e) => !own(last(e), kind.key));
  } else {
    // the whole line first, then all of it but a column the sheet before didn't have; then its words and days, where only one here and one line say them
    const both = had ? steady.filter((p) => had.includes(p)) : steady;
    match(steady, last); match(steady, now); if (both.length < steady.length && had.every((p) => props.includes(p)) && both.some((p) => telling.includes(p))) match(both, last);
    const tally = (xs) => { const m = new Map(); for (const id of xs) if (id) m.set(id, (m.get(id) ?? 0) + 1); return m; }, lines = tally(lined.map((x) => idOf(x.row, telling))), here = new Map(); for (const e of mine) for (const id of new Set([idOf(last(e), telling), idOf(e.row, telling)])) if (id) here.set(id, (here.get(id) ?? 0) + 1);
    const one = (e, row) => { const id = idOf(row, telling); return lines.get(id) === 1 && here.get(id) === 1; };
    match(telling, last, (e) => one(e, last(e))); match(telling, now, (e) => one(e, e.row));
  }

  // ── a line of one that somebody removed here: theirs to add again, and never added as if it were new ──
  const taken_ = new Map(); for (const [k, row] of before) { const t = took.get(`${kind.id}/${k}`); if (t && !mine.some((e) => e.key === k)) for (const ps of r.keyed ? [[kind.key]] : [steady, telling]) { const id = idOf(row, ps), at_ = `${ps.length} ${id}`; if (id) taken_.set(at_, [...(taken_.get(at_) ?? []), { k, ...t }]); } }
  if (taken_.size) { const used = new Set(); for (const x of lined) if (!x.is) for (const ps of r.keyed ? [[kind.key]] : [steady, telling]) { const t = (taken_.get(`${ps.length} ${idOf(x.row, ps)}`) ?? []).filter((y) => !used.has(y.k)).sort((a, b) => (a.at < b.at ? 1 : -1))[0]; if (t && !x.took) { used.add(t.k); x.took = t; } } }

  // ── a column that wasn't found: what already stands here keeps what it has, and that is said ──
  const holds = (ps) => lined.filter((x) => x.is && ps.some((p) => x.is.row[p] != null && !held_(p, x.is))).length, fresh = lined.some((x) => !x.is && (!x.took || on.removed)), missed = short.filter((p) => holds([p]) && (had?.includes(p) || spare.length)), bare_ = short.filter((p) => !missed.includes(p));
  const keep_ = (k) => (k === 1 ? `The ${out.one} already here keeps what it has` : `The ${n(k)} ${out.many} already here keep what they have`), it = (ps, one, many) => (ps.length === 1 ? one : many), hint = (ps) => ` If a column that isn't used is ${it(ps, "it", "one of them")}, say so under Which column is which.`, told = [];
  for (const [p, is] of r.unsure) told.push(holds([p]) ? `${headed(is)}, so ${word(p)} isn't read until you say which one it is. ${keep_(holds([p]))}.` : `${headed(is)}, so ${word(p)} stays empty until you say which one it is.`);
  // "Unit price" where the price was looked for: nothing says it is that, and nothing may be said of the sheet that the sheet shows to be untrue
  const told_ = (s) => new Set(fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !SMALL_WORDS.has(w))), could = (p) => { const of = new Set([word(p), kind.sheet?.[p] ?? "", inWords(p)].flatMap((s) => [...told_(s)])); return spare.filter((h) => [...told_(h.name)].some((w) => of.has(w))).map((h) => `\u201c${oneLine(h.name).slice(0, 60)}\u201d`); };
  const unlike = (ps, after) => { for (const p of ps) { const c = could(p); if (c.length) told.push(`No column was taken for the ${bareWord(p)}. ${andList(c.slice(0, 3))} could be it: if so, say so under Which column is which. ${after([p])}`); } return ps.filter((p) => !could(p).length); };
  const kept_ = (ps) => `${keep_(holds(ps))}${fresh ? `, and ${it(ps, "it stays", "they stay")} empty on the new ones` : ""}.`;
  if (!picks && missed.length) { const far = unlike(missed, kept_); if (far.length) told.push(`Nothing in the sheet is headed like the ${andList(far.map(bareWord))}, so ${it(far, "it wasn't", "they weren't")} found. ${kept_(far)}${spare.length ? hint(far) : ""}`); }
  if (!picks && bare_.length && out.unfilled) { const far = unlike(bare_, () => "Until then it stays empty."); if (far.length) told.push(`Nothing in the sheet is headed like the ${andList(far.map(bareWord))}, so ${it(far, "it stays", "they stay")} empty.${missed.length ? "" : hint(far)}`); }
  if (!picks && bare_.length && !out.unfilled && beside.length) told.push(`Nothing in the part being read is headed like the ${andList(bare_.map(bareWord))}, so ${it(bare_, "it stays", "they stay")} empty.`);
  notes.splice(unsaid, 0, ...told); out.partly = holds([...missed, ...r.unsure.keys()]) > 0;
  for (const { p, at: all } of r.dashes) { const xs = all.filter((x) => lined.some((y) => y.line === x.line)); if (xs.length) notes.push(`${cap(count(xs.length, "box", "boxes"))} under ${r.called[p]} ${xs.length === 1 ? "says" : "say"} ${andList([...new Set(xs.map((x) => `"${x.given}"`))].slice(0, 4))}, and ${xs.length === 1 ? "is" : "are"} left empty with ${xs.length === 1 ? "that" : "those words"} kept beside ${xs.length === 1 ? "it" : "them"}: ${lineList(xs.map((x) => x.line)).replace(/^Line/, "line")}.`); }

  // ── a line that is new, beside one from before that is gone and differs in one thing: theirs to say ──
  // held against the sheets kept under this same name, where there are any: what another sheet brought is not missing from this one
  // one kind may be filled from two lists of theirs, and from two tabs of one workbook whatever way each came in
  const its = whose({ list: fromList, name, of: out.of }), another = (s) => { const o = its == null ? null : whose(s.sheet); return o != null && o !== its; };
  const [stand, apart_] = sheetSaves(saves, { tried: draft }).filter((s) => s.sheet.kind === kind.id).reduce(([a, b], s) => (another(s) || (s.sheet.name === name && s.sheet.of !== out.of && beside_.has(s.sheet.of)) ? [a, [...b, s]] : [[...a, s], b]), [[], []]), saidIn = (xs) => new Set(xs.flatMap((s) => Object.keys(s.sheet.said))), mineToo = saidIn(stand), other = new Set([...saidIn(apart_)].filter((k) => !mineToo.has(k)));
  const named = name ? stand.filter((s) => s.sheet.name === name) : [], ours = new Set((named.length ? named : stand).flatMap((s) => Object.keys(s.sheet.said)));
  const gone = [...before.keys()].filter((k) => ours.has(k) && !met.has(k)).map((k) => mine.find((e) => e.key === k)).filter(Boolean), stood = [...ours].filter((k) => before.has(k) && met.has(k)).length;
  const sameList = gone.length > 0 && (on.again || named.length > 0 || stood >= gone.length);
  // "Checked by, Dana" under a list whose every other line has a number for its name, with no figure or day in it: looked at before it is one of them
  const counts = Object.keys(F).filter((p) => ["number", "date"].includes(F[p].type) && r.cols[p] != null), numbered_ = r.keyed ? r.rows.filter((x) => /\d/.test(x.row[kind.key] ?? "")).length : 0;
  const signed = (x) => numbered_ > 1 && counts.length > 0 && x.row[kind.key] != null && !/\d/.test(x.row[kind.key]) && counts.every((p) => x.row[p] == null) && !Object.values(x.wrong ?? {}).length;
  const maybeIs = new Map(), way = new Map();   // line -> [entry], and why where it is by a number written another way
  // a number that may be one of those here, written another way: with a zero gone, as a day, cut short, or with letters in front or without
  if (r.keyed) {
    const free_ = left_().map((e) => [e, [...new Set([e.row[kind.key], last(e)?.[kind.key]].filter((v) => v != null).map(String))]]);
    for (const x of lined) if (!x.is && !x.took && x.row[kind.key] != null) { const es = []; for (const [e, vs] of free_) { const how = vs.map((v) => alike(v, x.row[kind.key])).find(Boolean); if (how) { es.push(e); way.set(x.line, how); } } if (es.length) maybeIs.set(x.line, es); }
  }
  // lines without a name of their own, held to those that had none either: another sheet of the same columns and mostly the same lines is enough to ask
  let loose = lined.filter((x) => !x.is && !x.took && (!r.keyed || x.row[kind.key] == null)); const past = r.keyed ? gone.filter((e) => !own(last(e), kind.key)) : gone, alikeCols = had && had.every((p) => props.includes(p));
  // changed in two boxes or more: by a number of its own, or by most of what it says. Sure, it is that line; else it is asked about, and is never added as new meanwhile
  if (loose.length && past.length) {
    const ps = steady.filter((p) => p !== kind.key), said_ = (row) => Object.fromEntries(ps.map((p) => [p, as(p, row?.[p])])), like = likeLines(loose.map((x) => said_(x.row)), past.map((e) => said_(last(e))), { ps, codes: ps.filter((p) => F[p].type === "text" && !F[p].choices), lines: { news: lined.map((x) => said_(x.row)), olds: [...before.values()].map(said_) } }), sure = new Map();
    for (const [i, l] of Object.entries(like)) if (l.sure && sameList) sure.set(l.of[0], [...(sure.get(l.of[0]) ?? []), i]);
    for (const [i, l] of Object.entries(like)) { const x = loose[i]; if (own(pairs, String(x.line))) { maybeIs.set(x.line, l.of.map((j) => past[j])); continue; } if (sure.get(l.of[0])?.length === 1 && l.sure) { take(x, past[l.of[0]]); continue; } if (sameList || (l.number && l.share >= 0.5)) maybeIs.set(x.line, l.of.map((j) => past[j])); }
    loose = loose.filter((x) => !x.is);
  }
  if (loose.length && past.length && (sameList || alikeCols)) {
    // two things alike, or the one other where the sheet has only two columns and had the same two before
    const ps = r.keyed ? steady.filter((p) => p !== kind.key) : steady, tells = r.keyed ? (wordy.some((p) => p !== kind.key) ? wordy.filter((p) => p !== kind.key) : ps) : telling, least = alikeCols && had.length === props.length ? Math.min(2, ps.length - 1) : 2;
    const but = new Map(), add = (id, e) => (but.get(id) ?? but.set(id, new Set()).get(id)).add(e), without = (row, p) => { const rest = ps.filter((q) => q !== p), full = rest.filter((q) => row?.[q] != null).length; return full >= least && full && rest.some((q) => tells.includes(q) && row[q] != null) ? `${p} ${JSON.stringify(rest.map((q) => as(q, row[q])))}` : null; };
    for (const e of past) { for (const p of ps) { const id = without(last(e), p); if (id) add(id, e); } const id = idOf(last(e), tells); if (id) add(`= ${id}`, e); }
    const found = new Map(); for (const x of loose) { const es = new Set([...ps.map((p) => without(x.row, p)), `= ${idOf(x.row, tells)}`].flatMap((id) => [...(but.get(id) ?? [])])); if (es.size) found.set(x.line, [...es]); }
    // under another name, one line that is just the same and half of them nearly so is that list again. Where none is, it may be the next week's: said, with a tick
    const same_ = lined.length - loose.length, near_ = (same_ + found.size) * 2 >= lined.length; if (sameList || (same_ > 0 && near_)) for (const [l, es] of found) maybeIs.set(l, [...new Set([...es, ...(maybeIs.get(l) ?? [])])].filter((e) => !met.has(e.key))); else if (near_ && [...found.keys()].some((l) => !maybeIs.has(l))) out.like = [...found.keys()].filter((l) => !maybeIs.has(l)).length;
  }
  const wants = new Map(); for (const es of maybeIs.values()) for (const e of es) wants.set(e.key, (wants.get(e.key) ?? 0) + 1);
  for (const x of lined) if (maybeIs.has(x.line)) {
    const es = maybeIs.get(x.line), say = own(pairs, String(x.line)) ? pairs[x.line] : pairs.all === "new" ? "new" : pairs.all === "same" && es.length === 1 && wants.get(es[0].key) === 1 ? es[0].key : null, e = es.find((k) => k.key === say && !met.has(k.key));
    if (e) { take(x, e); x.said = e.key; } else if (say === "new") x.said = "new";
  }

  const s_ = (e) => last(e) ?? {}, twin = new Map(), twinLines = [], cant = new Set(), shut = new Set(), dark = new Map(), fixed = []; let held = 0;
  if (!r.keyed) for (const x of lined) { const id = idOf(x.row, telling); if (twin.has(id)) twinLines.push(x.line); twin.set(id, true); }
  const lit = (e, row) => { const off = props.filter((p) => held_(p, e)); if (!off.length) return row; for (const p of off) if (own(row, p)) dark.set(p, (dark.get(p) ?? 0) + 1); return Object.fromEntries(Object.entries(row).filter(([p]) => !off.includes(p))); };
  const closed = (e, p) => Object.values(e.signed ?? {}).some((g) => g.locks === true || (Array.isArray(g.locks) && (p === null || g.locks.includes(p)))), sees = (e, ps = props) => Object.fromEntries(ps.filter((p) => e.row[p] != null && !held_(p, e)).map((p) => [p, e.row[p]]));
  // numbers Hubricon gave to something, ever: they are never another's, whoever types them
  const had_ = new Set(), idN = (p, v) => `${p} ${fold(String(v))}`;
  if (G.length && numbers) { for (const s of gave) if (!s.tried) for (const c of s.changes ?? []) if (c.kind === kind.id && c.after) for (const p of G) if (c.after.row[p] != null) had_.add(idN(p, c.after.row[p])); for (const s of saves) if (s.sheet?.kind === kind.id) for (const x of Object.values(s.sheet.said)) for (const p of G) if (x[p] != null) had_.delete(idN(p, x[p])); }
  const why = new Map([...(marks.hidden ?? []).map((l) => [l, "hidden"]), ...(marks.struck ?? []).map((l) => [l, "struck"])]);
  // a number far above all the others would lead the numbering from then on: it waits until they say it is right
  const far = new Map(), count_ = (p, v) => { const b = F[p].numbered.before ?? "", t = String(v), d = fold(t).startsWith(fold(b)) ? t.slice(b.length) : t; return /^\d{1,12}$/.test(d) ? Number(d) : null; };
  for (const p of G) if (r.cols[p] != null) { const nums = (xs) => xs.map((v) => (v == null ? null : count_(p, v))).filter((v) => v != null), rest = nums(mine.map((e) => e.row[p])), got_ = nums(lined.filter((x) => !x.is).map((x) => x.row[p])), from_ = F[p].numbered.from ?? 1, is = farOff(got_, rest.length || !got_.some((v) => v > Math.max(from_, 1000) * 1000) ? rest : [from_]); for (const x of lined) if (!x.is && x.row[p] != null && is.includes(count_(p, x.row[p]))) far.set(x.line, { p, v: x.row[p], top: Math.max(0, ...rest, ...nums(lined.map((y) => y.row[p])).filter((v) => !is.includes(v))) }); }
  // a name with nothing beside it but the heading over it has nothing beside it
  if (table.place && r.keyed) { const over = Object.values(table.place), ps = props.filter((p) => p !== kind.key && !over.includes(r.cols[p])); if (ps.length) for (const b of table.body) if (ps.every((p) => !b.cells[r.cols[p]])) r.maybe.add(b.line); }
  const heads_ = new Map((table.unsure ?? []).map((u) => [u.line, u.n]));
  const skips = new Set(skip), also_ = new Set(also), asked_ = new Set();
  // a name with nothing beside it, where the lines round it have names there too, is one of them until the owner says it isn't; what looks like a heading or a note is not
  const col_ = r.keyed ? r.cols[kind.key] : null, near_ = table.body.map((b) => ({ line: b.line, v: col_ == null ? b.cells.find(Boolean) ?? "" : b.cells[col_] ?? "" })), at_ = new Map(near_.map((x, i) => [x.line, i])), names__ = near_.filter((x) => /\p{L}{2}/u.test(x.v)), most_ = (is) => names__.filter((x) => is(x.v)).length * 2 > names__.length, shout = most_(loud), digits = most_((v) => /\d/.test(v)), capital = most_((v) => /^\P{L}*\p{Lu}/u.test(v));
  const isName = (line) => { const i = at_.get(line), v = near_[i]?.v ?? "", up = near_[i - 1], down = near_[i + 1], holds = (x) => Boolean(x) && /\p{L}{2}/u.test(x.v) && !NOTE.test(x.v); return /\p{L}{2}/u.test(v) && v.split(" ").length < 6 && !NOTE.test(v) && !ABOUT.test(v) && !/:$|\btotals?\b/i.test(v) && loud(v) === shout && !(digits && !/\d/.test(v)) && (!capital || /^\P{L}*\p{Lu}/u.test(v)) && holds(up) && (holds(down) || (!down && up.line === line - 1)); };
  /** "5 crates, total wt" under a list, after a gap. */
  const summed = (line) => { const i = at_.get(line), b = table.body[i], prev = table.body[i - 1]; return Boolean(prev) && line - prev.line > 1 && b.cells.some((c) => /\btotals?\b/i.test(c ?? "")); };
  const was_ = [];
  for (const x of lined) {
    const w = why.get(x.line) ?? null, off = w && !on[w];
    const note = !x.is && !x.took && !off && !far.has(x.line) && !maybeIs.has(x.line) && (r.maybe.has(x.line) || signed(x) || summed(x.line) || (!r.keyed && ABOUT.test(r.first.get(x.line) ?? "")));
    // left out by the owner: a new one isn't kept, and one that is here stays as it is
    if (skips.has(x.line) && !note) { out.skipped.push({ line: x.line, row: x.row, ...(x.wrote ? { wrote: x.wrote } : {}), ...(x.is ? { title: x.is.name } : {}) }); for (const e of maybeIs.get(x.line) ?? []) asked_.add(e.key); continue; }
    if (!x.is) {
      const taken = G.find((p) => x.row[p] != null && (had_.has(idN(p, x.row[p])) || mine.some((e) => fold(String(e.row[p] ?? "")) === fold(x.row[p])))); if (taken) { was_.push(x.line); out.left.push({ line: x.line, say: `says ${x.row[taken]}, a number another ${out.one} has had already` }); continue; }
      const put = { line: x.line, row: x.row, ...(x.wrote ? { wrote: x.wrote } : {}), ...(x.raw ? { raw: x.raw } : {}) };
      if (x.took && !on.removed) out.removed.push({ ...put, by: x.took.by ?? null, at: x.took.at });
      else if (off) out.aside.push({ ...put, why: w });
      else if (far.has(x.line) && !on.far) { const f = far.get(x.line); out.far.push({ ...put, given: f.v, top: f.top }); }
      else if (maybeIs.has(x.line) && x.said !== "new" && maybeIs.get(x.line).some((e) => !met.has(e.key))) out.ask.push({ ...put, ...(way.has(x.line) ? { way: way.get(x.line) } : {}), was: maybeIs.get(x.line).filter((e) => !met.has(e.key)).slice(0, 12).map((e) => ({ key: e.key, title: e.name, values: steady.filter((p) => as(p, (last(e) ?? e.row)[p]) !== as(p, x.row[p])).map((p) => ({ p, was: e.row[p] ?? null, now: x.row[p] ?? null })) })) });
      else if (note || r.maybe.has(x.line)) out.maybe.push({ ...put, on: !skips.has(x.line) && (also_.has(x.line) || called_[x.line] === "entry" || on.maybe || (r.maybe.has(x.line) && !signed(x) && !summed(x.line) && isName(x.line))), ...(heads_.has(x.line) ? { over: heads_.get(x.line) } : {}) });
      else out.add.push(put);
      continue;
    }
    const e = x.is, s = last(e), values = [], cleared = [], row = lit(e, x.row), kept = lit(e, x.raw ?? {});
    // a day with the time its box said, here and in the sheet: another time on the same day is a change too
    const timesOf = (p, v) => { if (F[p].type !== "date" || !v) return null; const was = e.row[p], a = was ? stampOf(was, e.wrote?.[p]) : null, b = stampOf(v, x.wrote?.[p]); return (a ?? was) === (b ?? v) || !(a || b) ? null : [was ? dayAndTime(a ?? dayWords(was)) : null, dayAndTime(b ?? dayWords(v))]; };
    for (const [p, v] of Object.entries(row)) {
      const time = timesOf(p, v);
      if (time && same(e.row[p] ?? null, v) && !held_(p, e) && !closed(e, p) && !mayDo(manifest, seat, "edit", kind.id, [p])) { values.push({ p, was: v, now: v, words: x.wrote?.[p] ?? time[1], only: true, time }); continue; }
      if (same(e.row[p] ?? null, v) || (p === kind.key && e.row[p] != null && alike(e.row[p], v))) continue;   // the same number written another way keeps the one it has here
      if (F[p].numbered) { fixed.push(e.name); continue; }
      if (s && own(s, p) && s[p] !== null && same(s[p], (x.raw ?? x.row)[p]) && !(x.raw && x.raw[p] !== v)) { if (own(links, p) && same(e.row[p] ?? null, seenAs(p, v))) continue; out.stays.push({ title: e.name, p: word(p), now: e.row[p] ?? null, type: F[p].type, unit: F[p].unit ?? null }); continue; }   // the sheet says what it said; somebody changed it here
      // signed, and so closed: hub.save would refuse it, and the rest of the sheet with it
      if (closed(e, p)) { shut.add(e.name); continue; }
      if (mayDo(manifest, seat, "edit", kind.id, [p])) { cant.add(p); held += 1; continue; }
      values.push({ p, was: e.row[p] ?? null, now: v, ...(x.wrote?.[p] ? { words: x.wrote[p] } : {}), ...(time ? { time } : {}) });
    }
    // what can't be read, beside a box that is empty here too: the words are kept. Where something stands here it stays, and that is said
    for (const [p, words] of Object.entries(x.wrote ?? {})) if (x.row[p] == null && !held_(p, e)) {
      if (e.row[p] != null) { const b = blanks.get(`${x.line}:${p}`); if (b) Object.assign(b, { stays: e.row[p], type: F[p].type, unit: F[p].unit ?? null }); continue; }
      if (e.wrote?.[p] === words || F[p].numbered || closed(e, p) || mayDo(manifest, seat, "edit", kind.id, [p])) continue;
      values.push({ p, was: null, now: null, words, only: true });
    }
    // a box that said something the last time and is empty now
    for (const p of x.empty) if (s?.[p] != null && e.row[p] != null && p !== kind.key && !F[p].numbered && !held_(p, e)) {
      if (!same(e.row[p], s[p]) && !same(e.row[p], seenAs(p, s[p]))) { out.stays.push({ title: e.name, p: word(p), now: e.row[p], type: F[p].type, unit: F[p].unit ?? null }); continue; }
      if (closed(e, p)) { shut.add(e.name); continue; }
      if (mayDo(manifest, seat, "edit", kind.id, [p])) { cant.add(p); held += 1; continue; }
      cleared.push({ p, was: e.row[p], ...(x.wrote?.[p] ? { words: x.wrote[p] } : {}) });
    }
    const keeps = x.raw ? kept : row;
    if (off && (values.length || cleared.length || w === "struck")) { out.aside.push({ line: x.line, row: x.row, why: w, title: e.name }); continue; }
    // ticked, so one press does it, unless what stands here never came from this list: typed in here since, or brought by another table of the file. That waits for their own tick
    const typed = values.filter((v) => !v.only && !same(v.was, s?.[v.p] ?? null) && !same(v.was, seenAs(v.p, s?.[v.p] ?? null))).length > 0 || other.has(e.key);
    if (values.length) out.change.push({ line: x.line, key: e.key, title: e.name, values, row: keeps, on: Boolean(x.said) || !typed || on.change || also_.has(x.line), ...(typed ? { waits: true } : {}), ...(x.said ? { said: true } : {}) });
    if (cleared.length) out.clear.push({ line: x.line, key: e.key, title: e.name, values: cleared, row: keeps });
    if (!values.length && !cleared.length) { out.same += 1; }
    (out.seen ??= []).push({ line: x.line, key: e.key, row: keeps });
  }
  out.unsure = out.unsure.filter((u) => !out.maybe.some((m) => m.line === u.line)); const going_ = [...out.add, ...out.maybe.filter((m) => m.on)];
  out.seen ??= []; out.off = out.off.filter((o) => !out.left.some((l) => l.line === o.line));

  // ── what a sheet before had and this one doesn't ──
  const asked = new Set([...asked_, ...out.ask.flatMap((a) => a.was.map((w) => w.key))]), noDrop = mayDo(manifest, seat, "remove", kind.id), rest = gone.filter((g) => !met.has(g.key) && !asked.has(g.key));
  if (sameList) for (const e of rest) {
    const moved = Object.entries(s_(e)).some(([p, v]) => own(F, p) && !held_(p, e) && !same(e.row[p] ?? null, v) && !same(e.row[p] ?? null, seenAs(p, v)));
    out.missing.push({ key: e.key, title: e.name, row: sees(e, props.filter((p) => p !== kind.key)), ...(closed(e, null) ? { why: "is signed, so it stays" } : moved ? { why: "was changed here since, so it stays" } : noDrop ? { why: "stays" } : {}) });
  }
  else if (rest.length) notes.push(`${cap(things(rest.length))} from a sheet before ${rest.length === 1 ? "isn't" : "aren't"} in this one. ${rest.length === 1 ? "It stays" : "They stay"} as ${rest.length === 1 ? "it is" : "they are"}.`);

  // ── days that have passed already, where a reminder goes by them ──
  if (numbers && today) for (const p of new Set((manifest.reminders ?? []).filter((x) => x.kind === kind.id && x.date && (x.before !== undefined || x.after !== undefined) && r.cols[x.date] != null).map((x) => x.date))) {
    const rules = manifest.reminders.filter((x) => x.kind === kind.id && x.date === p && (x.before !== undefined || x.after !== undefined)), dealt = (row, e) => rules.every((x) => x.done && (row[x.done] ?? e?.row[x.done]) != null), gone_ = (v) => typeof v === "string" && v.slice(0, 10) < today;
    const old = going_.filter((x) => gone_(x.row[p]) && !dealt(x.row)).length + (out.change.filter((c) => c.on && gone_(c.values.find((v) => v.p === p)?.now) && !dealt(c.row, mine.find((e) => e.key === c.key))).length);
    if (old) notes.push(`${cap(things(old))} here ${old === 1 ? "has" : "have"} a day under ${r.called[p]} that has already passed${rules.every((x) => x.before !== undefined) ? `, so no reminder goes out for ${old === 1 ? "it" : "them"}` : ""}.`);
  }

  // ── the numbers Hubricon gives ──
  for (const p of G) { const xs = r.twice.filter((x) => x.p === p && going_.some((a) => a.line === x.line)); if (xs.length) notes.push(`${andList(xs.slice(0, 8).map((x, i) => `${i ? line(x.line) : Line(x.line)} says ${x.given}, as ${line(x.after)} does`))}${xs.length > 8 ? `, and ${n(xs.length - 8)} more like ${xs.length === 9 ? "it" : "them"}` : ""}. ${xs.length === 1 ? "It is kept, and gets" : "They are kept, and each gets"} a new ${word(p)} from Hubricon with your own words beside it. If ${xs.length === 1 ? "it is" : "one is"} the same ${out.one} twice, leave ${xs.length === 1 ? "that line" : "that one"} out below.`); }
  if (was_.length) notes.push(`${lineList(was_)} ${was_.length === 1 ? "has a number" : "have numbers"} another ${out.one} has had already, so ${was_.length === 1 ? "it isn't" : "they aren't"} read. Give ${was_.length === 1 ? "it" : "them"} another number in your spreadsheet, or none, and Hubricon gives ${was_.length === 1 ? "it one" : "them theirs"}.`);
  for (const p of G) {
    if (r.cols[p] == null) { notes.push(`Hubricon gives each ${out.one} its ${word(p)}, so no column of the sheet is used for that.${numbers ? "" : " Only the owner can bring in numbers of their own."}`); continue; }
    const theirs_ = [...out.add, ...out.maybe, ...out.aside, ...out.ask.filter((a) => !a.way)].map((a) => a.row[p]).filter((v) => v != null), none = going_.filter((a) => a.row[p] == null).length;
    if (theirs_.length) notes.push(`The ${word(p)} of ${things(theirs_.length)} is kept as your sheet has it, ${theirs_.length === 1 ? theirs_[0] : `${theirs_[0]} to ${theirs_.at(-1)}`}. The next one Hubricon gives is ${next(kind.id, p, theirs_, none)}, and none is ever given twice.${none ? ` ${cap(things(none))} in the sheet ${none === 1 ? "has" : "have"} none, so Hubricon gives ${none === 1 ? "it one" : "them theirs"}.` : ""}`);
  }
  if (r.keyed) { const bad = spoiled(lined.filter((x) => !x.is && x.row[kind.key] != null && !out.ask.some((a) => a.line === x.line)).map((x) => ({ line: x.line, v: String(x.row[kind.key]) }))); if (bad.length) notes.push(`${lineList(bad.map((b) => b.line))} ${bad.length === 1 ? "has" : "have"} ${andList(bad.slice(0, 5).map((b) => `"${b.v}"`))}${bad.length > 5 ? " and more like it" : ""} under ${r.called[kind.key]}. That is how a spreadsheet program shows ${bad.every((b) => b.why === "short") ? "a long number" : bad.every((b) => b.why === "day") ? "a number like 3-4" : "a long number, or one like 3-4,"} once it has changed it. Look at ${bad.length === 1 ? "it" : "them"} before you keep ${bad.length === 1 ? "it" : "them"}.`); }
  if (fixed.length) notes.push(`${cap(things(fixed.length))} already here ${fixed.length === 1 ? "has a number" : "have numbers"} Hubricon gave, which never ${fixed.length === 1 ? "changes" : "change"}, so ${fixed.length === 1 ? "it stays" : "they stay"}.`);

  if (!r.keyed) notes.push(`${F[kind.key].numbered ? "" : `No column names each ${out.one}, so Hubricon does. `}A line is told from another by its ${andList(telling.map(word))}.`);
  if (twinLines.length) notes.push(`${twinLines.length === 1 ? `${Line(twinLines[0])} says` : `${lineList(twinLines)} say`} the same ${andList(telling.map(word))} as a line above. Each is kept as one of its own.`);
  for (const [p, many] of dark) notes.push(`The ${word(p)} of ${things(many)} isn't shown to your role, so what the sheet says of it is left out.`);
  if (shut.size) notes.push(`${andList([...shut].slice(0, 8))}${shut.size > 8 ? ` and ${n(shut.size - 8)} more` : ""} ${shut.size === 1 ? "is" : "are"} signed, so what this sheet changes there isn't kept.`);
  if (held) notes.push(`This one doesn't change the ${andList([...cant].map(word))} of ${kind.plural.toLowerCase()} already here, so ${held === 1 ? "that one stays" : `those ${n(held)} stay`} as ${held === 1 ? "it is" : "they are"}.`);
  if (r.over) notes.push(`Only the first ${n(MOST.lines)} lines come in at once. ${cap(count(r.over, "more line"))} ${r.over === 1 ? "is" : "are"} left: send ${r.over === 1 ? "it" : "them"} as another sheet.`);
  const wordsAt = new Map((place.rows ?? []).map((x) => [x.line, filled(told_of(x)).map(oneLine).join(", ").slice(0, 200)])); for (const x of out.left) if (!x.to && x.sort !== "over" && wordsAt.get(x.line)) x.words ??= wordsAt.get(x.line);
  out.left.sort((x, y) => x.line - y.line);
  // what a sheet said before and says again was asked about then
  const moves = new Map(out.change.map((c) => [c.line, new Set(c.values.map((v) => v.p))])), here_ = new Set(out.seen.map((c) => c.line)), stays_ = (p, line) => here_.has(line) && !moves.get(line)?.has(p);
  // money in a column nobody said is money: who could see it is asked (./sheet_door.js). What names each one is on every screen, so there it can only be said
  out.cash = r.cash.map((x) => ({ ...x, of: r.headings[r.cols[x.p]]?.bare ? null : r.headings[r.cols[x.p]]?.name ?? null, at: x.at.filter((y) => !skips.has(y.line) && !stays_(x.p, y.line)) })).filter((x) => x.at.length).map(({ p, words, col, vals, at: xs, count: counted_, maybe, head, of }) => ({ p, words, ...(col ? { col } : {}), ...(counted_ ? { count: true } : {}), ...(maybe ? { maybe } : {}), ...(head ? { head } : {}), ...(of && !across_(of) ? { of } : {}), ...(vals ? { vals } : {}), word: word(p), n: xs.length, line: xs[0].line, eg: xs[0].v, ...(xs[0].shown ? { shown: true } : {}) })).filter((x) => { if (x.p === kind.key && !x.words && !x.count && !x.maybe) notes.push(`${cap(word(x.p))} is what each ${out.one} goes by, and it has money in it: "${x.eg}" on ${line(x.line)}. Whoever opens this reads that, so take it out of the name if it isn't for them.`); return x.p !== kind.key; });

  // ── every line that was given is used, left out and said, or a heading. Where one is none of those, that is said too ──
  const spot = new Set([...lined.map((x) => x.line), ...out.left.flatMap((x) => (x.to ? Array.from({ length: x.to - x.line + 1 }, (_, i) => x.line + i) : [x.line])), ...linesIn({ ...table, raw: undefined, rows: table.way ? table.rows : undefined, body: [] }), ...place.loose.map((x) => x.line)]), known = new Set([table, ...place.others].flatMap(linesIn));
  const lost = [...[...under].filter((x) => !spot.has(x)), ...(place.lines ?? []).filter((x) => !known.has(x) && !spot.has(x))].sort((x, y) => x - y);
  // each entry is one of these and no other, so what is said of them adds up to the count everybody is given
  out.unusable = new Set(out.left.filter((x) => !x.to && !x.sort && under.has(x.line)).map((x) => x.line)).size + r.over;
  out.given = place.given; out.used = lined.length; out.beside = beside.length > 0; if (lost.length > r.over) notes.unshift(`${lineList(lost)} couldn't be placed, and nothing of ${lost.length === 1 ? "it" : "them"} is kept. Look at ${lost.length === 1 ? "it" : "them"} in your spreadsheet before you go on.`);
  return { ...out, seal: sealOf([kind.id, out.add, out.maybe, out.aside, out.far, out.removed.map(({ line, row }) => ({ line, row })), out.skipped.map((x) => x.line), out.ask, out.change.map(({ on: _, ...c }) => c), out.clear, out.missing, out.stays.length]) };
}
/** The one column that stands by itself after an empty one, at the end of a list it is read with. */
function gapped(t) { const width = Math.max(t.heads.length, ...t.body.map((r) => r.cells.length)), full = Array.from({ length: width }, (_, i) => Boolean(t.heads[i]) || t.body.some((r) => r.cells[i])), last = full.lastIndexOf(true); return last > 1 && !full[last - 1] && t.heads[last] && full.slice(full.indexOf(true), last - 1).every(Boolean) ? last : null; }
/** The table with the lines they say are theirs put back into it, wherever on the sheet they stand. */
function withLines(place, as) {
  const raw = place.table.raw ?? place.table, has = new Set(raw.body.map((r) => r.line)), add = (place.rows ?? []).filter((r) => as[r.line] === "entry" && !has.has(r.line) && r.line !== raw.head); if (!add.length || raw.from) return raw;
  const put = new Set(add.map((r) => r.line)), own_ = (r) => (raw.cols && r.cells.slice(raw.cols[0], raw.cols[1] + 1).some(Boolean) ? { line: r.line, cells: r.cells.map((c, i) => (i >= raw.cols[0] && i <= raw.cols[1] ? c : "")) } : r);
  return { ...raw, above: raw.above.filter((r) => !put.has(r.line)), ...(raw.units && put.has(raw.units.line) ? { units: undefined } : {}), body: [...raw.body, ...add.map(own_)].sort((a, b) => a.line - b.line) };
}
/** One name over the whole of a table, where the software asks for the heading above each line and there is no other. */
function titled(t) {
  if (t.place || !t.title || t.bare) return t; const at = t.above.findLast((r) => filled(r).some((c) => oneLine(c) === t.title)); if (!at) return t;
  const width = Math.max(t.heads.length, ...t.body.map((r) => r.cells.length)); return { ...t, heads: [...Array.from({ length: width }, (_, i) => t.heads[i] ?? ""), OVER], body: t.body.map((r) => ({ line: r.line, cells: [...Array.from({ length: width }, (_, i) => r.cells[i] ?? ""), t.title] })), place: { over: width }, over: [{ line: at.line, words: t.title, n: t.body.length, above: true }] };
}
/** A small table that is nothing but names and their figures, "Setup" and "$45", as lines of settings. Or null. */
function isBlock(x) { const t = x.raw ?? x, rows = [...(t.bare ? [] : [{ line: t.head, cells: t.heads }]), ...t.body], got = rows.map((r) => ({ line: r.line, words: filled(r).map(oneLine).join(" "), pairs: settingsIn(r.cells) ?? pairsIn(r.cells) })); return rows.length < 16 && got.every((g) => g.pairs) && rows.some((r) => settingsIn(r.cells)) ? got : null; }
/** What the work goes by, wherever on the sheet it is said: on a line of the table, over it, or in a block of its own beside or under it. */
function settingsAt(place, table) {
  const block = (x) => isBlock(x) ?? x.settings ?? [];
  return [...(table.settings ?? []), ...place.others.flatMap(block), ...place.loose.flatMap((r) => { const pairs = settingsIn(r.cells); return pairs ? [{ line: r.line, words: filled(r).map(oneLine).join(" "), pairs }] : []; })].sort((a, b) => a.line - b.line);
}
const brief = (r, max = 90) => { const s = filled(r).map(oneLine).join(", "); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}\u2026` : s; };
/** One table of the file, for the person looking at it: what it is headed, how many lines it has and what is not one of them, and what they can say of it. */
export function tableSaid(place, i, now = null, told = (r) => r) {
  const lines = place.table, t = now ?? (lines.reads === "boxes" ? gridOf(lines, { asked: true }) : lines.reads === "columns" ? turnedOf(lines) : null) ?? lines, raw = lines.raw ?? lines, c = countOf(place, t), all = linesIn(raw), heads = (t.way === "columns" ? t : raw).heads.filter(Boolean);
  const out = { i, name: place.name, sheet: place.sheet, tab: place.tab, title: raw.title, heads: heads.slice(0, 12), more: Math.max(0, heads.length - 12), bare: t.way === "columns" ? false : raw.bare, head: raw.head, lines: c.lines, ...(c.boxes ? { boxes: c.boxes } : {}), rest: c.rest, way: t.way ?? "lines", all: Boolean(place.all), one: Boolean(place.one), sums: place.all || place.one ? [] : sumsOff(t) };
  if (place.all) return out;
  // the rows it is made of, for the owner to say which its headings are on and where another starts
  const own_ = (place.rows ?? []).filter((r) => r.line >= Math.min(...all) && r.line <= Math.max(...all)).map((r) => (raw.cols ? { line: r.line, cells: r.cells.slice(raw.cols[0], raw.cols[1] + 1) } : r)).filter((r) => r.cells.some(Boolean));
  const head = raw.under ? undefined : raw.bare ? 0 : raw.head, width = Math.max(...own_.map((r) => r.cells.length)), first = raw.cols?.[0] ?? 0;
  return { ...out, area: { from: Math.min(...all), to: Math.max(...all), cols: raw.cols ?? null, ...(head === undefined ? {} : { head }), ...(lines.reads ? { way: lines.reads } : {}) }, said: place.said, can: ["lines", ...(gridOf(lines, { asked: true }) ? ["boxes"] : []), ...(turnedOf(lines) ? ["columns"] : [])], rows: own_.slice(0, 200).map((r) => ({ line: r.line, words: brief(told(r)) })), columns: Array.from({ length: width }, (_, k) => ({ i: first + k, name: `${LETTER(first + k)}${raw.heads[first + k] ? `, ${raw.heads[first + k].slice(0, 40)}` : ""}` })).filter((x) => own_.some((r) => r.cells[x.i - first])) };
}
const noHeads = (t) => (t.bare ? t : { ...t, bare: true, head: null, heads: [], under: undefined, above: t.under ? [...t.above, { line: t.head - 1, cells: t.under }] : t.above, body: [{ line: t.head, cells: t.heads }, ...t.body] });

/** What they said yes to, saved on the bridge's own copy, fifty at a time as hub.save takes them. A line that a rule of the piece doesn't let in (./rules.js) stays out and is named, with
 * the rule it broke itself: left. A line that only takes a total over goes after those are out, as it may fit then. Anything else that refuses one refuses them all. */
export function keepFrom(look, world, name = null) {
  const { on } = look, adds = [...look.add, ...look.maybe.filter((m) => m.on)].sort((a, b) => a.line - b.line), changes = look.change.filter((c) => c.on), clears = on.clear ? look.clear : [], drops = on.drop ? look.missing.filter((m) => !m.why) : [], said = {}, left = [], by = new Map(), kind = look.kind;
  const put = (all, op, more, did = () => {}) => { for (let i = 0; i < all.length; i += 50) {
    for (let some = all.slice(i, i + 50); some.length;) try { did(world.save(some.map(op), more).rows, some); break; } catch (err) { if (!err.ops?.length || !err.rule) throw err; const own = (k) => err.whys?.get(k), first = err.ops.filter((k) => own(k) && !own(k).total), out = new Set(first.length ? first : err.ops); some.forEach((x, k) => { if (out.has(k)) left.push({ ...(x.line ? { line: x.line } : {}), ...(x.key ? { key: x.key } : {}), title: x.title ?? null, say: own(k)?.say ?? err.rule, ...(err.code === "ask" ? { ask: true } : {}) }); }); some = some.filter((_, k) => !out.has(k)); }
  } };
  for (const c of [...changes, ...clears]) { const v = by.get(c.key) ?? by.set(c.key, { key: c.key, title: c.title, line: c.line, was: {}, values: {}, wrote: {} }).get(c.key); for (const x of c.values) { if (x.words) v.wrote[x.p] = x.words; if (x.only) continue; v.was[x.p] = x.was; v.values[x.p] = x.now ?? null; } }
  put(drops, (m) => ({ do: "remove", kind, key: m.key }));
  // numbers of the owner's own are taken before any is given, so none given to a line without one is on a later line
  const given = look.props.filter((p) => p.given).map((p) => p.id); for (const p of given) world.brought(kind, p, adds.map((a) => a.row[p]).filter((v) => v != null));
  put(adds, ({ row, wrote }) => ({ do: "add", kind, values: row, ...(wrote ? { wrote } : {}) }), { sheet: true, from: name, brought: given.length > 0 }, (rows, some) => rows.forEach((r, k) => { said[r.key] = some[k].raw ?? some[k].row; }));
  put([...by.values()], ({ wrote, title, line, ...v }) => ({ do: "edit", kind, ...v, ...(Object.keys(wrote).length ? { wrote } : {}) }), { sheet: true, from: name });
  // what the sheet said of each, whether or not it changed anything: how the next one knows what was changed here since. Emptied here with it, it says nothing now
  for (const c of look.seen) if (!look.change.some((x) => x.key === c.key && !x.on)) said[c.key] = c.row;
  for (const c of clears) said[c.key] = { ...(said[c.key] ?? c.row), ...Object.fromEntries(c.values.map((v) => [v.p, null])) };
  const less = (all) => all.filter((x) => !left.some((l) => (l.key ? l.key === x.key : l.line === x.line))).length;
  return { said, left, added: less(adds), changed: less([...by.values()]), dropped: less(drops) };
}

// ── what a piece's own headings say of a sheet ──
/**
 * The headings a kind names, held to the table of a sheet that has most of them: found, how many are there; any: whether the sheet is for this kind at
 * all; missing: the properties whose column isn't there, or has neither a heading nor anything under it; twice: those whose heading stands on two columns.
 */
const across_ = (h) => [ACROSS, CELL].includes(ownName(h));
/** Each way a table can be read that a kind's own words ask for: a line each, a box each, a column each, and with the names over its lines. */
function readingsOf(kind, { table: t, one }) {
  const names = Object.values(kind.sheet ?? {}).map(ownName), out = [t], raw = t.raw ?? t; if (one) return [];
  if (names.includes(OVER) && !t.place && !t.from) out.push(titled(sortLines(raw, { heads: true })));
  for (const x of [t.reads === "lines" ? null : gridOf(t, { asked: t.reads === "boxes" || names.some(across_) }), !t.from && raw.body.length < 60 ? turnedOf(raw) : null]) if (x) out.push(x);
  return out;
}
export function headingsOf(kind, places) {
  const named = Object.keys(kind.sheet ?? {}), less = { ...kind, properties: Object.fromEntries(named.map((p) => [p, kind.properties[p]])) };
  const by = places.flatMap((p) => readingsOf(kind, p)).map((t) => { const width = Math.max(t.heads.length, ...t.body.map((r) => r.cells.length)), { cols, unsure } = columnsOf(t, width, less, () => ({}), true, true), holds = (i) => Boolean(t.heads[i]) || t.body.some((r) => r.cells[i]), got = named.filter((p) => cols[p] != null && holds(cols[p])); return { got, twice: named.filter((p) => unsure.has(p)), headed: (p) => { const h = t.heads[cols[p]]; return Boolean(h) && !across_(h) && t.heads.filter((x) => fold(x ?? "") === fold(h)).length === 1; } }; });
  const best = by.reduce((a, b) => (b.got.length > (a?.got.length ?? -1) ? b : a), null) ?? { got: [], twice: [] };
  // where a kind names its columns by nothing but their place, any sheet has them: it is for one whose columns there have no heading to go by
  return { found: best.got.length, named: named.length, any: best.got.some((p) => placeSaid(kind.sheet[p]) == null && !across_(kind.sheet[p])) || (best.got.length > 0 && named.every((p) => placeSaid(kind.sheet[p]) != null || across_(kind.sheet[p])) && best.got.every((p) => !best.headed(p))), missing: named.filter((p) => !best.got.includes(p) && !best.twice.includes(p)), twice: best.twice };
}
/** Whether a sheet is for a piece: at least half the headings one of its kinds names are there, or, where it names none, two of its columns by their words. */
export const fitsPiece = (kinds, places) => kinds.some((k) => { if (Object.keys(k.sheet ?? {}).length) { const h = headingsOf(k, places); return h.any && h.found * 2 >= h.named; } const h = headingsOf({ ...k, sheet: Object.fromEntries(Object.keys(k.properties).map((p) => [p, inWords(p)])) }, places); return h.found > 1; });

/** Of the sheets put in Hubris, those this piece is for: one that another of their pieces names more of the columns of is that one's to answer for. */
export function sheetsFor(manifest, others, sheets) {
  const most = (m, places) => Math.max(0, ...m.adds.filter((k) => Object.keys(k.sheet ?? {}).length).map((k) => headingsOf(k, places)).filter((h) => h.any && h.found * 2 >= h.named).map((h) => h.found)), names = manifest.adds.some((k) => Object.keys(k.sheet ?? {}).length);
  return sheets.filter((s) => { try { const places = placesOf(s.sheets), its = most(manifest, places); return (names ? its > 0 : fitsPiece(manifest.adds, places)) && !others.some((m) => most(m, places) > its); } catch { return false; } });
}

// ── what the owner's Claude is told of a sheet ──
const HOLDS = { text: "words", number: "a number", date: "a day", "yes/no": "yes or no" };
/** Whether a column is of times: a day and a clock time in one box, on nearly every line. A day kept with midnight beside it is only a day. */
const timed = (values) => { const way = dayFirst(values.map((v) => v.replace(CLOCK, "").trim())), at = values.map((v) => timeIn(v, "UTC", way).v).filter(Boolean); return at.length >= values.length * 0.8 && at.some((v) => v.slice(11, 16) !== "00:00"); };
const plain = (s, max = 80) => String(s).replace(/\s+/g, " ").trim().slice(0, max);
/** One table: its headings, what each column holds, on how many lines, and the words of one that is plainly a short list. Never another value. */
/** "done 2/20" in a column of days: how many say a word first, where with the words off it is one. */
const wordedDays = (values) => { const off = values.map((v) => (dayIn(v, null) ? v : dayAfter(v)?.rest ?? v)), many = off.filter((v, i) => v !== values[i]).length; return many && off.filter((v) => dayIn(v, null) || halfDay(v, { years: ["2024"] })).length >= values.length * 0.8 ? { off, many } : null; };
/** Of a column of days: the lines that say a year and those that don't, where there are any of these. */
const yearsOf = (cells) => { const day = (v) => (dayIn(v, null) ? v : dayAfter(v)?.rest ?? v), less = cells.filter((c) => c.v && !dayIn(day(c.v), null) && (halfDay(day(c.v), { years: ["2024"] })?.day || /has no year|could be a day/.test(halfDay(day(c.v), { years: ["2024"] })?.say ?? ""))); return less.length ? { yearless: less.map((c) => c.line), whole: cells.filter((c) => c.v && dayIn(day(c.v), null)).map((c) => c.line) } : {}; };
/** "12/14" and "Jun 5" among days that say their year: a column of days. By itself "3/4" may as well be a size, so one of them has to say it is a day. */
const yearlessDays = (values) => values.some((v) => (dayIn(v, null) ? true : /[a-z]/i.test(v) && Boolean(halfDay(v, { years: ["2024"] })))) && values.filter((v) => dayIn(v, null) || halfDay(v, { years: ["2024"] })).length >= values.length * 0.8;
export function shapeOfTable(table, map) {
  const width = Math.max(table.heads.length, ...table.body.map((r) => r.cells.length)), body = table.body;
  const columns = Array.from({ length: width }, (_, i) => {
    const heading = plain(table.heads[i] ?? ""), values = body.map((r) => r.cells[i] ?? "").filter((v) => v && !NOTHING.test(v));
    if (!values.length) return { heading, i, on: 0 };
    const days = wordedDays(values), is = days || yearlessDays(values) ? { type: "date" } : kindOfValues(heading, values, map), to = is.type.startsWith("to:") ? is.type.slice(3) : null, set = new Set(values.map(fold)), list = is.type === "choices" ? is.choices : null, some = is.type === "date" ? values.filter((v) => stampOf(dayIn(v, null), v)).length : 0;
    return { heading, i, on: values.length, holds: to ? `the names of ${map.kinds[to].plural.toLowerCase()} on the map (kind ${to})` : list ? "one of a short list" : timed(values) ? "a day and a time" : days ? `a day, with a word before it on ${count(days.many, "line")} (\"done 2/20\" is read as the day, and the words stay in as_written)` : is.type === "date" && some ? `a day, with a time on ${count(some, "line")} (type time holds both; type date keeps the time in as_written)` : HOLDS[is.type], unit: is.unit || null, money: headsMoney(heading, values), list, long: list || is.type !== "text" ? 0 : Math.max(...values.map((v) => v.length)), different: set.size === values.length && values.length > 2, odd: is.odd ? values.filter((v) => is.odd.includes(v)).length : 0, ...yearsOf(is.type === "date" ? body.map((r) => ({ line: r.line, v: r.cells[i] ?? "" })) : []) };
  });
  return { lines: body.length, from: spanOf(table).from, columns };
}
/** One sheet that can't be read never stops the rest: it is named, and what went wrong is in our log. */
export function apart(s, read) { try { return read(); } catch (err) { console.error(`sheet: ${err?.message ?? err}`); return `${plain(s.name)}: Hubricon can't read this spreadsheet yet, so nothing is said of it here. Everything else still holds.`; } }
/** The boxes that don't belong with the rest of their column, on each table of the sheets put in Hubris, by the line of the sheet they stand on. */
export function oddOf(handed) {
  const one = (s) => { try { return placesOf(s.sheets).filter((p) => !p.one && !p.all).flatMap((p) => oddAt(p).map((o) => ({ sheet: s.name, id: s.id, tab: s.sheets.length > 1 ? p.tab : null, ...o }))); } catch (err) { console.error(`sheet: ${err?.message ?? err}`); return []; } };
  return handed.flatMap(one);
}
const readSo = (t) => (t.reads === "columns" || (!t.reads && !t.from && looksTurned(t)) ? turnedOf(t) : null) ?? (t.reads === "lines" ? null : gridOf(t, { asked: t.reads === "boxes" })) ?? t;
function oddAt(p) { const t = readSo(p.table); return oddIn(t, marksFor(t, p.marks)).map(({ line, heading, i, words, why }) => ({ line: t.from?.get(line)?.line ?? (t.way ? null : line), where: t.way ? t.from.get(line).said : `line ${n(line)}`, heading: i == null ? null : heading ?? (t.way ? null : `column ${i + 1}`), words: words.slice(0, 200), why })); }
export function shapeText(handed, map) {
  if (!handed.length) return "";
  const one = (c, lines) => (!c.on ? `- ${c.heading ? JSON.stringify(c.heading) : `column ${c.i + 1}, with no heading`}: nothing under it` : `- ${c.heading ? JSON.stringify(c.heading) : `column ${c.i + 1}, with no heading`}: ${c.holds}${c.unit ? ` (${plain(c.unit, 20)})` : c.money ? " (its heading says money: give it a currency for its unit)" : ""}${c.list ? `: ${c.list.map((x) => JSON.stringify(plain(x, 40))).join(", ")}` : ""}${c.on < lines ? `, on ${n(c.on)} of ${n(lines)} lines` : ""}${c.long > 24 ? `, the longest ${c.long} characters` : ""}${c.different ? ", different on every line" : ""}${c.odd ? `; ${n(c.odd)} can't be read that way` : ""}${c.yearless ? `; ${n(c.yearless.length)} of ${n(c.yearless.length + c.whole.length)} say no year, and ${c.whole.length ? `${linesSaid(c.whole)} ${c.whole.length === 1 ? "does" : "do"}` : "none does"}` : ""}`);
  const listed = (t) => { const x = shapeOfTable(t, map); return x.columns.filter((c) => c.on || c.heading).slice(0, 60).map((c) => one(c, x.lines)).join("\n"); }, sortOf = (v) => (/\$/.test(v) ? "money" : /%/.test(v) ? "a percent" : "a number");
  const told = (p) => {
    const lines = p.table, forced = lines.reads, turned = forced === "columns" || (!forced && !lines.from && looksTurned(lines)) ? turnedOf(lines) : null, grid = turned || forced === "lines" ? null : gridOf(lines, { asked: forced === "boxes" }), t = turned ?? (forced === "boxes" ? grid : null) ?? lines, of = countOf(p, t), head = plain(p.name, 120), not = of.rest.length ? `. Not counted: ${andList(of.rest)}` : "", go = settingsAt(p, lines), odd = p.one || p.all ? [] : oddAt(p);
    const what = turned ? `${head}: ${count(of.lines, "entry", "entries")}, one for each column, with the headings down the side` : t === grid && grid ? `${head}: read across, ${count(of.lines, "entry", "entries")}, one for each filled box` : `${head}: ${count(of.lines, "line")}${lines.bare ? ", with no headings" : lines.from ? "" : ` under the headings on line ${lines.head}`}`;
    const sums = p.one || p.all ? [] : sumsOff(t);
    return `${what}${not}${sumsSaid(sums)}\n${listed(t)}${grid && t !== grid ? `\nThe same table read across, as ${count(grid.body.length, "entry", "entries")}, one for each filled box:\n${listed(grid)}` : ""}${go.length ? `\nNot an entry, and something the work goes by: ${go.slice(0, 12).map((g) => `line ${n(g.line)} says ${andList(g.pairs.map((x) => `${JSON.stringify(plain(x.label, 40))} (${sortOf(x.value)})`))}`).join("; ")}. It doesn't come in with the lines. Give it a place in the software and have the owner type it there` : ""}${odd.length ? `\n${odd.length === 1 ? "One box says" : `${n(odd.length)} boxes say`} something the rest of ${odd.length === 1 ? "its" : "their"} column doesn't. The owner meant something by ${odd.length === 1 ? "it" : "each"}, so settle ${odd.length === 1 ? "it" : "each"} in answers.json, "odd": [{ "words": as written, and "how" the software treats it or what you "ask" the owner }]:\n${odd.slice(0, 40).map((o) => `- ${o.where}${o.heading ? `, ${JSON.stringify(plain(o.heading, 60))}` : ""}: ${JSON.stringify(plain(o.words, 120))} ${o.why}`).join("\n")}${odd.length > 40 ? `\n- and ${n(odd.length - 40)} more like them` : ""}` : ""}${lines.unsure?.length ? `\n${count(lines.unsure.length, "line")} with a name alone may be ${lines.unsure.length === 1 ? "a heading" : "headings"} over the lines under ${lines.unsure.length === 1 ? "it" : "them"}. Name "${OVER}" in "sheet" and ${lines.unsure.length === 1 ? "it is" : "they are"} read so; otherwise the owner says, when they bring it in` : ""}`;
  };
  return handed.map((s) => apart(s, () => `${plain(s.name)} (${s.id}), put here ${String(s.at).slice(0, 10)}\n${placesOf(s.sheets).filter((p, _, all) => !(p.table.bare && all.length > 1 && isBlock(p.table))).slice(0, 12).map(told).join("\n")}`)).join("\n\n");
}
/** The owner is told the same on the page (assets/made-sheet.js). */
const sumsSaid = (sums) => (sums.length ? `. Its own ${sums.length === 1 ? "total doesn't" : "totals don't"} add up: ${sums.slice(0, 12).map((x) => `line ${n(x.line)}${x.tab ? ` of ${plain(x.tab, 40)}` : ""} says ${plain(x.says, 24)}${x.column ? ` under ${JSON.stringify(plain(x.column, 40))}` : ""}, and the lines above it come to ${x.adds}`).join("; ")}. Tell the owner which, and don't carry the sheet's figure over` : "");
/** How a handed sheet would come into a piece as it is written, for software_check: counts and headings, never a value. */
const linesSaid = (xs) => (xs.length ? `${xs.length === 1 ? "line" : "lines"} ${xs.slice(0, 40).join(", ")}${xs.length > 40 ? ` and ${n(xs.length - 40)} more` : ""}` : "no line");
export function fitText(look, name, kindName) {
  if (look.say) return null;
  const by = look.props.filter((p) => look.cols[p.id] != null), empty = look.props.filter((p) => look.cols[p.id] == null && !p.key), unused = look.headings.filter((h, i) => !Object.values(look.cols).includes(i) && (!h.bare || h.eg)), odd = new Map(), halves = new Map();
  for (const b of look.blank) odd.set(b.p, (odd.get(b.p) ?? 0) + 1); for (const x of look.half) if (x.v != null) halves.set(x.p, (halves.get(x.p) ?? 0) + 1);
  if (!by.length) return `${plain(name)}: no column of it fits ${kindName}. Say which fills what in "sheet" on that kind, by heading, or by place ("column 7") where it has none.`;
  const off = look.off.length, near = look.off.filter((o) => o.near).length, on = (m) => [...m].map(([p, x]) => `${p} on ${count(x, "line")}`).join(", "), changed = new Set([...look.change, ...look.clear].map((c) => c.line)).size;
  const on_ = look.maybe.filter((m) => m.on).length, parts = [[look.add.length + on_, "to add"], [changed, "to change"], [look.same, "already here and the same"], [look.maybe.length - on_, "that may be a note"], [look.ask.length, "to ask the owner about"], [look.removed.length, "removed here before"], [look.far.length, "with a number far above the rest"], [look.aside.length, "hidden or struck through"], [look.unusable, "that can't be used"]].filter(([x]) => x);
  return `${plain(name)} would fill ${kindName}: ${look.count.boxes ? `${count(look.count.lines, "filled box", "filled boxes")} on ${count(look.count.boxes, "line")}` : look.count.columns ? count(look.count.lines, "column") : count(look.count.lines, "line")}, ${andList(parts.map(([x, w]) => `${n(x)} ${w}`))}.${look.count.rest.length ? ` Not counted: ${andList(look.count.rest)}.` : ""}${look.sums?.length ? `${sumsSaid(look.sums).slice(1)}.` : ""} ${by.map((p) => `${p.id} from ${JSON.stringify(plain(look.headings[look.cols[p.id]].name))}`).join(", ")}.${odd.size ? ` Can't be read, so empty with the words kept in as_written: ${on(odd)}.` : ""}${halves.size ? ` A day or a year was taken, and the words kept in as_written: ${on(halves)}.` : ""}${(look.years ?? []).map((y) => ` ${y.p}: ${n(y.said.length)} of ${n(y.said.length + y.took.length + y.none.length)} dates say a year, on ${linesSaid(y.said)}. ${y.took.length ? `${y.year} was filled in on the others, ${linesSaid(y.took)}${y.later.length ? `, and ${n(y.later.length)} of those now ${y.later.length === 1 ? "falls" : "fall"} after today` : ""}: as_written.${y.p} is set on those and on ${y.timed ? "a day that had a time with it, whose words say its year" : "none that said a year"}. Tell the owner both numbers, and let anything that moves the year touch only those ${y.timed ? `whose as_written.${y.p} says no year` : `with as_written.${y.p}`}.` : `The others are left empty: ${linesSaid(y.none)}.`}`).join("")}${off ? ` ${count(off, "name")} not on the map${near ? `, ${n(near)} of them nearly` : ""}.` : ""}${empty.length ? ` Nothing fills ${empty.map((p) => p.id).join(", ")}.` : ""}${look.settings.length ? ` Not an entry, so it doesn't come in: ${andList([...new Set(look.settings.flatMap((g) => g.pairs.map((x) => JSON.stringify(plain(x.label, 40)))))].slice(0, 8))}. Give it a place of its own.` : ""}${look.repeats ? ` ${kindName}.${look.repeats.p} is the key and says the same on ${count(look.repeats.n, "entry", "entries")} of this sheet, which are left out: give the kind a key of its own that no column fills.` : ""}${unused.length ? ` Not used: ${unused.slice(0, 12).map((h) => JSON.stringify(plain(h.name, 60))).join(", ")}.` : ""}`;
}
