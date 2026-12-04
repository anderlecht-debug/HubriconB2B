// The home page's live sample tree (docs/build/SPEC.md section 14.1): Henderson Supply, an invented example.
// The HTML already holds the whole tree, finished, drawn at build time from assets/demo-henderson.json; this
// file only moves the camera. On a phone it redraws the whole tree at the phone's width; at a stop it draws
// the close level once (lib/tree.js) and glides between the branch or root each stop names, by its viewBox.
// Asked for less motion, it cuts instead of gliding. Nothing here sends anything anywhere.
import { CLOSE_ZOOM, drawTapestry, focusOn } from "/lib/tree.js";

const fig = document.querySelector("[data-home-tree]");
if (fig) {
  const box = fig.querySelector("[data-ht-svg]");
  const stops = [...fig.querySelectorAll("[data-stop]")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DESK = { width: Number(fig.dataset.w), height: Number(fig.dataset.h), phone: false };
  const PHONE = { width: 390, height: 560, phone: true };
  const sizeNow = () => (innerWidth <= 640 ? PHONE : DESK);
  let tree = null, size = DESK, shown = "far", close = null, glide = 0;
  const treeNow = () => (tree ??= fetch("/assets/demo-henderson.json").then((r) => r.json()).then((d) => d.tree));

  const put = (svg) => { box.innerHTML = svg; };
  const viewBox = (v, s) => `${v.x} ${v.y} ${Math.round((s.width / v.zoom) * 10) / 10} ${Math.round((s.height / v.zoom) * 10) / 10}`;
  const press = (btn) => { for (const b of stops) b.setAttribute("aria-pressed", String(b === btn)); fig.dataset.at = btn.dataset.stop || "whole"; };

  async function whole() {
    const t = await treeNow();
    put(drawTapestry(t, { level: "far", ...size }));
    shown = "far";
  }
  /** The camera to a stop: the close level drawn once per size, then only its viewBox moves. */
  async function goTo(name) {
    const t = await treeNow();
    const v = focusOn(t, name, { ...size, zoom: CLOSE_ZOOM });
    if (!v) return;
    if (!close || close.size !== size) {
      fig.setAttribute("aria-busy", "true");
      await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)));   // let the pressed state paint first
      close = { size, svg: drawTapestry(t, { level: "close", ...size, view: v }) };
      fig.removeAttribute("aria-busy");
    }
    if (shown !== "close") {
      put(close.svg);
      box.querySelector("svg").setAttribute("viewBox", viewBox(v, size));
      shown = "close";
      return;
    }
    const svg = box.querySelector("svg");
    const from = svg.getAttribute("viewBox").split(" ").map(Number), to = viewBox(v, size).split(" ").map(Number);
    cancelAnimationFrame(glide);
    if (calm) { svg.setAttribute("viewBox", to.join(" ")); return; }
    const t0 = performance.now(), MS = 700;
    const step = (now) => {
      const u = Math.min(1, (now - t0) / MS), e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
      svg.setAttribute("viewBox", from.map((a, i) => Math.round((a + (to[i] - a) * e) * 10) / 10).join(" "));
      if (u < 1) glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  }

  for (const btn of stops) {
    btn.addEventListener("click", async () => {
      press(btn);
      try { await (btn.dataset.stop ? goTo(btn.dataset.stop) : whole()); } catch { /* the finished tree stays */ }
    });
  }
  // a phone gets the tree drawn for its width; a window that crosses the line starts again from the whole tree
  const fit = async () => {
    const s = sizeNow();
    if (s === size) return;
    size = s;
    close = null;
    press(stops[0]);
    try { await whole(); } catch { size = DESK; }
  };
  fit();
  addEventListener("resize", () => { clearTimeout(fit.t); fit.t = setTimeout(fit, 200); });
}
