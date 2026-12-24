// Every word on the screen of a piece of the owner's own software, and where it stands (docs/build/BUILDER.md, section 10). It runs inside the closed
// frame, before assets/built-paper.js. It goes through the page by itself and asks only what an eye would: is this drawn, is it cut off, is something in
// front of it. The paper is held to this list by the page around the frame (assets/made-check.js), so what the description forgets is found out.
(() => {
  const NS = "http://www.w3.org/2000/svg", ALL = [-Infinity, -Infinity, Infinity, Infinity], px = (v) => parseFloat(v) || 0, round = (v) => Math.round(v * 10) / 10;
  const seen = (c) => { const m = /^rgba?\(([^)]+)\)$/.exec(c), p = m?.[1].split(/[,/ ]+/).filter(Boolean); return !m || p.length < 4 || Number(p[3]) > 0.1; };
  // a button that is the name of a row, a card or a column is words on paper; any other is only for pressing, and so are a box to search in and a question
  const WORDS = ".k-card-t, .k-row, .k-date, th button", PRESSED = ".k-ask, .k-no-paper, .k-move, script, style, template, noscript, datalist, option, optgroup, audio, video, title, desc, defs, metadata", TYPED = /^(search|hidden|password|file|submit|button|reset|image)$/;
  const forPressing = (el) => el.matches(PRESSED) || (el.localName === "button" && !el.matches(WORDS)) || (el.localName === "input" && TYPED.test(el.type));

  // ── words nobody at the screen can read, by their colour and size ──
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
  /** See-through, too small, or the very colour they stand on. own: null where that is a picture or a shade. */
  const unseen = (el, c, own) => {
    if (parseFloat(c.fontSize) < 4 || /^-\d{3,}/.test(c.textIndent)) return true;
    if (el.namespaceURI === NS) return c.fill === "none" || !seen(c.fill);
    if (!seen(ink(c))) return !/text/.test(c.webkitBackgroundClip || c.backgroundClip || "") && c.textShadow === "none";
    return ink(c) === own && !onSomething(el, own);
  };
  const masked = (s, c) => (c.webkitTextSecurity && c.webkitTextSecurity !== "none" ? s.replace(/\S/g, "\u2022") : s);

  // ── where things stand ──
  const meet = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])], open = (a) => a[2] - a[0] > 1.5 && a[3] - a[1] > 1.5;
  const angle = (m) => (m && m !== "none" ? (() => { const x = new DOMMatrix(m); return [Math.atan2(x.b, x.a) * 180 / Math.PI, Math.hypot(x.a, x.b)]; })() : [0, 1]);
  /** clip-path and clip: the part they leave, where it is a plain box. */
  function cutBy(c, r) {
    let m = /^inset\(([^)]*?)(?: round .*)?\)$/.exec(c.clipPath);
    if (m) { const v = m[1].trim().split(/\s+/), at = (i, size) => { const x = v[i] ?? v[i - 2] ?? v[0]; return /%$/.test(x) ? (px(x) / 100) * size : px(x); }; return [r.left + at(3, r.width), r.top + at(0, r.height), r.right - at(1, r.width), r.bottom - at(2, r.height)]; }
    if (/^(circle|ellipse)\(0/.test(c.clipPath)) return [0, 0, 0, 0];
    m = /^polygon\((?:\w+, ?)?(.*)\)$/.exec(c.clipPath); if (m) { const ps = m[1].split(",").map((p) => p.trim().split(/\s+/).map((x, i) => (/%$/.test(x) ? (px(x) / 100) * (i ? r.height : r.width) : px(x)))); if (ps.every((p) => p.length === 2)) return [r.left + Math.min(...ps.map((p) => p[0])), r.top + Math.min(...ps.map((p) => p[1])), r.left + Math.max(...ps.map((p) => p[0])), r.top + Math.max(...ps.map((p) => p[1]))]; }
    m = /absolute|fixed/.test(c.position) && /^rect\((.*)\)$/.exec(c.clip); if (m) { const [t, rt, b, l] = m[1].split(/[, ]+/).map((x, i) => (x === "auto" ? [0, r.width, r.height, 0][i] : px(x))); return [r.left + l, r.top + t, r.left + rt, r.top + b]; }
    return ALL;
  }
  let known = null, rolls = [];
  const above = (el) => el.assignedSlot ?? el.parentElement ?? el.getRootNode().host ?? null;
  /** What an element's own words are held to: { clip, dx, dy (a list rolled out of its box), roll, faint, turn, big }. */
  function held(el) {
    const had = known.get(el); if (had) return had;
    const c = getComputedStyle(el), up0 = above(el);
    if (up0 && /^(static|relative|sticky)$/.test(c.position) && c.overflowX === "visible" && c.overflowY === "visible" && c.clipPath === "none" && c.transform === "none" && (!c.rotate || c.rotate === "none") && c.opacity === "1" && c.writingMode === "horizontal-tb") { const same = held(up0); known.set(el, same); return same; }
    const root = el === document.body || el === document.documentElement, up = above(el), over = up ? held(up) : { clip: ALL, dx: 0, dy: 0, roll: null, faint: 1, turn: 0, big: 1 };
    // one that is placed is held by what it is placed in, and not by a box in between
    const by = c.position === "fixed" ? held(document.documentElement) : c.position === "absolute" && el.offsetParent && el.offsetParent !== up ? held(el.offsetParent) : over, r = el.getBoundingClientRect(), [t, z] = angle(c.transform), [t2] = c.rotate && c.rotate !== "none" ? [px(c.rotate)] : [0];
    const side = /^(vertical|sideways)/.test(c.writingMode) && c.textOrientation !== "upright" && !(up && getComputedStyle(up).writingMode === c.writingMode) ? (c.writingMode === "sideways-lr" ? -90 : 90) : 0;
    const out = { clip: meet(by.clip, cutBy(c, r)), dx: by.dx, dy: by.dy, roll: by.roll, faint: over.faint * Number(c.opacity || 1), turn: over.turn + t + t2 + side, big: over.big * z };
    if (!root && c.display !== "contents" && !/^inline$/.test(c.display) && el.localName !== "textarea") {
      const box = [r.left + px(c.borderLeftWidth), r.top + px(c.borderTopWidth), r.right - px(c.borderRightWidth), r.bottom - px(c.borderBottomWidth)], shown = open(meet(out.clip, box)), rolled = { x: /auto|scroll/.test(c.overflowX) && el.scrollWidth > el.clientWidth + 1, y: /auto|scroll/.test(c.overflowY) && el.scrollHeight > el.clientHeight + 1 };
      const clip = [...out.clip]; for (const [k, a, b] of [["X", 0, 2], ["Y", 1, 3]]) { if (c[`overflow${k}`] === "visible") continue; if (shown && rolled[k.toLowerCase()]) { clip[a] = -Infinity; clip[b] = Infinity; } else { clip[a] = Math.max(clip[a], box[a]); clip[b] = Math.min(clip[b], box[b]); } }
      out.clip = shown || /^visible/.test(c.overflowX) ? clip : [0, 0, 0, 0];
      // what is rolled out of sight in a box that rolls is there to be read: it stands where it would with the box as long as what is in it
      if (shown && (rolled.x || rolled.y)) { const more = { r, x: rolled.x ? el.scrollWidth - el.clientWidth : 0, y: rolled.y ? el.scrollHeight - el.clientHeight : 0, up: by.roll, el }; rolls.push(more); out.dx += rolled.x ? el.scrollLeft : 0; out.dy += rolled.y ? el.scrollTop : 0; out.roll = more; }
    }
    known.set(el, out); return out;
  }
  const placed = [];
  /** A place as [x, y, w, h], which is put right for boxes that roll once all are known. */
  const place = (r, h, stuck = 0) => { const p = [r.left + scrollX + h.dx, r.top + scrollY + h.dy - stuck, r.width, r.height]; placed.push([p, h.roll]); return p; };
  /** Headings that stay in sight while a list rolls under them stand over it, not where they were pushed to. */
  const stuck = (el, h) => { if (!h.dy) return 0; for (let e = el; e && e !== h.roll?.el; e = above(e)) if (getComputedStyle(e).position === "sticky") { const prev = e.previousElementSibling, home = e.parentElement, from = prev ? prev.getBoundingClientRect().bottom : home === h.roll?.el ? home.getBoundingClientRect().top - home.scrollTop : home.getBoundingClientRect().top; return Math.max(0, e.getBoundingClientRect().top - from); } return 0; };
  /** Each box that rolls stands at its whole length: what is under it moves down by what was out of sight. */
  function settle() {
    const all = rolls.filter((x) => x.y).sort((a, b) => a.r.bottom - b.r.bottom);
    for (const [p, roll] of placed) {
      let y = 0, last = -Infinity, most = 0; const own = new Set(); for (let x = roll; x; x = x.up) own.add(x);
      for (const x of all) { if (own.has(x) || x.up !== null && !own.has(x.up)) continue; if (p[1] + 1 < x.r.bottom + scrollY) continue; if (x.r.top < last) { if (x.y > most) { y += x.y - most; most = x.y; } } else { y += x.y; most = x.y; } last = Math.max(last, x.r.bottom); }
      p[1] = p[1] + y; for (let i = 0; i < 4; i += 1) p[i] = round(p[i]);
    }
  }

  const within = (h, r) => open(meet(h.clip, [r.left, r.top, r.right, r.bottom])) && (h.roll !== null || (r.right + scrollX > 0 && r.bottom + scrollY > 0 && r.left + scrollX < Math.max(innerWidth, document.documentElement.scrollWidth)));

  // ── each word ──
  const realTable = (el) => el.localName === "table" && getComputedStyle(el).display === "table" && !el.querySelector("table") && [...el.rows].slice(0, 400).every((r) => getComputedStyle(r).display === "table-row" && [...r.cells].every((x) => getComputedStyle(x).display === "table-cell"));
  const MANY = 6000;
  /** Words on more than one line, line by line: [[words, [x, y, w, h]]], or null where there are too many to measure. */
  function byLine(node, h, c, off) {
    const out = [], r = document.createRange(), told = () => out.map((x) => [masked(x.t, c), place(x.b, h, off)]); let n = 0;
    // words that keep the lines they were written in: each such line is measured whole, and word by word only where it went over onto the next
    if (/^(pre|break-spaces)/.test(c.whiteSpace)) {
      for (const m of node.data.matchAll(/[^\s](?:[^\n]*[^\s])?/g)) { const parts = () => [...m[0].matchAll(/\S+/g)]; r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length); const b = r.getBoundingClientRect(), first = r.getClientRects()[0]; if (!first) continue; const t = c.whiteSpace === "pre-line" ? m[0].replace(/\s+/g, " ") : m[0]; if (b.height < first.height * 1.6) { if ((n += 1) > MANY) return null; out.push({ t, b }); continue; }
        let last = null; for (const w of parts()) { if ((n += 1) > MANY) return null; const from = m.index + w.index; r.setStart(node, from); r.setEnd(node, from + w[0].length); const q = r.getBoundingClientRect(); if (last && Math.abs(last.b.top - q.top) < q.height / 2) { last.t += (c.whiteSpace === "pre-line" ? " " : node.data.slice(last.end, from)) + w[0]; last.b = new DOMRect(last.b.left, last.b.top, q.right - last.b.left, last.b.height); } else out.push((last = { t: w[0], b: q })); last.end = from + w[0].length; } }
      return told();
    }
    for (const m of node.data.matchAll(/\S+/g)) { if ((n += 1) > MANY) return null; r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length); const b = r.getBoundingClientRect(), last = out.at(-1); if (last && Math.abs(last.b.top - b.top) < b.height / 2) { last.t += ` ${m[0]}`; last.b = new DOMRect(last.b.left, last.b.top, b.right - last.b.left, last.b.height); } else out.push({ t: m[0], b }); }
    return told();
  }
  /**
   * The words under an element, in the order they come: { ids: Map(node or element -> id), list: [entry], tables: Set }. An entry:
   * { i, w: the words, p: [x, y, w, h], z: their size, b: heavy, m: every letter as wide as the next, u: struck out, a: turned by, l: line by line, t: in a table }
   */
  function look(root) {
    known = new Map(); rolls = []; placed.length = 0;
    const ids = new Map(), list = [], tables = new Set(), dims = new Map(), lifted = [], base = getComputedStyle(root.parentElement ?? root);
    const note = (key, w, r, h, c, more = {}) => { const e = { i: list.length + 1, w: String(w).slice(0, 4000), ...(r ? { p: place(r, h, more.off ?? 0) } : {}), z: round(px(c.fontSize) * h.big * (more.svg ? 1 : more.el?.currentCSSZoom ?? 1)), ...(Number(c.fontWeight) >= 600 ? { b: true } : {}), ...(/mono/i.test(c.fontFamily) ? { m: true } : {}), ...(more.struck ? { u: true } : {}), ...(Math.abs(h.turn % 360) > 2 ? { a: Math.round(h.turn) } : {}) }; ids.set(key, e.i); list.push(e); return e; };
    function go(el, own, table, struck) {
      if (forPressing(el) || (el !== root && el.matches(":modal, :popover-open"))) return; const c = getComputedStyle(el); if (c.display === "none") return;
      if (c.display !== "contents" && !el.checkVisibility({ opacityProperty: true, visibilityProperty: false, contentVisibilityAuto: false })) return;
      const h = held(el); if (h.faint < 0.1) return; const shown = c.visibility === "visible", t = el.localName, svg = el.namespaceURI === NS, line = struck || /line-through/.test(c.textDecorationLine);
      const inSight = (r) => within(h, r);
      if (c.position !== "static" && !svg && el !== root && seen(c.backgroundColor) && Number(c.opacity) > 0.9 && lifted.length < 200) lifted.push([el, el.getBoundingClientRect()]);
      // a place to sign has nothing in it on the screen, and no height
      if (shown && (el.hasAttribute("data-sign") || ["input", "textarea", "select", "img", "canvas"].includes(t))) {
        let r = el.getBoundingClientRect(); if (el.hasAttribute("data-sign")) r = new DOMRect(r.left, r.top, Math.max(r.width, 4), Math.max(r.height, 4)); if (!inSight(r)) return; const tick = /^(checkbox|radio)$/.test(el.type), w = t === "select" ? [...el.selectedOptions].map((o) => o.textContent.trim()).join(", ") : tick ? (el.checked ? "x" : "") : el.hasAttribute("data-sign") || /img|canvas/.test(t) ? "" : el.value;
        const e = note(el, masked(w, c), r, h, c, { el }); e.k = tick ? "tick" : /img|canvas/.test(t) ? "picture" : el.hasAttribute("data-sign") ? "sign" : "box"; if (table) e.t = true; return;
      }
      if (t === "svg") for (const u of el.querySelectorAll("use")) { const to = u.href?.baseVal?.startsWith("#") && document.getElementById(u.href.baseVal.slice(1)), w = to?.textContent.trim(); if (w) { const e = note(u, w.replace(/\s+/g, " "), u.getBoundingClientRect(), h, c, { svg: true }); e.lost = true; } }
      // in a table each word stands in its box, and the box in its row: nothing in it is measured unless something could cut the table off
      const whole = (x) => { const r = x.getBoundingClientRect(), k = h.clip; return r.left >= k[0] && r.top >= k[1] && r.right <= k[2] && r.bottom <= k[3] ? "whole" : "cut"; }, real = table || (realTable(el) && (tables.add(el), whole(el))), behind = c.backgroundImage !== "none" ? null : seen(c.backgroundColor) ? c.backgroundColor : own; let dim = null;
      const folded = t === "details" && !el.open ? el.querySelector(":scope > summary") : null;
      for (const x of folded ? [folded] : t === "details" && !el.open ? [] : t === "slot" ? (el.assignedNodes().length ? el.assignedNodes() : el.childNodes) : (el.shadowRoot ?? el).childNodes) {
        if (x.nodeType === 1) { go(x, behind, real, line); continue; }
        if (x.nodeType !== 3 || !x.data.trim() || !shown) continue;
        if (svg && !el.closest("text")) continue;
        if (dim === null) dims.set(el, (dim = unseen(el, c, behind))); if (dim) continue;
        // a range stays alive, and each one there is slows every row taken out again: none is made for words that need no measuring
        if (real === "whole" && !lifted.length) { note(x, masked(x.data, c), null, h, c, { struck: line }).t = true; continue; }
        const r = document.createRange(); r.selectNodeContents(x);
        const rs = [...r.getClientRects()].filter((b) => b.width > 0.5 && b.height > 0.5); if (!rs.some(inSight)) continue;
        const b = r.getBoundingClientRect(), off = stuck(el, h), hold = svg ? { ...h, ...spun(el) } : h, e = note(x, masked(x.data, c), b, hold, c, { struck: line, off, svg, el });
        if (real) e.t = true; else if (rs.some((q) => q.top > rs[0].top + rs[0].height / 2) && !e.a) { const l = byLine(x, h, c, off); if (l?.length > 1) e.l = l; }
        if (svg) e.s = true;
      }
    }
    const spun = (el) => { const m = el.getScreenCTM?.(), g = el.closest("text")?.getAttribute("rotate"); return m ? { turn: Math.atan2(m.b, m.a) * 180 / Math.PI + (parseFloat(g) || 0), big: Math.hypot(m.a, m.b) } : {}; };
    go(root, seen(base.backgroundColor) ? base.backgroundColor : "rgb(255, 255, 255)", false, false);
    // something drawn in front of it: looked at only where a thing that is lifted out of its place stands over words that aren't its own
    if (lifted.length) { const at = new Map([...ids].map(([node, i]) => [i, node])), gone = new Set(), up = document.querySelector(":modal") !== null && !root.matches(":modal");
      for (const [top, r] of lifted) { if (getComputedStyle(top).position === "fixed" || top.matches(":modal, :popover-open")) continue;
        for (const e of list) { if (!e.p || gone.has(e.i)) continue; const node = at.get(e.i), el = node.nodeType === 3 ? node.parentElement : node; if (!el || top.contains(el) || !(r.left < e.p[0] + e.p[2] && r.right > e.p[0] && r.top < e.p[1] + e.p[3] && r.bottom > e.p[1])) continue; const b = node.nodeType === 3 ? (() => { const q = document.createRange(); q.selectNodeContents(node); return q.getClientRects()[0]; })() : el.getBoundingClientRect(); if (!b) continue;
          // while a pop-up has the page, nothing behind it answers to a point: then what comes later and covers the whole of it is over it
          const deaf = up || top.matches("[inert], [inert] *") || getComputedStyle(top).pointerEvents === "none", all = r.left <= b.left + 1 && r.right >= b.right - 1 && r.top <= b.top + 1 && r.bottom >= b.bottom - 1, z = (x) => { for (; x; x = above(x)) { const v = getComputedStyle(x).zIndex; if (v !== "auto") return +v; } return 0; };
          const under = deaf ? all && z(top) >= z(el) && Boolean(el.compareDocumentPosition(top) & 4) : [0.1, 0.5, 0.9].every((k) => { const stack = document.elementsFromPoint(b.left + b.width * k, b.top + b.height / 2), mine = stack.findIndex((x) => x === el || (el.contains(x) && !top.contains(x) && !x.contains(top))); return stack.includes(top) && (mine < 0 || stack.findIndex((x) => x === top || top.contains(x)) < mine); }); if (under) gone.add(e.i); } }
      for (const [node, i] of [...ids]) if (gone.has(i)) ids.delete(node); for (let i = list.length - 1; i >= 0; i -= 1) if (gone.has(list[i].i)) list.splice(i, 1);
    }
    return { ids, list, tables };
  }
  /** Where an element's own box stands, for what is drawn around words. */
  const boxOf = (el) => { const h = held(el); return place(el.getBoundingClientRect(), h, stuck(el, h)); };
  /** Words the look adds have no place a browser tells: before the first word of the element, or after the last. */
  const beside = (el, w, c, before) => { const r = document.createRange(); r.selectNodeContents(el); const all = [...r.getClientRects()].filter((b) => b.width && b.height), b = (before ? all[0] : all.at(-1)) ?? el.getBoundingClientRect(), pen = (beside.pen ??= document.createElement("canvas").getContext("2d")); pen.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; const wide = pen.measureText(w).width; return place(new DOMRect(before ? b.left - (all.length ? wide : 0) : b.right, b.top, wide, b.height || px(c.fontSize) * 1.2), held(el)); };
  /** Whether any of an element's own place is in sight: for words the look adds to it. */
  const shows = (el) => { const h = held(el); return h.faint >= 0.1 && (getComputedStyle(el).display === "contents" || within(h, el.getBoundingClientRect())); };
  Object.defineProperty(window, "onScreen", { value: Object.freeze({ look, settle, boxOf, beside, shows, forPressing, unseen, masked, seen }), writable: false, configurable: false });
})();
