/**
 * A built tool drawn as one working screen (lib/tool.js runTool's result), laid out as the Workshop screens of the
 * field guide Hagen chose (docs/build/ONTOLOGY.md, "The four parts"): figures, charts and pivots across the top, the table
 * under them with the chosen thing's details panel on its right, the filter rail down the left (BRAND.md v17). In the workspace look
 * (BRAND.md v10): white panels on a hairline, small-capital labels, tabular figures, the workspace's own colours.
 *
 *   toolBar({ tile, name, count, words, acts })   the strip along the top of an opened screen: its tile, its name and count,
 *                                   the question it answers, and on one line under them what can be done with all of it
 *   toolScreen(result, { href, acts, fills, selected, strip, work })   the screen's HTML; strip: what can be done with the whole list; href(params) makes the link a filter or a row choice goes
 *                                   to; acts(details) draws what can be done with the chosen thing, for a page that
 *                                   keeps actions itself (lib/owner_tool.js); fills(kind, properties) gives the boxes of
 *                                   a table the owner types in (lib/bulk_edit.js fillParts), for a page that saves
 *                                   them; without it such a table is read only. open(key) and turn({ at, span }) are
 *                                   where a board's card and another month of a calendar lead, and all where every one is
 *                                   listed (lib/board_page.js);
 *                                   work (lib/work_page.js workParts) adds who has each row, and the form that gives
 *                                   rows out, for a list the owner keeps;
 *                                   selected is the row the address names, so a phone draws that one above the list, with
 *                                   the way back to it
 *   SERIES                          the chart colours, in fixed order (the workspace's blue, rose, lime, orange,
 *                                   violet, teal; checked with the dataviz validator: adjacent pairs pass for colour
 *                                   blindness, and lime's low contrast is relieved by the legend and the table)
 *
 * Every chart carries its numbers in a legend or on hover, and the table beside it is the same set, so nothing is told
 * by colour alone. Pure: strings in, a string out.
 */
import { boardCard, calendarCard } from "./board_page.js";
import { groupSaid, measureSaid, propSaid } from "./tool.js";
import { BY_AI, kindTile, listTile } from "./icons.js";
import { percent, wordFor } from "./owner_words.js";
import { moreOf } from "./acts_row.js";
import { partOfCent, priceSaid } from "./unit_cost.js";
import { withUnit } from "./unit_said.js";
import { aiText } from "./ai_words.js";
import { isStamp, timeSaid } from "./day_time.js";
import { calledBy, workedSaid } from "./worked_out.js";

export const SERIES = ["var(--ws-blue)", "var(--ws-rose)", "var(--ws-lime)", "var(--ws-orange)", "var(--ws-violet)", "var(--ws-teal)", "var(--ws-cerulean)", "var(--ws-ink-4)"];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayShort = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso ?? "") ? `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}${isStamp(iso) ? `, ${timeSaid(iso)}` : ""}` : iso);
const monthShort = (ym) => `${MONTH[+ym.slice(5, 7) - 1]} ${ym.slice(2, 4)}`;
const titled = (p) => { const s = propSaid(p); return s.charAt(0).toUpperCase() + s.slice(1); };

/** A value as the owner reads it, by its unit and type. */
export function shown(v, { unit = null, type = null, property = null } = {}) {
  if (v == null || v === "") return '<span class="ws-none">No value</span>';
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (type === "date") return esc(dayShort(v));
  if (typeof v === "number") {
    if (unit === "$" && Math.abs(v) < 1 && partOfCent(v)) return esc(priceSaid(v));   // a part at $0.0345 is not one at $0.03
    if (unit === "$") return esc(`${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: Math.abs(v) < 100 && v % 1 ? 2 : 0, maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })}`);
    if (unit === "%") return esc(percent(v));
    if (unit === "days") return esc(`${v.toLocaleString("en-US")} ${v === 1 ? "day" : "days"}`);
    return esc(withUnit(v.toLocaleString("en-US"), unit, property));
  }
  return esc(v);
}
/** Whole dollars, or with cents: a credit is -$5, and thirty cents of one is never "$-0". */
const dollars = (v, cents = 0) => { const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: cents, maximumFractionDigits: cents }); return `${v < 0 && /[1-9]/.test(s) ? "-" : ""}$${s}`; };
const figure = (v, unit) => (v == null ? "No value" : unit === "$" ? dollars(v) : unit === "%" ? percent(v) : unit === "days" ? `${Math.round(v).toLocaleString("en-US")} days` : v.toLocaleString("en-US", { maximumFractionDigits: 1 }));
const card = (label, body, { cls = "", count = "" } = {}) => `<section class="ws-card ${cls}"><header class="ws-card-h"><h2 class="ws-label">${esc(label)}</h2>${count ? `<p class="ws-label ws-count">${esc(count)}</p>` : ""}</header>${body}</section>`;

