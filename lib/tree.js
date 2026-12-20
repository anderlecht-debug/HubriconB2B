/**
 * The Tapestry (docs/history/SPEC.md section 10.2): the client's business drawn as an old oak in
 * banknote engraving. A pure function of the tree lib/tree_data.js reads from the client's own files:
 * the same data always draws the same SVG, and an account keeps its place from one visit to the next.
 * No charting library; ink lines on paper, the second neutral for what the owner still pays for
 * elsewhere, and one blue thread for the money.
 *
 *   drawTapestry(tree, { level, width, height, phone, view }) -> "<svg ...>"
 *   treeList(tree) -> the same accounts as a plain list, each state in words (screen readers)
 *   LEVELS: far (bold lines, the largest names), middle (hatching on trunk and roots, more names,
 *           medallions, acorns, buds, plaques), close (the full engraving, every name)
 *
 * view is the camera: { x, y, zoom } in the drawing's units; text and line weights are set for the
 * screen, so a name is 15px at any zoom (13px on a phone) and a hairline stays a hairline.
 */
import { BLUE, INK, LINE, NS, PAPER, banner, border, hash, mottoRibbon, rng, rosette, stroke, titleScroll } from "../assets/tapestry.js";
import { PER_LIMB } from "./tree_data.js";
import { rosette as sealRosette } from "./rosette.js";
import { PULSE_S } from "./motion.js";

export const LEVELS = ["far", "middle", "close"];
/** How far the close level zooms in on a desktop: a leaf is about 20px long there. */
export const CLOSE_ZOOM = 2.4;
/** How far the owner may zoom the camera in, and the at-rest pulse's dash, in hundredths of its path. */
export const ZOOM_MAX = 4;
// the dash rests 2 hundredths before its path's start and ends 2 past its end, so its round cap never shows a dot there
const RISE_DASH = 16, RISE_REST = 18;
/**
 * The level of detail a camera at `zoom` shows (section 9.4): Home opens on the middle level on a laptop and the
 * far level on a phone; the phone reaches the middle at 1.6 times, and both reach the close level at 1.8 times.
 */
export function levelAt(zoom, { phone = false } = {}) {
  if (zoom >= 1.8) return "close";
  return phone && zoom < 1.6 ? "far" : "middle";
}
const GREY = "var(--ink-4, #9aa1ae)", INK3 = "var(--ink-3, #636b7a)", RULE2 = "var(--rule-2, #d3cfc4)";
const f = (n) => (Math.round(n * 10) / 10).toString();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const DEG = Math.PI / 180;

