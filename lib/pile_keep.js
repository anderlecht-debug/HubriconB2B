/**
 * What a drop of files brought (lib/pile.js), kept in the business's setup, and taken back out in one press (docs/build/ONTOLOGY.md, "Everything at once").
 *
 * A list of their own becomes a kind on the map (setup.kinds), its lines the things on it (setup.entered), as one typed in or read from a single sheet does
 * (lib/own_sheet.js), so everything that works on those works on these. Sent again, a list updates its own things: a box says what the newer file says only
 * where it still says what the older file said. What was typed or changed in Hubricon since stays, and is said. A line the newer file lacks stays too, and
 * a box it leaves empty: a file that lacks something doesn't say it is gone.
 *
 *   setup.pile   { [kind]: { name, plural, noun, by, cols: [{ heading, said, p }], heads, files: [name], tabs: { [file]: [tab] }, day, color_over } }, how each list was read, for the next file of it: tabs, which of a file's it stands on, day, when it last came in; color_over, that a color on it says a line is over
 *   row._is      four letters a column of `cols`, a mark of what the file said there, so a change by hand can be told from the file's own word
 *   setup.drop   the last drop: { at, files, kinds, made, known, asks, sheets, answers }; one at a time, the next takes its place
 *
 *   keepLists(setup, kinds, { at, day })    -> { setup, did: [{ kind, name, ids, added, changed, stayed, left, notes, off }] }
 *   takeOutLists(setup, drop, ont)          -> { setup, gone, back, stayed }
 *   onMap(inputs)                           whether anything of theirs is on the map yet
 *   renamePile(pile, id, to)                how a kind was read, once its properties took new names (lib/own_kind.js)
 *   hadOf(setup)                            how each list still on the map was read, for readLists
 *   diffOf(before, after)  undoOf(diff, rows)   what a drop did to the lines of a file Hubris reads itself, and those lines without it
 * Pure: no clock, no storage, no network.
 */
import { checkKind, defineKind, fold, heldRows, MAX_OWN_KINDS, MAX_OWN_LINKS, MAX_OWN_PROPERTIES, MAX_OWN_THINGS, takenOut } from "./ontology.js";
import { fileChanged } from "./line_changes.js";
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
  const out = {};
  // one typed in, or read from a sheet of its own, is known by the names of its fields
  for (const [id, s] of Object.entries(setup?.kinds ?? {})) { const cols = Object.keys(s.properties ?? {}).map((p) => ({ heading: said(p), p })); out[id] = { id, name: s.name, plural: s.plural, noun: fold(s.name), by: said(s.key), cols, heads: cols.map((c) => c.heading) }; }
  for (const [id, x] of Object.entries(setup?.pile ?? {})) if (has(setup.kinds, id) || has(setup.kinds_off, id)) out[id] = { id, ...x };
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

