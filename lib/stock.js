/**
 * Stock (docs/build/STOCK.md): what each product sells, what's running low, and the order to send each supplier,
 * worked out from files a distributor already has, not from numbers the owner types and forgets.
 *
 * Steps 1 to 3 of the stock plan (2026-12-11, Hagen: "Build steps 1 to 3 now"):
 *
 *   productSales(rows, { asOf })                        -> [{ code, what, perWeek, ..., trend }]      step 1
 *   onHandNow({ sheet, bills, rows, asOf })             -> Map code -> { counted, received, sold, onHand }   step 2
 *   leadTimes(pos, { asOf, sheet })                     -> Map supplier -> { days, p90, sd, n, measured, ... }   step 3
 *   usedRows(rows, recipes, named)                      -> what a maker's sales use up of each material, as lines
 *   stock({ rows, bills, sheet, pos, asOf, ... })       -> { products, low, drafts, suppliers, needs }    all three
 *   stockOf(inputs, { asOf, lookDays })                 -> the same, read from a business's own inputs
 *
 * and the two files it reads besides the invoices and the bills:
 *
 *   importStockSheet(text)       a stock count, one line a product: code, on hand, and optionally supplier, case pack,
 *                                minimum order and the lead time the supplier quotes (the columns Cin7's own reorder
 *                                export carries, so an owner who has one can send it as it is)
 *   importPurchaseOrders(text)   purchase orders: supplier, product, quantity, the day ordered and the day received
 *
 * Hubris advises here; the owner's own system holds the stock. On hand is the last count plus what the bills
 * brought in, less what the invoices sent out, so it is only as good as the last count: every reading says which
 * count it starts from. A running-low line is an estimate and a shadow figure: an avoided stockout cannot be seen,
 * so it is never billed and never goes to the agent to be sealed. Pure: no DOM, no
 * storage, no network.
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";
import { headingsRead } from "./importer.js";
import { dayNo, remembered } from "./firstrun.js";

/**
 * The stock rules, each named once with the plain sentence a screen shows (SPEC section 7, "Rules are named
 * constants"). They live here rather than in lib/rules.js, which /start loads on its first screen, within its
 * byte budget; nothing on /start reads stock. A change to one is logged in docs/history/DECISIONS.md.
 */
export const RULES = {
  PRODUCT_TREND: {
    recentWeeks: 4, beforeWeeks: 12, rose: 1.5, fell: 0.6, stoppedDays: 28, minWeeksSold: 8,
    says: "I say a product is selling faster when its last 4 weeks run at 1.5 times or more the 12 weeks before, slower when under 0.6 times, and stopped when it sold in 8 of those 12 weeks and not once in the last 28 days.",
  },
  LEAD_TIME: {
    minOrders: 3, recentOrders: 12,
    says: "I measure a supplier's lead time from your own purchase orders, the day you ordered to the day it arrived, over its last 12 orders. Under 3 received orders, I use the days you told me and say so.",
  },
  THIS_WEEK: {
    lookDays: 7,
    says: "This week's orders hold what would run low before you next order, a week from now, with enough spare to cover a bad week 19 times in 20.",
  },
  RUNNING_LOW: {
    serviceZ: 1.645,
    says: "I say a product is running low when what you have, plus what is on order, would not last until a new order from its supplier arrives, with enough spare to cover a bad week 19 times in 20.",
  },
};

const DAY = 86400000;
const isoOf = (n) => new Date(Math.round(n) * DAY).toISOString().slice(0, 10);
const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const mean = (xs) => (xs.length ? sum(xs) / xs.length : 0);
const sd = (xs) => { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / (xs.length - 1)); };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); if (!s.length) return 0; const i = (s.length - 1) * q; const lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
const said = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const lastDay = (rows) => rows.reduce((m, r) => (r.when > m ? r.when : m), "");
const num = (s) => { const t = String(s ?? "").replace(/,/g, "").trim(); if (t === "") return null; const n = Number(t); return Number.isFinite(n) ? n : null; };

/** The lines under each key, in the order they come. */
function byKey(xs, key) {
  const by = new Map();
  for (const x of xs) { const k = key(x), had = by.get(k); if (had) had.push(x); else by.set(k, [x]); }
  return by;
}