// ── charts ──
function pieSvg(b) {
  const r = 70, cx = 80, cy = 80, total = b.slices.reduce((s, x) => s + x.n, 0);
  let a0 = -Math.PI / 2;
  const arcs = b.slices.map((s, i) => {
    const f = total ? s.n / total : 0, a1 = a0 + f * 2 * Math.PI;
    const path = f >= 0.9999 ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
      : `M ${cx} ${cy} L ${(cx + r * Math.cos(a0)).toFixed(2)} ${(cy + r * Math.sin(a0)).toFixed(2)} A ${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${(cx + r * Math.cos(a1)).toFixed(2)} ${(cy + r * Math.sin(a1)).toFixed(2)} Z`;
    const mid = (a0 + a1) / 2;
    a0 = a1;
    const lbl = f >= 0.12 ? `<text x="${(cx + r * 0.58 * Math.cos(mid)).toFixed(1)}" y="${(cy + r * 0.58 * Math.sin(mid)).toFixed(1)}" class="ws-pie-l">${s.pct}%</text>` : "";
    return `<path d="${path}" style="fill:${SERIES[i]};stroke:var(--paper-3);stroke-width:2"><title>${esc(s.value)}: ${esc(figure(s.n, b.unit))} (${s.pct}%)</title></path>${lbl}`;
  }).join("");
  const legend = b.slices.map((s, i) => `<li><i style="background:${SERIES[i]}"></i>${esc(s.value)}<span class="ws-num">${esc(figure(s.n, b.unit))}</span></li>`).join("");
  return `<div class="ws-pie"><svg viewBox="0 0 160 160" role="img" aria-label="${esc(titled(b.by))}: ${esc(b.slices.map((s) => `${s.value} ${s.pct}%`).join(", "))}">${arcs}</svg><ul class="ws-legend">${legend}</ul></div>`;
}

/** Words along a chart are names, too long to stand under a bar: each is a line of its own, its bar and its figure beside it. */
function barRows(b) {
  const totals = b.bars.map((x) => x.values.reduce((s, v) => s + v, 0)), top = Math.max(...totals, 0) || 1;
  const rows = b.bars.map((x, i) => `<li><span class="ws-hbar-n">${esc(x.at)}</span><span class="ws-hbar-t" aria-hidden="true">${x.values.map((v, j) => (v > 0 ? `<i style="width:${((v / top) * 100).toFixed(1)}%;background:${SERIES[(b.segments.length ? j : 0) % SERIES.length]}" title="${esc(b.segments.length ? `${b.segments[j]}: ` : "")}${esc(figure(v, b.unit))}"></i>` : "")).join("")}</span><span class="ws-num">${esc(figure(totals[i], b.unit))}</span></li>`).join("");
  const legend = b.segments.length > 1 ? `<ul class="ws-legend ws-legend-row">${b.segments.map((s, i) => `<li><i style="background:${SERIES[i % SERIES.length]}"></i>${esc(s)}</li>`).join("")}</ul>` : "";
  return `<div class="ws-bar"><p class="ws-label">${esc(titled(b.x))}${b.of ? `, the top ${b.bars.length} of ${b.of}` : ""}</p>${legend}<ol class="ws-hbar">${rows}</ol></div>`;
}

