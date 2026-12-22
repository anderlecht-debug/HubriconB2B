/**
 * The map of a business drawn for the owner (lib/ontology.js), laid out as the object-type screens in the field guide
 * Hagen chose (docs/build/ONTOLOGY.md, "The four parts"): a side list of what the map holds with its counts, a card for
 * each kind of thing, a drawing of how they connect, and one kind's own page with its properties, its actions and its
 * links. In the workspace look (BRAND.md v10). Plain words on the screen: things, links, actions.
 *
 *   mapScreen(ont, { href })            every kind of thing as a card, and the drawing of the links
 *   thingScreen(ont, kind, { href, add, list, all })   one kind: what it is, its properties (key and title marked),
 *                                       actions, links; add draws the form that enters one, for a kind of the business's
 *                                       own; list is how many of them its table shows, and all shows every one (to MOST)
 *   objectScreen(ont, kind, key, { href, actions, top, instead, all })   one thing: top is drawn above its panels,
 *                                       instead names the links top already says (lib/map_cards.js), and all is one link's
 *                                       name: that table alone, in full
 *
 * Pure: strings in, a string out. Nothing here changes anything.
 */
import { ACTIONS, mayTake } from "./ontology.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US");
const plural = (k, one) => `${n(k)} ${k === 1 ? one : `${one}s`}`;
const STATE = { live: "From your files", entered: "Entered in Hubris", ready: "Ready to fill", waiting: "Waiting for a file" };
const TYPE = { text: "abc", number: "123", date: "Date", "yes/no": "Y/N" };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const propSaid = (p) => (p === "last_price_usd" ? "Usual price" : cap(String(p).replace(/_usd$/, "").replace(/_pct$/, " %").replace(/_/g, " ")));
/** The groups the map is drawn in: what is sold, what is bought, what is made. */
const GROUPS = [
  ["Selling", ["customer", "order", "order_line", "price", "agreed_price", "payment", "quote", "quote_line"]],
  ["Items", ["item", "stock"]],
  ["Buying", ["supplier", "supplier_bill", "purchase_order"]],
  ["Making", ["job", "material"]],
];
/**
 * On a map with costs or prices held back (lib/access.js veil): what this person may not see is said to be hidden on a
 * thing's own page and left out of a table, and only the actions their role may take are shown.
 */
const hides = (ont, kind, p = null, x = null) => ont.hides?.(kind, p, x) ?? false;
const takes = (ont, kind) => ont.actionsOf(kind).filter((a) => mayTake(ont.seat?.role ?? "owner", a.action));
const actsOf = (ont) => Object.keys(ACTIONS).filter((a) => mayTake(ont.seat?.role ?? "owner", a)).length;
const HIDDEN = '<span class="ws-none">Hidden for your role</span>';
const one = (def) => `${/^[aeiou]/i.test(def.name) ? "an" : "a"} ${def.name.toLowerCase()}`;
const mark = (name) => `<span class="om-mark" aria-hidden="true">${esc(String(name).charAt(0))}</span>`;
/** The map's own reading of kinds, properties and links, so a business's own kinds (lib/ontology.js setup.kinds) show as the shared ones do. */
const on = (ont) => ({ K: ont.kinds, P: ont.propertiesOf, L: ont.linksOf });
/** The groups, with the business's own kinds as one more. */
const groupsOf = (d) => { const own = d.kinds.filter((k) => k.own).map((k) => k.kind); return own.length ? [...GROUPS, ["Your own", own]] : GROUPS; };

function side(d, { href, here, acts = Object.keys(ACTIONS).length }) {
  const total = (k) => d.kinds.filter((x) => x.state === k).length;
  return `<nav class="om-side" aria-label="The map"><p class="ws-label">Your business</p><ul>`
    + `<li><a href="${esc(href({}))}"${here === "map" ? ' aria-current="page"' : ""}>Things<span class="ws-num">${d.kinds.length}</span></a></li>`
    + `<li class="om-row"><span>Links</span><span class="ws-num">${d.links.length}</span></li>`
    + `<li class="om-row"><span>Actions</span><span class="ws-num">${acts}</span></li></ul>`
    + `<p class="ws-label">Where they stand</p><ul>${Object.entries(STATE).map(([k, w]) => `<li class="om-row"><span>${esc(w)}</span><span class="ws-num">${total(k)}</span></li>`).join("")}</ul></nav>`;
}

