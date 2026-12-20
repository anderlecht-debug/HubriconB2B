/**
 * A built tool drawn as one working screen (lib/tool.js runTool's result), laid out as the Workshop screens of the
 * field guide Hagen chose (docs/build/ONTOLOGY.md, "The four parts"): figures and charts across the top, the table
 * under them with the chosen thing's details panel beside it, the filter rail down the right. In the workspace look
 * (BRAND.md v10): white panels on a hairline, small-capital labels, tabular figures, the workspace's own colours.
 *
 *   toolScreen(result, { href })   the screen's HTML; href(params) makes the link a filter or a row choice goes to
 *   SERIES                          the chart colours, in fixed order (the workspace's blue, rose, lime, orange,
 *                                   violet, teal; checked with the dataviz validator: adjacent pairs pass for colour
 *                                   blindness, and lime's low contrast is relieved by the legend and the table)
 *
 * Every chart carries its numbers in a legend or on hover, and the table beside it is the same set, so nothing is told
 * by colour alone. Pure: strings in, a string out.
 */
import { THINGS } from "./ontology.js";
import { propSaid } from "./tool.js";

export const SERIES = ["var(--ws-blue)", "var(--ws-rose)", "var(--ws-lime)", "var(--ws-orange)", "var(--ws-violet)", "var(--ws-teal)", "var(--ws-cerulean)", "var(--ws-ink-4)"];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayShort = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso ?? "") ? `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}` : iso);
const monthShort = (ym) => `${MONTH[+ym.slice(5, 7) - 1]} ${ym.slice(2, 4)}`;
const title = (p) => { const s = propSaid(p); return s.charAt(0).toUpperCase() + s.slice(1); };

/** A value as the owner reads it, by its unit and type. */
export function shown(v, { unit = null, type = null } = {}) {
  if (v == null || v === "") return '<span class="ws-none">No value</span>';
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (type === "date") return esc(dayShort(v));
  if (typeof v === "number") {
    if (unit === "$") return esc(`$${v.toLocaleString("en-US", { minimumFractionDigits: Math.abs(v) < 100 && v % 1 ? 2 : 0, maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })}`);
    if (unit === "%") return esc(`${v}%`);
    if (unit === "days") return esc(`${v.toLocaleString("en-US")} ${v === 1 ? "day" : "days"}`);
    return esc(v.toLocaleString("en-US"));
  }
  return esc(v);
}
const figure = (v, unit) => (v == null ? "No value" : unit === "$" ? `$${Math.round(v).toLocaleString("en-US")}` : unit === "%" ? `${v}%` : unit === "days" ? `${Math.round(v).toLocaleString("en-US")} days` : v.toLocaleString("en-US", { maximumFractionDigits: 1 }));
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
  return `<div class="ws-pie"><svg viewBox="0 0 160 160" role="img" aria-label="${esc(title(b.by))}: ${esc(b.slices.map((s) => `${s.value} ${s.pct}%`).join(", "))}">${arcs}</svg><ul class="ws-legend">${legend}</ul></div>`;
}

