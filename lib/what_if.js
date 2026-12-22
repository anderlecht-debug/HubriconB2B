/**
 * Try a change first: a price or cost change worked out on the owner's own files before it is made (docs/build/ONTOLOGY.md,
 * "Try a change first"). The owner opens an item, a customer or a supplier on their map and says by what percent a price
 * or a cost would move; nothing is kept and nothing changes. The same on a built list of them: the change is on every
 * one the list shows, through its filters.
 *
 *   tryChange(ont, kind, key, { price, cost })   the change worked out: { ok, now, then, lines... } or { say }; key: one
 *                                                thing's, or a list of keys for the change on all of them together
 *   tryForm(kind, thing, asked, { open, many })  the form, for the thing's page; many: for a list, { n, sold, unsold, to }, to the
 *                                                list's own address
 *   tryCard(ont, kind, key, asked, { href, many })   the answer drawn above the thing's page, or above the list
 *
 * What it works out, and nothing more: the units of the last year in the files (fewer days where the files are shorter,
 * never scaled up), at the price each customer paid last and each item's last cost, before and after the change. It does
 * not guess how customers would take a new price. It says the point where the change stops being worth it instead: the
 * share of those units that could be lost (or the extra that must be sold) for the owner to keep the same.
 *
 * What moves: a cost moves for the item, or for every item bought from the supplier, and for each item made from it (the
 * materials the owner entered). A price moves for the same items, or for everything the customer buys, except where a
 * customer has an agreed price that holds on the files' last day: that one is left as last paid, and is counted.
 *
 * Pure: no clock, no storage, no network.
 */
import { THINGS, fold } from "./ontology.js";

/** The days of the files a change is worked out on. */
export const TRY_DAYS = 365;
/** The kinds of thing a change can be tried on, and what may move on each. */
export const TRY_ON = { item: ["price", "cost"], supplier: ["cost", "price"], customer: ["price"] };
const LIMIT = { price: [-90, 200], cost: [-90, 200] };
const ROWS = 20;

const DAY = 86400000;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (x) => Math.round(x).toLocaleString("en-US");
const usd = (x) => `${x <= -0.5 ? "-" : ""}$${num(Math.abs(x))}`;
const each = (x) => (x == null ? '<span class="ws-none">No value</span>' : `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(x) < 1 ? 4 : 2 })}`);
const count = (k, one, many = `${one}s`) => `${num(k)} ${k === 1 ? one : many}`;
const pctSaid = (x) => `${Math.round(x * 100) / 100}%`;
/** A limit said to a tenth of a percent, always on the safe side of it: down for what may be lost, up for what is needed. */
const atMost = (x) => pctSaid(Math.floor(x * 10 + 1e-6) / 10), atLeast = (x) => pctSaid(Math.ceil(x * 10 - 1e-6) / 10);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const daySaid = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;

