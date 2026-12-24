/**
 * The owner's kept lists (lib/own.js) as each role sees them (docs/build/ACCESS.md). The rule: a list opens for a
 * person only if nothing hidden from them decides who is on it, or in what a row says; a column they may not see is
 * taken out before the list is worked out, and an order by one gives way to an order by name.
 *
 *   listFor(kept, inputs, asOf, { ont, seat, max, whole })   the list as this person sees it: { name, every, said, recalled,
 *                              tool, result }, or null when it is not theirs to open. ont: their map (lib/access.js veil)
 *   blind(inputs, seat)        the files with every figure this person may not see made one: what a list not worked out
 *                              on their map is worked out from
 *   saysFigure(words)          whether a name gives a figure away ("Over 5,000 a month")
 *   cutTool(tool, ont, seat)   a tool on the map without what this person may not see, or null when what is left is not
 *                              the same list
 *   cutQuery(query, line, sees)   a query the same way: { query, order } (order: the part of its sort they asked for), or null
 *   LIST_NEEDS                 what each measure and reading says in its rows, since their sentences are written whole
 *
 * What is not known here is held back: a measure, reading, block or formula nobody has marked needs both.
 * The owner's own words on a list (asked) are never passed on: they can say any price or cost, as their notes can.
 * Pure: no clock, no storage, no network.
 */
import { OWN_MONEY, PACE as PACED, needsOf, seatOf } from "./access.js";
import { ACTIONS, mayTake } from "./ontology.js";
import { RECALLED, mapOf, misfit, ownResult, ownSaid, toolOf, versionsOf } from "./own.js";
import { withPages } from "./own_pages.js";
import { listOf } from "./tool.js";
import { TABLES } from "./model.js";

const BOTH = ["costs", "prices"];
/** A pace counted on invoices that carry no quantity is counted in dollars (lib/stock.js), so it is a price there: of any item sold, or of any item on the stock count. */
const PACE = "pace", STOCK = "stock pace";
export const LIST_NEEDS = {
  measure: { days_since_order: ["prices"], days_past_usual: [], spend_change_pct: ["prices"], days_to_pay: [], last_order_usd: ["prices"],
    days_since_item: [], item_fit_pct: [], item_pace_change_pct: [PACE], days_of_stock: [STOCK] },
  reading: { slipping: ["prices"], lapsed: ["prices"], dropped: ["prices"], stale_prices: BOTH, slow_payers: ["prices"], supplier_rises: ["costs"], running_low: [STOCK] },
};
/** The map's kind each table of the data model is, so its fields are marked once (lib/access.js NEEDS). */
const KIND_OF = { accounts: "customer", items: "item", prices: "price", orders: "order", invoice_lines: "order_line", returns: "return", payments: "payment", bills: "supplier_bill", stock: "stock", purchase_orders: "purchase_order" };
/** A list named by a figure ("Over 5,000 a month") says it wherever it is named. A count of days, orders or gallons, a top 20 or an item's code is not one. */
const COUNTED = /\btop \d+\b|\b[a-z]+-?\d+\b|\b\d+[ -]?(?:days?|weeks?|months?|years?|hours?|orders?|customers?|accounts?|items?|suppliers?|jobs?|quotes?|units?|cases?|boxes|gal|gallons?|lbs?|oz|kg|ft|in|inch|mm|cm|ml)\b/gi;
export const saysFigure = (words) => { const s = String(words).replace(/_/g, " "); return /[$€£%]|\b(?:usd|eur|gbp|cad|aud)|\b(?:dollars?|cents|bucks?|grand|percent|pct)\b/i.test(s) || /\d/.test(s.replace(COUNTED, "")); };

const blinded = new WeakMap();
export function blind(inputs, seat) {
  if (seat.costs && seat.prices) return inputs;
  const k = `${seat.costs} ${seat.prices}`, had = blinded.get(inputs) ?? blinded.set(inputs, new Map()).get(inputs);
  if (had.has(k)) return had.get(k);
  // a dollar a unit; a credit stays a credit and a free line free, since an order is counted by it: so nothing hidden can order, count or word a list, whoever forgot it could
  const one = (r) => ({ ...r, ...(r.cents == null ? {} : { cents: Math.sign(r.cents) * 100 * Math.abs(r.qty || 1) }), ...(r.unitCents == null ? {} : { unitCents: 100 }), ...(r.unitExact == null ? {} : { unitExact: 1 }) });
  const files = { rows: "prices", bills: "costs", pos: "costs", sheet: "costs" };
  had.set(k, { ...inputs, ...Object.fromEntries(Object.entries(files).filter(([f, need]) => !seat[need] && inputs[f]).map(([f]) => [f, inputs[f].map(one)])) });
  return had.get(k);
}

