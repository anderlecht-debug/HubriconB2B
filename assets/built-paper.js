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
  let n = 0, counted = null;

  // ── words the look adds: ::before, ::after and ::marker, which stand on the screen and in no element ──
  const LETTERS = (x) => { let s = ""; for (; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(97 + ((x - 1) % 26)) + s; return s; }, ROMAN = (x) => { let s = ""; for (const [v, r] of [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]]) for (; x >= v; x -= v) s += r; return s; };
  const numeral = (v, how = "decimal") => { const w = /alpha|latin/.test(how) && v > 0 ? LETTERS(v) : /roman/.test(how) && v > 0 && v < 4000 ? ROMAN(v) : how === "none" ? "" : how === "disc" ? "\u2022" : how === "decimal-leading-zero" && v >= 0 && v < 10 ? `0${v}` : String(v); return /^upper/.test(how) ? w.toUpperCase() : w; };
  const pairsIn = (v) => (!v || v === "none" ? [] : [...v.matchAll(/([^\s()]+)(?:\s+(-?\d+))?/g)].map((m) => [m[1], m[2] == null ? null : +m[2]]));
  /** What every counter stands at for each element, and before and after it: the whole page is gone through once, and only where a counter is written. */
  function countAll() {
    const at = new Map(), now = new Map(), over = (name, home) => { const s = now.get(name) ?? now.set(name, []).get(name); if (s.at(-1)?.home === home) s.pop(); s.push({ home, v: 0 }); return s.at(-1); }, top = (name, home) => now.get(name)?.at(-1) ?? over(name, home);
    const step = (c, home) => { for (const [k, v] of pairsIn(c.counterReset)) over(k, home).v = v ?? 0; for (const [k, v] of pairsIn(c.counterIncrement)) top(k, home).v += v ?? 1; for (const [k, v] of pairsIn(c.counterSet)) top(k, home).v = v ?? 0; };
    const note = (el, where) => { const m = at.get(el) ?? at.set(el, {}).get(el); m[where] = new Map([...now].map(([k, s]) => [k, s.map((x) => x.v)])); }, leave = (el) => { for (const s of now.values()) while (s.at(-1)?.home === el) s.pop(); };
    const go = (el) => {
      const c = getComputedStyle(el); if (c.display === "none") return;
      if (/^(ol|ul|menu)$/.test(el.localName)) over("list-item", el.parentElement).v = (el.localName === "ol" ? el.start : 1) - 1;
      if (c.display === "list-item" && !/list-item/.test(c.counterIncrement)) { const t = top("list-item", el.parentElement); t.v = el.hasAttribute("value") ? el.value : t.v + 1; }
      step(c, el.parentElement); note(el, "::marker");
      for (const w of ["::before", null, "::after"]) { if (!w) { for (const x of el.children) go(x); continue; } const p = getComputedStyle(el, w); if (p.content !== "none" && p.content !== "normal" && p.display !== "none") { step(p, el); note(el, w); } }
      leave(el);
    };
    go(document.documentElement); return at;
  }
  const counterAt = (el, where, name) => { if (!counted?.get(el)?.[where]) counted = countAll(); return counted.get(el)?.[where]?.get(name) ?? [0]; };
  const plain = (s) => s.replace(/\\(?:([0-9a-fA-F]{1,6})\s?|([^]))/g, (_, hex, one) => (hex ? String.fromCodePoint(Math.min(parseInt(hex, 16) || 0xfffd, 0x10ffff)) : one));
  /** `content` as it reads: words, an attribute, a counter, quote marks. A picture is null words. */
  function written(content, el, where) {
    if (!content || /^(none|normal)$/.test(content)) return "";
    let out = "";
    for (const m of content.matchAll(/"((?:[^"\\]|\\[^])*)"|(counters?)\(\s*([^\s,)]+)\s*(?:,\s*"((?:[^"\\]|\\[^])*)"\s*)?(?:,\s*([\w-]+)\s*)?\)|attr\(\s*([\w-]+)[^)]*\)|url\("(?:[^"\\]|\\[^])*"\)|(open-quote)|(close-quote)|(\/)/g)) {
      if (m[9]) break;   // what stands after it is said for the picture before it, and isn't drawn
      if (m[1] != null) out += plain(m[1]); else if (m[2]) { const all = counterAt(el, where, m[3]); out += m[2] === "counter" ? numeral(all.at(-1), m[5]) : all.map((v) => numeral(v, m[5])).join(plain(m[4] ?? "")); } else if (m[6]) out += el.getAttribute(m[6]) ?? ""; else if (m[7]) out += "\u201c"; else if (m[8]) out += "\u201d";
    }
    return out;
  }
  const ink = (c) => c.webkitTextFillColor || c.color;
  /** Something drawn stands between the words and the colour behind them: a picture, a colour of another element, or one the look adds. */
  function onSomething(el, over) {
    const r = document.createRange(); r.selectNodeContents(el); const box = [...r.getClientRects()].find((b) => b.width && b.height); if (!box) return true;
    const x = box.left + box.width / 2, y = box.top + box.height / 2, stack = document.elementsFromPoint(x, y), from = stack.findIndex((e) => e === el || e.contains(el)); if (from < 0) return true;
    const drawn = (c) => c.backgroundImage !== "none" || (seen(c.backgroundColor) && c.backgroundColor !== over);
    for (const e of stack.slice(from)) { const c = getComputedStyle(e); if (/^(img|canvas|video|svg|image|rect|path|circle|ellipse|polygon)$/.test(e.localName) || c.backgroundImage !== "none") return true; if (seen(c.backgroundColor)) { if (c.backgroundColor !== over) return true; break; } }
    for (let e = el; e; e = e.parentElement) {
      for (const w of ["::before", "::after"]) { const c = getComputedStyle(e, w); if (c.content !== "none" && c.content !== "normal" && c.display !== "none" && drawn(c)) return true; }
      for (const s of e.children) if (s !== el && !s.contains(el)) { const c = getComputedStyle(s); if (c.pointerEvents === "none" && drawn(c)) { const b = s.getBoundingClientRect(); if (b.left <= x && b.right >= x && b.top <= y && b.bottom >= y) return true; } }
      if (seen(getComputedStyle(e).backgroundColor)) break;
    }
    return false;
  }
  /** Words nobody at the screen can read: see-through, too small, or the very colour they stand on. own: null where that is a picture or a shade. */
  const unseen = (el, c, own) => {
    if (parseFloat(c.fontSize) < 4 || /^-\d{3,}/.test(c.textIndent)) return true;
    if (!seen(ink(c))) return !/text/.test(c.webkitBackgroundClip || c.backgroundClip || "") && c.textShadow === "none";
    return ink(c) === own && !onSomething(el, own);
  };
  const masked = (s, c) => (c.webkitTextSecurity && c.webkitTextSecurity !== "none" ? s.replace(/\S/g, "\u2022") : s);
  /** What the look adds before or after an element, as an element of its own; true where all it adds is a line through it. */
  function added(el, where, own) {
    const c = getComputedStyle(el, where); if (/^(none|normal)$/.test(c.content) || c.display === "none" || c.visibility !== "visible" || Number(c.opacity) < 0.1) return null;
    const words = written(c.content, el, where), out = /absolute|fixed/.test(c.position), high = px(c.height) + px(c.borderTopWidth) + px(c.borderBottomWidth);
    if (!words.trim()) { const all = el.getBoundingClientRect(), mid = px(c.top) + high / 2; return out && high > 0 && high <= 4 && px(c.width) >= el.clientWidth * 0.6 && mid > all.height * 0.25 && mid < all.height * 0.75 && (px(c.borderTopWidth) || px(c.borderBottomWidth) || c.backgroundImage !== "none" || seen(c.backgroundColor)) ? true : null; }
    const bg = c.backgroundImage !== "none" ? null : seen(c.backgroundColor) ? c.backgroundColor : own; if (unseen(el, c, bg)) return null;
    count(); const far = out || !/^inline/.test(c.display), s = styleOf(el, c, null); delete s.span; delete s.line;
    return { t: far && !out ? "div" : "span", s, k: [out && where === "::after" ? ` ${words}` : out ? `${words} ` : words].map((w) => masked(w, c)) };
  }

  const styleOf = (el, c, up) => {
    const s = {}, inline = /^inline/.test(c.display);
    if (/flex|grid/.test(c.display)) {
      s.show = /flex/.test(c.display) ? "flex" : "grid"; s.gap = [px(c.rowGap), px(c.columnGap)]; s.items = c.alignItems; s.spread = c.justifyContent;
      if (s.show === "grid") { const w = c.gridTemplateColumns.split(" ").map(parseFloat); if (w.length > 1 && w.every((x) => x >= 0)) s.cols = w; } else { s.down = /^column/.test(c.flexDirection); s.wrap = c.flexWrap !== "nowrap"; s.back = /reverse$/.test(c.flexDirection); }
    } else if (inline && c.display !== "inline") s.show = "inline-block";
    if (/flex/.test(up ?? "") && Number(c.flexGrow) > 0) s.grow = Number(c.flexGrow);
    const span = /span (\d+)/.exec(`${c.gridColumnStart} ${c.gridColumnEnd}`), line = [c.gridColumnStart, c.gridColumnEnd].map(Number); if (/grid/.test(up ?? "")) { if (span) s.span = +span[1]; else if (line.every((x) => Number.isInteger(x) && x)) s.line = line; }
    if (/flex|grid/.test(up ?? "") && Number(c.order)) s.order = Number(c.order);
    if (/line-through/.test(c.textDecorationLine)) s.struck = true;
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
    // what stands behind the words: a picture or a shade is no one colour, and hides none
    const own = c.backgroundImage !== "none" ? null : seen(c.backgroundColor) ? c.backgroundColor : bg, k = []; let dim = null;
    // rows a long table hasn't drawn yet are drawn for the moment it takes to read them: paper leaves none out
    const more = el._rest?.() ?? []; if (more.length) el.append(...more);
    try { for (const x of t === "slot" ? el.assignedNodes() : (el.shadowRoot ?? el).childNodes) { if (x.nodeType === 3) { if (x.data.trim() ? !(dim ??= unseen(el, c, own)) : x.data) { count(); k.push(masked(x.data, c)); } } else if (x.nodeType === 1) { const got = walk(x, own, c.display); if (got) k.push(got); } } } finally { for (const x of more) x.remove(); }
    const front = added(el, "::before", own), back = added(el, "::after", own); if (front?.k) k.unshift(front); if (back?.k) k.push(back);
    const tag = t === "button" ? (/^inline/.test(c.display) ? "span" : "div") : KEEP.has(t) ? t : /^inline/.test(c.display) ? "span" : "div", s = styleOf(el, c, up), at = {};
    if (front === true || back === true) s.struck = true;
    if (c.display === "list-item") { const m = written(getComputedStyle(el, "::marker").content, el, "::marker"), kind = c.listStyleType; if (m || /^"/.test(kind)) { k.unshift(m || written(kind, el, "::marker")); s.mark = "none"; } else s.mark = c.listStyleImage !== "none" ? "disc" : kind; if (el.hasAttribute("value")) at.value = el.value; }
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
    n = 0; counted = null;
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
