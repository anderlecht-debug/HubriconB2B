/**
 * What became of everything they sent at once, over the map it is on now (docs/build/ONTOLOGY.md, "Everything at once"): how much went in, what each file
 * became with its own count of lines beside it, and the few questions only they can answer, one press each. An answer left out holds nothing else back.
 *
 *   dropPanel(drop, { href, can })   setup.drop as lib/pile_door.js keeps it. can: they may answer it and take it out
 *   samePanel(offers)                two names that may be one customer or one supplier, each with a yes and a no: [{ key, from, to, why }]. In dropPanel
 *                                    as same, where there was a drop; a panel of its own where one file came in alone
 *   dropSaid(drop)                   the counts alone, in one line
 *   dropShows(drop, day)             whether it still stands over the map: a week, and for as long as something is asked
 *   sendButton(label, { main, folder })   a button that takes files, or with folder a whole folder; TAKES is what it lets them choose
 *   SALES_ADD                        what a sales export would add to a map without one
 * Pure.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x).toLocaleString("en-US"), count = (x, one, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;
export const SALES_ADD = "A sales export would add every customer, order and price.";
export const TAKES = ".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.json,.xml,.zip,text/csv,text/plain";
export const sendButton = (label = "Send files", { cls = "ws-btn td-file", folder = false } = {}) => `<label class="${cls}"><input type="file" ${folder ? "webkitdirectory data-upload-folder" : `accept="${TAKES}"`} data-upload multiple hidden><span>${esc(label)}</span></label>`;
/** This many questions stand at once; the next comes up as one is answered. */
const ASKS = 5, WEEK = 7 * 86400000;

const onMap = (r) => !r.is, sum = (rows) => rows.reduce((s, r) => s + r.lines, 0);
export function dropSaid(drop) {
  const rows = drop.files.flatMap((f) => f.rows), lines = sum(rows.filter(onMap)), out = drop.files.filter((f) => f.rows.length && f.rows.every((r) => !onMap(r) && r.is !== "waits")).length, lists = drop.lists.length;
  return `${count(lines, "line")} on your map${lists ? `, ${count(lists, "list")} of your own` : ""}${out ? `. ${count(out, "file")} left out` : ""}.`;
}
export const dropShows = (drop, day) => Boolean(drop) && (drop.asks?.length > 0 || !day || Date.parse(day) - Date.parse(drop.at.slice(0, 10)) <= WEEK);

const askRow = (a) => `<li class="pl-ask" data-pile-row="${esc(a.id)}"><p>${esc(a.q)}</p><div class="ws-actions">${a.options.map((o) => `<button class="ws-btn" type="button" data-pile-ask="${esc(a.id)}" value="${esc(o.v)}">${esc(o.label)}</button>`).join("")}<button class="ow-later" type="button" data-pile-ask="${esc(a.id)}" value="out">Leave it out</button></div></li>`;
const sameRow = (o) => `<li class="pl-ask"><p>Are ${esc(o.from)} and ${esc(o.to)} the same ${esc(o.kind)}?<span class="pl-note">${esc(cap(o.why))}. Until you say, they count as two.</span></p><div class="ws-actions"><button class="ws-btn" type="button" data-join="${esc(o.key)}" data-join-yes="1">The same</button><button class="ws-btn" type="button" data-join="${esc(o.key)}" data-join-yes="0">Not the same</button></div></li>`;
const cap = (s) => String(s).replace(/^./, (c) => c.toUpperCase());
export const samePanel = (offers) => (offers.length ? `<section class="ws-card pl-card" aria-label="Names that may be one"><ul class="pl-asks pl-first">${offers.slice(0, ASKS).map(sameRow).join("")}</ul><p class="ow-said" role="status" aria-live="polite" data-join-said></p></section>` : "");
function fileRows(f, href) {
  return f.rows.map((r, i) => `<tr${onMap(r) ? "" : ` class="is-out"`}>${i ? "" : `<th scope="row" rowspan="${f.rows.length}">${esc(f.name)}</th>`}<td>${esc(r.tab ?? "")}</td><td class="ws-num">${r.lines ? n(r.lines) : ""}</td><td>${r.kind ? `<a href="${esc(href({ thing: r.kind }))}">${esc(r.name)}</a>` : onMap(r) ? esc(r.says.replace(/^[\d,]+ lines? of /, "").replace(/^./, (c) => c.toUpperCase())) : esc(r.says)}${(r.notes ?? []).map((x) => `<span class="pl-note">${esc(x)}</span>`).join("")}</td></tr>`).join("");
}
export function dropPanel(drop, { href = () => "#", can = true, same = [] } = {}) {
  const own = can ? drop.asks : [], names = can ? same : [], asks = [...own.map(askRow), ...names.map(sameRow)], notes = drop.lists.filter((l) => l.notes.length);
  return `<section class="ws-card pl-card" data-pile aria-label="What you sent"><header class="ws-card-h"><h2 class="ws-label">${count(drop.files.length, "file")} in</h2><p class="pl-sum">${esc(dropSaid(drop))}</p>${can ? `<button class="ws-btn" type="button" data-pile-out>Take it back out</button>` : ""}</header>`
    + (asks.length ? `<p class="pl-ask-h">${asks.length === 1 ? "One thing only you can say. The rest is on your map already." : `${n(asks.length)} things only you can say. The rest is on your map already.`}</p><ul class="pl-asks">${asks.slice(0, ASKS).join("")}</ul>${asks.length > ASKS ? `<p class="ow-note">${n(asks.length - ASKS)} more after these.</p>` : ""}` : "")
    + `<details class="pl-files"><summary>What each file became</summary><div class="pl-table"><table class="ws-table"><thead><tr><th scope="col">File</th><th scope="col">Tab</th><th scope="col" class="ws-num">Lines</th><th scope="col">On your map as</th></tr></thead><tbody>${drop.files.map((f) => fileRows(f, href)).join("")}</tbody></table></div>`
    + (notes.length ? `<h3 class="ws-label pl-notes-h">Worth a look</h3><ul class="pl-notes">${notes.map((l) => `<li><a href="${esc(href({ thing: l.kind }))}">${esc(l.name)}</a>${l.notes.map((x) => `<span class="pl-note">${esc(x)}</span>`).join("")}</li>`).join("")}</ul>` : "")
    + `</details><p class="ow-said" role="status" aria-live="polite" data-pile-said${names.length ? " data-join-said" : ""}></p></section>`;
}
