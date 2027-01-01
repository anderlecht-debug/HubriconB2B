/**
 * How each customer, item and supplier is trending, and a likely range for its next 4 weeks (docs/build/ONTOLOGY.md,
 * "Trends and what's next"), read from the owner's own lines and drawn on the thing's page.
 *
 *   trendOf(ont, kind, key)     the reading: { ok, unit, weeks, way, recent, before, next, held... } or { say }
 *   trendSaid(r)                the reading in plain sentences
 *   trendCard(ont, kind, key)   the card on the thing's page: 4-week bars, the range, the numbers behind them
 *
 * What is counted: dollars invoiced to a customer, dollars billed by a supplier less credits, and units of an item (its
 * dollars where any of its lines has no quantity), in 4-week stretches counted back from the last day of that file. Only
 * whole stretches since the thing's first line count, and none from before a stretch in which a busy file holds no line
 * at all, because a missing month in an export is not a drop. The page says so when it happens.
 *
 * A trend is named only when the last 12 weeks differ from the weeks before by a tenth or more and by twice what the
 * thing's own ups and downs would give by chance. The next 4 weeks are a range, never one number: the same forecast is
 * made for past stretches of every thing of its kind, and the range is how far those landed from what then happened,
 * from the ones that were up, down or level like this one and swing about as much. Once a trend is named, only the 12 weeks since count toward the
 * forecast: the old level is over. How often a range made that way held is counted on stretches left out of making it, and
 * said beside it. Both rules are measured by scripts/trial/trend_bench.mjs.
 *
 * Pure: no clock, no storage, no network.
 */
import { THINGS } from "./ontology.js";

/** The kinds of thing a trend is read for, and the lines it is read from. */
export const TREND_ON = {
  customer: { from: "order_line", of: "Invoiced", file: "invoice", key: (ont, l) => ont.same("customer", l.account) },
  item: { from: "order_line", of: "Sold", file: "invoice", key: (ont, l) => ont.linked(l, "line_item")[0]?._key },
  supplier: { from: "supplier_bill", of: "Billed to you", file: "supplier bill", key: (ont, l) => ont.same("supplier", l.supplier) },
};
/** Stretches of 28 days: the last 3 against up to 10 before them; 10 past forecasts a thing to learn a range from. */
export const T = { days: 28, recent: 3, window: 13, least: 3, move: 0.1, times: 2, fade: 0.7, past: 10, tail: 0.1, near: 40, nearMax: 400, pool: 20, checks: 500, holds: 0.7, busy: 6 };

const DAY = 86400000;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const isoOf = (d) => new Date(d * DAY).toISOString().slice(0, 10);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const spread = (xs) => { const m = mean(xs); return xs.length > 1 ? Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)) : 0; };

/** Each thing's stretches, newest first, for one kind; worked out once for a map. */
const kept = new WeakMap();
function stretches(ont, kind) {
  const known = kept.get(ont) ?? kept.set(ont, new Map()).get(ont);
  if (known.has(kind)) return known.get(kind);
  const on = TREND_ON[kind], by = new Map();
  let end = -Infinity;
  for (const l of [...ont.things(on.from), ...ont.back(on.from)]) {
    // an invoice dated ahead of the files' last day (lib/last_day.js) has not happened yet, so it moves no stretch
    const d = on.file === "invoice" && l.date > ont.asOf ? NaN : dayNo(l.date), key = Number.isFinite(d) ? on.key(ont, l) : null;
    if (key == null) continue;
    const x = by.get(key) ?? by.set(key, { key, first: d, lines: [], units: kind === "item" }).get(key);
    const usd = l.amount_usd ?? 0;
    if (!l.qty) x.units = false;
    x.lines.push([d, usd, usd < 0 ? -Math.abs(l.qty ?? 0) : l.qty ?? 0]);
    if (d < x.first) x.first = d;
    if (d > end) end = d;
  }
  // a stretch with no line at all in a file that otherwise has several a stretch: the file has a hole there, and nothing
  // from before it is read. In a file with only a few lines a stretch, an empty one is simply quiet
  const max = T.window + T.past, lines = Array(max).fill(0);
  let first = end, whole = max, gap = null;
  for (const x of by.values()) { if (x.first < first) first = x.first; for (const [d] of x.lines) { const k = Math.floor((end - d) / T.days); if (k < max) lines[k] += 1; } }
  const span = Math.min(max, Math.floor((end - first) / T.days) + 1), some = lines.slice(0, span).filter(Boolean).sort((p, q) => p - q);
  const empty = lines.slice(0, span).indexOf(0);
  if (empty > 0 && some[some.length >> 1] >= T.busy) { whole = empty; gap = { from: isoOf(end - T.days * (empty + 1) + 1), to: isoOf(end - T.days * empty) }; }
  for (const x of by.values()) {
    const all = Math.max(0, Math.floor((end - x.first + 1) / T.days));
    x.b = Array(Math.min(whole, all)).fill(0); x.n = x.b.map(() => 0); x.cut = all > whole;
    for (const [d, usd, qty] of x.lines) { const k = Math.floor((end - d) / T.days); if (k < x.b.length) { x.b[k] += x.units ? qty : usd; x.n[k] += 1; } }
    delete x.lines;
  }
  const out = { by, end, gap };
  known.set(kind, out);
  return out;
}

