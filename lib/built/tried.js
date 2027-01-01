/**
 * What the owner enters while trying a draft (docs/build/BUILDER.md, section 3). It is kept beside what the business really entered, never in it:
 * only a draft of theirs reads it, over the real entries, and it outlives a new version, a reload and seeing the draft as somebody else.
 *
 *   overlaid(entries, tried)          the tried one in place of the real one, and what was taken out left out
 *   seenIn({ real, tried, manifest, manifests })    the entries as a draft reads them, in the words of its own version (manifest). A value that no longer
 *                                     suits its property reads as empty; the value itself stays on the entry, in `unfit`. What was taken out holds no name
 *   storable(entry)                   an entry on its way to the store: what no longer fitted and wasn't changed is put back
 *   restated({ seen, tried, puts })   the tried ones that read otherwise than they are kept, to keep with the next save
 *   triedIn(tried, { manifest, pid, elsewhere })    those that belong to one piece
 *   turnedOn({ real, tried, manifest, manifests, me, next })  what turning the draft on keeps of them, for the store:
 *                                     { puts: [entry], numbers: [{ at, was, next }], kept, changed: n somebody changed since, taken: n whose name is
 *                                     another's now, emptied: n values, unsigned: n whose sign-off was only tried, shut: n that would change what is
 *                                     signed, loose: n that named something that is left out, or that isn't there any more }
 *   numbered({ puts, real, next, manifests })    numbers given while trying, made sure of before they are real. One the owner brought in from their
 *                                     sheet (`brought: [property]` on the entry) stays as it is
 * A tried entry holds the key of what each of its links named when it was written (`ties`), so a link follows that very thing whatever it is called since,
 * in the draft or in the version that is on, and never goes to another that comes to have its name. What is real links by name alone, and has none.
 * A name can change on the way: two of one name, a number given again, a choice called something else. Every link follows, in one place (follow).
 * Pure: no clock, no storage.
 */
import { fold } from "../trade_words.js";
import { movedRows } from "./check.js";
import { breaks, closed } from "./signs.js";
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
const byKind = (manifests) => new Map(manifests.flatMap((m) => m.adds.map((k) => [k.id, k]))), at = (kind, name) => `${kind}/${fold(String(name))}`;
/** Values and names as a version has them. first: which entries keep their name when two have the same one. -> the entries, and what one that got another name would have gone by. */
function fit(entries, kinds, first = () => true) {
  const names = new Set(), wish = new Map(), out = new Map();
  for (const e of [...entries.filter(first), ...entries.filter((e) => !first(e))]) {
    const k = kinds.get(e.kind); if (!k) { out.set(e, e); continue; }
    const row = { ...e.row }, unfit = {};
    for (const [p, f] of Object.entries(k.properties)) { const v = suits(f, row[p]); if (v === undefined) { unfit[p] = row[p]; row[p] = null; } else row[p] = v; }
    // the property that names each may be another one now: the name it had is kept until it is given one
    const had = row[k.key] ?? e.name; let name = had;
    for (let n = 2; names.has(at(k.id, name)); n += 1) name = `${had} ${n}`;
    if (name !== had) wish.set(idOf(e), had);
    names.add(at(k.id, name)); row[k.key] = name;
    out.set(e, { ...e, name, row, ...(Object.keys(unfit).length ? { unfit } : {}) });
  }
  return { entries: entries.map((e) => out.get(e)), wish };
}
const indexOf = (entries) => new Map(entries.filter((e) => !e.gone).map((e) => [at(e.kind, e.name), idOf(e)]));
/** Which thing each link of each entry names: { id: { property: id } }: the one it was tied to when it was written (lib/built/bridge.js), there still or not, else find(entry, kind, name, property) -> id or null. */
const pointsOf = (entries, kinds, find) => new Map(entries.filter((e) => !e.gone).map((e) => [idOf(e), Object.fromEntries(Object.entries(kinds.get(e.kind)?.links ?? {}).filter(([p, to]) => kinds.has(to) && e.row[p] != null && e.row[p] !== "").map(([p, to]) => [p, e.ties?.[p] ? `${to}/${e.ties[p]}` : find(e, to, e.row[p], p)]).filter(([, id]) => id))]));
/**
 * What links to a thing says the name it goes by now, whatever changed that name. The one place that does so. Where a thing goes by what it links to, its
 * own name moves with it, and so does what links to it. first(entry): keeps its name before others. stuck(entry, property): signed, so it stays.
 */
