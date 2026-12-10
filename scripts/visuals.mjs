// The visual system's pieces, as generators: each takes its content as data and returns the
// piece's finished still frame as HTML (with inline SVG), so a build script bakes it into a page
// and a visitor without scripts, or one who asked for less motion, sees the finished thing.
// /assets/visuals.js plays them; /assets/hubricon.css draws them. Nothing here knows what the
// product says: rows, captions, tiles and labels all arrive as data (the offer is being decided
// in parallel), and lab/visuals.html shows every piece with honest sample content.
//
// Built 2026-11-29 on the founder's word, after hyros.com's home page ("Really harp on the level
// of visualization that he adds. I really want it to look just like that. On all levels of the
// site."). BRAND.md, "Amended by the founder, 2026-11-29", says it in words.
//
// Honesty, in code: a piece that draws figures refuses to draw them without the label that says
// what they are ("Modeled from public data", "Simulated" or "An invented example": each thing says
// what it is, never what it isn't; CLAUDE.md), so no number reaches a page unlabelled.

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const r1 = (v) => Math.round(v * 10) / 10;
const ARROW = '<span class="arrow" aria-hidden="true">→</span>';
const pad2 = (n) => String(n).padStart(2, "0");
const hasDigit = (v) => /\d/.test(typeof v === "string" ? v : JSON.stringify(v ?? ""));

/** A piece that shows figures carries its label, or it is not drawn. */
export function needLabel(piece, label, content) {
  if (hasDigit(content) && !(label && String(label).trim())) {
    throw new Error(`${piece}: it shows figures, so it needs the label that says what they are ("Modeled from public data", "Simulated" or "An invented example")`);
  }
}
const labelBox = (label) => (label ? `<span class="label label-box">${esc(label)}</span>` : "");

/* ------------------------------------------------------------------ glyphs ---- */
/* One line-icon set, 24 × 24, drawn in currentColor at one weight, so a glyph sits in a tile, a
   card or a line of text the same way everywhere. Hyros draws a pixel mascot; we draw instruments. */
const G = {
  file: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>',
  receipt: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  box: '<path d="M4 7.5 12 3.5l8 4v9l-8 4-8-4z"/><path d="M4 7.5l8 4 8-4M12 11.5v9"/>',
  seal: '<circle cx="12" cy="10" r="6.5"/><path d="M9.3 10.2l1.9 1.9 3.6-3.8"/><path d="M8.6 15.6 7.5 21l4.5-2 4.5 2-1.1-5.4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cross: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  chart: '<path d="M4 4v16h16"/><path d="M7.5 15l3.5-4 3 2.5 5-6"/>',
  bars: '<path d="M4 20h16"/><path d="M7 20v-6M11 20V8M15 20v-9M19 20V5" />',
  scale: '<path d="M12 4v16M7 20h10M5 8h14"/><path d="M5 8l-2.5 5.5h5zM19 8l-2.5 5.5h5z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
  eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.8"/>',
  up: '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>',
  down: '<path d="M12 5v14M6.5 13.5 12 19l5.5-5.5"/>',
  store: '<path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4 9.5h16V20H4z"/><path d="M9.5 20v-5.5h5V20"/>',
  ad: '<path d="M4 10v4h3l7 4.5v-13L7 10z"/><path d="M17 9.3a3.5 3.5 0 0 1 0 5.4"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 10h18M6.5 15h4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  star: '<path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.8-5 2.8 1-5.6-4.1-3.9 5.6-.7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  layers: '<path d="M12 3.5 20.5 8 12 12.5 3.5 8z"/><path d="M3.5 12 12 16.5l8.5-4.5M3.5 16 12 20.5l8.5-4.5"/>',
  cart: '<path d="M3 4h2.5l2.2 10.5h10.6L20.5 7H6.6"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"/>',
  users: '<circle cx="9" cy="9" r="3.3"/><path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2"/><path d="M15.5 6a3.2 3.2 0 0 1 0 6.2M17.5 14.5c2 .7 3.2 2.4 3.5 5"/>',
  chat: '<path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17h-1A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5z"/><path d="M7.5 9.5h9M7.5 12.5h6"/>',
  terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15H17"/>',
  truck: '<path d="M3 6.5h11v9H3zM14 9.5h3.8l3.2 3.2v2.8H14z"/><circle cx="7" cy="17.5" r="1.7"/><circle cx="17.5" cy="17.5" r="1.7"/>',
  flag: '<path d="M5.5 21V4M5.5 4.5h11.5l-2.5 4 2.5 4H5.5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  arrow: '<path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/>',
};
const MARK = '<path d="M13 12h5a2 2 0 0 1 2 2v15.5h24V14a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v36a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V34.5H20V50a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2z" fill="currentColor" stroke="none"/><circle class="mark-dot" cx="36" cy="32" r="7.5" fill="#0b5fff" stroke="none"/>';
export const GLYPHS = [...Object.keys(G), "mark"];

/** One glyph, in currentColor. `mark` is the Hubricon mark. */
export function glyph(name, { cls = "" } = {}) {
  if (name === "mark") return `<svg class="glyph${cls ? " " + cls : ""}" viewBox="0 0 64 64" aria-hidden="true">${MARK}</svg>`;
  if (!G[name]) throw new Error(`no glyph called ${name}: ${GLYPHS.join(", ")}`);
  return `<svg class="glyph${cls ? " " + cls : ""}" viewBox="0 0 24 24" aria-hidden="true">${G[name]}</svg>`;
}
/** A glyph in a rounded tile: paper (default), ink, or line. Sizes s, m (default), l. */
export function gtile(name, { tone = "paper", size = "m" } = {}) {
  return `<span class="gtile gtile-${tone} gtile-${size}" aria-hidden="true">${glyph(name)}</span>`;
}
/** A small mono flag: NEW, LIVE, LANDED, MISSED. `kind` sets its mark: new, live (dot), hit (filled square), miss (outlined square), quiet. */
export function flag(text, { kind = "new" } = {}) {
  return `<span class="flag flag-${kind}">${kind === "live" || kind === "hit" || kind === "miss" ? "<i aria-hidden=\"true\"></i>" : ""}${esc(text)}</span>`;
}

/* --------------------------------------------------------------- lettering ---- */
/** A mono label between two hairlines with end ticks: "├── HUBRICON.COM/CASE-STUDY · 2009–2011 ──┤". */
export function eyebrowRule(text) {
  return `<p class="eyebrow-rule"><span>${esc(text)}</span></p>`;
}
/** A phrase set in a filled box that wipes in once. Ink for any word; the blue only for a money word. */
export function chip(text, { money = false } = {}) {
  return `<span class="${money ? "chip-money" : "chip-ink"} wipe" data-v-play>${esc(text)}</span>`;
}
/** Name chips under a hero: the files, the tools, the sources. `more` adds a quieter last chip. */
export function chips(items, { more = "" } = {}) {
  return `<div class="chips">${items.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}${more ? `<span class="chip chip-more">${esc(more)}</span>` : ""}</div>`;
}
/** A headline word that changes with each screen of the hero sequence it is bound to (`for` is the
    sequence's id), and only with it. The first word is the still frame. Ink chip, or blue if money. */
