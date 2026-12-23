/**
 * The spreadsheet an owner already keeps, as the first things in a piece of software (docs/build/BUILDER.md, section 9). It comes as text, a sheet
 * at a time, whatever file it was (lib/formats.js opens it in the browser). It is read once to show line by line what would be kept, and again when
 * they say yes; what is kept goes through the bridge's own save (lib/built/bridge.js), so no rule of hub.save is passed by.
 *
 *   tablesOf(text)              the tables on one sheet: a title above is no part of one, and a second one further down is one of its own
 *   placesOf(sheets)            every table of a workbook, in order: { name, table }
 *   lookAt({ ... })             what bringing one in would do, for the owner to read: nothing is kept
 *   keepFrom(look, world)       what they said yes to, saved on the bridge's copy: { said, added, changed }
 *   shapeText(handed, map)      what the owner's Claude is told of a sheet: headings, what each column holds, how many lines. Never a line of it
 *
 * Nothing is guessed. What can't be read is left empty and said, a total or a second page's headings are left out and said, a name that isn't on the
 * map is kept as written and said. Each line is matched to what is already here by the property that names it, or, where the sheet has no such
 * column, by all its words and days together; so a sheet sent again changes and adds, and never doubles. A thing somebody changed here since the
 * sheet last came keeps their change, unless the sheet says something new.
 * Pure: no clock, no storage, no network.
 */
import { needsOf } from "../access.js";
import { dayFirst, fold } from "../ontology.js";
import { headingsAt, kindOfValues } from "../own_kind.js";
import { ABOUT, NOTHING, TOTAL, linesOf, readCell, readSheet, sealOf } from "../own_sheet.js";
import { isTime, timeOf } from "./time.js";
import { CLEAR, OFFER, likeness, nearest, readName } from "../same_item.js";
import { inWords, mayDo, shapeOf } from "./manifest.js";

/** lines: the most one sheet brings in; the rest in characters. */
export const MOST = { lines: 5000, chars: 8_000_000, handed: 5, handed_chars: 3_000_000 };
const n = (x) => x.toLocaleString("en-US"), count = (x, one, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`, cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`), own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k);
const filled = (r) => r.cells.filter(Boolean), figure = (c) => /^[-$(]*\d[\d,./:\s-]*%?\)?$/.test(c);
const same = (a, b) => a === b || (typeof a === "string" && typeof b === "string" && fold(a) === fold(b));

// ── the tables on a sheet ──
/** A heading over two rows ("Last" over "Date" and "By") said on the second: null where the row under the headings is not more of them. */
function twoRows(rows, h) {
  const [a, b, under] = [rows[h], rows[h + 1], rows[h + 2]];
  if (!b || !under || b.line !== a.line + 1 || filled(b).some((c) => /\d/.test(c)) || !filled(under).some((c) => /\d/.test(c))) return null;
  // the second row is headings where the first column says nothing new under its own, or says the same (a box drawn over both)
  if (!a.cells[0] || (b.cells[0] && b.cells[0] !== a.cells[0]) || !under.cells[0] || filled(b).length < 2) return null;
  let over = "";
  return Array.from({ length: Math.max(a.cells.length, b.cells.length) }, (_, i) => { const x = a.cells[i] ?? "", y = b.cells[i] ?? ""; if (x) over = x; return !y || y === x ? x : `${x || over} ${y}`.trim(); });
}
/**
 * Is this row, after a blank line, the headings of another table? Words alone, as a line of the first can be, are not enough: it has to say none of
 * what its columns hold, and to have two of three signs: a title of its own above it, figures or days under a word, another width.
 */
