/**
 * What the owner enters while trying a draft (docs/build/BUILDER.md, section 3). It is kept beside what the business really entered, never in it:
 * only a draft of theirs reads it, over the real entries, and it outlives a new version, a reload and seeing the draft as somebody else.
 *
 *   overlaid(entries, tried)          the entries as a draft reads them: the tried one in place of the real one
 *   fitted(entries, manifests)        what no longer suits a kind's properties read as empty; the value itself stays on the entry, in `unfit`
 *   storable(entry)                   an entry on its way to the store: what no longer fitted and wasn't changed is put back
 *   triedIn(tried, { manifest, pid, elsewhere })    those that belong to one piece
 *   keptFrom({ real, moved, tried, manifests, me })  what turning the draft on keeps of them:
 *                                     { puts: [entry], kept, changed: n somebody changed since, taken: n whose name is another's now, emptied: n values }
 * Pure: no clock, no storage.
 */
import { fold } from "../trade_words.js";
import { isTime } from "./time.js";

const idOf = (e) => `${e.kind}/${e.key}`;
export function overlaid(entries, tried) {
  const over = new Map(tried.map((e) => [idOf(e), e])), real = new Set(entries.map(idOf));
  return [...entries.map((e) => over.get(idOf(e)) ?? e), ...tried.filter((e) => !real.has(idOf(e)))].filter((e) => !e.gone);
}

const suits = (f, v) => {
  if (v == null) return v ?? null;
  if (f.type === "number") return typeof v === "number" ? v : undefined;
  if (f.type === "yes/no") return typeof v === "boolean" ? v : undefined;
  if (f.type === "time") return isTime(v) ? v : undefined;
  if (f.type === "date") return typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) ? v : undefined;
  if (typeof v === "boolean") return undefined;
  return !f.choices ? String(v) : f.choices.find((c) => fold(c) === fold(String(v)));
};
export function fitted(entries, manifests) {
  const kinds = new Map(manifests.flatMap((m) => m.adds.map((k) => [k.id, k]))), names = new Map();
  return entries.map((e) => {
    const k = kinds.get(e.kind); if (!k) return e;
    const row = { ...e.row }, unfit = {};
    for (const [p, f] of Object.entries(k.properties)) { const v = suits(f, row[p]); if (v === undefined) { unfit[p] = row[p]; row[p] = null; } else row[p] = v; }
    // the property that names each may be another one now: the name it had is kept until it is given one
    let name = row[k.key] ?? e.name; const all = names.get(k.id) ?? names.set(k.id, new Set()).get(k.id);
    for (let n = 2, had = name; all.has(fold(name)); n += 1) name = `${had} ${n}`;
    all.add(fold(name)); row[k.key] = name;
    return { ...e, name, row, ...(Object.keys(unfit).length ? { unfit } : {}) };
  });
}
export function storable({ unfit, ...e }) {
  return unfit ? { ...e, row: { ...e.row, ...Object.fromEntries(Object.entries(unfit).filter(([p]) => e.row[p] == null)) } } : e;
}

/** elsewhere: kinds another draft keeps. What was tried on those waits for that one. */
export const triedIn = (tried, { manifest, pid, elsewhere = [] }) => { const mine = new Set(manifest.adds.map((k) => k.id)); return tried.filter((e) => mine.has(e.kind) || (e.piece === pid && !elsewhere.includes(e.kind))); };

/** real: every entry that stands, of the kinds in question; moved: the same with a renamed choice moved; manifests: those that will be on. */
export function keptFrom({ real, moved, tried, manifests, me }) {
  const now = new Map(real.map((e) => [idOf(e), e])), out = new Map(moved.filter((e, i) => e !== real[i]).map((e) => [idOf(e), e])), keeps = new Set(manifests.flatMap((m) => m.adds.map((k) => k.id)));
  let kept = 0, changed = 0, taken = 0, emptied = 0;
  const mine = fitted(tried.filter((e) => keeps.has(e.kind)), manifests), over = new Set(mine.map(idOf)), names = new Set(moved.filter((e) => !over.has(idOf(e))).map((e) => `${e.kind}/${fold(e.name)}`));
  for (const { unfit, base, piece, ...e } of mine) {
    const was = now.get(idOf(e)) ?? null, name = `${e.kind}/${fold(e.name)}`;
    if (e.gone && base == null) continue;
    if ((was?.rev ?? null) !== (base ?? null)) { changed += 1; if (was) names.add(`${was.kind}/${fold(was.name)}`); continue; }
    if (!e.gone && names.has(name)) { taken += 1; continue; }
    if (!e.gone) names.add(name);
    emptied += Object.keys(unfit ?? {}).length; kept += 1;
    out.set(idOf(e), { ...e, by: was ? was.by : me.name ?? null });
  }
  return { puts: [...out.values()], kept, changed, taken, emptied };
}
