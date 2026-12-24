// Words that can't be read where they stand (docs/build/BUILDER.md, section 10): two pieces of text written over each other, and text that runs past the
// edge. One rule for the screen, where it runs inside the closed frame with the kit, and for paper, where assets/made-check.js brings it in. It measures
// each line of text by itself and knows nothing of tables, forms or cards, so it holds for whatever a piece draws.
Object.defineProperty(globalThis, "clashIn", { writable: false, configurable: false, value: (() => {
  const MANY = 40000, SAID = 60, tidy = (s) => s.replace(/\s+/g, " ").trim().slice(0, SAID), solid = (c) => { const m = /^rgba?\(([^)]+)\)$/.exec(c), p = m?.[1].split(/[,/ ]+/).filter(Boolean); return Boolean(m) && (p.length < 4 || Number(p[3]) > 0.5); };
  /**
   * root: what is looked at. edge: { left, right } it has to stay between, or null. only: a Set of the text nodes in sight, or null for all of them.
   * layers: whether something may stand in front of the rest for a while, as a sheet at the side does. -> { over: [[words, words]], off: [words] }
   */
  return function clashIn(root, { edge = null, only = null, layers = false } = {}) {
    const over = [], off = [], runs = [], clips = new Map(), tops = new Map(), turned = new Map(), r = document.createRange(), w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    // what a box that rolls or cuts leaves of it
    const clipOf = (el) => { if (!el || el === document.documentElement || el === document.body) return null; if (clips.has(el)) return clips.get(el); const c = getComputedStyle(el), up = c.position === "fixed" ? null : clipOf(c.position === "absolute" ? el.offsetParent : el.parentElement); let k = up; if (c.overflowX !== "visible" || c.overflowY !== "visible") { const b = el.getBoundingClientRect(); k = up ? [Math.max(up[0], b.left), Math.max(up[1], b.top), Math.min(up[2], b.right), Math.min(up[3], b.bottom)] : [b.left, b.top, b.right, b.bottom]; } clips.set(el, k); return k; };
    const topOf = (el) => { if (!el || el === root) return null; if (tops.has(el)) return tops.get(el); const c = getComputedStyle(el), t = /fixed|sticky|absolute/.test(c.position) && solid(c.backgroundColor) ? el : topOf(el.parentElement); tops.set(el, t); return t; };
    const isTurned = (el) => { if (!el || el === root) return false; if (turned.has(el)) return turned.get(el); const c = getComputedStyle(el), m = c.transform !== "none" ? new DOMMatrix(c.transform) : null, s = el.localName === "text" ? el.getScreenCTM() : null, t = Boolean((m && Math.abs(m.b) > 0.02) || (s && Math.abs(s.b) > 0.02) || (c.rotate && c.rotate !== "none") || c.writingMode !== "horizontal-tb") || isTurned(el.parentElement); turned.set(el, t); return t; };
    while (w.nextNode() && runs.length < MANY) {
      const node = w.currentNode, el = node.parentElement; if (!node.data.trim() || !el || (only && !only.has(node)) || /^(option|style|script|title|desc)$/.test(el.localName) || isTurned(el)) continue;
      r.selectNodeContents(node); const clip = layers ? clipOf(el) : null; let out = false;
      for (const b of r.getClientRects()) {
        let [x, y, x2, y2] = [b.left, b.top, b.right, b.bottom]; if (x2 - x < 1 || y2 - y < 1) continue; if (clip) { x = Math.max(x, clip[0]); y = Math.max(y, clip[1]); x2 = Math.min(x2, clip[2]); y2 = Math.min(y2, clip[3]); if (x2 - x < 1 || y2 - y < 1) continue; }
        if (edge && (x2 > edge.right + 1.5 || x < edge.left - 1.5)) out = true;
        // the letters themselves: a line of text is given more height than they take
        const in_ = (y2 - y) * 0.24; runs.push({ node, el, x, x2, y: y + in_, y2: y2 - in_ });
      }
      if (out) off.push(tidy(node.data));
    }
    runs.sort((a, b) => a.y - b.y); const said = new Set();
    let live = []; for (const b of runs) {
      live = live.filter((a) => a.y2 > b.y + 1.5);
      for (const a of live) if (a.node !== b.node && Math.min(a.x2, b.x2) - Math.max(a.x, b.x) > 2.5 && Math.min(a.y2, b.y2) - Math.max(a.y, b.y) > 1.5 && (!layers || topOf(a.el) === topOf(b.el))) { const two = [tidy(a.node.data), tidy(b.node.data)], k = two.join("\n"); if (!said.has(k)) { said.add(k); over.push(two); } }
      live.push(b);
    }
    return { over, off: [...new Set(off)] };
  };
})() });
