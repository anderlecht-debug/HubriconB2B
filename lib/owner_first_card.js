/**
 * The first card on Today, from lib/owner_first.js's view: what looks wrong, with its answer beside it, and what is
 * stuck, with who to call. With neither, one line that says what was checked.
 *
 *   firstCard(first, { files })   -> the card's HTML, or "" when there is nothing to say
 *     files: the file button's accept list; the button is the weekly file's way in
 *
 * Loaded by the browser with lib/owner_page.js, so it imports nothing.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const row = (x) => `<li><p class="ws-label">${esc(x.label)}</p><p class="ob-odd-t"><a href="${esc(x.href)}">${esc(x.title)}</a>${x.worth || x.when ? ` <span>${esc(x.worth ?? x.when)}</span>` : ""}</p><p>${esc(x.says)}</p>`
  + (x.key ? `<button type="button" class="ws-btn" data-join="${esc(x.key)}" data-join-yes="1">${esc(x.yes)}</button>` : "") + `</li>`;
const part = (id, title, note, xs, more) => (xs.length ? `<section class="tf-part" aria-labelledby="${id}"><header class="ws-card-h"><h2 class="ws-label" id="${id}">${esc(title)} · ${xs.length + more}</h2><p class="ws-label ws-count">${esc(note)}</p></header>`
  + `<ul class="ob-odd-l">${xs.map(row).join("")}</ul>${more ? `<p class="tf-more"><a href="#business">${more} more on Your business</a></p>` : ""}</section>` : "");

export function firstCard(f, { files = "" } = {}) {
  if (!f || !(f.total || f.checked)) return "";
  const body = f.total ? `<div class="tf-cols">${part("tf-odd", "Worth a look", "Last 4 weeks", f.odd, f.moreOdd)}${part("tf-waits", "Past the usual", "Who to call", f.waits, f.moreWaits)}</div>` : "";
  return `<section class="ws-card tf" data-first aria-label="${f.total ? "What needs a look" : "What was checked"}">${body}<div class="tf-from"><p>${f.checked ? `<b>${esc(f.checked)}</b> ` : ""}${esc(f.from)}${f.odd.length ? " Any of these may be right: only you can say. Put a wrong one right where you keep your books." : ""}</p>`
    + `<label class="tf-send"><input type="file" accept="${esc(files)}" data-upload multiple><span>Send a newer file</span></label></div>`
    + `<p class="nd-said" role="status" aria-live="polite" data-first-said></p></section>`;
}