// ------------------------------------------------------------------------------ curves --
const cubic = (p0, p1, p2, p3) => ({
  at: (t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; },
  tan: (t) => { const u = 1 - t; const x = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]); const y = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]); const l = Math.hypot(x, y) || 1; return [x / l, y / l]; },
});
const quad = (p0, p1, p2) => cubic(p0, [p0[0] + (2 / 3) * (p1[0] - p0[0]), p0[1] + (2 / 3) * (p1[1] - p0[1])], [p2[0] + (2 / 3) * (p1[0] - p2[0]), p2[1] + (2 / 3) * (p1[1] - p2[1])], p2);
const poly = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${f(x)} ${f(y)}`).join("");
/** A polyline as a run of short strokes, `on` long and `off` apart along it, from its start. */
function stitches(pts, on, off) {
  let d = "", pen = true, left = on, at = pts[0];
  if (pen && at) d += `M${f(at[0])} ${f(at[1])}`;
  for (let i = 1; i < pts.length; i++) {
    let [x0, y0] = at;
    const [x1, y1] = pts[i];
    let seg = Math.hypot(x1 - x0, y1 - y0);
    while (seg > 0) {
      const step = Math.min(left, seg), u = step / seg, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
      if (pen) d += `L${f(x)} ${f(y)}`;
      seg -= step; left -= step; x0 = x; y0 = y;
      if (left <= 1e-9) { pen = !pen; left = pen ? on : off; if (pen) d += `M${f(x)} ${f(y)}`; }
    }
    at = pts[i];
  }
  return d;
}

/**
 * A ribbon along a curve: its outline, and engraved lines that run its length. width(t) is the
 * half-width. Lines crowd on the side away from the light (upper left); a frayed ribbon's lines
 * spread and break toward the tip; a sooted one is cross-hatched over its outer part.
 */
function ribbon(c, width, { steps = 40, lines = 0, waves = 0, fray = 0, soot = 0, blunt = false, seed = 1, from = 0 } = {}) {
  const pts = [], left = [], right = [];
  for (let i = 0; i <= steps; i++) {
    const t = from + ((1 - from) * i) / steps, p = c.at(t), d = c.tan(t), n = [-d[1], d[0]];
    const w = width(t);
    // sh: how squarely the left edge (p + n·w) faces away from the light; below zero, the right edge does
    pts.push({ t, p, d, n, w, sh: n[0] * AWAY[0] + n[1] * AWAY[1] });
    left.push([p[0] + n[0] * w, p[1] + n[1] * w]);
    right.push([p[0] - n[0] * w, p[1] - n[1] * w]);
  }
  const tip = pts[pts.length - 1];
  const end = (q) => `M${f(q[0][0])} ${f(q[0][1])}`;
  const outline = poly(left) + poly(right) + (blunt ? `${end([left[left.length - 1]])}L${f(right[right.length - 1][0])} ${f(right[right.length - 1][1])}` : "");
  // which side faces away from the light: the normal pointing down and right
  const shadeSign = Math.sign(pts[Math.floor(steps / 2)].n[0] + pts[Math.floor(steps / 2)].n[1]) || 1;
  // the engraved lines inside the ribbon, each a run of points, so a caller can cut them where the ribbon joins another
  const inner = [];
  const g = rng(seed);
  if (lines > 0) {
    const offs = [];
    for (let k = 0; k < lines; k++) offs.push(-0.8 + (1.6 * (k + 0.5)) / lines);
    // the shaded side: one more line between each pair there
    for (let k = 0; k < lines - 1; k++) { const m = (offs[k] + offs[k + 1]) / 2; if (Math.sign(m) === shadeSign) offs.push(m); }
    for (const o of offs) {
      let run = null;
      for (const q of pts) {
        const spread = fray && q.t > 1 - fray ? 1 + ((q.t - (1 - fray)) / fray) * 1.1 : 1;
        const gap = fray && q.t > 1 - fray * 0.8 && g() < 0.28;
        const oo = clamp(o * spread, -1.15, 1.15);
        if (gap) { if (run && run.length > 1) inner.push(run); run = null; continue; }
        (run ??= []).push([q.p[0] + q.n[0] * q.w * oo, q.p[1] + q.n[1] * q.w * oo]);
      }
      if (run && run.length > 1) inner.push(run);
    }
  }
  if (waves > 0) {
    // the guilloché: two families of fine waves that interlock
    for (let k = 0; k < waves; k++) {
      const o = -0.75 + (1.5 * k) / Math.max(1, waves - 1);
      for (const sgn of [1, -1]) {
        inner.push(pts.map((q) => {
          const oo = clamp(o + sgn * 0.16 * Math.sin(q.t * 46 + k * 0.9), -0.95, 0.95);
          return [q.p[0] + q.n[0] * q.w * oo, q.p[1] + q.n[1] * q.w * oo];
        }));
      }
    }
  }
  const hatch = inner.map(poly).join("");
  let sooted = "";
  if (soot) {
    // cross-hatching from the tip inward over the outer part
    for (const q of pts) {
      if (q.t < 1 - soot) continue;
      const a = [q.p[0] + q.n[0] * q.w, q.p[1] + q.n[1] * q.w], b = [q.p[0] - q.n[0] * q.w, q.p[1] - q.n[1] * q.w];
      const s = 0.9;
      sooted += `M${f(a[0] - q.d[0] * s)} ${f(a[1] - q.d[1] * s)}L${f(b[0] + q.d[0] * s)} ${f(b[1] + q.d[1] * s)}`
        + `M${f(a[0] + q.d[0] * s)} ${f(a[1] + q.d[1] * s)}L${f(b[0] - q.d[0] * s)} ${f(b[1] - q.d[1] * s)}`;
    }
  }
  return { outline, hatch, inner, sooted, tip, pts, left, right, blunt, shape: boxed([...left, ...[...right].reverse()]) };
}

// ----------------------------------------------------------------------- one silhouette --
// The tree is one shape, as a tree is: where a branch leaves its limb, a limb the trunk or a root the trunk's foot,
// neither outline runs through the other. Each part is a closed shape; a line is drawn only where it lies outside
// the shapes it joins, cut at the point it meets them. Nothing is filled: it is all still ink line on paper.

/** The light comes from the upper left (section 10.2), so the side of anything that faces down and right is in shade. */
const AWAY = [0.6, 0.8];
/** A closed shape's points, with the box they fit in. */
function boxed(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  pts.box = [x0, y0, x1, y1];
  return pts;
}
/** True when point p lies inside the closed shape. */
function inside(shape, p) {
  const [x, y] = p, b = shape.box;
  if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return false;
  let hit = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [xi, yi] = shape[i], [xj, yj] = shape[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
/** The runs of a line that lie outside every one of the shapes, each cut where the line meets a shape. */
function clear(line, shapes) {
  if (!shapes.length) return line.length > 1 ? [line] : [];
  const hid = (p) => shapes.some((s) => inside(s, p));
  const runs = [];
  let run = null, prev = null, was = false;
  for (const p of line) {
    const h = hid(p);
    if (prev && h !== was) {
      let a = prev, b = p;
      for (let i = 0; i < 7; i++) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (hid(m) === was) a = m; else b = m; }
      const cut = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (was) run = [cut]; else { run.push(cut); if (run.length > 1) runs.push(run); run = null; }
    }
    if (!h) (run ??= []).push(p);
    prev = p; was = h;
  }
  if (run && run.length > 1) runs.push(run);
  return runs;
}
const runsD = (runs) => runs.map(poly).join("");
/**
 * A ribbon's two edges as the engraver cuts them: the edge that faces the light a lighter line, the edge in shade a
 * heavier one. Returns the two as runs of points, the run that starts at the ribbon's base first.
 */
function edges(rb) {
  const lit = [], shade = [];
  for (const [side, sgn] of [[rb.left, 1], [rb.right, -1]]) {
    let run = null, dark = null;
    side.forEach((p, i) => {
      const d = rb.pts[i].sh * sgn > 0.1;
      if (run && d !== dark) { run.push(p); (dark ? shade : lit).push(run); run = null; }
      (run ??= []).push(p);
      dark = d;
    });
    if (run && run.length > 1) (dark ? shade : lit).push(run);
  }
  const first = (runs) => runs.sort((a, b) => (b[0] === rb.left[0] || b[0] === rb.right[0] ? 1 : 0) - (a[0] === rb.left[0] || a[0] === rb.right[0] ? 1 : 0));
  return { lit: first(lit), shade: first(shade) };
}
/**
 * The lines that give a ribbon its roundness: one just inside the shaded edge, then `n` more stepping toward the
 * middle, each shorter than the last. They follow the form, keep to whichever side faces away from the light, and
 * lift where neither does. `inset` is how far inside the edge the first lies, in the drawing's units.
 */
function formLines(pts, { inset = 1.7, n = 0, min = 2.6 } = {}) {
  const out = [];
  const rows = [{ off: (q) => 1 - inset / q.w, need: 0.16, a: 0, b: 1, min }];
  for (let k = 0; k < n; k++) rows.push({ off: () => 0.66 - (0.56 * k) / Math.max(1, n), need: 0.3 + 0.1 * k, a: 0.03 + 0.05 * k, b: 0.9 - 0.11 * k, min: min * 1.5 });
  for (const row of rows) {
    let run = null;
    for (const q of pts) {
      if (Math.abs(q.sh) < row.need || q.w < row.min || q.t < row.a || q.t > row.b) { if (run && run.length > 1) out.push(run); run = null; continue; }
      const o = Math.sign(q.sh) * row.off(q);
      (run ??= []).push([q.p[0] + q.n[0] * q.w * o, q.p[1] + q.n[1] * q.w * o]);
    }
    if (run && run.length > 1) out.push(run);
  }
  return out;
}

/** A small inward curl at a tip, as a spiral; an open one droops instead of closing. */
function curl(p, d, turn, r0, { open = false } = {}) {
  let a = Math.atan2(d[1], d[0]), r = r0, x = p[0], y = p[1];
  let s = `M${f(x)} ${f(y)}`;
  const n = open ? 9 : 22;
  for (let i = 0; i < n; i++) {
    a += turn * (open ? 0.16 : 0.32);
    r *= open ? 0.97 : 0.9;
    x += Math.cos(a) * r * 0.32; y += Math.sin(a) * r * 0.32 + (open ? r * 0.06 : 0);
    s += `L${f(x)} ${f(y)}`;
  }
  return s;
}

/**
 * A pointed oval leaf on a stalk point, along angle a: outline, centre line and three hatch strokes; or, with shade,
 * a line along the half that faces away from the light, so the leaf turns. Each part starts at a point of its own
 * (so the motion code can lift any one out) and steps on from there, which keeps a crown of leaves light.
 */
function leaf(x, y, a, len, { hatch = true, rib = hatch, shade = false } = {}) {
  const c = Math.cos(a), s = Math.sin(a), w = len * 0.3, tenth = (v) => Math.round(v * 10) / 10;
  const P = (u, v) => [tenth(x + u * c - v * s), tenth(y + u * s + v * c)];
  const at = (p) => `${f(p[0])} ${f(p[1])}`, by = (p, from) => `${f(tenth(p[0] - from[0]))} ${f(tenth(p[1] - from[1]))}`;
  const o = P(0, 0), tip = P(len, 0);
  let d = `M${at(o)}q${by(P(len * 0.45, w * 1.35), o)} ${by(tip, o)}q${by(P(len * 0.45, -w * 1.35), tip)} ${by(o, tip)}`;
  const line = (p, q) => `M${at(p)}l${by(q, p)}`;
  if (rib) d += line(P(len * 0.08, 0), P(len * 0.88, 0));
  if (hatch) for (const u of [0.3, 0.5, 0.7]) d += line(P(len * u, 0), P(len * (u + 0.1), w * 0.75));
  if (shade) {
    const h = Math.sign(-s * AWAY[0] + c * AWAY[1]) || 1, p0 = P(len * 0.2, h * w * 0.38);
    d += `M${at(p0)}q${by(P(len * 0.48, h * w * 0.98), p0)} ${by(P(len * 0.8, h * w * 0.34), p0)}`;
  }
  return d.replace(/ -/g, "-");
}

/**
 * A mass of leaves as an engraver draws one seen from far off. Its edge is a run of small rounded leaves of uneven
 * size round a centre, on a rim that swells and dips, with a notch between each leaf. Its shading hugs the edge on the
 * side away from the light, in curved lines that shorten as they go in, with a few leaf strokes inside; the side the
 * light falls on stays paper. The edge is written in relative steps, which keeps a crown of them light.
 */
function mass(x, y, r, seed, { phone = false } = {}) {
  const g = rng(seed), n = Math.max(8, Math.round((2 * Math.PI * r) / 9.5)), turn = g() * 6.3, p1 = g() * 6.3, p2 = g() * 6.3;
  const tenth = (v) => Math.round(v * 10) / 10;
  // the rim: never a circle
  const rim = (a) => r * (1 + 0.09 * Math.sin(3 * a + p1) + 0.05 * Math.sin(5 * a + p2));
  const at = (a, k) => [x + rim(a) * k * Math.cos(a), y + rim(a) * k * Math.sin(a)];
  // uneven leaves: each a share of the way round, some wide and some narrow
  const share = Array.from({ length: n }, () => 0.65 + 0.7 * g()), whole = share.reduce((m, v) => m + v, 0);
  const v0 = at(turn, 0.86);
  let px = tenth(v0[0]), py = tenth(v0[1]), d = `M${f(px)} ${f(py)}`, a0 = turn;
  const by = (q) => `${f(tenth(q[0] - px))} ${f(tenth(q[1] - py))}`;
  for (let j = 0; j < n; j++) {
    const D = (share[j] / whole) * 2 * Math.PI, out = 1.06 + 0.1 * g() + 0.05 * share[j], back = j === n - 1 ? 0.86 : 0.8 + 0.1 * g();
    const e = at(a0 + D, back);
    d += `c${by(at(a0 + D * 0.06, out))} ${by(at(a0 + D * 0.94, out))} ${by(e)}`;
    px = tenth(px + tenth(e[0] - px)); py = tenth(py + tenth(e[1] - py));
    a0 += D;
  }
  // the shading: short strokes in from the rim on the side away from the light, longest where it faces the light
  // least and dying away round either side, so each mass turns; the side the light falls on stays paper
  const lit = Math.atan2(AWAY[1], AWAY[0]), span = 1.35, gap = phone ? 3.4 : 3;
  const count = Math.round((2 * span * r) / gap);
  for (let i = 0; i <= count; i++) {
    const u = -1 + (2 * i) / count, a = lit + u * span + 0.05 * (g() - 0.5), fall = Math.cos((u * Math.PI) / 2) ** 1.5;
    const k0 = 0.8 + 0.04 * g(), k1 = k0 - (0.12 + 0.3 * fall) * (0.8 + 0.4 * g());
    if (k0 - k1 < 0.06) continue;
    const q0 = at(a, k0), q1 = at(a + 0.04, k1);
    // each stroke starts on a whole unit (under half a pixel off, far away), which keeps a crown of them light
    const s0 = [Math.round(q0[0]), Math.round(q0[1])];
    d += `M${s0[0]} ${s0[1]}l${f(tenth(q1[0] - s0[0]))} ${f(tenth(q1[1] - s0[1]))}`;
  }
  return d.replace(/ -/g, "-");
}

// ------------------------------------------------------------------------------ layout --
/** Where everything sits, for a canvas of w by h. Fixed proportions from section 10.2's table. */
export function layout(tree, { width: W = 1440, height: H = 1000, phone = false, ground = null } = {}) {
  const band = phone ? 12 : 28, inset = phone ? 6 : 14;
  const x0 = inset + band, x1 = W - x0, y0 = x0, y1 = H - x0;
  const top = y0 + (phone ? 64 : 74), bottom = y1 - (phone ? 30 : 40);
  const areaH = bottom - top;
  // ground: where the ground lies, as a share of the height (a tree with one root needs less below it)
  const yg = top + (ground ?? (phone ? 0.72 : 0.7)) * areaH;
  const cx = W / 2;
  const n = tree.accounts.length, small = n < 20;
  const tw0 = W * (phone ? 0.14 : 0.09) * (small ? 2 / 3 : 1);
  const crownW = W * (phone ? 0.84 : 0.8);
  const a = crownW / 2, crownTop = top + (phone ? 6 : 12);
  const cy = yg - (phone ? 0.16 : 0.13) * areaH;
  const b = cy - crownTop;
  const L = n === 0 ? 0 : Math.max(1, Math.ceil(Math.max(...Object.values(tree.places).map((p) => p.limb * PER_LIMB + p.slot + 1), 1) / PER_LIMB));
  const firstLimb = yg - (phone ? 0.18 : 0.2) * areaH;
  const topLimb = cy - b * (phone ? 0.32 : 0.22);
  const hw = (y) => (y >= firstLimb ? tw0 / 2 - ((yg - y) / (yg - firstLimb)) * (tw0 / 4) : (tw0 / 4) * (1 - 0.45 * clamp((firstLimb - y) / (firstLimb - topLimb + 1), 0, 1)));
  // sectors, left to right: the even limbs from the outside in, then the odd ones from the inside out
  const order = [...Array(L).keys()].filter((k) => k % 2 === 0).concat([...Array(L).keys()].filter((k) => k % 2 === 1).reverse());
  const [lo, hi] = phone ? [36, 144] : [22, 158];
  const reach = small ? 0.5 : phone ? 0.58 : 0.6;
  const limbs = [];
  for (let k = 0; k < L; k++) {
    const pos = order.indexOf(k);
    const phi = (L === 1 ? 90 : hi - (pos * (hi - lo)) / (L - 1)) * DEG;
    const ys = L === 1 ? firstLimb : firstLimb - (k * (firstLimb - topLimb)) / (L - 1);
    const side = Math.abs(Math.cos(phi)) < 0.05 ? (k % 2 ? 1 : -1) : Math.sign(Math.cos(phi));
    const S = [cx + side * hw(ys) * 0.7, ys];
    const r = reach * (1 + 0.25 * Math.sin(phi) ** 6);
    const E = [cx + a * r * Math.cos(phi), cy - b * r * Math.sin(phi)];
    const dx = Math.max(Math.abs(E[0] - S[0]), 40), dy = S[1] - E[1];
    const C1 = [S[0] + side * 0.55 * dx, S[1] - 0.05 * dy];
    const C2 = [E[0] - Math.sign(E[0] - S[0] || side) * 0.08 * dx, E[1] + 0.55 * dy];
    const curve = cubic(S, C1, C2, E);
    limbs.push({ k, phi, side, S, E, curve, line: [...Array(41).keys()].map((i) => curve.at(i / 40)), w0: hw(ys) * (phone ? 0.55 : 0.5) });
  }
  const trunkLine = [[cx - hw(yg), yg], [cx - hw(topLimb), topLimb - 20], [cx + hw(topLimb), topLimb - 20], [cx + hw(yg), yg]];
  return { W, H, band, inset, x0, x1, y0, y1, top, bottom, areaH, yg, cx, a, b, cy, tw0, hw, limbs, trunkLine, L, firstLimb, topLimb, phone, small };
}

/** True when segment ab and segment cd cross (touching at an end does not count). */
export function segmentsCross([ax, ay], [bx, by], [cx, cy], [dx, dy]) {
  const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = o(cx, cy, dx, dy, ax, ay), d2 = o(cx, cy, dx, dy, bx, by), d3 = o(ax, ay, bx, by, cx, cy), d4 = o(ax, ay, bx, by, dx, dy);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
/** True when two polylines cross anywhere. */
export function linesCross(A, B) {
  for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < B.length - 1; j++) if (segmentsCross(A[i], A[i + 1], B[j], B[j + 1])) return true;
  return false;
}

/**
 * Each account's branch: where it leaves its limb, which way it goes, how long and how thick. A
 * branch reaches toward the crown's edge; the outermost slots are laid first, and each later branch
 * is shortened until it crosses no branch, limb or the trunk already there, so no two ever cross.
 */
export function branches(tree, g) {
  const byYear = [...tree.accounts].sort((x, y) => y.yearCents - x.yearCents);
  const step = new Map(byYear.map((acc, i) => [acc.name, 5 - Math.floor((i * 5) / byYear.length)]));
  const base = g.phone ? 50 : 88;
  const laid = [];
  const order = [...tree.accounts].sort((x, y) => {
    const p = tree.places[x.name], q = tree.places[y.name];
    return q.slot - p.slot || p.limb - q.limb;
  });
  for (const acc of order) {
    const pl = tree.places[acc.name];
    const limb = g.limbs[pl.limb];
    const t = 0.2 + (0.74 * (pl.slot + 0.5)) / PER_LIMB;
    const p = limb.curve.at(t), d = limb.curve.tan(t);
    // alternate sides of the limb; each branch points forward, 38 degrees off the limb
    const up = pl.slot % 2 === 0;
    const rot = (sgn) => [d[0] * Math.cos(38 * DEG) - sgn * d[1] * Math.sin(38 * DEG), d[1] * Math.cos(38 * DEG) + sgn * d[0] * Math.sin(38 * DEG)];
    const r1 = rot(1), r2 = rot(-1);
    const dir = [...(up ? (r1[1] < r2[1] ? r1 : r2) : (r1[1] < r2[1] ? r2 : r1))];
    const n12 = acc.orders.length;
    const limbW = limb.w0 * (1 - 0.8 * t);
    const B0 = [p[0] + dir[0] * limbW * 0.6, p[1] + dir[1] * limbW * 0.6];
    // toward the dome's edge, never more than 45% of the way to another limb or the trunk, so a
    // branch from there has room to meet it; three steps of length by orders in twelve months
    const room = Math.min(toDome(g, B0, dir) * 0.96, ...g.limbs.filter((o) => o !== limb).map((o) => hit(o.line, B0, dir) * 0.45),
      hit(limb.line, B0, dir, 6) * 0.45, hit(g.trunkLine, B0, dir) * 0.45);
    let len = clamp(room, base * 0.45, base * 2.3) * (n12 <= 12 ? 0.72 : n12 <= 35 ? 0.86 : 1);
    // a gentle bend, one way or the other by the account's own seed, so the crown is not a fan of rulers
    const bend = ((hash(acc.name) % 2) ? 1 : -1) * 0.07;
    const make = (L) => {
      const B2 = [B0[0] + dir[0] * L, B0[1] + dir[1] * L];
      const B1 = [B0[0] + dir[0] * L * 0.5 - dir[1] * L * bend, B0[1] + dir[1] * L * 0.5 + dir[0] * L * bend];
      const curve = quad(B0, B1, B2);
      return { curve, line: [...Array(13).keys()].map((i) => curve.at(i / 12)) };
    };
    const own = limb.line.filter((_, i) => Math.abs(i / 40 - t) > 0.06);
    const others = [...g.limbs.filter((o) => o !== limb).map((o) => o.line), g.trunkLine, ...laid.map((x) => x.line)];
    const crosses = (m) => others.some((o) => linesCross(m.line, o)) || linesCross(m.line, own);
    let made = make(len);
    while (crosses(made) && len > base * 0.34) { len *= 0.9; made = make(len); }
    if (crosses(made)) {
      // the other side of the limb
      const other = dir[0] === r1[0] && dir[1] === r1[1] ? r2 : r1;
      dir[0] = other[0]; dir[1] = other[1];
      B0[0] = p[0] + dir[0] * limbW * 0.6; B0[1] = p[1] + dir[1] * limbW * 0.6;
      len = clamp(Math.min(toDome(g, B0, dir) * 0.96, ...g.limbs.filter((o) => o !== limb).map((o) => hit(o.line, B0, dir) * 0.45)), base * 0.45, base * 2.3);
      made = make(len);
      while (crosses(made) && len > base * 0.34) { len *= 0.9; made = make(len); }
    }
    laid.push({ acc, limb, t, base: p, B0, curve: made.curve, line: made.line, len, dir, step: step.get(acc.name), w0: (g.phone ? 0.9 : 1.5) + step.get(acc.name) * (g.phone ? 0.45 : 0.75) });
  }
  // drawn in the accounts' own order
  return tree.accounts.map((acc) => laid.find((x) => x.acc === acc));
}

/** How far along a ray from p in direction d until it leaves the crown's ellipse. */
function toDome(g, p, d) {
  const X = (p[0] - g.cx) / g.a, Y = (p[1] - g.cy) / g.b, dx = d[0] / g.a, dy = d[1] / g.b;
  const A = dx * dx + dy * dy, B = 2 * (X * dx + Y * dy), C = X * X + Y * Y - 1;
  const disc = B * B - 4 * A * C;
  return disc < 0 ? 0 : Math.max(0, (-B + Math.sqrt(disc)) / (2 * A));
}
/** How far along a ray from p in direction d until it meets a polyline (Infinity if never). */
function hit(line, p, d, skip = 0) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1];
    const ex = bx - ax, ey = by - ay, den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const s = ((ax - p[0]) * ey - (ay - p[1]) * ex) / den, u = ((ax - p[0]) * d[1] - (ay - p[1]) * d[0]) / den;
    if (s > skip && u >= 0 && u <= 1 && s < best) best = s;
  }
  return best;
}

// ------------------------------------------------------------------- the label strips --
const textW = (s, size, k = 0.5) => s.length * size * k;
function rect(cx, cy, w, h, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([u, v]) => [cx + u * c - v * s, cy + u * s + v * c]);
}
/** How many of a polyline's points fall inside a rotated rectangle (its four corners). */
function covers(R, line) {
  const [a, b, , d] = R;
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - a[0], vy = d[1] - a[1];
  const uu = ux * ux + uy * uy, vv = vx * vx + vy * vy;
  let n = 0;
  for (let i = 0; i < line.length - 1; i++) {
    for (const k of [0, 0.5]) {
      const x = line[i][0] + (line[i + 1][0] - line[i][0]) * k - a[0], y = line[i][1] + (line[i + 1][1] - line[i][1]) * k - a[1];
      const s = (x * ux + y * uy) / uu, t = (x * vx + y * vy) / vv;
      if (s >= 0 && s <= 1 && t >= 0 && t <= 1) n++;
    }
  }
  return n;
}
/** True when point p lies inside the rotated rectangle R, grown by pad on every side. */
function within(R, p, pad = 0) {
  const [a, b, , d] = R;
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - a[0], vy = d[1] - a[1];
  const lu = Math.hypot(ux, uy) || 1, lv = Math.hypot(vx, vy) || 1;
  const s = ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / lu, t = ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / lv;
  return s >= -pad && s <= lu + pad && t >= -pad && t <= lv + pad;
}
function overlaps(A, B) {
  for (const P of [A, B]) {
    for (let i = 0; i < 4; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % 4];
      const nx = y2 - y1, ny = x1 - x2;
      const pa = A.map(([x, y]) => x * nx + y * ny), pb = B.map(([x, y]) => x * nx + y * ny);
      if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
    }
  }
  return true;
}

// ----------------------------------------------------------------------------- drawing --
/**
 * The SVG. level is far, middle or close; view is the camera ({ x, y, zoom }, default the whole).
 * Returns the markup and nothing else; it reads no clock and no randomness but its own seeds.
 */
export function drawTapestry(tree, { level = "close", width = 1440, height = 1000, phone = false, view = null, screen = null, names = [], most = null, flat = false, crest: showCrest = true, bought = false, gap = 0, ground = null } = {}) {
  if (!LEVELS.includes(level)) throw new Error(`no level "${level}": far, middle or close`);
  const g = layout(tree, { width, height, phone, ground });
  const cam = view ?? { x: 0, y: 0, zoom: 1 };
  const Z = cam.zoom;
  const vw = width / Z, vh = height / Z;
  const far = level === "far", close = level === "close";
  const ink = tree.paused ? GREY : INK;
  const blue = tree.paused ? null : BLUE;
  // screen is the width the picture is shown at, in CSS pixels, when a page shrinks or stretches it
  // (the home page's sample); fr is how many screen pixels a unit of the drawing takes with the whole in view
  const fr = (screen ?? width) / width;
  // screen pixels in the drawing's units, rounded up to the tenth the markup is written in, so never under
  const up = (n) => Math.ceil(n * 10 - 1e-9) / 10;
  const px = (n) => up(n / (Z * fr));
  const nameSize = px(phone ? 13 : 15);
  // a figure holding dollars never reads under 11px on screen, a small capital label never under 9px
  const FIG = 11, CAPS = 9;
  const bs = branches(tree, g);
  const parts = { back: "", trunk: "", roots: "", limbs: "", branches: "", leaves: "", thread: "", pics: "", labels: "", front: "" };
  const P = (d, w, c = ink, extra = "") => (d ? `<path d="${d}" ${stroke(w, c)}${extra}/>` : "");
  // the same, laid over what is behind it: a leaf's paper hides the lines it crosses
  const Pf = (d, w, c = ink, extra = "") => (d ? `<path d="${d}" ${stroke(w, c).replace('fill="none"', `fill="${PAPER}"`)}${extra}/>` : "");
  // every label and picture a name strip must keep clear of, as rotated rectangles
  const taken = [];

  // ---- the silhouette: every part's shape, before a line of any is cut (see "one silhouette" above)
  const seed = tree.accounts.length === 0;
  const cut = (runs, shapes) => runsD(runs.flatMap((run) => clear(run, shapes)));
  // a part swells where it leaves what it grows from, and is drawn out to a point where its curl begins
  const swell = (t, k, r) => 1 + k * Math.exp(-t / r);
  const point = (t) => (t < 0.88 ? 1 : 1 - 0.88 * ((t - 0.88) / 0.12) ** 2);
  const limbR = g.limbs.map((l) => ribbon(l.curve, (t) => (l.w0 * (1 - 0.82 * t) + 0.8) * swell(t, 0.7, 0.05) * point(t), { steps: 48, seed: l.k + 7 }));
  // the trunk runs on into its topmost limb: its two sides end at the two corners of that limb's base, so where the
  // limbs leave it there is no top to the trunk at all, only the crotches between them
  const crownLimb = g.limbs.length ? g.limbs.reduce((m, l) => (l.S[1] < m.S[1] ? l : m)) : null;
  const topY = crownLimb ? crownLimb.S[1] : g.firstLimb - 40;
  const trunk = seed ? null : (() => {
    const foot = g.yg + g.tw0 * 0.24, base = g.hw(g.yg) + g.tw0 * 0.09, col = g.tw0 * 0.26;
    const top = limbR[g.limbs.indexOf(crownLimb)];
    const [eL, eR] = [top.left[0], top.right[0]].sort((p, q) => p[0] - q[0]);
    // an old oak's trunk: a wide flare at the ground curving in fast to a column, which swells a little where the
    // limbs leave it, never a cone; below the ground it rounds in under its roots
    const plain = (y) => {
      if (y > g.yg) return base * (1 - 0.8 * ((y - g.yg) / (foot - g.yg)) ** 1.4);
      const s = clamp((g.yg - y) / (g.yg - topY), 0, 1);
      return col * (1 + 0.1 * s) + (base - col) * (1 - s) ** 2.6;
    };
    // an old trunk is never ruler-straight: two slow waves on each side, the same every time, dying out at the ground
    const wob = (y, s) => clamp((g.yg - y) / 30, 0, 1) * (1.2 * Math.sin(y * 0.047 + s * 1.9) + 0.7 * Math.sin(y * 0.113 + s * 0.7)) * (phone ? 0.4 : 1);
    // where one side runs at height y (sgn -1 the left, 1 the right): over its last quarter it bends to its corner
    const side = (y, sgn) => {
      const end = sgn < 0 ? eL : eR, x = g.cx + sgn * (plain(y) + wob(y, sgn));
      const k = clamp((clamp((g.yg - y) / (g.yg - end[1]), 0, 1) - 0.72) / 0.28, 0, 1) ** 1.6;
      return x + (end[0] - x) * k;
    };
    const up = (end) => { const ys = []; for (let y = foot; y > end[1]; y -= 5) ys.push(y); ys.push(end[1]); return ys; };
    const L = up(eL).map((y) => [side(y, -1), y]), R = up(eR).map((y) => [side(y, 1), y]);
    // drawn as two sides; the shape closes across the limb's base, inside the limb
    const around = [...L, ...[...R].reverse()];
    return { side, half: (y) => (side(y, 1) - side(y, -1)) / 2, mid: (y) => (side(y, 1) + side(y, -1)) / 2, foot, L, R, around, shape: boxed([...around]) };
  })();
  const branchR = new Map(bs.map((b) => {
    const lost = b.acc.state === "lost", slip = b.acc.state === "slipping";
    return [b, ribbon(b.curve, (t) => (b.w0 * (1 - (lost ? 0.35 : 0.7) * t) + 0.35) * swell(t, 0.5, 0.07) * (lost ? 1 : point(t)), {
      steps: 22, lines: far ? 0 : close ? Math.max(2, b.step + 1) : 2, fray: slip ? 0.45 : 0, soot: lost ? 0.6 : 0, blunt: lost, seed: hash(b.acc.name),
    })];
  }));
  // what a branch's lines stop at: the trunk and every limb
  const crown = trunk ? [trunk.shape, ...limbR.map((x) => x.shape)] : [];

  // ---- the frame: the woven border, the title scroll, the motto ribbon. They are drawn in the
  //      drawing's own units, so they are sized for the whole tree in view and grow as the camera nears.
  parts.front += border(width, height, g.band, { inset: g.inset, thin: far || phone });
  {
    const size = up(Math.max(phone ? 15 : 22, 13 / fr)), sub = up(Math.max(phone ? CAPS : 9.5, CAPS / fr)), y = g.inset + g.band * 0.5 + (phone ? 12 : 16);
    parts.front += titleScroll(g.cx, y, tree.business, tree.span, { size, sub });
    // the scroll and its swallowtails (assets/tapestry.js titleScroll)
    const tw = Math.max(tree.business.length * size * 0.72, tree.span.length * sub * 1.07) + size * 2.2, th = Math.max(size * 2.6, 2 * (size * 0.45 + sub * 1.25));
    taken.push(rect(g.cx, y + th * 0.1, tw + th * 1.6, th * 1.3, 0));
  }
  if (!phone || !far) parts.front += mottoRibbon(g.cx, height - g.inset - g.band * 0.5, up(Math.max(phone ? 9 : 11, CAPS / fr)));

  // ---- the path: a stepping stone per upcoming booking, the soonest the nearest (farthest from the
  //      trunk) and largest, the latest at the trunk's foot, as The Audience draws it (section 10.6)
  if (!far && tree.stones.length) {
    const n = tree.stones.length;
    // each a flat slab seen from above: its top face, and under it the edge it stands on, hatched, darker toward the
    // side away from the light, with a short shadow cast on the ground behind it
    let sides = "", faces = "", hatch = "";
    tree.stones.forEach((s, i) => {
      const u = (n - i) / (n + 1);
      const x = g.cx - g.tw0 * 0.95 - u * (g.W * 0.3), y = g.yg + 8 + u * (g.bottom - g.yg) * 0.35;
      const rx = (phone ? 9 : 17) + u * (phone ? 4 : 9), ry = (phone ? 3 : 5.5) + u * 2, th = ry * 0.6;
      const rim = (dy, a0, a1, k = 12) => Array.from({ length: k + 1 }, (_, j) => { const a = a0 + ((a1 - a0) * j) / k; return [x + rx * Math.cos(a), y + dy + ry * Math.sin(a)]; });
      sides += poly([[x - rx, y], ...rim(th, Math.PI, 0), [x + rx, y]]) + "Z";
      faces += `M${f(x - rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0`;
      for (let k = 1; k < 14; k++) {
        const a = Math.PI * (1 - k / 14), cx = x + rx * Math.cos(a), top = y + ry * Math.sin(a);
        // the lit left of the edge keeps its paper: its strokes are short, and the left third has none
        if (k < 5) continue;
        hatch += `M${f(cx)} ${f(top)}L${f(cx)} ${f(top + th * (k < 9 ? 0.6 : 1))}`;
      }
      hatch += `M${f(x + rx * 0.4)} ${f(y + ry + th + 1.5)}Q${f(x + rx * 1.1)} ${f(y + ry + th + 1)} ${f(x + rx * 1.35)} ${f(y + th * 0.4)}`;
    });
    parts.pics += `<path d="${sides}" fill="${PAPER}" ${stroke(LINE.branch, ink)}/><path d="${faces}" fill="${PAPER}" ${stroke(LINE.branch, ink)}/><path d="${hatch}" ${stroke(LINE.fine, ink)}/>`;
  }

  // ---- the roots: one per file or connection, engraved like the trunk; a grey one per tool still paid for.
  //      A stale root's lines thin and dry out; a broken one snaps at one point (section 9.5).
  const rootDepth = (g.bottom - g.yg) * (seed ? 0.42 : 0.7);
  const rootTips = [];
  // the money's way in, root by root, from near each tip to the trunk's foot: the at-rest pulse rides it
  const rise = [];
  // each root's shape first: where they lie over one another at the trunk's foot they are drawn as one mass
  const made = tree.roots.map((r, i) => {
    const n = tree.roots.length;
    // a root may name where along the spread it grows (setup grows each toward its own panel)
    const u = r.u ?? (n === 1 ? 0.5 : i / (n - 1));
    // on a phone far away the roots carry no names, so they may spread nearly to the frame
    const spread = seed ? g.a * 0.55 : phone && far ? Math.min((g.x1 - g.x0) * 0.78, g.a * 1.7) : g.a;
    const tip = [g.cx - spread / 2 + u * spread, g.yg + rootDepth * (phone && far ? 0.8 : 1) * (i % 2 ? 0.68 : 0.95)];
    // they leave from across the trunk's whole foot, so the outer ones carry its outline on into the ground
    const start = [g.cx + (u - 0.5) * (seed ? g.tw0 * 0.12 : 2 * (g.hw(g.yg) + g.tw0 * 0.09) * 0.78), g.yg - (seed ? 1 : 6)];
    // an old root runs out and down from the foot in a long, slow S, never straight and never bent at a knee
    const dx = tip[0] - start[0], dy = tip[1] - start[1], len = Math.hypot(dx, dy), bend = (hash(r.key) % 2 ? 1 : -1) * len * 0.09;
    const [nx, ny] = [-dy / len, dx / len];
    const c = cubic(start, [start[0] + dx * 0.34 + nx * bend, start[1] + dy * 0.22 + ny * bend], [start[0] + dx * 0.64 - nx * bend, start[1] + dy * 0.7 - ny * bend], tip);
    const w0 = g.tw0 * (seed ? 0.05 : 0.17);
    const health = r.health ?? "live";
    // thick at the trunk and kept thick most of the way, then drawn out to a fine point at the tip
    const wf = (t) => w0 * (1 - 0.7 * t) * (1 - t) ** 0.75 + 1.3 * (1 - 0.8 * t ** 3);
    const rb = ribbon(c, wf, { steps: 36, waves: far || health !== "live" ? 0 : close ? 4 : 2, lines: health === "stale" ? 2 : 0, seed: hash(r.key) });
    const m = { r, i, c, tip, health, wf, w0, rb, shapes: [rb.shape] };
    if (health === "broken") {
      // two pieces, the far one knocked out of line
      const piece = (t0, t1, off) => ({ at: (t) => { const p = c.at(t0 + (t1 - t0) * t); return [p[0] + off[0], p[1] + off[1]]; }, tan: (t) => c.tan(t0 + (t1 - t0) * t) });
      m.near = ribbon(piece(0, 0.46, [0, 0]), (t) => wf(0.46 * t), { steps: 18, seed: hash(r.key) });
      m.farP = ribbon(piece(0.52, 1, [7, 5]), (t) => wf(0.52 + 0.48 * t), { steps: 18, seed: hash(r.key) + 2 });
      m.shapes = [m.near.shape];
    } else if (health === "live" && !seed && !(far && phone)) {
      // one side root, leaving outward from the bend and turning down as it thins, drawn out to a hair
      const sp = c.at(0.42), sd = c.tan(0.42), out = Math.sign(tip[0] - g.cx) || (i % 2 ? 1 : -1), k = phone ? 0.6 : 1;
      const ctip = [sp[0] + out * 34 * k + sd[0] * 10 * k, sp[1] + 40 * k + sd[1] * 8 * k];
      const cc = cubic(sp, [sp[0] + out * 16 * k, sp[1] + 4 * k], [ctip[0] - out * 4 * k, ctip[1] - 18 * k], ctip);
      m.crb = ribbon(cc, (t) => w0 * 0.3 * (1 - t) ** 1.1 + 0.6 * (1 - t ** 3), { steps: 18, waves: close ? 2 : 0, seed: hash(r.key) + 1 });
      m.shapes.push(m.crb.shape);
    }
    return m;
  });
  const rootShapes = made.flatMap((m) => m.shapes);
  const trunkShape = trunk ? [trunk.shape] : [];
  for (const m of made) {
    const { r, i, c, tip, health, wf, rb } = m;
    // what this root's lines stop at: the trunk and every other root; its engraving, only what is drawn over it
    const others = [...trunkShape, ...made.filter((x) => x !== m).flatMap((x) => x.shapes)];
    const over = [...trunkShape, ...made.filter((x) => x.i > i).flatMap((x) => x.shapes)];
    if (health === "broken") {
      const b = c.at(0.49), d = c.tan(0.49), nx = -d[1], ny = d[0], hw = wf(0.49);
      let jag = "";
      for (let k = -2; k <= 2; k++) jag += `${k === -2 ? "M" : "L"}${f(b[0] + nx * hw * k / 2 + d[0] * (k % 2 ? 3 : -3))} ${f(b[1] + ny * hw * k / 2 + d[1] * (k % 2 ? 3 : -3))}`;
      parts.roots += `<g class="tp-root" data-root="${esc(r.key)}" data-health="broken">` + P(cut([m.near.left, m.near.right], others), LINE.trunk)
        + P(cut([m.farP.left, m.farP.right], others), LINE.trunk, INK3) + P(jag, LINE.branch) + "</g>";
      rootTips.push({ r, tip: [tip[0] + 7, tip[1] + 5], c });
      continue;
    }
    const own = m.crb ? [m.crb.shape] : [];
    const outline = cut([rb.left, rb.right], [...others, ...own]);
    parts.roots += `<g class="tp-root" data-root="${esc(r.key)}" data-health="${health}">`
      + (health === "stale" ? P(outline, LINE.fine, INK3, ' stroke-dasharray="9 3 2 3"') + P(cut(rb.inner, over), LINE.fine, INK3, ' stroke-dasharray="2 4"')
        : P(outline, LINE.trunk) + P(cut([...formLines(rb.pts, { inset: 2.4, n: seed ? 0 : 2, min: 3.2 }), ...rb.inner], [...over, ...own]), LINE.fine));
    if (m.crb) {
      const host = [rb.shape, ...others];
      // and a few root hairs off its underside, each a fine curve that bends down and away
      let hairs = "";
      if (!seed && !(far && phone)) {
        const out = Math.sign(tip[0] - g.cx) || 1, k = phone ? 0.6 : 1;
        for (const [t, len] of [[0.3, 14], [0.68, 11], [0.86, 8]]) {
          const q = rb.pts[Math.round(t * (rb.pts.length - 1))], lo = q.n[1] > 0 ? 1 : -1;
          const a = [q.p[0] + q.n[0] * q.w * lo, q.p[1] + q.n[1] * q.w * lo], e = [a[0] + out * len * 0.7 * k, a[1] + len * k];
          hairs += `M${f(a[0])} ${f(a[1])}Q${f(a[0] + out * len * 0.1 * k)} ${f(a[1] + len * 0.6 * k)} ${f(e[0])} ${f(e[1])}`;
        }
      }
      parts.roots += P(cut([m.crb.left, m.crb.right], host), LINE.branch) + P(cut(m.crb.inner, host), LINE.fine) + P(hairs, LINE.fine);
    }
    parts.roots += "</g>";
    rootTips.push({ r, tip, c });
    if (health === "live" && !seed && r.money && blue) {
      // the thread runs up the root's middle and bends into the trunk's own, so the money is one line from tip to crown
      const money = rb.pts.filter((q) => q.t <= 0.85).map((q) => { const k = Math.min(1, q.t / 0.24), e = k * k * (3 - 2 * k); return [g.cx + (q.p[0] - g.cx) * e, q.p[1]]; }).reverse();
      parts.thread += `<path d="${poly(money)}" ${stroke("1.5px", blue)}/>`;
      rise.push(money);
    }
  }

  // ---- the ground: one hairline, a strip of engraved earth under it, heavier at the trunk and fading toward the
  //      edges, and a few tufts of grass. None of it is drawn through the tree.
  {
    const solid = [...trunkShape, ...rootShapes];
    const r = rng("ground"), span = g.x1 - g.x0, k = phone ? 0.7 : 1;
    const near = (x) => Math.exp(-(((x - g.cx) / (span * 0.32)) ** 2));
    // the ground line, in ink, gently uneven, and broken more often the farther it runs from the trunk
    const ground = [];
    let run = [];
    for (let x = g.x0 + 8; x < g.x1 - 8; x += 4) {
      run.push([x, g.yg + 0.6 * Math.sin(x * 0.031) + 0.4 * Math.sin(x * 0.087)]);
      if (r() < 0.06 * (1 - near(x))) { if (run.length > 1) ground.push(run); run = []; x += 4 + r() * 10; }
    }
    if (run.length > 1) ground.push(run);
    // under it the earth in level strokes, as The Wiring and The Audience engrave it: long and close under the
    // trunk, shorter, fewer and farther apart with depth and with distance from it
    const earth = [], rows = phone ? 5 : 8;
    for (let row = 0; row < rows; row++) {
      const y = g.yg + (2.4 + row * (2.2 + row * 0.35)) * k;
      for (let x = g.x0 + 10 + r() * 10; x < g.x1 - 14;) {
        const w = near(x) * (1 - row / rows) ** 1.3;
        const len = (4 + r() * 10 + 30 * w * r()) * k;
        const dy = (r() - 0.5) * 0.8;
        if (r() < 0.1 + 0.9 * w) earth.push([[x, y + dy], [Math.min(x + len, g.x1 - 12), y + dy]]);
        x += len + ((1.5 + r() * 5) * k) / (0.22 + w);
      }
    }
    // tufts of grass: one against the trunk's foot on each side, and a few along the ground
    let tufts = "";
    const tuft = (x, size, lean) => {
      for (let b = -2; b <= 2; b++) {
        const h = (10 - Math.abs(b) * 2.2 + r() * 3.5) * size, bx = x + b * 1.6 * size, tx = bx + b * 2.6 * size + lean * size;
        tufts += `M${f(bx)} ${f(g.yg)}Q${f(bx + (tx - bx) * 0.1)} ${f(g.yg - h * 0.65)} ${f(tx)} ${f(g.yg - h)}`;
      }
    };
    if (trunk) {
      for (const s of [-1, 1]) {
        let x = trunk.side(g.yg, s);
        while (solid.some((sh) => inside(sh, [x - 4, g.yg - 1]) || inside(sh, [x + 4, g.yg - 1])) && Math.abs(x - g.cx) < span / 2) x += s * 3;
        tuft(x + s * 5 * k, k * 1.1, s * 1.2);
        tuft(x + s * 17 * k, k * 0.7, s * 2);
      }
    }
    for (let x = g.x0 + 50 + r() * 40; x < g.x1 - 40; x += (60 + r() * 110) * k) {
      if (Math.abs(x - g.cx) < g.tw0 * 1.3 || solid.some((s) => inside(s, [x, g.yg + 1]))) continue;
      tuft(x, k * (0.6 + 0.5 * r()), (r() - 0.5) * 3);
    }
    parts.back += P(cut(ground, solid), LINE.fine) + P(cut(earth, solid), LINE.fine) + P(tufts, LINE.fine);
  }

  // ---- a business with no accounts yet: one small engraved seedling where the trunk will stand
  if (seed) {
    const x = g.cx, y = g.yg, hgt = phone ? 80 : 130;
    const stem = cubic([x, y], [x - 4, y - hgt * 0.35], [x + 5, y - hgt * 0.7], [x + 1, y - hgt]);
    const sr = ribbon(stem, (t) => (phone ? 3.2 : 4.6) * (1 - 0.6 * t) + 0.5, { steps: 20, lines: 2, seed: 3 });
    const tip = stem.at(1);
    parts.trunk += `<g class="tp-seedling">` + P(sr.outline, LINE.branch) + P(sr.hatch, LINE.fine)
      + P(leaf(tip[0] - 1, tip[1] + 5, -150 * DEG, phone ? 30 : 46) + leaf(tip[0] + 1, tip[1] + 3, -30 * DEG, phone ? 34 : 52)
        + leaf(...stem.at(0.5), -170 * DEG, phone ? 20 : 30) + leaf(...stem.at(0.32), -12 * DEG, phone ? 16 : 24, { hatch: false }), LINE.branch)
      + P(curl(tip, stem.tan(1), 1, phone ? 5 : 7), LINE.branch) + "</g>";
  }
  for (const gr of tree.grey) {
    // from the edge of the frame toward the trunk, broken, with no guilloché, stopping short
    const from = [g.x1 - 6, g.yg + rootDepth * 0.42];
    const to = [g.cx + g.hw(g.yg) + 30, g.yg + 10];
    const c = cubic(from, [from[0] - (from[0] - to[0]) * 0.4, from[1] + 12], [to[0] + (from[0] - to[0]) * 0.35, to[1] + 30], to);
    const rb = ribbon(c, (t) => 7 - 4 * t, { steps: 30, lines: far ? 0 : 2 });
    parts.roots += P(rb.outline, LINE.trunk, GREY, ' stroke-dasharray="7 5"') + P(rb.hatch, LINE.fine, GREY, ' stroke-dasharray="4 4"');
    // the tool's name and what it costs: a figure in dollars, so never under FIG on screen
    const ls = px(FIG);
    const tw = textW(gr.label, ls, 0.68);
    const lx = from[0] - 10 - tw, ly = from[1] - 14;
    taken.push(rect(lx + tw / 2, ly - ls * 0.3, tw + 8, ls * 1.45, 0));
    parts.labels += `<rect x="${f(lx - 4)}" y="${f(ly - ls)}" width="${f(tw + 8)}" height="${f(ls * 1.45)}" fill="${PAPER}"/>`
      + `<text x="${f(lx)}" y="${f(ly)}" font-family="var(--font-mono)" font-size="${f(ls)}" letter-spacing="${f(ls * 0.06)}" fill="${GREY}">${esc(gr.label)}</text>`;
  }
  // root labels at the tips
  if (!(phone && far)) {
    for (const { r, tip } of rootTips) {
      const ls = px(phone ? 9 : 10.5), tw = textW(r.label, ls, 0.68);
      taken.push(rect(tip[0], tip[1] + 6 + ls * 0.75, tw + 8, ls * 1.5, 0));
      parts.labels += `<rect x="${f(tip[0] - tw / 2 - 4)}" y="${f(tip[1] + 6)}" width="${f(tw + 8)}" height="${f(ls * 1.5)}" fill="${PAPER}"/>`
        + `<text x="${f(tip[0])}" y="${f(tip[1] + 6 + ls * 1.08)}" text-anchor="middle" font-family="var(--font-mono)" font-size="${f(ls)}" letter-spacing="${f(ls * 0.06)}" fill="${ink}">${esc(r.label)}</text>`;
    }
  }
  // a takeover plaque where a once-grey root joins the trunk: the tool and the month on one line, the
  // dollars kept in blue under it at a figure's size, on a plate set where it covers no other label
  if (!far) {
    const plaques = rootTips.filter((x) => x.r.plaque);
    plaques.forEach(({ r, c }) => {
      const at = c.at(0.32);
      const l1 = px(phone ? CAPS : 9.5), l2 = px(FIG);
      const a = `${r.plaque.name} · TAKEN OVER ${r.plaque.on}`, b = `$${r.plaque.monthly}/MO KEPT`;
      const tw = Math.max(textW(a, l1, 0.66), textW(b, l2, 0.66)), pw = tw + 16, ph = l1 * 1.3 + l2 * 1.3 + 9;
      const side = at[0] < g.cx ? -1 : 1;
      // beside the root on its outer side, then the inner side, then centred under the joint
      const spotAt = (s, dy) => { const x = s < 0 ? at[0] - tw - 26 : s > 0 ? at[0] + 26 : clamp(at[0] - tw / 2, g.x0 + 12, g.x1 - 12 - tw), y = at[1] + dy; return { x, y, s, R: rect(x + tw / 2, y, pw, ph, 0) }; };
      let spot = null;
      for (const dy of [-10, 14, -34, 38, -58, 62, -82, 86, 110]) {
        for (const s of [side, -side, 0]) {
          const t = spotAt(s, dy);
          const inside = t.R.every(([qx, qy]) => qx > g.x0 + 2 && qx < g.x1 - 2 && qy > g.yg + 2 && qy < g.y1 - 2);
          if (inside && !taken.some((Q) => overlaps(Q, t.R))) { spot = t; break; }
        }
        if (spot) break;
      }
      const { x, y, R } = spot ?? spotAt(side, -10);
      taken.push(R);
      const top = y - ph / 2;
      parts.pics += `<path d="M${f(at[0])} ${f(at[1])}L${f(clamp(at[0], x - 8, x + tw + 8))} ${f(clamp(at[1], top, top + ph))}" ${stroke(LINE.fine, ink)}/>`
        + `<rect x="${f(x - 8)}" y="${f(top)}" width="${f(pw)}" height="${f(ph)}" fill="${PAPER}" ${stroke(LINE.branch, ink)}/>`
        + `<rect x="${f(x - 5.5)}" y="${f(top + 2.5)}" width="${f(pw - 5)}" height="${f(ph - 5)}" fill="none" ${stroke(LINE.fine, ink)}/>`
        + `<text x="${f(x)}" y="${f(top + 4.5 + l1 * 1.02)}" font-family="var(--font-mono)" font-size="${f(l1)}" letter-spacing="${f(l1 * 0.04)}" fill="${ink}">${esc(a)}</text>`
        + `<text x="${f(x)}" y="${f(top + 4.5 + l1 * 1.3 + l2)}" font-family="var(--font-mono)" font-size="${f(l2)}" letter-spacing="${f(l2 * 0.04)}" fill="${blue ?? ink}">${esc(b)}</text>`;
    });
  }

  // ---- the trunk: its outline, cut where the limbs and the roots leave it; the side away from the light carries a
  //      second line close inside its edge. Far away a few long lines give it its roundness; nearer, the rings that
  //      wrap it and two interlocking wave families do, with a plain band up the centre for the blue thread and
  //      the dark side cross-hatched.
  if (trunk) {
    const limbShapes = limbR.map((x) => x.shape);
    const joins = [...limbShapes, ...rootShapes];
    parts.trunk += P(cut([trunk.L, trunk.R], joins), LINE.trunk);
    // how far from the middle a side runs at height y
    const edge = (s, y) => s * (trunk.side(y, s) - g.cx), crotch = topY + (g.yg - topY) * 0.22;
    // a line up the trunk: `at(y)` is how far from the middle it runs, from yA up to yB
    const up = (at, yA, yB) => { const pts = []; for (let y = yA; y > yB; y -= 5) pts.push([g.cx + at(y), y]); pts.push([g.cx + at(yB), yB]); return pts; };
    const bark = [up((y) => edge(1, y) - (phone ? 1.8 : 2.6), g.yg - 2, crotch)];
    parts.trunk += P(cut(bark, joins), far ? LINE.fine : LINE.branch);
    if (far) {
      // the bark: long fissures up the trunk, few and short on the side the light falls on and close together on the
      // side in shade, each broken where the bark parts; the band up the middle stays plain for the blue thread
      const r = rng("bark"), fis = [];
      const us = phone ? [-0.74, 0.42, 0.62, 0.8] : [-0.88, -0.72, -0.5, 0.3, 0.44, 0.56, 0.67, 0.77, 0.86];
      for (const u of us) {
        const ph = r() * 6, lit = u < 0;
        const yTop = lit ? g.yg - (g.yg - topY) * (0.25 + 0.3 * r()) : crotch + r() * 10;
        let run = [], left = 18 + r() * 50;
        for (let y = g.yg - 2 - r() * 6; y > yTop; y -= 4) {
          run.push([g.cx + u * edge(Math.sign(u), y) + 1.2 * Math.sin(y * 0.055 + ph) + 0.5 * Math.sin(y * 0.19 + ph * 2), y]);
          left -= 4;
          if (left <= 0) {
            if (run.length > 1) fis.push(run);
            run = []; y -= (lit ? 8 : 3) + r() * (lit ? 16 : 9); left = 16 + r() * (lit ? 26 : 60);
          }
        }
        if (run.length > 1) fis.push(run);
      }
      parts.trunk += P(cut(fis, joins), LINE.fine);
    }
    if (!far) {
      const band = (y) => trunk.half(y) / 6;
      const rings = [];
      let dark = "";
      const step = close ? 3.4 : 5.2;
      let row = 0;
      for (let y = g.yg - 2; y > topY + 4; y -= step, row++) {
        const w = trunk.half(y), bw = band(y), m0 = trunk.mid(y);
        for (const [fam, sgn] of [[0, 1], [1, -1]]) {
          if (!close && fam) continue;
          for (const side of [-1, 1]) {
            // the side the light falls on keeps its paper: its rings are short, at the edge only, and every other
            // one is left out; the side in shade is ringed from the band to the edge
            if (side < 0 && (fam || row % 2)) continue;
            const from = side < 0 ? 0.62 + 0.14 * Math.sin(y * 0.41) : bw / w + 0.05 * (1 + Math.sin(y * 0.63));
            const pts = [], n = 14;
            for (let i = 0; i <= n; i++) {
              const u = from + ((1 - from) * i) / n;                   // from the band to the edge
              pts.push([m0 + side * u * w * 0.97, y + w * 0.16 * (1 - u * u) + sgn * 1.1 * Math.sin(u * 9 + y * 0.09)]);
            }
            rings.push(pts);
          }
        }
        if (close) {
          // the dark side: the outer fifth on the right, cross-hatched
          const x0 = m0 + w * 0.78, x1 = m0 + w * 0.97;
          dark += `M${f(x0)} ${f(y)}L${f(x1)} ${f(y - step * 1.1)}M${f(x0)} ${f(y - step * 1.1)}L${f(x1)} ${f(y)}`;
        }
      }
      // only the rings under the crown can lie inside a limb
      parts.trunk += P(runsD(rings.flatMap((ring) => (ring[0][1] < g.firstLimb + 40 ? clear(ring, limbShapes) : [ring]))), LINE.fine) + P(dark, LINE.fine);
    }
    if (blue) parts.thread += `<path d="M${f(g.cx)} ${f(g.yg + 4)}L${f(g.cx)} ${f(topY + 6)}" ${stroke("3px", blue)}/>`;
  }
  const trunkWay = seed || !blue ? null : [[g.cx, g.yg + 4], [g.cx, topY + 6]];

  // ---- the limbs: the edge toward the light a lighter line, the edge in shade a heavier one, and each cut where it
  //      leaves the trunk, where a neighbour lies over it and where a branch leaves it
  const ordering = new Set(tree.accounts.filter((x) => x.ordered30 && x.state !== "lost").map((x) => x.name));
  g.limbs.forEach((l, k) => {
    const rb = limbR[k], e = edges(rb);
    const twigs = bs.filter((b) => b.limb === l).map((b) => branchR.get(b).shape);
    const joins = [trunk.shape, ...limbR.filter((_, j) => j !== k).map((x) => x.shape), ...twigs];
    const over = [trunk.shape, ...limbR.slice(k + 1).map((x) => x.shape), ...twigs];
    parts.limbs += P(cut(e.lit, joins), LINE.branch) + P(cut(e.shade, joins), LINE.trunk)
      + P(cut(formLines(rb.pts, { inset: phone ? 1.6 : 2.2, n: far ? (phone ? 0 : 1) : close ? 5 : 3 }), over), LINE.fine);
    parts.limbs += P(curl(l.E, l.curve.tan(1), -l.side, phone ? 9 : 13), LINE.branch);
    const mine = bs.filter((b) => b.limb === l && ordering.has(b.acc.name));
    if (blue && mine.length) {
      const tEnd = Math.max(...mine.map((b) => b.t));
      const run = rb.pts.filter((q) => q.t >= 0.08 && q.t <= tEnd + 0.01);
      // the thread leaves the trunk's own below the limb and bends into it as a vein does, never at a corner
      const [x1, y1] = run[0].p, d = run[0].d, reach = Math.hypot(x1 - g.cx, 1);
      const y0 = Math.min(y1 + Math.max(16, reach * 1.1), g.yg);
      parts.thread += `<path d="M${f(g.cx)} ${f(y0)}C${f(g.cx)} ${f(y0 - (y0 - y1) * 0.6)} ${f(x1 - d[0] * reach * 0.6)} ${f(y1 - d[1] * reach * 0.6)} ${f(x1)} ${f(y1)}${poly(run.map((q) => q.p)).replace(/^M[^L]*/, "")}" ${stroke(mine.length > 4 ? "2px" : "1px", blue)}/>`;
    }
  });

  // ---- the branches, their leaves, curls, acorns, buds and medallions
  const byYear = [...bs].sort((x, y) => y.acc.yearCents - x.acc.yearCents);
  const medal = new Set((close ? byYear : far ? [] : byYear.slice(0, 12)).map((b) => b.acc.name));
  const first = names.filter((n) => bs.some((b) => b.acc.name === n));
  const named = new Set(close ? byYear.map((b) => b.acc.name) : [...first, ...byYear.map((b) => b.acc.name).filter((n) => !first.includes(n))].slice(0, most ?? (far ? 8 : 12)));
  // the crest on the trunk and the pulse above it: drawn last, kept clear by every name strip
  const crest = seed || !showCrest ? null : (() => {
    const y = g.yg - (g.yg - topY) / 3, w = Math.min(g.hw(y) * 1.05, phone ? 34 : 50), h = w * 1.18, py = y - h / 2 - (phone ? 9 : 12);
    const top = py - (phone ? 6 : 8);
    taken.push(rect(g.cx, (top + y + h / 2) / 2, w + 4, y + h / 2 - top, 0));
    return { x: g.cx, y, w, h, py };
  })();
  // the lines a name strip should not hide
  const lines = [...bs.map((x) => x.line), ...g.limbs.map((l) => l.line)];
  if (!seed) {
    // the trunk's two sides and the thread up its middle, so a strip does not lie across the trunk
    const ys = [];
    for (let y = g.yg; y >= topY; y -= 5) ys.push(y);
    for (const k of [-1, 0, 1]) lines.push(ys.map((y) => [g.cx + k * g.hw(y), y]));
  }
  const strips = [];
  // the foliage far away and at the middle distance, laid from the top of the crown down, so a lower mass lies over a higher one
  const leafy = [];
  for (const b of bs) {
    const { acc } = b;
    const lost = acc.state === "lost", slip = acc.state === "slipping", back = acc.state === "won_back";
    const rb = branchR.get(b), e = edges(rb);
    const bc = lost ? INK3 : ink;
    const tip = b.curve.at(1), td = b.curve.tan(1);
    const turn = b.dir[0] < 0 ? 1 : -1;
    // a lost branch ends blunt: its two edges closed across
    const stub = lost ? [[rb.left[rb.left.length - 1], rb.right[rb.right.length - 1]]] : [];
    parts.branches += `<g class="tp-branch" data-account="${esc(acc.name)}" data-state="${acc.state}">`
      + P(cut(e.lit, crown), LINE.fine, bc) + P(cut([...e.shade, ...stub], crown), LINE.branch, bc) + P(cut(rb.inner, crown), LINE.fine, bc)
      + P(rb.sooted, LINE.fine, ink, ' class="tp-soot"')
      + (lost ? "" : P(curl(tip, td, slip ? -turn : turn, phone ? 5 : 6.5, { open: slip }), LINE.branch)) + "</g>";
    // leaves: one per order in twelve months, along the branch in date order, alternating sides, each growing from
    // the branch's edge on its side and laid over what is behind it, so no line runs through a leaf.
    // the newest order's leaf is a path of its own (data-when), so a new order can engrave it (task 16b)
    const newest = acc.orders.reduce((m, o) => (o.when > m ? o.when : m), "");
    const own = (d, fresh) => Pf(d, LINE.fine) + Pf(fresh, LINE.fine, ink, ` class="tp-leaf-new" data-when="${newest}"`);
    const stalk = (t, s) => { const q = rb.pts[Math.min(rb.pts.length - 1, Math.round(t * (rb.pts.length - 1)))], p = b.curve.at(t), dd = b.curve.tan(t), w = q.w * 0.85; return { x: p[0] - dd[1] * w * s, y: p[1] + dd[0] * w * s, a: Math.atan2(dd[1], dd[0]) }; };
    // a won-back account's leaves are its orders since it came back
    const os = back && acc.back ? acc.orders.filter((o) => o.when >= acc.back) : acc.orders;
    const dots = (d) => P(d, LINE.branch, ink, ' stroke-dasharray="1 2.2"');
    if (!close && !lost) {
      // far away and at the middle distance the leaves are not drawn one by one: they are masses of foliage, as an
      // engraver draws an oak seen from across a field. One fills round the tip and one or two more lie along the
      // branch the more it orders, each larger the more orders it has, so neighbours meet in one crown. The newest
      // order's leaf stands out from the mass at the tip. A slipping branch's tip is bare, with dotted leaves where its
      // foliage should be (at the middle distance, one for each order it missed).
      const o = os.length, r = (phone ? 0.5 : 1) * (13 + 3.1 * Math.sqrt(o)), s0 = hash(acc.name) % 2 ? 1 : -1;
      const masses = [];
      const along = (t, k, side) => { const p = b.curve.at(t), dd = b.curve.tan(t); return [p[0] - dd[1] * r * k * side, p[1] + dd[0] * r * k * side]; };
      const end = [tip[0] + td[0] * r * 0.2, tip[1] + td[1] * r * 0.2];
      if (o) {
        if (o >= 40) masses.push([...along(0.42, 0.3, -s0), r * 0.7]);
        if (o >= 15 || slip) masses.push([...along(slip ? 0.5 : 0.64, 0.35, s0), r * (slip ? 0.65 : 0.82)]);
        if (!slip) masses.push([...end, r]);
      }
      const body = masses.map(([x, y, rr], k) => `<path d="${mass(x, y, rr, hash(acc.name) + k, { phone })}" ${NS}/>`).join("");
      let fresh = "", dotted = "";
      if (masses.length) {
        const [lx, ly, lr] = slip ? masses[0] : [...end, r], la = Math.atan2(td[1], td[0]) + (slip ? s0 * 0.9 : 0.3 * s0);
        fresh = leaf(lx + Math.cos(la) * lr * 0.86, ly + Math.sin(la) * lr * 0.86, la, phone ? 7 : 12, { hatch: false, rib: true, shade: !phone });
      }
      const missed = far ? (slip ? 3 : 0) : acc.missed;
      for (let i = 0; i < missed; i++) dotted += leaf(tip[0], tip[1], Math.atan2(td[1], td[0]) + (missed > 1 ? -0.6 + (1.2 * i) / (missed - 1) : 0), phone ? 7 : 12, { hatch: false });
      // the newest order's leaf sits inside the masses' group, after them, so it lies over them
      if (body || dotted) leafy.push({ y: masses.length ? Math.min(...masses.map((m) => m[1])) : tip[1], svg: `<g class="tp-leafs" data-account="${esc(acc.name)}"><g fill="${PAPER}" stroke="${ink}" stroke-width="${LINE.fine}" stroke-linecap="round" stroke-linejoin="round">${body}${own("", fresh)}</g>${dots(dotted)}</g>` });
    } else if (!lost) {
      // up close each order is its own leaf, about 20px long at CLOSE_ZOOM, in three sizes by its value. An oak carries
      // its leaves in clusters at the ends of short twigs, so they grow in sprays of up to five, in date order along
      // the branch, the sprays alternating sides; each spray fans out from its twig, and each leaf is shaded on the
      // side away from the light.
      const sorted = [...os].sort((x, y) => x.cents - y.cents);
      const size = (o) => { const r = sorted.indexOf(o) / Math.max(1, sorted.length - 1); return r < 0.34 ? 0.8 : r < 0.67 ? 1 : 1.2; };
      const L0 = 20 / CLOSE_ZOOM, PER = 5;
      const span = slip ? [0.18, 0.72] : [0.18, 0.97];
      const n = Math.ceil(os.length / PER), vary = rng(hash(acc.name) + 5);
      let d = "", fresh = "", twigs = "", dotted = "";
      for (let k = 0; k < n; k++) {
        const group = os.slice(k * PER, (k + 1) * PER), m = group.length;
        const t = span[0] + ((span[1] - span[0]) * (k + 0.5)) / Math.max(1, n);
        const s = k % 2 ? 1 : -1, at = stalk(t, s);
        // the twig leans toward the tip and bends a little as it goes
        const ta = at.a + s * (0.7 + 0.25 * vary()), tl = L0 * (0.5 + 0.3 * vary());
        const e = [at.x + Math.cos(ta) * tl, at.y + Math.sin(ta) * tl];
        const mid = [(at.x + e[0]) / 2 - Math.sin(ta) * tl * 0.12 * s, (at.y + e[1]) / 2 + Math.cos(ta) * tl * 0.12 * s];
        twigs += `M${f(at.x)} ${f(at.y)}Q${f(mid[0])} ${f(mid[1])} ${f(e[0])} ${f(e[1])}`;
        group.forEach((o, j) => {
          // the middle leaf runs on along the twig; the others fan out to either side of it
          const u = m === 1 ? 0 : (j - (m - 1) / 2) / ((m - 1) / 2);
          const l = leaf(e[0], e[1], ta + u * 1.05 + (vary() - 0.5) * 0.18, L0 * size(o), { hatch: true, rib: true, shade: true });
          if (o.when === newest) fresh += l; else d += l;
        });
      }
      for (let i = 0; i < acc.missed; i++) {
        const t = 0.78 + (0.18 * (i + 0.5)) / acc.missed, s = (n + i) % 2 ? 1 : -1, at = stalk(t, s);
        dotted += leaf(at.x, at.y, at.a + s * 0.95, L0 * 1.15, { hatch: false });
      }
      parts.leaves += `<g class="tp-leafs" data-account="${esc(acc.name)}">${P(twigs, LINE.fine)}${own(d, fresh)}${dots(dotted)}</g>`;
    }
    // the blue thread into every branch that ordered in the last thirty days; a won-back one's stitch
    if (blue && ordering.has(acc.name)) {
      const stop = slip ? 0.35 : 0.55;
      // from the limb's own thread, so the money is one line from the trunk to the branch
      parts.thread += `<path d="${poly([b.base, ...rb.pts.filter((q) => q.t <= stop).map((q) => q.p)])}" ${stroke("1px", blue)} data-account="${esc(acc.name)}"/>`;
    }
    if (blue && back) {
      const off = rb.pts.filter((q) => q.t >= 0.5).map((q) => [q.p[0] + q.n[0] * q.w * 0.45, q.p[1] + q.n[1] * q.w * 0.45]);
      // the stitches as short strokes, 3px long and 2.5px apart on screen at the zoom drawn, so they can be sewn in one by one
      parts.thread += `<path class="tp-stitch" d="${stitches(off, px(3), px(2.5))}" ${stroke("1.5px", blue)} data-account="${esc(acc.name)}"/>`;
    }
    // acorns: one per sealed call about this account, hanging under the branch
    if (!far && acc.calls.length) {
      acc.calls.forEach((call, i) => {
        const t = 0.42 + i * 0.16, p = b.curve.at(t);
        const s = close ? 1 : 0.8, x = p[0], y = p[1] + 3 * s;
        const stem = `M${f(x)} ${f(p[1])}L${f(x)} ${f(y)}`;
        const cup = `M${f(x - 3.2 * s)} ${f(y + 2 * s)}Q${f(x)} ${f(y - 1.8 * s)} ${f(x + 3.2 * s)} ${f(y + 2 * s)}L${f(x + 2.6 * s)} ${f(y + 3.6 * s)}Q${f(x)} ${f(y + 4.6 * s)} ${f(x - 2.6 * s)} ${f(y + 3.6 * s)}Z`;
        const cupHatch = `M${f(x - 2.2 * s)} ${f(y + 1.4 * s)}L${f(x - 1.4 * s)} ${f(y + 3.6 * s)}M${f(x)} ${f(y + 0.9 * s)}L${f(x)} ${f(y + 4 * s)}M${f(x + 2.2 * s)} ${f(y + 1.4 * s)}L${f(x + 1.4 * s)} ${f(y + 3.6 * s)}`;
        let svg = `<path d="${stem}" ${stroke(LINE.fine, ink)}/><path d="${cup}" fill="${PAPER}" ${stroke(LINE.fine, ink)}/><path d="${cupHatch}" ${stroke(LINE.fine, ink)}/>`;
        if (call.status === "landed") {
          const nut = `M${f(x - 2.5 * s)} ${f(y + 3.6 * s)}Q${f(x - 2.8 * s)} ${f(y + 8.8 * s)} ${f(x)} ${f(y + 10 * s)}Q${f(x + 2.8 * s)} ${f(y + 8.8 * s)} ${f(x + 2.5 * s)} ${f(y + 3.6 * s)}`;
          svg += `<path d="${nut}" fill="${PAPER}" ${stroke(LINE.fine, ink)}/>`;
          if (blue) svg += `<path d="M${f(x - 3.4 * s)} ${f(y + 3.2 * s)}Q${f(x)} ${f(y + 4.9 * s)} ${f(x + 3.4 * s)} ${f(y + 3.2 * s)}" ${stroke("1px", blue)}/>`;
        }
        if (close) svg += rosette(`${acc.name}|${call.sealed}|${call.list}`, 1.5 * s, { cx: x, cy: y + 1.7 * s, rings: 2, paper: false });
        parts.pics += `<g class="tp-acorn" data-status="${call.status}">${svg}</g>`;
      });
    }
    // a bud: a cross-sell Hubris spotted, closed, on the tip side
    if (!far && acc.bud && !lost) {
      const p = b.curve.at(0.86), dd = b.curve.tan(0.86), s = b.dir[0] < 0 ? -1 : 1;
      const a = Math.atan2(dd[1], dd[0]) - s * 0.8, c = Math.cos(a), sn = Math.sin(a), Lb = close ? 5.5 : 4.5;
      const Q = (u, v) => `${f(p[0] + u * c - v * sn)} ${f(p[1] + u * sn + v * c)}`;
      parts.pics += `<path d="M${Q(0, 0)}Q${Q(Lb * 0.4, Lb * 0.5)} ${Q(Lb, 0)}Q${Q(Lb * 0.4, -Lb * 0.5)} ${Q(0, 0)}M${Q(Lb * 0.35, -Lb * 0.12)}L${Q(Lb * 0.9, 0)}" fill="${PAPER}" ${stroke(LINE.fine, ink)} class="tp-bud"/>`;
    }
    // the medallion where the branch leaves its limb
    if (medal.has(acc.name)) {
      const r = close ? 6.2 : 7.5, [x, y] = b.base;
      let m = rosette(acc.name, r, { cx: x, cy: y, rings: 2 });
      m += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.62)}" fill="${PAPER}" ${stroke(LINE.fine, ink)}/>`
        + `<text x="${f(x)}" y="${f(y + r * 0.26)}" text-anchor="middle" font-family="var(--font-display)" font-size="${f(r * 0.72)}" fill="${lost ? INK3 : ink}">${esc(acc.initials)}</text>`;
      if (lost) {
        let h = "";
        for (let k = -4; k <= 4; k++) { const o = (k / 4.5) * r, hl = Math.sqrt(Math.max(0, r * r - o * o)) * 0.98; h += `M${f(x + o - hl * 0.7)} ${f(y - hl * 0.7)}L${f(x + o + hl * 0.7)} ${f(y + hl * 0.7)}`; }
        m += P(h, LINE.fine);
      }
      parts.pics += `<g class="tp-medallion">${m}</g>`;
      taken.push(rect(x, y, r * 2 + 1, r * 2 + 1, 0));
    }
    // the name strip waits until every branch is laid (below), so it can keep clear of all of them
    if (named.has(acc.name)) strips.push({ b, acc, tip, td, lost });
  }

  parts.leaves += leafy.sort((p, q) => p.y - q.y).map((x) => x.svg).join("");

  // ---- the name strips, the largest account first. Each goes where it covers the fewest lines and
  //      never another strip, a label or a picture. One that finds no room by its tip lies level
  //      farther out, traced back to its tip by a dotted hairline, so the far and middle levels name
  //      every account they promise (section 10.2) and none is dropped for want of room.
  const vs = Math.max(nameSize * 0.78, px(FIG));
  const room = (R) => R.every(([x, y]) => x > g.x0 + 4 && x < g.x1 - 4 && y > g.y0 + 4 && y < g.yg - 6) && !taken.some((Q) => overlaps(Q, R));
  const hides = (R, own) => covers(R, own) * 50 + lines.reduce((s, l) => s + covers(R, l), 0);
  const rank = (n) => { const i = first.indexOf(n); return i < 0 ? first.length : i; };
  strips.sort((x, y) => rank(x.acc.name) - rank(y.acc.name) || y.acc.yearCents - x.acc.yearCents || (x.acc.name < y.acc.name ? -1 : 1));
  for (const { b, acc, tip, td, lost } of strips) {
    const value = usd(acc.yearCents);
    const w = textW(acc.name, nameSize, 0.53) + textW(value, vs, 0.62) + (bought ? textW("bought ", vs, 0.55) : 0) + nameSize * 2.6, h = nameSize * 1.55;
    // the room a strip keeps: itself, and the gap asked for all round it
    const W2 = w + 2 * gap, H2 = h + 2 * gap;
    let ta = Math.atan2(td[1], td[0]) + (td[0] < 0 ? Math.PI : 0);
    if (ta > Math.PI) ta -= 2 * Math.PI;
    const out = td[0] < 0 ? -1 : 1;
    const tipOut = [tip[0] + td[0] * (phone ? 6 : 9), tip[1] + td[1] * (phone ? 6 : 9)];
    // first, the places by the tip, turned with the branch (at most 22 degrees off level)
    const ang0 = flat ? 0 : clamp(ta, -22 * DEG, 22 * DEG);
    const u = [Math.cos(ang0) * out, Math.sin(ang0) * out];
    let best = null;
    for (const al of [0.62, 1.1, 1.7, 2.4]) {
      for (const pe of [0, -1.15, 1.15, -2.3, 2.3, -3.5, 3.5]) {
        const cxy = [tipOut[0] + u[0] * w * 0.5 * al + -u[1] * h * pe, tipOut[1] + u[1] * w * 0.5 * al + u[0] * h * pe];
        const R = rect(cxy[0], cxy[1], W2, H2, ang0);
        if (!room(R)) continue;
        const cost = hides(R, b.line) + Math.abs(pe) * 0.5 + al * 0.3;
        if (!best || cost < best.cost) best = { cxy, R, cost, ang: ang0, figFirst: out > 0 };
        if (cost < 1.5) break;
      }
      if (best && best.cost < 1.5) break;
    }
    // then rings outward from the tip, the strip level, until a ring has room (and one more, to choose)
    if (!best) {
      const step = h * 1.1, reach = Math.hypot(width, height);
      for (let k = 1, after = -1; k * step < reach && after !== 0; k++, after -= after > 0 ? 1 : 0) {
        const r = k * step, n = Math.max(12, Math.round((2 * Math.PI * r) / (h * 1.5)));
        for (let i = 0; i < n; i++) {
          const th = (i / n) * 2 * Math.PI, cxy = [tipOut[0] + Math.cos(th) * r, tipOut[1] + Math.sin(th) * r];
          const R = rect(cxy[0], cxy[1], W2, H2, 0);
          if (!room(R)) continue;
          const cost = hides(R, b.line) + (r / h) * 1.5;
          if (!best || cost < best.cost) best = { cxy, R, cost, ang: 0, figFirst: cxy[0] > tip[0] };
        }
        if (best && after < 0) after = 2;
      }
    }
    // up close every account is named; with nowhere free, its strip sits at its tip as before
    if (!best && !close) continue;
    const { cxy, R, ang, figFirst } = best ?? { cxy: [tipOut[0] + u[0] * w * 0.31, tipOut[1] + u[1] * w * 0.31], ang: ang0, figFirst: out > 0 };
    taken.push(R ?? rect(cxy[0], cxy[1], W2, H2, ang));
    // one line of text, so the browser spaces the name and its figure and they never touch;
    // the figure sits at the end nearest the tip
    const fig = `<tspan font-family="var(--font)" font-size="${f(vs)}" font-weight="600" style="font-variant-numeric: tabular-nums" fill="${bought ? ink : blue ?? ink}">${bought ? `<tspan font-weight="400" fill="${INK3}">bought </tspan>` : ""}${value}</tspan>`;
    const nm = `<tspan fill="${lost ? INK3 : ink}">${esc(acc.name)}</tspan>`;
    parts.labels += `<g class="tp-name" data-account="${esc(acc.name)}" transform="translate(${f(cxy[0])} ${f(cxy[1])}) rotate(${f(ang / DEG)})">`
      + banner(0, 0, w, h, { notch: true })
      + `<text x="0" y="${f(nameSize * 0.34)}" text-anchor="middle" font-family="var(--font-display)" font-size="${f(nameSize)}" xml:space="preserve">${figFirst && !bought ? `${fig}  ${nm}` : `${nm}  ${fig}`}</text></g>`;
    // a hairline from the strip back to its tip, so a name moved off its tip is still traced
    if (R) {
      const near = R.reduce((m, q) => (Math.hypot(q[0] - tip[0], q[1] - tip[1]) < Math.hypot(m[0] - tip[0], m[1] - tip[1]) ? q : m), R[0]);
      if (Math.hypot(near[0] - tip[0], near[1] - tip[1]) > nameSize * 1.4) parts.labels = `<path d="M${f(tip[0])} ${f(tip[1])}L${f(near[0])} ${f(near[1])}" ${stroke(LINE.fine, INK3)} stroke-dasharray="1 2"/>` + parts.labels;
    }
  }

  // ---- the crest on the trunk, a third of the way up, and the Hubris pulse just above it
  if (crest) {
    const { x, y, w, h, py } = crest;
    const shield = `M${f(x - w / 2)} ${f(y - h / 2)}L${f(x + w / 2)} ${f(y - h / 2)}L${f(x + w / 2)} ${f(y + h * 0.05)}Q${f(x + w / 2)} ${f(y + h * 0.38)} ${f(x)} ${f(y + h / 2)}Q${f(x - w / 2)} ${f(y + h * 0.38)} ${f(x - w / 2)} ${f(y + h * 0.05)}Z`;
    const inner = `M${f(x - w / 2 + 3)} ${f(y - h / 2 + 3)}L${f(x + w / 2 - 3)} ${f(y - h / 2 + 3)}L${f(x + w / 2 - 3)} ${f(y + h * 0.04)}Q${f(x + w / 2 - 3)} ${f(y + h * 0.34)} ${f(x)} ${f(y + h / 2 - 4)}Q${f(x - w / 2 + 3)} ${f(y + h * 0.34)} ${f(x - w / 2 + 3)} ${f(y + h * 0.04)}Z`;
    const ini = tree.business.split(/\s+/).map((s) => s[0]).join("").slice(0, 2).toUpperCase();
    parts.front += `<g class="tp-crest"><path d="${shield}" fill="${PAPER}" ${stroke(LINE.trunk, ink)}/><path d="${inner}" ${stroke(LINE.fine, ink)}/>`
      + `<text x="${f(x)}" y="${f(y + w * 0.12)}" text-anchor="middle" font-family="var(--font-display)" font-size="${f(w * 0.42)}" letter-spacing="${f(w * 0.02)}" fill="${ink}">${esc(ini)}</text></g>`;
    if (blue) {
      parts.front += `<g class="tp-pulse"><circle cx="${f(x)}" cy="${f(py)}" r="${f(phone ? 6 : 8)}" fill="${PAPER}" ${stroke("1px", blue)} stroke-opacity="0.35"/><circle cx="${f(x)}" cy="${f(py)}" r="${f(phone ? 2.8 : 3.6)}" fill="${blue}"/></g>`;
    }
  }

  // ---- the tree at rest (section 10.2's motion table, task 16a): a faint blue pulse rises from the roots that
  //      bring money in, then up the trunk, every PULSE_S seconds. It rides the blue thread and nothing else,
  //      leaves a gap wherever a name, a figure, the crest or a label sits, and is drawn at rest: its dash
  //      waits before the start of its path, so the still frame is the tree as it was. The stylesheet plays
  //      it (.is-live, set by lib/motion.js breathe); asked for less motion, it never travels.
  let riseSvg = "";
  if (trunkWay) {
    // the swell is wider on the trunk, where it rides a 3px thread, than on a root's 1.5px one
    const wide = { "tp-rise-root": px(phone ? 5 : 6), "tp-rise-trunk": px(phone ? 6 : 8) };
    const pad = px(phone ? 5 : 6);
    const way = (pts) => {
      // the path in steps of about 3 units, cut wherever it would cross a name, a figure or a picture
      let d = "", pen = false;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[i + 1] ?? a, n = i < pts.length - 1 ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)) : 1;
        for (let k = 0; k < n; k++) {
          const p = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
          if (taken.some((R) => within(R, p, pad))) { pen = false; continue; }
          d += `${pen ? "L" : "M"}${f(p[0])} ${f(p[1])}`; pen = true;
        }
      }
      return d.includes("L") ? d : "";
    };
    const dash = (cls, d) => (d ? `<path class="${cls}" d="${d}" fill="none" stroke="${blue}" stroke-width="${f(wide[cls])}" stroke-opacity="0.32" stroke-linecap="round" stroke-linejoin="round" pathLength="100" stroke-dasharray="${RISE_DASH} ${200 - RISE_DASH}" stroke-dashoffset="${RISE_REST}"/>` : "");
    riseSvg = `<g class="tp-rise" style="--tp-rise: ${PULSE_S}s" aria-hidden="true">${rise.map((pts) => dash("tp-rise-root", way(pts))).join("")}${dash("tp-rise-trunk", way(trunkWay))}</g>`;
  }

  const vb = `${f(cam.x)} ${f(cam.y)} ${f(vw)} ${f(vh)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="tapestry" data-level="${level}" viewBox="${vb}" width="${width}" height="${height}" role="img" aria-label="${esc(`${tree.business}: the tree of its accounts`)}">`
    + `<rect x="0" y="0" width="${width}" height="${height}" fill="${PAPER}"/>`
    + `<g class="tp-ground">${parts.back}</g><g class="tp-roots">${parts.roots}</g><g class="tp-trunk">${parts.trunk}</g>`
    + `<g class="tp-limbs">${parts.limbs}</g><g class="tp-branches">${parts.branches}</g><g class="tp-leaves">${parts.leaves}</g>`
    + `<g class="tp-thread">${parts.thread}</g>${riseSvg}<g class="tp-pictures">${parts.pics}</g><g class="tp-labels">${parts.labels}</g>${parts.front}</svg>`;
}