function barSvg(b) {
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
      const name = b.segments.length ? b.segments[j] : title(b.x);
      return `<rect x="${(cx - w / 2).toFixed(1)}" y="${y1.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(0, y0 - y1 - (j < x.values.length - 1 ? 1 : 0)).toFixed(1)}" style="fill:${SERIES[b.segments.length ? j : 0]}"><title>${esc(atSaid(x.at, b))}, ${esc(name)}: ${esc(figure(v, b.unit))}</title></rect>`;
    }).join("");
    const tick = i % every ? "" : `<text x="${cx.toFixed(1)}" y="${H - B + 14}" class="ws-axis" text-anchor="end" transform="rotate(-45 ${cx.toFixed(1)} ${H - B + 14})">${esc(atSaid(x.at, b, true))}</text>`;
    return segs + tick;
  }).join("");
  const legend = b.segments.length > 1 ? `<ul class="ws-legend ws-legend-row">${b.segments.map((s, i) => `<li><i style="background:${SERIES[i]}"></i>${esc(s)}</li>`).join("")}</ul>` : "";
  return `<div class="ws-bar">${legend}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title(b.x))}">${grid}${bars}<text x="${(L + W - R) / 2}" y="${H - 2}" class="ws-axis ws-axis-t" text-anchor="middle">${esc(title(b.x))}${b.bucket ? ` (by ${b.bucket})` : ""}</text></svg></div>`;
}
const niceStep = (raw) => { const p = 10 ** Math.floor(Math.log10(raw || 1)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
const axisNum = (v, unit) => { const k = v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : `${v}`; return unit === "$" ? `$${k}` : k; };
const atSaid = (at, b, short = false) => (b.bucket === "month" ? monthShort(at) : b.bucket === "week" ? (short ? `${MONTH[+at.slice(5, 7) - 1]} ${+at.slice(8, 10)}` : `Week of ${dayShort(at)}`) : String(at));

// ── the screen ──
/** The screen for one run of a tool. href(params) is the address a filter choice or a row goes to (kept by the page). */
export function toolScreen(r, { href = () => "#", filter = {} } = {}) {
  const thing = THINGS[r.of];
  const parts = Object.fromEntries(["figures", "pie", "bar", "table", "details", "schedule", "check", "form", "connection"].map((k) => [k, r.blocks.filter((b) => b.block === k)]));
  const top = [];
  for (const f of parts.figures) top.push(`<div class="ws-figures">${f.figures.map((x) => `<div class="ws-figure"><p class="ws-label">${esc(x.label)}</p><p class="ws-figure-v">${esc(figure(x.value, x.unit))}</p></div>`).join("")}</div>`);
  const charts = [...parts.pie.map(pieSvg), ...parts.bar.map(barSvg)];
  if (charts.length) top.push(card("Charts", `<div class="ws-charts">${charts.join("")}</div>`));
  const tables = parts.table.map((t) => {
    const head = `<tr>${t.columns.map((c) => `<th scope="col"${c.type === "number" ? ' class="ws-num"' : ""}>${esc(title(c.property))}</th>`).join("")}</tr>`;
    const chosen = parts.details[0]?.key;
    const rows = t.rows.map((x) => `<tr${x.key === chosen ? ' aria-selected="true"' : ""}>${x.values.map((v, i) => {
      const c = t.columns[i], cell = shown(v, c);
      return i === 0 ? `<th scope="row"><a href="${esc(href({ ...filter, selected: x.key }))}">${cell}</a></th>` : `<td${c.type === "number" ? ' class="ws-num"' : ""}>${cell}</td>`;
    }).join("")}</tr>`).join("");
    return card(`All ${thing.plural.toLowerCase()}`, `<div class="ws-scroll"><table class="ws-table"><thead>${head}</thead><tbody>${rows}</tbody></table></div>`, { cls: "ws-tool-table", count: t.total > t.rows.length ? `${t.rows.length} of ${t.total.toLocaleString("en-US")}` : t.total.toLocaleString("en-US") });
  });
  const details = parts.details.map((d) => `<section class="ws-card ws-details"><header class="ws-card-h"><h2 class="ws-details-t">${esc(d.title ?? `Choose a ${thing.name.toLowerCase()}`)}</h2></header>`
    + (d.actions.length ? `<div class="ws-actions">${d.actions.map((a) => `<button type="button" class="ws-btn" data-action="${esc(a.action)}" data-key="${esc(d.key ?? "")}"${a.refused ? ` disabled title="${esc(a.refused)}"` : ""}>${esc(a.action.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()))}</button>`).join("")}</div>` : "")
    + `<dl class="ws-props">${d.properties.map((p) => `<dt>${esc(title(p.property))}</dt><dd>${shown(p.value, p)}</dd>`).join("")}</dl></section>`);
  const lower = tables.length || details.length ? `<div class="ws-lower">${tables.join("")}${details.join("")}</div>` : "";
  const extra = [
    ...parts.schedule.map((s) => card(`By ${propSaid(s.date)}`, s.days.length ? `<ol class="ws-days">${s.days.map((d) => `<li><p class="ws-label">${esc(dayShort(d.day))}</p><ul>${d.things.map((x) => `<li><a href="${esc(href({ ...filter, selected: x.key }))}">${esc(x.title)}</a></li>`).join("")}</ul></li>`).join("")}</ol>` : `<p class="ws-empty">Nothing from ${esc(dayShort(s.from))} to ${esc(dayShort(s.to))}.</p>`)),
    ...parts.form.map((f) => card(f.action.replace(/_/g, " "), `<form class="ws-form" data-action="${esc(f.action)}">${f.inputs.map((i) => `<label><span class="ws-label">${esc(title(i.input))}${i.required ? "" : " (optional)"}</span>${i.choices ? `<select name="${esc(i.input)}">${i.choices.map((c) => `<option>${esc(c)}</option>`).join("")}</select>` : `<input name="${esc(i.input)}" type="${i.type === "date" ? "date" : i.type === "number" ? "number" : "text"}"${i.type === "number" ? ' step="any" min="0"' : ""}${i.required ? " required" : ""}>`}</label>`).join("")}<button type="submit" class="ws-btn ws-btn-1">Save</button></form>`)),
    ...parts.connection.map((c) => card("Where this comes from", `<p class="ws-empty">${esc(c.state === "live" || c.state === "entered" ? `${c.count.toLocaleString("en-US")} ${thing.plural.toLowerCase()}, from ${c.from === "entered" ? "what you enter in Hubris" : `your ${c.from}`}.` : `Waiting for ${c.needs}.`)}</p>`)),
  ];
  const rail = r.rail.length ? `<aside class="ws-rail" aria-label="Filters">${r.rail.map((f) => `<div class="ws-filter"><p class="ws-label">${esc(title(f.property))}</p>${f.choices
    ? `<ul>${f.choices.slice(0, 12).map((c) => { const on = f.chosen != null && String(f.chosen).toLowerCase() === String(c.value).toLowerCase(); const next = { ...filter }; if (on) delete next[f.property]; else next[f.property] = c.value; delete next.selected; return `<li><a href="${esc(href(next))}"${on ? ' aria-current="true"' : ""}>${esc(c.value)}<span class="ws-num">${c.n.toLocaleString("en-US")}</span></a></li>`; }).join("")}</ul>`
    : `<p class="ws-range">${shown(f.min, f)} to ${shown(f.max, f)}</p>`}</div>`).join("")}</aside>` : "";
  return `<div class="ws-tool"><div class="ws-tool-main"><header class="ws-tool-h"><h1 class="ws-tool-t">${esc(r.name)}</h1>${r.words ? `<p class="ws-tool-w">From your words: “${esc(r.words)}”</p>` : ""}<p class="ws-label ws-count">${r.count.toLocaleString("en-US")} of ${r.of_total.toLocaleString("en-US")} ${esc(thing.plural.toLowerCase())}</p></header>${top.join("")}${lower}${extra.join("")}</div>${rail}</div>`;
}
