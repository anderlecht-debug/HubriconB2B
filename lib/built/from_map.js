/**
 * A list of theirs that is on the map already, as the sheet software written for it opens filled from (docs/build/BUILDER.md, section 9).
 *
 *   sheetOf(setup, map, kind)   -> { list, name, plural, lines, where, headings, files, sheets } | null, where: { line: which line of which file }, only where they are not all off one file; a list on the map written out as the sheet it came in on: its own headings, each line
 *                                  where it stood, money as money, what was struck through or colored marked so. It goes the road any sheet goes (sheet_door.js)
 *   listsFor({ .. })            -> [{ kind, one, many, before, sure, lists: [{ list, name, lines }] }], for each kind of a piece that names headings, the lists that fit it
 *                                  best. before: one came in already, was taken back out, or something else stands there, so none is brought again unasked. sure: the one that comes in by itself: what was asked for is about it, or no other fits as well. Two that fit
 *                                  the same are never guessed between
 *
 * A box that couldn't be read when the file was dropped is empty on the map with its words beside it (_wrote, lib/pile_keep.js): it comes as it was written. A day that had a
 * time with it comes with its time (lib/day_time.js), and times names those columns with how many lines say one: { heading, n }.
 * Pure: no clock, no storage, no network.
 */
import { dayAndTime, inBox, isStamp, withTime } from "../day_time.js";
import { headingsOf, placesOf, sheetSaves } from "./sheet.js";

const STRUCK = "crossed_out_in_the_sheet", COLORED = "colored_in_the_sheet", BESIDE = new Set([STRUCK, COLORED, "entry"]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), quoted = (c) => `"${c.replace(/"/g, '""')}"`, own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k);
/** A figure as a sheet shows it, so that nothing of it can be read two ways: 1.125 among whole numbers would pass for 1,125. */
const figure = (v, money) => { const [whole, part = ""] = String(Math.abs(v)).split("."), s = /e/.test(String(v)) ? String(Math.abs(v)) : `${whole}${part ? `.${part.length === 3 ? `${part}0` : part}` : ""}`; return `${v < 0 ? "-" : ""}${money ? "$" : ""}${s}`; };
const boxOf = (v, money) => (v == null || v === "" ? "" : v === true ? "Yes" : v === false ? "No" : typeof v === "number" ? figure(v, money) : String(v));

/** The files a list came in on, the last one last. */
const filesOf = (setup, kind) => { const pile = setup?.pile?.[kind]?.files ?? []; return pile.length ? pile : [setup?.own_sheets?.[kind]?.name].filter((x) => typeof x === "string" && x); };

export function sheetOf(setup, map, kind) {
  const def = own(map.kinds, kind) ? map.kinds[kind] : null; if (!def?.own || map.hides?.(kind)) return null;
  const rows = map.things(kind), all = filesOf(setup, kind); if (!rows.length || !all.length) return null;
  const pile = (setup.pile?.[kind]?.cols ?? []).filter((c) => own(def.fields, c.p) && !BESIDE.has(c.p)), typed = Object.keys(def.fields).filter((p) => !BESIDE.has(p) && !pile.some((c) => c.p === p));
  const cols = [...pile.map((c) => ({ p: c.p, heading: c.said ?? cap(c.heading) })), ...typed.map((p) => ({ p, heading: cap(p.replace(/_/g, " ")) }))].filter((c, i, xs) => xs.findIndex((x) => x.p === c.p) === i); if (!cols.length) return null;
  const money = new Set(cols.filter(({ p }) => def.fields[p].type === "number" && def.fields[p].unit === "$").map((c) => c.p));
  // each line where it stood in their file, where all of them are off one file and no two claim the same
  const at = rows.map((x) => x._cite?.lines?.[0]), one = new Set(rows.map((x) => x._cite?.sheet ?? "")).size === 1, stood = one && at.every((l) => Number.isInteger(l) && l > 1) && new Set(at).size === at.length, line = (i) => (stood ? at[i] : i + 2);
  const order = rows.map((x, i) => [line(i), x]).sort(([a], [b]) => a - b), out = [], head = order[0][0] - 1;
  out[head - 1] = cols.map((c) => quoted(c.heading)).join(",");
  for (const [l, x] of order) out[l - 1] = cols.map(({ p }) => quoted(boxOf(dayAndTime(inBox(x, p)), money.has(p)))).join(",");
  // off two files, or typed in: which line of which file each is, and never a number that is in neither
  const where = stood ? null : Object.fromEntries(order.map(([l, x]) => [l, Number.isInteger(x._cite?.lines?.[0]) && x._cite.sheet ? `Line ${x._cite.lines[0].toLocaleString("en-US")} of ${x._cite.sheet}` : `${x._title ?? "One"}, in no file now`]));
  const marked = (p) => order.filter(([, x]) => x[p]).map(([l]) => l), marks = { struck: marked(STRUCK), colored: marked(COLORED) };
  const names = stood ? [rows[0]._cite.sheet].filter(Boolean) : all, name = names.length > 1 ? `${names.at(-1)} and ${names.length - 1} more` : names[0] ?? all.at(-1);
  return { list: kind, name, plural: def.plural, lines: rows.length, ...(where ? { where } : {}), headings: cols.map((c) => c.heading), times: cols.map(({ p, heading }) => ({ heading, n: rows.filter((x) => isStamp(withTime(x, p))).length })).filter((t) => t.n), files: all, sheets: [{ name: "", text: Array.from(out, (x) => x ?? "").join("\n"), marks: Object.fromEntries(Object.entries(marks).filter(([, xs]) => xs.length)), areas: [{ from: head, to: order.at(-1)[0], cols: null, head }] }] };
}

