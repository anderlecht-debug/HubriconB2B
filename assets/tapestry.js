/**
 * The Tapestry's fixed ornaments (docs/history/SPEC.md sections 9.3 and 10.2), drawn once, here, so
 * the border, the corners, the title scroll and the motto ribbon are the same on every tree: the
 * owner's home, the sample on hubricon.com and each small tree in the Forest. Everything is ink
 * line work on paper: no fills but paper, no gradients, no shadows.
 *
 *   rosette(seed, r, opts)          a guilloché rosette; the same seed always draws the same one
 *   border(w, h, band)              the woven border: an oak vine with acorns between double rules,
 *                                   and a rosette medallion in each corner
 *   titleScroll(cx, y, name, sub)   the ribbon at the top, folding back into swallowtails
 *   mottoRibbon(cx, y, size)        "BOLD ENOUGH TO SAY IT FIRST" at the bottom
 *
 * Each returns an SVG fragment (a string). Sizes are in the drawing's own units; strokes do not
 * scale with zoom (vector-effect), so a hairline stays a hairline.
 */

const f = (n) => (Math.round(n * 10) / 10).toString();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const NS = 'vector-effect="non-scaling-stroke"';
export const INK = "var(--ink, #0a0e17)";
export const PAPER = "var(--paper, #f3f4f6)";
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
export function rosette(seed, r, { cx = 0, cy = 0, rings, weight = FINE, color = INK, paper = true, steps = 160 } = {}) {
  const g = rng(seed);
  const petals = 6 + Math.floor(g() * 13);           // 6 to 18 petals
  const n = rings ?? 3 + Math.floor(g() * 4);          // 3 to 6 rings
  const twist = g() * Math.PI * 2, lean = 0.6 + g() * 1.4, depth = 0.08 + g() * 0.1;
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

/** One small oak leaf along a direction (three lobes a side and a centre line), as path data. */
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
/** A plain pointed leaf with a centre line, for a border too narrow to carry lobes. */
function plainLeaf(x, y, ang, len) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`;
  const w = len * 0.3;
  return `M${P(0, 0)}Q${P(len * 0.42, w * 1.4)} ${P(len, 0)}Q${P(len * 0.42, -w * 1.4)} ${P(0, 0)}M${P(len * 0.12, 0)}L${P(len * 0.7, 0)}`;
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
/** A tendril: out from the stem along `ang`, then a curl of a turn and a bit, closing in on itself. */
function tendril(x, y, ang, r, turn) {
  const cx = x + Math.cos(ang) * r * 1.5, cy = y + Math.sin(ang) * r * 1.5;
  let d = `M${f(x)} ${f(y)}`;
  for (let k = 0; k <= 12; k++) {
    const t = k / 12, a = ang + Math.PI + turn * t * Math.PI * 2.3, rr = r * (1 - 0.7 * t);
    d += `L${f(cx + Math.cos(a) * rr)} ${f(cy + Math.sin(a) * rr)}`;
  }
  return d;
}

/**
 * The vine along one straight run, from (x0,y0) to (x1,y1), centred in a band `band` wide: a stem that winds in
 * shallow waves (one smooth curve per half wave), a leaf at each crest pointing outward and on toward the run's end,
 * and, in the full form, an acorn in place of every fifth leaf and a tendril curling off each crossing between.
 */
function vineRun(x0, y0, x1, y1, band, seed, { thin }) {
  const len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0);
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (u, v) => [x0 + u * c - v * s, y0 + u * s + v * c];
  const at = (u, v) => P(u, v).map(f).join(" ");
  const half = band * (thin ? 1 : 0.85), amp = band * 0.13;
  const n = Math.max(2, Math.floor(len / half)), lead = (len - n * half) / 2;
  // a quadratic per half wave, its control twice the crest's height off the line, so the crest sits at `amp`
  let stem = `M${at(0, 0)}L${at(lead, 0)}Q${at(lead + half / 2, -2 * amp)} ${at(lead + half, 0)}`;
  for (let k = 1; k < n; k++) stem += `T${at(lead + half * (k + 1), 0)}`;
  stem += `L${at(len, 0)}`;
  let leaves = "", acorns = "", curls = "";
  // the full form's leaves are lobed oak leaves; the thin form's, plain ones, which read the same from far off
  const lobed = !thin, L = band * (lobed ? 0.4 : 0.42);
  for (let k = 0; k < n; k++) {
    const side = k % 2 ? 1 : -1, u = lead + half * (k + 0.5), [x, y] = P(u, side * amp);
    // the leaf leans on toward the run's end, as a vine's leaves do along its growth
    const a = ang + side * 0.8;
    if (!thin && (k + seed) % 5 === 2) acorns += acornPath(x, y, ang + side * 1.25, band * 0.34);
    else leaves += (lobed ? oakLeaf : plainLeaf)(x, y, a, L);
    if (!thin && k < n - 1) {
      // a tendril off the crossing, on the side the stem is turning away from
      const [tx, ty] = P(lead + half * (k + 1), 0);
      curls += tendril(tx, ty, ang - side * 1.1, band * 0.09, -side);
    }
  }
  return { stem, leaves, acorns, curls };
}

/**
 * The woven border around the whole tapestry: double rules on each side, the vine between them, and a rosette
 * medallion in each corner (the same four on every tree). `band` is the border's width: 28 on a desktop, 12 on a
 * phone. The thin form (far away, and on a phone) keeps the rules, the stem, the leaves and smaller rosettes;
 * the full form adds the acorns, the tendrils and a double stem.
 */
export function border(w, h, band, { inset = band * 0.5, thin = false } = {}) {
  const o = inset, i = inset + band, gap = Math.max(1.8, band * 0.1);
  const box = (k, wt) => `<rect x="${f(k)}" y="${f(k)}" width="${f(w - 2 * k)}" height="${f(h - 2 * k)}" ${stroke(wt)}/>`;
  const lines = box(o, thin ? LINE.branch : LINE.trunk) + box(o + gap, LINE.fine) + (thin ? "" : box(i - gap, LINE.fine)) + box(i, LINE.branch);
  const m = o + band / 2, r = band * (thin ? 0.72 : 0.95), e = r + band * 0.15;
  const runs = [[m + e, m, w - m - e, m], [w - m, m + e, w - m, h - m - e], [w - m - e, h - m, m + e, h - m], [m, h - m - e, m, m + e]]
    .map(([a, b, c, d], k) => vineRun(a, b, c, d, band, k, { thin }));
  const all = (key) => runs.map((x) => x[key]).join("");
  const leafy = `<path d="${all("leaves")}" fill="${PAPER}" ${stroke(LINE.fine).replace('fill="none" ', "")}/>`;
  const detail = thin ? leafy : `<path d="${all("curls")}" ${stroke(LINE.fine)}/>${leafy}<path d="${all("acorns")}" fill="${PAPER}" ${stroke(LINE.fine).replace('fill="none" ', "")}/>`;
  const corners = [[m, m], [w - m, m], [w - m, h - m], [m, h - m]]
    .map(([x, y]) => rosette("hubricon-corner", r, { cx: x, cy: y, rings: thin ? 3 : 4, steps: thin ? 72 : 160 })).join("");
  return `<g class="tp-border">${lines}<path d="${all("stem")}" ${stroke(thin ? LINE.fine : LINE.branch)}/>${detail}${corners}</g>`;
}

/**
 * A banner, its middle on (cx, y), `w` long and `hgt` tall, paper-filled. The name strips are the notched kind. The
 * title and the motto are a ribbon: a panel with a fine rule inside its edge, and at each end the ribbon folding back
 * behind it, its underside shaded, and running out lower as a swallowtail.
 */
export function banner(cx, y, w, hgt, { notch = false } = {}) {
  const x0 = cx - w / 2, x1 = cx + w / 2, t = y - hgt / 2, b = y + hgt / 2;
  if (notch) {
    // a name strip: a hairline edge, both ends cut to a shallow notch
    const n = hgt * 0.32;
    return `<path d="M${f(x0)} ${f(t)}L${f(x1)} ${f(t)}L${f(x1 - n)} ${f(y)}L${f(x1)} ${f(b)}L${f(x0)} ${f(b)}L${f(x0 + n)} ${f(y)}Z" fill="${PAPER}" ${stroke(LINE.fine)}/>`;
  }
  const sag = hgt * 0.1, drop = hgt * 0.42, th = hgt * 0.78, out = hgt * 0.95, notchD = th * 0.42, fold = hgt * 0.34;
  const fill = (wt) => `fill="${PAPER}" ${stroke(wt).replace('fill="none" ', "")}`;
  let tails = "", folds = "", shade = "";
  for (const dir of [-1, 1]) {
    const xe = dir < 0 ? x0 : x1, tt = t + drop, tb = tt + th;
    const xi = xe - dir * hgt * 0.3, xo = xe + dir * out;
    // the tail, from under the panel out to its swallowtail
    tails += `M${f(xi)} ${f(tt)}L${f(xo)} ${f(tt)}L${f(xo - dir * notchD)} ${f((tt + tb) / 2)}L${f(xo)} ${f(tb)}L${f(xi)} ${f(tb)}Z`;
    // the fold: the ribbon turning back under the panel's end, between its lower corner and the tail
    folds += `M${f(xe)} ${f(b)}L${f(xe + dir * fold)} ${f(tb)}L${f(xe)} ${f(tb)}Z`;
    for (let k = 1; k <= 3; k++) {
      const q = k / 4, ya = b + (tb - b) * q;
      shade += `M${f(xe)} ${f(ya)}L${f(xe + dir * fold * q)} ${f(ya)}`;
    }
  }
  const edge = (k) => `M${f(x0 + k)} ${f(t + k)}Q${f(cx)} ${f(t + k - sag)} ${f(x1 - k)} ${f(t + k)}L${f(x1 - k)} ${f(b - k)}Q${f(cx)} ${f(b - k - sag)} ${f(x0 + k)} ${f(b - k)}Z`;
  const rule = Math.min(3, hgt * 0.1);
  return `<path d="${tails}" ${fill(LINE.branch)}/><path d="${folds}" ${fill(LINE.branch)}/><path d="${shade}" ${stroke(LINE.fine)}/>`
    + `<path d="${edge(0)}" ${fill(LINE.branch)}/><path d="${edge(rule)}" ${stroke(LINE.fine)}/>`;
}

/**
 * The title scroll: the business name in display capitals, and the span of its records under it.
 * `sub` is the span's size; by default it keeps its old share of the name's (0.42), and a small
 * scroll passes a larger one so the span still reads.
 */
export function titleScroll(cx, y, name, sub, { size = 22, sub: ss = size * 0.42 } = {}) {
  const w = Math.max(name.length * size * 0.72, sub.length * ss * 1.07) + size * 2.2, hgt = Math.max(size * 2.6, 2 * (size * 0.45 + ss * 1.25)) + 8;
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