/**
 * The camera on one thing (the home page's tour, docs/history/SPEC.md section 14.1): an account's branch by
 * its name, or "grey" for the first tool still paid for, centred at the close level's zoom and kept inside
 * the frame. Returns the view drawTapestry takes, or null when the tree has no such thing.
 */
export function focusOn(tree, target, { width = 1440, height = 1000, phone = false, zoom = CLOSE_ZOOM } = {}) {
  const g = layout(tree, { width, height, phone });
  let c;
  if (target === "grey") {
    if (!tree.grey.length) return null;
    const rootDepth = (g.bottom - g.yg) * (tree.accounts.length === 0 ? 0.42 : 0.7);
    const from = [g.x1 - 6, g.yg + rootDepth * 0.42], to = [g.cx + g.hw(g.yg) + 30, g.yg + 10];
    c = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  } else {
    const br = branches(tree, g).find((x) => x?.acc.name === target);
    if (!br) return null;
    c = br.curve.at(0.6);
  }
  const vw = width / zoom, vh = height / zoom;
  return { x: Math.round(clamp(c[0] - vw / 2, 0, width - vw)), y: Math.round(clamp(c[1] - vh / 2, 0, height - vh)), zoom };
}

const STATE_WORDS = { healthy: "on rhythm", slipping: "slipping: late on its usual order", lost: "lost: stopped ordering", won_back: "came back after it stopped" };
/** The same accounts as a plain list, for screen readers and the keyboard: name, state in words, the year. */
export function treeList(tree) {
  const items = [...tree.accounts].sort((a, b) => b.yearCents - a.yearCents)
    .map((a) => `<li>${esc(a.name)}: ${STATE_WORDS[a.state] ?? a.state}, ${usd(a.yearCents)} in the last year${a.calls.length ? `, ${a.calls.length} sealed call${a.calls.length === 1 ? "" : "s"}` : ""}</li>`);
  return `<ul class="tp-list">${items.join("")}</ul>`;
}

