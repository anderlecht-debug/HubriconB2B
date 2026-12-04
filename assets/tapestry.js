/**
 * The Tapestry's fixed ornaments (docs/build/SPEC.md sections 9.3 and 10.2), drawn once, here, so
 * the border, the corners, the title scroll and the motto ribbon are the same on every tree: the
 * owner's home, the sample on hubricon.com and each small tree in the Forest. Everything is ink
 * line work on paper: no fills but paper, no gradients, no shadows.
 *
 *   rosette(seed, r, opts)          a guilloché rosette; the same seed always draws the same one
 *   border(w, h, band)              the woven border: an oak vine with acorns between two hairlines,
 *                                   and a rosette medallion in each corner
 *   titleScroll(cx, y, name, sub)   the banner at the top with curled ends
 *   mottoRibbon(cx, y, size)        "BOLD ENOUGH TO SAY IT FIRST" at the bottom
 *
 * Each returns an SVG fragment (a string). Sizes are in the drawing's own units; strokes do not
 * scale with zoom (vector-effect), so a hairline stays a hairline.
 */

const f = (n) => (Math.round(n * 10) / 10).toString();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const NS = 'vector-effect="non-scaling-stroke"';
export const INK = "var(--ink, #0a0e17)";
export const PAPER = "var(--paper, #f8f7f3)";
export const BLUE = "var(--blue, #0b5fff)";
const FINE = "var(--line-fine, 0.5px)", BRANCH = "var(--line-branch, 1px)", TRUNK = "var(--line-trunk, 1.5px)";
export const stroke = (w = BRANCH, c = INK) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${NS}`;
export const LINE = { fine: FINE, branch: BRANCH, trunk: TRUNK };

/** A small, fixed hash of a string: the seed for anything drawn "from" a name or a fingerprint. */
export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** A seeded random stream (mulberry32): the same seed, the same numbers. */
export function rng(seed) {
  let a = typeof seed === "number" ? seed >>> 0 : hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A guilloché rosette: rings of a closed wave r(θ) = R + A·sin(nθ + twist), its petal count, rings,
 * twist and spacing set by the seed. One path per family of rings.
 */
export function rosette(seed, r, { cx = 0, cy = 0, rings, weight = FINE, color = INK, paper = true } = {}) {
  const g = rng(seed);
  const petals = 6 + Math.floor(g() * 13);           // 6 to 18 petals
  const n = rings ?? 3 + Math.floor(g() * 4);          // 3 to 6 rings
  const twist = g() * Math.PI * 2, lean = 0.6 + g() * 1.4, depth = 0.08 + g() * 0.1;
  const steps = 160;
  let a = "", b = "";
  for (let k = 0; k < n; k++) {
    const R = r * (0.35 + (0.62 * (k + 1)) / n);
    for (const [fam, sign] of [[0, 1], [1, -1]]) {
      let d = "";
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const rr = R * (1 + depth * Math.sin(petals * t + sign * (twist + k * lean)));
        d += `${i ? "L" : "M"}${f(cx + rr * Math.cos(t))} ${f(cy + rr * Math.sin(t))}`;
      }
      if (fam) b += d + "Z"; else a += d + "Z";
    }
  }
  const ground = paper ? `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 1.02)}" fill="${PAPER}"/>` : "";
  return `${ground}<path d="${a}" ${stroke(weight, color)}/><path d="${b}" ${stroke(weight, color)}/>`
    + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 1.02)}" ${stroke(weight, color)}/>`;
}

