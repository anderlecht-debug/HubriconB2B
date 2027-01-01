/**
 * The introduction, drawn (lib/intro.js introOf). Two pieces:
 *
 *   introCard(intro)         on Today: the one job to do now with its one button, and the rest named beside it. When all
 *                            are done, what to do from here, and the button that puts it away
 *   introStrip(intro, now)   on the page a job is done on: one line under the bar, with what to press and, once it is
 *                            done, what they now know and the way to the next. now is the job's key; null draws nothing.
 *                            away: nothing stands on their Today, so the line is put away here and never sends them back to it
 *
 * The strip takes its own room at the top of the page and covers nothing. Pure: strings in, a string out.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const go = (j, label, cls) => `<a class="${cls}" href="${esc(j.href)}" data-intro-go="${esc(j.key)}">${esc(label)}</a>`;
const count = (i) => `${i.done} of ${i.total} done`;

export function introCard(i, { seat = null } = {}) {
  if (!i?.on) return "";
  const staff = Boolean(seat?.map);   // someone with no Built; only the owner, who has no seat on their view, adds people
  const at = i.jobs.find((j) => j.key === i.now);
  const main = at
    ? `<h2 class="in-t" id="in-h">${esc(at.title)}</h2><p class="in-s">${esc(at.says)}</p><p class="in-do">${go(at, at.go, "ow-action")}</p>`
    : `<h2 class="in-t" id="in-h">That's how it works.</h2><p class="in-s">Look at Today in the morning. ${staff ? "Open a name when you want to know more, and search before you call."
      : "When something still gets done by hand, say it in Hubris."}</p>`
      + (seat ? "" : `<p class="in-s">Add someone under Your people in <a href="#wiring">Settings</a>, and they get a short start like this one of their own.</p>`)
      + `<p class="in-do"><button type="button" class="ow-action" data-intro-hide>Put this away</button></p>`;
  // what is done, then what comes after the one beside it
  const rows = [...i.jobs.filter((j) => j.done), ...i.jobs.filter((j) => !j.done && j.key !== i.now)].map((j) => `<li class="in-j${j.done ? " is-done" : ""}">`
    + (j.done ? `<span>${esc(j.was)}</span><b class="ws-state">Done</b>` : go(j, j.title, "in-l")) + `</li>`).join("");
  return `<aside class="ws-card in" data-intro aria-labelledby="in-h"><div class="in-m"><p class="ws-label in-k">Get used to it by using it · ${count(i)}</p>${main}</div>`
    + `<div class="in-f">${rows ? `<ul class="in-js" aria-label="${at ? "The others" : "What you did"}">${rows}</ul>` : ""}`
    + (at ? `<button type="button" class="ow-later" data-intro-hide>Put this away</button><span class="in-away">It stays under your initial.</span>` : "") + `</div></aside>`;
}

export function introStrip(i, now, { away = false } = {}) {
  const j = i?.on && i.jobs.find((x) => x.key === now);
  if (!j) return "";
  const next = i.jobs.find((x) => x.key === i.now);
  return `<aside class="in-strip${j.done ? " is-done" : ""}" data-intro-strip tabindex="-1" role="status" aria-live="polite"><p><b>${esc(j.done ? j.was : j.title)}.</b> ${esc(j.done ? j.learned : j.on)}</p>`
    + `<p class="in-strip-a">${j.done ? (next ? go(next, `Next: ${next.next}`, "ws-btn ws-btn-1") : "") : ""}${away ? `<button type="button" class="ow-later" data-intro-hide>Put this away</button>` : `<a class="ws-btn${next || !j.done ? " in-back" : ""}" href="#home">Back to Today</a>`}</p></aside>`;
}
