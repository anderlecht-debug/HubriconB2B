/**
 * The frame every screen an owner works in shares (docs/build/HANDS.md): the page edge to edge in three parts. Where am
 * I (left), the things (middle), the one I'm on (right). A screen may leave the left or the right out. Each part scrolls
 * by itself, so the thing stays beside its row. Under 900px it is one part at a time: the middle, then the right with Back.
 *
 *   threePart({ name, left, middle, right, line, open })   the whole frame. name: what the screen calls it (data-tp);
 *                               line: one slim line across the top, or ""; open: the right one is what a phone shows
 *   partHead(title, acts, mark)  the head row of the left or the middle: its name, what can be done there, and a mark after the name
 *   folders(list, attr)         [{ key, name, n, on, mark }], one press each. attr: the data attribute that carries the key
 *   ticks(label, list, attr)    [{ key, name, n, on }], each a tick with its count and a short bar
 *   thingHead({ mark, title, sub, href })   the head of the right part, with Back on a phone
 *   panel(title, body, { flush })           one part of the thing: a white panel on the grey
 *
 * The markup only: a screen listens for its own presses. Going back is data-tp-back, and assets/three-part.js answers it.
 * Styled by the block "The three-part frame" in assets/owner.css. Loaded by the browser, so it imports nothing.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US");

export function threePart({ name = "", left = "", middle = "", right = "", line = "", open = false } = {}) {
  return `<div class="tp-w" data-tp="${esc(name)}">${line ? `<div class="tp-line">${line}</div>` : ""}`
    + `<div class="tp${left ? "" : " no-left"}${right.trim() ? "" : " no-right"}${open ? " is-open" : ""}">`
    + (left ? `<nav class="tp-l" aria-label="Where you are" data-tp-left>${left}</nav>` : "")
    + `<section class="tp-m" data-tp-middle>${middle}</section>`
    + (right ? `<section class="tp-r" aria-label="The one that is open" data-tp-right>${right}</section>` : "")
    + `</div></div>`;
}
export const partHead = (title, acts = "", mark = "") => `<header class="tp-h"><h2>${esc(title)}${mark}</h2>${acts ? `<div class="tp-acts">${acts}</div>` : ""}</header>`;

export const folders = (list, attr) => `<ul class="tp-f">${list.map((f) => `<li><button type="button" ${attr}="${esc(f.key)}"${f.on ? ' aria-current="true"' : ""}><span>${esc(f.name)}${f.mark ?? ""}</span>${f.n == null ? "" : `<b>${n(f.n)}</b>`}</button></li>`).join("")}</ul>`;

export function ticks(label, list, attr) {
  if (!list.length) return "";
  const most = Math.max(1, ...list.map((k) => k.n));
  return `<fieldset class="tp-k"><legend>${esc(label)}</legend>${list.map((k) => `<label><input type="checkbox" ${attr}="${esc(k.key)}"${k.on ? " checked" : ""}><span>${esc(k.name)}</span><b>${n(k.n)}</b><i aria-hidden="true"><i style="width:${Math.round((k.n / most) * 100)}%"></i></i></label>`).join("")}</fieldset>`;
}

export const thingHead = ({ mark = "", title = "", sub = "", href = null } = {}) => `<header class="tp-t"><button type="button" class="ws-btn tp-back" data-tp-back>Back</button>${mark}`
  + `<div><h2 tabindex="-1" data-tp-title>${href ? `<a class="ow-named" href="${esc(href)}">${esc(title)}</a>` : esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}</div></header>`;

export const panel = (title, body, { flush = false, attr = "" } = {}) => `<section class="tp-p"${attr ? ` ${attr}` : ""}>${title ? `<h3>${esc(title)}</h3>` : ""}<div class="tp-b${flush ? " is-flush" : ""}">${body}</div></section>`;
