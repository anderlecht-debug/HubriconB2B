// Paper and files for a piece of the owner's own software (docs/build/BUILDER.md, section 10), made by the page around its closed frame. The frame says
// what is drawn (assets/built-paper.js); here it is built again from nothing but words, sizes and a short list of tags, so nothing the piece says can
// be markup, an address or code out here. The browser's own Print and hub.print both print this and nothing of Hubricon's. A frame can't press for a
// person: whether somebody pressed is asked of the browser, on this side. Before it is printed the paper is held against the screen it came from
// (assets/made-check.js), what came apart is set again, and what can't be is said at the top of the paper and before the print window.
import { faceNow } from "/assets/app-face.js";
import { checker, clashOf, counted, hollow, inWords, seenIn } from "/assets/made-check.js";

const TAGS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "dl", "dt", "dd", "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td", "b", "strong", "em", "i", "small", "span", "div", "br", "hr", "pre", "sup", "sub"]);
const NUMBERS = /^[-+\d.,\s%eE]{1,60000}$/, SHAPES = { path: ["d"], rect: ["x", "y", "width", "height", "rx", "ry"], line: ["x1", "x2", "y1", "y2"], circle: ["cx", "cy", "r"], ellipse: ["cx", "cy", "rx", "ry"], polyline: ["points"], polygon: ["points"] }, PLACES = { d: /^[-+\d.,\sMmLlHhVvCcSsQqTtAaZzeE]{1,60000}$/, transform: /^matrix\([-+\d.,\seE]+\)$/ };
const ALIGN = /^(normal|start|end|center|stretch|baseline|flex-start|flex-end|space-between|space-around|space-evenly|left|right)$/, PICTURE = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
const MOST = 70000, BIG = 400, DEEP = 120, TALL = 3000, WIDE = 8, WINDOW = 5000, AGAIN = 600;
const PAPER = { page: "7.3in", wide: "9.8in", least: 0.5 }, LATE = "This was still catching up with a change when it was printed, so it may be out of date. Close this and print it again.";
const MARKS = /^(none|disc|circle|square|decimal|decimal-leading-zero|(lower|upper)-(alpha|latin|roman))$/;
const num = (v, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : 0), list = (v, most = 60) => (Array.isArray(v) ? v.slice(0, most) : []);

function look(el, s) {
  if (!s || typeof s !== "object") return;
  const set = (k, v) => el.style.setProperty(k, v);
  if (s.show === "flex" || s.show === "grid") {
    set("display", s.show); set("gap", `${num(s.gap?.[0], 0, 40)}px ${num(s.gap?.[1], 0, 40)}px`);
    if (ALIGN.test(s.items)) set("align-items", s.items); if (ALIGN.test(s.spread)) set("justify-content", s.spread);
    if (s.show === "flex") { if (s.back === true) set("flex-direction", s.down === true ? "column-reverse" : "row-reverse"); else if (s.down === true) set("flex-direction", "column"); if (s.wrap === true) set("flex-wrap", "wrap"); }
    const cols = list(s.cols, 400).map((x) => num(x, 0, 10000)); if (cols.length) set("grid-template-columns", cols.map((x) => `minmax(min-content, ${Math.max(x, 1)}fr)`).join(" "));
  } else if (s.show === "inline-block") set("display", "inline-block");
  if (Number.isInteger(s.order)) set("order", String(num(s.order, -1000, 1000)));
  if (s.struck === true) set("text-decoration", "line-through"); if (typeof s.mark === "string" && MARKS.test(s.mark)) set("list-style-type", s.mark);
  if (s.grow) set("flex", `${num(s.grow, 0, 100)} 1 0`);
  if (Number.isInteger(s.span)) set("grid-column", `span ${num(s.span, 1, 400)}`); else if (list(s.line).length === 2 && s.line.every(Number.isInteger)) set("grid-column", `${num(s.line[0], -400, 400)} / ${num(s.line[1], -400, 400)}`);
  if (s.size) { const z = num(s.size, 11, BIG); set("font-size", `${z}px`); if (z > 18) set("line-height", "1.2"); }
  if (s.mono === true) set("font-family", "monospace");
  set("font-weight", s.heavy === true ? "600" : "400"); if (s.slant === true) set("font-style", "italic");
  if (s.side === "right" || s.side === "center") set("text-align", s.side); if (s.lines === true) set("white-space", "pre-wrap"); if (s.caps === "uppercase" || s.caps === "capitalize") set("text-transform", s.caps);
  // a row on paper is read with a finger on it, not pressed: 5px over and under its words is enough, and a long list takes half the sheets
  const most = /^t[hd]$/i.test(el.localName) ? 5 : 40; if (Array.isArray(s.pad)) set("padding", s.pad.slice(0, 4).map((x, i) => `${num(x, 0, i % 2 ? 40 : most)}px`).join(" ")); if (Array.isArray(s.out)) set("margin", `${num(s.out[0], 0, 60)}px 0 ${num(s.out[1], 0, 60)}px`);
  if (Array.isArray(s.rule)) ["top", "right", "bottom", "left"].forEach((e, i) => { const w = num(s.rule[i], 0, 4); if (w) set(`border-${e}`, `${w}px solid ${w > 1 ? "#000" : "#999"}`); });
}
/**
 * Words on paper. A number, a day or an amount of money is never broken in two, and neither is what goes with it: its sign, its unit, its time. A word too
 * long for a column may break, sixteen letters from the last place it did. -> [nodes], and whether all of it is one such number
 */