function opensAnother(rows, i, first, title) {
  const row = rows[i], cells = filled(row), under = rows.slice(i + 1, i + 4);
  if (cells.length < 2 || !under.length || cells.some(figure) || first.bare) return false;
  if (row.cells.every((c, k) => c === (first.heads[k] ?? ""))) return false;   // the same headings again, on a second page
  if (row.cells.some((c, k) => c && first.body.some((r) => fold(r.cells[k]) === fold(c)))) return false;
  const signs = [title, row.cells.some((c, k) => c && under.some((r) => figure(r.cells[k] ?? ""))), cells.length !== first.heads.filter(Boolean).length];
  return signs.filter(Boolean).length > 1 && new Set(cells.map(fold)).size === cells.length;
}
export function tablesOf(text) {
  const lines = linesOf(text), out = [];
  const start = (rows, title) => {
    const at = rows.length > 1 ? headingsAt(rows) : -1, two = at >= 0 ? twoRows(rows, at) : null, bare = at < 0, top = bare ? 0 : at + (two ? 2 : 1);
    const above = bare ? [] : rows.slice(0, at), heads = bare ? [] : two ?? rows[at].cells;
    out.push({ title, bare, heads, head: bare ? null : rows[at + (two ? 1 : 0)].line, above, body: rows.slice(top) });
  };
  if (!lines.length) return out;
  let i = 0, waiting = [];   // a line or two above the first table: what the sheet is, for when
  for (let k = 1; k <= lines.length; k += 1) {
    if (k < lines.length && lines[k].line === lines[k - 1].line + 1) continue;
    let block = lines.slice(i, k); i = k;
    const last = out.at(-1);
    if (!last) { const wide = block.some((r) => filled(r).length > 1) || lines.every((r) => filled(r).length < 2); if (wide || k === lines.length) start([...waiting, ...block], null); else waiting = [...waiting, ...block]; continue; }
    // headings by themselves, and their lines after a blank one
    if (!last.body.length && !last.bare) { last.body.push(...block); continue; }
    const titled = block.length > 1 && filled(block[0]).length === 1 && !figure(filled(block[0])[0]) && !ABOUT.test(filled(block[0])[0]), at = titled ? 1 : 0;
    if (opensAnother(block, at, last, titled)) { start(block.slice(at), titled ? filled(block[0])[0] : null); if (titled) out.at(-1).above.unshift(block[0]); } else last.body.push(...block);
  }
  return out.filter((t) => t.body.length);
}
const spanOf = (t) => ({ from: t.head ?? t.body[0].line, to: t.body.at(-1).line });
export const placesOf = (sheets) => sheets.flatMap(({ name, text }, i) => { const ts = tablesOf(text); return ts.map((table) => ({ sheet: i, table, others: ts.filter((x) => x !== table), name: [name, ts.length > 1 ? `${table.title ? `${table.title}, ` : ""}lines ${spanOf(table).from} to ${spanOf(table).to}` : ""].filter(Boolean).join(": ") || "This sheet" })); });

// ── one table read for one kind ──
const quoted = (c) => `"${String(c ?? "").replace(/\s+/g, " ").replace(/"/g, '""')}"`;
/** The table alone as text, each line where it stood, so what is said of line 14 is line 14 of the owner's sheet. mark: a last column that names each line. */
function textOf(t, width, mark) {
  const rows = [], push = t.bare ? 1 : 0, wide = (cells, end) => [...Array.from({ length: width }, (_, i) => cells[i] ?? ""), ...(mark ? [end] : [])].map(quoted).join(",");
  rows[(t.head ?? 0) + push - 1] = wide(t.bare ? Array.from({ length: width }, (_, i) => `Column ${i + 1}`) : t.heads, mark);
  for (const r of t.body) rows[r.line + push - 1] = wide(r.cells, `${mark} ${r.line}`);
  return Array.from(rows, (x) => x ?? "").join("\n");
}
const MARK = "\u2063line";   // a heading no sheet has