export function rotor(words, { money = false, for: reelId = "" } = {}) {
  if (!words.length) throw new Error("rotor: no words");
  const box = money ? "chip-money" : "chip-ink";
  return `<span class="rotor ${box}"${reelId ? ` data-rotor-for="${esc(reelId)}"` : ""}>${words.map((w, i) =>
    `<span class="rotor-w${i === 0 ? " is-on" : ""}"${i ? ' aria-hidden="true"' : ""}>${esc(w)}</span>`).join("")}</span>`;
}

/* ---------------------------------------------------------------- buttons ---- */
/** The one button with its arrow in a cell of its own (Hyros's split button, in ink). */
export function btnSplit({ label, href, cta = "" }) {
  return `<a class="btn btn-split" href="${esc(href)}"${cta ? ` data-cta="${esc(cta)}"` : ""}><span>${esc(label)}</span><span class="btn-cell" aria-hidden="true">→</span></a>`;
}
/** The hero's card around the button: a mono prompt line that types once, then the button and the softer link. */
export function promptCard({ prompt, glyph: g = "terminal", button, ghost }) {
  return `
<div class="prompt-card">
  <p class="prompt-k">${gtile(g, { tone: "ink", size: "s" })}<span class="prompt-t" data-type data-v-play>${esc(prompt)}</span><span class="caret" aria-hidden="true"></span></p>
  <div class="prompt-body">
    <a class="btn btn-lg" href="${esc(button.href)}"${button.cta ? ` data-cta="${esc(button.cta)}"` : ""}>${esc(button.label)} ${ARROW}</a>${ghost ? `
    <a class="btn-ghost" href="${esc(ghost.href)}">${esc(ghost.label)}</a>` : ""}
  </div>
</div>`;
}
/** The floating pill: the one button again, docked at the bottom once the hero has gone by, and
    gone again when the close is on screen. Hidden without scripts (it repeats a button already on the page). */
export function dock({ label, href, cta = "dock" }) {
  return `<a class="dock" href="${esc(href)}" data-dock data-cta="${esc(cta)}" hidden>${glyph("mark")}<span>${esc(label)}</span> ${ARROW}</a>`;
}

/* ------------------------------------------------------------------ frames ---- */
/** Four corner brackets just outside a frame, with an optional mono head and foot line. */
export function brackets(inner, { head = null, foot = null } = {}) {
  const row = (r, cls) => (r ? `<div class="${cls}"><span>${r[0] ?? ""}</span><span>${r[1] ?? ""}</span></div>` : "");
  return `<div class="brackets">${row(head, "brackets-head")}${inner}${row(foot, "brackets-foot")}</div>`;
}
/** A browser frame: three dots, a mono address, and whatever sits at its right (a tag, a control). */
export function wbar({ url, right = "" }) {
  return `<div class="wbar"><span class="wbar-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="wbar-url">${esc(url)}</span><span class="wbar-r">${right}</span></div>`;
}
/** A ruler with ticks and numbered marks along a figure: `marks` are the labels, evenly spaced. */
export function ruler(marks, { cls = "" } = {}) {
  const n = marks.length - 1;
  return `<div class="vruler${cls ? " " + cls : ""}" aria-hidden="true">${marks.map((m, i) => `<span style="left:${r1((i / n) * 100)}%">${esc(m)}</span>`).join("")}</div>`;
}
/** A leader-line callout card: a mono kicker with a dot, a title, one line. */
export function callout({ k, title, sub = "" }) {
  return `<div class="callout"><p class="callout-k"><i aria-hidden="true"></i>${esc(k)}</p><p class="callout-t">${esc(title)}</p>${sub ? `<p class="callout-s">${esc(sub)}</p>` : ""}</div>`;
}
/** A row of numbered steps; the active one is marked. Buttons when `go` is set (the sequence's controls). */
export function stepper(items, { active = 0, go = false } = {}) {
  return `<ol class="stepper">${items.map((t, i) => {
    const inner = `<span class="mono-n" aria-hidden="true">${pad2(i + 1)}</span>${esc(t)}`;
    const cur = i === active ? ' aria-current="step"' : "";
    return `<li${i === active ? ' class="is-cur"' : ""}>${go ? `<button type="button" data-reel-go="${i}"${cur}>${inner}</button>` : `<span${cur}>${inner}</span>`}</li>`;
  }).join("")}</ol>`;
}

/* ------------------------------------------------------------------- waves ---- */
/** A field of soft ribbons (Hyros's wave pattern, in our tokens): seeded, so the same seed draws the
    same field. Drawn in currentColor; the piece it sits in sets the colour and the strength. */
export function wavesSVG({ w = 1440, h = 720, bands = 9, seed = 7, tilt = 0.12, cls = "" } = {}) {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const paths = [];
  for (let i = 0; i < bands; i++) {
    const y0 = ((i + 0.5) / bands) * h + (rnd() - 0.5) * (h / bands) * 0.6;
    const amp = (h / bands) * (0.35 + rnd() * 0.5);
    const seg = (w + 400) / 4;
    let d = `M-200 ${r1(y0)}`;
    for (let k = 0; k < 4; k++) {
      const x0 = -200 + k * seg, x1 = x0 + seg;
      const yA = y0 - tilt * (x0 + 200) + (k % 2 ? amp : -amp) * (0.6 + rnd() * 0.5);
      const yB = y0 - tilt * (x1 + 200) + (rnd() - 0.5) * amp * 0.4;
      d += ` C${r1(x0 + seg * 0.4)} ${r1(yA)}, ${r1(x1 - seg * 0.4)} ${r1(yA)}, ${r1(x1)} ${r1(yB)}`;
    }
    const sw = r1(18 + rnd() * 30);
    paths.push(`<path d="${d}" stroke-width="${sw}" stroke-opacity="${r1(0.45 + rnd() * 0.55)}"/>`);
  }
  return `<svg class="waves${cls ? " " + cls : ""}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-linecap="round">${paths.join("")}</g></svg>`;
}

/* ------------------------------------------------------------------ charts ---- */
const span = (vals) => { const lo = Math.min(...vals), hi = Math.max(...vals); return [lo, hi === lo ? lo + 1 : hi]; };
/** A sparkline: a thin line, and a soft area under it. Stretches to its box. */
export function sparkSVG(values, { w = 120, h = 36, area = true, money = false } = {}) {
  if (values.length < 2) throw new Error("sparkSVG: two values at least");
  const [lo, hi] = span(values);
  const x = (i) => r1((i / (values.length - 1)) * w), y = (v) => r1(h - 3 - ((v - lo) / (hi - lo)) * (h - 6));
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join(" ");
  return `<svg class="spark${money ? " spark-money" : ""}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${area ? `<path class="spark-area fade" d="${line} L${w} ${h} L0 ${h} Z"/>` : ""}<path class="spark-line draw" pathLength="1" d="${line}" vector-effect="non-scaling-stroke"/></svg>`;
}

