/**
 * Files: every file that is in, a line from it to each kind of thing it fills, and under the drawing the lines of the one that is open, each column
 * saying where on the map it goes (docs/build/ONTOLOGY.md, "The three ways to look"). Data comes in, Poneglyph maps it: this is the screen that shows it.
 *
 *   filesScreen(ont, map, { href, at, inputs, may })   map: lib/build_map.js fileMap. at: the id of the file that is open. may: whoever looks may
 *                                                      see the lines themselves
 *   sideFiles(map, { href, here })                     the same files for the side of every screen of the map
 *
 * Pure: strings in, a string out.
 */
import { sideNav, nodeMark, drawn, cutTo } from "./ontology_page.js";
import { glyph, kindTile } from "./icons.js";
import { priceSaid } from "./unit_cost.js";
import { inBox, isStamp, timeSaid } from "./day_time.js";
import { lettered, spelled } from "./spelled.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US"), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** The order the kinds stand in, so the lines to them cross as little as they can. */
const DOWN = ["order", "payment", "customer", "order_line", "price", "item", "stock", "supplier_bill", "supplier", "purchase_order"];
const H = 36, STEP = 48, FILE = 304, KIND = 156, KIND_MOST = 300, BETWEEN = 240, PAD = 14, SHOWN = 100, MOST = 14;
/** What the lines of each sort of file say: [the column's name, the kind it goes to, the field, how it reads]. */
const SAYS = {
  invoices: [["Invoice", "order", "invoice"], ["Date", "order", "when", "day"], ["Customer", "customer", "who"], ["Customer number", "customer", "whoNo"], ["Code", "item", "code"], ["Item", "item", "what"], ["Quantity", "order_line", "qty", "n"], ["Unit price", "price", "unitCents", "$"], ["Amount", "order_line", "cents", "$"], ["Due", "order", "due", "day"], ["Paid", "payment", "paid", "day"]],
  bills: [["Bill", "supplier_bill", "bill"], ["Date", "supplier_bill", "when", "day"], ["Supplier", "supplier", "supplier"], ["Code", "item", "code"], ["Item", "item", "what"], ["Quantity", "supplier_bill", "qty", "n"], ["Unit cost", "supplier_bill", "unitCents", "$"], ["Amount", "supplier_bill", "cents", "$"]],
  "purchase orders": [["Order number", "purchase_order", "po"], ["Supplier", "supplier", "supplier"], ["Code", "item", "code"], ["Item", "item", "what"], ["Quantity", "purchase_order", "qty", "n"], ["Ordered", "purchase_order", "ordered", "day"], ["Received", "purchase_order", "received", "day"]],
  "stock count": [["Code", "item", "code"], ["Item", "item", "what"], ["Supplier", "supplier", "supplier"], ["On hand", "stock", "qty", "n"], ["Counted", "stock", "counted", "day"]],
  statement: [["Date", null, "date", "day"], ["What the bank says", null, "desc"], ["Amount", null, "cents", "$"]],
};
const ROWS = { invoices: (i) => i?.rows, bills: (i) => i?.bills, "purchase orders": (i) => i?.pos, "stock count": (i) => i?.sheet, statement: (i) => i?.statement };
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (v) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? `${MONTH[+v.slice(5, 7) - 1]} ${+v.slice(8, 10)}, ${v.slice(0, 4)}${isStamp(v) ? `, ${timeSaid(v)}` : ""}` : String(v));
const read = (v, how) => (v == null || v === "" ? "" : how === "$" ? esc(priceSaid(v / 100)) : how === "usd" ? esc(priceSaid(v)) : how === "n" ? n(v) : how === "day" ? esc(day(v)) : esc(v === true ? "Yes" : v === false ? "No" : v));

export const sideFiles = (map, { href, here = null }) => map.files.filter((f) => f.have && f.sort !== "entered").map((f) => ({ name: f.name, n: f.n ?? null, kinds: f.kinds, here: f.id === here, href: href({ files: 1, at: f.id }) }));