// ------------------------------------------------------------------------ one account --
/**
 * One account's branch on its own page (section 10.4, task 7d): left to right through time, the
 * oldest order at the trunk end and today at the tip, drawn at the close level. A leaf sits at each
 * order's date (its title gives the date, total and items); a dotted leaf at each order Hubris
 * expected and did not see; an acorn under the branch at each sealed call's date; a bud near the tip
 * for a cross-sell; a faint ruler of months beneath. A slipping or lost branch frays at the tip.
 *
 *   drawBranch(branch, { width, height, phone }) -> "<svg ...>"
 *   branch: lib/owner_account.js accountView(...).branch
 */
export function drawBranch(br, { width = 1120, height = 360, phone = false } = {}) {
  const x0 = phone ? 14 : 28, x1 = width - (phone ? 18 : 40);
  const yB = height * 0.42, rise = height * 0.22;
  const day = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
  const s0 = day(br.start), s1 = Math.max(day(br.end), s0 + 1);
  const tOf = (iso) => clamp((day(iso) - s0) / (s1 - s0), 0, 1);
  // control points evenly spaced in x, so time runs evenly along the branch
  const c = cubic([x0, yB + rise * 0.7], [x0 + (x1 - x0) / 3, yB - rise * 0.2], [x0 + (2 * (x1 - x0)) / 3, yB + rise * 0.25], [x1, yB - rise * 0.6]);
  const w0 = phone ? 8 : 12;
  const wAt = (t) => w0 * (1 - 0.72 * t) + 0.8;
  const ink = br.lost ? INK3 : INK;
  const P = (d, w, col = ink, extra = "") => (d ? `<path d="${d}" ${stroke(w, col)}${extra}/>` : "");
  const rb = ribbon(c, wAt, { steps: 90, lines: 4, waves: 2, fray: br.frayed ? 0.16 : 0, soot: br.lost ? 0.2 : 0, blunt: br.lost, seed: hash(br.start + br.end) });
  let out = `<g class="tp-branch-one">` + P(rb.outline, LINE.trunk) + P(rb.hatch, LINE.fine) + P(rb.sooted, LINE.fine, INK);
  if (!br.lost) out += P(curl(c.at(1), c.tan(1), -1, phone ? 6 : 9, { open: br.frayed }), LINE.branch);
  out += "</g>";

  // the ruler: a hairline under the branch and a tick and a label per month
  const yR = height - (phone ? 22 : 28);
  let ticks = `M${f(x0)} ${f(yR)}L${f(x1)} ${f(yR)}`, labels = "";
  const every = Math.max(1, Math.ceil(br.months.length / (phone ? 6 : 14)));
  br.months.forEach((m, i) => {
    const x = c.at(tOf(m.when))[0];
    ticks += `M${f(x)} ${f(yR - 4)}L${f(x)} ${f(yR + 4)}`;
    if (i % every === 0) labels += `<text x="${f(x)}" y="${f(yR + 18)}" text-anchor="middle" font-family="var(--font-mono)" font-size="${phone ? 9 : 11}" letter-spacing="0.08em" fill="${INK3}">${esc(m.label)}</text>`;
  });
  out += `<g class="tp-ruler">${P(ticks, LINE.fine, RULE2)}${labels}</g>`;

  // a leaf per order at its date, sized by its total among this account's orders, alternating sides
  const sorted = br.orders.map((o) => o.cents).sort((a, b) => a - b);
  const size = (cents) => { const r = sorted.indexOf(cents) / Math.max(1, sorted.length - 1); return r < 0.34 ? 0.8 : r < 0.67 ? 1 : 1.25; };
  const L0 = phone ? 14 : 24;
  // a leaf grows from the branch's edge on its side, so the branch's own lines never hide it
  const edge = (t, s) => { const p = c.at(t), d = c.tan(t), w = wAt(t) * 0.92; return [p[0] - d[1] * w * s, p[1] + d[0] * w * s]; };
  let leaves = "";
  br.orders.forEach((o, i) => {
    const t = tOf(o.when), p = edge(t, i % 2 ? 1 : -1), d = c.tan(t), s = i % 2 ? 1 : -1;
    const items = o.items.map((x) => `${x.qty ? `${x.qty} × ` : ""}${x.what}`).join("; ");
    leaves += `<g class="tp-order" tabindex="0" data-when="${o.when}"><title>${esc(`${o.said} · ${o.money}${items ? ` · ${items}` : ""}`)}</title>`
      + P(leaf(p[0], p[1], Math.atan2(d[1], d[0]) + s * 1.05, L0 * size(o.cents)), LINE.fine) + "</g>";
  });
  br.expected.forEach((e, i) => {
    const s = (br.orders.length + i) % 2 ? 1 : -1, t = tOf(e.when), p = edge(Math.min(t, 0.995), s), d = c.tan(t);
    leaves += `<g class="tp-expected" tabindex="0" data-when="${e.when}"><title>${esc(`Expected ${e.said}`)}</title>`
      + P(leaf(p[0], p[1], Math.atan2(d[1], d[0]) + s * 1.05, L0 * 1.1, { hatch: false }), LINE.branch, INK, ' stroke-dasharray="1.5 3"') + "</g>";
  });
  out += leaves;

  // acorns: one per sealed call, hanging under the branch at the day it was sealed
  br.calls.forEach((call, i) => {
    const p = c.at(tOf(call.sealed)), sc = phone ? 1.6 : 2.2;
    const x = p[0] + (i % 3 - 1) * 6, y = p[1] + w0 * 0.6 + 6 + (i % 2) * 8;
    const stem = `M${f(x)} ${f(p[1] + w0 * 0.3)}L${f(x)} ${f(y)}`;
    const cup = `M${f(x - 3.2 * sc)} ${f(y + 2 * sc)}Q${f(x)} ${f(y - 1.8 * sc)} ${f(x + 3.2 * sc)} ${f(y + 2 * sc)}L${f(x + 2.6 * sc)} ${f(y + 3.6 * sc)}Q${f(x)} ${f(y + 4.6 * sc)} ${f(x - 2.6 * sc)} ${f(y + 3.6 * sc)}Z`;
    let svg = P(stem, LINE.fine, INK) + `<path d="${cup}" fill="${PAPER}" ${stroke(LINE.fine, INK)}/>`;
    if (call.status === "landed") {
      const nut = `M${f(x - 2.5 * sc)} ${f(y + 3.6 * sc)}Q${f(x - 2.8 * sc)} ${f(y + 8.8 * sc)} ${f(x)} ${f(y + 10 * sc)}Q${f(x + 2.8 * sc)} ${f(y + 8.8 * sc)} ${f(x + 2.5 * sc)} ${f(y + 3.6 * sc)}`;
      svg += `<path d="${nut}" fill="${PAPER}" ${stroke(LINE.fine, INK)}/>` + `<path d="M${f(x - 3.4 * sc)} ${f(y + 3.2 * sc)}Q${f(x)} ${f(y + 4.9 * sc)} ${f(x + 3.4 * sc)} ${f(y + 3.2 * sc)}" ${stroke("1px", BLUE)}/>`;
    }
    svg += rosette(call.fingerprint ?? `${call.sealed}|${call.list}`, 1.5 * sc, { cx: x, cy: y + 1.7 * sc, rings: 2, paper: false });
    out += `<g class="tp-acorn" tabindex="0" data-status="${call.status ?? "open"}"><title>${esc(`Sealed ${call.sealed}: ${call.list ?? "a kept list"}`)}</title>${svg}</g>`;
  });

  // a bud near the tip: a product similar accounts order and this one does not
  if (br.bud && !br.lost) {
    const p = c.at(0.93), d = c.tan(0.93), a = Math.atan2(d[1], d[0]) - 0.9, co = Math.cos(a), sn = Math.sin(a), Lb = phone ? 7 : 10;
    const Q = (u, v) => `${f(p[0] + u * co - v * sn)} ${f(p[1] + u * sn + v * co)}`;
    out += `<path class="tp-bud" d="M${Q(0, 0)}Q${Q(Lb * 0.4, Lb * 0.5)} ${Q(Lb, 0)}Q${Q(Lb * 0.4, -Lb * 0.5)} ${Q(0, 0)}M${Q(Lb * 0.35, -Lb * 0.12)}L${Q(Lb * 0.9, 0)}" fill="${PAPER}" ${stroke(LINE.fine, INK)}><title>${esc(typeof br.bud === "string" ? `A product similar accounts order: ${br.bud}` : "A product similar accounts order and this one does not")}</title></path>`;
  }
  return `<svg class="tp-account" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(`Orders from ${br.start} to ${br.end}`)}" xmlns="http://www.w3.org/2000/svg">${out}</svg>`;
}

