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
import { ACTIONS, THINGS, actionsOf, linksOf, mayTake, propertiesOf } from "./ontology.js";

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
/**
 * On a map with costs or prices held back (lib/access.js veil): what this person may not see is said to be hidden on a
 * thing's own page and left out of a table, and only the actions their role may take are shown.
 */
const hides = (ont, kind, p = null, x = null) => ont.hides?.(kind, p, x) ?? false;
const takes = (ont, kind) => actionsOf(kind).filter((a) => mayTake(ont.seat?.role ?? "owner", a.action));
const actsOf = (ont) => Object.keys(ACTIONS).filter((a) => mayTake(ont.seat?.role ?? "owner", a)).length;
const HIDDEN = '<span class="ws-none">Hidden for your role</span>';
const mark = (kind) => `<span class="om-mark" aria-hidden="true">${esc(THINGS[kind].name.charAt(0))}</span>`;

function side(d, { href, here, acts = Object.keys(ACTIONS).length }) {
  const total = (k) => d.kinds.filter((x) => x.state === k).length;
  return `<nav class="om-side" aria-label="The map"><p class="ws-label">Your business</p><ul>`
    + `<li><a href="${esc(href({}))}"${here === "map" ? ' aria-current="page"' : ""}>Things<span class="ws-num">${d.kinds.length}</span></a></li>`
    + `<li class="om-row"><span>Links</span><span class="ws-num">${d.links.length}</span></li>`
    + `<li class="om-row"><span>Actions</span><span class="ws-num">${acts}</span></li></ul>`
    + `<p class="ws-label">Where they stand</p><ul>${Object.entries(STATE).map(([k, w]) => `<li class="om-row"><span>${esc(w)}</span><span class="ws-num">${total(k)}</span></li>`).join("")}</ul></nav>`;
}

/** The drawing: each group a column of nodes, each link a line between two nodes, its pairs on hover. */
function graph(d) {
  const W = 920, colW = W / GROUPS.length, rowH = 46, top = 36;
  const at = {};
  const shown = new Set(d.kinds.map((k) => k.kind));
  GROUPS.forEach(([, kinds], c) => kinds.filter((k) => shown.has(k)).forEach((k, r) => { at[k] = { x: colW * c + colW / 2, y: top + r * rowH }; }));
  const H = top + Math.max(...GROUPS.map(([, k]) => k.filter((x) => shown.has(x)).length)) * rowH;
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
  const cards = GROUPS.map(([g, kinds]) => `<h2 class="ws-label om-group">${esc(g)}</h2><div class="om-cards">${kinds.filter((k) => by[k]).map((k) => {
    const x = by[k];
    return `<a class="om-card is-${esc(x.state)}" href="${esc(href({ thing: k }))}"><div class="om-card-h">${mark(k)}<div><p class="om-card-t">${esc(x.name)}</p><p class="om-card-n">${n(x.count)} ${esc(x.count === 1 ? THINGS[k].name.toLowerCase() : THINGS[k].plural.toLowerCase())}</p></div><span class="ws-state">${esc(STATE[x.state])}</span></div>`
      + `<p class="om-card-l">${plural(linksOf(k).length, "link")} · ${plural(takes(ont, k).length, "action")}</p><p class="om-card-m">${esc(x.needs ? `Needs ${x.needs}.` : x.means)}</p></a>`;
  }).join("")}</div>`).join("");
  return `<div class="om">${side(d, { href, here: "map", acts: actsOf(ont) })}<div class="om-main"><header class="ws-tool-h"><h1 class="ws-tool-t">Your business, mapped</h1><p class="ws-tool-w">Everything Hubris knows about how your business runs, and how each part connects. Every tool it builds stands on this.</p></header>`
    + `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">How it connects</h2><p class="ws-label ws-count">${d.links.filter((l) => l.pairs).length} of ${d.links.length} links in use</p></header><div class="om-graph-w">${graph(d)}</div></section>${cards}</div></div>`;
}