const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?", CLOCK = "(?:,? (?:at )?\\d{1,2}(?::\\d\\d)?(?: ?[ap]\\.?m\\b\\.?)?(?!\\S))?", UNITS = "%|[ap]\\.?m\\.?|kg|g|lbs?|oz|tons?|t|ea|pcs?|in|ft|yd|mi|km|mm|cm|m|hrs?|h|mins?|gal|l|ml|USD|CAD|EUR";
const TOKEN = new RegExp(`(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\\.?,? )?(?:${MONTH} \\d{1,2}(?!\\d)(?:,? \\d{4})?|\\d{1,2} ${MONTH}(?: \\d{4})?)${CLOCK}[.,;:)]*|(?:[-\u2212\u2013+(] (?:[$\u20ac\u00a3\u00a5] )?|[$\u20ac\u00a3\u00a5] )(?=[$\u20ac\u00a3\u00a5(]?\\d)\\S+|\\S+(?: (?:${UNITS})(?![\\p{L}\\d]))?`, "gu"), LONG = 24, PART = 16;
export function words(text) {
  if (!/\d/.test(text) && !/\S{25}/.test(text)) return { nodes: [document.createTextNode(text)], whole: false };
  const nodes = []; let run = "", at = 0, numbers = 0; const flush = () => { if (run) nodes.push(document.createTextNode(run)); run = ""; };
  const kept = text.replace(/[\u00a0\u2007\u202f]/g, " ");   // told by its look; written as it was
  for (const m of kept.matchAll(TOKEN)) {
    run += text.slice(at, m.index); at = m.index + m[0].length; const t = text.slice(m.index, at);
    if (/\d/.test(t) && (t.length <= LONG || (t.length <= 40 && !/\p{L}{4}/u.test(t.replace(/^\p{L}+/u, ""))))) { flush(); const e = document.createElement("span"); e.className = "mdp-n"; e.dataset.run = ""; e.textContent = t; nodes.push(e); numbers += 1; }
    else if (/\S{25}/.test(t)) { flush(); for (let i = 0; i < t.length; i += PART) { if (i) nodes.push(document.createElement("wbr")); nodes.push(document.createTextNode(t.slice(i, i + PART))); } }
    else run += t;
  }
  run += text.slice(at); const whole = numbers === 1 && nodes.length === 1 && !run.trim(); flush(); return { nodes, whole };
}
/** The frame's words for a page, as elements of ours. Anything not on the lists above is left out, whatever it says it is. on: which element or words each became. */
export function built(tree, on = { words: new Map(), nodes: new Map() }) {
  let n = 0; const NS = "http://www.w3.org/2000/svg", seen = seenIn(tree), mark = (id, x) => { if (Number.isInteger(id)) on.words.set(id, x); };
  // a drawing: its shapes where the browser had put them, and its words where they stood, as long as they were
  const drawing = (x) => {
    const [w, h] = [num(x.box?.[0], 1, 20000), num(x.box?.[1], 1, 20000)], el = document.createElementNS(NS, "svg"), home = Array.isArray(x.r) ? x.r : [0, 0]; el.setAttribute("viewBox", `0 0 ${w} ${h}`); el.setAttribute("width", w); el.setAttribute("height", h);
    list(x.k, MOST).forEach((y, i) => {
      n += 1; if (!y || typeof y !== "object" || n > MOST) return;
      if (y.t === "word") {
        const id = list(x.i, MOST)[i], e = seen.get(id); if (!e?.p) return; const t = document.createElementNS(NS, "text"), at = [e.p.x - num(home[0], -1e6, 1e6), e.p.y - num(home[1], -1e6, 1e6)], turned = Math.abs(e.a) > 2, z = num(e.z, 1, 200); t.textContent = String(list(y.k)[0] ?? "").slice(0, 4000); t.style.fontSize = `${z}px`; t.style.fill = "#000"; t.style.fontWeight = e.b ? "600" : "400";
        if (turned) { const mid = [at[0] + e.p.w / 2, at[1] + e.p.h / 2]; t.setAttribute("x", mid[0]); t.setAttribute("y", mid[1] + z * 0.35); t.style.textAnchor = "middle"; t.setAttribute("transform", `rotate(${e.a} ${mid[0]} ${mid[1]})`); } else { t.setAttribute("x", at[0]); t.setAttribute("y", at[1] + e.p.h / 2 + z * 0.35); if (e.p.w > 1) { t.setAttribute("textLength", e.p.w); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); } }
        mark(id, t); el.append(t); return;
      }
      if (!Object.hasOwn(SHAPES, y.t)) return; const s = document.createElementNS(NS, y.t), a = y.a && typeof y.a === "object" ? y.a : {};
      for (const k of [...SHAPES[y.t], "transform"]) if (typeof a[k] === "string" && (PLACES[k] ?? NUMBERS).test(a[k])) s.setAttribute(k, a[k]);
      s.style.fill = y.fill === true ? "#bbb" : "none"; if (y.stroke) { s.style.stroke = "#444"; s.style.strokeWidth = String(num(y.stroke, 0, 20)); } el.append(s);
    });
    // words are read over whatever is drawn, so they come last
    el.append(...el.querySelectorAll("text"));
    return el;
  };
  const make = (x, deep) => {
    n += 1; if (!x || typeof x !== "object" || deep > DEEP || n > MOST) return null;
    const div = (c, ...kids) => { const e = document.createElement("div"); e.className = c; e.append(...kids); return e; };
    const kept = (e) => { if (e) { on.nodes.set(x, e); if (["sign", "tick", "box", "img"].includes(x.t)) mark(list(x.i)[0], e); } return e; };
    if (x.t === "svg") return kept(drawing(x));
    if (x.t === "sign") return kept(div("mdp-sign", String(list(x.k)[0] ?? "").slice(0, 200)));
    if (x.t === "tick") { const e = document.createElement("span"); e.className = "mdp-tick"; e.textContent = x.on === true ? "x" : ""; return kept(e); }
    if (x.t === "box") { const e = div("mdp-box", String(list(x.k)[0] ?? "")), [w, h] = [num(x.room?.[0], 0, 2000), num(x.room?.[1], 0, TALL)]; if (x.tall === true) e.classList.add("is-tall"); if (h > 500) Object.assign(e.style, { breakInside: "auto", display: "block" }); if (h) e.style.minHeight = `${h}px`; if (w && x.cell !== true) e.style.width = `${w}px`; return kept(e); }
    if (x.t === "img") { if (typeof x.src !== "string" || x.src.length > 4_000_000 || !PICTURE.test(x.src)) return null; const e = document.createElement("img"); e.src = x.src; e.alt = String(x.says ?? "").slice(0, 300); if (x.w) e.style.width = `${num(x.w, 1, 700)}px`; return kept(e); }
    if (!TAGS.has(x.t)) return null;
    const el = kept(document.createElement(x.t)), ids = list(x.i, MOST); look(el, x.s);
    if (Number.isInteger(x.value) && x.t === "li") el.value = x.value;
    if (Number.isInteger(x.across)) el.colSpan = num(x.across, 1, 60); if (Number.isInteger(x.down)) el.rowSpan = num(x.down, 1, 500); if (Number.isInteger(x.start)) el.start = x.start;
    if (x.keep === true) el.classList.add("mdp-keep");
    // room to write in: as high as on the screen, and a line or a box that is only so long, so long
    if (x.high) el.style[x.t === "tr" ? "height" : "minHeight"] = `${num(x.high, 1, TALL)}px`; if (x.wide) el.style.width = `${num(x.wide, 1, 2000)}px`;
    if (Array.isArray(x.ruled)) for (let i = num(x.ruled[1], 0, 200); i >= 1; i -= 1) { const line = div("mdp-line"); line.style.height = `${num(x.ruled[0], 12, 200)}px`; el.append(line); }
    if (x.long) el.style.width = `${num(x.long, 20, 700)}px`;
    if (Array.isArray(x.bar)) { el.classList.add("mdp-bar"); el.style.width = `${num(x.bar[0], 0, 100)}%`; el.style.height = `${num(x.bar[1], 1, 40)}px`; }
    const kids = list(x.k, MOST);
    kids.forEach((y, i) => { if (typeof y !== "string") { const e = make(y, deep + 1); if (e) el.append(e); return; } const w = words(y); if (w.whole && kids.length === 1) { el.classList.add("mdp-n"); el.append(y); mark(ids[i], [el.firstChild, el.firstChild]); } else { if (typeof kids[i - 1] === "string") el.append(document.createComment("")); el.append(...w.nodes); if (w.nodes.length) mark(ids[i], [w.nodes[0], w.nodes.at(-1)]); } });
    // columns that were given their shares of the width have them here too, so tables that line up on the screen do on paper
    if (x.t === "table" && Array.isArray(x.shares)) { const r = el.querySelector("tr"); if (r && r.cells.length === x.shares.length) [...r.cells].forEach((c, i) => { c.style.width = `${num(x.shares[i], 0, 100)}%`; }); }
    // an amount in parts, its sign in one element and its figure in another, is one amount
    if (kids.length > 1 && kids.length < 5) { const t = el.textContent.trim(); if (t.length <= LONG && /\d/.test(t) && !/\s/.test(t)) el.classList.add("mdp-n"); }
    return el;
  };
  const out = document.createElement("div"); out.className = "mdp"; out.setAttribute("aria-hidden", "true");
  for (const p of list(tree?.pages, 2000)) { const e = make(p, 0); if (!(e instanceof Element)) continue; const page = document.createElement("section"); page.className = "mdp-page"; if ([...page.appendChild(e).querySelectorAll("tr:first-child"), ...(e.matches?.("tr") ? [e] : [])].some((r) => r.cells.length > WIDE)) page.classList.add("is-wide"); out.append(page); }
  return n > MOST ? null : out;
}
/** A table too wide for any paper, in parts: its first column on each, and as many of the others as fit. One with boxes over several stays whole. */
function inParts(table, room) {
  const rows = [...table.rows], many = rows[0]?.cells.length ?? 0; if (many < 4 || rows.some((r) => r.cells.length !== many || [...r.cells].some((c) => c.colSpan > 1 || c.rowSpan > 1))) return false;
  const wide = [...rows[0].cells].map((c) => c.offsetWidth), parts = []; let part = [], sum = wide[0];
  for (let i = 1; i < many; i += 1) { if (part.length && sum + wide[i] > room) { parts.push(part); part = []; sum = wide[0]; } part.push(i); sum += wide[i]; } parts.push(part);
  if (parts.length < 2) return false;
  // the boxes themselves go into the parts, and only the names of the rows are said again beside each
  const at = rows.map((r) => [...r.cells]), ours = (e) => { e.dataset.ours = ""; e.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id")); return e; }, name = (k) => { const c = ours(document.createElement("caption")); c.textContent = `Part ${k + 1} of ${parts.length}`; return c; };
  let last = table; const homes = new Map(rows.map((r) => [r, r.parentElement]));
  for (const [k, cols] of parts.entries()) if (k) {
    const t = table.cloneNode(false), into = new Map(); t.classList.add("mdp-next"); t.append(name(k));
    rows.forEach((r, i) => { const home = homes.get(r); if (home !== table && !into.has(home)) into.set(home, t.appendChild(home.cloneNode(false))); const row = r.cloneNode(false); row.append(ours(at[i][0].cloneNode(true)), ...cols.map((c) => at[i][c])); (into.get(home) ?? t).append(row); }); last.after(t); last = t;
  }
  const own = table.querySelector(":scope > caption"); if (own) { const e = ours(document.createElement("div")); e.textContent = `Part 1 of ${parts.length}`; own.append(e); } else table.prepend(name(0));
  return true;
}
/**
 * What a sheet belongs to, in the words at its own top: its heading, and what stands right under or over it before the first list, table or figure. A sheet
 * that runs over several pages says it on each (rules, below), so nobody has to write that, and a loose page finds its way back.
 */
const BLOCK = /^(table|ul|ol|dl|svg|img)$/, TOPS = { all: 120, one: 80, many: 3 };
function topOf(page, name) {
  const got = [], home = (e) => { while (e !== page && /^(inline|contents)/.test(getComputedStyle(e).display)) e = e.parentElement; return e; };
  const walk = (el) => { for (const x of el.childNodes) { if (x.nodeType === 3) { const t = x.data.replace(/\s+/g, " "); if (!t.trim()) continue; const at = home(el), last = got.at(-1); if (last?.at === at) last.t += t; else got.push({ at, t }); if (got.length > 12) return false; } else if (x instanceof Element) { if (BLOCK.test(x.localName) || x.classList.contains("mdp-box")) return false; if (!x.classList.contains("mdp-late") && walk(x) === false) return false; } } return true; };
  walk(page); const all = got.map((x) => ({ ...x, t: x.t.replace(/\s+/g, " ").trim(), head: Boolean(x.at.closest("h1, h2, h3")) })).filter((x) => x.t), first = all.findIndex((x) => x.head), out = [];
  for (const x of all.slice(first > 0 && all.slice(0, first + 1).reduce((n, y) => n + y.t.length, 0) > TOPS.all ? first : 0)) { if (out.length === TOPS.many || (!x.head && x.t.length > TOPS.one) || out.join("").length + x.t.length > TOPS.all) break; out.push(x.t); }
  return out.length ? out.join(" \u00b7 ") : all[Math.max(first, 0)]?.t.slice(0, TOPS.all) ?? name;
}
/** The rules that say it at the top of each page. The words go in as letters by their numbers, so nothing a piece wrote can be a rule. A browser without boxes in the edge of a page prints as before. */
let ruled = null;
const unruled = () => { if (ruled) document.adoptedStyleSheets = [...document.adoptedStyleSheets].filter((x) => x !== ruled); ruled = null; };
function rules(out) {
  unruled(); const all = [...out.children].filter((p) => p.classList.contains("mdp-page")), long = all.filter((p) => p.dataset.top); if (!long.length) return;
  // one list over several sheets says which sheet each is; several papers printed together may go to several people, and are not counted as one
  const nth = all.length === 1 ? `@bottom-right { content: "Page " counter(page) " of " counter(pages); font: 400 9pt ${getComputedStyle(out).fontFamily}; } ` : "";
  const ink = getComputedStyle(out), sheet = new CSSStyleSheet(), text = (t) => `"${[...t].map((c) => `\\${c.codePointAt(0).toString(16)} `).join("")}"`;
  try { for (const [i, p] of long.entries()) { sheet.insertRule(`@page mdp-top-${i} { size: letter${p.classList.contains("is-wide") ? " landscape" : ""}; margin: 0.6in; @top-left { content: ${text(p.dataset.top)}; font: 400 9pt ${ink.fontFamily}; text-align: left; } ${nth}}`, sheet.cssRules.length); p.style.page = `mdp-top-${i}`; } } catch { for (const p of long) p.style.page = ""; return; }
  ruled = sheet; document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}
/** Each page as it will lie on paper: upright, on its side where it is too wide for that, and smaller where it is too wide for that. Nothing runs off it. */
function fit(out) {
  const over = (p) => p.scrollWidth - p.clientWidth > 1, lay = (p, w, z = 1) => { p.style.width = `calc(${w} / ${z})`; p.dataset.z = String(z); };
  for (const p of out.children) {
    if (!p.classList.contains("is-wide")) { lay(p, PAPER.page); if (!over(p)) continue; p.classList.add("is-wide"); }
    lay(p, PAPER.wide); const room = p.clientWidth; let z = 1;
    if (over(p)) z = room / p.scrollWidth;
    if (z < PAPER.least) { for (const t of p.querySelectorAll("table:not(.mdp-stage)")) if (!t.querySelector("table") && !t.closest(".mdp-stage") && t.offsetWidth > room) inParts(t, room / 0.75); z = Math.min(1, room / p.scrollWidth); }
    // smaller type breaks its lines elsewhere, so it is looked at once more
    for (let i = 0; z < 1 && i < 4; i += 1) { lay(p, PAPER.wide, z); if (!over(p)) break; z = Math.max(0.2, z * (p.clientWidth / p.scrollWidth)); }
  }
}
const SHEET = { page: 940, wide: 700 };   // px: how much of a sheet, upright and on its side, one page takes
const ROOM = 1400;   // px: the widest a part stands on its side at two thirds of its size
/** tree -> { tree, out: the paper, say: what isn't on it as it is on the screen, in words }. Laid out, held against the screen, and set again where it came apart. */
let made = null;
function prepare(tree, name) {
  if (made && made.tree === tree) return made;
  // what came apart is set again as it stood. Should that lose a line, say one twice or leave pages empty, it is laid out plainly, and what isn't as on the screen is said
  // and so it is where words come out over each other or past the edge. If even then they do, that is said before anything else: such paper can't be read
  let got = laid(tree, name, true); if (!got) return null; const bad = (x) => x.clash.over.length + x.clash.off.length;
  if (got.wrong || bad(got)) { const flat = laid(tree, name, false); if (flat && (!bad(got) || bad(flat) < bad(got))) got = flat; }
  return (made = { tree, out: got.out, say: [...inWords([], { clash: got.clash }), ...got.say].slice(0, 8), clash: got.clash });
}
/** One way of laying it out: with what came apart set again (mend), or plainly. wrong: a line lost or doubled, or empty pages. */
function laid(tree, name, mend) {
  const on = { words: new Map(), nodes: new Map() }, out = built(tree, on); if (!out) return null;
  // on the screen its name stands over the frame, so a whole piece takes it along; what a piece made to be a page says its own
  if (tree.whole === true) {
    const page = on.nodes.get(tree.pages.at(-1))?.closest(".mdp-page") ?? out.firstElementChild, flat = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
    // the piece's own heading may be its name already, and then once is enough
    const first = page && [page.querySelector("h1, h2, h3"), [...page.querySelectorAll("*")].find((e) => !e.children.length && flat(e.textContent))];
    if (page && !first.some((e) => e && flat(e.textContent) === flat(name))) { const h = document.createElement("h1"); h.dataset.ours = ""; h.textContent = name; page.prepend(h); }
  }
  out.classList.add("is-laid"); document.body.append(out); let say = [], wrong = false, clash = { over: [], off: [] };
  try {
    fit(out);
    if (Array.isArray(tree.seen)) {
      const seen = seenIn(tree), all = list(tree.pages, 2000).filter((p) => on.nodes.has(p)), mine = new Map(), pageOf = new Map();
      const walk = (x, p, deep) => { if (!x || typeof x !== "object" || deep > DEEP) return; for (const i of [...list(x.i, MOST), ...list(x.more, MOST)]) if (Number.isInteger(i)) pageOf.set(i, p); for (const y of list(x.k, MOST)) walk(y, p, deep + 1); }; for (const p of all) walk(p, p, 0);
      for (const id of list(tree.cells, MOST)) if (Number.isInteger(id) && !seen.has(id)) seen.set(id, { i: id, p: null, t: true, l: [], w: null, k: null, a: 0, z: 1 });
      for (const [id, e] of seen) { const p = pageOf.get(id) ?? all[0]; (mine.get(p) ?? mine.set(p, new Map()).get(p)).set(id, e); }
      const checks = all.map((p) => checker(p, mine.get(p) ?? new Map(), on)); let found = null;
      for (let i = 0; i < 5; i += 1) { found = checks.map((c) => ({ check: c, ...c.look() })); if (!mend || i === 4 || !found.some((f) => f.bad.length || f.gone.length) || !found.map((f) => f.check.mend(f, ROOM)).some(Boolean)) break; fit(out); }
      const high = (e) => { const p = e.closest(".mdp-page"); return (p.classList.contains("is-wide") ? SHEET.wide : SHEET.page) / Number(p.dataset.z || 1); }, times = counted(out, tree, seen, new Set(found.flatMap((f) => f.gone)), high), empty = [...out.children].some((p) => hollow(p, high(p)));
      wrong = times.twice.length > 0 || times.missing.length > 0 || empty; say = inWords(found, { ...times, empty });
    }
    clash = clashOf(out);
    for (const p of out.children) if (p.scrollHeight > (p.classList.contains("is-wide") ? SHEET.wide : SHEET.page) / Number(p.dataset.z || 1) || p.querySelector(".mdp-next")) p.dataset.top = topOf(p, name);
    for (const p of out.children) { const z = Number(p.dataset.z); p.style.width = ""; delete p.dataset.z; if (z < 1) p.style.zoom = String(Math.floor(z * 1000) / 1000); if (z < 0.35) say.push(`${tree.whole === true || !p.querySelector("h1, h2") ? "This" : `"${p.querySelector("h1, h2").textContent.slice(0, 80)}"`} is so wide that it comes out very small on paper.`); }
  } catch { say = ["Hubricon couldn't compare this paper with the screen. Look it over before you use it."]; for (const p of out.children) p.style.width = ""; }
  finally { out.remove(); out.classList.remove("is-laid"); }
  return { out, say, wrong, clash };
}
/** What is wrong with the paper this would come out as, for software_check. torn: only the words nobody could read on it. */
export function paperFaults(tree, name) { const no = (words) => ({ say: words, torn: words }); if (!tree || typeof tree !== "object") return no([]); if (typeof tree.say === "string") return no([tree.say]); const was = made; made = null; try { const got = prepare(tree, name); return got ? { say: got.say, torn: inWords([], { clash: got.clash }) } : no(["That is too much to print at once."]); } finally { made = was; } }

/** What a sheet looks like comes along with it: the rules of this page that are about paper, or about plain tags alone. */
let paperCss = null;
const cssOf = () => (paperCss ??= [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } }).filter((r) => r instanceof CSSStyleRule && (/\.mdp/.test(r.selectorText) ? !/is-laid/.test(r.selectorText) : (/^[a-z0-9*,:\s-]+$/.test(r.selectorText) && !/\bsvg\b/.test(r.selectorText)))).map((r) => r.cssText).join("\n"));
/** The paper this would come out as, a sheet at a time, each a drawing to make a picture of (assets/built-picture.js). The browser breaks it as it breaks columns, so a row stays whole and a table says its headings again. */
export function sheetsOf(tree, name) {
  if (!tree || typeof tree !== "object" || typeof tree.say === "string") return [];
  const was = made; made = null; let out = null; const boxes = [], GAP = 40, EDGE = 57.6;
  try {
    const got = prepare(tree, name); if (!got) return []; out = got.out; if (got.say.length) out.querySelector(".mdp-page")?.prepend(note(...got.say)); out.classList.add("is-laid"); document.body.append(out);
    for (const p of [...out.children]) { const [w, h] = p.classList.contains("is-wide") ? [1056, 816] : [816, 1056], b = document.createElement("div"), iw = w - 2 * EDGE, ih = h - 2 * EDGE; b.style.cssText = `width:${iw}px;height:${ih}px;column-width:${iw}px;column-gap:${GAP}px;column-fill:auto;overflow:hidden;max-width:none`; p.replaceWith(b); b.append(p); for (const n of p.querySelectorAll(".mdp-next")) n.style.breakBefore = "column"; for (const n of p.querySelectorAll("thead")) n.style.breakInside = "avoid"; boxes.push({ b, w, h, iw, ih, top: p.dataset.top ?? "" }); }
    // the sizes and the type are named on this page, and named again on the drawing
    const its = getComputedStyle(out), sizes = [...new Set([...cssOf().matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))].map((v) => `${v}:${its.getPropertyValue(v)}`).join(";"), type = `font-family:${its.fontFamily};font-size:${its.fontSize};line-height:${its.lineHeight};font-weight:${its.fontWeight}`;
    return boxes.flatMap(({ b, w, h, iw, ih, top }) => {
      const many = Math.max(1, Math.min(40, Math.round((b.scrollWidth + GAP) / (iw + GAP)))), text = (x) => new XMLSerializer().serializeToString(x).replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "");
      return Array.from({ length: many }, (_, k) => {
        const page = document.createElement("div"), css = document.createElement("style"), head = document.createElement("div"), room = document.createElement("div"), c = b.cloneNode(true); css.textContent = `${faceNow()}\n${cssOf()}`; page.style.cssText = `${sizes};${type};position:relative;width:${w}px;height:${h}px;overflow:hidden;background:white`;
        head.className = "mdp"; head.style.cssText = `display:block;position:absolute;left:${EDGE}px;top:24px;font-size:12px`; if (many > 1) head.textContent = top;
        room.className = "mdp"; room.style.cssText = `display:block;position:absolute;left:${EDGE}px;top:${EDGE}px;width:${iw}px;height:${ih}px;overflow:hidden`; c.style.overflow = "visible"; c.style.marginLeft = `${-k * (iw + GAP)}px`; room.append(c); page.append(css, head, room);
        return { width: w, height: h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" style="font-size:${getComputedStyle(document.documentElement).fontSize}"><foreignObject x="0" y="0" width="${w}" height="${h}">${text(page)}</foreignObject></svg>` };
      });
    });
  } catch { return []; } finally { out?.remove(); made = was; }
}