/** The last 12 weeks against the weeks before: both averages, and whether the move is real. null: too new to compare. */
function moved(b) {
  const late = b.slice(0, T.recent), early = b.slice(T.recent, T.window);
  if (early.length < T.least) return null;
  const recent = mean(late), before = mean(early), noise = spread(early) * Math.sqrt(1 / late.length + 1 / early.length), by = Math.abs(recent - before);
  return { recent, before, late, early, real: by >= T.move * Math.abs(before) && by >= T.times * noise && by > 0 };
}
/**
 * What the next stretch would come to if things go on as they are, and how much the thing swings about its level (as a
 * share of it): the past stretches, each counting 0.7 of the one after it, or the last 12 weeks alone once they are a
 * new level. way: up, down or level.
 */
export function forecast(b) {
  const m = moved(b);
  if (m?.real && m.recent > 0) return { mid: m.recent, swing: spread([...m.late.map((v) => v - m.recent), ...m.early.map((v) => v - m.before)]) / Math.max(m.recent, m.before), way: m.recent > m.before ? "up" : "down" };
  const seen = b.slice(0, T.window), all = mean(seen);
  let w = 1, s = 0, t = 0;
  for (const v of seen) { s += w * v; t += w; w *= T.fade; }
  return { mid: t ? s / t : 0, swing: all > 0 ? spread(seen) / all : 0, way: "level" };
}
/** Bought or sold often enough to read a next stretch from: in the last 12 weeks, and in at least 3 stretches. */
const regular = (b) => b.length >= T.least && b.slice(0, T.recent).some((v) => v > 0) && b.slice(0, T.window).filter((v) => v > 0).length >= T.least;

/**
 * The past forecasts of a kind that were up, down or level as this one is, each as what happened over what was forecast,
 * in order of how much the thing swings. A thing that just dropped is only like others that just dropped: some come
 * back, some stop, and a range read off steady ones would miss both.
 */
function pastOf(ont, kind, way) {
  const s = stretches(ont, kind);
  if (!s.past) {
    s.past = { up: [], down: [], level: [] };
    for (const x of s.by.values()) for (let k = 1; k <= T.past && x.b.length - k >= T.least; k++) {
      const b = x.b.slice(k), f = regular(b) ? forecast(b) : null;
      if (f?.mid > 0) s.past[f.way].push({ k, ratio: x.b[k - 1] / f.mid, swing: f.swing });
    }
    for (const list of Object.values(s.past)) list.sort((p, q) => p.swing - q.swing);
  }
  return s.past[way];
}

/** The two ends that hold all but a tenth of the nearest past forecasts on each side, rounded outward. null: too few. */
function ends(pool, at) {
  if (pool.length < T.pool) return null;
  const take = Math.min(pool.length, T.nearMax, Math.max(T.near, Math.floor(pool.length / 4)));
  let lo = 0, hi = pool.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (pool[m].swing < at) lo = m + 1; else hi = m; }
  let a = lo, z = lo;
  while (z - a < take) { if (z >= pool.length || (a > 0 && at - pool[a - 1].swing <= pool[z].swing - at)) a -= 1; else z += 1; }
  const r = Float64Array.from(pool.slice(a, z), (p) => p.ratio).sort(), n = r.length;
  return [r[Math.max(0, Math.floor((n + 1) * T.tail) - 1)], r[Math.min(n - 1, Math.ceil((n + 1) * (1 - T.tail)) - 1)]];
}