/**
 * The Verdict's cross-section of the trunk (section 10.5, task 7e): one ring a month, the newest
 * outside, each tagged with its month at twelve o'clock; each sealed call its own rosette (lib/rosette.js,
 * from its seal) on its month's ring, spaced evenly around it, blue-threaded if it landed, ink if it
 * missed, lighter while it waits for its grade. A month with no calls is a thinner, bare ring.
 *   rings: [{ month, tag, calls: [{ id, fingerprint, state, title }] }], oldest first
 */
export function drawRings(rings, { size = 520, phone = false } = {}) {
  const c = size / 2, R = c - (phone ? 10 : 16), r0 = size * 0.055, n = Math.max(1, rings.length);
  const gap = (R - r0) / n;
  // a ring of wood is never quite round: two slow waves, the same for the same month every time
  const ring = (r, seed) => {
    const a1 = (hash(seed) % 628) / 100, a2 = (hash(`${seed}*`) % 628) / 100;
    let d = "";
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * Math.PI * 2, rr = r * (1 + 0.005 * Math.sin(3 * t + a1) + 0.003 * Math.sin(7 * t + a2));
      d += `${i ? "L" : "M"}${f(c + rr * Math.cos(t))} ${f(c + rr * Math.sin(t))}`;
    }
    return `${d}Z`;
  };
  let wood = "";
  // the rays: fine lines from the pith to the bark, the grain every cross-section shows
  let rays = "";
  for (let i = 0; i < 24; i++) { const t = (i / 24) * Math.PI * 2 + 0.07; rays += `M${f(c + r0 * Math.cos(t))} ${f(c + r0 * Math.sin(t))}L${f(c + R * 0.98 * Math.cos(t))} ${f(c + R * 0.98 * Math.sin(t))}`; }
  wood += `<path d="${rays}" ${stroke(LINE.fine, RULE2)}/>`;
  wood += `<path d="${ring(r0 * 0.45, "pith")}" ${stroke(LINE.fine, INK)}/><path d="${ring(r0, "pith2")}" ${stroke(LINE.fine, INK)}/>`;
  let marks = "", tags = "";
  rings.forEach((m, k) => {
    const r = r0 + gap * (k + 1), bare = !m.calls.length;
    wood += `<path d="${ring(r, m.month)}" ${stroke(bare ? LINE.fine : LINE.branch, bare ? INK3 : INK)}/>`;
    if (!bare && gap > 10) wood += `<path d="${ring(r - Math.min(4, gap * 0.12), `${m.month}-late`)}" ${stroke(LINE.fine, INK3)}/>`;
    const fs = phone ? 9 : 10.5, w = m.tag.length * fs * 0.72 + 10;
    tags += `<g class="vd-tag"><rect x="${f(c - w / 2)}" y="${f(c - r - fs * 0.75)}" width="${f(w)}" height="${f(fs * 1.5)}" fill="${PAPER}"/>`
      + `<text x="${f(c)}" y="${f(c - r + fs * 0.38)}" text-anchor="middle" font-family="var(--font-mono)" font-size="${fs}" letter-spacing="0.08em" fill="${bare ? INK3 : INK}">${esc(m.tag)}</text></g>`;
    const k1 = m.calls.length + 1;
    const rs = Math.max(phone ? 14 : 18, Math.min(gap * 0.82, ((2 * Math.PI * r) / k1) * 0.7, size * 0.11));
    m.calls.forEach((call, j) => {
      const t = -Math.PI / 2 + (2 * Math.PI * (j + 1)) / k1, x = c + r * Math.cos(t), y = c + r * Math.sin(t);
      const svg = sealRosette(call.fingerprint, { size: Math.round(rs), landed: call.state === "landed", title: call.title })
        .replace("<svg ", `<svg x="${f(x - rs / 2)}" y="${f(y - rs / 2)}" `);
      const waiting = call.state !== "landed" && call.state !== "missed";
      marks += `<g class="vd-ros${waiting ? " is-waiting" : ""}" data-vd-call="${esc(call.id)}" data-state="${esc(call.state)}" tabindex="0" role="button">`
        + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rs / 2)}" fill="${PAPER}"/>${svg}</g>`;
    });
  });
  // the bark: a heavier ring outside the newest month, hatched across
  let bark = "";
  for (let i = 0; i < 180; i++) { const t = (i / 180) * Math.PI * 2, a = R + 2, b = R + (phone ? 6 : 9) + (hash(`b${i}`) % 3); bark += `M${f(c + a * Math.cos(t))} ${f(c + a * Math.sin(t))}L${f(c + b * Math.cos(t + 0.01))} ${f(c + b * Math.sin(t + 0.01))}`; }
  wood += `<path d="${ring(R + 1, "bark")}" ${stroke(LINE.trunk, INK)}/><path d="${bark}" ${stroke(LINE.fine, INK3)}/>`;
  const label = rings.length ? `Your business from ${rings[0].tag} to ${rings.at(-1).tag}, one ring a month` : "Your business";
  return `<svg class="vd-rings" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg">${wood}${tags}${marks}</svg>`;
}