/** The drawing: each group a column of nodes, each node opening its kind, each link a line between two nodes, its pairs on hover. */
function graph(d, href) {
  const G = groupsOf(d), W = 920, colW = W / G.length, rowH = 46, top = 36;
  const at = {};
  const shown = new Set(d.kinds.map((k) => k.kind));
  G.forEach(([, kinds], c) => kinds.filter((k) => shown.has(k)).forEach((k, r) => { at[k] = { x: colW * c + colW / 2, y: top + r * rowH }; }));
  const H = top + Math.max(...G.map(([, k]) => k.filter((x) => shown.has(x)).length)) * rowH;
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
    // a mouse reads a line's words on hover; the same links are listed on each kind's page
    return `<path d="${path}" class="om-edge${l.pairs > 0 ? " is-live" : ""}"><title>${esc(l.says)}: ${n(l.pairs)} ${l.pairs === 1 ? "pair" : "pairs"}</title></path>`;
  }).join("");
  const heads = G.map(([g], c) => `<text x="${colW * c + colW / 2}" y="14" class="om-col">${esc(g.toUpperCase())}</text>`).join("");
  const nodes = Object.entries(at).map(([k, p]) => {
    const s = count[k]?.state ?? "waiting", w = NW;
    const x = count[k], said = `${n(x?.count)} ${(x?.count === 1 ? x.name : x?.plural ?? "").toLowerCase()}, ${STATE[s].toLowerCase()}`;
    return `<a class="om-node is-${esc(s)}" href="${esc(href({ thing: k }))}" aria-label="${esc(cap(said))}"><rect x="${p.x - w / 2}" y="${p.y - 15}" width="${w}" height="30" rx="3"/><text x="${p.x - w / 2 + 10}" y="${p.y + 4}" class="om-node-t">${esc(count[k]?.name)}</text><text x="${p.x + w / 2 - 10}" y="${p.y + 4}" class="om-node-n" text-anchor="end">${n(count[k]?.count)}</text><title>${esc(count[k]?.plural)}: ${n(count[k]?.count)}, ${esc(STATE[s])}</title></a>`;
  }).join("");
  return `<svg class="om-graph" viewBox="-50 0 ${W + 50} ${H}" role="group" aria-label="How the things in your business connect"><g aria-hidden="true">${heads}${edges}</g>${nodes}</svg>`;
}

/** Every kind of thing in the business as a card, grouped, and the drawing of how they connect. */
export function mapScreen(ont, { href = () => "#" } = {}) {
  const d = ont.describe();
  const by = Object.fromEntries(d.kinds.map((k) => [k.kind, k])), { L } = on(ont);
  const cards = groupsOf(d).map(([g, kinds]) => `<h2 class="ws-label om-group">${esc(g)}</h2><div class="om-cards">${kinds.filter((k) => by[k]).map((k) => {
    const x = by[k];
    return `<a class="om-card is-${esc(x.state)}" href="${esc(href({ thing: k }))}"><div class="om-card-h">${mark(x.name)}<div><p class="om-card-t">${esc(x.name)}</p><p class="om-card-n">${n(x.count)} ${esc(x.count === 1 ? x.name.toLowerCase() : x.plural.toLowerCase())}</p></div><span class="ws-state">${esc(STATE[x.state])}</span></div>`
      + `<p class="om-card-l">${plural(L(k).length, "link")} · ${plural(takes(ont, k).length, "action")}</p><p class="om-card-m">${esc(x.needs ? `Needs ${x.needs}.` : x.means)}</p></a>`;
  }).join("")}</div>`).join("");
  return `<div class="om">${side(d, { href, here: "map", acts: actsOf(ont) })}<div class="om-main"><header class="ws-tool-h"><h1 class="ws-tool-t">Your business, mapped</h1><p class="ws-tool-w">Everything Hubris knows about how your business runs, and how each part connects. Every tool it builds stands on this.</p></header>`
    + `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">How it connects</h2><p class="ws-label ws-count">${d.links.filter((l) => l.pairs).length} of ${d.links.length} links in use</p></header><div class="om-graph-w">${graph(d, href)}</div></section>${cards}</div></div>`;
}

