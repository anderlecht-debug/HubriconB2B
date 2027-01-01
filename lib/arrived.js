/**
 * Whether a file that was sent is here (docs/build/TOGETHER.md). A connection can drop after the last line has been saved and
 * before the page is told, so the page never says a file failed because it stopped hearing: it asks, by the name it gave that
 * sending, and this reads the business's own log for it.
 *
 *   sentId(x)                                the name a page gave one sending, or null where it is not one
 *   arrivedOf({ store, clientId, sent, now })   { arrived: "done"|"saved"|null, read: { kind, lines }, moved }
 *        done   it went all the way through, and moved is its picture (lib/passage.js)
 *        saved  its lines are kept, and the rest is still going on, or stopped there
 *   savedSay(n)                              what an owner is told when something after the save went wrong
 */
import { PASSED } from "./passage.js";

const LOOK_BACK = 3600000;
export const sentId = (x) => (typeof x === "string" && /^[A-Za-z0-9-]{8,64}$/.test(x) ? x : null);

export async function arrivedOf({ store, clientId, sent, now }) {
  const none = { arrived: null, read: null, moved: null };
  if (!sentId(sent) || !store.logged) return none;
  const mine = (await store.logged(clientId, { whats: ["file_in", PASSED], from: new Date(now.getTime() - LOOK_BACK).toISOString() })).filter((l) => l.detail?.sent === sent);
  const had = mine.some((l) => l.what === "file_in") ? null : (await store.inputs(clientId).catch(() => null))?.setup?.last_sent;
  const kept = mine.find((l) => l.what === "file_in") ?? (had?.sent === sent ? { detail: had } : null), passed = mine.filter((l) => l.what === PASSED).at(-1);
  if (!kept && !passed) return none;
  const { sent: _s, ...rec } = passed?.detail ?? {};
  return { arrived: passed ? "done" : "saved", read: { kind: kept?.detail.kind ?? rec.kind, lines: kept?.detail.lines ?? rec.read?.lines ?? 0 }, moved: passed ? { ...rec, at: passed.at } : null };
}

export const savedSay = (n) => `${n === 1 ? "The 1 line of your file is" : `All ${n.toLocaleString("en-US")} lines of your file are`} saved, so there is no need to send it again. Something after that went wrong on my side. Open this page again in a minute to see what changed.`;