/**
 * The Wiring's view below ground (section 10.7, task 7f): the ground line across the top with the
 * trunk's base just above it, and a root from the base down to each source's plate, spaced evenly
 * across. A live root is three strands; a stale one thin and broken; a broken one snapped; a grey one
 * (a tool still charging) in the grey; the last, "Add a source", a faint dotted root with a plus.
 *   roots: [{ key, health: "live" | "stale" | "broken" | "grey" }], drawn left to right, then the add root
 */
export function drawWiring(roots, { width = 1120, height = 240, phone = false } = {}) {
  const n = roots.length + 1, g = phone ? 26 : 34, c = width / 2, bottom = height - 4;
  const xs = Array.from({ length: n }, (_, i) => (width * (i + 0.5)) / n);
  let earth = "";
  // the engraved earth: short level strokes, the same every time
  for (let i = 0; i < Math.round(width / (phone ? 9 : 7)); i++) {
    const h = hash(`earth${i}`), x = (h % 1000) / 1000 * width, y = g + 10 + ((h >>> 10) % 1000) / 1000 * (height - g - 14), l = 3 + (h >>> 20) % 6;
    earth += `M${f(x)} ${f(y)}h${l}`;
  }
  let out = `<path d="${earth}" ${stroke(LINE.fine, RULE2)}/>`;
  out += `<path d="M0 ${f(g)}H${f(width)}" ${stroke(LINE.branch, INK)}/><path d="M0 ${f(g + 3)}H${f(width)}" ${stroke(LINE.fine, INK3)}/>`;
  // the trunk's base above the ground, flaring into it
  const tw = phone ? 22 : 30;
  out += `<path d="M${f(c - tw)} 0C${f(c - tw)} ${f(g * 0.6)} ${f(c - tw * 1.5)} ${f(g * 0.9)} ${f(c - tw * 2)} ${f(g)}M${f(c + tw)} 0C${f(c + tw)} ${f(g * 0.6)} ${f(c + tw * 1.5)} ${f(g * 0.9)} ${f(c + tw * 2)} ${f(g)}" ${stroke(LINE.trunk, INK)}/>`;
  let hatch = "";
  for (let k = -3; k <= 3; k++) hatch += `M${f(c + k * tw * 0.26)} 0V${f(g - 4 - Math.abs(k))}`;
  out += `<path d="${hatch}" ${stroke(LINE.fine, INK3)}/>`;
  const curve = (x1, dx = 0) => {
    const x0 = c + (x1 - c) * 0.06 + dx, y0 = g + 2;
    return [[x0, y0], [x0 + (x1 - x0) * 0.05, y0 + (bottom - y0) * 0.5], [x1 + dx * 0.4, y0 + (bottom - y0) * 0.45], [x1 + dx * 0.25, bottom]];
  };
  const path = (p, t0 = 0, t1 = 1) => {
    let d = "";
    for (let i = 0; i <= 24; i++) {
      const t = t0 + ((t1 - t0) * i) / 24, u = 1 - t;
      const x = u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0];
      const y = u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1];
      d += `${i ? "L" : "M"}${f(x)} ${f(y)}`;
    }
    return d;
  };
  roots.forEach((r, i) => {
    const x = xs[i];
    let svg = "";
    if (r.health === "stale") svg = `<path d="${path(curve(x))}" ${stroke(LINE.fine, INK3)} stroke-dasharray="7 5"/>`;
    else if (r.health === "broken") {
      // snapped: the root stops, a gap, and the broken end lies below it
      svg = [-1.6, 0, 1.6].map((dx) => `<path d="${path(curve(x, dx), 0, 0.58)}" ${stroke(LINE.fine, INK)}/>`).join("")
        + `<path d="${path(curve(x), 0.68, 0.9)}" ${stroke(LINE.fine, INK3)}/>`;
    } else {
      const col = r.health === "grey" ? GREY : INK;
      svg = [-1.6, 0, 1.6].map((dx) => `<path d="${path(curve(x, dx))}" ${stroke(dx ? LINE.fine : LINE.branch, col)}/>`).join("");
    }
    out += `<g class="wr-root" data-root="${esc(r.key)}" data-health="${esc(r.health)}">${svg}</g>`;
  });
  const xa = xs[n - 1];
  out += `<g class="wr-root" data-root="add" data-health="add"><path d="${path(curve(xa))}" ${stroke(LINE.fine, INK3)} stroke-dasharray="1.5 4"/>`
    + `<path d="M${f(xa - 5)} ${f(bottom - 5)}h10M${f(xa)} ${f(bottom - 10)}v10" ${stroke(LINE.branch, INK3)}/></g>`;
  return `<svg class="wr-ground-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Your sources, below ground" xmlns="http://www.w3.org/2000/svg">${out}</svg>`;
}

