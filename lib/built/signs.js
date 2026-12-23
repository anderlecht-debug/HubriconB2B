/**
 * What a sign-off closes (docs/build/BUILDER.md, section 3). `signed` on an entry: { approved: { by, id, at, locks } }, locks: true for all of it,
 * [properties], or false for none. The bridge says so in words; the store refuses whatever still gets there; in the database the table itself does.
 *
 *   closed(e, p)          whether property p of it is closed; p null: whether it may be taken out or not
 *   breaks(was, now)      whether going from one to the other changes what was closed. A sign-off going on or off is no change to what was signed
 */
export const closed = (e, p = null) => Object.values(e?.signed ?? {}).some((s) => s.locks === true || (Array.isArray(s.locks) && (p === null || s.locks.includes(p))));
export function breaks(was, now) {
  if (!was?.signed || was.gone || !closed(was)) return false;
  if (now.gone) return true;
  if (now.name !== was.name && Object.values(was.signed).some((s) => s.locks === true)) return true;
  return [...new Set([...Object.keys(was.row), ...Object.keys(now.row)])].some((p) => closed(was, p) && JSON.stringify(was.row[p] ?? null) !== JSON.stringify(now.row[p] ?? null));
}
