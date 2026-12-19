/**
 * The map of a business drawn for the owner (lib/ontology.js), laid out as the object-type screens in the field guide
 * Hagen chose (docs/build/ONTOLOGY.md, "The four parts"): a side list of what the map holds with its counts, a card for
 * each kind of thing, a drawing of how they connect, and one kind's own page with its properties, its actions and its
 * links. In the workspace look (BRAND.md v10). Plain words on the screen: things, links, actions.
 *
 *   mapScreen(ont, { href })            every kind of thing as a card, and the drawing of the links
 *   thingScreen(ont, kind, { href })    one kind: what it is, its properties (key and title marked), actions, links
 *
 * Pure: strings in, a string out. Nothing here changes anything.
 */
import { ACTIONS, THINGS, actionsOf, linksOf, propertiesOf } from "./ontology.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US");
const plural = (k, one) => `${n(k)} ${k === 1 ? one : `${one}s`}`;
const STATE = { live: "From your files", entered: "Entered in Hubris", ready: "Ready to fill", waiting: "Waiting for a file" };
const TYPE = { text: "abc", number: "123", date: "Date", "yes/no": "Y/N" };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const propSaid = (p) => cap(String(p).replace(/_usd$/, "").replace(/_pct$/, " %").replace(/_/g, " "));
/** The groups the map is drawn in: what is sold, what is bought, what is made. */
const GROUPS = [
  ["Selling", ["customer", "order", "order_line", "price", "agreed_price", "payment", "quote"]],
  ["Items", ["item", "stock"]],
  ["Buying", ["supplier", "supplier_bill", "purchase_order"]],
  ["Making", ["job", "material"]],
];
const mark = (kind) => `<span class="om-mark" aria-hidden="true">${esc(THINGS[kind].name.charAt(0))}</span>`;

function side(d, { href, here }) {
  const total = (k) => d.kinds.filter((x) => x.state === k).length;
  return `<nav class="om-side" aria-label="The map"><p class="ws-label">Your business</p><ul>`
    + `<li><a href="${esc(href({}))}"${here === "map" ? ' aria-current="page"' : ""}>Things<span class="ws-num">${d.kinds.length}</span></a></li>`
    + `<li class="om-row"><span>Links</span><span class="ws-num">${d.links.length}</span></li>`
    + `<li class="om-row"><span>Actions</span><span class="ws-num">${Object.keys(ACTIONS).length}</span></li></ul>`
    + `<p class="ws-label">Where they stand</p><ul>${Object.entries(STATE).map(([k, w]) => `<li class="om-row"><span>${esc(w)}</span><span class="ws-num">${total(k)}</span></li>`).join("")}</ul></nav>`;
}

/** The drawing: each group a column of nodes, each link a line between two nodes, its pairs on hover. */
function graph(d) {
  const W = 920, colW = W / GROUPS.length, rowH = 46, top = 36;
  const at = {};
  GROUPS.forEach(([, kinds], c) => kinds.forEach((k, r) => { at[k] = { x: colW * c + colW / 2, y: top + r * rowH }; }));
  const H = top + Math.max(...GROUPS.map(([, k]) => k.length)) * rowH;
  const count = Object.fromEntries(d.kinds.map((k) => [k.kind, k]));
  const NW = 150;
  const edges = d.links.map((l) => {
    const a = at[l.from], b = at[l.to];
    if (!a || !b) return "";
    let path;
    if (a.x === b.x) {
      // within a group: out of the left sides and round, so the line never crosses a box
      const x = a.x - NW / 2, bow = 18 + Math.abs(b.y - a.y) * 0.18;
      path = `M ${x} ${a.y} C ${x - bow} ${a.y} ${x - bow} ${b.y} ${x} ${b.y}`;
    } else {
      const [l0, r0] = a.x < b.x ? [a, b] : [b, a];
      const x0 = l0.x + NW / 2, x1 = r0.x - NW / 2, mx = (x0 + x1) / 2;
      path = `M ${x0} ${l0.y} C ${mx} ${l0.y} ${mx} ${r0.y} ${x1} ${r0.y}`;
    }
    return `<path d="${path}" class="om-edge${l.pairs > 0 ? " is-live" : ""}"><title>${esc(l.says)}: ${n(l.pairs)} ${l.pairs === 1 ? "pair" : "pairs"}</title></path>`;
  }).join("");
  const heads = GROUPS.map(([g], c) => `<text x="${colW * c + colW / 2}" y="14" class="om-col">${esc(g.toUpperCase())}</text>`).join("");
  const nodes = Object.entries(at).map(([k, p]) => {
    const s = count[k]?.state ?? "waiting", w = NW;
    return `<g class="om-node is-${esc(s)}"><rect x="${p.x - w / 2}" y="${p.y - 15}" width="${w}" height="30" rx="3"/><text x="${p.x - w / 2 + 10}" y="${p.y + 4}" class="om-node-t">${esc(THINGS[k].name)}</text><text x="${p.x + w / 2 - 10}" y="${p.y + 4}" class="om-node-n" text-anchor="end">${n(count[k]?.count)}</text><title>${esc(THINGS[k].plural)}: ${n(count[k]?.count)}, ${esc(STATE[s])}</title></g>`;
  }).join("");
  return `<svg class="om-graph" viewBox="-50 0 ${W + 50} ${H}" role="img" aria-label="How the things in your business connect">${heads}${edges}${nodes}</svg>`;
}

