/**
 * What became of everything they sent at once, over the map it is on now (docs/build/ONTOLOGY.md, "Everything at once"): how much went in, what each file
 * became with its own count of lines beside it, and the few questions only they can answer, one press each. An answer left out holds nothing else back.
 *
 *   dropPanel(drop, { href, can, may, owns, files })   setup.drop as lib/pile_door.js keeps it. can: they may answer it; may: they may take it out; owns: the owner looks
 *                                    (lib/files_sent.js mayTakeOut). files: every file that is in, the newest first, this pile's among them
 *   outPanel(outs, most)             what was taken out, by whom and when, with the press that puts it back (lib/files_sent.js outsOf)
 *   samePanel(offers)                two names that may be one customer or one supplier, each with a yes and a no: [{ key, from, to, why }], and each short name
 *                                    on their sheets that could be several, with a press for each (tos: [{ to, key }]). In dropPanel
 *                                    as same, where there was a drop; a panel of its own where one file came in alone
 *   dropSaid(drop, files, held)      the counts alone, in one line. held: how many lines of each sort are on the map (lib/files_sent.js heldOf); a list that is off it counts for nothing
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
export function dropSaid(drop, files = drop.files, held = {}) {
  // a line two files both have is on the map once, so no sort says more than is held of it
  const on = (k) => held[k] !== null, rows = files.flatMap((f) => f.rows).filter((r) => on(r.to ?? r.kind)), lines = [...Map.groupBy(rows.filter(onMap), (r) => r.to ?? r.kind ?? "")].reduce((t, [k, rs]) => t + Math.min(sum(rs), Object.hasOwn(held, k) ? held[k] : Infinity), 0), out = files.filter((f) => f.rows.length && f.rows.every((r) => !onMap(r) && r.is !== "waits")).length, lists = new Set([...drop.lists.map((l) => l.kind).filter(on), ...rows.map((r) => r.kind).filter(Boolean)]).size;
  return `${count(lines, "line")} on your map${lists ? `, ${count(lists, "list")} of your own` : ""}${out ? `. ${count(out, "file")} left out` : ""}.`;
}
export const dropShows = (drop, day) => Boolean(drop) && (drop.asks?.length > 0 || !day || Date.parse(day) - Date.parse(drop.at.slice(0, 10)) <= WEEK);

const askRow = (a) => `<li class="pl-ask" data-pile-row="${esc(a.id)}"><p>${esc(a.q)}</p><div class="ws-actions">${a.options.map((o) => `<button class="ws-btn" type="button" data-pile-ask="${esc(a.id)}" value="${esc(o.v)}">${esc(o.label)}</button>`).join("")}<button class="ow-later" type="button" data-pile-ask="${esc(a.id)}" value="out">Leave it out</button></div></li>`;
const whichRow = (o) => `<li class="pl-ask"><p>Which ${esc(o.kind)} is ${esc(o.from)}?<span class="pl-note">${esc(cap(o.why))}. Until you say, they are joined to none.</span></p><div class="ws-actions">${o.tos.map((t) => `<button class="ws-btn" type="button" data-join="${esc(t.key)}" data-join-yes="1">${esc(t.to)}</button>`).join("")}<button class="ws-btn" type="button" data-join="${esc(o.key)}" data-join-yes="0">None of these</button></div></li>`;
const sameRow = (o) => o.tos?.length > 1 ? whichRow(o) : `<li class="pl-ask"><p>Are ${esc(o.from)} and ${esc(o.to)} the same ${esc(o.kind)}?<span class="pl-note">${esc(cap(o.why))}. ${o.short ? "Until you say, they are joined to none." : "Until you say, they count as two."}</span></p><div class="ws-actions"><button class="ws-btn" type="button" data-join="${esc(o.key)}" data-join-yes="1">The same</button><button class="ws-btn" type="button" data-join="${esc(o.key)}" data-join-yes="0">Not the same</button></div></li>`;
/** The short names on their sheets are all asked at once; of the rest, so many as there is room for. */
const SHORTS = 60, atOnce = (offers, room = ASKS) => [...offers.filter((o) => o.short).slice(0, SHORTS), ...offers.filter((o) => !o.short).slice(0, Math.max(0, room))];
const cap = (s) => String(s).replace(/^./, (c) => c.toUpperCase());
export const samePanel = (offers) => (offers.length ? `<section class="ws-card pl-card" aria-label="Names that may be one"><ul class="pl-asks pl-first">${atOnce(offers).map(sameRow).join("")}</ul><p class="ow-said" role="status" aria-live="polite" data-join-said></p></section>` : "");
function fileRows(f, href, held) {
  return f.rows.map((r, i) => `<tr${onMap(r) ? "" : ` class="is-out"`}>${i ? "" : `<th scope="row" rowspan="${f.rows.length}">${esc(f.name)}</th>`}<td>${esc(r.tab ?? "")}</td><td class="ws-num">${r.lines ? n(r.lines) : ""}</td><td>${r.kind && held[r.kind] === null ? `${esc(r.name)}<span class="pl-note">Off your map now.</span>` : r.kind ? `<a href="${esc(href({ thing: r.kind }))}">${esc(r.name)}</a>` : onMap(r) ? esc(r.says.replace(/^[\d,]+ lines? of /, "").replace(/^./, (c) => c.toUpperCase())) : esc(r.says)}${(r.notes ?? []).map((x) => `<span class="pl-note">${esc(x)}</span>`).join("")}</td></tr>`).join("");
}
/** What stops showing, by name: what the files are, and each list of their own. */
const KIND_SAID = { invoices: "your sales", bills: "your supplier bills", statement: "your bank statement", stock_count: "your stock count", purchase_orders: "your orders to suppliers", receivables: "what you are owed" };
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** What a list that was here before the files will say: the lines they added go, and those they changed say what they said before. */
function staysSaid({ name, added, changed }) {
  const back = changed ? `${count(changed, "line")} ${changed === 1 ? "goes" : "go"} back to what ${changed === 1 ? "it" : "they"} said before` : "", off = added ? `${count(added, "line")} added to it ${added === 1 ? "comes" : "come"} off` : "";
  return `Your list ${name} stays${back || off ? `: ${andList([off, back].filter(Boolean))}` : " as it is"}.`;
}
/**
 * Read before a press that takes files out: how many, what stops showing, what stays, and that software and what was typed into it stay. lists: the lists of
 * their own those files were; stays: the ones that were here before, { name, added, changed }; before: the kinds Hubris reads itself that were too.
 */
