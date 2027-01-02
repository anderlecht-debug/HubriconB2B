/**
 * What a piece of the owner's software reads that is not on their map any more, in words, with the press that puts it back (docs/build/BUILDER.md). Build
 * never says that a piece runs while something under it is gone, and the piece's own page says the same.
 *
 *   goneSaid(missing, setup, outs)     what is gone (lib/built/manifest.js missingFrom) as the owner reads it: [{ says, back: { kind } | { files } | { piece } | null, what }].
 *                                      back: what puts it back: a list by its kind, a file by when it was taken out, or the software that kept it. what: what
 *                                      comes back. outs: { [kind]: { piece, name, at, plural } } of the software that was taken out (lib/built/door.js standingOf)
 *   goneFor({ store, clientId, setup, load })   { [piece id]: goneSaid }, of the pieces that are on or being tried. The map is read (load) only where
 *                                      something was taken off it, since each screen asks
 * Server only.
 */
import { missingFrom } from "./built/manifest.js";
import { packOf } from "./files_out.js";
import { localNow, shortDay } from "./local_time.js";

const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1), has = (o, k) => Object.hasOwn(o ?? {}, k);
/** Who did it as the owner reads it: by name, else by what they are. */
const who = (by) => by?.name ?? (by?.role === "manager" ? "A manager" : null);
export function goneSaid(missing, setup, outs_ = {}) {
  const zone = setup?.time_zone ?? setup?.timezone ?? "America/Chicago", day = (at) => shortDay(localNow(new Date(at), zone).date), outs = (setup?.files_out ?? []).toReversed(), out = [];
  for (const m of missing) {
    const off = has(setup?.kinds_off, m.kind) && !has(setup?.kinds, m.kind) ? setup.kinds_off[m.kind] : null;
    if (off) { out.push({ says: who(off.by) ? `${who(off.by)} took ${off.spec.plural} off your map on ${day(off.at)}.` : `${off.spec.plural} came off your map${off.at ? ` on ${day(off.at)}` : ""}.`, back: { kind: m.kind }, what: off.spec.plural }); continue; }
    if (has(outs_, m.kind)) { const o = outs_[m.kind]; out.push({ says: `This reads the ${o.plural.toLowerCase()} ${o.name} kept. You took ${o.name} out on ${day(o.at)}.`, back: { piece: o.piece }, what: o.name }); continue; }
    // gone with a file that was taken out: the newest one that held this list, or for what Hubris reads itself the newest file of theirs
    const own = has(setup?.kinds, m.kind) || outs.some((o) => packOf(o).ids.includes(m.kind)), o = m.property ? null : outs.find((x) => { const p = packOf(x); return own ? p.ids.includes(m.kind) : p.known.length; });
    out.push({ says: `${cap(m.says)}.${o ? ` ${who(o.by) ?? "Somebody"} took out ${list(o.names.slice(0, 3))}${o.names.length > 3 ? " and more" : ""} on ${day(o.at)}.` : ""}`, back: o ? { files: o.at } : null, what: o ? list(o.names.slice(0, 2)) : null });
  }
  return out.filter((x, i) => out.findIndex((y) => y.says === x.says) === i);
}

export async function goneFor({ store, clientId, setup, load }) {
  const all = await store.pieces(clientId), off = all.filter((p) => p.taken_out_at && p.on == null && p.before.length); if (!off.length && !Object.keys(setup?.kinds_off ?? {}).length && !setup?.files_out?.length) return {};
  const pieces = all.filter((p) => !p.taken_out_at && (p.on ?? p.draft) != null); if (!pieces.length) return {};
  const outs = Object.fromEntries((await Promise.all(off.map(async (p) => (await store.version(clientId, p.id, p.before.at(-1), { files: false })).manifest.adds.map((k) => [k.id, { piece: p.id, name: p.name, at: p.taken_out_at, plural: k.plural }])))).flat());
  const [kept, ...at] = await Promise.all([load(), ...pieces.map((p) => store.version(clientId, p.id, p.on ?? p.draft, { files: false }))]); if (!kept?.map) return {};
  return Object.fromEntries(pieces.map((p, i) => [p.id, goneSaid(missingFrom(at[i].manifest, kept.map, at[i].had, at.filter((_, j) => j !== i).map((v) => v.manifest)), setup, outs)]).filter(([, g]) => g.length));
}
