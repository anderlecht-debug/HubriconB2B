/**
 * The map of a business drawn for the owner (lib/ontology.js), laid out as the object-type screens in the field guide
 * Hagen chose (docs/build/ONTOLOGY.md, "The four parts"): a row for each kind of thing with its icon and its count,
 * a drawing of how they connect, and one kind's own page with its properties, its actions and its
 * links. In the workspace look (BRAND.md v10). Plain words on the screen: things, links, actions.
 *
 *   mapScreen(ont, { href })            every kind of thing as a row, and the drawing of the links
 *   thingScreen(ont, kind, { href, add })   one kind: what it is, its properties (key and title marked), actions, links;
 *                                       add draws the form that enters one, for a kind of the business's own
 *
 * Pure: strings in, a string out. Nothing here changes anything.
 */
import { glyph, kindLook, kindTile } from "./icons.js";
import { ACTIONS, mayTake } from "./ontology.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US");
const plural = (k, one) => `${n(k)} ${k === 1 ? one : `${one}s`}`;
const STATE = { live: "From your files", entered: "Entered in Hubris", ready: "Ready to fill", waiting: "Waiting for a file" };
const TYPE = { text: "abc", number: "123", date: "Date", "yes/no": "Y/N" };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const propSaid = (p) => cap(String(p).replace(/_usd$/, "").replace(/_pct$/, " %").replace(/_/g, " "));
/** A property on one thing's own page, as an owner would ask for it; any other is said by its name. */
const OWNERS = {
  customer: { account: "Name", number: "Customer number", kind: "Kind of business", terms_days: "Payment terms", days_since_order: "Since their last order", usual_gap_days: "Usually orders every", days_past_usual: "Past their usual", gap_this_long_pct: "How often they go this long", spend_usd: "Bought, all time", avg_order_usd: "Average order", last_order: "Last ordered", last_order_usd: "Last order came to", last_4_weeks_usd: "Last 4 weeks", usual_4_weeks_usd: "Usual 4 weeks", spend_change_pct: "Last 4 weeks against usual", items: "Different items bought", days_to_pay: "Usually pays in", open_usd: "Not paid yet" },
  item: { units: "Sold, all time", sales_usd: "Sales, all time", accounts: "Customers who bought it", lines: "Invoice lines", days_since_sold: "Since last sold", last_price_usd: "Last price", last_cost_usd: "Last cost", margin_pct: "Left after cost", sold: "Do you sell it" },
  supplier: { supplier: "Name", items: "Different items", bills: "Bill lines", spend_usd: "Billed, all time", lead_days: "Usually arrives in", open_orders: "Order lines still to arrive" },
  order: { order: "Invoice", account: "Customer", days_to_pay: "Paid in", open: "Still to be paid", days_past_due: "Past due" },
};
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
const HIDDEN = '<span class="ws-none">Hidden for your role</span>';
const one = (def) => `${/^[aeiou]/i.test(def.name) ? "an" : "a"} ${def.name.toLowerCase()}`;
/** The map's own reading of kinds, properties and links, so a business's own kinds (lib/ontology.js setup.kinds) show as the shared ones do. */
const on = (ont) => ({ K: ont.kinds, P: ont.propertiesOf, L: ont.linksOf });
/** The groups, with the business's own kinds as one more. */
const groupsOf = (d) => { const own = d.kinds.filter((k) => k.own).map((k) => k.kind); return own.length ? [...GROUPS, ["Your own", own]] : GROUPS; };

/** Every kind down the side with its count, the one open marked: from any thing's page to any other kind in one tap. */
function side(ont, { href, here }) {
  const all = Object.keys(ont.kinds).filter((k) => !hides(ont, k)), G = groupsOf({ kinds: all.map((kind) => ({ kind, own: ont.kinds[kind].own })) });
  return `<nav class="om-side" aria-label="The map">${G.map(([g, kinds]) => [g, kinds.filter((k) => all.includes(k))]).filter(([, kinds]) => kinds.length).map(([g, kinds]) => `<p class="ws-label">${esc(g)}</p><ul>${kinds.map((k) =>
    `<li><a href="${esc(href({ thing: k }))}"${k === here ? ' aria-current="page"' : ""}>${kindTile(k, "s")}<span class="om-side-n">${esc(cap(ont.kinds[k].plural))}</span><span class="ws-num">${n(ont.things(k).length)}</span></a></li>`).join("")}</ul>`).join("")}</nav>`;
}
/** Where this page sits: the way back up, one step at a time. */
const trail = (href, steps) => `<p class="om-back"><a href="${esc(href({}))}">Your business</a>${steps.map(([words, to]) => ` <span aria-hidden="true">/</span> ${to ? `<a href="${esc(href(to))}">${esc(words)}</a>` : esc(words)}`).join("")}</p>`;

