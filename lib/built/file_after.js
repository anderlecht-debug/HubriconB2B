/**
 * The last file of a list of theirs, where it came in after software of theirs last took one: { file, at, by } | null (lib/built/newer_file.js says what of it
 * that software lacks). setup: the business's own. since: when that software last took a sheet of them, or was made. Pure: no clock, no storage, no network.
 */
export function fileAfter(setup, kind, since) {
  const last = Object.hasOwn(setup?.own_sheets ?? {}, kind) ? setup.own_sheets[kind] : null;
  return last?.at && since && Date.parse(last.at) > Date.parse(since) ? { file: last.name, at: last.at, by: last.by && typeof last.by === "object" ? (last.by.role === "owner" ? null : last.by.name ?? null) : last.by ?? null } : null;
}