/** One small oak leaf along a direction (a lobed outline and a centre line), as path data. */
function oakLeaf(x, y, ang, len) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`;
  const w = len * 0.32;
  // three lobes a side
  let d = `M${P(0, 0)}`;
  for (const [u, v] of [[0.2, 0.6], [0.4, 0.9], [0.6, 0.75], [0.8, 0.55], [1, 0]]) d += `Q${P(u * len - len * 0.12, v * w * 1.25)} ${P(u * len, v * w)}`;
  for (const [u, v] of [[0.8, -0.55], [0.6, -0.75], [0.4, -0.9], [0.2, -0.6], [0, 0]]) d += `Q${P(u * len + len * 0.12, v * w * 1.25)} ${P(u * len, v * w)}`;
  return d + `M${P(0, 0)}L${P(len * 0.85, 0)}`;
}
/** An acorn: a cup and a nut, hanging along a direction, as path data. */
function acornPath(x, y, ang, size) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`;
  const w = size * 0.36;
  return `M${P(0, -w)}Q${P(size * 0.15, -w * 1.1)} ${P(size * 0.35, -w)}L${P(size * 0.35, w)}Q${P(size * 0.15, w * 1.1)} ${P(0, w)}Z`
    + `M${P(size * 0.35, -w * 0.85)}Q${P(size * 0.95, -w * 0.9)} ${P(size, 0)}Q${P(size * 0.95, w * 0.9)} ${P(size * 0.35, w * 0.85)}`
    + `M${P(size * 0.1, -w * 0.9)}L${P(size * 0.1, w * 0.9)}M${P(size * 0.22, -w)}L${P(size * 0.22, w)}`;
}

/** The vine along one straight run, from (x0,y0) to (x1,y1), centred in a band `band` wide. */
function vineRun(x0, y0, x1, y1, band, seed) {
  const len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0);
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (u, v) => [x0 + u * c - v * s, y0 + u * s + v * c];
  const period = band * 2.4, amp = band * 0.16;
  let stem = "", leaves = "", acorns = "";
  const steps = Math.max(8, Math.round(len / 3));
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * len, [x, y] = P(u, amp * Math.sin((u / period) * Math.PI * 2));
    stem += `${i ? "L" : "M"}${f(x)} ${f(y)}`;
  }
  const n = Math.floor(len / period);
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) * period + (len - n * period) / 2;
    const side = k % 2 ? 1 : -1;
    const [x, y] = P(u, amp * Math.sin((u / period) * Math.PI * 2));
    if ((k + seed) % 4 === 3) acorns += acornPath(x, y, ang + side * 1.25, band * 0.34);
    else leaves += oakLeaf(x, y, ang + side * 0.95 + (side < 0 ? 0 : 0.2), band * 0.42);
  }
  return { stem, leaves, acorns };
}

/**
 * The woven border around the whole tapestry: two hairlines with the vine between them, and a
 * rosette medallion in each corner (the same four on every tree). `band` is the border's width:
 * 28 on a desktop, 12 on a phone, where only the hairlines and the stem are drawn.
 */
export function border(w, h, band, { inset = band * 0.5, thin = false } = {}) {
  const o = inset, i = inset + band;
  const lines = `<rect x="${f(o)}" y="${f(o)}" width="${f(w - 2 * o)}" height="${f(h - 2 * o)}" ${stroke(LINE.branch)}/>`
    + `<rect x="${f(i)}" y="${f(i)}" width="${f(w - 2 * i)}" height="${f(h - 2 * i)}" ${stroke(LINE.branch)}/>`;
  const m = o + band / 2, r = band * 0.95;
  const runs = [[m + r, m, w - m - r, m], [w - m, m + r, w - m, h - m - r], [w - m - r, h - m, m + r, h - m], [m, h - m - r, m, m + r]]
    .map(([a, b, c, d], k) => vineRun(a, b, c, d, band, k));
  const stem = runs.map((x) => x.stem).join("");
  const detail = thin ? "" : `<path d="${runs.map((x) => x.leaves).join("")}" ${stroke(LINE.fine)}/>`
    + `<path d="${runs.map((x) => x.acorns).join("")}" ${stroke(LINE.fine)}/>`;
  const corners = [[m, m], [w - m, m], [w - m, h - m], [m, h - m]]
    .map(([x, y]) => (thin ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.6)}" fill="${PAPER}" ${stroke(LINE.branch)}/>` : rosette("hubricon-corner", r, { cx: x, cy: y, rings: 4 }))).join("");
  return `<g class="tp-border">${lines}<path d="${stem}" ${stroke(thin ? LINE.fine : LINE.branch)}/>${detail}${corners}</g>`;
}

