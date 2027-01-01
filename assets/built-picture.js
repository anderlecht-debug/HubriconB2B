// A picture of a piece of the owner's own software, made inside its closed frame (docs/build/BUILDER.md, section 6): what is on the screen is written down
// as one drawing with its own look in it, the browser draws that, and what it drew is read off a canvas. Nothing is fetched and nothing leaves the frame but
// the picture, which holds what this frame was given and no more. A browser that won't let the canvas be read says so, and no picture is made up.
(() => {
  const D = document, X = "http://www.w3.org/1999/xhtml", MOST = 8_000_000, BIG = 400_000, WAIT = 4000, NAME = /^[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?$/;
  // what places a canvas, and stays with the picture that stands in for it
  const PLACED = ["width", "height", "box-sizing", "display", "position", "top", "right", "bottom", "left", "margin", "padding", "border", "float", "transform", "z-index", "vertical-align", "opacity", "background-color"];
  const px = (v) => `${Math.round(v * 10) / 10}px`, el = (n) => D.createElementNS(X, n), text = (n) => new XMLSerializer().serializeToString(n).replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "");
  /** What a copy of the page would lose: what is in its boxes, what is drawn on a canvas, how far a part is scrolled, and what stands in front of everything. */
  function copy() {
    const to = D.body.cloneNode(true), was = [...D.body.querySelectorAll("*")], now = [...to.querySelectorAll("*")], gone = [];
    was.forEach((a, i) => {
      const b = now[i], n = a.localName;
      if (n === "script" || n === "template" || n === "noscript") { gone.push(b); return; }
      if (n === "input") { if (/^(checkbox|radio)$/.test(a.type)) b.toggleAttribute("checked", a.checked); else if (a.type !== "file") b.setAttribute("value", a.value); }
      else if (n === "textarea") b.textContent = a.value;
      else if (n === "option") b.toggleAttribute("selected", a.selected);
      else if (n === "canvas") { const c = el("img"); try { c.setAttribute("src", a.toDataURL()); } catch { /* left empty */ } const r = getComputedStyle(a); for (const k of ["id", "class"]) if (a.hasAttribute(k)) c.setAttribute(k, a.getAttribute(k)); c.setAttribute("style", `${a.getAttribute("style") ?? ""};${PLACED.map((k) => `${k}:${r.getPropertyValue(k)}`).join(";")}`); b.replaceWith(c); }
      if ((a.scrollTop || a.scrollLeft) && a.children.length) for (const k of b.children) k.style.translate = `${px(-a.scrollLeft)} ${px(-a.scrollTop)}`;
      if (a.matches(":modal, :popover-open")) { const r = a.getBoundingClientRect(); b.removeAttribute("popover"); Object.assign(b.style, { position: "fixed", inset: "auto", left: px(r.left), top: px(r.top), width: px(r.width), height: px(r.height), margin: "0", maxWidth: "none", maxHeight: "none", zIndex: "2147483647" }); }
    });
    for (const g of gone) g.remove();
    for (const e of [to, ...to.querySelectorAll("*")]) for (const { name } of [...e.attributes]) if (!NAME.test(name) || /^on/i.test(name)) e.removeAttribute(name);
    return to;
  }
  /** The page from `top` down, as high as this frame is. */
  function page(top) {
    const root = D.documentElement, w = root.clientWidth, h = innerHeight, html = root.cloneNode(false), head = el("head"), still = el("style"), outer = el("div");
    for (const s of D.head.querySelectorAll("style")) head.append(s.cloneNode(true));
    still.textContent = "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; } svg:root { overflow: hidden; }"; head.append(still);
    html.append(head, copy()); html.style.display = "block"; html.style.marginTop = px(-top); outer.append(html); outer.style.cssText = `width:${w}px;height:${h}px;overflow:hidden`;
    return { width: w, height: h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" style="font-size:${getComputedStyle(root).fontSize}"><foreignObject x="0" y="0" width="${w}" height="${h}">${text(outer)}</foreignObject></svg>` };
  }
  const paint = () => { for (const e of [D.body, D.documentElement]) { const c = getComputedStyle(e).backgroundColor; if (!/^(transparent|rgba\(.*, 0\))$/.test(c)) return c; } return "white"; };
  /** svg: a drawing the page around this frame wrote, of a sheet of paper; without one, what is on the screen from `top` down. */
  async function of({ svg = null, width = 0, height = 0, top = 0 } = {}) {
    try {
      const it = svg ? { svg, width, height } : page(top), long = Math.ceil(Math.max(D.documentElement.scrollHeight, D.body?.scrollHeight ?? 0));
      if (it.svg.length > MOST) return { no: "there is too much on it" };
      const img = new Image(), came = new Promise((ok, no) => { img.onload = () => ok(true); img.onerror = () => no(new Error("the browser couldn't draw it")); setTimeout(() => no(new Error("drawing it took too long")), WAIT); });
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(it.svg)}`; await came;
      const c = D.createElement("canvas"); c.width = it.width; c.height = it.height; const g = c.getContext("2d"); g.fillStyle = svg ? "white" : paint(); g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
      let src = c.toDataURL("image/png"); if (src.length > BIG) src = c.toDataURL("image/jpeg", 0.82);
      return { src, width: c.width, height: c.height, long };
    } catch (err) { return { no: err?.name === "SecurityError" ? "this browser doesn't let a drawing be read back" : String(err?.message ?? err).slice(0, 200) }; }
  }
  Object.defineProperty(window, "asPicture", { value: Object.freeze({ of }), writable: false, configurable: false });
})();
