/**
 * Who may take away what somebody else's work stands on (docs/build/ACCESS.md): a list of the business's own that the owner sent as a file, or that the
 * owner's own software reads (docs/build/BUILDER.md), is only the owner's to take off, or to rename, retype or take things out of. Everybody else with a
 * full seat goes on adding to it and filling it in. The same rule as a file's own (lib/files_sent.js mayTakeOut), refused where the change is made.
 *
 *   readersOf(store, clientId)         [{ id, name, reads: { [kind]: [property] } }], the software of theirs that is on or being tried. store: lib/built/store.js
 *   readBy(readers, kind, props)       those that read the kind, or one of these properties of it
 *   sentAs(setup, kind)                the files this kind was made from or filled by, the newest first: [{ name, by }]
 *   ownersAlone({ setup, kind, seat, me, readers, typed })   why this person may not take it away, in a sentence, or null. typed: it is one thing somebody
 *                                      entered by hand, so no file holds it
 *   named(readers)                     "Sling inspections and Sling shop board"
 *   warned(readers, says)              what the owner reads before they do it themselves, with the software named, or ""
 * Pure but for readersOf, whose one read is the store.
 */
import { mayTakeOut, sentOf } from "./files_sent.js";

const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
export const named = (readers) => list(readers.map((r) => r.name));

export async function readersOf(store, clientId) {
  const pieces = (await store.pieces(clientId)).filter((p) => !p.taken_out_at && (p.on ?? p.draft) != null);
  return Promise.all(pieces.map(async (p) => ({ id: p.id, name: p.name, on: p.on != null, reads: (await store.version(clientId, p.id, p.on ?? p.draft, { files: false })).manifest.reads ?? {} })));
}
export const readBy = (readers, kind, props = null) => (readers ?? []).filter((r) => Object.hasOwn(r.reads, kind) && (!props || props.some((p) => r.reads[kind].includes(p))));

export function sentAs(setup, kind) {
  const files = sentOf(setup).toReversed().filter((f) => (f.rows ?? []).some((r) => r.kind === kind)).map((f) => ({ name: f.name, by: f.by ?? null }));
  const last = setup?.own_sheets?.[kind], pile = setup?.pile?.[kind]?.files ?? [];
  if (last && !files.some((f) => f.name === last.name)) files.unshift({ name: last.name, by: last.by ?? null });
  // from before who sent a file was kept
  if (!files.length && pile.length) files.push({ name: pile.at(-1), by: null });
  return files;
}

export function ownersAlone({ setup, kind, seat, me = null, readers = [], typed = false }) {
  if (seat?.role === "owner") return null;
  const theirs = typed ? null : sentAs(setup, kind).find((f) => !mayTakeOut(f.by, seat, me));
  if (theirs) return `The owner sent this in ${theirs.name}, so only the owner can do that.`;
  return readBy(readers, kind).length ? "The owner's own software reads this, so only the owner can do that." : null;
}

export const warned = (readers, says) => (readers.length ? `Your software ${named(readers)} ${readers.length === 1 ? "stands" : "stand"} on it, and ${readers.length === 1 ? "has" : "have"} ${says}` : "");
