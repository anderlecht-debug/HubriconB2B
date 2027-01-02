/**
 * What a drop of files brought (lib/pile.js), kept in the business's setup, and taken back out in one press (docs/build/ONTOLOGY.md, "Everything at once").
 *
 * A list of their own becomes a kind on the map (setup.kinds), its lines the things on it (setup.entered), as one typed in or read from a single sheet does
 * (lib/own_sheet.js), so everything that works on those works on these. Sent again, a list updates its own things: a box says what the newer file says only
 * where it still says what the older file said. What was typed or changed in Hubricon since stays, and is said. Capitals and spaces alone are no change.
 *
 * A newer copy of the same whole sheet (wholeOf) is the truth about its own lines: a box empty in it, in a column it still has, is empty here, told like any other
 * change; a line it no longer has comes off and waits whole in setup.taken_out ({ row, at, by, file, i }), said by name and put back in one press. A part of a list,
 * or a file of other lines, takes nothing off and empties nothing, and what isn't in it is said. Never taken off: what was typed in, put back by hand (row._put),
 * changed here since, or brought by another file. A box that couldn't be read is no empty one.
 * Sent by somebody who may not take a line out (stays), the same copy adds lines and changes what differs, takes nothing off and empties nothing, and says so (kept).
 *
 *   setup.pile   { [kind]: { name, plural, noun, by, cols: [{ heading, said, p }], heads, files: [name], tabs: { [file]: [tab] }, day, color_over } }, how each list was read, for the next file of it: tabs, which of a file's it stands on, day, when it last came in; color_over, that a color on it says a line is over
 *   setup.own_sheets[kind]   beside added and changed: out, the lines it took off; again, those it brought back, as they waited; rows, { [key]: [line, sheet, _is] } as they were, so
 *                            the whole of it comes back out
 *   row._wrote   { [property]: words }, what a box said that is no day or number ("ASAP"), while the box is empty: shown in its place (lib/ontology_page.js), and brought into software as it was written. Beside a day,
 *                the time its box said with it ("2026-04-09 19:40", lib/day_time.js), which counts while the box still says that day: another time on the same day is a change, and is told as one
 *   row._is      four letters a column of `cols`, a mark of what the file said there, so a change by hand can be told from the file's own word
 *   setup.drop   the last drop: { at, files, kinds, made, known, asks, sheets, answers }; one at a time, the next takes its place
 *
 *   keepLists(setup, kinds, { at, day, by, stays })    -> { setup, did: [{ kind, name, ids, added, changed, stayed, left, notes, off, kept }] }. stays(kind): whether whoever sent it may not take its
 *                                           lines out (lib/stands_on.js ownersAlone). kept: what stayed for that reason, in words
 *   takeOutLists(setup, drop, ont)          -> { setup, gone, back, stayed }
 *   onMap(inputs)                           whether anything of theirs is on the map yet
 *   renamePile(pile, id, to)                how a kind was read, once its properties took new names (lib/own_kind.js)
 *   hadOf(setup)                            how each list still on the map was read, for readLists
 *   diffOf(before, after)  undoOf(diff, rows)   what a drop did to the lines of a file Hubris reads itself, and those lines without it
 * Pure: no clock, no storage, no network.
 */
import { checkKind, defineKind, fold, heldRows, MAX_OWN_KINDS, MAX_OWN_LINKS, MAX_OWN_PROPERTIES, MAX_OWN_THINGS, takenOut } from "./ontology.js";
import { isStamp, withTime } from "./day_time.js";
import { fileChanged } from "./line_changes.js";
import { likeLines } from "./line_pairs.js";
import { partsOf } from "./pile_names.js";
import { readCell, sealOf, takeOutSheet } from "./own_sheet.js";

const has = (o, k) => Object.hasOwn(o ?? {}, k), n = (x) => Number(x).toLocaleString("en-US"), said = (p) => p.replace(/_/g, " ");
const list = (setup, id) => (Array.isArray(setup.entered?.[id]) ? setup.entered[id] : []);
const empty = (v) => v == null || v === "", NONE = "----";
/** Whether there is a map to draw: sales or bills, or lists of their own that hold something. */
export const onMap = (inputs) => Boolean(inputs?.rows?.length || inputs?.bills?.length || inputs?.pos?.length || Object.keys(inputs?.setup?.kinds ?? {}).some((id) => list(inputs.setup, id).length));
/** Four letters of what a box says. A column of a list says few things, so one change in two million would pass for none. */
const mark = (v) => (empty(v) ? NONE : (Number.parseInt(sealOf([v]).slice(0, 6), 36) % 1679616).toString(36).padStart(4, "0"));
const marks = (row, cols) => cols.map((c) => mark(row[c.p])).join("");
const markAt = (row, i) => (typeof row._is === "string" ? row._is.slice(i * 4, i * 4 + 4) || NONE : null);

