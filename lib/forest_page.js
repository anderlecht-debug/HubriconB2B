/**
 * The Forest's markup (docs/build/SPEC.md section 12, task 8a), a pure function of lib/forest.js's view.
 * The browser (assets/forest-app.js) and the still frames (scripts/forest-still.mjs) draw the same thing.
 *
 *   forestPage(view, { width, phone }) -> the page
 *   viewingStrip(business)             -> the strip across a client's own screens, with the way back
 *
 * The rail shows only the rooms built so far: the Forest. Money and Learning come next (task 8b), the
 * Caller with the list engine (task 9), so no emblem leads nowhere.
 */
import { MARK } from "./owner_page.js";
import { drawForest, drawStage } from "./tree.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const FOREST_ROOMS = [{ key: "forest", name: "Forest", label: "ALL CLIENTS" }];

const EMBLEMS = {
  // three trees of different heights on one ground line
  forest: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">`
    + `<path d="M3 27.5h26" stroke-width="1.1"/><path d="M9 27.5v-6M16 27.5v-9M23.5 27.5v-5" stroke-width="1.1"/>`
    + `<path d="M5 20c-1.5-3 .5-6 4-6.5c3.5.5 5.5 3.5 4 6.5c-1 1.5-7 1.5-8 0z" stroke-width=".9"/>`
    + `<path d="M11 15.5c-2-4 .5-9 5-9.5c4.5.5 7 5.5 5 9.5c-1.5 2-8.5 2-10 0z" stroke-width=".9"/>`
    + `<path d="M20 21.5c-1-2.5.5-5 3.5-5.5c3 .5 4.5 3 3.5 5.5c-1 1.2-6 1.2-7 0z" stroke-width=".9"/>`
    + `<path d="M17.5 10l1.5 1M18 13l1.6.8M7.5 17l1.4.8M24.5 18.5l1.2.6" stroke-width=".5"/></svg>`,
};

function rail(here = "forest") {
  const rooms = FOREST_ROOMS.map((r) => `<a class="ow-room${r.key === here ? " is-here" : ""}" href="#" data-forest-home${r.key === here ? ' aria-current="page"' : ""}>`
    + `${EMBLEMS[r.key]}<span class="ow-room-name">${esc(r.name)}</span><span class="ow-room-k">${esc(r.label)}</span></a>`).join("");
  return `<nav class="ow-rail" aria-label="Rooms"><a class="ow-mark" href="#" data-forest-home aria-label="Hubricon">${MARK}</a>${rooms}</nav>`;
}

function top(title = "The Forest") {
  return `<header class="ow-top"><p class="ow-business">${esc(title)}</p>`
    + `<span class="ow-pulse" role="img" aria-label="Live"><i></i></span></header>`;
}

/** CASH, PIPELINE and SLIPPING: a monospace label over a Newsreader figure. */
function figures(view, phone) {
  const stages = view.pipeline.map((s, i) => `<li class="fo-stage-k" data-stage="${s.key}">${drawStage(i, { size: phone ? 40 : 52 })}`
    + `<b>${s.count}</b><span>${esc(s.label)}</span></li>`).join("");
  const slipping = !view.slipping.length ? `<p class="fo-n">None</p>`
    : view.slipping.length > 3 ? `<p class="fo-n">${view.slipping.length}</p>`
    : `<ul class="fo-names">${view.slipping.map((s) => `<li><a href="#client=${encodeURIComponent(s.id)}">${esc(s.name)}</a></li>`).join("")}</ul>`;
  return `<div class="fo-figs">`
    + `<div class="fo-fig"><p class="fo-k">CASH</p><p class="fo-n">${view.cash == null ? "Not read" : `<span class="ow-money">${esc(view.cash)}</span>`}</p></div>`
    + `<div class="fo-fig fo-pipe"><p class="fo-k">PIPELINE</p><ol class="fo-stages">${stages}</ol></div>`
    + `<div class="fo-fig"><p class="fo-k">SLIPPING</p>${slipping}</div></div>`;
}

function alerts(view) {
  const rows = view.alerts.map((a) => `<li class="fo-alert"><p>${esc(a.say)}</p><a class="fo-fix" href="#client=${encodeURIComponent(a.client)}">${esc(a.fix)}</a></li>`).join("");
  return `<section class="fo-panel" data-alerts><h2 class="fo-k">ALERTS</h2>`
    + (rows ? `<ul class="fo-alerts">${rows}</ul>` : `<p class="fo-quiet">Nothing needs you.</p>`) + `</section>`;
}

function calling(view) {
  const c = view.calling;
  const cell = (k, v) => `<div><dt>${k}</dt><dd>${v == null ? "&#8212;" : esc(v)}</dd></div>`;
  return `<section class="fo-panel" data-calling><h2 class="fo-k">TODAY'S CALLS</h2>`
    + `<dl class="fo-calls">${cell("Dials", c?.dials)}${cell("Pickups", c?.pickups)}${cell("Conversations", c?.conversations)}${cell("Meets booked", c?.meets)}</dl>`
    + `<p class="fo-buffer">${c?.bufferDays == null ? "The list engine will keep the buffer here, in days." : `${c.bufferDays} days on the list${c.bufferDays < 5 ? ". Under five: build more." : "."}`}</p>`
    + `<button class="btn" type="button" data-start-calling${c ? "" : " disabled"}>Start calling</button></section>`;
}

function activity(view) {
  const time = (iso) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" }).format(new Date(iso));
  const rows = view.activity.map((a) => `<li><span class="fo-at">${esc(time(a.at))}</span><span><a href="#client=${encodeURIComponent(a.client)}">${esc(a.name)}</a> ${esc(a.line)}</span></li>`).join("");
  return `<section class="fo-panel" data-activity><h2 class="fo-k">ACTIVITY</h2>`
    + (rows ? `<ol class="fo-log">${rows}</ol>` : `<p class="fo-quiet">Hubris's actions will show here.</p>`) + `</section>`;
}

export function forestPage(view, { width = 1120, phone = false } = {}) {
  // the forest takes what the right column leaves: 1120 less 320 and the gap between them
  const forestWidth = phone ? width : Math.max(300, width - 320 - 40);
  const f = drawForest(view.trees, { width: forestWidth, phone });
  const search = view.trees.length > 60 ? `<input class="fo-search" type="search" placeholder="Find a client" aria-label="Find a client" data-forest-search>` : "";
  const body = `<section class="fo-page">`
    + `<div class="hb-band fo-star"><p class="fo-proven"><span class="ow-money">${esc(view.proven)}</span> proven for clients in ${esc(view.month)}</p>`
    + `<p class="fo-billed">${esc(view.billed)} billed</p></div>`
    + `<p class="fo-health" data-health>${esc(view.health)}</p>`
    + figures(view, phone)
    + `<div class="fo-grid"><figure class="fo-forest">${search}<div class="fo-scroll">${f.svg}</div></figure>`
    + `<aside class="fo-side">${alerts(view)}${calling(view)}${activity(view)}</aside></div></section>`;
  return `<div class="ow fo${phone ? " is-phone" : ""}" data-room="forest">${rail()}${top()}<main class="ow-main">${body}</main></div>`;
}

/** Across the top of a client's own screens while Hagen views them, read-only. */
export function viewingStrip(business) {
  return `<div class="fo-viewing" role="note"><span>Viewing as ${esc(business)}</span><a href="#" data-forest-home>Back to the Forest</a></div>`;
}