/** One kind of thing: what it is, its properties (key and title marked), its actions, and its links. */
export function thingScreen(ont, kind, { href = () => "#", list = 0, add = null, all = false } = {}) {
  const d = ont.describe(), x = d.kinds.find((k) => k.kind === kind), { K, P, L } = on(ont), def = K[kind];
  const sample = ont.things(kind)[0] ?? null;
  const keyProp = def.keyProp ?? Object.keys(P(kind))[0];
  const props = Object.entries(P(kind)).map(([p, f]) => `<li><span class="om-type">${esc(TYPE[f.type] ?? f.type)}</span><span class="om-prop">${esc(propSaid(p))}${p === keyProp ? ' <span class="om-tag">Names it</span>' : ""}</span><span class="om-means">${esc(f.means)}${f.unit && f.unit !== "count" ? ` (${esc(f.unit)})` : ""}${hides(ont, kind, p) ? ` ${HIDDEN}` : ""}</span></li>`).join("");
  const mine = takes(ont, kind), near = L(kind).filter((l) => !hides(ont, l.to));
  const acts = mine.map((a) => `<li><p class="om-prop">${esc(cap(a.action.replace(/_/g, " ")))}</p><p class="om-means">${esc(a.means)} ${a.writes === "draft" ? "Kept as a draft." : "Kept in Hubris."}</p></li>`).join("");
  const links = near.map((l) => { const pairs = d.links.find((y) => y.link === l.link)?.pairs ?? 0; return `<li><a href="${esc(href({ thing: l.to }))}">${mark(K[l.to].name)}<span class="om-prop">${esc(cap(l.says))} ${esc(l.many === "many" ? K[l.to].plural.toLowerCase() : one(K[l.to]))}</span><span class="ws-num">${n(pairs)}</span></a></li>`; }).join("");
  const panel = (label, count, body) => `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${esc(label)} <span class="om-count">${count}</span></h2></header>${body}</section>`;
  return `<div class="om">${side(d, { href, here: kind, acts: actsOf(ont) })}<div class="om-main"><p class="om-back"><a href="${esc(href({}))}">← Your business</a></p>`
    + `<header class="om-thing-h">${mark(def.name)}<div><h1 class="ws-tool-t">${esc(def.name)}</h1><p class="om-card-n">${n(x.count)} ${esc((x.count === 1 ? def.name : def.plural).toLowerCase())} · ${esc(STATE[x.state])}${sample ? ` · for example, ${esc(sample._title)}` : ""}</p></div></header>`
    + `<p class="ws-tool-w om-thing-m">${esc(def.means)}${x.needs ? ` It needs ${esc(x.needs)}.` : ""}</p>`
    + (add && def.own ? add(kind, ont) : "")
    + (list || all ? everyOne(ont, kind, { href, list, all }) : "")
    + `<div class="om-panels">${panel("Properties", Object.keys(P(kind)).length, `<ul class="om-list">${props}</ul>`)}<div>${panel("Actions", mine.length, `<ul class="om-list">${acts}</ul>`)}${panel("Links", near.length, `<ul class="om-list om-links">${links}</ul>`)}</div></div></div></div>`;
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
  agreed_price: ["item", "unit_price_usd", "from", "to"], quote: ["quote", "date", "total_usd", "status"], quote_line: ["what", "qty", "unit_price_usd", "amount_usd"],
  job: ["job", "what", "due", "status"], material: ["item", "qty_per", "unit_cost_usd", "made"],
};
/** The day a thing of a dated kind happened, or starts: its table reads newest first. */
const DATED = { order: "date", order_line: "date", price: "from", agreed_price: "from", payment: "paid", quote: "date", job: "due", supplier_bill: "date", purchase_order: "ordered" };
/** At most this many rows in one table shown in full: past it the page says how many it shows, and search finds the rest. */
export const MOST = 2000;
/** Newest first; of one day, the last in the file first. */
const newest = (xs, by) => [...xs].reverse().sort((a, b) => String(b[by] ?? "").localeCompare(String(a[by] ?? "")));
/** What a table's head says of how many it shows, with the way to the rest: said once, for a kind and for a linked table. */
function howMany(total, shown, order, more) {
  const how = order ? `, ${order}` : "";
  if (total <= shown) return total > 1 && order ? `<p class="ws-label ws-count">${esc(cap(order))}</p>` : "";
  return `<p class="ws-label ws-count">${n(shown)} of ${n(total)}${esc(how)}${more ? ` · <a href="${esc(more)}">${total <= MOST ? "See all" : `See ${n(MOST)}`}</a>` : ""}</p>`;
}
/** A table of things of one kind. cols: property names, the first opening the thing; links: { column: kind }, a cell that opens the one it names. */
function table(ont, kind, cols, rows, { href, links = {} }) {
  const pf = ont.propertiesOf(kind), num = (c) => (pf[c]?.type === "number" ? ' class="ws-num"' : ""), words = (c) => (pf[c]?.type === "text" ? ' class="om-name"' : num(c));
  const cell = (y, c) => {
    if (hides(ont, kind, c, y)) return HIDDEN;
    const to = links[c] && y[c] != null ? ont.get(links[c], y[c]) : null;
    return to ? `<a href="${esc(href({ thing: links[c], key: to._key }))}">${shownValue(y[c], pf[c])}</a>` : shownValue(y[c], pf[c]);
  };
  const body = rows.map((y) => `<tr>${cols.map((c, i) => (i === 0 ? `<th scope="row"><a href="${esc(href({ thing: kind, key: y._key }))}">${shownValue(y[c], pf[c])}</a></th>` : `<td${words(c)}>${cell(y, c)}</td>`)).join("")}</tr>`).join("");
  return `<div class="ws-scroll"><table class="ws-table"><thead><tr>${cols.map((c) => `<th scope="col"${num(c)}>${esc(propSaid(c))}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
}
/**
 * Every thing of one kind as a table (the object explorer's list), each row opening its own page: newest first where the
 * kind is dated, else biggest first by the first dollar column the table shows, else as the files give them. At most
 * `list` rows, or with `all` every one, to MOST.
 */