/** Find columns by their usual names; a column is taken once, in the order the keys are given. */
function columns(header, names, order) {
  const h = header.map(norm);
  const taken = new Set();
  const out = {};
  for (const key of order) for (const name of names[key]) {
    const i = h.findIndex((x, j) => x === name && !taken.has(j));
    if (i >= 0) { out[key] = i; taken.add(i); break; }
  }
  return out;
}
const listed = (xs) => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// ================================================================ the stock sheet --
export const SHEET_NAMES = {
  code: ["productcode", "itemcode", "sku", "itemno", "productno", "partno", "code"],
  what: ["product", "productname", "item", "itemname", "description", "name"],
  supplier: ["supplier", "vendor", "suppliername", "vendorname", "lastsupplier"],
  onHand: ["onhand", "qtyonhand", "quantityonhand", "counted", "count", "stock", "instock", "available", "qty", "quantity"],
  counted: ["countdate", "counted on", "countedon", "date", "asof", "stocktakedate"].map(norm),
  casePack: ["casepack", "packsize", "caseqty", "unitspercase", "pack", "multiple", "ordermultiple"],
  minOrder: ["minimumorder", "minorder", "minimumtoorder", "moq", "minimumorderqty", "minqty"],
  quotedLead: ["leaddays", "leadtime", "leadtimedays", "supplierleadtime", "leadtimedays", "quotedleaddays"],
};

/** A heading only a stock count has: a "Qty" could be on any file. */
const COUNT = /^(qty|quantity)?(onhand|instock|counted|count|stock)$/;
/** What lib/passage.js shows of how one of these was read: its headings, how many lines it had, and how many held nothing to keep. */
const asRead = (cols, records, rows) => ({ headings: headingsRead(cols, records[0].cells), saw: records.length - 1, left: records.length - 1 - rows.length });

/** A stock count, one line a product. The day it was counted comes from a column, or from `counted`. */
export function importStockSheet(text, { counted = null } = {}) {
  const records = parseCsv(text);
  if (!records.length) return { rows: [], ask: "This file is empty." };
  const cols = columns(records[0].cells, SHEET_NAMES, ["code", "casePack", "minOrder", "quotedLead", "supplier", "counted", "onHand", "what"]);
  // "On hand" and "Counted" side by side: the second is the day, wherever its values are days
  const h = records[0].cells.map(norm), day = h.indexOf("counted");
  if (cols.counted == null && day >= 0 && records.slice(1).some((r) => parseDate(r.cells[day]))) {
    cols.counted = day;
    if (cols.onHand === day) cols.onHand = SHEET_NAMES.onHand.map((x) => h.indexOf(x)).find((i) => i >= 0 && i !== day);
  }
  const missing = [];
  if (cols.code == null && cols.what == null) missing.push("the product code");
  if (cols.onHand == null) missing.push("how many you have on hand");
  if (cols.counted == null && !counted) missing.push("the day it was counted");
  if (missing.length) return { rows: [], missing, counts: cols.onHand != null && COUNT.test(h[cols.onHand]), ask: `I can't read this stock count yet. I need ${listed(missing)}.` };
  const rows = [];
  for (const rec of records.slice(1)) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const code = cell("code") || cell("what");
    const onHand = num(cell("onHand"));
    const day = cols.counted != null ? parseDate(cell("counted")) : counted;
    if (!code || onHand == null || !day) continue;
    rows.push({ line: rec.line, code, what: cell("what") || code, supplier: cell("supplier") ? cell("supplier").toUpperCase().replace(/\s+/g, " ") : null,
      onHand, counted: day, casePack: num(cell("casePack")), minOrder: num(cell("minOrder")), quotedLead: num(cell("quotedLead")) });
  }
  return { rows, ...asRead(cols, records, rows), ask: rows.length ? null : "I found no line with a product and a count on it." };
}

// =========================================================== the purchase orders --
export const PO_NAMES = {
  po: ["pono", "ponumber", "purchaseorder", "purchaseorderno", "ordernumber", "orderno", "refnumber", "num", "no"],
  supplier: ["supplier", "vendor", "suppliername", "vendorname"],
  code: ["productcode", "itemcode", "sku", "itemno", "partno"],
  what: ["product", "item", "description", "itemdescription", "memo"],
  qty: ["qty", "quantity", "units", "qtyordered", "orderedqty"],
  ordered: ["orderdate", "ordered", "podate", "dateordered", "date", "txndate", "orderedon"],
  received: ["receiveddate", "received", "datereceived", "receivedon", "arrived", "arrivaldate", "deliverydate", "billdate"],
};