function follow(entries, points, kinds, { first = () => false, stuck = () => false } = {}) {
  const now = new Map(entries.map((e) => [idOf(e), e])), moved = new Set();
  for (let turn = 0, more = true; more && turn < 20; turn += 1) {
    more = false;
    for (const [id, to] of points) for (const [p, tid] of Object.entries(to)) {
      const e = now.get(id), t = now.get(tid); if (!e || e.gone || !t || t.gone || fold(String(e.row[p] ?? "")) === fold(t.name) || stuck(e, p)) continue;
      const names = kinds.get(e.kind).key === p; now.set(id, { ...e, row: { ...e.row, [p]: t.name }, ...(names ? { name: t.name } : {}) }); if (names) moved.add(id); more = true;
    }
  }
  // two that come to go by one name: a real one keeps it, then whichever had it already. One that went by what it links to then names nothing, here as in the real one
  if (moved.size) {
    const used = new Set(), rank = (e) => (first(e) ? 0 : moved.has(idOf(e)) ? 2 : 1);
    for (const e of [...now.values()].filter((e) => !e.gone && kinds.has(e.kind)).sort((a, b) => rank(a) - rank(b))) { let name = e.name; for (let n = 2; used.has(at(e.kind, name)); n += 1) name = `${e.name} ${n}`; used.add(at(e.kind, name)); if (name !== e.name) { const { key } = kinds.get(e.kind), { [key]: gone, ...ties } = e.ties ?? {}; now.set(idOf(e), { ...e, name, row: { ...e.row, [key]: name }, ...(e.ties ? { ties } : {}) }); } }
  }
  return entries.map((e) => now.get(idOf(e)));
}
/**
 * What a draft reads: the entries that really stand, with what was tried over them, in the words of the draft's version. Links are told apart by what they
 * named where they were written: of a real entry among the real ones, of a tried one among all of them as they were last kept.
 */
function look({ real, tried, manifest, manifests }) {
  const kinds = byKind(manifests), mine = new Set(tried.map(idOf)), own = (e) => mine.has(idOf(e)), raw = overlaid(real, tried), live = new Set(raw.map(idOf));
  const theirs = indexOf(real), here = indexOf([...raw.filter((e) => !own(e)), ...raw.filter(own)]);
  const points = pointsOf(raw, kinds, (e, to, name) => { const r = own(e) ? null : theirs.get(at(to, name)); return r && live.has(r) ? r : here.get(at(to, name)) ?? null; });
  const { entries, wish } = fit(manifest ? movedRows(raw, manifest) : raw, kinds, (e) => !own(e));
  return { entries: follow(entries, points, kinds, { first: (e) => !own(e) }), wish };
}
export const seenIn = (of) => look(of).entries;
/** The tried entries as a draft shows them, where that isn't how they are kept: kept with the next save in it, so names and what links to them are never of two versions. */
export function restated({ seen, tried, puts }) {
  const now = new Map(seen.map((e) => [idOf(e), e])), going = new Set(puts.map(idOf));
  return tried.flatMap((e) => { const x = now.get(idOf(e)); return !x || e.gone || going.has(idOf(e)) || JSON.stringify([x.name, storable(x).row]) === JSON.stringify([e.name, e.row]) ? [] : [x]; });
}
export function storable({ unfit, ...e }) {
  return unfit ? { ...e, row: { ...e.row, ...Object.fromEntries(Object.entries(unfit).filter(([p]) => e.row[p] == null)) } } : e;
}