export function hadOf(setup) {
  const out = {}, typesOf = (id) => ({ types: (has(setup.kinds, id) ? setup.kinds[id] : setup.kinds_off?.[id]?.spec)?.properties ?? {} });
  // one typed in, or read from a sheet of its own, is known by the names of its fields
  for (const [id, s] of Object.entries(setup?.kinds ?? {})) { const cols = Object.keys(s.properties ?? {}).map((p) => ({ heading: said(p), p })); out[id] = { id, name: s.name, plural: s.plural, noun: fold(s.name), by: said(s.key), cols, heads: cols.map((c) => c.heading), ...typesOf(id) }; }
  for (const [id, x] of Object.entries(setup?.pile ?? {})) if (has(setup.kinds, id) || has(setup.kinds_off, id)) out[id] = { id, ...x, ...typesOf(id) };
  return out;
}
export function renamePile(pile, id, to) {
  if (!has(pile, id)) return pile;
  return { ...pile, [id]: { ...pile[id], cols: pile[id].cols.map((c) => ({ ...c, p: has(to, c.p) ? to[c.p] : c.p })) } };
}

/** A value of a newer file as the property that is there already keeps it, or undefined where it doesn't read as one. */
function asKept(v, f) {
  if (empty(v)) return null;
  if (f.type === "number") return typeof v === "number" ? v : undefined;
  if (f.type === "yes/no") return typeof v === "boolean" ? v : undefined;
  if (f.type === "date") return /^\d{4}-\d\d-\d\d$/.test(v) ? v : undefined;
  if (typeof v === "string") return v;
  const got = readCell(String(v), "x", "v", { kinds: { x: { fields: { v: { type: "text" } } } }, links: {} }); return got?.v ?? String(v);
}

/**
 * The lines of a file under the names their lines have here. Two that the sheet calls one thing ("4483, Jan 5") are numbered as they come, so with the first deleted the second would pass
 * for it: each is the line whose boxes said the most of what it says now, by what the file last said and not by what was changed here. One that is none of them takes a name nobody has.
 */
function twins(k, rows, waits, { keyP, fromKey, take, spec }) {
  const news = Map.groupBy(k.rows.filter((r) => !empty(r.row[fromKey])), (r) => fold(r.called ?? r.row[fromKey])), here = new Map(), named = new Map();
  for (const [r, stands] of [...rows.map((r) => [r, true]), ...waits.map((o) => [o.row, false])]) { const f = fold(r?.[keyP]), bare = f.replace(/ \(\d+\)$/, ""), b = news.has(f) ? f : news.has(bare) ? bare : null; if (b != null) (here.get(b) ?? here.set(b, []).get(b)).push({ r, f, stands }); }
  const is = take.filter(([, p, c]) => p !== keyP && c >= 0);
  for (const [b, xs] of news) {
    const olds = here.get(b) ?? []; if (!olds.length || (olds.length === 1 && xs.length === 1 && olds[0].f === fold(xs[0].row[fromKey])) || olds.length * xs.length > 40_000) continue;
    const now = xs.map((x) => is.map(([a, p]) => mark(asKept(x.row[a], spec.properties[p]) ?? null))), had = olds.map(({ r }) => is.map(([, p, c]) => markAt(r, c) ?? mark(r[p])));
    const fits = xs.flatMap((x, i) => olds.map((o, j) => ({ i, j, n: is.reduce((t, _, c) => t + (now[i][c] !== had[j][c] ? 0 : now[i][c] === NONE ? 0.1 : 1), 0) + (o.f === fold(x.row[fromKey]) ? 0.05 : 0) + (o.stands ? 0.02 : 0) }))).sort((x, y) => y.n - x.n), its = new Map(), met = new Set();
    for (const { i, j } of fits) if (!its.has(i) && !met.has(j)) { its.set(i, olds[j].r[keyP]); met.add(j); }
    const taken = new Set(olds.map((o) => o.f)), free = (name) => { let v = name; for (let m = 2; taken.has(fold(v)); m += 1) v = `${name} (${m})`; taken.add(fold(v)); return v; };
    xs.forEach((x, i) => named.set(x, String(its.get(i) ?? free(x.called ?? String(x.row[fromKey])))));
  }
  return named.size ? { ...k, rows: k.rows.map((r) => (named.has(r) ? { ...r, row: { ...r.row, [fromKey]: named.get(r) } } : r)) } : k;
}