/** A kind's own colour and glyph at the head of its box in the drawing. */
const nodeMark = (kind, x, y) => { const [g, colour] = kindLook(kind); return `<path class="om-node-k is-${colour}" d="M${x + 3} ${y}h25v30h-25a3 3 0 0 1-3-3v-24a3 3 0 0 1 3-3z"/>${glyph(g).replace("<svg ", `<svg x="${x + 6}" y="${y + 7}" width="16" height="16" `)}`; };

/** The drawing: each group a column of nodes, each link a line between two nodes, its pairs on hover. */
function graph(d) {
  const G = groupsOf(d), W = 920, colW = W / G.length, rowH = 46, top = 36;
  const at = {};
  const shown = new Set(d.kinds.map((k) => k.kind));
  G.forEach(([, kinds], c) => kinds.filter((k) => shown.has(k)).forEach((k, r) => { at[k] = { x: colW * c + colW / 2, y: top + r * rowH }; }));
  const H = top + Math.max(...G.map(([, k]) => k.filter((x) => shown.has(x)).length)) * rowH;
  const count = Object.fromEntries(d.kinds.map((k) => [k.kind, k]));
  const NW = 176;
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
  const heads = G.map(([g], c) => `<text x="${colW * c + colW / 2}" y="14" class="om-col">${esc(g.toUpperCase())}</text>`).join("");
  const nodes = Object.entries(at).map(([k, p]) => {
    const s = count[k]?.state ?? "waiting", w = NW;
    return `<g class="om-node is-${esc(s)}"><rect x="${p.x - w / 2}" y="${p.y - 15}" width="${w}" height="30" rx="3"/>${nodeMark(k, p.x - w / 2, p.y - 15)}<text x="${p.x - w / 2 + 38}" y="${p.y + 4}" class="om-node-t">${esc(count[k]?.name)}</text><text x="${p.x + w / 2 - 10}" y="${p.y + 4}" class="om-node-n" text-anchor="end">${n(count[k]?.count)}</text><title>${esc(count[k]?.plural)}: ${n(count[k]?.count)}, ${esc(STATE[s])}</title></g>`;
  }).join("");
  return `<svg class="om-graph" viewBox="-50 0 ${W + 50} ${H}" role="img" aria-label="How the things in your business connect">${heads}${edges}${nodes}</svg>`;
}

/** The business at a glance: every kind of thing as a row, grouped, with what needs a look beside them (`beside`, drawn by the caller), and under both the drawing of how they connect. */
export function mapScreen(ont, { href = () => "#", beside = "" } = {}) {
  const d = ont.describe();
  const by = Object.fromEntries(d.kinds.map((k) => [k.kind, k])), { L } = on(ont);
  const rows = groupsOf(d).map(([g, kinds]) => { const here = kinds.filter((k) => by[k]); return here.length ? `<section class="om-group"><h2 class="ws-label">${esc(g)}</h2><div class="ws-card om-cards">${here.map((k) => {
    const x = by[k];
    return `<a class="om-card is-${esc(x.state)}" href="${esc(href({ thing: k }))}" title="${esc(`${STATE[x.state]}. ${plural(L(k).length, "link")}, ${plural(takes(ont, k).length, "action")}.`)}">${kindTile(k)}<div class="om-card-b"><div class="om-card-h"><p class="om-card-t">${esc(x.name)}</p><p class="om-card-n">${n(x.count)} ${esc(x.count === 1 ? x.name.toLowerCase() : x.plural.toLowerCase())}</p></div>`
      + `<p class="om-card-m">${esc(x.needs ? `Needs ${x.needs}.` : x.means)}</p></div>${x.state === "live" ? "" : `<span class="ws-state">${esc(STATE[x.state])}</span>`}</a>`;
  }).join("")}</div></section>` : ""; }).join("");
  return `<div class="om-home"><header class="ws-tool-h"><h1 class="ws-tool-t">Your business, mapped</h1><p class="ws-tool-w">Everything Hubris knows about how your business runs, and how each part connects. Every tool it builds stands on this.</p></header>`
    + `<div class="om-cols${beside ? "" : " is-one"}">${beside ? `<div class="om-beside">${beside}</div>` : ""}<div class="om-kinds">${rows}</div></div>`
    + `<section class="ws-card om-draw"><header class="ws-card-h"><h2 class="ws-label">How it connects</h2><p class="ws-label ws-count">${d.links.filter((l) => l.pairs).length} of ${d.links.length} links in use</p></header><div class="om-graph-w">${graph(d)}</div></section></div>`;
}

