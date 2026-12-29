/**
 * A built list, opened (docs/build/FDE.md, "Built, opened"): what Today and Build show three names of, as the whole
 * working screen it is. A list made from the recipe book or composed for the owner (lib/own.js toolOf) is drawn by
 * lib/tool_page.js: its figures and charts, every row, the chosen one's details with what can be done about it, and
 * the filters. A measure, a query or a reading is drawn as every row it shows, each beside the file lines it stands on.
 * It opens whether the owner keeps it or it is only ready for them, so they can see what they are keeping.
 *
 *   toolParams(sp)                                       { tool, filter, selected, asked, at, span } of an address
 *   builtScreen(inputs, params, { proposals, href, forms, mine, board, papers })   the screen's HTML; mine: for a person who may not
 *                              see everything, { ont, listFor }: their map, and the list as they see it or null;
 *                              board(name): who has each row of a list the owner keeps (lib/work.js boardOf), or null;
 *                              papers(list): what can be printed for every row of it (lib/owner_paperwork.js)
 *   listNamed(inputs, name, { proposals, mine })   a list as { tool } or { rows }, for a page about the same rows, or null
 *
 * The list is found by its name among the owner's own and those ready for them; nothing in the address says what a list
 * is. A filter reaches only what is on the screen already. Pure: no clock, no storage, no network.
 */
import { aiSaid } from "./worked_out.js";
import { HELD, RECALLED, mapOf, namedLists, ownResult, ownSaid, toolOf, workingOf } from "./own.js";
import { mapShape } from "./ontology.js";
import { runTool } from "./tool.js";
import { withPages } from "./own_pages.js";
import { named, needSaid, noneSaid } from "./onboarding_page.js";
import { fillParts } from "./bulk_edit.js";
import { staffNeed } from "./staff_page.js";
import { toolBar, toolScreen } from "./tool_page.js";
import { listTile } from "./icons.js";
import { listAt, outRow } from "./get_out.js";
import { turnParams } from "./board_views.js";
import { TRY_ON, tryCard, tryForm } from "./what_if.js";
import { workParts } from "./work_page.js";
import { putOnHref } from "./pages_page.js";
import { lastDay } from "./last_day.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
/** Rows drawn on one screen: past it the count says how many more, and a filter reaches them. */
export const ROWS = 200, FILTERS = 6;

export function toolParams(sp) {
  const tool = (sp.get("tool") ?? "").slice(0, 60) || null;
  if (!tool) return {};
  const filter = Object.fromEntries([...sp].filter(([k, v]) => /^f\.[a-z][a-z_0-9]{0,39}$/.test(k) && v).slice(0, FILTERS).map(([k, v]) => [k.slice(2), v.slice(0, 200)]));
  // a price or cost change tried on every one the list shows: read as text until lib/what_if.js checks it
  const asked = sp.has("price") || sp.has("cost") ? { price: (sp.get("price") ?? "").slice(0, 12), cost: (sp.get("cost") ?? "").slice(0, 12) } : null;
  return { tool, filter, selected: (sp.get("selected") ?? "").slice(0, 300) || null, ...(asked ? { asked } : {}), ...turnParams(sp) };
}

/** A list with nothing to show yet: its name, and what it needs first. */
const waits = (name, says, acts = "", note = "") => toolBar({ tile: listTile(name), name, says, acts, note });