/** What names things of another kind on the map, as this person may see it: the item's own name for a code, and what is nearly it. */
function namesIn({ map, shape, seat, entries }) {
  const near = new Map(), titles = new Map(), hid = (to) => needsOf(to, null, shape).some((x) => !seat[x]);
  const titlesOf = (to) => { if (!titles.has(to)) titles.set(to, new Map(hid(to) ? [] : shape.kinds[to].built ? entries.filter((e) => e.kind === to).map((e) => [fold(e.name), e.name]) : map.things(to).map((x) => [fold(x._title), x._title]))); return titles.get(to); };
  return {
    find(to, v) { const hit = titlesOf(to).get(fold(v)); if (hit || to !== "item" || hid(to)) return hit ?? null; const key = map.itemByName(v); return (key && map.get("item", key)?._title) ?? null; },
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

function readTable(t, kind, shape, names, picks, zone) {
  const width = Math.max(t.heads.length, ...t.body.map((r) => r.cells.length)), left = t.above.map((r) => ({ line: r.line, say: `is above the headings: ${filled(r).join(", ").slice(0, 80)}` })), body = [];
  for (const r of t.body) {
    if (filled(r).some((c) => TOTAL.test(c))) left.push({ line: r.line, say: "is a total" });
    else if (!t.bare && t.heads.some(Boolean) && t.heads.every((h, i) => (r.cells[i] ?? "") === h)) left.push({ line: r.line, say: "is the headings again" });
    else body.push(r);
  }
  const heads = Array.from({ length: width }, (_, i) => (t.bare ? "" : t.heads[i] ?? "")), at = (h) => { const is = heads.flatMap((x, i) => (x && fold(x) === fold(h) ? [i] : [])); return is.length === 1 ? is[0] : null; };
  const def = { own: true, name: kind.name, plural: kind.plural, keyProp: kind.key, fields: Object.fromEntries(Object.entries(kind.properties).map(([p, f]) => [p, f.type === "time" ? { ...f, type: "text" } : f])), required: [], longest: 4000, choices: Object.fromEntries(Object.entries(kind.properties).filter(([, f]) => f.choices).map(([p, f]) => [p, f.choices])) }, links = kind.links ?? {};
  const ont = { kinds: { ...Object.fromEntries(Object.values(links).map((to) => [to, { name: shape.kinds[to].name }])), [kind.id]: def }, links: Object.fromEntries(Object.entries(links).map(([p, to]) => [`${kind.id}__${p}`, { to }])),
    itemByName: (v) => v, get: (to, v) => (to === kind.id || v == null ? null : ((x) => ({ _title: x, item: x }))(names.find(to, v) ?? v)), things: () => [] };
  // the headings the piece was written to, then what the headings say by themselves, then what the owner picked
  const told = Object.fromEntries(Object.entries(kind.sheet ?? {}).map(([p, h]) => [p, at(h)]).filter(([, i]) => i != null).map(([p, i]) => [p, String(i)]));
  const asked = picks ? Object.fromEntries(Object.keys(kind.properties).map((p) => [p, picks[p] ?? ""])) : told, table = { ...t, body };
  for (const [p, f] of Object.entries(kind.properties)) if (f.numbered) asked[p] = "";   // Hubricon gives those (lib/built/bridge.js)
  const ask = (more) => readSheet(textOf(table, width, MARK), kind.id, ont, { picks: { ...asked, ...more }, head: (t.head ?? 0) + (t.bare ? 1 : 0) });
  let got = body.length ? ask({}) : { cols: {}, add: [], maybe: [], blank: [], left: [], notes: [] };
  const cols = { ...got.cols }, keyed = cols[kind.key] != null;
  if (body.length && !keyed) got = ask({ [kind.key]: String(width) });
  const off = t.bare ? 1 : 0, back = (xs) => xs.map((x) => ({ ...x, line: x.line - off })), first = new Map(body.map((r) => [r.line, filled(r)[0] ?? ""])), rows = [...back(got.add ?? []), ...back(got.maybe ?? [])].sort((a, b) => a.line - b.line);
  if (!keyed) for (const r of rows) delete r.row[kind.key];
  const times = Object.keys(cols).filter((p) => kind.properties[p]?.type === "time"), cant = [];
  for (const p of times) { const way = dayFirst(rows.map((r) => String(r.row[p] ?? "").replace(CLOCK, "").trim())); for (const r of rows) if (r.row[p] != null) { const v = timeIn(String(r.row[p]), zone, way); if (v.v) r.row[p] = v.v; else { cant.push({ line: r.line, p, given: String(r.row[p]), say: v.say }); delete r.row[p]; } } }
  const eg = (i) => body.map((r) => r.cells[i]).find((c) => c && !NOTHING.test(c)) ?? "";
  return { cols, keyed, rows, first, blank: [...back(got.blank ?? []), ...cant].sort((a, b) => a.line - b.line), left: [...left, ...back(got.left ?? [])].sort((a, b) => a.line - b.line), notes: got.notes ?? [], over: got.over ?? 0, maybe: new Set(back(got.maybe ?? []).map((r) => r.line)), headings: heads.map((h, i) => ({ name: h || `Column ${i + 1}, no heading`, eg: eg(i).slice(0, 40), bare: !h })), lines: body.length };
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
    if (s.what === "clear") trying = [];
    if (s.what === "on") { const kept = new Set(s.changes.map((c) => `${c.kind}/${c.key}`)); for (const t of trying) { const changes = t.changes.filter((c) => kept.has(`${c.kind}/${c.key}`)); if (changes.length) real.push({ ...t, changes, only: kept }); } trying = []; }
  }
  return [...(alone ? [] : real), ...(tried ? trying : [])].filter((s) => !gone.has(s.id)).reverse();
}

/** The kinds of a piece this person may fill from a sheet: what it brought, where hub.save would let them add. */
export const fillable = (manifest, seat) => manifest.adds.filter((k) => !mayDo(manifest, seat, "add", k.id));

/**
 * places: placesOf(sheets). entries: what stands now, of every kind pieces brought. saves: the piece's saves, newest first. picks: { property: column }
 * the owner chose, "" for none; near: use the map's own name for those nearly on it; change, maybe: their ticks. draft: what was brought into it counts too.
 */
export function lookAt({ places, which = null, kind: kid = null, picks = null, near = false, bare = false, maybe = false, change = true, map, seat, manifest, others = [], entries, saves = [], draft = false, zone = "America/Chicago" }) {
  // money this person isn't shown is no part of the kind from here on: it is never read, held against anything, counted or said
  const shape = shapeOf(map, [...others, manifest]), whole = fillable(manifest, seat), hidden = (k) => Object.keys(k.properties).filter((p) => shape.hides(seat, k.id, p));
  const kinds = whole.map((k) => { const off = new Set(hidden(k)), less = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([p]) => !off.has(p))); return off.size ? { ...k, properties: less(k.properties), sheet: less(k.sheet) } : k; }), names = namesIn({ map, shape, seat, entries });
  if (!kinds.length) return { say: "Nothing in this one is filled from a spreadsheet by your role." };
  if (!places.length) return { say: "There are no lines in that sheet." };
  const all = (k) => places.map((p) => (Number.isInteger(which) && places[which] !== p ? null : readTable(bare ? noHeads(p.table) : p.table, k, shape, names, null, zone)));
  // the kind and the table that fit each other best: the most columns, then the longest
  let best = null;
  for (const k of kid ? kinds.filter((x) => x.id === kid) : kinds) all(k).forEach((r, i) => { if (!r) return; const fit = Object.keys(r.cols).length; if (!best || fit > best.fit || (fit === best.fit && r.lines > best.r.lines)) best = { k, i, r, fit }; });
  if (!best) return { say: "This one doesn't keep that any more." };
  const { k: kind, i: at } = best, table = bare ? noHeads(places[at].table) : places[at].table, r = picks ? readTable(table, kind, shape, names, picks, zone) : best.r, links = kind.links ?? {}, F = kind.properties, notes = [...r.notes];
  const props = Object.keys(F).filter((p) => r.cols[p] != null), things = (x) => count(x, kind.name.toLowerCase(), kind.plural.toLowerCase());
  const out = { places: places.map((p) => p.name), which: at, kind: kind.id, kinds: kinds.map((k) => ({ id: k.id, name: k.plural })), one: kind.name.toLowerCase(), many: kind.plural.toLowerCase(), headings: r.headings, cols: r.cols, bare: table.bare,
    props: Object.entries(F).filter(([, f]) => !f.numbered).map(([p, f]) => ({ id: p, name: cap(inWords(p)), type: f.type, unit: f.unit ?? null, key: p === kind.key })), lines: r.lines, left: r.left, blank: [], add: [], maybe: [], change: [], same: 0, stays: [], off: [], notes, seal: "" };
  for (const x of places[at].others) out.left.push({ line: spanOf(x).from, to: spanOf(x).to, say: `${spanOf(x).from === spanOf(x).to ? "is" : "are"} another table${x.title ? `, ${x.title}` : ""}` });
  const shut_ = whole.find((k) => k.id === kind.id), off_ = hidden(shut_);
  if (off_.length && !table.bare) { const cols = readTable({ ...table, body: table.body.slice(0, 20) }, shut_, shape, names, null, zone).cols; for (const p of off_) if (cols[p] != null) notes.push(`The column ${r.headings[cols[p]].name} is left out: your role isn't shown the ${inWords(p)} of ${kind.plural.toLowerCase()}.`); }
  if (!props.length) return { ...out, asks: true };
  if (!table.bare && Object.keys(r.cols).length < 2) notes.push(`Line ${n(table.head)} was read as the headings: ${table.heads.filter(Boolean).slice(0, 6).join(", ")}.`);

  // a word that isn't one of the choices says which, once, and what to do about it
  const unlisted = new Map();
  for (const b of r.blank) { out.blank.push({ line: b.line, p: inWords(b.p), given: b.given, say: b.say }); if (F[b.p].choices) (unlisted.get(b.p) ?? unlisted.set(b.p, new Map()).get(b.p)).set(fold(b.given), b.given); }
  for (const [p, xs] of unlisted) notes.push(`${andList([...xs.values()].slice(0, 5).map((x) => `"${x}"`))} ${xs.size === 1 ? "isn't" : "aren't"} on the list for ${inWords(p)}. Your Claude can add ${xs.size === 1 ? "it" : "them"}.`);

  // names that are not on the map stay as written; one that is nearly one there is offered, and used only on their tick
  const nearly = new Map();
  for (const x of r.rows) for (const [p, to] of Object.entries(links)) {
    const v = x.row[p]; if (v == null || names.find(to, v)) continue;
    const id = `${p} ${fold(v)}`; if (!nearly.has(id)) nearly.set(id, names.nearly(to, v));
    const is = nearly.get(id); out.off.push({ line: x.line, p: inWords(p), given: v, of: shape.kinds[to].name.toLowerCase(), near: is });
    if (is && near) { x.raw ??= { ...x.row }; x.row[p] = is; }   // raw: as the sheet has it, which is what the next one is held against
  }
  out.near = near; const seenAs = (p, v) => (own(links, p) && typeof v === "string" ? names.find(links[p], v) ?? nearly.get(`${p} ${fold(v)}`) ?? v : v);
  // two ways of writing one name inside the sheet
  for (const p of new Set([...Object.keys(links), kind.key])) { const xs = [...new Map(r.rows.filter((x) => x.row[p] != null && (p === kind.key || !names.find(links[p], x.row[p]))).map((x) => [fold(x.row[p]), x.row[p]])).values()]; if (xs.length > 150) continue; const read = xs.map(readName); let said = 0; read.forEach((x, i) => read.slice(i + 1).forEach((y) => { if (said < 5 && likeness(x, y) >= 0.8) { said += 1; notes.push(`"${x.name}" and "${y.name}" read alike. Both are kept as written.`); } })); }

  // ── which one here each line is ──
  const telling = r.keyed ? [kind.key] : (() => { const words = props.filter((p) => (F[p].type === "text" && !F[p].choices) || F[p].type === "date" || F[p].type === "time"); return words.length ? words : props.filter((p) => !entries.some((e) => e.kind === kind.id && shape.hides(seat, kind.id, p, e))); })();
  const idOf = (row, twin) => { const vs = telling.map((p) => row?.[p] ?? null); if (vs.every((v) => v == null)) return null; const base = JSON.stringify(vs.map((v, i) => (typeof v === "string" ? fold(seenAs(telling[i], v)) : v))); if (!twin) return base; const k = (twin.get(base) ?? 0) + 1; twin.set(base, k); return `${base}#${k}`; };
  for (const [p, f] of Object.entries(F)) if (f.numbered) notes.push(`Hubricon gives each ${kind.name.toLowerCase()} its ${inWords(p)}, so no column of the sheet is used for that.`);
  if (!r.keyed) notes.push(`${F[kind.key].numbered ? "" : `No column is the ${inWords(kind.key)}, so Hubricon names each one. `}A line is told from another by its ${andList(telling.map(inWords))}.`);
  const mine = entries.filter((e) => e.kind === kind.id), before = saidBefore(saves, kind.id, draft), bySheet = new Map(), byNow = new Map(), a = new Map(), b = new Map();
  for (const e of mine) { const s = before.get(e.key), x = s ? idOf(s, a) : null; if (x) bySheet.set(x, e); }
  for (const e of mine) { const x = idOf(e.row, b); if (x) byNow.set(x, e); }
  const met = new Set(), twins = new Map(), late = [], seen = [], twinLines = [], cant = new Set(), shut = new Set(), dark = new Map(); let held = 0;
  // entered while this could see a cost or a price: hidden on that one alone, so what the sheet says of it is dropped before it is looked at
  const lit = (e, row) => { const off = props.filter((p) => shape.hides(seat, kind.id, p, e)); if (!off.length) return row; for (const p of off) if (own(row, p)) dark.set(p, (dark.get(p) ?? 0) + 1); return Object.fromEntries(Object.entries(row).filter(([p]) => !off.includes(p))); };
  const lined = [];
  for (const x of r.rows) {
    const id = idOf(x.row, twins); if (!id) { out.left.push({ line: x.line, say: Object.keys(x.row).length ? `has only its ${andList(Object.keys(x.row).map(inWords))}, so there is no telling which ${kind.name.toLowerCase()} it is` : "has nothing in the columns that are used" }); continue; }
    if (!r.keyed && !id.endsWith("#1")) twinLines.push(x.line);
    lined.push({ ...x, id });
  }
  // everything a sheet named before is met first, so a line is never taken for another that was renamed or moved here since
  for (const x of lined) { const e = bySheet.get(x.id); if (e && !met.has(e.key)) { x.is = e; met.add(e.key); } }
  for (const x of lined) if (!x.is) { const e = byNow.get(x.id); if (e && !met.has(e.key)) { x.is = e; met.add(e.key); } }
  for (const x of lined) {
    if (!x.is) { (r.maybe.has(x.line) || (!r.keyed && ABOUT.test(r.first.get(x.line) ?? "")) ? out.maybe : out.add).push({ line: x.line, row: x.row, ...(x.raw ? { raw: x.raw } : {}) }); continue; }
    const e = x.is, s = before.get(e.key), values = [], row = lit(e, x.row), kept = lit(e, x.raw ?? {});
    for (const [p, v] of Object.entries(row)) {
      if (same(e.row[p] ?? null, v)) continue;
      if (s && own(s, p) && same(s[p], (x.raw ?? x.row)[p]) && !(x.raw && x.raw[p] !== v)) { if (own(links, p) && same(e.row[p] ?? null, seenAs(p, v))) continue; late.push({ title: e.name, p: inWords(p), now: e.row[p] ?? null, type: F[p].type, unit: F[p].unit ?? null }); continue; }   // the sheet says what it said; somebody changed it here
      // signed, and so closed: hub.save would refuse it, and the rest of the sheet with it
      if (Object.values(e.signed ?? {}).some((g) => g.locks === true || (Array.isArray(g.locks) && g.locks.includes(p)))) { shut.add(e.name); continue; }
      if (mayDo(manifest, seat, "edit", kind.id, [p])) { cant.add(p); held += 1; continue; }
      values.push({ p, was: e.row[p] ?? null, now: v });
    }
    if (values.length) out.change.push({ line: x.line, key: e.key, title: e.name, values, row: x.raw ? kept : row }); else { out.same += 1; seen.push({ key: e.key, row: x.raw ? kept : row }); }
  }
  out.stays = late;
  if (twinLines.length) notes.push(`${twinLines.length === 1 ? `Line ${n(twinLines[0])} says` : `Lines ${andList(twinLines.slice(0, 8).map(n))}${twinLines.length > 8 ? ` and ${n(twinLines.length - 8)} more` : ""} say`} the same ${andList(telling.map(inWords))} as a line above. Each is kept as one of its own.`);
  for (const [p, many] of dark) notes.push(`The ${inWords(p)} of ${things(many)} isn't shown to your role, so what the sheet says of it is left out.`);
  if (shut.size) notes.push(`${andList([...shut].slice(0, 8))}${shut.size > 8 ? ` and ${n(shut.size - 8)} more` : ""} ${shut.size === 1 ? "is" : "are"} signed, so what this sheet changes there isn't kept.`);
  if (held) notes.push(`This one doesn't change the ${andList([...cant].map(inWords))} of ${kind.plural.toLowerCase()} already here, so ${held === 1 ? "that one stays" : `those ${n(held)} stay`} as ${held === 1 ? "it is" : "they are"}.`);
  const missing = [...before.keys()].filter((key) => !met.has(key) && mine.some((e) => e.key === key)).length;
  if (missing) notes.push(`${cap(things(missing))} from a sheet before ${missing === 1 ? "isn't" : "aren't"} in this one. ${missing === 1 ? "It stays" : "They stay"} as ${missing === 1 ? "it is" : "they are"}.`);
  if (r.over) notes.push(`Only the first ${n(MOST.lines)} lines come in at once. ${cap(count(r.over, "more line"))} ${r.over === 1 ? "is" : "are"} left: send ${r.over === 1 ? "it" : "them"} as another sheet.`);
  out.left.sort((x, y) => x.line - y.line);
  return { ...out, change_on: change, maybe_on: maybe, seen, seal: sealOf([kind.id, out.add, out.maybe, out.change, out.stays.length]) };
}
const noHeads = (t) => (t.bare ? t : { ...t, bare: true, head: null, heads: [], above: t.above, body: [{ line: t.head, cells: t.heads }, ...t.body] });

