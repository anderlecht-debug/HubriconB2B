/**
 * The five steps on a page (lib/caller.js flowFor), for whoever is on a call: a rep's list (lib/team_page.js), the calls
 * room and practice (lib/caller_page.js). A bar with all five, and under it the one they are on. Its look is .fl-* in
 * assets/team.css.
 *
 *   flowPanel(flow, { step, words, there, book, kept })   the bar and one step
 *       step   0 to 4        words  { [step key]: what this rep wrote }        there  the time where the lead is
 *       book   the markup the last step books the demo with                    kept   false when their words could not be kept
 *   flowBar(flow, step)      the five alone
 *   sidePanel(flow, view)    what is beside the flow: SIDES' keys, or null
 *   pointsOf(list)           a list of points
 *   keptSaid(kept)           the line under their words
 *   SIDES                    [[view, its name]]
 *
 * Controls: data-flow (a step), data-side (a side view), data-own-words (their words for a step).
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const SIDES = [["pushback", "They push back"], ["gatekeeper", "Someone else answered"], ["voicemail", "Voicemail"], ["calledBack", "They called back"], ["nowhere", "Stuck"], ["never", "Never said"]];
export const keptSaid = (kept) => (kept ? "Kept on this device. Only you see them." : "This browser won't keep them. They're here until you close the page.");
export const pointsOf = (list) => `<ul class="fl-get">${list.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;

/** All five, the one they are on marked: over the step itself, and over whatever is open beside it. */
export function flowBar(flow, step = 0) {
  return `<ol class="fl-bar" aria-label="The five steps">${flow.steps.map((x, j) => `<li><button type="button" data-flow="${x.key}"${j === step ? ' class="is-here" aria-current="step"' : j < step ? ' class="is-done"' : ""}>${esc(x.tab)}</button></li>`).join("")}</ol>`;
}

export function flowPanel(flow, { step = 0, words = {}, there = null, book = "", kept = true } = {}) {
  const i = Math.max(0, Math.min(flow.steps.length - 1, step)), at = flow.steps[i], next = flow.steps[i + 1], own = words[at.key] ?? "";
  const problems = at.key === "problem" ? `<div class="fl-asks"><p class="fl-k">${flow.makes ? `For ${esc(flow.makes[0].toLowerCase() + flow.makes.slice(1))}, ask about one` : "Ask about one"}</p><dl>${flow.problems.map((p) => `<div><dt>${esc(p.ask)}</dt><dd>${esc(p.does)}</dd></div>`).join("")}</dl></div>` : "";
  return flowBar(flow, i)
    + `<div class="fl-step${own ? " has-words" : ""}" data-flow-at="${at.key}"><div class="fl-top"><h3 tabindex="-1">${esc(at.name)}</h3><p>${esc(at.why)}</p></div>`
    + `<div class="fl-body">${pointsOf(at.get)}${problems}`
    + (at.example ? `<p class="fl-eg"><span class="fl-k">Example</span> ${esc(at.example)}</p>` : "")
    + (at.careful ? `<p class="fl-careful">${esc(at.careful)}</p>` : "")
    + (at.key === "demo" && there ? `<p class="fl-there">It's ${esc(there)} where they are.</p>` : "") + (at.key === "demo" ? book : "") + `</div>`
    + `<div class="fl-own"><label for="fl-own">Your words</label><textarea id="fl-own" data-own-words="${at.key}" rows="3" maxlength="2000" placeholder="How you'd say it">${esc(own)}</textarea>`
    + `<p class="fl-kept" data-words-kept>${keptSaid(kept)}</p></div>`
    + `<div class="fl-on"><p><b>${next ? "Move on when" : "Done when"}</b> ${esc(at.next[0].toLowerCase() + at.next.slice(1))}</p>${next ? `<button type="button" data-flow="${next.key}">Next: ${esc(next.name)}</button>` : ""}</div></div>`;
}

export function sidePanel(flow, view) {
  const name = SIDES.find(([k]) => k === view)?.[1];
  if (!name) return null;
  const body = view === "pushback"
    ? `<p class="fl-careful">${esc(flow.clarify)}</p><div class="fl-they">${flow.objections.map((o) => `<details><summary>${esc(o.they)}</summary>${pointsOf(o.points)}</details>`).join("")}</div>`
    : pointsOf(flow[view]);
  return `<div class="fl-step" data-side-at="${view}"><div class="fl-top"><h3 tabindex="-1">${esc(name)}</h3></div>${body}</div>`;
}
