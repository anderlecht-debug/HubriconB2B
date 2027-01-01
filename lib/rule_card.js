/**
 * The rules an owner set, on Today and in Hubris (lib/rule_book.js works them out). Drawn in the browser, so nothing here
 * needs the server.
 *
 *   rulesToday(r)   Today's card: what the rules told this person in the last week, and any that stopped
 *   rulesBuilt(r)   Built's "Rules": each in a sentence, on or off, and what it last did
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x).toLocaleString("en-US");

export function rulesToday(r) {
  if (!r || (!r.told.length && !r.stopped.length)) return "";
  const total = r.told.reduce((t, x) => t + x.total, 0), name = (x) => (x.href ? `<a href="${esc(x.href)}">${esc(x.name)}</a>` : esc(x.name));
  const told = r.told.map((x) => `<li><p class="wo-t">${name(x)}</p><ul class="ow-stock-l">${x.rows.map((l) => `<li>${esc(l.day)}: ${l.href ? `<a href="${esc(l.href)}">${esc(l.title)}</a>` : esc(l.title)}${l.fact ? `, ${esc(l.fact)}` : ""}</li>`).join("")}</ul>${x.total > x.rows.length ? `<p class="wo-by">And ${n(x.total - x.rows.length)} more this week.</p>` : ""}</li>`).join("");
  const stopped = r.stopped.map((x) => `<li><p class="wo-t">${name(x)} stopped</p><p class="wo-by">${esc(x.why)}</p></li>`).join("");
  return `<section class="ow-ready is-on ow-stock wo-card" data-rules-card><div class="ow-ready-w"><p class="ow-tag">Your rules</p><h2 class="ow-paste-h">${total ? `${n(total)} new from the rules, this week.` : r.stopped.length === 1 ? "A rule stopped." : `${n(r.stopped.length)} rules stopped.`}</h2><ul class="wo-l">${told}${stopped}</ul></div></section>`;
}

export function rulesBuilt(r) {
  const all = r?.all ?? [];
  const rows = all.map((x) => `<li><p class="wo-t"><a href="${esc(x.href)}">${esc(x.name)}</a> <span class="ws-state${x.on ? " wo-done" : x.why ? " wo-late" : ""}">${x.on ? "On" : x.why ? "Stopped" : "Off"}</span></p><p class="wo-by">${esc(x.said)}</p>`
    + `<p class="wo-by">${x.why ? esc(x.why) : x.total ? `Done ${n(x.total)} ${x.total === 1 ? "time" : "times"}${x.last ? `, last on ${esc(x.last)}` : ""}.` : "Nothing new has matched yet."}${x.more ? ` ${n(x.more)} still to do.` : ""}</p></li>`).join("");
  return `<section class="ws-card ru-built" aria-labelledby="ru-built-h"><header class="ws-card-h"><h2 class="ws-label" id="ru-built-h">Rules</h2><a class="ws-btn" href="#business?rule=new">Add a rule</a></header>${rows ? `<ul class="wo-l">${rows}</ul>` : `<p class="ws-tool-w">When an order is over $5,000, give it to someone. Say it once, and it is done every time.</p>`}</section>`;
}
