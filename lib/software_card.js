/**
 * Their own software on Today and in Build (docs/build/SOFTWARE.md), drawn from view.software (lib/software.js softwareList). It is loaded in
 * the browser with the rest of those rooms, so it brings nothing but the icons with it. Pure: an object in, a string out.
 *
 *   softwareToday(kept), softwareBuilt(kept), MARK
 */
import { tile } from "./icons.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (x) => Number(x).toLocaleString("en-US");
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], day = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
/** What each sort of thing is marked with: the design system's own tiles. */
export const MARK = { WORK: "job", QUOTE: "quote", DROP: "purchase_order", STOP: "alert", CLAIM: "alert", SAMPLE: "item", TOOL: "material", LENT: "item", PAPER: "file", VISIT: "calendar", PERSON: "people", SPOT: "map", STOCKY: "stock", MACHINE: "thing" };

/** Today's part: what needs somebody in each piece they have, the thing named, and the press that moves it on where there is one. */
export function softwareToday(kept) {
  return (kept?.today ?? []).map((t) => `<section class="ws-card sw-now"><h2><a href="${esc(t.href)}">${esc(t.name)}</a></h2><ul>${t.rows.slice(0, 6).map((r) => `<li><a href="${esc(r.href)}"><b>${esc(r.title)}</b><span>${esc(r.why)}${r.day && !t.notes ? `, ${esc(day(r.day))}` : ""}</span></a>${r.acts.map((a) => `<button type="button" class="ws-btn" data-sw-now="${esc(JSON.stringify(a.body.made ? { made: a.body.made } : { ...a.body.software, app: t.app }))}">${esc(a.name)}</button>`).join("")}</li>`).join("")}</ul>${t.n > 6 ? `<p><a href="${esc(t.href)}">${n$(t.n - 6)} more</a></p>` : ""}${(t.notes ?? []).map((x) => `<p class="ow-note">${esc(x)}</p>`).join("")}${t.claude ? `<p class="ow-note">What stands in quotes was typed into it, or written by the company's own Claude.</p>` : ""}</section>`).join("");
}
/** Built's part: each piece on one line, and those taken out with the press that puts them back. */
export function softwareBuilt(kept) {
  if (!kept?.on?.length && !kept?.out?.length) return "";
  return `<section class="ws-card sw-built" data-sw-built><h2>Your software</h2><ul>${kept.on.map((a) => `<li>${tile(MARK[a.sort] ?? "list")}<a href="${esc(a.href)}"><b>${esc(a.name)}</b><span>${n$(a.has)} ${esc(a.many)}${a.needs ? `, ${n$(a.needs)} ${a.needs === 1 ? "needs" : "need"} somebody` : ""}</span></a></li>`).join("")}${kept.out.map((a) => `<li class="is-out">${tile("list")}<p><b>${esc(a.name)}</b><span>Taken out ${esc(day(a.at.slice(0, 10)))}. What was in it is kept.</span></p><button type="button" class="ws-btn" data-sw-now="${esc(JSON.stringify({ do: "back", id: a.id }))}">Put it back</button></li>`).join("")}</ul></section>`;
}
