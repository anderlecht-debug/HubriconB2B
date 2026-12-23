// Paper and files for a piece of the owner's own software (docs/build/BUILDER.md, section 10), made by the page around its closed frame. The frame says
// what is drawn (assets/built-paper.js); here it is built again from nothing but words, sizes and a short list of tags, so nothing the piece says can
// be markup, an address or code out here. The browser's own Print and hub.print both print this and nothing of Hubricon's. A frame can't press for a
// person: whether somebody pressed is asked of the browser, on this side.
const TAGS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "dl", "dt", "dd", "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td", "b", "strong", "em", "i", "small", "span", "div", "br", "hr", "pre", "sup", "sub"]);
const SHAPES = new Set(["svg", "g", "path", "rect", "line", "polyline", "polygon", "circle", "ellipse", "text", "tspan"]), NUMBERS = /^[-+\d.,\s%eE]{1,60000}$/, PLACES = { d: /^[-+\d.,\sMmLlHhVvCcSsQqTtAaZzeE]{1,60000}$/, transform: /^(?:(?:translate|rotate|scale|matrix|skewX|skewY)\([-+\d.,\seE]+\)\s*){1,8}$/, "text-anchor": /^(start|middle|end)$/ }, WHERE = ["viewBox", "width", "height", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy", "r", "rx", "ry", "points"];
const ALIGN = /^(normal|start|end|center|stretch|baseline|flex-start|flex-end|space-between|space-around|space-evenly|left|right)$/, PICTURE = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
const MOST = 70000, DEEP = 120, WIDE = 8, WINDOW = 5000;
const num = (v, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : 0), list = (v, most = 60) => (Array.isArray(v) ? v.slice(0, most) : []);

function look(el, s) {
  if (!s || typeof s !== "object") return;
  const set = (k, v) => el.style.setProperty(k, v);
  if (s.show === "flex" || s.show === "grid") {
    set("display", s.show); set("gap", `${num(s.gap?.[0], 0, 40)}px ${num(s.gap?.[1], 0, 40)}px`);
    if (ALIGN.test(s.items)) set("align-items", s.items); if (ALIGN.test(s.spread)) set("justify-content", s.spread);
    if (s.show === "flex") { if (s.down === true) set("flex-direction", "column"); if (s.wrap === true) set("flex-wrap", "wrap"); }
    const cols = list(s.cols, 40).map((x) => num(x, 0, 10000)); if (cols.length) set("grid-template-columns", cols.map((x) => `minmax(0, ${Math.max(x, 1)}fr)`).join(" "));
  } else if (s.show === "inline-block") set("display", "inline-block");
  if (s.grow) set("flex", `${num(s.grow, 0, 100)} 1 0`);
  if (Number.isInteger(s.span)) set("grid-column", `span ${num(s.span, 1, 40)}`); else if (list(s.line).length === 2 && s.line.every(Number.isInteger)) set("grid-column", `${num(s.line[0], -40, 40)} / ${num(s.line[1], -40, 40)}`);
  if (s.size) set("font-size", `${num(s.size, 11, 40)}px`);
  set("font-weight", s.heavy === true ? "600" : "400"); if (s.slant === true) set("font-style", "italic");
  if (s.side === "right" || s.side === "center") set("text-align", s.side); if (s.lines === true) set("white-space", "pre-wrap"); if (s.caps === "uppercase" || s.caps === "capitalize") set("text-transform", s.caps);
  if (Array.isArray(s.pad)) set("padding", s.pad.slice(0, 4).map((x) => `${num(x, 0, 40)}px`).join(" ")); if (Array.isArray(s.out)) set("margin", `${num(s.out[0], 0, 60)}px 0 ${num(s.out[1], 0, 60)}px`);
  if (Array.isArray(s.rule)) ["top", "right", "bottom", "left"].forEach((e, i) => { const w = num(s.rule[i], 0, 4); if (w) set(`border-${e}`, `${w}px solid ${w > 1 ? "#000" : "#999"}`); });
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
    if (typeof x === "string") return document.createTextNode(x);
    n += 1; if (!x || typeof x !== "object" || deep > DEEP || n > MOST) return null;
    const div = (c, ...kids) => { const e = document.createElement("div"); e.className = c; e.append(...kids); return e; };
    if (x.t === "svg") return shape(x, deep);
    if (x.t === "sign") return div("mdp-sign", String(list(x.k)[0] ?? "").slice(0, 200));
    if (x.t === "tick") { const e = document.createElement("span"); e.className = "mdp-tick"; e.textContent = x.on === true ? "x" : ""; return e; }
    if (x.t === "box") return div("mdp-box", String(list(x.k)[0] ?? ""));
    if (x.t === "img") { if (typeof x.src !== "string" || x.src.length > 4_000_000 || !PICTURE.test(x.src)) return null; const e = document.createElement("img"); e.src = x.src; e.alt = String(x.says ?? "").slice(0, 300); if (x.w) e.style.width = `${num(x.w, 1, 700)}px`; return e; }
    if (!TAGS.has(x.t)) return null;
    const el = document.createElement(x.t); look(el, x.s);
    if (Number.isInteger(x.across)) el.colSpan = num(x.across, 1, 60); if (Number.isInteger(x.down)) el.rowSpan = num(x.down, 1, 500); if (Number.isInteger(x.start)) el.start = x.start;
    if (x.keep === true) el.classList.add("mdp-keep");
    if (Array.isArray(x.bar)) { el.classList.add("mdp-bar"); el.style.width = `${num(x.bar[0], 0, 100)}%`; el.style.height = `${num(x.bar[1], 1, 40)}px`; }
    el.append(...list(x.k, MOST).map((y) => make(y, deep + 1)).filter(Boolean)); return el;
  };
  const out = document.createElement("div"); out.className = "mdp"; out.setAttribute("aria-hidden", "true");
  for (const p of list(tree?.pages, 2000)) { const e = make(p, 0); if (!(e instanceof Element)) continue; const page = document.createElement("section"); page.className = "mdp-page"; if ([...page.appendChild(e).querySelectorAll("tr:first-child"), ...(e.matches?.("tr") ? [e] : [])].some((r) => r.cells.length > WIDE)) page.classList.add("is-wide"); out.append(page); }
  return n > MOST ? null : out;
}