/** Two boxes that say one thing: words by their letters, whatever their capitals and spaces. */
const plainly = (v) => (typeof v === "string" ? fold(v.replace(/\s+/g, " ").trim()) : v), alike = (a, b) => (empty(a) ? empty(b) : plainly(a) === plainly(b));
/**
 * Of the files this list's lines came in on, the ones a file of this drop is a newer copy of: { [the older name]: { file, left: [keys it no longer has] } }, and for the rest what isn't
 * in the newer one: parts: [{ file, left, named, old }]. The same whole sheet: under the same name, a day or a "copy" in it aside, with most of its lines in common, or under another name with the
 * same headings and three lines in four. Fewer, or a tab gone from the workbook, may be a part of it. A log whose first days alone are gone is an export of the
 * last so many days: what happened before them still did, so those lines stay, and the lines it does have are the truth about themselves (a whole copy with nothing left off).
 * One with every line but the very oldest, of ten or more, is no such export unless its name says so ("last 90 days"): that line was deleted.
 */
const WINDOW = /(?:^|[^a-z])(?:(?:last|past) (?:\d+|few|year|month|quarter|week)|\d+ (?:days|weeks|months)|recent|since|ytd|to date)(?![a-z])/i;
function wholeOf(k, pile, rows, { keyP, fromKey, spec }) {
  const now = new Map(); for (const r of k.rows) if (!empty(r.row[fromKey])) (now.get(r.from.file) ?? now.set(r.from.file, new Map()).get(r.from.file)).set(fold(r.row[fromKey]), r);
  if (!now.size) return { whole: {}, parts: [] };
  const all = new Set([...now.values()].flatMap((m) => [...m.keys()])), base = (f) => fold(partsOf(f).base), whole = {}, parts = [], heads = pile?.heads ?? [], headed_ = k.heads.every((h) => heads.includes(h)) && k.heads.length >= heads.length * 0.7;
  for (const [file, its] of Map.groupBy(rows.filter((r) => r.by === "sheet" && typeof r.sheet === "string" && r.sheet), (r) => r.sheet)) {
    const keys = its.map((r) => fold(r[keyP])), both = (m) => keys.filter((x) => m.has(x)).length, same = [...now.keys()].filter((f) => fold(f) === fold(file)), named = same.length ? same : [...now.keys()].filter((f) => base(f) && base(f) === base(file)), from = named.length ? named : [...now.keys()], best = from.reduce((a, f) => (both(now.get(f)) > both(now.get(a)) ? f : a)), met = both(now.get(best));
    const left = keys.filter((x) => !all.has(x)), tabs = pile?.tabs?.[file] ?? [], on = new Set([...now.get(best).values()].map((r) => fold(r.from.tab ?? ""))), day = keyP === "entry" ? Object.keys(spec.properties).find((p) => spec.properties[p].type === "date") : null, first = day ? [...now.get(best).values()].map((r) => r.row[k.cols.find((c) => c.p === day)?.p ?? day]).filter(Boolean).sort()[0] : null;
    const is = (named.length ? met * 2 > keys.length : headed_ && met * 4 >= keys.length * 3) && !(tabs.length > 1 && tabs.some((t) => !on.has(t))), old = is && first && left.length > 0 && its.filter((r) => left.includes(fold(r[keyP]))).every((r) => r[day] && r[day] < first) && (left.length > 1 || keys.length < 10 || [best, ...on].some((x) => WINDOW.test(x)));
    if (is) whole[file] = { file: best, left: new Set(old ? [] : left) }; if ((!is || old) && left.length && (named.length || headed_)) parts.push({ file, left: new Set(left), named: named.length > 0, old });
  }
  return { whole, parts };
}
const some = (names) => `${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${n(names.length - 3)} more` : ""}`.replace(/, ([^,]+)$/, (all, last) => (names.length === 2 || names.length === 3 ? ` and ${last}` : all));

/** A column by its heading, folded for the next file to be matched by, and as the file wrote it, for a screen that says it. */
const headed = (c, p) => ({ heading: c.heading, ...(c.said && c.said !== c.heading ? { said: c.said } : {}), p });
function keepOne(setup, k, { at, day, by = null, room, stays = false }) {
  const pile = setup.pile?.[k.id], old = has(setup.kinds, k.id) ? setup.kinds[k.id] : null, did = { kind: k.id, name: k.spec.plural, ids: k.ids, added: 0, changed: 0, stayed: [], left: 0, notes: [...k.notes] };
  if (!old && has(setup.kinds_off, k.id)) return { setup, did: { ...did, off: true, name: setup.kinds_off[k.id].spec.plural } };
  // ── what it keeps: what is there stays as it is, and what the newer file adds is added ──
  const cols = [...(pile?.cols ?? [])], keyP = old ? old.key : k.spec.key, take = [];   // take: [p in the file, p kept, its place among cols]
  let spec = k.spec;
  if (old) {
    const properties = { ...old.properties }, links = [...(old.links ?? [])];
    for (const c of k.cols) {
      const at = cols.findIndex((x) => x.heading === c.heading), p = at >= 0 ? cols[at].p : c.p; if (at < 0) cols.push(headed(c, p));
      const i = at >= 0 ? at : cols.length - 1;
      if (at >= 0 && !has(properties, p)) continue;   // one they took off the kind stays off
      if (!has(properties, p)) { if (Object.keys(properties).length >= MAX_OWN_PROPERTIES) { did.notes.push(`${c.said}: there is no room for another field on ${old.plural.toLowerCase()}, so it is left out.`); continue; } properties[p] = k.spec.properties[c.p]; const l = k.spec.links?.find((x) => x.by === c.p); if (l && links.length < MAX_OWN_LINKS) links.push({ ...l, by: p }); }
      const f = properties[p]; if (f.choices && k.spec.properties[c.p]?.type === "text") { const on = [...new Set(k.rows.map((r) => r.row[c.p]).filter(Boolean).map(String))].filter((v) => !f.choices.some((x) => fold(x) === fold(v))), all = [...f.choices, ...on]; if (on.length) { const { choices: _, ...open } = f; properties[p] = all.length > 20 || all.some((x) => x.length > 40) ? open : { ...f, choices: all }; } }
      take.push([c.p, p, i]);
    }
    if (k.spec.key === "entry" && keyP === "entry") take.push(["entry", "entry", -1]);
    spec = { ...old, properties, order: [...(old.order ?? Object.keys(old.properties)), ...Object.keys(properties).filter((p) => !has(old.properties, p))], ...(links.length ? { links } : {}) };
  } else { for (const [i, c] of k.cols.entries()) { cols.push(headed(c, c.p)); take.push([c.p, c.p, i]); } if (k.spec.key === "entry") take.push(["entry", "entry", -1]); }
  const d = defineKind(setup, { ...spec, id: k.id }); if (d.say) return { setup, did: { ...did, say: d.say } };
  spec = d.setup.kinds[k.id];
  // ── its things ──
  const name = [...new Set(k.rows.map((r) => r.from.file))].join(", ").slice(0, 200), rows = list(setup, k.id), at_ = new Map(rows.map((r, i) => [fold(r?.[keyP]), i])), waits = takenOut(setup, k.id), outs = new Map(waits.map((o) => [fold(o.row[keyP]), o])), again = [], before = {};
  const next = [...rows], added = [], changed = [], odd = new Map(), fromKey = take.find(([, p]) => p === keyP)?.[0] ?? k.spec.key; if (old) k = twins(k, rows, waits, { keyP, fromKey, take, spec });
  const found = old ? wholeOf(k, pile, rows, { keyP, fromKey, spec }) : { whole: {}, parts: [] }, whole = stays ? {} : found.whole, blind = [], full = Object.keys(whole).length > 0;
  // from somebody who may not take a line out, no copy is the whole truth: what it lacks stays, and is counted for them
  const copies = stays ? { ...Object.fromEntries(found.parts.filter((p) => p.named && !p.old).map((p) => [p.file, p])), ...found.whole } : {}, parts = found.parts.filter((p) => p.old || !copies[p.file]), part = new Set(parts.filter((p) => p.named && !p.old).map((p) => p.file)), bare = []; let unsaid = 0;
  for (const { row, from, unread = [], wrote = {} } of k.rows) {
    const key = row[fromKey]; if (empty(key)) continue;
    const mine = { [keyP]: String(key) };
    for (const [a, p] of take) { if (p === keyP) continue; const v = asKept(row[a], spec.properties[p]); if (v === undefined) odd.set(p, (odd.get(p) ?? 0) + 1); else if (v !== null) mine[p] = v; }
    for (const p of ["colored_in_the_sheet", "crossed_out_in_the_sheet"]) if (row[p] != null && has(spec.properties, p) && mine[p] == null) mine[p] = row[p];
    // "ASAP" under a day is no day, and still what they wrote: kept beside the empty box, and said there until something stands in it
    const said_ = Object.fromEntries(take.flatMap(([a, p]) => (has(wrote, a) && (mine[p] == null || isStamp(wrote[a])) ? [[p, String(wrote[a]).slice(0, 120)]] : [])));
    const f = fold(key), i = at_.get(f);
    if (i == null) {
      const o = outs.get(f); if (o && !o.file) { did.out = (did.out ?? 0) + 1; continue; }
      if (added.length >= room) { did.left += 1; continue; }
      if (o) again.push(o); const r = { ...mine, day, by: "sheet", line: from.line, sheet: from.file.slice(0, 200), ...(Object.keys(said_).length ? { _wrote: said_ } : {}) }; r._is = marks(r, cols); at_.set(f, next.length); next.push(r); added.push(next.length - 1); continue;
    }
    if (i >= rows.length) continue;
    // a copy of the whole sheet this line came in on says what is empty too, and where the line stands now
    const was = next[i], x = { ...was }, values = [], its = was.by === "sheet" ? whole[was.sheet] : null, tells = its ? true : was.by !== "sheet" && full && typeof was._is === "string", fell = new Set();
    for (const [a, p, c] of take) {
      if (p === keyP) continue;
      if (mine[p] == null) {
        if (unread.includes(a)) { if (!empty(was[p])) blind.push(`${key}, ${said(p)}`); continue; }
        if (was.by === "sheet" && copies[was.sheet] && c >= 0 && empty(row[a]) && !empty(was[p]) && (markAt(was, c) ?? NONE) !== NONE) unsaid += 1;
        // a part empties nothing, and says which boxes it has empty
        if (was.by === "sheet" && part.has(was.sheet) && c >= 0 && empty(row[a]) && !empty(was[p])) bare.push(`${key}: ${said(p)}`);
        if (!tells || c < 0 || !empty(row[a])) continue;
      }
      const now = mark(was[p]), then = c < 0 ? now : markAt(was, c) ?? NONE, new_ = mark(mine[p]); if (mine[p] == null) fell.add(c);
      // the day is the same and the time beside it is not: 7:40 PM, and now 9:15 PM
      const at = (r) => (isStamp(withTime(r, p)) ? withTime(r, p) : null), moved = mine[p] != null && plainly(was[p]) === plainly(mine[p]) && at(was) !== at({ ...mine, _wrote: said_ });
      if (moved) { values.push({ p, was: was[p], now: mine[p], said: [withTime(was, p), withTime({ ...mine, _wrote: said_ }, p)] }); continue; }
      if (new_ === now) continue;
      if (alike(was[p], mine[p])) { fell.add(c); continue; }
      // changed or typed here since the file last said it, so what is here stays, and where the file says a new thing they are told
      if (now !== then) { if (new_ !== then) did.stayed.push(`${key}, ${said(p)}: ${shown(was[p])} here, ${shown(mine[p])} in the file`); continue; }
      const says = [withTime(was, p) ?? null, withTime({ ...mine, _wrote: said_ }, p) ?? null]; values.push({ p, was: was[p] ?? null, now: mine[p] ?? null, ...(says.some(isStamp) ? { said: says } : {}) }); if (mine[p] == null) delete x[p]; else x[p] = mine[p];
    }
    // said the same but for its capitals, the mark is of the words kept here, so the next file doesn't take them for a change by hand
    x._is = cols.map((c, j) => { const t = take.find(([, , m]) => m === j); return fell.has(j) ? mark(mine[t[1]] == null ? null : was[t[1]]) : t && mine[t[1]] != null ? mark(mine[t[1]]) : markAt(was, j) ?? NONE; }).join("");
    if (was.by === "sheet" && (its || fold(was.sheet ?? "") === fold(from.file))) { x.line = from.line; x.sheet = from.file.slice(0, 200); } delete x._put;
    // a day that stays keeps its time, whatever the file has there that can't be read or is left empty
    const words_ = { ...said_, ...Object.fromEntries(Object.entries(was._wrote ?? {}).filter(([p]) => !take.some(([, t, c]) => t === p && c >= 0) || (mine[p] == null && isStamp(withTime(x, p))))) }; if (Object.keys(words_).length) x._wrote = words_; else delete x._wrote;
    if (values.length) changed.push({ key: f, values, file: from.file.slice(0, 200) }); if (values.length || ["_is", "line", "sheet", "_put"].some((p) => x[p] !== was[p]) || JSON.stringify(x._wrote) !== JSON.stringify(was._wrote)) { next[i] = x; before[f] = [was.line ?? null, was.sheet ?? null, was._is ?? null, ...(was._put || was._wrote ? [was._put ?? null, was._wrote ?? null] : [])]; }
  }
  // ── what this copy of the sheet no longer has ──
  const off = [], held = [];
  for (const [file, { left, file: newest }] of Object.entries(whole)) rows.forEach((r, i) => {
    const f = fold(r?.[keyP]); if (r.by !== "sheet" || r.sheet !== file || !left.has(f)) return;
    const hand = r._put || typeof r._is !== "string" || cols.some((c, j) => mark(r[c.p]) !== (markAt(r, j) ?? NONE));
    if (!hand) { off.push({ row: r, at, ...(by ? { by } : {}), file: newest, i }); return; }
    held.push(r[keyP]); if (Number.isInteger(r.line)) { before[f] = [r.line, r.sheet, r._is ?? null, ...(r._put || r._wrote ? [r._put ?? null, r._wrote ?? null] : [])]; const { line: _, ...x } = r; next[i] = x; }   // it stands on no line of it now
  });
  const gone = new Set(off.map((o) => o.i)), lacks = [];
  for (const [file, { left, file: newest }] of Object.entries(copies)) rows.forEach((r, i) => {
    if (r.by !== "sheet" || r.sheet !== file || !left.has(fold(r?.[keyP]))) return;
    lacks.push(r[keyP]); if (newest && fold(newest) === fold(file) && Number.isInteger(r.line)) { before[fold(r[keyP])] = [r.line, r.sheet, r._is ?? null, ...(r._put || r._wrote ? [r._put ?? null, r._wrote ?? null] : [])]; const { line: _, ...x } = r; next[i] = x; }   // it stands on no line of it now
  });
  if (lacks.length || unsaid) (did.said ??= []).push(did.kept = [lacks.length ? `${n(lacks.length)} ${lacks.length === 1 ? "line on your list isn't" : "lines on your list aren't"} in this copy: ${some(lacks)}. Only the owner can take a line out, so ${lacks.length === 1 ? "it stays" : "they stay"}.` : "", unsaid ? `${n(unsaid)} ${unsaid === 1 ? "box is" : "boxes are"} empty in this copy, so what was in ${unsaid === 1 ? "it" : "them"} stays.` : ""].filter(Boolean).join(" "));
  if (held.length) (did.said ??= []).push(`${some(held)} ${held.length === 1 ? "isn't" : "aren't"} in it any more. ${held.length === 1 ? "It was" : "They were"} changed in Hubricon since, so ${held.length === 1 ? "it stays" : "they stay"}.`);
  for (const p of parts) { const names = rows.filter((r) => r.sheet === p.file && p.left.has(fold(r[keyP]))).map((r) => r[keyP]), one = names.length === 1; (did.said ??= []).push(`${n(names.length)} ${one ? "line" : "lines"} from ${p.file} ${one ? "isn't" : "aren't"} in it, and ${one ? "stays" : "stay"} on your list: ${some(names)}.`); }
  // one that stays beside a new one may be that one, changed: nobody sees two of it without a word
  const stay = rows.filter((r) => held.includes(r[keyP]) || lacks.includes(r[keyP]) || parts.some((p) => r.by === "sheet" && r.sheet === p.file && p.left.has(fold(r[keyP])))), ps = take.filter(([, p, c]) => p !== keyP && c >= 0).map(([, p]) => p), says = (r) => Object.fromEntries(ps.map((p) => [p, plainly(r[p])]));
  const from_ = new Set(k.rows.map((x) => x.from.file)), like = stay.length && added.length ? Object.entries(likeLines(added.map((i) => says(next[i])), stay.map(says), { ps, codes: ps.filter((p) => spec.properties[p].type === "text" && !spec.properties[p].choices), lines: { news: next.filter((r) => r.by === "sheet" && from_.has(r.sheet)).map(says), olds: rows.map(says) }, same: { number: 0.5, none: 0.6 } })) : [];
  if (like.length) (did.said ??= []).push(`${like.slice(0, 3).map(([i, l]) => `${next[added[i]][keyP]} is new in it and much like ${stay[l.of[0]][keyP]}, which stays on your list as well`).join("; ")}${like.length > 3 ? `; and ${n(like.length - 3)} more like ${like.length === 4 ? "it" : "them"}` : ""}. If they are one, take one of them out.`);
  if (bare.length) (did.said ??= []).push(`${n(bare.length)} ${bare.length === 1 ? "box is" : "boxes are"} empty in it, and ${bare.length === 1 ? "stays as it was" : "stay as they were"} on your list: ${bare.slice(0, 3).join("; ")}${bare.length > 3 ? `; and ${n(bare.length - 3)} more` : ""}.`);
  if (blind.length) (did.said ??= []).push(`${some(blind)} couldn't be read, so what was there stays.`);
  for (const [p, c] of odd) did.notes.push(`${cap(said(p))}: ${n(c)} ${c === 1 ? "box doesn't" : "boxes don't"} read as what ${old?.plural.toLowerCase() ?? "it"} keep${old ? "" : "s"} there, so ${c === 1 ? "it is" : "they are"} left as ${c === 1 ? "it was" : "they were"}.`);
  did.added = added.length; did.changed = changed.length; did.gone = off.length; did.name = spec.plural;
  // which tabs of each file it stands on, folded: a workbook can be several lists (lib/built/held.js)
  const files = [...new Set([...(pile?.files ?? []), ...k.rows.map((r) => r.from.file)])].slice(-20), on = Map.groupBy(k.rows.filter((r) => r.from.tab), (r) => r.from.file), tabs = Object.fromEntries(files.flatMap((f) => { const now = on.has(f) ? [...new Set(on.get(f).map((r) => fold(r.from.tab)))].slice(0, 60) : pile?.tabs?.[f]; return now ? [[f, now]] : []; }));
  const last = { name, at, ...(by ? { by } : {}), added: added.map((i) => [fold(next[i][keyP]), sealOf(next[i])]), changed: changed.map(({ key, values }) => ({ key, values })), ...(off.length ? { out: off.map((o) => fold(o.row[keyP])) } : {}), ...(again.length ? { again } : {}), ...(Object.keys(before).length ? { rows: before } : {}) };
  const waiting = [...waits.filter((o) => !again.includes(o)), ...off], left = off.map((o) => ({ key: fold(o.row[keyP]), gone: String(o.row[spec.title] ?? o.row[keyP]), values: [], file: o.file.slice(0, 200) }));
  return { did, setup: { ...fileChanged(d.setup, k.id, [...left, ...changed], { by, at, name }), entered: { ...(setup.entered ?? {}), [k.id]: next.filter((_, i) => !gone.has(i)) }, ...(off.length || again.length ? { taken_out: { ...setup.taken_out, [k.id]: waiting } } : {}), own_sheets: { ...(setup.own_sheets ?? {}), [k.id]: last },
    pile: { ...(setup.pile ?? {}), [k.id]: { name: k.spec.name, plural: k.spec.plural, noun: k.noun, by: k.by, heads: [...new Set([...(pile?.heads ?? []), ...k.heads])], cols, files, ...(Object.keys(tabs).length ? { tabs } : {}), day, ...(k.color_over ?? pile?.color_over ? { color_over: true } : {}) } } } };
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), shown = (v) => (empty(v) ? "nothing" : v === true ? "yes" : v === false ? "no" : typeof v === "number" ? n(v) : `"${String(v).slice(0, 40)}"`);