/** Purchase orders, one line a product: when it was ordered and, once it came, when it arrived. */
export function importPurchaseOrders(text) {
  const records = parseCsv(text);
  if (!records.length) return { rows: [], ask: "This file is empty." };
  const cols = columns(records[0].cells, PO_NAMES, ["po", "code", "supplier", "qty", "received", "ordered", "what"]);
  const missing = [];
  if (cols.supplier == null) missing.push("the supplier");
  if (cols.ordered == null) missing.push("the day you ordered");
  if (cols.received == null) missing.push("the day it arrived");
  if (missing.length) return { rows: [], ask: `I can't read these purchase orders yet. I need ${listed(missing)} on each line.` };
  const rows = [];
  for (const rec of records.slice(1)) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const ordered = parseDate(cell("ordered"));
    if (!ordered || !cell("supplier")) continue;
    rows.push({ line: rec.line, po: cell("po") || null, supplier: cell("supplier").toUpperCase().replace(/\s+/g, " "), code: cell("code") || null,
      what: cell("what") || cell("code"), qty: num(cell("qty")), ordered, received: parseDate(cell("received")) || null });
  }
  rows.sort((a, b) => (a.ordered < b.ordered ? -1 : a.ordered > b.ordered ? 1 : 0));
  return { rows, ...asRead(cols, records, rows), ask: rows.length ? null : "I found no purchase order line with a supplier and an order date." };
}

// ================================================================ step 1: sales --
/**
 * What each product sells, and to whom, from the invoice lines alone. Units where the file has a quantity,
 * else dollars. perWeek and spreadWeek over the last `beforeWeeks` + `recentWeeks` weeks; perDay and sdDay the
 * same weeks by day, zero days counted, which is what the reorder maths needs. A file covering fewer days than that
 * is paced over the days it covers (paceDays), not the full 16 weeks.
 */
export function productSales(rows, { asOf = null } = {}) {
  const end = asOf ?? lastDay(rows);
  return keptSales(rows, [end], () => salesOn(rows, end)).map((p) => ({ ...p, top: p.top.map((t) => ({ ...t })), lines: [...p.lines] }));
}
const keptSales = remembered();

function salesOn(rows, end) {
  const endDay = dayNo(end);
  const T = RULES.PRODUCT_TREND;
  const span = (T.recentWeeks + T.beforeWeeks) * 7;
  const by = new Map();
  for (const r of rows) {
    const code = r.code ?? r.what;
    if (!code || r.when > end) continue;
    const ago = endDay - dayNo(r.when);
    let x = by.get(code);
    if (!x) by.set(code, x = { code, what: r.what, units: Boolean(r.qty), days: new Map(), weeks: new Array(T.recentWeeks + T.beforeWeeks).fill(0), accounts: new Map(), last: r.when, lines: [], cents: 0 });
    const amount = r.qty ?? r.cents / 100;
    if (ago < span) {
      x.weeks[Math.floor(ago / 7)] += amount;
      x.days.set(r.when, (x.days.get(r.when) ?? 0) + amount);
      x.accounts.set(r.who, (x.accounts.get(r.who) ?? 0) + amount);
      x.cents += r.cents;
      x.lines.push(r.line);
    }
    if (r.when > x.last) x.last = r.when;
    if (!x.units && r.qty) x.units = true;
    x.what = r.what || x.what;
  }
  // The pace is over the days the file covers, never more: a file of 2 weeks divided by 16 weeks reads one-eighth the pace.
  const first = rows.reduce((m, r) => (r.when && r.when <= end && (!m || r.when < m) ? r.when : m), "");
  const covered = first ? Math.max(1, Math.min(span, endDay - dayNo(first) + 1)) : span;
  const back = Array.from({ length: covered }, (_, k) => isoOf(endDay - k));
  const out = [];
  for (const x of by.values()) {
    const recent = x.weeks.slice(0, T.recentWeeks), before = x.weeks.slice(T.recentWeeks);
    const daily = back.map((d) => x.days.get(d) ?? 0);
    const perRecent = mean(recent), perBefore = mean(before);
    const weeksSold = before.filter((w) => w > 0).length;
    const quiet = endDay - dayNo(x.last);
    const trend = quiet >= T.stoppedDays && weeksSold >= T.minWeeksSold ? "stopped"
      : perBefore > 0 && perRecent >= perBefore * T.rose ? "faster"
      : perBefore > 0 && perRecent < perBefore * T.fell ? "slower" : "steady";
    const total = sum([...x.accounts.values()]);
    const top = [...x.accounts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([who, n]) => ({ who, share: total ? n / total : 0 }));
    out.push({ code: x.code, what: x.what, unit: x.units ? "units" : "dollars", perWeek: covered === span ? mean(x.weeks) : (sum(x.weeks) * 7) / covered, spreadWeek: sd(x.weeks.slice(0, Math.ceil(covered / 7))), perDay: mean(daily), sdDay: sd(daily), paceDays: covered,
      recentPerWeek: perRecent, beforePerWeek: perBefore, trend, lastSold: x.last, accounts: x.accounts.size, top, cents: x.cents, lines: x.lines });
  }
  return out.sort((a, b) => b.cents - a.cents || (a.code < b.code ? -1 : 1));
}

