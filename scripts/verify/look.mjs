/**
 * Measures how a drawn page sits: whether its words are cut, touch what they stand in, wrap where a figure should not, or overlap, and whether the buttons
 * of a row line up (BRAND.md v21). It runs on every picture a journey of the signed-in app takes (verify.mjs), so a flaw is found on any screen, in any state.
 *
 *   FONTS                 -> the page's own faces, kept beside this file (the app's own in assets/fonts), so a picture is drawn as an owner sees it with nothing fetched
 *   flaws(page)           -> [{ rule, who, text, more }]   who: the element, by its classes
 *   RULES                 -> what each rule means, in words
 */
import { readFileSync } from "node:fs";
const FACES = { "Inter": "inter.woff2", "Geist Mono": "geist-mono.woff2", "Source Sans 3": "source-sans-3.woff2" }, HOME = "https://fonts.gstatic.com";
export const FONTS = { css: Object.entries(FACES).map(([name, f]) => `@font-face{font-family:"${name}";font-weight:100 900;src:url(${HOME}/${f}) format("woff2")}`).join(""), face: (f) => readFileSync(new URL(f.startsWith("source") ? `../../assets/fonts/${f}` : `./fonts/${f}`, import.meta.url)) };

export const RULES = {
  cut: "words cut off by the edge of what holds them, with no ... to say so",
  side: "words closer than 8px to the side of a drawn box (4px in a small tag)",
  top: "words closer than 4px to the top or bottom of a drawn box",
  wrap: "a figure broken over two lines",
  over: "words drawn over other words",
  row: "buttons on one line of different heights, or not level",
  gaps: "uneven gaps in one group of buttons",
  nearly: "left edges 2 to 6px apart in one panel",
  hole: "an empty band over 48px between two things in one stack",
  foot: "a panel with over 16px more under its words than over them",
};

/** The rules every signed-in screen is held to by npm run verify (BRAND.md v21). The others are read by a person: --look keeps them. */
export const HELD = new Set(["cut", "side", "top", "over", "row"]);