/** What this person may read: sees(kind), sees(kind, property), and sees.has(needs) for a sentence written whole. */
function eyes(ont, seat, inputs) {
  const sold = () => seat.prices || !(inputs?.rows ?? []).some((r) => r.qty == null);
  const counted = () => seat.prices || !ont.things("stock").some((x) => ont.hides?.("stock", "a_week", x));
  const has = (needs) => needs.every((n) => (n === PACE ? sold() : n === STOCK ? counted() : seat[n] === true));
  const sees = (kind, prop = null) => Boolean(ont.kinds[kind]) && has(needsOf(kind, prop, ont))
    && (kind !== "stock" || !PACED.has(prop) || counted());
  return Object.assign(sees, { has, all: seat.costs && seat.prices });
}

// ── a tool on the map ──
/** typed: whether its numbers are somebody's own (a composed tool), not a recipe's arithmetic. */
export function cutTool(tool, ont, seat, inputs = null, { own = true } = {}) {
  const see = eyes(ont, seat, inputs), calcs = tool.blocks.filter((b) => b.block === "calculation"), open = new Map();
  const calcOf = (kind, p) => calcs.find((c) => c.of === kind && c.name === p);
  const sees = (kind, p) => {
    const c = calcOf(kind, p);
    if (c && own && !see.all && saysFigure(c.name)) return false;
    if (!c) return Object.hasOwn(ont.propertiesOf(kind), p) && see(kind, p);
    // a figure worked out from a hidden one gives it away, however many steps on
    if (!open.has(c.id)) { open.set(c.id, false); open.set(c.id, c.rank ? sees(kind, c.rank.by) : !typed(c) && reads(c.formula, kind)); }
    return open.get(c.id);
  };
  /** A number the owner typed into a formula could be a cost or a price ("on hand times 12.50"): held back unless its unit says it is not. */
  const typed = (c) => own && !see.all && /"number":/.test(JSON.stringify(c.formula)) && (!["days", "units", "count", "%"].includes(c.unit) || OWN_MONEY.test(c.name.replace(/_/g, " ")));
  /** The kind a path of links ends at, or null when it passes through a kind that is hidden. */
  const along = (kind, path) => path.reduce((here, name) => { const to = here && ont.linksOf(here).find((l) => l.link === name)?.to; return to && see(to) ? to : null; }, kind);
  const where = (list, kind, outer = null) => (list ?? []).every((w) => sees(kind, w.property) && (!(w.value && typeof w.value === "object") || (outer && sees(outer, w.value.outer))));
  function reads(o, kind) {
    if (!o || typeof o !== "object") return false;
    if ("number" in o) return true;
    if ("property" in o) return sees(kind, o.property);
    if ("days_since" in o) return reads(o.days_since, kind);
    if ("op" in o) return reads(o.a, kind) && reads(o.b, kind);
    const x = Object.values(o)[0], end = Object.keys(o).length === 1 && Array.isArray(x?.path) ? along(kind, x.path) : null;
    return Boolean(end) && (x.property == null || sees(end, x.property)) && where(x.where, end, kind);
  }
  const of = tool.of, measure = (m) => m.op === "count" || sees(of, m.property), only = (ps) => (ps ?? []).filter((p) => sees(of, p));
  const may = (name) => mayTake(seat.role, name) && (seat.full || ACTIONS[name]?.hands !== "notes");
  if (!see(of) || !where(tool.where, of) || !where(tool.any, of)) return null;
  const cut = {
    calculation: (b) => sees(b.of, b.name) && b,
    figures: (b) => { const figures = b.figures.filter((f) => (see.all || !saysFigure(f.label)) && measure(f.measure) && where(f.where, of)); return figures.length > 0 && { ...b, figures }; },
    pie: (b) => sees(of, b.by) && measure(b.measure) && b,
    bar: (b) => sees(of, b.x) && (b.by == null || sees(of, b.by)) && measure(b.measure) && b,
    pivot: (b) => [...b.rows, ...(b.column ? [b.column] : [])].every((g) => sees(of, g.property)) && b.measures.every(measure) && b,
    table: ({ fill, ...b }) => {
      // what is typed in a table is an edit (lib/bulk_edit.js), offered only to a role that may make one
      const show = only(b.show), typed = may("edit") ? only(fill) : [];
      return show.length > 0 && { ...b, show, sort: b.sort.filter((s) => sees(of, s.by)), ...(typed.length ? { fill: typed } : {}) };
    },
    details: (b) => ({ ...b, show: only(b.show), actions: b.actions.filter(may) }),
    schedule: (b) => sees(of, b.date) && b,
    board: ({ measure: m, ...b }) => sees(of, b.by) && { ...b, show: only(b.show), sort: b.sort.filter((s) => sees(of, s.by)), ...(m && measure(m) ? { measure: m } : {}) },
    calendar: (b) => sees(of, b.date) && { ...b, show: only(b.show) },
    check: ({ then, ...b }) => ({ ...b, ...(then && may(then) ? { then } : {}) }),
    // its button does nothing yet, for anyone: what a role may do is on the thing's own page, drawn beside it
    form: () => null,
    connection: (b) => b,
  };
  const blocks = tool.blocks.map((b) => (cut[b.block] ? cut[b.block](b) : null)).filter(Boolean);
  // its rows are the list: a table, a grid, a board or a calendar that is gone leaves nothing to show
  if (listOf(tool).block && !blocks.some((b) => b.id === listOf(tool).block.id)) return null;
  const { words: _w, ...rest } = tool;
  return { ...rest, filters: only(tool.filters), blocks };
}

