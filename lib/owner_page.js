/**
 * The owner app's markup (docs/build/SPEC.md section 10, task 7a): the frame every room shares and
 * Home, as pure functions of lib/owner.js's view. The browser (assets/owner-app.js) and the still
 * frames (scripts/owner-still.mjs) draw the same thing from the same view.
 *
 *   ownerPage(view, { room, width, height, phone }) -> the app's markup
 *
 * The rail lists only the rooms that exist (lib/owner.js ROOMS), so no emblem leads nowhere.
 * Until the owner opens their tree the app is the one setup screen (section 10.1, task 7b): the
 * welcome, the three panels and the seedling, with no rail, since no room is open yet.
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

/** The ink tick a finished panel carries (section 9.2: no green, ever). */
const TICK = `<svg class="ow-tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const fileButton = (label, accept = ".csv,.txt,text/csv,text/plain") =>
  `<label class="ow-file"><input type="file" accept="${accept}" data-upload hidden><span>${esc(label)}</span></label>`;
const later = (key) => `<button type="button" class="ow-later" data-skip="${key}">Later</button>`;

/** One rule as a sentence with its number in a box the owner can change. */
function ruleLine(r) {
  const box = `<input class="ow-n" type="number" inputmode="numeric" min="0" step="1" name="${r.key}" value="${r.n}" aria-label="${esc(r.sentence)}">`;
  const at = r.sentence.indexOf(String(r.n));
  if (at < 0) return `<li class="ow-rule">${esc(r.sentence)} ${box}</li>`;
  // the box keeps the word after it on its line ("5 %", "5 accounts."), so the sentence never breaks there
  const rest = r.sentence.slice(at + String(r.n).length);
  const glue = rest.match(/^\S*\s?\S*/)[0];
  const words = esc(r.sentence.slice(0, at)) + `<span class="ow-keep">${box}${esc(glue)}</span>` + esc(rest.slice(glue.length));
  return `<li class="ow-rule">${words}</li>`;
}

function panelBody(p) {
  if (p.done) return `<p class="ow-done">${TICK}<span>${esc(p.said)}</span></p>`;
  const lead = `<p class="ow-ask">${esc(p.ask)}</p>${p.skipped ? `<p class="ow-note">Left for later.</p>` : ""}`;
  if (p.key === "sales") {
    return lead + `<div class="ow-row">${fileButton("Upload an export")}</div><p class="ow-note">${esc(p.note)}</p>`;
  }
  if (p.key === "bank") {
    return lead + `<div class="ow-row">${fileButton("Upload a statement")}</div>`
      + `<form class="ow-form" data-bank><label class="ow-field"><span>The tools you pay for, one a line, with what each costs a month</span>`
      + `<textarea name="tools" rows="3" placeholder="QuickBooks 90&#10;Fishbowl 329">${esc(p.tools)}</textarea></label>`
      + `<div class="ow-pair"><label class="ow-field"><span>Minutes to take one order</span><input name="minutes_per_order" type="number" inputmode="decimal" min="1" step="0.5" value="${esc(p.order_entry.minutes_per_order)}"></label>`
      + `<label class="ow-field"><span>Hourly cost of whoever takes it</span><input name="hourly_usd" type="number" inputmode="decimal" min="1" step="0.5" placeholder="$" value="${esc(p.order_entry.hourly_usd)}"></label></div>`
      + `<div class="ow-row"><button class="ow-save" type="submit">Save</button>${p.skipped ? "" : later("bank")}</div></form>`;
  }
  return lead + `<form class="ow-form" data-rules><ol class="ow-rules">${p.rules.map(ruleLine).join("")}</ol>`
    + `<div class="ow-row"><button class="ow-save" type="submit">Looks good</button>${p.skipped ? "" : later("rules")}</div></form>`;
}

/** Setup, on the call (section 10.1): one screen, three panels, a seedling that roots toward each one finished. */
export function setupScreen(view, { width = 1120, phone = false } = {}) {
  const su = view.setup;
  const panels = su.panels.map((p) => `<li class="ow-panel${p.here ? " is-here" : ""}${p.done ? " is-done" : ""}${p.skipped ? " is-skipped" : ""}" data-panel="${p.key}"${p.key === "bank" || p.key === "sales" ? " data-drop" : ""}>`
    + `<p class="ow-tag">${esc(p.tag)}</p>${panelBody(p)}</li>`).join("");
  const h = Math.round(width * (phone ? 0.7 : 0.3));
  const svg = drawTapestry(view.tree, { level: "middle", width, height: h, phone });
  return `<section class="ow-setup" data-state="setup">`
    + `<h1 class="ow-welcome">${esc(su.welcome)}</h1>`
    + `<ol class="ow-panels">${panels}</ol>`
    + `<figure class="ow-seed" data-drop>${svg}<p class="ow-count" aria-live="polite" data-count></p></figure>`
    + `<div class="ow-open"><button class="ow-action" type="button" data-open${su.canOpen ? "" : " disabled"}>Open my tree</button>`
    + `${su.openNote ? `<p class="ow-note">${esc(su.openNote)}</p>` : ""}<p class="ow-said" role="status" aria-live="polite" data-said></p></div></section>`;
}

export function ownerPage(view, { room = "home", width, height, phone = false } = {}) {
  if (view.state === "setup") {
    return `<div class="ow is-setup${phone ? " is-phone" : ""}" data-room="setup">${topBar(view)}`
      + `<main class="ow-main">${setupScreen(view, { width, phone })}</main></div>`;
  }
  return `<div class="ow${phone ? " is-phone" : ""}" data-room="${room}">${rail(view, room)}${topBar(view)}`
    + `<main class="ow-main">${home(view, { width, height, phone })}</main></div>`;
}