/** The plain sentence for a product's trend, or null when it is steady. */
export function trendSaid(p) {
  const n = (v) => (p.unit === "units" ? `${Math.round(v)} a week` : `$${Math.round(v).toLocaleString("en-US")} a week`);
  if (p.trend === "stopped") return `${p.what} hasn't sold since ${said(p.lastSold)}. It sold most weeks before that.`;
  if (p.trend === "faster") return `${p.what} is selling faster: ${n(p.recentPerWeek)} over the last 4 weeks, against ${n(p.beforePerWeek)} before.`;
  if (p.trend === "slower") return `${p.what} is selling slower: ${n(p.recentPerWeek)} over the last 4 weeks, against ${n(p.beforePerWeek)} before.`;
  return null;
}

/**
 * What a maker's own sales use up, as lines like the sales themselves: selling 10 pails of paint uses 31 gallons of
 * resin. recipes: [{ made, item, qty_per }], the materials the owner entered (lib/ontology.js, material). named(name)
 * gives a material the code its bills and counts carry it under. A material made of others uses those too.
 */
export function usedRows(rows, recipes = [], named = (x) => x) {
  const word = (x) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase(), by = byKey(recipes.filter((r) => r?.made && r.item && r.qty_per > 0), (r) => word(r.made));
  if (!by.size) return [];
  const out = [];
  const use = (row, name, qty, depth) => {
    for (const r of by.get(word(name)) ?? []) {
      const code = named(r.item), used = qty * r.qty_per;
      out.push({ line: row.line, invoice: row.invoice, when: row.when, who: row.who, code, what: r.item, qty: used, cents: 0, used: true });
      if (depth < 5) use(row, code, used, depth + 1);
    }
  };
  for (const row of rows) if (row.qty) use(row, by.has(word(row.code)) ? row.code : row.what, row.qty, 0);
  return out;
}

// ============================================================= step 2: on hand --
/**
 * On hand at `asOf`: each product's last count (taken at the end of its day), plus what the supplier bills
 * brought in after it, less what the invoices sent out after it. countsTo: today, so a shelf counted on Sunday counts
 * when the invoices end on Friday. A product never counted has no reading.
 */
export function onHandNow({ sheet = [], bills = [], rows = [], asOf = null, countsTo = null } = {}) {
  const end = asOf ?? lastDay(rows), latest = countsTo && countsTo > end ? countsTo : end;
  const last = new Map();
  for (const s of sheet) if (s.counted <= latest && (!last.has(s.code) || s.counted >= last.get(s.code).counted)) last.set(s.code, s);
  const out = new Map(), cameIn = byKey(bills ?? [], (b) => b.code), wentOut = byKey(rows, (r) => r.code ?? r.what);
  for (const [code, s] of last) {
    const received = sum((cameIn.get(code) ?? []).filter((b) => !b.credit && b.when > s.counted && b.when <= end).map((b) => b.qty ?? 0));
    const sold = sum((wentOut.get(code) ?? []).filter((r) => r.when > s.counted && r.when <= end).map((r) => r.qty ?? 0));
    out.set(code, { code, counted: s.onHand, countDay: s.counted, countLine: s.line, received, sold, onHand: s.onHand + received - sold });
  }
  return out;
}