export function outAsk(files, lists = [], { stays = [], before = [] } = {}) {
  const kept = new Set(stays.map((l) => l.name)), rows = files.flatMap((f) => f.rows).filter(onMap), sorts = [...new Set(rows.map((r) => r.to).filter((k) => KIND_SAID[k]))], kinds = sorts.filter((k) => !before.includes(k)).map((k) => KIND_SAID[k]), again = sorts.filter((k) => before.includes(k)).map((k) => KIND_SAID[k]), own = [...new Set([...lists, ...rows.map((r) => r.name)].filter((x) => x && !kept.has(x)))];
  const what = [...kinds, ...(own.length > 4 ? [`${n(own.length)} lists of your own`] : own.length ? [`your ${own.length === 1 ? "list" : "lists"} ${andList(own)}`] : [])], one = files.length === 1;
  return [`Take ${one ? files[0].name : count(files.length, "file")} back out?`, what.length ? `What ${one ? "it" : "they"} brought stops showing on the map and on Today: ${andList(what)}.` : "", ...(stays.length > 4 ? [`${n(stays.length)} lists that were here before stay, as they were.`] : stays.map(staysSaid)), again.length ? `${cap(andList(again))} ${again.length === 1 && / (?:statement|count|owed)$/.test(again[0]) ? "goes" : "go"} back to the lines there before.` : "", `The software you built stays, with everything typed into it. You can put ${one ? "it" : "them"} back.`].filter(Boolean).join("\n\n");
}
export const outPanel = (outs, most = 3) => (outs.length ? `<section class="ws-card pl-card" data-files-out aria-label="Files taken out"><ul class="pl-asks pl-first">${outs.slice(0, most).map((o) => `<li class="pl-ask"><p>${esc(o.who)} took out ${esc(o.n === 1 ? o.names[0] : count(o.n, "file"))} on ${esc(o.day)}.${o.n > 1 ? `<span class="pl-note">${esc(o.names.slice(0, 6).join(", "))}${o.n > 6 ? ` and ${n(o.n - 6)} more` : ""}</span>` : ""}</p>${o.can ? `<div class="ws-actions"><button class="ws-btn" type="button" data-files-back="${esc(o.at)}">Put ${o.n === 1 ? "it" : "them"} back</button></div>` : ""}</li>`).join("")}</ul><p class="ow-said" role="status" aria-live="polite" data-files-said></p></section>` : "");
export function dropPanel(drop, { href = () => "#", can = true, may = can, owns = false, same = [], files = drop.files, held = {} } = {}) {
  const own = can ? drop.asks : [], names = can ? same : [], asks = [...own, ...names], shown = [...own.slice(0, ASKS).map(askRow), ...atOnce(names, ASKS - own.length).map(sameRow)], lists = drop.lists.filter((l) => held[l.kind] !== null), notes = lists.filter((l) => l.notes.length), kept = lists.filter((l) => l.kept);
  return `<section class="ws-card pl-card" data-pile aria-label="What you sent"><header class="ws-card-h"><h2 class="ws-label">${count(files.length, "file")} in</h2><p class="pl-sum">${esc(dropSaid(drop, files, held))}</p>${can && may ? `<button class="ws-btn" type="button" data-pile-out data-ask="${esc(outAsk(drop.files, lists.map((l) => l.name), { stays: lists.filter((l) => !(drop.made ?? []).includes(l.kind)), before: (drop.known ?? []).filter((k) => k.diff && !k.diff.first).map((k) => k.kind) }))}">${files.length === drop.files.length ? "Take it back out" : `Take ${drop.files.length === 1 ? esc(drop.files[0].name) : `the last ${n(drop.files.length)}`} back out`}</button>` : ""}</header>`
    + (kept.length ? `<ul class="pl-asks" data-pile-kept>${kept.map((l) => `<li class="pl-ask"><p><a href="${esc(href({ thing: l.kind }))}">${esc(l.name)}</a><span class="pl-note">${esc(owns ? l.kept.replace(/Only the owner can take a line out, so (it stays|they stay)\./, (_, s) => `${s.replace(/^./, (c) => c.toUpperCase())} until you take ${s === "it stays" ? "it" : "them"} out.`) : l.kept)}</span></p></li>`).join("")}</ul>` : "")
    + (asks.length ? `<p class="pl-ask-h">${asks.length === 1 ? "One thing only you can say. The rest is on your map already." : `${n(asks.length)} things only you can say. The rest is on your map already.`}</p><ul class="pl-asks">${shown.join("")}</ul>${asks.length > shown.length ? `<p class="ow-note">${n(asks.length - shown.length)} more after these.</p>` : ""}` : "")
    + `<details class="pl-files"><summary>What each file became</summary><div class="pl-table"><table class="ws-table"><thead><tr><th scope="col">File</th><th scope="col">Tab</th><th scope="col" class="ws-num">Lines</th><th scope="col">On your map as</th></tr></thead><tbody>${files.map((f) => fileRows(f, href, held)).join("")}</tbody></table></div>`
    + (notes.length ? `<h3 class="ws-label pl-notes-h">Worth a look</h3><ul class="pl-notes">${notes.map((l) => `<li><a href="${esc(href({ thing: l.kind }))}">${esc(l.name)}</a>${l.notes.map((x) => `<span class="pl-note">${esc(x)}</span>`).join("")}</li>`).join("")}</ul>` : "")
    + `</details><p class="ow-said" role="status" aria-live="polite" data-pile-said${names.length ? " data-join-said" : ""}></p></section>`;
}
