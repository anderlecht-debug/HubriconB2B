// What a piece of the owner's own software puts on paper and in a spreadsheet (docs/build/BUILDER.md, section 10). It runs inside the closed frame,
// after the kit and before the piece. It only describes what is drawn, as plain words and sizes: the page around the frame (assets/made-paper.js)
// builds the sheet of paper from that, and takes none of this on trust. What isn't shown on the screen isn't put on paper.
(() => {
  const NS = "http://www.w3.org/2000/svg", MOST = 60000, NEVER = new Set(["script", "style", "template", "noscript", "datalist", "option", "audio", "video", "source", "track", "title", "desc", "defs", "metadata", "dialog"]);
  const KEEP = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "dl", "dt", "dd", "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td", "b", "strong", "em", "i", "small", "span", "div", "br", "hr", "pre", "sup", "sub"]);
  const SHAPES = new Set(["svg", "g", "path", "rect", "line", "polyline", "polygon", "circle", "ellipse", "text", "tspan"]), WHERE = ["viewBox", "width", "height", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy", "r", "rx", "ry", "d", "points", "transform", "text-anchor"];
  const px = (v) => Math.round((parseFloat(v) || 0) * 10) / 10, seen = (c) => { const m = /^rgba?\(([^)]+)\)$/.exec(c), p = m?.[1].split(/[,/ ]+/).filter(Boolean); return !m || p.length < 4 || Number(p[3]) > 0.1; };
  // a button that is the name of a row, a card or a column is words on paper; any other is only for pressing
  const WORDS = ".k-card-t, .k-row, .k-date, th button";
  let n = 0;

  const styleOf = (el, c, up) => {
    const s = {}, inline = /^inline/.test(c.display);
    if (/flex|grid/.test(c.display)) {
      s.show = /flex/.test(c.display) ? "flex" : "grid"; s.gap = [px(c.rowGap), px(c.columnGap)]; s.items = c.alignItems; s.spread = c.justifyContent;
      if (s.show === "grid") { const w = c.gridTemplateColumns.split(" ").map(parseFloat); if (w.length > 1 && w.every((x) => x >= 0)) s.cols = w; } else { s.down = /^column/.test(c.flexDirection); s.wrap = c.flexWrap !== "nowrap"; }
    } else if (inline && c.display !== "inline") s.show = "inline-block";
    if (/flex/.test(up ?? "") && Number(c.flexGrow) > 0) s.grow = Number(c.flexGrow);
    const span = /span (\d+)/.exec(`${c.gridColumnStart} ${c.gridColumnEnd}`), line = [c.gridColumnStart, c.gridColumnEnd].map(Number); if (/grid/.test(up ?? "")) { if (span) s.span = +span[1]; else if (line.every((x) => Number.isInteger(x) && x)) s.line = line; }
    s.size = px(c.fontSize); s.heavy = Number(c.fontWeight) >= 600; if (c.fontStyle === "italic") s.slant = true;
    if (/^(right|center|end)$/.test(c.textAlign)) s.side = c.textAlign === "end" ? "right" : c.textAlign;
    if (/^pre/.test(c.whiteSpace)) s.lines = true;
    if (/^(uppercase|capitalize)$/.test(c.textTransform)) s.caps = c.textTransform;
    if (!inline || c.display !== "inline") { s.pad = [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(px); s.out = [c.marginTop, c.marginBottom].map(px); }
    const rule = ["Top", "Right", "Bottom", "Left"].map((e) => (c[`border${e}Style`] !== "none" && seen(c[`border${e}Color`]) ? px(c[`border${e}Width`]) : 0)); if (rule.some(Boolean)) s.rule = rule;
    return s;
  };
  /** Not on the screen: turned off, see-through, off its edge or squeezed to nothing. */
  const hidden = (el, c) => {
    if (c.display === "contents") return false;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: false })) return true;
    if (/hidden|clip/.test(c.overflowX + c.overflowY) && (el.clientWidth <= 1 || el.clientHeight <= 1) && el.namespaceURI !== NS) return true;
    if (/absolute|fixed/.test(c.position)) { const r = el.getBoundingClientRect(); return r.right + scrollX <= 0 || r.bottom + scrollY <= 0 || r.left >= Math.max(innerWidth, document.documentElement.scrollWidth); }
    return false;
  };
  const count = () => { n += 1; if (n > MOST) throw new Error("That is too much to print at once. Print fewer at a time."); };
  const day = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? kit.day(v, true) : /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? kit.time(v, { day: true }) : v);

  function shapes(el) {
    count(); const t = el.localName; if (!SHAPES.has(t)) return null;
    const c = getComputedStyle(el); if (c.display === "none" || c.visibility === "hidden" || Number(c.opacity) === 0) return null;
    const a = {}; for (const k of WHERE) { const v = el.getAttribute(k); if (v != null) a[k] = v; }
    return { t, a, fill: c.fill !== "none" && seen(c.fill), stroke: c.stroke !== "none" && seen(c.stroke) ? px(c.strokeWidth) || 1 : 0, ...(t === "text" ? { size: px(c.fontSize) } : {}), k: [...el.childNodes].map((x) => (x.nodeType === 3 ? (/^(text|tspan)$/.test(t) ? x.data : null) : x.nodeType === 1 ? shapes(x) : null)).filter(Boolean) };
  }
  /** One element as { t: tag, s: its look, k: [what is in it] }, a string for words, or null for what isn't printed. bg: the colour behind it. */
  function walk(el, bg, up) {
    count(); const t = el.localName;
    if (NEVER.has(t) || el.matches(".k-ask, .k-no-paper")) return null;
    const c = getComputedStyle(el); if (hidden(el, c)) return null;
    if (el.hasAttribute("data-sign")) return { t: "sign", k: [String(el.getAttribute("data-sign") || el.textContent).trim()] };
    if (t === "svg") return shapes(el);
    if (t === "canvas" || t === "img") { let src = null; try { src = t === "canvas" ? el.toDataURL("image/png") : el.currentSrc || el.src; } catch { /* nothing drawn in it */ } return src?.startsWith("data:image/") ? { t: "img", src, w: el.clientWidth, says: el.getAttribute("alt") ?? "" } : null; }
    if (t === "button" && !el.matches(WORDS)) return null;
    if (t === "input" || t === "textarea" || t === "select") {
      if (el.matches(".k-move") || /^(search|hidden|password|file|submit|button|reset|image)$/.test(el.type)) return null;
      if (/^(checkbox|radio)$/.test(el.type)) return { t: "tick", on: el.checked };
      return { t: "box", k: [t === "select" ? el.selectedOptions[0]?.textContent.trim() ?? "" : day(el.value)] };
    }
    const own = seen(c.backgroundColor) ? c.backgroundColor : bg, dim = !seen(c.color) || c.color === own || parseFloat(c.fontSize) < 4 || !seen(c.webkitTextFillColor || c.color) || /^-\d{3,}/.test(c.textIndent), k = [];
    // rows a long table hasn't drawn yet are drawn for the moment it takes to read them: paper leaves none out
    const more = el._rest?.() ?? []; if (more.length) el.append(...more);
    try { for (const x of t === "slot" ? el.assignedNodes() : (el.shadowRoot ?? el).childNodes) { if (x.nodeType === 3) { if (x.data && !dim) { count(); k.push(x.data); } } else if (x.nodeType === 1) { const got = walk(x, own, c.display); if (got) k.push(got); } } } finally { for (const x of more) x.remove(); }
    const tag = t === "button" ? (/^inline/.test(c.display) ? "span" : "div") : KEEP.has(t) ? t : /^inline/.test(c.display) ? "span" : "div", s = styleOf(el, c, up), at = {};
    if (/^t[hd]$/.test(tag)) { if (el.colSpan > 1) at.across = el.colSpan; if (el.rowSpan > 1) at.down = el.rowSpan; }
    if (tag === "ol" && el.start !== 1) at.start = el.start;
    // a bar in a chart: a colour and a length, with nothing written in it
    if (!k.length && own !== bg && el.clientHeight && el.clientHeight <= 40 && el.parentElement?.clientWidth) at.bar = [Math.min(100, (el.offsetWidth / el.parentElement.clientWidth) * 100), el.clientHeight];
    if (t === "article" || (s.rule?.filter(Boolean).length >= 3 && el.offsetHeight < 500)) at.keep = true;
    return { t: tag, s, ...at, k };
  }
  const list = (what) => (Array.isArray(what) || what instanceof NodeList || what instanceof HTMLCollection ? [...what] : [what]).flatMap((x) => { if (typeof x !== "string") return [x]; const all = [...document.querySelectorAll(x)]; if (!all.length) throw new Error(`There is nothing at "${x}" to print.`); return all; });

  /** what: an element, a selector or several, each a page of its own; none: what is marked data-page, or the whole piece. -> { pages: [tree] } */
  function of(what = null) {
    n = 0;
    const marked = what == null ? [...document.querySelectorAll("[data-page]")].filter((e) => !e.parentElement?.closest("[data-page]") && !hidden(e, getComputedStyle(e))) : [], els = what == null ? (marked.length ? marked : [document.body]) : list(what);
    const pages = els.map((el) => {
      if (!(el instanceof Element)) throw new Error("hub.print takes an element, a selector or a list of them.");
      if (el.isConnected) return walk(el, "rgb(255, 255, 255)", null);
      // made for paper and never on the screen: laid out as wide as the paper, read, and taken away again before anything is drawn
      const stage = document.createElement("div"); stage.style.cssText = "position:absolute;top:0;left:0;width:700px"; stage.append(el); document.body.append(stage);
      try { return walk(el, "rgb(255, 255, 255)", null); } finally { stage.remove(); el.remove(); }
    }).filter(Boolean);
    if (!pages.length) throw new Error("There is nothing shown there to print.");
    const whole = els[0] === document.body; if (whole) delete pages[0].s.pad;   // the paper has edges of its own
    return { pages, whole };
  }

  const cap = (s) => { const t = String(s).replace(/_/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
  /** rows: what hub.read gave, or its rows. columns as kit.table takes them; none: every property the rows have. */
  function sheet(rows, { name = null, columns = null } = {}) {
    const all = Array.isArray(rows) ? rows : rows?.rows; if (!Array.isArray(all)) throw new Error("hub.sheet takes the rows hub.read gave.");
    const cols = (columns ?? [...new Set(all.slice(0, 200).flatMap((r) => Object.keys(r ?? {})))].filter((k) => !["key", "title"].includes(k)).map((k) => ({ name: cap(k), of: k }))).map((c) => (typeof c === "string" ? { name: cap(c), of: c } : c));
    const plain = (v) => (v == null ? null : v instanceof Node ? v.textContent.trim() : ["number", "boolean", "string"].includes(typeof v) ? v : Array.isArray(v) ? v.join(", ") : null);
    return { name: name == null ? null : String(name), columns: cols.map((c) => ({ name: String(c.name ?? c.of ?? ""), of: typeof c.of === "string" ? c.of : null, type: c.type == null ? null : String(c.type) })), rows: all.map((r) => cols.map((c) => plain(typeof c.of === "function" ? c.of(r) : r?.[c.of]))) };
  }
  Object.defineProperty(window, "paper", { value: Object.freeze({ of, sheet }), writable: false, configurable: false });
})();