// ========================================================== step 3: lead times --
/**
 * Each supplier's lead time, measured from its received purchase orders (ordered to arrived, one per order, its
 * last `recentOrders`), and how often you order from it (the middle gap between order days). Under `minOrders`
 * received orders it falls back to the days the stock sheet quotes, and says so.
 */
export function leadTimes(pos = [], { asOf = null, sheet = [], told = null } = {}) {
  const L = RULES.LEAD_TIME;
  const end = asOf ?? pos.reduce((m, p) => (p.received && p.received > m ? p.received : m), "");
  const quoted = new Map();
  for (const s of sheet) if (s.supplier && s.quotedLead != null) quoted.set(s.supplier, s.quotedLead);
  for (const [sup, days] of told ?? []) quoted.set(sup, days);
  const bySup = new Map();
  for (const p of pos) {
    // an order made in Hubris counts from the files' last day, which can be days before the day it was made (lib/made_orders.js)
    if ((p.since ?? p.ordered) > end) continue;
    const k = p.po ?? `${p.ordered}|${p.received ?? ""}`;
    const x = bySup.get(p.supplier) ?? { orders: new Map(), open: [] };
    // one made in Hubris arrives by its bill, and a bill's day is not the day it came: it teaches no lead time
    if (p.made && p.received) { bySup.set(p.supplier, x); continue; }
    if (p.received && p.received <= end) x.orders.set(k, { ordered: p.ordered, received: p.received, lines: [...(x.orders.get(k)?.lines ?? []), p.line] });
    // one that should have come long ago is not relied on: it would hide what is running out
    else if (!p.lapsed) x.open.push(p);
    bySup.set(p.supplier, x);
  }
  const out = new Map();
  for (const sup of new Set([...bySup.keys(), ...quoted.keys()])) {
    const x = bySup.get(sup) ?? { orders: new Map(), open: [] };
    const orders = [...x.orders.values()].sort((a, b) => (a.received < b.received ? -1 : 1)).slice(-L.recentOrders);
    const days = orders.map((o) => dayNo(o.received) - dayNo(o.ordered));
    const orderDays = [...new Set([...x.orders.values()].map((o) => o.ordered))].sort();
    const gaps = orderDays.slice(1).map((d, i) => dayNo(d) - dayNo(orderDays[i]));
    const measured = days.length >= L.minOrders;
    const q = quoted.get(sup) ?? null;
    out.set(sup, { supplier: sup, measured, n: days.length, days: measured ? median(days) : q, sd: measured ? sd(days) : 0, p90: measured ? quantile(days, 0.9) : q,
      quoted: q, reviewDays: gaps.length >= 2 ? median(gaps) : 7, open: x.open, lines: orders.flatMap((o) => o.lines) });
  }
  return out;
}

/** The plain sentence for a supplier's lead time. */
export function leadSaid(t) {
  if (!t.measured) return t.quoted != null ? `${t.supplier}: ${t.quoted} days, as you told me. Send its purchase orders and I'll measure it.` : `${t.supplier}: no lead time yet. Send its purchase orders and I'll measure it.`;
  const gap = t.quoted != null && Math.abs(t.days - t.quoted) >= 2 ? ` It quotes ${t.quoted}, so a reorder set on ${t.quoted} days runs out first.` : "";
  return `${t.supplier} takes ${Math.round(t.days)} days from order to your dock, ${Math.round(t.p90)} in a slow week, over its last ${t.n} orders.${gap}`;
}

// ===================================================== all three, and the orders --
const roundUp = (q, pack) => (pack && pack > 1 ? Math.ceil(q / pack) * pack : Math.ceil(q));

/**
 * The stock reading. For each counted product with a supplier: what it sells, what is on hand and on order, the
 * day it runs out at its 12-week pace, and the reorder point and order-up-to level from the two-variance formula
 * with demand and lead time both measured:
 *
 *   safety   = z * sqrt(T * sdDay^2 + perDay^2 * sdL^2)       T = lead time (reorder point) or lead + cycle (order-up-to)
 *   reorder  = perDay * L + safety(L)
 *   upTo     = perDay * (L + R) + safety(L + R)
 *
 * lookDays: how long until the owner next orders. At 0 the shelf is watched every day. At 7 (THIS_WEEK) an item that
 * would pass its reorder point before next week's look is ordered now, since nobody will order it in between: L becomes
 * L + lookDays in the reorder point, and R is at least lookDays. It may be a function of the supplier.
 * behind: how many days ago the files end. What sold since is not in them, so both levels last that much longer. told: Map of supplier to the days the owner typed.
 *
 * A product at or under its reorder point is running low, and joins its supplier's draft order: up to the level,
 * rounded up to the case pack, then to the minimum order. Each draft is for the owner to send himself.
 */
