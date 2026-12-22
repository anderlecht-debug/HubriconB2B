/**
 * Built once an owner keeps many tools, drawn (docs/build/SHAPE.md): each on one short line, in the groups the owner
 * names, with a box to find one (assets/shelf.js finds as they type). It runs in the browser with the rest of the app's
 * screens (lib/owner_page.js), so it imports nothing of the server's. lib/shelf.js puts a tool in a group.
 *
 *   MANY                 past this many kept, Built is a shelf
 *   shelf(lists, card)   the shelf as HTML; card(list) is what opens under one line of it
 *   groupsOf(lists)      the groups in use, by name, each spelled as it was first
 */
import { openAt } from "./onboarding_page.js";

export const MANY = 6;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Words as assets/shelf.js reads what is typed. */
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

export const groupsOf = (lists) => [...new Map(lists.map((o) => o.group).filter(Boolean).map((g) => [g.toLowerCase(), g]).reverse()).values()].sort((a, b) => a.localeCompare(b));

export function shelf(lists, card) {
  const groups = groupsOf(lists);
  const line = (w) => {
    const now = w.held ? "can't be worked out today" : w.needs ? "waiting on a file" : w.total ? `${w.total.toLocaleString("en-US")} on it` : "nobody on it today";
    return `<li class="ow-draft-card yr-list yr-short" data-own-i="${esc(w.name)}" data-shelf-says="${esc(plain([w.name, w.asked, w.said, w.group].filter(Boolean).join(" ")))}"><p class="yr-name"><b><a class="ow-nm" href="${openAt(w.name)}">${esc(w.name)}</a></b><span class="vd-meta"> · ${now}</span></p>`
      + `<details><summary aria-label="More about ${esc(w.name)}">More</summary>${card(w)}`
      + `<form class="yr-put" data-shelf-put="${esc(w.name)}"><label class="ob-in"><span class="ob-in-l">Its group</span><input name="group" list="yr-groups" value="${esc(w.group ?? "")}" maxlength="40" autocomplete="off" placeholder="Money, buying, the shop floor"></label><button class="ow-save" type="submit">Put it there</button></form></details></li>`;
  };
  const part = (title, xs) => (xs.length ? `<section class="yr-group" data-shelf-group>${title ? `<h2 class="ws-label">${esc(title)} · <span data-shelf-n>${xs.length}</span></h2>` : ""}<ul class="yr-lists">${xs.map(line).join("")}</ul></section>` : "");
  return `<div class="yr-shelf" data-shelf><label class="ob-in yr-find"><span class="ob-in-l">Find one of your ${lists.length}</span><input type="search" data-shelf-find autocomplete="off" placeholder="Its name, its question or its group"></label>`
    + `<p class="ow-note" role="status" data-shelf-none></p>`
    + groups.map((g) => part(g, lists.filter((w) => same(w.group, g)))).join("") + part(groups.length ? "In no group" : "", lists.filter((w) => !w.group))
    + `<datalist id="yr-groups">${groups.map((g) => `<option value="${esc(g)}"></option>`).join("")}</datalist></div>`;
}