/** elsewhere: kinds another draft keeps. What was tried on those waits for that one. */
export const triedIn = (tried, { manifest, pid, elsewhere = [] }) => { const mine = new Set(manifest.adds.map((k) => k.id)); return tried.filter((e) => mine.has(e.kind) || (e.piece === pid && !elsewhere.includes(e.kind))); };

/** real: every entry that stands, of the kinds in question; tried: what is to be kept of the draft; manifest: the version going on; manifests: all that will be on; next: the store's numbers. */
export function turnedOn({ real, tried, manifest, manifests, me, next = {} }) {
  const kinds = byKind(manifests), moved = movedRows(real, manifest), now = new Map(real.map((e) => [idOf(e), e])), stands = new Map(moved.map((e) => [idOf(e), e])), given = (k) => Boolean(kinds.get(k).properties[kinds.get(k).key].numbered);
  const all = tried.filter((e) => kinds.has(e.kind) && !(e.gone && (e.base == null || !now.has(idOf(e))))), { entries: seen, wish } = look({ real, tried: tried.filter((e) => kinds.has(e.kind)), manifest, manifests }), shown = new Map(seen.map((e) => [idOf(e), e]));
  const mine = new Map(all.map((e) => [idOf(e), e.gone ? e : shown.get(idOf(e))])), out = new Map(), names = (e) => wish.get(idOf(e)) ?? e.name;
  for (const [id, e] of mine) { const was = now.get(id) ?? null; if ((was?.rev ?? null) !== (e.base ?? null)) out.set(id, "changed"); else if (was && breaks(was, e)) out.set(id, "shut"); }
  // what is left out keeps its real name, and that may be the name of another one tried: looked at again until nothing more is
  for (let more = true; more;) {
    more = false; const still = [...stands].filter(([id]) => !mine.has(id) || out.has(id)).map(([, e]) => e), used = new Set(still.map((e) => at(e.kind, e.name)));
    // what somebody signed names a thing by its name, so that name stays
    const held = new Set(still.flatMap((e) => Object.entries(kinds.get(e.kind)?.links ?? {}).filter(([p]) => e.row[p] != null && closed(now.get(idOf(e)), p)).map(([p, to]) => at(to, e.row[p]))));
    for (const [id, e] of mine) if (!out.has(id) && !e.gone) {
      const was = now.get(id); if (was && fold(e.name) !== fold(was.name) && held.has(at(was.kind, was.name))) { out.set(id, "shut"); more = true; }
      // a name that is a number Hubricon gave is no clash: numbered(), below, gives it again. The owner's own, from their sheet, is never given again
      else if (used.has(at(e.kind, names(e))) && !(e.base == null && given(e.kind) && !e.brought?.length)) { out.set(id, "taken"); more = true; }
    }
  }
  const count = (why) => [...out.values()].filter((x) => x === why).length, puts = new Map(moved.filter((e, i) => e !== real[i]).map((e) => [idOf(e), e])), used = new Set([...stands].filter(([id]) => !mine.has(id) || out.has(id)).map(([, e]) => at(e.kind, e.name)));
  let kept = 0, emptied = 0, unsigned = 0;
  for (const [id, e] of mine) {
    if (out.has(id)) continue;
    const { unfit, base, piece, signed, ties, ...bare } = e, was = now.get(id) ?? null; kept += 1; emptied += Object.keys(unfit ?? {}).length;
    if (!e.gone) { const had = names(e); let name = had; if (!(base == null && given(e.kind))) for (let n = 2; used.has(at(e.kind, name)); n += 1) name = `${had} ${n}`; used.add(at(e.kind, name)); bare.name = name; bare.row = { ...bare.row, [kinds.get(e.kind).key]: name }; }
    // a sign-off made while trying isn't one: only what really stood signed stays signed
    if (JSON.stringify(signed ?? null) !== JSON.stringify(was?.signed ?? null)) unsigned += 1;
    puts.set(id, { ...bare, ...(was?.signed ? { signed: was.signed } : {}), by: was ? was.by : me.name ?? null });
  }
  const { puts: counted, numbers } = numbered({ puts: [...puts.values()], real, next, manifests });
  // each link names the thing it named in the draft, by the name that thing really has now
  const first = new Map([...now, ...counted.map((e) => [idOf(e), e])]), inDraft = indexOf(seen), inReal = indexOf(real), here = (id) => id && first.has(id) && !first.get(id).gone ? id : null;
  const points = pointsOf([...first.keys()].map((id) => (out.has(id) ? now.get(id) : shown.get(id) ?? first.get(id))), kinds, (e, to, name, p) => {
    const id = idOf(e), d = out.has(id) ? null : inDraft.get(at(to, name)) ?? null; if (mine.has(id) && !out.has(id)) return d;
    const really = now.get(id)?.row[p]; return here(d) ?? (really == null ? null : here(inReal.get(at(to, really))));
  });
  const last = follow([...first.values()], points, kinds, { first: (e) => now.has(idOf(e)), stuck: (e, p) => closed(now.get(idOf(e)), p) }), ends = indexOf(last), loose = last.filter((e) => Object.entries(points.get(idOf(e)) ?? {}).some(([p, tid]) => ends.get(at(kinds.get(e.kind).links[p], e.row[p])) !== tid));
  const final = last.filter((e) => e !== now.get(idOf(e)));
  return { puts: final, numbers, kept, changed: count("changed"), taken: count("taken"), shut: count("shut"), emptied, unsigned, loose: loose.length };
}
/**
 * Numbers given while trying, before what holds them really goes in: one the business gave out meanwhile is given again.
 * -> { puts, numbers: [{ at, was, next }] } for the store. real: the entries that stand; next: the store's numbers.
 */
