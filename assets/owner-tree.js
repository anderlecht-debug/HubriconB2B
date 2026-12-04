// The camera on the owner app's tree (docs/build/SPEC.md section 10.2: Use, and the motion table; task 16a).
// Scroll or pinch on the tree to zoom, drag to look around once zoomed in, + and − to step, "The whole tree" to
// go back in one tap, and a name typed in "Go to an account" flies the camera to that branch. Tapping a branch
// glides into it before its page opens, and coming back from an account's page glides out to the whole tree.
// Every change of camera is lib/motion.js's glide, about half a second on the --ease-out curve, and an instant
// cut for anyone who asked for less motion; when the camera lands, the tree is drawn again at the level of
// detail that zoom shows (lib/tree.js levelAt), so names stay their size on screen. The figure is also made
// live for the at-rest pulse up the trunk (lib/motion.js breathe). Nothing here sends anything.
import { CLOSE_ZOOM, ZOOM_MAX, drawTapestry, focusOn, levelAt } from "/lib/tree.js";
import { boxOf, breathe, calmNow, glide, viewOf } from "/lib/motion.js";

const WHOLE = { x: 0, y: 0, zoom: 1 };
const STEP = 1.6;   // one press of + or −

/**
 * Mounts the camera on Home's figure ([data-tree]) for `tree`. `from` names the account whose page the owner has
 * just left, so the camera starts on its branch and glides out; `onWalk(name)` opens an account's page once the
 * camera has glided into its branch. Returns { walk, flyTo, whole, find }.
 */