export function stock({ rows = [], bills = null, sheet = null, pos = null, asOf = null, lookDays = 0, behind = 0, countsTo = null, told = null, file = "your invoices", sheetFile = "your stock count", posFile = "your purchase orders" } = {}) {
  const end = asOf ?? lastDay(rows);
  const needs = [];
  const products = productSales(rows, { asOf: end });
  if (!sheet?.length) needs.push("what's running low: a stock count, one line a product with how many you have and the day you counted");
  if (!bills?.length) needs.push("what came in since the count: supplier bills with a product code and a quantity");
  if (!pos?.length) needs.push("measured lead times: purchase orders with the day ordered and the day received");
  const z = RULES.RUNNING_LOW.serviceZ;
  const terms = new Map((sheet ?? []).map((s) => [s.code, s]));
  const supplierOf = new Map();
  const lastCost = new Map();
  for (const b of bills ?? []) if (!b.credit) { if (b.code) supplierOf.set(b.code, b.supplier); if (b.unitCents != null) lastCost.set(b.code, b.unitCents); }
  for (const s of sheet ?? []) if (s.supplier) supplierOf.set(s.code, s.supplier);
  const leads = leadTimes(pos ?? [], { asOf: end, sheet: sheet ?? [], told });
  const hand = sheet?.length && bills ? onHandNow({ sheet, bills, rows, asOf: end, countsTo }) : new Map();
  // what is on its way of each item. One from another supplier than the item's own counts too (the owner moved it, or the
  // count sheet names last year's), when it was made here or is recent and of the same name: an old one never closed would hide a shortage
  const nameOf = (o) => String(o.code ?? o.what ?? "").replace(/\s+/g, " ").trim().toLowerCase(), coming = new Map();
  for (const t of leads.values()) for (const o of t.open) (coming.get(nameOf(o)) ?? coming.set(nameOf(o), []).get(nameOf(o))).push(o);
  const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
  const counts = (o, sup, what) => o.supplier === sup || o.made || (same(o.what, what) && dayNo(end) - dayNo(o.ordered) <= Math.max(30, 2 * (leads.get(o.supplier)?.days ?? 0)));
  const ahead = typeof lookDays === "function" ? lookDays : () => lookDays;
  const low = [];
  const drafts = new Map();
  const read = products.map((p) => {
    const h = hand.get(p.code);
    const sup = supplierOf.get(p.code) ?? null;
    const lt = sup ? leads.get(sup) : null;
    const out = { ...p, supplier: sup, onHand: h?.onHand ?? null, countDay: h?.countDay ?? null };
    if (!h || !lt || lt.days == null || p.unit !== "units" || p.perDay <= 0) return out;
    const onOrder = sum((coming.get(nameOf(p)) ?? []).filter((o) => counts(o, sup, p.what)).map((o) => o.qty ?? 0));
    const look = ahead(sup), L = lt.days, R = Math.max(lt.reviewDays, look), sdL = lt.sd;
    const safety = (T) => z * Math.sqrt(T * p.sdDay ** 2 + p.perDay ** 2 * sdL ** 2);
    // a count made since the files end has seen what they have not
    const gap = Math.max(0, behind - Math.max(0, dayNo(h.countDay) - dayNo(end))), reorder = p.perDay * (L + gap + look) + safety(L + gap + look);
    const upTo = p.perDay * (L + gap + R) + safety(L + gap + R);
    const position = h.onHand + onOrder;
    const coverDays = Math.max(0, h.onHand) / p.perDay;
    const runsOut = isoOf(Math.max(dayNo(end), dayNo(h.countDay)) + Math.floor(coverDays));
    Object.assign(out, { onOrder, leadDays: L, measured: lt.measured, reviewDays: R, reorder, upTo, coverDays, runsOut, low: position <= reorder, orderQty: 0 });
    if (!out.low) return out;
    const t = terms.get(p.code) ?? {};
    const need = Math.max(0, upTo - position);
    const packed = roundUp(need, t.casePack);
    const qty = Math.max(packed, t.minOrder ?? 0);
    Object.assign(out, { orderQty: qty, need: Math.ceil(need), minOrder: t.minOrder ?? null });
    const arrives = isoOf(dayNo(end) + Math.ceil(L));
    const short = coverDays < L;
    low.push({ kind: "running_low", who: p.what, code: p.code, supplier: sup, onHand: h.onHand, onOrder, coverDays, runsOut, arrives, leadDays: L, measured: lt.measured, short,
      evidence: { file: sheetFile, lines: [h.countLine], also: [{ file, lines: p.lines.slice(-12) }, { file: posFile, lines: lt.lines.slice(-6) }] },
      move: `Order ${qty} of ${p.what} from ${sup} today.`, rule: "RUNNING_LOW", says: RULES.RUNNING_LOW.says, shadow: true,
      detail: short
        ? `${p.what} runs out around ${said(runsOut)} at this pace. An order today arrives around ${said(arrives)}.`
        : `${p.what} is down to about ${Math.round(coverDays)} days. Order now and it arrives around ${said(arrives)}, before it runs out.` });
    const d = drafts.get(sup) ?? { supplier: sup, leadDays: L, measured: lt.measured, arrives, lines: [] };
    d.lines.push({ code: p.code, what: p.what, qty, need: Math.ceil(need), casePack: t.casePack ?? null, minOrder: t.minOrder ?? null,
      forced: qty - Math.ceil(need), unitCents: lastCost.get(p.code) ?? null });
    drafts.set(sup, d);
    return out;
  });
  for (const d of drafts.values()) d.cents = sum(d.lines.map((l) => (l.unitCents ?? 0) * l.qty));
  low.sort((a, b) => a.coverDays - b.coverDays);
  return { asOf: end, rows, products: read, low, drafts: [...drafts.values()], suppliers: [...leads.values()], needs };
}