/** One kind of thing: what it is, its properties (key and title marked), its actions, and its links. */
export function thingScreen(ont, kind, { href = () => "#", list = 0, add = null, acts: buttons = "", top = "" } = {}) {
  const d = ont.describe(), x = d.kinds.find((k) => k.kind === kind), { K, P, L } = on(ont), def = K[kind];
  const sample = ont.things(kind)[0] ?? null;
  const keyProp = def.keyProp ?? Object.keys(P(kind))[0];
  const props = Object.entries(P(kind)).map(([p, f]) => `<li><span class="om-type">${esc(TYPE[f.type] ?? f.type)}</span><span class="om-prop">${esc(propSaid(p))}${p === keyProp ? ' <span class="om-tag">Names it</span>' : ""}</span><span class="om-means">${esc(f.means)}${f.unit && f.unit !== "count" ? ` (${esc(f.unit)})` : ""}${hides(ont, kind, p) ? ` ${HIDDEN}` : ""}</span></li>`).join("");
  const mine = takes(ont, kind), near = L(kind).filter((l) => !hides(ont, l.to));
  const acts = mine.map((a) => `<li><p class="om-prop">${esc(cap(a.action.replace(/_/g, " ")))}</p><p class="om-means">${esc(a.means)} ${a.writes === "draft" ? "Kept as a draft." : "Kept in Hubris."}</p></li>`).join("");
  const links = near.map((l) => { const pairs = d.links.find((y) => y.link === l.link)?.pairs ?? 0; return `<li><a href="${esc(href({ thing: l.to }))}">${kindTile(l.to, "s")}<span class="om-prop">${esc(cap(l.says))} ${esc(l.many === "many" ? K[l.to].plural.toLowerCase() : one(K[l.to]))}</span><span class="ws-num">${n(pairs)}</span></a></li>`; }).join("");
  const panel = (label, count, body) => `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${esc(label)} <span class="om-count">${count}</span></h2></header>${body}</section>`;
  return `<div class="om">${side(ont, { href, here: kind })}<div class="om-main">${trail(href, [[cap(def.plural)]])}`
    + `<header class="om-thing-h">${kindTile(kind, "l")}<div><h1 class="ws-tool-t">${esc(def.name)}</h1><p class="om-card-n">${n(x.count)} ${esc((x.count === 1 ? def.name : def.plural).toLowerCase())} · ${esc(STATE[x.state])}${sample ? ` · for example, ${esc(sample._title)}` : ""}</p></div></header>`
    + `<p class="ws-tool-w om-thing-m">${esc(def.means)}${x.needs ? ` It needs ${esc(x.needs)}.` : ""}</p>`
    + (buttons ? `<div class="ws-actions om-obj-acts">${buttons}</div>` : "")
    + (add && def.own ? add(kind, ont) : "")
    + (list ? everyOne(ont, kind, { href, list }) : "")
    + top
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
/**
 * Every thing of one kind as a table (the object explorer's list), each row opening its own page: biggest first by
 * the first dollar column the table shows, else as the files give them. At most `list` rows.
 */
function everyOne(ont, kind, { href, list }) {
  const { K, P } = on(ont), all = ont.things(kind), cols = columnsOf(kind, P).filter((c) => !hides(ont, kind, c)), pf = P(kind), def = K[kind];
  if (!all.length) return "";
  const by = cols.find((c) => pf[c]?.unit === "$");
  const rows = by ? [...all].sort((a, b) => (Number(b[by]) || 0) - (Number(a[by]) || 0)) : all;
  const num = (c) => (pf[c]?.type === "number" ? ' class="ws-num"' : "");
  const body = rows.slice(0, list).map((y) => `<tr>${cols.map((c, i) => (i === 0 ? `<th scope="row"><a href="${esc(href({ thing: kind, key: y._key }))}">${shownValue(y[c], pf[c])}</a></th>` : `<td${num(c)}>${hides(ont, kind, c, y) ? HIDDEN : shownValue(y[c], pf[c])}</td>`)).join("")}</tr>`).join("");
  return `<section class="ws-card om-every"><header class="ws-card-h"><h2 class="ws-label">Every ${esc(def.name.toLowerCase())} <span class="om-count">${n(all.length)}</span></h2>${all.length > list ? `<p class="ws-label ws-count">${list} of ${n(all.length)}${by ? `, by ${esc(propSaid(by).toLowerCase())}` : ""}</p>` : ""}</header>`
    + `<div class="ws-scroll"><table class="ws-table"><thead><tr>${cols.map((c) => `<th scope="col"${num(c)}>${esc(propSaid(c))}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div></section>`;
}
export const columnsOf = (kind, P) => COLUMNS[kind] ?? Object.keys(P(kind)).slice(0, 4);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayShort = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One thing's own page (the object view): its properties and where it comes from (the file and lines it rests on),
 * its actions as buttons (greyed out with the guardrail's words when refused), and every kind of thing linked to it,
 * each a small table that opens the linked thing.
 */
export function objectScreen(ont, kind, key, { href = () => "#", rows = 8, actions = null, top = "" } = {}) {
  const { K, P, L } = on(ont), def = K[kind], x = ont.get(kind, key);
  if (!x) return `<div class="om"><div class="om-main"><p class="ws-empty">No ${esc(def.name.toLowerCase())} "${esc(key)}" in your business.</p></div></div>`;
  const nameOf = (p) => (def.own ? null : OWNERS[kind]?.[p]) ?? propSaid(p), bare = (p) => !hides(ont, kind, p, x) && (x[p] == null || x[p] === "");
  const props = Object.entries(P(kind)).filter(([p]) => !bare(p)).map(([p, f]) => `<dt>${esc(nameOf(p))}</dt><dd>${hides(ont, kind, p, x) ? HIDDEN : shownValue(x[p], f)}</dd>`).join("");
  const none = Object.keys(P(kind)).filter(bare).map(nameOf);
  const linked = L(kind).map((l) => {
    const cols = columnsOf(l.to, P).filter((c) => !hides(ont, l.to, c)), pf = P(l.to);
    // newest first, by the first date the table shows
    const when = cols.find((c) => pf[c]?.type === "date");
    const things = [...ont.linked(x, l.link)].sort((a, b) => (when ? String(b[when] ?? "").localeCompare(String(a[when] ?? "")) : 0));
    if (!things.length) return "";
    const num = (c) => (pf[c].type === "number" ? ' class="ws-num"' : "");
    const body = things.slice(0, rows).map((y) => `<tr>${cols.map((c, i) => (i === 0 ? `<th scope="row"><a href="${esc(href({ thing: l.to, key: y._key }))}">${shownValue(y[c], pf[c])}</a></th>` : `<td${num(c)}>${hides(ont, l.to, c, y) ? HIDDEN : shownValue(y[c], pf[c])}</td>`)).join("")}</tr>`).join("");
    const what = l.many === "many" ? K[l.to].plural.toLowerCase() : one(K[l.to]);
    return `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label om-linked">${kindTile(l.to, "s")}${esc(cap(l.says))} ${esc(what)} <span class="om-count">${n(things.length)}</span></h2>${things.length > rows ? `<p class="ws-label ws-count">${rows} of ${n(things.length)}</p>` : ""}</header>`
      + `<div class="ws-scroll"><table class="ws-table"><thead><tr>${cols.map((c) => `<th scope="col"${num(c)}>${esc(propSaid(c))}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div></section>`;
  }).join("");
  // the owner app draws its own (lib/owner_business.js actionForms): each a form the owner fills and keeps
  const acts = actions ? actions(kind, x, ont) : takes(ont, kind).map((a) => {
    const refused = ACTIONS[a.action].guard?.(x) ?? null;
    return `<button type="button" class="ws-btn" data-action="${esc(a.action)}" data-kind="${esc(kind)}" data-key="${esc(x._key)}"${refused ? ` disabled title="${esc(refused)}"` : ""}>${esc(cap(a.action.replace(/_/g, " ")))}</button>`;
  }).join("");
  const cite = x._cite ?? {}, typed = cite.file === "entered in Hubris", src = typed ? { lines: [] } : ont.source(x);
  const from = typed ? `${cite.lines?.length ? `${esc(cite.sheet ?? "Your sheet")}, line ${esc(cite.lines[0])}, entered in Hubris` : "Entered in Hubris"}${cite.day ? ` on ${esc(cite.day)}` : ""}.`
    : cite.file ? `${esc(cite.file)}${cite.lines?.length ? `, line${cite.lines.length > 1 ? "s" : ""} ${esc(cite.lines.join(", "))}` : ""}.` : "Worked out from your files.";
  return `<div class="om">${side(ont, { href, here: kind })}`
    + `<div class="om-main">${trail(href, [[cap(def.plural), { thing: kind }], [x._title]])}<header class="om-thing-h">${kindTile(kind, "l")}<div><h1 class="ws-tool-t">${esc(x._title)}</h1><p class="om-card-n">${esc(def.name)}</p></div></header>`
    + (acts ? `<div class="ws-actions om-obj-acts">${acts}</div>` : "")
    + top
    + `<div class="om-panels"><div><section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">Properties</h2></header><dl class="ws-props">${props}</dl>${none.length ? `<p class="om-from"><span class="ws-label">Not known yet</span> ${esc(none.join(", "))}</p>` : ""}${src.lines.length ? "" : `<p class="om-from"><span class="ws-label">Comes from</span> ${from}</p>`}</section>${lineage(src)}</div><div>${linked || '<p class="ws-empty">Nothing linked to it yet.</p>'}</div></div></div></div>`;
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