/** One kind of thing: what it is, its properties (key and title marked), its actions, and its links. */
export function thingScreen(ont, kind, { href = () => "#", list = 0 } = {}) {
  const d = ont.describe(), x = d.kinds.find((k) => k.kind === kind), def = THINGS[kind];
  const sample = ont.things(kind)[0] ?? null;
  const keyProp = Object.keys(propertiesOf(kind))[0];
  const props = Object.entries(propertiesOf(kind)).map(([p, f]) => `<li><span class="om-type">${esc(TYPE[f.type] ?? f.type)}</span><span class="om-prop">${esc(propSaid(p))}${p === keyProp ? ' <span class="om-tag">Names it</span>' : ""}</span><span class="om-means">${esc(f.means)}${f.unit && f.unit !== "count" ? ` (${esc(f.unit)})` : ""}${hides(ont, kind, p) ? ` ${HIDDEN}` : ""}</span></li>`).join("");
  const mine = takes(ont, kind), near = linksOf(kind).filter((l) => !hides(ont, l.to));
  const acts = mine.map((a) => `<li><p class="om-prop">${esc(cap(a.action.replace(/_/g, " ")))}</p><p class="om-means">${esc(a.means)} ${a.writes === "draft" ? "Kept as a draft." : "Kept in Hubris."}</p></li>`).join("");
  const links = near.map((l) => { const pairs = d.links.find((y) => y.link === l.link)?.pairs ?? 0; return `<li><a href="${esc(href({ thing: l.to }))}">${mark(l.to)}<span class="om-prop">${esc(cap(l.says))} ${esc(l.many === "many" ? THINGS[l.to].plural.toLowerCase() : `a ${THINGS[l.to].name.toLowerCase()}`)}</span><span class="ws-num">${n(pairs)}</span></a></li>`; }).join("");
  const panel = (label, count, body) => `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${esc(label)} <span class="om-count">${count}</span></h2></header>${body}</section>`;
  return `<div class="om">${side(d, { href, here: kind, acts: actsOf(ont) })}<div class="om-main"><p class="om-back"><a href="${esc(href({}))}">← Your business</a></p>`
    + `<header class="om-thing-h">${mark(kind)}<div><h1 class="ws-tool-t">${esc(def.name)}</h1><p class="om-card-n">${n(x.count)} ${esc(def.plural.toLowerCase())} · ${esc(STATE[x.state])}${sample ? ` · for example, ${esc(sample._title)}` : ""}</p></div></header>`
    + `<p class="ws-tool-w om-thing-m">${esc(def.means)}${x.needs ? ` It needs ${esc(x.needs)}.` : ""}</p>`
    + (list ? everyOne(ont, kind, { href, list }) : "")
    + `<div class="om-panels">${panel("Properties", Object.keys(propertiesOf(kind)).length, `<ul class="om-list">${props}</ul>`)}<div>${panel("Actions", mine.length, `<ul class="om-list">${acts}</ul>`)}${panel("Links", near.length, `<ul class="om-list om-links">${links}</ul>`)}</div></div></div></div>`;
}

