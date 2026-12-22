/**
 * A built list, opened (docs/build/FDE.md, "Built, opened"): what Today and Built show three names of, as the whole
 * working screen it is. A list made from the recipe book or composed for the owner (lib/own.js toolOf) is drawn by
 * lib/tool_page.js: its figures and charts, every row, the chosen one's details with what can be done about it, and
 * the filters. A measure, a query or a reading is drawn as every row it shows, each beside the file lines it stands on.
 * It opens whether the owner keeps it or it is only ready for them, so they can see what they are keeping.
 *
 *   toolParams(sp)                                       { tool, filter, selected } of an address
 *   builtScreen(inputs, params, { proposals, href, forms })   the screen's HTML
 *
 * The list is found by its name among the owner's own and those ready for them; nothing in the address says what a list
 * is. A filter reaches only what is on the screen already. Pure: no clock, no storage, no network.
 */
import { HELD, RECALLED, mapOf, namedLists, ownResult, ownSaid, toolOf, workingOf } from "./own.js";
import { mapShape } from "./ontology.js";
import { runTool } from "./tool.js";
import { withPages } from "./own_pages.js";
import { named, needSaid } from "./onboarding_page.js";
import { fillParts } from "./bulk_edit.js";
import { toolScreen } from "./tool_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
/** Rows drawn on one screen: past it the count says how many more, and a filter reaches them. */
const ROWS = 200, FILTERS = 6;

export function toolParams(sp) {
  const tool = (sp.get("tool") ?? "").slice(0, 60) || null;
  if (!tool) return {};
  const filter = Object.fromEntries([...sp].filter(([k, v]) => /^f\.[a-z][a-z_0-9]{0,39}$/.test(k) && v).slice(0, FILTERS).map(([k, v]) => [k.slice(2), v.slice(0, 200)]));
  return { tool, filter, selected: (sp.get("selected") ?? "").slice(0, 300) || null };
}

export function builtScreen(inputs, { tool: name, filter = {}, selected = null }, { proposals = () => [], href = () => "#", forms = () => "" } = {}) {
  const asOf = (inputs.rows ?? []).reduce((m, r) => (r.when > m ? r.when : m), "") || null;
  const kept = namedLists(inputs.own).find((o) => same(o.name, name));
  const ready = kept ? null : proposals().find((p) => same(p.name, name)) ?? null;
  const now = kept ? workingOf(kept, inputs, asOf) : null, o = kept ? now && { ...now, name: kept.name } : ready?.own;
  const back = `<p class="ow-note"><a href="#built">Back to Built</a></p>`;
  const page = (body) => `<section class="ob ob-built" data-room-body="business">${back}${now && now !== kept ? `<p class="ow-note">${esc(RECALLED)}</p>` : ""}<p class="ow-said" role="status" aria-live="polite" data-yours-said></p>${body}</section>`;
  if (kept && !o) return page(`<h1 class="ow-greeting">${esc(kept.name)}</h1><p class="ow-line">${esc(HELD)}</p>`);
  if (!o) return page(`<h1 class="ow-greeting">That one isn't in Built any more.</h1><p class="ow-line">Built shows every list you keep and the ones ready for you.</p>`);
  const keep = ready ? `<div class="ws-actions"><button class="ow-yes" type="button" data-own-keep="${esc(ready.key)}">Keep</button><p class="ow-note">Keeping it sends nothing. It shows on Today ${esc(ready.when)}.</p></div>` : "";
  const spec = toolOf(o, inputs), needs = ownResult(o, inputs, asOf, { max: 1 }).needs;
  if (needs) return page(`<h1 class="ow-greeting">${esc(o.name)}</h1><p class="ow-line">${esc(needSaid(needs))}</p>${keep}`);
  if (!asOf) return page(`<h1 class="ow-greeting">${esc(o.name)}</h1><p class="ow-line">${esc(needSaid("invoices with a date on each"))}</p>${keep}`);
  if (spec) {
    const ont = mapOf(inputs, asOf);
    const sees = { ...spec, name: o.name, words: o.asked ?? spec.words, blocks: spec.blocks.map((b) => (b.block === "table" ? { ...b, limit: Math.max(b.limit ?? 0, ROWS) } : b)) };
    // a filter on a property the tool does not filter by is not one of its own: left out
    const has = new Set(sees.filters ?? []), on = Object.fromEntries(Object.entries(filter).filter(([k]) => has.has(k)));
    const r = runTool(sees, ont, { filter: on, selected });
    const to = ({ selected: s, ...f }) => href({ tool: o.name, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [`f.${k}`, v])), selected: s });
    const acts = (d) => { const x = d.key ? ont.get(r.of, d.key) : null; return x ? `<div class="ws-actions">${forms(r.of, x)}<a class="ws-btn" href="${esc(href({ thing: r.of, key: x._key }))}">Open its page</a></div>` : ""; };
    return page(keep + toolScreen(r, { href: to, filter: on, acts, fills: (kind, props) => fillParts(ont, kind, props) }));
  }
  const r = ownResult(o, inputs, asOf, { max: ROWS });
  const lines = (l) => { const ns = [...new Set((l ?? []).filter((n) => typeof n === "number"))].sort((a, b) => a - b); return ns.length ? `line${ns.length > 1 ? "s" : ""} ${ns.slice(0, 4).join(", ")}${ns.length > 4 ? ` and ${ns.length - 4} more` : ""}` : ""; };
  const paged = withPages([{ name: o.name, rows: r.rows }], [o], mapOf(inputs, asOf), inputs)[0].rows;
  const rows = paged.map((x) => `<tr><th scope="row">${named(x)}</th><td>${esc(x.says)}</td><td>${esc(lines(x.lines))}</td></tr>`).join("");
  return page(`${keep}<div class="ws-tool"><div class="ws-tool-main"><header class="ws-tool-h"><h1 class="ws-tool-t">${esc(o.name)}</h1><p class="ws-tool-w">It answers: “${esc(o.asked)}”</p><p class="ws-label ws-count">${r.total.toLocaleString("en-US")} today</p></header>`
    + `<section class="ws-card ws-tool-table"><header class="ws-card-h"><h2 class="ws-label">${esc(ownSaid(o, mapShape(inputs.setup)))}</h2>${r.total > r.rows.length ? `<p class="ws-label ws-count">${r.rows.length} of ${r.total}</p>` : ""}</header>`
    + (rows ? `<div class="ws-scroll"><table class="ws-table"><thead><tr><th scope="col">Who</th><th scope="col">Today</th><th scope="col">Where it comes from</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="ws-empty">Nobody on your latest files. It shows names the day somebody is.</p>`)
    + `</section></div></div>`);
}
