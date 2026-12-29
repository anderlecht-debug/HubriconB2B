/**
 * The last copy of a business's files and map this server read, so a screen's many small reads don't read the files again (docs/build/BUILDER.md,
 * section 7). It is only ever a copy: the store is asked for its stamp every time, and the copy is used when that and the day are the same.
 * Kept by the business's own id and checked against it on the way out, so one business is never answered with another's.
 *
 *   keptBy({ most })             a cache for `most` businesses; the one used longest ago goes first
 *   mapFor(cache, { store, clientId, now, read })    -> { inputs, setup, map, as(seat) }    read: () => { inputs, setup }, with the day on them
 */
import { veil } from "../access.js";
import { localNow } from "../local_time.js";
import { ontologyOf } from "../ontology.js";

export const keptBy = ({ most = 6 } = {}) => ({ most, held: new Map(), reads: 0 });
const NONE = { rows: [], bills: [] };
/**
 * A piece finds a thing by its name and keeps that name, so it is given the values alone: the mark for what an assistant wrote
 * (lib/ai_words.js) is for our own screens. Over the whole piece the owner reads that their own Claude wrote it.
 */
export const unmarked = (inputs) => {
  const s = inputs?.setup, less = (xs) => (Array.isArray(xs) ? xs.map((x) => { if (!x?.ai) return x; const { ai: _, ...r } = x; return r; }) : xs);
  if (!s?.entered && !s?.edits) return inputs;
  return { ...inputs, setup: { ...s, ...(s.entered ? { entered: Object.fromEntries(Object.entries(s.entered).map(([k, xs]) => [k, less(xs)])) } : {}), ...(s.edits ? { edits: less(s.edits) } : {}) } };
};

export async function mapFor(cache, { store, clientId, now, read }) {
  const id = String(clientId), had = cache.held.get(id), stamp = (await store.stamp?.(clientId)) ?? null;
  const dayIn = (setup) => localNow(new Date(now), setup?.time_zone ?? setup?.timezone ?? "America/Chicago").date;
  if (had && stamp != null && had.id === id && had.stamp === stamp && had.day === dayIn(had.setup)) { cache.held.delete(id); cache.held.set(id, had); return had; }
  // the stamp was read before the files, so a save in between is seen at the next look
  const { inputs, setup } = await read(), map = ontologyOf(unmarked(inputs) ?? NONE), seen = new Map();
  cache.reads += 1;
  const kept = { id, stamp, day: dayIn(setup), inputs, setup, map, as(seat) { const k = `${seat.role} ${seat.costs} ${seat.prices}`; if (!seen.has(k)) seen.set(k, veil(map, seat)); return seen.get(k); } };
  cache.held.delete(id); cache.held.set(id, kept);
  while (cache.held.size > cache.most) cache.held.delete(cache.held.keys().next().value);
  return kept;
}