function everyOne(ont, kind, { href, list, all = false }) {
  const { K, P } = on(ont), things = ont.things(kind), pf = P(kind), def = K[kind];
  if (!things.length) return "";
  // a list of every order or bill says whose each one is; on that customer's or supplier's own page it would only repeat
  const [first, ...rest] = tableColumns(ont, kind), side = def.own || rest.includes(OTHER[kind]?.[0]) ? null : OTHER[kind];
  const cols = [first, ...(side ? [side[0]] : []), ...rest].filter((c) => !hides(ont, kind, c)), links = side && !hides(ont, side[1]) ? { [side[0]]: side[1] } : {};
  const when = DATED[kind], by = when ? null : cols.find((c) => pf[c]?.unit === "$");
  const rows = when ? newest(things, when) : by ? [...things].sort((a, b) => (Number(b[by]) || 0) - (Number(a[by]) || 0)) : things;
  const shown = Math.min(things.length, all ? MOST : list);
  const more = all ? null : href({ thing: kind, all: 1 });
  return `<section class="ws-card om-every${all ? " om-all" : ""}"><header class="ws-card-h"><h2 class="ws-label">Every ${esc(def.name.toLowerCase())} <span class="om-count">${n(things.length)}</span></h2>${things.length > shown || when ? howMany(things.length, shown, when ? (kind === "job" ? "latest due first" : "newest first") : by ? `by ${propSaid(by).toLowerCase()}` : "", more) : ""}</header>`
    + `${table(ont, kind, cols, rows.slice(0, shown), { href, links })}</section>`;
}
/** At most this many columns of a business's own kind: past it a table is a sheet. */
const OWN_COLUMNS = 8;
/**
 * The columns a table of a kind shows. A business's own: what names each one, then its days, then where it stands (a
 * property with set answers, a yes or no, or one called status or state), then the rest as the owner set them out.
 */