/** A column by its heading, folded for the next file to be matched by, and as the file wrote it, for a screen that says it. */
const headed = (c, p) => ({ heading: c.heading, ...(c.said && c.said !== c.heading ? { said: c.said } : {}), p });
function keepOne(setup, k, { at, day, by = null, room }) {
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
  const name = [...new Set(k.rows.map((r) => r.from.file))].join(", ").slice(0, 200), rows = list(setup, k.id), at_ = new Map(rows.map((r, i) => [fold(r?.[keyP]), i])), outs = new Set(takenOut(setup, k.id).map((o) => fold(o.row[keyP])));
  const next = [...rows], added = [], changed = [], odd = new Map(), fromKey = take.find(([, p]) => p === keyP)?.[0] ?? k.spec.key;
  for (const { row, from } of k.rows) {
    const key = row[fromKey]; if (empty(key)) continue;
    const mine = { [keyP]: String(key) };
    for (const [a, p] of take) { if (p === keyP) continue; const v = asKept(row[a], spec.properties[p]); if (v === undefined) odd.set(p, (odd.get(p) ?? 0) + 1); else if (v !== null) mine[p] = v; }
    for (const p of ["colored_in_the_sheet", "crossed_out_in_the_sheet"]) if (row[p] != null && has(spec.properties, p) && mine[p] == null) mine[p] = row[p];
    const f = fold(key), i = at_.get(f);
    if (i == null) {
      if (outs.has(f)) { did.out = (did.out ?? 0) + 1; continue; }
      if (added.length >= room) { did.left += 1; continue; }
      const r = { ...mine, day, by: "sheet", line: from.line, sheet: from.file.slice(0, 200) }; r._is = marks(r, cols); at_.set(f, next.length); next.push(r); added.push(next.length - 1); continue;
    }
    if (i >= rows.length) continue;
    const was = next[i], x = { ...was }, values = [];
    for (const [, p, c] of take) {
      if (p === keyP || mine[p] == null) continue;
      const now = mark(was[p]), then = c < 0 ? now : markAt(was, c) ?? NONE, new_ = mark(mine[p]); if (new_ === now) continue;
      // changed or typed here since the file last said it, so what is here stays, and where the file says a new thing they are told
      if (now !== then) { if (new_ !== then) did.stayed.push(`${key}, ${said(p)}: ${shown(was[p])} here, ${shown(mine[p])} in the file`); continue; }
      values.push({ p, was: was[p] ?? null, now: mine[p] }); x[p] = mine[p];
    }
    x._is = cols.map((c, j) => { const t = take.find(([, , m]) => m === j); return t && mine[t[1]] != null ? mark(mine[t[1]]) : markAt(was, j) ?? NONE; }).join("");
    if (values.length) changed.push({ key: f, values, file: from.file.slice(0, 200) }); if (values.length || x._is !== was._is) next[i] = x;
  }
  for (const [p, c] of odd) did.notes.push(`${cap(said(p))}: ${n(c)} ${c === 1 ? "box doesn't" : "boxes don't"} read as what ${old?.plural.toLowerCase() ?? "it"} keep${old ? "" : "s"} there, so ${c === 1 ? "it is" : "they are"} left as ${c === 1 ? "it was" : "they were"}.`);
  did.added = added.length; did.changed = changed.length; did.name = spec.plural;
  // which tabs of each file it stands on, folded: a workbook can be several lists (lib/built/held.js)
  const files = [...new Set([...(pile?.files ?? []), ...k.rows.map((r) => r.from.file)])].slice(-20), on = Map.groupBy(k.rows.filter((r) => r.from.tab), (r) => r.from.file), tabs = Object.fromEntries(files.flatMap((f) => { const now = on.has(f) ? [...new Set(on.get(f).map((r) => fold(r.from.tab)))].slice(0, 60) : pile?.tabs?.[f]; return now ? [[f, now]] : []; }));
  const last = { name, at, ...(by ? { by } : {}), added: added.map((i) => [fold(next[i][keyP]), sealOf(next[i])]), changed: changed.map(({ key, values }) => ({ key, values })) };
  return { did, setup: { ...fileChanged(d.setup, k.id, changed, { by, at, name }), entered: { ...(setup.entered ?? {}), [k.id]: next }, own_sheets: { ...(setup.own_sheets ?? {}), [k.id]: last },
    pile: { ...(setup.pile ?? {}), [k.id]: { name: k.spec.name, plural: k.spec.plural, noun: k.noun, by: k.by, heads: [...new Set([...(pile?.heads ?? []), ...k.heads])], cols, files, ...(Object.keys(tabs).length ? { tabs } : {}), day, ...(k.color_over ?? pile?.color_over ? { color_over: true } : {}) } } } };
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), shown = (v) => (empty(v) ? "nothing" : v === true ? "yes" : v === false ? "no" : typeof v === "number" ? n(v) : `"${String(v).slice(0, 40)}"`);

/** Every list of a pile, kept: the ones others link to first, so a link always has something to end on. */
export function keepLists(setup, kinds, { at, day, by = null }) {
  const did = [], ids = new Set(kinds.map((k) => k.id)), left = [...kinds]; let s = setup;
  while (left.length) {
    const i = Math.max(0, left.findIndex((k) => (k.spec.links ?? []).every((l) => !ids.has(l.to) || !left.some((x) => x !== k && x.id === l.to)))), [k] = left.splice(i, 1);
    const held = Object.keys(s.kinds ?? {}).reduce((t, id) => t + list(s, id).length, 0), full = !has(s.kinds, k.id) && Object.keys(s.kinds ?? {}).length >= MAX_OWN_KINDS;
    if (full) { did.push({ kind: k.id, name: k.spec.plural, ids: k.ids, added: 0, changed: 0, stayed: [], left: k.rows.length, notes: [], say: `Hubricon keeps ${MAX_OWN_KINDS} lists of your own, and this one is over that.` }); continue; }
    // two that name each other: the link back is left off, since one of them has to be there first
    const known = new Set(["customer", "supplier", "item", ...Object.keys(s.kinds ?? {})]), links = (k.spec.links ?? []).filter((l) => known.has(l.to)), { links: _, ...bare } = k.spec;
    const r = keepOne(s, { ...k, spec: { ...bare, ...(links.length ? { links } : {}) } }, { at, day, by, room: Math.max(0, MAX_OWN_THINGS - held) }); s = r.setup;
    if (r.did.left) r.did.notes.push(`${n(r.did.left)} of its lines didn't fit: Hubricon keeps ${n(MAX_OWN_THINGS)} things of your own in all.`);
    if (r.did.stayed.length) r.did.notes.push(`Changed in Hubricon since, so ${r.did.stayed.length === 1 ? "it stays as it is" : "they stay as they are"} here: ${r.did.stayed.slice(0, 3).join("; ")}${r.did.stayed.length > 3 ? `; and ${n(r.did.stayed.length - 3)} more` : ""}.`);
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