/** The lines they said yes to, saved on the bridge's own copy, fifty at a time as hub.save takes them. A rule that refuses one refuses them all. */
export function keepFrom(look, world, { change = true, maybe = false } = {}) {
  const adds = [...look.add, ...(maybe ? look.maybe : [])].sort((a, b) => a.line - b.line), changes = change ? look.change : [], said = {}, put = (batch) => world.save(batch).rows;
  for (let i = 0; i < adds.length; i += 50) { const some = adds.slice(i, i + 50); put(some.map(({ row }) => ({ do: "add", kind: look.kind, values: row }))).forEach((r, k) => { said[r.key] = some[k].raw ?? some[k].row; }); }
  for (let i = 0; i < changes.length; i += 50) put(changes.slice(i, i + 50).map((c) => ({ do: "edit", kind: look.kind, key: c.key, was: Object.fromEntries(c.values.map((v) => [v.p, v.was])), values: Object.fromEntries(c.values.map((v) => [v.p, v.now])) })));
  // what the sheet said of each, whether or not it changed anything: how the next one knows what was changed here since
  for (const c of [...changes, ...look.seen]) said[c.key] = c.row;
  return { said, added: adds.length, changed: changes.length };
}

// ── what the owner's Claude is told of a sheet ──
const HOLDS = { text: "words", number: "a number", date: "a day", "yes/no": "yes or no" };
/** Whether a column is of times: a day and a clock time in one box, on nearly every line. A day kept with midnight beside it is only a day. */
const timed = (values) => { const way = dayFirst(values.map((v) => v.replace(CLOCK, "").trim())), at = values.map((v) => timeIn(v, "UTC", way).v).filter(Boolean); return at.length >= values.length * 0.8 && at.some((v) => v.slice(11, 16) !== "00:00"); };
const plain = (s, max = 80) => String(s).replace(/\s+/g, " ").trim().slice(0, max);
/** One table: its headings, what each column holds, on how many lines, and the words of one that is plainly a short list. Never another value. */
export function shapeOfTable(table, map) {
  const width = Math.max(table.heads.length, ...table.body.map((r) => r.cells.length)), body = table.body.filter((r) => !filled(r).some((c) => TOTAL.test(c)) && !(filled(r).length === 1 && width > 1) && !ABOUT.test(filled(r)[0]));
  const columns = Array.from({ length: width }, (_, i) => {
    const heading = plain(table.heads[i] ?? ""), values = body.map((r) => r.cells[i] ?? "").filter((v) => v && !NOTHING.test(v));
    if (!values.length) return { heading, i, on: 0 };
    const is = kindOfValues(heading, values, map), to = is.type.startsWith("to:") ? is.type.slice(3) : null, set = new Set(values.map(fold)), list = is.type === "choices" ? is.choices : null;
    return { heading, i, on: values.length, holds: to ? `the names of ${map.kinds[to].plural.toLowerCase()} on the map (kind ${to})` : list ? "one of a short list" : timed(values) ? "a day and a time" : HOLDS[is.type], unit: is.unit || null, list, different: set.size === values.length && values.length > 2, odd: is.odd ? values.filter((v) => is.odd.includes(v)).length : 0 };
  });
  return { lines: body.length, from: spanOf(table).from, columns };
}
export function shapeText(handed, map) {
  if (!handed.length) return "";
  const one = (c, lines) => (!c.on ? `- ${c.heading ? JSON.stringify(c.heading) : `column ${c.i + 1}, with no heading`}: nothing under it` : `- ${c.heading ? JSON.stringify(c.heading) : `column ${c.i + 1}, with no heading`}: ${c.holds}${c.unit ? ` (${plain(c.unit, 20)})` : ""}${c.list ? `: ${c.list.map((x) => JSON.stringify(plain(x, 40))).join(", ")}` : ""}${c.on < lines ? `, on ${n(c.on)} of ${n(lines)} lines` : ""}${c.different ? ", different on every line" : ""}${c.odd ? `; ${n(c.odd)} can't be read that way` : ""}`);
  return handed.map((s) => `${plain(s.name)} (${s.id}), put here ${String(s.at).slice(0, 10)}\n${placesOf(s.sheets).slice(0, 12).map((p) => { const t = shapeOfTable(p.table, map); return `${plain(p.name, 120)}: ${count(t.lines, "line")}${p.table.bare ? ", with no headings" : ` under the headings on line ${p.table.head}`}\n${t.columns.slice(0, 60).map((c) => one(c, t.lines)).join("\n")}`; }).join("\n")}`).join("\n\n");
}
/** How a handed sheet would come into a piece as it is written, for software_check: counts and headings, never a value. */
export function fitText(look, name, kindName) {
  if (look.say) return null;
  const by = look.props.filter((p) => look.cols[p.id] != null), empty = look.props.filter((p) => look.cols[p.id] == null && !p.key), unused = look.headings.filter((h, i) => !Object.values(look.cols).includes(i) && !h.bare), odd = new Map();
  for (const b of look.blank) odd.set(b.p, (odd.get(b.p) ?? 0) + 1);
  if (!by.length) return `${plain(name)}: no column of it fits ${kindName}. Say which fills what in "sheet" on that kind, by heading.`;
  const off = look.off.length, near = look.off.filter((o) => o.near).length;
  return `${plain(name)} would fill ${kindName}: ${n(look.add.length)} to add${look.change.length ? `, ${n(look.change.length)} to change` : ""}, ${count(look.left.length, "line")} left out. ${by.map((p) => `${p.id} from ${JSON.stringify(plain(look.headings[look.cols[p.id]].name))}`).join(", ")}.${odd.size ? ` Can't be read: ${[...odd].map(([p, x]) => `${p} on ${count(x, "line")}`).join(", ")}.` : ""}${off ? ` ${count(off, "name")} not on the map${near ? `, ${n(near)} of them nearly` : ""}.` : ""}${empty.length ? ` Nothing fills ${empty.map((p) => p.id).join(", ")}.` : ""}${unused.length ? ` Not used: ${unused.slice(0, 12).map((h) => JSON.stringify(plain(h.name, 60))).join(", ")}.` : ""}`;
}