/**
 * The stock reading of a business's own inputs: its files, what its products are made of (setup.entered.material) and
 * the days it typed for a supplier (setup.edits), so every screen that says what is low reads the same.
 */
export function stockOf(inputs, more = {}) {
  const { rows = [], bills = null, sheet = null, pos = null, setup = null, files = {} } = inputs ?? {}, word = (x) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const recipes = Array.isArray(setup?.entered?.material) ? setup.entered.material : [];
  let all = rows ?? [];
  if (recipes.length) {
    // a material is typed by its name or its code; the bills and the count say which code it is
    const code = new Map();
    for (const x of [...(bills ?? []), ...(sheet ?? [])]) if (x.code) { code.set(word(x.what), x.code); code.set(word(x.code), x.code); }
    const what = new Map([...(sheet ?? []), ...(bills ?? [])].filter((x) => x.code && x.what).map((x) => [x.code, x.what]));
    const used = usedRows(all, recipes, (n) => code.get(word(n)) ?? n).map((r) => ({ ...r, what: what.get(r.code) ?? r.what }));
    if (used.length) all = [...all, ...used];
  }
  const typed = (Array.isArray(setup?.edits) ? setup.edits : []).filter((e) => e?.kind === "supplier" && e.property === "lead_days" && Number(e.value) > 0), told = new Map();
  if (typed.length) {
    const days = new Map(typed.map((e) => [word(e.key), Number(e.value)]));
    for (const x of [...(bills ?? []), ...(sheet ?? []), ...(pos ?? [])]) if (x.supplier && days.has(word(x.supplier))) told.set(x.supplier, days.get(word(x.supplier)));
  }
  const last = lastDay(rows ?? []), countsTo = inputs?.today && (!more.asOf || more.asOf >= last) ? inputs.today : null;
  return stock({ rows: all, bills, sheet, pos, told, countsTo, ...(files.sheet ? { sheetFile: files.sheet } : {}), ...more });
}

/** A draft purchase order as plain text the owner can paste into an email or read down the phone. */
export function draftText(d, { business = "We" } = {}) {
  const lines = d.lines.map((l) => `- ${l.qty} × ${l.what}${l.code ? ` (${l.code})` : ""}`);
  return [`Purchase order for ${d.supplier}`, "", `${business} would like to order:`, ...lines, "", "Please confirm the delivery day. Thank you."].join("\n");
}
