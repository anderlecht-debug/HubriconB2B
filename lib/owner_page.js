/**
 * The owner app's markup (docs/build/SPEC.md section 10, task 7a): the frame every room shares and
 * Home, as pure functions of lib/owner.js's view. The browser (assets/owner-app.js) and the still
 * frames (scripts/owner-still.mjs) draw the same thing from the same view.
 *
 *   ownerPage(view, { room, width, height, phone }) -> the app's markup
 *
 * The rail lists only the rooms that exist (lib/owner.js ROOMS), so no emblem leads nowhere.
 */
import { drawTapestry, treeList } from "./tree.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** The Range H (BRAND.md): the logo at the top of the rail. */
export const MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M13 12h5a2 2 0 0 1 2 2v15.5h24V14a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v36a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V34.5H20V50a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2z" fill="currentColor"/><circle class="mark-dot" cx="36" cy="32" r="7.5" fill="var(--blue)"/></svg>`;

/** One small engraved emblem per room. */
const EMBLEMS = {
  home: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round">`
    + `<path d="M14.6 28.5c.6-4 .6-8 .2-12M17.4 28.5c-.6-4-.6-8-.2-12"/><path d="M15 17c-3-2-6-2.5-9-1.5M17 17c3-2 6-2.5 9-1.5M15.6 14c-1.5-3-1.5-6 .4-9.5M16.4 14c2-2.5 4.5-4 7.5-4.5M15.2 15c-2.5-2-5-3-8-3"/>`
    + `<path d="M4 28.5h24" stroke-width=".7"/><path d="M15 24.5h2M14.9 22h2.2M14.8 19.5h2.4" stroke-width=".5"/></svg>`,
};

export function rail(view, room) {
  const rooms = view.rooms.map((r) => `<a class="ow-room${r.key === room ? " is-here" : ""}" href="#${r.key}" data-room="${r.key}"${r.key === room ? ' aria-current="page"' : ""}>`
    + `${EMBLEMS[r.key] ?? ""}<span class="ow-room-name">${esc(r.name)}</span><span class="ow-room-k">${esc(r.label)}</span></a>`).join("");
  return `<nav class="ow-rail" aria-label="Rooms"><a class="ow-mark" href="#home" aria-label="Hubricon">${MARK}</a>${rooms}</nav>`;
}

export function topBar(view) {
  return `<header class="ow-top"><p class="ow-business">${esc(view.business)}</p>`
    + `<span class="ow-pulse${view.state === "loading" ? " is-reading" : ""}" role="img" aria-label="${view.state === "loading" ? "Hubris is reading your file" : "Hubris is on"}"><i></i></span></header>`;
}

/** The one action each state gets: today, always a file to send. */
function action(a) {
  if (!a) return "";
  return `<label class="ow-action"><input type="file" accept=".csv,.txt,text/csv,text/plain" data-upload hidden><span>${esc(a.label)}</span></label>`;
}

/** Home: the greeting, the state's sentence and action, and the tree at the level a glance can read. */
export function home(view, { width = 1120, height = 780, phone = false } = {}) {
  const level = phone ? "far" : "middle";
  const svg = drawTapestry(view.tree, { level, width, height, phone });
  return `<section class="ow-home" data-state="${view.state}">`
    + `<div class="ow-head"><h1 class="ow-greeting">${esc(view.greeting)}</h1>`
    + `<p class="ow-line" data-live>${esc(view.line)}</p>${action(view.action)}<p class="ow-said" role="status" aria-live="polite" data-said></p></div>`
    + `<figure class="ow-tree" data-drop>${svg}${view.tree.accounts.length ? treeList(view.tree) : ""}</figure></section>`;
}

export function ownerPage(view, { room = "home", width, height, phone = false } = {}) {
  return `<div class="ow${phone ? " is-phone" : ""}" data-room="${room}">${rail(view, room)}${topBar(view)}`
    + `<main class="ow-main">${home(view, { width, height, phone })}</main></div>`;
}