/**
 * The Audience (section 10.6, task 7f-2): the path from the tree drawn large. Flat engraved stepping
 * stones wind from the lower left toward the foot of the trunk at the right, one a booking, the soonest
 * the nearest and largest. Each carries its day and time in Newsreader and its type and account in the
 * monospace. Today's stones sit on a darker strip of ground tagged TODAY. stones come from
 * lib/owner_audience.js audienceView; only the first few are drawn (the list beside it has them all).
 */
export function drawPath(stones, { width = 1120, height = 440, phone = false } = {}) {
  const gy = Math.round(height * 0.18), bottom = height - 2;
  const fx = width * (phone ? 0.8 : 0.86), tw = phone ? 16 : 26;
  let out = "";
  // the earth: short level strokes, closer together toward the horizon, the same every time
  let earth = "";
  for (let i = 0; i < Math.round(width / (phone ? 8 : 6)); i++) {
    const h = hash(`path-earth${i}`), v = ((h >>> 10) % 1000) / 1000;
    const x = (h % 1000) / 1000 * width, y = gy + 6 + v * v * (bottom - gy - 8), l = 2 + (y - gy) / (bottom - gy) * 6;
    earth += `M${f(x)} ${f(y)}h${f(l)}`;
  }
  out += `<path d="${earth}" ${stroke(LINE.fine, RULE2)}/>`;
  out += `<path d="M0 ${f(gy)}H${f(width)}" ${stroke(LINE.branch, INK)}/><path d="M0 ${f(gy + 3)}H${f(width)}" ${stroke(LINE.fine, INK3)}/>`;
  // the trunk's foot, flaring into the ground
  out += `<path d="M${f(fx - tw)} 0C${f(fx - tw)} ${f(gy * 0.6)} ${f(fx - tw * 1.5)} ${f(gy * 0.9)} ${f(fx - tw * 2)} ${f(gy)}M${f(fx + tw)} 0C${f(fx + tw)} ${f(gy * 0.6)} ${f(fx + tw * 1.5)} ${f(gy * 0.9)} ${f(fx + tw * 2)} ${f(gy)}" ${stroke(LINE.trunk, INK)}/>`;
  let hatch = "";
  for (let k = -3; k <= 3; k++) hatch += `M${f(fx + k * tw * 0.26)} 0V${f(gy - 3 - Math.abs(k))}`;
  out += `<path d="${hatch}" ${stroke(LINE.fine, INK3)}/>`;

  // the path: a band narrowing with distance, from the lower left to the trunk's foot
  const H = bottom - gy;
  const c = cubic([width * (phone ? 0.2 : 0.12), bottom + H * 0.12], [width * (phone ? 0.62 : 0.5), bottom - H * 0.3], [width * (phone ? 0.3 : 0.36), gy + H * 0.36], [fx - tw * 0.3, gy + 3]);
  const near = phone ? 40 : 70, back = phone ? 6 : 9;
  const half = (t) => near * (1 - t) + back * t;
  const edge = (t, side, k = 1) => { const [x, y] = c.at(t), [dx, dy] = c.tan(t); return [x - dy * half(t) * side * k, y + dx * half(t) * side * k]; };
  const steps = Array.from({ length: 41 }, (_, i) => i / 40);
  const band = Array.from({ length: 49 }, (_, i) => -0.2 + (i * 1.2) / 48);   // the near end runs past the frame
  const shown = stones.slice(0, phone ? 4 : 6), n = shown.length;
  const ts = n === 1 ? [0.24] : shown.map((_, i) => 0.2 + (i * 0.64) / Math.max(n - 1, 1));
  // today's stones on a darker strip of ground at their distance, level across, tagged TODAY
  const todays = ts.filter((_, i) => shown[i].today);
  if (todays.length) {
    const ys = todays.map((t) => c.at(t)[1]), pad = half(todays[0]) * 0.5 + 14;
    const y0 = Math.max(gy + 6, Math.min(...ys) - pad), y1 = Math.min(bottom, Math.max(...ys) + pad);
    out += `<path class="au-strip" d="M0 ${f(y0)}H${f(width)}V${f(y1)}H0Z" fill="var(--paper-2, #f0eee8)"/>`
      + `<path d="M0 ${f(y0)}H${f(width)}M0 ${f(y1)}H${f(width)}" ${stroke(LINE.fine, RULE2)}/>`;
    out += `<text class="au-today" x="${phone ? 4 : 6}" y="${f(y0 + 14)}">TODAY</text>`;
  }
  out += `<path d="${poly(band.map((t) => edge(t, 1)))}" ${stroke(LINE.fine, INK3)}/><path d="${poly(band.map((t) => edge(t, -1)))}" ${stroke(LINE.fine, INK3)}/>`;
  // gravel along the band
  let gravel = "";
  for (let i = 0; i < (phone ? 70 : 140); i++) {
    const h = hash(`gravel${i}`), t = (h % 1000) / 1000, side = (((h >>> 10) % 1000) / 1000) * 1.8 - 0.9;
    const [x, y] = edge(t, side);
    gravel += `M${f(x)} ${f(y)}h${f(1 + (1 - t))}`;
  }
  out += `<path d="${gravel}" ${stroke(LINE.fine, GREY)}/>`;

  // each stone's place, and its label's: above or below it in turn, as before, unless that would run into a
  // label already placed or another stone (two bookings a day apart sit close), then the other side, then
  // beside it; the nearest stone is placed first, so it keeps its place
  const margin = phone ? 4 : 8;
  const geo = shown.map((s, i) => {
    const t = ts[i], [x, y] = c.at(t), k = 1 - t * 0.72, rx = half(t) * 0.82, ry = rx * 0.3, th = ry * 0.45;
    return { x, y, k, rx, ry, th, dayPx: (phone ? 11 : 13) + 5 * k, tagPx: (phone ? 8 : 9) + 2 * k };
  });
  const hits = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const taken = geo.map((g) => [g.x - g.rx, g.y - g.ry, g.x + g.rx, g.y + g.ry + g.th * 2]);
  for (const [i, g] of geo.entries()) {
    const s = shown[i];
    const w = Math.max(`${s.day} · ${s.when}`.length * g.dayPx * 0.5, s.tag.length * g.tagPx * 0.72);
    const centred = g.x - g.rx < margin + 40 ? "start" : g.x + g.rx > width - margin - 40 ? "end" : "middle";
    const at = (anchor, lx, ly) => {
      const x0 = anchor === "start" ? lx : anchor === "end" ? lx - w : lx - w / 2;
      return { anchor, lx, ly, box: [x0 - 3, ly - g.dayPx - 3, x0 + w + 3, ly + g.tagPx + 8] };
    };
    const lxOf = (a) => (a === "start" ? Math.max(margin, g.x - g.rx) : a === "end" ? Math.min(width - margin, g.x + g.rx) : g.x);
    const above = at(centred, lxOf(centred), g.y - g.ry - 6 - g.tagPx - 4), below = at(centred, lxOf(centred), g.y + g.ry + g.th * 2 + g.dayPx + 4);
    const mid = g.y + (g.dayPx - g.tagPx - 5) / 2;
    const tries = [...(i % 2 === 0 ? [above, below] : [below, above]), at("start", g.x + g.rx + 10, mid), at("end", g.x - g.rx - 10, mid)];
    const fits = (p) => p.box[0] >= 0 && p.box[2] <= width && p.box[1] >= 0 && p.box[3] <= height
      && !taken.some((b, j) => j !== i && hits(p.box, b));
    g.label = tries.find(fits) ?? tries[0];
    taken.push(g.label.box);
  }

  // the stones, back to front so the nearer overlaps the farther
  const drawn = [];
  for (let i = n - 1; i >= 0; i--) {
    const s = shown[i];
    const { x, y, rx, ry, th } = geo[i];
    const r = rng(hash(`stone${s.id}`));
    const rim = Array.from({ length: 18 }, (_, j) => {
      const a = (j / 18) * Math.PI * 2, w = 1 + (r() - 0.5) * 0.12;
      return [x + Math.cos(a) * rx * w, y + Math.sin(a) * ry * w];
    });
    let d = `${poly(rim)}Z`;
    // the slab's near edge, and two engraved lines on its face
    d += `M${f(x - rx * 0.97)} ${f(y + ry * 0.2)}Q${f(x)} ${f(y + ry + th * 2.2)} ${f(x + rx * 0.97)} ${f(y + ry * 0.2)}`;
    d += `M${f(x - rx * 0.5)} ${f(y + ry * 0.35)}L${f(x + rx * 0.42)} ${f(y + ry * 0.35)}M${f(x - rx * 0.28)} ${f(y + ry * 0.66)}L${f(x + rx * 0.3)} ${f(y + ry * 0.66)}`;
    const { dayPx, tagPx, label: { anchor, lx, ly } } = geo[i];
    const label = `<text class="au-day" x="${f(lx)}" y="${f(ly)}" text-anchor="${anchor}" font-size="${f(dayPx)}">${esc(s.day)} · ${esc(s.when)}</text>`
      + `<text class="au-tag" x="${f(lx)}" y="${f(ly + tagPx + 5)}" text-anchor="${anchor}" font-size="${f(tagPx)}">${esc(s.tag)}</text>`;
    drawn.push(`<g class="au-stone" data-booking="${esc(s.id)}"${s.today ? " data-today" : ""} tabindex="0" role="button" aria-label="${esc(`${s.day}, ${s.when}: ${s.type} for ${s.account}`)}">`
      + `<path d="${d}" fill="${PAPER}" ${stroke(LINE.branch, INK)}/>${label}</g>`);
  }
  out += drawn.join("");
  return `<svg class="au-path-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Your bookings, a path to the tree" xmlns="http://www.w3.org/2000/svg">${out}</svg>`;
}

