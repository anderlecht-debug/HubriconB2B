/**
 * Today's first card, from lib/map_gaps.js: each gap on the map as one row (what is going on, what to do, what is at
 * stake), and beside the list the one that is open: its picture, what it touches, and the software that keeps it closed.
 * The look is the control room Hagen chose on 2026-12-22, a table on the left and the detail on the right.
 *
 *   gapsCard(gaps, { from, files, handled, may })   -> the card's HTML, or "" with no gaps and none handled
 *     from: how fresh the files are; files: the file button's accept list; handled: how many the owner put away and
 *     can have back; more: how many are not shown; unpaid: { more, worth }, the customers behind on paying past the rows; may: whether this person can answer for the business
 *
 * "Build this" opens the build's own screen (docs/build/BUILD.md), where it is turned on, and "This is right" is the map's own
 * answer (data-join), so a tap here does what the same tap does there. Loaded by the browser with lib/owner_page.js.
 */
import { buildHref } from "./built_table.js";
import { tile } from "./icons.js";
import { twoBars } from "./unseen_pic.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;

const row = (g, i) => `<li class="gp-r"><button type="button" class="gp-o" data-gap-row="${i}" data-gap-id="${esc(g.id)}" aria-expanded="${i ? "false" : "true"}" aria-controls="gp-${i}">${tile(g.icon)}`
  + `<span class="gp-w"><b>${esc(g.title)}</b></span><span class="gp-do">${esc(g.act)}</span><span class="gp-n">${g.worth == null ? "" : `<b>${esc(usd(g.worth))}</b> `}<span>${esc(g.stake)}</span></span></button></li>`;

function buildPart(g) {
  if (g.built) return `<section class="gp-s"><h4>So it doesn't happen again</h4><p>You have this one on: <a href="${esc(buildHref(g.built))}">${esc(g.built)}</a>.</p></section>`;
  if (!g.build) return "";
  return `<section class="gp-s"><h4>So it doesn't happen again</h4><p><b>${esc(g.build.name)}</b></p><p class="gp-q">${esc(g.build.said)}</p>`
    + `<p class="gp-q">Tried on your files: it catches this one.${g.build.total > 1 ? ` It has ${Number(g.build.total).toLocaleString("en-US")} lines today.` : ""}</p>`
    + `<a class="ws-btn ws-btn-1" href="${esc(`${buildHref(g.build.name)}&${new URLSearchParams({ row: g.on.key })}`)}">Build this</a></section>`;
}

const panel = (g, i, may) => `<article class="gp-p" id="gp-${i}" data-gap-panel="${i}"${i ? " hidden" : ""}><header><h3><a href="${esc(g.on.href)}">${esc(g.title)}</a></h3><p>${esc(g.says)}</p>${g.pic ? twoBars(g.pic) : ""}</header>`
  + `<section class="gp-s"><h4>Do this now</h4><p><b>${esc(g.act)}</b></p>${g.before ? `<p class="gp-q">${esc(g.before)}</p>` : ""}`
  + (g.answer ? `<button type="button" class="ws-btn" data-join="${esc(g.answer.key)}" data-join-yes="1">${esc(g.answer.yes)}</button>` : may ? `<button type="button" class="ws-btn" data-join="${esc(`gap|${g.id}`)}" data-join-yes="1">I've handled this</button>` : "") + `</section>`
  + buildPart(g)
  + (g.touches.length ? `<section class="gp-s"><h4>What it touches</h4><ul class="gp-t">${g.touches.map((t) => `<li><a href="${esc(t.href)}">${esc(t.title)}</a></li>`).join("")}</ul></section>` : "")
  + `<section class="gp-s"><p><a href="${esc(`${g.on.href}&trail=1`)}">Follow it back to your files</a></p></section></article>`;

export function gapsCard(gaps, { from = "", files = "", handled = 0, more = 0, unpaid = null, may = true } = {}) {
  if (!gaps?.length && !handled) return "";
  const back = handled ? `<p>You've handled ${handled}.${may ? ` <button type="button" class="gp-back" data-join="gap|again" data-join-yes="1">Show ${handled === 1 ? "it" : "them"} again</button>` : ""}</p>` : "";
  if (!gaps?.length) return `<section class="ws-card gp" data-first data-gaps aria-labelledby="gp-h"><header class="ws-card-h"><h2 class="ws-label" id="gp-h">Handled for now</h2></header><div class="tf-from">${back}</div><p class="nd-said" role="status" aria-live="polite" data-first-said data-yours-said></p></section>`;
  return `<section class="ws-card gp" data-first data-gaps aria-labelledby="gp-h"><header class="ws-card-h"><h2 class="ws-label" id="gp-h">Needs you · ${gaps.length + (unpaid?.more ?? 0)}</h2><p class="ws-label ws-count">Most pressing first</p></header>`
    + `<div class="gp-b"><div class="gp-l"><div class="gp-c" aria-hidden="true"><span>What's going on</span><span>Do this</span><span>At stake</span></div><ul>${gaps.map(row).join("")}</ul>${unpaid ? `<p class="gp-owed">And ${unpaid.more} more ${unpaid.more === 1 ? "customer is" : "customers are"} behind on paying you: <b>${esc(usd(unpaid.worth))}</b>.</p>` : ""}</div>`
    + `<div class="gp-d" data-gap-panels>${gaps.map((g, i) => panel(g, i, may)).join("")}</div></div>`
    + `<div class="tf-from"><p>${esc(from)} Any of these may be right: only you can say.${gaps.some((g) => g.yearly) && gaps.some((g) => !g.yearly) ? " A year's business counts a quarter beside money that is out today." : ""}</p>${more ? `<p>${more} more ${more === 1 ? "is" : "are"} not shown: only the 3 heaviest of a kind are, and up to 12 in all.</p>` : ""}${back}<label class="tf-send"><input type="file" accept="${esc(files)}" data-upload multiple><span>Send a newer file</span></label></div>`
    + `<p class="nd-said" role="status" aria-live="polite" data-first-said data-yours-said></p></section>`;
}