/** A ruler gauge: a scale with ticks and labels, a shaded zone (the tolerance), and a marker at the
    value, filled when it lands inside the zone and hollow when it misses. */
export function gaugeSVG({ min, max, step, major, zone = null, value, fmt = (v) => String(v), title = "" }) {
  const W = 260, x0 = 8, x1 = W - 8, ty = 16;
  const x = (v) => r1(x0 + ((Math.max(min, Math.min(max, v)) - min) / (max - min)) * (x1 - x0));
  const ticks = [];
  for (let v = min, k = 0; v <= max + 1e-9; v = min + ++k * step) {
    const isMajor = Math.abs(((v - min) / major) - Math.round((v - min) / major)) < 1e-6;
    ticks.push(`<path class="g-tick${isMajor ? " g-major" : ""}" d="M${x(v)} ${ty + 12}v${isMajor ? 8 : 4}"/>`);
    if (isMajor) ticks.push(`<text class="g-num${zone && v >= zone[0] - 1e-9 && v <= zone[1] + 1e-9 ? " g-in" : ""}" x="${x(v)}" y="${ty + 32}" text-anchor="middle">${esc(fmt(v))}</text>`);
  }
  const inside = zone ? value >= zone[0] && value <= zone[1] : true;
  const mx = x(value), off = value < min || value > max;
  // the bar from the scale's origin (0 when the scale spans it) to the value, as Hyros fills its range
  const xo = x(min < 0 && max > 0 ? 0 : min);
  const bar = `<rect class="g-val" x="${Math.min(xo, mx)}" y="${ty + 2}" width="${r1(Math.abs(mx - xo))}" height="4" rx="1"/>`;
  return `<svg class="gauge" viewBox="0 0 ${W} 54" role="img" aria-label="${esc(title || fmt(value))}">
<rect class="g-track" x="${x0}" y="${ty}" width="${x1 - x0}" height="8" rx="2"/>${zone ? `
<rect class="g-zone" x="${x(zone[0])}" y="${ty}" width="${r1(x(zone[1]) - x(zone[0]))}" height="8"/>` : ""}
<path class="g-base" d="M${x0} ${ty + 12}H${x1}"/>${ticks.join("")}${bar}
<g class="g-mark${inside ? " g-hit" : " g-miss"}" style="--gx:${r1(mx - x(min))}px"><path class="g-stem" d="M${mx} ${ty - 6}v20"/><path class="g-head" d="M${mx - 5} ${ty - 11}h10l-5 6z"/>${off ? `<text class="g-off" x="${mx}" y="${ty - 13}" text-anchor="middle">${value < min ? "◂" : "▸"}</text>` : ""}</g>
</svg>`;
}

/** A line chart: series over one index, horizontal gridlines, mono ticks, an optional shaded span
    (a holdout, the months called), labels at the lines' ends. Series styles: line (ink), dash
    (ink, dashed: a call), faint (a second neutral), money (the accent: only for money). */
export function lineChartSVG({ w = 560, h = 240, series, xTicks = [], yTicks = 4, yFmt = (v) => String(v), shade = null, title = "", zero = true }) {
  // the axis's figures on the left; on the right, room for the longest end label and no more
  const longest = Math.max(0, ...series.map((s) => (s.end ? s.end.length : 0)));
  const pl = 46, pr = longest ? Math.round(longest * 6.6 + 18) : 14, pt = 14, pb = 26;
  const n = Math.max(...series.map((s) => s.values.length));
  const all = series.flatMap((s) => s.values);
  const lo = zero ? 0 : Math.min(...all);
  // round gridlines: a step of 1, 2, 2.5 or 5 times a power of ten
  const raw = (Math.max(...all) - lo) / yTicks, p10 = 10 ** Math.floor(Math.log10(raw || 1));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p10).find((m) => m >= raw);
  const top = lo + step * Math.ceil((Math.max(...all) - lo) / step);
  const hi = top + step * 0.08;
  const X = (i) => r1(pl + (i / (n - 1)) * (w - pl - pr)), Y = (v) => r1(pt + (1 - (v - lo) / (hi - lo)) * (h - pt - pb));
  const grid = Array.from({ length: Math.round((top - lo) / step) + 1 }, (_, k) => {
    const v = lo + step * k;
    return `<path class="grid" d="M${pl} ${Y(v)}H${w - pr}"/><text class="lc-y" x="${pl - 10}" y="${r1(Y(v) + 3.5)}" text-anchor="end">${esc(yFmt(v))}</text>`;
  }).join("");
  const sh = shade ? `<rect class="lc-shade" x="${X(shade.from)}" y="${pt}" width="${r1(X(shade.to) - X(shade.from))}" height="${h - pt - pb}"/><text class="lc-shade-k" x="${r1(X(shade.from) + 6)}" y="${pt + 14}">${esc(shade.label || "")}</text>` : "";
  const xs = xTicks.map(({ i, t }) => `<path class="tick" d="M${X(i)} ${h - pb}v4"/><text class="lc-x" x="${X(i)}" y="${h - pb + 17}" text-anchor="middle">${esc(t)}</text>`).join("");
  const lines = series.map((s, k) => {
    const st = s.style || "line";
    const d = s.values.map((v, i) => `${i ? "L" : "M"}${X(i)} ${Y(v)}`).join(" ");
    const last = s.values.length - 1;
    // a dashed line keeps its dashes, so it fades in rather than drawing
    const path = st === "dash"
      ? `<path class="lc-line lc-s-dash fade" style="--after:${300 + k * 250}ms" d="${d}"/>`
      : `<path class="lc-line lc-s-${st} draw" pathLength="1" style="--delay:${k * 250}ms" d="${d}"/>`;
    return `${path}<circle class="lc-end lc-end-${st} fade" style="--after:${1600 + k * 250}ms" cx="${X(last)}" cy="${Y(s.values[last])}" r="3.5"/>${s.end ? `<text class="lc-endk fade" style="--after:${1700 + k * 250}ms" x="${X(last) + 8}" y="${r1(Y(s.values[last]) + (s.endDy || 4))}">${esc(s.end)}</text>` : ""}`;
  }).join("");
  return `<svg class="chart lchart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">${sh}${grid}<path class="axis" d="M${pl} ${h - pb}H${w - pr}"/>${xs}${lines}</svg>`;
}
/** A chart drawn twice, wide and narrow, so its lettering stays at reading size: the house rule
    (.chart-wide / .chart-narrow, swapped at 640 px). Pass the same options; `narrow` overrides. */
export function lineChart(opts, narrow = {}) {
  return `<div class="chart-wide">${lineChartSVG(opts)}</div><div class="chart-narrow">${lineChartSVG({ ...opts, w: 340, h: 230, ...narrow })}</div>`;
}