/**
 * asked: what the piece was asked ([{ request }]), whose gap may be about a list. saves: the piece's own (OF_SHEETS). entries: what stands in it now, without the
 * examples. kept: the lists some other software that is on keeps, by kind.
 */
export function listsFor({ manifest, map, setup, asked = [], saves = [], entries = [], kept = new Set() }) {
  const kinds = manifest.adds.filter((k) => Object.keys(k.sheet ?? {}).length); if (!kinds.length) return [];
  const about = new Set(asked.flatMap((a) => (setup?.gaps ?? []).filter((g) => g?.id === a.request && typeof g.of === "string" && g.of.startsWith("hand:")).map((g) => g.of.slice(5))));
  const lists = Object.keys(setup?.kinds ?? {}).filter((id) => !kept.has(id)).flatMap((id) => { const s = sheetOf(setup, map, id); return s ? [{ ...s, places: placesOf(s.sheets) }] : []; });
  const came = saves.filter((s) => s.what === "sheet"), was = (k, l) => came.some((s) => s.sheet.kind === k.id && (s.sheet.list ? s.sheet.list === l.list : l.files.includes(s.sheet.name)));
  return kinds.flatMap((k) => {
    const fit = lists.map((l) => ({ l, h: headingsOf(k, l.places) })).filter(({ h }) => h.any && h.found * 2 >= h.named); if (!fit.length) return [];
    const before = entries.some((e) => e.kind === k.id && !e.gone) || fit.some(({ l }) => was(k, l)), asks = fit.filter(({ l }) => about.has(l.list)), most = Math.max(...fit.map(({ h }) => h.found)), best = asks.length ? asks : fit.filter(({ h }) => h.found === most);
    return [{ kind: k.id, one: k.name.toLowerCase(), many: k.plural.toLowerCase(), before, sure: !before && best.length === 1 ? best[0].l.list : null, lists: best.map(({ l }) => ({ list: l.list, name: l.name, lines: l.lines })) }];
  // what others name comes in first, so a line that names one finds it
  }).sort((a, b) => Number(names(manifest, a.kind, b.kind)) - Number(names(manifest, b.kind, a.kind)));
}
const names = (m, a, b) => Object.values(m.adds.find((k) => k.id === a)?.links ?? {}).includes(b);

/** The lists that software which is on was filled from, by the kind they are on the map: another piece reads those, and keeps no copy of them. A file that two lists came on says neither. */
export function keptFrom(setup, saves) {
  const ids = Object.keys(setup?.kinds ?? {}), on = saves.flatMap((xs) => sheetSaves(xs).map((s) => s.sheet)), only = (f) => { const its = ids.filter((id) => filesOf(setup, id).includes(f)); return its.length === 1 ? its[0] : null; };
  return new Set(on.map((s) => s.list ?? only(s.name)).filter(Boolean));
}