/** Every list of a pile, kept: the ones others link to first, so a link always has something to end on. */
export function keepLists(setup, kinds, { at, day, by = null, stays = () => false }) {
  const did = [], ids = new Set(kinds.map((k) => k.id)), left = [...kinds]; let s = setup;
  while (left.length) {
    const i = Math.max(0, left.findIndex((k) => (k.spec.links ?? []).every((l) => !ids.has(l.to) || !left.some((x) => x !== k && x.id === l.to)))), [k] = left.splice(i, 1);
    const held = Object.keys(s.kinds ?? {}).reduce((t, id) => t + list(s, id).length, 0), full = !has(s.kinds, k.id) && Object.keys(s.kinds ?? {}).length >= MAX_OWN_KINDS;
    if (full) { did.push({ kind: k.id, name: k.spec.plural, ids: k.ids, added: 0, changed: 0, stayed: [], left: k.rows.length, notes: [], say: `Hubricon keeps ${MAX_OWN_KINDS} lists of your own, and this one is over that.` }); continue; }
    // two that name each other: the link back is left off, since one of them has to be there first
    const known = new Set(["customer", "supplier", "item", ...Object.keys(s.kinds ?? {})]), links = (k.spec.links ?? []).filter((l) => known.has(l.to)), { links: _, ...bare } = k.spec;
    const r = keepOne(s, { ...k, spec: { ...bare, ...(links.length ? { links } : {}) } }, { at, day, by, room: Math.max(0, MAX_OWN_THINGS - held), stays: stays(k.id) }); s = r.setup;
    if (r.did.left) r.did.notes.push(`${n(r.did.left)} of its lines didn't fit: Hubricon keeps ${n(MAX_OWN_THINGS)} things of your own in all.`);
    if (r.did.stayed.length) r.did.notes.push(`Changed in Hubricon since, so ${r.did.stayed.length === 1 ? "it stays as it is" : "they stay as they are"} here: ${r.did.stayed.slice(0, 3).join("; ")}${r.did.stayed.length > 3 ? `; and ${n(r.did.stayed.length - 3)} more` : ""}.`);
    if (r.did.stayed.length) (r.did.said ??= []).push(r.did.notes.at(-1)); if (r.did.said) r.did.notes.push(...r.did.said.filter((x) => x !== r.did.kept && !r.did.notes.includes(x)));
    if (r.did.out) r.did.notes.push(`${n(r.did.out)} you took out before ${r.did.out === 1 ? "stays" : "stay"} out.`);
    did.push(r.did);
  }
  return { setup: s, did: kinds.map((k) => did.find((d) => d.kind === k.id)) };
}