/** A percent as the owner typed it: "6", "6%", "-3.5". null when blank, NaN when it is not one. */
function percent(v) {
  const s = String(v ?? "").replace(/[%\s]/g, "");
  if (!s) return null;
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

export function tryChange(ont, kind, key, asked = {}) {
  const may = TRY_ON[kind];
  if (!may) return { say: "Open an item, a customer or a supplier to try a change on it." };
  const several = Array.isArray(key), some = [...new Set((several ? key : [key]).map((k) => ont.get(kind, k)).filter(Boolean))], on = new Set(some.map((x) => x._key)), these = some.length > 1;
  const one = THINGS[kind].name.toLowerCase(), many = THINGS[kind].plural.toLowerCase();
  if (!some.length) return { say: several ? `There are no ${many} on this list now, so there is nothing to try a change on.` : `That ${one} isn't in your files.` };
  const move = {};
  for (const what of ["price", "cost"]) {
    const v = may.includes(what) ? percent(asked[what]) : null;
    const [lo, hi] = LIMIT[what];
    if (v != null && !(v >= lo && v <= hi)) return { say: `Give the ${what} change as a percent from ${lo} to ${hi}, such as 5 or -3.` };
    move[what] = v ?? 0;
  }
  if (!move.price && !move.cost) return { say: "Say how much a price or a cost would change, as a percent." };

  const { costOf, shared } = costsOf(ont, kind, on, move.cost);
  const moving = (cost) => ont.things("item").filter((x) => cost(x._key).moves).map((x) => x._key);
  const touches = new Set(moving(costOf));
  const reached = move.cost ? touches : new Set();
  // a sold item's price moves for that item alone; a supplier's, or a material's, for all it goes into
  const sold = kind === "item" ? some.filter((x) => x.sold) : [], unsold = kind === "item" && sold.length < some.length;
  const priced = !sold.length ? touches : new Set([...sold.map((x) => x._key), ...(unsold ? moving(costsOf(ont, kind, new Set(some.filter((x) => !x.sold).map((x) => x._key)), 0).costOf) : [])]);
  const mayPrice = (k) => kind === "customer" || priced.has(k);

  const agreed = new Set();
  for (const a of ont.things("agreed_price")) {
    if (a.from > ont.asOf || (a.to && a.to < ont.asOf)) continue;
    const it = ont.linked(a, "agreed_item")[0];
    if (it) agreed.add(`${ont.same("customer", a.account)}\u0000${it._key}`);
  }

  // the last year's lines the change touches, by customer and item. What was paid is the line's amount, so a discount, a
  // free line, a credit and a price of part of a cent each count as they were
  const end = dayNo(ont.asOf), pairs = new Map();
  let first = end, noQty = 0;
  for (const l of ont.things("order_line")) {
    const d = dayNo(l.date);
    if (d < first) first = d;
    if (end - d >= TRY_DAYS) continue;
    const who = ont.same("customer", l.account);
    if (kind === "customer" && !on.has(who)) continue;
    const it = ont.linked(l, "line_item")[0];
    if (!it || !(mayPrice(it._key) || reached.has(it._key))) continue;
    if (!l.qty) { noQty += 1; continue; }
    const amount = l.amount_usd ?? (l.unit_price_usd ?? 0) * l.qty, qty = amount < 0 ? -Math.abs(l.qty) : l.qty;
    const k = `${who}\u0000${it._key}`;
    const p = pairs.get(k) ?? pairs.set(k, { who, name: l.account, item: it, units: 0, paid: 0, at: "", usd: 0, qty: 0 }).get(k);
    p.units += qty;
    if (amount) p.paid += qty;
    // the price it paid last: what its last day with a price came to, over the units
    if (amount > 0 && qty > 0 && l.date >= p.at) { if (l.date > p.at) Object.assign(p, { at: l.date, usd: 0, qty: 0 }); p.usd += amount; p.qty += qty; }
  }
  const all = [...pairs.values()].filter((p) => p.units > 0 && p.paid >= 0 && (p.paid === 0 || p.qty > 0));
  if (!all.length) return { say: noQty ? "Your files carry no quantity on these lines, so a change can't be worked out from them."
    : kind === "customer" ? `Nothing was sold to ${these ? "these customers" : "this customer"} in the last year of your files.`
    : sold.length ? `None of ${these ? "these" : "this"} was sold in the last year of your files.`
    : "This change would not move the cost of anything sold in the last year of your files. An item you make is linked by what it is made of, added on its own page, as long as it has no supplier bill of its own." };

  const rows = all.map((p) => {
    const c = costOf(p.item._key), price = p.paid ? p.usd / p.qty : 0;
    const fixed = agreed.has(`${p.who}\u0000${p.item._key}`), moved = Boolean(move.price) && p.paid > 0 && !fixed && mayPrice(p.item._key);
    return { ...p, fixed, moved, costMoves: Boolean(move.cost) && c.moves, price, tried: moved ? price * (1 + move.price / 100) : price, cost: c.now, costTried: c.then };
  });
  const sales = (list, f) => list.reduce((s, r) => s + r.paid * f(r), 0), spent = (list, f) => list.reduce((s, r) => s + r.units * f(r), 0);
  const known = rows.filter((r) => r.cost != null), unknown = rows.filter((r) => r.cost == null);
  const byCost = known.length > 0;
  const now = byCost ? sales(known, (r) => r.price) - spent(known, (r) => r.cost) : sales(rows, (r) => r.price);
  const then = byCost ? sales(known, (r) => r.tried) - spent(known, (r) => r.costTried) : sales(rows, (r) => r.tried);
  if (!byCost && !move.price) return { say: `There is no full unit cost on file for ${listed(unknown)}, so a cost change can't be worked out. Send your supplier bills, with a product code and a unit cost, or give each material its cost.` };

  // where it stops being worth it, against leaving the price alone while any cost change goes ahead
  const movedKnown = known.filter((r) => r.moved);
  const gained = sales(movedKnown, (r) => r.tried - r.price), onMoved = sales(movedKnown, (r) => r.tried) - spent(movedKnown, (r) => r.costTried);
  const even = !movedKnown.length ? null
    : gained > 0 ? (gained < onMoved ? { lose: (gained / onMoved) * 100 } : null)
    : onMoved > 0 ? { sell: (-gained / onMoved) * 100 } : { never: true };
  // a cost rise the prices tried do not cover: the rise in price, on everything the cost reaches, that would
  const lost = spent(known, (r) => r.costTried - r.cost);
  const base = sales(known.filter((r) => r.costMoves && !r.fixed), (r) => r.price);
  const cover = move.cost > 0 && lost > 0 && then < now && base > 0 ? (lost / base) * 100 : null;
  for (const r of rows) {
    r.held = r.fixed && ((Boolean(move.price) && mayPrice(r.item._key)) || (cover != null && r.costMoves));
    r.under = r.paid > 0 && r.cost != null && r.tried < r.costTried;
    r.wasUnder = r.paid > 0 && r.cost != null && r.price < r.cost;
  }

  // one row a customer on a sold item alone, else one an item
  const byWho = kind === "item" && !several && sold.length > 0 && rows.every((r) => on.has(r.item._key));
  const groups = new Map();
  for (const r of rows) {
    const k = byWho ? r.who : r.item._key;
    const g = groups.get(k) ?? groups.set(k, { key: k, title: byWho ? r.name : r.item._title, rows: [] }).get(k);
    g.rows.push(r);
  }
  const table = [...groups.values()].map((g) => {
    const units = g.rows.reduce((s, r) => s + r.units, 0), paid = g.rows.reduce((s, r) => s + r.paid, 0), costed = g.rows.every((r) => r.cost != null);
    const was = sales(g.rows, (r) => r.price), tried = sales(g.rows, (r) => r.tried);
    return { key: g.key, title: g.title, units, held: g.rows.filter((r) => r.held).length,
      price: paid ? was / paid : null, price_tried: paid ? tried / paid : null,
      cost: costed ? spent(g.rows, (r) => r.cost) / units : null, cost_tried: costed ? spent(g.rows, (r) => r.costTried) / units : null,
      // with no cost on file, a price change is still known; a cost change is not
      change: costed ? tried - was - spent(g.rows, (r) => r.costTried - r.cost) : move.cost && g.rows.some((r) => r.costMoves) ? null : tried - was,
      under: g.rows.filter((r) => r.under && !r.wasUnder).length };
  }).sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) || (a.title < b.title ? -1 : 1));

  return {
    ok: true, kind, key: several ? null : some[0]._key, title: several ? count(some.length, one, many) : some[0]._title, several, move, days: Math.min(TRY_DAYS, end - first + 1), as_of: ont.asOf,
    by_cost: byCost, now, then, change: then - now, even, cover,
    held: rows.filter((r) => r.held).length, no_qty: noQty, shared: new Set(rows.filter((r) => shared.has(r.item._key)).map((r) => r.item._key)).size,
    under: rows.filter((r) => r.under && !r.wasUnder).length, was_under: rows.filter((r) => r.wasUnder).length,
    no_cost: byCost ? new Set(unknown.map((r) => r.item._key)).size : 0, no_cost_said: byCost && unknown.length ? listed(unknown) : null,
    no_cost_sales: byCost ? sales(unknown, (r) => r.tried - r.price) : 0,
    by: byWho ? "customer" : "item", rows: table,
  };
}