let now = null, once = null, title = null;
/** The piece on the screen: its paper as it last said it stood. frame: it holds only while that is there. */
export const hold = (frame, name, tree) => { now = { frame, name, tree: tree ?? (now?.frame === frame ? now.tree : null) }; };
const clear = () => { document.querySelectorAll("body > .mdp").forEach((e) => e.remove()); if (title != null) { document.title = title; title = null; } };
addEventListener("beforeprint", () => {
  clear(); if (!now?.frame.isConnected) return;
  const tree = once ?? now.tree, say = !tree ? "This hadn't finished opening. Close this and print it again." : typeof tree.say === "string" ? tree.say : null, out = (say ? null : built(tree)) ?? built({ pages: [{ t: "p", k: [say ?? "That is too much to print at once. Print fewer at a time."] }] });
  // the name a saved copy is offered under
  title = document.title; document.title = now.name;
  // on the screen its name stands over the frame, so a whole piece takes it along; what a piece made to be a page says its own
  if (tree?.whole === true) { const h = document.createElement("h1"); h.textContent = now.name; out.querySelector(".mdp-page")?.prepend(h); }
  document.body.append(out);
});
addEventListener("afterprint", () => { once = null; clear(); });

const used = { print: -WINDOW, sheet: -WINDOW }, NO = { print: "It tried to print and nobody had pressed for it, so nothing was printed.", sheet: "It tried to save a file and nobody had pressed for it, so nothing was saved." };
/** A person's press is good for one of each, and no longer than a browser counts it: asked for in a loop, the rest get nowhere. -> words when it isn't */
export function pressed(kind) {
  if (!navigator.userActivation?.isActive) return NO[kind];
  const at = performance.now(); if (at - used[kind] < WINDOW) return "One at a time. Press it again in a moment.";
  used[kind] = at; return null;
}
export function printNow(tree) { once = tree && typeof tree === "object" ? tree : null; print(); }
/** The file the server made, saved under its name. */
export function save({ name, file }) {
  const bytes = Uint8Array.from(atob(file), (c) => c.charCodeAt(0)), url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })), a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