/* ------------------------------------------------------- the hero sequence ---- */
/* The reel: a browser frame on a panel, cycling through screens of the product while it is on
   screen (the founder's amendment of 2026-11-29), each screen built step by step and ending on a
   caption whose second half is the point. The first screen, finished, is the still frame: it is all
   a visitor sees without scripts, or after asking for less motion; the steps under the frame are its
   controls (and the pause button in its bar), so the sequence never runs away from a reader.
   Screen kinds, each from data: table, flow, ledger, log, chain. */
const cap = (s) => {
  const c = s.caption;
  if (!Array.isArray(c) || c.length !== 2) throw new Error("a screen's caption is [plain, point]: the point is its second half");
  // a point that names a sum of money (the leak, what a move made) is set in the money chip, unless the screen says otherwise
  const money = s.pointIsMoney ?? /[$£€]\d/.test(c[1]);
  return `<p class="reel-cap">${esc(c[0])} <b${money ? ' class="money"' : ""}>${esc(c[1])}</b></p>`;
};
// a mark is drawn for the eye; its meaning is read aloud (and shown on hover) in words
const verdict = (mark, gap, tol, words = null) => {
  const say = mark === "hit" ? (words?.hit || `Within ${tol} of the call`) : (words?.miss || `Missed by more than ${tol}`);
  return `<span class="verdict ${mark === "hit" ? "hit" : "miss"}" title="${esc(say)}"><i aria-hidden="true">${mark === "hit" ? "✓" : "✗"}</i>${gap ? esc(gap) : `<span class="sr">${esc(say)}</span>`}</span>`;
};

function screenTable(s) {
  const tol = s.tolerance || "10%";
  // `money`: the two figure columns are dollars, so they take the blue; `oneLine`: each row stays one line on a phone
  const m = s.money ? ' class="money"' : "", mo = s.money ? " money" : "";
  const row = (r, i, tag = "td") => `<tr data-step style="--i:${i}"><${tag}>${esc(r.what)}${r.sub ? `<small>${esc(r.sub)}</small>` : ""}</${tag}><td${m}>${esc(r.a)}</td><td class="rs-ours${mo}">${esc(r.b)}</td><td>${verdict(r.mark, r.gap, tol, s.marks)}</td></tr>`;
  return `
      <div class="reel-body">
        <table class="rs-table${s.oneLine ? " rs-one" : ""}">
          <thead><tr><th scope="col">${esc(s.head[0])}</th><th scope="col">${esc(s.head[1])}</th><th scope="col" class="rs-ours">${esc(s.head[2])}</th><th scope="col"><span class="sr">${esc(s.head[3] || "Landed?")}</span></th></tr></thead>
          <tbody>${s.rows.map((r, i) => row(r, i)).join("")}</tbody>${s.total ? `
          <tfoot>${row(s.total, s.rows.length)}</tfoot>` : ""}
        </table>${s.legend ? `
        <p class="rs-legend" data-step style="--i:${s.rows.length + 1}">${esc(s.legend)}</p>` : ""}
      </div>`;
}
function screenFlow(s) {
  const n = s.targets.length;
  const ys = s.targets.map((_, i) => r1(((i + 0.5) / n) * 100));
  return `
      <div class="reel-body">
        <div class="rs-cols" data-step style="--i:0">${s.cols.map((c) => `<span>${esc(c)}</span>`).join("")}</div>
        <div class="rs-flow">
          <div class="rs-src" data-step style="--i:0">${gtile(s.source.glyph || "file", { tone: "ink", size: "s" })}<b>${esc(s.source.title)}</b><span>${esc(s.source.sub)}</span></div>
          <div class="rs-wires" aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">${ys.map((y, i) => `<path class="rs-wire" style="--i:${i}" d="M0 50 C 55 50, 45 ${y}, 100 ${y}" vector-effect="non-scaling-stroke"/>`).join("")}</svg>
            ${s.targets.map((t, i) => (t.chip ? `<span class="rs-chip" data-step style="--i:${i + 2};top:${r1((50 + ys[i]) / 2)}%">${esc(t.chip)}</span>` : "")).join("")}
          </div>
          <div class="rs-dests">${s.targets.map((t, i) => `
            <div class="rs-dest" data-step style="--i:${i + 1}"><p><b>${esc(t.title)}</b>${t.flag ? flag(t.flag.text, { kind: t.flag.kind }) : ""}</p><span>${esc(t.sub)}</span>${t.spark ? sparkSVG(t.spark, { w: 90, h: 22 }) : ""}</div>`).join("")}
          </div>
        </div>
      </div>`;
}
function screenLedger(s) {
  const f = s.figure;
  return `
      <div class="reel-body">
        <div class="rs-fig">${s.title ? `<p class="rs-figt">${esc(s.title)}</p>` : ""}<p class="rs-big${f.money ? " money" : ""}"${f.from !== undefined ? ` data-v-count data-from="${esc(f.from)}"` : ""}>${esc(f.value)}</p><p class="rs-bigk">${esc(f.k)}</p></div>
        <table class="rs-lines">${s.head ? `
          <thead><tr><th scope="col">${esc(s.head[0])}</th><th scope="col">${esc(s.head[1])}</th></tr></thead>` : ""}
          <tbody>${s.lines.map((l, i) => `<tr data-step style="--i:${i}"><td>${l.glyph ? glyph(l.glyph, { cls: l.mark ? `mark-${l.mark === "hit" ? "hit" : "miss"}` : "" }) : ""}${esc(l.what)}</td><td${l.money ? ' class="money"' : ""}>${esc(l.eff)}</td></tr>`).join("")}</tbody>${s.total ? `
          <tfoot><tr data-step style="--i:${s.lines.length}"><td>${esc(s.total.what)}</td><td${s.total.money ? ' class="money"' : ""}>${esc(s.total.value)}</td></tr></tfoot>` : ""}
        </table>
      </div>`;
}
function screenLog(s) {
  return `
      <div class="reel-body rs-logbody night">
        <div class="rs-load" data-step style="--i:0"><p><span>${esc(s.loading.title)}</span><span class="rs-done">${esc(s.loading.done || "")}</span></p><i class="rs-bar" aria-hidden="true"><b></b></i><p class="rs-loadsteps">${s.loading.steps.map(esc).join(" · ")}</p></div>
${s.cmd ? `        <p class="rs-cmd" data-step style="--i:1"><span aria-hidden="true">$</span> <span data-type>${esc(s.cmd)}</span></p>` : ""}
        <ol class="rs-log">${s.lines.map((l, i) => `<li data-step style="--i:${i + 2}" class="rs-${l.tone || "plain"}"><span class="rs-p" aria-hidden="true">${esc(l.p || "›")}</span>${esc(l.t)}</li>`).join("")}</ol>
      </div>`;
}
/* a screen: the chain (a source, what was found in it, what it is worth), stacked so it reads top to bottom at any width */
function screenChain(s) {
  const f = s.figure;
  return `
      <div class="reel-body">
        <ol class="rs-chain">${s.links.map((l, i) => `
          <li class="rs-link" data-step style="--i:${i}">${l.glyph ? gtile(l.glyph, { tone: i === 0 ? "ink" : "paper", size: "s" }) : ""}<b>${esc(l.title)}</b>${l.sub ? `<span>${esc(l.sub)}</span>` : ""}</li>`).join("")}
          <li class="rs-link rs-link-fig" data-step style="--i:${s.links.length}"><p class="rs-big${f.money ? " money" : ""}"${f.from !== undefined ? ` data-v-count data-from="${esc(f.from)}"` : ""}>${esc(f.value)}</p><p class="rs-bigk">${esc(f.k)}</p></li>
        </ol>
      </div>`;
}
const SCREENS = { table: screenTable, flow: screenFlow, ledger: screenLedger, log: screenLog, chain: screenChain };