/** A banner with curled ends, its middle on (cx, y), `w` long and `hgt` tall, paper-filled. */
export function banner(cx, y, w, hgt, { notch = false } = {}) {
  const x0 = cx - w / 2, x1 = cx + w / 2, t = y - hgt / 2, b = y + hgt / 2;
  if (notch) {
    // a name strip: a hairline edge, both ends cut to a shallow notch
    const n = hgt * 0.32;
    return `<path d="M${f(x0)} ${f(t)}L${f(x1)} ${f(t)}L${f(x1 - n)} ${f(y)}L${f(x1)} ${f(b)}L${f(x0)} ${f(b)}L${f(x0 + n)} ${f(y)}Z" fill="${PAPER}" ${stroke(LINE.fine)}/>`;
  }
  const c = hgt * 0.7;
  const body = `M${f(x0)} ${f(t)}Q${f(cx)} ${f(t - hgt * 0.12)} ${f(x1)} ${f(t)}L${f(x1)} ${f(b)}Q${f(cx)} ${f(b - hgt * 0.12)} ${f(x0)} ${f(b)}Z`;
  const curl = (x, dir) => `M${f(x)} ${f(t)}C${f(x + dir * c)} ${f(t - c * 0.2)} ${f(x + dir * c * 1.1)} ${f(b + c * 0.25)} ${f(x + dir * c * 0.35)} ${f(b + c * 0.3)}`
    + `C${f(x)} ${f(b + c * 0.3)} ${f(x + dir * c * 0.05)} ${f(b - c * 0.15)} ${f(x + dir * c * 0.35)} ${f(b - c * 0.1)}`;
  const tails = `M${f(x0)} ${f(b)}L${f(x0 - c * 0.9)} ${f(b + c * 0.35)}L${f(x0 - c * 0.55)} ${f(y + hgt * 0.1)}L${f(x0 - c * 0.95)} ${f(t + hgt * 0.15)}L${f(x0)} ${f(t + hgt * 0.2)}`
    + `M${f(x1)} ${f(b)}L${f(x1 + c * 0.9)} ${f(b + c * 0.35)}L${f(x1 + c * 0.55)} ${f(y + hgt * 0.1)}L${f(x1 + c * 0.95)} ${f(t + hgt * 0.15)}L${f(x1)} ${f(t + hgt * 0.2)}`;
  return `<path d="${tails}" fill="${PAPER}" ${stroke(LINE.branch)}/><path d="${body}" fill="${PAPER}" ${stroke(LINE.branch)}/>`
    + `<path d="${curl(x0, -1)}${curl(x1, 1)}" ${stroke(LINE.fine)}/>`;
}

/**
 * The title scroll: the business name in display capitals, and the span of its records under it.
 * `sub` is the span's size; by default it keeps its old share of the name's (0.42), and a small
 * scroll passes a larger one so the span still reads.
 */
export function titleScroll(cx, y, name, sub, { size = 22, sub: ss = size * 0.42 } = {}) {
  const w = Math.max(name.length * size * 0.72, sub.length * ss * 1.07) + size * 2.2, hgt = Math.max(size * 2.6, 2 * (size * 0.45 + ss * 1.25));
  return `<g class="tp-title">${banner(cx, y, w, hgt)}`
    + `<text x="${f(cx)}" y="${f(y - size * 0.05)}" text-anchor="middle" font-family="var(--font-display)" font-size="${f(size)}" letter-spacing="${f(size * 0.08)}" fill="${INK}">${esc(name.toUpperCase())}</text>`
    + `<text x="${f(cx)}" y="${f(y + size * 0.45 + ss * 0.95)}" text-anchor="middle" font-family="var(--font-mono)" font-size="${f(ss)}" letter-spacing="${f(ss * 0.19)}" fill="var(--ink-3, #636b7a)">${esc(sub)}</text></g>`;
}

export const MOTTO = "BOLD ENOUGH TO SAY IT FIRST";
/** The motto ribbon at the foot of the tapestry. */
export function mottoRibbon(cx, y, size = 11) {
  const w = MOTTO.length * size * 0.66 + size * 3, hgt = size * 2.3;
  return `<g class="tp-motto">${banner(cx, y, w, hgt)}<text x="${f(cx)}" y="${f(y + size * 0.36)}" text-anchor="middle" font-family="var(--font-mono)" font-size="${f(size)}" letter-spacing="${f(size * 0.14)}" fill="${INK}">${MOTTO}</text></g>`;
}
