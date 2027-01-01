// What a piece of the owner's own software puts on paper and in a spreadsheet (docs/build/BUILDER.md, section 10). It runs inside the closed frame,
// after the kit and before the piece. It only describes what is drawn, as plain words and sizes: the page around the frame (assets/made-paper.js)
// builds the sheet of paper from that, and takes none of this on trust. What isn't shown on the screen isn't put on paper.
/* global kit */ // assets/built-kit.js, before this
(() => {
  const NS = "http://www.w3.org/2000/svg", MOST = 60000, NEVER = new Set(["script", "style", "template", "noscript", "datalist", "option", "audio", "video", "source", "track", "title", "desc", "defs", "metadata"]);
  // part of a table only while it is laid out as one: a row that is a flex box or a grid isn't
  const GRID = { table: "table", caption: "table-caption", thead: "table-header-group", tbody: "table-row-group", tfoot: "table-footer-group", tr: "table-row", th: "table-cell", td: "table-cell" };
  const LINE = new Set(["b", "strong", "em", "i", "small", "span", "sup", "sub"]);
  const KEEP = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "dl", "dt", "dd", "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td", "b", "strong", "em", "i", "small", "span", "div", "br", "hr", "pre", "sup", "sub"]);
  const DRAWN = { path: ["d"], rect: ["x", "y", "width", "height", "rx", "ry"], line: ["x1", "x2", "y1", "y2"], circle: ["cx", "cy", "r"], ellipse: ["cx", "cy", "rx", "ry"], polyline: ["points"], polygon: ["points"] };
  const px = (v) => Math.round((parseFloat(v) || 0) * 10) / 10, { seen, unseen, masked } = window.onScreen;
  let n = 0, counted = null, here = null;   // here: what is on the screen, by assets/built-seen.js, while one thing is described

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
  /** What the look adds before or after an element, as an element of its own; true where all it adds is a line through it. */
  function added(el, where, own) {
    const c = getComputedStyle(el, where); if (/^(none|normal)$/.test(c.content) || c.display === "none" || c.visibility !== "visible" || Number(c.opacity) < 0.1) return null;
    if (!window.onScreen.shows(el)) return null;
    const words = written(c.content, el, where), out = /absolute|fixed/.test(c.position), high = px(c.height) + px(c.borderTopWidth) + px(c.borderBottomWidth);
    if (!words.trim()) { const all = el.getBoundingClientRect(), mid = px(c.top) + high / 2; return out && high > 0 && high <= 4 && px(c.width) >= el.clientWidth * 0.6 && mid > all.height * 0.25 && mid < all.height * 0.75 && (px(c.borderTopWidth) || px(c.borderBottomWidth) || c.backgroundImage !== "none" || seen(c.backgroundColor)) ? true : null; }
    const bg = c.backgroundImage !== "none" ? null : seen(c.backgroundColor) ? c.backgroundColor : own; if (unseen(el, c, bg)) return null;
    count(); const far = out || !/^inline/.test(c.display), s = styleOf(el, c, null); delete s.span; delete s.line;
    const w = [out && where === "::after" ? ` ${words}` : out ? `${words} ` : words].map((x) => masked(x, c))[0], e = here && { i: (here.last += 1), p: window.onScreen.beside(el, w, c, where !== "::after"), z: px(c.fontSize), about: true, ...(s.heavy ? { b: true } : {}) }; if (e) here.list.push(e);
    return { t: far && !out ? "div" : "span", s, k: [w], ...(e ? { i: [e.i] } : {}) };
  }

  /** The columns of a grid as wide as they are drawn, and the room between them. One that borrows the columns of the grid around it has those it stands over. */
  const columnsOf = (el, c) => {
    const own = () => [c.gridTemplateColumns.split(" ").map(parseFloat), px(c.columnGap)]; if (!/^subgrid/.test(c.gridTemplateColumns)) return own();
    let from = el, f = c; while (from && /^subgrid/.test(f.gridTemplateColumns)) { from = from.parentElement; f = from && getComputedStyle(from); } if (!from) return own();
    const gap = px(f.columnGap), box = el.getBoundingClientRect(); let x = from.getBoundingClientRect().left + px(f.borderLeftWidth) + px(f.paddingLeft);
    return [f.gridTemplateColumns.split(" ").map(parseFloat).filter((w) => { const mid = x + w / 2; x += w + gap; return mid > box.left && mid < box.right; }), gap];
  };
  const styleOf = (el, c, up) => {
    const s = {}, inline = /^inline/.test(c.display);
    if (/flex|grid/.test(c.display)) {
      s.show = /flex/.test(c.display) ? "flex" : "grid"; s.gap = [px(c.rowGap), px(c.columnGap)]; s.items = c.alignItems; s.spread = c.justifyContent;
      if (s.show === "grid") { const [w, gap] = columnsOf(el, c); if (w.length > 1 && w.every((x) => x >= 0)) { s.cols = w; s.gap[1] = gap; } } else { s.down = /^column/.test(c.flexDirection); s.wrap = c.flexWrap !== "nowrap"; s.back = /reverse$/.test(c.flexDirection); }
    } else if (inline && c.display !== "inline") s.show = "inline-block";
    if (/flex/.test(up ?? "") && Number(c.flexGrow) > 0) s.grow = Number(c.flexGrow);
    const span = /span (\d+)/.exec(`${c.gridColumnStart} ${c.gridColumnEnd}`), line = [c.gridColumnStart, c.gridColumnEnd].map(Number); if (/grid/.test(up ?? "")) { if (span) s.span = +span[1]; else if (line.every((x) => Number.isInteger(x) && x)) s.line = line; }
    if (/flex|grid/.test(up ?? "") && Number(c.order)) s.order = Number(c.order);
    if (/line-through/.test(c.textDecorationLine)) s.struck = true;
    if (/mono|courier|consolas/i.test(c.fontFamily)) s.mono = true;
    s.size = px(c.fontSize); s.heavy = Number(c.fontWeight) >= 600; if (c.fontStyle === "italic") s.slant = true;
    if (/^(right|center|end)$/.test(c.textAlign)) s.side = c.textAlign === "end" ? "right" : c.textAlign;
    if (/^pre/.test(c.whiteSpace)) s.lines = true;
    if (/^(uppercase|capitalize)$/.test(c.textTransform)) s.caps = c.textTransform;
    if (!inline || c.display !== "inline") { s.pad = [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(px); s.out = [c.marginTop, c.marginBottom].map(px); }
    const rule = ["Top", "Right", "Bottom", "Left"].map((e) => (c[`border${e}Style`] !== "none" && seen(c[`border${e}Color`]) ? px(c[`border${e}Width`]) : 0)); if (rule.some(Boolean)) s.rule = rule;
    return s;
  };
  /** The piece itself says this is a heading over columns. A header with a title or a figure in it, or one in a line of a list, is something else. */
  const heads = (el, t) => t === "thead" || (t === "th" && !/^row/.test(el.scope)) || el.getAttribute("role") === "columnheader" || (t === "header" && !el.closest("li, tr, article, [role=row], [role=listitem]") && !el.querySelector("h1, h2, h3, h4, h5, h6") && !/\d/.test(el.textContent));
  /** Not on the screen: turned off, see-through, off its edge or squeezed to nothing. */
  const hidden = (el, c) => {
    if (c.display === "contents") return false;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: false })) return true;
    if (/hidden|clip/.test(c.overflowX + c.overflowY) && (el.clientWidth <= 1 || el.clientHeight <= 1) && el.namespaceURI !== NS && el.localName !== "hr") return true;
    if (/absolute|fixed/.test(c.position)) { const r = el.getBoundingClientRect(); return r.right + scrollX <= 0 || r.bottom + scrollY <= 0 || r.left >= Math.max(innerWidth, document.documentElement.scrollWidth); }
    return false;
  };
  const count = () => { n += 1; if (n > MOST) throw new Error("That is too much to print at once. Print fewer at a time."); };
  const day = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? kit.day(v, true) : /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? kit.time(v, { day: true }) : v);

  /**
   * A drawing, as the browser has worked it out: each shape by itself with where it ended up, whatever groups, sizes and looks put it there, and each
   * run of words where it stands. A drawing's own words can hold HTML: that is words too.
   */
  function shapes(el) {
    count(); const r = el.getBoundingClientRect(), w = r.width, h = r.height; if (!w || !h) return null;
    const out = [], ids = [], home = window.onScreen.boxOf(el), back = el.getScreenCTM() && new DOMMatrix([1, 0, 0, 1, -r.left, -r.top]);
    const go = (x) => {
      if (x.localName !== "svg" && !(x instanceof SVGGraphicsElement)) return; const c = getComputedStyle(x); if (c.display === "none" || Number(c.opacity) < 0.05) return;
      if (!DRAWN[x.localName]) { for (const y of x.children) go(y); return; }
      if (c.visibility !== "visible") return; const fill = c.fill !== "none" && seen(c.fill) && Number(c.fillOpacity) > 0.05, stroke = c.stroke !== "none" && seen(c.stroke) ? px(c.strokeWidth) || 1 : 0; if (!fill && !stroke) return;
      count(); const m = x.getScreenCTM(); if (!m) return; const at = back.multiply(m), a = { transform: `matrix(${[at.a, at.b, at.c, at.d, at.e, at.f].map((v) => +v.toFixed(4)).join(",")})` };
      for (const k of DRAWN[x.localName]) { const v = k === "d" ? /^path\("(.*)"\)$/.exec(c.d ?? "")?.[1] ?? x.getAttribute("d") : k === "points" ? x.getAttribute(k) : /^[-\d.]+px$/.test(c[k] ?? "") ? String(parseFloat(c[k])) : String(x[k]?.baseVal?.value ?? 0); if (v != null) a[k] = v; }
      out.push({ t: x.localName, a, fill, stroke: stroke && Math.max(0.3, stroke) }); ids.push(null);
    };
    if (back) go(el);
    const words = (x) => { for (const y of x.childNodes) { if (y.nodeType === 1) { words(y); const i = here.ids.get(y); if (i && !here.list.find((e) => e.i === i)?.lost) { here.used.add(i); out.push({ t: "word", k: [y.localName === "input" ? y.value : ""] }); ids.push(i); } continue; } const i = y.nodeType === 3 && here.ids.get(y); if (i) { count(); here.used.add(i); out.push({ t: "word", k: [masked(y.data.replace(/\s+/g, " ").trim(), getComputedStyle(y.parentElement))] }); ids.push(i); } } };
    words(el);
    return out.length ? { t: "svg", box: [w, h].map(px), r: home, k: out, i: ids } : null;
  }
  /**
   * One element as { t: tag, s: its look, k: [what is in it] }, a string for words, or null for what isn't printed. bg: the colour behind it. i: beside k,
   * which word of the list of what is on the screen each is; r: where the element stands. Words that list doesn't have are not on the screen, and stay off.
   */
  function walk(el, bg, up, inTable = false) {
    count(); const t = el.localName;
    if (NEVER.has(t) || el.matches(".k-ask, .k-no-paper") || (el !== here.root && el.matches(":modal, :popover-open"))) return null;
    const c = getComputedStyle(el); if (hidden(el, c)) return null;
    const leaf = (x) => { const i = here.ids.get(el); if (i) { here.used.add(i); return { ...x, i: [i] }; } return null; };
    if (el.hasAttribute("data-sign")) return leaf({ t: "sign", k: [String(el.getAttribute("data-sign") || el.textContent).trim()] });
    if (t === "svg") return keptBy(el, shapes(el));
    if (t === "canvas" || t === "img") { let src = null; try { src = t === "canvas" ? el.toDataURL("image/png") : el.currentSrc || el.src; } catch { /* nothing drawn in it */ } return src?.startsWith("data:image/") ? leaf({ t: "img", src, w: el.clientWidth, says: el.getAttribute("alt") ?? "" }) : null; }
    if (window.onScreen.forPressing(el)) return null;
    // how far along something is: a bar, as long as it is on the screen
    if (t === "progress" || t === "meter") { const most = el.max || 1, low = el.min || 0, part = (el.value - low) / (most - low || 1); return { t: "div", s: { show: "inline-block", rule: [1, 1, 1, 1] }, k: [{ t: "div", bar: [Math.max(0, Math.min(1, part || 0)) * 100, 10], s: {}, k: [] }], long: el.clientWidth }; }
    if (t === "input" || t === "textarea" || t === "select") {
      if (/^(checkbox|radio)$/.test(el.type)) return leaf({ t: "tick", on: el.checked });
      return leaf({ t: "box", k: [t === "select" ? [...el.selectedOptions].map((o) => o.textContent.trim()).join(", ") : day(el.value)], room: [el.offsetWidth, el.offsetHeight], tall: t === "textarea", ...(inTable ? { cell: true } : {}) });
    }
    // what stands behind the words: a picture or a shade is no one colour, and hides none
    const own = c.backgroundImage !== "none" ? null : seen(c.backgroundColor) ? c.backgroundColor : bg, k = [], ids = [], put = (x, i = null) => { k.push(x); ids.push(i); }, real = here.tables.has(el);
    for (const x of t === "slot" ? (el.assignedNodes().length ? el.assignedNodes() : el.childNodes) : (el.shadowRoot ?? el).childNodes) {
      if (x.nodeType === 1) { const got = walk(x, own, c.display, inTable || real); if (got) put(got); continue; }
      if (x.nodeType !== 3 || !x.data) continue;
      if (!x.data.trim()) { count(); put(x.data); continue; }
      const i = here.ids.get(x); if (i) { count(); here.used.add(i); put(masked(x.data, c), i); }
    }
    const front = added(el, "::before", own), back = added(el, "::after", own); if (front?.k) { k.unshift(front); ids.unshift(null); } if (back?.k) put(back);
    const tag = t === "button" ? (/^inline/.test(c.display) ? "span" : "div") : KEEP.has(t) && !(GRID[t] && GRID[t] !== c.display) && !(LINE.has(t) && !/^(inline|contents)/.test(c.display)) ? t : /^inline/.test(c.display) ? "span" : "div", s = styleOf(el, c, up), at = {};
    if (front === true || back === true) s.struck = true;
    if (c.display === "list-item") { const m = written(getComputedStyle(el, "::marker").content, el, "::marker"), kind = c.listStyleType; if (m || /^"/.test(kind)) { k.unshift(m || written(kind, el, "::marker")); ids.unshift(null); s.mark = "none"; } else s.mark = c.listStyleImage !== "none" ? "disc" : kind; if (el.hasAttribute("value")) at.value = el.value; }
    if (/^t[hd]$/.test(tag)) { if (el.colSpan > 1) at.across = el.colSpan; if (el.rowSpan > 1) at.down = el.rowSpan; }
    if (tag === "ol" && el.start !== 1) at.start = el.start;
    if (own !== bg) at.shade = true; if (heads(el, t)) at.head = true;
    // a bar in a chart: a colour and a length, with nothing written in it
    if (!k.length && own !== bg && c.display !== "table-cell" && ![1, 2, 3].includes(s.rule?.filter(Boolean).length) && el.clientHeight - px(c.paddingTop) - px(c.paddingBottom) >= 1 && el.clientHeight <= 40 && el.parentElement?.clientWidth) at.bar = [Math.min(100, (el.offsetWidth / el.parentElement.clientWidth) * 100), el.clientHeight];
    if (t === "article" || (s.rule?.filter(Boolean).length >= 3 && el.offsetHeight < 500)) at.keep = true;
    // somebody chose its place, and didn't leave that to what comes before it
    if (/absolute|fixed/.test(c.position) || px(c.marginLeft) >= 20 || px(c.paddingLeft) >= 60 || (c.position === "relative" && (px(c.left) || px(c.top))) || (c.transform !== "none" && !/^matrix\((?:1, 0, 0, 1, 0, 0)\)$/.test(c.transform)) || (c.translate && c.translate !== "none") || (/grid/.test(up ?? "") && /^-?\d+$/.test(c.gridColumnStart)) || c.float !== "none") at.put = true;
    if (!at.bar) Object.assign(at, room(el, c, s, !k.some((x) => typeof x !== "string" || x.trim()), up));
    if (!inTable && c.display !== "contents") at.r = window.onScreen.boxOf(el);
    // the first and the last row of a table: where its columns stand, for what is laid under it or over it
    if (real && c.tableLayout === "fixed") { const r = [...el.rows].find((x) => x.getClientRects().length), all = r ? [...r.cells] : [], sum = all.reduce((t, x) => t + x.offsetWidth, 0); if (sum && all.every((x) => x.colSpan === 1)) at.shares = all.map((x) => Math.round((x.offsetWidth / sum) * 1000) / 10); }
    if (real) { const rows = [...el.rows].filter((x) => x.getClientRects().length); if (rows.length) at.edge = [rows[0], rows.at(-1)].map((x) => [...x.cells].map((y) => window.onScreen.boxOf(y))); at.real = true; }
    return keptBy(el, { t: tag, s, ...at, k, ...(ids.some(Boolean) ? { i: ids } : {}) });
  }
  // ── room to write in by hand: a blank form is mostly that, and paper has to keep it ──
  const bare = (cell) => !cell.children.length && !cell.textContent.trim(), WRITE = 28;   // px: the least a line can be written on
  /** How much of its height an element has to spare over what is in it. One range for all: each that is alive slows every row taken out of the page again. */
  const inside = document.createRange(), spare = (el, c) => { const r = inside; r.selectNodeContents(el); return el.clientHeight - px(c.paddingTop) - px(c.paddingBottom) - r.getBoundingClientRect().height; };
  /** Whether a column of a table is there to be filled in: a heading at most, and nothing under it. */
  const toFill = (table) => { const had = here.fill.get(table); if (had !== undefined) return had; const rows = [...table.rows].filter((x) => x.parentElement.localName !== "thead" && [...x.cells].some((y) => y.localName === "td")), many = rows[0]?.cells.length ?? 0, got = many > 1 && rows.every((x) => x.cells.length === many) && Array.from({ length: many }, (_, i) => i).some((i) => rows.every((x) => bare(x.cells[i]))); here.fill.set(table, got); return got; };
  /** Lines drawn as a pattern behind nothing: how far apart they are. */
  const pitchOf = (c) => { const g = c.backgroundImage, last = [...g.matchAll(/([\d.]+)px/g)].map((m) => +m[1]), size = /^(?:auto|[\d.]+(?:px|%)) ([\d.]+)px$/.exec(c.backgroundSize); return /^repeating-linear-gradient\(/.test(g) ? Math.max(0, ...last) : /^linear-gradient\(/.test(g) && size && c.backgroundRepeat !== "no-repeat" ? +size[1] : 0; };
  function room(el, c, s, empty, up) {
    if (el.localName === "tr" && c.display === "table-row") {
      const cells = [...el.cells], all = cells.length > 0 && cells.every(bare), free = cells.length ? Math.min(...cells.map((x) => spare(x, getComputedStyle(x)))) : 0, least = el.parentElement.localName !== "thead" && (all || toFill(el.closest("table"))) ? WRITE : 0;
      // room somebody drew in is kept as it is drawn. A row no higher than its words is as high as they are on paper, which wrap otherwise there
      return free > 8 ? { high: Math.max(el.offsetHeight, least) } : least ? { high: least } : {};
    }
    if (/^table/.test(c.display) || c.display === "inline" || c.display === "contents") return {};
    const pitch = empty ? pitchOf(c) : 0; if (pitch >= 12 && el.clientHeight >= pitch) return { ruled: [pitch, Math.min(200, Math.floor(el.clientHeight / pitch))] };
    if (!s.rule || !(empty ? el.offsetHeight > 0 : spare(el, c) > 8)) return {};
    // a line after a word, or a small box to tick, is as wide as it is drawn; one that fills its place fills it on paper
    const about = el.parentElement, narrow = empty && !s.grow && (/^inline/.test(c.display) || /flex/.test(up ?? "") || (about && el.offsetWidth < about.clientWidth * 0.9 && !/grid/.test(up ?? "")));
    return { high: el.offsetHeight, ...(narrow ? { wide: el.offsetWidth } : {}) };
  }
  /** Words on the screen that the description came past without: each goes with the nearest thing that is described, by name, for the page to put right. */
  const keptBy = (el, node) => { if (node) here.nodes.set(el, node); return node; };
  function leftOver() {
    const at = new Map([...here.ids].map(([x, i]) => [i, x]));
    for (const e of here.list) if (!here.used.has(e.i) && !e.about) { let x = at.get(e.i); x = x.nodeType === 3 ? x.parentElement : x; while (x && !here.nodes.has(x)) x = x.assignedSlot ?? x.parentElement ?? x.getRootNode().host ?? null; const node = here.nodes.get(x); if (node) (node.more ??= []).push(e.i); }
  }
  const list = (what) => (Array.isArray(what) || what instanceof NodeList || what instanceof HTMLCollection ? [...what] : [what]).flatMap((x) => { if (typeof x !== "string") return [x]; const all = [...document.querySelectorAll(x)]; if (!all.length) throw new Error(`There is nothing at "${x}" to print.`); return all; });

  /**
   * A part that stands in the narrow sheet at the side is laid out as wide as the paper while it is read, where it fills that sheet and has no width of its
   * own: paper is held against how it stands with room, and never against how it was squeezed. Nothing is drawn in between, and everything is put back.
   */
  const PAPER = 700;
  function roomy(el, read) {
    const side = el.closest(".k-side"); let fills = Boolean(side) && el.getBoundingClientRect().width < PAPER;
    for (let x = el; fills && x !== side; x = x.parentElement) { const c = getComputedStyle(x.parentElement), room = x.parentElement.clientWidth - px(c.paddingLeft) - px(c.paddingRight); if (!/^(block|flow-root|table|flex|grid)$/.test(getComputedStyle(x).display) || Math.abs(x.getBoundingClientRect().width - room) > 2) fills = false; }
    if (!fills) return read();
    const was = el.getAttribute("style"), up = []; for (let x = el.parentElement; x; x = x.parentElement) if (x.scrollTop || x.scrollLeft) up.push([x, x.scrollTop, x.scrollLeft]);
    for (const [k, v] of [["position", "fixed"], ["left", "0"], ["top", "0"], ["right", "auto"], ["bottom", "auto"], ["width", `${PAPER}px`], ["max-width", "none"], ["height", "auto"], ["max-height", "none"], ["overflow", "visible"], ["margin", "0"]]) el.style.setProperty(k, v, "important");
    try { return read(); } finally { if (was === null) el.removeAttribute("style"); else el.setAttribute("style", was); for (const [x, y, z] of up) { x.scrollTop = y; x.scrollLeft = z; } }
  }
  /** What is put in the page only while it is read for paper, and taken out again: no change to the piece. */
  const passing = new WeakSet();
  const mine = (m) => m.type === "childList" && (passing.has(m.target) || [...m.addedNodes, ...m.removedNodes].every((x) => passing.has(x)));
  /** what: an element, a selector or several, each a page of its own; none: what is marked data-page, or the whole piece. -> { pages: [tree] } */
  function of(what = null) {
    n = 0; counted = null;
    const marked = what == null ? [...document.querySelectorAll("[data-page]")].filter((e) => !e.parentElement?.closest("[data-page]") && !hidden(e, getComputedStyle(e))) : [], up = [...document.querySelectorAll(":modal, :popover-open")].filter((e) => !e.matches(".k-ask, .k-no-paper") && !e.closest("[data-page]")).reverse(),
      // what has come up in front of the piece is what they are looking at: it is the first page, and the rest comes after it
      els = what == null ? (marked.length ? [...up, ...marked] : [...up, document.body]) : list(what);
    const all = [], one = (el) => {
      const got = window.onScreen.look(el); here = { ...got, root: el, last: all.length + got.list.length, used: new Set(), nodes: new Map(), fill: new Map() };
      if (all.length) { const by = all.length; for (const e of got.list) e.i += by; for (const [k, i] of here.ids) here.ids.set(k, i + by); }
      try { const tree = walk(el, "rgb(255, 255, 255)", null); leftOver(); return tree; } finally { window.onScreen.settle(); for (const e of here.list) { if (here.used.has(e.i)) delete e.w; all[e.i - 1] = e; } here = null; }
    };
    // rows a long table hasn't drawn yet are drawn for the moment it takes to read them: paper leaves none out
    const drawn = []; for (const el of els) if (el instanceof Element) for (const x of [el, ...el.querySelectorAll("*")]) if (x._rest) { const more = x._rest(); for (const e of more) passing.add(e); x.append(...more); drawn.push(...more); }
    try { const pages = els.map((el) => {
      if (!(el instanceof Element)) throw new Error("hub.print takes an element, a selector or a list of them.");
      if (el.isConnected) return roomy(el, () => one(el));
      // made for paper and never on the screen: laid out as wide as the paper, read, and taken away again before anything is drawn
      const stage = document.createElement("div"); passing.add(stage); stage.style.cssText = "position:absolute;top:0;left:0;width:700px"; stage.append(el); document.body.append(stage);
      try { return one(el); } finally { stage.remove(); el.remove(); }
    }).filter(Boolean);
    if (!pages.length) throw new Error("There is nothing shown there to print.");
    const whole = els.at(-1) === document.body; if (whole && pages.at(-1).s) delete pages.at(-1).s.pad;   // the paper has edges of its own
    // the words in tables need no place of their own: only that they are there
    return { pages, whole, seen: all.filter((e) => e && !(e.t && !e.p && !e.w)), cells: all.filter((e) => e?.t && !e.p && !e.w).map((e) => e.i) };
    } finally { for (const x of drawn) x.remove(); }
  }

  /**
   * Where only parts of a piece are marked to be printed: the figures and totals on the screen that stand in none of them, each with the words beside
   * it, for whoever wrote the piece. A box to type in and a button are not figures of the piece.
   */
  function apart() {
    const marked = [...document.querySelectorAll("[data-page]")].filter((e) => !hidden(e, getComputedStyle(e))); if (!marked.length) return [];
    const got = window.onScreen.look(document.body); window.onScreen.settle(); const by = new Map(got.list.map((e) => [e.i, e])), out = new Set(), tidy = (e) => e.innerText?.replace(/\s+/g, " ").trim() ?? "";
    for (const [node, i] of got.ids) {
      const e = by.get(i); if (node.nodeType !== 3 || !e || e.lost || node.parentElement.closest("[data-page]") || !/\d|\btotals?\b/i.test(node.data)) continue;
      let el = node.parentElement; while (el.parentElement && el.parentElement !== document.body && !el.parentElement.querySelector("[data-page]") && (/^(inline|contents)/.test(getComputedStyle(el).display) || !/\p{L}{2}/u.test(tidy(el))) && tidy(el.parentElement).length <= 120) el = el.parentElement;
      out.add(tidy(el).slice(0, 160)); if (out.size >= 20) break;
    }
    return [...out].filter(Boolean);
  }

  const cap = (s) => { const t = String(s).replace(/_/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
  /** rows: what hub.read gave, or its rows. columns as kit.table takes them; none: every property the rows have. */
  function sheet(rows, { name = null, columns = null } = {}) {
    const all = Array.isArray(rows) ? rows : rows?.rows; if (!Array.isArray(all)) throw new Error("hub.sheet takes the rows hub.read gave.");
    const cols = (columns ?? [...new Set(all.slice(0, 200).flatMap((r) => Object.keys(r ?? {})))].filter((k) => !["key", "title"].includes(k)).map((k) => ({ name: cap(k), of: k }))).map((c) => (typeof c === "string" ? { name: cap(c), of: c } : c));
    const plain = (v) => (v == null ? null : v instanceof Node ? v.textContent.trim() : ["number", "boolean", "string"].includes(typeof v) ? v : Array.isArray(v) ? v.join(", ") : null);
    // money the piece worked out is to the cent in the file, as it is on the screen; a price as kept stays as it is
    const cell = (v, c) => (typeof v === "number" && c.type === "money" ? window.kept.toCent(v) : v);
    return { name: name == null ? null : String(name), columns: cols.map((c) => ({ name: String(c.name ?? c.of ?? ""), of: typeof c.of === "string" ? c.of : null, type: c.type == null ? null : String(c.type) })), rows: all.map((r) => cols.map((c) => cell(plain(typeof c.of === "function" ? c.of(r) : r?.[c.of]), c))) };
  }
  Object.defineProperty(window, "paper", { value: Object.freeze({ of, sheet, mine, apart }), writable: false, configurable: false });
})();