export function reel({ id, label, source = null, fig = "Fig. 01", screens, ms = 9000, still = 0 }) {
  if (!id) throw new Error("reel: an id, so a headline word can follow it");
  if (!screens?.length) throw new Error("reel: no screens");
  if (!screens[still]) throw new Error(`reel: no screen ${still} to be the still frame`);
  needLabel("reel", label, screens);
  // the still frame is the screen a visitor without scripts reads: by default the first, or the one
  // the page names (the home page's is the grade, while the steps keep their order: read, seal, grade, check)
  const body = screens.map((s, i) => {
    const make = SCREENS[s.kind];
    if (!make) throw new Error(`reel: no screen kind ${s.kind} (${Object.keys(SCREENS).join(", ")})`);
    const on = i === still;
    return `
    <section class="reel-screen rs-k-${s.kind}${on ? " is-on" : ""}" data-url="${esc(s.url)}" aria-label="${esc(s.step)}"${on ? "" : ' aria-hidden="true" inert'}>${make(s)}
      ${cap(s)}
    </section>`;
  }).join("");
  const pause = `<button class="reel-pause" type="button" aria-label="Pause the sequence" hidden><span class="rp-pause" aria-hidden="true">❚❚</span><span class="rp-play" aria-hidden="true">▶</span></button>`;
  return `
<figure class="reel" id="${esc(id)}" data-reel data-reel-ms="${ms}" aria-roledescription="sequence" aria-label="${esc(screens.map((s) => s.step).join(", "))}">
  <div class="reel-panel">
    ${wavesSVG({ w: 720, h: 720, bands: 8, seed: 11, tilt: 0.16 })}
    <div class="reel-frame">
      ${wbar({ url: screens[still].url, right: `<span class="wbar-tag">${esc(fig)}</span>${pause}` })}
      <div class="reel-screens">${body}
      </div>
      <div class="reel-foot">${labelBox(label)}${source ? `<a href="${esc(source.href)}">${esc(source.text)} →</a>` : ""}</div>
    </div>
  </div>
  ${stepper(screens.map((s) => s.step), { go: true, active: still }).replace('<ol class="stepper">', '<ol class="stepper reel-steps">')}
</figure>`;
}

/** One product screen, still, in a browser frame: any of the sequence's screen kinds, with its caption
    and its label. For a page that shows the product without cycling it (only a hero's sequence cycles). */
export function frame({ url, tabs = [], status = "", screen, label = "", fig = "" }) {
  needLabel("frame", label, screen);
  const make = SCREENS[screen.kind];
  if (!make) throw new Error(`frame: no screen kind ${screen.kind}`);
  const t = tabs.length ? `<nav class="app-tabs" aria-label="Views">${tabs.map((x, i) => `<span${i === 0 ? ' class="is-cur"' : ""}>${esc(x)}</span>`).join("")}${status ? `<span class="app-status">${flag(status, { kind: "live" })}</span>` : ""}</nav>` : "";
  return `
<figure class="pframe rs-k-${screen.kind}"><div class="app">${wbar({ url, right: fig ? `<span class="wbar-tag">${esc(fig)}</span>` : "" })}${t}${make(screen)}
  ${screen.caption ? cap(screen) : ""}
  ${label ? `<div class="reel-foot">${labelBox(label)}</div>` : ""}
</div></figure>`;
}

/* ------------------------------------------------------------ page layout ---- */
/** A page's opening: the words on the left, a visual on the right (on a phone, the words, then the
    visual). Every page opens on one; no page opens on words alone. `title` is HTML (a chip, a money word). */
export function vhero({ id = "", eyebrow, title, lede = "", actions = "", note = "", visual, attrs = "" }) {
  if (!visual) throw new Error("vhero: a page opens on a visual");
  return `
<section class="vhero"${id ? ` id="${esc(id)}"` : ""}${attrs ? " " + attrs : ""}>
  <div class="wrap vhero-grid">
    <div class="vhero-copy">
      <span class="label">${esc(eyebrow)}</span>
      <h1${id ? ` id="${esc(id)}-h"` : ""}>${title}</h1>${lede ? `
      <p class="lede">${lede}</p>` : ""}${actions ? `
      ${actions}` : ""}${note ? `
      <p class="vhero-note">${note}</p>` : ""}
    </div>
    <div class="vhero-visual">${visual}
    </div>
  </div>
</section>`;
}
/** A section's head, centred: the ruled eyebrow, the headline (HTML: a chip may sit in it), one line. */
export function vhead({ eyebrow = "", title, lede = "" }) {
  return `<div class="vhead">${eyebrow ? eyebrowRule(eyebrow) : ""}
      <h2>${title}</h2>${lede ? `
      <p class="lede">${lede}</p>` : ""}
    </div>`;
}

/* ------------------------------------------------------------- stat cards ---- */
/** Four cards in corner brackets, each a mono label and index, a display figure with its direction,
    one line, and a ruler gauge. The lead card is set in ink (Hyros fills it with its accent; our
    accent is money's). */
export function meters({ head, items, foot, label }) {
  needLabel("meters", label, items);
  const card = (it, i) => `
  <article class="mcard${it.lead ? " mcard-lead night" : ""}" data-v-play style="--i:${i}">
    <p class="mcard-k"><span>${esc(it.k)}</span><span class="mono-n">${pad2(i + 1)}</span></p>
    <p class="mcard-v"><span${it.from !== undefined ? ` data-v-count data-from="${esc(it.from)}"` : ""}>${esc(it.value)}</span>${it.dir ? `<i class="mcard-dir" aria-hidden="true">${glyph(it.dir)}</i>` : ""}</p>
    <p class="mcard-l">${esc(it.note)}</p>
    ${it.gauge ? gaugeSVG(it.gauge) : ""}
  </article>`;
  return brackets(`<div class="meters">${items.map(card).join("")}</div>`, {
    head: head && [esc(head[0]), esc(head[1])],
    foot: [esc(foot || ""), labelBox(label)],
  });
}

/* --------------------------------------------------------- the layer stack ---- */
/* An isometric stack of slabs, each labelled on its faces, with a tray of tiles on top (the files,
   the sources) and one lead tile raised in ink; a leader line up to a callout. One SVG, drawn from
   data: each face is a rect in its own projected plane, so labels lie on the faces as print would. */
