/**
 * Alerts on the map (docs/build/ONTOLOGY.md, "Alerts"): the part of the guide's four that watches. A kept tool with a
 * check block is a watch on its set. On the check's days, when the set's count passes its rule, it alerts, and says
 * which things are new to the set since the owner last saw it and which have left, so the same open invoice is not
 * news every morning. A check may offer one action on each new thing (`then`); it is offered, never done: the owner
 * taps it, and checkAction and applyAction (lib/ontology.js) take it from there.
 *
 *   alertsOf(tools, ont, { day, seen })   { alerts: [{ tool, says, count, due, shows, fresh, gone, offers }], seen }
 *     tools: checked tools (lib/tool.js checkTool); day: the ISO day it is for the owner; seen: { [tool name]: [key] }
 *     from the last time, kept by the caller. An alert is listed when it is due and shows; seen comes back updated
 *     for every tool that was due, to be kept for next time.
 *   alertsScreen(alerts, { href })        the alerts as the Today card draws them
 *
 * Pure: no clock, no storage, no network. Nothing here sends, charges or changes an account.
 */
import { ACTIONS, THINGS } from "./ontology.js";
import { runTool } from "./tool.js";

const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekdayOf = (iso) => WEEKDAY[new Date(`${iso}T00:00:00Z`).getUTCDay()];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US");
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Every kept tool with a check, on one business's map, on one day. */
export function alertsOf(tools, ont, { day, seen = {} } = {}) {
  if (!ISO_DAY.test(day ?? "")) throw new Error("alertsOf needs the owner's day, as 2026-12-19");
  const alerts = [], next = { ...seen };
  for (const tool of tools ?? []) {
    if (!tool.blocks.some((b) => b.block === "check")) continue;
    const check = runTool(tool, ont).blocks.find((b) => b.block === "check");
    const due = check.days === "every day" || check.days === weekdayOf(day);
    if (!due) continue;
    const before = new Set(Array.isArray(seen[tool.name]) ? seen[tool.name] : []);
    const first = !Array.isArray(seen[tool.name]);
    const now = new Set(check.things.map((t) => t.key));
    // the first time a watch runs, everything in it is what it found, not news since a last look
    const fresh = first ? [] : check.things.filter((t) => !before.has(t.key));
    const gone = first ? 0 : [...before].filter((k) => !now.has(k)).length;
    next[tool.name] = [...now];
    if (!check.shows) continue;
    const kind = THINGS[tool.of];
    const things = (k) => (k === 1 ? kind.name.toLowerCase() : kind.plural.toLowerCase());
    const says = first ? `${n(check.count)} ${things(check.count)} in it.`
      : fresh.length ? `${n(fresh.length)} new since you last looked, ${n(check.count)} in it.`
      : `${n(check.count)} ${things(check.count)} in it, none new.`;
    const offers = check.then && fresh.length ? { action: check.then, means: ACTIONS[check.then].means, writes: ACTIONS[check.then].writes, on: fresh.map((t) => t.key) } : null;
    alerts.push({ tool: tool.name, of: tool.of, says, count: check.count, due, shows: true, first, fresh, gone, ...(offers ? { offers } : {}) });
  }
  return { alerts, seen: next };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The alerts as a card on Today: each watch, what it says, the new things by name, and the action it offers. */
export function alertsScreen(alerts, { href = () => "#" } = {}) {
  if (!alerts?.length) return "";
  const items = alerts.map((a) => {
    const shown = a.fresh.slice(0, 6), more = a.fresh.length - shown.length;
    const list = shown.length ? `<ul class="oa-new">${shown.map((t) => `<li><a href="${esc(href({ thing: a.of, key: t.key }))}">${esc(t.title)}</a>${a.offers ? `<button type="button" class="ws-btn" data-action="${esc(a.offers.action)}" data-kind="${esc(a.of)}" data-key="${esc(t.key)}">${esc(cap(a.offers.action.replace(/_/g, " ")))}</button>` : ""}</li>`).join("")}${more > 0 ? `<li class="oa-more">and ${n(more)} more</li>` : ""}</ul>` : "";
    const left = a.gone ? `<p class="oa-gone">${n(a.gone)} left it since you last looked.</p>` : "";
    return `<li class="oa-item"><header><a class="oa-t" href="${esc(href({ tool: a.tool }))}">${esc(a.tool)}</a><span class="ws-num">${n(a.count)}</span></header><p class="oa-says">${esc(a.says)}</p>${list}${left}</li>`;
  }).join("");
  return `<section class="ws-card oa"><header class="ws-card-h"><h2 class="ws-label">Watching</h2><span class="om-card-n">${n(alerts.length)} to look at</span></header><ul class="oa-list">${items}</ul></section>`;
}
