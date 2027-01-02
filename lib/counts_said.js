/**
 * Numbers on the owner's own lists that their team doesn't see, because nothing says whether they are counts or dollars ("Standing", "Out"): the owner says it
 * once, in one press each, on the list itself (docs/build/ACCESS.md, "A business's own kinds").
 *
 *   unsureOn(ont, kind)            -> [{ p, name, few }], few: the first different figures under it
 *   countsCard(ont, kind)          the question, or "" where there is none
 *   countSaid(setup, { id, p, money })   p: one property, or several with a space between. -> { setup, names, plural } or { say }
 * Pure.
 */
import { heldForUnit } from "./access.js";
import { spelled } from "./spelled.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function unsureOn(ont, kind) {
  const things = ont.things(kind);
  return heldForUnit(ont, kind).map((p) => ({ p, name: cap(spelled(p)), few: [...new Set(things.map((x) => x[p]).filter((v) => typeof v === "number"))].slice(0, 4) })).filter((c) => c.few.length);
}
export function countsCard(ont, kind) {
  const all = unsureOn(ont, kind); if (!all.length) return "";
  const press = (c, money, says) => `<button class="ws-btn" type="button" data-count-said="${esc(c.p)}" data-kind="${esc(kind)}"${money ? " data-money" : ""} aria-label="${esc(`${c.name}: ${says}`)}">${says}</button>`;
  // a shop's lists are mostly counts, so one press says it of all of them
  const none = all.length > 1 ? `<div class="ws-actions pl-all"><button class="ws-btn" type="button" data-count-said="${esc(all.map((c) => c.p).join(" "))}" data-kind="${esc(kind)}">None of them is money</button></div>` : "";
  return `<section class="ws-card pl-card" data-counts aria-label="Numbers your team can't see"><p class="pl-ask-h">Your team can't see ${all.length === 1 ? "this number, since it" : "these numbers, since they"} could be money. Say what ${all.length === 1 ? "it is" : "they are"}.</p>`
    + `<ul class="pl-asks">${all.map((c) => `<li class="pl-ask"><p>${esc(c.name)}<span class="pl-note">${esc(c.few.map((v) => v.toLocaleString("en-US")).join(", "))}</span></p><div class="ws-actions">${press(c, false, "Not money")}${press(c, true, "Dollars")}</div></li>`).join("")}</ul>${none}<p class="ow-said" role="status" aria-live="polite" data-count-told></p></section>`;
}
export function countSaid(setup, { id, p, money }) {
  const spec = Object.hasOwn(setup.kinds ?? {}, id) ? setup.kinds[id] : null, ps = String(p ?? "").split(" ").filter((x) => spec && Object.hasOwn(spec.properties, x) && spec.properties[x].type === "number" && !spec.properties[x].unit);
  if (!spec) return { say: "That list isn't on your map any more." };
  if (!ps.length) return { say: "That is said already. Open the list again to see it as it is now." };
  return { setup: { ...setup, kinds: { ...setup.kinds, [id]: { ...spec, properties: { ...spec.properties, ...Object.fromEntries(ps.map((x) => [x, { ...spec.properties[x], unit: money ? "$" : "count" }])) } } } }, names: ps.map((x) => cap(spelled(x))), plural: spec.plural };
}
