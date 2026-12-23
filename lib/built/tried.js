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
 *                                     unsigned: n whose sign-off was only tried, shut: n that would change what is signed
 *   numbered({ puts, real, next, manifests })    numbers given while trying, made sure of before they are real. One the owner brought in from their
 *                                     sheet (`brought: [property]` on the entry) stays as it is
 * Pure: no clock, no storage.
 */
import { fold } from "../trade_words.js";
import { breaks } from "./signs.js";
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
  const now = new Map(real.map((e) => [idOf(e), e])), out = new Map(moved.filter((e, i) => e !== real[i]).map((e) => [idOf(e), e])), keeps = new Set(manifests.flatMap((m) => m.adds.map((k) => k.id))), given = new Set(manifests.flatMap((m) => m.adds.filter((k) => k.properties[k.key].numbered).map((k) => k.id)));
  let kept = 0, changed = 0, taken = 0, emptied = 0, unsigned = 0, shut = 0;
  const mine = fitted(tried.filter((e) => keeps.has(e.kind)), manifests), over = new Set(mine.map(idOf)), names = new Set(moved.filter((e) => !over.has(idOf(e))).map((e) => `${e.kind}/${fold(e.name)}`));
  for (const { unfit, base, piece, ...e } of mine) {
    const was = now.get(idOf(e)) ?? null, name = `${e.kind}/${fold(e.name)}`;
    if (e.gone && base == null) continue;
    if ((was?.rev ?? null) !== (base ?? null)) { changed += 1; if (was) names.add(`${was.kind}/${fold(was.name)}`); continue; }
    // a name that is a number Hubricon gave is no clash: numbered(), below, gives it again. The owner's own, from their sheet, is never given again
    if (!e.gone && names.has(name) && !(base == null && given.has(e.kind) && !e.brought?.length)) { taken += 1; continue; }
    // the owner may take a sign-off off while trying; the real one still stands, and so does what it closed
    if (was && breaks(was, e)) { shut += 1; names.add(`${was.kind}/${fold(was.name)}`); continue; }
    if (!e.gone) names.add(name);
    emptied += Object.keys(unfit ?? {}).length; kept += 1;
    // a sign-off made while trying isn't one: only what really stood signed stays signed
    const { signed, ...bare } = e; if (JSON.stringify(signed ?? null) !== JSON.stringify(was?.signed ?? null)) unsigned += 1;
    out.set(idOf(e), { ...bare, ...(was?.signed ? { signed: was.signed } : {}), by: was ? was.by : me.name ?? null });
  }
  return { puts: [...out.values()], kept, changed, taken, emptied, unsigned, shut };
}
/**
 * Numbers given while trying, before what holds them really goes in: one the business gave out meanwhile is given again, and what names it follows.
 * -> { puts, numbers: [{ at, was, next }] } for the store. real: the entries that stand; next: the store's numbers.
 */
export function numbered({ puts, real, next, manifests }) {
  const there = new Set(real.map(idOf)), now = new Map(Object.entries(next)), named = new Map(); let out = [...puts];
  for (const k of manifests.flatMap((m) => m.adds)) for (const [p, f] of Object.entries(k.properties)) if (f.numbered) {
    const { from, before = "" } = f.numbered, at = `${k.id}/${p}`, taken = new Set(real.filter((e) => e.kind === k.id).map((e) => fold(String(e.row[p] ?? ""))));
    const nOf = (v) => (typeof v === "string" && v.startsWith(before) && /^\d{1,12}$/.test(v.slice(before.length)) ? Number(v.slice(before.length)) : null), isTheirs = (e) => Boolean(e.brought?.includes(p)), fresh = out.filter((e) => e.kind === k.id && !e.gone && !there.has(idOf(e)));
    // the owner's own numbers, in from their sheet, stay as they are, and the next one given comes after the highest of them
    for (const e of fresh.filter(isTheirs)) { const v = String(e.row[p] ?? ""), n = nOf(v) ?? (/^\d{1,12}$/.test(v) ? Number(v) : null); taken.add(fold(v)); if (n !== null) now.set(at, Math.max(from, now.get(at) ?? 0, n + 1)); }
    const mine = fresh.filter((e) => !isTheirs(e)).sort((a, b) => (nOf(a.row[p]) ?? Infinity) - (nOf(b.row[p]) ?? Infinity));
    for (const e of mine) {
      const had = e.row[p]; let n = nOf(had), least = Math.max(from, now.get(at) ?? 0); if (n === null || n < least || taken.has(fold(had))) { n = least; while (taken.has(fold(`${before}${n}`))) n += 1; }
      const v = `${before}${n}`; now.set(at, n + 1); if (v === had) continue;
      if (k.key === p) named.set(`${k.id}/${fold(e.name)}`, v);
      out = out.map((x) => (x === e ? { ...e, row: { ...e.row, [p]: v }, ...(k.key === p ? { name: v } : {}) } : x));
    }
  }
  if (named.size) out = out.map((e) => { const k = manifests.flatMap((m) => m.adds).find((x) => x.id === e.kind); let row = e.row; for (const [p, to] of Object.entries(k?.links ?? {})) { const v = named.get(`${to}/${fold(String(row[p] ?? ""))}`); if (v) row = { ...row, [p]: v }; } return row === e.row ? e : { ...e, row }; });
  return { puts: out, numbers: [...now].filter(([a, n]) => next[a] !== n).map(([at, n]) => ({ at, was: next[at] ?? null, next: n })) };
}
