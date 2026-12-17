/**
 * The tree's motion (docs/history/SPEC.md sections 9.2 and 10.2's motion table, task 16a), in one place for
 * every page that moves a tree: the owner app's Home (assets/owner-tree.js) and the demo's reveal
 * (assets/forest-app.js). (The home page's sample tree left with the FDE home page of 2026-12-12.)
 *
 *   PULSE_S             the at-rest pulse's cycle, in seconds: lib/tree.js writes it on the drawing, and
 *                       assets/hubricon.css plays it (.is-live .tp-rise-root, .tp-rise-trunk)
 *   GLIDE_MS            the camera's glide, about half a second
 *   ease(u)             the site's --ease-out curve, cubic-bezier(0.16, 1, 0.3, 1): no bounce, no overshoot
 *   frameAt(a, b, u)    the viewBox a glide shows at u (0 to 1) of its time
 *   glide(svg, to, o)   moves an <svg>'s viewBox to `to` over GLIDE_MS; asked for less motion, it cuts
 *   breathe(el)         lets the pulse play on a tree's figure (.is-live), paused while the tab is hidden
 *   beat(el, cls, ms)   a class for one beat, then gone (a room gliding in; 16b's events)
 *   calmNow()           true when the person asked for less motion
 *
 * No timer runs per frame except a glide's own, which stops when it lands. The pulse is CSS on the drawing,
 * so it costs the page nothing. Nothing that moves is blank before it plays: a glide starts from the
 * picture already on screen, and the pulse is drawn at rest, so the tree is whole without it.
 */
export const PULSE_S = 6;
export const GLIDE_MS = 500;

// --ease-out in assets/hubricon.css: x(t) and y(t) of the cubic Bézier through (0,0), (.16,1), (.3,1), (1,1)
const [X1, Y1, X2, Y2] = [0.16, 1, 0.3, 1];
const bez = (a, b, t) => 3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t * t + t ** 3;
/** The --ease-out curve at u, the share of the glide's time gone: the share of the way travelled. */
export function ease(u) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  let lo = 0, hi = 1, t = u;
  for (let i = 0; i < 40; i++) { t = (lo + hi) / 2; if (bez(X1, X2, t) < u) lo = t; else hi = t; }
  return bez(Y1, Y2, t);
}

const r1 = (n) => Math.round(n * 10) / 10;
/** The viewBox [x, y, w, h] a glide from `a` to `b` shows at u of its time, to the tenth. */
export const frameAt = (a, b, u) => a.map((v, i) => r1(v + (b[i] - v) * ease(Math.min(1, Math.max(0, u)))));

/** A camera ({ x, y, zoom }) as the viewBox of a drawing `width` by `height`, and back. */
export const boxOf = (v, { width, height }) => [r1(v.x), r1(v.y), r1(width / v.zoom), r1(height / v.zoom)];
export const viewOf = (box, { width }) => ({ x: box[0], y: box[1], zoom: width / box[2] });

/** True when the person asked for less motion. */
export const calmNow = (w = globalThis) => Boolean(w.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

const gliding = new WeakMap();
/**
 * Moves `svg`'s viewBox to `to` ([x, y, w, h]) over `ms`, on the --ease-out curve, from wherever it is now; a
 * new glide on the same svg takes over from the old one. Asked for less motion it is an instant cut. `done`
 * runs once the camera has landed. Returns a function that stops it where it is.
 */
export function glide(svg, to, { ms = GLIDE_MS, calm = calmNow(), done = null,
  raf = (f) => requestAnimationFrame(f), caf = (id) => cancelAnimationFrame(id), now = () => performance.now() } = {}) {
  gliding.get(svg)?.();
  const target = to.map(r1);
  if (calm || ms <= 0) { svg.setAttribute("viewBox", target.join(" ")); done?.(); return () => {}; }
  const from = svg.getAttribute("viewBox").trim().split(/[\s,]+/).map(Number);
  const t0 = now();
  let id = 0;
  const step = () => {
    const u = Math.min(1, (now() - t0) / ms);
    svg.setAttribute("viewBox", frameAt(from, target, u).join(" "));
    if (u < 1) { id = raf(step); return; }
    gliding.delete(svg);
    done?.();
  };
  id = raf(step);
  const stop = () => { caf(id); gliding.delete(svg); };
  gliding.set(svg, stop);
  return stop;
}

let watching = false;
/**
 * The at-rest pulse plays on `el` (a tree's figure, or the top bar's Hubris pulse): the script sets .is-live,
 * which the stylesheet's motion rules wait for, and .is-paused while the tab is hidden. Asked for less motion,
 * nothing is set, so nothing travels.
 */
export function breathe(el, { calm = calmNow(), doc = globalThis.document } = {}) {
  if (!el || calm) return false;
  el.classList.add("is-live");
  el.setAttribute("data-breathe", "");
  if (doc?.hidden) el.classList.add("is-paused");
  if (!watching && doc?.addEventListener) {
    watching = true;
    doc.addEventListener("visibilitychange", () => {
      for (const x of doc.querySelectorAll("[data-breathe]")) x.classList.toggle("is-paused", doc.hidden);
    });
  }
  return true;
}

/** A class on `el` for one beat of `ms`, then taken off again. */
export function beat(el, cls, ms) {
  if (!el) return;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}