/** How often a range made this way held, on stretches left out of making it: { held, of }, on up to 500 of them. */
function heldOf(ont, kind, way) {
  const s = stretches(ont, kind);
  s.held ??= {};
  if (s.held[way]) return s.held[way];
  const past = pastOf(ont, kind, way), every = Math.max(1, Math.ceil(past.length / T.checks)), pools = new Map();
  let held = 0, of = 0;
  for (let i = 0; i < past.length; i += every) {
    const p = past[i];
    if (!pools.has(p.k)) pools.set(p.k, past.filter((q) => q.k !== p.k));
    const e = ends(pools.get(p.k), p.swing);
    if (!e) continue;
    of += 1;
    if (p.ratio >= Math.max(0, e[0]) && p.ratio <= e[1]) held += 1;
  }
  return (s.held[way] = { held, of });
}

export function trendOf(ont, kind, key) {
  if (!TREND_ON[kind]) return { say: "A trend is read for a customer, an item or a supplier." };
  const thing = ont.get(kind, key);
  if (!thing) return { say: `That ${THINGS[kind].name.toLowerCase()} isn't in your files.` };
  const { by, end, gap: gapOf } = stretches(ont, kind), x = by.get(thing._key);
  if (!x) return { none: true, say: `No ${TREND_ON[kind].file} line for it in your files yet.` };
  const { b } = x;
  const last = lastOf(ont), gap = x.cut ? gapOf : null;
  if (b.length < T.least) return { say: x.cut ? `${gapSaid(kind, gap)} There are not yet 12 full weeks since, so there is no trend to read.` : "Too new to read a trend from: it takes 12 full weeks from its first line in your files." };
  const seen = b.slice(0, T.window), n = x.n.slice(0, T.window);
  const weeks = seen.map((v, k) => ({ from: isoOf(end - T.days * (k + 1) + 1), to: isoOf(end - T.days * k), value: v })).reverse();
  const out = { ok: true, kind, key: thing._key, title: thing._title, unit: x.units ? "units" : "$", weeks, through: isoOf(end), way: null, next: null, gap: b.length < T.window ? gap : null,
    stale: last - end >= T.days ? isoOf(last) : null, quiet: !n.slice(0, T.recent).some(Boolean) };
  const m = moved(b);
  if (m) {
    out.recent = m.recent; out.before = m.before; out.before_weeks = m.early.length * 4;
    out.none_before = !n.slice(T.recent).some(Boolean);
    out.change = m.before > 0 ? (m.recent - m.before) / m.before : null;
    if (m.before > 0) out.way = out.quiet && m.early.filter((v) => v > 0).length * 2 >= m.early.length ? "stopped" : !m.real ? "steady" : m.recent > m.before ? "up" : "down";
  }
  if (!regular(b)) { out.rare = { on: seen.filter((v) => v > 0).length, of: seen.length }; return out; }
  if (out.stale) return out;
  const f = forecast(b), e = ends(pastOf(ont, kind, f.way), f.swing), held = e ? heldOf(ont, kind, f.way) : null;
  if (f.mid > 0 && e?.[1] > 0 && held.of >= T.pool && held.held >= T.holds * held.of) {
    out.next = { from: isoOf(end + 1), to: isoOf(end + T.days), lo: Math.max(0, f.mid * e[0]), hi: f.mid * e[1] };
    out.held = { ...held, way: f.way };
  }
  return out;
}
/** The last day any of the files these trends read from reaches. */
const lastOf = (ont) => Math.max(...Object.keys(TREND_ON).map((k) => stretches(ont, k).end));

