// The camera on the owner app's tree (docs/build/SPEC.md section 10.2: Use, and the motion table; task 16a).
// Scroll or pinch on the tree to zoom, drag to look around once zoomed in, + and − to step, "The whole tree" to
// go back in one tap, and a name typed in "Go to an account" flies the camera to that branch. Tapping a branch
// glides into it before its page opens, and coming back from an account's page glides out to the whole tree.
// Every change of camera is lib/motion.js's glide, about half a second on the --ease-out curve, and an instant
// cut for anyone who asked for less motion; when the camera lands, the tree is drawn again at the level of
// detail that zoom shows (lib/tree.js levelAt), so names stay their size on screen. The figure is also made
// live for the at-rest pulse up the trunk (lib/motion.js breathe). Nothing here sends anything.
//
// The tree's events (task 16b): play(steps) moves what changed since the owner last looked, one step at a time
// (lib/tree_events.js says what changed and in what order). A step marks the paths it moves (data-ev and
// pathLength) and sets the event's class on the drawing; an account that changed state also gets its old
// drawing, from the same pure lib/tree.js, laid in for the moment and given way to. When the step's animations
// end every mark and the old drawing come off, so the tree is exactly the still frame of its new state. For
// anyone who asked for less motion nothing plays: the tree simply shows the new state.
import { CLOSE_ZOOM, ZOOM_MAX, drawTapestry, focusOn, levelAt } from "/lib/tree.js";
import { boxOf, breathe, calmNow, glide, viewOf } from "/lib/motion.js";
import { EVENT_CLASS, treeBefore } from "/lib/tree_events.js";

const WHOLE = { x: 0, y: 0, zoom: 1 };
const STEP = 1.6;   // one press of + or −

/**
 * Mounts the camera on Home's figure ([data-tree]) for `tree`. `from` names the account whose page the owner has
 * just left, so the camera starts on its branch and glides out; `onWalk(name)` opens an account's page once the
 * camera has glided into its branch. Returns { walk, flyTo, whole, find, play, landed }.
 */