/** Up to three items by name, and how many more. */
function listed(rows) {
  const names = [...new Set(rows.map((r) => r.item._title))];
  return names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${count(names.length - 3, "more item")}` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
}

/**
 * What one of each item costs, now and with the change: its last bill that charged for it (the bill's amount over its
 * units), else what it is made of. { costOf(key): { now, then, moves }, shared: the items another supplier also sells }.
 * moves is true when the change reaches it, even where the cost itself is not known.
 */
function costsOf(ont, kind, on, pct) {
  const up = pct / 100, shared = new Set(), costs = new Map(), made = new Map();
  for (const m of ont.things("material")) { const k = ont.itemByName(m.made) ?? fold(m.made); (made.get(k) ?? made.set(k, []).get(k)).push(m); }
  const charged = (k) => { const item = ont.get("item", k); return !item ? [] : ont.linked(item, "bill_item").map((b) => ({ date: b.date, supplier: b.supplier == null ? null : ont.same("supplier", b.supplier), qty: b.qty ?? 0, each: b.qty > 0 && b.amount_usd != null ? b.amount_usd / b.qty : b.unit_cost_usd, credit: b.credit })).filter((b) => !b.credit && b.each > 0); };
  const last = (list) => list.reduce((m, b) => (!m || b.date >= m.date ? b : m), null)?.each ?? null;
  const since = dayNo(ont.asOf) - TRY_DAYS;

  // how much one of the item itself costs more, before anything it is made of: { by } dollars, or null when not reached
  const own = (k, bills, now) => {
    if (kind === "item") return on.has(k) ? { by: now == null ? null : now * up } : null;
    if (kind !== "supplier") return null;
    const item = ont.get("item", k);
    if (!item) return null;
    // the owner's own word on who supplies it goes before the bills
    if (item._edited?.supplier || !bills.length) return ont.linked(item, "bought_from").some((s) => on.has(s._key)) ? { by: now == null ? null : now * up } : null;
    const lately = bills.filter((b) => dayNo(b.date) > since), from = lately.length ? lately : bills, theirs = from.filter((b) => on.has(b.supplier));
    if (!theirs.length) return null;
    if (theirs.length === from.length) return { by: now * up };
    // another supplier too: only the share each of these billed moves, by its own last cost
    shared.add(k);
    const units = (list) => list.reduce((s, b) => s + b.qty, 0), of = units(from);
    return { by: [...new Set(theirs.map((b) => b.supplier))].reduce((t, s) => { const own = theirs.filter((b) => b.supplier === s); return t + last(own) * up * (of > 0 ? units(own) / of : own.length / from.length); }, 0) };
  };

  const work = (k, above) => {
    if (costs.has(k)) return costs.get(k);
    if (above.includes(k)) return { now: null, then: null, moves: false, cut: true };
    const bills = charged(k);
    let now = last(bills) ?? (ont.get("item", k)?.last_cost_usd || null), then = now, parts = [];
    if (now == null) {
      parts = (made.get(k) ?? []).map((m) => {
        const key = m.code ? fold(m.code) : ont.itemByName(m.item) ?? fold(m.item), c = work(key, [...above, k]);
        // a material the bills carry no cost for is at the cost the owner entered
        const at = c.now == null && m.unit_cost_usd != null ? { ...c, now: m.unit_cost_usd, then: m.unit_cost_usd * (c.moves ? 1 + up : 1) } : c;
        return { ...at, now: at.now == null || m.qty_per == null ? null : at.now * m.qty_per, then: at.then == null || m.qty_per == null ? null : at.then * m.qty_per };
      });
      if (parts.length && parts.every((p) => p.now != null)) { now = parts.reduce((s, p) => s + p.now, 0); then = parts.reduce((s, p) => s + p.then, 0); }
    }
    const inParts = parts.some((p) => p.moves), more = own(k, bills, now);
    // a made item whose materials already carry the supplier's change does not take it a second time
    // the owner's own word on an item goes before what its materials come to: 10% more is 10% of its whole cost
    if (more?.by != null && (kind === "item" || !inParts)) then = now + more.by;
    const r = { now, then, moves: Boolean(more) || inParts, cut: parts.some((p) => p.cut) };
    // an answer cut short by a loop in the materials is worked out again from where it is asked
    if (!r.cut || !above.length) costs.set(k, r);
    return r;
  };
  return { costOf: (k) => work(k, []), shared };
}

// ── drawing ──
const LABEL = {
  item: { price: "Your price for it, up or down by (%)", cost: "What it costs you, up or down by (%)" },
  material: { price: "Your prices on what it goes into, up or down by (%)", cost: "What it costs you, up or down by (%)" },
  supplier: { cost: "Their costs to you, up or down by (%)", price: "Your prices on those items, up or down by (%)" },
  customer: { price: "Their prices, up or down by (%)" },
};
/** The same on a list: whose prices and costs move, said of all of them. */
const LABELS = {
  item: { price: "Your prices for them, up or down by (%)", cost: "What they cost you, up or down by (%)" },
  material: { price: "Your prices on what they go into, up or down by (%)", cost: "What they cost you, up or down by (%)" },
  mixed: { price: "Your prices for them, and on what they go into, up or down by (%)", cost: "What they cost you, up or down by (%)" },
  supplier: LABEL.supplier, customer: LABEL.customer,
};

export function tryForm(kind, thing, asked = {}, { open = false, many = null } = {}) {
  const may = TRY_ON[kind];
  if (!may) return "";
  const label = (many ? LABELS : LABEL)[kind !== "item" || !many ? (kind === "item" && !thing.sold ? "material" : kind) : many.sold ? (many.unsold ? "mixed" : "item") : "material"];
  const inputs = may.map((w) => `<label class="ob-in"><span class="ob-in-l">${esc(label[w])}</span><input type="text" inputmode="text" name="${w}" maxlength="8" value="${esc(asked[w] ?? "")}" placeholder="For example, 5 or -3"></label>`).join("");
  const form = `<form class="ob-act-f" data-try ${many ? `data-to="${esc(many.to)}"` : `data-kind="${esc(kind)}" data-key="${esc(thing._key)}"`}><p class="ob-why">Worked out on your own files. Nothing is kept, and no price changes.</p>${inputs}<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Work it out</button></div></form>`;
  return open ? form : `<details class="ob-act"><summary class="ws-btn">${many ? `Try a change on ${many.n === 1 ? "it" : `all ${num(many.n)}`}` : "Try a change first"}</summary>${form}</details>`;
}

function saidMove(r) {
  const one = (w, v) => `${w} ${v > 0 ? "up" : "down"} ${pctSaid(Math.abs(v))}`;
  return [r.move.cost ? one("cost", r.move.cost) : null, r.move.price ? one(r.kind === "item" && !r.several ? "price" : "prices", r.move.price) : null].filter(Boolean).join(", ");
}

/** The answer in plain sentences, each one true of the numbers beside it. */
export function trySaid(r) {
  const out = [];
  const same = "if every customer bought the same units";
  if (Math.abs(r.change) < 0.5) out.push(`It comes out even, to the dollar, ${same}.`);
  else out.push(`${r.by_cost ? "You keep" : "You invoice"} ${usd(Math.abs(r.change))} ${r.change > 0 ? "more" : "less"} ${same}.`);
  const alone = "with the cost change and your prices left alone";
  if (r.even?.lose != null) out.push(`You could lose up to ${atMost(r.even.lose)} of the units whose price goes up, spread evenly, before you keep less than ${r.move.cost ? alone : "today"}.`);
  if (r.even?.sell != null) out.push(`You would need to sell ${atLeast(r.even.sell)} more of the units whose price goes down, spread evenly, to keep as much as ${r.move.cost ? alone : "today"}.`);
  if (r.even?.never) out.push("Taken together, the units whose price goes down would bring no more than they cost, so selling more of the same mix does not make it up.");
  if (r.cover != null) out.push(`To cover the cost change in full on the same units, your prices on ${r.several || (r.rows.length > 1 && r.by === "item") ? "everything it reaches" : "it"}${r.held ? ", apart from agreed prices," : ""} would have to be ${atLeast(r.cover)} above what they are now.`);
  if (r.under) out.push(`${count(r.under, "price")} your customers pay would go under cost.`);
  return out;
}

function notes(r) {
  const out = [`Worked out on the ${r.days >= TRY_DAYS ? "last 365 days" : count(r.days, "day")} of your files, to ${daySaid(r.as_of)}: the units sold, at the price each customer paid last${r.by_cost ? " and each item's last cost" : ""}. How customers would take a new price is not in it.`];
  if (r.held) out.push(`${count(r.held, "agreed price")} still ${r.held === 1 ? "holds, so that price is" : "hold, so those prices are"} left as last paid.`);
  if (r.shared && r.move.cost) out.push(`${count(r.shared, "item")} also ${r.shared === 1 ? "comes" : "come"} from another supplier. Only the share billed by ${r.several ? "the ones on this list" : "this one"} moves.`);
  if (!r.by_cost) out.push("There is no full unit cost on file for these, so this is what you invoice, before cost." + (r.move.cost ? " The cost change you tried is not in it." : ""));
  if (r.no_cost) out.push(`There is no full unit cost on file for ${r.no_cost_said}, so ${r.no_cost === 1 ? "it is" : "they are"} left out of the figures above${Math.abs(r.no_cost_sales) >= 0.5 ? `; the price change alone moves what you invoice for ${r.no_cost === 1 ? "it" : "them"} by ${usd(r.no_cost_sales)}` : ""}.`);
  if (r.no_qty) out.push(`${count(r.no_qty, "invoice line")} with no quantity ${r.no_qty === 1 ? "is" : "are"} left out.`);
  if (r.was_under) out.push(`${count(r.was_under, "price")} your customers pay already ${r.was_under === 1 ? "reads" : "read"} as under cost. Check that your bills and invoices count the same unit, such as a box or one piece.`);
  return out;
}

export function tryCard(ont, kind, key, asked, { href = () => "#", many = null } = {}) {
  const thing = many ? null : ont.get(kind, key);
  if (!(thing || many) || !TRY_ON[kind]) return "";
  const r = tryChange(ont, kind, key, asked);
  const again = many && !many.n ? "" : `<details class="ob-act ob-try-again"${r.say ? " open" : ""}><summary class="ws-btn">Try another</summary>${tryForm(kind, thing, asked, { open: true, many })}</details>`;
  const head = (t) => `<header class="ws-card-h"><h2 class="ws-label">Try a change first</h2><p class="ws-label ws-count">Nothing has changed</p></header><div class="ob-try-b"><p class="ws-details-t">${esc(t)}</p>`;
  if (r.say) return `<section class="ws-card ob-try">${head(many ? many.name : thing._title)}<p class="ow-note" role="status">${esc(r.say)}</p>${again}</div></section>`;
  const fig = (l, v) => `<div class="ws-figure"><p class="ws-label">${esc(l)}</p><p class="ws-figure-v">${esc(v)}</p></div>`;
  const kept = r.by_cost ? "You keep after cost" : "You invoice";
  const figures = `<div class="ws-figures">${fig(`${kept}, now`, usd(r.now))}${fig(`${kept}, tried`, usd(r.then))}${fig("Difference", `${r.change >= 0.5 ? "+" : ""}${usd(r.change)}`)}</div>`;
  const cols = [[r.by === "customer" ? "Customer" : "Item", null], ["Units", (x) => num(x.units)],
    ...(r.move.cost ? [["Cost now", (x) => each(x.cost)], ["Cost tried", (x) => each(x.cost_tried)]] : []),
    ...(r.move.price ? [["Price now", (x) => each(x.price)], ["Price tried", (x) => each(x.price_tried)]] : []),
    ["Difference", (x) => (x.change == null ? each(null) : esc(usd(x.change)))]];
  const body = r.rows.slice(0, ROWS).map((x) => `<tr><th scope="row"><a href="${esc(href({ thing: r.by, key: x.key }))}">${esc(x.title)}</a>${x.held ? ' <span class="om-tag">Agreed price</span>' : ""}${x.under ? ` <span class="om-tag">Under cost${r.by === "item" ? ` for ${num(x.under)}` : ""}</span>` : ""}</th>${cols.slice(1).map(([, f]) => `<td class="ws-num">${f(x)}</td>`).join("")}</tr>`).join("");
  const more = r.rows.length > ROWS ? `<p class="ob-why">The ${ROWS} that move most, of ${num(r.rows.length)}.</p>` : "";
  return `<section class="ws-card ob-try">${head(`${r.title}: ${saidMove(r)}`)}${figures}<ul class="ob-try-l">${trySaid(r).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`
    + `<div class="ws-scroll"><table class="ws-table"><thead><tr>${cols.map(([c], i) => `<th scope="col"${i ? ' class="ws-num"' : ""}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>${more}`
    + `${notes(r).map((s) => `<p class="ob-why">${esc(s)}</p>`).join("")}${again}</div></section>`;
}

