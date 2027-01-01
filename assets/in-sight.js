// Time as a run of a draft is given it (assets/built-frame.js). A browser slows a page behind another window: its timers go once a second, so the same
// check takes longer there and nothing about it is wrong. While the page is hidden a second counts as half of one. In sight every second counts whole.
export const SLOWED = 2;
/**
 * f once ms have gone by, on time behind another window too, where a chain of a page's own timers comes to go once a minute and a check that takes seconds
 * in sight would never end. Out of sight the wait is kept by a worker (assets/alarm.js); where there can be none, by the page as before.
 */
let alarm = null, no = 0; const due = new Map();
export function later(f, ms) {
  if (!document.hidden || alarm === false || !globalThis.Worker) return void setTimeout(f, ms);
  if (!alarm) try {
    alarm = new Worker("/assets/alarm.js"); alarm.onmessage = ({ data: id }) => { const g = due.get(id); due.delete(id); g?.f(); };
    alarm.onerror = () => { alarm = false; for (const { f: g, ms: left } of due.values()) setTimeout(g, left); due.clear(); };
  } catch { alarm = false; return void setTimeout(f, ms); }
  due.set((no += 1), { f, ms }); alarm.postMessage({ id: no, ms });
}
export function sightClock({ doc = document, now = () => performance.now(), later: wait = later } = {}) {
  let at = now(), sum = 0, hid = doc.hidden, last = -Infinity;
  const count = () => { const t = now(); sum += (t - at) / (hid ? SLOWED : 1); if (hid) last = t; at = t; hid = doc.hidden; return sum; };
  doc.addEventListener("visibilitychange", count);
  return { now: count,
    /** Whether any of the time since `from` (performance.now) was spent hidden. */
    slowed: (from) => { count(); return last >= from; },
    /** null once `ms` of it have gone by, or as soon as `done` says nobody waits any more. */
    limit(ms, done = () => false) { const end = count() + ms; return new Promise((r) => { const look = () => { const left = end - count(); if (left <= 0 || done()) r(null); else wait(look, Math.min(left, 500)); }; look(); }); } };
}