export function builtScreen(inputs, { tool: name, filter = {}, selected = null, asked = null, at = null, span = null }, { proposals = () => [], href = () => "#", forms = () => "", papers = () => "", mine = null, day = "", board = () => null } = {}) {
  const view = { at, span, today: day };
  const asOf = lastDay(inputs.rows, inputs.today) || null;
  const kept = namedLists(inputs.own).find((o) => same(o.name, name));
  // one only ready is not theirs to work on yet
  const work = kept ? workParts(board(kept.name)) : null;
  if (mine) return theirScreen(kept ? mine.listFor(kept, asOf) : null, { filter, selected, view }, { href, forms, papers, ont: mine.ont, work });
  const ready = kept ? null : proposals(name).find((p) => same(p.name, name)) ?? null;
  const now = kept ? workingOf(kept, inputs, asOf) : null, o = kept ? now && { ...now, name: kept.name } : ready?.own;
  const back = `<p class="om-back"><a href="#built" data-back>← Back to Build</a></p>`;
  const page = (body) => `<section class="ob ob-built" data-room-body="business">${back}${now && now !== kept ? `<p class="ow-note">${esc(RECALLED)}</p>` : ""}<p class="ow-said" role="status" aria-live="polite" data-yours-said></p>${body}</section>`;
  if (kept && !o) return page(waits(kept.name, HELD));
  if (!o) return page(`<h1 class="ow-greeting">That one isn't in Build any more.</h1><p class="ow-line">Build shows every list you have on and the ones ready for you.</p>`);
  const keep = ready ? `<div class="ws-actions"><button class="ow-yes" type="button" data-own-keep="${esc(ready.key)}">Turn it on</button></div>` : "", note = ready ? `Turning it on sends nothing. It shows on Today ${ready.when}.` : "";
  // changed by hand on a screen of its own (lib/shape.js); one shown from its earlier version is put back first
  const change = kept && now === kept ? `<a class="ws-btn" href="${esc(href({ shape: kept.name }))}">Change it</a><a class="ws-btn" href="${esc(href({ shape: 1, from: `copy:${kept.name}` }))}">Copy it</a><a class="ws-btn" href="${esc(href(putOnHref(kept.name)))}">Put it on a page</a><a class="ws-btn" href="${esc(href({ rule: "new", list: kept.name }))}">Do something with new ones</a>` : ready ? `<a class="ws-btn" href="${esc(href({ shape: 1, from: `ready:${ready.key}` }))}">Change it first</a>` : "";
  const alone = change ? `<div class="ws-actions">${change}</div>` : "", out = (rows) => outRow(listAt(o.name, filter), { print: true, before: change + papers(rows) });
  const spec = toolOf(o, inputs), needs = ownResult(o, inputs, asOf, { max: 1 }).needs;
  if (needs) return page(waits(o.name, needSaid(needs), keep + alone, note));
  if (!asOf) return page(waits(o.name, needSaid("invoices with a date on each"), keep + alone, note));
  if (spec) return page(drawn({ ...spec, name: o.name, words: o.asked ?? spec.words }, mapOf(inputs, asOf), { filter, selected, view, asked }, { href, forms, tries: true, keep: keep + out({ tool: spec }), note, work }));
  const r = ownResult(o, inputs, asOf, { max: ROWS });
  const rows = withPages([{ name: o.name, rows: r.rows }], [o], mapOf(inputs, asOf), inputs)[0].rows;
  return page(rowsOf({ ...r, rows }, { name: o.name, asked: o.asked, said: ownSaid(o, mapShape(inputs.setup)), keep: keep + out({ rows }), note, ai: { name: aiSaid(o), heading: aiSaid(o, o.asked) } }, { href, selected, work }));
}

/** A list by its name, kept or ready, as a page about the same rows reads it (lib/owner_paperwork.js), or null when it isn't theirs or has none. */
export function listNamed(inputs, name, { proposals = () => [], mine = null } = {}) {
  const asOf = lastDay(inputs.rows, inputs.today) || null, kept = namedLists(inputs.own).find((o) => same(o.name, name));
  if (!asOf) return null;
  if (mine) { const list = kept ? mine.listFor(kept, asOf) : null; return list && !list.result.needs ? { tool: list.tool, rows: list.result.rows } : null; }
  const now = kept ? workingOf(kept, inputs, asOf) : proposals(name).find((p) => same(p.name, name))?.own, o = now && { ...now, name: kept?.name ?? now.name };
  if (!o || ownResult(o, inputs, asOf, { max: 1 }).needs) return null;
  const tool = toolOf(o, inputs);
  return tool ? { tool } : { rows: withPages([{ name: o.name, rows: ownResult(o, inputs, asOf, { max: ROWS }).rows }], [o], mapOf(inputs, asOf), inputs)[0].rows };
}

/** A kept list opened by someone the owner added, as they may see it (lib/access_lists.js), or word that it is hidden. */
function theirScreen(list, asked, { href, forms, papers, ont, work }) {
  const page = (body) => `<section class="ob ob-built" data-room-body="business"><p class="om-back"><a href="#home" data-back>← Back to Today</a></p>${body}</section>`;
  // one that is hidden and one that is not there read the same, so the answer never says which lists the owner keeps
  if (!list) return page(`<p class="ws-empty">That list is hidden for your role, or the owner no longer keeps it. The owner can change what you see in Settings, under Your people.</p>`);
  const r = list.result, note = list.recalled ? `<p class="ow-note">${esc(list.recalled)}</p>` : "";
  if (r.needs) return page(note + waits(list.name, staffNeed(r.needs)));
  const keep = outRow(listAt(list.name, asked.filter), { print: true, before: papers({ tool: list.tool, rows: r.rows }) });
  return page(note + (list.tool ? drawn({ ...list.tool, name: list.name }, ont, asked, { href, forms, keep, work }) : rowsOf(r, { name: list.name, said: list.said, keep }, { href, selected: asked.selected, work })));
}

/**
 * A list that is a tool on the map, drawn whole on the map given. tries: a change can be tried on all it shows, which is
 * worked out from costs and prices both, so never for someone who may not see everything.
 */