function barSvg(b) {
  if (!b.bucket && b.bars.some((x) => typeof x.at === "string" && !/^\d{4}-\d{2}-\d{2}$/.test(x.at))) return barRows(b);
  const W = 640, H = 256, L = 44, R = 8, T = 10, B = 60;
  const totals = b.bars.map((x) => x.values.reduce((s, v) => s + v, 0));
  const top = Math.max(1, ...totals);
  const step = niceStep(top / 4), max = Math.ceil(top / step) * step;
  const n = Math.max(1, b.bars.length), slot = (W - L - R) / n, w = Math.max(2, Math.min(28, slot - 3));
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const grid = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step).map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="ws-grid"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" class="ws-axis" text-anchor="end">${esc(axisNum(v, b.unit))}</text>`).join("");
  const every = Math.ceil(n / 16);
  const bars = b.bars.map((x, i) => {
    let acc = 0;
    const cx = L + slot * i + slot / 2;
    const segs = x.values.map((v, j) => {
      if (!v) return "";
      const y0 = y(acc), y1 = y(acc + v); acc += v;
      const name = b.segments.length ? b.segments[j] : titled(b.x);
      return `<rect x="${(cx - w / 2).toFixed(1)}" y="${y1.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(0, y0 - y1 - (j < x.values.length - 1 ? 1 : 0)).toFixed(1)}" style="fill:${SERIES[b.segments.length ? j : 0]}"><title>${esc(atSaid(x.at, b))}, ${esc(name)}: ${esc(figure(v, b.unit))}</title></rect>`;
    }).join("");
    const tick = i % every ? "" : `<text x="${cx.toFixed(1)}" y="${H - B + 14}" class="ws-axis" text-anchor="end" transform="rotate(-45 ${cx.toFixed(1)} ${H - B + 14})">${esc(atSaid(x.at, b, true))}</text>`;
    return segs + tick;
  }).join("");
  const legend = b.segments.length > 1 ? `<ul class="ws-legend ws-legend-row">${b.segments.map((s, i) => `<li><i style="background:${SERIES[i]}"></i>${esc(s)}</li>`).join("")}</ul>` : "";
  return `<div class="ws-bar">${legend}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titled(b.x))}">${grid}${bars}<text x="${(L + W - R) / 2}" y="${H - 2}" class="ws-axis ws-axis-t" text-anchor="middle">${esc(titled(b.x))}${b.bucket ? ` (by ${b.bucket})` : ""}</text></svg></div>`;
}
const niceStep = (raw) => { const p = 10 ** Math.floor(Math.log10(raw || 1)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
const axisNum = (v, unit) => { const k = v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : `${v}`; return unit === "$" ? `$${k}` : k; };
/** The name over a pivot's group: a period (and whether it is still going), a word, no value, or what is past the limit. */
export const groupName = (g, by) => (g.rest ? (by.bucket ? "Earlier" : `${g.rest.toLocaleString("en-US")} more`) : g.at == null ? "No value"
  : by.bucket === "month" ? monthShort(g.at) : by.bucket === "week" ? dayShort(g.at) : by.bucket === "quarter" ? `${g.at.slice(5)} ${g.at.slice(0, 4)}` : g.at) + (g.so_far ? ", so far" : "");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const short = (g) => (g.bucket && g.property === "date" ? g.bucket : groupSaid(g)), measured = (m) => cap(measureSaid(m).replace(/^the /, ""));
/** What a pivot counts and by what: "Total qty by account and month". */
export const pivotName = (b) => `${b.column ? measured(b.measures[0]) : "Totals"} by ${b.by.map(short).join(", then ")}${b.column ? ` and ${short(b.column)}` : ""}`;

/** A pivot as one table: groups down, periods or words across, totals at the end. A word the rail filters by is a link. */
function pivotTable(b, { rail, filter, href }) {
  // small amounts keep their cents, so the cells add up to the total as they are read; big ones say they are rounded
  const money = b.measures.some((m) => m.unit === "$");
  const every = [b.all, ...b.groups.flatMap((g) => [g, ...(g.under ?? [])])].flatMap((x) => [x.total, ...x.values.filter((_, i) => b.measures[b.column ? 0 : i].unit === "$")]).filter((v) => v != null);
  const broken = money && every.some((v) => v % 1), cents = broken && every.every((v) => Math.abs(v) < 10000) ? 2 : 0;
  const cell = (v, m, cls = "") => `<td class="ws-num${cls}">${v == null ? "" : esc(m.unit === "$" ? dollars(v, cents) : figure(v, m.unit))}</td>`;
  const cells = (x) => x.values.map((v, i) => cell(v, b.measures[b.column ? 0 : i])).join("") + (b.column ? cell(x.total, b.measures[0], " ws-sum") : "");
  const canPick = (by) => !by.bucket && rail.some((f) => f.property === by.property);
  const picked = (p, v) => filter[p] != null && String(filter[p]).toLowerCase() === String(v).toLowerCase();
  const row = (g, path, cls) => {
    const by = b.by[path.length - 1], label = esc(groupName(g, by)), can = path.every((x, i) => x.at != null && canPick(b.by[i]));
    const next = { ...filter }; delete next.selected;
    if (can) { const on = path.every((x, i) => picked(b.by[i].property, x.at)); path.forEach((x, i) => { if (on) delete next[b.by[i].property]; else next[b.by[i].property] = x.at; }); }
    return `<tr${cls ? ` class="${cls}"` : ""}><th scope="row">${can ? `<a href="${esc(href(next))}">${label}</a>` : label}</th>${cells(g)}</tr>`;
  };
  const head = b.column ? [...b.across.map((c) => groupName(c, b.column)), "Total"] : b.measures.map(measured);
  const body = b.groups.map((g) => row(g, [g], g.under ? "ws-over" : "") + (g.under ?? []).map((u) => row(u, [g, u], "ws-under")).join("")).join("");
  const title = pivotName(b);
  return card(title, b.groups.length ? `<div class="ws-scroll" tabindex="0" role="region" aria-label="${esc(title)}"><table class="ws-table ws-pivot"><thead><tr><th scope="col">${esc(cap(b.by.map((g) => g.called ?? propSaid(g.property)).join(", then ")))}</th>${head.map((h, i) => `<th scope="col" class="ws-num${b.column && i === head.length - 1 ? " ws-sum" : ""}">${esc(h)}</th>`).join("")}</tr></thead><tbody>${body}</tbody><tfoot><tr><th scope="row">Total</th>${cells(b.all)}</tr></tfoot></table></div>` : '<p class="ws-empty">Nothing to show with these filters.</p>', { count: broken && !cents ? "Rounded to the dollar" : "" });
}
const atSaid = (at, b, short = false) => (b.bucket === "month" ? monthShort(at) : b.bucket === "week" ? (short ? `${MONTH[+at.slice(5, 7) - 1]} ${+at.slice(8, 10)}` : `Week of ${dayShort(at)}`) : String(at));

// ── the screen ──
export const toolBar = ({ tile, name, count = "", words = "", says = "", acts = "", note = "", ai = null }) => `<header class="ws-tool-bar">${tile}<div class="ws-tool-n"><h1 class="ws-tool-t">${esc(ai?.name ? aiText(name) : name)}</h1>${ai?.name ? BY_AI : ""}${count ? `<p class="ws-n ws-count">${esc(count)}</p>` : ""}`
  + `${words ? `<p class="ws-tool-w">${ai?.heading ? "Your AI's words: " : ""}“${esc(words)}”</p>` : says ? `<p class="ws-tool-w">${esc(says)}</p>` : ""}${note ? `<p class="ow-note ws-tool-w">${esc(note)}</p>` : ""}</div>${acts ? `<div class="ws-tool-acts">${moreOf(acts)}${acts}</div>` : ""}</header>`;
/** What a customer spends against their usual says up or down by its sign, and the colour repeats it. */
const tone = (of, c, v) => (of === "customer" && /change_pct$/.test(c.property) && typeof v === "number" && v ? (v < 0 ? " is-down" : " is-up") : "");
/** The screen for one run of a tool. lead: what the page puts first under its name. href(params) is the address a filter choice or a row goes to (kept by the page). */
export function toolScreen(r, { href = () => "#", filter = {}, acts = null, fills = null, open = (key) => href({ ...filter, selected: key }), turn = null, all = null, lead = "", selected = null, strip = "", note = "", work = null } = {}) {
  const thing = r.thing, title = (p) => (wordFor(r.of, p) ?? calledBy(r.worked, p, titled(p)));
  const parts = Object.fromEntries(["figures", "pie", "bar", "pivot", "table", "details", "schedule", "board", "calendar", "check", "form", "connection"].map((k) => [k, r.blocks.filter((b) => b.block === k)]));
  const top = [];
  for (const f of parts.figures) top.push(`<div class="ws-figures">${f.figures.map((x) => `<div class="ws-figure"><p class="ws-label">${esc(x.label)}</p><p class="ws-figure-v">${esc(figure(x.value, x.unit))}</p></div>`).join("")}</div>`);
  const charts = [...parts.pie.map(pieSvg), ...parts.bar.map(barSvg)];
  if (charts.length) top.push(card("Charts", `<div class="ws-charts">${charts.join("")}</div>`));
  for (const p of parts.pivot) top.push(pivotTable(p, { rail: r.rail, filter, href }));
  const cards = parts.board.length || parts.calendar.length, who = work && cards ? (key) => work.card(r.of, key, href({ ...filter, selected: key })) : null;
  for (const b of parts.board) top.push(boardCard(b, { kind: r.of, thing, open, all, who }));
  for (const b of parts.calendar) top.push(calendarCard(b, { kind: r.of, thing, open, turn, all, who }));
  let bar = false;   // the bar that changes who has the ticked rows is on this screen
  const tables = parts.table.map((t) => {
    const typed = t.columns.filter((c) => c.fill).map((c) => c.property), fill = typed.length && fills ? fills(r.of, typed) : null;
    // the boxes come right after the name, so a phone shows them without scrolling sideways; the rest follows in its order
    const at = t.columns.map((c, i) => i), box = (i) => Boolean(fill && t.columns[i].fill);
    const order = [0, ...at.slice(1).filter(box), ...at.slice(1).filter((i) => !box(i))];
    // who has each row: right after the name, where a phone shows it; after the boxes in a table that has some, whose ticks are its own
    const last = order.length - 1, ticks = Boolean(work && !fill && t.rows.length), workAt = work ? (fill ? last : 0) : -1;
    const head = `<tr>${fill ? fill.tickAll : ticks ? work.tickAll : ""}${order.map((i) => t.columns[i]).map((c) => `<th scope="col"${c.type === "number" && !(fill && c.fill) ? ' class="ws-num"' : ""}>${esc(title(c.property))}</th>`).map((h, i) => (i === workAt ? h + work.head : h)).join("")}</tr>`;
    if (ticks) bar = true;
    const chosen = parts.details[0]?.key ?? work?.on;
    // on a phone a read only row is stacked, each value under its column's name (data-l) and long words given more room;
    // the roles keep it a table to a screen reader once it is no longer laid out as one
    const said = t.columns.map((c, i) => ` role="cell" data-l="${esc(title(c.property))}"${i && c.type !== "number" && c.type !== "date" && t.rows.some((x) => String(x.values[i] ?? "").length > 14) ? ' class="ws-wide"' : ""}`);
    const rows = t.rows.map((x) => `<tr${fill ? "" : ' role="row"'}${x.key === chosen ? ' aria-selected="true"' : ""}>${fill ? fill.tick(x) : ticks ? work.tick(r.of, x.key) : ""}${order.map((i) => {
      const c = t.columns[i], v = x.values[i];
      if (fill && c.fill) return fill.box(x, c.property);
      const cell = shown(v, c);
      return i === 0 ? `<th scope="row"${fill ? "" : ' role="rowheader"'}><a href="${esc(href({ ...filter, selected: x.key }))}">${cell}</a></th>` : `<td${fill ? "" : said[i]}${c.type === "number" ? ` class="ws-num${tone(r.of, c, v)}"` : ""}>${cell}</td>`;
    }).map((h, i) => (i === workAt ? h + work.cell(r.of, x.key, href({ ...filter, selected: x.key })) : h)).join("")}</tr>`).join("");
    const body = fill && !rows ? '<p class="ws-empty">Nothing here to fill in now.</p>' : `<div class="ws-scroll"><table class="ws-table ${fill ? "bs-table" : 'ws-rows" role="table'}"><thead>${head}</thead><tbody${fill ? "" : ' role="rowgroup"'}>${rows}</tbody></table></div>`;
    const drawn = card(`All ${thing.plural.toLowerCase()}`, body, { cls: "ws-tool-table", count: t.total > t.rows.length ? `${t.rows.length} of ${t.total.toLocaleString("en-US")}` : t.total.toLocaleString("en-US") });
    return fill ? fill.around(drawn) : ticks ? `<div class="wo">${work.around(drawn)}</div>` : drawn;
  });
  const details = parts.details.map((d) => `<section class="ws-card ws-details${selected ? " is-chosen" : ""}">${selected ? `<a class="ws-back" href="${esc(href(filter))}">Back to the list</a>` : ""}<header class="ws-card-h">${kindTile(r.of, "s")}<h2 class="ws-details-t">${esc(d.title ?? `Choose a ${thing.name.toLowerCase()}`)}</h2></header>`
    + (acts ? acts(d) : d.actions.length ? `<div class="ws-actions">${d.actions.map((a) => `<button type="button" class="ws-btn" data-action="${esc(a.action)}" data-key="${esc(d.key ?? "")}"${a.refused ? ` disabled title="${esc(a.refused)}"` : ""}>${esc(a.action.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()))}</button>`).join("")}</div>` : "")
    + (work && d.key != null ? work.panel(d.of, d.key) : "")
    + `<dl class="ws-props">${d.properties.filter((p) => p.value !== d.title).map((p) => `<dt>${esc(title(p.property))}</dt><dd>${shown(p.value, p)}</dd>`).join("")}</dl></section>`);
  const lower = tables.length || details.length ? `<div class="ws-lower">${tables.length > 1 ? `<div class="ws-tables">${tables.join("")}</div>` : tables.join("")}${details.join("")}</div>` : "";
  const extra = [
    ...parts.schedule.map((s) => card(`By ${propSaid(s.date)}`, s.days.length ? `<ol class="ws-days">${s.days.map((d) => `<li><p class="ws-label">${esc(dayShort(d.day))}</p><ul>${d.things.map((x) => `<li><a href="${esc(href({ ...filter, selected: x.key }))}">${esc(x.title)}</a></li>`).join("")}</ul></li>`).join("")}</ol>` : `<p class="ws-empty">Nothing from ${esc(dayShort(s.from))} to ${esc(dayShort(s.to))}.</p>`)),
    ...parts.form.map((f) => card(f.action.replace(/_/g, " "), `<form class="ws-form" data-action="${esc(f.action)}">${f.inputs.map((i) => `<label><span class="ws-label">${esc(title(i.input))}${i.required ? "" : " (optional)"}</span>${i.choices ? `<select name="${esc(i.input)}">${i.choices.map((c) => `<option>${esc(c)}</option>`).join("")}</select>` : `<input name="${esc(i.input)}" type="${i.type === "date" ? "date" : i.type === "number" ? "number" : "text"}"${i.type === "number" ? ' step="any" min="0"' : ""}${i.required ? " required" : ""}>`}</label>`).join("")}<button type="submit" class="ws-btn ws-btn-1">Save</button></form>`)),
    ...parts.connection.map((c) => card("Where this comes from", `<p class="ws-empty">${esc(c.state === "live" || c.state === "entered" ? `${c.count.toLocaleString("en-US")} ${thing.plural.toLowerCase()}, from ${c.from === "entered" ? "what you enter in Hubris" : `your ${c.from}`}.` : `Waiting for ${c.needs}.`)}</p>`)),
  ];
  // a filter on something nobody has a value for has nothing to choose
  const rails = r.rail.filter((f) => (f.choices ? f.choices.length : f.min != null));
  // on a phone they fold behind one line that says what is on; the desktop's rail stays open and leaves the line out
  const on = rails.filter((f) => f.chosen != null).map((f) => `${title(f.property)} is ${f.chosen}`);
  const fold = `<label class="ws-rail-f"><input type="checkbox"><span>${esc(on.length ? `Showing: ${on.join(", ")}` : `Filter: ${rails.map((f) => title(f.property)).join(", ")}`)}</span></label>`;
  const rail = rails.length ? `<aside class="ws-rail" aria-label="Filters">${fold}${rails.map((f) => `<div class="ws-filter"><p class="ws-label">${esc(title(f.property))}</p>${f.choices
    ? `<ul>${f.choices.slice(0, 12).map((c) => { const on = f.chosen != null && String(f.chosen).toLowerCase() === String(c.value).toLowerCase(); const next = { ...filter }; if (on) delete next[f.property]; else next[f.property] = c.value; delete next.selected; return `<li><a href="${esc(href(next))}"${on ? ' aria-current="true"' : ""}>${esc(c.value)}<span class="ws-num">${c.n.toLocaleString("en-US")}</span></a></li>`; }).join("")}</ul>`
    : `<p class="ws-range">${shown(f.min, f)} to ${shown(f.max, f)}</p>`}</div>`).join("")}</aside>` : "";
  const count = `${r.count.toLocaleString("en-US")} of ${r.of_total.toLocaleString("en-US")} ${thing.plural.toLowerCase()}`;
  return `<div class="ws-tool${rail ? "" : " is-whole"}">${toolBar({ tile: listTile(r.name), name: r.name, count, words: r.words, acts: strip, note, ai: r.ai })}<div class="ws-tool-main">${r.worked ? `<p class="ow-note" data-worked>${esc(workedSaid(r.worked))}</p>` : ""}${lead}${work?.top(bar) ?? ""}${top.join("")}${lower}${extra.join("")}${work?.after ?? ""}</div>${rail}</div>`;
}
export { barSvg, figure, pieSvg, pivotTable };