export function isoStack({ layers, tiles, lead = { glyph: "mark", label: "" }, callout: co = null, notes = null, scale = "", label = "" }) {
  needLabel("isoStack", label, { layers: layers.map((l) => l.label), tiles });
  const c = Math.cos(Math.PI / 6), s = 0.5;
  const W = 300, T = 34, GAP = 9, TILE_T = 9, LIFT = 22;
  const VBW = 640, ox = VBW / 2;
  const topZ = layers.length * (T + GAP) - GAP;
  const oy = 70 + topZ + LIFT + TILE_T;           // the plane z = 0's back corner
  const VBH = Math.ceil(oy + 2 * W * s + 16);
  const P = (x, y, z) => [r1(ox + (x - y) * c), r1(oy + (x + y) * s - z)];
  const top = (z) => `matrix(${r1(c * 1000) / 1000} ${s} ${-r1(c * 1000) / 1000} ${s} ${ox} ${r1(oy - z)})`;
  const left = (z) => `matrix(${r1(c * 1000) / 1000} ${s} 0 1 ${r1(ox - W * c)} ${r1(oy + W * s - z)})`;
  const right = (z) => `matrix(${r1(c * 1000) / 1000} ${-s} 0 1 ${ox} ${r1(oy + 2 * W * s - z)})`;
  const slabs = layers.map((L, i) => {
    const zb = i * (T + GAP), zt = zb + T;
    return `
  <g class="iso-slab${i === 0 ? " iso-base" : ""}${L.strong ? " iso-strong" : ""}" style="--i:${i}">
    <g transform="${left(zt)}"><rect class="iso-l" width="${W}" height="${T}"/><text class="iso-lt" x="14" y="${T / 2 + 5}">${esc(L.label)}</text></g>
    <g transform="${right(zt)}"><rect class="iso-r" width="${W}" height="${T}"/><text class="iso-rt" x="${W - 14}" y="${T / 2 + 4}" text-anchor="end">${esc(L.tag || (i === 0 ? "BASE" : `L${i}`))}</text></g>
    <g transform="${top(zt)}"><rect class="iso-t" width="${W}" height="${W}"/></g>
  </g>`;
  }).join("");
  // the tray: a 3 × 3 grid on the top slab; the centre is the lead tile, raised
  const g = 3, cell = W / g, ts = cell * 0.74, inset = (cell - ts) / 2;
  const slots = [];
  for (let gy = 0; gy < g; gy++) for (let gx = 0; gx < g; gx++) slots.push({ gx, gy });
  const order = slots.map((sl, k) => ({ ...sl, k })).sort((a, b) => a.gx + a.gy - (b.gx + b.gy) || a.gy - b.gy);
  let t = 0;
  const assigned = slots.map((sl) => (sl.gx === 1 && sl.gy === 1 ? { lead: true } : tiles[t++] || null));
  const tileSvg = order.map(({ gx, gy, k }, j) => {
    const it = assigned[k];
    const x = gx * cell + inset, y = gy * cell + inset;
    const z0 = topZ, z1 = z0 + TILE_T + (it?.lead ? LIFT : 0);
    if (!it) return `<g class="iso-tile iso-empty" style="--j:${j}"><g transform="${top(z0)}"><rect x="${r1(x)}" y="${r1(y)}" width="${r1(ts)}" height="${r1(ts)}" rx="6"/></g></g>`;
    // the tile's two visible sides, then its top
    const sideL = `<path class="iso-tl" d="M${P(x, y + ts, z1)} L${P(x + ts, y + ts, z1)} L${P(x + ts, y + ts, z0)} L${P(x, y + ts, z0)}Z"/>`;
    const sideR = `<path class="iso-tr" d="M${P(x + ts, y, z1)} L${P(x + ts, y + ts, z1)} L${P(x + ts, y + ts, z0)} L${P(x + ts, y, z0)}Z"/>`;
    const lines = it.lead ? [] : String(it.label).split("\n");
    const face = it.lead
      ? `<rect class="iso-tt" x="${r1(x)}" y="${r1(y)}" width="${r1(ts)}" height="${r1(ts)}" rx="4"/><g transform="translate(${r1(x + ts / 2 - 17)} ${r1(y + ts / 2 - 17)}) scale(${r1(34 / 64 * 100) / 100})" class="iso-mark">${lead.glyph === "mark" ? MARK : ""}</g>`
      : `<rect class="iso-tt" x="${r1(x)}" y="${r1(y)}" width="${r1(ts)}" height="${r1(ts)}" rx="4"/>${it.glyph ? `<g transform="translate(${r1(x + 9)} ${r1(y + 9)}) scale(0.78)" class="iso-g">${G[it.glyph] || ""}</g>` : ""}${lines.map((ln, li) => `<text class="iso-tx" x="${r1(x + 10)}" y="${r1(y + ts - 12 - (lines.length - 1 - li) * 13)}">${esc(ln)}</text>`).join("")}`;
    return `<g class="iso-tile${it.lead ? " iso-lead" : ""}" style="--j:${j}">${sideL}${sideR}<g transform="${top(z1)}">${face}</g></g>`;
  }).join("");
  // the leader: from the lead tile's top, straight up, then to the callout
  const [lx, ly] = P(W / 2, W / 2, topZ + TILE_T + LIFT);
  const coX = VBW - 12, coY = 26;
  const leader = co ? `<path class="iso-leader" d="M${lx} ${ly}V${coY + 22}H${coX - 150}"/><circle class="iso-dot fade" style="--after:1900ms" cx="${lx}" cy="${ly}" r="3.5"/>` : "";
  // the side scale: a vertical ruler by the stack's right face
  const [sx, sy0] = P(W, 0, topZ), sy1 = P(W, 0, 0)[1];
  const sc = scale ? `<g class="iso-scale"><path d="M${sx + 40} ${sy0}V${sy1}"/>${layers.map((_, i) => { const yy = P(W, 0, i * (T + GAP) + T / 2)[1]; return `<path d="M${sx + 36} ${yy}h8"/>`; }).join("")}<text transform="translate(${sx + 56} ${r1((sy0 + sy1) / 2)}) rotate(90)" text-anchor="middle">${esc(scale)}</text></g>` : "";
  const svg = `<svg class="iso-svg" viewBox="0 0 ${VBW} ${VBH}" role="img" aria-label="${esc(layers.map((l) => l.label).reverse().join(", "))}">${slabs}${tileSvg}${leader}${sc}</svg>`;
  return `
<figure class="iso" data-v-play>
  ${svg}${co ? `
  <div class="iso-callout" style="left:${r1(((coX - 150) / VBW) * 100)}%;top:${r1((coY / VBH) * 100)}%">${callout(co)}</div>` : ""}${notes ? `
  <div class="iso-notes"><p class="mono">${esc(notes.k)}</p>${notes.items.map((n) => `<span class="chip">${esc(n)}</span>`).join("")}</div>` : ""}${label ? `
  <figcaption>${labelBox(label)}</figcaption>` : ""}
</figure>`;
}