function tableColumns(ont, kind) {
  const def = ont.kinds[kind], pf = ont.propertiesOf(kind), all = Object.keys(pf);
  if (COLUMNS[kind]) return COLUMNS[kind];
  const names = [def.keyProp, def.titleProp], stands = (p) => def.choices?.[p] || pf[p].type === "yes/no" || /(^|_)(status|state|condition)$/.test(p);
  const at = (p) => (p === names[0] ? 0 : p === names[1] ? 1 : pf[p].type === "date" ? 2 : stands(p) ? 3 : 4);
  return [...all].sort((a, b) => at(a) - at(b)).slice(0, OWN_COLUMNS);
}
/** Who is on the other side of each kind: the customer, or the supplier. An item's page and a list of every one name them. */
const OTHER = { order: ["account", "customer"], payment: ["account", "customer"], quote: ["account", "customer"], order_line: ["account", "customer"], price: ["account", "customer"], agreed_price: ["account", "customer"], quote_line: ["account", "customer"], job: ["account", "customer"],
  supplier_bill: ["supplier", "supplier"], purchase_order: ["supplier", "supplier"], stock: ["supplier", "supplier"], material: ["made", "item"] };
/** The property of a linked kind that names the page's own thing, so says the same on every row. */
const NAMES = { customer: "account", item: "item", supplier: "supplier", order: "order" };
/**
 * A linked table's columns on one thing's page: { cols, links }. A column that only repeats the page's own thing gives
 * way to the other side, which opens its own page; the first column left still opens the row's own thing.
 */
