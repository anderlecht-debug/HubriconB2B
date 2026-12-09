// The home page's live sample tree (docs/build/SPEC.md section 14.1): Henderson Supply, an invented example.
// The HTML already holds the whole tree, finished, drawn at build time from assets/demo-henderson.json; this
// file only moves the camera. It redraws the whole tree for the frame it is shown in (a phone's at the frame's
// own width), so every name and figure is sized for the screen (lib/tree.js screen); at a stop it draws
// the close level once (lib/tree.js) and glides between the branch or root each stop names, by its viewBox, with
// the owner app's own glide (lib/motion.js, about half a second). Asked for less motion, it cuts instead of
// gliding, and the faint pulse up the trunk (lib/motion.js breathe) never travels. Nothing here sends anything anywhere.
import { CLOSE_ZOOM, drawTapestry, focusOn } from "/lib/tree.js";
import { boxOf, breathe, calmNow, glide } from "/lib/motion.js";

const fig = document.querySelector("[data-home-tree]");
if (fig) {
  const box = fig.querySelector("[data-ht-svg]");
  const stops = [...fig.querySelectorAll("[data-stop]")];
  const calm = calmNow();
  breathe(fig, { calm });
  const DESK = { width: Number(fig.dataset.w), height: Number(fig.dataset.h), phone: false, screen: Number(fig.dataset.screen), most: Number(fig.dataset.most) || null };
  // a phone draws the tree at its frame's width, 390 by 560 in shape, naming its four biggest accounts so the tree
  // shows between them; a desktop at the build's size, told the frame's width
  const sizeNow = () => {
    const w = Math.round(box.clientWidth) || DESK.screen;
    return innerWidth <= 640 ? { width: w, height: Math.round((w * 560) / 390), phone: true, screen: w, most: 4 } : { ...DESK, screen: w };
  };
  const same = (a, b) => a.width === b.width && a.height === b.height && a.screen === b.screen;
  let tree = null, size = DESK, shown = "far", close = null;
  const treeNow = () => (tree ??= fetch("/assets/demo-henderson.json").then((r) => r.json()).then((d) => d.tree));

  const put = (svg) => { box.innerHTML = svg; };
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
      box.querySelector("svg").setAttribute("viewBox", boxOf(v, size).join(" "));
      shown = "close";
      return;
    }
    glide(box.querySelector("svg"), boxOf(v, size), { calm });
  }

  for (const btn of stops) {
    btn.addEventListener("click", async () => {
      press(btn);
      try { await (btn.dataset.stop ? goTo(btn.dataset.stop) : whole()); } catch { /* the finished tree stays */ }
    });
  }
  // the tree is redrawn for the frame's width; a window that crosses the phone line starts again from the whole tree
  const fit = async () => {
    const s = sizeNow();
    if (same(s, size)) return;
    const crossed = s.phone !== size.phone;
    size = s;
    close = null;
    const at = stops.find((b) => b.getAttribute("aria-pressed") === "true");
    try {
      if (crossed || !at?.dataset.stop) { press(stops[0]); await whole(); } else { shown = "far"; await goTo(at.dataset.stop); }
    } catch { size = DESK; }
  };
  fit();
  addEventListener("resize", () => { clearTimeout(fit.t); fit.t = setTimeout(fit, 200); });
}