export function treeCamera(fig, tree, { from = null, onWalk = () => {}, calm = calmNow() } = {}) {
  const size = { width: Number(fig.dataset.w), height: Number(fig.dataset.h), phone: "phone" in fig.dataset };
  const home = fig.closest(".ow-home") ?? document;
  const $ = (s) => home.querySelector(s);
  const svg = () => fig.querySelector("svg.tapestry");
  let cam = { ...WHOLE }, drawn = { level: levelAt(1, size), zoom: 1 }, stop = null, aim = null;

  breathe(fig, { calm });

  const fit = (v) => {
    const zoom = Math.min(ZOOM_MAX, Math.max(1, v.zoom));
    const vw = size.width / zoom, vh = size.height / zoom;
    return { x: Math.min(size.width - vw, Math.max(0, v.x)), y: Math.min(size.height - vh, Math.max(0, v.y)), zoom };
  };
  const now = () => viewOf(svg().getAttribute("viewBox").split(" ").map(Number), size);
  const put = (v) => svg().setAttribute("viewBox", boxOf(v, size).join(" "));

  /** The tree drawn again for the camera, when the level of detail or the zoom it was drawn for has changed. */
  function redraw(v) {
    const level = levelAt(v.zoom, size);
    if (level === drawn.level && Math.abs(v.zoom / drawn.zoom - 1) < 0.02) { put(v); return; }
    const t = document.createElement("template");
    t.innerHTML = drawTapestry(tree, { level, ...size, view: v.zoom === 1 ? null : v });
    svg().replaceWith(t.content.firstElementChild);
    put(v);
    drawn = { level, zoom: v.zoom };
  }
  function settle() {
    redraw(cam);
    const z = cam.zoom;
    const out = $("[data-zoom=out]"), inn = $("[data-zoom=in]"), all = $("[data-whole]");
    if (out) out.disabled = z <= 1.001;
    if (inn) inn.disabled = z >= ZOOM_MAX - 0.001;
    if (all) all.disabled = z <= 1.001;
    fig.classList.toggle("is-zoomed", z > 1.001);
  }
  /** The camera glides to `v`; once it lands the tree is redrawn for it, unless a page opens instead. */
  function flyTo(v, { then = null, keep = true } = {}) {
    const to = fit(v);
    aim = to;
    stop = glide(svg(), boxOf(to, size), { calm, done: () => { aim = null; cam = to; if (keep) settle(); then?.(); } });
  }
  /** Closer or farther by k, keeping the point `at` (in the drawing's units) where it is on screen. */
  function zoomed(base, k, at = null) {
    const vw = size.width / base.zoom, vh = size.height / base.zoom;
    const p = at ?? [base.x + vw / 2, base.y + vh / 2];
    const fx = (p[0] - base.x) / vw, fy = (p[1] - base.y) / vh;
    const zoom = Math.min(ZOOM_MAX, Math.max(1, base.zoom * k));
    return fit({ x: p[0] - (fx * size.width) / zoom, y: p[1] - (fy * size.height) / zoom, zoom });
  }
  const whole = () => flyTo(WHOLE);
  const walk = (name) => {
    const v = focusOn(tree, name, { ...size, zoom: CLOSE_ZOOM });
    if (!v) { onWalk(name); return; }
    flyTo(v, { keep: false, then: () => onWalk(name) });
  };
  function find(q) {
    const s = String(q ?? "").trim().toLowerCase();
    if (!s) return null;
    const names = tree.accounts.map((a) => a.name);
    const hit = names.find((n) => n.toLowerCase() === s) ?? (names.filter((n) => n.toLowerCase().includes(s)).length === 1 ? names.find((n) => n.toLowerCase().includes(s)) : null);
    if (hit) flyTo(focusOn(tree, hit, { ...size, zoom: CLOSE_ZOOM }));
    return hit;
  }

  // ── the controls ──
  for (const b of home.querySelectorAll("[data-zoom]")) b.addEventListener("click", () => flyTo(zoomed(aim ?? cam, b.dataset.zoom === "in" ? STEP : 1 / STEP)));
  $("[data-whole]")?.addEventListener("click", whole);
  $("[data-find]")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const said = $("[data-find-said]");
    const q = e.target.elements.q.value;
    const hit = find(q);
    if (said) said.textContent = hit ? "" : q.trim() ? `No account called "${q.trim()}" is on your tree.` : "";
  });

  // ── scroll to zoom: each turn of the wheel glides on from where the camera is heading ──
  const unitAt = (cx, cy, v) => {
    const r = svg().getBoundingClientRect();
    return [v.x + ((cx - r.left) / r.width) * (size.width / v.zoom), v.y + ((cy - r.top) / r.height) * (size.height / v.zoom)];
  };
  fig.addEventListener("wheel", (e) => {
    const base = aim ?? now();
    const k = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.002));
    const to = zoomed(base, k, unitAt(e.clientX, e.clientY, base));
    // at the whole tree, scrolling farther out moves the page as it always did
    if (Math.abs(to.zoom - base.zoom) < 1e-3 && Math.abs(to.x - base.x) < 0.05 && Math.abs(to.y - base.y) < 0.05) return;
    e.preventDefault();
    flyTo(to);
  }, { passive: false });

  // ── pinch to zoom, and drag to look around once zoomed: the camera follows the fingers, then the tree settles ──
  const pts = new Map();
  let g = null, dragged = false;
  const begin = () => {
    stop?.(); aim = null;
    const v = now(), [a, b] = [...pts.values()];
    g = { v, a, mid: b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a, dist: b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0, rect: svg().getBoundingClientRect() };
  };
  fig.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    dragged = false;
    if (pts.size === 2 || (pts.size === 1 && cam.zoom > 1.001)) begin(); else g = null;
  });
  fig.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const [a, b] = [...pts.values()], { v, rect } = g;
    const per = rect.width / (size.width / v.zoom);   // screen pixels a unit of the drawing takes
    let to, moved;
    if (b && g.dist) {
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const zoom = Math.min(ZOOM_MAX, Math.max(1, (v.zoom * dist) / g.dist));
      const u = [v.x + (g.mid[0] - rect.left) / per, v.y + (g.mid[1] - rect.top) / per];
      const per2 = rect.width / (size.width / zoom);
      to = fit({ x: u[0] - (mid[0] - rect.left) / per2, y: u[1] - (mid[1] - rect.top) / per2, zoom });
      moved = Math.abs(dist - g.dist) + Math.hypot(mid[0] - g.mid[0], mid[1] - g.mid[1]);
    } else {
      to = fit({ x: v.x - (a[0] - g.a[0]) / per, y: v.y - (a[1] - g.a[1]) / per, zoom: v.zoom });
      moved = Math.hypot(a[0] - g.a[0], a[1] - g.a[1]);
    }
    if (!dragged && moved > 6) { dragged = true; fig.setPointerCapture?.(e.pointerId); }
    if (dragged) put(to);
  });
  const end = (e) => {
    if (!pts.delete(e.pointerId)) return;
    if (!g) return;
    if (pts.size === 1) { begin(); return; }   // one finger left of a pinch: it drags on from here
    g = null;
    if (dragged) { cam = fit(now()); settle(); }
  };
  fig.addEventListener("pointerup", end);
  fig.addEventListener("pointercancel", end);
  // a drag is not a tap: the branch under the finger at the end of it does not open
  fig.addEventListener("click", (e) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);

  // back from an account's page: the camera starts on that branch and glides out to the whole tree
  if (from) {
    const v = focusOn(tree, from, { ...size, zoom: CLOSE_ZOOM });
    if (v && !calm) {
      const t = document.createElement("template");
      t.innerHTML = drawTapestry(tree, { level: "close", ...size, view: v });
      svg().replaceWith(t.content.firstElementChild);
      drawn = { level: "close", zoom: v.zoom };
      cam = v;
      requestAnimationFrame(() => whole());
    }
  }
  return { walk, flyTo, whole, find, get view() { return aim ?? cam; } };
}
