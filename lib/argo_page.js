/**
 * Argo's card on the screen of one piece of software (docs/build/TOGETHER.md): what was checked, which version is on and
 * the one before it, for a list that runs (versionsCard) and for one the owner's AI built that waits for their yes
 * (checksCard). Strings in, a string out; lib/build_history.js and lib/ai_draft.js work out what it says.
 */
import { glyph, systemLine } from "./icons.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (n) => Number(n).toLocaleString("en-US");

/** One thing looked at: passed, waiting on a file, or not passed, in words as well as by its mark. */
const check = ({ ok, says, look }) => `<li class="${ok ? "is-ok" : ok === null || look ? "is-open" : "is-no"}">${glyph(ok ? "check" : ok === null ? "clock" : "alert")}<span class="sr-only">${ok ? "Fine: " : ok === null ? "Waiting: " : look ? "Look at this: " : "Wrong: "}</span>${esc(says)}</li>`;
const card = (body, attr) => `<section class="ws-card ar" ${attr}>${systemLine("argo")}${body}</section>`;

/** Whose hand it was, and whether their AI asked for it. */
const whose = (r) => (r.ai ? (r.by === "You" ? "Your AI, with your yes" : `Your AI, with a yes from ${r.by}`) : r.by);

export function checksCard(d) {
  const was = d.replaces ? `<div class="ar-two"><div><p class="ws-label">The one you have</p><p>${esc(d.wasSaid)}</p></div><div><p class="ws-label">This one</p><p>${esc(d.said)}</p></div></div>` : "";
  const p = d.parts, part = (label, rows) => (rows.length ? `<h3 class="ws-label">${label}</h3><ul class="ar-c" data-part>${rows.map((r) => `<li>${r}</li>`).join("")}</ul>` : "");
  const held = p ? part("The other figures on it, and how each is worked out", p.figures.map((f) => `“${esc(f.words)}” is ${esc(f.says)}.`)) + part("What you can fill in or press", p.acts.map(esc)) + part("What else is on it", p.shows.map(esc))
    + (p.words.length ? `<p class="ow-note" data-ai-words>Your AI's words: ${p.words.map((w) => `“${esc(w)}”`).join(", ")}.</p>` : "") : "";
  return card(`<h2 class="ws-label">${d.why ? "Checked, and it can't go on" : "Checked on your own files before it reached you"}</h2><ul class="ar-c">${d.checks.map(check).join("")}</ul>${d.why ? `<p class="ar-why">${esc(d.why)}</p>` : ""}${held}${was}`, "data-argo-checks");
}

export function versionsCard(name, h) {
  const state = h.state === "held" ? { ok: false, says: "It could not be worked out, so it is held and shows nothing" } : h.state === "recalled" ? { ok: false, says: "Its last change could not be worked out, so the version before it is showing" }
    : h.state === "waits" ? { ok: null, says: `Waits for ${h.needs}` } : { ok: true, says: `Worked out on your files as they are now: ${h.total ? `${n$(h.total)} on it` : "nothing on it today"}` };
  const checks = [state, ...(h.checked ? [{ ok: true, says: `Every list was last worked out again on ${h.checked}. One that can't be worked out shows nothing, or the version before it, until it is mended` }] : [])];
  const rows = h.rows.map((r) => `<tr><td>${esc(r.day)}</td><td>${esc(r.what)}</td><td>${esc(whose(r))}</td><td>${r.says ? esc(r.says) : ""}${r.asked ? `<span class="ar-as">${r.asked_ai ? "Your AI says you asked" : "You asked"}: “${esc(r.asked)}”</span>` : ""}</td></tr>`).join("");
  const back = h.before ? `<div class="ar-back"><div><p class="ws-label">The version before${h.before.until ? `, on until ${esc(h.before.until)}` : ""}</p><p>${esc(h.before.says)}${h.before.total == null ? "" : ` It has ${n$(h.before.total)} on it today.`}</p></div><button class="ws-btn" type="button" data-own-back="${esc(name)}" data-own-ver="${esc(h.ver)}">Put it back</button></div>`
    : `<p class="ow-note">Nothing before it to put back. When it is changed, the version you have now is kept here.</p>`;
  return card(`<h2 class="ws-label">The version that is on${h.since ? `, since ${esc(h.since)}` : ""}</h2><ul class="ar-c">${checks.map(check).join("")}</ul>${rows ? `<table class="mv-t ar-t"><thead><tr><th scope="col">Day</th><th scope="col">What happened</th><th scope="col">Who</th><th scope="col">What it then was</th></tr></thead><tbody>${rows}</tbody></table>` : ""}${h.more ? `<p class="ow-note">And ${n$(h.more)} before that.</p>` : ""}${back}`, "data-argo");
}