/** Every kind of thing in the business as a card, grouped, and the drawing of how they connect. */
export function mapScreen(ont, { href = () => "#" } = {}) {
  const d = ont.describe();
  const by = Object.fromEntries(d.kinds.map((k) => [k.kind, k]));
  const cards = GROUPS.map(([g, kinds]) => `<h2 class="ws-label om-group">${esc(g)}</h2><div class="om-cards">${kinds.map((k) => {
    const x = by[k];
    return `<a class="om-card is-${esc(x.state)}" href="${esc(href({ thing: k }))}"><div class="om-card-h">${mark(k)}<div><p class="om-card-t">${esc(x.name)}</p><p class="om-card-n">${n(x.count)} ${esc(x.count === 1 ? THINGS[k].name.toLowerCase() : THINGS[k].plural.toLowerCase())}</p></div><span class="ws-state">${esc(STATE[x.state])}</span></div>`
      + `<p class="om-card-l">${plural(linksOf(k).length, "link")} · ${plural(actionsOf(k).length, "action")}</p><p class="om-card-m">${esc(x.needs ? `Needs ${x.needs}.` : x.means)}</p></a>`;
  }).join("")}</div>`).join("");
  return `<div class="om">${side(d, { href, here: "map" })}<div class="om-main"><header class="ws-tool-h"><h1 class="ws-tool-t">Your business, mapped</h1><p class="ws-tool-w">Everything Hubris knows about how your business runs, and how each part connects. Every tool it builds stands on this.</p></header>`
    + `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">How it connects</h2><p class="ws-label ws-count">${d.links.filter((l) => l.pairs).length} of ${d.links.length} links in use</p></header><div class="om-graph-w">${graph(d)}</div></section>${cards}</div></div>`;
}

/** One kind of thing: what it is, its properties (key and title marked), its actions, and its links. */
export function thingScreen(ont, kind, { href = () => "#" } = {}) {
  const d = ont.describe(), x = d.kinds.find((k) => k.kind === kind), def = THINGS[kind];
  const sample = ont.things(kind)[0] ?? null;
  const keyProp = Object.keys(propertiesOf(kind))[0];
  const props = Object.entries(propertiesOf(kind)).map(([p, f]) => `<li><span class="om-type">${esc(TYPE[f.type] ?? f.type)}</span><span class="om-prop">${esc(propSaid(p))}${p === keyProp ? ' <span class="om-tag">Names it</span>' : ""}</span><span class="om-means">${esc(f.means)}${f.unit && f.unit !== "count" ? ` (${esc(f.unit)})` : ""}</span></li>`).join("");
  const acts = actionsOf(kind).map((a) => `<li><p class="om-prop">${esc(cap(a.action.replace(/_/g, " ")))}</p><p class="om-means">${esc(a.means)} ${a.writes === "draft" ? "Kept as a draft." : "Kept in Hubris."}</p></li>`).join("");
  const links = linksOf(kind).map((l) => { const pairs = d.links.find((y) => y.link === l.link)?.pairs ?? 0; return `<li><a href="${esc(href({ thing: l.to }))}">${mark(l.to)}<span class="om-prop">${esc(cap(l.says))} ${esc(l.many === "many" ? THINGS[l.to].plural.toLowerCase() : `a ${THINGS[l.to].name.toLowerCase()}`)}</span><span class="ws-num">${n(pairs)}</span></a></li>`; }).join("");
  const panel = (label, count, body) => `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${esc(label)} <span class="om-count">${count}</span></h2></header>${body}</section>`;
  return `<div class="om">${side(d, { href, here: kind })}<div class="om-main"><p class="om-back"><a href="${esc(href({}))}">← Your business</a></p>`
    + `<header class="om-thing-h">${mark(kind)}<div><h1 class="ws-tool-t">${esc(def.name)}</h1><p class="om-card-n">${n(x.count)} ${esc(def.plural.toLowerCase())} · ${esc(STATE[x.state])}${sample ? ` · for example, ${esc(sample._title)}` : ""}</p></div></header>`
    + `<p class="ws-tool-w om-thing-m">${esc(def.means)}${x.needs ? ` It needs ${esc(x.needs)}.` : ""}</p>`
    + `<div class="om-panels">${panel("Properties", Object.keys(propertiesOf(kind)).length, `<ul class="om-list">${props}</ul>`)}<div>${panel("Actions", actionsOf(kind).length, `<ul class="om-list">${acts}</ul>`)}${panel("Links", linksOf(kind).length, `<ul class="om-list om-links">${links}</ul>`)}</div></div></div></div>`;
}