/* -------------------------------------------------------- giant-word rows ---- */
/** Rows of one huge word, one display line and a mono tag; a centred mono kicker above. `tone`
    quiets a word to a step of grey, so the last row can land in full ink. */
export function giants({ kicker = "", rows }) {
  return `${kicker ? `<p class="giants-k">${esc(kicker)}</p>` : ""}
<div class="giants">${rows.map((r, i) => `
  <div class="giant" data-reveal style="--d:${i * 90}ms"><span class="giant-w${r.tone ? " tone" : ""}">${esc(r.w)}</span><p class="giant-l">${r.html ?? esc(r.line)}</p><span class="giant-t">${esc(r.tag)}</span></div>`).join("")}
</div>`;
}
/** Numbered counters: an index in mono, a figure, what it counts, and the strip's label under it. */
export function counters(items, { label = "" } = {}) {
  needLabel("counters", label, items);
  return `<div class="counters">${items.map((it, i) => `
  <div class="counter" data-reveal style="--d:${i * 90}ms"><span class="mono-n" aria-hidden="true">${pad2(i + 1)}</span><b data-count>${esc(it.fig)}</b><span class="ruler" aria-hidden="true"></span><p>${esc(it.what)}</p></div>`).join("")}
</div>
<p class="counters-label">${labelBox(label)}</p>`;
}

/* ------------------------------------------------------- the full-bleed band ---- */
/** The one full-bleed band a page may set on the blue (the founder's amendment of 2026-11-29): soft
    waves, a mono eyebrow, a headline whose second half is quieter, and numbered routing cards, the
    first one lifted in paper. Content-agnostic: cards are data. */
export function fullbleed({ id = "", eyebrow = "", title, quiet = "", lead = null, cards, below = "" }) {
  // the words fold away on a phone; the arrow (→, or the label's own ↓) always stays
  const go = (t, cls = "") => {
    const down = /\s*↓$/.test(t);
    return `<span class="bc-go${cls}"><span class="bc-go-t">${esc(t.replace(/\s*↓$/, ""))}</span> <span class="arrow" aria-hidden="true">${down ? "↓" : "→"}</span></span>`;
  };
  const card = (c, i) => `
      <a class="bcard" href="${esc(c.href)}" data-v-play style="--i:${i + 1}"><span class="mono-n" aria-hidden="true">${pad2(i + 1)}</span>${gtile(c.glyph || "arrow", { tone: "paper", size: "m" })}<span class="bc-t"><b>${esc(c.title)}</b><span>${esc(c.sub)}</span></span>${go(c.go || "Start here")}</a>`;
  return `
<section class="fullbleed"${id ? ` id="${esc(id)}"` : ""}>
  ${wavesSVG({ w: 1440, h: 760, bands: 10, seed: 23, tilt: 0.1 })}
  <div class="wrap fb-grid">
    <div class="fb-head" data-v-play>${eyebrow ? `
      <p class="mono">${esc(eyebrow)}</p>` : ""}
      <h2>${esc(title)}${quiet ? ` <span class="fb-quiet">${esc(quiet)}</span>` : ""}</h2>
    </div>
    <div class="fb-cards">${lead ? `
      <a class="bcard bcard-lead" href="${esc(lead.href)}" data-v-play style="--i:0"><span class="bc-star" aria-hidden="true">★</span>${gtile(lead.glyph || "star", { tone: "ink", size: "m" })}<span class="bc-t"><b>${esc(lead.title)}${lead.flag ? " " + flag(lead.flag, { kind: "new" }) : ""}</b><span>${esc(lead.sub)}</span></span>${go(lead.go || "Show me", " bc-go-ink")}</a>` : ""}${cards.map(card).join("")}
    </div>
  </div>${below ? `
  <div class="wrap fb-below">${below}</div>` : ""}
</section>`;
}

/** The close, on the page's one blue band (the home page since 2026-11-30): the headline, the one
    button and one line of what is true the day it ships, centred on the blue. `title` is HTML. */
export function fullbleedClose({ id = "close", title, button, note = "" }) {
  return `
<section class="fullbleed fb-close"${id ? ` id="${esc(id)}"` : ""} data-dock-hide>
  ${wavesSVG({ w: 1440, h: 760, bands: 10, seed: 23, tilt: 0.1 })}
  <div class="wrap fb-closein fb-head" data-v-play>
    <h2>${title}</h2>
    <div class="cta"><a class="btn btn-lg" href="${esc(button.href)}"${button.cta ? ` data-cta="${esc(button.cta)}"` : ""}>${esc(button.label)} ${ARROW}</a></div>${note ? `
    <p class="cta-note">${note}</p>` : ""}
  </div>
</section>`;
}

/* ------------------------------------------------------- the blueprint sheet ---- */
/** An engineering sheet: grid paper, a numbered ruler along the top and a lettered one down the
    side, registration crosshairs at the corners, a title block at the foot. `inner` is any HTML. */