function drawn(spec, ont, { filter, selected, view, asked = null }, { href, forms, tries = false, keep = "", note = "", work = null }) {
  const sees = { ...spec, blocks: spec.blocks.map((b) => (b.block === "table" ? { ...b, limit: Math.max(b.limit ?? 0, ROWS) } : b)) };
  // a filter on a property the tool does not filter by is not one of its own: left out
  const has = new Set(sees.filters ?? []), on = Object.fromEntries(Object.entries(filter).filter(([k]) => has.has(k)));
  const r = runTool(sees, ont, { filter: on, selected, view, keys: tries });
  const to = ({ selected: s, ...f }, { at, span } = view) => href({ tool: spec.name, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [`f.${k}`, v])), selected: s, at, span });
  // a card opens beside the board where the tool has a details panel, else on its own page
  const open = (key) => (spec.blocks.some((b) => b.block === "details") ? to({ ...on, selected: key }) : href({ thing: r.of, key }));
  const acts = (d) => { const x = d.key ? ont.get(r.of, d.key) : null; return x ? `<div class="ws-actions"><a class="ws-btn" href="${esc(href({ thing: r.of, key: x._key }))}">Open its page</a>${forms(r.of, x)}</div>` : ""; };
  // the same change, on every item, supplier or customer the list shows now
  const many = tries && Object.hasOwn(TRY_ON, r.of) ? { n: r.keys.length, name: spec.name, to: to(on), ...(r.of === "item" ? { sold: r.keys.some((k) => ont.get("item", k)?.sold), unsold: r.keys.some((k) => !ont.get("item", k)?.sold) } : {}) } : null;
  const lead = many && asked ? tryCard(ont, r.of, r.keys, asked, { href, many }) : "";
  const bar = keep + (many && !asked && many.n ? `<div class="ws-actions ob-try-all">${tryForm(r.of, null, {}, { many })}</div>` : "");
  const shown = work && !spec.blocks.some((b) => b.block === "details") ? withPanel(work, spec.of, selected && (ont.get(spec.of, selected)?._key ?? selected)) : work;
  return toolScreen(r, { href: to, open, turn: (t) => to(on, t), all: href({ thing: r.of }), filter: on, selected, acts, lead, strip: bar, note, fills: (kind, props) => fillParts(ont, kind, props), work: shown });
}

/** A list with no details panel of its own: the chosen row's work goes under the table. */
const withPanel = (work, kind, key) => { const panel = key ? work.panel(kind, key, true) : ""; return panel ? { ...work, on: key, after: `<section class="ws-card wo-alone">${panel}</section>${work.after}` } : work; };

/** A measure, a query or a reading: every row it shows, each beside the file lines it stands on. */
function rowsOf(r, { name, asked = null, said, keep = "", note = "", ai = null }, { href = () => "#", selected = null, work = null } = {}) {
  const lines = (l) => { const ns = [...new Set((l ?? []).filter((n) => typeof n === "number"))].sort((a, b) => a - b); return ns.length ? `line${ns.length > 1 ? "s" : ""} ${ns.slice(0, 4).join(", ")}${ns.length > 4 ? ` and ${ns.length - 4} more` : ""}` : ""; };
  // whose row it is goes by the page its name opens: a row with no page (a week, the whole business) is nobody's to work on
  const thing = (x) => { const p = x.page ? new URLSearchParams(x.page.split("?")[1]) : null; return p?.get("key") ? [p.get("thing"), p.get("key")] : null; };
  const at = r.rows.map((x) => (work ? thing(x) : null)), ticks = at.some(Boolean);
  const cells = (i) => (!ticks ? "" : at[i] ? work.cell(...at[i], href({ tool: name, selected: at[i][1] })) : "<td></td>");
  const chosen = ticks ? at.find((t) => t?.[1] === selected) : null, w = chosen ? withPanel(work, ...chosen) : work;
  const rows = r.rows.map((x, i) => `<tr role="row"${chosen && at[i] === chosen ? ' aria-selected="true"' : ""}>${ticks ? (at[i] ? work.tick(...at[i]) : '<td role="cell"></td>') : ""}<th scope="row">${named(x)}</th>${cells(i)}<td role="cell" data-l="Today" class="ws-long">${esc(x.says)}</td><td role="cell" data-l="Where it comes from" class="ws-long">${esc(lines(x.lines))}</td></tr>`).join("");
  return `<div class="ws-tool is-whole">${toolBar({ tile: listTile(name), name, count: `${r.total.toLocaleString("en-US")} today`, words: asked ?? "", acts: keep, note, ai })}<div class="ws-tool-main">${ticks ? `${work.top()}<div class="wo">${work.around("")}</div>` : ""}`
    + `<section class="ws-card ws-tool-table"><header class="ws-card-h"><h2 class="ws-label">${esc(said)}</h2>${r.total > r.rows.length ? `<p class="ws-label ws-count">${r.rows.length} of ${r.total}</p>` : ""}</header>`
    + (rows ? `<div class="ws-scroll"><table class="ws-table ws-rows" role="table"><thead><tr>${ticks ? work.tickAll : ""}<th scope="col">Who</th>${ticks ? work.head : ""}<th scope="col">Today</th><th scope="col">Where it comes from</th></tr></thead><tbody role="rowgroup">${rows}</tbody></table></div>` : `<p class="ws-empty">${esc(noneSaid())}</p>`)
    + `</section>${w?.after ?? ""}</div></div>`;
}