// ── drawn ──
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const dayYear = (iso) => `${day(iso)}, ${iso.slice(0, 4)}`;
const num = (x) => (Math.round(x) || 0).toLocaleString("en-US");
/** A range's ends said to two figures, always outward, so the words are never tighter than the range. */
const outward = (v, up) => { if (v < 1) return up && v > 0 ? 1 : 0; const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return (up ? Math.ceil(v / p - 1e-9) : Math.floor(v / p + 1e-9)) * p; };
const amount = (v, unit) => (unit === "$" ? `${v <= -0.5 ? "-" : ""}$${num(Math.abs(v))}` : `${num(v)} ${Math.round(v) === 1 ? "unit" : "units"}`);
const short = (v, unit) => { const n = v >= 1e6 ? `${+(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `${+(v / 1e3).toFixed(1)}K` : v.toLocaleString("en-US"); return unit === "$" ? `$${n}` : n; };
const DOES = {
  customer: { up: "Buying more", down: "Buying less", steady: "No clear trend", stopped: "Nothing invoiced in the last 12 weeks" },
  item: { up: "Selling more", down: "Selling less", steady: "No clear trend", stopped: "None sold in the last 12 weeks" },
  supplier: { up: "Billing you more", down: "Billing you less", steady: "No clear trend", stopped: "No bill in the last 12 weeks" },
};

const gapSaid = (kind, g) => `Your files hold no ${TREND_ON[kind].file}s from ${dayYear(g.from)} to ${dayYear(g.to)}, so only what came after is read.`;
/** An average, with enough decimals that two that differ never read the same: 1.3 units, not 1. */
function average(v, unit) {
  const x = Math.abs(v), money = unit === "$", d = x === 0 || x >= 100 || Number.isInteger(v) ? 0 : money ? (x < 10 ? 2 : 0) : x >= 1 ? 1 : 2;
  const s = x.toLocaleString("en-US", { minimumFractionDigits: money ? d : 0, maximumFractionDigits: d }), sign = v < 0 && /[1-9]/.test(s) ? "-" : "";
  return money ? `${sign}$${s}` : `${sign}${s} ${s === "1" ? "unit" : "units"}`;
}
/** How far it moved, in words the averages beside it bear out: never rounded up to a tenth it did not reach. */
function moveSaid(c) {
  if (c >= 2) return c + 1 > 100 ? ": over 100 times as much" : `: ${Math.round((c + 1) * 10) / 10} times as much`;
  if (c <= -1) return "";
  const x = Math.abs(c) * 100, pct = x < T.move * 100 ? Math.floor(x) : Math.min(c < 0 ? 99 : 200, Math.round(x));
  return pct ? `: ${c > 0 ? "up" : "down"} ${pct}%` : "";
}

export function trendHead(r) {
  const what = r.way ? DOES[r.kind][r.way] : r.quiet && r.none_before ? `Nothing in the last ${r.weeks.length * 4} weeks` : r.before != null ? "Nothing earlier to set it against" : r.gap ? "Too little to call a trend yet" : "Too new to call a trend";
  return r.stale ? `${what}, as of ${dayYear(r.through)}` : what;
}

export function trendSaid(r) {
  const out = [], a = (v) => average(v, r.unit), file = TREND_ON[r.kind].file;
  if (r.stale) out.push(`Your ${file}s stop at ${dayYear(r.through)}, so this is read as of that day. Send newer ones to bring it up to date and see the next 4 weeks.`);
  if (r.gap) out.push(gapSaid(r.kind, r.gap));
  if (r.quiet && r.none_before) return [...out, "Its last line in your files is older than that, so there is no trend and no range for the next 4."];
  if (r.way === "stopped") out.push(`It came to ${a(r.before)} every 4 weeks over the ${r.before_weeks} weeks before that.`);
  else if (r.way) {
    const moved = moveSaid(r.change);
    out.push(`${a(r.recent)} every 4 weeks over the last 12 weeks, against ${a(r.before)} over the ${r.before_weeks} weeks before${moved}.${r.recent < 0 ? " Credits came to more than what was charged." : ""}`);
    out.push(r.way !== "steady" ? "That is more than its usual ups and downs." : !moved && r.change > -1 ? "That is about the same." : Math.abs(r.change) < T.move ? "That is less than a tenth, so it is not called a trend." : "That is within its usual ups and downs, so it is not called a trend.");
  } else if (r.before == null) out.push(r.gap ? "A trend takes 24 full weeks: the last 12 set against at least 12 before." : "A trend takes 24 full weeks from its first line: the last 12 set against at least 12 before.");
  else out.push(`${a(r.recent)} every 4 weeks over the last 12 weeks. ${r.none_before ? `There is nothing in the ${r.before_weeks} weeks before.` : `After credits, the ${r.before_weeks} weeks before came to nothing or less.`}`);
  if (r.next) out.push(`The next 4 weeks, ${day(r.next.from)} to ${day(r.next.to)}, are likely to come to between ${r.unit === "$" ? "$" : ""}${num(outward(r.next.lo))} and ${amount(outward(r.next.hi, true), r.unit)}.`);
  else if (r.stale || r.way === "stopped") return out;
  else if (r.quiet) out.push("There is nothing in the last 12 weeks, so there is no range for the next 4.");
  else if (r.rare && r.recent <= 0) out.push("With nothing left after credits in the last 12 weeks, there is no range for the next 4.");
  else if (r.rare && r.rare.of >= T.recent + T.least) out.push(`It comes up in only ${r.rare.on} of the last ${r.rare.of} stretches of 4 weeks, which is too seldom to give a range for the next one.`);
  else if (r.way === "up" || r.way === "down") out.push(`Too few ${THINGS[r.kind].plural.toLowerCase()} in your files have gone ${r.way} like this to give a range for the next 4 weeks that holds.`);
  else out.push("There is too little in your files yet to give a range for the next 4 weeks that holds.");
  return out;
}

function notes(r) {
  const many = THINGS[r.kind].plural.toLowerCase(), out = [];
  if (r.next) out.push(`The range comes from how far the same reading landed from what happened next, on the ${many} in your files that ${r.held.way === "level" ? "" : `had gone ${r.held.way} the same way and `}swing about as much. Tested on past 4-week stretches left out of making it, a range made this way held ${num(r.held.held)} times out of ${num(r.held.of)}.`);
  out.push(`Read from your ${TREND_ON[r.kind].file}s through ${dayYear(r.through)}, their last day.${r.next ? " A busy season, a price change to come or an order you already know about is not in it." : ""}`);
  return out;
}

/** A round step for the axis: 1, 2 or 5 of a power of ten. */
const step = (x) => { const p = 10 ** Math.floor(Math.log10(Math.max(x, 1))); return [1, 2, 5, 10].find((m) => m * p >= x) * p; };

function plot(r) {
  const top = Math.max(1, ...r.weeks.map((w) => w.value), r.next?.hi ?? 0), by = step(top / 3), max = Math.ceil(top / by - 1e-9) * by;
  const pc = (v) => `${((Math.max(0, v) / max) * 100).toFixed(1)}%`;
  const grid = Array.from({ length: Math.round(max / by) + 1 }, (_, i) => i * by).map((v) => `<span class="ob-tr-g" style="bottom:${pc(v)}"><b>${esc(short(v, r.unit))}</b></span>`).join("");
  const late = r.weeks.length - T.recent;
  const bars = r.weeks.map((w, i) => `<li title="${esc(`${dayYear(w.from)} to ${dayYear(w.to)}: ${amount(w.value, r.unit)}`)}"><i${r.way && i < late ? ' class="is-before"' : ""} style="height:${pc(w.value)}"></i></li>`).join("");
  const next = r.next ? `<li class="is-next" title="${esc(`${dayYear(r.next.from)} to ${dayYear(r.next.to)}: likely ${amount(outward(r.next.lo), r.unit)} to ${amount(outward(r.next.hi, true), r.unit)}`)}"><i style="bottom:${pc(r.next.lo)};height:${pc(r.next.hi - r.next.lo)}"></i></li>` : "";
  const key = [r.way ? ["is-before", `The ${r.before_weeks} weeks before`] : null, ["", r.way ? "Last 12 weeks" : "Each 4 weeks"], r.next ? ["is-next", "Next 4 weeks, likely range"] : null].filter(Boolean);
  return `<ul class="ws-legend ws-legend-row ob-tr-k">${key.map(([c, s]) => `<li><i class="${c}"></i>${esc(s)}</li>`).join("")}</ul>`
    + `<div class="ob-tr-p" aria-hidden="true">${grid}<ol>${bars}${next}</ol></div><p class="ob-tr-x" aria-hidden="true"><span>${esc(dayYear(r.weeks[0].from))}</span><span>${esc(dayYear(r.next ? r.next.to : r.through))}</span></p>`;
}

export function trendCard(ont, kind, key) {
  if (!TREND_ON[kind] || !ont.get(kind, key)) return "";
  const r = trendOf(ont, kind, key), on = TREND_ON[kind];
  const head = (what) => `<section class="ws-card ob-tr"><header class="ws-card-h"><h2 class="ws-label">Trend and next 4 weeks</h2>${what}</header><div class="ob-tr-b">`;
  if (r.none) return "";
  if (r.say) return `${head("")}<p class="ob-why">${esc(r.say)}</p></div></section>`;
  const rows = [...r.weeks].reverse().map((w) => `<tr><th scope="row">${esc(dayYear(w.from))} to ${esc(dayYear(w.to))}</th><td class="ws-num">${esc(amount(w.value, r.unit))}</td></tr>`).join("");
  return `${head(`<p class="ws-label ws-count">${esc(on.of)}, by 4 weeks</p>`)}<div class="ob-tr-s"><p class="ws-details-t">${esc(trendHead(r))}</p><ul class="ob-try-l">${trendSaid(r).map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div>`
    + `<div>${plot(r)}</div><details class="ob-tr-n"><summary>The numbers, and how the range is made</summary>${notes(r).map((s) => `<p class="ob-why">${esc(s)}</p>`).join("")}<table class="ws-table"><thead><tr><th scope="col">4 weeks</th><th scope="col" class="ws-num">${esc(on.of)}</th></tr></thead><tbody>${rows}</tbody></table></details></div></section>`;
}