const shownValue = (v, f) => {
  if (v == null || v === "") return '<span class="ws-none">No value</span>';
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (typeof v === "number") return esc(f?.unit === "$" ? `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : f?.unit === "%" ? `${v}%` : f?.unit === "days" ? plural(v, "day") : n(v));
  if (f?.type === "date" && ISO_DAY.test(v)) return esc(dayShort(v));
  return esc(v);
};
/** The columns a linked table of each kind shows, the one that names it first. */
const COLUMNS = {
  customer: ["account", "orders", "last_order", "spend_usd"], item: ["item", "units", "sales_usd", "last_price_usd"],
  price: ["item", "unit_price_usd", "from", "current"], order: ["order", "date", "total_usd", "open"],
  order_line: ["item", "date", "qty", "amount_usd"], payment: ["order", "paid", "amount_usd", "days_after_due"],
  supplier: ["supplier", "items", "spend_usd", "lead_days"], supplier_bill: ["item", "date", "unit_cost_usd", "amount_usd"],
  stock: ["item", "on_hand", "days_left", "running_low"], purchase_order: ["po", "item", "ordered", "received"],
  agreed_price: ["item", "unit_price_usd", "from", "to"], quote: ["quote", "date", "total_usd", "status"],
  job: ["job", "what", "due", "status"], material: ["item", "qty_per", "unit_cost_usd", "made"],
};
/**
 * Every thing of one kind as a table (the object explorer's list), each row opening its own page: biggest first by
 * the first dollar column the table shows, else as the files give them. At most `list` rows.
 */
function everyOne(ont, kind, { href, list }) {
  const all = ont.things(kind), cols = columnsOf(kind).filter((c) => !hides(ont, kind, c)), pf = propertiesOf(kind), def = THINGS[kind];
  if (!all.length) return "";
  const by = cols.find((c) => pf[c]?.unit === "$");
  const rows = by ? [...all].sort((a, b) => (Number(b[by]) || 0) - (Number(a[by]) || 0)) : all;
  const num = (c) => (pf[c]?.type === "number" ? ' class="ws-num"' : "");
  const body = rows.slice(0, list).map((y) => `<tr>${cols.map((c, i) => (i === 0 ? `<th scope="row"><a href="${esc(href({ thing: kind, key: y._key }))}">${shownValue(y[c], pf[c])}</a></th>` : `<td${num(c)}>${hides(ont, kind, c, y) ? HIDDEN : shownValue(y[c], pf[c])}</td>`)).join("")}</tr>`).join("");
  return `<section class="ws-card om-every"><header class="ws-card-h"><h2 class="ws-label">Every ${esc(def.name.toLowerCase())} <span class="om-count">${n(all.length)}</span></h2>${all.length > list ? `<p class="ws-label ws-count">${list} of ${n(all.length)}${by ? `, by ${esc(propSaid(by).toLowerCase())}` : ""}</p>` : ""}</header>`
    + `<div class="ws-scroll"><table class="ws-table"><thead><tr>${cols.map((c) => `<th scope="col"${num(c)}>${esc(propSaid(c))}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div></section>`;
}
const columnsOf = (kind) => COLUMNS[kind] ?? Object.keys(propertiesOf(kind)).slice(0, 4);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayShort = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One thing's own page (the object view): its properties and where it comes from (the file and lines it rests on),
 * its actions as buttons (greyed out with the guardrail's words when refused), and every kind of thing linked to it,
 * each a small table that opens the linked thing.
 */
export function objectScreen(ont, kind, key, { href = () => "#", rows = 8, actions = null, top = "" } = {}) {
  const def = THINGS[kind], x = ont.get(kind, key);
  if (!x) return `<div class="om"><div class="om-main"><p class="ws-empty">No ${esc(def.name.toLowerCase())} "${esc(key)}" in your business.</p></div></div>`;
  const props = Object.entries(propertiesOf(kind)).map(([p, f]) => `<dt>${esc(propSaid(p))}</dt><dd>${hides(ont, kind, p, x) ? HIDDEN : shownValue(x[p], f)}</dd>`).join("");
  const linked = linksOf(kind).map((l) => {
    const cols = columnsOf(l.to).filter((c) => !hides(ont, l.to, c)), pf = propertiesOf(l.to);
    // newest first, by the first date the table shows
    const when = cols.find((c) => pf[c]?.type === "date");
    const things = [...ont.linked(x, l.link)].sort((a, b) => (when ? String(b[when] ?? "").localeCompare(String(a[when] ?? "")) : 0));
    if (!things.length) return "";
    const num = (c) => (pf[c].type === "number" ? ' class="ws-num"' : "");
    const body = things.slice(0, rows).map((y) => `<tr>${cols.map((c, i) => (i === 0 ? `<th scope="row"><a href="${esc(href({ thing: l.to, key: y._key }))}">${shownValue(y[c], pf[c])}</a></th>` : `<td${num(c)}>${hides(ont, l.to, c, y) ? HIDDEN : shownValue(y[c], pf[c])}</td>`)).join("")}</tr>`).join("");
    const what = l.many === "many" ? THINGS[l.to].plural.toLowerCase() : `a ${THINGS[l.to].name.toLowerCase()}`;
    return `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${esc(cap(l.says))} ${esc(what)} <span class="om-count">${n(things.length)}</span></h2>${things.length > rows ? `<p class="ws-label ws-count">${rows} of ${n(things.length)}</p>` : ""}</header>`
      + `<div class="ws-scroll"><table class="ws-table"><thead><tr>${cols.map((c) => `<th scope="col"${num(c)}>${esc(propSaid(c))}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div></section>`;
  }).join("");
  // the owner app draws its own (lib/owner_business.js actionForms): each a form the owner fills and keeps
  const acts = actions ? actions(kind, x) : takes(ont, kind).map((a) => {
    const refused = ACTIONS[a.action].guard?.(x) ?? null;
    return `<button type="button" class="ws-btn" data-action="${esc(a.action)}" data-kind="${esc(kind)}" data-key="${esc(x._key)}"${refused ? ` disabled title="${esc(refused)}"` : ""}>${esc(cap(a.action.replace(/_/g, " ")))}</button>`;
  }).join("");
  const cite = x._cite ?? {}, typed = cite.file === "entered in Hubris", src = typed ? { lines: [] } : ont.source(x);
  const from = typed ? `${cite.lines?.length ? `${esc(cite.sheet ?? "Your sheet")}, line ${esc(cite.lines[0])}, entered in Hubris` : "Entered in Hubris"}${cite.day ? ` on ${esc(cite.day)}` : ""}.`
    : cite.file ? `${esc(cite.file)}${cite.lines?.length ? `, line${cite.lines.length > 1 ? "s" : ""} ${esc(cite.lines.join(", "))}` : ""}.` : "Worked out from your files.";
  return `<div class="om"><nav class="om-side" aria-label="${esc(def.name)}"><p class="ws-label">${esc(def.name)}</p><ul><li><a href="${esc(href({ thing: kind }))}">All ${esc(def.plural.toLowerCase())}<span class="ws-num">${n(ont.things(kind).length)}</span></a></li><li><a href="${esc(href({}))}">Your business</a></li></ul></nav>`
    + `<div class="om-main"><header class="om-thing-h">${mark(kind)}<div><h1 class="ws-tool-t">${esc(x._title)}</h1><p class="om-card-n">${esc(def.name)}</p></div></header>`
    + (acts ? `<div class="ws-actions om-obj-acts">${acts}</div>` : "")
    + top
    + `<div class="om-panels"><div><section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">Properties</h2></header><dl class="ws-props">${props}</dl>${src.lines.length ? "" : `<p class="om-from"><span class="ws-label">Comes from</span> ${from}</p>`}</section>${lineage(src)}</div><div>${linked || '<p class="ws-empty">Nothing linked to it yet.</p>'}</div></div></div></div>`;
}

const LINE_COLS = [["line", "Line", null], ["date", "Date", { type: "date" }], ["who", "Who", null], ["what", "What", null], ["qty", "Qty", null], ["unit_usd", "Each", { unit: "$" }], ["amount_usd", "Amount", { unit: "$" }]];
/** The owner's own file lines behind a thing, newest first, so every number on the page traces to where it came from. */
function lineage(src) {
  if (!src?.lines?.length) return "";
  // a column that reads the same on every line (the customer's own name on their page) says nothing: left out
  const cols = LINE_COLS.filter(([k]) => src.lines.some((l) => l[k] != null) && (k === "line" || src.lines.length < 2 || new Set(src.lines.map((l) => l[k])).size > 1));
  const num = ([k]) => (k === "line" || k === "qty" || k.endsWith("_usd") ? ' class="ws-num"' : k === "what" ? ' class="om-what"' : "");
  const rows = [...src.lines].reverse().map((l) => `<tr>${cols.map((c) => `<td${num(c)}>${c[0] === "line" ? esc(l.file ? `${l.file}, ${l.line}` : l.line) : shownValue(l[c[0]], c[2])}</td>`).join("")}</tr>`).join("");
  const more = src.of > src.lines.length ? ` <span class="ws-num">${esc(`the last ${src.lines.length} of ${n(src.of)} lines`)}</span>` : "";
  return `<section class="ws-card om-lineage"><header class="ws-card-h"><h2 class="ws-label">Where this comes from</h2><span class="om-card-n">${esc(cap(src.file))}${more}</span></header>`
    + `<div class="ws-scroll"><table class="ws-table"><thead><tr>${cols.map((c) => `<th scope="col"${num(c)}>${esc(c[1])}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