function linkedColumns(ont, kind, l) {
  let cols = tableColumns(ont, l.to).filter((c) => !hides(ont, l.to, c)), links = {};
  // a business's own link is named for its kind and the property that makes it (lib/ontology.js ownKindsOf)
  const pf = ont.propertiesOf(l.to), made = ont.links[l.link], own = made?.own ? l.link.slice(made.from.length + 2) : null;
  // a material is an item too: where the page's item is the one made, what is made repeats; where it is used, the material does
  const repeats = own ? (l.back ? own : null) : l.link === "made_of" ? "made" : NAMES[kind] !== undefined && l.to !== kind ? NAMES[kind] : null;
  if (!repeats || !cols.includes(repeats) || cols.length < 2 || repeats === ont.kinds[l.to].keyProp) return { cols, links };
  const other = kind === "item" && l.link !== "made_of" ? OTHER[l.to] : null;
  cols = cols.filter((c) => c !== repeats && c !== other?.[0]);
  if (other && pf[other[0]] && !hides(ont, l.to, other[0])) {
    // a day or a name can open the row; a figure alone cannot, so there the other side leads and opens it
    const leads = pf[cols[0]]?.type === "number" || !cols.length;
    cols = leads ? [other[0], ...cols] : [cols[0], other[0], ...cols.slice(1)];
    if (!leads && !hides(ont, other[1])) links = { [other[0]]: other[1] };
  }
  return { cols, links };
}
/** The few columns a tool built by hand starts from (lib/shape.js). */
export const columnsOf = (kind, P) => COLUMNS[kind] ?? Object.keys(P(kind)).slice(0, 4);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayShort = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One thing's own page (the object view): its properties and where it comes from (the file and lines it rests on),
 * its actions as buttons (greyed out with the guardrail's words when refused), and every kind of thing linked to it,
 * each a small table that opens the linked thing.
 */
export function objectScreen(ont, kind, key, { href = () => "#", rows = 8, actions = null, top = "", instead = [], all = null } = {}) {
  const { K, P, L } = on(ont), def = K[kind], x = ont.get(kind, key);
  if (!x) return `<div class="om"><div class="om-main"><p class="ws-empty">No ${esc(def.name.toLowerCase())} "${esc(key)}" in your business.</p></div></div>`;
  const side = `<nav class="om-side" aria-label="${esc(def.name)}"><p class="ws-label">${esc(def.name)}</p><ul><li><a href="${esc(href({ thing: kind }))}">All ${esc(def.plural.toLowerCase())}<span class="ws-num">${n(ont.things(kind).length)}</span></a></li><li><a href="${esc(href({}))}">Your business</a></li></ul></nav>`;
  const head = `<header class="om-thing-h">${mark(def.name)}<div><h1 class="ws-tool-t">${esc(x._title)}</h1><p class="om-card-n">${esc(def.name)}</p></div></header>`;
  const linkedTable = (l, full = false) => {
    const { cols, links } = linkedColumns(ont, kind, l), pf = P(l.to);
    // newest first, by the day it happened or the first date the table shows
    const when = DATED[l.to] && !hides(ont, l.to, DATED[l.to]) ? DATED[l.to] : cols.find((c) => pf[c]?.type === "date");
    const linked = ont.linked(x, l.link), things = when ? newest(linked, when) : linked;
    if (!things.length || !cols.length) return "";
    const shown = Math.min(things.length, full ? MOST : rows), what = l.many === "many" ? K[l.to].plural.toLowerCase() : one(K[l.to]);
    return `<section class="ws-card${full ? " om-all" : ""}"><header class="ws-card-h"><h2 class="ws-label">${esc(cap(l.says))} ${esc(what)} <span class="om-count">${n(things.length)}</span></h2>${things.length > shown ? howMany(things.length, shown, when ? "newest first" : "", full ? null : href({ thing: kind, key: x._key, all: l.link })) : ""}</header>`
      + `${table(ont, l.to, cols, things.slice(0, shown), { href, links })}</section>`;
  };
  // one linked table in full, on its own
  const whole = all ? L(kind).find((l) => l.link === all && !hides(ont, l.to)) : null, inFull = whole ? linkedTable(whole, true) : "";
  if (inFull) return `<div class="om">${side}<div class="om-main"><p class="om-back"><a href="${esc(href({ thing: kind, key: x._key }))}">← ${esc(x._title)}</a></p>${head}<div class="om-in-full">${inFull}</div></div></div>`;
  const props = Object.entries(P(kind)).map(([p, f]) => `<dt>${esc(propSaid(p))}</dt><dd>${hides(ont, kind, p, x) ? HIDDEN : shownValue(x[p], f)}</dd>`).join("");
  const linked = L(kind).filter((l) => !instead.includes(l.link)).map((l) => linkedTable(l)).join("");
  // the owner app draws its own (lib/owner_business.js actionForms): each a form the owner fills and keeps
  const acts = actions ? actions(kind, x, ont) : takes(ont, kind).map((a) => {
    const refused = ACTIONS[a.action].guard?.(x) ?? null;
    return `<button type="button" class="ws-btn" data-action="${esc(a.action)}" data-kind="${esc(kind)}" data-key="${esc(x._key)}"${refused ? ` disabled title="${esc(refused)}"` : ""}>${esc(cap(a.action.replace(/_/g, " ")))}</button>`;
  }).join("");
  const cite = x._cite ?? {}, typed = cite.file === "entered in Hubris", src = typed ? { lines: [] } : ont.source(x);
  const from = typed ? `${cite.lines?.length ? `${esc(cite.sheet ?? "Your sheet")}, line ${esc(cite.lines[0])}, entered in Hubris` : "Entered in Hubris"}${cite.day ? ` on ${esc(cite.day)}` : ""}.`
    : cite.file ? `${esc(cite.file)}${cite.lines?.length ? `, line${cite.lines.length > 1 ? "s" : ""} ${esc(cite.lines.join(", "))}` : ""}.` : "Worked out from your files.";
  return `<div class="om">${side}<div class="om-main">${head}`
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