let now = null, once = null, title = null, marked = "";
/** Words every page has over it while they hold, whatever is printed from the piece: made-up lines are in it. Ours, and never the piece's. */
export const markPaper = (words) => { marked = words ?? ""; };
/** In the margin, which the browser draws on each sheet of paper, at the foot too, where no heading of the piece stands beside it (rules, above); and over each page the piece made, for a browser that draws no words there. */
function marks(out) {
  if (!marked) return; const s = document.createElement("style"); s.className = "mdp-late"; const words = JSON.stringify(marked).replace(/\\n/g, " "); s.textContent = `@page { ${["top", "bottom"].map((x) => `@${x}-center { content: ${words}; font: 600 10pt sans-serif; color: black; }`).join(" ")} }`; out.prepend(s);
  if (!navigator.userAgentData?.brands?.some((b) => b.brand === "Chromium")) for (const p of out.querySelectorAll(".mdp-page")) p.prepend(note(marked));
}
/** The piece on the screen: its paper as it last said it stood. frame: it holds only while that is there. */
export const hold = (frame, name, tree) => { const mine = now?.frame === frame ? now : null; now = tree?.late === true ? { frame, name, tree: mine?.tree ?? null, late: true } : { frame, name, tree: tree ?? mine?.tree ?? null, late: tree ? false : mine?.late ?? false }; };
const clear = () => { unruled(); document.querySelectorAll("body > .mdp").forEach((e) => e.remove()); if (title != null) { document.title = title; title = null; } };
const note = (...kids) => { const p = document.createElement("div"); p.className = "mdp-late"; for (const k of kids) { const l = document.createElement("p"); l.textContent = k; p.append(l); } return p; };
addEventListener("beforeprint", () => {
  clear(); if (!now?.frame.isConnected) return;
  const tree = once ?? now.tree, say = !tree ? "This hadn't finished opening. Close this and print it again." : typeof tree.say === "string" ? tree.say : null, got = say ? null : prepare(tree, now.name);
  const out = got?.out ?? built({ pages: [{ t: "p", k: [say ?? "That is too much to print at once. Print fewer at a time."] }] }); out.querySelectorAll(".mdp-late").forEach((e) => e.remove());
  // the name a saved copy is offered under
  title = document.title; document.title = now.name;
  const top = [...(!once && !say && now.late ? [LATE] : []), ...(got?.say ?? [])]; if (top.length) out.querySelector(".mdp-page")?.prepend(note(...top));
  marks(out); document.body.append(out); rules(out);
});
addEventListener("afterprint", () => { once = null; clear(); });

