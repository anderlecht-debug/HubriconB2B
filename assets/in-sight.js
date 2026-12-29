// Time as a run of a draft is given it (assets/built-frame.js). A browser slows a page behind another window: its timers go once a second, so the same
// check takes longer there and nothing about it is wrong. While the page is hidden a second counts as half of one. In sight every second counts whole.
export const SLOWED = 2;
export function sightClock({ doc = document, now = () => performance.now(), later = (f, ms) => setTimeout(f, ms) } = {}) {
  let at = now(), sum = 0, hid = doc.hidden, last = -Infinity;
  const count = () => { const t = now(); sum += (t - at) / (hid ? SLOWED : 1); if (hid) last = t; at = t; hid = doc.hidden; return sum; };
  doc.addEventListener("visibilitychange", count);
  return { now: count,
    /** Whether any of the time since `from` (performance.now) was spent hidden. */
    slowed: (from) => { count(); return last >= from; },
    /** null once `ms` of it have gone by, or as soon as `done` says nobody waits any more. */
    limit(ms, done = () => false) { const end = count() + ms; return new Promise((r) => { const look = () => { const left = end - count(); if (left <= 0 || done()) r(null); else later(look, Math.min(left, 500)); }; look(); }); } };
}