export function blueprint({ cols = 6, rows = 4, inner, block = null, divider = "" }) {
  const top = Array.from({ length: cols }, (_, i) => `<span>${i + 1}</span>`).join("");
  const side = Array.from({ length: rows }, (_, i) => `<span>${String.fromCharCode(65 + i)}</span>`).join("");
  return `
<section class="blueprint">
  <div class="bp-top" aria-hidden="true">${top}</div>
  <div class="bp-side" aria-hidden="true">${side}</div>
  <i class="bp-x bp-x1" aria-hidden="true"></i><i class="bp-x bp-x2" aria-hidden="true"></i><i class="bp-x bp-x3" aria-hidden="true"></i><i class="bp-x bp-x4" aria-hidden="true"></i>
  <div class="bp-in">${inner}${block ? `
    ${titleBlock(block)}` : ""}
  </div>${divider ? `
  <p class="bp-div"><span>${esc(divider)}</span></p>` : ""}
</section>`;
}
/** The drawing's title block: PROJECT · FIG. · DATA · SHEET, each a mono key over its value. */
export function titleBlock(fields) {
  return `<dl class="titleblock">${Object.entries(fields).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
}
/** A numbered table with a status per row (Hyros's "feature ideas" list), the active row in full
    ink and the rest quieter, and a stepper under it. */
export function worklist({ head, rows, active = 0, label = "" }) {
  needLabel("worklist", label, rows);
  return `
<div class="worklist" data-v-play>
  <div class="wl-head"><span>${esc(head[0])}</span><span>${esc(head[1])}</span><span>${esc(head[2])}</span></div>
  <ol>${rows.map((r, i) => `
    <li class="${i === active ? "is-cur" : ""}" style="--i:${i}"><span class="mono-n">${pad2(i + 1)}</span><div><p class="wl-t">${esc(r.title)}</p><p class="wl-s">${esc(r.text)}</p></div>${flag(r.flag.text, { kind: r.flag.kind })}</li>`).join("")}
  </ol>
  ${stepper(rows.map((r) => r.short || r.title), { active })}${label ? `
  <p class="wl-label">${labelBox(label)}</p>` : ""}
</div>`;
}

/* --------------------------------------------------------------- the app mock ---- */
/** An app in a browser frame, under a ruler and inside corner brackets: tabs, then any body. */
export function appFrame({ url, tabs = [], status = "", body, marks = null }) {
  const t = tabs.length ? `<nav class="app-tabs" aria-label="Views">${tabs.map((x, i) => `<span${i === 0 ? ' class="is-cur"' : ""}>${esc(x)}</span>`).join("")}${status ? `<span class="app-status">${flag(status, { kind: "live" })}</span>` : ""}</nav>` : "";
  return `${marks ? ruler(marks) : ""}<div class="brackets app-br"><div class="app">${wbar({ url })}${t}<div class="app-body">${body}</div></div></div>`;
}

/* --------------------------------------------------------------- the dashboard ---- */
/** A working dashboard: KPI tiles with sparklines, one chart with a toggle between its views (the
    visitor's own, interactive), and a table. The first view is the still frame. */
export function dashboard({ id, url, tabs, status = "", kpis, chart, table, label, source = null }) {
  needLabel("dashboard", label, { kpis, table });
  const kpi = (k, i) => `
      <div class="kpi" data-v-play style="--i:${i}"><p class="kpi-k">${esc(k.k)}</p><p class="kpi-v${k.money ? " money" : ""}"><span${k.from !== undefined ? ` data-v-count data-from="${esc(k.from)}"` : ""}>${esc(k.value)}</span></p><p class="kpi-d">${esc(k.delta || "")}</p>${k.spark ? sparkSVG(k.spark, { w: 110, h: 30, money: k.money }) : ""}</div>`;
  const views = chart.views.map((v, i) => `
        <div class="dash-view${i === 0 ? " is-on" : ""}" data-seg-view="${i}"${i ? " hidden" : ""} data-v-play>${v.svg}<p class="dash-legend">${v.legend.map((l) => `<span class="lg lg-${l.style}"><i aria-hidden="true"></i>${esc(l.t)}</span>`).join("")}</p></div>`).join("");
  const seg = `<div class="segmented" role="group" aria-label="${esc(chart.title)}">${chart.views.map((v, i) => `<button type="button" data-seg="${i}" aria-pressed="${i === 0}">${esc(v.name)}</button>`).join("")}</div>`;
  const tb = `
      <div class="table-scroll"><table class="dash-table">
        <thead><tr>${table.head.map((h, i) => `<th scope="col"${i ? ' class="num"' : ""}>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>${table.rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ""}>${typeof c === "object" ? c.html : esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></div>`;
  return `
<div class="dashboard" id="${esc(id)}" data-dash>
 <div class="dash-panel">
  ${wavesSVG({ w: 1200, h: 700, bands: 9, seed: 31, tilt: 0.12 })}
  <div class="app">${wbar({ url })}
    <nav class="app-tabs" aria-label="Views">${tabs.map((x, i) => `<span${i === 0 ? ' class="is-cur"' : ""}>${esc(x)}</span>`).join("")}${status ? `<span class="app-status">${flag(status, { kind: "live" })}</span>` : ""}</nav>
    <div class="dash-body">
      <div class="kpis">${kpis.map(kpi).join("")}</div>
      <div class="dash-chart">
        <div class="dash-ch"><p class="mono">${esc(chart.title)}</p>${seg}</div>${views}
      </div>${tb}
    </div>
    <div class="reel-foot">${labelBox(label)}${source ? `<a href="${esc(source.href)}">${esc(source.text)} →</a>` : ""}</div>
  </div>
 </div>
</div>`;
}

/* ---------------------------------------------------------------- the terminal ---- */
/** A terminal set full-bleed on the night: a top bar, a prompt, a display headline with a block
    caret, a line of mono, a copyable command, two panes (a numbered list and a log that prints
    once as it arrives), and a status bar. */
export function terminal({ bar, about, title, body, cmd, link = null, list, log, status, label }) {
  needLabel("terminal", label, { list, log });
  return `
<section class="terminal night" data-v-play>
  <div class="term-bar"><span><b>${esc(bar[0])}</b>${esc(bar[1] || "")}</span>${flag(bar[2] || "done", { kind: "live" })}</div>
  <div class="term-in">
    <p class="term-about"><span aria-hidden="true">$</span> ${esc(about)}</p>
    <h2 class="term-h">${esc(title)}<span class="caret" aria-hidden="true"></span></h2>
    <div class="term-row">
      <p class="term-body">${esc(body)}</p>
      <div class="term-actions">${link ? `<a class="term-link" href="${esc(link.href)}">[ ${esc(link.label)} ]</a>` : ""}<div class="term-cmd"><code><span aria-hidden="true">$ </span>${esc(cmd)}</code><button type="button" data-copy="${esc(cmd)}" aria-label="Copy the command">${glyph("copy")}</button></div></div>
    </div>
    <div class="term-panes">
      <div class="term-pane"><p class="term-pk"><span>1</span>${esc(list.k)}</p><ol class="term-list">${list.items.map((it, i) => `<li><span class="mono-n">${pad2(i + 1)}</span><div><b>${esc(it.t)}</b><p>${esc(it.s)}</p></div></li>`).join("")}</ol></div>
      <div class="term-pane"><p class="term-pk"><span>2</span>${esc(log.k)}<em>${esc(log.n || "")}</em></p><ol class="term-log">${log.lines.map((l, i) => `<li class="tl-${l.tone || "plain"}" style="--i:${i}"><span class="mono-n">${String(i + 1).padStart(3, "0")}</span><span class="tl-p" aria-hidden="true">${esc(l.p || "›")}</span><span>${esc(l.t)}</span></li>`).join("")}</ol></div>
    </div>
  </div>
  <div class="term-status"><span><b>${esc(status[0])}</b>${esc(status[1])}</span>${labelBox(label)}</div>
</section>`;
}

/* ---------------------------------------------------------------- the close ---- */
/** The close, as a card: a glyph, a mono eyebrow, the headline, one line, the button and the softer
    link, one line of what is true the day it ships. */
export function closeCard({ glyph: g = "seal", eyebrow = "", title, sub = "", button, ghost = null, note = "", links = [] }) {
  return `
<div class="closecard" data-v-play>
  ${gtile(g, { tone: "line", size: "m" })}${eyebrow ? `
  <p class="mono">${esc(eyebrow)}</p>` : ""}
  <h2>${title}</h2>${sub ? `
  <p class="cc-sub">${esc(sub)}</p>` : ""}
  <div class="cta"><a class="btn btn-lg" href="${esc(button.href)}"${button.cta ? ` data-cta="${esc(button.cta)}"` : ""}>${esc(button.label)} ${ARROW}</a>${ghost ? `<a class="btn-ghost" href="${esc(ghost.href)}">${esc(ghost.label)}</a>` : ""}</div>${note ? `
  <p class="cta-note">${note}</p>` : ""}${links.length ? `
  <p class="cc-links">${links.map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join('<span aria-hidden="true"> · </span>')}</p>` : ""}
</div>`;
}