export function treeCamera(fig, tree, { from = null, onWalk = () => {}, calm = calmNow() } = {}) {
  const size = { width: Number(fig.dataset.w), height: Number(fig.dataset.h), phone: "phone" in fig.dataset };
  const home = fig.closest(".ow-home") ?? document;
  const $ = (s) => home.querySelector(s);
  const svg = () => fig.querySelector("svg.tapestry");
  let cam = { ...WHOLE }, drawn = { level: levelAt(1, size), zoom: 1, view: null }, stop = null, aim = null;
  // the camera's first move: the glide out from an account's branch when the owner comes back from its page
  let landed = Promise.resolve();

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
    drawn = { level, zoom: v.zoom, view: v.zoom === 1 ? null : v };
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
      drawn = { level: "close", zoom: v.zoom, view: v };
      cam = v;
      landed = new Promise((res) => requestAnimationFrame(() => flyTo(WHOLE, { then: res })));
    }
  }
  // ── the tree's events (task 16b) ──
  const one = (name) => `[data-account="${CSS.escape(name)}"]`;
  const paths = (el) => (el.tagName === "path" ? [el] : [...el.querySelectorAll("path")]);
  // an account's own parts: its branch, its leaves, and its blue thread or stitch
  const partsOf = (root, name) => [...root.querySelectorAll(`.tp-branch${one(name)}, .tp-leafs${one(name)}, .tp-thread ${one(name)}`)];
  const away = (el) => { const r = svg().getBoundingClientRect(), b = el.getBoundingClientRect(); const x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2; return x < r.left || x > r.right || y < r.top || y > r.bottom; };
  const pause = (ms) => new Promise((res) => setTimeout(res, ms));
  const flown = (v) => new Promise((res) => flyTo(v, { then: res }));

  const SVG = "http://www.w3.org/2000/svg";
  const far = (pts, from) => pts.reduce((m, q) => (Math.hypot(q.x - from.x, q.y - from.y) > Math.hypot(m.x - from.x, m.y - from.y) ? q : m), from);
  const samples = (q, n = 24) => { const L = q.getTotalLength(); return Array.from({ length: n + 1 }, (_, i) => q.getPointAtLength((L * i) / n)); };
  /** Where a branch or a root starts (its outline's first point) and where it ends (the outline's point farthest from it). */
  function ends(group) {
    const outline = group?.querySelector("path");
    if (!outline) return null;
    const base = outline.getPointAtLength(0);
    return { base, tip: far(samples(outline), base) };
  }

  /**
   * A path that moves is set aside for the moment and stood in for by its strokes, each its own path: each is drawn in
   * ("in") or away ("out") from the end nearer `from`, starting when the event reaches it along the way from `from`.
   * A dotted or dashed line keeps its own pattern and simply shows. Returns the stand-in, to be swapped back after.
   */
  function pieces(q, how, from) {
    if (q.hasAttribute("stroke-dasharray")) return null;
    const subs = (q.getAttribute("d") ?? "").match(/[Mm][^Mm]*/g) ?? [];
    if (!subs.length) return null;
    const g = document.createElementNS(SVG, "g");
    g.setAttribute("class", "tp-ev-piece");
    const parts = subs.map((d) => {
      const piece = q.cloneNode(false);
      piece.removeAttribute("class");
      piece.removeAttribute("data-when");
      piece.setAttribute("d", d);
      g.append(piece);
      return piece;
    });
    q.replaceWith(g);
    return { g, q, how, from, parts };
  }
  /** Each stroke's start and length along the event's way, as shares of the whole way, so the farthest ends with it. */
  function time(sets) {
    const spans = [];
    for (const set of sets) for (const piece of set.parts) {
      const L = piece.getTotalLength();
      const p0 = piece.getPointAtLength(0), p1 = piece.getPointAtLength(L);
      const a = Math.hypot(p0.x - set.from.x, p0.y - set.from.y), b = Math.hypot(p1.x - set.from.x, p1.y - set.from.y);
      spans.push({ piece, set, near: Math.min(a, b), far: Math.max(a, b), forward: a <= b });
    }
    const M = Math.max(1e-6, ...spans.map((x) => x.far));
    for (const x of spans) {
      const at = x.near / M, len = Math.max(0.06, (x.far - x.near) / M);
      x.piece.setAttribute("pathLength", "100");
      // drawn in from its near end ("in") or its far end ("back"); drawn away from its near end ("out") or far end ("drain")
      x.piece.setAttribute("data-ev", x.set.how === "in" ? (x.forward ? "in" : "back") : (x.forward ? "out" : "drain"));
      x.piece.style.setProperty("--ev-at", Math.min(at, 1 - len).toFixed(3));
      x.piece.style.setProperty("--ev-len", len.toFixed(3));
    }
  }

  /** One step: stand in for what moves, lay in the old drawing where an account changed state, play, then put it all back. */
  function stage(step) {
    const s = svg(), kind = step[0].kind, sets = [], old = [];
    const add = (q, how, from) => { const x = from && pieces(q, how, from); if (x) sets.push(x); };
    if (kind === "order") {
      // a leaf engraves from its stalk, stroke by stroke
      for (const e of step) for (const leaf of s.querySelectorAll(`.tp-leafs${one(e.account)} .tp-leaf-new[data-when="${e.when}"]`)) add(leaf, "in", leaf.getPointAtLength(0));
    } else if (kind === "takeover") {
      // the root inks itself in from its tip toward the trunk
      for (const e of step) for (const r of s.querySelectorAll(`.tp-root[data-root="${CSS.escape(e.root)}"]`)) { const w = ends(r); for (const q of paths(r)) add(q, "in", w?.tip); }
    } else {
      const e = step[0];
      const w = ends(s.querySelector(`.tp-branch${one(e.account)}`));
      // the account's parts as drawn now, taken before its old drawing is laid in beside them
      const now = partsOf(s, e.account);
      // the account as it was, drawn the same way at the same camera, giving way to the new lines from the limb out;
      // a lost account's soot comes in from the tip, and its blue thread draws back from the tip toward the trunk
      const t = document.createElement("template");
      t.innerHTML = drawTapestry(treeBefore(tree, e), { level: drawn.level, ...size, view: drawn.view });
      for (const el of partsOf(t.content.firstElementChild, e.account)) {
        const group = el.closest(".tp-branches, .tp-leaves, .tp-thread")?.getAttribute("class");
        const host = group && s.querySelector(`.${group}`);
        if (!host) continue;
        const was = document.createElementNS(SVG, "g");
        was.setAttribute("class", "tp-was");
        was.setAttribute("aria-hidden", "true");
        was.append(document.importNode(el, true));
        host.append(was);
        old.push(was);
        for (const q of paths(was)) add(q, "out", kind === "lost" && group === "tp-thread" ? w?.tip : w?.base);
      }
      for (const el of now) for (const q of paths(el)) add(q, "in", q.classList.contains("tp-soot") ? w?.tip : w?.base);
    }
    time(sets);
    s.classList.add("tp-ev", EVENT_CLASS[kind]);
    const playing = s.getAnimations({ subtree: true }).filter((a) => /^tp-ev-/.test(a.animationName ?? ""));
    return Promise.allSettled(playing.map((a) => a.finished)).then(() => {
      s.classList.remove("tp-ev", EVENT_CLASS[kind]);
      // each path that moved goes back exactly as it was drawn
      for (const x of sets) if (x.g.isConnected) x.g.replaceWith(x.q);
      for (const was of old) was.remove();
    });
  }
  /**
   * Plays the steps in turn. A change on a branch the camera cannot see now brings it into view first and goes back
   * after. Nothing plays for less motion: the tree already shows the new state.
   */
  async function play(steps = []) {
    if (calm || !steps.length) return;
    await landed;
    for (const step of steps) {
      const e = step[0];
      const branch = e.account && ["slip", "lost", "won_back"].includes(e.kind) ? svg().querySelector(`.tp-branch${one(e.account)}`) : null;
      const back = branch && away(branch) ? { ...cam } : null;
      if (back) await flown(focusOn(tree, e.account, { ...size, zoom: Math.max(cam.zoom, 1.4) }) ?? cam);
      await stage(step);
      if (back) await flown(back);
      await pause(250);
    }
  }
  return { walk, flyTo, whole, find, play, landed, get view() { return aim ?? cam; } };
}