export function numbered({ puts, real, next, manifests }) {
  const there = new Set(real.map(idOf)), now = new Map(Object.entries(next)); let out = [...puts];
  for (const k of manifests.flatMap((m) => m.adds)) for (const [p, f] of Object.entries(k.properties)) if (f.numbered) {
    const { from, before = "" } = f.numbered, at = `${k.id}/${p}`, taken = new Set(real.filter((e) => e.kind === k.id).map((e) => fold(String(e.row[p] ?? ""))));
    const nOf = (v) => (typeof v === "string" && v.startsWith(before) && /^\d{1,12}$/.test(v.slice(before.length)) ? Number(v.slice(before.length)) : null), isTheirs = (e) => Boolean(e.brought?.includes(p)), fresh = out.filter((e) => e.kind === k.id && !e.gone && !there.has(idOf(e)));
    // the owner's own numbers, in from their sheet, stay as they are, and the next one given comes after the highest of them
    for (const e of fresh.filter(isTheirs)) { const v = String(e.row[p] ?? ""), n = nOf(v) ?? (/^\d{1,12}$/.test(v) ? Number(v) : null); taken.add(fold(v)); if (n !== null) now.set(at, Math.max(from, now.get(at) ?? 0, n + 1)); }
    const mine = fresh.filter((e) => !isTheirs(e)).sort((a, b) => (nOf(a.row[p]) ?? Infinity) - (nOf(b.row[p]) ?? Infinity));
    for (const e of mine) {
      const had = e.row[p]; let n = nOf(had), least = Math.max(from, now.get(at) ?? 0); if (n === null || n < least || taken.has(fold(had))) { n = least; while (taken.has(fold(`${before}${n}`))) n += 1; }
      const v = `${before}${n}`; now.set(at, n + 1); if (v === had) continue;
      out = out.map((x) => (x === e ? { ...e, row: { ...e.row, [p]: v }, ...(k.key === p ? { name: v } : {}) } : x));
    }
  }
  return { puts: out, numbers: [...now].filter(([a, n]) => next[a] !== n).map(([at, n]) => ({ at, was: next[at] ?? null, next: n })) };
}
