/**
 * The map of a business drawn for the owner (lib/ontology.js), laid out as the object-type screens in the field guide
 * Hagen chose (docs/build/ONTOLOGY.md, "The four parts"): each kind of thing down the side with its icon and its count,
 * a drawing of how they connect, and one kind's own page with its properties, its actions and its
 * links. In the workspace look (BRAND.md v10). Plain words on the screen: things, links, actions.
 *
 *   mapScreen(ont, { href, software, more, acts, build, title, said, top, next })   the drawing of every kind and link, what is built on it, what isn't there yet
 *                                       built: the kinds their own software keeps (lib/built/on_map.js), drawn with the rest; gaps: what is missing, [{ id, title, about }],
 *                                       marked on the box each is about. A box pressed says what it is under the drawing (assets/owner-app.js): it opens from there
 *                                       title, said: its heading and the line under it, on a new client's first look; next: what stands straight under the drawing
 *   thingScreen(ont, kind, { href, add, list, all })   one kind: what it is, its properties (key and title marked),
 *                                       actions, links; add draws the form that enters one, for a kind of the business's
 *                                       own; list is how many of them its table shows, and all shows every one (to MOST)
 *   objectScreen(ont, kind, key, { href, actions, top, instead, all })   one thing: top is drawn above its panels,
 *                                       instead names the links top already says (lib/thing_top.js), and all is one link's
 *                                       name: that table alone, in full
 *
 * Pure: strings in, a string out. Nothing here changes anything.
 */