/** The lists of the last drop, out again: what it added goes, what it changed says what it said, and a kind it made that holds nothing any more comes off. */
export function takeOutLists(setup, drop, ontOf) {
  let s = setup, gone = 0, back = 0, stayed = 0;
  for (const id of drop.kinds ?? []) { if (s.own_sheets?.[id]?.at !== drop.at) continue; const r = takeOutSheet(s, id, ontOf(s)); if (!r) continue; s = r.setup; gone += r.gone; back += r.back; stayed += r.stayed; }
  const made = new Set(drop.made ?? []), bare = (id) => made.has(id) && has(s.kinds, id) && !heldRows(s, id).length;
  for (let more = true; more;) {
    more = false;
    for (const id of Object.keys(s.kinds ?? {})) {
      if (!bare(id) || Object.entries(s.kinds).some(([k, x]) => k !== id && !bare(k) && (x.links ?? []).some((l) => l.to === id))) continue;
      const { [id]: _k, ...kinds } = s.kinds, { [id]: _e, ...entered } = s.entered ?? {}, { [id]: _p, ...pile } = s.pile ?? {}; s = { ...s, kinds, entered, pile }; more = true;
    }
  }
  // a kind that was here before goes back to what it kept, where nothing filled in needs what the drop added
  for (const [id, was] of Object.entries(drop.specs ?? {})) if (has(s.kinds, id)) { const now = s.kinds[id], extra = Object.keys(now.properties).filter((p) => !has(was.properties, p)); if (extra.length && !heldRows(s, id).some((r) => extra.some((p) => !empty(r[p])))) { const c = checkKind({ ...was, id }, s.kinds); if (c.kind) s = { ...s, kinds: { ...s.kinds, [id]: c.kind.spec } }; } }
  return { setup: s, gone, back, stayed };
}