// ------------------------------------------------------------------------------ the Forest --
/**
 * One client as a small engraved tree (section 12, task 8a), standing on the ground at (cx, gy), h tall,
 * at the far level of detail: a hatched trunk, three limbs, and an oak's scalloped crown shaded on the
 * side away from the light, drawn from the client's id so it is the same tree every visit. A sapling
 * (not yet $1,000 proven) is smaller and lighter; a slipping client's crown frays, its edge broken and
 * its lobes coming loose on the right; a paused one is drawn in the second neutral.
 */
function smallTree(cx, gy, h, { seed = "x", sapling = false, slipping = false, paused = false } = {}) {
  const col = paused ? GREY : INK, g = rng(seed);
  const s = sapling ? h * 0.6 : h;
  const lean = (g() - 0.5) * s * 0.07;
  const top = [cx + lean, gy - s * 0.42];
  const tw = sapling ? s * 0.04 : s * 0.06;
  const rt = ribbon(quad([cx, gy], [cx - lean * 0.4, gy - s * 0.2], top), (t) => tw * (1 - t * 0.4), { steps: 14, lines: sapling ? 1 : 3, seed: hash(seed) });
  let out = `<path d="${rt.outline}" ${stroke(LINE.branch, col)}/><path d="${rt.hatch}" ${stroke(LINE.fine, col)}/>`;
  // three limbs from the top of the trunk into the crown
  let limbs = "";
  for (const a of [-125, -90, -55]) {
    const r = a * DEG + (g() - 0.5) * 0.2, len = s * (a === -90 ? 0.2 : 0.17);
    limbs += `M${f(top[0])} ${f(top[1])}q${f(Math.cos(r + 0.3) * len * 0.5)} ${f(Math.sin(r + 0.3) * len * 0.5)} ${f(Math.cos(r) * len)} ${f(Math.sin(r) * len)}`;
  }
  out += `<path d="${limbs}" ${stroke(LINE.branch, col)}/>`;
  // the crown: an ellipse of lobes, each a small arc bulging outward
  const cc = [top[0], top[1] - s * 0.24], rx = s * (sapling ? 0.3 : 0.4), ry = s * (sapling ? 0.24 : 0.3);
  const lobes = sapling ? 8 : 11, phase = g() * Math.PI;
  const rim = (a, k = 1) => [cc[0] + Math.cos(a) * rx * k, cc[1] + Math.sin(a) * ry * k];
  let edge = "", loose = "";
  for (let k = 0; k < lobes; k++) {
    const a0 = phase + (k / lobes) * Math.PI * 2, a1 = phase + ((k + 1) / lobes) * Math.PI * 2, am = (a0 + a1) / 2;
    const p0 = rim(a0), p1 = rim(a1), bulge = rim(am, 1.22 + (g() - 0.5) * 0.1);
    // a slipping crown loses lobes on its lower right, where they hang loose below their place
    const side = Math.cos(am) > 0.15 && Math.sin(am) > -0.4;
    if (slipping && side && k % 2 === 0) {
      const drop = s * 0.05;
      loose += `M${f(p0[0] + 2)} ${f(p0[1] + drop)}Q${f(bulge[0] + 3)} ${f(bulge[1] + drop * 1.6)} ${f(p1[0] + 2)} ${f(p1[1] + drop * 1.2)}`;
      continue;
    }
    edge += `M${f(p0[0])} ${f(p0[1])}Q${f(bulge[0])} ${f(bulge[1])} ${f(p1[0])} ${f(p1[1])}`;
  }
  out += `<path d="${edge}" ${stroke(LINE.branch, col)}/>`;
  if (loose) out += `<path d="${loose}" ${stroke(LINE.fine, col)} stroke-dasharray="2 2"/>`;
  // the shade: short parallel strokes inside the crown, crowding on the lower right, away from the light
  let shade = "";
  const n = sapling ? 7 : 16;
  for (let k = 0; k < n; k++) {
    const u = 0.15 + (k / n) * 0.8, a = (-20 + u * 120) * DEG, rr = 0.55 + g() * 0.35;
    const p = rim(a, rr), l = s * (0.05 + g() * 0.03);
    if (slipping && Math.cos(a) > 0.15 && g() < 0.5) continue;
    shade += `M${f(p[0] - l * 0.7)} ${f(p[1] - l * 0.3)}l${f(l * 1.4)} ${f(l * 0.6)}`;
  }
  out += `<path d="${shade}" ${stroke(LINE.fine, col)}/>`;
  // two short roots into the ground
  out += `<path d="M${f(cx - tw)} ${f(gy)}q${f(-s * 0.06)} ${f(s * 0.02)} ${f(-s * 0.13)} ${f(s * 0.05)}M${f(cx + tw)} ${f(gy)}q${f(s * 0.06)} ${f(s * 0.02)} ${f(s * 0.13)} ${f(s * 0.05)}" ${stroke(LINE.fine, col)}/>`;
  return out;
}

/**
 * The forest (section 12): every client a small tree about 120px tall on a shared ground line, oldest at
 * the left, each with its name on a banner beneath and its proven dollars this month in the blue. Rows
 * wrap to the width; a phone, or a forest past 60 trees, is one row that scrolls sideways.
 *   trees: [{ id, name, proven, sapling, slipping, paused }] (proven: "$4,576", already words)
 *   -> { svg, width, height }
 */
export function drawForest(trees, { width = 1000, phone = false, row = false } = {}) {
  const colW = phone ? 132 : 150, treeH = 120, rowH = treeH + 64;
  const oneRow = row || phone || trees.length > 60;
  const perRow = oneRow ? Math.max(1, trees.length) : Math.max(1, Math.floor(width / colW));
  const rows = Math.max(1, Math.ceil(trees.length / perRow));
  const W = oneRow ? Math.max(width, perRow * colW) : width, H = rows * rowH + 8;
  let out = "";
  for (let r = 0; r < rows; r++) {
    const gy = r * rowH + treeH + 6;
    out += `<path d="M0 ${f(gy)}H${f(W)}" ${stroke(LINE.branch, INK)}/><path d="M0 ${f(gy + 3)}H${f(W)}" ${stroke(LINE.fine, INK3)}/>`;
  }
  trees.forEach((t, i) => {
    const r = Math.floor(i / perRow), c = i % perRow;
    const cx = c * colW + colW / 2, gy = r * rowH + treeH + 6;
    const name = t.name.length > 15 ? `${t.name.slice(0, 14).trimEnd()}…` : t.name;
    const state = t.paused ? "paused" : t.slipping ? "slipping" : t.sapling ? "sapling" : "healthy";
    out += `<a class="fo-tree" href="#client=${encodeURIComponent(t.id)}" data-client="${esc(t.id)}" data-state="${state}" aria-label="${esc(`${t.name}, ${t.proven} proven this month${t.slipping ? ", slipping" : ""}${t.paused ? ", paused" : ""}${t.sapling ? ", not yet $1,000 proven" : ""}`)}">`
      + `<rect x="${f(cx - colW / 2)}" y="${f(gy - treeH)}" width="${colW}" height="${rowH - 8}" fill="transparent"/>`
      + smallTree(cx, gy, treeH - 8, { seed: t.id, sapling: t.sapling, slipping: t.slipping, paused: t.paused })
      + banner(cx, gy + 20, colW - 22, 22, { notch: true })
      + `<text x="${f(cx)}" y="${f(gy + 24)}" text-anchor="middle" font-family="var(--font-mono)" font-size="10" letter-spacing=".3" fill="${t.paused ? GREY : INK}">${esc(name.toUpperCase())}</text>`
      + `<text x="${f(cx)}" y="${f(gy + 48)}" text-anchor="middle" font-family="var(--font-display)" font-size="17" fill="${t.paused ? GREY : BLUE}">${esc(t.proven)}</text></a>`;
  });
  return { width: W, height: H, svg: `<svg class="fo-forest-svg" viewBox="0 0 ${f(W)} ${H}" width="${f(W)}" height="${H}" role="img" aria-label="Every client as a tree" xmlns="http://www.w3.org/2000/svg">${out}</svg>` };
}

/** The pipeline's five stages as engravings growing left to right: a seed, a sprout, a sapling, a young tree, a full tree. */
export function drawStage(i, { size = 56 } = {}) {
  const gy = size - 4, cx = size / 2;
  let out = `<path d="M${f(size * 0.12)} ${f(gy)}H${f(size * 0.88)}" ${stroke(LINE.fine, INK)}/>`;
  if (i === 0) {
    // a seed in the ground, a hair of a shoot
    out += `<path d="M${f(cx - 5)} ${f(gy + 0.5)}q5 -6 10 0q-5 4 -10 0z" ${stroke(LINE.fine, INK)}/><path d="M${f(cx)} ${f(gy - 2)}q1 -5 4 -7" ${stroke(LINE.fine, INK)}/>`;
  } else if (i === 1) {
    out += `<path d="M${f(cx)} ${f(gy)}q-1 -9 1 -16" ${stroke(LINE.branch, INK)}/><path d="${leaf(cx + 1, gy - 14, -0.6, 7, { hatch: false })}${leaf(cx + 0.5, gy - 11, -2.5, 6, { hatch: false })}" ${stroke(LINE.fine, INK)}/>`;
  } else {
    out += smallTree(cx, gy, size * [0, 0, 0.88, 0.76, 0.9][i], { seed: `stage${i}`, sapling: i === 2 });
  }
  return `<svg class="fo-stage" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${out}</svg>`;
}