import { lettered, spelled } from "./spelled.js";
import { glyph, kindLook, kindTile, systemLine } from "./icons.js";
import { ACTIONS, mayTake } from "./ontology.js";
import { wordFor } from "./owner_words.js";
import { moreOf } from "./acts_row.js";
import { priceSaid } from "./unit_cost.js";
import { withBuilt } from "./with_built.js";
import { AMOUNTS } from "./order_amounts.js";
import { timeSaid, withTime, wordsIn } from "./day_time.js";
import { moneyMap, moneyMapHtml } from "./money_map.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US");
const plural = (k, one) => `${n(k)} ${k === 1 ? one : `${one}s`}`;
const STATE = { kept: "Kept in your software", live: "From your files", entered: "Entered in Hubris", ready: "Ready to fill", waiting: "Waiting for a file" };
const TYPE = { text: "abc", number: "123", date: "Date", "yes/no": "Y/N" };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const propSaid = (p) => (p === "last_price_usd" ? "Usual price" : p === "left_usd" ? "Left to pay" : cap(lettered(spelled(String(p).replace(/_usd$/, "").replace(/_pct$/, " %")))));
/** The groups the map is drawn in: what is sold, what is bought, what is made. */
const GROUPS = [
  ["Selling", ["customer", "order", "order_line", "price", "agreed_price", "payment", "return", "quote", "quote_line", "answer", "correction"]],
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
/**
 * What a phone folds away (assets/owner.css, .om-fold): a box and its words, both gone on a wide screen, where what they
 * open is always shown. The box stands before what it opens, so the stylesheet alone does it and the page holds it once.
 */
const foldBox = (id) => `<input type="checkbox" class="om-fold" id="om-fold-${id}">`;
const foldSaid = (id, words) => `<label class="om-fold-l" for="om-fold-${id}">${esc(words)}</label>`;
/**
 * One table of things or file lines. On a phone each row is stacked and every value wears its column's name (data-l); the
 * roles are written out because a table drawn as blocks stops being one to a screen reader.
 */
const table = (cols, rows) => `<div class="ws-scroll"><table class="ws-table om-rows${cols.length > 6 ? " is-wide" : ""}" role="table"><thead role="rowgroup"><tr role="row">${cols.map((c) => `<th scope="col" role="columnheader"${c.cls ? ` class="${c.cls}"` : ""}${c.sorted ? ` aria-sort="${c.sorted}"` : ""}>${c.sort ? `<a href="${esc(c.sort)}" data-sort>${esc(c.said)}</a>` : esc(c.said)}</th>`).join("")}</tr></thead><tbody role="rowgroup">${rows.map((cells) => `<tr role="row">${cells.map((v, i) => (cols[i].names ? `<th scope="row" role="rowheader">${v}</th>` : `<td role="cell" data-l="${esc(cols[i].said)}"${cols[i].cls ? ` class="${cols[i].cls}"` : ""}>${v}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>`;
/** The map's own reading of kinds, properties and links, so a business's own kinds (lib/ontology.js setup.kinds) show as the shared ones do. */
const on = (ont) => ({ K: ont.kinds, P: ont.propertiesOf, L: ont.linksOf });
/** The groups, with the business's own kinds as one more. */
const groupsOf = (d) => { const own = d.kinds.filter((k) => k.own).map((k) => k.kind); const soft = d.kinds.filter((k) => k.piece).map((k) => k.kind); return [...GROUPS, ...(own.length ? [["Your own", own]] : []), ...(soft.length ? [["In your software", soft]] : [])]; };
/** Where a kind opens: its own page, or the piece of software that keeps it. */
const opensAt = (ont, href, kind) => href(ont.kinds[kind].piece ? { piece: ont.kinds[kind].piece } : { thing: kind });

/**
 * How many there are to a person: a bill of three lines is one bill, though each line is a thing on the map of its own. A line with no number on it
 * goes with the others of its supplier and day.
 */
const PAPER = { supplier_bill: (x) => [x.supplier, x.bill ?? x.date], purchase_order: (x) => (x.po ? [x.supplier, x.po] : [x._key]) };
const countOf = (ont, kind) => (PAPER[kind] ? new Set(ont.things(kind).map((x) => PAPER[kind](x).join("|"))).size : ont.things(kind).length);
const linesSaid = (ont, kind) => { const of = PAPER[kind] ? countOf(ont, kind) : 0, all = of ? ont.things(kind).length : 0; return all > of ? `, ${n(all)} lines` : ""; };

/** Stock is not waiting for a file while a list of their own says what is on hand of each item: it is on the map as that list. */
const ON_HAND = /^(?:(?:qty_|quantity_|stock_)?on_hand|(?:qty_)?in_stock|count(?:ed)?)(?:_|$)/;
const listed = (ont, kind) => kind === "stock" && Object.keys(ont.kinds).some((k) => ont.kinds[k].own && ont.linksOf(k).some((l) => l.to === "item") && Object.keys(ont.propertiesOf(k)).some((p) => ON_HAND.test(p)));
/**
 * Every kind that has something, down the side with its count, the one open marked: from any thing's page to any other kind in one tap.
 * The ones with nothing in them yet are one line at the foot, opened by a press, and open where the page is one of them.
 */
export function sideNav(ont, { href, here, files = [] }) {
  const all = Object.keys(ont.kinds).filter((k) => !hides(ont, k) && !(ont.kinds[k].gave && k !== here && !ont.things(k).length)), has = new Map(all.map((k) => [k, countOf(ont, k)]));
  const G = groupsOf({ kinds: all.map((kind) => ({ kind, own: ont.kinds[kind].own, piece: ont.kinds[kind].piece })) }), none = G.flatMap(([, kinds]) => kinds).filter((k) => has.get(k) === 0 && (k === here || !listed(ont, k)));
  const list = (kinds) => `<ul>${kinds.map((k) => `<li><a href="${esc(opensAt(ont, href, k))}"${k === here ? ' aria-current="page"' : ""}>${glyph(kindLook(k)[0])}<span class="om-side-n">${esc(cap(ont.kinds[k].plural))}</span><span class="ws-num">${n(has.get(k))}</span></a></li>`).join("")}</ul>`;
  return `<nav class="om-side" aria-label="The map">${G.map(([g, kinds]) => [g, kinds.filter((k) => has.get(k) > 0)]).filter(([, kinds]) => kinds.length).map(([g, kinds]) => `<section><p class="ws-label">${esc(g)}</p>${list(kinds)}</section>`).join("")}`
    + (none.length ? `<details class="om-none"${none.includes(here) ? " open" : ""}><summary>Not in yet</summary>${list(none)}</details>` : "")
    + (files.length ? `<section class="om-side-f"><p class="ws-label">Files</p><ul>${files.map((f) => `<li><a href="${esc(f.href)}"${f.here ? ' aria-current="page"' : ""} title="${esc(f.name)}">${glyph("list")}<span class="om-side-n">${shortName(f.name)}</span>${f.n == null ? "" : `<span class="ws-num">${n(f.n)}</span>`}</a></li>`).join("")}</ul></section>` : "") + `</nav>`;
}
/** A file's name where there is little room: the end of it is what tells two apart, so the middle gives way. */
const shortName = (name) => { const s = String(name).replace(/\.[a-z0-9]{1,5}$/i, ""); return esc(s.length <= 18 ? s : `${s.slice(0, 10)}…${s.slice(-7)}`); };
/** Where this page sits: the way back up, one step at a time. */
const trail = (href, steps) => `<p class="om-back"><a href="${esc(href({}))}">Map</a>${steps.map(([words, to]) => ` <span aria-hidden="true">/</span> ${to ? `<a href="${esc(href(to))}">${esc(words)}</a>` : esc(words)}`).join("")}</p>`;

/** Where each kind stands in the drawing (the grid Hagen chose on 2027-01-01): what is sold along the top, who buys and what they buy in the middle, who it is bought from under it. Every other kind takes the rows below. */
const SPOT = {
  payment: [0, 0], order: [1, 0], order_line: [2, 0], return: [3, 0],
  customer: [0, 1], price: [1, 1], item: [2, 1], stock: [3, 1],
  quote: [0, 2], supplier_bill: [1, 2], supplier: [2, 2], purchase_order: [3, 2],
};
/** Drawn at the size it is seen on a 1440 screen, so its names are the size every other name is. A name of two lines gives every box the room for it. */
const BOX = { w: 156, h: 36, tall: 50, col: 218, gap: 188, tight: 72, pad: 14 };
/** The mark on the middle of a line: how wide and how high. */
const PILL = { w: 30, h: 20 };
/** A kind's own colour and glyph at the head of its box in the drawing. */
export const nodeMark = (kind, x, y) => { const [g, colour] = kindLook(kind); return `<rect class="om-node-k is-${colour}" x="${x}" y="${y}" width="24" height="24" rx="3"/>${glyph(g).replace("<svg ", `<svg x="${x + 4}" y="${y + 4}" width="16" height="16" `)}`; };
/** A point along a line: one curve of four points, or several end to end, each starting where the last one stopped. */
export const onCurve = (c, t) => { const k = (c.length - 1) / 3, s = Math.min(k - 1, Math.floor(t * k)), v = t * k - s, u = 1 - v, q = c.slice(s * 3, s * 3 + 4); return [0, 1].map((i) => u ** 3 * q[0][i] + 3 * u * u * v * q[1][i] + 3 * u * v * v * q[2][i] + v ** 3 * q[3][i]); };
/** Straight runs with round corners, as curves end to end. */
const bent = (ps, r = 12) => {
  const to = (p, q, far) => { const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = Math.min(far, len / 2) / len; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, out = [ps[0]];
  for (let i = 1; i < ps.length - 1; i++) { const s = to(ps[i], ps[i - 1], r), e = to(ps[i], ps[i + 1], r); out.push(out.at(-1), s, s, ps[i], ps[i], e); }
  return [...out, out.at(-1), ps.at(-1), ps.at(-1)];
};

/** The line between two boxes: of the few ways round, the one that passes over the fewest other boxes, and the straightest of those. */
export function lineOf(a, b, others, { h, row }) {
  const { w } = BOX, ways = [];
  if (a.x === b.x) {
    const down = Math.sign(b.y - a.y);
    ways.push([[a.x, a.y + down * h / 2], [a.x, a.y + down * h / 2], [b.x, b.y - down * h / 2], [b.x, b.y - down * h / 2]]);
    for (const side of [1, -1]) { const x = a.x + side * w / 2, far = x + side * 56; ways.push([[x, a.y], [far, a.y], [far, b.y], [x, b.y]]); }
  } else {
    // straight, out of the middle of one edge and into the middle of the other's
    if (a.y !== b.y) { const down = Math.sign(b.y - a.y), p = [a.x, a.y + down * h / 2], q = [b.x, b.y - down * h / 2], on = (t) => p.map((v, i) => v + (q[i] - v) * t); ways.push([p, on(1 / 3), on(2 / 3), q]); }
    const right = Math.sign(b.x - a.x), x0 = a.x + right * w / 2, x1 = b.x - right * w / 2, mid = (x0 + x1) / 2;
    for (const off of [0, -row, row, -2 * row, 2 * row]) ways.push([[x0, a.y], [mid, a.y + off], [mid, b.y + off], [x1, b.y]]);
    // or out of the top or the foot of one and into the other's, through the room between two rows
    if (a.y !== b.y) { const down = Math.sign(b.y - a.y), y0 = a.y + down * h / 2, y1 = b.y - down * h / 2; for (const y of [(y0 + y1) / 2, y0 + down * 14, y1 - down * 14]) ways.push([[a.x, y0], [a.x, y], [b.x, y], [b.x, y1]]); }
    // or over the top, or under the foot, of what stands between two in one row
    else for (const up of [-1, 1]) ways.push([[a.x, a.y + up * h / 2], [a.x, a.y + up * (h / 2 + 22)], [b.x, b.y + up * (h / 2 + 22)], [b.x, b.y + up * h / 2]]);
    // and last, down the room between two columns and along the room between two rows, which nothing stands in
    if (a.y !== b.y) { const down = Math.sign(b.y - a.y), x = x0 + right * (BOX.col - w) / 2, y = b.y - down * row / 2; ways.push(bent([[x0, a.y], [x, a.y], [x, y], [b.x, y], [b.x, b.y - down * h / 2]])); }
  }
  // the drawing ends a little past its first row and its last: a way round that leaves it is cut off, so it is no way
  const ys = [a, b, ...others].map((p) => p.y), top = Math.min(...ys) - h / 2 - BOX.pad, foot = Math.max(...ys) + h / 2 + BOX.pad;
  const hits = (c) => { let k = 0; for (let i = 1; i < 48; i++) { const [, y] = onCurve(c, i / 48); if (y < top + 1 || y > foot - 1) { k = others.length; break; } } for (const o of others) for (let i = 1; i < 48; i++) { const [x, y] = onCurve(c, i / 48); if (Math.abs(x - o.x) < w / 2 + 6 && Math.abs(y - o.y) < h / 2 + 6) { k++; break; } } return k; };
  return ways.map((c, i) => [hits(c), i, c]).sort((p, q) => p[0] - q[0] || p[1] - q[1])[0][2];
}

/** How wide a name is drawn, in px: 14px Source Sans 3, near enough. A count of letters let "Sewing machines" run to the edge that "Purchase orders" clears. */
export const drawn = (t) => [...t].reduce((sum, c) => sum + (/[mwMW…]/.test(c) ? 0.88 : /[iljI'.,|]/.test(c) ? 0.28 : /[tfr ]/.test(c) ? 0.38 : /[A-Z]/.test(c) ? 0.69 : 0.6), 0) * 12.3;

/** A name in the room there is: whole, or cut with the mark that says so. */
export const cutTo = (w, room) => { if (drawn(w) <= room) return w; let k = w.length; while (k > 1 && drawn(`${w.slice(0, k).trimEnd()}…`) > room) k -= 1; return `${w.slice(0, k).trimEnd()}…`; };

/** A name as it fits its box: on one line, or on two, cut where even two are too few. */
function nameLines(name, room = BOX.w - 39 - 8) {
  if (drawn(name) <= room) return [name];
  const words = name.split(" "); let first = words.shift(); while (words.length && drawn(`${first} ${words[0]}`) <= room) first += ` ${words.shift()}`;
  return [cutTo(first, room), ...(words.length ? [cutTo(words.join(" "), room)] : [])];
}

/** How wide what stands on a line is: the mark, or a word at 12px. */
const wordWide = (t) => (t === "" ? PILL.w : t.length * 5.9 + 6);
/**
 * Where each line's word stands: on its own line, over no box, no other word and no other line where there is such a spot, as near the middle and as far
 * from a bend as that allows. lines: [{ c, word }], each given its at: [x, y]; full: the boxes, [{ x, y, w, h }] by their middles.
 */
export function placeWords(lines, full) {
  const dots = lines.map(({ c }) => { const steps = Math.max(160, 48 * (c.length - 1)); return Array.from({ length: steps + 1 }, (_, i) => onCurve(c, i / steps)); }), room = dots.map((ds) => [0, 1].map((k) => [Math.min(...ds.map((q) => q[k])), Math.max(...ds.map((q) => q[k]))]));
  const over = (p, wide, t, high = 16) => Math.abs(p[0] - t.x) < (wide + t.w) / 2 && Math.abs(p[1] - t.y) < (high + t.h) / 2;
  const spots = lines.map(({ c, word }, i) => {
    const wide = wordWide(word), ds = dots[i], in_ = (p, q, room = 0) => Math.abs(q[0] - p[0]) < wide / 2 + room && Math.abs(q[1] - p[1]) < 8 + room;
    const of = (p, t, off) => {
      const own = ds.filter((q) => in_(p, q)), turn = own.length > 2 ? Math.hypot(own[0][0] - 2 * own[own.length >> 1][0] + own.at(-1)[0], own[0][1] - 2 * own[own.length >> 1][1] + own.at(-1)[1]) / 8 : 0;
      const boxes = full.filter((t) => over(p, wide, t)).length, near = (j) => [wide / 2 + 2, 10].every((r, k) => p[k] + r > room[j][k][0] && p[k] - r < room[j][k][1]);
      return { at: p, cost: boxes * 100 + (boxes ? 0 : dots.filter((o, j) => j !== i && near(j) && o.some((q) => in_(p, q, 2))).length * 10) + Math.min(turn, 4) + Math.abs(t - 0.5) * 4 + off };
    };
    const on = Array.from({ length: 45 }, (_, k) => 0.06 + k * 0.02).map((t) => of(onCurve(c, t), t, 0));
    // a word too long for a short level line stands over it, not on it
    const [x0, y0] = c[0], [x1] = c.at(-1); if (c.every((p) => p[1] === y0) && Math.abs(x1 - x0) < wide + 28) return [-12, 12].map((up) => of([(x0 + x1) / 2, y0 + up], 0.5, up > 0 ? 1 : 0));
    // or close beside it, where every spot on it is crossed by another
    return [...on, ...on.flatMap((s, k) => { const t = 0.06 + k * 0.02, [a, b] = [onCurve(c, Math.max(0, t - 0.02)), onCurve(c, t + 0.02)], flat = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]); return [-1, 1].map((d) => of(flat ? [s.at[0], s.at[1] + d * 12] : [s.at[0] + d * (wide / 2 + 3), s.at[1]], t, 7)); })];
  });
  // one after another, those with the fewest free spots first, then each again now that the others stand
  const at = lines.map(() => null), order = lines.map((_, i) => i).sort((p, q) => Math.min(...spots[p].map((s) => s.cost)) < 10 && Math.min(...spots[q].map((s) => s.cost)) < 10 ? spots[p].filter((s) => s.cost < 10).length - spots[q].filter((s) => s.cost < 10).length : Math.min(...spots[q].map((s) => s.cost)) - Math.min(...spots[p].map((s) => s.cost)));
  for (let turn = 0; turn < 3; turn += 1) for (const i of order) {
    const wide = wordWide(lines[i].word), cost = (s) => s.cost + at.filter((p, j) => p && j !== i && over(s.at, wide, { x: p[0], y: p[1], w: wordWide(lines[j].word) + 4, h: 18 })).length * 60;
    at[i] = spots[i].reduce((best, s) => { const k = cost(s); return best && best.k <= k ? best : { k, at: s.at }; }, null).at;
  }
  lines.forEach((x, i) => { x.at = at[i].map((v) => Math.round(v * 10) / 10); });
}

/** The drawing: every kind that holds something is a box, and every link in use a line that says its own words. A box with something missing about it says how many. */
function graph(ont, d, href, about = new Map()) {
  const { w, col, gap, pad } = BOX, shown = d.kinds.filter((k) => k.count > 0).map((k) => ({ ...k, count: countOf(ont, k.kind), named: nameLines(cap(k.plural)) })), h = shown.some((k) => k.named.length > 1) ? BOX.tall : BOX.h, spare = Math.max(...Object.values(SPOT).map(([, r]) => r)) + 1;
  // a kind of the business's own stands in the rows under the shared ones,
  const spot = Object.fromEntries(shown.filter((k) => SPOT[k.kind]).map((k) => [k.kind, SPOT[k.kind]])), full = new Set();
  const joins = (kind) => d.links.filter((l) => l.pairs > 0 && l.from !== l.to && (l.from === kind || l.to === kind)).map((l) => spot[l.from === kind ? l.to : l.from]?.[0]).filter((c) => c != null);
  const across = shown.length - Object.keys(spot).length > 8 ? 6 : 4;
  // as near as there is room to what it is joined to: those that are joined choose first, and what nothing is joined to takes what is left
  for (const left = shown.filter((k) => !SPOT[k.kind]).map((k) => k.kind); left.length;) {
    const i = Math.max(0, left.findIndex((k) => joins(k).length)), [kind] = left.splice(i, 1), by = joins(kind), want = by.length ? by.reduce((t, c) => t + c, 0) / by.length : 0;
    const [c, r] = Array.from({ length: full.size + across }, (_, i) => [i % across, spare + Math.floor(i / across)]).filter((x) => !full.has(String(x))).sort((x, y) => x[1] - y[1] || Math.abs(x[0] - want) - Math.abs(y[0] - want))[0];
    full.add(String([c, r])); spot[kind] = [c, r];
  }
  // a row or a column with nothing in it takes no room
  const used = (i) => [...new Set(Object.values(spot).map((s) => s[i]))].sort((x, y) => x - y), cols = used(0), rows = used(1), row = h + (rows.length > 4 ? BOX.tight : rows.length > 3 ? 120 : gap);
  const at = Object.fromEntries(Object.entries(spot).map(([k, [c, r]]) => [k, { x: pad + w / 2 + cols.indexOf(c) * col, y: pad + h / 2 + rows.indexOf(r) * row }]));
  const W = pad * 2 + w + (cols.length - 1) * col, H = pad * 2 + h + (rows.length - 1) * row;
  const lines = d.links.filter((l) => l.pairs > 0 && at[l.from] && at[l.to] && l.from !== l.to).map((l) => {
    const c = lineOf(at[l.from], at[l.to], Object.entries(at).filter(([k]) => k !== l.from && k !== l.to).map(([, p]) => p), { h, row });
    return { l, c, word: "" };
  });
  placeWords(lines, Object.values(at).map((p) => ({ ...p, w: w + 8, h: h + 8 })).concat(shown.filter((k) => about.get(k.kind)?.length).map((k) => ({ x: at[k.kind].x + w / 2 - 3, y: at[k.kind].y - h / 2, w: 26, h: 22 }))));
  // a line that goes round the first or the last column, and its word, stand past the boxes: the drawing is as wide as all of it
  const past = lines.flatMap(({ c, at: [x] }) => { const half = PILL.w / 2 + 2; return [x - half, x + half, ...Array.from({ length: 41 }, (_, i) => onCurve(c, i / 40)[0]).flatMap((v) => [v - 8, v + 8])]; });
  const from = Math.floor(Math.min(0, ...past)), wide = Math.ceil(Math.max(W, ...past)) - from;
  const ends = (l) => `data-a="${esc(l.from)}" data-b="${esc(l.to)}"`;
  const edges = lines.map(({ l, c }) => `<path d="M ${c[0].join(" ")} C ${c.slice(1).map((p) => p.join(" ")).join(" ")}" class="om-edge" ${ends(l)}><title>${esc(l.says)}: ${n(l.pairs)} ${l.pairs === 1 ? "pair" : "pairs"}</title></path>`).join("");
  const words = lines.map(({ l, at: [x, y] }) => `<g class="om-word" ${ends(l)}><rect x="${x - PILL.w / 2}" y="${y - PILL.h / 2}" width="${PILL.w}" height="${PILL.h}" rx="${PILL.h / 2}"/>${glyph("both").replace("<svg ", `<svg x="${x - 7}" y="${y - 7}" width="14" height="14" `)}<title>${esc(l.says)}: ${n(l.pairs)}</title></g>`).join("");
  const nodes = shown.map((k) => {
    const gaps = about.get(k.kind)?.length ?? 0, p = at[k.kind], x = p.x - w / 2, y = p.y - h / 2, said = `${n(k.count)} ${(k.count === 1 ? k.name : k.plural).toLowerCase()}, ${STATE[k.piece ? "kept" : k.state].toLowerCase()}${gaps ? `, ${n(gaps)} ${gaps === 1 ? "gap" : "gaps"} about ${k.count === 1 ? "it" : "them"}` : ""}`, y0 = y + (h - k.named.length * 18) / 2;
    return `<a class="om-node is-${esc(k.state)}" href="${esc(opensAt(ont, href, k.kind))}" aria-label="${esc(cap(said))}" data-k="${esc(k.kind)}" aria-controls="om-pick-${esc(k.kind)}"><rect class="om-node-b" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>${nodeMark(k.kind, x + 6, y + (h - 24) / 2)}${k.named.map((w, i) => `<text x="${x + 39}" y="${y0 + 13.5 + i * 18}" class="om-node-t">${esc(w)}</text>`).join("")}${gaps ? `<g class="om-node-g"><rect x="${x + w - 14}" y="${y - 9}" width="22" height="18" rx="9"/><text x="${x + w - 3}" y="${y + 4}">${n(gaps)}</text></g>` : ""}<title>${esc(k.means)}</title></a>`;
  }).join("");
  // never drawn larger than it is: two boxes stand in the middle at the size they have on a full map
  return `<svg class="om-graph" width="${wide}" height="${H}" viewBox="${from} 0 ${wide} ${H}" role="group" aria-label="How the things in your business connect"><g aria-hidden="true">${edges}${words}</g>${nodes}</svg>`;
}

const FEW = 5, WORTH = { customer: "spend_usd", item: "sales_usd", supplier: "spend_usd" };
/** A few of a kind, by name: the biggest where this person may see what decides that, else the newest. */
function fewOf(ont, kind, href) {
  const k = ont.kinds[kind], xs = ont.things(kind), by = WORTH[kind], open = (x) => (k.piece || x._key == null ? esc(x._title) : `<a href="${esc(href({ thing: kind, key: x._key }))}">${esc(x._title)}</a>`);
  const few = by && !hides(ont, kind, by) ? [...xs].sort((p, q) => (q[by] ?? 0) - (p[by] ?? 0)) : DATED[kind] ? newest(xs, DATED[kind]) : xs;
  return few.slice(0, FEW).filter((x) => x._title != null).map(open);
}
/** A kind's fields as a person reads them. One that is always empty (AMOUNTS: no amount to order is given) is not among them. */
const fieldsOf = (props) => Object.entries(props).filter(([p]) => AMOUNTS.on || p !== "order_qty");
/** The sign beside a field: words, a number, a day, or a yes and no. */
const SIGN = { text: "text", number: "number", date: "calendar", "yes/no": "tick" }, SIX = 8;
const fieldRow = (ont, kind, [p, f]) => `<li title="${esc(echoes(p, f) ? "" : f.means ?? "")}"><i class="om-sign">${glyph(SIGN[f.type] ?? "text")}</i>${esc((ont.kinds[kind].own ? null : wordFor(kind, p)) ?? propSaid(p))}${hides(ont, kind, p) ? ` ${HIDDEN}` : ""}</li>`;
/** What a box is, once it is pressed, beside the drawing: the files it is from, what is kept on each, what it is joined to in words, a few of it by name, and what is missing about it. */
function picked(ont, d, k, href, gaps, from = []) {
  const def = ont.kinds[k.kind], seen = new Set(), few = fewOf(ont, k.kind, href), used = new Map(d.links.map((l) => [l.link, l.pairs])), fields = def.piece ? [] : fieldsOf(ont.propertiesOf(k.kind)), all = countOf(ont, k.kind);
  const joined = ont.linksOf(k.kind).filter((l) => used.get(l.link) > 0 && l.to !== k.kind && ont.kinds[l.to] && !hides(ont, l.to) && !seen.has(l.link) && seen.add(l.link))
    .map((l) => `<li><button type="button" data-pick-go="${esc(l.to)}">${kindTile(l.to, "s")}<span>${esc(def.piece || !ont.kinds[l.to].piece || !l.back ? `${leads(def, l.says)} ${/^has /.test(l.says) ? "" : l.many === "many" ? ont.kinds[l.to].plural.toLowerCase() : one(ont.kinds[l.to])}`.trim() : `is on ${ont.kinds[l.to].plural.toLowerCase()}`)}</span></button><span class="om-pick-n">${n(used.get(l.link))}</span></li>`);
  const part = (label, count, body, cls = "") => `<section${cls ? ` class="${cls}"` : ""}><h3>${label}${count == null ? "" : ` <span class="om-pick-n">(${n(count)})</span>`}</h3>${body}</section>`;
  const open = all === 1 || def.piece ? "Open it" : `Open all ${n(all)}`;
  return `<section class="om-pick" id="om-pick-${esc(k.kind)}" data-pick="${esc(k.kind)}" aria-label="${esc(cap(k.plural))}" hidden><header>${kindTile(k.kind, "m")}<div><h2>${esc(cap(k.plural))}</h2><p class="om-pick-n">${n(all)}${linesSaid(ont, k.kind)}</p></div><button class="om-pick-x" type="button" data-pick-close aria-label="Close">${glyph("x")}</button></header>`
    + (from.length ? part("From", null, `<p class="om-tags">${from.slice(0, 3).map((f) => fileTag(f)).join("")}${from.length > 3 ? `<a class="om-tag-f" href="${esc(href({ files: 1 }))}">${n(from.length - 3)} more</a>` : ""}</p>`, "om-pick-f") : "")
    + (gaps.length ? part("What's missing", gaps.length, `<ul>${gaps.map((g) => `<li><button type="button" data-pick-gap="${esc(g.id)}">${esc(g.title)}</button></li>`).join("")}</ul>`) : "")
    + (!fields.length ? "" : part(`On each ${esc(def.name.toLowerCase())}`, fields.length, `<ul class="om-fields">${fields.slice(0, SIX).map((f) => fieldRow(ont, k.kind, f)).join("")}</ul>${fields.length > SIX ? `<details class="om-more-f"><summary>${n(fields.length - SIX)} more</summary><ul class="om-fields">${fields.slice(SIX).map((f) => fieldRow(ont, k.kind, f)).join("")}</ul></details>` : ""}`))
    + (joined.length ? part(`Each ${esc(def.name.toLowerCase())}`, joined.length, `<ul class="om-joined">${joined.join("")}</ul>`) : "")
    + (few.length ? part("Some of them", null, `<ul>${few.map((x) => `<li>${x}</li>`).join("")}</ul>`) : "")
    + `<footer><a href="${esc(opensAt(ont, href, k.kind))}">${open}${glyph("go")}</a></footer></section>`;
}
/** A file by its name, as the link to it in Files. */
const fileTag = (f) => `<a class="om-tag-f" href="${esc(f.href)}" title="${esc(f.name)}">${glyph("list")}<span>${esc(f.name)}</span></a>`;
/** The drawing's own controls. */
const ZOOM = `<div class="om-zoom">${[["fit", "fit", "Fit"], ["out", "zoom_out", "Zoom out"], ["in", "zoom_in", "Zoom in"]].map(([k, g, said]) => `<button type="button" data-zoom="${k}" aria-label="${said}" title="${said}">${glyph(g)}</button>`).join("")}</div>`;

const MAPPED = "Your map";
/**
 * The business at a glance: every kind down the side, the drawing of how they connect, and under it what is built on it
 * (software: [{ name, href, reads: [kind], says }]; mine: is it the owner who looks, or somebody it is opened to; opens: whether software can be opened to anybody else, and where it can't nobody is told it may) beside what isn't on the map yet. more: what the caller draws below, and acts: its buttons. older: the lists that
 * software drawn here keeps now: one list is one box, the live one, and the older copy stays in the names down the side.
 */
export function mapScreen(plain, { built: kept = [], older = [], gaps = [], href = () => "#", more = "", software = null, acts = "", build = null, mine = true, opens = false, title = MAPPED, said = null, top = "", next = "", files = [] } = {}) {
  const ont = withBuilt(plain, kept), about = Map.groupBy(gaps.filter((g) => g.about?.kind && Object.hasOwn(ont.kinds, g.about.kind)), (g) => g.about.kind);
  const d = ont.describe(), onDrawing = { ...d, kinds: d.kinds.filter((k) => !older.includes(k.kind)) }, empty = d.kinds.filter((k) => !k.count && k.state === "waiting" && !k.piece && !ont.kinds[k.kind].gave && !listed(ont, k.kind));
  const built = software && (mine || opens || software.length) && `<section class="ws-card om-soft"><header class="ws-card-h"><h2 class="ws-label">Built on it${software.length ? ` <span class="om-count">${n(software.length)}</span>` : ""}</h2>${build ? `<a class="ws-btn" href="${esc(build)}">Build something</a>` : ""}</header>${software.length
    ? `<ul class="om-soft-l">${software.map((x) => `<li><a href="${esc(x.href)}" data-reads="${esc(x.reads.join(" "))}"><span class="om-soft-n">${esc(x.name)}</span><span class="om-soft-k">${x.reads.filter((k) => ont.kinds[k]).map((k) => `<span title="${esc(cap(ont.kinds[k].plural))}">${kindTile(k, "s")}</span>`).join("")}</span></a></li>`).join("")}</ul>`
    : `<p class="om-soft-e">${mine ? "Nothing yet. Say what's missing in your business, and it's built on this map." : "Nothing here is open to you yet. What the owner turns on for you shows here."}</p>`}</section>`;
  const missing = empty.length ? `<section class="ws-card om-gaps"><header class="ws-card-h"><h2 class="ws-label">Not on your map yet <span class="om-count">${n(empty.length)}</span></h2></header><ul class="om-gaps-l">${empty.map((k) =>
    `<li><a class="om-gap is-${esc(k.state)}" href="${esc(href({ thing: k.kind }))}" title="${esc(k.needs ? `Needs ${k.needs}.` : k.means)}">${kindTile(k.kind, "s")}<span class="om-gap-t">${esc(cap(k.plural))}</span><span class="om-gap-s">${esc(STATE[k.state])}</span></a></li>`).join("")}</ul></section>` : "";
  const head = `${systemLine("poneglyph")}<header class="ws-tool-h om-home-h"><div><h1 class="ws-tool-t">${esc(title)}</h1><p class="ws-tool-w">${said ? esc(said) : `${ont.asOf ? `From your own files, up to ${dayShort(ont.asOf, ont.asOf)}.` : "From your own files."}${mine || opens || software?.length ? " Everything built for you stands on this." : ""}`}</p></div>${acts ? `<div class="ws-actions">${acts}</div>` : ""}</header>`;
  const first = Boolean(said || title !== MAPPED), aside = first && next ? `<div class="om-next">${next}</div>` : "";
  const kinds = `<section class="om-canvas${aside ? " has-next" : ""}" aria-label="Everything on your map"><div class="om-graph-w">${graph(ont, onDrawing, href, about)}</div>${ZOOM}${onDrawing.kinds.filter((k) => k.count > 0).map((k) => picked(ont, d, k, href, about.get(k.kind) ?? [], files.filter((f) => f.kinds?.includes(k.kind)))).join("")}${aside}</section>`;
  const under = (built || missing ? `<div class="om-under">${built || ""}${missing}</div>` : "") + (more ? `<div class="om-more">${more}</div>` : "");
  // the kinds and how they connect fill the window; by name, where names are joined, with what is missing beside it, stands under them.
  // on a new client's first look the heading stands first, and what is missing is beside the first drawing: seen, with Build it, before anything is scrolled
  // by name stands on the map of later, and not on the first look: one drawing there, and the thing to press beside it
  const runs = aside ? null : moneyMap(ont, { gaps }), names = runs ? `<div class="om-top">${moneyMapHtml(runs, ont, { href, next })}</div>` : aside ? "" : next;
  return `<div class="om om-home">${sideNav(ont, { href, here: null, files })}<div class="om-main">${first ? `<div class="om-below">${head}${top}</div>` : top ? `<div class="om-below is-news">${top}</div>` : ""}${kinds}<div class="om-below">${first ? "" : head}${names}${under}</div></div></div>`;
}

/** "What it is: its what it is" tells nobody anything: a column of their own that nobody has described is its name and no more. */
const echoes = (p, f) => new RegExp(`^its ${p.replace(/_/g, " ").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?: \\([^)]*\\))?$`, "i").test(f.means ?? "");

/** One kind of thing: what it is, its properties (key and title marked), its actions, and its links. */
export function thingScreen(ont, kind, { href = () => "#", list = 0, add = null, acts: buttons = "", top = "", all = false, sort = null, files = [] } = {}) {
  const d = ont.describe(), x = d.kinds.find((k) => k.kind === kind), { K, P, L } = on(ont), def = K[kind];
  const sample = ont.things(kind)[0] ?? null;
  // what else stands on the invoices these lines are from, so the count here and the one of the file can be held beside each other
  const others = kind === "order_line" ? ont.back?.(kind) ?? [] : [], beside = besideSaid(others);
  const keyProp = def.keyProp ?? Object.keys(P(kind))[0];
  const props = fieldsOf(P(kind)).map(([p, f]) => `<li><span class="om-type">${esc(TYPE[f.type] ?? f.type)}</span><span class="om-prop">${esc((def.own ? null : wordFor(kind, p)) ?? propSaid(p))}${p === keyProp ? ' <span class="om-tag">Names it</span>' : ""}</span><span class="om-means">${esc(echoes(p, f) ? "" : f.means)}${f.unit && f.unit !== "count" ? ` (${esc(f.unit)})` : ""}${hides(ont, kind, p) ? ` ${HIDDEN}` : ""}</span></li>`).join("");
  const mine = takes(ont, kind), near = L(kind).filter((l) => !hides(ont, l.to));
  const acts = mine.map((a) => `<li><p class="om-prop">${esc(cap(a.action.replace(/_/g, " ")))}</p><p class="om-means">${esc(a.means)} ${a.writes === "draft" ? "Kept as a draft." : "Kept in Hubris."}</p></li>`).join("");
  const links = near.map((l) => { const pairs = d.links.find((y) => y.link === l.link)?.pairs ?? 0; return `<li><a href="${esc(href({ thing: l.to }))}">${kindTile(l.to, "s")}<span class="om-prop">${esc(cap(leads(def, l.says)))} ${esc(l.many === "many" ? K[l.to].plural.toLowerCase() : one(K[l.to]))}</span><span class="ws-num">${n(pairs)}</span></a></li>`; }).join("");
  const panel = (label, count, body) => `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${esc(label)} <span class="om-count">${count}</span></h2></header>${body}</section>`;
  const from = files.filter((f) => f.kinds?.includes(kind)), means = `<p class="ws-tool-w om-thing-m">${esc(def.means)}${x.needs ? ` It needs ${esc(x.needs)}.` : ""}${beside && !x.count ? ` Your invoices also have ${esc(beside)}, which ${others.length === 1 ? "is" : "are"} not counted here.` : ""}</p>`;
  return `<div class="om om-kind">${sideNav(ont, { href, here: kind, files })}<div class="om-main">`
    + `<header class="om-strip">${kindTile(kind)}<h1 class="ws-tool-t">${esc(cap(def.plural))}</h1><p class="om-card-n">${n(countOf(ont, kind))}${linesSaid(ont, kind)}</p>${beside && x.count ? `<p class="om-strip-b">${esc(cap(beside))} on your invoices ${others.length === 1 ? "is" : "are"} not counted here</p>` : ""}<p class="om-strip-f">${from.length ? `From ${from.slice(0, 2).map(fileTag).join("")}${from.length > 2 ? `<a class="om-tag-f" href="${esc(href({ files: 1 }))}">${n(from.length - 2)} more</a>` : ""}` : esc(STATE[x.state])}</p>${buttons && x.count ? `<div class="ws-actions om-obj-acts">${moreOf(buttons)}${buttons}</div>` : ""}</header>`
    + (x.count ? "" : means)
    + (buttons && !x.count ? `<div class="ws-actions om-obj-acts">${moreOf(buttons)}${buttons}</div>` : "")
    + (add ? add(kind, ont) : "")
    + (list || all ? everyOne(ont, kind, { href, list, all, sort }) : "")
    + top + (x.count ? means : "")
    // with a list above it, what the kind is made of waits for a press; with nothing in it yet, it is the page
    + `${list && x.count ? `<details class="om-made"><summary>What Hubris keeps on each one, and what it connects to</summary>` : ""}<div class="om-panels">${panel("Fields", fieldsOf(P(kind)).length, `<ul class="om-list">${props}</ul>`)}<div>${panel("Actions", mine.length, `<ul class="om-list">${acts}</ul>`)}${panel("Links", near.length, `<ul class="om-list om-links">${links}</ul>`)}</div></div>${list && x.count ? "</details>" : ""}</div></div>`;
}

/** Two counts of days nobody says as a number: no days to pay in, and a silence that hasn't reached what is usual for them. */
const NOT_COUNTED = { terms_days: (v) => (v === 0 ? "Due on receipt" : null), days_past_usual: (v) => (v <= 0 ? "Not past it" : null) };
/** An amount of theirs with no sign on it is still money, so "1,875.5" is said "1,875.50". */
const inCents = (v, p) => !Number.isInteger(v) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 && /(?:^|_)(?:amount|price|cost|total|quoted|deposit|balance|value)(?:_|$)/.test(String(p ?? ""));
/** "3 gal" as their sheet has it, where the name of the column doesn't say the unit itself. A count is its number alone. */
const withUnit = (v, p, f) => (!f?.unit || ["count", "number"].includes(f.unit) || f.unit.length > 12 || ` ${propSaid(p)} `.toLowerCase().includes(` ${f.unit.toLowerCase().replace(/s$/, "")}`) ? n(v) : `${n(v)} ${f.unit}`);
const shownValue = (v, f, p = null) => {
  if (v == null || v === "") return '<span class="ws-none">No value</span>';
  const said = typeof v === "number" && f?.unit === "days" ? NOT_COUNTED[p]?.(v) : null;
  if (said) return said;
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (typeof v === "number") return esc(f?.unit === "$" ? priceSaid(v) : f?.unit === "%" ? `${v}%` : f?.unit === "days" ? plural(v, "day") : !f?.unit && inCents(v, p) ? v.toLocaleString("en-US", { minimumFractionDigits: 2 }) : withUnit(v, p, f));
  if (f?.type === "date" && ISO_DAY.test(v)) return esc(dayShort(v));
  // an email address has no space to break at, so in a narrow table it may break before its @ and not be cut
  return /^\S+@\S+\.\S+$/.test(v) ? esc(v).replace("@", "<wbr>@") : esc(v);
};
/** A link's words before the name of what it leads to. A column's own word ("Compound", "Bolt") is no way to say it: that line names one. "bought from", "is for", "has" and "runs" are. */
const leads = (def, says) => (!def?.own || /^(?:has|is|was)\b|\b(?:by|to|for|from|with|on|at|of|in|as)$|\p{L}{2,}(?:ed|[^s]s)$/u.test(says) ? says : "names");
/** What stands in one box of a thing, a day with the time its box said, and where nothing does, what their sheet wrote there that is no day or number: “ASAP”. */
const boxSaid = (x, p, f, q = null) => { const words = wordsIn(x, p), at = timeSaid(withTime(x, p)); return words ? `“${esc(words)}”` : `${shownValue(x[p], f, q)}${at ? `, ${esc(at)}` : ""}`; };
/** The columns a linked table of each kind shows, the one that names it first. */
const COLUMNS = {
  customer: ["account", "orders", "last_order", "days_since_order", "spend_usd"], item: ["item", "units", "sales_usd", "last_price_usd"],
  price: ["item", "unit_price_usd", "from", "current"], order: ["order", "date", "total_usd", "open"],
  order_line: ["item", "date", "qty", "amount_usd"], return: ["item", "date", "qty", "amount_usd"], payment: ["order", "paid", "amount_usd", "days_after_due"],
  supplier: ["supplier", "items", "spend_usd", "lead_days"], supplier_bill: ["item", "date", "unit_cost_usd", "amount_usd"],
  stock: ["item", "on_hand", "days_left"], purchase_order: ["po", "item", "ordered", "received"], answer: ["said", "about", "date", "until"], correction: ["paper", "wrong", "item", "fixed"],
  agreed_price: ["item", "unit_price_usd", "from", "to"], quote: ["quote", "date", "total_usd", "status"], quote_line: ["what", "qty", "unit_price_usd", "amount_usd"],
  job: ["job", "what", "due", "status"], material: ["item", "qty_per", "unit_cost_usd", "made"],
};
/** The day a thing of a dated kind happened, or starts: its table reads newest first. */
const DATED = { order: "date", order_line: "date", return: "date", price: "from", agreed_price: "from", payment: "paid", quote: "date", answer: "date", correction: "date", job: "due", supplier_bill: "date", purchase_order: "ordered" };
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
function thingsTable(ont, kind, cols, things, { href, links = {}, sorts = null }) {
  const pf = ont.propertiesOf(kind);
  const cell = (y, c) => {
    if (hides(ont, kind, c, y)) return HIDDEN;
    const to = links[c] && y[c] != null ? ont.get(links[c], y[c]) : null;
    return to ? `<a href="${esc(href({ thing: links[c], key: to._key }))}">${boxSaid(y, c, pf[c], c)}</a>` : boxSaid(y, c, pf[c], c);
  };
  // what somebody wrote runs on to a second line rather than off the side of the table
  const long = (c) => things.some((y) => String(y[c] ?? "").length > 28);
  return table(cols.map((c, i) => ({ said: wordFor(kind, c) ?? propSaid(c), ...(sorts?.(c) ?? {}), names: i === 0, cls: pf[c]?.type === "number" ? "ws-num" : i && pf[c]?.type === "text" ? `om-name${long(c) ? " om-long" : ""}` : "" })),
    things.map((y) => cols.map((c, i) => (i === 0 ? `<a href="${esc(href({ thing: kind, key: y._key }))}">${boxSaid(y, c, pf[c])}</a>` : cell(y, c)))));
}
/** Every thing of one kind in the order its page lists them (a download's too), and what that order is: when, the day it is newest first by, or by, the dollar column it is biggest first by. */
export function everyOf(ont, kind) {
  const things = ont.things(kind), pf = ont.propertiesOf(kind), when = DATED[kind];
  const by = when ? null : tableColumns(ont, kind).find((c) => !hides(ont, kind, c) && pf[c]?.unit === "$");
  return { when, by, rows: when ? newest(things, when) : by ? [...things].sort((a, b) => (Number(b[by]) || 0) - (Number(a[by]) || 0)) : things };
}
/**
 * Every thing of one kind as a table (the object explorer's list), each row opening its own page: newest first where the
 * kind is dated, else biggest first by the first dollar column the table shows, else as the files give them. At most
 * `list` rows, or with `all` every one, to MOST.
 */
function everyOne(ont, kind, { href, list, all = false, sort = null }) {
  const { K, P } = on(ont), pf = P(kind), asked = sort && pf[sort.by] && !hides(ont, kind, sort.by) ? sort : null, kept = everyOf(ont, kind), def = K[kind];
  const { when, by } = asked ? { when: null, by: null } : kept, things = asked ? sortedBy(kept.rows, asked, pf) : kept.rows;
  if (!things.length) return "";
  // a list of every order or bill says whose each one is; on that customer's or supplier's own page it would only repeat
  const [first, ...rest] = listColumns(ont, kind, Infinity), side = def.own || rest.includes(OTHER[kind]?.[0]) ? null : OTHER[kind];
  const full = [first, ...(side ? [side[0]] : []), ...rest], every = full.filter((c) => !hides(ont, kind, c)), cols = def.own && !all ? every.slice(0, OWN_COLUMNS) : every, wider = every.length - cols.length, links = side && !hides(ont, side[1]) ? { [side[0]]: side[1] } : {};
  // a column left out for who is looking is named, so a price list with no prices on it never reads as broken
  const gone = full.filter((c) => hides(ont, kind, c)).map((c) => wordFor(kind, c) ?? propSaid(c)), note = gone.length ? `<p class="ow-reach">Hidden for your role: ${esc(gone.join(", "))}.</p>` : "";
  const shown = Math.min(things.length, all ? MOST : list);
  const order = asked ? { sort: asked.by, ...(asked.down ? { down: 1 } : {}) } : {}, more = all ? null : href({ thing: kind, all: 1, ...order });
  // a press on a column's name puts the whole list in its order, and a second press turns it over
  const sorts = (c) => { const now = asked?.by === c ? asked : !asked && (when === c || by === c) ? { down: true } : null, down = now ? !now.down : pf[c]?.type !== "text"; return { sort: href({ thing: kind, ...(all ? { all: 1 } : {}), sort: c, ...(down ? { down: 1 } : {}) }), ...(now ? { sorted: now.down ? "descending" : "ascending" } : {}) }; };
  return `<section class="ws-card om-every${all ? " om-all" : ""}"><header class="ws-card-h"><h2 class="ws-label">Every ${esc(def.name.toLowerCase())}${linesSaid(ont, kind) ? " line" : ""} <span class="om-count">${n(things.length)}</span></h2>${things.length > shown || when ? howMany(things.length, shown, when ? (kind === "job" ? "latest due first" : "newest first") : asked ? `by ${(wordFor(kind, asked.by) ?? propSaid(asked.by)).toLowerCase()}` : by ? `by ${propSaid(by).toLowerCase()}` : "", more) : ""}</header>${note}`
    + `${thingsTable(ont, kind, cols, things.slice(0, shown), { href, links, sorts })}${wider ? `<p class="om-cols"><a href="${esc(more)}">${wider === 1 ? "1 more column" : `${wider} more columns`}</a></p>` : ""}</section>`;
}
/** The lines of their invoices that are not something bought, by what each is (lib/orders.js), counted in words: "40 fees and 1 return". "" where there are none. */
const BESIDE = [["charge", "fee", "fees"], ["back", "return", "returns"], ["off", "discount or credit", "discounts or credits"], ["deposit", "deposit", "deposits"], ["none", "line at no charge", "lines at no charge"]];
export function besideSaid(lines) {
  const of = (is) => lines.filter((l) => (l._is === "less" ? "off" : l._is) === is).length, said = BESIDE.map(([is, ...called]) => [of(is), called]).filter(([k]) => k).map(([k, called]) => `${n(k)} ${called[k === 1 ? 0 : 1]}`);
  return said.length < 2 ? said.join("") : `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`;
}
/** A kind's rows in the order of one of its columns, the ones with nothing there always last. */
function sortedBy(rows, { by, down }, pf) {
  const way = down ? -1 : 1, none = (v) => v == null || v === "", num = pf[by].type === "number";
  return [...rows].sort((a, b) => (none(a[by]) - none(b[by])) || (none(a[by]) ? 0 : way * (num ? a[by] - b[by] : String(a[by]).localeCompare(String(b[by]), "en", { numeric: true, sensitivity: "base" }))));
}
/** What the full list of a kind shows, where that is more than a table on another thing's page has room for. */
const LISTED = {
  customer: ["account", "orders", "last_order", "days_since_order", "spend_usd", "open_usd", "days_to_pay"], order: ["order", "date", "lines", "total_usd", "due", "paid", "left_usd"],
  item: ["item", "code", "units", "sales_usd", "last_sold", "last_price_usd", "last_cost_usd"], supplier: ["supplier", "items", "bills", "spend_usd", "last_bill", "lead_days"],
  order_line: ["item", "date", "order", "qty", "unit_price_usd", "amount_usd"], stock: ["item", "on_hand", "counted_on", "days_left"],
};
const listColumns = (ont, kind, most) => { const pf = ont.propertiesOf(kind), cols = (LISTED[kind] ?? []).filter((c) => pf[c]); return cols.length ? cols : tableColumns(ont, kind, most); };
/** At most this many columns of a business's own kind: past it a table is a sheet, and the rest are a press away, each table saying how many. */
const OWN_COLUMNS = 8;
/** And beside a thing's own details, this many. */
const BESIDE_IT = 5;
/**
 * The columns a table of a kind shows. A business's own: what names each one, then its days, then where it stands (a
 * property with set answers, a yes or no, or one called status or state), then the rest as the owner set them out.
 */
function tableColumns(ont, kind, most = OWN_COLUMNS) {
  const def = ont.kinds[kind], pf = ont.propertiesOf(kind), all = Object.keys(pf);
  if (COLUMNS[kind]) return COLUMNS[kind];
  const names = [def.keyProp, def.titleProp], stands = (p) => def.choices?.[p] || pf[p].type === "yes/no" || /(^|_)(status|state|condition)$/.test(p);
  const at = (p) => (p === names[0] ? 0 : p === names[1] ? 1 : pf[p].type === "date" ? 2 : stands(p) ? 3 : 4);
  return [...all].sort((a, b) => at(a) - at(b)).slice(0, most);
}
/** Who is on the other side of each kind: the customer, or the supplier. An item's page and a list of every one name them. */
const OTHER = { order: ["account", "customer"], payment: ["account", "customer"], quote: ["account", "customer"], order_line: ["account", "customer"], return: ["account", "customer"], price: ["account", "customer"], agreed_price: ["account", "customer"], quote_line: ["account", "customer"], answer: ["account", "customer"], job: ["account", "customer"],
  supplier_bill: ["supplier", "supplier"], purchase_order: ["supplier", "supplier"], stock: ["supplier", "supplier"], material: ["made", "item"] };
/** The property of a linked kind that names the page's own thing, so says the same on every row. */
const NAMES = { customer: "account", item: "item", supplier: "supplier", order: "order" };
/**
 * A linked table's columns on one thing's page: { cols, links }. A column that only repeats the page's own thing gives
 * way to the other side, which opens its own page; the first column left still opens the row's own thing.
 */
function linkedColumns(ont, kind, l) {
  let cols = tableColumns(ont, l.to, Infinity).filter((c) => !hides(ont, l.to, c)), links = {};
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

/** An item's code and its words, whichever its title leaves out: " WRS-34 · Wire rope sling". */
const alsoSaid = (x) => { const same = (a) => String(a ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""); return [x.code, x._desc].filter((v) => v && same(v) !== same(x._title)).map((v, i) => `${i ? " · " : " "}${v}`).join(""); };

/**
 * One thing's own page (the object view): its properties and where it comes from (the file and lines it rests on),
 * its actions as buttons (greyed out with the guardrail's words when refused), and every kind of thing linked to it,
 * each a small table that opens the linked thing. under: what stands below its details.
 */
export function objectScreen(ont, kind, key, { href = () => "#", rows = 8, actions = null, top = "", under = "", instead = [], all = null, older = {}, files = [] } = {}) {
  const { K, P, L } = on(ont), def = K[kind], x = ont.get(kind, key);
  if (!x) return `<div class="om"><div class="om-main"><p class="ws-empty">No ${esc(def.name.toLowerCase())} "${esc(key)}" in your business.</p></div></div>`;
  const nameOf = (p) => (def.own ? null : wordFor(kind, p)) ?? propSaid(p);
  const head = `<header class="om-thing-h">${kindTile(kind, "l")}<div><h1 class="ws-tool-t">${esc(x._title)}</h1><p class="om-card-n">${esc(kind === "order" ? { credit: "Credit", fee: "Charge" }[x._is] ?? def.name : def.name)}${kind === "item" ? esc(alsoSaid(x)) : ""}${x._cite?.file ? ` · <a href="${esc(href({ thing: kind, key: x._key, trail: 1 }))}">Follow it from your files to Today</a>` : ""}</p></div></header>`;
  const linkedTable = (l, full = false) => {
    const every = linkedColumns(ont, kind, l), { links } = every, pf = P(l.to), old = Object.hasOwn(older, l.to) ? older[l.to] : null;
    // beside the thing's own details there is room for a few columns: the rest are a press away, and none is cut at the side
    const cols = full ? every.cols : every.cols.slice(0, BESIDE_IT), left = every.cols.length - cols.length;
    // newest first, by the day it happened or the first date the table shows
    const when = DATED[l.to] && !hides(ont, l.to, DATED[l.to]) ? DATED[l.to] : cols.find((c) => pf[c]?.type === "date");
    const linked = ont.linked(x, l.link), things = when ? newest(linked, when) : linked;
    if (!things.length || !cols.length) return "";
    const shown = Math.min(things.length, full ? MOST : rows), papers = PAPER[l.to] ? new Set(things.map((t) => PAPER[l.to](t).join("|"))).size : things.length,
      // one bill is as many lines as it has items, and the table is of its lines
      what = things.length > papers ? `${K[l.to].name.toLowerCase()} lines` : l.many === "many" ? K[l.to].plural.toLowerCase() : one(K[l.to]);
    const body = thingsTable(ont, l.to, cols, things.slice(0, shown), { href, links }) + (left ? `<p class="om-cols"><a href="${esc(href({ thing: kind, key: x._key, all: l.link }))}">${left === 1 ? "1 more column" : `${left} more columns`}</a></p>` : "");
    return `<section class="ws-card${full ? " om-all" : ""}"${old ? " data-older" : ""}><header class="ws-card-h"><h2 class="ws-label om-linked">${kindTile(l.to, "s")}${esc(cap(leads(def, l.says)))} ${esc(what)}${old && !old.newer ? ", the older list" : ""} <span class="om-count">${n(things.length)}</span></h2>${things.length > shown ? howMany(things.length, shown, when ? "newest first" : "", full ? null : href({ thing: kind, key: x._key, all: l.link })) : ""}</header>`
      + (old ? `<p class="om-older">${old.html}</p>` : "") + (old?.now && !full ? `<details class="om-older-d"><summary>See how it was</summary>${body}</details>` : body) + `</section>`;
  };
  // one linked table in full, on its own
  const whole = all ? L(kind).find((l) => l.link === all && !hides(ont, l.to)) : null, inFull = whole ? linkedTable(whole, true) : "";
  if (inFull) return `<div class="om">${sideNav(ont, { href, here: kind, files })}<div class="om-main">${trail(href, [[cap(def.plural), { thing: kind }], [x._title, { thing: kind, key: x._key }], [cap(K[whole.to].plural)]])}${head}<div class="om-in-full">${inFull}</div></div></div>`;
  const without = { none: 0, hidden: 0 };
  const props = fieldsOf(P(kind)).map(([p, f]) => {
    const not = hides(ont, kind, p, x) ? "hidden" : (x[p] == null || x[p] === "") && !wordsIn(x, p) ? "none" : "";
    if (not) without[not] += 1;
    return `<div${not ? ' class="is-without"' : ""}><dt>${esc(p === "days_past_usual" && x.usual_gap_days == null && x[p] != null ? "Past the longest they had gone" : nameOf(p))}</dt><dd>${not === "hidden" ? HIDDEN : boxSaid(x, p, f, p)}</dd></div>`;
  }).join("");
  const folded = [without.none ? `${without.none} with no value` : "", without.hidden ? `${without.hidden} hidden for your role` : ""].filter(Boolean).join(", ");
  const linked = L(kind).filter((l) => !instead.includes(l.link)).map((l) => linkedTable(l)).join("");
  // the owner app draws its own (lib/owner_business.js actionForms): each a form the owner fills and keeps
  const acts = actions ? actions(kind, x, ont) : takes(ont, kind).map((a) => {
    const refused = ACTIONS[a.action].guard?.(x) ?? null;
    return `<button type="button" class="ws-btn" data-action="${esc(a.action)}" data-kind="${esc(kind)}" data-key="${esc(x._key)}"${refused ? ` disabled title="${esc(refused)}"` : ""}>${esc(cap(a.action.replace(/_/g, " ")))}</button>`;
  }).join("");
  const cite = x._cite ?? {}, typed = cite.file === "entered in Hubris", src = typed ? { lines: [] } : ont.source(x);
  const from = typed ? `${cite.lines?.length ? `${esc(cite.sheet ?? "Your sheet")}, line ${esc(cite.lines[0])}${cite.day ? ", brought in" : ""}` : "Entered in Hubris"}${cite.day ? ` on ${esc(dayShort(cite.day))}` : ""}${cite.by === "proposal" ? ", from a proposal of your AI's that you said yes to" : ""}.`
    : cite.file ? `${esc(cite.file)}${cite.lines?.length ? `, line${cite.lines.length > 1 ? "s" : ""} ${esc(cite.lines.join(", "))}` : ""}.` : "Worked out from your files.";
  // what their AI gave of it, by the field: words, amounts and days alike, until someone changes that one
  const gave = (x._ai ?? []).filter((p) => x[p] != null && x[p] !== "" && Object.hasOwn(ont.propertiesOf(kind), p) && !ont.hides?.(kind, p));
  const byAi = gave.length ? `<p class="by-ai-w" data-ai-gave>Your AI gave the ${esc(gave.map((p) => nameOf(p).toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1"))}. Change one and it is yours.</p>` : "";
  return `<div class="om">${sideNav(ont, { href, here: kind, files })}`
    + `<div class="om-main">${trail(href, [[cap(def.plural), { thing: kind }], [x._title]])}${head}`
    + (acts ? `<div class="ws-actions om-obj-acts">${moreOf(acts)}${acts}</div>` : "")
    + top
    + `<div class="om-panels om-obj"><div><section class="ws-card om-facts">${folded ? foldBox("facts") : ""}<header class="ws-card-h"><h2 class="ws-label">Details</h2></header>${byAi}<dl class="ws-props">${props}</dl>${folded ? foldSaid("facts", folded) : ""}${src.lines.length ? "" : `<p class="om-from"><span class="ws-label">Comes from</span> ${from}</p>`}</section>${under}</div><div class="om-ties">${linked || '<p class="ws-empty">Nothing linked to it yet.</p>'}</div><div class="om-lines">${lineage(src)}</div></div></div></div>`;
}

const LINE_COLS = [["line", "Line", null], ["date", "Date", { type: "date" }], ["who", "Who", null], ["what", "What", null], ["qty", "Qty", null], ["unit_usd", "Each", { unit: "$" }], ["amount_usd", "Amount", { unit: "$" }]];
/** The owner's own file lines behind a thing, newest first, so every number on the page traces to where it came from. */
function lineage(src) {
  if (!src?.lines?.length) return "";
  // a column that reads the same on every line (the customer's own name on their page) says nothing: left out
  const cols = LINE_COLS.filter(([k]) => src.lines.some((l) => l[k] != null) && (k === "line" || src.lines.length < 2 || new Set(src.lines.map((l) => l[k])).size > 1));
  const cls = (k) => (k === "line" || k === "qty" || k.endsWith("_usd") ? "ws-num" : k === "what" ? "om-what" : "");
  const rows = [...src.lines].reverse().map((l) => cols.map((c) => (c[0] === "line" ? esc(l.file ? `${l.file}, ${l.line}` : l.line) : shownValue(l[c[0]], c[2]))));
  const more = src.of > src.lines.length ? ` <span class="ws-num">${esc(`the last ${src.lines.length} of ${n(src.of)} lines`)}</span>` : "";
  return `<section class="ws-card om-lineage">${foldBox("lines")}<header class="ws-card-h"><h2 class="ws-label">Where this comes from</h2><span class="om-card-n">${esc(cap(src.file))}${more}</span>${foldSaid("lines", "Show the lines")}</header>`
    + `${table(cols.map(([k, said]) => ({ said, cls: cls(k) })), rows)}</section>`;
}