export const flaws = (page) => page.evaluate(() => {
  const out = [], seen = new Set(), px = parseFloat, r1 = (n) => Math.round(n * 10) / 10;
  const who = (e) => { const c = []; for (let x = e; x && x !== document.body && c.length < 3; x = x.parentElement) { const k = (x.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2).join("."); c.unshift(x.tagName.toLowerCase() + (k ? `.${k}` : x.id ? `#${x.id}` : "")); } return c.join(" > "); };
  const say = (rule, e, text, more) => { const k = `${rule}|${who(e)}|${String(text).slice(0, 24)}`; if (seen.has(k)) return; seen.add(k); out.push({ rule, who: who(e), text: String(text).trim().replace(/\s+/g, " ").slice(0, 70), more }); };
  const styles = new Map(), st = (e) => { let s = styles.get(e); if (!s) styles.set(e, s = getComputedStyle(e)); return s; };
  const shown = (e) => { if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false; for (let x = e; x; x = x.parentElement) { const s = st(x), b = x.getBoundingClientRect(); if ((b.width <= 2 || b.height <= 2) && s.overflow !== "visible") return false; if (s.clip && s.clip !== "auto") return false; if (s.position === "fixed" && (b.right <= 0 || b.bottom <= 0)) return false; } return true; };
  const clear = (c) => c === "transparent" || /, 0\)$/.test(c), ground = (e) => { for (let x = e; x; x = x.parentElement) if (!clear(st(x).backgroundColor)) return st(x).backgroundColor; return "white"; };
  // which sides of an element are drawn: by a line, or by a ground of its own
  const boxes = new Map(), box = (e) => { let b = boxes.get(e); if (b !== undefined) return b; const s = st(e), g = !clear(s.backgroundColor) && e.parentElement && s.backgroundColor !== ground(e.parentElement);
    const side = (n) => (g || (px(s[`border${n}Width`]) > 0 && s[`border${n}Style`] !== "none" && !clear(s[`border${n}Color`]))) ? px(s[`border${n}Width`]) || 0 : null;
    b = { l: side("Left"), r: side("Right"), t: side("Top"), b: side("Bottom") }; if (Object.values(b).every((v) => v === null)) b = null; boxes.set(e, b); return b; };
  const top = document.querySelector("dialog[open]") ?? document.body, cv = document.createElement("canvas").getContext("2d"), words = [];
  // loose words in a closed fold: what holds them is on the screen, they are not
  const folded = (n) => { const d = n.parentElement.closest("details:not([open])"); return Boolean(d) && !d.querySelector(":scope > summary")?.contains(n); };
  const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.data.trim(), e = n.parentElement; if (!text || !e || /^(SCRIPT|STYLE|TEMPLATE|OPTION|TITLE)$/.test(e.tagName) || e.closest("svg, [aria-hidden=true]") || !shown(e) || folded(n)) continue;
    const range = document.createRange(); range.selectNodeContents(n); const rects = [...range.getClientRects()].filter((r) => r.width > 1); if (!rects.length) continue;
    const s = st(e), size = px(s.fontSize); cv.font = `${s.fontWeight} ${size}px ${s.fontFamily}`; const m = cv.measureText(text), a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent;
    // each line's ink: from the top of its capitals to the foot of its descenders, never the font's own box
    const lines = []; for (const r of rects) { const base = r.top + (r.height - a - d) / 2 + a, L = { l: r.left, r: r.right, t: base - size * 0.73, b: base + m.actualBoundingBoxDescent, base }, p = lines.at(-1); if (p && Math.abs(p.base - base) < 3) { p.l = Math.min(p.l, L.l); p.r = Math.max(p.r, L.r); } else lines.push(L); }
    // where spaces are kept, the one a line breaks at hangs past its end and is not drawn
    if (/^(pre-wrap|break-spaces)$/.test(s.whiteSpace)) { const gap = cv.measureText(" ").width; for (const L of lines.slice(0, -1)) L.r -= gap; }
    // what a scrolling part has out of sight is not drawn
    for (let x = e; x && x !== document.body; x = x.parentElement) if (/auto|scroll/.test(st(x).overflowY + st(x).overflowX)) { const b = x.getBoundingClientRect(); for (let i = lines.length - 1; i >= 0; i--) if (lines[i].base > b.bottom || lines[i].t < b.top || lines[i].l > b.right || lines[i].r < b.left) lines.splice(i, 1); }
    // nor is a line wholly under the foot of a part that hides what doesn't fit: the second row of buttons behind More
    for (let x = e; x && x !== document.body; x = x.parentElement) if (/hidden|clip/.test(st(x).overflowY)) { const b = x.getBoundingClientRect(); for (let i = lines.length - 1; i >= 0; i--) if (lines[i].t > b.bottom) lines.splice(i, 1); }
    if (lines.length) words.push({ e, text, lines, size });
  }
  // the map: a name and its count inside their box
  for (const g of top.querySelectorAll("svg .om-node")) { const b = g.querySelector(".om-node-b")?.getBoundingClientRect(); if (!b || !shown(g)) continue; for (const t of g.querySelectorAll(".om-node-t, .om-node-n")) { const r = t.getBoundingClientRect(), k = (r.height * 0.2), v = b.height / 48; if (b.right - r.right < 7 * v) say("side", t, t.textContent, `${r1(b.right - r.right)}px from the right of its box on the map`); if (r.top + k - b.top < 5 * v || b.bottom - r.bottom + k < 5 * v) say("top", t, t.textContent, `${r1(r.top + k - b.top)}px over and ${r1(b.bottom - r.bottom + k)}px under in its box on the map`); } }
  for (const { e, text, lines, size } of words) {
    const all = { l: Math.min(...lines.map((x) => x.l)), r: Math.max(...lines.map((x) => x.r)), t: lines[0].t, b: lines.at(-1).b };
    if (lines.length > 1 && text.length <= 16 && /^[$-]?\d[\d,.]*%?( [a-z]+)?$/i.test(text)) say("wrap", e, text, `${lines.length} lines`);
    let nearest = { l: 1, r: 1, t: 1, b: 1 };
    for (let x = e, k = 0; x && x !== document.documentElement && k < 14; x = x.parentElement, k++) {
      const s = st(x), b = x.getBoundingClientRect(), inline = s.display === "inline";
      if (!inline && s.overflowY !== "visible" && (s.overflowY === "hidden" || s.overflowY === "clip") && all.t < b.bottom && all.b > b.bottom + 0.6) { say("cut", e, text, `${r1(all.b - b.bottom)}px under the edge of ${who(x)}`); }
      if (!inline && /hidden|clip/.test(s.overflowX) && x.scrollWidth > x.clientWidth + 1 && all.r > b.right + 1 && all.l < b.right && s.textOverflow !== "ellipsis") say("cut", e, text, `runs out at the side of ${who(x)}`);
      if (/auto|scroll/.test(s.overflowY + s.overflowX)) { if (all.b > b.bottom || all.r > b.right || all.t < b.top) break; /* where it goes on past its edge, that edge is only how far it was scrolled */ if (x.scrollTop > 1) nearest.t = 0; if (x.scrollHeight - x.clientHeight - x.scrollTop > 1) nearest.b = 0; }
      const d = box(x); if (d) {
        const small = b.height <= 26, w = small ? 4 : 8, v = small ? 2 : 4, center = s.textAlign === "center" && b.width < 44;
        if (nearest.l && d.l !== null) { nearest.l = 0; const g = all.l - b.left - d.l; if (g < w - 0.5 && g > -40 && !center) say("side", e, text, `${r1(g)}px from the left of ${who(x)}`); }
        if (nearest.r && d.r !== null) { nearest.r = 0; const g = b.right - d.r - all.r; if (g < w - 0.5 && g > -40 && !center) say("side", e, text, `${r1(g)}px from the right of ${who(x)}`); }
        if (nearest.t && d.t !== null) { nearest.t = 0; const g = all.t - b.top - d.t; if (g < v - 0.5 && g > -20) say("top", e, text, `${r1(g)}px from the top of ${who(x)}`); }
        if (nearest.b && d.b !== null) { nearest.b = 0; const g = b.bottom - d.b - lines.at(-1).base; if (g < v - 0.5 && g > -20) say("top", e, text, `${r1(g)}px from the foot of ${who(x)}`); }
      }
      if (s.position === "fixed") break;
    }
  }
  const flat = words.flatMap((w) => w.lines.map((L) => ({ ...L, w }))).sort((a, b) => a.t - b.t);
  const layer = (e) => { for (let x = e; x; x = x.parentElement) if (/fixed|sticky|absolute/.test(st(x).position)) return x; return null; };
  for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length && flat[j].t < flat[i].b; j++) { const a = flat[i], b = flat[j]; if (a.w === b.w) { continue; }
    const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (x > 2 && y > 2 && layer(a.w.e) === layer(b.w.e)) say("over", a.w.e, `${a.w.text.slice(0, 30)} / ${b.w.text.slice(0, 30)}`, `${r1(x)} by ${r1(y)}px, with ${who(b.w.e)}`); }
  const press = (e) => { if (!/^(BUTTON|A|SUMMARY|INPUT|SELECT|LABEL)$/.test(e.tagName) || /checkbox|radio|hidden|file/.test(e.type ?? "")) return false; const b = box(e); return Boolean(b && b.l !== null && b.r !== null && shown(e)); };
  const groups = new Map(); for (const e of top.querySelectorAll("button, a, summary, input, select, label")) if (press(e)) { let p = e.parentElement; while (p && p !== top && [...p.children].filter((c) => c.getBoundingClientRect().width).length === 1) p = p.parentElement; if (!groups.has(p)) groups.set(p, []); groups.get(p).push(e); }
  for (const [p, list] of groups) { if (list.length < 2 || p.closest("table, .om-side, nav")) continue; const rows = [];
    for (const e of list) { const b = e.getBoundingClientRect(), r = rows.find((r) => Math.min(r[0].b.bottom, b.bottom) - Math.max(r[0].b.top, b.top) > 8); (r ?? (rows.push([]), rows.at(-1))).push({ e, b }); }
    const across = [], down = [];
    for (const r of rows) { r.sort((x, y) => x.b.left - y.b.left); const mid = (x) => (x.b.top + x.b.bottom) / 2; for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], g = b.b.left - a.b.right; if (Math.abs(a.b.height - b.b.height) > 1 || Math.abs(mid(a) - mid(b)) > 1) say("row", b.e, b.e.innerText || b.e.placeholder || b.e.name, `${r1(a.b.height)} and ${r1(b.b.height)}px high, ${r1(Math.abs(mid(a) - mid(b)))}px off level`); if (g < 40 && g > -1) across.push(g); } }
    for (let i = 1; i < rows.length; i++) { const g = Math.min(...rows[i].map((x) => x.b.top)) - Math.max(...rows[i - 1].map((x) => x.b.bottom)); if (g < 40) down.push(g); }
    const all = [...across, ...down]; if (all.length > 1 && Math.max(...all) - Math.min(...all) > 3) say("gaps", list[0], list.map((e) => (e.innerText || "").trim()).join(", "), `across ${across.map(r1).join(" ")}, down ${down.map(r1).join(" ")}`); }
  // More stands right after the last button of its row (lib/acts_row.js), wherever the letters it was measured in came from
  for (const m of top.querySelectorAll("label.act-more")) { if (!shown(m)) continue; const b = m.getBoundingClientRect(), row = [...m.parentElement.querySelectorAll("a, button, summary")].filter((e) => shown(e)).map((e) => e.getBoundingClientRect()).filter((r) => Math.abs(r.top - b.top) < 6), g = b.left - Math.max(...row.map((r) => r.right)); if (row.length && (g < 4 || g > 14)) say("row", m, "More", `${r1(g)}px after the last button`); }
  // panels: what lines up inside them, and the room at their foot
  for (const c of top.querySelectorAll("section, article, form, div, details, li, aside, dialog")) { const b = c.getBoundingClientRect(); if (b.width < 240 || b.height < 60 || !shown(c)) continue; const d = box(c); if (!d || !d.l || !d.b || !d.t) continue;
    const mine = words.filter((w) => c.contains(w.e)); if (!mine.length) continue; const own = [...c.querySelectorAll("button, a, input, select, textarea, svg, img, canvas, iframe")].filter((e) => shown(e) && e.getBoundingClientRect().height).map((e) => e.getBoundingClientRect());
    const t = Math.min(...mine.map((w) => w.lines[0].t), ...own.map((r) => r.top)), f = Math.max(...mine.map((w) => w.lines.at(-1).base), ...own.map((r) => r.bottom)), over = t - b.top, under = b.bottom - f;
    const alone = !c.parentElement || Math.abs(c.parentElement.getBoundingClientRect().height - b.height) > 2 || !/flex|grid/.test(st(c.parentElement).display);
    if (under - over > 16 && alone && px(st(c).minHeight) < b.height - 4 && c.tagName !== "ASIDE") say("foot", c, mine[0].text, `${r1(over)}px over, ${r1(under)}px under`);
    const lefts = new Map(); for (const w of mine) { let near = w.e; while (near !== c && !(box(near)?.l != null)) near = near.parentElement; if (near !== c || w.e.closest("table, pre, button, a.ws-btn")) continue; const p = w.lines[0].l; if (p - b.left > 60) continue; if (st(w.e).display === "inline" && mine.some((o) => o !== w && Math.abs(o.lines[0].base - w.lines[0].base) < 3 && o.lines[0].l < p)) continue; const k = r1(p - b.left); if (!lefts.has(k)) lefts.set(k, w); }
    const ks = [...lefts.keys()].sort((x, y) => x - y); for (let i = 1; i < ks.length; i++) { const g = ks[i] - ks[i - 1]; if (g >= 2 && g <= 6.5) say("nearly", lefts.get(ks[i]).e, `${lefts.get(ks[i - 1]).text.slice(0, 28)} / ${lefts.get(ks[i]).text.slice(0, 28)}`, `${ks[i - 1]} and ${ks[i]}px in from ${who(c)}`); } }
  for (const c of top.querySelectorAll("main, section, article, form, div, dialog, aside")) { const s = st(c); if (!shown(c) || (/flex/.test(s.display) && !/column/.test(s.flexDirection)) || (s.display === "grid" && s.gridTemplateColumns.split(" ").length > 1)) continue;
    const kids = [...c.children].filter((k) => !/fixed|absolute/.test(st(k).position) && k.getBoundingClientRect().height > 1 && shown(k)).map((k) => ({ k, b: k.getBoundingClientRect() }));
    for (let i = 1; i < kids.length; i++) { const g = kids[i].b.top - kids[i - 1].b.bottom; if (g > 48) say("hole", kids[i].k, kids[i].k.innerText ?? "", `${r1(g)}px under ${who(kids[i - 1].k)}`); } }
  return out;
});