const bareRow = ({ last: _, ...r }) => r;
/** What a drop did to the lines of a kind Hubris reads itself: enough to have the ones before it back. before: null where there were none. */
export function diffOf(before, after) {
  if (!before?.length) return { first: true };
  const now = new Map(after.map((r) => [r.line, r]));
  const was = before.filter((r) => { const x = now.get(r.line); return !x || JSON.stringify(bareRow(x)) !== JSON.stringify(bareRow(r)); }).map(bareRow);
  return { lines: spans(before.map((r) => r.line)), was };
}
/** 1, 2, 3, 7 as [[1, 3], [7, 7]]. */
const spans = (ns) => [...new Set(ns)].sort((a, b) => a - b).reduce((out, x) => { const last = out.at(-1); if (last && x === last[1] + 1) last[1] = x; else out.push([x, x]); return out; }, []);
export function undoOf(diff, rows) {
  if (diff.first) return [];
  const was = new Map(diff.was.map((r) => [r.line, r])), out = []; let i = 0;
  const kept = rows.map(bareRow).sort((a, b) => a.line - b.line).filter((r) => { while (i < diff.lines.length && diff.lines[i][1] < r.line) i += 1; return i < diff.lines.length && r.line >= diff.lines[i][0]; });
  for (const r of kept) { out.push(was.get(r.line) ?? r); was.delete(r.line); }
  return [...out, ...was.values()].sort((a, b) => a.line - b.line);
}