/** The lines of one file: { cols: [{ said, kind, num }], rows: [[line, ...cells]], total }, or null where they are not kept line by line. */
function linesOf(ont, f, inputs) {
  if (f.sort.startsWith("sheet:")) {
    const kind = f.kinds[0], pf = ont.propertiesOf(kind), name = f.sort.slice(6), cols = Object.keys(pf).filter((p) => !ont.hides?.(kind, p)).slice(0, 10), things = ont.things(kind).filter((x) => !x._cite?.sheet || x._cite.sheet === name);
    return { cols: cols.map((p) => ({ said: cap(lettered(spelled(p.replace(/_usd$/, "")))), kind, num: pf[p].type === "number" })), total: things.length, rows: things.slice(0, SHOWN).map((x, i) => [x._cite?.lines?.[0] ?? (x._cite?.file ? "" : i + 1), ...cols.map((p) => read(inBox(x, p), pf[p].type === "date" ? "day" : pf[p].type === "number" && pf[p].unit !== "$" ? "n" : pf[p].unit === "$" ? "usd" : ""))]) };
  }
  const all = ROWS[f.sort]?.(inputs), says = SAYS[f.sort]; if (!all?.length || !says) return null;
  const mine = f.alone ? all : all.filter((r) => r.from?.file === f.name); if (!mine.length) return null;
  const cols = says.filter(([, kind, p]) => (kind == null || (ont.kinds[kind] && !ont.hides?.(kind))) && mine.some((r) => r[p] != null && r[p] !== ""));
  return { cols: cols.map(([said, kind,, how]) => ({ said, kind, num: how === "$" || how === "n" })), total: mine.length, rows: mine.slice(0, SHOWN).map((r, i) => [r.from?.line ?? r.line ?? i + 1, ...cols.map(([,, p, how]) => read(r[p], how))]) };
}