const used = { print: -WINDOW, sheet: -WINDOW }, NO = { print: "It tried to print and nobody had pressed for it, so nothing was printed.", sheet: "It tried to save a file and nobody had pressed for it, so nothing was saved." };
/**
 * A person's press inside the piece is good for one of each, and no longer than a browser counts it: asked for in a loop, the rest get nowhere, and so does
 * the second half of a double press. Pressed again after that, it prints again. The press
 * that opened the piece was made in our own list, and is none of its presses. last: when the frame last told of one. -> words when it isn't
 */
export async function pressed(kind, frame, last) {
  // the frame's own word of a press can be here a moment before the browser's: then the browser's is waited for, and without it nothing is done
  const told = () => navigator.userActivation?.isActive && document.activeElement === frame; for (let i = 0; i < 25 && !told() && performance.now() - last < 1000; i += 1) await new Promise((r) => setTimeout(r, 20));
  const at = performance.now(); if (!told() || at - last > WINDOW) return NO[kind];
  if (last <= used[kind] + AGAIN) return "That was pressed twice at once, so it was done once.";
  used[kind] = at; return null;
}
const make = (t, props, ...kids) => { const e = Object.assign(document.createElement(t), props); e.append(...kids); return e; };
/** Asked by this page before something goes on: nothing in the piece can press it. The no stands first. -> whether they said yes */
export const surely = ({ title, says, no, yes: yes_ }) => new Promise((done) => {
  document.querySelector("dialog.md-paper")?.close(); let yes = false; const was = document.activeElement;
  const close = () => dialog.close(), dialog = make("dialog", { className: "bd-dialog ow-app md-paper" }, make("h2", { className: "ws-details-t", id: "md-paper-t", textContent: title }), make("ul", {}, ...says.map((s) => make("li", { textContent: s }))),
    make("div", { className: "md-paper-acts" }, make("button", { type: "button", className: "ws-btn", textContent: no, onclick: close }), make("button", { type: "button", className: "ws-btn ws-btn-1", textContent: yes_, onclick: () => { yes = true; close(); } })));
  dialog.setAttribute("aria-labelledby", "md-paper-t"); dialog.addEventListener("close", () => { dialog.remove(); was?.focus?.({ preventScroll: true }); done(yes); }); document.body.append(dialog); dialog.showModal();
});
/** What won't be on the paper as it is on the screen, said while there is still time to do something else. -> whether to print all the same */
const asked = (says) => surely({ title: "The paper won't match the screen", says, no: "Don't print", yes: "Print it anyway" });
/** A rule that asks first (lib/built/rules.js), read out in the words it was given. -> whether they said yes */
export const saidYes = (asks) => surely({ title: "This asks first", says: asks.map((x) => `${x.say} ${x.on ?? ""}`.trim()), no: "Don't save it", yes: "Save it all the same" });
/** What the check says of what is about to be printed: none where there is nothing to say, or nothing to print yet. */
const doubts = (tree) => (tree && typeof tree.say !== "string" && now?.frame.isConnected ? prepare(tree, now.name)?.say ?? [] : []);
/** tree: something the piece made to be printed; none: the piece as it stands. */
export async function printNow(tree = null) {
  const mine = tree && typeof tree === "object" ? tree : null, say = doubts(mine ?? now?.tree); if (say.length && !(await asked(say))) { used.print = -WINDOW; return; }
  once = mine; print();
}
// the browser's own Print, from the keyboard, waits for the same question. From its menu it asks nobody: there the words stand on the paper alone
addEventListener("keydown", (e) => { if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "p" || !now?.frame.isConnected) return; if (doubts(now.tree).length) { e.preventDefault(); printNow(); } }, true);
/** The file the server made, saved under its name. */
export function save({ name, file }) {
  const bytes = Uint8Array.from(atob(file), (c) => c.charCodeAt(0)), url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })), a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
