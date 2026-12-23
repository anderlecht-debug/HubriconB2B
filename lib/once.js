/**
 * One press, counted once. A press whose answer is lost on the way back may have been kept, and the owner can't tell, so
 * each carries an id of its own (assets/today-desk.js), kept in the setup in the same save as what it did.
 *
 *   onceOf(body)                 the press's id, or null
 *   wasKept(setup, once)         whether that press is already in this setup
 *   undoOf(setup, once)          what takes that press back, or null: kept with it, so one whose answer was lost can still be undone
 *   markOnce(store, once)        the store, whose every save of the setup keeps the id beside what is saved, and the save's own `undo` with it
 *
 * The last MOST are remembered: a press is asked about within seconds, never next week. Pure but for the store given to it.
 */
const MOST = 40, SMALL = 4000;   // characters of one undo: a longer one is not kept, and no Undo is offered for it after a lost answer
export const onceOf = (body) => (typeof body?.once === "string" && /^[\w-]{8,64}$/.test(body.once) ? body.once : null);
const pressed = (setup) => (Array.isArray(setup?.pressed) ? setup.pressed : []);
const idOf = (x) => (typeof x === "string" ? x : x?.id);
export const wasKept = (setup, once) => Boolean(once) && pressed(setup).some((x) => idOf(x) === once);
export const undoOf = (setup, once) => pressed(setup).find((x) => idOf(x) === once)?.undo ?? null;
export function markOnce(store, once) {
  if (!once) return store;
  const mark = (kind, { undo = null, ...file }) => (kind !== "setup" || !file.rows || wasKept(file.rows, once) ? file : { ...file, rows: { ...file.rows, pressed: [...pressed(file.rows), undo && JSON.stringify(undo).length <= SMALL ? { id: once, undo } : once].slice(-MOST) } });
  return { ...store, putInput: (id, kind, file) => store.putInput(id, kind, mark(kind, file)), swapInput: (id, kind, file) => store.swapInput(id, kind, mark(kind, file)) };
}
