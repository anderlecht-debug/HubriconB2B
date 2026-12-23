// Paper and files for a piece of the owner's own software (docs/build/BUILDER.md, section 10), made by the page around its closed frame. The frame says
// what is drawn (assets/built-paper.js); here it is built again from nothing but words, sizes and a short list of tags, so nothing the piece says can
// be markup, an address or code out here. The browser's own Print and hub.print both print this and nothing of Hubricon's. A frame can't press for a
// person: whether somebody pressed is asked of the browser, on this side.
const TAGS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "dl", "dt", "dd", "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td", "b", "strong", "em", "i", "small", "span", "div", "br", "hr", "pre", "sup", "sub"]);
const SHAPES = new Set(["svg", "g", "path", "rect", "line", "polyline", "polygon", "circle", "ellipse", "text", "tspan"]), NUMBERS = /^[-+\d.,\s%eE]{1,60000}$/, PLACES = { d: /^[-+\d.,\sMmLlHhVvCcSsQqTtAaZzeE]{1,60000}$/, transform: /^(?:(?:translate|rotate|scale|matrix|skewX|skewY)\([-+\d.,\seE]+\)\s*){1,8}$/, "text-anchor": /^(start|middle|end)$/ }, WHERE = ["viewBox", "width", "height", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy", "r", "rx", "ry", "points"];
const ALIGN = /^(normal|start|end|center|stretch|baseline|flex-start|flex-end|space-between|space-around|space-evenly|left|right)$/, PICTURE = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
const MOST = 70000, DEEP = 120, WIDE = 8, WINDOW = 5000;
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
    const cols = list(s.cols, 40).map((x) => num(x, 0, 10000)); if (cols.length) set("grid-template-columns", cols.map((x) => `minmax(min-content, ${Math.max(x, 1)}fr)`).join(" "));
  } else if (s.show === "inline-block") set("display", "inline-block");
  if (Number.isInteger(s.order)) set("order", String(num(s.order, -1000, 1000)));
  if (s.struck === true) set("text-decoration", "line-through"); if (typeof s.mark === "string" && MARKS.test(s.mark)) set("list-style-type", s.mark);
  if (s.grow) set("flex", `${num(s.grow, 0, 100)} 1 0`);
  if (Number.isInteger(s.span)) set("grid-column", `span ${num(s.span, 1, 40)}`); else if (list(s.line).length === 2 && s.line.every(Number.isInteger)) set("grid-column", `${num(s.line[0], -40, 40)} / ${num(s.line[1], -40, 40)}`);
  if (s.size) set("font-size", `${num(s.size, 11, 40)}px`);
  set("font-weight", s.heavy === true ? "600" : "400"); if (s.slant === true) set("font-style", "italic");
  if (s.side === "right" || s.side === "center") set("text-align", s.side); if (s.lines === true) set("white-space", "pre-wrap"); if (s.caps === "uppercase" || s.caps === "capitalize") set("text-transform", s.caps);
  if (Array.isArray(s.pad)) set("padding", s.pad.slice(0, 4).map((x) => `${num(x, 0, 40)}px`).join(" ")); if (Array.isArray(s.out)) set("margin", `${num(s.out[0], 0, 60)}px 0 ${num(s.out[1], 0, 60)}px`);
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
    if (/\d/.test(t) && (t.length <= LONG || (t.length <= 40 && !/\p{L}{4}/u.test(t.replace(/^\p{L}+/u, ""))))) { flush(); const e = document.createElement("span"); e.className = "mdp-n"; e.textContent = t; nodes.push(e); numbers += 1; }
    else if (/\S{25}/.test(t)) { flush(); for (let i = 0; i < t.length; i += PART) { if (i) nodes.push(document.createElement("wbr")); nodes.push(document.createTextNode(t.slice(i, i + PART))); } }
    else run += t;
  }
  run += text.slice(at); const whole = numbers === 1 && nodes.length === 1 && !run.trim(); flush(); return { nodes, whole };
}
/** The frame's words for a page, as elements of ours. Anything not on the lists above is left out, whatever it says it is. */
export function built(tree) {
  let n = 0;
  const shape = (x, deep) => {
    if (typeof x === "string") return document.createTextNode(x);
    n += 1; if (!x || typeof x !== "object" || !SHAPES.has(x.t) || deep > DEEP || n > MOST) return null;
    const el = document.createElementNS("http://www.w3.org/2000/svg", x.t), a = x.a && typeof x.a === "object" ? x.a : {};
    for (const k of [...WHERE, ...Object.keys(PLACES)]) if (typeof a[k] === "string" && (PLACES[k] ?? NUMBERS).test(a[k])) el.setAttribute(k, a[k]);
    el.style.fill = x.fill === true ? (x.t === "text" || x.t === "tspan" ? "#000" : "#666") : "none"; if (x.stroke) { el.style.stroke = "#444"; el.style.strokeWidth = String(num(x.stroke, 0, 6)); }
    if (x.size) el.style.fontSize = `${num(x.size, 6, 40)}px`;
    el.append(...list(x.k, MOST).map((y) => shape(y, deep + 1)).filter(Boolean)); return el;
  };
  const make = (x, deep) => {
    n += 1; if (!x || typeof x !== "object" || deep > DEEP || n > MOST) return null;
    const div = (c, ...kids) => { const e = document.createElement("div"); e.className = c; e.append(...kids); return e; };
    if (x.t === "svg") return shape(x, deep);
    if (x.t === "sign") return div("mdp-sign", String(list(x.k)[0] ?? "").slice(0, 200));
    if (x.t === "tick") { const e = document.createElement("span"); e.className = "mdp-tick"; e.textContent = x.on === true ? "x" : ""; return e; }
    if (x.t === "box") return div("mdp-box", String(list(x.k)[0] ?? ""));
    if (x.t === "img") { if (typeof x.src !== "string" || x.src.length > 4_000_000 || !PICTURE.test(x.src)) return null; const e = document.createElement("img"); e.src = x.src; e.alt = String(x.says ?? "").slice(0, 300); if (x.w) e.style.width = `${num(x.w, 1, 700)}px`; return e; }
    if (!TAGS.has(x.t)) return null;
    const el = document.createElement(x.t); look(el, x.s);
    if (Number.isInteger(x.value) && x.t === "li") el.value = x.value;
    if (Number.isInteger(x.across)) el.colSpan = num(x.across, 1, 60); if (Number.isInteger(x.down)) el.rowSpan = num(x.down, 1, 500); if (Number.isInteger(x.start)) el.start = x.start;
    if (x.keep === true) el.classList.add("mdp-keep");
    if (Array.isArray(x.bar)) { el.classList.add("mdp-bar"); el.style.width = `${num(x.bar[0], 0, 100)}%`; el.style.height = `${num(x.bar[1], 1, 40)}px`; }
    const kids = list(x.k, MOST);
    for (const y of kids) { if (typeof y !== "string") { const e = make(y, deep + 1); if (e) el.append(e); continue; } const w = words(y); if (w.whole && kids.length === 1) { el.classList.add("mdp-n"); el.append(y); } else el.append(...w.nodes); }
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
  for (const [k, cols] of parts.entries()) { const t = table.cloneNode(true), on = new Set([0, ...cols]); t.querySelector("caption")?.remove(); for (const r of t.rows) [...r.cells].forEach((c, i) => { if (!on.has(i)) c.remove(); }); const cap = document.createElement("caption"); cap.textContent = `Part ${k + 1} of ${parts.length}`; t.prepend(cap); if (k) t.classList.add("mdp-next"); table.before(t); }
  table.remove(); return true;
}
/** Each page as it will lie on paper: upright, on its side where it is too wide for that, and smaller where it is too wide for that. Nothing runs off it. */
function fit(out) {
  const over = (p) => p.scrollWidth - p.clientWidth > 1, lay = (p, w, z = 1) => { p.style.width = `calc(${w} / ${z})`; };
  out.classList.add("is-laid");
  for (const p of out.children) {
    if (!p.classList.contains("is-wide")) { lay(p, PAPER.page); if (!over(p)) { p.style.width = ""; continue; } p.classList.add("is-wide"); }
    lay(p, PAPER.wide); const room = p.clientWidth; let z = 1;
    if (over(p)) z = room / p.scrollWidth;
    if (z < PAPER.least) { for (const t of p.querySelectorAll("table")) if (!t.querySelector("table") && t.offsetWidth > room) inParts(t, room / 0.75); z = Math.min(1, room / p.scrollWidth); }
    // smaller type breaks its lines elsewhere, so it is looked at once more
    for (let i = 0; z < 1 && i < 4; i += 1) { lay(p, PAPER.wide, z); if (!over(p)) break; z = Math.max(0.2, z * (p.clientWidth / p.scrollWidth)); }
    p.style.width = ""; if (z < 1) p.style.zoom = String(Math.floor(z * 1000) / 1000);
  }
  out.classList.remove("is-laid");
}

let now = null, once = null, title = null;
/** The piece on the screen: its paper as it last said it stood. frame: it holds only while that is there. */
export const hold = (frame, name, tree) => { const mine = now?.frame === frame ? now : null; now = tree?.late === true ? { frame, name, tree: mine?.tree ?? null, late: true } : { frame, name, tree: tree ?? mine?.tree ?? null, late: tree ? false : mine?.late ?? false }; };
const clear = () => { document.querySelectorAll("body > .mdp").forEach((e) => e.remove()); if (title != null) { document.title = title; title = null; } };
addEventListener("beforeprint", () => {
  clear(); if (!now?.frame.isConnected) return;
  const tree = once ?? now.tree, say = !tree ? "This hadn't finished opening. Close this and print it again." : typeof tree.say === "string" ? tree.say : null, out = (say ? null : built(tree)) ?? built({ pages: [{ t: "p", k: [say ?? "That is too much to print at once. Print fewer at a time."] }] });
  // the name a saved copy is offered under
  title = document.title; document.title = now.name;
  // on the screen its name stands over the frame, so a whole piece takes it along; what a piece made to be a page says its own
  const late = !once && !say && now.late; if (late) { const p = document.createElement("p"); p.className = "mdp-late"; p.textContent = LATE; out.querySelector(".mdp-page")?.prepend(p); }
  if (tree?.whole === true) { const h = document.createElement("h1"); h.textContent = now.name; out.querySelector(".mdp-page")?.prepend(h); }
  document.body.append(out); fit(out);
});
addEventListener("afterprint", () => { once = null; clear(); });

const used = { print: -WINDOW, sheet: -WINDOW }, NO = { print: "It tried to print and nobody had pressed for it, so nothing was printed.", sheet: "It tried to save a file and nobody had pressed for it, so nothing was saved." };
/**
 * A person's press inside the piece is good for one of each, and no longer than a browser counts it: asked for in a loop, the rest get nowhere. The press
 * that opened the piece was made in our own list, and is none of its presses. last: when the frame last told of one. -> words when it isn't
 */
export async function pressed(kind, frame, last) {
  // the frame's own word of a press can be here a moment before the browser's: then the browser's is waited for, and without it nothing is done
  const told = () => navigator.userActivation?.isActive && document.activeElement === frame; for (let i = 0; i < 25 && !told() && performance.now() - last < 1000; i += 1) await new Promise((r) => setTimeout(r, 20));
  const at = performance.now(); if (!told() || at - last > WINDOW) return NO[kind];
  if (at - used[kind] < WINDOW) return "One at a time. Press it again in a moment.";
  used[kind] = at; return null;
}
export function printNow(tree) { once = tree && typeof tree === "object" ? tree : null; print(); }
/** The file the server made, saved under its name. */
export function save({ name, file }) {
  const bytes = Uint8Array.from(atob(file), (c) => c.charCodeAt(0)), url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })), a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