// ── a query on the data model ──
export function cutQuery(q, line, see) {
  const kind = KIND_OF[q.table], sees = (f) => Boolean(kind) && see(kind, String(f).split(":")[0]);
  if (!kind || !see(kind)) return null;
  const measured = (m) => (m.op === "count" && !m.field) || sees(m.field), names = q.measures.map((m) => `${m.op}_${m.field}`);
  if (!q.where.every((w) => sees(w.field)) || !q.group_by.every(sees) || !q.measures.every(measured)) return null;
  if (line && !names.includes(line.field) && line.field !== "count" && !sees(line.field)) return null;
  const sort = q.sort.filter((s) => names.includes(s.by) || s.by === "count" || sees(s.by));
  // a table comes as it was worked out, which may be by dollars, and rows level on the order asked stay as they came:
  // so every column they may see settles the rest
  // a line on a column comes first: a table stops at its most rows before the line is drawn, and what passes must be in it
  const first = line && !sort.length ? [{ by: line.field, dir: line.op === "over" ? "desc" : "asc" }] : sort;
  const settle = (cols) => [...first, ...cols.filter((c) => !first.some((s) => s.by === c)).map((by) => ({ by, dir: "asc" }))];
  if (q.group_by.length || q.measures.length) return { query: { ...q, sort: settle(q.group_by) }, order: sort };
  const mine = Object.keys(TABLES[q.table].fields).filter(sees), fields = (q.fields ?? mine).filter(sees);
  return fields.length ? { query: { ...q, fields, sort: settle(fields) }, order: sort } : null;
}

/** One version of a list as this person sees it, not worked out yet: { o, said, tool, plain, asked }, or null. */
function cutList(v, inputs, { ont, seat }, see) {
  if (v.recipe || v.tool) {
    const whole = toolOf(v, inputs), tool = whole && cutTool(whole, ont, seat, inputs, { own: !v.recipe });
    if (!tool) return null;
    // a recipe's own sentences are written for every column and block it has
    const table = (t) => JSON.stringify(t.blocks.find((b) => b.block === "table")?.show), rows = (t) => t.blocks.filter((b) => b.block === "table" || b.block === "pivot").length;
    const plain = table(tool) !== table(whole), { recipe: _r, ...rest } = v;
    return { o: v, tool, plain, said: v.recipe && !plain && rows(tool) === rows(whole) ? v : { ...rest, tool } };
  }
  if (v.query) {
    const cut = cutQuery(v.query, v.line, see);
    return cut && { o: { ...v, query: cut.query }, asked: v.query, said: { ...v, query: { ...cut.query, sort: cut.order } } };
  }
  return see.has((v.reading ? LIST_NEEDS.reading[v.reading] : LIST_NEEDS.measure[v.measure]) ?? BOTH) ? { o: v, said: v } : null;
}

/** One kept list as this person sees it, or null: its newest version that works out, as the owner's own is (lib/own.js). */
export function listFor(kept, inputs, asOf, { ont, seat = seatOf(null), max, whole = false, files = false }) {
  const see = eyes(ont, seat, inputs), map = Object.assign(Object.create(ont), { joined: mapOf(inputs, asOf ?? undefined).joined });   // which names are one item, so no name opens another's page
  if (!asOf || (!see.all && saysFigure(kept.name))) return null;
  for (const v of [kept, ...versionsOf(kept).reverse()]) {
    try {
      if (misfit(v, ont)) continue;
      const cut = cutList({ ...v, name: kept.name }, inputs, { ont, seat }, see);
      if (!cut) return null;
      const { o, said, tool = null, plain, asked } = cut, result = ownResult(o, tool ? inputs : blind(inputs, seat), asOf, { max, ont, tool, plain, asked, whole, files });
      // worked out on blinded files, a dollar total is units with a dollar sign: it is left off, never shown as money
      const shown = tool || seat.prices ? result.rows : result.rows.map((r) => ({ ...r, says: String(r.says).replace(/ -?\$[\d,]+ with you in the last year(?:, after \$[\d,]+ (?:returned|credited)(?: and \$[\d,]+ credited)?)?\./, "") }));
      return { name: kept.name, every: v.every, tool, recalled: v === kept ? null : RECALLED, said: ownSaid(said, ont), result: { ...result, rows: withPages([{ name: o.name, rows: shown }], [o], map, inputs)[0].rows } };
    } catch { /* the version before it, as the owner is shown */ }
  }
  return null;
}