export function filesScreen(ont, map, { href = () => "#", at = null, inputs = null, may = true } = {}) {
  const rank = (k) => { const i = DOWN.indexOf(k); return i < 0 ? 99 : i; }, kinds = [...map.kinds].sort((a, b) => rank(a.kind) - rank(b.kind)), y = new Map(kinds.map((k, i) => [k.kind, PAD + H / 2 + i * STEP]));
  const files = map.files.slice(0, MOST), left = map.files.length - files.length, open = files.find((f) => f.id === at) ?? files.find((f) => f.have) ?? null;
  // each file beside the middle of what it fills, and never over the one above it
  const mid = (f) => { const ys = f.kinds.map((k) => y.get(k)).filter((v) => v != null); return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : PAD + H / 2; }, placed = files.map((f) => ({ f, y: mid(f) })).sort((a, b) => a.y - b.y);
  placed.forEach((p, i) => { if (i) p.y = Math.max(p.y, placed[i - 1].y + STEP); });
  const over = Math.max(0, (placed.at(-1)?.y ?? 0) - Math.max(PAD + H / 2 + (kinds.length - 1) * STEP, PAD + H / 2 + (files.length - 1) * STEP));
  for (let i = placed.length - 1, top = Infinity; over && i >= 0; i -= 1) { placed[i].y = Math.min(placed[i].y, placed.at(-1).y - over, top); top = placed[i].y - STEP; }
  const low = Math.max(...placed.map((p) => p.y), ...y.values(), 0) + H / 2 + PAD, x1 = PAD + FILE, x2 = x1 + BETWEEN, wide = Math.min(KIND_MOST, Math.max(KIND, ...kinds.map((k) => Math.ceil(drawn(cap(k.name)) + 45 + 12)))), W = x2 + wide + PAD;
  const wires = placed.flatMap(({ f, y: from }) => f.kinds.filter((k) => y.has(k)).map((k) => ({ on: f === open, d: `<path class="om-edge${f === open ? " is-on" : ""}" d="M ${x1} ${from} L ${x2} ${y.get(k)}"/>` }))).sort((a, b) => a.on - b.on).map((w) => w.d).join("");
  const lit = new Set(open?.kinds ?? []), fed = new Set(files.flatMap((f) => f.kinds));
  const cut = (s) => (s.length > 38 ? `${s.slice(0, 20)}…${s.slice(-16)}` : s);
  const boxes = placed.map(({ f, y: cy }) => `<a class="om-node${f === open ? " is-picked" : ""}" href="${esc(href({ files: 1, at: f.id }))}"${f === open ? ' aria-current="true"' : ""} aria-label="${esc(`${f.name}${f.n == null ? "" : `, ${n(f.n)} ${f.n === 1 ? "line" : "lines"}`}`)}"><rect class="om-node-b" x="${PAD}" y="${cy - H / 2}" width="${FILE}" height="${H}" rx="2"/><g class="om-file">${glyph(f.sort === "entered" ? "edit" : "list").replace("<svg ", `<svg x="${PAD + 11}" y="${cy - 8}" width="16" height="16" `)}</g><text class="om-node-t" x="${PAD + 39}" y="${cy + 4.5}">${esc(cut(f.name))}</text><circle class="om-dot${f === open ? " is-on" : ""}" cx="${x1}" cy="${cy}" r="5"/><title>${esc(f.name)}</title></a>`).join("")
    + kinds.map((k) => { const cy = y.get(k.kind); return `<a class="om-node" href="${esc(href({ thing: k.kind }))}" aria-label="${esc(`${cap(k.name)}, ${n(k.n)}`)}"><rect class="om-node-b" x="${x2}" y="${cy - H / 2}" width="${wide}" height="${H}" rx="2"/>${nodeMark(k.kind, x2 + 12, cy - 12)}<text class="om-node-t" x="${x2 + 45}" y="${cy + 4.5}">${esc(cutTo(cap(k.name), wide - 45 - 12))}</text>${fed.has(k.kind) ? `<circle class="om-dot is-in${lit.has(k.kind) ? " is-on" : ""}" cx="${x2}" cy="${cy}" r="5"/>` : ""}<title>${esc(cap(k.name))}</title></a>`; }).join("");
  const draw = files.length ? `<svg class="om-graph" width="${W}" height="${low}" viewBox="0 0 ${W} ${low}" role="group" aria-label="What each of your files fills"><g aria-hidden="true">${wires}</g>${boxes}</svg>` : `<p class="ws-empty">No files are in yet.</p>`;
  const got = open && may ? linesOf(ont, open, inputs) : null;
  const table = !open ? "" : `<section class="om-lines-of"><header>${glyph("list")}<h2>${esc(open.name)}</h2>${open.n == null ? "" : `<span class="om-count">${n(open.n)}</span>`}<p>${got && got.rows.length < got.total ? `The first ${n(got.rows.length)} of ${n(got.total)} lines. ` : ""}${left ? `${n(left)} more files. ` : ""}<a href="${esc(href({ moved: 1 }))}">What came in</a></p></header>`
    + (got ? `<div class="ws-scroll"><table class="ws-table om-grid"><thead><tr><th scope="col"><span class="sr-only">Line</span></th>${got.cols.map((c) => `<th scope="col"${c.num ? ' class="ws-num"' : ""}>${esc(c.said)}${c.kind ? `<span>${kindTile(c.kind, "xs")}${esc(cap(ont.kinds[c.kind].plural))}</span>` : ""}</th>`).join("")}</tr></thead><tbody>${got.rows.map(([line, ...cells]) => `<tr><td>${esc(line)}</td>${cells.map((v, i) => `<td${got.cols[i].num ? ' class="ws-num"' : ""}>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
      : `<p class="ws-empty">${open.sort === "entered" ? "What you and your people type in Hubris. Open a kind above to see it." : may ? "Its lines are on your map. Open a kind above to see them." : "Its lines are hidden for your role."}</p>`) + `</section>`;
  return `<div class="om om-home om-files-v">${sideNav(ont, { href, here: null, files: sideFiles(map, { href, here: open?.id }) })}<div class="om-main"><h1 class="sr-only">Your files</h1><section class="om-canvas" aria-label="What each of your files fills"><div class="om-graph-w">${draw}</div></section>${table}</div></div>`;
}
